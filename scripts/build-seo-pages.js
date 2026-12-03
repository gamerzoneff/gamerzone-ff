const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const baseHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

const PAGES = [
  {
    file: 'available-ids.html',
    section: 'ids',
    url: 'https://gamerzoneid.store/available-ids',
    title: 'Buy Verified Free Fire IDs — Sakura, Evo Max | GamerZone FF',
    desc: 'Browse verified Free Fire IDs under ₹1000, ₹2000 & Pro Evo Gun Max, Sakura, Hip Hop, Red Criminal accounts with clean bind transfer.'
  },
  {
    file: 'deal-proofs.html',
    section: 'proofs',
    url: 'https://gamerzoneid.store/deal-proofs',
    title: 'Customer Deal Proofs & Handover Videos | GamerZone FF',
    desc: 'Watch real customer Free Fire ID handover videos, UPI payment proofs, and verified buyer vouches on GamerZone FF.'
  },
  {
    file: 'sell-id.html',
    section: 'sell',
    url: 'https://gamerzoneid.store/sell-id',
    title: 'Sell Your Free Fire ID for Instant Cash | GamerZone FF',
    desc: 'Submit your Free Fire account level, rare bundles, and Evo guns on GamerZone FF for instant cash valuation and safe escrow payout.'
  },
  {
    file: 'how-it-works.html',
    section: 'process',
    url: 'https://gamerzoneid.store/how-it-works',
    title: 'Safe Free Fire ID Escrow Handover Process | GamerZone FF',
    desc: 'Learn our 4-step 100% safe Free Fire ID buy & sell escrow process with live lobby check and clean bind transfer.'
  },
  {
    file: 'terms.html',
    section: 'terms',
    url: 'https://gamerzoneid.store/terms',
    title: 'Buyer Safety Rules & Escrow Terms | GamerZone FF',
    desc: 'Official buyer protection, clean bind policy, and anti-scam terms and conditions at GamerZone FF.'
  },
  {
    file: 'contact.html',
    section: 'contact',
    url: 'https://gamerzoneid.store/contact',
    title: 'Contact Official WhatsApp Seller Desk | GamerZone FF',
    desc: 'Connect directly with GamerZone FF Official WhatsApp Desk (+91 9211914305) and support email for verified Free Fire ID deals.'
  }
];

function escHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

for (const p of PAGES) {
  let out = baseHtml;
  const t = escHtml(p.title);
  const d = escHtml(p.desc);
  out = out.replace(/<title>[\s\S]*?<\/title>/, `<title>${t}</title>`);
  out = out.replace(/<meta name="description" content="[^"]*"\s*\/>/, `<meta name="description" content="${d}" />`);
  out = out.replace(/<link rel="canonical" href="[^"]*"\s*\/>/, `<link rel="canonical" href="${p.url}" />`);
  out = out.replace(/<meta property="og:title" content="[^"]*"\s*\/>/, `<meta property="og:title" content="${t}" />`);
  out = out.replace(/<meta property="og:description" content="[^"]*"\s*\/>/, `<meta property="og:description" content="${d}" />`);
  out = out.replace(/<meta property="og:url" content="[^"]*"\s*\/>/, `<meta property="og:url" content="${p.url}" />`);
  out = out.replace(/<meta name="twitter:title" content="[^"]*"\s*\/>/, `<meta name="twitter:title" content="${t}" />`);
  out = out.replace(/<meta name="twitter:description" content="[^"]*"\s*\/>/, `<meta name="twitter:description" content="${d}" />`);

  // Activate the matching store-page section statically for SEO crawlers / no-JS snapshots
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
