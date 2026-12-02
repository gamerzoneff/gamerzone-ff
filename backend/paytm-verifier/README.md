# GamerZone FF — Secure Paytm Business Gmail Verifier

**IMPORTANT SECURITY NOTICE**
- Never put Gmail passwords, App Passwords, or Supabase Service Role Keys in `config.js`, `app.js`, or any public frontend file.
- If a Gmail App Password was shared in chat or anywhere untrusted, revoke it in Google Account Security -> App Passwords and generate a fresh one for server-only `.env`.

---

## Option A (Recommended — $0 Free, No Server Hosting): Google Apps Script
1. Open [script.google.com](https://script.google.com) signed into `alokbarman135577@gmail.com`.
2. Click **New Project**, paste `google-apps-script.js` into `Code.gs`, and Save.
3. Open **Project Settings -> Script Properties** and add:
   - `SUPABASE_URL` = `https://zjxopjomwhsexgxrhxdp.supabase.co`
   - `SUPABASE_SERVICE_ROLE_KEY` = `<your Supabase service_role secret key>`
4. Click **Deploy -> New deployment -> Web app** (`Execute as: Me`, `Who has access: Anyone`) and authorize Gmail + External Request permissions.
5. Paste the Web App URL into **GamerZone FF Admin Panel -> Store & Terms -> Paytm Gmail Auto-Verifier URL** and Save.

---

## Option B (Node.js IMAP + SMTP Service using App Password)
Host on Render / Railway / Koyeb / VPS with `.env` environment variables (never commit `.env`!):
```bash
cd backend/paytm-verifier
cp .env.example .env
# Fill GMAIL_APP_PASSWORD & SUPABASE_SERVICE_ROLE_KEY in .env
npm install
npm start
```
Then paste your deployed `https://<your-service>/verify-paytm-payment` URL into **Admin Panel -> Store & Terms -> Paytm Gmail Auto-Verifier URL**.

### Security Guarantees Built In:
1. **Strict Paytm Domain + Auth Check:** Parses actual `<email@domain>` (immune to display-name spoofing) and verifies `@paytm.com` / `@paytmbank.com` plus SPF/DKIM pass in `server.js`.
2. **Authoritative Order Price & Status:** Never trusts client-submitted amounts; reads authoritative price from `customer_orders` cross-checked with `ff_ids`.
3. **Atomic UTR Replay Protection & Inventory Lock:** Uses Postgres `confirm_paytm_order_atomic` RPC with `UNIQUE` `utr` index and row-level `FOR UPDATE` reservation (`available` -> `reserved`).
4. **Concurrency & XSS Protection:** `LockService` in Apps Script + HTML-escaped email receipts.
