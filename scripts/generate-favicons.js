const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// Pure-Node anti-aliased PNG + multi-size ICO generator for GamerZone FF shield-bolt emblem
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([signature, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

function pointInPoly(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1];
    const xj = poly[j][0], yj = poly[j][1];
    const intersect = (yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / ((yj - yi) || 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function inRoundedRect(x, y, w, h, r) {
  if (x < r && y < r) return (x - r) ** 2 + (y - r) ** 2 <= r * r;
  if (x > w - r && y < r) return (x - (w - r)) ** 2 + (y - r) ** 2 <= r * r;
  if (x < r && y > h - r) return (x - r) ** 2 + (y - (h - r)) ** 2 <= r * r;
  if (x > w - r && y > h - r) return (x - (w - r)) ** 2 + (y - (h - r)) ** 2 <= r * r;
  return x >= 0 && x <= w && y >= 0 && y <= h;
}

// Shield outer & inner polygons in normalized 64x64 viewBox
const SHIELD_OUTER = [
  [32, 6],
  [54, 16],
  [54, 34],
  [50, 44],
  [43, 52],
  [32, 58],
  [21, 52],
  [14, 44],
  [10, 34],
  [10, 16]
];
const SHIELD_INNER = [
  [32, 10],
  [50, 18.5],
  [50, 33.5],
  [46.5, 42],
  [40.5, 49],
  [32, 54],
  [23.5, 49],
  [17.5, 42],
  [14, 33.5],
  [14, 18.5]
];
const BOLT = [
  [35.5, 16.5],
  [21, 35.5],
  [31.5, 35.5],
  [28, 49.5],
  [43.5, 29.5],
  [33, 29.5]
];

function samplePixel(nx, ny) {
  // Background subtle crimson radial glow on #060911
  if (!inRoundedRect(nx, ny, 64, 64, 14)) return [0, 0, 0, 0];

  const dx = nx - 32;
  const dy = ny - 32;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const glow = Math.max(0, 1 - dist / 34);
  let r = Math.round(8 + glow * 28);
  let g = Math.round(10 + glow * 4);
  let b = Math.round(18 + glow * 8);

  if (pointInPoly(nx, ny, SHIELD_OUTER)) {
    if (pointInPoly(nx, ny, SHIELD_INNER)) {
      r = Math.round(22 + glow * 16);
      g = 10;
      b = 18;
      if (pointInPoly(nx, ny, BOLT)) {
        // Vertical gradient inside bolt: gold-tipped top -> bright crimson bottom
        const t = Math.max(0, Math.min(1, (ny - 16.5) / 33));
        r = Math.round(255 - t * 16);
        g = Math.round(184 - t * 149);
        b = Math.round(46 + t * 14);
      }
    } else {
      // Shield Crimson metallic border
      r = 239;
      g = 35;
      b = 60;
    }
  }
  return [r, g, b, 255];
}

function renderIconPng(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const ss = 4; // 4x4 supersampling for crisp anti-aliasing
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sr = 0, sg = 0, sb = 0, sa = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const nx = ((x + (sx + 0.5) / ss) / size) * 64;
          const ny = ((y + (sy + 0.5) / ss) / size) * 64;
          const [pr, pg, pb, pa] = samplePixel(nx, ny);
          sr += pr * (pa / 255);
          sg += pg * (pa / 255);
          sb += pb * (pa / 255);
          sa += pa;
        }
      }
      const n = ss * ss;
      const alpha = Math.round(sa / n);
      const idx = (y * size + x) * 4;
      if (alpha > 0) {
        const scale = 255 / alpha;
        rgba[idx] = Math.min(255, Math.round((sr / n) * scale));
        rgba[idx + 1] = Math.min(255, Math.round((sg / n) * scale));
        rgba[idx + 2] = Math.min(255, Math.round((sb / n) * scale));
      }
      rgba[idx + 3] = alpha;
    }
  }
  return encodePng(size, size, rgba);
}

function encodeIco(images) {
  // PNG-embedded ICO format (supported since Windows Vista & all browsers/Googlebot)
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);

  const entries = [];
  let offset = 6 + images.length * 16;
  for (const { size, png } of images) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    entries.push(entry);
    offset += png.length;
  }
  return Buffer.concat([header, ...entries, ...images.map((i) => i.png)]);
}

const rootDir = path.resolve(__dirname, '..');
const assetsDir = path.join(rootDir, 'assets');
fs.mkdirSync(assetsDir, { recursive: true });

const sizes = [16, 32, 48, 96, 180, 192, 512];
const generated = {};
for (const s of sizes) {
  generated[s] = renderIconPng(s);
}

fs.writeFileSync(path.join(assetsDir, 'favicon-16x16.png'), generated[16]);
fs.writeFileSync(path.join(assetsDir, 'favicon-32x32.png'), generated[32]);
fs.writeFileSync(path.join(assetsDir, 'favicon-48x48.png'), generated[48]);
fs.writeFileSync(path.join(assetsDir, 'favicon-96x96.png'), generated[96]);
fs.writeFileSync(path.join(assetsDir, 'apple-touch-icon.png'), generated[180]);
fs.writeFileSync(path.join(assetsDir, 'icon-192.png'), generated[192]);
fs.writeFileSync(path.join(assetsDir, 'icon-512.png'), generated[512]);

const icoBuf = encodeIco([
  { size: 16, png: generated[16] },
  { size: 32, png: generated[32] },
  { size: 48, png: generated[48] }
]);
fs.writeFileSync(path.join(rootDir, 'favicon.ico'), icoBuf);

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs>
    <linearGradient id="boltGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#f5b82e"/>
      <stop offset="100%" stop-color="#ef233c"/>
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="14" fill="#060911"/>
  <path d="M32 6L54 16V34C54 44 47 52 32 58C17 52 10 44 10 34V16L32 6Z" fill="#160a10" stroke="#ef233c" stroke-width="3.2" stroke-linejoin="round"/>
  <path d="M35.5 16.5L21 35.5H31.5L28 49.5L43.5 29.5H33L35.5 16.5Z" fill="url(#boltGrad)"/>
</svg>\n`;
fs.writeFileSync(path.join(rootDir, 'favicon.svg'), svg);

console.log('Generated favicon.ico, favicon.svg, and 7 PNG sizes cleanly!');
