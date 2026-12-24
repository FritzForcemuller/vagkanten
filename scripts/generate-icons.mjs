import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, '..', 'public', 'icons');
fs.mkdirSync(outDir, { recursive: true });

// ---------- Enkel PNG-encodare (RGBA, 8 bit) ----------
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bitdjup
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, y * stride + stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

class Canvas {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.data = Buffer.alloc(width * height * 4, 0);
  }
  fillRect(x, y, w, h, [r, g, b, a = 255]) {
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(this.width, Math.round(x + w));
    const y1 = Math.min(this.height, Math.round(y + h));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        const i = (py * this.width + px) * 4;
        this.data[i] = r;
        this.data[i + 1] = g;
        this.data[i + 2] = b;
        this.data[i + 3] = a;
      }
    }
  }
  fillAll(color) {
    this.fillRect(0, 0, this.width, this.height, color);
  }
}

// ---------- Pixelmotiv (32 × 32 rutor) ----------
const C = {
  bg: [0xc0, 0xc0, 0xc0],
  navy: [0x00, 0x00, 0x80],
  white: [0xff, 0xff, 0xff],
  black: [0x00, 0x00, 0x00],
  gray: [0x80, 0x80, 0x80],
  yellow: [0xff, 0xcc, 0x00]
};

const QUESTION = [
  '.###.',
  '#...#',
  '....#',
  '...#.',
  '..#..',
  '.....',
  '..#..'
];

function drawIcon(ctx, size, { padding = 0 } = {}) {
  const scale = (size - padding * 2) / 32;
  const R = (x, y, w, h, color) => ctx.fillRect(padding + x * scale, padding + y * scale, w * scale, h * scale, color);
  // Bakgrund (alltid full yta, även för maskable)
  if (padding === 0) ctx.fillAll(C.bg);

  // Hård skugga (pixelstil)
  R(4, 4, 25, 26, C.gray);
  // Fönsterram
  R(2, 2, 26, 26, C.black);
  // Ljus övre/vensterkant
  R(3, 3, 24, 25, C.white);
  R(26, 8, 1, 20, C.gray); // höger kant
  R(3, 27, 24, 1, C.gray); // undre kant
  // Titelrad
  R(3, 3, 24, 5, C.navy);
  // Små fönsterrutor (dekor)
  R(21, 4, 1, 1, C.white);
  R(23, 4, 1, 1, C.white);
  R(25, 4, 1, 1, C.white);
  // Frågetecken (5 × 7, skalat 2 → 10 × 14 rutor)
  const qx = 11;
  const qy = 11;
  for (let row = 0; row < QUESTION.length; row++) {
    for (let col = 0; col < QUESTION[row].length; col++) {
      if (QUESTION[row][col] === '#') R(qx + col * 2, qy + row * 2, 2, 2, C.navy);
    }
  }
  // Liten gul accent (stämpel)
  R(5, 25, 3, 1, C.yellow);
}

function writeIcon(filename, size, options = {}) {
  const ctx = new Canvas(size, size);
  if (options.padding) ctx.fillAll(C.bg);
  drawIcon(ctx, size, options);
  fs.writeFileSync(path.join(outDir, filename), encodePng(size, size, ctx.data));
  console.log(`Skrev ${filename} (${size}×${size})`);
}

writeIcon('icon-180.png', 180);
writeIcon('icon-192.png', 192);
writeIcon('icon-512.png', 512);
writeIcon('icon-maskable-512.png', 512, { padding: 56 });

// ---------- SVG-ikon (favicon och PWA-ikon) ----------
const qSvgRects = (() => {
  const rects = [];
  const qx = 11;
  const qy = 11;
  for (let row = 0; row < QUESTION.length; row++) {
    for (let col = 0; col < QUESTION[row].length; col++) {
      if (QUESTION[row][col] === '#') rects.push(`<rect x="${qx + col * 2}" y="${qy + row * 2}" width="2" height="2"/>`);
    }
  }
  return rects.join('');
})();

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" shape-rendering="crispEdges">
  <rect width="32" height="32" fill="#c0c0c0"/>
  <rect x="4" y="4" width="25" height="26" fill="#808080"/>
  <rect x="2" y="2" width="26" height="26" fill="#000000"/>
  <rect x="3" y="3" width="24" height="25" fill="#ffffff"/>
  <rect x="26" y="8" width="1" height="20" fill="#808080"/>
  <rect x="3" y="27" width="24" height="1" fill="#808080"/>
  <rect x="3" y="3" width="24" height="5" fill="#000080"/>
  <rect x="21" y="4" width="1" height="1" fill="#ffffff"/>
  <rect x="23" y="4" width="1" height="1" fill="#ffffff"/>
  <rect x="25" y="4" width="1" height="1" fill="#ffffff"/>
  <g fill="#000080">${qSvgRects}</g>
  <rect x="5" y="25" width="3" height="1" fill="#ffcc00"/>
</svg>
`;
fs.writeFileSync(path.join(outDir, 'icon.svg'), svg);
fs.writeFileSync(path.resolve(__dirname, '..', 'public', 'favicon.svg'), svg);
console.log('Skrev icon.svg och favicon.svg');
