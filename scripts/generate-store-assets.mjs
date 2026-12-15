import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DEFAULT_OUT_DIR = path.join(ROOT_DIR, 'build', 'appx');

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// Taslak 1 "Zumrut Denge" 3-piece emerald V mark polygons in 192x192 coordinate space
const VARDENK_POLYGONS = [
  [
    [32, 48],
    [66, 48],
    [87.9, 102.0],
    [60.1, 109.0]
  ],
  [
    [126, 48],
    [160, 38],
    [138.4, 89.4],
    [105.9, 97.5]
  ],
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

// Diagonal gradient #10B981 -> #34D399
const GRAD_X1 = 32;
const GRAD_Y1 = 152;
const GRAD_DX = 160 - 32;
const GRAD_DY = 38 - 152;
const GRAD_LEN_SQ = GRAD_DX * GRAD_DX + GRAD_DY * GRAD_DY;

export const STORE_ASSET_SPECS = [
  { file: 'StoreLogo.png', width: 50, height: 50, markScale: 0.78, yShiftRatio: 0 },
  { file: 'Square44x44Logo.png', width: 44, height: 44, markScale: 0.80, yShiftRatio: 0 },
  { file: 'Square150x150Logo.png', width: 150, height: 150, markScale: 0.62, yShiftRatio: -0.05 },
  { file: 'Wide310x150Logo.png', width: 310, height: 150, markScale: 0.64, yShiftRatio: -0.04 }
];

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
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePngRgba(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 8-bit channel depth
  ihdr[9] = 6; // RGBA color type
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // PNG filter: None
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    PNG_SIGNATURE,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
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

export function renderStoreTilePng(width, height, options = {}) {
  const markScale = Number(options.markScale || 0.72);
  const yShiftRatio = Number(options.yShiftRatio || 0);
  const rgba = Buffer.alloc(width * height * 4);

  // Matte #0B0F17 Zumrut Denge background canvas
  const bgR = 11;
  const bgG = 15;
  const bgB = 23;

  const baseDim = Math.min(width, height);
  const markSize = baseDim * markScale;
  const contentScale = markSize / 192;
  const offsetX = (width - markSize) * 0.5;
  const offsetY = (height - markSize) * 0.5 + height * yShiftRatio;

  for (let py = 0; py < height; py += 1) {
    for (let px = 0; px < width; px += 1) {
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;

      for (let sySub = 0; sySub < 4; sySub += 1) {
        const sy = py + (sySub + 0.5) * 0.25;
        const gy = (sy - offsetY) / contentScale;

        for (let sxSub = 0; sxSub < 4; sxSub += 1) {
          const sx = px + (sxSub + 0.5) * 0.25;
          const gx = (sx - offsetX) / contentScale;

          if (isInsideVardenkMark(gx, gy)) {
            const rawT = ((gx - GRAD_X1) * GRAD_DX + (gy - GRAD_Y1) * GRAD_DY) / GRAD_LEN_SQ;
            const t = rawT < 0 ? 0 : (rawT > 1 ? 1 : rawT);
            sumR += 16 + 36 * t;
            sumG += 185 + 26 * t;
            sumB += 129 + 24 * t;
          } else {
            sumR += bgR;
            sumG += bgG;
            sumB += bgB;
          }
        }
      }

      const idx = (py * width + px) * 4;
      rgba[idx] = Math.round(sumR / 16);
      rgba[idx + 1] = Math.round(sumG / 16);
      rgba[idx + 2] = Math.round(sumB / 16);
      rgba[idx + 3] = 255;
    }
  }

  return encodePngRgba(width, height, rgba);
}

export function verifyStoreAssetPng(filePath, expectedWidth, expectedHeight) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`[generate-store-assets] Missing PNG output: ${filePath}`);
  }
  const buf = fs.readFileSync(filePath);
  if (buf.length < 24 || !buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error(`[generate-store-assets] Invalid PNG signature in ${filePath}`);
  }
  const actualW = buf.readUInt32BE(16);
  const actualH = buf.readUInt32BE(20);
  if (actualW !== expectedWidth || actualH !== expectedHeight) {
    throw new Error(
      `[generate-store-assets] PNG dimensions mismatch for ${path.basename(filePath)} (expected ${expectedWidth}x${expectedHeight}, got ${actualW}x${actualH})`
    );
  }
  return { file: path.basename(filePath), width: actualW, height: actualH, bytes: buf.length };
}

export function generateStoreAssets(options = {}) {
  const outDir = options.outDir ? path.resolve(options.outDir) : DEFAULT_OUT_DIR;
  fs.mkdirSync(outDir, { recursive: true });
  const results = [];

  for (const spec of STORE_ASSET_SPECS) {
    const outPath = path.join(outDir, spec.file);
    const png = renderStoreTilePng(spec.width, spec.height, {
      markScale: spec.markScale,
      yShiftRatio: spec.yShiftRatio
    });
    fs.writeFileSync(outPath, png);
    const verified = verifyStoreAssetPng(outPath, spec.width, spec.height);
    results.push({ ...verified, path: outPath });
    console.log(
      `[generate-store-assets] Wrote ${path.relative(ROOT_DIR, outPath)} (${verified.width}x${verified.height}, ${verified.bytes} B, PNG=OK)`
    );
  }

  return results;
}

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isEntrypoint) {
  generateStoreAssets();
}
