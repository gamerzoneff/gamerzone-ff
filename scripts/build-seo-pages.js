const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const baseHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

const PAGES = [
  {
    file: 'available-ids.html',
    section: 'ids',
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
  return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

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
      /<h2 class="section-title" id="idsPageHeading">[\s\S]*?<\/h2>/,
      `<h2 class="section-title" id="idsPageHeading">${p.heading}</h2>`
    );
  }
  if (p.subtitle) {
    out = out.replace(
      /<p class="muted-text" id="idsPageSubtitle"[^>]*>[\s\S]*?<\/p>/,
      `<p class="muted-text" id="idsPageSubtitle" style="margin:4px 0 0;font-size:0.86rem;">${escHtml(p.subtitle)}</p>`
    );
  }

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
