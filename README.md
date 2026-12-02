# GamerZone FF — Free Fire ID Marketplace

Free-tier, high-limit production stack built for **GamerZone FF**:

| Layer | Service | Free Tier Limit (Zero Card Required) |
|---|---|---|
| **Web Hosting** | **Firebase Hosting** (Spark Plan) | 10 GB storage, global SSD CDN, free SSL |
| **Database & Auth** | **Supabase** (Free Plan) | 500 MB PostgreSQL, **Unlimited API requests**, 50,000 MAU |
| **Screenshot CDN** | **Cloudinary** (Free Plan) | **25 Credits/month (~25 GB storage/bandwidth)** + auto WebP (`f_auto,q_auto`) |
| **Optional DNS/CDN** | **Cloudflare** (Free Plan) | Unlimited bandwidth, DDoS protection, custom domain SSL |

---

## 1. Local Web Preview (Right Now)
- Double-click **`start-local.bat`** (opens `http://localhost:5500` in your browser), OR run:
  ```powershell
  powershell -NoProfile -ExecutionPolicy Bypass -File ".\start-local.ps1"
  ```
- **Local Demo Admin Passcode:** `gamerzone123` (click **Admin** in header/footer).

---

## 2. Connect Supabase (Database + Secure Admin Login)
1. Create a free project at **supabase.com**.
2. Open **SQL Editor -> New Query**, paste the full contents of **`supabase-schema.sql`**, and click **Run**.
3. Open **Authentication -> Users -> Add User** and create your Admin email & password (so only you can log into the Admin Panel).
4. Open **Project Settings -> API** and copy:
   - **Project URL** (`https://xxxx.supabase.co`)
   - **anon public key**

---

## 3. Connect Cloudinary (High-Limit Screenshot Storage)
1. Create a free account at **cloudinary.com** (25 credits/month free).
2. Go to **Settings -> Upload -> Upload Presets -> Add upload preset**.
3. Set **Signing Mode** to **Unsigned**, give it a name like `gamerzone_unsigned`, and save.
4. Copy your **Cloud Name** (from Dashboard) and **Upload Preset Name**.

---

## 4. Test & Deploy to Firebase Hosting
1. Open your website -> **Admin -> Cloud Setup**, paste your Supabase & Cloudinary details, click **Save & Connect Cloud**, then click **Push Local Data to Supabase** (after signing in with your Supabase Admin email/password).
2. Copy the generated snippet from **Cloud Setup** into **`config.js`**.
3. Update **`.firebaserc`** with your Firebase Project ID (`"default": "your-project-id"`).
4. Install Node.js + Firebase CLI (`npm i -g firebase-tools`), login (`firebase login`), and deploy:
   ```bash
   firebase deploy --only hosting
   ```
5. *(Optional)* Add a custom domain in **Firebase Hosting -> Add custom domain** and route DNS through **Cloudflare** (Free tier) for unlimited CDN caching & DDoS protection.
