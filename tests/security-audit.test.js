'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

function loadBackendHelpers() {
  const src = fs.readFileSync(path.join(ROOT, 'backend', 'paytm-verifier', 'server.js'), 'utf8');
  // Load pure helper functions safely via stubbed require so express/imapflow install isn't required for unit logic
  const noop = () => () => {};
  const expressStub = () => ({ disable: () => {}, use: () => {}, get: () => {}, post: () => {}, listen: () => {} });
  expressStub.json = noop;
  expressStub.text = noop;
  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', '__filename', '__dirname', src);
  fn(
    (id) => {
      if (id === 'dotenv') return { config: () => {} };
      if (id === 'express') return expressStub;
      if (id === 'cors') return noop;
      if (id === 'imapflow') return { ImapFlow: class {} };
      if (id === 'mailparser') return { simpleParser: async () => ({}) };
      if (id === 'nodemailer') return { createTransport: () => ({}) };
      return require(id);
    },
    mod,
    mod.exports,
    path.join(ROOT, 'backend', 'paytm-verifier', 'server.js'),
    path.join(ROOT, 'backend', 'paytm-verifier')
  );
  return mod.exports;
}

function loadDbInSandbox() {
  const storage = new Map();
  const cfgCode = fs.readFileSync(path.join(ROOT, 'config.js'), 'utf8');
  const dbCode = fs.readFileSync(path.join(ROOT, 'db.js'), 'utf8');
  const windowObj = {
    location: { protocol: 'https:' },
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k)
    },
    sessionStorage: { getItem: () => null, setItem: () => {} },
    document: { cookie: '' },
    navigator: { userAgent: 'Test', language: 'en-IN', hardwareConcurrency: 4, platform: 'Win32' },
    screen: { width: 1920, height: 1080, colorDepth: 24 },
    supabase: null
  };
  windowObj.window = windowObj;
  const ctx = vm.createContext({
    window: windowObj,
    localStorage: windowObj.localStorage,
    sessionStorage: windowObj.sessionStorage,
    document: windowObj.document,
    navigator: windowObj.navigator,
    screen: windowObj.screen,
    Intl,
    URL,
    Math,
    Date,
    Set,
    JSON,
    console
  });
  vm.runInContext(cfgCode, ctx);
  vm.runInContext(dbCode, ctx);
  return windowObj.GZDB;
}

test('1. Paytm sender domain validation blocks display-name spoofing & failed auth', () => {
  const h = loadBackendHelpers();
  assert.equal(h.isAllowedPaytmDomain('alerts@paytm.com'), true);
  assert.equal(h.isAllowedPaytmDomain('no-reply@paytmbank.com'), true);
  assert.equal(h.isAllowedPaytmDomain('scammer@gmail.com'), false);
  assert.equal(h.isAllowedPaytmDomain('alerts@evil-paytm.com'), false);

  // Display-name spoof attack
  assert.equal(
    h.isPaytmBusinessEmail(
      { value: [{ address: 'attacker@gmail.com' }] },
      'Paytm Business <attacker@gmail.com>',
      'Payment Received Rs. 3999',
      'Received Rs. 3999 UTR 123456789012',
      'dkim=pass'
    ),
    false
  );

  // SPF/DKIM fail rejection
  assert.equal(
    h.isPaytmBusinessEmail(
      { value: [{ address: 'alerts@paytm.com' }] },
      'Paytm <alerts@paytm.com>',
      'Payment Received',
      'Received Rs. 3999',
      'spf=fail dkim=fail'
    ),
    false
  );

  // Authentic Paytm email passes
  assert.equal(
    h.isPaytmBusinessEmail(
      { value: [{ address: 'alerts@paytm.com' }] },
      'Paytm for Business <alerts@paytm.com>',
      'Payment Received',
      'You received Rs. 3,999.00 UTR 432189012345',
      'dkim=pass spf=pass'
    ),
    true
  );
});

test('2. Paytm amount & UTR extraction and HTML escaping work strictly', () => {
  const h = loadBackendHelpers();
  assert.deepEqual(h.extractInrAmounts('Received ₹3,999.00 from Buyer'), [3999]);
  assert.equal(h.extractPaytmRef('Txn UTR: ab12cd34ef56', 'fallback'), 'AB12CD34EF56');
  assert.equal(h.escHtml('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');
});

test('3. Client db.js strips non-pending statuses unless isAdminAction and blocks SVG uploads', async () => {
  const gzdb = loadDbInSandbox();
  const spoofAttempt = await gzdb.upsertCustomerOrder({
    id: 'ord-test-1',
    order_code: 'ORD-TEST1',
    item_id: 'ff-1',
    item_title: 'Test ID',
    price: 3999,
    status: 'paid'
  });
  assert.equal(spoofAttempt.status, 'pending');

  await assert.rejects(
    () => gzdb.uploadMediaImage({ type: 'image/svg+xml', size: 512, name: 'xss.svg' }),
    /JPG, PNG, WebP, or AVIF/i
  );
  await assert.rejects(
    () => gzdb.uploadMediaImage({ type: 'image/png', size: 15 * 1024 * 1024, name: 'huge.png' }),
    /10 MB/i
  );
});

test('4. Client app.js never directly writes status: "paid" in checkout verifier', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  const start = appSrc.indexOf('async function verifyCurrentPaytmOrder');
  const end = appSrc.indexOf('function hydrateSettingsForm');
  const fnBody = appSrc.slice(start, end);
  assert.equal(/status\s*:\s*['"]paid['"]/i.test(fnBody), false);
  assert.equal(/loadStoreState\s*\(/.test(fnBody), true);
});

test('5. Supabase schema enforces admin allowlist, pending-only public orders, atomic UTR lock & search_path', () => {
  const sql = fs.readFileSync(path.join(ROOT, 'supabase-schema.sql'), 'utf8');
  assert.equal(/create table if not exists public\.admin_users/i.test(sql), true);
  assert.equal(/create or replace function public\.is_admin\(\)/i.test(sql), true);
  assert.equal(/to authenticated using \(true\)/i.test(sql), false);
  assert.equal(/create policy "Public read customer_orders"/i.test(sql), false);
  assert.equal(/create policy "Public update visitor_devices"/i.test(sql), false);
  assert.equal(/idx_customer_orders_utr_unique/i.test(sql), true);
  assert.equal(/confirm_paytm_order_atomic/i.test(sql), true);
  assert.equal(/UTR_REPLAY_DETECTED/.test(sql), true);
  assert.equal(/set status = 'reserved'/i.test(sql), true);

  const sqlNoComments = sql.replace(/--.*$/gm, '');
  const secDefCount = (sqlNoComments.match(/security definer/gi) || []).length;
  const searchPathCount = (sqlNoComments.match(/set search_path = public/gi) || []).length;
  assert.equal(secDefCount > 0 && searchPathCount === secDefCount, true);
});

test('6. DOM IDs in app.js match index.html and Firebase headers/ignores are configured', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const js = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  const fb = JSON.parse(fs.readFileSync(path.join(ROOT, 'firebase.json'), 'utf8'));

  const htmlIds = new Set([...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));
  const jsIds = new Set([
    ...[...js.matchAll(/getElementById\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]),
    ...[...js.matchAll(/\$\(\s*['"]#([a-zA-Z0-9_-]+)['"]\s*\)/g)].map((m) => m[1])
  ]);
  const dynamicIds = new Set([
    'detailMainImg',
    'copyIdSummaryBtn',
    'removeProofImgBtn',
    'customerOpenOrdersBtn',
    'customerBrowseIdsBtn',
    'customerSwitchLoginBtn',
    'customerSignOutBtn',
    'ordersPromptLoginBtn'
  ]);
  const missing = [...jsIds].filter((id) => !htmlIds.has(id) && !dynamicIds.has(id));
  assert.deepEqual(missing, []);

  assert.equal(html.includes('integrity="sha384-'), true);
  assert.equal(fb.hosting.ignore.includes('backups/**'), true);
  assert.equal(fb.hosting.ignore.includes('backend/**'), true);
  assert.equal(fb.hosting.ignore.includes('tests/**'), true);

  const hdrs = Object.fromEntries(fb.hosting.headers[0].headers.map((h) => [h.key, h.value]));
  assert.equal(hdrs['X-Frame-Options'], 'DENY');
  assert.equal(hdrs['X-Content-Type-Options'], 'nosniff');
  assert.ok(hdrs['Content-Security-Policy'].includes("frame-ancestors 'none'"));
});

test('7. Zero private secrets exist in frontend, backend, SQL, or config files', () => {
  const checkFiles = [
    'index.html',
    'styles.css',
    'app.js',
    'db.js',
    'config.js',
    'demo-assets.js',
    'firebase.json',
    'supabase-schema.sql',
    'backend/paytm-verifier/server.js',
    'backend/paytm-verifier/google-apps-script.js',
    'backend/paytm-verifier/.env.example',
    'backend/paytm-verifier/README.md'
  ];
  for (const rel of checkFiles) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.equal(/xlgd|sb_secret_|-----BEGIN PRIVATE KEY-----/i.test(content), false, `Secret found in ${rel}`);
  }
});

test('8. High-level Admin Auth isolation, salted PIN/MFA, URL sanitization & strict DB/CSP rules', () => {
  const dbSrc = fs.readFileSync(path.join(ROOT, 'db.js'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  const sql = fs.readFileSync(path.join(ROOT, 'supabase-schema.sql'), 'utf8');
  const fb = JSON.parse(fs.readFileSync(path.join(ROOT, 'firebase.json'), 'utf8'));

  // Zero hardcoded fallback admin passcode in frontend files
  assert.equal(/gamerzone123/i.test(dbSrc), false);
  assert.equal(/gamerzone123/i.test(appSrc), false);

  // Strict server JWT + MFA + salted PIN + isolated Admin email check
  assert.equal(/verifyAdminServerAuth/.test(dbSrc), true);
  assert.equal(/assertAdminWriteSession/.test(dbSrc), true);
  assert.equal(/ADMIN_PIN_SALT_KEY/.test(appSrc), true);
  assert.equal(/verifyAdminMfaTotp/.test(appSrc), true);
  assert.equal(/if\s*\(\s*isAdminEmail\(rawId\)\s*\)/.test(appSrc), true);

  // URL sanitization blocks XSS protocols & SVG data URLs
  const gzdb = loadDbInSandbox();
  assert.equal(gzdb.sanitizeMediaUrl('javascript:alert(1)'), '');
  assert.equal(gzdb.sanitizeMediaUrl('data:image/svg+xml;base64,PHN2Zz4='), '');
  assert.equal(gzdb.sanitizeMediaUrl('https://gamerzone-ff.web.app/assets/hero.jpg'), 'https://gamerzone-ff.web.app/assets/hero.jpg');

  // Postgres schema drops direct public INSERT on customer_orders & rate-limits QR orders
  assert.equal(/create policy "Public create pending customer_orders"/i.test(sql), false);
  assert.equal(/revoke all on public\.admin_users from anon, authenticated/i.test(sql), true);
  assert.equal(/v_recent_pending\s*>=\s*5/.test(sql), true);

  // Strict HTTP security headers
  const hdrs = Object.fromEntries(fb.hosting.headers[0].headers.map((h) => [h.key, h.value]));
  assert.equal(hdrs['Cross-Origin-Opener-Policy'], 'same-origin-allow-popups');
  assert.equal(hdrs['X-Permitted-Cross-Domain-Policies'], 'none');
  assert.ok(hdrs['Content-Security-Policy'].includes("form-action 'self'"));
});
