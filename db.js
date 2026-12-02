(function (global) {
  'use strict';

  const DB_NAME = 'GamerZoneFF_DB';
  const DB_VERSION = 1;
  const STORE_NAME = 'storeData';
  const DATA_KEY = 'state_v1';
  const FALLBACK_KEY = 'gamerzone_ff_state_v1';

  let cachedClient = null;
  let cachedKeySig = '';

  function getCloudStatus() {
    const cfg = global.GZConfig ? global.GZConfig.getCloudConfig() : {};
    const hasSupabase = Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey && global.supabase);
    const hasCloudinary = Boolean(cfg.cloudinaryCloudName && cfg.cloudinaryUploadPreset);
    return {
      cfg,
      hasSupabase,
      hasCloudinary
    };
  }

  function getSupabaseClient() {
    const { cfg, hasSupabase } = getCloudStatus();
    if (!hasSupabase) return null;
    const sig = `${cfg.supabaseUrl}|${cfg.supabaseAnonKey}`;
    if (!cachedClient || cachedKeySig !== sig) {
      cachedClient = global.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
      cachedKeySig = sig;
    }
    return cachedClient;
  }

  function getDefaultState() {
    const { makeIdBannerSvg, makeProofBannerSvg } = global.GZAssets;

    const seededIds = [
      {
        id: 'id-101',
        code: 'GZ-101',
        title: 'OG Sakura S1 + Hip-Hop + 5 Max Evo Guns | Level 79',
        price: 8999,
        originalPrice: 11500,
        status: 'available',
        bind: 'Facebook',
        level: 79,
        likes: '28.4K',
        rank: 'Grandmaster',
        uid: '1428****09',
        category: 'rare',
        featured: true,
        evoGuns: ['Draco AK Max', 'Cobra MP40 Max', 'Blue Flame M1014 Max', 'Megalodon SCAR Max', 'Destiny Guardian XM8 Max'],
        bundles: ['S1 Sakura', 'S2 Hip-Hop', 'Red Criminal', 'Green Criminal', 'Breakdancer'],
        notes: 'Pure OG Season 1 collector account. Clean Facebook bind with single recovery slot ready to switch live on video call. 620+ vault tops & rare old banners.',
        images: [
          makeIdBannerSvg({
            code: 'GZ-101',
            tierLabel: 'MYTHIC OG COLLECTOR',
            headline: 'Sakura S1 + 5 Max Evo',
            level: '79',
            rank: 'Grandmaster',
            highlightA: 'Sakura & Hip-Hop',
            highlightB: 'Clean Facebook Bind • 28.4K Likes • Full Recovery Transfer',
            accent: '#FF551A',
            accentSecondary: '#F5B82E',
            slideLabel: 'MAIN LOBBY PROFILE'
          }),
          makeIdBannerSvg({
            code: 'GZ-101',
            tierLabel: 'WEAPON VAULT',
            headline: '5x Lv.7 Evo Guns Maxed',
            level: '79',
            rank: '28.4K Likes',
            highlightA: 'Cobra MP40 + Draco AK',
            highlightB: 'Includes Blue Flame M1014, Megalodon SCAR & XM8 Max',
            accent: '#F5B82E',
            accentSecondary: '#FF551A',
            slideLabel: 'EVO ARSENAL SHOWCASE'
          })
        ],
        createdAt: Date.now() - 1000 * 60 * 60 * 5
      },
      {
        id: 'id-102',
        code: 'GZ-102',
        title: '4 Max Evo Beast | Cobra MP40 + Draco AK + M1887 One Punch',
        price: 4499,
        originalPrice: 5800,
        status: 'available',
        bind: 'Google',
        level: 74,
        likes: '16.9K',
        rank: 'Heroic ★42',
        uid: '2194****74',
        category: 'evo',
        featured: false,
        evoGuns: ['Cobra MP40 Max', 'Draco AK Max', 'Scorpio Shatter M1014 Max', 'Booyah Day UMP Max'],
        bundles: ['Arctic Blue', 'Bunny Warrior', 'Cobra Rage', 'Black Turtleneck'],
        notes: 'Tournament-ready Evo Max account. Fresh Gmail bind — full Gmail ID + password handed over with instant 2FA switch.',
        images: [
          makeIdBannerSvg({
            code: 'GZ-102',
            tierLabel: 'EVO MAX PRO',
            headline: '4 Max Evo + Cobra Rage',
            level: '74',
            rank: 'Heroic ★42',
            highlightA: 'M1887 One Punch Man',
            highlightB: 'Fresh Google Bind • Zero Recovery Link • Instant Handover',
            accent: '#FF551A',
            accentSecondary: '#10B981',
            slideLabel: 'VAULT & EVO OVERVIEW'
          })
        ],
        createdAt: Date.now() - 1000 * 60 * 60 * 12
      },
      {
        id: 'id-103',
        code: 'GZ-103',
        title: 'Red & Purple Criminal + Bunny Warrior | Level 72 Vault',
        price: 3699,
        originalPrice: 4500,
        status: 'available',
        bind: 'Facebook',
        level: 72,
        likes: '14.2K',
        rank: 'Master',
        uid: '1983****52',
        category: 'rare',
        featured: false,
        evoGuns: ['Draco AK Lv.6', 'Cobra MP40 Lv.5'],
        bundles: ['Red Criminal', 'Purple Criminal', 'Bunny Warrior', 'Joker Night'],
        notes: 'Super clean Criminal collection account with 40+ weapon skins, rare gloo walls, and high-tier emotes.',
        images: [
          makeIdBannerSvg({
            code: 'GZ-103',
            tierLabel: 'RARE BUNDLE VAULT',
            headline: 'Double Criminal + Bunny',
            level: '72',
            rank: 'CS Master',
            highlightA: 'Red & Purple Criminal',
            highlightB: 'Facebook Clean Login • Live Video Verification Ready',
            accent: '#E11D48',
            accentSecondary: '#F5B82E',
            slideLabel: 'BUNDLE SHOWCASE'
          })
        ],
        createdAt: Date.now() - 1000 * 60 * 60 * 24
      },
      {
        id: 'id-104',
        code: 'GZ-104',
        title: 'Budget Rank Push ID | Cobra MP40 Lv.5 + 320 Vault Items',
        price: 1499,
        originalPrice: 2100,
        status: 'available',
        bind: 'Google',
        level: 65,
        likes: '8.7K',
        rank: 'Heroic',
        uid: '3051****18',
        category: 'budget',
        featured: false,
        evoGuns: ['Cobra MP40 Lv.5', 'Evo FAMAS Lv.4'],
        bundles: ['Black Turtleneck', 'Street Boy', 'Angel Dino'],
        notes: 'Best value-for-money account under ₹1,500. Good gun attributes for CS Ranked & BR push.',
        images: [
          makeIdBannerSvg({
            code: 'GZ-104',
            tierLabel: 'BUDGET PRO PICK',
            headline: 'Cobra MP40 + Rank Ready',
            level: '65',
            rank: 'BR Heroic',
            highlightA: '320+ Vault Items',
            highlightB: 'Under ₹1,500 Deal • Google Full Access Transfer',
            accent: '#10B981',
            accentSecondary: '#F5B82E',
            slideLabel: 'BUDGET PRO ID'
          })
        ],
        createdAt: Date.now() - 1000 * 60 * 60 * 36
      },
      {
        id: 'id-105',
        code: 'GZ-105',
        title: 'CS Clash Squad Destroyer | 3x M1887 + 2 Max Evo Guns',
        price: 2499,
        originalPrice: 3200,
        status: 'available',
        bind: 'VK',
        level: 69,
        likes: '11.5K',
        rank: 'CS Grandmaster',
        uid: '2640****83',
        category: 'pro',
        featured: false,
        evoGuns: ['UMP Booyah Max', 'M1014 Green Flame Max'],
        bundles: ['Samurai Zombified', 'Blue Angelic Pants', 'Hip-Hop Cap'],
        notes: 'Loaded shotgun skins (Tropical Parrot, Rapper Underworld, Hand of Hope) + Blue Angelic Pants.',
        images: [
          makeIdBannerSvg({
            code: 'GZ-105',
            tierLabel: 'CLASH SQUAD SPECIAL',
            headline: 'Angelic Pants + 3x M1887',
            level: '69',
            rank: 'CS GM',
            highlightA: 'Tropical Parrot + Rapper',
            highlightB: 'VK Clean Bind • Instant Phone/Email Rebind Support',
            accent: '#3B82F6',
            accentSecondary: '#F5B82E',
            slideLabel: 'CS VAULT PREVIEW'
          })
        ],
        createdAt: Date.now() - 1000 * 60 * 60 * 48
      },
      {
        id: 'id-106',
        code: 'GZ-106',
        title: 'Blue Flame Draco + 6 Evo Collection | Level 76',
        price: 5499,
        originalPrice: 6999,
        status: 'sold',
        bind: 'Google',
        level: 76,
        likes: '21.1K',
        rank: 'Heroic',
        uid: '1755****40',
        category: 'evo',
        featured: false,
        evoGuns: ['Draco AK Max', 'Cobra MP40 Max', 'Evo Woodpecker Max', 'Evo M1887 Max'],
        bundles: ['Sakura Mask', 'Golden Shade', 'Breakdancer'],
        notes: 'Sold to verified buyer in Jaipur via UPI. Full Gmail transferred.',
        images: [
          makeIdBannerSvg({
            code: 'GZ-106',
            tierLabel: 'RECENTLY SOLD',
            headline: '6 Evo Vault • Level 76',
            level: '76',
            rank: 'Heroic',
            highlightA: '4x Evo Maxed',
            highlightB: 'SOLD & DELIVERED • Verified Handover Proof Uploaded',
            accent: '#EF4444',
            accentSecondary: '#F5B82E',
            slideLabel: 'SOLD ARCHIVE'
          })
        ],
        createdAt: Date.now() - 1000 * 60 * 60 * 72
      }
    ];

    const seededProofs = [
      {
        id: 'proof-1',
        title: 'Sold #GZ-106 (6 Evo Vault) via UPI',
        type: 'payment',
        amount: 5499,
        buyer: 'RohanX_FF • Jaipur',
        date: '2026-11-28',
        note: 'Full payment received via UPI. Live Google bind handover completed in 9 minutes.',
        image: makeProofBannerSvg({
          badge: 'UPI PAYMENT VERIFIED',
          title: 'Sold #GZ-106 • 6 Evo Vault',
          amount: '₹5,499',
          buyer: 'RohanX_FF • Jaipur',
          refNo: 'GZ-DEAL-8841'
        }),
        createdAt: Date.now() - 1000 * 60 * 60 * 24
      },
      {
        id: 'proof-2',
        title: 'Live Gmail & 2FA Handover Completed',
        type: 'handover',
        amount: 3800,
        buyer: 'Aarav_OP • Lucknow',
        date: '2026-11-25',
        note: 'Buyer verified lobby on video call first, then changed recovery email & password on call.',
        image: makeProofBannerSvg({
          badge: 'ACCOUNT HANDOVER PROOF',
          title: 'Criminal + Cobra MP40 ID',
          amount: '₹3,800',
          buyer: 'Aarav_OP • Lucknow',
          refNo: 'GZ-DEAL-8829',
          accent: '#F5B82E'
        }),
        createdAt: Date.now() - 1000 * 60 * 60 * 48
      },
      {
        id: 'proof-3',
        title: 'Repeat Buyer — Smooth Budget Deal',
        type: 'review',
        amount: 1650,
        buyer: 'ZaidGaming • Hyderabad',
        date: '2026-11-21',
        note: 'Second ID bought from GamerZone FF for my squad mate. 100% legit & instant reply.',
        image: makeProofBannerSvg({
          badge: 'VERIFIED BUYER REVIEW',
          title: 'Level 67 Ranked Account',
          amount: '₹1,650',
          buyer: 'ZaidGaming • Hyderabad',
          refNo: 'GZ-DEAL-8804',
          accent: '#FF551A'
        }),
        createdAt: Date.now() - 1000 * 60 * 60 * 72
      },
      {
        id: 'proof-4',
        title: 'High-Tier OG Account Delivered',
        type: 'payment',
        amount: 7200,
        buyer: 'Kabir_99 • Mumbai',
        date: '2026-11-18',
        note: 'Facebook bind transferred cleanly with old device logout confirmation.',
        image: makeProofBannerSvg({
          badge: 'HIGH-TIER ESCROW DEAL',
          title: 'Hip-Hop + 3 Max Evo ID',
          amount: '₹7,200',
          buyer: 'Kabir_99 • Mumbai',
          refNo: 'GZ-DEAL-8790'
        }),
        createdAt: Date.now() - 1000 * 60 * 60 * 96
      }
    ];

    const defaultTerms = [
      {
        id: 'term-1',
        title: '1. 100% Escrow Protection & Official Desk Rule',
        body: 'All deals on GamerZone FF are processed strictly through our official WhatsApp & Telegram desk listed on this website. Never pay unknown numbers, fake clones, or direct DMs. Buyer payment is verified in escrow before credential handover.'
      },
      {
        id: 'term-2',
        title: '2. Pre-Purchase Live Video Proof & UID Audit',
        body: 'Before sending payment, buyers can inspect the account via unedited video walkthrough or live screen-check showing the UID, lobby, Evo guns, bundles, and clean bind status with current date and time.'
      },
      {
        id: 'term-3',
        title: '3. Instant OTP & Full Recovery Bind Handover',
        body: 'Once UPI payment is confirmed, login credentials and OTP verification are delivered immediately. Our desk guides you live to change passwords, remove old sessions, and secure 2FA on your personal email/phone.'
      },
      {
        id: 'term-4',
        title: '4. 15-Day Recovery Fortification & Security Rule',
        body: 'Buyers must complete recovery email, phone, and 2FA binding cleanly within the 15-day handover window without rapid multi-IP switching or suspicious login storms that trigger Google/Meta security locks.'
      },
      {
        id: 'term-5',
        title: '5. Finality of Sale & Strict No-Refund After Delivery',
        body: 'Because digital login credentials cannot be un-seen once delivered, all completed handovers are final and non-refundable once the buyer has logged in and verified the account vault matches the listing.'
      },
      {
        id: 'term-6',
        title: '6. Publisher Compliance & Zero Third-Party Hacks',
        body: 'All accounts are audited for clean history before listing. After handover, any ban or suspension caused by hacks, config files, scripts, multi-device sharing, or publisher policy violations is solely the buyer’s responsibility.'
      },
      {
        id: 'term-7',
        title: '7. Token Booking / Hold & Direct Deal Terms',
        body: 'Booking tokens hold an account exclusively for 24 hours. Direct Deal purchases require 100% upfront UPI settlement for instant credential delivery; token amounts are non-refundable if cancelled after the hold window.'
      },
      {
        id: 'term-8',
        title: '8. Right to Modify Terms & Anti-Fraud Enforcement',
        body: 'GamerZone FF reserves the right to update escrow policies, verification checks, or pricing rules at any time. Any chargeback attempt, fake payment screenshot, or impersonation results in permanent blacklisting.'
      }
    ];

    return {
      settings: {
        whatsapp: '919876543210',
        telegram: 'https://t.me/gamerzoneff',
        instagram: 'https://instagram.com/gamerzoneff',
        dealCount: '480+',
        announcement: '100% Verified Bind Accounts • Live Video Check Available Before Payment • Instant Handover',
        tagline: 'Buy clean, full-access Free Fire accounts — Evo Max vaults, OG Sakura & Criminal bundles, and Grandmaster IDs. Every account passes a live bind & recovery check before delivery.',
        passcode: 'gamerzone123'
      },
      ids: seededIds,
      proofs: seededProofs,
      terms: defaultTerms
    };
  }

  /* ===================== LOCAL INDEXEDDB LAYER ===================== */

  function openDb() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function loadLocalState() {
    try {
      const db = await openDb();
      const state = await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(DATA_KEY);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      if (state && Array.isArray(state.ids)) return state;
    } catch {
      // Fallback below
    }

    try {
      const raw = localStorage.getItem(FALLBACK_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.ids)) return parsed;
      }
    } catch {
      // Ignore
    }

    const fresh = getDefaultState();
    await saveLocalState(fresh);
    return fresh;
  }

  async function saveLocalState(state) {
    try {
      const db = await openDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.put(state, DATA_KEY);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    } catch {
      try {
        localStorage.setItem(FALLBACK_KEY, JSON.stringify(state));
      } catch (err) {
        console.error('Local storage save failed:', err);
      }
    }
  }

  /* ===================== SUPABASE CLOUD MAPPERS ===================== */

  function mapRowToId(row) {
    return {
      id: row.id,
      code: row.code,
      title: row.title,
      price: Number(row.price) || 0,
      originalPrice: Number(row.original_price) || 0,
      status: row.status || 'available',
      bind: row.bind || 'Facebook',
      level: Number(row.level) || 60,
      likes: row.likes || '10K',
      rank: row.rank || 'Heroic',
      uid: row.uid || 'Protected',
      category: row.category || 'pro',
      featured: Boolean(row.featured),
      evoGuns: Array.isArray(row.evo_guns) ? row.evo_guns : [],
      bundles: Array.isArray(row.bundles) ? row.bundles : [],
      notes: row.notes || '',
      images: Array.isArray(row.images) ? row.images : [],
      createdAt: Number(row.created_at) || Date.now()
    };
  }

  function mapIdToRow(item) {
    return {
      id: item.id,
      code: item.code,
      title: item.title,
      price: Number(item.price) || 0,
      original_price: Number(item.originalPrice) || 0,
      status: item.status || 'available',
      bind: item.bind || 'Facebook',
      level: Number(item.level) || 60,
      likes: item.likes || '10K',
      rank: item.rank || 'Heroic',
      uid: item.uid || 'Protected',
      category: item.category || 'pro',
      featured: Boolean(item.featured),
      evo_guns: item.evoGuns || [],
      bundles: item.bundles || [],
      notes: item.notes || '',
      images: item.images || [],
      created_at: item.createdAt || Date.now()
    };
  }

  function mapRowToProof(row) {
    return {
      id: row.id,
      title: row.title,
      type: row.type || 'payment',
      amount: Number(row.amount) || 0,
      buyer: row.buyer || '',
      date: row.date || '',
      note: row.note || '',
      image: row.image || '',
      createdAt: Number(row.created_at) || Date.now()
    };
  }

  function mapProofToRow(proof) {
    return {
      id: proof.id,
      title: proof.title,
      type: proof.type || 'payment',
      amount: Number(proof.amount) || 0,
      buyer: proof.buyer || '',
      date: proof.date || '',
      note: proof.note || '',
      image: proof.image || '',
      created_at: proof.createdAt || Date.now()
    };
  }

  /* ===================== UNIFIED LOAD & SAVE ===================== */

  async function loadStoreState() {
    const sb = getSupabaseClient();
    if (!sb) {
      return loadLocalState();
    }

    try {
      const [idsRes, proofsRes, termsRes, settingsRes] = await Promise.all([
        sb.from('ff_ids').select('*').order('created_at', { ascending: false }),
        sb.from('deal_proofs').select('*').order('created_at', { ascending: false }),
        sb.from('terms_rules').select('*').order('sort_order', { ascending: true }),
        sb.from('site_settings').select('*').eq('id', 1).maybeSingle()
      ]);

      if (idsRes.error) throw idsRes.error;
      if (proofsRes.error) throw proofsRes.error;

      const defaults = getDefaultState();
      const sRow = settingsRes.data;

      return {
        ids: (idsRes.data || []).map(mapRowToId),
        proofs: (proofsRes.data || []).map(mapRowToProof),
        terms: termsRes.data && termsRes.data.length
          ? termsRes.data.map((t) => ({ id: t.id, title: t.title, body: t.body }))
          : defaults.terms,
        settings: sRow
          ? {
              whatsapp: sRow.whatsapp || defaults.settings.whatsapp,
              telegram: sRow.telegram || defaults.settings.telegram,
              instagram: sRow.instagram || defaults.settings.instagram,
              dealCount: sRow.deal_count || defaults.settings.dealCount,
              announcement: sRow.announcement || defaults.settings.announcement,
              tagline: sRow.tagline || defaults.settings.tagline,
              passcode: defaults.settings.passcode
            }
          : defaults.settings
      };
    } catch (err) {
      console.warn('Supabase load failed, falling back to local store:', err);
      return loadLocalState();
    }
  }

  async function saveStoreState(state) {
    await saveLocalState(state);
  }

  async function upsertIdListing(item, allIds) {
    const sb = getSupabaseClient();
    if (!sb) return;
    if (item.featured && Array.isArray(allIds)) {
      await sb.from('ff_ids').update({ featured: false }).neq('id', item.id);
    }
    const { error } = await sb.from('ff_ids').upsert(mapIdToRow(item));
    if (error) throw error;
  }

  async function deleteIdListing(id) {
    const sb = getSupabaseClient();
    if (!sb) return;
    const { error } = await sb.from('ff_ids').delete().eq('id', id);
    if (error) throw error;
  }

  async function upsertDealProof(proof) {
    const sb = getSupabaseClient();
    if (!sb) return;
    const { error } = await sb.from('deal_proofs').upsert(mapProofToRow(proof));
    if (error) throw error;
  }

  async function deleteDealProof(id) {
    const sb = getSupabaseClient();
    if (!sb) return;
    const { error } = await sb.from('deal_proofs').delete().eq('id', id);
    if (error) throw error;
  }

  async function saveSiteSettings(settings) {
    const sb = getSupabaseClient();
    if (!sb) return;
    const { error } = await sb.from('site_settings').upsert({
      id: 1,
      whatsapp: settings.whatsapp,
      telegram: settings.telegram,
      instagram: settings.instagram,
      deal_count: settings.dealCount,
      announcement: settings.announcement,
      tagline: settings.tagline
    });
    if (error) throw error;
  }

  async function addTermRule(term, sortOrder) {
    const sb = getSupabaseClient();
    if (!sb) return;
    const { error } = await sb.from('terms_rules').upsert({
      id: term.id,
      title: term.title,
      body: term.body,
      sort_order: sortOrder || 0
    });
    if (error) throw error;
  }

  async function deleteTermRule(id) {
    const sb = getSupabaseClient();
    if (!sb) return;
    const { error } = await sb.from('terms_rules').delete().eq('id', id);
    if (error) throw error;
  }

  async function syncStateToSupabase(state) {
    const sb = getSupabaseClient();
    if (!sb) throw new Error('Supabase is not configured.');

    await saveSiteSettings(state.settings);

    if (state.ids.length) {
      const { error } = await sb.from('ff_ids').upsert(state.ids.map(mapIdToRow));
      if (error) throw error;
    }
    if (state.proofs.length) {
      const { error } = await sb.from('deal_proofs').upsert(state.proofs.map(mapProofToRow));
      if (error) throw error;
    }
    if (state.terms.length) {
      const rows = state.terms.map((t, idx) => ({
        id: t.id,
        title: t.title,
        body: t.body,
        sort_order: idx + 1
      }));
      const { error } = await sb.from('terms_rules').upsert(rows);
      if (error) throw error;
    }
  }

  /* ===================== SUPABASE AUTH ===================== */

  async function getSupabaseSession() {
    const sb = getSupabaseClient();
    if (!sb) return null;
    const { data } = await sb.auth.getSession();
    return data ? data.session : null;
  }

  async function signInAdminSupabase(email, password) {
    const sb = getSupabaseClient();
    if (!sb) throw new Error('Supabase not configured');
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data.session;
  }

  async function signOutAdminSupabase() {
    const sb = getSupabaseClient();
    if (!sb) return;
    await sb.auth.signOut();
  }

  /* ===================== MEDIA UPLOAD (CLOUDINARY + FALLBACK) ===================== */

  function compressImageFile(file, maxWidth = 1100, quality = 0.82) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const scale = Math.min(1, maxWidth / img.width);
          const w = Math.round(img.width * scale);
          const h = Math.round(img.height * scale);

          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);

          const webpUrl = canvas.toDataURL('image/webp', quality);
          const result = webpUrl.startsWith('data:image/webp')
            ? webpUrl
            : canvas.toDataURL('image/jpeg', quality);
          resolve(result);
        };
        img.onerror = () => reject(new Error('Invalid image file'));
        img.src = reader.result;
      };
      reader.onerror = () => reject(new Error('Could not read file'));
      reader.readAsDataURL(file);
    });
  }

  async function uploadMediaImage(file, maxWidth = 1200) {
    const { cfg, hasCloudinary } = getCloudStatus();
    if (!hasCloudinary) {
      return compressImageFile(file, maxWidth, 0.82);
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', cfg.cloudinaryUploadPreset);
    formData.append('folder', 'gamerzone-ff');

    const res = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudinaryCloudName)}/image/upload`, {
      method: 'POST',
      body: formData
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Cloudinary upload failed: ${errText}`);
    }

    const data = await res.json();
    // Apply f_auto,q_auto optimization so mobile visitors load lightweight WebP/AVIF
    return String(data.secure_url).replace('/upload/', '/upload/f_auto,q_auto/');
  }

  global.GZDB = {
    getCloudStatus,
    getSupabaseClient,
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
    compressImageFile,
    uploadMediaImage
  };
})(window);
