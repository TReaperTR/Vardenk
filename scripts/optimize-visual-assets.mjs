import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT_DIR, 'web-mobile', 'assets');

const MAX_SINGLE_BYTES = 65 * 1024;
const MAX_TOTAL_BYTES = 240 * 1024;

export const VISUAL_ASSET_SPECS = [
  {
    src: path.join(ROOT_DIR, 'asset-sources', 'hero-vault-3d.jpg'),
    outName: 'hero-vault-3d.webp',
    width: 384,
    height: 384
  },
  {
    src: path.join(ROOT_DIR, 'asset-sources', 'afford-compass-3d.jpg'),
    outName: 'afford-compass-3d.webp',
    width: 320,
    height: 320
  },
  {
    src: path.join(ROOT_DIR, 'asset-sources', 'esnaf-kasa-3d.jpg'),
    outName: 'esnaf-kasa-3d.webp',
    width: 320,
    height: 320
  },
  {
    src: path.join(ROOT_DIR, 'asset-sources', 'portfolio-gems-3d.jpg'),
    outName: 'portfolio-gems-3d.webp',
    width: 320,
    height: 320
  },
  {
    src: path.join(ROOT_DIR, 'asset-sources', 'sync-orbit-3d.jpg'),
    outName: 'sync-orbit-3d.webp',
    width: 320,
    height: 320
  }
];

export function isValidWebpBuffer(buf) {
  return Buffer.isBuffer(buf)
    && buf.length >= 16
    && buf.subarray(0, 4).toString('ascii') === 'RIFF'
    && buf.subarray(8, 12).toString('ascii') === 'WEBP';
}

function buildWorkerScript() {
  return `'use strict';
const fs = require('fs');
const { app, BrowserWindow } = require('electron');

const cfgPath = process.env.VARDENK_OPT_CFG;
const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    show: false,
    width: 512,
    height: 512,
    webPreferences: {
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  try {
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent('<!doctype html><html><body></body></html>'));

    for (const item of cfg.tasks) {
      const jpgBase64 = fs.readFileSync(item.src).toString('base64');
      const dataUrl = 'data:image/jpeg;base64,' + jpgBase64;
      const result = await win.webContents.executeJavaScript(\`
        (async function () {
          const img = new Image();
          img.decoding = 'sync';
          await new Promise((resolve, reject) => {
            img.onload = resolve;
            img.onerror = () => reject(new Error('Image load failed'));
            img.src = \${JSON.stringify(dataUrl)};
          });
          const w = \${Number(item.width)};
          const h = \${Number(item.height)};
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
          const sw = w / scale;
          const sh = h / scale;
          const sx = Math.max(0, (img.naturalWidth - sw) / 2);
          const sy = Math.max(0, (img.naturalHeight - sh) / 2);
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
          const qualities = [0.88, 0.84, 0.80, 0.75];
          let chosen = '';
          let usedQ = 0.88;
          for (const q of qualities) {
            const out = canvas.toDataURL('image/webp', q);
            const approxBytes = Math.floor((out.split(',')[1] || '').length * 3 / 4);
            chosen = out;
            usedQ = q;
            if (approxBytes < \${Number(cfg.maxSingleBytes)}) break;
          }
          return { dataUrl: chosen, quality: usedQ, srcWidth: img.naturalWidth, srcHeight: img.naturalHeight };
        })()
      \`);

      const b64 = String(result.dataUrl || '').split(',')[1] || '';
      const buf = Buffer.from(b64, 'base64');
      fs.writeFileSync(item.dest, buf);
      console.log('[optimize-visual-assets] ' + item.outName + ' <- ' + result.srcWidth + 'x' + result.srcHeight + ' -> ' + item.width + 'x' + item.height + ' (q=' + result.quality + ', ' + buf.length + ' B)');
    }
    app.exit(0);
  } catch (err) {
    console.error('[optimize-visual-assets] FAIL:', err && err.stack ? err.stack : err);
    app.exit(1);
  }
});
`;
}

export function resolveAssetSourcePath(spec) {
  const customDir = String(process.env.VARDENK_ASSET_SRC_DIR || '').trim();
  if (customDir) {
    const baseName = path.basename(spec.src);
    const byOrigName = path.join(customDir, baseName);
    if (fs.existsSync(byOrigName)) return byOrigName;
    const byOutStem = path.join(customDir, spec.outName.replace(/\.webp$/i, '.jpg'));
    if (fs.existsSync(byOutStem)) return byOutStem;
    return byOrigName;
  }
  return spec.src;
}

export function verifyVisualAssets(specs = VISUAL_ASSET_SPECS) {
  let totalBytes = 0;
  const summary = [];
  for (const spec of specs) {
    const dest = path.join(OUT_DIR, spec.outName);
    if (!fs.existsSync(dest)) {
      throw new Error(`Expected WebP output missing: ${dest}`);
    }
    const buf = fs.readFileSync(dest);
    if (!isValidWebpBuffer(buf)) {
      throw new Error(`Invalid RIFF/WEBP signature in ${dest}`);
    }
    if (buf.length >= MAX_SINGLE_BYTES) {
      throw new Error(`${spec.outName} exceeds single-file limit (${buf.length} >= ${MAX_SINGLE_BYTES})`);
    }
    totalBytes += buf.length;
    summary.push({ name: spec.outName, bytes: buf.length, kb: Number((buf.length / 1024).toFixed(2)) });
  }

  if (totalBytes >= MAX_TOTAL_BYTES) {
    throw new Error(`Total WebP assets size exceeds limit (${totalBytes} >= ${MAX_TOTAL_BYTES})`);
  }

  console.log(`[optimize-visual-assets] Verified ${summary.length} RIFF/WEBP assets (${totalBytes} B = ${(totalBytes / 1024).toFixed(2)} KB < 240 KB).`);
  return { ok: true, totalBytes, summary };
}

export function optimizeVisualAssets(specs = VISUAL_ASSET_SPECS, options = {}) {
  if (options && options.verifyOnly) {
    return verifyVisualAssets(specs);
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const resolvedTasks = specs.map((spec) => {
    const resolvedSrc = resolveAssetSourcePath(spec);
    if (!fs.existsSync(resolvedSrc)) {
      throw new Error(`Missing source 3D image: ${resolvedSrc} (set VARDENK_ASSET_SRC_DIR or run with --verify-only)`);
    }
    return {
      src: resolvedSrc,
      outName: spec.outName,
      dest: path.join(OUT_DIR, spec.outName),
      width: spec.width,
      height: spec.height
    };
  });

  const electronExe = require('electron');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vardenk-img-opt-'));
  try {
    const cfgPath = path.join(tmpDir, 'tasks.json');
    const pkgPath = path.join(tmpDir, 'package.json');
    const workerPath = path.join(tmpDir, 'worker.cjs');

    fs.writeFileSync(cfgPath, JSON.stringify({ tasks: resolvedTasks, maxSingleBytes: MAX_SINGLE_BYTES }), 'utf8');
    fs.writeFileSync(pkgPath, JSON.stringify({ name: 'vardenk-img-opt', private: true, main: 'worker.cjs' }), 'utf8');
    fs.writeFileSync(workerPath, buildWorkerScript(), 'utf8');

    const childEnv = { ...process.env, VARDENK_OPT_CFG: cfgPath };
    delete childEnv.ELECTRON_RUN_AS_NODE;

    const res = spawnSync(electronExe, [tmpDir], {
      cwd: ROOT_DIR,
      env: childEnv,
      encoding: 'utf8',
      timeout: 60000
    });

    if (res.stdout) process.stdout.write(res.stdout);
    if (res.stderr) process.stderr.write(res.stderr);
    if (res.status !== 0) {
      throw new Error(`Electron image optimizer exited with code ${res.status}`);
    }

    return verifyVisualAssets(specs);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

const isEntrypoint = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isEntrypoint) {
  const verifyOnly = process.argv.includes('--verify-only');
  optimizeVisualAssets(VISUAL_ASSET_SPECS, { verifyOnly });
}
