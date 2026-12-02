/**
 * GamerZone FF — Hardened Paytm Business Gmail Verifier (Google Apps Script)
 * -------------------------------------------------------------------------------
 * Runs inside alokbarman135577@gmail.com's Google account (https://script.google.com).
 *
 * REQUIRED Script Properties (Project Settings -> Script Properties):
 *   SUPABASE_URL              = https://zjxopjomwhsexgxrhxdp.supabase.co
 *   SUPABASE_SERVICE_ROLE_KEY = <your Supabase service_role key>
 *   VERIFIER_SECRET           = <optional strong random secret, omit if client calls directly>
 */

const UPI_ID = 'paytmqr68l0hc@ptys';
const PAYTM_ALLOWED_DOMAINS = ['paytm.com', 'paytmbank.com'];

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function escHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function extractSenderEmail(fromHeader) {
  const s = String(fromHeader || '');
  const bracket = s.match(/<([^>\s]+@[^>\s]+)>/);
  if (bracket && bracket[1]) return bracket[1].trim().toLowerCase();
  const bare = s.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
  return bare ? bare[1].trim().toLowerCase() : '';
}

function isAllowedPaytmSender(fromHeader) {
  const email = extractSenderEmail(fromHeader);
  const at = email.lastIndexOf('@');
  if (at === -1) return false;
  const domain = email.slice(at + 1);
  return PAYTM_ALLOWED_DOMAINS.some((d) => domain === d || domain.endsWith('.' + d));
}

function supabaseServiceFetch(props, path, method, payload) {
  const url = (props.getProperty('SUPABASE_URL') || '').replace(/\/$/, '');
  const key = (props.getProperty('SUPABASE_SERVICE_ROLE_KEY') || '').trim();
  if (!url || !key) {
    throw new Error('Server misconfigured: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY Script Properties are required.');
  }
  const opts = {
    method: method || 'get',
    muteHttpExceptions: true,
    headers: {
      apikey: key,
      Authorization: 'Bearer ' + key,
      'Content-Type': 'application/json'
    }
  };
  if (payload !== undefined) opts.payload = JSON.stringify(payload);
  const res = UrlFetchApp.fetch(url + '/rest/v1/' + path, opts);
  const code = res.getResponseCode();
  const text = res.getContentText();
  const parsed = text ? JSON.parse(text) : null;
  if (code < 200 || code >= 300) {
    throw new Error((parsed && parsed.message) || ('Supabase HTTP ' + code));
  }
  return parsed;
}

function doGet() {
  const props = PropertiesService.getScriptProperties();
  return jsonOut({
    ok: true,
    service: 'gamerzone-paytm-gas-verifier',
    upiId: UPI_ID,
    supabaseConfigured: Boolean(props.getProperty('SUPABASE_URL') && props.getProperty('SUPABASE_SERVICE_ROLE_KEY'))
  });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(12000)) {
    return jsonOut({ verified: false, message: 'Verification busy, please retry in a moment.' });
  }

  try {
    const props = PropertiesService.getScriptProperties();
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const sharedSecret = (props.getProperty('VERIFIER_SECRET') || '').trim();
    if (sharedSecret && body.verifier_secret !== sharedSecret) {
      return jsonOut({ verified: false, message: 'Unauthorized verifier call.' });
    }

    const orderCode = String(body.order_code || '').trim();
    const buyerUtr = String(body.utr || '').replace(/\s+/g, '').trim().toLowerCase();
    if (!orderCode) {
      return jsonOut({ verified: false, message: 'Missing order_code.' });
    }

    // Never trust client amount: read authoritative order + ff_ids price from Supabase
    const orders = supabaseServiceFetch(props, 'customer_orders?order_code=eq.' + encodeURIComponent(orderCode) + '&limit=1', 'get');
    const dbOrder = Array.isArray(orders) && orders[0] ? orders[0] : null;
    if (!dbOrder) {
      return jsonOut({ verified: false, message: 'Order not found in database.' });
    }
    if (dbOrder.status === 'cancelled') {
      return jsonOut({ verified: false, message: 'Order was cancelled.' });
    }
    if (dbOrder.status === 'paid' || dbOrder.status === 'handover' || dbOrder.status === 'delivered') {
      return jsonOut({ verified: true, alreadyPaid: true, order_code: orderCode, utr: dbOrder.utr || '', message: 'Already verified & paid!' });
    }

    if (dbOrder.item_id) {
      const items = supabaseServiceFetch(props, 'ff_ids?id=eq.' + encodeURIComponent(dbOrder.item_id) + '&limit=1', 'get');
      const item = Array.isArray(items) && items[0] ? items[0] : null;
      if (!item || item.status !== 'available' || Number(item.price) !== Number(dbOrder.price)) {
        return jsonOut({ verified: false, message: 'Listing unavailable or price mismatch.' });
      }
    }

    const expectedAmount = Number(dbOrder.price);
    const createdAtMs = Number(dbOrder.created_at);

    // Search strictly recent Paytm emails; verify exact sender domain afterwards
    const threads = GmailApp.search('from:paytm.com (received OR payment) newer_than:1d', 0, 20);
    for (let i = 0; i < threads.length; i++) {
      const msgs = threads[i].getMessages();
      for (let j = msgs.length - 1; j >= 0; j--) {
        const msg = msgs[j];
        const msgTime = msg.getDate().getTime();
        if (msgTime < createdAtMs - 15000) continue;
        if (!isAllowedPaytmSender(msg.getFrom())) continue;

        const subject = msg.getSubject() || '';
        const text = subject + '\n' + msg.getPlainBody();
        const textLower = text.toLowerCase();

        const matches = [];
        const re = /(?:rs\.?|inr|₹)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/gi;
        let m;
        while ((m = re.exec(text)) !== null) {
          matches.push(Number(m[1].replace(/,/g, '')));
        }
        const amountMatched = matches.some((a) => Math.abs(a - expectedAmount) < 0.01);
        if (!amountMatched) continue;

        const utrMatch = text.match(/(?:utr|rrn|upi\s*ref(?:erence)?(?:\s*no)?|transaction\s*id|txn\s*id)\s*[:#\-]?\s*([A-Za-z0-9\-]{6,32})/i)
          || text.match(/\b([0-9]{12})\b/);
        const utr = String(utrMatch ? utrMatch[1] : ('MSG-' + msg.getId())).toUpperCase();

        if (buyerUtr.length >= 6) {
          const cleanUtr = utr.toLowerCase();
          if (cleanUtr !== buyerUtr && !(buyerUtr.length >= 10 && cleanUtr.endsWith(buyerUtr))) {
            continue;
          }
        }

        // Atomic Postgres confirmation + UTR uniqueness + ff_ids reservation
        const rpcRes = supabaseServiceFetch(props, 'rpc/confirm_paytm_order_atomic', 'post', {
          p_order_code: orderCode,
          p_utr: utr,
          p_expected_amount: expectedAmount,
          p_verified_by: 'google-apps-script-verifier',
          p_note: 'Verified via Paytm Business Gmail (Ref: ' + utr + ')'
        });
        const row = Array.isArray(rpcRes) ? rpcRes[0] : rpcRes;
        if (!row || !row.ok) {
          if (row && row.reason === 'UTR_REPLAY_DETECTED') continue;
          return jsonOut({ verified: false, message: 'Verification rejected: ' + ((row && row.reason) || 'Conflict') });
        }

        // Send confirmation emails once (guarded by ORD_MAIL property)
        const mailSentKey = 'MAIL_' + orderCode;
        if (row.reason === 'CONFIRMED' && !props.getProperty(mailSentKey)) {
          props.setProperty(mailSentKey, '1');
          const safeBuyer = escHtml(dbOrder.customer_name || body.buyer_name || 'Customer');
          const safeOrder = escHtml(orderCode);
          const safeTitle = escHtml(dbOrder.item_title);
          const safeCode = escHtml(dbOrder.item_code || '');
          const safeUtr = escHtml(utr);
          const html = `
            <div style="font-family:Arial,sans-serif;max-width:540px;padding:20px;background:#0b101b;color:#f1f5f9;border-radius:10px;">
              <h2 style="color:#10b981;margin-top:0;">GamerZone FF — Payment Confirmed!</h2>
              <p>Hi ${safeBuyer},</p>
              <p>Your Paytm Business payment to <strong>${escHtml(UPI_ID)}</strong> is verified.</p>
              <p><strong>Order:</strong> ${safeOrder}<br/>
              <strong>Account:</strong> ${safeTitle} ${safeCode ? '(' + safeCode + ')' : ''}<br/>
              <strong>Amount:</strong> ₹${expectedAmount}<br/>
              <strong>Paytm Ref / UTR:</strong> ${safeUtr}</p>
              <p>Send your Order ID <strong>${safeOrder}</strong> on WhatsApp <strong>+91 9211914305</strong> for instant bind handover.</p>
            </div>
          `;
          const recipient = (dbOrder.customer_email || body.buyer_email || '').trim();
          if (recipient && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
            GmailApp.sendEmail(recipient, 'Payment Successful! Order ' + orderCode + ' — GamerZone FF', '', { htmlBody: html });
          }
          GmailApp.sendEmail(Session.getActiveUser().getEmail(), '[PAID] Order ' + orderCode + ' (₹' + expectedAmount + ')', '', { htmlBody: html });
        }

        return jsonOut({
          verified: true,
          order_code: orderCode,
          amount: expectedAmount,
          utr: utr,
          status: 'paid',
          emailSent: true,
          message: 'Payment Successful! Verified & reserved atomically.'
        });
      }
    }

    return jsonOut({
      verified: false,
      pending: true,
      order_code: orderCode,
      message: 'Waiting for Paytm Business payment email for ₹' + expectedAmount + '...'
    });
  } catch (err) {
    return jsonOut({ verified: false, message: err.message || 'Verification error' });
  } finally {
    lock.releaseLock();
  }
}
