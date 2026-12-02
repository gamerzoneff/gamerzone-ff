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
    uploadMediaImage
  } = global.GZDB;
  const { makeIdBannerSvg, makeProofBannerSvg } = global.GZAssets;

  const SESSION_AUTH_KEY = 'gz_admin_unlocked_v1';

  let state = null;
  let activeIdFilter = 'all';
  let activeProofFilter = 'all';
  let searchQuery = '';
  let sortMode = 'featured';
  let pendingIdImages = [];
  let pendingProofImage = '';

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

  function buildWhatsAppUrl(item) {
    const phone = String(state.settings.whatsapp || '').replace(/\D/g, '');
    const msg = item
      ? `Hi GamerZone FF! I want to buy/inspect ID ${item.code}: "${item.title}" (${formatINR(item.price)}). Is it available?`
      : 'Hi GamerZone FF! I want to inquire about buying a Free Fire ID.';
    return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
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

  async function isAdminAuthorized() {
    const { hasSupabase } = getCloudStatus();
    if (hasSupabase) {
      const session = await getSupabaseSession();
      return Boolean(session);
    }
    return sessionStorage.getItem(SESSION_AUTH_KEY) === '1';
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
    $('#footerWaLink').href = waHref;
    const floatWa = $('#floatingWaBtn');
    if (floatWa) floatWa.href = waHref;
    $('#footerTgLink').href = state.settings.telegram || '#';
    $('#footerIgLink').href = state.settings.instagram || '#';
    $('#currentYear').textContent = new Date().getFullYear();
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
            <span class="dot-sep">•</span>
            <span>${esc(featured.likes || '—')} Likes</span>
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
              <a href="${esc(buildWhatsAppUrl(featured))}" target="_blank" rel="noopener" class="btn btn-primary btn-sm">Buy Now</a>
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
      .map((item) => {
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
                <span class="dot-sep">•</span>
                <span>${esc(item.likes || '—')} Likes</span>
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
                      : `<a href="${esc(buildWhatsAppUrl(item))}" target="_blank" rel="noopener" class="btn btn-primary btn-sm">Buy</a>`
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
    const filtered = state.proofs.filter((p) => activeProofFilter === 'all' || p.type === activeProofFilter);

    if (!filtered.length) {
      grid.innerHTML = '';
      empty.classList.remove('hidden');
      return;
    }

    empty.classList.add('hidden');
    grid.innerHTML = filtered
      .map((proof) => {
        const imgSrc = proof.image || makeProofBannerSvg({
          badge: getProofTypeLabel(proof.type).toUpperCase(),
          title: proof.title,
          amount: proof.amount ? formatINR(proof.amount) : 'VERIFIED',
          buyer: proof.buyer,
          refNo: proof.id.toUpperCase()
        });
        return `
          <article class="proof-card" data-inspect-proof="${esc(proof.id)}">
            <div class="proof-media">
              <img src="${esc(imgSrc)}" alt="${esc(proof.title)}" loading="lazy" />
              <span class="proof-type-badge">${esc(getProofTypeLabel(proof.type))}</span>
            </div>
            <div class="proof-body">
              <h3>${esc(proof.title)}</h3>
              <p>${esc(proof.note || 'Verified deal completed via GamerZone FF.')}</p>
              <div class="proof-meta">
                <span>${esc(proof.buyer)}</span>
                <span>${proof.amount ? formatINR(proof.amount) : esc(proof.date || '')}</span>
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
                  : `<a href="${esc(buildWhatsAppUrl(item))}" target="_blank" rel="noopener" class="btn btn-whatsapp" style="flex:1;">
                       Buy / Video Check on WhatsApp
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

    const imgSrc = proof.image || makeProofBannerSvg({
      badge: getProofTypeLabel(proof.type).toUpperCase(),
      title: proof.title,
      amount: proof.amount ? formatINR(proof.amount) : 'VERIFIED',
      buyer: proof.buyer,
      refNo: proof.id.toUpperCase()
    });

    const dialog = $('#proofDialog');
    $('#proofDialogContent').innerHTML = `
      <div class="modal-head">
        <div>
          <span class="section-kicker">${esc(getProofTypeLabel(proof.type))} • ${esc(proof.date || '')}</span>
          <h3>${esc(proof.title)}</h3>
        </div>
        <button type="button" class="icon-close" data-close-dialog="proofDialog" aria-label="Close">✕</button>
      </div>
      <div class="modal-body-scroll">
        <img src="${esc(imgSrc)}" alt="${esc(proof.title)}" style="width:100%;border-radius:10px;border:1px solid var(--border-subtle);margin-bottom:12px;" />
        <p style="margin:0 0 8px;"><strong>Buyer:</strong> ${esc(proof.buyer)} ${proof.amount ? `• <strong>${formatINR(proof.amount)}</strong>` : ''}</p>
        <p class="muted-text" style="margin:0;">${esc(proof.note || '')}</p>
      </div>
    `;
    dialog.showModal();
  }

  /* ===================== ADMIN PANEL & CLOUD SETUP ===================== */

  function renderCloudStatusUI() {
    const { cfg, hasSupabase, hasCloudinary } = getCloudStatus();
    const badge = $('#cloudStatusBadge');

    if (hasSupabase && hasCloudinary) {
      badge.textContent = 'CLOUD LIVE: SUPABASE + CLOUDINARY';
      badge.classList.add('online');
    } else if (hasSupabase) {
      badge.textContent = 'CLOUD DB: SUPABASE (LOCAL IMG)';
      badge.classList.add('online');
    } else if (hasCloudinary) {
      badge.textContent = 'MEDIA: CLOUDINARY (LOCAL DB)';
      badge.classList.remove('online');
    } else {
      badge.textContent = 'LOCAL DEMO MODE';
      badge.classList.remove('online');
    }

    $('#cfgSupabaseUrl').value = cfg.supabaseUrl || '';
    $('#cfgSupabaseAnonKey').value = cfg.supabaseAnonKey || '';
    $('#cfgCloudName').value = cfg.cloudinaryCloudName || '';
    $('#cfgUploadPreset').value = cfg.cloudinaryUploadPreset || '';

    $('#configJsPreview').textContent = `const DEFAULT_CLOUD_CONFIG = {
  supabaseUrl: '${cfg.supabaseUrl || ''}',
  supabaseAnonKey: '${cfg.supabaseAnonKey || ''}',
  cloudinaryCloudName: '${cfg.cloudinaryCloudName || ''}',
  cloudinaryUploadPreset: '${cfg.cloudinaryUploadPreset || ''}'
};`;
  }

  async function openAdminConsole() {
    const authed = await isAdminAuthorized();
    if (!authed) {
      const { hasSupabase } = getCloudStatus();
      $('#authErrorMsg').classList.add('hidden');
      $('#adminPasscodeInput').value = '';

      if (hasSupabase) {
        $('#supabaseEmailGroup').classList.remove('hidden');
        $('#adminEmailInput').required = true;
        $('#adminPasscodeLabel').textContent = 'Admin Password (Supabase Auth)';
        $('#adminPasscodeInput').placeholder = 'Enter Supabase password...';
        $('#authHintText').innerHTML = 'Sign in with the Admin account you created in Supabase Authentication.';
      } else {
        $('#supabaseEmailGroup').classList.add('hidden');
        $('#adminEmailInput').required = false;
        $('#adminPasscodeLabel').textContent = 'Enter Admin Passcode';
        $('#adminPasscodeInput').placeholder = 'Enter passcode...';
        $('#authHintText').innerHTML = 'Default starter passcode: <code>gamerzone123</code> (change anytime in Settings)';
      }

      $('#adminAuthDialog').showModal();
      return;
    }

    $('#storeView').classList.add('hidden');
    $('#mobileBottomNav').classList.add('hidden');
    $('#adminView').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    renderAdminDashboard();
  }

  function closeAdminConsole() {
    $('#adminView').classList.add('hidden');
    $('#storeView').classList.remove('hidden');
    $('#mobileBottomNav').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function switchAdminTab(tabName) {
    $$('.admin-tab').forEach((btn) => btn.classList.toggle('active', btn.dataset.adminTab === tabName));
    $$('.admin-panel').forEach((panel) => panel.classList.toggle('active', panel.id === `tab-${tabName}`));

    if (tabName === 'dashboard') renderAdminDashboard();
    if (tabName === 'manage-ids') renderAdminIdsList();
    if (tabName === 'manage-proofs') renderAdminProofsList();
    if (tabName === 'settings') hydrateSettingsForm();
    if (tabName === 'cloud') renderCloudStatusUI();
  }

  function renderAdminDashboard() {
    const avail = state.ids.filter((x) => x.status === 'available');
    const sold = state.ids.filter((x) => x.status === 'sold');
    const stockVal = avail.reduce((sum, x) => sum + (Number(x.price) || 0), 0);

    $('#kpiAvailable').textContent = avail.length;
    $('#kpiSold').textContent = sold.length;
    $('#kpiProofs').textContent = state.proofs.length;
    $('#kpiStockValue').textContent = formatINR(stockVal);

    renderCloudStatusUI();
    renderAdminIdsList();
    renderAdminProofsList();
    hydrateSettingsForm();
  }

  function renderIdPreviewStrip() {
    const strip = $('#idImagePreviewStrip');
    strip.innerHTML = pendingIdImages
      .map(
        (src, idx) => `
        <div class="preview-thumb">
          <img src="${esc(src)}" alt="Preview ${idx + 1}" />
          <button type="button" class="preview-remove" data-remove-id-img="${idx}" aria-label="Remove image">✕</button>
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
    strip.innerHTML = `
      <div class="preview-thumb">
        <img src="${esc(pendingProofImage)}" alt="Proof preview" />
        <button type="button" class="preview-remove" id="removeProofImgBtn" aria-label="Remove proof image">✕</button>
      </div>
    `;
  }

  function resetIdForm() {
    $('#idForm').reset();
    $('#editIdKey').value = '';
    $('#idFormHeading').textContent = 'Upload New Free Fire ID';
    $('#saveIdBtn').textContent = 'Publish ID to Storefront';
    $('#cancelEditIdBtn').classList.add('hidden');
    pendingIdImages = [];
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
    $('#idLikes').value = item.likes || '';
    $('#idRank').value = item.rank || '';
    $('#idUid').value = item.uid || '';
    $('#idEvoGuns').value = (item.evoGuns || []).join(', ');
    $('#idBundles').value = (item.bundles || []).join(', ');
    $('#idCategory').value = item.category || 'pro';
    $('#idFeatured').checked = Boolean(item.featured);
    $('#idNotes').value = item.notes || '';

    pendingIdImages = [...(item.images || [])];
    renderIdPreviewStrip();

    $('#idFormHeading').textContent = `Editing ${item.code}`;
    $('#saveIdBtn').textContent = 'Update ID Listing';
    $('#cancelEditIdBtn').classList.remove('hidden');
    switchAdminTab('upload-id');
  }

  function renderAdminIdsList() {
    const q = ($('#adminIdSearch').value || '').trim().toLowerCase();
    const listEl = $('#adminIdsList');
    const items = state.ids.filter((x) => !q || x.title.toLowerCase().includes(q) || x.code.toLowerCase().includes(q));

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
        return `
          <div class="admin-row">
            <div class="admin-row-main">
              <img class="admin-row-thumb" src="${esc(thumb)}" alt="${esc(item.code)}" />
              <div class="admin-row-info">
                <h4>${esc(item.title)}</h4>
                <div class="admin-row-sub">
                  ${esc(item.code)} • ${formatINR(item.price)} • LVL ${esc(item.level)} • ${esc(item.bind)} •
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
    $('#settingWhatsapp').value = state.settings.whatsapp || '';
    $('#settingTelegram').value = state.settings.telegram || '';
    $('#settingInstagram').value = state.settings.instagram || '';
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

  async function handleIdFiles(fileList) {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    const remaining = Math.max(0, 6 - pendingIdImages.length);
    const slice = files.slice(0, remaining);
    if (files.length > remaining) {
      showToast('Max 6 screenshots per ID listing.', 'info');
    }

    const { hasCloudinary } = getCloudStatus();
    if (hasCloudinary) showToast('Uploading screenshots to Cloudinary CDN...', 'info');

    for (const file of slice) {
      try {
        const urlOrData = await uploadMediaImage(file, 1200);
        pendingIdImages.push(urlOrData);
      } catch (err) {
        showToast(err.message || `Could not process ${file.name}`, 'error');
      }
    }
    renderIdPreviewStrip();
    if (hasCloudinary && slice.length) showToast('Images uploaded to Cloudinary!', 'success');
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

      const navTarget = e.target.closest('[data-section]');
      if (navTarget && !$('#adminView').classList.contains('hidden')) {
        closeAdminConsole();
      }
      if (navTarget && navTarget.classList.contains('mobile-nav-item')) {
        $$('.mobile-nav-item').forEach((item) => item.classList.remove('active'));
        navTarget.classList.add('active');
      }
    });

    ['idDetailDialog', 'proofDialog', 'adminAuthDialog'].forEach((dialogId) => {
      const dlg = document.getElementById(dialogId);
      dlg.addEventListener('click', (e) => {
        if (e.target === dlg) dlg.close();
      });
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
      renderIdsGrid();
    });

    $('#resetFiltersBtn').addEventListener('click', () => {
      activeIdFilter = 'all';
      searchQuery = '';
      $('#idSearchInput').value = '';
      $$('#idFilterChips .chip').forEach((c) => c.classList.toggle('active', c.dataset.filter === 'all'));
      renderIdsGrid();
    });

    $('#proofFilterChips').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-proof-filter]');
      if (!btn) return;
      activeProofFilter = btn.dataset.proofFilter;
      $$('#proofFilterChips .chip').forEach((c) => c.classList.toggle('active', c === btn));
      renderProofsGrid();
    });

    ['openAdminBtn', 'footerAdminBtn', 'mobileAdminBtn'].forEach((id) => {
      document.getElementById(id).addEventListener('click', openAdminConsole);
    });

    $('#backToStoreBtn').addEventListener('click', closeAdminConsole);

    $('#adminLogoutBtn').addEventListener('click', async () => {
      sessionStorage.removeItem(SESSION_AUTH_KEY);
      await signOutAdminSupabase();
      closeAdminConsole();
      showToast('Admin panel locked.', 'info');
    });

    $('#adminLoginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const { hasSupabase } = getCloudStatus();
      const pass = $('#adminPasscodeInput').value.trim();

      if (hasSupabase) {
        const email = $('#adminEmailInput').value.trim();
        try {
          await signInAdminSupabase(email, pass);
          $('#adminAuthDialog').close();
          await openAdminConsole();
          showToast('Signed in via Supabase Auth!', 'success');
        } catch (err) {
          $('#authErrorMsg').textContent = err.message || 'Invalid Supabase login.';
          $('#authErrorMsg').classList.remove('hidden');
        }
        return;
      }

      if (pass === (state.settings.passcode || 'gamerzone123')) {
        sessionStorage.setItem(SESSION_AUTH_KEY, '1');
        $('#adminAuthDialog').close();
        await openAdminConsole();
        showToast('Welcome to GamerZone FF Admin!', 'success');
      } else {
        $('#authErrorMsg').textContent = 'Incorrect passcode. Please try again.';
        $('#authErrorMsg').classList.remove('hidden');
      }
    });

    $$('.admin-tab').forEach((tab) => {
      tab.addEventListener('click', () => switchAdminTab(tab.dataset.adminTab));
    });

    document.addEventListener('click', (e) => {
      const jump = e.target.closest('[data-jump-tab]');
      if (jump) switchAdminTab(jump.dataset.jumpTab);
    });

    // ID Uploader
    const idZone = $('#idUploadZone');
    const idInput = $('#idImagesInput');
    $('#triggerIdFileBtn').addEventListener('click', () => idInput.click());
    idInput.addEventListener('change', (e) => {
      handleIdFiles(e.target.files);
      idInput.value = '';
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

    $('#addIdUrlBtn').addEventListener('click', () => {
      const url = $('#idImageUrlInput').value.trim();
      if (!url) return;
      if (pendingIdImages.length >= 6) {
        showToast('Max 6 photos per listing.', 'error');
        return;
      }
      pendingIdImages.push(url);
      $('#idImageUrlInput').value = '';
      renderIdPreviewStrip();
    });

    $('#idImagePreviewStrip').addEventListener('click', (e) => {
      const rem = e.target.closest('[data-remove-id-img]');
      if (!rem) return;
      pendingIdImages.splice(Number(rem.dataset.removeIdImg), 1);
      renderIdPreviewStrip();
    });

    $('#cancelEditIdBtn').addEventListener('click', resetIdForm);

    $('#idForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const editKey = $('#editIdKey').value;
      const nextNum = 101 + state.ids.length;
      const code = ($('#idCode').value || '').trim() || `GZ-${nextNum}`;
      const title = $('#idTitle').value.trim();
      const price = Number($('#idPrice').value) || 0;
      const originalPrice = Number($('#idOriginalPrice').value) || 0;
      const status = $('#idStatus').value;
      const bind = $('#idBind').value;
      const level = Number($('#idLevel').value) || 60;
      const likes = $('#idLikes').value.trim() || '10K';
      const rank = $('#idRank').value.trim() || 'Heroic';
      const uid = $('#idUid').value.trim() || 'Protected';
      const category = $('#idCategory').value;
      const featured = $('#idFeatured').checked;
      const evoGuns = $('#idEvoGuns').value.split(',').map((s) => s.trim()).filter(Boolean);
      const bundles = $('#idBundles').value.split(',').map((s) => s.trim()).filter(Boolean);
      const notes = $('#idNotes').value.trim();

      const fallbackImg = makeIdBannerSvg({
        code,
        tierLabel: `${category.toUpperCase()} ACCOUNT`,
        headline: title.slice(0, 26),
        level: String(level),
        rank,
        highlightA: evoGuns[0] || bundles[0] || 'Verified Account',
        highlightB: `${bind} Bind • ${likes} Likes • Verified by GamerZone FF`
      });

      const images = pendingIdImages.length ? [...pendingIdImages] : [fallbackImg];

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

    // Proof Upload & Delete
    const proofInput = $('#proofImageInput');
    $('#triggerProofFileBtn').addEventListener('click', () => proofInput.click());
    proofInput.addEventListener('change', (e) => {
      if (e.target.files[0]) handleProofFile(e.target.files[0]);
      proofInput.value = '';
    });

    $('#proofPreviewStrip').addEventListener('click', (e) => {
      if (e.target.id === 'removeProofImgBtn') {
        pendingProofImage = '';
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

      const image = pendingProofImage || makeProofBannerSvg({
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
      state.settings.whatsapp = $('#settingWhatsapp').value.trim();
      state.settings.telegram = $('#settingTelegram').value.trim();
      state.settings.instagram = $('#settingInstagram').value.trim();
      state.settings.dealCount = $('#settingDealCount').value.trim();
      state.settings.announcement = $('#settingAnnouncement').value.trim();
      state.settings.tagline = $('#settingTagline').value.trim();

      const newPass = $('#settingNewPasscode').value.trim();
      if (newPass) {
        state.settings.passcode = newPass;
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

    // Cloud Setup Form
    $('#cloudConfigForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      global.GZConfig.saveCloudConfigOverride({
        supabaseUrl: $('#cfgSupabaseUrl').value,
        supabaseAnonKey: $('#cfgSupabaseAnonKey').value,
        cloudinaryCloudName: $('#cfgCloudName').value,
        cloudinaryUploadPreset: $('#cfgUploadPreset').value
      });
      renderCloudStatusUI();
      state = await loadStoreState();
      renderAllStorefront();
      renderAdminDashboard();
      showToast('Cloud config saved! If Supabase is active, re-login with Supabase Auth when prompted.', 'success');
    });

    $('#syncLocalToCloudBtn').addEventListener('click', async () => {
      try {
        const localSeed = state.ids.length ? state : getDefaultState();
        await syncStateToSupabase(localSeed);
        state = await loadStoreState();
        renderAllStorefront();
        renderAdminDashboard();
        showToast('All local IDs, proofs & terms synced to Supabase!', 'success');
      } catch (err) {
        showToast(err.message || 'Make sure Supabase URL/Key are saved & you are logged in.', 'error');
      }
    });

    $('#clearCloudConfigBtn').addEventListener('click', async () => {
      global.GZConfig.clearCloudConfigOverride();
      renderCloudStatusUI();
      state = await loadStoreState();
      renderAllStorefront();
      renderAdminDashboard();
      showToast('Switched back to Local Demo Mode.', 'info');
    });

    $('#copyConfigJsBtn').addEventListener('click', () => {
      navigator.clipboard?.writeText($('#configJsPreview').textContent);
      showToast('config.js snippet copied!', 'success');
    });

    // Backup Export / Import / Reset
    $('#exportDataBtn').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `gamerzone-ff-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Backup JSON downloaded!', 'success');
    });

    const importInput = $('#importDataInput');
    $('#triggerImportBtn').addEventListener('click', () => importInput.click());
    importInput.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (!parsed || !Array.isArray(parsed.ids) || !Array.isArray(parsed.proofs)) {
          throw new Error('Invalid backup structure');
        }
        state = parsed;
        await saveStoreState(state);
        renderAllStorefront();
        renderAdminDashboard();
        showToast('Store restored from backup!', 'success');
      } catch {
        showToast('Invalid backup file.', 'error');
      }
      importInput.value = '';
    });

    $('#resetDemoBtn').addEventListener('click', async () => {
      state = getDefaultState();
      await saveStoreState(state);
      renderAllStorefront();
      renderAdminDashboard();
      showToast('Demo data restored.', 'success');
    });
  }

  function initFirebaseApp() {
    try {
      const fbCfg = global.GZConfig && global.GZConfig.FIREBASE_CONFIG;
      if (fbCfg && fbCfg.projectId && global.firebase && !global.firebase.apps.length) {
        global.firebase.initializeApp(fbCfg);
        if (window.location.protocol.startsWith('http') && global.firebase.analytics) {
          global.firebase.analytics();
        }
      }
    } catch {
      // Analytics is optional; never block app startup
    }
  }

  async function init() {
    initFirebaseApp();
    state = await loadStoreState();
    renderAllStorefront();
    bindEvents();

    if (window.location.hash === '#admin') {
      openAdminConsole();
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
