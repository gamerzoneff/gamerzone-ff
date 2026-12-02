(function (global) {
  'use strict';

  function escapeXml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function toDataUri(svg) {
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.trim());
  }

  function makeIdBannerSvg({
    code,
    tierLabel,
    headline,
    level,
    rank,
    highlightA,
    highlightB,
    accent = '#FF551A',
    accentSecondary = '#F5B82E',
    slideLabel = 'LOBBY & VAULT PREVIEW'
  }) {
    const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" width="800" height="500">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#0D1118"/>
          <stop offset="55%" stop-color="#141A26"/>
          <stop offset="100%" stop-color="#0A0D12"/>
        </linearGradient>
        <radialGradient id="glow" cx="78%" cy="22%" r="55%">
          <stop offset="0%" stop-color="${accent}" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="${accent}" stop-opacity="0"/>
        </radialGradient>
        <pattern id="grid" width="36" height="36" patternUnits="userSpaceOnUse">
          <path d="M 36 0 L 0 0 0 36" fill="none" stroke="#FFFFFF" stroke-opacity="0.035" stroke-width="1"/>
        </pattern>
      </defs>
      <rect width="800" height="500" fill="url(#bg)"/>
      <rect width="800" height="500" fill="url(#grid)"/>
      <rect width="800" height="500" fill="url(#glow)"/>

      <path d="M28 52 V28 H52" fill="none" stroke="${accent}" stroke-width="3"/>
      <path d="M748 28 H772 V52" fill="none" stroke="${accent}" stroke-width="3"/>
      <path d="M28 448 V472 H52" fill="none" stroke="${accentSecondary}" stroke-width="2.5"/>
      <path d="M748 472 H772 V448" fill="none" stroke="${accentSecondary}" stroke-width="2.5"/>

      <rect x="44" y="42" width="166" height="30" rx="5" fill="#1B2230" stroke="${accent}" stroke-opacity="0.55"/>
      <text x="58" y="62" font-family="monospace" font-size="14" font-weight="700" fill="${accent}">${escapeXml(code)} • VERIFIED</text>

      <rect x="530" y="42" width="226" height="30" rx="5" fill="#171D28" stroke="#2D3648"/>
      <text x="643" y="62" text-anchor="middle" font-family="monospace" font-size="12" font-weight="700" fill="#9BA3B4">${escapeXml(slideLabel)}</text>

      <text x="46" y="138" font-family="monospace" font-size="15" font-weight="700" letter-spacing="2.5" fill="${accentSecondary}">${escapeXml(tierLabel)}</text>
      <text x="46" y="190" font-family="sans-serif" font-size="40" font-weight="800" fill="#F4F6FA">${escapeXml(headline)}</text>

      <g transform="translate(590, 128)">
        <path d="M85 8 L156 38 V96 C156 142 125 174 85 190 C45 174 14 142 14 96 V38 Z" fill="#131822" stroke="${accent}" stroke-width="3"/>
        <path d="M85 26 L138 49 V94 C138 128 114 154 85 168 C56 154 32 128 32 94 V49 Z" fill="#1A2130" stroke="${accentSecondary}" stroke-opacity="0.45" stroke-width="1.5"/>
        <text x="85" y="92" text-anchor="middle" font-family="monospace" font-size="13" font-weight="700" fill="#9BA3B4">LEVEL</text>
        <text x="85" y="132" text-anchor="middle" font-family="sans-serif" font-size="44" font-weight="800" fill="#FFFFFF">${escapeXml(level)}</text>
      </g>

      <rect x="46" y="250" width="220" height="82" rx="8" fill="#161C27" stroke="#293244"/>
      <text x="64" y="278" font-family="monospace" font-size="12" fill="#7D879B">RANK TIER</text>
      <text x="64" y="310" font-family="sans-serif" font-size="22" font-weight="700" fill="#F5B82E">${escapeXml(rank)}</text>

      <rect x="282" y="250" width="250" height="82" rx="8" fill="#161C27" stroke="#293244"/>
      <text x="300" y="278" font-family="monospace" font-size="12" fill="#7D879B">PRIMARY HIGHLIGHT</text>
      <text x="300" y="310" font-family="sans-serif" font-size="20" font-weight="700" fill="#F4F6FA">${escapeXml(highlightA)}</text>

      <rect x="46" y="366" width="710" height="72" rx="8" fill="#111620" stroke="#252D3D"/>
      <circle cx="76" cy="402" r="8" fill="#10B981"/>
      <text x="96" y="407" font-family="sans-serif" font-size="18" font-weight="600" fill="#E5E9F2">${escapeXml(highlightB)}</text>
      <text x="734" y="407" text-anchor="end" font-family="monospace" font-size="14" font-weight="700" fill="${accent}">GAMERZONE FF</text>
    </svg>`;
    return toDataUri(svg);
  }

  function makeProofBannerSvg({
    badge,
    title,
    amount,
    buyer,
    refNo,
    accent = '#10B981'
  }) {
    const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" width="640" height="480">
      <defs>
        <linearGradient id="pbg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#0C1016"/>
          <stop offset="100%" stop-color="#141B25"/>
        </linearGradient>
      </defs>
      <rect width="640" height="480" fill="url(#pbg)"/>
      <rect x="28" y="28" width="584" height="424" rx="14" fill="#161D28" stroke="#2A3446" stroke-width="2"/>

      <circle cx="80" cy="88" r="24" fill="${accent}" fill-opacity="0.16" stroke="${accent}" stroke-width="2"/>
      <path d="M70 88 L77 95 L91 81" fill="none" stroke="${accent}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="118" y="83" font-family="monospace" font-size="13" font-weight="700" fill="${accent}">${escapeXml(badge)}</text>
      <text x="118" y="106" font-family="sans-serif" font-size="20" font-weight="700" fill="#F4F6FA">${escapeXml(title)}</text>

      <line x1="54" y1="136" x2="586" y2="136" stroke="#252F40" stroke-width="1.5"/>

      <rect x="54" y="160" width="532" height="106" rx="10" fill="#10151E" stroke="#242E3F"/>
      <text x="78" y="192" font-family="monospace" font-size="13" fill="#8C96AA">VERIFIED TRANSACTION / DEAL VALUE</text>
      <text x="78" y="240" font-family="monospace" font-size="40" font-weight="700" fill="#FFFFFF">${escapeXml(amount)}</text>
      <rect x="444" y="194" width="118" height="34" rx="6" fill="#10B981" fill-opacity="0.18" stroke="#10B981"/>
      <text x="503" y="216" text-anchor="middle" font-family="monospace" font-size="13" font-weight="700" fill="#10B981">COMPLETED</text>

      <text x="56" y="308" font-family="monospace" font-size="13" fill="#8C96AA">BUYER HANDLE</text>
      <text x="56" y="334" font-family="sans-serif" font-size="20" font-weight="600" fill="#E6EAF2">${escapeXml(buyer)}</text>

      <text x="360" y="308" font-family="monospace" font-size="13" fill="#8C96AA">REFERENCE ID</text>
      <text x="360" y="334" font-family="monospace" font-size="18" font-weight="700" fill="#F5B82E">${escapeXml(refNo)}</text>

      <rect x="54" y="372" width="532" height="52" rx="8" fill="#0E131B" stroke="#222B3B"/>
      <text x="76" y="403" font-family="sans-serif" font-size="15" font-weight="600" fill="#9BA3B4">Bind transferred &amp; verified live with buyer.</text>
      <text x="564" y="403" text-anchor="end" font-family="monospace" font-size="13" font-weight="700" fill="#FF551A">GAMERZONE FF</text>
    </svg>`;
    return toDataUri(svg);
  }

  global.GZAssets = {
    makeIdBannerSvg,
    makeProofBannerSvg
  };
})(window);
