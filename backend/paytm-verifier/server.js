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
const VERIFIER_SHARED_KEY = (process.env.VERIFIER_SHARED_KEY || '').trim();

const ALLOWED_ORIGINS = (
  process.env.ALLOWED_ORIGINS ||
  'https://gamerzoneid.store,https://www.gamerzoneid.store,https://gamerzone-ff.web.app,https://gamerzone-ff.firebaseapp.com'
)
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const PAYTM_ALLOWED_DOMAINS = ['paytm.com', 'paytmbank.com'];

const claimedPaytmRefs = new Map();
const ipHits = new Map();

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function checkRateLimit(ip) {
  const now = Date.now();
  const entry = ipHits.get(ip) || { count: 0, resetAt: now + 60000 };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + 60000;
  }
  entry.count += 1;
  ipHits.set(ip, entry);
  return entry.count <= 20;
}

function extractSenderAddress(parsedFrom, rawFromText) {
  const addr = parsedFrom?.value?.[0]?.address;
  if (addr) return String(addr).trim().toLowerCase();
  const m = String(rawFromText || '').match(/<([^>\s]+@[^>\s]+)>/);
  if (m && m[1]) return m[1].trim().toLowerCase();
  const direct = String(rawFromText || '').match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
  return direct ? direct[1].trim().toLowerCase() : '';
}

function isAllowedPaytmDomain(emailAddr) {
  const atIdx = emailAddr.lastIndexOf('@');
  if (atIdx === -1) return false;
  const domain = emailAddr.slice(atIdx + 1).toLowerCase();
  return PAYTM_ALLOWED_DOMAINS.some((allowed) => domain === allowed || domain.endsWith('.' + allowed));
}

function isPaytmBusinessEmail(parsedFrom, fromText, subjectText, bodyText, authResultsHeader) {
  const senderAddr = extractSenderAddress(parsedFrom, fromText);
  if (!isAllowedPaytmDomain(senderAddr)) return false;

  // Reject emails that explicitly fail SPF or DKIM authentication
  const authStr = String(authResultsHeader || '').toLowerCase();
  if (authStr && (authStr.includes('spf=fail') || authStr.includes('dkim=fail') || authStr.includes('dmarc=fail'))) {
    return false;
  }

  const subjLower = String(subjectText || '').toLowerCase();
  const bodyLower = String(bodyText || '').toLowerCase();
  return (
    subjLower.includes('received') ||
    subjLower.includes('payment') ||
    bodyLower.includes('payment received') ||
    bodyLower.includes('received rs') ||
    bodyLower.includes('received ₹')
  );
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
    if (m && m[1]) return m[1].trim().toUpperCase();
  }
  return String(fallbackId).toUpperCase();
}

async function supabaseServiceRequest(path, { method = 'GET', body } = {}) {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required on the verification server.');
  }
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json'
    },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!res.ok) {
    throw new Error((json && json.message) || `Supabase error (${res.status})`);
  }
  return json;
}

async function fetchAuthoritativeOrder(orderCode) {
  const rows = await supabaseServiceRequest(
    `customer_orders?order_code=eq.${encodeURIComponent(orderCode)}&limit=1`
  );
  const order = Array.isArray(rows) && rows[0] ? rows[0] : null;
  if (!order) return null;

  // Cross-check listing price & availability against ff_ids when item_id is attached
  if (order.item_id) {
    const items = await supabaseServiceRequest(`ff_ids?id=eq.${encodeURIComponent(order.item_id)}&limit=1`);
    const item = Array.isArray(items) && items[0] ? items[0] : null;
    if (!item) return { ...order, itemValid: false, reason: 'Listing not found' };
    if (Number(item.price) !== Number(order.price)) {
      return { ...order, itemValid: false, reason: 'Order price does not match catalog price' };
    }
    if (order.status === 'pending' && item.status !== 'available') {
      return { ...order, itemValid: false, reason: 'ID is no longer available' };
    }
  }
  return { ...order, itemValid: true };
}

async function isUtrAlreadyClaimed(utr, orderCode) {
  const rows = await supabaseServiceRequest(
    `customer_orders?utr=eq.${encodeURIComponent(utr)}&select=order_code,status&limit=1`
  );
  return Array.isArray(rows) && rows.some((r) => r.order_code !== orderCode);
}

async function confirmOrderAtomic({ orderCode, utr, expectedAmount, verifiedBy }) {
  const rows = await supabaseServiceRequest('rpc/confirm_paytm_order_atomic', {
    method: 'POST',
    body: {
      p_order_code: orderCode,
      p_utr: utr,
      p_expected_amount: expectedAmount,
      p_verified_by: verifiedBy || 'node-imap-verifier',
      p_note: `Verified via Paytm Business Gmail (UTR: ${utr})`
    }
  });
  return Array.isArray(rows) ? rows[0] : rows;
}

async function sendConfirmationEmails({ toEmail, buyerName, orderCode, itemTitle, itemCode, amount, utr }) {
  if (!GMAIL_USER || !GMAIL_APP_PASSWORD) return false;

  const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD }
  });

  const safeBuyer = escHtml(buyerName || 'Customer');
  const safeOrder = escHtml(orderCode);
  const safeTitle = escHtml(itemTitle);
  const safeCode = escHtml(itemCode);
  const safeUtr = escHtml(utr);
  const safeUpi = escHtml(UPI_ID);
  const formattedAmt = Number(amount).toLocaleString('en-IN');

  const htmlBody = `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#0b101b;color:#f1f5f9;border-radius:12px;border:1px solid #1e293b;">
      <h2 style="color:#10b981;margin-top:0;">GamerZone FF — Payment Verified!</h2>
      <p>Hi ${safeBuyer},</p>
      <p>Your Paytm Business UPI payment to <strong>${safeUpi}</strong> has been verified server-side.</p>
      <div style="background:#111827;padding:14px;border-radius:8px;border:1px solid #334155;margin:16px 0;">
        <div><strong>Order ID:</strong> ${safeOrder}</div>
        <div><strong>Free Fire ID:</strong> ${safeTitle} ${safeCode ? `(${safeCode})` : ''}</div>
        <div><strong>Paid Amount:</strong> ₹${formattedAmt}</div>
        <div><strong>Paytm Ref / UTR:</strong> ${safeUtr}</div>
        <div><strong>Status:</strong> ESCROW PAID &amp; RESERVED</div>
      </div>
      <p>Please message our Official WhatsApp Desk (<strong>+91 9211914305</strong>) with your Order ID <strong>${safeOrder}</strong> for instant bind handover.</p>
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
    auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD },
    logger: false
  });

  await client.connect();
  const lock = await client.getMailboxLock('INBOX');
  try {
    const lookbackStart = new Date(Math.max(Date.now() - 12 * 60 * 60 * 1000, createdAtMs - 60 * 1000));
    const uids = await client.search({ since: lookbackStart });
    if (!uids || !uids.length) return null;

    const recentUids = uids.slice(-30).reverse();

    for (const uid of recentUids) {
      const msg = await client.fetchOne(uid, { source: true, envelope: true, internalDate: true }, { uid: false });
      if (!msg || !msg.source) continue;

      const parsed = await simpleParser(msg.source);
      const fromText = parsed.from?.text || '';
      const subjectText = parsed.subject || '';
      const bodyText = `${parsed.text || ''}\n${(parsed.html || '').replace(/<[^>]+>/g, ' ')}`;
      const authResults = parsed.headers?.get('authentication-results') || '';

      if (!isPaytmBusinessEmail(parsed.from, fromText, subjectText, bodyText, authResults)) {
        continue;
      }

      const mailTimeMs = (parsed.date ? parsed.date.getTime() : 0) || (msg.internalDate ? new Date(msg.internalDate).getTime() : 0);
      // Strict 15s clock-skew tolerance before authoritative order creation
      if (!mailTimeMs || mailTimeMs < createdAtMs - 15000) {
        continue;
      }

      const amounts = extractInrAmounts(`${subjectText} ${bodyText}`);
      const amountMatched = amounts.some((a) => Math.abs(a - expectedAmount) < 0.01);
      if (!amountMatched) continue;

      const combinedText = `${subjectText}\n${bodyText}`;
      const paytmRef = extractPaytmRef(combinedText, `MSG-${parsed.messageId || uid}`);

      if (buyerUtr) {
        const cleanHint = buyerUtr.replace(/\s+/g, '').toUpperCase();
        if (cleanHint.length >= 6 && paytmRef !== cleanHint && !(cleanHint.length >= 10 && paytmRef.endsWith(cleanHint))) {
          continue;
        }
      }

      const prevOwner = claimedPaytmRefs.get(paytmRef);
      if (prevOwner && prevOwner !== orderCode) continue;
      if (await isUtrAlreadyClaimed(paytmRef, orderCode)) continue;

      claimedPaytmRefs.set(paytmRef, orderCode);
      return {
        utr: paytmRef,
        matchedAmount: expectedAmount,
        receivedAt: mailTimeMs
      };
    }

    return null;
  } finally {
    lock.release();
    await client.logout().catch(() => {});
  }
}

const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  next();
});
app.use(express.json({ limit: '32kb' }));
app.use(express.text({ type: 'text/plain', limit: '32kb' }));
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
    return res.status(429).json({ verified: false, message: 'Too many verification checks. Wait 60 seconds.' });
  }

  if (VERIFIER_SHARED_KEY && req.headers['x-verifier-key'] !== VERIFIER_SHARED_KEY) {
    return res.status(401).json({ verified: false, message: 'Unauthorized verifier request.' });
  }

  try {
    const orderCode = String(req.body?.order_code || '').trim();
    const buyerEmail = String(req.body?.buyer_email || '').trim();
    const buyerName = String(req.body?.buyer_name || '').trim();
    const buyerUtr = String(req.body?.utr || '').trim();

    if (!orderCode) {
      return res.status(400).json({ verified: false, message: 'Missing order_code.' });
    }

    // Never trust client price: fetch authoritative order & catalog price from Supabase
    const dbOrder = await fetchAuthoritativeOrder(orderCode);
    if (!dbOrder) {
      return res.status(404).json({ verified: false, message: 'Order not found in authoritative ledger.' });
    }
    if (!dbOrder.itemValid) {
      return res.status(409).json({ verified: false, message: dbOrder.reason || 'Listing unavailable.' });
    }
    if (dbOrder.status === 'paid' || dbOrder.status === 'handover' || dbOrder.status === 'delivered') {
      return res.json({ verified: true, alreadyPaid: true, order_code: orderCode, utr: dbOrder.utr || '', message: 'Order already verified & paid.' });
    }
    if (dbOrder.status === 'cancelled') {
      return res.status(400).json({ verified: false, message: 'Order was cancelled.' });
    }

    const expectedAmount = Number(dbOrder.price);
    const createdAtMs = Number(dbOrder.created_at);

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

    const atomicResult = await confirmOrderAtomic({
      orderCode,
      utr: match.utr,
      expectedAmount,
      verifiedBy: 'node-imap-verifier'
    });

    if (!atomicResult || !atomicResult.ok) {
      return res.status(409).json({
        verified: false,
        message: `Verification rejected: ${atomicResult?.reason || 'Conflict'}`
      });
    }

    const emailToSend = (dbOrder.customer_email || buyerEmail || '').trim();
    const emailSent = atomicResult.reason === 'CONFIRMED'
      ? await sendConfirmationEmails({
          toEmail: emailToSend,
          buyerName: dbOrder.customer_name || buyerName || '',
          orderCode,
          itemTitle: dbOrder.item_title,
          itemCode: dbOrder.item_code || '',
          amount: expectedAmount,
          utr: match.utr
        }).catch(() => false)
      : false;

    return res.json({
      verified: true,
      order_code: orderCode,
      amount: expectedAmount,
      utr: match.utr,
      status: 'paid',
      emailSent,
      message: 'Payment Successful! Verified & reserved atomically.'
    });
  } catch (err) {
    return res.status(500).json({
      verified: false,
      message: err.message || 'Verification service error.'
    });
  }
});

module.exports = {
  extractSenderAddress,
  isAllowedPaytmDomain,
  isPaytmBusinessEmail,
  extractInrAmounts,
  extractPaytmRef,
  escHtml
};

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`GamerZone Paytm Verifier listening on port ${PORT}`);
  });
}
