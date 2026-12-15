import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const WWW_DIR = path.join(ROOT_DIR, 'www');
const SYNC_SCRIPT = path.join(ROOT_DIR, 'scripts', 'sync-web.mjs');
const BUILD_TAILWIND_SCRIPT = path.join(ROOT_DIR, 'scripts', 'build-tailwind.mjs');
const SOURCE_HTML = path.join(ROOT_DIR, 'kisisel_muhasebe.html');
const WEB_MOBILE_DIR = path.join(ROOT_DIR, 'web-mobile');
const VENDOR_DIR = path.join(ROOT_DIR, 'vendor');
const PRIMARY_RELEASE_APK_PATH = path.join(ROOT_DIR, 'dist', 'apk', 'Vardenk-android.apk');
const FALLBACK_RELEASE_APK_PATH = path.join(ROOT_DIR, 'dist', 'apk', 'ButcePro-release.apk');

function resolveReleaseApkPath() {
  if (fs.existsSync(PRIMARY_RELEASE_APK_PATH) && fs.statSync(PRIMARY_RELEASE_APK_PATH).isFile()) {
    return PRIMARY_RELEASE_APK_PATH;
  }
  if (fs.existsSync(FALLBACK_RELEASE_APK_PATH) && fs.statSync(FALLBACK_RELEASE_APK_PATH).isFile()) {
    return FALLBACK_RELEASE_APK_PATH;
  }
  return '';
}

const LOCAL_HOST = '127.0.0.1';
const APP_VERSION = '8.0.0';
const LAN_SYNC_TTL_MS = 15 * 60 * 1000;
const LAN_SYNC_MAX_FAILED_ATTEMPTS = 5;
const LAN_SYNC_MAX_BODY_BYTES = 5 * 1024 * 1024;
const PC_SERVER_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' http://127.0.0.1:* http://localhost:* https://api.github.com https://gist.githubusercontent.com https://raw.githubusercontent.com https://api.binance.com https://data-api.binance.vision https://open.er-api.com https://api.frankfurter.app https://api.frankfurter.dev https://api.coingecko.com https://api.gold-api.com https://finans.truncgil.com https://world.openfoodfacts.org https://tr.openfoodfacts.org https://api.microlink.io https://commons.wikimedia.org https://tr.wikipedia.org https://en.wikipedia.org https://cdn.jsdelivr.net",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'"
].join('; ');

function buildHtmlSecurityHeaders(extraHeaders = {}) {
  return {
    'Content-Security-Policy': PC_SERVER_CSP,
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders
  };
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

function parseArgs(argv) {
  let port = Number(process.env.BUTCEPRO_PORT || 4173);
  let noOpen = false;
  let shareApk = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--no-open') {
      noOpen = true;
    } else if (arg === '--share-apk') {
      shareApk = true;
    } else if (arg.startsWith('--port=')) {
      port = Number(arg.slice('--port='.length));
    } else if (arg === '--port' && i + 1 < argv.length) {
      port = Number(argv[i + 1]);
      i += 1;
    }
  }

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid port number: ${port}`);
  }
  return { port, noOpen, shareApk };
}

function getLatestMtimeMs(targetPath) {
  if (!fs.existsSync(targetPath)) return 0;
  const stat = fs.statSync(targetPath);
  if (stat.isFile()) return stat.mtimeMs;
  if (!stat.isDirectory()) return 0;

  let latest = stat.mtimeMs;
  const entries = fs.readdirSync(targetPath, { withFileTypes: true });
  for (const entry of entries) {
    const childMtime = getLatestMtimeMs(path.join(targetPath, entry.name));
    if (childMtime > latest) latest = childMtime;
  }
  return latest;
}

function ensureWwwFresh() {
  const wwwIndex = path.join(WWW_DIR, 'index.html');
  const requiredOutputs = [
    wwwIndex,
    path.join(WWW_DIR, 'privacy.html'),
    path.join(WWW_DIR, 'vendor', 'app-tailwind.css'),
    path.join(WWW_DIR, 'vendor', 'fonts.css'),
    path.join(WWW_DIR, 'vendor', 'fonts', 'plus-jakarta-sans-latin.woff2'),
    path.join(WWW_DIR, 'vendor', 'fonts', 'plus-jakarta-sans-latin-ext.woff2'),
    path.join(WWW_DIR, 'vendor', 'fonts', 'inter-latin.woff2'),
    path.join(WWW_DIR, 'vendor', 'fonts', 'inter-latin-ext.woff2'),
    path.join(WWW_DIR, 'assets', 'hero-vault-3d.webp'),
    path.join(WWW_DIR, 'assets', 'afford-compass-3d.webp'),
    path.join(WWW_DIR, 'assets', 'esnaf-kasa-3d.webp'),
    path.join(WWW_DIR, 'assets', 'portfolio-gems-3d.webp'),
    path.join(WWW_DIR, 'assets', 'sync-orbit-3d.webp'),
    path.join(WWW_DIR, 'favicon.ico'),
    path.join(WWW_DIR, 'icons', 'icon-192.png'),
    path.join(WWW_DIR, 'icons', 'icon-512.png'),
    path.join(WWW_DIR, 'icons', 'butcepro.ico')
  ];

  let needsSync = requiredOutputs.some((filePath) => !fs.existsSync(filePath));
  if (!needsSync) {
    const builtMtime = fs.statSync(wwwIndex).mtimeMs;
    const latestSrcMtime = Math.max(
      getLatestMtimeMs(SOURCE_HTML),
      getLatestMtimeMs(SYNC_SCRIPT),
      getLatestMtimeMs(BUILD_TAILWIND_SCRIPT),
      getLatestMtimeMs(path.join(ROOT_DIR, 'scripts', 'sync-core-modules.mjs')),
      getLatestMtimeMs(path.join(ROOT_DIR, 'src', 'core')),
      getLatestMtimeMs(WEB_MOBILE_DIR),
      getLatestMtimeMs(VENDOR_DIR)
    );
    if (latestSrcMtime > builtMtime) {
      needsSync = true;
    }
  }

  if (needsSync) {
    console.log('[pc-server] Syncing www/ from kisisel_muhasebe.html...');
    execFileSync(process.execPath, [SYNC_SCRIPT], { cwd: ROOT_DIR, stdio: 'inherit' });
  }
}

function isPrivateLanIpv4(ip) {
  const parts = String(ip || '').split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return 0;
  if (parts[0] === 192 && parts[1] === 168) return 3;
  if (parts[0] === 10) return 2;
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return 1;
  return 0;
}

function detectLanIpv4() {
  const ifaces = os.networkInterfaces();
  const virtualPattern = /virtual|vethernet|wsl|hyper-v|vmware|virtualbox|vbox|docker|loopback|tailscale|wireguard|tun|tap|hamachi|zerotier|bluetooth/i;
  const preferredNamePattern = /wi-?fi|wlan|ethernet|en0|eth0/i;
  const candidates = [];

  for (const [name, addrs] of Object.entries(ifaces)) {
    if (!Array.isArray(addrs)) continue;
    for (const addr of addrs) {
      if (!addr || addr.internal) continue;
      if (addr.family !== 'IPv4' && addr.family !== 4) continue;
      if (addr.address.startsWith('169.254.')) continue;
      const rangeScore = isPrivateLanIpv4(addr.address);
      if (rangeScore <= 0) continue;

      const isVirtual = virtualPattern.test(name);
      const isPreferredName = preferredNamePattern.test(name);
      const score = (isVirtual ? 0 : 100) + (isPreferredName ? 20 : 0) + rangeScore;
      candidates.push({ address: addr.address, name, score });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates.length > 0 ? candidates[0].address : LOCAL_HOST;
}

function probePort(port) {
  return new Promise((resolve) => {
    const req = http.get(
      {
        hostname: LOCAL_HOST,
        port,
        path: '/api/health',
        timeout: 800
      },
      (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          body += chunk;
        });
        res.on('end', () => {
          if (res.statusCode !== 200) {
            resolve({ status: 'other', shareApk: false });
            return;
          }
          try {
            const parsed = JSON.parse(body);
            if (parsed && parsed.ok === true && (parsed.app === 'Vardenk' || parsed.app === 'BütçePro')) {
              resolve({ status: 'butcepro', shareApk: Boolean(parsed.shareApk) });
              return;
            }
          } catch (_) {}
          resolve({ status: 'other', shareApk: false });
        });
      }
    );

    req.on('timeout', () => {
      req.destroy();
      resolve({ status: 'other', shareApk: false });
    });
    req.on('error', (err) => {
      if (err && err.code === 'ECONNREFUSED') {
        resolve({ status: 'free', shareApk: false });
      } else {
        resolve({ status: 'other', shareApk: false });
      }
    });
  });
}

function findWindowsBrowserExe() {
  const roots = [
    process.env.LOCALAPPDATA,
    process.env.PROGRAMFILES,
    process.env['PROGRAMFILES(X86)']
  ].filter(Boolean);

  const candidates = [];
  for (const root of roots) {
    candidates.push(path.join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe'));
    candidates.push(path.join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'));
  }

  for (const exe of candidates) {
    if (fs.existsSync(exe)) return exe;
  }
  return null;
}

function openAppWindow(appUrl) {
  try {
    if (process.platform === 'win32') {
      const browserExe = findWindowsBrowserExe();
      if (browserExe) {
        const child = spawn(browserExe, [`--app=${appUrl}`, '--new-window'], {
          detached: true,
          stdio: 'ignore'
        });
        child.unref();
        return;
      }
      const fallback = spawn('cmd.exe', ['/c', 'start', '""', appUrl], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true
      });
      fallback.unref();
      return;
    }

    if (process.platform === 'darwin') {
      const child = spawn('open', [appUrl], { detached: true, stdio: 'ignore' });
      child.unref();
      return;
    }

    const linuxBrowsers = ['microsoft-edge', 'google-chrome', 'chromium', 'chromium-browser'];
    for (const bin of linuxBrowsers) {
      try {
        execFileSync('which', [bin], { stdio: 'ignore' });
        const child = spawn(bin, [`--app=${appUrl}`, '--new-window'], {
          detached: true,
          stdio: 'ignore'
        });
        child.unref();
        return;
      } catch (_) {}
    }

    const fallback = spawn('xdg-open', [appUrl], { detached: true, stdio: 'ignore' });
    fallback.unref();
  } catch (err) {
    console.warn(`[pc-server] Could not launch browser automatically: ${err.message}`);
  }
}

function resolveStaticPath(reqPathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(reqPathname);
  } catch (_) {
    return null;
  }

  const normalized = decoded === '/' ? '/index.html' : decoded;
  const candidate = path.resolve(WWW_DIR, `.${normalized}`);
  const rel = path.relative(WWW_DIR, candidate);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    return null;
  }
  return candidate;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatBytesTr(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(2)} MB (${bytes.toLocaleString('tr-TR')} bayt)`;
}

function buildInstallPhoneHtml(lanIp, port, shareApk) {
  const resolvedApkPath = resolveReleaseApkPath();
  const apkExists = Boolean(resolvedApkPath);
  const apkSize = apkExists ? fs.statSync(resolvedApkPath).size : 0;
  const apkDisplayName = apkExists ? path.basename(resolvedApkPath) : 'Vardenk-android.apk';
  const downloadUrl = `http://${lanIp}:${port}/download/Vardenk-android.apk`;
  const safeUrl = escapeHtml(downloadUrl);
  const safeApkName = escapeHtml(apkDisplayName);
  const safeJsonUrl = JSON.stringify(downloadUrl);
  const lanWarning = !shareApk
    ? 'Sunucu şu an yalnızca localhost (127.0.0.1) modunda çalışıyor. Telefondan erişmek için "npm run pc:install-phone" ile başlatın.'
    : (lanIp === LOCAL_HOST
      ? 'Aktif Wi-Fi / LAN IPv4 adresi algılanamadı. Bilgisayarınızın telefonla aynı Wi-Fi ağına bağlı olduğundan emin olun.'
      : '');

  return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="theme-color" content="#0B0F17" />
  <link rel="icon" href="/favicon.ico" />
  <title>Vardenk — Telefona Kablosuz APK Kurulumu</title>
  <style>
    :root {
      color-scheme: dark;
      --bg: #0B0F17;
      --surface: #131A26;
      --elevated: #1A2232;
      --border: #263145;
      --text: #F3F5FA;
      --muted: #9BA7BE;
      --accent: #10B981;
      --accent-2: #059669;
      --warn-bg: rgba(245, 158, 11, 0.14);
      --warn-border: rgba(245, 158, 11, 0.45);
      --warn-text: #FCD34D;
      --ok-bg: rgba(16, 185, 129, 0.14);
      --ok-border: rgba(16, 185, 129, 0.45);
      --ok-text: #6EE7B7;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px 16px 40px;
      background: var(--bg);
      color: var(--text);
      font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      line-height: 1.55;
    }
    .wrap { max-width: 720px; margin: 0 auto; display: grid; gap: 18px; }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 22px 24px;
    }
    .head { display: flex; align-items: center; gap: 14px; margin-bottom: 10px; }
    .logo {
      width: 42px; height: 42px; border-radius: 12px;
      background: #111827; border: 1px solid rgba(52, 211, 153, 0.24);
      display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
    }
    h1 { margin: 0; font-size: 1.25rem; line-height: 1.3; }
    h2 { margin: 0 0 12px; font-size: 1rem; }
    p, li { color: var(--muted); font-size: 0.92rem; }
    .grid { display: grid; gap: 20px; grid-template-columns: 1fr; align-items: center; }
    @media (min-width: 620px) { .grid { grid-template-columns: 230px 1fr; } }
    .qr-box {
      background: #FFFFFF;
      padding: 14px;
      border-radius: 14px;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 220px;
      height: 220px;
      margin: 0 auto;
    }
    .qr-box svg { width: 100%; height: 100%; display: block; }
    .url-box {
      background: var(--elevated);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 10px 12px;
      font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
      font-size: 0.84rem;
      color: var(--text);
      word-break: break-all;
      margin: 8px 0 12px;
    }
    .actions { display: flex; flex-wrap: wrap; gap: 10px; }
    .btn {
      appearance: none;
      border: 1px solid var(--border);
      background: var(--elevated);
      color: var(--text);
      border-radius: 10px;
      padding: 9px 14px;
      font-size: 0.86rem;
      font-weight: 600;
      cursor: pointer;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .btn-primary {
      background: linear-gradient(135deg, var(--accent), var(--accent-2));
      border-color: transparent;
      color: #FFFFFF;
    }
    .banner {
      border-radius: 12px;
      padding: 12px 14px;
      font-size: 0.88rem;
      margin-top: 10px;
    }
    .banner-warn { background: var(--warn-bg); border: 1px solid var(--warn-border); color: var(--warn-text); }
    .banner-ok { background: var(--ok-bg); border: 1px solid var(--ok-border); color: var(--ok-text); }
    ol { margin: 0; padding-left: 20px; display: grid; gap: 8px; }
    strong { color: var(--text); }
    .status { font-size: 0.82rem; color: var(--ok-text); min-height: 1.2em; margin-top: 8px; }
  </style>
</head>
<body>
  <main class="wrap">
    <section class="card">
      <div class="head">
        <span class="logo" aria-hidden="true">
          <svg width="26" height="26" viewBox="0 0 192 192" fill="none">
            <path d="M 32,48 L 66,48 L 87.9,102.0 L 60.1,109.0 Z" fill="#10B981" />
            <path d="M 126,48 L 160,38 L 138.4,89.4 L 105.9,97.5 Z" fill="#34D399" />
            <path d="M 64.7,118.8 L 92.0,112.0 L 96,122 L 101.0,109.8 L 133.2,101.7 L 112,152 L 80,152 Z" fill="#10B981" />
          </svg>
        </span>
        <div>
          <h1>Telefona Kablosuz Vardenk APK Kurulumu</h1>
          <div style="font-size:0.84rem;color:var(--muted);">Sürüm ${APP_VERSION} — Yerel Wi-Fi Aktarımı (USB Kablosuz)</div>
        </div>
      </div>

      ${apkExists
        ? `<div class="banner banner-ok">APK paketi hazır: <strong>${safeApkName}</strong> — Boyut: <strong>${escapeHtml(formatBytesTr(apkSize))}</strong></div>`
        : `<div class="banner banner-warn"><strong>Uyarı:</strong> <code>dist/apk/Vardenk-android.apk</code> henüz bulunamadı. İndirme öncesinde terminalde <code>npm run android:apk:release</code> çalıştırın.</div>`
      }
      ${lanWarning ? `<div class="banner banner-warn">${escapeHtml(lanWarning)}</div>` : ''}
    </section>

    <section class="card">
      <div class="grid">
        <div class="qr-box" id="qrTarget" aria-label="APK İndirme QR Kodu"></div>
        <div>
          <h2>Doğrudan İndirme Bağlantısı</h2>
          <p style="margin:0;">Telefonunuzun kamerası ile soldaki QR kodu okutun veya tarayıcıda aşağıdaki adresi açın:</p>
          <div class="url-box" id="apkUrlText">${safeUrl}</div>
          <div class="actions">
            <button type="button" class="btn btn-primary" id="copyApkUrlBtn">Adresi Kopyala</button>
            <a class="btn" href="/download/Vardenk-android.apk">APK Dosyasını İndir</a>
            <a class="btn" href="/">Uygulamayı Aç</a>
          </div>
          <div class="status" id="copyStatus"></div>
        </div>
      </div>
    </section>

    <section class="card">
      <h2>3 Adımda Android Telefona Kurulum</h2>
      <ol>
        <li><strong>Aynı Wi-Fi Ağı:</strong> Bilgisayarınız ve Android telefonunuz aynı yerel Wi-Fi ağına bağlı olsun.</li>
        <li><strong>QR Kodu Okutun:</strong> Telefon kamerasıyla QR kodu tarayıp çıkan bağlantıyı açarak <strong>${safeApkName}</strong> dosyasını indirin.</li>
        <li><strong>Kurulumu Onaylayın:</strong> İnen APK dosyasına dokunun, Android isterse bu tarayıcı için "Bilinmeyen kaynaklardan uygulama yükleme" iznini onaylayıp kurulumu tamamlayın.</li>
      </ol>
    </section>
  </main>

  <script src="/vendor/qrcode.js"></script>
  <script>
    (function () {
      var targetUrl = ${safeJsonUrl};
      var qrTarget = document.getElementById('qrTarget');
      if (qrTarget && typeof window.qrcode === 'function') {
        try {
          var qr = window.qrcode(0, 'M');
          qr.addData(targetUrl, 'Byte');
          qr.make();
          qrTarget.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2 });
        } catch (err) {
          qrTarget.textContent = 'QR olusturulamadi';
        }
      }
      var copyBtn = document.getElementById('copyApkUrlBtn');
      var statusEl = document.getElementById('copyStatus');
      if (copyBtn) {
        copyBtn.addEventListener('click', function () {
          if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            navigator.clipboard.writeText(targetUrl).then(function () {
              if (statusEl) statusEl.textContent = 'Indirme adresi panoya kopyalandi.';
            }).catch(function () {
              if (statusEl) statusEl.textContent = 'Adres kutusundan manuel kopyalayabilirsiniz.';
            });
          } else if (statusEl) {
            statusEl.textContent = 'Adres kutusundan manuel kopyalayabilirsiniz.';
          }
        });
      }
    })();
  </script>
</body>
</html>`;
}

const LAN_SYNC_CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Vardenk-Pin, X-Vardenk-Token',
  'Access-Control-Max-Age': '300'
};

function normalizeRemoteIp(rawIp) {
  let ip = String(rawIp || '').trim().toLowerCase();
  if (ip.startsWith('::ffff:')) {
    ip = ip.slice('::ffff:'.length);
  }
  const zoneIdx = ip.indexOf('%');
  if (zoneIdx !== -1) {
    ip = ip.slice(0, zoneIdx);
  }
  return ip;
}

function isLoopbackIp(rawIp) {
  const ip = normalizeRemoteIp(rawIp);
  if (!ip) return false;
  if (ip === '127.0.0.1' || ip === '::1') return true;
  if (ip.startsWith('127.')) {
    const parts = ip.split('.').map(Number);
    return parts.length === 4 && parts.every((n) => Number.isInteger(n) && n >= 0 && n <= 255);
  }
  return false;
}

function isLanOrLoopbackIp(rawIp) {
  const ip = normalizeRemoteIp(rawIp);
  if (!ip) return false;
  return isLoopbackIp(ip) || isPrivateLanIpv4(ip) > 0;
}

function hashLanSecret(secret, saltBuf) {
  return crypto.createHash('sha256').update(saltBuf).update(String(secret || ''), 'utf8').digest();
}

function timingSafeMatchSecret(candidate, saltBuf, expectedHashBuf) {
  if (typeof candidate !== 'string' || !candidate.trim() || !saltBuf || !expectedHashBuf) {
    return false;
  }
  const actual = hashLanSecret(candidate.trim(), saltBuf);
  if (actual.length !== expectedHashBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actual, expectedHashBuf);
}

function readJsonBody(req, maxBytes = LAN_SYNC_MAX_BODY_BYTES) {
  return new Promise((resolve) => {
    const contentLength = Number(req.headers && req.headers['content-length']);
    if (Number.isFinite(contentLength) && contentLength > maxBytes) {
      resolve({ ok: false, status: 413, error: 'payload_too_large' });
      req.resume();
      return;
    }

    const chunks = [];
    let totalBytes = 0;
    let settled = false;

    req.on('data', (chunk) => {
      if (settled) return;
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        settled = true;
        resolve({ ok: false, status: 413, error: 'payload_too_large' });
        req.resume();
        return;
      }
      chunks.push(chunk);
    });

    req.on('error', () => {
      if (settled) return;
      settled = true;
      resolve({ ok: false, status: 400, error: 'read_error' });
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      if (totalBytes === 0) {
        resolve({ ok: true, data: {} });
        return;
      }
      try {
        const text = Buffer.concat(chunks, totalBytes).toString('utf8').trim();
        const parsed = text ? JSON.parse(text) : {};
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          resolve({ ok: false, status: 400, error: 'invalid_json_object' });
          return;
        }
        resolve({ ok: true, data: parsed });
      } catch (_) {
        resolve({ ok: false, status: 400, error: 'invalid_json' });
      }
    });
  });
}

function createLanSyncController({ getLanUrl, ttlMs = LAN_SYNC_TTL_MS, maxFailedAttempts = LAN_SYNC_MAX_FAILED_ATTEMPTS } = {}) {
  const session = {
    salt: null,
    pinHash: null,
    tokenHash: null,
    expiresAt: 0,
    failedAttempts: 0,
    locked: false,
    payload: null,
    updatedAt: 0
  };

  function reset() {
    session.salt = null;
    session.pinHash = null;
    session.tokenHash = null;
    session.expiresAt = 0;
    session.failedAttempts = 0;
    session.locked = false;
    session.payload = null;
    session.updatedAt = 0;
  }

  function purgeIfExpired(now = Date.now()) {
    if (session.expiresAt > 0 && now >= session.expiresAt) {
      reset();
    }
  }

  function isActive(now = Date.now()) {
    purgeIfExpired(now);
    return Boolean(session.pinHash && session.expiresAt > now);
  }

  function resolveLanUrl() {
    try {
      return typeof getLanUrl === 'function' ? String(getLanUrl() || '') : '';
    } catch (_) {
      return '';
    }
  }

  function getStatus(now = Date.now()) {
    const active = isActive(now);
    return {
      ok: true,
      active,
      expiresAt: active ? session.expiresAt : 0,
      lanUrl: resolveLanUrl(),
      failedAttempts: session.failedAttempts,
      locked: session.locked,
      hasPayload: active && session.payload !== null,
      updatedAt: active ? session.updatedAt : 0
    };
  }

  function startSession(body = {}, now = Date.now()) {
    const pin = String(crypto.randomInt(100000, 1000000));
    const sessionToken = crypto.randomBytes(24).toString('base64url');
    const salt = crypto.randomBytes(16);

    session.salt = salt;
    session.pinHash = hashLanSecret(pin, salt);
    session.tokenHash = hashLanSecret(sessionToken, salt);
    session.expiresAt = now + ttlMs;
    session.failedAttempts = 0;
    session.locked = false;

    const initialPayload = body && typeof body === 'object'
      ? (body.encryptedEnvelope !== undefined
          ? body.encryptedEnvelope
          : (body.state !== undefined ? body.state : body.payload))
      : undefined;

    if (initialPayload !== undefined && initialPayload !== null) {
      const ts = Number(
        (body && body.updatedAt) ||
        (initialPayload && typeof initialPayload === 'object' ? (initialPayload._updatedAt || initialPayload.updatedAt) : 0) ||
        0
      );
      session.payload = initialPayload;
      session.updatedAt = Number.isFinite(ts) && ts > 0 ? ts : now;
    } else {
      session.payload = null;
      session.updatedAt = 0;
    }

    return {
      ok: true,
      pin,
      sessionToken,
      expiresAt: session.expiresAt,
      lanUrl: resolveLanUrl()
    };
  }

  function exchange(body = {}, headers = {}, now = Date.now()) {
    if (!isActive(now)) {
      return {
        status: 404,
        body: { ok: false, error: 'session_inactive' }
      };
    }

    if (session.locked || session.failedAttempts >= maxFailedAttempts) {
      session.locked = true;
      return {
        status: 429,
        body: {
          ok: false,
          error: 'too_many_attempts',
          failedAttempts: session.failedAttempts
        }
      };
    }

    const authHeader = typeof headers.authorization === 'string' ? headers.authorization.trim() : '';
    const bearerToken = /^Bearer\s+(.+)$/i.test(authHeader) ? authHeader.replace(/^Bearer\s+/i, '').trim() : '';
    const candidatePin = typeof body.pin === 'string'
      ? body.pin
      : (typeof body.pin === 'number' ? String(body.pin) : (typeof headers['x-vardenk-pin'] === 'string' ? headers['x-vardenk-pin'] : ''));
    const candidateToken = typeof body.sessionToken === 'string'
      ? body.sessionToken
      : (typeof headers['x-vardenk-token'] === 'string' ? headers['x-vardenk-token'] : bearerToken);

    const pinMatched = timingSafeMatchSecret(candidatePin, session.salt, session.pinHash);
    const tokenMatched = timingSafeMatchSecret(candidateToken, session.salt, session.tokenHash);
    if (!pinMatched && !tokenMatched) {
      session.failedAttempts += 1;
      if (session.failedAttempts >= maxFailedAttempts) {
        session.locked = true;
        return {
          status: 429,
          body: {
            ok: false,
            error: 'too_many_attempts',
            failedAttempts: session.failedAttempts
          }
        };
      }
      return {
        status: 401,
        body: {
          ok: false,
          error: 'invalid_pin',
          failedAttempts: session.failedAttempts,
          remainingAttempts: maxFailedAttempts - session.failedAttempts
        }
      };
    }

    session.failedAttempts = 0;

    const incomingPayload = body && typeof body === 'object'
      ? (body.encryptedEnvelope !== undefined
          ? body.encryptedEnvelope
          : (body.state !== undefined ? body.state : body.payload))
      : undefined;

    if (incomingPayload !== undefined && incomingPayload !== null) {
      const incomingTs = Number(
        (body && body.updatedAt) ||
        (incomingPayload && typeof incomingPayload === 'object' ? (incomingPayload._updatedAt || incomingPayload.updatedAt) : 0) ||
        0
      );
      if (session.payload === null || !Number.isFinite(incomingTs) || incomingTs <= 0 || incomingTs >= session.updatedAt) {
        session.payload = incomingPayload;
        session.updatedAt = Number.isFinite(incomingTs) && incomingTs > 0 ? incomingTs : now;
      }
    }

    return {
      status: 200,
      body: {
        ok: true,
        payload: session.payload,
        updatedAt: session.updatedAt,
        expiresAt: session.expiresAt
      }
    };
  }

  return {
    getStatus,
    startSession,
    exchange,
    reset
  };
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Length': Buffer.byteLength(body, 'utf8'),
    ...extraHeaders
  });
  res.end(body);
}

function createPcServer({ port = 0, shareApk = false } = {}) {
  const lanIp = shareApk ? detectLanIpv4() : LOCAL_HOST;
  let boundPort = port;
  const getActivePort = () => {
    const addr = server.address();
    if (addr && typeof addr === 'object' && Number.isInteger(addr.port) && addr.port > 0) {
      boundPort = addr.port;
    }
    return boundPort;
  };
  const getLanUrl = () => {
    const hostIp = shareApk ? lanIp : detectLanIpv4();
    return `http://${hostIp}:${getActivePort()}`;
  };
  const lanSync = createLanSyncController({ getLanUrl });

  const server = http.createServer(async (req, res) => {
    const method = req.method || 'GET';
    const localAppUrl = `http://${LOCAL_HOST}:${getActivePort()}/`;

    let parsedUrl;
    try {
      parsedUrl = new URL(req.url || '/', localAppUrl);
    } catch (_) {
      res.writeHead(400, {
        'Content-Type': 'text/plain; charset=utf-8',
        'X-Content-Type-Options': 'nosniff'
      });
      res.end('Bad Request');
      return;
    }

    const pathname = parsedUrl.pathname;

    if (pathname.startsWith('/api/lan-sync/')) {
      if (method === 'OPTIONS') {
        res.writeHead(204, {
          ...LAN_SYNC_CORS_HEADERS,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff'
        });
        res.end();
        return;
      }

      const remoteIp = req.socket ? req.socket.remoteAddress : '';

      if (pathname === '/api/lan-sync/status') {
        if (method !== 'GET') {
          sendJson(res, 405, { ok: false, error: 'method_not_allowed' }, LAN_SYNC_CORS_HEADERS);
          return;
        }
        if (!isLanOrLoopbackIp(remoteIp)) {
          sendJson(res, 403, { ok: false, error: 'lan_only' }, LAN_SYNC_CORS_HEADERS);
          return;
        }
        sendJson(res, 200, lanSync.getStatus(), LAN_SYNC_CORS_HEADERS);
        return;
      }

      if (pathname === '/api/lan-sync/start') {
        if (method !== 'POST') {
          sendJson(res, 405, { ok: false, error: 'method_not_allowed' }, LAN_SYNC_CORS_HEADERS);
          return;
        }
        if (!isLoopbackIp(remoteIp)) {
          sendJson(res, 403, { ok: false, error: 'loopback_only' }, LAN_SYNC_CORS_HEADERS);
          return;
        }
        const parsedBody = await readJsonBody(req);
        if (!parsedBody.ok) {
          sendJson(res, parsedBody.status, { ok: false, error: parsedBody.error }, LAN_SYNC_CORS_HEADERS);
          return;
        }
        const started = lanSync.startSession(parsedBody.data);
        sendJson(res, 200, started, LAN_SYNC_CORS_HEADERS);
        return;
      }

      if (pathname === '/api/lan-sync/exchange') {
        if (method !== 'POST') {
          sendJson(res, 405, { ok: false, error: 'method_not_allowed' }, LAN_SYNC_CORS_HEADERS);
          return;
        }
        if (!isLanOrLoopbackIp(remoteIp)) {
          sendJson(res, 403, { ok: false, error: 'lan_only' }, LAN_SYNC_CORS_HEADERS);
          return;
        }
        const parsedBody = await readJsonBody(req);
        if (!parsedBody.ok) {
          sendJson(res, parsedBody.status, { ok: false, error: parsedBody.error }, LAN_SYNC_CORS_HEADERS);
          return;
        }
        const exchanged = lanSync.exchange(parsedBody.data, req.headers || {});
        sendJson(res, exchanged.status, exchanged.body, LAN_SYNC_CORS_HEADERS);
        return;
      }

      sendJson(res, 404, { ok: false, error: 'not_found' }, LAN_SYNC_CORS_HEADERS);
      return;
    }

    if (method !== 'GET' && method !== 'HEAD') {
      res.writeHead(405, {
        'Content-Type': 'text/plain; charset=utf-8',
        'X-Content-Type-Options': 'nosniff'
      });
      res.end('Method Not Allowed');
      return;
    }

    if (pathname === '/api/health') {
      sendJson(res, 200, {
        ok: true,
        app: 'Vardenk',
        version: APP_VERSION,
        mode: 'pc-local',
        shareApk: Boolean(shareApk),
        lanSync: true
      });
      return;
    }

    if (pathname === '/install-phone') {
      const htmlBody = buildInstallPhoneHtml(lanIp, getActivePort(), shareApk);
      res.writeHead(200, buildHtmlSecurityHeaders({
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Length': Buffer.byteLength(htmlBody, 'utf8')
      }));
      if (method === 'HEAD') {
        res.end();
        return;
      }
      res.end(htmlBody);
      return;
    }

    if (
      pathname === '/download/Vardenk-android.apk' ||
      pathname === '/download/ButcePro-release.apk'
    ) {
      const apkPath = resolveReleaseApkPath();
      if (!apkPath) {
        sendJson(res, 404, {
          ok: false,
          error: 'Vardenk-android.apk bulunamadi. Once npm run android:apk:release calistirin.'
        });
        return;
      }

      const apkStat = fs.statSync(apkPath);
      const downloadName = path.basename(apkPath);
      res.writeHead(200, {
        'Content-Type': 'application/vnd.android.package-archive',
        'Content-Disposition': `attachment; filename="${downloadName}"`,
        'Content-Length': apkStat.size,
        'Accept-Ranges': 'none',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      });
      if (method === 'HEAD') {
        res.end();
        return;
      }
      const stream = fs.createReadStream(apkPath);
      stream.on('error', () => {
        if (!res.headersSent) {
          res.writeHead(500, {
            'Content-Type': 'text/plain; charset=utf-8',
            'X-Content-Type-Options': 'nosniff'
          });
        }
        res.end();
      });
      stream.pipe(res);
      return;
    }

    let filePath = resolveStaticPath(parsedUrl.pathname);
    let fileStat = null;
    if (filePath) {
      try {
        let st = fs.statSync(filePath);
        if (st.isDirectory()) {
          filePath = path.join(filePath, 'index.html');
          st = fs.statSync(filePath);
        }
        if (st.isFile()) {
          fileStat = st;
        }
      } catch (_) {
        fileStat = null;
      }
    }
    if (!filePath || !fileStat) {
      res.writeHead(404, {
        'Content-Type': 'text/plain; charset=utf-8',
        'X-Content-Type-Options': 'nosniff'
      });
      res.end('Not Found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const isHtmlOrSw = ext === '.html' || path.basename(filePath) === 'sw.js';

    const baseHeaders = {
      'Content-Type': contentType,
      'Content-Length': fileStat.size,
      'Cache-Control': isHtmlOrSw ? 'no-cache' : 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff'
    };
    res.writeHead(200, ext === '.html' ? buildHtmlSecurityHeaders(baseHeaders) : baseHeaders);

    if (method === 'HEAD') {
      res.end();
      return;
    }

    const stream = fs.createReadStream(filePath);
    stream.on('error', () => {
      if (!res.headersSent) {
        res.writeHead(500, {
          'Content-Type': 'text/plain; charset=utf-8',
          'X-Content-Type-Options': 'nosniff'
        });
      }
      res.end();
    });
    stream.pipe(res);
  });

  server.on('close', () => {
    lanSync.reset();
  });

  return { server, lanSync, lanIp };
}

function startServer(port, noOpen, shareApk) {
  const bindHost = shareApk ? '0.0.0.0' : LOCAL_HOST;
  const localAppUrl = `http://${LOCAL_HOST}:${port}/`;
  const openTargetUrl = shareApk ? `http://${LOCAL_HOST}:${port}/install-phone` : localAppUrl;
  const { server, lanSync, lanIp } = createPcServer({ port, shareApk });

  server.on('error', async (err) => {
    if (err && err.code === 'EADDRINUSE') {
      const probe = await probePort(port);
      if (probe.status === 'butcepro' && (!shareApk || probe.shareApk)) {
        console.log(`[pc-server] Vardenk is already running on ${openTargetUrl}`);
        if (!noOpen) openAppWindow(openTargetUrl);
        process.exit(0);
      }
      console.error(`[pc-server] Port ${port} is already in use by another process. Try --port=${port + 1}`);
      process.exit(1);
    }
    throw err;
  });

  server.listen(port, bindHost, () => {
    if (shareApk) {
      console.log(`[pc-server] Vardenk v${APP_VERSION} Wi-Fi APK installer active: http://${lanIp}:${port}/install-phone (local: ${openTargetUrl})`);
    } else {
      console.log(`[pc-server] Vardenk v${APP_VERSION} running locally at ${localAppUrl}`);
    }
    if (!noOpen) {
      openAppWindow(openTargetUrl);
    }
  });

  const shutdown = () => {
    lanSync.reset();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  return server;
}

async function main() {
  const { port: initialPort, noOpen, shareApk } = parseArgs(process.argv.slice(2));
  ensureWwwFresh();

  let targetPort = initialPort;
  const maxAttempts = shareApk ? 20 : 1;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const probe = await probePort(targetPort);
    if (probe.status === 'free') {
      break;
    }
    if (probe.status === 'butcepro') {
      if (!shareApk || probe.shareApk) {
        const reuseUrl = shareApk
          ? `http://${LOCAL_HOST}:${targetPort}/install-phone`
          : `http://${LOCAL_HOST}:${targetPort}/`;
        console.log(`[pc-server] Reusing running Vardenk instance at ${reuseUrl}`);
        if (!noOpen) {
          openAppWindow(reuseUrl);
        }
        process.exit(0);
      }
      // Running instance is localhost-only while --share-apk was requested: try next port
      targetPort += 1;
      continue;
    }
    if (!shareApk) {
      break;
    }
    targetPort += 1;
  }

  startServer(targetPort, noOpen, shareApk);
}

export {
  APP_VERSION,
  parseArgs,
  isPrivateLanIpv4,
  isLoopbackIp,
  isLanOrLoopbackIp,
  createLanSyncController,
  createPcServer,
  startServer
};

const isDirectRun = Boolean(process.argv[1]) && path.resolve(process.argv[1]) === __filename;
if (isDirectRun) {
  main().catch((err) => {
    console.error(`[pc-server] Fatal error: ${err.message}`);
    process.exit(1);
  });
}
