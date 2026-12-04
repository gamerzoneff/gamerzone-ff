const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const SUPABASE_URL = 'https://zjxopjomwhsexgxrhxdp.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_f1iDw6-4wPA35dm-lLACXw_iGXTiVhw';

const PAGES = [
  {
    file: 'available-ids.html',
    section: 'ids',
    filter: 'all',
    url: 'https://gamerzoneid.store/available-ids',
    title: 'Free Fire ID Buy Online India — Verified FF Account Store | GamerZone FF',
    desc: 'Free Fire ID buy karna hai? Buy verified FF accounts online in India at GamerZone FF — clean bind transfer, instant UPI pay & live handover. FF ID kharidne ki trusted website.',
    keywords: 'Free Fire ID Buy, FF ID Buy, Buy FF ID, Buy Free Fire ID, Buy FF Account, Free Fire Account Buy, FF Account Buy, Free Fire Buy, FF Buy, Free Fire ID Buy Online, FF ID Buy Online, Free Fire ID Purchase, Free Fire Account for Sale, FF ID For Sale, Free Fire ID Buy India, Buy Free Fire Account India, Free Fire ID Online Shopping, Best Free Fire ID Buy Website, Trusted Free Fire ID Shop, Free Fire ID Sale India, Free Fire ID Kharidna Hai, Free Fire ID Kaha Milegi, Free Fire ID Buy Karna Hai, FF ID Kharidne Ki Website, Free Fire ID Online Kharido, Free Fire Ki ID Buy, Free Fire ID Kaise Kharide, Free Fire Max ID Buy, Indian Server Free Fire ID Buy',
    kicker: 'BUY VERIFIED FREE FIRE IDS ONLINE INDIA',
    heading: 'BUY VERIFIED <span class="grad-emerald-gold">FREE FIRE IDS</span>',
    subtitle: 'Free Fire ID online kharidne ke liye trusted Indian server store — clean bind handover aur Paytm UPI QR payment.'
  },
  {
    file: 'cheap-free-fire-id.html',
    section: 'ids',
    filter: 'budget',
    url: 'https://gamerzoneid.store/cheap-free-fire-id',
    title: 'Cheap Free Fire ID Buy Under 100, 200, 500, 1000 & 2000 | GamerZone FF',
    desc: 'Sasti Free Fire ID chahiye? Browse best cheap Free Fire IDs under ₹500, ₹1000 & ₹2000 in India with verified bind transfer and real payment proofs.',
    keywords: 'Free Fire ID Buy Under 100, Free Fire ID Buy Under 200, Free Fire ID Under 500, Free Fire ID Under 1000, Free Fire ID Under 2000, Cheap Free Fire ID Buy, Low Price Free Fire ID, Best Free Fire ID Under 500, FF ID Under 500, FF ID Under 1000, FF ID Under 2000, Cheap FF ID, FF Account Under 1000, FF ID Price, Sasti Free Fire ID, Free Fire ID Kitne Ki Hai, FF ID Sasti Chahiye',
    kicker: 'BUDGET & LOW PRICE FF ACCOUNTS',
    heading: 'CHEAP FREE FIRE IDS <span class="grad-emerald-gold">UNDER ₹500 – ₹2000</span>',
    subtitle: 'Low price aur sasti Free Fire ID deals (Under ₹500, ₹1000, ₹2000) clean bind aur live proof ke saath.'
  },
  {
    file: 'evo-gun-free-fire-id.html',
    section: 'ids',
    filter: 'evo',
    url: 'https://gamerzoneid.store/evo-gun-free-fire-id',
    title: 'Evo Gun Free Fire ID Buy — Cobra MP40, Blue Flame Draco & High Level | GamerZone FF',
    desc: 'Buy Free Fire Evo Gun Max IDs in India: Cobra MP40 ID, AK Blue Flame Draco ID, Level 70+ high level accounts & rare gun skins with verified transfer.',
    keywords: 'Free Fire ID With Evo Guns, Free Fire ID With Rare Gun Skins, Free Fire High Level ID Buy, Free Fire Level 70 ID Buy, High Level FF ID, FF ID With Evo Gun, Cobra MP40 ID Buy, Evo Gun ID Buy, Free Fire Evo Gun Account, Blue Flame Draco ID Buy, AK Blue Flame Draco ID, MP40 Cobra ID, All Evo Gun ID Buy, Free Fire Max ID Buy, Indian Server Free Fire ID Buy',
    kicker: 'EVO GUN MAX & HIGH LEVEL VAULTS',
    heading: 'EVO GUN MAX &amp; <span class="grad-emerald-gold">COBRA MP40 FF IDS</span>',
    subtitle: 'All Evo Gun Max IDs, AK Blue Flame Draco, Cobra MP40 aur Level 70+ High Level Indian server accounts.'
  },
  {
    file: 'rare-bundle-free-fire-id.html',
    section: 'ids',
    filter: 'rare',
    url: 'https://gamerzoneid.store/rare-bundle-free-fire-id',
    title: 'Rare Bundle Free Fire ID Buy — Sakura, Hip Hop, Red Criminal & Old IDs | GamerZone FF',
    desc: 'Buy OG Sakura Bundle, Hip Hop Bundle, Red/Blue/Yellow/Green Criminal, All Emotes & 7–8 Years Old rare Free Fire IDs safely at GamerZone FF.',
    keywords: 'Free Fire ID With Rare Bundles, Free Fire ID With All Emotes, Free Fire Old ID Buy, Free Fire 7 Years Old ID, Free Fire 8 Years Old ID, Free Fire Rare Account Buy, Old FF ID Buy, Rare FF ID Buy, FF ID With All Emotes, FF ID With Rare Bundles, Sakura Bundle ID Buy, Hip Hop Bundle ID Buy, Red Criminal ID Buy, Blue Criminal ID Buy, Yellow Criminal ID Buy, Green Criminal ID Buy, Rare Bundle Free Fire ID, Free Fire Rare Collection ID',
    kicker: 'OG SAKURA, CRIMINAL & OLD RARE COLLECTIONS',
    heading: 'RARE BUNDLE &amp; <span class="grad-emerald-gold">SAKURA / CRIMINAL IDS</span>',
    subtitle: 'Sakura, Hip Hop, Red/Blue/Yellow/Green Criminal bundles, All Emotes aur 7–8 years old rare Free Fire accounts.'
  },
  {
    file: 'sell-id.html',
    section: 'sell',
    url: 'https://gamerzoneid.store/sell-id',
    title: 'Free Fire ID Sell Online India — Sell Your FF Account for Cash | GamerZone FF',
    desc: 'Apni Free Fire ID bechna hai? Get instant Free Fire account selling price & sell your FF ID online safely to trusted buyers in India via GamerZone FF.',
    keywords: 'Free Fire ID Sell, FF ID Sell, Sell FF ID, Sell Free Fire ID, Sell Free Fire Account, Free Fire Account Sell, FF Account Sell, Free Fire Sell, FF Sell, FF ID Sell Online, Free Fire ID Selling Website, Free Fire ID Sell India, Sell My Free Fire ID, Free Fire Account Selling Price, Free Fire ID Buyer, Free Fire ID Bechna Hai, Free Fire ID Sell Karne Ki Website, Free Fire Ki ID Sell'
  },
  {
    file: 'deal-proofs.html',
    section: 'proofs',
    url: 'https://gamerzoneid.store/deal-proofs',
    title: 'Customer Deal Proofs & Handover Videos | GamerZone FF',
    desc: 'Watch real customer Free Fire ID handover videos, UPI payment proofs, and verified buyer vouches on GamerZone FF — India’s trusted FF ID Shop.',
    keywords: 'Trusted Free Fire ID Shop, Free Fire ID Video Proof, Free Fire ID Handover Proof, FF ID Store Reviews, GamerZone FF Proofs'
  },
  {
    file: 'how-it-works.html',
    section: 'process',
    url: 'https://gamerzoneid.store/how-it-works',
    title: 'Free Fire ID Kaise Kharide — Safe Escrow Process | GamerZone FF',
    desc: 'Learn step-by-step Free Fire ID kaise kharide aur beche safely in India with live lobby check, clean bind transfer & escrow support.',
    keywords: 'Free Fire ID Kaise Kharide, Safe Free Fire ID Escrow, FF ID Transfer Process, Clean Bind Free Fire ID'
  },
  {
    file: 'terms.html',
    section: 'terms',
    url: 'https://gamerzoneid.store/terms',
    title: 'Buyer Safety Rules & Escrow Terms | GamerZone FF',
    desc: 'Official buyer protection, clean bind policy, and anti-scam terms and conditions at GamerZone FF Marketplace.',
    keywords: 'GamerZone FF Terms, Free Fire ID Buyer Protection, Escrow Policy, Clean Bind Policy'
  },
  {
    file: 'contact.html',
    section: 'contact',
    url: 'https://gamerzoneid.store/contact',
    title: 'Contact Official WhatsApp Seller Desk | GamerZone FF',
    desc: 'Connect directly with GamerZone FF Official WhatsApp Desk (+91 9211914305) for verified Free Fire ID buy, sell & price valuation.',
    keywords: 'GamerZone FF Contact, Free Fire ID Seller WhatsApp, FF ID Buyer Support India, FF ID Price Inquiry'
  }
];

function escHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatINR(n) {
  return '₹' + (Number(n) || 0).toLocaleString('en-IN');
}

function extractYouTubeId(url) {
  const m = String(url || '').match(
    /(?:youtube\.com\/(?:watch\?.*v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i
  );
  return m ? m[1] : '';
}

function replaceMarkerBlock(html, markerName, content) {
  const startTag = `<!-- ${markerName}-START -->`;
  const endTag = `<!-- ${markerName}-END -->`;
  const re = new RegExp(`${startTag}[\\s\\S]*?${endTag}`);
  if (!re.test(html)) return html;
  return html.replace(re, `${startTag}${content}${endTag}`);
}

async function fetchLiveCatalog() {
  const headers = {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${SUPABASE_ANON_KEY}`
  };
  try {
    const [idsRes, proofsRes] = await Promise.all([
      fetch(`${SUPABASE_URL}/rest/v1/ff_ids?select=*&order=created_at.desc`, { headers }),
      fetch(`${SUPABASE_URL}/rest/v1/deal_proofs?select=*&order=created_at.desc`, { headers })
    ]);
    const ids = idsRes.ok ? await idsRes.json() : [];
    const proofs = proofsRes.ok ? await proofsRes.json() : [];
    return {
      ids: Array.isArray(ids) ? ids : [],
      proofs: Array.isArray(proofs) ? proofs : []
    };
  } catch {
    return { ids: [], proofs: [] };
  }
}

function filterIdsForTopic(ids, filter) {
  const avail = ids.filter((x) => x.status !== 'sold');
  if (filter === 'budget') {
    const list = avail.filter((x) => Number(x.price) > 0 && Number(x.price) <= 2000);
    return list.length ? list : avail.slice(0, 6);
  }
  if (filter === 'evo') {
    const list = avail.filter(
      (x) =>
        x.category === 'evo' ||
        (Array.isArray(x.evo_guns) && x.evo_guns.length > 0) ||
        /evo|cobra|draco/i.test(`${x.title} ${(x.evo_guns || []).join(' ')}`)
    );
    return list.length ? list : avail.slice(0, 6);
  }
  if (filter === 'rare') {
    const list = avail.filter(
      (x) =>
        x.category === 'rare' ||
        /sakura|hip|criminal|old|rare/i.test(`${x.title} ${(x.bundles || []).join(' ')}`)
    );
    return list.length ? list : avail.slice(0, 6);
  }
  return avail.length ? avail : ids;
}

function renderSsrIdCards(items) {
  return items
    .slice(0, 15)
    .map((item) => {
      const imgs = Array.isArray(item.images) && item.images.length ? item.images : ['/assets/hero-criminal.jpg'];
      const thumb = String(imgs[0] || '/assets/hero-criminal.jpg').startsWith('http') || String(imgs[0]).startsWith('/')
        ? imgs[0]
        : '/assets/hero-criminal.jpg';
      const title = escHtml(item.title || `Free Fire ID ${item.code || ''}`);
      const code = escHtml(item.code || 'GZ-ID');
      const bind = escHtml(item.bind || 'Facebook');
      const lvl = escHtml(item.level || 60);
      const rank = escHtml(item.rank || 'Heroic');
      const price = formatINR(item.price || 0);
      return `
        <article class="id-card" data-ssr="1">
          <div class="id-thumb" data-inspect-id="${escHtml(item.id)}">
            <img src="${escHtml(thumb)}" alt="${title}" loading="lazy" />
            <div class="thumb-scrim"></div>
            <div class="badge-row-overlay">
              <span class="status-badge status-available">AVAILABLE</span>
              <span class="photo-count-badge">${imgs.length} Photo${imgs.length > 1 ? 's' : ''}</span>
            </div>
            <div class="thumb-bottom-overlay">
              <span>${code} • ${bind} Bind</span>
              <span>UID Protected</span>
            </div>
          </div>
          <div class="id-card-body">
            <h3 class="id-card-title" data-inspect-id="${escHtml(item.id)}">${title}</h3>
            <div class="inline-specs">
              <span>LVL ${lvl}</span><span class="dot-sep">•</span><span>${rank}</span><span class="dot-sep">•</span><span>${bind}</span>
            </div>
            <div class="id-card-footer">
              <div class="price-block">
                <div class="price-row-top">
                  <strong class="price-now">${price}</strong>
                </div>
              </div>
              <div class="card-actions">
                <button type="button" class="btn btn-outline btn-sm" data-inspect-id="${escHtml(item.id)}">Details</button>
                <button type="button" class="btn btn-primary btn-sm" data-pay-id="${escHtml(item.id)}">Buy Now</button>
              </div>
            </div>
          </div>
        </article>`;
    })
    .join('');
}

function renderSsrProofCards(proofs) {
  return proofs
    .slice(0, 12)
    .map((p) => {
      const ytId = extractYouTubeId(p.image);
      const thumb = ytId
        ? `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`
        : (p.image && (p.image.startsWith('http') || p.image.startsWith('/')) ? p.image : '/assets/hero-criminal.jpg');
      return `
        <article class="proof-card" data-inspect-proof="${escHtml(p.id)}" data-ssr="1">
          <div class="proof-media">
            <img src="${escHtml(thumb)}" alt="${escHtml(p.title || 'Verified Deal Proof')}" loading="lazy" />
            <div class="proof-play-overlay"><span class="proof-play-btn">${ytId ? '▶' : '🔍'}</span></div>
            <span class="proof-type-badge">${ytId ? 'VIDEO PROOF' : 'VERIFIED'}</span>
          </div>
          <div class="proof-body">
            <h3 class="proof-title">${escHtml(p.title || 'Verified Customer Deal')}</h3>
            <div class="proof-meta-row">
              <span>Buyer: ${escHtml(p.buyer || 'Verified Gamer')}</span>
              <span class="proof-stars">★★★★★</span>
            </div>
          </div>
        </article>`;
    })
    .join('');
}

function buildCatalogSchemaTag(items, pageUrl, pageTitle) {
  const offers = items.slice(0, 12).map((item, idx) => ({
    '@type': 'ListItem',
    position: idx + 1,
    item: {
      '@type': 'Product',
      name: item.title || `Free Fire ID ${item.code}`,
      sku: item.code || item.id,
      category: 'Gaming Account',
      brand: { '@type': 'Brand', name: 'GamerZone FF' },
      offers: {
        '@type': 'Offer',
        priceCurrency: 'INR',
        price: Number(item.price) || 0,
        availability: item.status === 'sold' ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
        url: pageUrl
      }
    }
  }));

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: pageTitle,
    url: pageUrl,
    numberOfItems: offers.length,
    itemListElement: offers
  };
  return `<script type="application/ld+json">${JSON.stringify(ld)}</script>`;
}

async function main() {
  const indexPath = path.join(rootDir, 'index.html');
  let baseHtml = fs.readFileSync(indexPath, 'utf8');
  const { ids, proofs } = await fetchLiveCatalog();

  // Inject live SSR snapshot + ItemList JSON-LD into master index.html cleanly
  const availIds = ids.filter((x) => x.status !== 'sold');
  const homeSchema = buildCatalogSchemaTag(
    availIds.length ? availIds : ids,
    'https://gamerzoneid.store/',
    'GamerZone FF Featured Free Fire Accounts'
  );
  baseHtml = replaceMarkerBlock(baseHtml, 'SSR-SCHEMA', homeSchema);
  baseHtml = replaceMarkerBlock(baseHtml, 'SSR-HOME-IDS', renderSsrIdCards(availIds.length ? availIds : ids));
  baseHtml = replaceMarkerBlock(baseHtml, 'SSR-HOME-PROOFS', renderSsrProofCards(proofs));
  fs.writeFileSync(indexPath, baseHtml, 'utf8');
  console.log(`Updated index.html with ${availIds.length} live IDs & ${proofs.length} proofs SSR snapshot.`);

  // Build all 9 dedicated topic & utility SEO pages
  for (const p of PAGES) {
    let out = baseHtml;
    const t = escHtml(p.title);
    const d = escHtml(p.desc);
    const kw = escHtml(p.keywords || '');

    out = out.replace(/<title>[\s\S]*?<\/title>/, `<title>${t}</title>`);
    out = out.replace(/<meta name="description" content="[^"]*"\s*\/>/, `<meta name="description" content="${d}" />`);
    if (kw) {
      out = out.replace(/<meta name="keywords" content="[^"]*"\s*\/>/, `<meta name="keywords" content="${kw}" />`);
    }
    out = out.replace(/<link rel="canonical" href="[^"]*"\s*\/>/, `<link rel="canonical" href="${p.url}" />`);
    out = out.replace(/<meta property="og:title" content="[^"]*"\s*\/>/, `<meta property="og:title" content="${t}" />`);
    out = out.replace(/<meta property="og:description" content="[^"]*"\s*\/>/, `<meta property="og:description" content="${d}" />`);
    out = out.replace(/<meta property="og:url" content="[^"]*"\s*\/>/, `<meta property="og:url" content="${p.url}" />`);
    out = out.replace(/<meta name="twitter:title" content="[^"]*"\s*\/>/, `<meta name="twitter:title" content="${t}" />`);
    out = out.replace(/<meta name="twitter:description" content="[^"]*"\s*\/>/, `<meta name="twitter:description" content="${d}" />`);

    if (p.kicker) {
      out = out.replace(
        /<span class="section-kicker" id="idsPageKicker">[^<]*<\/span>/,
        `<span class="section-kicker" id="idsPageKicker">${escHtml(p.kicker)}</span>`
      );
    }
    if (p.heading) {
      out = out.replace(
        /<h1 class="section-title" id="idsPageHeading">[\s\S]*?<\/h1>/,
        `<h1 class="section-title" id="idsPageHeading">${p.heading}</h1>`
      );
    }
    if (p.subtitle) {
      out = out.replace(
        /<p class="muted-text" id="idsPageSubtitle"[^>]*>[\s\S]*?<\/p>/,
        `<p class="muted-text" id="idsPageSubtitle" style="margin:4px 0 0;font-size:0.86rem;">${escHtml(p.subtitle)}</p>`
      );
    }

    if (p.section === 'ids') {
      const topicIds = filterIdsForTopic(ids, p.filter);
      out = replaceMarkerBlock(out, 'SSR-SCHEMA', buildCatalogSchemaTag(topicIds, p.url, p.title));
      out = replaceMarkerBlock(out, 'SSR-IDS', renderSsrIdCards(topicIds));
    } else if (p.section === 'proofs') {
      out = replaceMarkerBlock(out, 'SSR-PROOFS', renderSsrProofCards(proofs));
    }

    // Hide #home and activate the matching static page section so Google sees the exact page's <h1> & content
    out = out.replace(
      /<section class="store-page active" id="home" data-store-page="home">/,
      '<section class="store-page hidden" id="home" data-store-page="home">'
    );
    out = out.replace(
      new RegExp(`(<section class="[^"]*store-page) hidden(" id="[^"]+" data-store-page="${p.section}">)`),
      '$1 is-visible$2'
    );

    fs.writeFileSync(path.join(rootDir, p.file), out, 'utf8');
    console.log('Built SEO page:', p.file);
  }
}

main().catch((err) => {
  console.error('SEO build error:', err);
  process.exit(1);
});
