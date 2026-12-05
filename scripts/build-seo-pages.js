const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { SEO_PAGES, BASE_URL } = require('../seo-routes.js');

const rootDir = path.resolve(__dirname, '..');
const SUPABASE_URL = 'https://zjxopjomwhsexgxrhxdp.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_f1iDw6-4wPA35dm-lLACXw_iGXTiVhw';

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
    /(?:youtube\.com\/(?:watch\?.*v=|shorts\/|embed\/|live\/)|youtu\.be\/|(?:img\.youtube\.com|i\.ytimg\.com)\/vi\/)([A-Za-z0-9_-]{11})/i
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

function filterIdsForTopic(ids, page) {
  const avail = ids.filter((x) => x.status !== 'sold');
  const filter = page.filter || 'all';
  const maxPrice = Number(page.maxPrice) || 0;

  if (maxPrice > 0) {
    const strict = avail.filter((x) => Number(x.price) > 0 && Number(x.price) <= maxPrice);
    if (strict.length) return strict;
    const budgetFallback = avail.filter((x) => Number(x.price) > 0 && Number(x.price) <= 2000);
    return budgetFallback.length ? budgetFallback : avail.slice(0, 6);
  }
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
        /sakura|hip|criminal|old|rare|bunny|samurai/i.test(`${x.title} ${(x.bundles || []).join(' ')}`)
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
      const thumb =
        String(imgs[0] || '/assets/hero-criminal.jpg').startsWith('http') || String(imgs[0]).startsWith('/')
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
            <img src="${escHtml(thumb)}" alt="${title}" width="640" height="400" loading="lazy" decoding="async" />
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
        : p.image && (p.image.startsWith('http') || p.image.startsWith('/'))
          ? p.image
          : '/assets/hero-criminal.jpg';
      return `
        <article class="proof-card" data-inspect-proof="${escHtml(p.id)}" data-ssr="1">
          <div class="proof-media">
            <img src="${escHtml(thumb)}" alt="${escHtml(p.title || 'Verified Deal Proof')}" width="480" height="270" loading="lazy" decoding="async" />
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

function renderTopicGuideBlock(page) {
  if (!page.guideTitle) return '';
  const bullets = (page.guideBullets || []).map((b) => `<li>${escHtml(b)}</li>`).join('');
  const faqHtml = (page.faqs || [])
    .map(
      (f) => `
      <details class="faq-item">
        <summary>${escHtml(f.q)}</summary>
        <p>${escHtml(f.a)}</p>
      </details>`
    )
    .join('');

  return `
          <div class="topic-guide-head">
            <span class="kicker-pill-emerald">VERIFIED CATEGORY GUIDE • GAMERZONE FF INDIA</span>
            <h2>${escHtml(page.guideTitle)}</h2>
            <p>${escHtml(page.guideBody || '')}</p>
          </div>
          ${bullets ? `<ul class="topic-guide-bullets">${bullets}</ul>` : ''}
          ${faqHtml ? `<div class="faq-grid" style="margin-bottom:16px;">${faqHtml}</div>` : ''}
          <div class="topic-related-links">
            <a href="/cheap-free-fire-id" class="seo-tag-pill" data-route-path="/cheap-free-fire-id">Cheap FF ID</a>
            <a href="/free-fire-id-under-500" class="seo-tag-pill" data-route-path="/free-fire-id-under-500">Under ₹500</a>
            <a href="/free-fire-id-under-1000" class="seo-tag-pill" data-route-path="/free-fire-id-under-1000">Under ₹1000</a>
            <a href="/evo-gun-free-fire-id" class="seo-tag-pill" data-route-path="/evo-gun-free-fire-id">Evo Gun ID</a>
            <a href="/cobra-mp40-id-buy" class="seo-tag-pill" data-route-path="/cobra-mp40-id-buy">Cobra MP40 ID</a>
            <a href="/sakura-bundle-id-buy" class="seo-tag-pill" data-route-path="/sakura-bundle-id-buy">Sakura Bundle</a>
            <a href="/red-criminal-id-buy" class="seo-tag-pill" data-route-path="/red-criminal-id-buy">Red Criminal ID</a>
            <a href="/free-fire-high-level-id" class="seo-tag-pill" data-route-path="/free-fire-high-level-id">Level 70+ ID</a>
            <a href="/free-fire-old-id-buy" class="seo-tag-pill" data-route-path="/free-fire-old-id-buy">7–8 Yrs Old ID</a>
            <a href="/sell-id" class="seo-tag-pill" data-route-path="/sell-id">Sell FF ID</a>
          </div>`;
}

function resolveAbsoluteProductImages(item) {
  const imgs = Array.isArray(item.images) ? item.images : [];
  const valid = imgs
    .map((u) => String(u || '').trim())
    .filter((u) => /^https?:\/\//i.test(u) || u.startsWith('/'))
    .map((u) => (u.startsWith('/') ? `${BASE_URL}${u}` : u));
  return valid.length ? valid.slice(0, 5) : [`${BASE_URL}/assets/hero-criminal.jpg`];
}

function toIsoIst(val) {
  let d = null;
  if (typeof val === 'number' || /^\d+$/.test(String(val || '').trim())) {
    const n = Number(val);
    if (Number.isFinite(n) && n > 0) d = new Date(n);
  } else if (val) {
    const parsed = new Date(String(val));
    if (!Number.isNaN(parsed.getTime())) d = parsed;
  }
  if (!d || Number.isNaN(d.getTime())) d = new Date('2026-12-01T00:00:00Z');
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function buildCatalogSchemaTag(items, pageUrl, pageTitle, faqs = [], proofs = []) {
  const realReviews = (Array.isArray(proofs) ? proofs : [])
    .filter((p) => p && (p.buyer || p.title))
    .slice(0, 3)
    .map((p) => ({
      '@type': 'Review',
      author: {
        '@type': 'Person',
        name: String(p.buyer || 'Verified Buyer').trim()
      },
      datePublished: toIsoIst(p.date || p.created_at).slice(0, 10),
      reviewBody: String(p.note || p.title || 'Verified Free Fire ID deal completed safely via GamerZone FF.').slice(0, 260),
      reviewRating: {
        '@type': 'Rating',
        ratingValue: '5',
        bestRating: '5',
        worstRating: '1'
      }
    }));

  const offers = items.slice(0, 12).map((item, idx) => {
    const evoTxt = Array.isArray(item.evo_guns) && item.evo_guns.length ? ` Evo: ${item.evo_guns.slice(0, 3).join(', ')}.` : '';
    const bundleTxt = Array.isArray(item.bundles) && item.bundles.length ? ` Vault: ${item.bundles.slice(0, 3).join(', ')}.` : '';
    const desc = (item.notes && String(item.notes).trim()) ||
      `Verified Indian Server Free Fire account ${item.code || ''} (Level ${item.level || 60}, ${item.rank || 'Heroic'}, ${item.bind || 'Facebook'} Bind).${evoTxt}${bundleTxt}`;
    const productObj = {
      '@type': 'Product',
      name: item.title || `Free Fire ID ${item.code}`,
      description: desc.slice(0, 300),
      image: resolveAbsoluteProductImages(item),
      sku: item.code || item.id,
      mpn: item.code || item.id,
      category: 'Gaming Account',
      brand: { '@type': 'Brand', name: 'GamerZone FF' },
      offers: {
        '@type': 'Offer',
        priceCurrency: 'INR',
        price: Number(item.price) || 0,
        validFrom: toIsoIst(item.created_at),
        priceValidUntil: '2027-12-31T23:59:59Z',
        itemCondition: 'https://schema.org/UsedCondition',
        availability: item.status === 'sold' ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
        url: pageUrl,
        shippingDetails: {
          '@type': 'OfferShippingDetails',
          shippingRate: { '@type': 'MonetaryAmount', value: '0', currency: 'INR' },
          shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'IN' },
          deliveryTime: {
            '@type': 'ShippingDeliveryTime',
            handlingTime: { '@type': 'QuantitativeValue', minValue: 0, maxValue: 0, unitCode: 'DAY' },
            transitTime: { '@type': 'QuantitativeValue', minValue: 0, maxValue: 1, unitCode: 'DAY' }
          }
        },
        hasMerchantReturnPolicy: {
          '@type': 'MerchantReturnPolicy',
          applicableCountry: 'IN',
          returnPolicyCategory: 'https://schema.org/MerchantReturnNotPermitted'
        }
      }
    };

    if (realReviews.length > 0) {
      productObj.review = realReviews[idx % realReviews.length];
      productObj.aggregateRating = {
        '@type': 'AggregateRating',
        ratingValue: '5',
        bestRating: '5',
        worstRating: '1',
        ratingCount: String(Math.max(1, proofs.length)),
        reviewCount: String(Math.max(1, proofs.length))
      };
    }

    return {
      '@type': 'ListItem',
      position: idx + 1,
      item: productObj
    };
  });

  const graph = [
    {
      '@type': 'ItemList',
      name: pageTitle,
      url: pageUrl,
      numberOfItems: offers.length,
      itemListElement: offers
    }
  ];

  if (Array.isArray(faqs) && faqs.length) {
    graph.push({
      '@type': 'FAQPage',
      mainEntity: faqs.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a }
      }))
    });
  }

  return `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph })}</script>`;
}

function generateSitemapXml(today) {
  const urls = [
    `  <url>
    <loc>${BASE_URL}/</loc>
    <lastmod>${today}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
    <image:image>
      <image:loc>${BASE_URL}/assets/hero-criminal.jpg</image:loc>
      <image:title>GamerZone FF — Free Fire ID Buy and Sell India</image:title>
    </image:image>
  </url>`
  ];

  for (const p of SEO_PAGES) {
    urls.push(`  <url>
    <loc>${BASE_URL}/${p.slug}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${p.changefreq || 'daily'}</changefreq>
    <priority>${p.priority || '0.88'}</priority>
  </url>`);
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls.join('\n')}
</urlset>
`;
}

async function main() {
  const indexPath = path.join(rootDir, 'index.html');
  let baseHtml = fs.readFileSync(indexPath, 'utf8');
  const { ids, proofs } = await fetchLiveCatalog();

  const availIds = ids.filter((x) => x.status !== 'sold');
  const homeSchema = buildCatalogSchemaTag(
    availIds.length ? availIds : ids,
    `${BASE_URL}/`,
    'GamerZone FF Featured Free Fire Accounts',
    [],
    proofs
  );
  baseHtml = replaceMarkerBlock(baseHtml, 'SSR-SCHEMA', homeSchema);
  baseHtml = replaceMarkerBlock(baseHtml, 'SSR-HOME-IDS', renderSsrIdCards(availIds.length ? availIds : ids));
  baseHtml = replaceMarkerBlock(baseHtml, 'SSR-HOME-PROOFS', renderSsrProofCards(proofs));
  fs.writeFileSync(indexPath, baseHtml, 'utf8');
  console.log(`Updated index.html with ${availIds.length} live IDs & ${proofs.length} proofs SSR snapshot.`);

  for (const p of SEO_PAGES) {
    let out = baseHtml;
    const pageUrl = `${BASE_URL}/${p.slug}`;
    const t = escHtml(p.title);
    const d = escHtml(p.desc);
    const kw = escHtml(p.keywords || '');

    out = out.replace(/<title>[\s\S]*?<\/title>/, `<title>${t}</title>`);
    out = out.replace(/<meta name="description" content="[^"]*"\s*\/>/, `<meta name="description" content="${d}" />`);
    if (kw) {
      out = out.replace(/<meta name="keywords" content="[^"]*"\s*\/>/, `<meta name="keywords" content="${kw}" />`);
    }
    out = out.replace(/<link rel="canonical" href="[^"]*"\s*\/>/, `<link rel="canonical" href="${pageUrl}" />`);
    out = out.replace(/<meta property="og:title" content="[^"]*"\s*\/>/, `<meta property="og:title" content="${t}" />`);
    out = out.replace(/<meta property="og:description" content="[^"]*"\s*\/>/, `<meta property="og:description" content="${d}" />`);
    out = out.replace(/<meta property="og:url" content="[^"]*"\s*\/>/, `<meta property="og:url" content="${pageUrl}" />`);
    out = out.replace(/<meta name="twitter:title" content="[^"]*"\s*\/>/, `<meta name="twitter:title" content="${t}" />`);
    out = out.replace(/<meta name="twitter:description" content="[^"]*"\s*\/>/, `<meta name="twitter:description" content="${d}" />`);

    if (p.section === 'ids') {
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
      const topicIds = filterIdsForTopic(ids, p);
      out = replaceMarkerBlock(out, 'SSR-SCHEMA', buildCatalogSchemaTag(topicIds, pageUrl, p.title, p.faqs, proofs));
      out = replaceMarkerBlock(out, 'SSR-IDS', renderSsrIdCards(topicIds));
      const guideHtml = renderTopicGuideBlock(p);
      if (guideHtml) {
        out = replaceMarkerBlock(out, 'SSR-TOPIC-GUIDE', guideHtml);
      }
    } else if (p.section === 'sell') {
      if (p.kicker) {
        out = out.replace(
          /<span class="section-kicker" id="sellPageKicker">[^<]*<\/span>/,
          `<span class="section-kicker" id="sellPageKicker">${escHtml(p.kicker)}</span>`
        );
      }
      if (p.heading) {
        out = out.replace(
          /<h1 class="section-title" id="sellPageHeading">[\s\S]*?<\/h1>/,
          `<h1 class="section-title" id="sellPageHeading">${p.heading}</h1>`
        );
      }
      if (p.subtitle) {
        out = out.replace(
          /<p class="section-sub" id="sellPageSubtitle">[\s\S]*?<\/p>/,
          `<p class="section-sub" id="sellPageSubtitle">${escHtml(p.subtitle)}</p>`
        );
      }
    } else if (p.section === 'proofs') {
      out = replaceMarkerBlock(out, 'SSR-PROOFS', renderSsrProofCards(proofs));
    }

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

  const today = new Date().toISOString().slice(0, 10);
  const sitemapXml = generateSitemapXml(today);
  fs.writeFileSync(path.join(rootDir, 'sitemap.xml'), sitemapXml, 'utf8');
  console.log(`Updated sitemap.xml with ${SEO_PAGES.length + 1} URLs.`);

  // Minify CSS & JS bundles cleanly via esbuild so PageSpeed shows 0 unminified assets
  const npxBin = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const assetPairs = [
    ['styles.css', 'styles.min.css'],
    ['config.js', 'config.min.js'],
    ['demo-assets.js', 'demo-assets.min.js'],
    ['db.js', 'db.min.js'],
    ['seo-routes.js', 'seo-routes.min.js'],
    ['app.js', 'app.min.js']
  ];
  for (const [srcFile, outFile] of assetPairs) {
    execFileSync(
      npxBin,
      ['-y', 'esbuild', srcFile, '--minify', `--outfile=${outFile}`],
      { cwd: rootDir, stdio: 'pipe', shell: process.platform === 'win32' }
    );
  }
  console.log('Minified CSS & JS bundles:', assetPairs.map((x) => x[1]).join(', '));
}

main().catch((err) => {
  console.error('SEO build error:', err);
  process.exit(1);
});
