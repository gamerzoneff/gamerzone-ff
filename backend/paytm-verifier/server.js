'use strict';

require('dotenv').config();

const express = require('express');
const cors = require('cors');
const { ImapFlow } = require('imapflow');
const { simpleParser } = require('mailparser');
const nodemailer = require('nodemailer');

const PORT = Number(process.env.PORT || 8787);
const GMAIL_USER = (process.env.GMAIL_USER || '').trim();
const GMAIL_APP_PASSWORD = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '').trim();
const UPI_ID = (process.env.UPI_ID || 'paytmqr68l0hc@ptys').trim();
const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/$/, '').trim();
const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

const ALLOWED_ORIGINS = (
  process.env.ALLOWED_ORIGINS ||
  'https://gamerzone-ff.web.app,https://gamerzone-ff.firebaseapp.com'
)
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

// In-memory anti-replay ledger (supplemented by Supabase customer_orders checks)
const claimedPaytmRefs = new Map(); // refKey -> order_code
const ipHits = new Map();

function checkRateLimit(ip) {
  const now = Date.now();
  const entry = ipHits.get(ip) || { count: 0, resetAt: now + 60000 };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + 60000;
  }
  entry.count += 1;
  ipHits.set(ip, entry);
  return entry.count <= 25;
}

function isPaytmBusinessEmail(fromText, subjectText, bodyText) {
  const fromLower = String(fromText || '').toLowerCase();
  const subjLower = String(subjectText || '').toLowerCase();
  const bodyLower = String(bodyText || '').toLowerCase();

  // Strictly process ONLY Paytm / Paytm Business payment emails
  const paytmSender =
    fromLower.includes('paytm.com') ||
    fromLower.includes('paytm for business') ||
    fromLower.includes('paytm business') ||
    (fromLower.includes('paytm') && subjLower.includes('payment'));

  const paymentCue =
    subjLower.includes('received') ||
    subjLower.includes('payment') ||
    bodyLower.includes('payment received') ||
    bodyLower.includes('received rs') ||
    bodyLower.includes('received ₹');

  return paytmSender && paymentCue;
}

function extractInrAmounts(text) {
  const amounts = [];
  const patterns = [
    /(?:rs\.?|inr|₹)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/gi,
    /([0-9][0-9,]*(?:\.[0-9]{1,2})?)\s*(?:rs\.?|inr|₹)/gi
  ];
  for (const re of patterns) {
    let m;
    while ((m = re.exec(text)) !== null) {
      const val = Number(String(m[1]).replace(/,/g, ''));
      if (Number.isFinite(val) && val > 0) amounts.push(val);
    }
  }
  return amounts;
}

function extractPaytmRef(text, fallbackId) {
  const patterns = [
    /(?:utr|rrn|upi\s*ref(?:erence)?(?:\s*no)?|transaction\s*id|txn\s*id|order\s*id)\s*[:#\-]?\s*([A-Za-z0-9\-]{6,32})/i,
    /\b([0-9]{12})\b/
  ];
  for (const re of patterns) {
    const m = String(text || '').match(re);
    if (m && m[1]) return m[1].trim();
  }
  return fallbackId;
}

async function fetchSupabaseOrder(orderCode) {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !orderCode) return null;
  const url = `${SUPABASE_URL}/rest/v1/customer_orders?order_code=eq.${encodeURIComponent(orderCode)}&limit=1`;
  const res = await fetch(url, {
    headers: {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`
    }
  });
  if (!res.ok) return null;
  const rows = await res.json();
  return Array.isArray(rows) && rows[0] ? rows[0] : null;
}

async function isRefAlreadyUsedInSupabase(refId, currentOrderCode) {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !refId) return false;
  const url = `${SUPABASE_URL}/rest/v1/customer_orders?note=ilike.*${encodeURIComponent(refId)}*&select=order_code,status&limit=5`;
  const res = await fetch(url, {
    headers: {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`
    }
  });
  if (!res.ok) return false;
  const rows = await res.json();
  return Array.isArray(rows) && rows.some((r) => r.order_code !== currentOrderCode && r.status === 'paid');
}

async function markSupabaseOrderPaid(orderCode, noteText) {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !orderCode) return;
  const url = `${SUPABASE_URL}/rest/v1/customer_orders?order_code=eq.${encodeURIComponent(orderCode)}`;
  await fetch(url, {
    method: 'PATCH',
    headers: {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal'
    },
    body: JSON.stringify({
      status: 'paid',
      note: noteText
    })
  });
}

async function sendConfirmationEmails({ toEmail, buyerName, orderCode, itemTitle, itemCode, amount, utr }) {
  if (!GMAIL_USER || !GMAIL_APP_PASSWORD) return false;

  const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD }
  });

  const safeBuyer = buyerName || 'Customer';
  const htmlBody = `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#0b101b;color:#f1f5f9;border-radius:12px;border:1px solid #1e293b;">
      <h2 style="color:#10b981;margin-top:0;">GamerZone FF — Payment Verified!</h2>
      <p>Hi ${safeBuyer},</p>
      <p>Your Paytm Business UPI payment to <strong>${UPI_ID}</strong> has been automatically verified.</p>
      <div style="background:#111827;padding:14px;border-radius:8px;border:1px solid #334155;margin:16px 0;">
        <div><strong>Order ID:</strong> ${orderCode}</div>
        <div><strong>Free Fire ID:</strong> ${itemTitle} ${itemCode ? `(${itemCode})` : ''}</div>
        <div><strong>Paid Amount:</strong> ₹${Number(amount).toLocaleString('en-IN')}</div>
        <div><strong>Paytm Ref / UTR:</strong> ${utr}</div>
        <div><strong>Status:</strong> ESCROW PAID & VERIFIED</div>
      </div>
      <p>Please message our Official WhatsApp Desk (<strong>+91 9211914305</strong>) with your Order ID <strong>${orderCode}</strong> for instant bind handover.</p>
      <p style="font-size:12px;color:#94a3b8;">This is an automated confirmation from GamerZone FF.</p>
    </div>
  `;

  const recipients = new Set([GMAIL_USER]);
  if (toEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail)) {
    recipients.add(toEmail.trim().toLowerCase());
  }

  for (const recipient of recipients) {
    const isAdminCopy = recipient === GMAIL_USER && toEmail && recipient !== toEmail.trim().toLowerCase();
    await transporter.sendMail({
      from: `"GamerZone FF Escrow" <${GMAIL_USER}>`,
      to: recipient,
      subject: isAdminCopy
        ? `[ADMIN ALERT] Payment Confirmed ${orderCode} — ₹${amount}`
        : `Payment Successful! Order ${orderCode} Confirmed — GamerZone FF`,
      html: htmlBody
    });
  }
  return true;
}

async function scanGmailForPaytmPayment({ orderCode, expectedAmount, createdAtMs, buyerUtr }) {
  if (!GMAIL_USER || !GMAIL_APP_PASSWORD) {
    throw new Error('Server Gmail credentials are not configured in environment variables.');
  }

  const client = new ImapFlow({
    host: 'imap.gmail.com',
    port: 993,
    secure: true,
    auth: {
      user: GMAIL_USER,
      pass: GMAIL_APP_PASSWORD
    },
    logger: false
  });

  await client.connect();
  const lock = await client.getMailboxLock('INBOX');
  try {
    // Only inspect emails received on or shortly before the checkout start window
    const lookbackStart = new Date(Math.max(Date.now() - 24 * 60 * 60 * 1000, createdAtMs - 10 * 60 * 1000));
    const uids = await client.search({ since: lookbackStart });
    if (!uids || !uids.length) return null;

    // Inspect newest first (cap to last 40 emails for speed)
    const recentUids = uids.slice(-40).reverse();

    for (const uid of recentUids) {
      const msg = await client.fetchOne(uid, { source: true, envelope: true, internalDate: true }, { uid: false });
      if (!msg || !msg.source) continue;

      const parsed = await simpleParser(msg.source);
      const fromText = parsed.from?.text || '';
      const subjectText = parsed.subject || '';
      const bodyText = `${parsed.text || ''}\n${(parsed.html || '').replace(/<[^>]+>/g, ' ')}`;

      // Enforce strict Paytm Business email filter
      if (!isPaytmBusinessEmail(fromText, subjectText, bodyText)) {
        continue;
      }

      const mailTimeMs = (parsed.date ? parsed.date.getTime() : 0) || (msg.internalDate ? new Date(msg.internalDate).getTime() : 0);
      if (mailTimeMs && mailTimeMs < createdAtMs - 2 * 60 * 1000) {
        continue;
      }

      const amounts = extractInrAmounts(`${subjectText} ${bodyText}`);
      const amountMatched = amounts.some((a) => Math.abs(a - expectedAmount) < 0.01);
      if (!amountMatched) continue;

      const combinedText = `${subjectText}\n${bodyText}`;
      const paytmRef = extractPaytmRef(combinedText, `MSG-${parsed.messageId || uid}`);

      // If buyer entered a UTR / ref hint, ensure it matches
      if (buyerUtr) {
        const cleanHint = buyerUtr.replace(/\s+/g, '').toLowerCase();
        if (cleanHint.length >= 4 && !combinedText.toLowerCase().includes(cleanHint) && !paytmRef.toLowerCase().includes(cleanHint)) {
          continue;
        }
      }

      // Anti-replay check (memory + Supabase)
      const prevOwner = claimedPaytmRefs.get(paytmRef);
      if (prevOwner && prevOwner !== orderCode) continue;
      if (await isRefAlreadyUsedInSupabase(paytmRef, orderCode)) continue;

      claimedPaytmRefs.set(paytmRef, orderCode);
      return {
        utr: paytmRef,
        matchedAmount: expectedAmount,
        receivedAt: mailTimeMs || Date.now(),
        subject: subjectText
      };
    }

    return null;
  } finally {
    lock.release();
    await client.logout().catch(() => {});
  }
}

const app = express();
app.use(express.json({ limit: '64kb' }));
app.use(express.text({ type: 'text/plain', limit: '64kb' }));
app.use((req, res, next) => {
  if (typeof req.body === 'string' && req.body.trim().startsWith('{')) {
    try {
      req.body = JSON.parse(req.body);
    } catch {
      req.body = {};
    }
  }
  next();
});
app.use(
  cors({
    origin(origin, cb) {
      if (!origin || ALLOWED_ORIGINS.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
        return cb(null, true);
      }
      return cb(new Error('CORS blocked'));
    }
  })
);

app.get('/health', (req, res) => {
  res.json({
    ok: true,
    service: 'gamerzone-paytm-verifier',
    upiId: UPI_ID,
    gmailConfigured: Boolean(GMAIL_USER && GMAIL_APP_PASSWORD),
    supabaseAdminConfigured: Boolean(SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY)
  });
});

app.post('/verify-paytm-payment', async (req, res) => {
  const clientIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown';
  if (!checkRateLimit(String(clientIp))) {
    return res.status(429).json({ verified: false, message: 'Too many verification checks. Please wait 30 seconds.' });
  }

  try {
    const orderCode = String(req.body?.order_code || '').trim();
    const buyerEmail = String(req.body?.buyer_email || '').trim();
    const buyerName = String(req.body?.buyer_name || '').trim();
    const buyerUtr = String(req.body?.utr || '').trim();

    if (!orderCode) {
      return res.status(400).json({ verified: false, message: 'Missing order_code' });
    }

    // Prefer authoritative order price & timestamp from Supabase if service key is set
    const dbOrder = await fetchSupabaseOrder(orderCode);
    if (dbOrder && dbOrder.status === 'paid') {
      return res.json({ verified: true, alreadyPaid: true, order_code: orderCode, message: 'Order already verified & paid.' });
    }
    if (dbOrder && dbOrder.status === 'cancelled') {
      return res.status(400).json({ verified: false, message: 'Order was cancelled.' });
    }

    const expectedAmount = dbOrder ? Number(dbOrder.price) : Number(req.body?.expected_amount || 0);
    const createdAtMs = dbOrder ? Number(dbOrder.created_at) : Number(req.body?.order_created_at || Date.now() - 10 * 60 * 1000);
    const itemTitle = (dbOrder && dbOrder.item_title) || String(req.body?.item_title || 'Free Fire ID Order');
    const itemCode = (dbOrder && dbOrder.item_code) || String(req.body?.item_code || '');

    if (!Number.isFinite(expectedAmount) || expectedAmount <= 0) {
      return res.status(400).json({ verified: false, message: 'Invalid order amount.' });
    }

    const match = await scanGmailForPaytmPayment({
      orderCode,
      expectedAmount,
      createdAtMs,
      buyerUtr
    });

    if (!match) {
      return res.json({
        verified: false,
        pending: true,
        order_code: orderCode,
        message: 'Waiting for Paytm Business payment email for ₹' + expectedAmount + '...'
      });
    }

    const noteText = `Verified via Paytm Business Gmail (UTR/Ref: ${match.utr})`;
    await markSupabaseOrderPaid(orderCode, noteText);

    const emailToSend = buyerEmail || (dbOrder && dbOrder.customer_email) || '';
    const emailSent = await sendConfirmationEmails({
      toEmail: emailToSend,
      buyerName: buyerName || (dbOrder && dbOrder.customer_name) || '',
      orderCode,
      itemTitle,
      itemCode,
      amount: expectedAmount,
      utr: match.utr
    }).catch(() => false);

    return res.json({
      verified: true,
      order_code: orderCode,
      amount: expectedAmount,
      utr: match.utr,
      emailSent,
      message: 'Payment Successful! Verified via Paytm Business receipt.'
    });
  } catch (err) {
    return res.status(500).json({
      verified: false,
      message: err.message || 'Verification service error.'
    });
  }
});

app.listen(PORT, () => {
  console.log(`GamerZone Paytm Verifier listening on port ${PORT}`);
});
