import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const ICONS_DIR = path.join(ROOT_DIR, 'web-mobile', 'icons');
const ANDROID_RES_DIR = path.join(ROOT_DIR, 'android', 'app', 'src', 'main', 'res');

const VARDENK_POLYGONS = [
  // Sol üst kol
  [
    [32, 48],
    [66, 48],
    [87.9, 102.0],
    [60.1, 109.0]
  ],
  // Sağ üst yükselen kol
  [
    [126, 48],
    [160, 38],
    [138.4, 89.4],
    [105.9, 97.5]
  ],
  // Alt V tabanı ve iç çentik
  [
    [64.7, 118.8],
    [92.0, 112.0],
    [96, 122],
    [101.0, 109.8],
    [133.2, 101.7],
    [112, 152],
    [80, 152]
  ]
];

// Sol-alt (#10B981) -> Sağ-üst (#34D399) diyagonal gradyan
const GRAD_X1 = 32;
const GRAD_Y1 = 152;
const GRAD_DX = 160 - 32;
const GRAD_DY = 38 - 152;
const GRAD_LEN_SQ = GRAD_DX * GRAD_DX + GRAD_DY * GRAD_DY;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePngRgba(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter None
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

// Signed distance to axis-aligned rounded box
function sdRoundRect(px, py, x, y, w, h, r) {
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;
  const hx = w * 0.5 - r;
  const hy = h * 0.5 - r;
  const dx = Math.abs(px - cx) - hx;
  const dy = Math.abs(py - cy) - hy;
  const ox = Math.max(dx, 0);
  const oy = Math.max(dy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(dx, dy), 0) - r;
}

function pointInPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersects = (yi > y) !== (yj > y) &&
      x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function isInsideVardenkMark(gx, gy) {
  if (gx < 31 || gx > 161 || gy < 37 || gy > 153) {
    return false;
  }
  for (let i = 0; i < VARDENK_POLYGONS.length; i += 1) {
    if (pointInPolygon(gx, gy, VARDENK_POLYGONS[i])) {
      return true;
    }
  }
  return false;
}

/**
 * Render Vardenk 3-piece emerald V mark with 4x4 supersampling:
 * - 'rounded' (false): #111827 squircle (rx=44*scale), 100% scale
 * - 'maskable' (true): full-bleed #0B0F17 square, 72% safe-zone mark
 * - 'circle': #111827 circle, 82% scale mark
 * - 'foreground': transparent canvas, 68% Android adaptive safe-zone mark
 */
function renderVardenkIcon(size, modeOrMaskable = false) {
  const mode = modeOrMaskable === true
    ? 'maskable'
    : (modeOrMaskable === false ? 'rounded' : String(modeOrMaskable));

  const rgba = Buffer.alloc(size * size * 4);
  const scale = size / 192;
  const contentFactor = mode === 'maskable'
    ? 0.72
    : mode === 'circle'
      ? 0.82
      : mode === 'foreground'
        ? 0.68
        : 1.0;

  const contentScale = scale * contentFactor;
  const contentOffset = size * (1 - contentFactor) * 0.5;
  const bgRadius = 44 * scale;
  const half = size * 0.5;

  const bgR = mode === 'maskable' ? 11 : 17;
  const bgG = mode === 'maskable' ? 15 : 24;
  const bgB = mode === 'maskable' ? 23 : 39;

  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let sumA = 0;

      for (let sySub = 0; sySub < 4; sySub += 1) {
        const sy = py + (sySub + 0.5) * 0.25;
        const gy = (sy - contentOffset) / contentScale;

        for (let sxSub = 0; sxSub < 4; sxSub += 1) {
          const sx = px + (sxSub + 0.5) * 0.25;

          let hasBg = false;
          if (mode === 'maskable') {
            hasBg = true;
          } else if (mode === 'circle') {
            hasBg = Math.hypot(sx - half, sy - half) <= half;
          } else if (mode === 'rounded') {
            hasBg = sdRoundRect(sx, sy, 0, 0, size, size, bgRadius) <= 0;
          }

          const gx = (sx - contentOffset) / contentScale;
          if (isInsideVardenkMark(gx, gy)) {
            const rawT = ((gx - GRAD_X1) * GRAD_DX + (gy - GRAD_Y1) * GRAD_DY) / GRAD_LEN_SQ;
            const t = rawT < 0 ? 0 : (rawT > 1 ? 1 : rawT);
            sumR += 16 + 36 * t;
            sumG += 185 + 26 * t;
            sumB += 129 + 24 * t;
            sumA += 1;
          } else if (hasBg) {
            sumR += bgR;
            sumG += bgG;
            sumB += bgB;
            sumA += 1;
          }
        }
      }

      if (sumA > 0) {
        const idx = (py * size + px) * 4;
        rgba[idx] = Math.round(sumR / sumA);
        rgba[idx + 1] = Math.round(sumG / sumA);
        rgba[idx + 2] = Math.round(sumB / sumA);
        rgba[idx + 3] = Math.round((sumA / 16) * 255);
      }
    }
  }

  return encodePngRgba(size, size, rgba);
}

function encodeIcoFromPngs(frames) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(frames.length, 4);

  const dirEntries = [];
  let offset = 6 + frames.length * 16;

  for (const frame of frames) {
    const entry = Buffer.alloc(16);
    entry[0] = frame.size >= 256 ? 0 : frame.size;
    entry[1] = frame.size >= 256 ? 0 : frame.size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(frame.png.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += frame.png.length;
  }

  return Buffer.concat([header, ...dirEntries, ...frames.map((f) => f.png)]);
}

function generateAndroidMipmapIcons() {
  const densities = [
    { dir: 'mipmap-mdpi', legacy: 48, fg: 108 },
    { dir: 'mipmap-hdpi', legacy: 72, fg: 162 },
    { dir: 'mipmap-xhdpi', legacy: 96, fg: 216 },
    { dir: 'mipmap-xxhdpi', legacy: 144, fg: 324 },
    { dir: 'mipmap-xxxhdpi', legacy: 192, fg: 432 }
  ];

  let count = 0;
  for (const d of densities) {
    const outDir = path.join(ANDROID_RES_DIR, d.dir);
    fs.mkdirSync(outDir, { recursive: true });

    const files = [
      { name: 'ic_launcher.png', buf: renderVardenkIcon(d.legacy, 'rounded'), dim: d.legacy },
      { name: 'ic_launcher_round.png', buf: renderVardenkIcon(d.legacy, 'circle'), dim: d.legacy },
      { name: 'ic_launcher_foreground.png', buf: renderVardenkIcon(d.fg, 'foreground'), dim: d.fg }
    ];

    for (const f of files) {
      fs.writeFileSync(path.join(outDir, f.name), f.buf);
      count += 1;
    }
    console.log(`[generate-icons] Wrote ${d.dir}/ic_launcher*.png (legacy=${d.legacy}px, fg=${d.fg}px)`);
  }
  return count;
}

function main() {
  fs.mkdirSync(ICONS_DIR, { recursive: true });
  const specs = [
    { file: 'icon-192.png', size: 192, mode: 'rounded' },
    { file: 'icon-512.png', size: 512, mode: 'rounded' },
    { file: 'icon-maskable-512.png', size: 512, mode: 'maskable' }
  ];
  for (const spec of specs) {
    const outPath = path.join(ICONS_DIR, spec.file);
    const png = renderVardenkIcon(spec.size, spec.mode);
    fs.writeFileSync(outPath, png);
    console.log(`[generate-icons] Wrote ${spec.file} (${spec.size}x${spec.size}, ${png.length} bytes)`);
  }

  const icoFrames = [
    { size: 16, png: renderVardenkIcon(16, 'rounded') },
    { size: 32, png: renderVardenkIcon(32, 'rounded') },
    { size: 48, png: renderVardenkIcon(48, 'rounded') },
    { size: 256, png: renderVardenkIcon(256, 'rounded') }
  ];
  const icoPath = path.join(ICONS_DIR, 'butcepro.ico');
  const icoBuf = encodeIcoFromPngs(icoFrames);
  fs.writeFileSync(icoPath, icoBuf);
  console.log(`[generate-icons] Wrote butcepro.ico (16x16, 32x32, 48x48, 256x256, ${icoBuf.length} bytes)`);

  const androidCount = generateAndroidMipmapIcons();
  console.log(`[generate-icons] Generated ${androidCount} Android mipmap PNG icons.`);
}

main();
