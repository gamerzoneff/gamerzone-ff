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
        body: 'All deals on GamerZone FF are processed strictly through our official WhatsApp (+91 9211914305) & Support Email (alokbarman135577@gmail.com) listed on this website. Never pay unknown numbers, fake clones, or direct DMs. Buyer payment is verified in escrow before credential handover.'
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
        whatsapp: '919211914305',
        email: 'alokbarman135577@gmail.com',
        instagram: 'https://instagram.com/gamerzoneff',
        upiId: 'paytmqr68l0hc@ptys',
        upiName: 'Alok Barman',
        paytmVerifierUrl: '',
        dealCount: '480+',
        announcement: '100% Verified Bind Accounts • Live Video Check Available Before Payment • Instant Handover',
        tagline: 'Buy clean, full-access Free Fire accounts — Evo Max vaults, OG Sakura & Criminal bundles, and Grandmaster IDs. Every account passes a live bind & recovery check before delivery.'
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

  /* ===================== SECURITY SANITIZATION & MAPPERS ===================== */

  const ADMIN_EMAILS_DEFAULT = ['alokbarman135577@gmail.com', 'alokkumar130325@gmail.com'];

  function sanitizeMediaUrl(rawUrl, { fallback = '', allowDataImage = true } = {}) {
    const val = String(rawUrl || '').trim();
    if (!val) return fallback;
    if (/^(javascript|vbscript|data:text|data:application|data:image\/svg)/i.test(val)) {
      return fallback;
    }
    if (allowDataImage && /^data:image\/(?:png|jpeg|jpg|webp|avif);base64,[a-z0-9+/=\s]+$/i.test(val)) {
      return val;
    }
    if (val.startsWith('/') && !val.startsWith('//')) {
      return val;
    }
    if (/^assets\/[A-Za-z0-9_.\-/]+$/i.test(val)) {
      return '/' + val;
    }
    try {
      const parsed = new URL(val);
      if (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/i.test(parsed.hostname))) {
        return parsed.href;
      }
    } catch {
      return fallback;
    }
    return fallback;
  }

  function sanitizeImageList(list) {
    if (!Array.isArray(list)) return [];
    return list.map((u) => sanitizeMediaUrl(u)).filter(Boolean);
  }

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
      images: sanitizeImageList(row.images),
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
      images: sanitizeImageList(item.images),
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
      image: sanitizeMediaUrl(row.image),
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
      image: sanitizeMediaUrl(proof.image),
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
              whatsapp: (sRow.whatsapp && sRow.whatsapp !== '919876543210') ? sRow.whatsapp : defaults.settings.whatsapp,
              email: sRow.email || defaults.settings.email,
              instagram: sRow.instagram || defaults.settings.instagram,
              upiId: getCloudStatus().cfg.upiId || 'paytmqr68l0hc@ptys',
              upiName: (getCloudStatus().cfg.upiName && !/^gamerzone(\s*ff)?$/i.test(getCloudStatus().cfg.upiName))
                ? getCloudStatus().cfg.upiName
                : 'Alok Barman',
              paytmVerifierUrl: getCloudStatus().cfg.paytmVerifierUrl || '',
              deal_count: sRow.deal_count,
              dealCount: sRow.deal_count || defaults.settings.dealCount,
              announcement: sRow.announcement || defaults.settings.announcement,
              tagline: sRow.tagline || defaults.settings.tagline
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
    await assertAdminWriteSession();
    if (item.featured && Array.isArray(allIds)) {
      await sb.from('ff_ids').update({ featured: false }).neq('id', item.id);
    }
    const { error } = await sb.from('ff_ids').upsert(mapIdToRow(item));
    if (error) throw error;
  }

  async function deleteIdListing(id) {
    const sb = getSupabaseClient();
    if (!sb) return;
    await assertAdminWriteSession();
    const { error } = await sb.from('ff_ids').delete().eq('id', id);
    if (error) throw error;
  }

  async function upsertDealProof(proof) {
    const sb = getSupabaseClient();
    if (!sb) return;
    await assertAdminWriteSession();
    const { error } = await sb.from('deal_proofs').upsert(mapProofToRow(proof));
    if (error) throw error;
  }

  async function deleteDealProof(id) {
    const sb = getSupabaseClient();
    if (!sb) return;
    await assertAdminWriteSession();
    const { error } = await sb.from('deal_proofs').delete().eq('id', id);
    if (error) throw error;
  }

  async function saveSiteSettings(settings) {
    const sb = getSupabaseClient();
    if (sb) {
      await assertAdminWriteSession();
    }
    if (global.GZConfig && global.GZConfig.saveCloudConfigOverride) {
      const curCfg = global.GZConfig.getCloudConfig();
      global.GZConfig.saveCloudConfigOverride({
        ...curCfg,
        upiId: settings.upiId || curCfg.upiId || 'paytmqr68l0hc@ptys',
        upiName: settings.upiName || curCfg.upiName || 'Alok Barman',
        paytmVerifierUrl: settings.paytmVerifierUrl !== undefined ? settings.paytmVerifierUrl : curCfg.paytmVerifierUrl
      });
    }
    if (!sb) return;
    const baseRow = {
      id: 1,
      whatsapp: settings.whatsapp,
      instagram: settings.instagram,
      deal_count: settings.dealCount,
      announcement: settings.announcement,
      tagline: settings.tagline
    };
    const { error } = await sb.from('site_settings').upsert({ ...baseRow, email: settings.email || '' });
    if (error) {
      if (String(error.message || '').toLowerCase().includes('email')) {
        const { error: fallbackErr } = await sb.from('site_settings').upsert(baseRow);
        if (fallbackErr) throw fallbackErr;
        return;
      }
      throw error;
    }
  }

  async function addTermRule(term, sortOrder) {
    const sb = getSupabaseClient();
    if (!sb) return;
    await assertAdminWriteSession();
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
    await assertAdminWriteSession();
    const { error } = await sb.from('terms_rules').delete().eq('id', id);
    if (error) throw error;
  }

  async function syncStateToSupabase(state) {
    const sb = getSupabaseClient();
    if (!sb) throw new Error('Supabase is not configured.');
    await assertAdminWriteSession();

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

  /* ===================== SUPABASE ADMIN AUTH & MFA ===================== */

  async function getSupabaseSession() {
    const sb = getSupabaseClient();
    if (!sb) return null;
    const { data } = await sb.auth.getSession();
    return data ? data.session : null;
  }

  async function assertAdminWriteSession() {
    const sb = getSupabaseClient();
    if (!sb) return null;
    const { data, error } = await sb.auth.getUser();
    const email = String(data?.user?.email || '').toLowerCase();
    if (error || !data?.user || !ADMIN_EMAILS_DEFAULT.includes(email)) {
      throw new Error('Unauthorized: Live verified Admin session required.');
    }
    return data.user;
  }

  async function verifyAdminServerAuth(allowlist = ADMIN_EMAILS_DEFAULT) {
    const sb = getSupabaseClient();
    if (!sb) return { authorized: false, needsMfa: false, email: '', reason: 'no_supabase' };

    const { data: userData, error: userErr } = await sb.auth.getUser();
    const user = userData?.user || null;
    const email = String(user?.email || '').toLowerCase();
    if (userErr || !user || !allowlist.includes(email)) {
      if (user) await sb.auth.signOut().catch(() => {});
      return { authorized: false, needsMfa: false, email: '', reason: 'not_allowlisted' };
    }

    // Verify Postgres allowlist helper if RPC exists
    try {
      const { data: rpcAdmin, error: rpcErr } = await sb.rpc('is_admin');
      if (!rpcErr && rpcAdmin === false) {
        await sb.auth.signOut().catch(() => {});
        return { authorized: false, needsMfa: false, email: '', reason: 'db_denied' };
      }
    } catch {
      // Fall back gracefully if older SQL schema hasn't exposed rpc/is_admin
    }

    let currentLevel = 'aal1';
    let nextLevel = 'aal1';
    let factorId = '';
    try {
      const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aal) {
        currentLevel = aal.currentLevel || 'aal1';
        nextLevel = aal.nextLevel || 'aal1';
      }
      if (nextLevel === 'aal2' && currentLevel !== 'aal2') {
        const { data: fData } = await sb.auth.mfa.listFactors();
        const verifiedTotp = (fData?.totp || []).find((f) => f.status === 'verified');
        factorId = verifiedTotp?.id || '';
        return {
          authorized: false,
          needsMfa: Boolean(factorId),
          factorId,
          currentLevel,
          nextLevel,
          email
        };
      }
    } catch {
      // MFA API optional
    }

    return { authorized: true, needsMfa: false, factorId: '', currentLevel, nextLevel, email };
  }

  async function signInAdminSupabase(email, password) {
    const sb = getSupabaseClient();
    if (!sb) throw new Error('Supabase not configured');
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!ADMIN_EMAILS_DEFAULT.includes(cleanEmail)) {
      throw new Error('Unauthorized admin email.');
    }
    const { data, error } = await sb.auth.signInWithPassword({ email: cleanEmail, password });
    if (error) throw error;
    const signedEmail = String(data?.user?.email || '').toLowerCase();
    if (!ADMIN_EMAILS_DEFAULT.includes(signedEmail)) {
      await sb.auth.signOut().catch(() => {});
      throw new Error('Unauthorized account blocked.');
    }
    return data.session;
  }

  async function signOutAdminSupabase() {
    const sb = getSupabaseClient();
    if (!sb) return;
    await sb.auth.signOut();
  }

  async function signOutAllAdminSessions() {
    const sb = getSupabaseClient();
    if (!sb) return;
    await sb.auth.signOut({ scope: 'global' });
  }

  async function getAdminMfaStatus() {
    const sb = getSupabaseClient();
    if (!sb || !sb.auth?.mfa) return { supported: false, hasTotp: false, factorId: '', currentLevel: 'aal1', nextLevel: 'aal1' };
    try {
      const [{ data: fData }, { data: aal }] = await Promise.all([
        sb.auth.mfa.listFactors(),
        sb.auth.mfa.getAuthenticatorAssuranceLevel()
      ]);
      const verified = (fData?.totp || []).filter((f) => f.status === 'verified');
      return {
        supported: true,
        hasTotp: verified.length > 0,
        factorId: verified[0]?.id || '',
        currentLevel: aal?.currentLevel || 'aal1',
        nextLevel: aal?.nextLevel || 'aal1',
        factors: verified
      };
    } catch {
      return { supported: false, hasTotp: false, factorId: '', currentLevel: 'aal1', nextLevel: 'aal1' };
    }
  }

  async function enrollAdminMfaTotp() {
    const sb = getSupabaseClient();
    if (!sb || !sb.auth?.mfa) throw new Error('Supabase MFA not available.');
    await assertAdminWriteSession();
    const { data: existing } = await sb.auth.mfa.listFactors();
    const unverified = (existing?.all || []).filter((f) => f.factor_type === 'totp' && f.status !== 'verified');
    for (const f of unverified) {
      await sb.auth.mfa.unenroll({ factorId: f.id }).catch(() => {});
    }
    const { data, error } = await sb.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: 'GamerZone-Admin-' + String(Date.now()).slice(-4)
    });
    if (error) throw error;
    return {
      factorId: data.id,
      uri: data.totp?.uri || '',
      secret: data.totp?.secret || ''
    };
  }

  async function verifyAdminMfaTotp(factorId, code) {
    const sb = getSupabaseClient();
    if (!sb || !sb.auth?.mfa) throw new Error('Supabase MFA not available.');
    const cleanCode = String(code || '').replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleanCode)) throw new Error('Enter a valid 6-digit Authenticator code.');
    const { data, error } = await sb.auth.mfa.challengeAndVerify({
      factorId,
      code: cleanCode
    });
    if (error) throw error;
    return data;
  }

  async function disableAdminMfaTotp(factorId) {
    const sb = getSupabaseClient();
    if (!sb || !sb.auth?.mfa) throw new Error('Supabase MFA not available.');
    await assertAdminWriteSession();
    const { error } = await sb.auth.mfa.unenroll({ factorId });
    if (error) throw error;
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

  const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
  const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

  function validateUploadImageFile(file) {
    if (!file || !ALLOWED_IMAGE_MIMES.has(String(file.type || '').toLowerCase())) {
      throw new Error('Only JPG, PNG, WebP, or AVIF images are allowed (SVG/scripts blocked).');
    }
    if (Number(file.size) > MAX_UPLOAD_BYTES) {
      throw new Error('Image file exceeds 10 MB security limit.');
    }
  }

  async function uploadMediaImage(file, maxWidth = 1200) {
    validateUploadImageFile(file);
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

  /* ===================== DEVICE ID, LIVE TRACKING & ORDERS ===================== */

  const DEVICE_ID_KEY = 'gz_unique_device_id_v1';
  const DEVICE_BOUND_KEY = 'gz_device_bound_email_v1';
  const GEO_CACHE_KEY = 'gz_geo_cache_v1';
  const LOCAL_LIVE_KEY = 'gz_local_live_tracking_v1';
  const LOCAL_ORDERS_KEY = 'gz_local_orders_v1';

  let trackingSchemaReady = true;
  let ordersSchemaReady = true;

  function computeHardwareHash() {
    const raw = [
      navigator.userAgent || '',
      navigator.language || '',
      screen.width + 'x' + screen.height + 'x' + screen.colorDepth,
      Intl.DateTimeFormat().resolvedOptions().timeZone || '',
      navigator.hardwareConcurrency || '',
      navigator.platform || ''
    ].join('|');
    let h = 2166136261;
    for (let i = 0; i < raw.length; i++) {
      h ^= raw.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16).toUpperCase().padStart(8, '0');
  }

  function getCookieVal(name) {
    const m = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
    return m ? decodeURIComponent(m[1]) : '';
  }

  function setCookieVal(name, val) {
    try {
      document.cookie = `${name}=${encodeURIComponent(val)}; max-age=31536000; path=/; SameSite=Lax`;
    } catch {
      // Ignore cookie failure on file://
    }
  }

  function getOrCreateDeviceId() {
    let devId = '';
    try {
      devId = localStorage.getItem(DEVICE_ID_KEY) || getCookieVal(DEVICE_ID_KEY);
    } catch {
      devId = getCookieVal(DEVICE_ID_KEY);
    }
    if (!devId) {
      const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
      devId = `GZ-DEV-${computeHardwareHash().slice(0, 6)}${rand}`;
    }
    try {
      localStorage.setItem(DEVICE_ID_KEY, devId);
    } catch {
      // Ignore
    }
    setCookieVal(DEVICE_ID_KEY, devId);
    return devId;
  }

  async function fetchJsonWithTimeout(url, ms = 2400) {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), ms) : null;
    try {
      const res = await fetch(url, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function detectVisitorGeo() {
    try {
      const cached = sessionStorage.getItem(GEO_CACHE_KEY);
      if (cached) return JSON.parse(cached);
    } catch {
      // Ignore
    }

    const fallback = { state: 'Unknown', city: '', country: 'India' };
    const d1 = await fetchJsonWithTimeout('https://ipwho.is/', 2400);
    if (d1 && d1.success !== false && d1.region) {
      const geo = { state: d1.region || 'Unknown', city: d1.city || '', country: d1.country || 'India' };
      try { sessionStorage.setItem(GEO_CACHE_KEY, JSON.stringify(geo)); } catch {}
      return geo;
    }

    const d2 = await fetchJsonWithTimeout('https://ipapi.co/json/', 2400);
    if (d2 && d2.region) {
      const geo = { state: d2.region || 'Unknown', city: d2.city || '', country: d2.country_name || 'India' };
      try { sessionStorage.setItem(GEO_CACHE_KEY, JSON.stringify(geo)); } catch {}
      return geo;
    }

    return fallback;
  }

  function loadLocalLive() {
    try {
      const raw = localStorage.getItem(LOCAL_LIVE_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    return { devices: [], events: [] };
  }

  function saveLocalLive(data) {
    try {
      localStorage.setItem(LOCAL_LIVE_KEY, JSON.stringify(data));
    } catch {}
  }

  function isMissingRelationErr(err) {
    const msg = String(err?.message || err?.code || '').toLowerCase();
    return msg.includes('pgrst') || msg.includes('does not exist') || msg.includes('could not find') || msg.includes('404');
  }

  async function pingVisitorAndLog(deviceId, geo, action, detail = '', isNewOpen = false) {
    const now = Date.now();
    // 1) Local fallback record
    const local = loadLocalLive();
    const existing = local.devices.find((d) => d.device_id === deviceId);
    if (existing) {
      existing.state = (geo.state && geo.state !== 'Unknown') ? geo.state : existing.state;
      existing.city = geo.city || existing.city;
      existing.current_action = action;
      if (isNewOpen) existing.visit_count = (Number(existing.visit_count) || 1) + 1;
      existing.last_seen = now;
    } else {
      local.devices.unshift({
        device_id: deviceId,
        state: geo.state || 'Unknown',
        city: geo.city || '',
        country: geo.country || 'India',
        current_action: action,
        visit_count: 1,
        bound_email: localStorage.getItem(DEVICE_BOUND_KEY) || '',
        first_seen: now,
        last_seen: now
      });
    }
    local.events.unshift({
      id: 'ev-' + now + '-' + Math.random().toString(36).slice(2, 5),
      device_id: deviceId,
      state: geo.state || 'Unknown',
      city: geo.city || '',
      action,
      detail: detail || '',
      created_at: now
    });
    local.events = local.events.slice(0, 400);
    saveLocalLive(local);

    // 2) Supabase cross-device sync
    const sb = getSupabaseClient();
    if (!sb || !trackingSchemaReady) return;

    try {
      const { error: rpcErr } = await sb.rpc('ping_visitor_device', {
        p_device_id: deviceId,
        p_state: geo.state || 'Unknown',
        p_city: geo.city || '',
        p_country: geo.country || 'India',
        p_action: action,
        p_is_new_open: isNewOpen
      });
      if (rpcErr) {
        if (isMissingRelationErr(rpcErr)) {
          trackingSchemaReady = false;
          return;
        }
      }
      const { error: evErr } = await sb.from('live_events').insert({
        id: 'ev-' + now + '-' + Math.random().toString(36).slice(2, 6),
        device_id: deviceId,
        state: geo.state || 'Unknown',
        city: geo.city || '',
        action,
        detail: detail || '',
        created_at: now
      });
      if (evErr && isMissingRelationErr(evErr)) {
        trackingSchemaReady = false;
      }
    } catch {
      // Never block UI for telemetry
    }
  }

  async function checkDeviceBoundAccount(deviceId) {
    const localEmail = localStorage.getItem(DEVICE_BOUND_KEY) || getCookieVal(DEVICE_BOUND_KEY) || '';
    const sb = getSupabaseClient();
    if (!sb || !trackingSchemaReady) return localEmail;

    try {
      const { data, error } = await sb.rpc('check_device_account', { p_device_id: deviceId });
      if (error) {
        if (isMissingRelationErr(error)) trackingSchemaReady = false;
        return localEmail;
      }
      if (data && typeof data === 'string' && data.trim()) {
        return data.trim();
      }
    } catch {}
    return localEmail;
  }

  async function bindDeviceAccount(deviceId, email) {
    const clean = String(email || '').trim().toLowerCase();
    if (!clean) return clean;
    try { localStorage.setItem(DEVICE_BOUND_KEY, clean); } catch {}
    setCookieVal(DEVICE_BOUND_KEY, clean);

    const local = loadLocalLive();
    const d = local.devices.find((x) => x.device_id === deviceId);
    if (d && !d.bound_email) {
      d.bound_email = clean;
      saveLocalLive(local);
    }

    const sb = getSupabaseClient();
    if (!sb || !trackingSchemaReady) return clean;
    try {
      const { data, error } = await sb.rpc('bind_device_account', {
        p_device_id: deviceId,
        p_email: clean
      });
      if (!error && data) return String(data);
    } catch {}
    return clean;
  }

  async function unbindDeviceAccount(deviceId) {
    const currentId = getOrCreateDeviceId();
    if (deviceId === currentId) {
      try { localStorage.removeItem(DEVICE_BOUND_KEY); } catch {}
      setCookieVal(DEVICE_BOUND_KEY, '');
    }
    const local = loadLocalLive();
    const d = local.devices.find((x) => x.device_id === deviceId);
    if (d) {
      d.bound_email = '';
      saveLocalLive(local);
    }
    const sb = getSupabaseClient();
    if (!sb || !trackingSchemaReady) return;
    try {
      const { error } = await sb.rpc('admin_unbind_device_account', { p_device_id: deviceId });
      if (error && !isMissingRelationErr(error)) {
        await sb.from('visitor_devices').update({ bound_email: '' }).eq('device_id', deviceId);
      }
    } catch {}
  }

  async function fetchAdminLiveAnalytics({ sinceMs } = {}) {
    const local = loadLocalLive();
    const sb = getSupabaseClient();
    if (!sb) {
      return { schemaReady: false, devices: local.devices, events: local.events };
    }
    const cutoff = Number(sinceMs) || (Date.now() - 8 * 86400 * 1000);
    try {
      const [devRes, evRes] = await Promise.all([
        sb.from('visitor_devices').select('*').order('last_seen', { ascending: false }).limit(1000),
        sb.from('live_events').select('*').gte('created_at', cutoff).order('created_at', { ascending: false }).limit(3000)
      ]);
      if (devRes.error || evRes.error) {
        const err = devRes.error || evRes.error;
        if (isMissingRelationErr(err)) trackingSchemaReady = false;
        return { schemaReady: false, devices: local.devices, events: local.events };
      }
      trackingSchemaReady = true;
      return {
        schemaReady: true,
        devices: devRes.data || [],
        events: evRes.data || []
      };
    } catch {
      return { schemaReady: false, devices: local.devices, events: local.events };
    }
  }

  function getTrackingSetupSql() {
    return `-- Run once in Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)
create table if not exists public.admin_users (email text primary key);
alter table public.admin_users enable row level security;
revoke all on public.admin_users from anon, authenticated;
insert into public.admin_users (email) values ('alokbarman135577@gmail.com'), ('alokkumar130325@gmail.com') on conflict do nothing;

create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select auth.role() = 'authenticated' and exists (select 1 from public.admin_users a where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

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
create policy "Admin read visitor_devices" on public.visitor_devices for select to authenticated using (public.is_admin());
drop policy if exists "Admin manage visitor_devices" on public.visitor_devices;
create policy "Admin manage visitor_devices" on public.visitor_devices for all to authenticated using (public.is_admin()) with check (public.is_admin());
create index if not exists idx_visitor_devices_last_seen on public.visitor_devices (last_seen desc);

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
create policy "Admin read live_events" on public.live_events for select to authenticated using (public.is_admin());
drop policy if exists "Public insert live_events" on public.live_events;
create policy "Public insert live_events" on public.live_events for insert with check (
  char_length(id) between 4 and 80 and char_length(trim(device_id)) between 6 and 64
  and char_length(coalesce(state, '')) <= 64 and char_length(coalesce(city, '')) <= 64
  and char_length(action) between 1 and 120 and char_length(coalesce(detail, '')) <= 240
);
create index if not exists idx_live_events_created_at on public.live_events (created_at desc);

create or replace function public.ping_visitor_device(
  p_device_id text, p_state text, p_city text, p_country text, p_action text, p_is_new_open boolean default false
) returns void language plpgsql security definer set search_path = public as $$
declare v_now bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  if p_device_id is null or char_length(trim(p_device_id)) < 4 or char_length(p_device_id) > 64 then return; end if;
  insert into public.visitor_devices (device_id, state, city, country, current_action, visit_count, first_seen, last_seen)
  values (trim(p_device_id), left(coalesce(nullif(p_state, ''), 'Unknown'), 64), left(coalesce(p_city, ''), 64), left(coalesce(nullif(p_country, ''), 'India'), 64), left(coalesce(p_action, 'Browsing Store'), 160), 1, v_now, v_now)
  on conflict (device_id) do update set
    state = case when coalesce(p_state, '') <> '' and p_state <> 'Unknown' then left(p_state, 64) else public.visitor_devices.state end,
    city = case when coalesce(p_city, '') <> '' then left(p_city, 64) else public.visitor_devices.city end,
    current_action = left(coalesce(p_action, public.visitor_devices.current_action), 160),
    visit_count = case when p_is_new_open then public.visitor_devices.visit_count + 1 else public.visitor_devices.visit_count end,
    last_seen = v_now;
end; $$;

create table if not exists public.customer_orders (
  id text primary key, order_code text not null, customer_email text default '', customer_name text default '',
  device_id text default '', item_id text default '', item_code text default '', item_title text not null,
  price integer not null default 0, status text not null default 'pending' check (status in ('pending','paid','handover','delivered','cancelled')),
  utr text, verified_by text default '', verified_at bigint default 0, note text default '',
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);
create unique index if not exists idx_customer_orders_order_code on public.customer_orders (order_code);
create unique index if not exists idx_customer_orders_utr_unique on public.customer_orders (utr) where utr is not null and utr <> '';
alter table public.customer_orders enable row level security;
revoke insert, update, delete on public.customer_orders from anon;
drop policy if exists "Admin manage customer_orders" on public.customer_orders;
create policy "Admin manage customer_orders" on public.customer_orders for all to authenticated using (public.is_admin()) with check (public.is_admin());

create or replace function public.create_pending_order(
  p_order_id text, p_order_code text, p_item_id text, p_customer_email text default '', p_customer_name text default '', p_device_id text default '', p_note text default ''
) returns table (id text, order_code text, item_id text, item_code text, item_title text, price integer, status text, created_at bigint)
language plpgsql security definer set search_path = public as $$
declare v_item public.ff_ids%rowtype; v_now bigint := (extract(epoch from now()) * 1000)::bigint; v_recent integer := 0; v_dev text := left(trim(coalesce(p_device_id, '')), 64);
begin
  if char_length(v_dev) < 6 then raise exception 'Invalid device fingerprint.'; end if;
  select count(*) into v_recent from public.customer_orders co where co.device_id = v_dev and co.status = 'pending' and co.created_at >= (v_now - 600000);
  if v_recent >= 5 then raise exception 'Too many pending QR orders from this device.'; end if;
  select * into v_item from public.ff_ids f where f.id = p_item_id for share;
  if not found or v_item.status <> 'available' or v_item.price <= 0 then raise exception 'Selected Free Fire ID is unavailable.'; end if;
  insert into public.customer_orders (id, order_code, customer_email, customer_name, device_id, item_id, item_code, item_title, price, status, note, created_at)
  values (p_order_id, p_order_code, lower(trim(coalesce(p_customer_email, ''))), left(trim(coalesce(p_customer_name, '')), 80), v_dev, v_item.id, v_item.code, v_item.title, v_item.price, 'pending', left(coalesce(p_note, 'Awaiting Paytm UPI payment'), 240), v_now)
  on conflict (id) do update set note = excluded.note;
  return query select o.id, o.order_code, o.item_id, o.item_code, o.item_title, o.price, o.status, o.created_at from public.customer_orders o where o.id = p_order_id;
end; $$;

notify pgrst, 'reload schema';`;
  }

  /* ===================== CUSTOMER ORDERS ===================== */

  function loadLocalOrders() {
    try {
      const raw = localStorage.getItem(LOCAL_ORDERS_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    return [];
  }

  function saveLocalOrders(list) {
    try {
      localStorage.setItem(LOCAL_ORDERS_KEY, JSON.stringify(list));
    } catch {}
  }

  async function loadCustomerOrders({ email, deviceId, isAdmin } = {}) {
    const local = loadLocalOrders();
    const filterLocal = () =>
      local.filter((o) =>
        (email && o.customer_email && o.customer_email.toLowerCase() === email.toLowerCase()) ||
        (deviceId && o.device_id === deviceId)
      );

    const sb = getSupabaseClient();
    if (!sb) {
      return { schemaReady: true, orders: isAdmin ? local : filterLocal() };
    }

    try {
      if (isAdmin) {
        const { data, error } = await sb
          .from('customer_orders')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(150);
        if (error) {
          if (isMissingRelationErr(error)) ordersSchemaReady = false;
          return { schemaReady: false, orders: local };
        }
        ordersSchemaReady = true;
        const cloudOrders = Array.isArray(data) ? data : [];
        const seenIds = new Set(cloudOrders.map((o) => o.id));
        const unsyncedLocal = local.filter((o) => o && o.id && !seenIds.has(o.id));
        const merged = [...cloudOrders, ...unsyncedLocal].sort(
          (a, b) => (Number(b.created_at) || 0) - (Number(a.created_at) || 0)
        );
        return { schemaReady: true, orders: merged };
      }

      if (!email && !deviceId) {
        return { schemaReady: true, orders: [] };
      }

      const { data, error } = await sb.rpc('get_my_orders', {
        p_email: (email || '').toLowerCase(),
        p_device_id: deviceId || ''
      });
      if (error) {
        if (isMissingRelationErr(error)) ordersSchemaReady = false;
        return { schemaReady: false, orders: filterLocal() };
      }
      ordersSchemaReady = true;
      return { schemaReady: true, orders: data || [] };
    } catch {
      return { schemaReady: false, orders: isAdmin ? local : filterLocal() };
    }
  }

  async function createPendingCustomerOrder(order) {
    const row = {
      id: order.id || ('ord-' + Date.now()),
      order_code: order.order_code || ('ORD-' + String(Date.now()).slice(-6)),
      customer_email: String(order.customer_email || '').trim().toLowerCase(),
      customer_name: String(order.customer_name || '').trim(),
      device_id: order.device_id || '',
      item_id: order.item_id || '',
      item_code: order.item_code || '',
      item_title: order.item_title || 'Free Fire ID Order',
      price: Number(order.price) || 0,
      status: 'pending',
      note: order.note || 'Awaiting Paytm UPI payment',
      created_at: Number(order.created_at) || Date.now()
    };

    const local = loadLocalOrders();
    const idx = local.findIndex((o) => o.id === row.id);
    if (idx !== -1) local[idx] = row;
    else local.unshift(row);
    saveLocalOrders(local);

    const sb = getSupabaseClient();
    if (!sb || !ordersSchemaReady || !row.item_id) return row;

    try {
      const { data, error } = await sb.rpc('create_pending_order', {
        p_order_id: row.id,
        p_order_code: row.order_code,
        p_item_id: row.item_id,
        p_customer_email: row.customer_email,
        p_customer_name: row.customer_name,
        p_device_id: row.device_id,
        p_note: row.note
      });
      if (error) {
        if (isMissingRelationErr(error)) {
          ordersSchemaReady = false;
          return row;
        }
        throw error;
      }
      if (Array.isArray(data) && data[0]) {
        return { ...row, ...data[0], status: 'pending' };
      }
    } catch (err) {
      if (!isMissingRelationErr(err)) throw err;
    }
    return row;
  }

  async function upsertCustomerOrder(order) {
    // Only allowlisted Admin actions may write non-pending statuses from client UI
    const safeStatus = order.isAdminAction ? (order.status || 'pending') : 'pending';
    const row = {
      id: order.id || ('ord-' + Date.now()),
      order_code: order.order_code || ('ORD-' + String(Date.now()).slice(-5)),
      customer_email: String(order.customer_email || '').trim().toLowerCase(),
      customer_name: String(order.customer_name || '').trim(),
      device_id: order.device_id || '',
      item_id: order.item_id || '',
      item_code: order.item_code || '',
      item_title: order.item_title || 'Free Fire ID Order',
      price: Number(order.price) || 0,
      status: safeStatus,
      note: order.note || '',
      created_at: Number(order.created_at) || Date.now()
    };

    const local = loadLocalOrders();
    const idx = local.findIndex((o) => o.id === row.id);
    if (idx !== -1) local[idx] = row;
    else local.unshift(row);
    saveLocalOrders(local);

    const sb = getSupabaseClient();
    if (!sb || !ordersSchemaReady) return row;
    if (order.isAdminAction) {
      await assertAdminWriteSession();
    }

    try {
      const { error } = await sb.from('customer_orders').upsert(row);
      if (error) {
        if (isMissingRelationErr(error)) {
          ordersSchemaReady = false;
          return row;
        }
        throw error;
      }
    } catch (err) {
      if (!isMissingRelationErr(err)) throw err;
    }
    return row;
  }

  async function deleteCustomerOrder(id) {
    const local = loadLocalOrders().filter((o) => o.id !== id);
    saveLocalOrders(local);

    const sb = getSupabaseClient();
    if (!sb || !ordersSchemaReady) return;
    await assertAdminWriteSession();
    const { error } = await sb.from('customer_orders').delete().eq('id', id);
    if (error && !isMissingRelationErr(error)) throw error;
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
    sanitizeMediaUrl,
    getSupabaseSession,
    verifyAdminServerAuth,
    assertAdminWriteSession,
    signInAdminSupabase,
    signOutAdminSupabase,
    signOutAllAdminSessions,
    getAdminMfaStatus,
    enrollAdminMfaTotp,
    verifyAdminMfaTotp,
    disableAdminMfaTotp,
    compressImageFile,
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
  };
})(window);
