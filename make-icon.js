const fs = require('fs');
const zlib = require('zlib');

const W = 512, H = 512;
const c1 = [0x6c, 0x4c, 0xf1];
const c2 = [0xff, 0x6f, 0xb5];

const segs = [
  [[0.30, 0.24], [0.50, 0.50]],
  [[0.70, 0.24], [0.50, 0.50]],
  [[0.50, 0.50], [0.50, 0.83]],
  [[0.33, 0.58], [0.67, 0.58]],
  [[0.33, 0.69], [0.67, 0.69]],
];

function distSeg(px, py, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const den = dx * dx + dy * dy || 1;
  let t = ((px - a[0]) * dx + (py - a[1]) * dy) / den;
  t = Math.max(0, Math.min(1, t));
  const ex = a[0] + t * dx - px, ey = a[1] + t * dy - py;
  return Math.sqrt(ex * ex + ey * ey);
}

const th = 0.032;
const raw = Buffer.alloc((W * 3 + 1) * H);
let o = 0;
for (let y = 0; y < H; y++) {
  raw[o++] = 0;
  for (let x = 0; x < W; x++) {
    const u = x / (W - 1), v = y / (H - 1);
    const t = Math.max(0, Math.min(1, (u + v) / 2));
    let r = c1[0] + (c2[0] - c1[0]) * t;
    let g = c1[1] + (c2[1] - c1[1]) * t;
    let b = c1[2] + (c2[2] - c1[2]) * t;
    let d = 9;
    for (const s of segs) {
      const dd = distSeg(u, v, s[0], s[1]);
      if (dd < d) d = dd;
    }
    const a = Math.max(0, Math.min(1, (th - d) / (th * 0.3)));
    if (a > 0) {
      r += (255 - r) * a; g += (255 - g) * a; b += (255 - b) * a;
    }
    raw[o++] = Math.round(r); raw[o++] = Math.round(g); raw[o++] = Math.round(b);
  }
}

let TBL = null;
function crc32(buf) {
  if (!TBL) {
    TBL = [];
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      TBL[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (const byte of buf) c = TBL[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; ihdr[9] = 2;

const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);

fs.mkdirSync('site', { recursive: true });
fs.writeFileSync('site/icon.png', png);
console.log('icon bytes', png.length);
