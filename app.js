(function (global) {
  'use strict';

  const {
    getCloudStatus,
    getDefaultState,
    loadStoreState,
    saveStoreState,
    upsertIdListing,
    deleteIdListing,
    upsertDealProof,
    deleteDealProof,
    saveSiteSettings,
    addTermRule,
    deleteTermRule,
    syncStateToSupabase,
    sanitizeMediaUrl,
    getSupabaseSession,
    verifyAdminServerAuth,
    signInAdminSupabase,
    signOutAdminSupabase,
    signOutAllAdminSessions,
    getAdminMfaStatus,
    enrollAdminMfaTotp,
    verifyAdminMfaTotp,
    disableAdminMfaTotp,
    uploadMediaImage,
    getOrCreateDeviceId,
    detectVisitorGeo,
    pingVisitorAndLog,
    checkDeviceBoundAccount,
    bindDeviceAccount,
    unbindDeviceAccount,
    fetchAdminLiveAnalytics,
    getTrackingSetupSql,
    loadCustomerOrders,
    createPendingCustomerOrder,
    upsertCustomerOrder,
    deleteCustomerOrder
  } = global.GZDB;
  const { makeIdBannerSvg, makeProofBannerSvg } = global.GZAssets;

  const SESSION_AUTH_KEY = 'gz_admin_unlocked_v1';
  const SESSION_PIN_OK_KEY = 'gz_admin_pin_ok_v1';
  const ADMIN_PIN_HASH_KEY = 'gz_admin_pin_hash_v1';
  const ADMIN_PIN_SALT_KEY = 'gz_admin_pin_salt_v1';
  const AUTH_GUARD_KEY = 'gz_auth_guard_v1';
  const ANALYTICS_KEY = 'gz_analytics_v1';
  const QUICK_CUSTOMER_KEY = 'gz_quick_customer_v1';
  const ADMIN_ALLOWLIST = ['alokbarman135577@gmail.com', 'alokkumar130325@gmail.com'];

  let state = null;
  let currentDeviceId = '';
  let currentGeo = { state: 'Unknown', city: '', country: 'India' };
  let analyticsRefreshTimer = null;
  let analyticsRange = '1d';
  let authMode = 'signin';
  let currentCustomer = null;
  let pendingAdminStep2 = false;
  let pendingAdminMfa = null;
  let pendingAdminMfaEnrollId = '';
  let adminIdleTimer = null;
  let adminWatchdogTimer = null;
  let lockoutTicker = null;
  let activeIdFilter = 'all';
  let activeProofFilter = 'all';
  let adminStatusFilter = 'all';
  let adminOrderFilter = 'all';
  let searchQuery = '';
  let sortMode = 'featured';
  let pendingCoverImage = '';
  let pendingGalleryImages = [];
  let pendingProofImage = '';
  let activeCheckoutOrder = null;
  let payVerifyPollTimer = null;

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isAdminEmail(email) {
    return ADMIN_ALLOWLIST.includes(String(email || '').trim().toLowerCase());
  }

  function safeUrl(rawUrl, { fallback = '', allowDataImage = true } = {}) {
    if (typeof sanitizeMediaUrl === 'function') {
      return sanitizeMediaUrl(rawUrl, { fallback, allowDataImage });
    }
    const v = String(rawUrl || '').trim();
    if (!v || /^(javascript|vbscript|data:text|data:image\/svg)/i.test(v)) return fallback;
    return v;
  }

  function formatINR(num) {
    const n = Number(num) || 0;
    return '₹' + n.toLocaleString('en-IN');
  }

  function showToast(message, type = 'info') {
    const stack = $('#toastStack');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    stack.appendChild(toast);
    setTimeout(() => toast.remove(), 3400);
  }

  function normalizeWhatsAppPhone(raw) {
    const digits = String(raw || '919211914305').replace(/\D/g, '');
    if (digits.length === 10) return '91' + digits;
    return digits || '919211914305';
  }

  function buildWhatsAppUrl(item) {
    const phone = normalizeWhatsAppPhone(state.settings.whatsapp);
    const msg = item
      ? `Hi GamerZone FF! I want to buy/inspect ID ${item.code}: "${item.title}" (${formatINR(item.price)}). Is it available?`
      : 'Hi GamerZone FF! I want to inquire about buying a Free Fire ID.';
    return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
  }

  function buildSellWhatsAppUrl() {
    const phone = normalizeWhatsAppPhone(state.settings.whatsapp);
    const msg = 'Hi GamerZone FF! I want to SELL my Free Fire ID. Please share valuation & deal process.';
    return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
  }

  function extractYouTubeId(input) {
    const raw = String(input || '').trim();
    if (!raw) return '';
    const patterns = [
      /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/|youtube\.com\/embed\/|youtube\.com\/live\/)([a-zA-Z0-9_-]{11})/,
      /[?&]v=([a-zA-Z0-9_-]{11})/
    ];
    for (const re of patterns) {
      const m = raw.match(re);
      if (m && m[1]) return m[1];
    }
    return '';
  }

  function extractYouTubeThumbId(imgUrl) {
    const m = String(imgUrl || '').match(/i\.ytimg\.com\/vi\/([a-zA-Z0-9_-]{11})\//);
    return m ? m[1] : '';
  }

  function getYouTubeThumbUrl(videoId, quality = 'maxresdefault') {
    return `https://i.ytimg.com/vi/${videoId}/${quality}.jpg`;
  }

  function getStatusMeta(status) {
    if (status === 'sold') return { label: 'SOLD', cls: 'status-sold' };
    if (status === 'reserved') return { label: 'RESERVED', cls: 'status-reserved' };
    return { label: 'AVAILABLE', cls: 'status-available' };
  }

  function getProofTypeLabel(type) {
    if (type === 'payment') return 'Payment Proof';
    if (type === 'handover') return 'Handover';
    return 'Buyer Review';
  }

  async function sha256Hex(str) {
    const buf = new TextEncoder().encode(str);
    const hash = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(hash))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  function getAuthGuard() {
    try {
      const raw = localStorage.getItem(AUTH_GUARD_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      // Ignore storage error
    }
    return { fails: 0, lockedUntil: 0, lockLevel: 0 };
  }

  function saveAuthGuard(g) {
    try {
      localStorage.setItem(AUTH_GUARD_KEY, JSON.stringify(g));
    } catch {
      // Ignore storage error
    }
  }

  function clearAuthFailures() {
    saveAuthGuard({ fails: 0, lockedUntil: 0, lockLevel: 0 });
    $('#authLockoutBanner')?.classList.add('hidden');
    if ($('#adminLoginSubmitBtn')) $('#adminLoginSubmitBtn').disabled = false;
    if (lockoutTicker) {
      clearInterval(lockoutTicker);
      lockoutTicker = null;
    }
  }

  function refreshLockoutUI() {
    const g = getAuthGuard();
    const banner = $('#authLockoutBanner');
    const submitBtn = $('#adminLoginSubmitBtn');
    const now = Date.now();

    if (g.lockedUntil && g.lockedUntil > now) {
      const secs = Math.ceil((g.lockedUntil - now) / 1000);
      if (banner) {
        banner.textContent = `Security Lockout: Too many failed attempts. Retry in ${secs}s.`;
        banner.classList.remove('hidden');
      }
      if (submitBtn) submitBtn.disabled = true;
      if (!lockoutTicker) {
        lockoutTicker = setInterval(refreshLockoutUI, 1000);
      }
      return true;
    }

    if (lockoutTicker) {
      clearInterval(lockoutTicker);
      lockoutTicker = null;
    }
    banner?.classList.add('hidden');
    if (submitBtn) submitBtn.disabled = false;
    return false;
  }

  function generatePinSalt() {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  async function saveSaltedAdminPin(pinVal) {
    const salt = generatePinSalt();
    const hash = await sha256Hex(`GZ_SALT_${salt}_${pinVal}`);
    localStorage.setItem(ADMIN_PIN_SALT_KEY, salt);
    localStorage.setItem(ADMIN_PIN_HASH_KEY, hash);
    sessionStorage.setItem(SESSION_PIN_OK_KEY, '1');
  }

  async function verifyStoredAdminPin(pinVal) {
    const savedHash = localStorage.getItem(ADMIN_PIN_HASH_KEY);
    if (!savedHash) return false;
    const salt = localStorage.getItem(ADMIN_PIN_SALT_KEY);
    if (salt) {
      const saltedHash = await sha256Hex(`GZ_SALT_${salt}_${pinVal}`);
      return saltedHash === savedHash;
    }
    const legacyHash = await sha256Hex('GZ_BATCAVE_' + pinVal);
    if (legacyHash === savedHash) {
      await saveSaltedAdminPin(pinVal);
      return true;
    }
    return false;
  }

  function recordFailedAttempt(isAdminTarget = false) {
    const g = getAuthGuard();
    g.fails = (Number(g.fails) || 0) + 1;
    if (g.fails >= 3) {
      g.lockLevel = (Number(g.lockLevel) || 0) + 1;
      const lockMs = g.lockLevel >= 3 ? 900000 : g.lockLevel === 2 ? 300000 : 60000;
      g.lockedUntil = Date.now() + lockMs;
      g.fails = 0;
      if (isAdminTarget) {
        trackEvent('security_alert', `Admin lockout triggered (${Math.round(lockMs / 60000) || 1}m)`);
      }
    }
    saveAuthGuard(g);
    refreshLockoutUI();
  }

  async function isAdminAuthorized({ liveServer = false } = {}) {
    const { hasSupabase } = getCloudStatus();
    if (hasSupabase) {
      const session = await getSupabaseSession();
      if (!session || !session.user) return false;
      const email = String(session.user.email || '').toLowerCase();
      if (!isAdminEmail(email)) return false;

      if (liveServer) {
        const srv = await verifyAdminServerAuth(ADMIN_ALLOWLIST);
        if (!srv || !srv.authorized) return false;
      }

      const pinHash = localStorage.getItem(ADMIN_PIN_HASH_KEY);
      if (pinHash && sessionStorage.getItem(SESSION_PIN_OK_KEY) !== '1') {
        return false;
      }
      return true;
    }
    const localPin = localStorage.getItem(ADMIN_PIN_HASH_KEY);
    return Boolean(localPin && sessionStorage.getItem(SESSION_AUTH_KEY) === '1');
  }

  function resetAdminIdleTimer() {
    if (adminIdleTimer) clearTimeout(adminIdleTimer);
    if ($('#adminView')?.classList.contains('hidden')) return;
    adminIdleTimer = setTimeout(async () => {
      sessionStorage.removeItem(SESSION_AUTH_KEY);
      sessionStorage.removeItem(SESSION_PIN_OK_KEY);
      await signOutAdminSupabase();
      closeAdminConsole();
      await updateAuthUI();
      showToast('Admin session auto-locked after 10 min inactivity.', 'info');
    }, 10 * 60 * 1000);
  }

  function startAdminWatchdog() {
    if (adminWatchdogTimer) clearInterval(adminWatchdogTimer);
    adminWatchdogTimer = setInterval(async () => {
      if ($('#adminView')?.classList.contains('hidden')) return;
      const ok = await isAdminAuthorized({ liveServer: true });
      if (!ok) {
        sessionStorage.removeItem(SESSION_AUTH_KEY);
        sessionStorage.removeItem(SESSION_PIN_OK_KEY);
        closeAdminConsole();
        await updateAuthUI();
        showToast('Security Check: Admin session expired or revoked. Please sign in again.', 'error');
      }
    }, 60000);
  }

  async function updateAuthUI() {
    const headerLabel = $('#headerAuthLabel');
    const mobileLabel = $('#mobileAuthLabel');
    const adminAuthed = await isAdminAuthorized();

    if (adminAuthed) {
      if (headerLabel) headerLabel.textContent = 'Admin Panel';
      if (mobileLabel) mobileLabel.textContent = 'Admin';
      return;
    }

    if (currentCustomer) {
      const rawName = currentCustomer.displayName || (currentCustomer.email || '').split('@')[0] || 'Account';
      const shortName = rawName.length > 12 ? rawName.slice(0, 12) + '…' : rawName;
      if (headerLabel) headerLabel.textContent = shortName;
      if (mobileLabel) mobileLabel.textContent = 'Account';
      return;
    }

    if (headerLabel) headerLabel.textContent = 'Login';
    if (mobileLabel) mobileLabel.textContent = 'Login';
  }

  /* ===================== STOREFRONT RENDERING ===================== */

  function renderHeaderAndSettings() {
    if ($('#heroTagline')) $('#heroTagline').textContent = state.settings.tagline;

    const waHref = buildWhatsAppUrl(null);
    const waPhone = normalizeWhatsAppPhone(state.settings.whatsapp);
    const supportEmail = state.settings.email || 'alokbarman135577@gmail.com';
    const footerWa = $('#footerWaLink');
    if (footerWa) {
      footerWa.textContent = `Official Desk (+${waPhone})`;
    }
    const emailEl = $('#footerEmailLink');
    if (emailEl) {
      emailEl.href = `mailto:${supportEmail}`;
      emailEl.textContent = `Email: ${supportEmail}`;
    }
    if ($('#deskWaNumberDisplay')) $('#deskWaNumberDisplay').textContent = `+${waPhone}`;
    if ($('#deskEmailDisplay')) $('#deskEmailDisplay').textContent = supportEmail;
    if ($('#deskDirectWaLink')) $('#deskDirectWaLink').href = waHref;
    if ($('#deskDirectEmailLink')) $('#deskDirectEmailLink').href = `mailto:${supportEmail}`;
    $('#currentYear').textContent = new Date().getFullYear();

    // Update Category Quick Card Counts
    const evoCnt = state.ids.filter((x) => x.category === 'evo' || (x.evoGuns || []).some((g) => /max/i.test(g))).length;
    const rareCnt = state.ids.filter((x) => x.category === 'rare').length;
    const proCnt = state.ids.filter((x) => x.category === 'pro').length;
    const budgetCnt = state.ids.filter((x) => x.price < 2000).length;
    if ($('#catCountEvo')) $('#catCountEvo').textContent = evoCnt;
    if ($('#catCountRare')) $('#catCountRare').textContent = rareCnt;
    if ($('#catCountPro')) $('#catCountPro').textContent = proCnt;
    if ($('#catCountBudget')) $('#catCountBudget').textContent = budgetCnt;
  }

  const STORE_PAGES = ['home', 'proofs', 'ids', 'process', 'terms', 'sell', 'contact'];
  const TOPIC_ID_ROUTES = {
    '/available-ids': {
      filter: 'all',
      title: 'Free Fire ID Buy Online India — Verified FF Account Store | GamerZone FF',
      desc: 'Free Fire ID buy karna hai? Buy verified FF accounts online in India at GamerZone FF — clean bind transfer, instant UPI pay & live handover.',
      keywords: 'Free Fire ID Buy, FF ID Buy, Buy FF ID, Buy Free Fire ID, Buy FF Account, Free Fire Account Buy, FF Account Buy, Free Fire Buy, FF Buy, Free Fire ID Buy Online, FF ID Buy Online, Free Fire ID Purchase, Free Fire Account for Sale, FF ID For Sale, Free Fire ID Buy India, Buy Free Fire Account India, Free Fire ID Online Shopping, Best Free Fire ID Buy Website, Trusted Free Fire ID Shop, Free Fire ID Sale India, Free Fire ID Kharidna Hai, Free Fire ID Kaha Milegi, Free Fire ID Buy Karna Hai, FF ID Kharidne Ki Website, Free Fire ID Online Kharido, Free Fire Ki ID Buy, Free Fire ID Kaise Kharide, Free Fire Max ID Buy, Indian Server Free Fire ID Buy',
      kicker: 'BUY VERIFIED FREE FIRE IDS ONLINE INDIA',
      headingHtml: 'BUY VERIFIED <span class="grad-emerald-gold">FREE FIRE IDS</span>',
      subtitle: 'Free Fire ID online kharidne ke liye trusted Indian server store — clean bind handover aur Paytm UPI QR payment.'
    },
    '/cheap-free-fire-id': {
      filter: 'budget',
      title: 'Cheap Free Fire ID Buy Under 100, 200, 500, 1000 & 2000 | GamerZone FF',
      desc: 'Sasti Free Fire ID chahiye? Browse best cheap Free Fire IDs under ₹500, ₹1000 & ₹2000 in India with verified bind transfer and real payment proofs.',
      keywords: 'Free Fire ID Buy Under 100, Free Fire ID Buy Under 200, Free Fire ID Under 500, Free Fire ID Under 1000, Free Fire ID Under 2000, Cheap Free Fire ID Buy, Low Price Free Fire ID, Best Free Fire ID Under 500, FF ID Under 500, FF ID Under 1000, FF ID Under 2000, Cheap FF ID, FF Account Under 1000, FF ID Price, Sasti Free Fire ID, Free Fire ID Kitne Ki Hai, FF ID Sasti Chahiye',
      kicker: 'BUDGET & LOW PRICE FF ACCOUNTS',
      headingHtml: 'CHEAP FREE FIRE IDS <span class="grad-emerald-gold">UNDER ₹500 – ₹2000</span>',
      subtitle: 'Low price aur sasti Free Fire ID deals (Under ₹500, ₹1000, ₹2000) clean bind aur live proof ke saath.'
    },
    '/evo-gun-free-fire-id': {
      filter: 'evo',
      title: 'Evo Gun Free Fire ID Buy — Cobra MP40, Blue Flame Draco & High Level | GamerZone FF',
      desc: 'Buy Free Fire Evo Gun Max IDs in India: Cobra MP40 ID, AK Blue Flame Draco ID, Level 70+ high level accounts & rare gun skins with verified transfer.',
      keywords: 'Free Fire ID With Evo Guns, Free Fire ID With Rare Gun Skins, Free Fire High Level ID Buy, Free Fire Level 70 ID Buy, High Level FF ID, FF ID With Evo Gun, Cobra MP40 ID Buy, Evo Gun ID Buy, Free Fire Evo Gun Account, Blue Flame Draco ID Buy, AK Blue Flame Draco ID, MP40 Cobra ID, All Evo Gun ID Buy, Free Fire Max ID Buy, Indian Server Free Fire ID Buy',
      kicker: 'EVO GUN MAX & HIGH LEVEL VAULTS',
      headingHtml: 'EVO GUN MAX &amp; <span class="grad-emerald-gold">COBRA MP40 FF IDS</span>',
      subtitle: 'All Evo Gun Max IDs, AK Blue Flame Draco, Cobra MP40 aur Level 70+ High Level Indian server accounts.'
    },
    '/rare-bundle-free-fire-id': {
      filter: 'rare',
      title: 'Rare Bundle Free Fire ID Buy — Sakura, Hip Hop, Red Criminal & Old IDs | GamerZone FF',
      desc: 'Buy OG Sakura Bundle, Hip Hop Bundle, Red/Blue/Yellow/Green Criminal, All Emotes & 7–8 Years Old rare Free Fire IDs safely at GamerZone FF.',
      keywords: 'Free Fire ID With Rare Bundles, Free Fire ID With All Emotes, Free Fire Old ID Buy, Free Fire 7 Years Old ID, Free Fire 8 Years Old ID, Free Fire Rare Account Buy, Old FF ID Buy, Rare FF ID Buy, FF ID With All Emotes, FF ID With Rare Bundles, Sakura Bundle ID Buy, Hip Hop Bundle ID Buy, Red Criminal ID Buy, Blue Criminal ID Buy, Yellow Criminal ID Buy, Green Criminal ID Buy, Rare Bundle Free Fire ID, Free Fire Rare Collection ID',
      kicker: 'OG SAKURA, CRIMINAL & OLD RARE COLLECTIONS',
      headingHtml: 'RARE BUNDLE &amp; <span class="grad-emerald-gold">SAKURA / CRIMINAL IDS</span>',
      subtitle: 'Sakura, Hip Hop, Red/Blue/Yellow/Green Criminal bundles, All Emotes aur 7–8 years old rare Free Fire accounts.'
    }
  };
  const PAGE_ROUTES = {
    home: { path: '/', title: 'GamerZone FF — Free Fire ID Buy & Sell Store India', desc: 'India\'s trusted Free Fire ID Shop & Marketplace. Buy or sell verified FF accounts including cheap IDs under ₹500–₹2000, Evo Gun Max (Cobra MP40, Blue Flame Draco), and rare Sakura, Hip Hop & Criminal bundles.', keywords: 'Free Fire, Free Fire ID, FF ID, FF Account, FF Shop, FF Store, FF ID Shop, FF ID Store, Free Fire Market, Free Fire Account, Free Fire ID Website, Best Free Fire ID Buy Website, Trusted Free Fire ID Shop, Free Fire ID Marketplace, FF ID Shop India, FF ID Website India, GamerZone FF' },
    ids: { path: '/available-ids', title: TOPIC_ID_ROUTES['/available-ids'].title, desc: TOPIC_ID_ROUTES['/available-ids'].desc, keywords: TOPIC_ID_ROUTES['/available-ids'].keywords },
    proofs: { path: '/deal-proofs', title: 'Customer Deal Proofs & Handover Videos | GamerZone FF', desc: 'Watch real customer Free Fire ID handover videos, UPI payment proofs, and verified buyer vouches on GamerZone FF — India’s trusted FF ID Shop.', keywords: 'Trusted Free Fire ID Shop, Free Fire ID Video Proof, Free Fire ID Handover Proof, FF ID Store Reviews, GamerZone FF Proofs' },
    sell: { path: '/sell-id', title: 'Free Fire ID Sell Online India — Sell Your FF Account for Cash | GamerZone FF', desc: 'Apni Free Fire ID bechna hai? Get instant Free Fire account selling price & sell your FF ID online safely to trusted buyers in India via GamerZone FF.', keywords: 'Free Fire ID Sell, FF ID Sell, Sell FF ID, Sell Free Fire ID, Sell Free Fire Account, Free Fire Account Sell, FF Account Sell, Free Fire Sell, FF Sell, FF ID Sell Online, Free Fire ID Selling Website, Free Fire ID Sell India, Sell My Free Fire ID, Free Fire Account Selling Price, Free Fire ID Buyer, Free Fire ID Bechna Hai, Free Fire ID Sell Karne Ki Website, Free Fire Ki ID Sell' },
    process: { path: '/how-it-works', title: 'Free Fire ID Kaise Kharide — Safe Escrow Process | GamerZone FF', desc: 'Learn step-by-step Free Fire ID kaise kharide aur beche safely in India with live lobby check, clean bind transfer & escrow support.', keywords: 'Free Fire ID Kaise Kharide, Safe Free Fire ID Escrow, FF ID Transfer Process, Clean Bind Free Fire ID' },
    terms: { path: '/terms', title: 'Buyer Safety Rules & Escrow Terms | GamerZone FF', desc: 'Official buyer protection, clean bind policy, and anti-scam terms and conditions at GamerZone FF Marketplace.', keywords: 'GamerZone FF Terms, Free Fire ID Buyer Protection, Escrow Policy, Clean Bind Policy' },
    contact: { path: '/contact', title: 'Contact Official WhatsApp Seller Desk | GamerZone FF', desc: 'Connect directly with GamerZone FF Official WhatsApp Desk (+91 9211914305) for verified Free Fire ID buy, sell & price valuation.', keywords: 'GamerZone FF Contact, Free Fire ID Seller WhatsApp, FF ID Buyer Support India, FF ID Price Inquiry' }
  };
  const PATH_ALIAS_MAP = {
    '': 'home',
    home: 'home',
    ids: 'ids',
    'available-ids': 'ids',
    'buy-ff-id': 'ids',
    'cheap-free-fire-id': 'ids',
    'evo-gun-free-fire-id': 'ids',
    'rare-bundle-free-fire-id': 'ids',
    proofs: 'proofs',
    'deal-proofs': 'proofs',
    sell: 'sell',
    'sell-id': 'sell',
    process: 'process',
    'how-it-works': 'process',
    terms: 'terms',
    contact: 'contact'
  };
  let activeStorePage = 'home';

  function getActiveTopicPath(target) {
    if (target !== 'ids') return (PAGE_ROUTES[target] && PAGE_ROUTES[target].path) || '/';
    const slug = '/' + (window.location.pathname || '/').replace(/^\/+|\/+$/g, '').toLowerCase();
    return TOPIC_ID_ROUTES[slug] ? slug : '/available-ids';
  }

  function resolveRouteTarget() {
    const hashSlug = (window.location.hash || '').replace(/^#\/?/, '').trim().toLowerCase();
    if (hashSlug === 'admin') return 'admin';
    if (STORE_PAGES.includes(hashSlug)) return hashSlug;
    if (PATH_ALIAS_MAP[hashSlug]) return PATH_ALIAS_MAP[hashSlug];

    const pathSlug = (window.location.pathname || '/').replace(/^\/+|\/+$/g, '').toLowerCase();
    if (pathSlug === 'admin') return 'admin';
    return PATH_ALIAS_MAP[pathSlug] || 'home';
  }

  function applyPageSeoMeta(target, customTopicPath = '') {
    const topicMeta = customTopicPath && TOPIC_ID_ROUTES[customTopicPath] ? TOPIC_ID_ROUTES[customTopicPath] : null;
    const meta = topicMeta || PAGE_ROUTES[target] || PAGE_ROUTES.home;
    const canonPath = customTopicPath || meta.path || '/';
    document.title = meta.title;
    const descEl = document.querySelector('meta[name="description"]');
    if (descEl) descEl.setAttribute('content', meta.desc);
    const kwEl = document.querySelector('meta[name="keywords"]');
    if (kwEl && meta.keywords) kwEl.setAttribute('content', meta.keywords);
    const canonEl = document.querySelector('link[rel="canonical"]');
    if (canonEl) canonEl.setAttribute('href', `https://gamerzoneid.store${canonPath}`);
    if (target === 'ids') {
      const tInfo = topicMeta || TOPIC_ID_ROUTES['/available-ids'];
      if ($('#idsPageKicker')) $('#idsPageKicker').textContent = tInfo.kicker;
      if ($('#idsPageHeading')) $('#idsPageHeading').innerHTML = tInfo.headingHtml;
      if ($('#idsPageSubtitle')) $('#idsPageSubtitle').textContent = tInfo.subtitle;
    }
  }

  function applyTopicCatalogFilter(topicPath) {
    const tInfo = TOPIC_ID_ROUTES[topicPath];
    if (!tInfo || !state) return;
    activeIdFilter = tInfo.filter || 'all';
    $$('#idFilterChips .chip').forEach((c) => c.classList.toggle('active', c.dataset.filter === activeIdFilter));
    $$('#categoryQuickGrid .cat-quick-card').forEach((c) => c.classList.toggle('active', c.dataset.quickCat === activeIdFilter));
    renderIdsGrid();
  }

  function navigateStorePage(pageName, updateUrl = true, customTopicPath = '') {
    const target = STORE_PAGES.includes(pageName) ? pageName : 'home';
    activeStorePage = target;
    const resolvedTopic = target === 'ids' ? (customTopicPath || getActiveTopicPath(target)) : '';

    if (!$('#adminView').classList.contains('hidden')) {
      closeAdminConsole();
    }

    $$('.store-page').forEach((sec) => {
      const match = sec.dataset.storePage === target;
      sec.classList.toggle('hidden', !match);
      if (match) sec.classList.add('is-visible');
    });

    $$('.desktop-nav .nav-link').forEach((a) => a.classList.toggle('active', a.dataset.section === target));
    $$('#mobilePageBar .mp-tab').forEach((b) => b.classList.toggle('active', b.dataset.section === target));
    $$('#mobileBottomNav .mobile-nav-item[data-section]').forEach((item) => {
      item.classList.toggle('active', item.dataset.section === target);
    });

    applyPageSeoMeta(target, resolvedTopic);
    if (resolvedTopic && TOPIC_ID_ROUTES[resolvedTopic] && (customTopicPath || !updateUrl)) {
      applyTopicCatalogFilter(resolvedTopic);
    }

    if (updateUrl) {
      const nextPath = resolvedTopic || (PAGE_ROUTES[target] && PAGE_ROUTES[target].path) || '/';
      if (window.location.pathname !== nextPath || window.location.hash) {
        try {
          history.pushState({ page: target, topicPath: resolvedTopic }, '', nextPath);
        } catch {
          window.location.hash = `#${target}`;
        }
      }
    }

    window.scrollTo(0, 0);
    if (typeof observeScrollCards === 'function') observeScrollCards();
    trackEvent('page_view', `Page: ${resolvedTopic || target}`);
  }

  function loadAnalytics() {
    try {
      const raw = localStorage.getItem(ANALYTICS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          pageViews: Number(parsed.pageViews) || 0,
          proofViews: Number(parsed.proofViews) || 0,
          idViews: parsed.idViews && typeof parsed.idViews === 'object' ? parsed.idViews : {},
          waClicks: parsed.waClicks && typeof parsed.waClicks === 'object' ? parsed.waClicks : {}
        };
      }
    } catch {
      // Ignore storage error
    }
    return { pageViews: 0, proofViews: 0, idViews: {}, waClicks: {} };
  }

  function saveAnalytics(data) {
    try {
      localStorage.setItem(ANALYTICS_KEY, JSON.stringify(data));
    } catch {
      // Ignore quota error
    }
  }

  function formatTimeAgo(ts) {
    const diff = Math.max(0, Math.floor((Date.now() - (Number(ts) || Date.now())) / 1000));
    if (diff < 15) return 'Just now';
    if (diff < 60) return `${diff}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  }

  function trackEvent(type, detail = '') {
    const an = loadAnalytics();
    if (type === 'page_view') an.pageViews += 1;
    if (type === 'proof_view') an.proofViews += 1;
    if (type === 'id_view' && detail) an.idViews[detail] = (an.idViews[detail] || 0) + 1;
    if (type === 'wa_click' && detail) an.waClicks[detail] = (an.waClicks[detail] || 0) + 1;
    saveAnalytics(an);

    const actionLabels = {
      page_view: 'Opened Storefront',
      id_view: detail ? `Inspecting ID ${detail}` : 'Inspecting ID',
      proof_view: 'Viewing Deal Proof',
      wa_click: detail ? `Clicked WhatsApp (${detail})` : 'Clicked WhatsApp',
      filter_ids: detail ? `Filtered IDs: ${detail}` : 'Filtering IDs',
      filter_proofs: detail ? `Filtered Proofs: ${detail}` : 'Filtering Proofs',
      search: detail ? `Searched: "${detail}"` : 'Searching IDs',
      open_login: 'Opened Login Modal',
      open_orders: 'Viewing My Orders',
      open_contact_desk: 'Opened Seller Desk',
      open_sell_modal: 'Opened Sell ID Form',
      sell_valuation_submit: detail ? `Sell Valuation (${detail})` : 'Submitted Sell Valuation',
      checkout_open: detail ? `Opened UPI Pay (${detail})` : 'Opened UPI Checkout',
      qr_generated: detail ? `Generated QR (${detail})` : 'Generated Payment QR',
      payment_verified: detail ? `Payment Verified (${detail})` : 'Payment Verified',
      security_alert: detail ? `Security Alert: ${detail}` : 'Security Alert',
      ai_chat_open: 'Opened AI Store Assistant',
      ai_chat_query: detail ? `AI Chat: "${detail}"` : 'AI Store Chat Query'
    };
    const label = actionLabels[type] || type;
    if (currentDeviceId) {
      pingVisitorAndLog(currentDeviceId, currentGeo, label, detail, type === 'page_view');
    }

    try {
      if (global.firebase && global.firebase.apps && global.firebase.apps.length && global.firebase.analytics) {
        global.firebase.analytics().logEvent(type, detail ? { item_id: detail } : {});
      }
    } catch {
      // Ignore optional Firebase analytics errors
    }
  }

  function calcDiscountPct(price, originalPrice) {
    if (!originalPrice || originalPrice <= price) return 0;
    return Math.round(((originalPrice - price) / originalPrice) * 100);
  }

  function renderHeroSpotlight() {
    const container = $('#heroSpotlight');
    const featured =
      state.ids.find((x) => x.featured && x.status === 'available') ||
      state.ids.find((x) => x.status === 'available') ||
      state.ids[0];

    if (!featured) {
      container.innerHTML = '';
      return;
    }

    const thumb = (featured.images && featured.images[0]) || makeIdBannerSvg({
      code: featured.code,
      tierLabel: 'FEATURED ACCOUNT',
      headline: featured.title,
      level: String(featured.level || 70),
      rank: featured.rank || 'Heroic',
      highlightA: (featured.evoGuns && featured.evoGuns[0]) || 'Pro Vault',
      highlightB: 'Verified by GamerZone FF'
    });

    const statusMeta = getStatusMeta(featured.status);
    const discount = calcDiscountPct(featured.price, featured.originalPrice);

    container.innerHTML = `
      <div class="spotlight-card">
        <div class="spotlight-media" data-inspect-id="${esc(featured.id)}">
          <img src="${esc(thumb)}" alt="${esc(featured.title)}" loading="eager" />
          <div class="spotlight-scrim"></div>
          <div class="spotlight-top-overlay">
            <span class="spotlight-label">★ SPOTLIGHT • ${esc(featured.code)}</span>
            <span class="status-badge ${statusMeta.cls}">${statusMeta.label}</span>
          </div>
          <div class="thumb-bottom-overlay">
            <span>${esc(featured.bind)} Bind</span>
            <span>UID ${esc(featured.uid || 'Protected')}</span>
          </div>
        </div>
        <div class="spotlight-body">
          <h3 class="spotlight-title">${esc(featured.title)}</h3>
          <div class="inline-specs" style="margin-bottom:12px;">
            <span>LVL ${esc(featured.level)}</span>
            ${featured.likes ? `<span class="dot-sep">•</span><span>${esc(featured.likes)} Likes</span>` : ''}
            <span class="dot-sep">•</span>
            <span>${esc(featured.rank || 'Heroic')}</span>
          </div>
          <div class="id-card-footer">
            <div class="price-block">
              <div class="price-row-top">
                <span class="price-now">${formatINR(featured.price)}</span>
                ${discount > 0 ? `<span class="discount-pill">${discount}% OFF</span>` : ''}
              </div>
              ${featured.originalPrice > featured.price ? `<span class="price-old">${formatINR(featured.originalPrice)}</span>` : ''}
            </div>
            <div class="card-actions">
              <button type="button" class="btn btn-outline btn-sm" data-inspect-id="${esc(featured.id)}">Inspect</button>
              <button type="button" class="btn btn-primary btn-sm" data-pay-id="${esc(featured.id)}">Buy Now</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function getFilteredIds() {
    const q = searchQuery.trim().toLowerCase();

    let list = state.ids.filter((item) => {
      if (activeIdFilter === 'available' && item.status !== 'available') return false;
      if (activeIdFilter === 'evo' && item.category !== 'evo' && !(item.evoGuns || []).some((g) => /max/i.test(g))) return false;
      if (activeIdFilter === 'rare' && item.category !== 'rare') return false;
      if (activeIdFilter === 'pro' && item.category !== 'pro') return false;
      if (activeIdFilter === 'budget' && item.price >= 2000) return false;
      if (activeIdFilter === 'mid' && (item.price < 2000 || item.price > 5000)) return false;
      if (activeIdFilter === 'god' && item.price < 5000) return false;

      if (!q) return true;
      const haystack = [
        item.code,
        item.title,
        item.bind,
        item.rank,
        item.notes,
        ...(item.evoGuns || []),
        ...(item.bundles || [])
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });

    list.sort((a, b) => {
      if (sortMode === 'featured') {
        if (a.status === 'available' && b.status !== 'available') return -1;
        if (a.status !== 'available' && b.status === 'available') return 1;
        if (a.featured !== b.featured) return a.featured ? -1 : 1;
        return (b.createdAt || 0) - (a.createdAt || 0);
      }
      if (sortMode === 'newest') return (b.createdAt || 0) - (a.createdAt || 0);
      if (sortMode === 'price-asc') return a.price - b.price;
      if (sortMode === 'price-desc') return b.price - a.price;
      if (sortMode === 'level-desc') return (b.level || 0) - (a.level || 0);
      return 0;
    });

    return list;
  }

  function buildIdCardMarkup(item, idx) {
    const statusMeta = getStatusMeta(item.status);
    const images = item.images && item.images.length ? item.images : [
      makeIdBannerSvg({
        code: item.code,
        tierLabel: 'FREE FIRE ACCOUNT',
        headline: item.title,
        level: String(item.level || 60),
        rank: item.rank || 'Heroic',
        highlightA: (item.evoGuns && item.evoGuns[0]) || 'Verified Vault',
        highlightB: `${item.bind} Bind • Ready to Transfer`
      })
    ];

    const allTags = [
      ...(item.evoGuns || []).slice(0, 2).map((g) => ({ label: g, evo: true })),
      ...(item.bundles || []).slice(0, 2).map((b) => ({ label: b, evo: false }))
    ];
    const visibleTags = allTags.slice(0, 3);
    const extraCount = (item.evoGuns || []).length + (item.bundles || []).length - visibleTags.length;
    const topTags = [
      ...visibleTags.map((t) => `<span class="tag-item ${t.evo ? 'evo' : ''}">${esc(t.label)}</span>`),
      extraCount > 0 ? `<span class="tag-item">+${extraCount} more</span>` : ''
    ].join('');

    const discount = calcDiscountPct(item.price, item.originalPrice);

    return `
      <article class="id-card ${item.status === 'sold' ? 'is-sold' : ''}">
        <div class="id-thumb" data-inspect-id="${esc(item.id)}">
          <img src="${esc(safeUrl(images[0]))}" alt="${esc(item.title)}" loading="lazy" />
          <div class="thumb-scrim"></div>
          <div class="badge-row-overlay">
            <span class="status-badge ${statusMeta.cls}">${statusMeta.label}</span>
            <span class="photo-count-badge">${images.length} Photo${images.length > 1 ? 's' : ''}</span>
          </div>
          <div class="thumb-bottom-overlay">
            <span>${esc(item.code)} • ${esc(item.bind)} Bind</span>
            <span>UID ${esc(item.uid || 'Protected')}</span>
          </div>
        </div>
        <div class="id-card-body">
          <h3 class="id-card-title" data-inspect-id="${esc(item.id)}">${esc(item.title)}</h3>
          <div class="inline-specs">
            <span>LVL ${esc(item.level)}</span>
            ${item.likes ? `<span class="dot-sep">•</span><span>${esc(item.likes)} Likes</span>` : ''}
            <span class="dot-sep">•</span>
            <span>${esc(item.rank || 'Heroic')}</span>
          </div>
          ${topTags ? `<div class="highlight-tags">${topTags}</div>` : ''}
          <div class="id-card-footer">
            <div class="price-block">
              <div class="price-row-top">
                <span class="price-now">${formatINR(item.price)}</span>
                ${discount > 0 ? `<span class="discount-pill">${discount}% OFF</span>` : ''}
              </div>
              ${item.originalPrice > item.price ? `<span class="price-old">${formatINR(item.originalPrice)}</span>` : ''}
            </div>
            <div class="card-actions">
              <button type="button" class="btn btn-outline btn-sm" data-inspect-id="${esc(item.id)}">Details</button>
              ${
                item.status === 'sold'
                  ? `<button type="button" class="btn btn-ghost btn-sm" disabled>Sold</button>`
                  : `<button type="button" class="btn btn-primary btn-sm" data-pay-id="${esc(item.id)}">Buy</button>`
              }
            </div>
          </div>
        </div>
      </article>
    `;
  }

  function renderIdsGrid() {
    const grid = $('#idsGrid');
    const empty = $('#idsEmptyState');
    const list = getFilteredIds();

    $('#filteredIdCount').textContent = list.length;

    if (!list.length) {
      grid.innerHTML = '';
      empty.classList.remove('hidden');
    } else {
      empty.classList.add('hidden');
      grid.innerHTML = list.map((item, idx) => buildIdCardMarkup(item, idx)).join('');
    }

    // Also show up to 15 IDs on Home Page in a session-stable random order
    // (Same order on page refresh; fresh random order after closing & reopening the site)
    const homeIdsEl = $('#homeIdsPreview');
    const homeIdsWrap = $('#homeIdsSection');
    if (homeIdsEl && homeIdsWrap) {
      const seed = getSessionShuffleSeed();
      const availIds = shuffleWithSeed(
        state.ids.filter((x) => x.status === 'available'),
        seed
      );
      const otherIds = shuffleWithSeed(
        state.ids.filter((x) => x.status !== 'available'),
        seed + 7
      );
      const homeSlice = [...availIds, ...otherIds].slice(0, 15);
      homeIdsWrap.classList.toggle('hidden', homeSlice.length === 0);
      homeIdsEl.innerHTML = homeSlice.map((item, idx) => buildIdCardMarkup(item, idx)).join('');
    }
    if (typeof observeScrollCards === 'function') observeScrollCards();
  }

  const HOME_SHUFFLE_SEED_KEY = 'gz_home_shuffle_seed_v1';

  function getSessionShuffleSeed() {
    try {
      const existing = sessionStorage.getItem(HOME_SHUFFLE_SEED_KEY);
      if (existing && /^\d+$/.test(existing)) return Number(existing);
      let next = 0;
      if (global.crypto && global.crypto.getRandomValues) {
        const arr = new Uint32Array(1);
        global.crypto.getRandomValues(arr);
        next = arr[0] || 1;
      } else {
        next = Math.floor(Math.random() * 0xffffffff) || 1;
      }
      sessionStorage.setItem(HOME_SHUFFLE_SEED_KEY, String(next));
      return next;
    } catch {
      return 1337;
    }
  }

  function shuffleWithSeed(items, seed) {
    const arr = [...items];
    let t = seed >>> 0;
    const rand = () => {
      t = (t + 0x6d2b79f5) | 0;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function buildProofCardMarkup(proof, idx) {
    const ytId = extractYouTubeThumbId(proof.image);
    const imgSrc = proof.image || makeProofBannerSvg({
      badge: getProofTypeLabel(proof.type).toUpperCase(),
      title: proof.title,
      amount: proof.amount ? formatINR(proof.amount) : 'VERIFIED',
      buyer: proof.buyer,
      refNo: proof.id.toUpperCase()
    });
    const ytFallback = ytId ? getYouTubeThumbUrl(ytId, 'hqdefault') : '';
    return `
      <article class="proof-card" data-inspect-proof="${esc(proof.id)}">
        <div class="proof-media">
          <img
            src="${esc(imgSrc)}"
            alt="${esc(proof.title)}"
            loading="lazy"
            ${ytId ? `onload="if(this.naturalWidth<=120 && !this.dataset.fb){this.dataset.fb='1';this.src='${esc(ytFallback)}';}" onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='${esc(ytFallback)}';}"` : ''}
          />
          <span class="proof-type-badge">${esc(getProofTypeLabel(proof.type))}</span>
          ${ytId ? `
            <span class="proof-video-badge">▶ HD VIDEO</span>
            <div class="proof-play-overlay">
              <span class="proof-play-btn" aria-hidden="true">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 3 20 12 6 21 6 3"/></svg>
              </span>
            </div>` : ''}
        </div>
        <div class="proof-body">
          <h3>${esc(proof.title)}</h3>
          <p>${esc(proof.note || 'Verified deal completed via GamerZone FF.')}</p>
          <div class="proof-meta">
            <span>✓ ${esc(proof.buyer)}</span>
            <span class="proof-stars" aria-label="5 stars">★★★★★</span>
          </div>
        </div>
      </article>
    `;
  }

  function renderProofsGrid() {
    const grid = $('#proofsGrid');
    const empty = $('#proofsEmptyState');
    const filtered = state.proofs.filter((p) => {
      if (activeProofFilter === 'all') return true;
      if (activeProofFilter === 'video') return Boolean(extractYouTubeThumbId(p.image));
      return p.type === activeProofFilter;
    });

    if (!filtered.length) {
      grid.innerHTML = '';
      empty.classList.remove('hidden');
    } else {
      empty.classList.add('hidden');
      grid.innerHTML = filtered.map((proof, idx) => buildProofCardMarkup(proof, idx)).join('');
    }

    // Also show horizontal Customer Proofs slider ABOVE Available IDs on Home Page
    const homeProofsEl = $('#homeProofsPreview');
    const homeProofsWrap = $('#homeProofsSection');
    if (homeProofsEl && homeProofsWrap) {
      const homeProofSlice = state.proofs.slice(0, 12);
      homeProofsWrap.classList.toggle('hidden', homeProofSlice.length === 0);
      homeProofsEl.innerHTML = homeProofSlice.map((proof, idx) => buildProofCardMarkup(proof, idx)).join('');
    }
    if (typeof observeScrollCards === 'function') observeScrollCards();
  }

  function renderTerms() {
    $('#termsList').innerHTML = state.terms
      .map(
        (t) => `
        <article class="term-item">
          <h3>${esc(t.title)}</h3>
          <p>${esc(t.body)}</p>
        </article>
      `
      )
      .join('');
  }

  function renderAllStorefront() {
    renderHeaderAndSettings();
    renderHeroSpotlight();
    renderIdsGrid();
    renderProofsGrid();
    renderTerms();
    if (typeof observeScrollCards === 'function') observeScrollCards();
  }

  /* ===================== MODALS (ID & PROOF) ===================== */

  function openIdInspector(idKey) {
    const item = state.ids.find((x) => x.id === idKey);
    if (!item) return;
    trackEvent('id_view', item.code);

    const statusMeta = getStatusMeta(item.status);
    const images = item.images && item.images.length ? item.images : [
      makeIdBannerSvg({
        code: item.code,
        tierLabel: 'FREE FIRE ACCOUNT',
        headline: item.title,
        level: String(item.level || 60),
        rank: item.rank || 'Heroic',
        highlightA: (item.evoGuns && item.evoGuns[0]) || 'Verified Vault',
        highlightB: `${item.bind} Bind • Ready to Transfer`
      })
    ];

    const dialog = $('#idDetailDialog');
    $('#idDetailContent').innerHTML = `
      <div class="modal-head">
        <div>
          <span class="section-kicker">${esc(item.code)} • ${esc(item.bind)} Bind</span>
          <h3>${esc(item.title)}</h3>
        </div>
        <button type="button" class="icon-close" data-close-dialog="idDetailDialog" aria-label="Close">✕</button>
      </div>
      <div class="modal-body-scroll">
        <div class="detail-grid">
          <div>
            <div class="gallery-main">
              <img id="detailMainImg" src="${esc(safeUrl(images[0]))}" alt="${esc(item.title)}" />
            </div>
            ${
              images.length > 1
                ? `<div class="gallery-thumbs">
                    ${images
                      .map(
                        (src, idx) => `
                        <button type="button" class="gallery-thumb ${idx === 0 ? 'active' : ''}" data-gallery-src="${esc(safeUrl(src))}">
                          <img src="${esc(safeUrl(src))}" alt="Preview ${idx + 1}" />
                        </button>`
                      )
                      .join('')}
                  </div>`
                : ''
            }
          </div>

          <div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
              <div class="price-block">
                <span class="price-now" style="font-size:1.5rem;">${formatINR(item.price)}</span>
                ${item.originalPrice > item.price ? `<span class="price-old">${formatINR(item.originalPrice)}</span>` : ''}
              </div>
              <span class="status-badge ${statusMeta.cls}">${statusMeta.label}</span>
            </div>

            <div class="detail-specs-table">
              <div class="detail-spec-cell"><span>Account Level</span><strong>LVL ${esc(item.level)}</strong></div>
              <div class="detail-spec-cell"><span>Profile Likes</span><strong>${esc(item.likes || '—')}</strong></div>
              <div class="detail-spec-cell"><span>Rank Tier</span><strong>${esc(item.rank || 'Heroic')}</strong></div>
              <div class="detail-spec-cell"><span>Login Bind</span><strong>${esc(item.bind)}</strong></div>
              <div class="detail-spec-cell"><span>UID (Masked)</span><strong>${esc(item.uid || 'Shared on Video')}</strong></div>
              <div class="detail-spec-cell"><span>Category</span><strong>${esc((item.category || 'pro').toUpperCase())}</strong></div>
            </div>

            ${
              (item.evoGuns || []).length
                ? `<div class="detail-section-label">Evo Guns</div>
                   <div class="highlight-tags">${item.evoGuns.map((g) => `<span class="tag-item evo">${esc(g)}</span>`).join('')}</div>`
                : ''
            }

            ${
              (item.bundles || []).length
                ? `<div class="detail-section-label">Rare Bundles &amp; Vault</div>
                   <div class="highlight-tags">${item.bundles.map((b) => `<span class="tag-item">${esc(b)}</span>`).join('')}</div>`
                : ''
            }

            <div class="detail-section-label">Seller Notes</div>
            <p class="muted-text" style="margin-top:0;">${esc(item.notes || 'Clean bind account verified by GamerZone FF.')}</p>

            <div class="detail-actions">
              ${
                item.status === 'sold'
                  ? `<button type="button" class="btn btn-ghost btn-full" disabled>This ID has already been sold</button>`
                  : `<button type="button" class="btn btn-primary" style="flex:1;" data-pay-id="${esc(item.id)}">
                       Buy &amp; Pay via Paytm UPI QR
                     </button>
                     <a href="${esc(buildWhatsAppUrl(item))}" target="_blank" rel="noopener" class="btn btn-whatsapp" data-wa-track="${esc(item.code)}">
                       WhatsApp
                     </a>
                     <button type="button" class="btn btn-outline" id="copyIdSummaryBtn">Copy ID Info</button>`
              }
            </div>
          </div>
        </div>
      </div>
    `;

    const copyBtn = $('#copyIdSummaryBtn');
    if (copyBtn) {
      copyBtn.addEventListener('click', () => {
        const text = `GamerZone FF • ${item.code}\n${item.title}\nPrice: ${formatINR(item.price)} | Level: ${item.level} | Bind: ${item.bind}`;
        navigator.clipboard?.writeText(text);
        showToast('ID details copied to clipboard!', 'success');
      });
    }

    dialog.showModal();
  }

  function openProofLightbox(proofId) {
    const proof = state.proofs.find((p) => p.id === proofId);
    if (!proof) return;
    trackEvent('proof_view', proof.id);

    const ytId = extractYouTubeThumbId(proof.image);
    const imgSrc = proof.image || makeProofBannerSvg({
      badge: getProofTypeLabel(proof.type).toUpperCase(),
      title: proof.title,
      amount: proof.amount ? formatINR(proof.amount) : 'VERIFIED',
      buyer: proof.buyer,
      refNo: proof.id.toUpperCase()
    });

    const mediaMarkup = ytId
      ? `<div class="yt-player-wrap">
           <iframe
             src="https://www.youtube.com/embed/${esc(ytId)}?autoplay=1&rel=0&modestbranding=1&vq=hd1080"
             title="${esc(proof.title)}"
             allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
             allowfullscreen
           ></iframe>
         </div>`
      : `<img src="${esc(imgSrc)}" alt="${esc(proof.title)}" style="width:100%;border-radius:10px;border:1px solid var(--border-subtle);margin-bottom:12px;" />`;

    const dialog = $('#proofDialog');
    $('#proofDialogContent').innerHTML = `
      <div class="modal-head">
        <div>
          <span class="section-kicker">${ytId ? '▶ HD VIDEO PROOF • ' : ''}${esc(getProofTypeLabel(proof.type))} • ${esc(proof.date || '')}</span>
          <h3>${esc(proof.title)}</h3>
        </div>
        <button type="button" class="icon-close" data-close-dialog="proofDialog" aria-label="Close">✕</button>
      </div>
      <div class="modal-body-scroll">
        ${mediaMarkup}
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px;">
          <p style="margin:0;"><strong>Buyer:</strong> ${esc(proof.buyer)} ${proof.amount ? `• <strong>${formatINR(proof.amount)}</strong>` : ''}</p>
          ${ytId ? `<a href="https://www.youtube.com/watch?v=${esc(ytId)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">Watch HD on YouTube ↗</a>` : ''}
        </div>
        <p class="muted-text" style="margin:0;">${esc(proof.note || '')}</p>
      </div>
    `;
    dialog.showModal();
  }

  /* ===================== ADMIN PANEL & ANALYTICS ===================== */

  function renderCloudStatusUI() {
    const { hasSupabase, hasCloudinary } = getCloudStatus();
    const badge = $('#cloudStatusBadge');
    if (!badge) return;

    if (hasSupabase && hasCloudinary) {
      badge.textContent = 'CLOUD LIVE: SUPABASE + CLOUDINARY';
      badge.classList.add('online');
    } else if (hasSupabase) {
      badge.textContent = 'CLOUD DB: SUPABASE';
      badge.classList.add('online');
    } else if (hasCloudinary) {
      badge.textContent = 'MEDIA: CLOUDINARY';
      badge.classList.remove('online');
    } else {
      badge.textContent = 'LOCAL MODE';
      badge.classList.remove('online');
    }
  }

  function setAuthModalMode(mode) {
    authMode = mode;
    pendingAdminStep2 = false;
    pendingAdminMfa = null;
    $$('#authModeTabs .auth-mode-tab').forEach((t) => t.classList.toggle('active', t.dataset.authMode === mode));

    const isSignup = mode === 'signup';
    $('#authNameGroup')?.classList.toggle('hidden', !isSignup);
    if ($('#authNameInput')) $('#authNameInput').required = isSignup;
    $('#batmanMfaGroup')?.classList.add('hidden');
    if ($('#batmanMfaInput')) {
      $('#batmanMfaInput').required = false;
      $('#batmanMfaInput').value = '';
    }
    $('#batmanPinGroup')?.classList.add('hidden');
    if ($('#batmanPinInput')) {
      $('#batmanPinInput').required = false;
      $('#batmanPinInput').value = '';
    }
    $('#supabaseEmailGroup')?.classList.remove('hidden');
    if ($('#adminEmailInput')) $('#adminEmailInput').required = true;
    $('#adminPasscodeInput')?.closest('.form-group')?.classList.remove('hidden');
    if ($('#adminPasscodeInput')) {
      $('#adminPasscodeInput').required = true;
      $('#adminPasscodeInput').placeholder = isSignup ? 'Min 6 characters...' : 'Enter password...';
    }
    if ($('#authSubmitLabel')) $('#authSubmitLabel').textContent = isSignup ? 'CREATE ACCOUNT' : 'SIGN IN';
    if ($('#batmanSubtitle')) {
      $('#batmanSubtitle').textContent = isSignup
        ? 'Create your free GamerZone FF buyer/seller account'
        : 'Sign in as Customer or Authorized Admin';
    }
    if ($('#authHintText')) {
      $('#authHintText').textContent = isSignup
        ? 'Instant free account via Firebase Auth. Never share your password.'
        : 'Customers: Sign in with your account or Google. Admin: Enter official Admin ID & password.';
    }
    $('#authErrorMsg')?.classList.add('hidden');
    refreshLockoutUI();
  }

  function loadQuickCustomerSession() {
    try {
      const raw = localStorage.getItem(QUICK_CUSTOMER_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && (parsed.email || parsed.displayName)) return parsed;
      }
    } catch {}
    return null;
  }

  function saveQuickCustomerSession(userObj) {
    try {
      localStorage.setItem(QUICK_CUSTOMER_KEY, JSON.stringify({
        displayName: userObj.displayName || '',
        email: userObj.email || '',
        uid: userObj.uid || ('cust-' + currentDeviceId),
        isQuickCustomer: true
      }));
    } catch {}
  }

  function clearQuickCustomerSession() {
    try { localStorage.removeItem(QUICK_CUSTOMER_KEY); } catch {}
  }

  async function completeCustomerLogin(userObj, welcomeMsg) {
    currentCustomer = userObj;
    clearAuthFailures();
    $('#adminAuthDialog')?.close();
    await updateAuthUI();
    showToast(welcomeMsg || `Welcome, ${userObj.displayName || userObj.email}!`, 'success');
  }

  function openLoginDialog() {
    trackEvent('open_login');
    if ($('#adminPasscodeInput')) $('#adminPasscodeInput').value = '';
    if ($('#loginDeviceIdBadge')) $('#loginDeviceIdBadge').textContent = currentDeviceId;
    setAuthModalMode('signin');
    $('#adminAuthDialog').showModal();
  }

  function openCustomerAccountModal() {
    if (!currentCustomer) return;
    const name = currentCustomer.displayName || 'GamerZone Member';
    const email = currentCustomer.email || '';
    const photo = currentCustomer.photoURL || '';
    const initial = (name[0] || 'G').toUpperCase();
    const waPersonal = `https://wa.me/${String(state.settings.whatsapp || '').replace(/\D/g, '')}?text=${encodeURIComponent(`Hi GamerZone FF! I'm ${name} (${email}). I want to inquire about buying/selling a Free Fire ID.`)}`;

    $('#customerAccountContent').innerHTML = `
      <div class="customer-card-head">
        <div class="customer-avatar">
          ${photo ? `<img src="${esc(safeUrl(photo))}" alt="${esc(name)}" />` : esc(initial)}
        </div>
        <div style="flex:1;min-width:0;">
          <h3 style="margin:0;font-family:var(--font-display);font-size:1.1rem;">${esc(name)}</h3>
          <p class="muted-text" style="margin:2px 0 0;font-size:0.8rem;overflow:hidden;text-overflow:ellipsis;">${esc(email)}</p>
        </div>
        <button type="button" class="icon-close" data-close-dialog="customerAccountDialog" aria-label="Close">✕</button>
      </div>
      <div class="modal-body-scroll" style="display:flex;flex-direction:column;gap:12px;">
        <div class="trust-pill" style="margin:0;">
          <span class="trust-icon">🛡️</span>
          <div>
            <strong>Verified Customer Session</strong>
            <span>Protected by Firebase Authentication</span>
          </div>
        </div>
        <a href="${esc(waPersonal)}" target="_blank" rel="noopener" class="btn btn-whatsapp btn-full">
          Chat with Official Seller Desk
        </a>
        <button type="button" class="btn btn-primary btn-full" id="customerOpenOrdersBtn">
          My Orders &amp; Status
        </button>
        <button type="button" class="btn btn-outline btn-full" id="customerBrowseIdsBtn">
          Browse Available FF IDs
        </button>
        <button type="button" class="btn btn-ghost btn-full" id="customerSwitchLoginBtn">
          Switch Account / Admin Login
        </button>
        <button type="button" class="btn btn-danger btn-full" id="customerSignOutBtn">
          Sign Out
        </button>
      </div>
    `;

    $('#customerOpenOrdersBtn')?.addEventListener('click', () => {
      $('#customerAccountDialog').close();
      openCustomerOrdersModal();
    });

    $('#customerBrowseIdsBtn')?.addEventListener('click', () => {
      $('#customerAccountDialog').close();
      navigateStorePage('ids');
    });

    $('#customerSwitchLoginBtn')?.addEventListener('click', () => {
      $('#customerAccountDialog').close();
      openLoginDialog();
    });

    $('#customerSignOutBtn')?.addEventListener('click', async () => {
      clearQuickCustomerSession();
      try {
        await global.firebase?.auth?.().signOut();
      } catch {
        // Ignore
      }
      currentCustomer = null;
      $('#customerAccountDialog').close();
      await updateAuthUI();
      showToast('Signed out successfully.', 'info');
    });

    $('#customerAccountDialog').showModal();
  }

  function getOrderStatusMeta(status) {
    const map = {
      pending: { label: 'Pending Verification', cls: 'order-pending' },
      paid: { label: 'Escrow Paid', cls: 'order-paid' },
      handover: { label: 'Handover In Progress', cls: 'order-handover' },
      delivered: { label: 'Delivered', cls: 'order-delivered' },
      cancelled: { label: 'Cancelled', cls: 'order-cancelled' }
    };
    return map[status] || map.pending;
  }

  async function openCustomerOrdersModal() {
    trackEvent('open_orders', currentCustomer ? currentCustomer.email : currentDeviceId);
    const dlg = $('#customerOrdersDialog');
    const content = $('#customerOrdersContent');
    if (!dlg || !content) return;

    const userEmail = currentCustomer?.email || '';
    const { orders } = await loadCustomerOrders({
      email: userEmail,
      deviceId: currentDeviceId,
      isAdmin: false
    });

    const waHelp = buildWhatsAppUrl(null);
    content.innerHTML = `
      <div class="modal-head">
        <div>
          <span class="section-kicker">CUSTOMER ORDERS • ${esc(currentDeviceId)}</span>
          <h3>My Orders (${orders.length})</h3>
        </div>
        <button type="button" class="icon-close" data-close-dialog="customerOrdersDialog" aria-label="Close">✕</button>
      </div>
      <div class="modal-body-scroll">
        ${
          !userEmail
            ? `<div class="seed-banner" style="margin-top:0;margin-bottom:14px;">
                 <div>
                   <strong>Sign in to sync orders across devices</strong>
                   <p class="muted-text" style="font-size:0.8rem;">Abhi aapke Device ID (${esc(currentDeviceId)}) ke orders dikh rahe hain. Login karne par email wale sabhi orders milenge.</p>
                 </div>
                 <button type="button" class="btn btn-primary btn-sm" id="ordersPromptLoginBtn">Login</button>
               </div>`
            : `<p class="muted-text" style="margin:0 0 12px;">Showing orders for <strong>${esc(userEmail)}</strong></p>`
        }
        ${
          !orders.length
            ? `<div class="empty-state" style="padding:32px 16px;">
                 <h3>Abhi koi order nahi hai</h3>
                 <p>Kisi bhi Free Fire ID par <strong>Buy</strong> dabayein ya official desk se deal book karein — aapka order yahan track hoga.</p>
                 <a href="${esc(waHelp)}" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm" style="margin-top:8px;">Contact Official Desk</a>
               </div>`
            : `<div class="admin-list" style="margin-top:0;">
                 ${orders
                   .map((o) => {
                     const st = getOrderStatusMeta(o.status);
                     return `
                       <div class="admin-row">
                         <div class="admin-row-info" style="flex:1;min-width:200px;">
                           <h4>${esc(o.order_code)} — ${esc(o.item_title)}</h4>
                           <div class="admin-row-sub">
                             ${formatINR(o.price)} ${o.item_code ? `• ${esc(o.item_code)}` : ''} • ${formatTimeAgo(o.created_at)}
                           </div>
                           ${o.note ? `<p class="muted-text" style="font-size:0.8rem;margin-top:4px;">${esc(o.note)}</p>` : ''}
                         </div>
                         <div class="admin-row-actions">
                           <span class="order-status-pill ${st.cls}">${st.label}</span>
                           <a href="${esc(waHelp)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">Help</a>
                         </div>
                       </div>
                     `;
                   })
                   .join('')}
               </div>`
        }
      </div>
    `;

    $('#ordersPromptLoginBtn')?.addEventListener('click', () => {
      dlg.close();
      openAuthOrDashboard();
    });

    dlg.showModal();
  }

  function stopPayVerifyPolling() {
    if (payVerifyPollTimer) {
      clearInterval(payVerifyPollTimer);
      payVerifyPollTimer = null;
    }
  }

  function renderDynamicUpiQr(upiUri) {
    const qrBox = $('#upiQrBox');
    if (!qrBox) return;
    qrBox.innerHTML = '';
    if (typeof global.QRCode === 'function') {
      new global.QRCode(qrBox, {
        text: upiUri,
        width: 194,
        height: 194,
        colorDark: '#060911',
        colorLight: '#ffffff',
        correctLevel: global.QRCode.CorrectLevel.M
      });
    } else {
      qrBox.innerHTML = `<div style="padding:12px;text-align:center;color:#060911;font-size:0.78rem;font-weight:700;">Tap "Pay via Paytm / UPI App" below to complete payment</div>`;
    }
  }

  function showCheckoutStep(step) {
    const isStep2 = step === 2;
    $('#checkoutStep1Panel')?.classList.toggle('hidden', isStep2);
    $('#checkoutStep2Panel')?.classList.toggle('hidden', !isStep2);
    if ($('#checkoutStepKicker')) {
      $('#checkoutStepKicker').textContent = isStep2
        ? 'STEP 2 OF 2 • SCAN & PAY VIA PAYTM'
        : 'STEP 1 OF 2 • BUYER DETAILS (OPTIONAL)';
    }
    if (isStep2 && $('#checkoutBuyerBadge')) {
      const bName = $('#payBuyerName')?.value.trim() || '';
      const bEmail = $('#payBuyerEmail')?.value.trim() || '';
      $('#checkoutBuyerBadge').textContent = bName || bEmail || 'Guest Checkout';
    }
  }

  function advanceToPaytmQrStep() {
    if (!activeCheckoutOrder) return;
    const buyerName = $('#payBuyerName')?.value.trim() || '';
    const buyerEmail = $('#payBuyerEmail')?.value.trim() || '';

    renderDynamicUpiQr(activeCheckoutOrder.upi_uri);
    showCheckoutStep(2);

    try {
      trackEvent('qr_generated', `${activeCheckoutOrder.item_code} (${activeCheckoutOrder.order_code})`);
    } catch {
      // Never block QR display on telemetry
    }

    createPendingCustomerOrder({
      id: activeCheckoutOrder.id,
      order_code: activeCheckoutOrder.order_code,
      customer_email: buyerEmail,
      customer_name: buyerName,
      device_id: currentDeviceId,
      item_id: activeCheckoutOrder.item_id,
      item_code: activeCheckoutOrder.item_code,
      item_title: activeCheckoutOrder.item_title,
      price: activeCheckoutOrder.price,
      note: `QR Generated (${activeCheckoutOrder.upi_id}) • Awaiting payment confirmation`,
      created_at: activeCheckoutOrder.created_at
    })
      .then(() => {
        if ($('#tab-orders')?.classList.contains('active')) {
          renderAdminOrdersList();
        }
      })
      .catch((err) => {
        console.warn('Pending order cloud sync skipped:', err?.message || err);
      });

    const cfg = getCloudStatus().cfg || {};
    const verifierUrl = (state.settings.paytmVerifierUrl || cfg.paytmVerifierUrl || '').trim();
    stopPayVerifyPolling();
    if (verifierUrl) {
      payVerifyPollTimer = setInterval(() => {
        if ($('#upiCheckoutDialog')?.open && activeCheckoutOrder && !activeCheckoutOrder.verified && !$('#checkoutStep2Panel')?.classList.contains('hidden')) {
          verifyCurrentPaytmOrder(true);
        }
      }, 8000);
    }
  }

  async function openUpiCheckout(itemId) {
    const item = state.ids.find((x) => x.id === itemId);
    if (!item || item.status === 'sold') return;

    $('#idDetailDialog')?.close();
    stopPayVerifyPolling();

    const cfg = getCloudStatus().cfg || {};
    const upiId = state.settings.upiId || cfg.upiId || 'paytmqr68l0hc@ptys';
    const rawUpiName = (state.settings.upiName || cfg.upiName || '').trim();
    const upiName = (!rawUpiName || /^gamerzone(\s*ff)?$/i.test(rawUpiName)) ? 'Alok Barman' : rawUpiName;
    const amount = Number(item.price) || 0;
    const orderCode = 'ORD-' + Date.now().toString(36).toUpperCase().slice(-7);
    const createdAt = Date.now();
    const noteParam = `${orderCode} ${item.code}`;

    const upiUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(upiName)}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(noteParam)}&tr=${encodeURIComponent(orderCode)}`;

    activeCheckoutOrder = {
      id: 'ord-' + createdAt,
      order_code: orderCode,
      item_id: item.id,
      item_code: item.code,
      item_title: item.title,
      price: amount,
      upi_id: upiId,
      upi_uri: upiUri,
      created_at: createdAt,
      verified: false
    };

    $('#checkoutItemTitle').textContent = `${item.code} — ${item.title}`;
    $('#checkoutAmountLabel').textContent = formatINR(amount);
    $('#checkoutUpiId').textContent = upiId;
    if ($('#checkoutPayeeNameLabel')) $('#checkoutPayeeNameLabel').textContent = upiName;
    $('#checkoutOrderCode').textContent = orderCode;
    $('#upiDeepLinkBtn').href = upiUri;
    $('#payBuyerName').value = currentCustomer?.displayName || '';
    $('#payBuyerEmail').value = (currentCustomer?.email && !currentCustomer.email.endsWith('@customer.gamerzone'))
      ? currentCustomer.email
      : '';
    $('#payUtrInput').value = '';

    const waPhone = normalizeWhatsAppPhone(state.settings.whatsapp);
    const waText = `Hi GamerZone FF! I am paying ₹${amount} via Paytm UPI (${upiId}) for ${item.code}: "${item.title}". Order Ref: ${orderCode}`;
    $('#payWhatsappFallbackBtn').href = `https://wa.me/${waPhone}?text=${encodeURIComponent(waText)}`;

    const statusBox = $('#payVerifyStatus');
    statusBox.className = 'pay-status-box is-waiting';
    statusBox.innerHTML = `<strong>Step 1:</strong> Scan Dynamic QR with Paytm / GPay / PhonePe (<strong>${formatINR(amount)}</strong> auto-filled).<br /><strong>Step 2:</strong> Tap <em>Check &amp; Confirm Payment</em> after paying!`;
    if ($('#verifyPaymentBtn')) {
      $('#verifyPaymentBtn').disabled = false;
      $('#verifyPaymentBtn').textContent = 'Check & Confirm Payment';
    }

    showCheckoutStep(1);
    trackEvent('checkout_open', `${item.code} (${formatINR(amount)})`);
    $('#upiCheckoutDialog').showModal();
  }

  async function verifyCurrentPaytmOrder(silent = false) {
    if (!activeCheckoutOrder || activeCheckoutOrder.verified) return;
    const cfg = getCloudStatus().cfg || {};
    const verifierUrl = (state.settings.paytmVerifierUrl || cfg.paytmVerifierUrl || '').trim();
    const statusBox = $('#payVerifyStatus');
    const btn = $('#verifyPaymentBtn');

    const buyerName = $('#payBuyerName')?.value.trim() || '';
    const buyerEmail = $('#payBuyerEmail')?.value.trim() || '';
    const utr = $('#payUtrInput')?.value.trim() || '';

    // Persist only pending buyer contact metadata via authoritative server RPC
    await createPendingCustomerOrder({
      id: activeCheckoutOrder.id,
      order_code: activeCheckoutOrder.order_code,
      customer_email: buyerEmail,
      customer_name: buyerName,
      device_id: currentDeviceId,
      item_id: activeCheckoutOrder.item_id,
      item_code: activeCheckoutOrder.item_code,
      item_title: activeCheckoutOrder.item_title,
      price: activeCheckoutOrder.price,
      note: utr ? `Awaiting verify • Buyer UTR: ${utr}` : 'Awaiting Paytm UPI verify',
      created_at: activeCheckoutOrder.created_at
    }).catch(() => {});

    if (!verifierUrl) {
      if (!silent) {
        statusBox.className = 'pay-status-box is-waiting';
        statusBox.innerHTML = `<strong>Order ${esc(activeCheckoutOrder.order_code)} Saved!</strong> Auto-Gmail verifier URL abhi Admin Settings mein connect nahi hai — apna UTR/screenshot <strong>WhatsApp Desk (+91 9211914305)</strong> par bhejein ya Admin Settings mein Verifier URL save karein.`;
        showToast('Order created! Complete check on WhatsApp or connect Verifier URL.', 'info');
      }
      return;
    }

    if (!silent && btn) {
      btn.disabled = true;
      btn.textContent = 'Checking Paytm Business Gmail...';
    }

    try {
      const res = await fetch(verifierUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          order_code: activeCheckoutOrder.order_code,
          buyer_name: buyerName,
          buyer_email: buyerEmail,
          utr
        })
      });

      const data = await res.json();
      if (data && data.verified) {
        activeCheckoutOrder.verified = true;
        stopPayVerifyPolling();

        // Reload authoritative state from Supabase (server-side code marked it paid & reserved)
        state = await loadStoreState();
        renderAllStorefront();

        statusBox.className = 'pay-status-box is-verified';
        statusBox.innerHTML = `
          <strong>✅ PAYMENT SUCCESSFUL!</strong><br />
          Paytm Business email verified for <strong>${formatINR(activeCheckoutOrder.price)}</strong> (Ref: <code>${esc(data.utr || utr || 'CONFIRMED')}</code>).<br />
          ${data.emailSent ? `Confirmation email sent to <strong>${esc(buyerEmail || 'your inbox')}</strong>!` : 'Track anytime in My Orders.'}
        `;
        if (btn) {
          btn.disabled = true;
          btn.textContent = 'Payment Confirmed ✓';
        }
        const waPhone = normalizeWhatsAppPhone(state.settings.whatsapp);
        const paidMsg = `Hi GamerZone FF! My Paytm payment of ${formatINR(activeCheckoutOrder.price)} is VERIFIED! Order: ${activeCheckoutOrder.order_code} (${activeCheckoutOrder.item_code}) | Ref: ${data.utr || utr || 'Confirmed'}. Please start handover.`;
        $('#payWhatsappFallbackBtn').href = `https://wa.me/${waPhone}?text=${encodeURIComponent(paidMsg)}`;

        trackEvent('payment_verified', activeCheckoutOrder.order_code);
        showToast('Payment Successful! Verified via Paytm Gmail.', 'success');
      } else if (!silent) {
        statusBox.className = 'pay-status-box is-waiting';
        statusBox.innerHTML = `<strong>Checking Inbox:</strong> ${esc(data?.message || 'Paytm email not arrived yet. Wait 10–15 seconds after paying & click Check again.')}`;
      }
    } catch (err) {
      if (!silent) {
        statusBox.className = 'pay-status-box is-waiting';
        statusBox.innerHTML = `Verifier check error: ${esc(err.message || 'Could not reach verifier endpoint')}.`;
      }
    } finally {
      if (btn && activeCheckoutOrder && !activeCheckoutOrder.verified) {
        btn.disabled = false;
        btn.textContent = 'Check & Confirm Payment';
      }
    }
  }

  async function openAuthOrDashboard() {
    const authed = await isAdminAuthorized();
    if (authed) {
      await openAdminConsole();
      return;
    }
    if (currentCustomer) {
      openCustomerAccountModal();
      return;
    }
    openLoginDialog();
  }

  async function openAdminConsole() {
    const authed = await isAdminAuthorized({ liveServer: true });
    if (!authed) {
      openLoginDialog();
      return;
    }

    $('#storeView').classList.add('hidden');
    $('#mobilePageBar')?.classList.add('hidden');
    $('#mobileBottomNav').classList.add('hidden');
    $('#adminView').classList.remove('hidden');
    $('#adminMobileNav')?.classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    resetAdminIdleTimer();
    startAdminWatchdog();
    renderAdminDashboard();
    await updateAuthUI();
  }

  function closeAdminConsole() {
    if (adminIdleTimer) clearTimeout(adminIdleTimer);
    if (adminWatchdogTimer) {
      clearInterval(adminWatchdogTimer);
      adminWatchdogTimer = null;
    }
    if (analyticsRefreshTimer) {
      clearInterval(analyticsRefreshTimer);
      analyticsRefreshTimer = null;
    }
    $('#adminView').classList.add('hidden');
    $('#adminMobileNav')?.classList.add('hidden');
    $('#storeView').classList.remove('hidden');
    $('#mobilePageBar')?.classList.remove('hidden');
    $('#mobileBottomNav').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const ADMIN_TAB_TITLES = {
    dashboard: 'Overview',
    'upload-id': 'Upload ID',
    'manage-ids': 'Manage IDs',
    'manage-proofs': 'Deal Proofs',
    orders: 'Orders',
    analytics: 'Analytics',
    settings: 'Settings'
  };

  function setAdminDrawerOpen(open) {
    const drawer = $('#adminDrawer');
    const backdrop = $('#adminDrawerBackdrop');
    const menuBtn = $('#adminMenuBtn');
    if (!drawer || !backdrop) return;
    drawer.classList.toggle('hidden', !open);
    backdrop.classList.toggle('hidden', !open);
    menuBtn?.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function switchAdminTab(tabName) {
    setAdminDrawerOpen(false);
    $$('#adminDrawer .admin-drawer-item').forEach((btn) => btn.classList.toggle('active', btn.dataset.adminTab === tabName));
    $$('#adminMobileNav .mobile-nav-item').forEach((btn) => btn.classList.toggle('active', btn.dataset.adminTab === tabName));
    $$('.admin-panel').forEach((panel) => panel.classList.toggle('active', panel.id === `tab-${tabName}`));
    if ($('#adminActiveTabLabel')) {
      $('#adminActiveTabLabel').textContent = ADMIN_TAB_TITLES[tabName] || 'Overview';
    }

    if (analyticsRefreshTimer) {
      clearInterval(analyticsRefreshTimer);
      analyticsRefreshTimer = null;
    }

    if (tabName === 'dashboard') renderAdminDashboard();
    if (tabName === 'manage-ids') renderAdminIdsList();
    if (tabName === 'orders') renderAdminOrdersList();
    if (tabName === 'manage-proofs') renderAdminProofsList();
    if (tabName === 'analytics') {
      renderAnalyticsPanel();
      analyticsRefreshTimer = setInterval(() => {
        if (!$('#adminView').classList.contains('hidden') && $('#tab-analytics')?.classList.contains('active')) {
          renderAnalyticsPanel();
        }
      }, 120000);
    }
    if (tabName === 'settings') hydrateSettingsForm();
  }

  function renderAdminDashboard() {
    const avail = state.ids.filter((x) => x.status === 'available');
    const sold = state.ids.filter((x) => x.status === 'sold');
    const stockVal = avail.reduce((sum, x) => sum + (Number(x.price) || 0), 0);

    $('#kpiAvailable').textContent = avail.length;
    $('#kpiSold').textContent = sold.length;
    $('#kpiProofs').textContent = state.proofs.length;
    $('#kpiStockValue').textContent = formatINR(stockVal);

    const seedBox = $('#emptyCloudSeedBox');
    if (seedBox) {
      seedBox.classList.toggle('hidden', state.ids.length > 0);
    }

    const recentEl = $('#overviewRecentList');
    if (recentEl) {
      const recent = state.ids.slice(0, 4);
      if (!recent.length) {
        recentEl.innerHTML = `<p class="muted-text">No IDs uploaded yet. Tap "+ Upload New FF ID" to publish your first account.</p>`;
      } else {
        recentEl.innerHTML = recent
          .map((item) => {
            const statusMeta = getStatusMeta(item.status);
            const thumb = (item.images && item.images[0]) || makeIdBannerSvg({
              code: item.code,
              tierLabel: 'FF ID',
              headline: item.code,
              level: String(item.level || 60),
              rank: item.rank || 'Heroic',
              highlightA: item.bind,
              highlightB: formatINR(item.price)
            });
            return `
              <div class="admin-row">
                <div class="admin-row-main">
                  <img class="admin-row-thumb" src="${esc(thumb)}" alt="${esc(item.code)}" />
                  <div class="admin-row-info">
                    <h4>${esc(item.title)}</h4>
                    <div class="admin-row-sub">
                      ${esc(item.code)} • ${formatINR(item.price)} •
                      <span class="status-badge ${statusMeta.cls}" style="padding:1px 6px;">${statusMeta.label}</span>
                    </div>
                  </div>
                </div>
                <div class="admin-row-actions">
                  <button type="button" class="btn btn-ghost btn-sm" data-overview-edit="${esc(item.id)}">Edit</button>
                </div>
              </div>
            `;
          })
          .join('');
      }
    }

    renderCloudStatusUI();
    renderAdminIdsList();
    renderAdminProofsList();
    hydrateSettingsForm();
  }

  function renderAnalyticsBars(containerId, rows, barClass = '') {
    const el = document.getElementById(containerId);
    if (!el) return;
    const maxVal = Math.max(1, ...rows.map((r) => r.count));
    el.innerHTML = rows
      .map((r) => {
        const pct = Math.round((r.count / maxVal) * 100);
        return `
          <div class="an-bar-row">
            <div class="an-bar-head">
              <strong>${esc(r.label)}</strong>
              <span>${esc(r.meta)}</span>
            </div>
            <div class="an-bar-track">
              <div class="an-bar-fill ${barClass}" style="width:${pct}%"></div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function getIstDateKey(ts = Date.now()) {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date(Number(ts) || Date.now()));
  }

  function getIstDayWindow(dateKey) {
    const startMs = new Date(`${dateKey}T00:00:00.000+05:30`).getTime();
    const endMs = new Date(`${dateKey}T23:59:59.999+05:30`).getTime();
    const prettyDate = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short'
    }).format(new Date(startMs));
    return { dateKey, startMs, endMs, prettyDate };
  }

  function getLastNIstDays(count = 7) {
    const todayKey = getIstDateKey(Date.now());
    const todayNoonMs = new Date(`${todayKey}T12:00:00+05:30`).getTime();
    const days = [];
    for (let i = 0; i < count; i++) {
      const k = getIstDateKey(todayNoonMs - i * 86400000);
      const w = getIstDayWindow(k);
      w.label =
        i === 0
          ? `Today (${w.prettyDate} • 12:01 AM–11:59 PM)`
          : i === 1
            ? `Yesterday (${w.prettyDate})`
            : `${w.prettyDate}`;
      days.push(w);
    }
    return days;
  }

  async function renderAnalyticsPanel() {
    const days = getLastNIstDays(7);
    const todayWin = days[0];
    const weekStartMs = days[days.length - 1].startMs;
    const { schemaReady, devices, events } = await fetchAdminLiveAnalytics({ sinceMs: weekStartMs });
    const sqlBanner = $('#analyticsSqlAlert');
    if (sqlBanner) sqlBanner.classList.toggle('hidden', schemaReady);

    const now = Date.now();
    const liveThreshold = now - 5 * 60 * 1000;
    const liveDevices = devices.filter((d) => Number(d.last_seen) >= liveThreshold);

    const dayMetrics = days.map((win) => {
      const dayEvents = events.filter((ev) => {
        const ts = Number(ev.created_at) || 0;
        return ts >= win.startMs && ts <= win.endMs;
      });
      const devSet = new Set();
      dayEvents.forEach((ev) => {
        if (ev.device_id) devSet.add(ev.device_id);
      });
      devices.forEach((d) => {
        const ls = Number(d.last_seen) || 0;
        const fs = Number(d.first_seen) || 0;
        if ((ls >= win.startMs && ls <= win.endMs) || (fs >= win.startMs && fs <= win.endMs)) {
          devSet.add(d.device_id);
        }
      });
      const openEventsCount = dayEvents.filter((ev) => String(ev.action || '').startsWith('Opened Storefront')).length;
      const opens = Math.max(openEventsCount, devSet.size);
      return {
        ...win,
        uniqueCount: devSet.size,
        opensCount: opens
      };
    });

    const isSevenDay = analyticsRange === '7d';
    const rangeStartMs = isSevenDay ? weekStartMs : todayWin.startMs;
    const rangeEndMs = todayWin.endMs;

    const scopedEvents = events.filter((ev) => {
      const ts = Number(ev.created_at) || 0;
      return ts >= rangeStartMs && ts <= rangeEndMs;
    });

    const scopedDeviceIds = new Set();
    scopedEvents.forEach((ev) => {
      if (ev.device_id) scopedDeviceIds.add(ev.device_id);
    });
    const scopedDevices = devices.filter((d) => {
      const ls = Number(d.last_seen) || 0;
      const fs = Number(d.first_seen) || 0;
      const inRange = (ls >= rangeStartMs && ls <= rangeEndMs) || (fs >= rangeStartMs && fs <= rangeEndMs);
      if (inRange) scopedDeviceIds.add(d.device_id);
      return inRange || scopedDeviceIds.has(d.device_id);
    });

    const scopedOpenEvents = scopedEvents.filter((ev) => String(ev.action || '').startsWith('Opened Storefront')).length;
    const totalOpensInRange = Math.max(scopedOpenEvents, scopedDeviceIds.size);

    // Group by State for selected window
    const stateMap = {};
    scopedDevices.forEach((d) => {
      const st = d.state && d.state !== '' ? d.state : 'Unknown';
      stateMap[st] = (stateMap[st] || 0) + 1;
    });
    const stateEntries = Object.entries(stateMap).sort((a, b) => b[1] - a[1]);
    const topState = stateEntries.length ? `${stateEntries[0][0]} (${stateEntries[0][1]})` : '—';

    if ($('#anKpiUniqueLabel')) {
      $('#anKpiUniqueLabel').textContent = isSevenDay ? '7-Day Unique Visitors' : 'Today Unique Visitors';
    }
    if ($('#anKpiOpensLabel')) {
      $('#anKpiOpensLabel').textContent = isSevenDay ? '7-Day Website Opens' : 'Today Website Opens';
    }
    if ($('#anRangeWindowLabel')) {
      $('#anRangeWindowLabel').textContent = isSevenDay
        ? `Window: ${days[days.length - 1].prettyDate} – ${todayWin.prettyDate} (7 Days IST)`
        : `Window: ${todayWin.prettyDate} • 12:01 AM – 11:59 PM IST`;
    }

    $('#anUniqueVisitors').textContent = scopedDeviceIds.size;
    $('#anLiveNow').textContent = liveDevices.length;
    $('#anTotalOpens').textContent = totalOpensInRange;
    $('#anTopState').textContent = topState;
    if ($('#anLastUpdatedLabel')) {
      const timeLabel = new Date(now).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
      $('#anLastUpdatedLabel').textContent = `Updated: ${timeLabel}`;
    }

    renderAnalyticsBars(
      'anDailyTrendBars',
      dayMetrics.map((m) => ({
        label: m.label,
        count: m.uniqueCount,
        meta: `${m.uniqueCount} visitor${m.uniqueCount === 1 ? '' : 's'} • ${m.opensCount} opens`
      })),
      'gold'
    );

    const stateRows = stateEntries.slice(0, 8).map(([st, cnt]) => {
      const pct = scopedDevices.length ? Math.round((cnt / scopedDevices.length) * 100) : 0;
      return { label: st, count: cnt, meta: `${cnt} visitor${cnt > 1 ? 's' : ''} (${pct}%)` };
    });
    renderAnalyticsBars(
      'anStateBars',
      stateRows.length ? stateRows : [{ label: 'Waiting for visitors in this window', count: 0, meta: '0' }],
      'emerald'
    );

    const devListEl = $('#anDevicesList');
    if (devListEl) {
      if (!scopedDevices.length) {
        devListEl.innerHTML = `<p class="muted-text">No visitors recorded in this ${isSevenDay ? '7-day' : 'today (12:01 AM–11:59 PM)'} window yet.</p>`;
      } else {
        devListEl.innerHTML = scopedDevices.slice(0, 15).map((d) => {
          const isOnline = Number(d.last_seen) >= liveThreshold;
          const loc = [d.city, d.state].filter((x) => x && x !== 'Unknown').join(', ') || 'Location Detecting';
          return `
            <div class="admin-row">
              <div class="admin-row-main">
                <span class="live-device-dot ${isOnline ? 'online' : ''}" title="${isOnline ? 'Active now' : 'Offline'}"></span>
                <div class="admin-row-info">
                  <h4>${esc(d.device_id)} ${d.bound_email ? `• <span style="color:var(--emerald);font-size:0.78rem;">${esc(d.bound_email)}</span>` : ''}</h4>
                  <div class="admin-row-sub">${esc(loc)} • <strong>${esc(d.current_action || 'Browsing')}</strong> • ${Number(d.visit_count) || 1} opens</div>
                </div>
              </div>
              <div class="admin-row-actions">
                <span class="media-hint">${isOnline ? 'LIVE' : formatTimeAgo(d.last_seen)}</span>
                ${d.bound_email ? `<button type="button" class="btn btn-ghost btn-sm" data-unbind-device="${esc(d.device_id)}">Unlink</button>` : ''}
              </div>
            </div>
          `;
        }).join('');
      }
    }

    const evListEl = $('#anLiveEventsList');
    if (evListEl) {
      if (!scopedEvents.length) {
        evListEl.innerHTML = `<p class="muted-text">No live actions captured in this window yet.</p>`;
      } else {
        evListEl.innerHTML = scopedEvents.slice(0, 25).map((ev) => {
          const loc = [ev.city, ev.state].filter((x) => x && x !== 'Unknown').join(', ') || 'India';
          return `
            <div class="admin-row">
              <div class="admin-row-info" style="flex:1;min-width:0;">
                <h4>${esc(ev.action)}</h4>
                <div class="admin-row-sub">${esc(ev.device_id)} • ${esc(loc)} ${ev.detail ? `• ${esc(ev.detail)}` : ''}</div>
              </div>
              <span class="media-hint">${formatTimeAgo(ev.created_at)}</span>
            </div>
          `;
        }).join('');
      }
    }
  }

  async function renderAdminOrdersList() {
    const listEl = $('#adminOrdersList');
    const countEl = $('#adminOrdersCount');
    const pendingEl = $('#adminPendingOrdersCount');
    if (!listEl) return;

    const { orders } = await loadCustomerOrders({ isAdmin: true });
    const pendingCount = orders.filter((o) => (o.status || 'pending') === 'pending').length;
    if (countEl) countEl.textContent = orders.length;
    if (pendingEl) pendingEl.textContent = pendingCount;

    const query = ($('#adminOrderSearch')?.value || '').trim().toLowerCase();
    const filtered = orders.filter((o) => {
      const st = o.status || 'pending';
      const matchFilter = adminOrderFilter === 'all' || st === adminOrderFilter;
      const hay = `${o.order_code || ''} ${o.item_code || ''} ${o.item_title || ''} ${o.customer_name || ''} ${o.customer_email || ''} ${o.device_id || ''}`.toLowerCase();
      const matchQuery = !query || hay.includes(query);
      return matchFilter && matchQuery;
    });

    if (!filtered.length) {
      listEl.innerHTML = `<p class="muted-text" style="grid-column:1/-1;">${
        orders.length
          ? 'No orders match this filter or search.'
          : 'Abhi koi QR order nahi bana hai. Jab bhi koi buyer QR generate karega, wo yahan live dikhega.'
      }</p>`;
      return;
    }

    listEl.innerHTML = filtered
      .map((o) => {
        const statusKey = o.status || 'pending';
        const st = getOrderStatusMeta(statusKey);
        const buyerLabel = o.customer_name || 'Guest Buyer';
        const contactLabel = o.customer_email || 'Guest Checkout';
        const cardStateClass =
          statusKey === 'pending' ? 'is-pending' : statusKey === 'paid' || statusKey === 'delivered' ? 'is-paid' : '';

        return `
          <article class="admin-order-card ${cardStateClass}">
            <div class="admin-order-head">
              <div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
                  <span class="order-status-pill ${st.cls}">${esc(st.label)}</span>
                  <span class="media-hint">${esc(o.order_code || o.id)}</span>
                </div>
                <h4>${esc(o.item_code ? `#${o.item_code} — ` : '')}${esc(o.item_title)}</h4>
              </div>
              <span class="admin-order-price">${formatINR(o.price)}</span>
            </div>

            <div class="admin-order-meta-grid">
              <div class="admin-order-meta-item">
                <span>Buyer Name</span>
                <strong>${esc(buyerLabel)}</strong>
              </div>
              <div class="admin-order-meta-item">
                <span>Email / Mode</span>
                <strong>${esc(contactLabel)}</strong>
              </div>
              <div class="admin-order-meta-item">
                <span>Device ID</span>
                <strong>${esc(o.device_id || 'Unknown')}</strong>
              </div>
              <div class="admin-order-meta-item">
                <span>QR Generated</span>
                <strong>${formatTimeAgo(o.created_at)}</strong>
              </div>
            </div>

            ${o.note ? `<div class="admin-order-note">${esc(o.note)}</div>` : ''}

            <div class="admin-order-actions">
              ${
                statusKey === 'pending' || statusKey === 'cancelled'
                  ? `<button type="button" class="btn btn-confirm-pay btn-sm" data-confirm-order-pay="${esc(o.id)}">✓ Confirm Payment</button>`
                  : ''
              }
              ${
                statusKey === 'paid' || statusKey === 'handover'
                  ? `<button type="button" class="btn btn-primary btn-sm" data-mark-order-delivered="${esc(o.id)}">✓ Mark Delivered</button>`
                  : ''
              }
              ${
                statusKey !== 'cancelled' && statusKey !== 'delivered'
                  ? `<button type="button" class="btn btn-ghost btn-sm" data-cancel-order="${esc(o.id)}">Cancel</button>`
                  : ''
              }
              <button type="button" class="btn btn-danger btn-sm" data-delete-order="${esc(o.id)}">Delete</button>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function renderCoverPreview() {
    const box = $('#coverPreviewBox');
    const img = $('#coverPreviewImg');
    const zone = $('#idCoverZone');
    if (!box || !img || !zone) return;

    if (pendingCoverImage) {
      img.src = pendingCoverImage;
      box.classList.remove('hidden');
      zone.classList.add('hidden');
    } else {
      img.src = '';
      box.classList.add('hidden');
      zone.classList.remove('hidden');
    }
  }

  function renderIdPreviewStrip() {
    const strip = $('#idImagePreviewStrip');
    const label = $('#galleryCountLabel');
    const clearBtn = $('#clearIdGalleryBtn');
    if (label) label.textContent = pendingGalleryImages.length;
    clearBtn?.classList.toggle('hidden', pendingGalleryImages.length === 0);

    strip.innerHTML = pendingGalleryImages
      .map(
        (src, idx) => `
        <div class="preview-thumb">
          <img src="${esc(src)}" alt="Screenshot ${idx + 1}" />
          <span class="preview-order-badge">#${idx + 1}</span>
          <button type="button" class="preview-remove" data-remove-id-img="${idx}" aria-label="Remove image">✕</button>
          <button type="button" class="preview-set-cover" data-set-cover-img="${idx}">Set Cover</button>
        </div>`
      )
      .join('');
  }

  function renderProofPreviewStrip() {
    const strip = $('#proofPreviewStrip');
    if (!pendingProofImage) {
      strip.innerHTML = '';
      return;
    }
    const ytId = extractYouTubeThumbId(pendingProofImage);
    const ytFallback = ytId ? getYouTubeThumbUrl(ytId, 'hqdefault') : '';
    strip.innerHTML = `
      <div class="preview-thumb" style="width:160px;">
        <img
          src="${esc(pendingProofImage)}"
          alt="Proof preview"
          ${ytId ? `onload="if(this.naturalWidth<=120 && !this.dataset.fb){this.dataset.fb='1';this.src='${esc(ytFallback)}';}" onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='${esc(ytFallback)}';}"` : ''}
        />
        ${ytId ? `<span class="preview-order-badge" style="background:rgba(220,38,38,0.92);">▶ YOUTUBE</span>` : ''}
        <button type="button" class="preview-remove" id="removeProofImgBtn" aria-label="Remove proof media">✕</button>
      </div>
    `;
  }

  function resetIdForm() {
    $('#idForm').reset();
    $('#editIdKey').value = '';
    $('#idFormHeading').textContent = 'Upload New Free Fire ID';
    $('#saveIdBtn').textContent = 'Publish ID to Storefront';
    $('#cancelEditIdBtn').classList.add('hidden');
    pendingCoverImage = '';
    pendingGalleryImages = [];
    renderCoverPreview();
    renderIdPreviewStrip();
  }

  function loadIdIntoForm(idKey) {
    const item = state.ids.find((x) => x.id === idKey);
    if (!item) return;

    $('#editIdKey').value = item.id;
    $('#idTitle').value = item.title || '';
    $('#idCode').value = item.code || '';
    $('#idPrice').value = item.price || '';
    $('#idOriginalPrice').value = item.originalPrice || '';
    $('#idStatus').value = item.status || 'available';
    $('#idBind').value = item.bind || 'Facebook';
    $('#idLevel').value = item.level || '';
    $('#idRank').value = [item.rank, item.likes ? `${item.likes} Likes` : ''].filter(Boolean).join(' • ');
    $('#idHighlights').value = [...(item.evoGuns || []), ...(item.bundles || [])].join(', ');
    $('#idCategory').value = item.category || 'pro';
    $('#idFeatured').checked = Boolean(item.featured);
    $('#idNotes').value = item.notes || '';

    const imgs = Array.isArray(item.images) ? item.images : [];
    pendingCoverImage = imgs[0] || '';
    pendingGalleryImages = imgs.slice(1);
    renderCoverPreview();
    renderIdPreviewStrip();

    $('#idFormHeading').textContent = `Editing ${item.code}`;
    $('#saveIdBtn').textContent = 'Update ID Listing';
    $('#cancelEditIdBtn').classList.remove('hidden');
    switchAdminTab('upload-id');
  }

  function renderAdminIdsList() {
    const q = ($('#adminIdSearch').value || '').trim().toLowerCase();
    const listEl = $('#adminIdsList');
    const items = state.ids.filter((x) => {
      if (adminStatusFilter !== 'all' && x.status !== adminStatusFilter) return false;
      if (!q) return true;
      return x.title.toLowerCase().includes(q) || x.code.toLowerCase().includes(q);
    });

    if (!items.length) {
      listEl.innerHTML = `<p class="muted-text">No IDs match this filter.</p>`;
      return;
    }

    listEl.innerHTML = items
      .map((item) => {
        const statusMeta = getStatusMeta(item.status);
        const thumb = (item.images && item.images[0]) || makeIdBannerSvg({
          code: item.code,
          tierLabel: 'FF ID',
          headline: item.code,
          level: String(item.level || 60),
          rank: item.rank || 'Heroic',
          highlightA: item.bind,
          highlightB: formatINR(item.price)
        });
        const imgCount = (item.images || []).length;
        return `
          <div class="admin-row">
            <div class="admin-row-main">
              <img class="admin-row-thumb" src="${esc(thumb)}" alt="${esc(item.code)}" />
              <div class="admin-row-info">
                <h4>${esc(item.title)}</h4>
                <div class="admin-row-sub">
                  ${esc(item.code)} • ${formatINR(item.price)} • LVL ${esc(item.level)} • ${imgCount} img •
                  <span class="status-badge ${statusMeta.cls}" style="padding:1px 6px;">${statusMeta.label}</span>
                </div>
              </div>
            </div>
            <div class="admin-row-actions">
              <button type="button" class="btn btn-outline btn-sm" data-toggle-status="${esc(item.id)}">
                ${item.status === 'sold' ? 'Mark Available' : 'Mark Sold'}
              </button>
              <button type="button" class="btn btn-ghost btn-sm" data-edit-id="${esc(item.id)}">Edit</button>
              <button type="button" class="btn btn-danger btn-sm" data-delete-id="${esc(item.id)}">Delete</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function renderAdminProofsList() {
    $('#adminProofsCount').textContent = state.proofs.length;
    const listEl = $('#adminProofsList');

    if (!state.proofs.length) {
      listEl.innerHTML = `<p class="muted-text">No proofs uploaded yet.</p>`;
      return;
    }

    listEl.innerHTML = state.proofs
      .map((p) => {
        const thumb = p.image || makeProofBannerSvg({
          badge: getProofTypeLabel(p.type),
          title: p.title,
          amount: p.amount ? formatINR(p.amount) : 'VERIFIED',
          buyer: p.buyer,
          refNo: p.id.toUpperCase()
        });
        return `
          <div class="admin-row">
            <div class="admin-row-main">
              <img class="admin-row-thumb" src="${esc(thumb)}" alt="${esc(p.title)}" />
              <div class="admin-row-info">
                <h4>${esc(p.title)}</h4>
                <div class="admin-row-sub">${esc(p.buyer)} • ${p.amount ? formatINR(p.amount) : ''} • ${esc(p.date || '')}</div>
              </div>
            </div>
            <div class="admin-row-actions">
              <button type="button" class="btn btn-danger btn-sm" data-delete-proof="${esc(p.id)}">Delete</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  async function renderAdminSecurityPanel() {
    const mfaBadge = $('#secBadgeMfa');
    const enableBtn = $('#enableMfaBtn');
    const disableBtn = $('#disableMfaBtn');
    const enrollBox = $('#adminMfaEnrollBox');
    if (!mfaBadge) return;

    const status = await getAdminMfaStatus();
    if (status.hasTotp) {
      mfaBadge.textContent = status.currentLevel === 'aal2' ? 'ACTIVE (AAL2)' : 'ENROLLED';
      mfaBadge.classList.add('is-on');
      enableBtn?.classList.add('hidden');
      disableBtn?.classList.remove('hidden');
      if (disableBtn) disableBtn.dataset.factorId = status.factorId || '';
      enrollBox?.classList.add('hidden');
    } else {
      mfaBadge.textContent = status.supported ? 'NOT SET' : 'UNAVAILABLE';
      mfaBadge.classList.remove('is-on');
      enableBtn?.classList.toggle('hidden', !status.supported);
      disableBtn?.classList.add('hidden');
    }
  }

  function hydrateSettingsForm() {
    const cfg = getCloudStatus().cfg || {};
    $('#settingWhatsapp').value = state.settings.whatsapp || '919211914305';
    if ($('#settingEmail')) $('#settingEmail').value = state.settings.email || 'alokbarman135577@gmail.com';
    if ($('#settingUpiId')) $('#settingUpiId').value = state.settings.upiId || cfg.upiId || 'paytmqr68l0hc@ptys';
    if ($('#settingUpiName')) {
      const savedName = (state.settings.upiName || cfg.upiName || '').trim();
      $('#settingUpiName').value = (!savedName || /^gamerzone(\s*ff)?$/i.test(savedName)) ? 'Alok Barman' : savedName;
    }
    if ($('#settingVerifierUrl')) $('#settingVerifierUrl').value = state.settings.paytmVerifierUrl || cfg.paytmVerifierUrl || '';
    $('#settingTagline').value = state.settings.tagline || '';
    $('#settingNewPasscode').value = '';
    renderAdminSecurityPanel();

    $('#adminTermsList').innerHTML = state.terms
      .map(
        (t) => `
        <div class="admin-row">
          <div class="admin-row-info" style="flex:1;">
            <h4>${esc(t.title)}</h4>
            <div class="admin-row-sub" style="white-space:normal;">${esc(t.body)}</div>
          </div>
          <button type="button" class="btn btn-danger btn-sm" data-delete-term="${esc(t.id)}">Remove</button>
        </div>
      `
      )
      .join('');
  }

  /* ===================== FILE UPLOAD HANDLERS ===================== */

  const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];

  function isSafeRasterImage(file) {
    return Boolean(file && ALLOWED_IMAGE_TYPES.includes(String(file.type || '').toLowerCase()) && file.size <= 10 * 1024 * 1024);
  }

  async function handleCoverFile(file) {
    if (!isSafeRasterImage(file)) {
      showToast('Only JPG, PNG, WebP, or AVIF images under 10 MB are allowed.', 'error');
      return;
    }
    const { hasCloudinary } = getCloudStatus();
    if (hasCloudinary) showToast('Uploading cover thumbnail to Cloudinary...', 'info');
    try {
      pendingCoverImage = await uploadMediaImage(file, 1200);
      renderCoverPreview();
      showToast(hasCloudinary ? 'Cover thumbnail uploaded!' : 'Cover thumbnail ready!', 'success');
    } catch (err) {
      showToast(err.message || `Could not upload ${file.name}`, 'error');
    }
  }

  async function handleIdFiles(fileList) {
    const rawFiles = Array.from(fileList || []);
    const files = rawFiles.filter(isSafeRasterImage);
    if (!files.length) {
      if (rawFiles.length) showToast('Only JPG, PNG, WebP, or AVIF images under 10 MB are allowed (SVG blocked).', 'error');
      return;
    }
    const MAX_ID_SCREENSHOTS = 20;
    const remaining = Math.max(0, MAX_ID_SCREENSHOTS - pendingGalleryImages.length);
    const slice = files.slice(0, remaining);
    if (files.length > remaining) {
      showToast(`Max ${MAX_ID_SCREENSHOTS} gallery screenshots per ID listing.`, 'info');
    }

    const { hasCloudinary } = getCloudStatus();
    if (hasCloudinary && slice.length) showToast(`Uploading ${slice.length} screenshot(s) to Cloudinary...`, 'info');

    for (const file of slice) {
      try {
        const urlOrData = await uploadMediaImage(file, 1200);
        pendingGalleryImages.push(urlOrData);
      } catch (err) {
        showToast(err.message || `Could not process ${file.name}`, 'error');
      }
    }
    renderIdPreviewStrip();
    if (hasCloudinary && slice.length) showToast('Gallery screenshots uploaded!', 'success');
  }

  /* ===================== EVENT BINDINGS ===================== */

  function bindEvents() {
    document.addEventListener('click', (e) => {
      const inspectIdEl = e.target.closest('[data-inspect-id]');
      if (inspectIdEl) {
        openIdInspector(inspectIdEl.dataset.inspectId);
        return;
      }

      const payIdEl = e.target.closest('[data-pay-id]');
      if (payIdEl) {
        openUpiCheckout(payIdEl.dataset.payId);
        return;
      }

      const inspectProofEl = e.target.closest('[data-inspect-proof]');
      if (inspectProofEl) {
        openProofLightbox(inspectProofEl.dataset.inspectProof);
        return;
      }

      const closeDialogBtn = e.target.closest('[data-close-dialog]');
      if (closeDialogBtn) {
        document.getElementById(closeDialogBtn.dataset.closeDialog)?.close();
        return;
      }

      const galleryThumb = e.target.closest('[data-gallery-src]');
      if (galleryThumb) {
        const mainImg = $('#detailMainImg');
        if (mainImg) mainImg.src = galleryThumb.dataset.gallerySrc;
        $$('.gallery-thumb').forEach((t) => t.classList.remove('active'));
        galleryThumb.classList.add('active');
        return;
      }

      const waTrackEl = e.target.closest('[data-wa-track]');
      if (waTrackEl) {
        const code = waTrackEl.dataset.waTrack;
        trackEvent('wa_click', code);
      }

      const routeTarget = e.target.closest('[data-route-path]');
      if (routeTarget) {
        e.preventDefault();
        const rPath = routeTarget.dataset.routePath;
        if (TOPIC_ID_ROUTES[rPath]) {
          navigateStorePage('ids', true, rPath);
        } else {
          const slug = String(rPath || '').replace(/^\/+|\/+$/g, '').toLowerCase();
          navigateStorePage(PATH_ALIAS_MAP[slug] || 'home');
        }
        return;
      }

      const navTarget = e.target.closest('[data-section]');
      if (navTarget) {
        e.preventDefault();
        const secName = navTarget.dataset.section;
        navigateStorePage(secName, true, secName === 'ids' ? '/available-ids' : '');
      }
    });

    const handleRouteSync = () => {
      const target = resolveRouteTarget();
      if (target === 'admin') {
        openAdminConsole();
      } else {
        navigateStorePage(target, false);
      }
    };
    window.addEventListener('hashchange', handleRouteSync);
    window.addEventListener('popstate', handleRouteSync);

    $('#floatingWaBtn')?.addEventListener('click', () => navigateStorePage('contact'));

    ['idDetailDialog', 'proofDialog', 'adminAuthDialog', 'customerAccountDialog', 'customerOrdersDialog', 'upiCheckoutDialog'].forEach((dialogId) => {
      const dlg = document.getElementById(dialogId);
      dlg?.addEventListener('click', (e) => {
        if (e.target !== dlg) return;
        const rect = dlg.getBoundingClientRect();
        const clickedBackdrop =
          e.clientX > 0 &&
          (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom);
        if (clickedBackdrop) dlg.close();
      });
    });

    // Clear embedded media/HTML cleanly when Proof or Inspector dialogs close or cancel
    $('#proofDialog')?.addEventListener('close', () => {
      const el = $('#proofDialogContent');
      if (el) el.innerHTML = '';
    });
    $('#idDetailDialog')?.addEventListener('close', () => {
      const el = $('#idDetailContent');
      if (el) el.innerHTML = '';
    });

    $('#copyOfficialWaBtn')?.addEventListener('click', () => {
      const num = '+' + normalizeWhatsAppPhone(state.settings.whatsapp);
      navigator.clipboard?.writeText(num);
      showToast(`WhatsApp number copied: ${num}`, 'success');
    });
    $('#copyOfficialEmailBtn')?.addEventListener('click', () => {
      const em = state.settings.email || 'alokbarman135577@gmail.com';
      navigator.clipboard?.writeText(em);
      showToast(`Email copied: ${em}`, 'success');
    });

    $('#sellIdValuationForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const lvl = $('#sellLevelInput').value.trim();
      const bind = $('#sellBindInput').value;
      const highlights = $('#sellHighlightsInput').value.trim();
      const price = $('#sellPriceInput').value.trim();
      const phone = $('#sellPhoneInput').value.trim();
      const waPhone = normalizeWhatsAppPhone(state.settings.whatsapp);
      const summary = `Sell FF ID Request -> Level ${lvl} | Bind: ${bind} | Items: ${highlights} | Expected: ₹${price} | Seller Contact: ${phone}`;
      const waLink = `https://wa.me/${waPhone}?text=${encodeURIComponent('Hi GamerZone FF! ' + summary)}`;
      const box = $('#sellResultBox');
      if (box) {
        box.innerHTML = `
          <strong>✅ Sell Request Ready!</strong><br />
          ${esc(summary)}<br /><br />
          <a href="${esc(waLink)}" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm">Optional: Send Directly on WhatsApp ↗</a>
        `;
        box.classList.remove('hidden');
      }
      navigator.clipboard?.writeText(summary);
      trackEvent('sell_valuation_submit', `LVL ${lvl} (${formatINR(price)})`);
      showToast('Valuation summary ready & copied!', 'success');
    });

    $('#upiCheckoutDialog')?.addEventListener('close', stopPayVerifyPolling);

    $('#proceedToQrBtn')?.addEventListener('click', advanceToPaytmQrStep);
    $('#skipToQrBtn')?.addEventListener('click', () => {
      if ($('#payBuyerName')) $('#payBuyerName').value = '';
      if ($('#payBuyerEmail')) $('#payBuyerEmail').value = '';
      advanceToPaytmQrStep();
    });
    $('#backToStep1Btn')?.addEventListener('click', () => {
      stopPayVerifyPolling();
      showCheckoutStep(1);
    });

    $('#copyUpiIdBtn')?.addEventListener('click', () => {
      const upi = $('#checkoutUpiId')?.textContent || 'paytmqr68l0hc@ptys';
      navigator.clipboard?.writeText(upi);
      showToast(`UPI ID copied: ${upi}`, 'success');
    });

    $('#upiCheckoutForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      verifyCurrentPaytmOrder(false);
    });

    $('#openOrdersBtn')?.addEventListener('click', openCustomerOrdersModal);

    $('#categoryQuickGrid')?.addEventListener('click', (e) => {
      const card = e.target.closest('[data-quick-cat]');
      if (!card) return;
      const cat = card.dataset.quickCat;
      activeIdFilter = activeIdFilter === cat ? 'all' : cat;
      $$('#categoryQuickGrid .cat-quick-card').forEach((c) => c.classList.toggle('active', c.dataset.quickCat === activeIdFilter));
      $$('#idFilterChips .chip').forEach((c) => c.classList.toggle('active', c.dataset.filter === activeIdFilter));
      trackEvent('filter_ids', activeIdFilter);
      renderIdsGrid();
    });

    $('#idSearchInput').addEventListener('input', (e) => {
      searchQuery = e.target.value;
      renderIdsGrid();
    });

    $('#idSortSelect').addEventListener('change', (e) => {
      sortMode = e.target.value;
      renderIdsGrid();
    });

    $('#idFilterChips').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-filter]');
      if (!btn) return;
      activeIdFilter = btn.dataset.filter;
      $$('#idFilterChips .chip').forEach((c) => c.classList.toggle('active', c === btn));
      $$('#categoryQuickGrid .cat-quick-card').forEach((c) => c.classList.toggle('active', c.dataset.quickCat === activeIdFilter));
      trackEvent('filter_ids', activeIdFilter);
      renderIdsGrid();
    });

    $('#resetFiltersBtn').addEventListener('click', () => {
      activeIdFilter = 'all';
      searchQuery = '';
      $('#idSearchInput').value = '';
      $$('#idFilterChips .chip').forEach((c) => c.classList.toggle('active', c.dataset.filter === 'all'));
      $$('#categoryQuickGrid .cat-quick-card').forEach((c) => c.classList.remove('active'));
      renderIdsGrid();
    });

    $('#proofFilterChips').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-proof-filter]');
      if (!btn) return;
      activeProofFilter = btn.dataset.proofFilter;
      $$('#proofFilterChips .chip').forEach((c) => c.classList.toggle('active', c === btn));
      trackEvent('filter_proofs', activeProofFilter);
      renderProofsGrid();
    });

    $('#proofPrevBtn')?.addEventListener('click', () => {
      $('#homeProofsPreview')?.scrollBy({ left: -340, behavior: 'smooth' });
    });
    $('#proofNextBtn')?.addEventListener('click', () => {
      $('#homeProofsPreview')?.scrollBy({ left: 340, behavior: 'smooth' });
    });

    // Batman Dark Knight Login Interactive Cowl
    const batCard = $('#batmanLoginCard');
    const batEyes = $('#batmanEyes');
    const batStatus = $('#batmanStatusText');
    const emailInput = $('#adminEmailInput');
    const passInput = $('#adminPasscodeInput');

    emailInput?.addEventListener('focus', () => {
      batCard?.classList.remove('is-stealth');
      if (batStatus) batStatus.textContent = 'SCANNING IDENTITY...';
    });
    emailInput?.addEventListener('input', () => {
      if (!batEyes) return;
      const offset = Math.max(-4, Math.min(4, (emailInput.value.length - 10) * 0.35));
      batEyes.style.transform = `translateX(${offset}px)`;
    });
    passInput?.addEventListener('focus', () => {
      batCard?.classList.add('is-stealth');
      if (batEyes) batEyes.style.transform = 'translateX(0)';
      if (batStatus) batStatus.textContent = 'STEALTH CIPHER MODE';
    });
    passInput?.addEventListener('blur', () => {
      batCard?.classList.remove('is-stealth');
      if (batStatus) batStatus.textContent = 'BATCAVE WATCHING';
    });

    ['openAdminBtn', 'footerAdminBtn', 'mobileAdminBtn'].forEach((id) => {
      document.getElementById(id).addEventListener('click', openAuthOrDashboard);
    });

    $('#authModeTabs')?.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-auth-mode]');
      if (tab) setAuthModalMode(tab.dataset.authMode);
    });

    $('#togglePassVisBtn')?.addEventListener('click', () => {
      const inp = $('#adminPasscodeInput');
      if (!inp) return;
      inp.type = inp.type === 'password' ? 'text' : 'password';
    });

    $('#googleSignInBtn')?.addEventListener('click', async () => {
      $('#authErrorMsg')?.classList.add('hidden');
      try {
        if (!global.firebase || !global.firebase.auth) {
          throw new Error('Firebase Auth is loading. Please try again in a second.');
        }
        const provider = new global.firebase.auth.GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        try {
          const cred = await global.firebase.auth().signInWithPopup(provider);
          const gEmail = (cred.user?.email || '').toLowerCase();
          clearQuickCustomerSession();
          if (gEmail) bindDeviceAccount(currentDeviceId, gEmail).catch(() => {});
          await completeCustomerLogin(cred.user, `Welcome, ${cred.user.displayName || cred.user.email}!`);
        } catch (popupErr) {
          if (
            popupErr.code === 'auth/popup-blocked' ||
            popupErr.code === 'auth/operation-not-supported-in-this-environment'
          ) {
            await global.firebase.auth().signInWithRedirect(provider);
            return;
          }
          throw popupErr;
        }
      } catch (err) {
        const msg =
          err.code === 'auth/operation-not-allowed' || err.code === 'auth/configuration-not-found'
            ? 'Enable Google Sign-In in Firebase Console -> Authentication -> Sign-in method.'
            : err.code === 'auth/popup-closed-by-user' || err.code === 'auth/cancelled-popup-request'
              ? 'Google sign-in popup was closed. Please try again.'
              : err.message || 'Google login failed.';
        $('#authErrorMsg').textContent = msg;
        $('#authErrorMsg').classList.remove('hidden');
      }
    });

    $('#backToStoreBtn').addEventListener('click', closeAdminConsole);

    $('#adminLogoutBtn').addEventListener('click', async () => {
      sessionStorage.removeItem(SESSION_AUTH_KEY);
      sessionStorage.removeItem(SESSION_PIN_OK_KEY);
      await signOutAdminSupabase();
      closeAdminConsole();
      await updateAuthUI();
      showToast('Admin panel locked.', 'info');
    });

    ['click', 'keydown', 'touchstart'].forEach((evt) => {
      $('#adminView')?.addEventListener(evt, resetAdminIdleTimer, { passive: true });
    });

    const triggerBatError = () => {
      if (!batCard) return;
      batCard.classList.remove('is-error');
      void batCard.offsetWidth;
      batCard.classList.add('is-error');
    };

    function showPinStep2Dialog() {
      pendingAdminStep2 = true;
      $('#supabaseEmailGroup')?.classList.add('hidden');
      $('#adminPasscodeInput')?.closest('.form-group')?.classList.add('hidden');
      $('#batmanMfaGroup')?.classList.add('hidden');
      if ($('#batmanMfaInput')) $('#batmanMfaInput').required = false;
      $('#batmanPinGroup')?.classList.remove('hidden');
      if ($('#batmanPinInput')) {
        $('#batmanPinInput').required = true;
        $('#batmanPinInput').focus();
      }
      if ($('#authSubmitLabel')) $('#authSubmitLabel').textContent = 'VERIFY DEVICE PIN';
      if ($('#batmanSubtitle')) $('#batmanSubtitle').textContent = 'Admin Identity Verified • Enter Device Security PIN';
      if (batStatus) batStatus.textContent = 'STEP 2B: DEVICE PIN';
      refreshLockoutUI();
    }

    function showMfaStep2Dialog(factorId) {
      pendingAdminMfa = { factorId };
      $('#supabaseEmailGroup')?.classList.add('hidden');
      $('#adminPasscodeInput')?.closest('.form-group')?.classList.add('hidden');
      $('#batmanPinGroup')?.classList.add('hidden');
      if ($('#batmanPinInput')) $('#batmanPinInput').required = false;
      $('#batmanMfaGroup')?.classList.remove('hidden');
      if ($('#batmanMfaInput')) {
        $('#batmanMfaInput').required = true;
        $('#batmanMfaInput').value = '';
        $('#batmanMfaInput').focus();
      }
      if ($('#authSubmitLabel')) $('#authSubmitLabel').textContent = 'VERIFY 2FA OTP';
      if ($('#batmanSubtitle')) $('#batmanSubtitle').textContent = 'Admin 2FA Active • Enter 6-Digit Authenticator OTP';
      if (batStatus) batStatus.textContent = 'STEP 2: AUTHENTICATOR 2FA';
      refreshLockoutUI();
    }

    $('#adminLoginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      $('#authErrorMsg').classList.add('hidden');

      if (refreshLockoutUI()) {
        triggerBatError();
        return;
      }

      const { hasSupabase } = getCloudStatus();
      const rawId = ($('#adminEmailInput')?.value || '').trim();
      const pass = ($('#adminPasscodeInput')?.value || '').trim();

      // Step 2A: Real Supabase TOTP Authenticator 2FA Challenge (Server-Enforced AAL2)
      if (pendingAdminMfa && pendingAdminMfa.factorId) {
        const otp = ($('#batmanMfaInput')?.value || '').replace(/\s+/g, '');
        try {
          await verifyAdminMfaTotp(pendingAdminMfa.factorId, otp);
          pendingAdminMfa = null;
          clearAuthFailures();
          if (localStorage.getItem(ADMIN_PIN_HASH_KEY)) {
            showPinStep2Dialog();
            return;
          }
          $('#adminAuthDialog').close();
          await openAdminConsole();
          showToast('Authenticator 2FA Verified! Welcome, Admin.', 'success');
        } catch (err) {
          recordFailedAttempt(true);
          triggerBatError();
          $('#authErrorMsg').textContent = err.message || 'Invalid 6-digit Authenticator OTP.';
          $('#authErrorMsg').classList.remove('hidden');
          if (refreshLockoutUI()) {
            await signOutAdminSupabase().catch(() => {});
            setAuthModalMode('signin');
          }
        }
        return;
      }

      // Step 2B: Salted Batcave Device PIN Verification (Admin Only)
      if (pendingAdminStep2) {
        const pinVal = ($('#batmanPinInput')?.value || '').trim();
        const pinOk = await verifyStoredAdminPin(pinVal);
        if (pinOk) {
          clearAuthFailures();
          sessionStorage.setItem(SESSION_PIN_OK_KEY, '1');
          pendingAdminStep2 = false;
          $('#adminAuthDialog').close();
          await openAdminConsole();
          showToast('Security Vault Verified! Welcome, Admin.', 'success');
        } else {
          recordFailedAttempt(true);
          triggerBatError();
          $('#authErrorMsg').textContent = 'Invalid Device Security PIN.';
          $('#authErrorMsg').classList.remove('hidden');
          if (refreshLockoutUI()) {
            await signOutAdminSupabase().catch(() => {});
            setAuthModalMode('signin');
          }
        }
        return;
      }

      if (!rawId || !pass) {
        triggerBatError();
        $('#authErrorMsg').textContent = 'Please enter your Email/Username and Password.';
        $('#authErrorMsg').classList.remove('hidden');
        return;
      }

      // Customer Create Account Mode (Firebase Auth — Strictly blocks Admin emails from signup)
      if (authMode === 'signup') {
        if (isAdminEmail(rawId)) {
          recordFailedAttempt(true);
          triggerBatError();
          $('#authErrorMsg').textContent = 'Restricted Admin address cannot be registered here.';
          $('#authErrorMsg').classList.remove('hidden');
          return;
        }
        const name = ($('#authNameInput')?.value || '').trim();
        if (!rawId.includes('@')) {
          triggerBatError();
          $('#authErrorMsg').textContent = 'Please enter a valid email address (e.g. you@gmail.com) to create an account.';
          $('#authErrorMsg').classList.remove('hidden');
          return;
        }
        if (pass.length < 6) {
          triggerBatError();
          $('#authErrorMsg').textContent = 'Password must be at least 6 characters.';
          $('#authErrorMsg').classList.remove('hidden');
          return;
        }
        try {
          if (!global.firebase || !global.firebase.auth) {
            throw new Error('Firebase Auth is not available.');
          }
          const bound = await checkDeviceBoundAccount(currentDeviceId);
          if (bound && bound.toLowerCase() !== rawId.toLowerCase()) {
            throw new Error(`Security Policy: This device (${currentDeviceId}) is already linked to ${bound}. Please Sign In with ${bound} or Continue with Google.`);
          }
          const cred = await global.firebase.auth().createUserWithEmailAndPassword(rawId, pass);
          if (name) {
            await cred.user.updateProfile({ displayName: name });
          }
          clearQuickCustomerSession();
          await bindDeviceAccount(currentDeviceId, rawId);
          await completeCustomerLogin(cred.user, `Account created! Welcome, ${name || rawId}`);
        } catch (err) {
          triggerBatError();
          const msg =
            err.code === 'auth/operation-not-allowed' || err.code === 'auth/configuration-not-found'
              ? 'Enable Email/Password sign-in in Firebase Console -> Authentication -> Sign-in method.'
              : err.message || 'Could not create account.';
          $('#authErrorMsg').textContent = msg;
          $('#authErrorMsg').classList.remove('hidden');
        }
        return;
      }

      // Unified Sign-In Mode:
      // 1) Official Admin Auth (Isolated Fail-Closed Path — NEVER falls back to customer mode!)
      if (isAdminEmail(rawId)) {
        if (!hasSupabase) {
          const pinHashExists = Boolean(localStorage.getItem(ADMIN_PIN_HASH_KEY));
          if (pinHashExists && (await verifyStoredAdminPin(pass))) {
            clearQuickCustomerSession();
            clearAuthFailures();
            sessionStorage.setItem(SESSION_AUTH_KEY, '1');
            $('#adminAuthDialog').close();
            await openAdminConsole();
            showToast('Welcome to the Admin Console!', 'success');
            return;
          }
          recordFailedAttempt(true);
          triggerBatError();
          $('#authErrorMsg').textContent = 'Cloud Admin Auth required or invalid security PIN.';
          $('#authErrorMsg').classList.remove('hidden');
          return;
        }

        try {
          await signInAdminSupabase(rawId, pass);
          clearQuickCustomerSession();
          try { await global.firebase?.auth?.().signOut(); } catch {}
          currentCustomer = null;

          const srv = await verifyAdminServerAuth(ADMIN_ALLOWLIST);
          if (!srv.authorized && srv.needsMfa && srv.factorId) {
            showMfaStep2Dialog(srv.factorId);
            return;
          }
          if (!srv.authorized) {
            throw new Error('Server rejected Admin verification.');
          }

          if (localStorage.getItem(ADMIN_PIN_HASH_KEY)) {
            showPinStep2Dialog();
            return;
          }

          clearAuthFailures();
          $('#adminAuthDialog').close();
          await openAdminConsole();
          showToast('Verified Admin Access Granted!', 'success');
        } catch {
          recordFailedAttempt(true);
          triggerBatError();
          $('#authErrorMsg').textContent = 'Invalid Admin credentials. Brute-force protection active.';
          $('#authErrorMsg').classList.remove('hidden');
        }
        return;
      }

      // 2) Customer Sign-In: Existing Firebase Account OR Instant Customer Login
      if (rawId.includes('@') && pass.length >= 6 && global.firebase && global.firebase.auth) {
        try {
          const cred = await global.firebase.auth().signInWithEmailAndPassword(rawId, pass);
          clearQuickCustomerSession();
          bindDeviceAccount(currentDeviceId, rawId).catch(() => {});
          await completeCustomerLogin(cred.user, `Welcome back, ${cred.user.displayName || cred.user.email}!`);
          return;
        } catch (err) {
          // If account does not exist yet on Firebase, let new customer auto-login seamlessly
          if (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') {
            try {
              const newCred = await global.firebase.auth().createUserWithEmailAndPassword(rawId, pass);
              clearQuickCustomerSession();
              bindDeviceAccount(currentDeviceId, rawId).catch(() => {});
              await completeCustomerLogin(newCred.user, `Logged in! Welcome, ${rawId}`);
              return;
            } catch (createErr) {
              if (createErr.code === 'auth/email-already-in-use') {
                triggerBatError();
                $('#authErrorMsg').textContent = 'Wrong password for this email. Try again or tap "Continue with Google".';
                $('#authErrorMsg').classList.remove('hidden');
                return;
              }
            }
          }
        }
      }

      // 3) Instant Customer Quick Session (works for ANY username or short passcode entered by customers — zero Admin access)
      const displayLabel = rawId.includes('@') ? rawId.split('@')[0] : rawId;
      const normalizedEmail = rawId.includes('@')
        ? rawId.toLowerCase()
        : `${rawId.toLowerCase().replace(/[^a-z0-9._-]/g, '') || 'gamer'}@customer.gamerzone`;
      const quickUser = {
        displayName: displayLabel,
        email: normalizedEmail,
        uid: 'cust-' + currentDeviceId,
        isQuickCustomer: true
      };
      saveQuickCustomerSession(quickUser);
      bindDeviceAccount(currentDeviceId, normalizedEmail).catch(() => {});
      await completeCustomerLogin(quickUser, `Logged in as ${displayLabel}!`);
    });

    $('#adminMenuBtn')?.addEventListener('click', () => {
      const isClosed = $('#adminDrawer')?.classList.contains('hidden');
      setAdminDrawerOpen(Boolean(isClosed));
    });
    $('#adminDrawerCloseBtn')?.addEventListener('click', () => setAdminDrawerOpen(false));
    $('#adminDrawerBackdrop')?.addEventListener('click', () => setAdminDrawerOpen(false));
    $('#drawerLiveStoreBtn')?.addEventListener('click', () => {
      setAdminDrawerOpen(false);
      closeAdminConsole();
    });
    $('#drawerLockAdminBtn')?.addEventListener('click', () => {
      setAdminDrawerOpen(false);
      $('#adminLogoutBtn')?.click();
    });

    $$('#adminDrawer [data-admin-tab]').forEach((tab) => {
      tab.addEventListener('click', () => switchAdminTab(tab.dataset.adminTab));
    });

    $$('#adminMobileNav [data-admin-tab]').forEach((tab) => {
      tab.addEventListener('click', () => switchAdminTab(tab.dataset.adminTab));
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && $('#adminDrawer') && !$('#adminDrawer').classList.contains('hidden')) {
        setAdminDrawerOpen(false);
      }
    });

    document.addEventListener('click', (e) => {
      const jump = e.target.closest('[data-jump-tab]');
      if (jump) switchAdminTab(jump.dataset.jumpTab);
    });

    $('#overviewRecentList')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-overview-edit]');
      if (btn) loadIdIntoForm(btn.dataset.overviewEdit);
    });

    $('#seedStarterDataBtn')?.addEventListener('click', async () => {
      try {
        const seed = getDefaultState();
        await syncStateToSupabase(seed);
        state = await loadStoreState();
        renderAllStorefront();
        renderAdminDashboard();
        showToast('6 starter IDs & 4 proofs loaded to Supabase!', 'success');
      } catch (err) {
        showToast(err.message || 'Could not seed starter data.', 'error');
      }
    });

    // Cover Thumbnail Uploader (tap anywhere on dropzone or button)
    const coverZone = $('#idCoverZone');
    const coverInput = $('#idCoverInput');
    if (coverZone && coverInput) {
      coverZone.addEventListener('click', (e) => {
        if (e.target !== coverInput) coverInput.click();
      });
      coverZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        coverZone.classList.add('dragover');
      });
      coverZone.addEventListener('dragleave', () => coverZone.classList.remove('dragover'));
      coverZone.addEventListener('drop', (e) => {
        e.preventDefault();
        coverZone.classList.remove('dragover');
        if (e.dataTransfer.files[0]) handleCoverFile(e.dataTransfer.files[0]);
      });
    }
    $('#changeCoverBtn')?.addEventListener('click', () => coverInput?.click());
    $('#removeCoverBtn')?.addEventListener('click', () => {
      pendingCoverImage = '';
      renderCoverPreview();
    });
    coverInput?.addEventListener('change', (e) => {
      if (e.target.files[0]) handleCoverFile(e.target.files[0]);
      coverInput.value = '';
    });

    // Multiple Gallery Screenshots Uploader (tap anywhere on dropzone or button)
    const idZone = $('#idUploadZone');
    const idInput = $('#idImagesInput');
    if (idZone && idInput) {
      idZone.addEventListener('click', (e) => {
        if (e.target !== idInput) idInput.click();
      });
      idZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        idZone.classList.add('dragover');
      });
      idZone.addEventListener('dragleave', () => idZone.classList.remove('dragover'));
      idZone.addEventListener('drop', (e) => {
        e.preventDefault();
        idZone.classList.remove('dragover');
        handleIdFiles(e.dataTransfer.files);
      });
    }
    idInput?.addEventListener('change', (e) => {
      handleIdFiles(e.target.files);
      idInput.value = '';
    });

    $('#idImagePreviewStrip').addEventListener('click', (e) => {
      const setCov = e.target.closest('[data-set-cover-img]');
      if (setCov) {
        const idx = Number(setCov.dataset.setCoverImg);
        const chosen = pendingGalleryImages[idx];
        if (!chosen) return;
        pendingGalleryImages.splice(idx, 1);
        if (pendingCoverImage) pendingGalleryImages.unshift(pendingCoverImage);
        pendingCoverImage = chosen;
        renderCoverPreview();
        renderIdPreviewStrip();
        showToast('Moved screenshot to Cover Thumbnail!', 'success');
        return;
      }
      const rem = e.target.closest('[data-remove-id-img]');
      if (!rem) return;
      pendingGalleryImages.splice(Number(rem.dataset.removeIdImg), 1);
      renderIdPreviewStrip();
    });

    $('#clearIdGalleryBtn')?.addEventListener('click', () => {
      if (!pendingGalleryImages.length) return;
      pendingGalleryImages = [];
      renderIdPreviewStrip();
      showToast('All gallery screenshots cleared.', 'info');
    });

    $('#cancelEditIdBtn').addEventListener('click', () => {
      const wasEditing = Boolean($('#editIdKey')?.value);
      resetIdForm();
      showToast('Edit cancelled.', 'info');
      if (wasEditing) {
        switchAdminTab('manage-ids');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });

    $('#idForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const editKey = $('#editIdKey').value;
      const maxCodeNum = state.ids.reduce((max, x) => {
        const m = String(x.code || '').match(/(\d+)$/);
        return m ? Math.max(max, Number(m[1])) : max;
      }, 100);
      const code = ($('#idCode').value || '').trim() || `GZ-${maxCodeNum + 1}`;
      const title = $('#idTitle').value.trim();
      const price = Number($('#idPrice').value) || 0;
      const originalPrice = Number($('#idOriginalPrice').value) || 0;
      const status = $('#idStatus').value;
      const bind = $('#idBind').value;
      const level = Number($('#idLevel').value) || 60;
      const rawRank = $('#idRank').value.trim();
      const rank = rawRank.split('•')[0].trim() || 'Heroic';
      const likesMatch = rawRank.match(/([\d.]+k?)\s*likes/i);
      const likes = likesMatch ? likesMatch[1].toUpperCase() : '';
      const uid = 'Protected';
      const category = $('#idCategory').value;
      const featured = $('#idFeatured').checked;
      const highlights = $('#idHighlights').value.split(',').map((s) => s.trim()).filter(Boolean);
      const evoRegex = /evo|ak|mp40|scar|m1014|m1887|ump|famas|xm8|groza|thompson|woodpecker|lv\.?\s*\d|max/i;
      const evoGuns = highlights.filter((h) => evoRegex.test(h));
      const bundles = highlights.filter((h) => !evoRegex.test(h));
      const notes = $('#idNotes').value.trim();

      const fallbackImg = makeIdBannerSvg({
        code,
        tierLabel: `${category.toUpperCase()} ACCOUNT`,
        headline: title.slice(0, 26),
        level: String(level),
        rank,
        highlightA: evoGuns[0] || bundles[0] || 'Verified Account',
        highlightB: `${bind} Bind • Verified by GamerZone FF`
      });

      const combined = [pendingCoverImage, ...pendingGalleryImages].filter(Boolean);
      const images = combined.length ? combined : [fallbackImg];

      if (featured) {
        state.ids.forEach((x) => {
          x.featured = false;
        });
      }

      let savedItem;
      if (editKey) {
        const idx = state.ids.findIndex((x) => x.id === editKey);
        if (idx !== -1) {
          savedItem = {
            ...state.ids[idx],
            code, title, price, originalPrice, status, bind, level, likes, rank, uid, category, featured, evoGuns, bundles, notes, images
          };
          state.ids[idx] = savedItem;
        }
      } else {
        savedItem = {
          id: 'id-' + Date.now(),
          code, title, price, originalPrice, status, bind, level, likes, rank, uid, category, featured, evoGuns, bundles, notes, images,
          createdAt: Date.now()
        };
        state.ids.unshift(savedItem);
      }

      try {
        if (savedItem) await upsertIdListing(savedItem, state.ids);
        await saveStoreState(state);
        showToast(editKey ? `${code} updated!` : `${code} published!`, 'success');
        resetIdForm();
        renderAllStorefront();
        renderAdminDashboard();
        switchAdminTab('manage-ids');
      } catch (err) {
        showToast(err.message || 'Cloud save failed.', 'error');
      }
    });

    $('#adminIdSearch').addEventListener('input', renderAdminIdsList);

    $('#adminStatusChips')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-admin-status]');
      if (!btn) return;
      adminStatusFilter = btn.dataset.adminStatus;
      $$('#adminStatusChips .chip').forEach((c) => c.classList.toggle('active', c === btn));
      renderAdminIdsList();
    });

    $('#refreshAnalyticsBtn')?.addEventListener('click', () => {
      renderAnalyticsPanel();
      showToast('Live analytics refreshed.', 'info');
    });

    $('#anRangeTabs')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-an-range]');
      if (!btn) return;
      analyticsRange = btn.dataset.anRange === '7d' ? '7d' : '1d';
      $$('#anRangeTabs .chip-btn').forEach((c) => c.classList.toggle('active', c === btn));
      renderAnalyticsPanel();
    });

    $('#anDevicesList')?.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-unbind-device]');
      if (!btn) return;
      await unbindDeviceAccount(btn.dataset.unbindDevice);
      await renderAnalyticsPanel();
      showToast('Device account lock cleared.', 'info');
    });

    $('#copyTrackingSqlBtn')?.addEventListener('click', async () => {
      const sqlText = typeof getTrackingSetupSql === 'function' ? getTrackingSetupSql() : '';
      if (!sqlText) return;
      try {
        await navigator.clipboard?.writeText(sqlText);
        showToast('Complete SQL copied! Supabase SQL Editor mein paste karke Run karein.', 'success');
      } catch {
        showToast('Clipboard blocked — open supabase-schema.sql from project files.', 'error');
      }
    });

    // Admin QR Orders & Payment Confirmation
    $('#adminOrderFilterChips')?.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-admin-order-filter]');
      if (!chip) return;
      adminOrderFilter = chip.dataset.adminOrderFilter || 'all';
      $$('#adminOrderFilterChips .chip-btn').forEach((c) => c.classList.toggle('active', c === chip));
      renderAdminOrdersList();
    });

    $('#adminOrderSearch')?.addEventListener('input', () => {
      renderAdminOrdersList();
    });

    $('#refreshAdminOrdersBtn')?.addEventListener('click', async () => {
      await renderAdminOrdersList();
      showToast('QR orders refreshed.', 'info');
    });

    async function markOrderItemAsSold(targetOrder) {
      if (!targetOrder) return;
      const matched = state.ids.find(
        (x) => x.id === targetOrder.item_id || (targetOrder.item_code && x.code === targetOrder.item_code)
      );
      if (matched && matched.status !== 'sold') {
        matched.status = 'sold';
        await upsertIdListing(matched, state.ids);
        await saveStoreState(state);
        renderAllStorefront();
        renderAdminDashboard();
      }
    }

    $('#adminOrdersList')?.addEventListener('click', async (e) => {
      const confirmBtn = e.target.closest('[data-confirm-order-pay]');
      if (confirmBtn) {
        const ordId = confirmBtn.dataset.confirmOrderPay;
        confirmBtn.disabled = true;
        try {
          const { orders } = await loadCustomerOrders({ isAdmin: true });
          const target = orders.find((o) => o.id === ordId);
          if (!target) return;
          const cleanNote = String(target.note || '').replace(/\s*•?\s*Awaiting payment confirmation/i, '').trim();
          target.status = 'paid';
          target.note = cleanNote ? `${cleanNote} • Payment confirmed by Admin` : 'Payment confirmed by Admin';
          target.isAdminAction = true;
          await upsertCustomerOrder(target);
          await markOrderItemAsSold(target);
          await renderAdminOrdersList();
          showToast(`Payment confirmed for ${target.order_code}! ID marked SOLD.`, 'success');
        } catch (err) {
          showToast(err.message || 'Could not confirm payment.', 'error');
        } finally {
          confirmBtn.disabled = false;
        }
        return;
      }

      const deliveredBtn = e.target.closest('[data-mark-order-delivered]');
      if (deliveredBtn) {
        const ordId = deliveredBtn.dataset.markOrderDelivered;
        deliveredBtn.disabled = true;
        try {
          const { orders } = await loadCustomerOrders({ isAdmin: true });
          const target = orders.find((o) => o.id === ordId);
          if (!target) return;
          target.status = 'delivered';
          target.note = `${target.note ? target.note + ' • ' : ''}ID Delivered`;
          target.isAdminAction = true;
          await upsertCustomerOrder(target);
          await markOrderItemAsSold(target);
          await renderAdminOrdersList();
          showToast(`Order ${target.order_code} marked DELIVERED!`, 'success');
        } catch (err) {
          showToast(err.message || 'Could not update delivery status.', 'error');
        } finally {
          deliveredBtn.disabled = false;
        }
        return;
      }

      const cancelBtn = e.target.closest('[data-cancel-order]');
      if (cancelBtn) {
        const ordId = cancelBtn.dataset.cancelOrder;
        cancelBtn.disabled = true;
        try {
          const { orders } = await loadCustomerOrders({ isAdmin: true });
          const target = orders.find((o) => o.id === ordId);
          if (!target) return;
          target.status = 'cancelled';
          target.isAdminAction = true;
          await upsertCustomerOrder(target);
          await renderAdminOrdersList();
          showToast(`Order ${target.order_code} cancelled.`, 'info');
        } catch (err) {
          showToast(err.message || 'Could not cancel order.', 'error');
        } finally {
          cancelBtn.disabled = false;
        }
        return;
      }

      const del = e.target.closest('[data-delete-order]');
      if (!del) return;
      try {
        await deleteCustomerOrder(del.dataset.deleteOrder);
        await renderAdminOrdersList();
        showToast('Order deleted.', 'info');
      } catch (err) {
        showToast(err.message || 'Delete failed.', 'error');
      }
    });

    $('#adminIdsList').addEventListener('click', async (e) => {
      const toggleBtn = e.target.closest('[data-toggle-status]');
      if (toggleBtn) {
        const item = state.ids.find((x) => x.id === toggleBtn.dataset.toggleStatus);
        if (!item) return;
        item.status = item.status === 'sold' ? 'available' : 'sold';
        try {
          await upsertIdListing(item, state.ids);
          await saveStoreState(state);
          renderAllStorefront();
          renderAdminDashboard();
          showToast(`${item.code} marked ${item.status.toUpperCase()}`, 'success');
        } catch (err) {
          showToast(err.message || 'Update failed.', 'error');
        }
        return;
      }

      const editBtn = e.target.closest('[data-edit-id]');
      if (editBtn) {
        loadIdIntoForm(editBtn.dataset.editId);
        return;
      }

      const delBtn = e.target.closest('[data-delete-id]');
      if (delBtn) {
        const targetId = delBtn.dataset.deleteId;
        try {
          await deleteIdListing(targetId);
          state.ids = state.ids.filter((x) => x.id !== targetId);
          await saveStoreState(state);
          renderAllStorefront();
          renderAdminDashboard();
          showToast('Listing removed.', 'info');
        } catch (err) {
          showToast(err.message || 'Delete failed.', 'error');
        }
      }
    });

    // Proof Upload via YouTube Video Link + Name + Note
    const proofYtInput = $('#proofYoutubeUrl');
    proofYtInput?.addEventListener('input', () => {
      const ytId = extractYouTubeId(proofYtInput.value);
      pendingProofImage = ytId ? getYouTubeThumbUrl(ytId, 'maxresdefault') : '';
      renderProofPreviewStrip();
    });

    $('#proofPreviewStrip')?.addEventListener('click', (e) => {
      if (e.target.id === 'removeProofImgBtn') {
        pendingProofImage = '';
        if (proofYtInput) proofYtInput.value = '';
        renderProofPreviewStrip();
      }
    });

    $('#proofForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const title = ($('#proofTitle')?.value || '').trim();
      const rawYtUrl = proofYtInput ? proofYtInput.value.trim() : '';
      const ytId = extractYouTubeId(rawYtUrl);
      const note = ($('#proofNote')?.value || '').trim();
      if (!ytId) {
        showToast('Please paste a valid YouTube or Shorts video link.', 'error');
        proofYtInput?.focus();
        return;
      }

      const refId = 'proof-' + Date.now();
      const date = new Date().toISOString().slice(0, 10);
      const image = getYouTubeThumbUrl(ytId, 'maxresdefault');

      const proofObj = {
        id: refId,
        title,
        type: 'handover',
        amount: 0,
        buyer: title,
        date,
        note,
        image,
        createdAt: Date.now()
      };

      try {
        await upsertDealProof(proofObj);
        state.proofs.unshift(proofObj);
        await saveStoreState(state);
        $('#proofForm').reset();
        pendingProofImage = '';
        renderProofPreviewStrip();
        renderAllStorefront();
        renderAdminDashboard();
        showToast('Deal proof published!', 'success');
      } catch (err) {
        showToast(err.message || 'Could not save proof.', 'error');
      }
    });

    $('#adminProofsList').addEventListener('click', async (e) => {
      const del = e.target.closest('[data-delete-proof]');
      if (!del) return;
      const targetId = del.dataset.deleteProof;
      try {
        await deleteDealProof(targetId);
        state.proofs = state.proofs.filter((p) => p.id !== targetId);
        await saveStoreState(state);
        renderAllStorefront();
        renderAdminDashboard();
        showToast('Proof deleted.', 'info');
      } catch (err) {
        showToast(err.message || 'Delete failed.', 'error');
      }
    });

    // Settings & Terms
    $('#settingsForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      state.settings.whatsapp = normalizeWhatsAppPhone($('#settingWhatsapp').value.trim());
      if ($('#settingEmail')) state.settings.email = $('#settingEmail').value.trim();
      if ($('#settingUpiId')) state.settings.upiId = $('#settingUpiId').value.trim() || 'paytmqr68l0hc@ptys';
      if ($('#settingUpiName')) state.settings.upiName = $('#settingUpiName').value.trim() || 'Alok Barman';
      if ($('#settingVerifierUrl')) state.settings.paytmVerifierUrl = $('#settingVerifierUrl').value.trim();
      state.settings.tagline = $('#settingTagline').value.trim();

      const newPin = $('#settingNewPasscode').value.trim();
      if (newPin) {
        if (newPin.length < 6) {
          showToast('High-Security Device PIN must be at least 6 characters.', 'error');
          return;
        }
        await saveSaltedAdminPin(newPin);
        $('#settingNewPasscode').value = '';
      }

      try {
        await saveSiteSettings(state.settings);
        await saveStoreState(state);
        renderAllStorefront();
        showToast('Store settings updated!', 'success');
      } catch (err) {
        showToast(err.message || 'Settings save failed.', 'error');
      }
    });

    // High-Security Admin Vault & Authenticator 2FA Controls
    $('#enableMfaBtn')?.addEventListener('click', async () => {
      try {
        const res = await enrollAdminMfaTotp();
        pendingAdminMfaEnrollId = res.factorId;
        const qrEl = $('#adminMfaQrBox');
        if (qrEl) {
          qrEl.innerHTML = '';
          if (typeof global.QRCode === 'function' && res.uri) {
            new global.QRCode(qrEl, {
              text: res.uri,
              width: 138,
              height: 138,
              colorDark: '#060911',
              colorLight: '#ffffff',
              correctLevel: global.QRCode.CorrectLevel.M
            });
          }
        }
        if ($('#adminMfaSecretText')) $('#adminMfaSecretText').textContent = res.secret || '---';
        if ($('#adminMfaVerifyCode')) $('#adminMfaVerifyCode').value = '';
        $('#adminMfaEnrollBox')?.classList.remove('hidden');
        showToast('Scan QR in Google Authenticator, then enter 6-digit OTP.', 'info');
      } catch (err) {
        showToast(err.message || 'Could not start 2FA setup.', 'error');
      }
    });

    $('#cancelMfaEnrollBtn')?.addEventListener('click', () => {
      pendingAdminMfaEnrollId = '';
      $('#adminMfaEnrollBox')?.classList.add('hidden');
    });

    $('#verifyAdminMfaBtn')?.addEventListener('click', async () => {
      const code = ($('#adminMfaVerifyCode')?.value || '').trim();
      if (!pendingAdminMfaEnrollId) return;
      try {
        await verifyAdminMfaTotp(pendingAdminMfaEnrollId, code);
        pendingAdminMfaEnrollId = '';
        $('#adminMfaEnrollBox')?.classList.add('hidden');
        await renderAdminSecurityPanel();
        showToast('Google Authenticator 2FA is now ACTIVE!', 'success');
      } catch (err) {
        showToast(err.message || 'Invalid 6-digit OTP code.', 'error');
      }
    });

    $('#disableMfaBtn')?.addEventListener('click', async () => {
      const factorId = $('#disableMfaBtn')?.dataset.factorId;
      if (!factorId) return;
      try {
        await disableAdminMfaTotp(factorId);
        await renderAdminSecurityPanel();
        showToast('Authenticator 2FA disabled.', 'info');
      } catch (err) {
        showToast(err.message || 'Could not disable 2FA (AAL2 session required).', 'error');
      }
    });

    $('#lockNowAdminBtn')?.addEventListener('click', () => {
      $('#adminLogoutBtn')?.click();
    });

    $('#lockAllSessionsBtn')?.addEventListener('click', async () => {
      try {
        sessionStorage.removeItem(SESSION_AUTH_KEY);
        sessionStorage.removeItem(SESSION_PIN_OK_KEY);
        await signOutAllAdminSessions();
        closeAdminConsole();
        await updateAuthUI();
        showToast('Signed out from ALL devices globally!', 'success');
      } catch (err) {
        showToast(err.message || 'Could not revoke global sessions.', 'error');
      }
    });

    $('#addTermForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const term = {
        id: 'term-' + Date.now(),
        title: $('#newTermTitle').value.trim(),
        body: $('#newTermBody').value.trim()
      };
      try {
        await addTermRule(term, state.terms.length + 1);
        state.terms.push(term);
        await saveStoreState(state);
        $('#addTermForm').reset();
        renderAllStorefront();
        hydrateSettingsForm();
        showToast('Term added!', 'success');
      } catch (err) {
        showToast(err.message || 'Could not add term.', 'error');
      }
    });

    $('#adminTermsList').addEventListener('click', async (e) => {
      const del = e.target.closest('[data-delete-term]');
      if (!del) return;
      const targetId = del.dataset.deleteTerm;
      try {
        await deleteTermRule(targetId);
        state.terms = state.terms.filter((t) => t.id !== targetId);
        await saveStoreState(state);
        renderAllStorefront();
        hydrateSettingsForm();
        showToast('Term removed.', 'info');
      } catch (err) {
        showToast(err.message || 'Delete failed.', 'error');
      }
    });

    // Cloud/Backup tabs removed; keep init clean
    initAiStoreChatbot();
  }

  /* ===================== AI STORE ASSISTANT CHATBOX ===================== */

  const AI_LANG_KEY = 'gz_ai_lang_v1';

  const AI_COPY = {
    hinglish: {
      placeholder: 'Budget likho (e.g. under 2000), Sakura, ya buy steps...',
      welcome: (count, phone) =>
        `Namaste! Main **GamerZone AI** hoon. Store me abhi **${count} verified FF IDs** available hain.\n\nAap apna budget (jaise **"under 2000"**), bundle (**Sakura / Cobra / Evo**), payment steps, ya **Proofs** pooch sakte ho — ya seedha WhatsApp Desk (**+${phone}**) par baat kar sakte ho.`,
      chips: [
        { label: 'IDs Under ₹2000', prompt: 'under 2000' },
        { label: 'Rare / Sakura IDs', prompt: 'sakura' },
        { label: 'All Stock', prompt: 'all ids' },
        { label: 'How to Buy?', prompt: 'kaise kharide' },
        { label: 'Safe / Proof?', prompt: 'proof trusted' },
        { label: 'Sell My ID', prompt: 'sell my id' },
        { label: 'Official Desk', prompt: 'contact number' }
      ],
      inspectBtn: 'Inspect',
      buyBtn: 'Buy QR',
      soldTag: 'SOLD',
      stockHeader: (n) => `Live inventory se **${n} matching verified IDs** mili:`,
      noStockMatch: (q) =>
        `"**${q}**" ke liye exact match abhi stock me nahi mila, lekin neeche hamari available verified IDs dekho ya Official Desk se custom ID demand bhejo.`,
      howToBuy:
        `**2-Step Verified Checkout (Zero Scam):**\n1️⃣ Kisi bhi ID par **Buy via Paytm / UPI QR** dabao.\n2️⃣ Optional details bharo (ya Skip karo) aur **Dynamic Paytm Business QR** scan karke pay karo.\n3️⃣ **Check & Confirm Payment** dabate hi UTR auto-verify hoke WhatsApp (+91 9211914305) par full ID transfer milta hai.`,
      trustProof:
        `**100% Verified & Trusted Store:**\nHar deal ka live payment + delivery proof **Deal Proofs** page par uploaded hai. Official transactions sirf **Paytm Business UPI** aur verified WhatsApp **+91 9211914305** se hote hain.`,
      sellInfo:
        `**Apni Free Fire ID Sell Karna Chahte Ho?**\nLevel, Bind type (Google/FB/VK), Evo Guns aur expected price **Sell Your ID** form me daalo — instant valuation & direct WhatsApp link mil jayega.`,
      termsInfo:
        `**Bind & Refund Policy:**\nSaari IDs clean bind & full access recovery check ke saath milti hain. Payment confirm hone se pehle ya baad ki saari rules **Terms** page par clear hain.`,
      contactInfo: (phone, email) =>
        `**GamerZone FF Official Desk:**\n📱 WhatsApp: **+${phone}**\n📧 Email: **${email}**\nSirf inhi official handles se deal karein — kisi random DM par bharosa na karein.`,
      fallback: (count) =>
        `Main aapki ID search, budget filter, UPI QR payment steps, proofs aur selling me help kar sakta hoon. Abhi **${count} IDs** available hain — neeche live picks dekho ya type karo jaise **"under 3000"** ya **"evo"**.`,
      btnIds: 'All IDs Dekho',
      btnProofs: 'Deal Proofs',
      btnProcess: 'How It Works',
      btnSell: 'Sell ID Form',
      btnTerms: 'Rules & Terms',
      btnDesk: 'Official Desk',
      btnWa: 'Chat on WhatsApp ↗'
    },
    hi: {
      placeholder: 'बजट लिखें (जैसे under 2000), Sakura, या खरीदने के स्टेप्स...',
      welcome: (count, phone) =>
        `नमस्ते! मैं **GamerZone AI** हूँ। स्टोर में अभी **${count} वेरिफाइड FF IDs** उपलब्ध हैं।\n\nआप अपना बजट (जैसे **"under 2000"**), बंडल (**Sakura / Cobra / Evo**), पेमेंट स्टेप्स या **प्रूफ** पूछ सकते हैं, या सीधे WhatsApp (**+${phone}**) पर बात कर सकते हैं।`,
      chips: [
        { label: '₹2000 से कम IDs', prompt: 'under 2000' },
        { label: 'Rare / Sakura IDs', prompt: 'sakura' },
        { label: 'पूरा स्टॉक', prompt: 'all ids' },
        { label: 'कैसे खरीदें?', prompt: 'kaise kharide' },
        { label: 'भरोसा / प्रूफ?', prompt: 'proof trusted' },
        { label: 'ID बेचनी है', prompt: 'sell my id' },
        { label: 'ऑफिशियल डेस्क', prompt: 'contact number' }
      ],
      inspectBtn: 'देखें',
      buyBtn: 'QR से खरीदें',
      soldTag: 'बिक गई',
      stockHeader: (n) => `लाइव स्टॉक में **${n} वेरिफाइड IDs** मिली हैं:`,
      noStockMatch: (q) =>
        `"**${q}**" से सटीक मैच अभी उपलब्ध नहीं है, लेकिन नीचे उपलब्ध वेरिफाइड IDs देखें या WhatsApp डेस्क पर कस्टम डिमांड भेजें।`,
      howToBuy:
        `**2-स्टेप वेरिफाइड चेकआउट:**\n1️⃣ किसी भी ID पर **Buy via Paytm / UPI QR** दबाएँ।\n2️⃣ वैकल्पिक जानकारी भरें (या Skip करें) और **Paytm Business QR** स्कैन करके भुगतान करें।\n3️⃣ **Check & Confirm Payment** दबाते ही UTR वेरिफाई होकर WhatsApp (+91 9211914305) पर ID डिलीवरी मिलती है।`,
      trustProof:
        `**100% सुरक्षित और वेरिफाइड स्टोर:**\nहर डील का पेमेंट और डिलीवरी प्रूफ **Deal Proofs** पेज पर उपलब्ध है। सभी पेमेंट केवल वेरिफाइड **Paytm Business UPI** और WhatsApp **+91 9211914305** से होते हैं।`,
      sellInfo:
        `**अपनी Free Fire ID बेचें:**\n**Sell Your ID** फॉर्म में लेवल, बाइंड टाइप, Evo गन और अपनी कीमत भरें — तुरंत वैल्यूएशन और डायरेक्ट WhatsApp लिंक मिल जाएगा।`,
      termsInfo:
        `**बाइंड और नियम:**\nसभी IDs क्लीन बाइंड और फुल एक्सेस जांच के साथ दी जाती हैं। पूरे नियम **Terms** पेज पर पढ़ें।`,
      contactInfo: (phone, email) =>
        `**GamerZone FF ऑफिशियल डेस्क:**\n📱 WhatsApp: **+${phone}**\n📧 ईमेल: **${email}**\nकेवल इन्हीं आधिकारिक नंबर/ईमेल से डील करें।`,
      fallback: (count) =>
        `मैं आपको ID खोजने, बजट फ़िल्टर, पेमेंट स्टेप्स, प्रूफ और ID बेचने में मदद कर सकता हूँ। अभी **${count} IDs** उपलब्ध हैं — नीचे देखें या **"under 3000"** लिखें।`,
      btnIds: 'सभी IDs देखें',
      btnProofs: 'डील प्रूफ देखें',
      btnProcess: 'खरीदने की प्रक्रिया',
      btnSell: 'ID बेचें फॉर्म',
      btnTerms: 'नियम व शर्तें',
      btnDesk: 'ऑफिशियल डेस्क',
      btnWa: 'WhatsApp पर चैट करें ↗'
    },
    en: {
      placeholder: 'Ask budget (e.g. under 2000), Sakura, buy steps...',
      welcome: (count, phone) =>
        `Welcome! I am **GamerZone AI**. We currently have **${count} verified FF IDs** in stock.\n\nAsk me by budget (e.g. **"under 2000"**), rare skins (**Sakura / Cobra / Evo**), payment steps, or **Deal Proofs** — or connect directly via WhatsApp (**+${phone}**).`,
      chips: [
        { label: 'IDs Under ₹2000', prompt: 'under 2000' },
        { label: 'Rare / Sakura IDs', prompt: 'sakura' },
        { label: 'All Stock', prompt: 'all ids' },
        { label: 'How to Buy?', prompt: 'how to buy' },
        { label: 'Safe / Proof?', prompt: 'proof trusted' },
        { label: 'Sell My ID', prompt: 'sell my id' },
        { label: 'Official Desk', prompt: 'contact number' }
      ],
      inspectBtn: 'Inspect',
      buyBtn: 'Buy QR',
      soldTag: 'SOLD',
      stockHeader: (n) => `Found **${n} verified IDs** matching your request:`,
      noStockMatch: (q) =>
        `No exact available match for "**${q}**" right now, so here are our top live IDs (or message our Official Desk for custom requests).`,
      howToBuy:
        `**2-Step Verified Checkout:**\n1️⃣ Tap **Buy via Paytm / UPI QR** on any ID.\n2️⃣ Fill optional contact details (or Skip) and pay using the **Dynamic Paytm Business QR**.\n3️⃣ Tap **Check & Confirm Payment** to verify your UTR and receive account transfer on WhatsApp (+91 9211914305).`,
      trustProof:
        `**100% Verified & Trusted Store:**\nEvery completed delivery and payment receipt is showcased on our **Deal Proofs** page. Official payments run strictly through verified **Paytm Business UPI** & WhatsApp **+91 9211914305**.`,
      sellInfo:
        `**Want to Sell Your Free Fire ID?**\nOpen the **Sell Your ID** form, enter level, bind type, Evo guns, and expected price to generate an instant valuation & direct WhatsApp quote.`,
      termsInfo:
        `**Account Transfer & Rules:**\nAll accounts are screened for clean bind status and complete recovery safety. Review full guidelines on the **Terms** page.`,
      contactInfo: (phone, email) =>
        `**GamerZone FF Official Desk:**\n📱 WhatsApp: **+${phone}**\n📧 Email: **${email}**\nAlways verify these official handles before sending funds.`,
      fallback: (count) =>
        `I can search **${count} live verified IDs** by budget or bundle, explain UPI QR checkout, show deal proofs, or open the Sell ID form. Try typing **"under 2500"** or **"evo"**!`,
      btnIds: 'Browse All IDs',
      btnProofs: 'View Proofs',
      btnProcess: 'How It Works',
      btnSell: 'Sell ID Form',
      btnTerms: 'Rules & Terms',
      btnDesk: 'Official Desk',
      btnWa: 'Chat on WhatsApp ↗'
    }
  };

  function formatAiText(raw) {
    return esc(String(raw || ''))
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\n/g, '<br />');
  }

  function buildAiMiniCardMarkup(item, copy) {
    const cover = esc((item.images && item.images[0]) || '');
    const title = esc(item.title || 'Verified FF ID');
    const code = esc(item.code || item.id || '');
    const meta = esc(`LVL ${item.level || '—'} • ${item.bind || 'Clean'} • ${item.category || 'ID'}`);
    const isSold = String(item.status || '').toLowerCase() === 'sold';
    const actionBtn = isSold
      ? `<button type="button" class="ai-mini-btn" disabled>${esc(copy.soldTag)}</button>`
      : `<button type="button" class="ai-mini-btn is-buy" data-pay-id="${esc(item.id)}">${esc(copy.buyBtn)}</button>`;

    return `
      <div class="ai-mini-id-card">
        <img class="ai-mini-thumb" src="${cover}" alt="${title}" loading="lazy" />
        <div class="ai-mini-info">
          <div class="ai-mini-top">
            <span class="ai-mini-code">${code}</span>
            <span class="ai-mini-price">${esc(formatINR(item.price))}</span>
          </div>
          <div class="ai-mini-title" title="${title}">${title}</div>
          <div class="ai-mini-meta">${meta}</div>
          <div class="ai-mini-btns">
            <button type="button" class="ai-mini-btn" data-inspect-id="${esc(item.id)}">${esc(copy.inspectBtn)}</button>
            ${actionBtn}
          </div>
        </div>
      </div>
    `;
  }

  function findAiInventoryMatches(queryText) {
    const q = String(queryText || '').toLowerCase().trim();
    const allIds = Array.isArray(state && state.ids) ? state.ids : [];
    const available = allIds.filter((item) => String(item.status || '').toLowerCase() !== 'sold');
    const pool = available.length ? available : allIds;

    // 1. Price / budget extraction: "under 2000", "2000 tak", "below 1500", "₹3000"
    const budgetMatch = q.match(/(?:under|below|less than|within|upto|up to|max|tak|ke andar|kam|₹|rs\.?)\s*(\d{2,6})|(\d{3,6})\s*(?:tak|ke andar|under|below|rs|inr)/i);
    if (budgetMatch) {
      const cap = Number(budgetMatch[1] || budgetMatch[2] || 0);
      if (cap > 0) {
        return pool
          .filter((item) => Number(item.price || 0) <= cap)
          .sort((a, b) => Number(b.price || 0) - Number(a.price || 0))
          .slice(0, 4);
      }
    }

    // 2. Cheap / budget intent
    if (/(cheap|budget|sasta|sasti|low price|kam price|min price)/i.test(q)) {
      return [...pool].sort((a, b) => Number(a.price || 0) - Number(b.price || 0)).slice(0, 4);
    }

    // 3. Explicit "all ids" / "show stock"
    if (/(all id|all ids|show stock|available|stock dikhao|id dikhao|list|store)/i.test(q)) {
      return pool.slice(0, 4);
    }

    // 4. Token keyword match against code, title, category, bundles, evoGuns, bind, description
    const stopWords = new Set(['id', 'ids', 'ff', 'free', 'fire', 'chahiye', 'chaiye', 'dikhao', 'show', 'me', 'hai', 'kya', 'best', 'good', 'account', 'bhai', 'sir']);
    const tokens = q
      .replace(/[^\w\s-]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 2 && !stopWords.has(t));

    if (!tokens.length) return [];

    const scored = pool
      .map((item) => {
        const hay = [
          item.code,
          item.title,
          item.category,
          item.rank,
          item.bind,
          item.description,
          ...(item.bundles || []),
          ...(item.evoGuns || [])
        ]
          .join(' ')
          .toLowerCase();
        let score = 0;
        for (const tok of tokens) {
          if (hay.includes(tok)) score += 1;
        }
        return { item, score };
      })
      .filter((row) => row.score > 0)
      .sort((a, b) => b.score - a.score || Number(a.item.price || 0) - Number(b.item.price || 0));

    return scored.slice(0, 4).map((row) => row.item);
  }

  function buildAiReply(userText, lang) {
    const copy = AI_COPY[lang] || AI_COPY.hinglish;
    const q = String(userText || '').toLowerCase().trim();
    const waPhone = normalizeWhatsAppPhone((state && state.settings && state.settings.whatsapp) || '919211914305');
    const email = (state && state.settings && state.settings.email) || 'alokbarman135577@gmail.com';
    const waHref = `https://wa.me/${waPhone}?text=${encodeURIComponent('Hi GamerZone FF! Mujhe verified FF ID ke baare me help chahiye.')}`;
    const available = (Array.isArray(state && state.ids) ? state.ids : []).filter(
      (i) => String(i.status || '').toLowerCase() !== 'sold'
    );

    const actions = [];
    let cards = [];
    let text = '';

    const matchedIds = findAiInventoryMatches(q);

    if (/(sell|bechna|bechni|valuation|apni id|sell my)/i.test(q)) {
      text = copy.sellInfo;
      actions.push({ label: copy.btnSell, section: 'sell' });
      actions.push({ label: copy.btnWa, href: waHref, isWa: true });
    } else if (/(how to buy|kaise|kharid|process|qr|paytm|upi|utr|payment|pay|order|delivery|step)/i.test(q)) {
      text = copy.howToBuy;
      actions.push({ label: copy.btnIds, section: 'ids' });
      actions.push({ label: copy.btnProcess, section: 'process' });
    } else if (/(proof|scam|trust|trusted|real|fake|legit|safe|bharosa|guarantee)/i.test(q)) {
      text = copy.trustProof;
      actions.push({ label: copy.btnProofs, section: 'proofs' });
      actions.push({ label: copy.btnDesk, section: 'contact' });
    } else if (/(bind|refund|term|rule|policy|facebook|google|vk|recovery)/i.test(q)) {
      text = copy.termsInfo;
      actions.push({ label: copy.btnTerms, section: 'terms' });
      actions.push({ label: copy.btnIds, section: 'ids' });
    } else if (/(contact|whatsapp|number|call|email|owner|admin|desk|support|help)/i.test(q)) {
      text = copy.contactInfo(waPhone, email);
      actions.push({ label: copy.btnWa, href: waHref, isWa: true });
      actions.push({ label: copy.btnDesk, section: 'contact' });
    } else if (matchedIds.length) {
      text = copy.stockHeader(matchedIds.length);
      cards = matchedIds;
      actions.push({ label: copy.btnIds, section: 'ids' });
    } else if (/^(hi|hello|hey|hlo|namaste|namaskar|bhai|bro|yo)[\s!.]*$/i.test(q)) {
      text = copy.welcome(available.length, waPhone);
      cards = available.slice(0, 2);
      actions.push({ label: copy.btnIds, section: 'ids' });
      actions.push({ label: copy.btnProofs, section: 'proofs' });
    } else {
      text = /(under|below|sakura|cobra|evo|hip|criminal|angel|prime|max|\d{3,6})/i.test(q)
        ? copy.noStockMatch(userText.trim())
        : copy.fallback(available.length);
      cards = available.slice(0, 2);
      actions.push({ label: copy.btnIds, section: 'ids' });
      actions.push({ label: copy.btnWa, href: waHref, isWa: true });
    }

    return { text, cards, actions };
  }

  function initAiStoreChatbot() {
    const launcher = $('#aiChatLauncher');
    const drawer = $('#aiChatDrawer');
    const closeBtn = $('#aiChatCloseBtn');
    const langTabs = $('#aiChatLangTabs');
    const msgBox = $('#aiChatMessages');
    const chipsBox = $('#aiChatQuickChips');
    const form = $('#aiChatForm');
    const input = $('#aiChatInput');
    const unreadDot = $('#aiChatUnreadDot');
    if (!launcher || !drawer || !msgBox || !chipsBox || !form || !input) return;

    let currentLang = localStorage.getItem(AI_LANG_KEY) || 'hinglish';
    if (!AI_COPY[currentLang]) currentLang = 'hinglish';
    let hasGreeted = false;

    function scrollBottom() {
      msgBox.scrollTop = msgBox.scrollHeight;
    }

    function appendUserBubble(text) {
      const row = document.createElement('div');
      row.className = 'ai-msg-row is-user';
      row.innerHTML = `<div class="ai-msg-bubble">${formatAiText(text)}</div>`;
      msgBox.appendChild(row);
      scrollBottom();
    }

    function appendBotBubble(payload, lang) {
      const copy = AI_COPY[lang] || AI_COPY.hinglish;
      const row = document.createElement('div');
      row.className = 'ai-msg-row is-bot';

      let html = `<div class="ai-msg-bubble">${formatAiText(payload.text)}</div>`;
      if (payload.cards && payload.cards.length) {
        html += `<div class="ai-mini-cards">${payload.cards.map((c) => buildAiMiniCardMarkup(c, copy)).join('')}</div>`;
      }
      if (payload.actions && payload.actions.length) {
        html += `<div class="ai-msg-actions">${payload.actions
          .map((act) => {
            if (act.href) {
              return `<a class="ai-action-link is-wa" href="${esc(act.href)}" target="_blank" rel="noopener">${esc(act.label)}</a>`;
            }
            return `<button type="button" class="ai-action-link" data-section="${esc(act.section)}">${esc(act.label)}</button>`;
          })
          .join('')}</div>`;
      }

      row.innerHTML = html;
      msgBox.appendChild(row);
      scrollBottom();
    }

    function renderLanguageUi() {
      const copy = AI_COPY[currentLang] || AI_COPY.hinglish;
      input.placeholder = copy.placeholder;
      langTabs?.querySelectorAll('.ai-lang-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.aiLang === currentLang);
      });
      chipsBox.innerHTML = copy.chips
        .map((c) => `<button type="button" class="ai-chip-btn" data-ai-prompt="${esc(c.prompt)}">${esc(c.label)}</button>`)
        .join('');
    }

    function showWelcome(forceNew = false) {
      if (hasGreeted && !forceNew) return;
      hasGreeted = true;
      const copy = AI_COPY[currentLang] || AI_COPY.hinglish;
      const waPhone = normalizeWhatsAppPhone((state && state.settings && state.settings.whatsapp) || '919211914305');
      const availableCount = (Array.isArray(state && state.ids) ? state.ids : []).filter(
        (i) => String(i.status || '').toLowerCase() !== 'sold'
      ).length;
      appendBotBubble(
        {
          text: copy.welcome(availableCount, waPhone),
          cards: [],
          actions: [
            { label: copy.btnIds, section: 'ids' },
            { label: copy.btnProofs, section: 'proofs' }
          ]
        },
        currentLang
      );
    }

    function setAiChatOpen(open) {
      drawer.classList.toggle('hidden', !open);
      launcher.classList.toggle('hidden', open);
      launcher.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) {
        unreadDot?.classList.add('is-read');
        if (!hasGreeted) showWelcome(false);
        trackEvent('ai_chat_open');
        setTimeout(() => {
          scrollBottom();
          if (window.innerWidth >= 768) input.focus();
        }, 60);
      }
    }

    function submitQuery(rawPrompt) {
      const clean = String(rawPrompt || '').trim();
      if (!clean) return;
      appendUserBubble(clean);
      trackEvent('ai_chat_query', clean.slice(0, 60));
      const reply = buildAiReply(clean, currentLang);
      appendBotBubble(reply, currentLang);
    }

    renderLanguageUi();

    launcher.addEventListener('click', () => setAiChatOpen(true));
    closeBtn?.addEventListener('click', () => setAiChatOpen(false));

    langTabs?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-ai-lang]');
      if (!btn) return;
      const next = btn.dataset.aiLang;
      if (!AI_COPY[next] || next === currentLang) return;
      currentLang = next;
      localStorage.setItem(AI_LANG_KEY, currentLang);
      renderLanguageUi();
      showWelcome(true);
    });

    chipsBox.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-ai-prompt]');
      if (!chip) return;
      submitQuery(chip.dataset.aiPrompt);
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = input.value.trim();
      if (!q) return;
      input.value = '';
      submitQuery(q);
    });

    // Auto-close drawer when user clicks Inspect / Buy QR / Section button inside chat
    drawer.addEventListener('click', (e) => {
      if (e.target.closest('[data-inspect-id], [data-pay-id], [data-section]')) {
        setAiChatOpen(false);
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !drawer.classList.contains('hidden')) {
        setAiChatOpen(false);
      }
    });
  }

  function initFirebaseApp() {
    currentCustomer = loadQuickCustomerSession();
    try {
      const fbCfg = global.GZConfig && global.GZConfig.FIREBASE_CONFIG;
      if (fbCfg && fbCfg.projectId && global.firebase && !global.firebase.apps.length) {
        global.firebase.initializeApp(fbCfg);
        if (window.location.protocol.startsWith('http') && global.firebase.analytics) {
          global.firebase.analytics();
        }
      }
      if (global.firebase && global.firebase.auth) {
        global.firebase.auth().getRedirectResult().then((res) => {
          if (res && res.user) {
            clearQuickCustomerSession();
            currentCustomer = res.user;
            if (res.user.email) bindDeviceAccount(currentDeviceId, res.user.email).catch(() => {});
            updateAuthUI();
            showToast(`Welcome, ${res.user.displayName || res.user.email}!`, 'success');
          }
        }).catch(() => {});
        global.firebase.auth().onAuthStateChanged((user) => {
          currentCustomer = user || loadQuickCustomerSession();
          updateAuthUI();
        });
      }
    } catch {
      // Analytics/Auth optional; never block app startup
    }
  }

  let scrollWaveObserver = null;

  function observeScrollCards() {
    if (!window.matchMedia('(prefers-reduced-motion: no-preference)').matches) return;
    const targets = $$(
      '#storeView .id-card, #proofsGrid .proof-card, #storeView .hub-card, #storeView .seo-guide-card, #storeView .process-card, #storeView .term-item, #storeView .faq-item, #storeView .home-preview-section .section-head, #storeView .hub-head'
    );
    if (!('IntersectionObserver' in window)) {
      targets.forEach((el) => {
        el.classList.remove('gz-scroll-wait');
        el.classList.add('gz-scroll-in');
      });
      return;
    }

    if (!scrollWaveObserver) {
      scrollWaveObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.remove('gz-scroll-wait');
              entry.target.classList.add('gz-scroll-in');
              scrollWaveObserver.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.08, rootMargin: '0px 0px -36px 0px' }
      );
    }

    targets.forEach((el, idx) => {
      if (el.closest('.store-page.hidden')) return;
      if (el.dataset.scrollBound === '1') return;
      el.dataset.scrollBound = '1';
      el.style.transitionDelay = `${(idx % 3) * 75}ms`;
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.94 && rect.bottom > 0) {
        el.classList.add('gz-scroll-in');
      } else {
        el.classList.add('gz-scroll-wait');
        scrollWaveObserver.observe(el);
      }
    });
  }

  function initScrollReveals() {
    const sections = $$('.reveal-section');
    if (!('IntersectionObserver' in window)) {
      sections.forEach((s) => s.classList.add('is-visible'));
    } else {
      const obs = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-visible');
              obs.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.08, rootMargin: '0px 0px -30px 0px' }
      );
      sections.forEach((s) => obs.observe(s));
    }

    observeScrollCards();

    // Accessible Pause/Play control for continuous marquee highlights strip
    const tickerPauseBtn = $('#tickerPauseBtn');
    const tickerTrack = $('#liveTickerTrack');
    if (tickerPauseBtn && tickerTrack) {
      tickerPauseBtn.addEventListener('click', () => {
        const paused = tickerTrack.classList.toggle('is-paused');
        tickerPauseBtn.textContent = paused ? 'Play' : 'Pause';
        tickerPauseBtn.setAttribute('aria-label', paused ? 'Play moving highlights ticker' : 'Pause moving highlights ticker');
      });
    }

    // Desktop cursor holo spotlight across ID & Portal cards
    if (window.matchMedia('(hover: hover)').matches && window.matchMedia('(prefers-reduced-motion: no-preference)').matches) {
      document.addEventListener(
        'pointermove',
        (e) => {
          const card = e.target.closest?.('.id-card, .hub-card');
          if (!card) return;
          const rect = card.getBoundingClientRect();
          card.style.setProperty('--mx', `${Math.round(e.clientX - rect.left)}px`);
          card.style.setProperty('--my', `${Math.round(e.clientY - rect.top)}px`);
        },
        { passive: true }
      );
    }

    const prefersMotion = window.matchMedia('(prefers-reduced-motion: no-preference)').matches;

    // Silky Lenis-Style Smooth Wheel Momentum Scroll on Desktop Storefront
    if (prefersMotion && window.matchMedia('(pointer: fine)').matches) {
      let targetScrollY = window.scrollY || 0;
      let currentScrollY = targetScrollY;
      let wheelRafId = 0;

      const stepSmoothWheel = () => {
        const diff = targetScrollY - currentScrollY;
        if (Math.abs(diff) < 0.6) {
          currentScrollY = targetScrollY;
          window.scrollTo(0, targetScrollY);
          wheelRafId = 0;
          return;
        }
        currentScrollY += diff * 0.12;
        window.scrollTo(0, currentScrollY);
        wheelRafId = requestAnimationFrame(stepSmoothWheel);
      };

      window.addEventListener(
        'wheel',
        (e) => {
          if (e.ctrlKey || document.querySelector('dialog[open]') || !$('#adminView')?.classList.contains('hidden')) {
            return;
          }
          const innerScroll = e.target.closest?.('.modal-body-scroll, .ai-chat-messages, .proofs-rail, .filter-chips');
          if (innerScroll) return;

          e.preventDefault();
          const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
          if (!wheelRafId) currentScrollY = window.scrollY || 0;
          targetScrollY = Math.max(0, Math.min(maxY, (wheelRafId ? targetScrollY : currentScrollY) + e.deltaY * 1.15));
          if (!wheelRafId) {
            wheelRafId = requestAnimationFrame(stepSmoothWheel);
          }
        },
        { passive: false }
      );

      window.addEventListener(
        'scroll',
        () => {
          if (!wheelRafId) {
            currentScrollY = window.scrollY || 0;
            targetScrollY = currentScrollY;
          }
        },
        { passive: true }
      );
    }

    // Fallback for browsers without CSS Scroll-Driven Animations (matches modern-web-guidance)
    const supportsScroll = CSS.supports('animation-timeline', 'scroll()');
    if (!supportsScroll && prefersMotion) {
      const progressBar = $('#scrollProgressBar');
      const cloudLayers = $$('#cloudSkyStage .cloud-layer[data-parallax-x]');
      const curtainLeft = $('.hero-cloud-curtain.is-left');
      const curtainRight = $('.hero-cloud-curtain.is-right');
      const heroCentered = $('.hero-centered');
      let rafPending = false;

      const updateScrollMotion = () => {
        rafPending = false;
        const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const y = window.scrollY || 0;
        const pct = Math.min(1, Math.max(0, y / maxScroll));
        if (progressBar) {
          progressBar.style.transform = `scaleX(${pct})`;
        }
        cloudLayers.forEach((layer) => {
          const dx = (Number(layer.dataset.parallaxX) || 0) * pct;
          const dy = (Number(layer.dataset.parallaxY) || 0) * pct;
          layer.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
        });
        const heroPct = Math.min(1, y / 560);
        if (curtainLeft) {
          curtainLeft.style.transform = `translate3d(${-36 * heroPct}vw, ${-55 * heroPct}px, 0) scale(${1 + 0.3 * heroPct})`;
          curtainLeft.style.opacity = String(0.96 - 0.9 * heroPct);
        }
        if (curtainRight) {
          curtainRight.style.transform = `translate3d(${36 * heroPct}vw, ${-55 * heroPct}px, 0) scale(${1 + 0.3 * heroPct})`;
          curtainRight.style.opacity = String(0.96 - 0.9 * heroPct);
        }
        if (heroCentered) {
          heroCentered.style.transform = `perspective(1000px) translate3d(0, ${-34 * heroPct}px, ${-60 * heroPct}px) scale(${1 - 0.12 * heroPct})`;
          heroCentered.style.opacity = String(1 - 0.78 * heroPct);
        }
      };

      window.addEventListener(
        'scroll',
        () => {
          if (!rafPending) {
            rafPending = true;
            requestAnimationFrame(updateScrollMotion);
          }
        },
        { passive: true }
      );
      updateScrollMotion();
    }
  }

  function dismissGzLoader() {
    const loader = $('#gzLoader');
    document.body.classList.remove('is-booting');
    if (!loader || loader.classList.contains('is-leaving')) return;
    loader.classList.add('is-leaving');
    setTimeout(() => {
      loader.classList.add('hidden');
      loader.setAttribute('aria-hidden', 'true');
    }, 450);
  }

  async function init() {
    const bootStartedAt = Date.now();
    const failsafeTimer = setTimeout(dismissGzLoader, 3400);
    $('#gzLoader')?.addEventListener('click', () => {
      if (Date.now() - bootStartedAt >= 550) dismissGzLoader();
    });

    try {
      const earlyRoute = resolveRouteTarget();
      if (earlyRoute !== 'admin') {
        applyPageSeoMeta(earlyRoute, earlyRoute === 'ids' ? getActiveTopicPath('ids') : '');
      }
      currentDeviceId = getOrCreateDeviceId();
      initFirebaseApp();
      state = await loadStoreState();
      renderAllStorefront();
      bindEvents();
      initScrollReveals();
      await updateAuthUI();

      const geoPromise = detectVisitorGeo().then((geo) => {
        currentGeo = geo;
        return geo;
      });
      await Promise.race([geoPromise, new Promise((r) => setTimeout(r, 1800))]);

      const initialRoute = resolveRouteTarget();
      if (initialRoute === 'admin') {
        pingVisitorAndLog(currentDeviceId, currentGeo, 'Opened Admin Login', '', true);
        openAdminConsole();
      } else {
        navigateStorePage(initialRoute, false);
      }

      geoPromise.then((geo) => {
        if (geo && geo.state && geo.state !== 'Unknown') {
          pingVisitorAndLog(currentDeviceId, geo, 'Location Verified', geo.state, false);
        }
      });

      // Keep visitor "LIVE" status fresh every 45s while browsing
      setInterval(() => {
        if (document.visibilityState === 'visible' && $('#adminView')?.classList.contains('hidden')) {
          pingVisitorAndLog(currentDeviceId, currentGeo, 'Active on Storefront', '', false);
        }
      }, 45000);
    } finally {
      clearTimeout(failsafeTimer);
      const elapsed = Date.now() - bootStartedAt;
      const minDanceShowMs = 1400;
      const waitMs = Math.max(0, minDanceShowMs - elapsed);
      setTimeout(dismissGzLoader, waitMs);
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
