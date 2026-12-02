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
    getSupabaseSession,
    signInAdminSupabase,
    signOutAdminSupabase,
    uploadMediaImage,
    getOrCreateDeviceId,
    detectVisitorGeo,
    pingVisitorAndLog,
    checkDeviceBoundAccount,
    bindDeviceAccount,
    unbindDeviceAccount,
    fetchAdminLiveAnalytics,
    loadCustomerOrders,
    upsertCustomerOrder,
    deleteCustomerOrder
  } = global.GZDB;
  const { makeIdBannerSvg, makeProofBannerSvg } = global.GZAssets;

  const SESSION_AUTH_KEY = 'gz_admin_unlocked_v1';
  const SESSION_PIN_OK_KEY = 'gz_admin_pin_ok_v1';
  const ADMIN_PIN_HASH_KEY = 'gz_admin_pin_hash_v1';
  const AUTH_GUARD_KEY = 'gz_auth_guard_v1';
  const ANALYTICS_KEY = 'gz_analytics_v1';
  const QUICK_CUSTOMER_KEY = 'gz_quick_customer_v1';

  let state = null;
  let currentDeviceId = '';
  let currentGeo = { state: 'Unknown', city: '', country: 'India' };
  let analyticsRefreshTimer = null;
  let authMode = 'signin';
  let currentCustomer = null;
  let pendingAdminStep2 = false;
  let adminIdleTimer = null;
  let lockoutTicker = null;
  let activeIdFilter = 'all';
  let activeProofFilter = 'all';
  let adminStatusFilter = 'all';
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

  function recordFailedAttempt() {
    const g = getAuthGuard();
    g.fails = (Number(g.fails) || 0) + 1;
    if (g.fails >= 5) {
      g.lockLevel = (Number(g.lockLevel) || 0) + 1;
      const lockMs = g.lockLevel >= 2 ? 300000 : 60000;
      g.lockedUntil = Date.now() + lockMs;
      g.fails = 0;
    }
    saveAuthGuard(g);
    refreshLockoutUI();
  }

  async function isAdminAuthorized() {
    const { hasSupabase } = getCloudStatus();
    if (hasSupabase) {
      const session = await getSupabaseSession();
      if (!session) return false;
      const pinHash = localStorage.getItem(ADMIN_PIN_HASH_KEY);
      if (pinHash && sessionStorage.getItem(SESSION_PIN_OK_KEY) !== '1') {
        return false;
      }
      return true;
    }
    return sessionStorage.getItem(SESSION_AUTH_KEY) === '1';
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
      showToast('Admin session auto-locked after 15 min inactivity.', 'info');
    }, 15 * 60 * 1000);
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
    const availableCount = state.ids.filter((x) => x.status === 'available').length;
    $('#headerAvailableCount').textContent = availableCount;
    $('#statAvailableNow').textContent = availableCount;
    $('#statTotalDeals').textContent = state.settings.dealCount || '480+';
    $('#announcementText').textContent = state.settings.announcement;
    $('#heroTagline').textContent = state.settings.tagline;

    const waHref = buildWhatsAppUrl(null);
    const sellHref = buildSellWhatsAppUrl();
    const heroWa = $('#heroContactWaBtn');
    if (heroWa) {
      heroWa.href = waHref;
      heroWa.dataset.waTrack = 'HERO_CONTACT';
    }
    const footerWa = $('#footerWaLink');
    const waPhone = normalizeWhatsAppPhone(state.settings.whatsapp);
    footerWa.href = waHref;
    footerWa.textContent = `WhatsApp Desk (+${waPhone})`;
    footerWa.dataset.waTrack = 'GENERAL';
    const floatWa = $('#floatingWaBtn');
    if (floatWa) {
      floatWa.href = waHref;
      floatWa.dataset.waTrack = 'GENERAL';
    }
    const sellHero = $('#sellHeroWaBtn');
    if (sellHero) {
      sellHero.href = sellHref;
      sellHero.dataset.waTrack = 'SELL_ID';
    }
    const sellBanner = $('#sellBannerWaBtn');
    if (sellBanner) {
      sellBanner.href = sellHref;
      sellBanner.dataset.waTrack = 'SELL_ID';
    }
    const emailEl = $('#footerEmailLink');
    if (emailEl) {
      const supportEmail = state.settings.email || 'alokbarman135577@gmail.com';
      emailEl.href = `mailto:${supportEmail}`;
      emailEl.textContent = `Email: ${supportEmail}`;
    }
    $('#footerIgLink').href = state.settings.instagram || '#';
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
      checkout_open: detail ? `Opened UPI Pay (${detail})` : 'Opened UPI Checkout',
      payment_verified: detail ? `Payment Verified (${detail})` : 'Payment Verified'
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

  function renderIdsGrid() {
    const grid = $('#idsGrid');
    const empty = $('#idsEmptyState');
    const list = getFilteredIds();

    $('#filteredIdCount').textContent = list.length;

    if (!list.length) {
      grid.innerHTML = '';
      empty.classList.remove('hidden');
      return;
    }

    empty.classList.add('hidden');
    grid.innerHTML = list
      .map((item, idx) => {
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
          <article class="id-card reveal-card ${item.status === 'sold' ? 'is-sold' : ''}" style="animation-delay:${Math.min(idx, 8) * 55}ms">
            <div class="id-thumb" data-inspect-id="${esc(item.id)}">
              <img src="${esc(images[0])}" alt="${esc(item.title)}" loading="lazy" />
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
      })
      .join('');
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
      return;
    }

    empty.classList.add('hidden');
    grid.innerHTML = filtered
      .map((proof, idx) => {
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
          <article class="proof-card reveal-card" style="animation-delay:${Math.min(idx, 8) * 60}ms" data-inspect-proof="${esc(proof.id)}">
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
      })
      .join('');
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
              <img id="detailMainImg" src="${esc(images[0])}" alt="${esc(item.title)}" />
            </div>
            ${
              images.length > 1
                ? `<div class="gallery-thumbs">
                    ${images
                      .map(
                        (src, idx) => `
                        <button type="button" class="gallery-thumb ${idx === 0 ? 'active' : ''}" data-gallery-src="${esc(src)}">
                          <img src="${esc(src)}" alt="Preview ${idx + 1}" />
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
    $$('#authModeTabs .auth-mode-tab').forEach((t) => t.classList.toggle('active', t.dataset.authMode === mode));

    const isSignup = mode === 'signup';
    $('#authNameGroup')?.classList.toggle('hidden', !isSignup);
    if ($('#authNameInput')) $('#authNameInput').required = isSignup;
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
    $('#authLockoutBanner')?.classList.add('hidden');
    if ($('#adminLoginSubmitBtn')) $('#adminLoginSubmitBtn').disabled = false;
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
          ${photo ? `<img src="${esc(photo)}" alt="${esc(name)}" />` : esc(initial)}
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
      document.getElementById('ids')?.scrollIntoView({ behavior: 'smooth' });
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

  async function openUpiCheckout(itemId) {
    const item = state.ids.find((x) => x.id === itemId);
    if (!item || item.status === 'sold') return;

    $('#idDetailDialog')?.close();
    stopPayVerifyPolling();

    const cfg = getCloudStatus().cfg || {};
    const upiId = state.settings.upiId || cfg.upiId || 'paytmqr68l0hc@ptys';
    const upiName = state.settings.upiName || cfg.upiName || 'GamerZone FF';
    const amount = Number(item.price) || 0;
    const orderCode = 'ORD-' + String(Date.now()).slice(-6);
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
    statusBox.innerHTML = `<strong>Step 1:</strong> Scan Dynamic QR with Paytm / GPay / PhonePe (<strong>${formatINR(amount)}</strong> auto-filled).<br /><strong>Step 2:</strong> Tap <em>Check &amp; Confirm Payment</em> to auto-verify via Paytm Business Gmail!`;
    if ($('#verifyPaymentBtn')) {
      $('#verifyPaymentBtn').disabled = false;
      $('#verifyPaymentBtn').textContent = 'Check & Confirm Payment';
    }

    renderDynamicUpiQr(upiUri);
    trackEvent('checkout_open', `${item.code} (${formatINR(amount)})`);

    upsertCustomerOrder({
      id: activeCheckoutOrder.id,
      order_code: orderCode,
      customer_email: $('#payBuyerEmail').value.trim(),
      customer_name: $('#payBuyerName').value.trim(),
      device_id: currentDeviceId,
      item_id: item.id,
      item_code: item.code,
      item_title: item.title,
      price: amount,
      status: 'pending',
      note: `Awaiting Paytm UPI payment (${upiId})`,
      created_at: createdAt
    }).catch(() => {});

    $('#upiCheckoutDialog').showModal();

    const verifierUrl = (state.settings.paytmVerifierUrl || cfg.paytmVerifierUrl || '').trim();
    if (verifierUrl) {
      payVerifyPollTimer = setInterval(() => {
        if ($('#upiCheckoutDialog')?.open && activeCheckoutOrder && !activeCheckoutOrder.verified) {
          verifyCurrentPaytmOrder(true);
        }
      }, 8000);
    }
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

    // Save buyer email/name into order record first
    await upsertCustomerOrder({
      id: activeCheckoutOrder.id,
      order_code: activeCheckoutOrder.order_code,
      customer_email: buyerEmail,
      customer_name: buyerName,
      device_id: currentDeviceId,
      item_id: activeCheckoutOrder.item_id,
      item_code: activeCheckoutOrder.item_code,
      item_title: activeCheckoutOrder.item_title,
      price: activeCheckoutOrder.price,
      status: 'pending',
      note: utr ? `Awaiting verify • Buyer UTR: ${utr}` : `Awaiting Paytm UPI verify`,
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
          expected_amount: activeCheckoutOrder.price,
          order_created_at: activeCheckoutOrder.created_at,
          buyer_name: buyerName,
          buyer_email: buyerEmail,
          item_title: activeCheckoutOrder.item_title,
          item_code: activeCheckoutOrder.item_code,
          utr
        })
      });

      const data = await res.json();
      if (data && data.verified) {
        activeCheckoutOrder.verified = true;
        stopPayVerifyPolling();

        await upsertCustomerOrder({
          id: activeCheckoutOrder.id,
          order_code: activeCheckoutOrder.order_code,
          customer_email: buyerEmail,
          customer_name: buyerName,
          device_id: currentDeviceId,
          item_id: activeCheckoutOrder.item_id,
          item_code: activeCheckoutOrder.item_code,
          item_title: activeCheckoutOrder.item_title,
          price: activeCheckoutOrder.price,
          status: 'paid',
          note: `Verified via Paytm Gmail (Ref: ${data.utr || utr || 'Auto'})`,
          created_at: activeCheckoutOrder.created_at
        }).catch(() => {});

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
    const authed = await isAdminAuthorized();
    if (!authed) {
      openLoginDialog();
      return;
    }

    $('#storeView').classList.add('hidden');
    $('#mobileBottomNav').classList.add('hidden');
    $('#adminView').classList.remove('hidden');
    $('#adminMobileNav')?.classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    resetAdminIdleTimer();
    renderAdminDashboard();
    await updateAuthUI();
  }

  function closeAdminConsole() {
    if (adminIdleTimer) clearTimeout(adminIdleTimer);
    if (analyticsRefreshTimer) {
      clearInterval(analyticsRefreshTimer);
      analyticsRefreshTimer = null;
    }
    $('#adminView').classList.add('hidden');
    $('#adminMobileNav')?.classList.add('hidden');
    $('#storeView').classList.remove('hidden');
    $('#mobileBottomNav').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function switchAdminTab(tabName) {
    $$('.admin-tab').forEach((btn) => btn.classList.toggle('active', btn.dataset.adminTab === tabName));
    $$('#adminMobileNav .mobile-nav-item').forEach((btn) => btn.classList.toggle('active', btn.dataset.adminTab === tabName));
    $$('.admin-panel').forEach((panel) => panel.classList.toggle('active', panel.id === `tab-${tabName}`));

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
      }, 10000);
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

  async function renderAnalyticsPanel() {
    const { schemaReady, devices, events } = await fetchAdminLiveAnalytics();
    const sqlBanner = $('#analyticsSqlAlert');
    if (sqlBanner) sqlBanner.classList.toggle('hidden', schemaReady);

    const now = Date.now();
    const liveThreshold = now - 5 * 60 * 1000;
    const liveDevices = devices.filter((d) => Number(d.last_seen) >= liveThreshold);
    const totalOpens = devices.reduce((s, d) => s + (Number(d.visit_count) || 1), 0);

    // Group by State
    const stateMap = {};
    devices.forEach((d) => {
      const st = d.state && d.state !== '' ? d.state : 'Unknown';
      stateMap[st] = (stateMap[st] || 0) + 1;
    });
    const stateEntries = Object.entries(stateMap).sort((a, b) => b[1] - a[1]);
    const topState = stateEntries.length ? `${stateEntries[0][0]} (${stateEntries[0][1]})` : '—';

    $('#anUniqueVisitors').textContent = devices.length;
    $('#anLiveNow').textContent = liveDevices.length;
    $('#anTotalOpens').textContent = totalOpens;
    $('#anTopState').textContent = topState;

    const stateRows = stateEntries.slice(0, 8).map(([st, cnt]) => {
      const pct = devices.length ? Math.round((cnt / devices.length) * 100) : 0;
      return { label: st, count: cnt, meta: `${cnt} visitor${cnt > 1 ? 's' : ''} (${pct}%)` };
    });
    renderAnalyticsBars(
      'anStateBars',
      stateRows.length ? stateRows : [{ label: 'Waiting for visitors', count: 0, meta: '0' }],
      'emerald'
    );

    const devListEl = $('#anDevicesList');
    if (devListEl) {
      if (!devices.length) {
        devListEl.innerHTML = `<p class="muted-text">No visitors recorded yet.</p>`;
      } else {
        devListEl.innerHTML = devices.slice(0, 12).map((d) => {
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
      if (!events.length) {
        evListEl.innerHTML = `<p class="muted-text">No live actions captured yet.</p>`;
      } else {
        evListEl.innerHTML = events.slice(0, 20).map((ev) => {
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
    if (!listEl) return;

    const { orders } = await loadCustomerOrders({ isAdmin: true });
    if (countEl) countEl.textContent = orders.length;

    if (!orders.length) {
      listEl.innerHTML = `<p class="muted-text">No customer orders yet. Orders appear here when customers click Buy or when you add one manually.</p>`;
      return;
    }

    listEl.innerHTML = orders
      .map((o) => {
        const st = getOrderStatusMeta(o.status);
        return `
          <div class="admin-row">
            <div class="admin-row-info" style="flex:1;min-width:200px;">
              <h4>${esc(o.order_code)} — ${esc(o.item_title)}</h4>
              <div class="admin-row-sub">
                ${esc(o.customer_email || o.device_id || 'Guest')} • ${formatINR(o.price)} • ${formatTimeAgo(o.created_at)}
              </div>
              ${o.note ? `<div class="admin-row-sub" style="margin-top:2px;">Note: ${esc(o.note)}</div>` : ''}
            </div>
            <div class="admin-row-actions">
              <select class="input-control input-sm" style="width:auto;" data-order-status-select="${esc(o.id)}">
                <option value="pending" ${o.status === 'pending' ? 'selected' : ''}>Pending</option>
                <option value="paid" ${o.status === 'paid' ? 'selected' : ''}>Escrow Paid</option>
                <option value="handover" ${o.status === 'handover' ? 'selected' : ''}>Handover</option>
                <option value="delivered" ${o.status === 'delivered' ? 'selected' : ''}>Delivered</option>
                <option value="cancelled" ${o.status === 'cancelled' ? 'selected' : ''}>Cancelled</option>
              </select>
              <button type="button" class="btn btn-danger btn-sm" data-delete-order="${esc(o.id)}">Delete</button>
            </div>
          </div>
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
    if (label) label.textContent = pendingGalleryImages.length;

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

  function hydrateSettingsForm() {
    const cfg = getCloudStatus().cfg || {};
    $('#settingWhatsapp').value = state.settings.whatsapp || '919211914305';
    if ($('#settingEmail')) $('#settingEmail').value = state.settings.email || 'alokbarman135577@gmail.com';
    $('#settingInstagram').value = state.settings.instagram || '';
    if ($('#settingUpiId')) $('#settingUpiId').value = state.settings.upiId || cfg.upiId || 'paytmqr68l0hc@ptys';
    if ($('#settingVerifierUrl')) $('#settingVerifierUrl').value = state.settings.paytmVerifierUrl || cfg.paytmVerifierUrl || '';
    $('#settingDealCount').value = state.settings.dealCount || '';
    $('#settingAnnouncement').value = state.settings.announcement || '';
    $('#settingTagline').value = state.settings.tagline || '';
    $('#settingNewPasscode').value = '';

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

  async function handleCoverFile(file) {
    if (!file || !file.type.startsWith('image/')) return;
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
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    const remaining = Math.max(0, 10 - pendingGalleryImages.length);
    const slice = files.slice(0, remaining);
    if (files.length > remaining) {
      showToast('Max 10 gallery screenshots per ID listing.', 'info');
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

  async function handleProofFile(file) {
    if (!file || !file.type.startsWith('image/')) return;
    const { hasCloudinary } = getCloudStatus();
    if (hasCloudinary) showToast('Uploading proof to Cloudinary CDN...', 'info');
    try {
      pendingProofImage = await uploadMediaImage(file, 1000);
      renderProofPreviewStrip();
      showToast(hasCloudinary ? 'Proof uploaded to Cloudinary!' : 'Proof screenshot ready!', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to upload screenshot.', 'error');
    }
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
        const matchedItem = state.ids.find((x) => x.code === code);
        if (matchedItem && currentCustomer) {
          upsertCustomerOrder({
            order_code: 'ORD-' + String(Date.now()).slice(-5),
            customer_email: currentCustomer.email || '',
            customer_name: currentCustomer.displayName || '',
            device_id: currentDeviceId,
            item_id: matchedItem.id,
            item_code: matchedItem.code,
            item_title: matchedItem.title,
            price: matchedItem.price,
            status: 'pending',
            note: 'WhatsApp buy inquiry started'
          }).catch(() => {});
        }
      }

      const navTarget = e.target.closest('[data-section]');
      if (navTarget && !$('#adminView').classList.contains('hidden')) {
        closeAdminConsole();
      }
      if (navTarget && navTarget.classList.contains('mobile-nav-item')) {
        $$('.mobile-nav-item').forEach((item) => item.classList.remove('active'));
        navTarget.classList.add('active');
      }
    });

    ['idDetailDialog', 'proofDialog', 'adminAuthDialog', 'customerAccountDialog', 'customerOrdersDialog', 'upiCheckoutDialog'].forEach((dialogId) => {
      const dlg = document.getElementById(dialogId);
      dlg?.addEventListener('click', (e) => {
        if (e.target === dlg) dlg.close();
      });
    });

    $('#upiCheckoutDialog')?.addEventListener('close', stopPayVerifyPolling);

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

    $('#heroQuickSearchForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = ($('#heroSearchInput')?.value || '').trim();
      searchQuery = val;
      $('#idSearchInput').value = val;
      if (val) trackEvent('search', val);
      renderIdsGrid();
      document.getElementById('ids')?.scrollIntoView({ behavior: 'smooth' });
    });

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
      if ($('#heroSearchInput')) $('#heroSearchInput').value = '';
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
      $('#proofsGrid')?.scrollBy({ left: -330, behavior: 'smooth' });
    });
    $('#proofNextBtn')?.addEventListener('click', () => {
      $('#proofsGrid')?.scrollBy({ left: 330, behavior: 'smooth' });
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

    $('#adminLoginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      $('#authErrorMsg').classList.add('hidden');

      const { hasSupabase } = getCloudStatus();
      const rawId = ($('#adminEmailInput')?.value || '').trim();
      const pass = ($('#adminPasscodeInput')?.value || '').trim();

      // Step 2 High-Security Batcave PIN Verification (Admin Only)
      if (pendingAdminStep2) {
        if (refreshLockoutUI()) return;
        const pinVal = ($('#batmanPinInput')?.value || '').trim();
        const savedHash = localStorage.getItem(ADMIN_PIN_HASH_KEY);
        const enteredHash = await sha256Hex('GZ_BATCAVE_' + pinVal);
        if (enteredHash === savedHash) {
          clearAuthFailures();
          sessionStorage.setItem(SESSION_PIN_OK_KEY, '1');
          pendingAdminStep2 = false;
          $('#adminAuthDialog').close();
          await openAdminConsole();
          showToast('Batcave 2FA Verified! Welcome, Admin.', 'success');
        } else {
          recordFailedAttempt();
          triggerBatError();
          $('#authErrorMsg').textContent = 'Invalid Batcave Security PIN.';
          $('#authErrorMsg').classList.remove('hidden');
        }
        return;
      }

      if (!rawId || !pass) {
        triggerBatError();
        $('#authErrorMsg').textContent = 'Please enter your Email/Username and Password.';
        $('#authErrorMsg').classList.remove('hidden');
        return;
      }

      // Customer Create Account Mode (Firebase Auth — Enforces 1 New Account per Device ID)
      if (authMode === 'signup') {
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
      // 1) Official Admin Auth (Supabase Auth — strictly separated from Customer Auth)
      if (hasSupabase && rawId.includes('@')) {
        try {
          await signInAdminSupabase(rawId, pass);
          clearQuickCustomerSession();
          try { await global.firebase?.auth?.().signOut(); } catch {}
          currentCustomer = null;

          const pinHash = localStorage.getItem(ADMIN_PIN_HASH_KEY);
          if (pinHash) {
            pendingAdminStep2 = true;
            $('#supabaseEmailGroup')?.classList.add('hidden');
            $('#adminPasscodeInput')?.closest('.form-group')?.classList.add('hidden');
            $('#batmanPinGroup')?.classList.remove('hidden');
            if ($('#batmanPinInput')) {
              $('#batmanPinInput').required = true;
              $('#batmanPinInput').focus();
            }
            if ($('#authSubmitLabel')) $('#authSubmitLabel').textContent = 'VERIFY BATCAVE PIN';
            if ($('#batmanSubtitle')) $('#batmanSubtitle').textContent = 'Admin Identity Verified • Enter 2FA Security PIN';
            if (batStatus) batStatus.textContent = 'STEP 2: BATCAVE 2FA';
            refreshLockoutUI();
            return;
          }

          clearAuthFailures();
          $('#adminAuthDialog').close();
          await openAdminConsole();
          showToast('Welcome to the Batcave, Admin!', 'success');
          return;
        } catch {
          // Not an admin account on Supabase — proceed cleanly to Customer Sign-In
        }
      } else if (!hasSupabase && pass === (state.settings.passcode || 'gamerzone123')) {
        clearQuickCustomerSession();
        clearAuthFailures();
        sessionStorage.setItem(SESSION_AUTH_KEY, '1');
        $('#adminAuthDialog').close();
        await openAdminConsole();
        showToast('Welcome to the Batcave, Admin!', 'success');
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

    $$('.admin-tab').forEach((tab) => {
      tab.addEventListener('click', () => switchAdminTab(tab.dataset.adminTab));
    });

    $$('#adminMobileNav [data-admin-tab]').forEach((tab) => {
      tab.addEventListener('click', () => switchAdminTab(tab.dataset.adminTab));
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

    $('#cancelEditIdBtn').addEventListener('click', resetIdForm);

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

    $('#anDevicesList')?.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-unbind-device]');
      if (!btn) return;
      await unbindDeviceAccount(btn.dataset.unbindDevice);
      await renderAnalyticsPanel();
      showToast('Device account lock cleared.', 'info');
    });

    $('#copyTrackingSqlBtn')?.addEventListener('click', () => {
      const sqlSnippet = `-- GamerZone FF Live Analytics, Device Lock & Customer Orders
create table if not exists public.visitor_devices (
  device_id text primary key,
  state text default 'Unknown',
  city text default '',
  country text default 'India',
  current_action text default 'Browsing Store',
  visit_count integer not null default 1,
  bound_email text default '',
  first_seen bigint not null default (extract(epoch from now()) * 1000)::bigint,
  last_seen bigint not null default (extract(epoch from now()) * 1000)::bigint
);
alter table public.visitor_devices enable row level security;
drop policy if exists "Admin read visitor_devices" on public.visitor_devices;
create policy "Admin read visitor_devices" on public.visitor_devices for select to authenticated using (true);
drop policy if exists "Public insert visitor_devices" on public.visitor_devices;
create policy "Public insert visitor_devices" on public.visitor_devices for insert with check (true);
drop policy if exists "Public update visitor_devices" on public.visitor_devices;
create policy "Public update visitor_devices" on public.visitor_devices for update using (true) with check (true);

create table if not exists public.live_events (
  id text primary key,
  device_id text not null,
  state text default 'Unknown',
  city text default '',
  action text not null,
  detail text default '',
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);
alter table public.live_events enable row level security;
drop policy if exists "Admin read live_events" on public.live_events;
create policy "Admin read live_events" on public.live_events for select to authenticated using (true);
drop policy if exists "Public insert live_events" on public.live_events;
create policy "Public insert live_events" on public.live_events for insert with check (true);

create table if not exists public.customer_orders (
  id text primary key,
  order_code text not null,
  customer_email text default '',
  customer_name text default '',
  device_id text default '',
  item_id text default '',
  item_code text default '',
  item_title text not null,
  price integer not null default 0,
  status text not null default 'pending' check (status in ('pending', 'paid', 'handover', 'delivered', 'cancelled')),
  note text default '',
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);
alter table public.customer_orders enable row level security;
drop policy if exists "Public read customer_orders" on public.customer_orders;
create policy "Public read customer_orders" on public.customer_orders for select using (true);
drop policy if exists "Public create customer_orders" on public.customer_orders;
create policy "Public create customer_orders" on public.customer_orders for insert with check (true);
drop policy if exists "Admin manage customer_orders" on public.customer_orders;
create policy "Admin manage customer_orders" on public.customer_orders for all to authenticated using (true) with check (true);

create or replace function public.ping_visitor_device(p_device_id text, p_state text, p_city text, p_country text, p_action text, p_is_new_open boolean default false)
returns void language plpgsql security definer as $$
declare v_now bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  insert into public.visitor_devices (device_id, state, city, country, current_action, visit_count, first_seen, last_seen)
  values (p_device_id, coalesce(nullif(p_state, ''), 'Unknown'), coalesce(p_city, ''), coalesce(nullif(p_country, ''), 'India'), coalesce(p_action, 'Browsing Store'), 1, v_now, v_now)
  on conflict (device_id) do update set
    state = case when coalesce(p_state, '') <> '' and p_state <> 'Unknown' then p_state else public.visitor_devices.state end,
    city = case when coalesce(p_city, '') <> '' then p_city else public.visitor_devices.city end,
    current_action = coalesce(p_action, public.visitor_devices.current_action),
    visit_count = case when p_is_new_open then public.visitor_devices.visit_count + 1 else public.visitor_devices.visit_count end,
    last_seen = v_now;
end; $$;

create or replace function public.bind_device_account(p_device_id text, p_email text)
returns text language plpgsql security definer as $$
declare v_existing text; v_now bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  select bound_email into v_existing from public.visitor_devices where device_id = p_device_id;
  if v_existing is not null and v_existing <> '' and lower(v_existing) <> lower(p_email) then return v_existing; end if;
  insert into public.visitor_devices (device_id, bound_email, first_seen, last_seen)
  values (p_device_id, lower(p_email), v_now, v_now)
  on conflict (device_id) do update set
    bound_email = case when public.visitor_devices.bound_email = '' then lower(p_email) else public.visitor_devices.bound_email end,
    last_seen = v_now;
  return lower(p_email);
end; $$;

create or replace function public.check_device_account(p_device_id text)
returns text language sql security definer as $$
  select coalesce(bound_email, '') from public.visitor_devices where device_id = p_device_id limit 1;
$$;`;
      navigator.clipboard?.writeText(sqlSnippet);
      showToast('SQL copied! Paste in Supabase SQL Editor & Run.', 'success');
    });

    // Admin Customer Orders Management
    $('#adminOrderForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const orderObj = {
        id: 'ord-' + Date.now(),
        order_code: 'ORD-' + String(Date.now()).slice(-5),
        customer_email: $('#ordCustomerEmail').value.trim(),
        customer_name: $('#ordCustomerName').value.trim(),
        item_code: $('#ordItemCode').value.trim(),
        item_title: $('#ordItemTitle').value.trim(),
        price: Number($('#ordPrice').value) || 0,
        status: $('#ordStatus').value,
        note: $('#ordNote').value.trim(),
        created_at: Date.now()
      };
      try {
        await upsertCustomerOrder(orderObj);
        $('#adminOrderForm').reset();
        await renderAdminOrdersList();
        showToast(`Order ${orderObj.order_code} saved!`, 'success');
      } catch (err) {
        showToast(err.message || 'Could not save order.', 'error');
      }
    });

    $('#refreshAdminOrdersBtn')?.addEventListener('click', renderAdminOrdersList);

    $('#adminOrdersList')?.addEventListener('change', async (e) => {
      const sel = e.target.closest('[data-order-status-select]');
      if (!sel) return;
      const ordId = sel.dataset.orderStatusSelect;
      const { orders } = await loadCustomerOrders({ isAdmin: true });
      const target = orders.find((o) => o.id === ordId);
      if (!target) return;
      target.status = sel.value;
      try {
        await upsertCustomerOrder(target);
        showToast(`Order ${target.order_code} updated to ${sel.value.toUpperCase()}`, 'success');
      } catch (err) {
        showToast(err.message || 'Status update failed.', 'error');
      }
    });

    $('#adminOrdersList')?.addEventListener('click', async (e) => {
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

    // Proof Upload & YouTube Video Link
    const proofYtInput = $('#proofYoutubeUrl');
    proofYtInput?.addEventListener('input', () => {
      const ytId = extractYouTubeId(proofYtInput.value);
      if (ytId) {
        pendingProofImage = getYouTubeThumbUrl(ytId, 'maxresdefault');
        renderProofPreviewStrip();
      } else if (extractYouTubeThumbId(pendingProofImage)) {
        pendingProofImage = '';
        renderProofPreviewStrip();
      }
    });

    const proofZone = $('#proofUploadZone');
    const proofInput = $('#proofImageInput');
    if (proofZone && proofInput) {
      proofZone.addEventListener('click', (e) => {
        if (e.target !== proofInput) proofInput.click();
      });
    }
    proofInput.addEventListener('change', (e) => {
      if (e.target.files[0]) {
        if (proofYtInput) proofYtInput.value = '';
        handleProofFile(e.target.files[0]);
      }
      proofInput.value = '';
    });

    $('#proofPreviewStrip').addEventListener('click', (e) => {
      if (e.target.id === 'removeProofImgBtn') {
        pendingProofImage = '';
        if (proofYtInput) proofYtInput.value = '';
        renderProofPreviewStrip();
      }
    });

    $('#proofDate').value = new Date().toISOString().slice(0, 10);

    $('#proofForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const title = $('#proofTitle').value.trim();
      const type = $('#proofType').value;
      const amount = Number($('#proofAmount').value) || 0;
      const buyer = $('#proofBuyer').value.trim();
      const date = $('#proofDate').value || new Date().toISOString().slice(0, 10);
      const note = $('#proofNote').value.trim();
      const refId = 'proof-' + Date.now();

      const ytId = proofYtInput ? extractYouTubeId(proofYtInput.value) : '';
      const image = (ytId ? getYouTubeThumbUrl(ytId, 'maxresdefault') : '') || pendingProofImage || makeProofBannerSvg({
        badge: getProofTypeLabel(type).toUpperCase(),
        title,
        amount: amount ? formatINR(amount) : 'VERIFIED',
        buyer,
        refNo: 'GZ-' + String(Date.now()).slice(-4)
      });

      const proofObj = {
        id: refId,
        title,
        type,
        amount,
        buyer,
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
        $('#proofDate').value = new Date().toISOString().slice(0, 10);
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
      state.settings.instagram = $('#settingInstagram').value.trim();
      if ($('#settingUpiId')) state.settings.upiId = $('#settingUpiId').value.trim() || 'paytmqr68l0hc@ptys';
      if ($('#settingVerifierUrl')) state.settings.paytmVerifierUrl = $('#settingVerifierUrl').value.trim();
      state.settings.dealCount = $('#settingDealCount').value.trim();
      state.settings.announcement = $('#settingAnnouncement').value.trim();
      state.settings.tagline = $('#settingTagline').value.trim();

      const newPin = $('#settingNewPasscode').value.trim();
      if (newPin) {
        if (newPin.length < 4) {
          showToast('Security PIN must be at least 4 characters.', 'error');
          return;
        }
        const { hasSupabase } = getCloudStatus();
        if (hasSupabase) {
          const pinHash = await sha256Hex('GZ_BATCAVE_' + newPin);
          localStorage.setItem(ADMIN_PIN_HASH_KEY, pinHash);
          sessionStorage.setItem(SESSION_PIN_OK_KEY, '1');
        } else {
          state.settings.passcode = newPin;
        }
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

  function initScrollReveals() {
    const sections = $$('.reveal-section');
    if (!('IntersectionObserver' in window)) {
      sections.forEach((s) => s.classList.add('is-visible'));
      return;
    }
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

  async function init() {
    currentDeviceId = getOrCreateDeviceId();
    initFirebaseApp();
    state = await loadStoreState();
    renderAllStorefront();
    bindEvents();
    initScrollReveals();
    await updateAuthUI();

    detectVisitorGeo().then((geo) => {
      currentGeo = geo;
      trackEvent('page_view');
    });

    // Keep visitor "LIVE" status fresh every 45s while browsing
    setInterval(() => {
      if (document.visibilityState === 'visible' && $('#adminView')?.classList.contains('hidden')) {
        pingVisitorAndLog(currentDeviceId, currentGeo, 'Active on Storefront', '', false);
      }
    }, 45000);

    if (window.location.hash === '#admin') {
      openAdminConsole();
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
