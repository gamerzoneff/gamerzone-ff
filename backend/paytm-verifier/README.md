# GamerZone FF — Secure Paytm Business Gmail Verifier

**IMPORTANT SECURITY NOTICE**
- Never put Gmail passwords, App Passwords, or Supabase Service Role Keys in `config.js`, `app.js`, or any public frontend file.
- Because you shared your Gmail App Password in chat, **recommended best practice** is to revoke it in Google Account Security -> App Passwords and generate a fresh one for your server `.env`.

---

## Option A (Recommended — $0 Free, Zero Server Setup): Google Apps Script
1. Open [script.google.com](https://script.google.com) signed into `alokbarman135577@gmail.com`.
2. Click **New Project**, paste everything from `google-apps-script.js` into `Code.gs`, and Save.
3. Click **Deploy -> New deployment -> Select type: Web app**.
   - Execute as: **Me (`alokbarman135577@gmail.com`)**
   - Who has access: **Anyone**
4. Authorize Gmail access when prompted, then copy the **Web app URL** (`https://script.google.com/macros/s/.../exec`).
5. Paste that URL into **GamerZone FF Admin Panel -> Store & Terms -> Paytm Verifier URL** and click **Save Store Settings**.

---

## Option B (Node.js IMAP + SMTP Service using App Password)
Use this on Render / Railway / Koyeb / VPS with `.env` environment variables (never commit `.env`!):
```bash
cd backend/paytm-verifier
cp .env.example .env
# Fill GMAIL_APP_PASSWORD & SUPABASE_SERVICE_ROLE_KEY in .env
npm install
npm start
```
Then paste your deployed `https://<your-service>/verify-paytm-payment` URL into **Admin Panel -> Store & Terms -> Paytm Verifier URL**.

### Security Protections Built In:
1. **Strict Paytm-Only Filter:** Only reads emails from Paytm Business (`from:paytm` with payment receipt keywords).
2. **Exact Amount + Time Window:** Matches exact INR amount (`₹X`) received on/after checkout start.
3. **Anti-Replay Lock:** Each Paytm UTR / Message ID can confirm only ONE order.
4. **Auto Confirmation Email:** Sends a formatted Payment Successful receipt email to both the buyer and `alokbarman135577@gmail.com`.
