import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const publicDir = path.resolve(process.cwd(), 'public');
fs.mkdirSync(publicDir, { recursive: true });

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

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function createDeloshaPng(size, safeMarginRatio = 0.08) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const cx = size / 2;
  const cy = size / 2;
  const outerR = size * (0.5 - safeMarginRatio);

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4;
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);

      // Warm cream background (#FAF3E8)
      let r = 250;
      let g = 243;
      let b = 232;
      const a = 255;

      // Subtle caramel-gold circular emblem
      if (dist <= outerR && dist >= outerR * 0.88) {
        r = 200;
        g = 131;
        b = 61;
      } else if (dist < outerR * 0.88) {
        // Warm ivory inner badge (#FFFDF9)
        r = 255;
        g = 253;
        b = 249;

        // Stylized chocolate heart + cake silhouette in center
        const nx = dx / (outerR * 0.55);
        const ny = (dy + outerR * 0.05) / (outerR * 0.55);
        const heartVal = Math.pow(nx * nx + ny * ny - 0.55, 3) - nx * nx * (-ny) * (-ny) * (-ny) * 1.4;
        const inCakeBase = Math.abs(nx) < 0.55 && ny > 0.12 && ny < 0.62;
        const inCakeTop = Math.abs(nx) < 0.45 && ny > -0.25 && ny <= 0.12;
        if (heartVal < 0 && ny < -0.1) {
          r = 200;
          g = 131;
          b = 61;
        } else if (inCakeBase || inCakeTop) {
          r = 66;
          g = 32;
          b = 14;
          if (ny > 0.05 && ny < 0.16) {
            r = 212;
            g = 161;
            b = 83;
          }
        }
      }

      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 6 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

fs.writeFileSync(path.join(publicDir, 'pwa-192x192.png'), createDeloshaPng(192, 0.08));
fs.writeFileSync(path.join(publicDir, 'pwa-512x512.png'), createDeloshaPng(512, 0.08));
fs.writeFileSync(path.join(publicDir, 'pwa-maskable-512x512.png'), createDeloshaPng(512, 0.16));
fs.writeFileSync(path.join(publicDir, 'apple-touch-icon.png'), createDeloshaPng(180, 0.08));
console.log('Generated DELOSHA PWA PNG icons successfully.');
