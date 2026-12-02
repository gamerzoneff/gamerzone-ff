/**
 * GamerZone FF — $0 Free Paytm Business Gmail Payment Verifier (Google Apps Script)
 * -------------------------------------------------------------------------------
 * Runs inside alokbarman135577@gmail.com's Google account (https://script.google.com).
 * No server hosting required & NO App Password stored anywhere!
 *
 * Setup:
 * 1. Open https://script.google.com logged into alokbarman135577@gmail.com -> New Project.
 * 2. Paste this code into Code.gs and Save.
 * 3. Deploy -> New deployment -> Web app -> Execute as: "Me", Who has access: "Anyone".
 * 4. Copy the Web App URL and paste it into GamerZone FF Admin -> Store & Terms -> "Paytm Verifier URL".
 */

const UPI_ID = 'paytmqr68l0hc@ptys';

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return jsonOut({ ok: true, service: 'gamerzone-paytm-gas-verifier', upiId: UPI_ID });
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const orderCode = String(body.order_code || '').trim();
    const expectedAmount = Number(body.expected_amount || 0);
    const createdAtMs = Number(body.order_created_at || (Date.now() - 15 * 60 * 1000));
    const buyerEmail = String(body.buyer_email || '').trim();
    const buyerName = String(body.buyer_name || 'Customer').trim();
    const buyerUtr = String(body.utr || '').replace(/\s+/g, '').trim().toLowerCase();
    const itemTitle = String(body.item_title || 'Free Fire ID Order');
    const itemCode = String(body.item_code || '');

    if (!orderCode || expectedAmount <= 0) {
      return jsonOut({ verified: false, message: 'Invalid order_code or amount.' });
    }

    const props = PropertiesService.getScriptProperties();
    const cachedOrder = props.getProperty('ORD_' + orderCode);
    if (cachedOrder) {
      return jsonOut({ verified: true, alreadyPaid: true, order_code: orderCode, utr: cachedOrder, message: 'Already verified!' });
    }

    // Read ONLY Paytm Business payment notification emails from last 24h
    const threads = GmailApp.search('from:paytm (received OR payment) newer_than:1d', 0, 25);
    for (let i = 0; i < threads.length; i++) {
      const msgs = threads[i].getMessages();
      for (let j = msgs.length - 1; j >= 0; j--) {
        const msg = msgs[j];
        const msgTime = msg.getDate().getTime();
        if (msgTime < createdAtMs - 120000) continue;

        const fromLower = msg.getFrom().toLowerCase();
        if (!fromLower.includes('paytm')) continue;

        const subject = msg.getSubject() || '';
        const text = subject + '\n' + msg.getPlainBody();
        const textLower = text.toLowerCase();

        // Check exact amount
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
        const utr = utrMatch ? utrMatch[1] : ('MSG-' + msg.getId());

        if (buyerUtr.length >= 4 && !textLower.includes(buyerUtr) && !utr.toLowerCase().includes(buyerUtr)) {
          continue;
        }

        // Anti-replay lock per UTR / Gmail message ID
        const claimedBy = props.getProperty('UTR_' + utr);
        if (claimedBy && claimedBy !== orderCode) continue;

        props.setProperty('UTR_' + utr, orderCode);
        props.setProperty('ORD_' + orderCode, utr);

        // Send Payment Successful Confirmation Email
        const html = `
          <div style="font-family:Arial,sans-serif;max-width:540px;padding:20px;background:#0b101b;color:#f1f5f9;border-radius:10px;">
            <h2 style="color:#10b981;margin-top:0;">GamerZone FF — Payment Confirmed!</h2>
            <p>Hi ${buyerName},</p>
            <p>Your Paytm Business payment to <strong>${UPI_ID}</strong> is verified.</p>
            <p><strong>Order:</strong> ${orderCode}<br/>
            <strong>Account:</strong> ${itemTitle} ${itemCode ? '(' + itemCode + ')' : ''}<br/>
            <strong>Amount:</strong> ₹${expectedAmount}<br/>
            <strong>Paytm Ref / UTR:</strong> ${utr}</p>
            <p>Send your Order ID <strong>${orderCode}</strong> on WhatsApp <strong>+91 9211914305</strong> for instant bind handover.</p>
          </div>
        `;
        if (buyerEmail && buyerEmail.includes('@')) {
          GmailApp.sendEmail(buyerEmail, `Payment Successful! Order ${orderCode} — GamerZone FF`, '', { htmlBody: html });
        }
        GmailApp.sendEmail(Session.getActiveUser().getEmail(), `[PAID] Order ${orderCode} (₹${expectedAmount})`, '', { htmlBody: html });

        return jsonOut({
          verified: true,
          order_code: orderCode,
          amount: expectedAmount,
          utr: utr,
          emailSent: true,
          message: 'Payment Successful! Verified via Paytm Business Gmail.'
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
  }
}
