'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile, spawn } = require('node:child_process');
const {
  app,
  BrowserWindow,
  Menu,
  Tray,
  dialog,
  ipcMain,
  nativeImage,
  nativeTheme,
  protocol,
  safeStorage,
  screen,
  session,
  shell
} = require('electron');
const updater = require('./updater.cjs');
const vault = require('./vault.cjs');
const sqliteDb = require('./sqlite-db.cjs');

let sqliteEngine = null;

function getPcVaultDir() {
  return vault.resolveVaultDir(app.getPath('documents'));
}

function getSqliteEngine() {
  if (!sqliteEngine) {
    const dbPath = IS_UI_AUDIT ? ':memory:' : path.join(app.getPath('userData'), 'vardenk_ledger.db');
    sqliteEngine = sqliteDb.openSqliteEngine(dbPath);
  }
  return sqliteEngine;
}

const IS_SMOKE_TEST = process.argv.includes('--smoke-test');
const IS_UI_AUDIT = process.argv.includes('--ui-audit');
const IS_NON_INTERACTIVE = IS_SMOKE_TEST || IS_UI_AUDIT;
let uiAuditUserDataDir = '';
if (IS_NON_INTERACTIVE) {
  try {
    uiAuditUserDataDir = fs.mkdtempSync(path.join(os.tmpdir(), IS_UI_AUDIT ? 'vardenk-ui-audit-' : 'vardenk-smoke-'));
    app.setPath('userData', uiAuditUserDataDir);
  } catch (_) {
    uiAuditUserDataDir = '';
  }
  app.commandLine.appendSwitch('disable-gpu-shader-disk-cache');
}
function cleanupUiAuditUserDataDir() {
  if (!uiAuditUserDataDir) return;
  const dir = uiAuditUserDataDir;
  uiAuditUserDataDir = '';
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch (_) {}
}
const IS_START_HIDDEN = process.argv.includes('--hidden') || process.argv.includes('--minimized');
const UI_AUDIT_MAIN_TABS = [
  'dashboard',
  'transactions',
  'calendar',
  'installments',
  'investments',
  'sheets',
  'merchants',
  'planning',
  'categories',
  'wishlist',
  'advisor',
  'settings'
];
const UI_AUDIT_SETTINGS_TABS = ['general', 'sync', 'updates', 'data'];
const APP_TITLE = 'Vardenk';
const APP_URL = 'app://butcepro/index.html';
const APP_CSP = [
  "default-src 'self' app:",
  "script-src 'self' 'unsafe-inline' app:",
  "style-src 'self' 'unsafe-inline' app:",
  "img-src 'self' app: data: blob: https:",
  "font-src 'self' app: data:",
  "connect-src 'self' app: http://127.0.0.1:* https://api.github.com https://gist.githubusercontent.com https://raw.githubusercontent.com https://api.binance.com https://data-api.binance.vision https://open.er-api.com https://api.frankfurter.app https://api.frankfurter.dev https://api.coingecko.com https://api.gold-api.com https://finans.truncgil.com https://world.openfoodfacts.org https://tr.openfoodfacts.org https://api.microlink.io https://commons.wikimedia.org https://tr.wikipedia.org https://en.wikipedia.org https://cdn.jsdelivr.net",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'"
].join('; ');
const ROOT_DIR = path.resolve(__dirname, '..');
const WWW_DIR = path.join(ROOT_DIR, 'www');
const ICONS_DIR = path.join(ROOT_DIR, 'web-mobile', 'icons');
const WINDOW_STATE_FILE = path.join(app.getPath('userData'), 'window-state.json');
const DESKTOP_SETTINGS_FILE = path.join(app.getPath('userData'), 'desktop-settings.json');
const SIX_HOURS_MS = 6 * 60 * 60 * 1000;

const PALETTE_BG = {
  ivory: '#F6F8FA',
  obsidian: '#090B10',
  sapphire: '#0A101E',
  emerald: '#091310',
  amethyst: '#0E0B18',
  crimson: '#120B0D'
};

function resolveThemeBgColor(isLight, rawColor, palette) {
  const cleaned = typeof rawColor === 'string' ? rawColor.trim() : '';
  if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) {
    return cleaned;
  }
  const palKey = typeof palette === 'string' ? palette.trim().toLowerCase() : '';
  if (palKey && Object.prototype.hasOwnProperty.call(PALETTE_BG, palKey)) {
    return PALETTE_BG[palKey];
  }
  return isLight ? '#F6F8FA' : '#090B10';
}

const DEFAULT_DESKTOP_SETTINGS = {
  autoStart: false,
  startHidden: true,
  closeToTray: true,
  autoCheckUpdates: true,
  releaseRepo: updater.DEFAULT_RELEASE_REPO,
  feedUrl: '',
  lastUpdateCheckAt: 0,
  lastThemeIsLight: false,
  lastThemeColor: '',
  lastThemePalette: ''
};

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
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8'
};

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true
    }
  }
]);

let mainWindow = null;
let tray = null;
let isQuitting = false;
let saveBoundsTimer = null;
let desktopSettings = { ...DEFAULT_DESKTOP_SETTINGS };
let cachedSigningInfo = null;
const verifiedDownloadedUpdates = new Map();

function getSecureStoreFilePath() {
  return path.join(app.getPath('userData'), 'vardenk-secrets.enc.json');
}

function normalizeSecretKey(arg) {
  const raw = arg && typeof arg === 'object' ? arg.key : arg;
  const clean = String(raw || '').trim();
  if (!clean || clean.length > 128 || !/^[A-Za-z0-9._:-]+$/.test(clean)) {
    return '';
  }
  return clean;
}

function readSecureStoreRecord() {
  const storePath = getSecureStoreFilePath();
  if (!fs.existsSync(storePath)) {
    return { v: 1, entries: {} };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(storePath, 'utf8'));
    if (parsed && typeof parsed === 'object' && parsed.entries && typeof parsed.entries === 'object') {
      return { v: 1, entries: { ...parsed.entries } };
    }
  } catch (_) {}
  return { v: 1, entries: {} };
}

function atomicWriteJsonFileSync(targetPath, data) {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const rand = crypto.randomBytes(4).toString('hex');
  const tmpPath = `${targetPath}.tmp.${process.pid}.${rand}`;
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmpPath, targetPath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch (_) {}
    throw err;
  }
}

function writeSecureStoreRecord(record) {
  const storePath = getSecureStoreFilePath();
  atomicWriteJsonFileSync(storePath, { v: 1, entries: record.entries || {} });
}

function resolveIconPath(preferIco) {
  const candidates = preferIco
    ? [
        path.join(ICONS_DIR, 'butcepro.ico'),
        path.join(ICONS_DIR, 'butcepro.png'),
        path.join(ICONS_DIR, 'icon-192.png')
      ]
    : [
        path.join(ICONS_DIR, 'butcepro.png'),
        path.join(ICONS_DIR, 'icon-192.png'),
        path.join(ICONS_DIR, 'butcepro.ico')
      ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return '';
}

function loadDesktopSettings() {
  try {
    if (fs.existsSync(DESKTOP_SETTINGS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DESKTOP_SETTINGS_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        desktopSettings = {
          autoStart: Boolean(parsed.autoStart),
          startHidden: parsed.startHidden !== undefined ? Boolean(parsed.startHidden) : true,
          closeToTray: parsed.closeToTray !== undefined ? Boolean(parsed.closeToTray) : true,
          autoCheckUpdates: parsed.autoCheckUpdates !== undefined ? Boolean(parsed.autoCheckUpdates) : true,
          releaseRepo: typeof parsed.releaseRepo === 'string' && parsed.releaseRepo.trim()
            ? parsed.releaseRepo.trim()
            : updater.DEFAULT_RELEASE_REPO,
          feedUrl: typeof parsed.feedUrl === 'string' ? parsed.feedUrl.trim() : '',
          lastUpdateCheckAt: Number(parsed.lastUpdateCheckAt) || 0,
          lastThemeIsLight: Boolean(parsed.lastThemeIsLight),
          lastThemeColor: typeof parsed.lastThemeColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(parsed.lastThemeColor.trim())
            ? parsed.lastThemeColor.trim()
            : '',
          lastThemePalette: typeof parsed.lastThemePalette === 'string' && Object.prototype.hasOwnProperty.call(PALETTE_BG, parsed.lastThemePalette.trim().toLowerCase())
            ? parsed.lastThemePalette.trim().toLowerCase()
            : ''
        };
        return;
      }
    }
  } catch (_) {}
  desktopSettings = { ...DEFAULT_DESKTOP_SETTINGS };
}

function saveDesktopSettings() {
  if (IS_NON_INTERACTIVE) return;
  try {
    atomicWriteJsonFileSync(DESKTOP_SETTINGS_FILE, desktopSettings);
  } catch (_) {}
}

function getLoginArgs(startHidden) {
  return app.isPackaged
    ? (startHidden ? ['--hidden'] : [])
    : [app.getAppPath(), ...(startHidden ? ['--hidden'] : [])];
}

function applyAutoStartSetting(openAtLogin, startHidden) {
  if (IS_NON_INTERACTIVE) return;
  if (process.platform !== 'win32' && process.platform !== 'darwin') return;
  try {
    app.setLoginItemSettings({
      openAtLogin: Boolean(openAtLogin),
      path: process.execPath,
      args: getLoginArgs(Boolean(startHidden))
    });
  } catch (_) {}
}

function getDesktopSettingsPayload() {
  const supported = process.platform === 'win32' || process.platform === 'darwin';
  let effectiveAutoStart = Boolean(desktopSettings.autoStart);
  if (supported && !IS_NON_INTERACTIVE) {
    try {
      const osInfo = app.getLoginItemSettings({
        path: process.execPath,
        args: getLoginArgs(Boolean(desktopSettings.startHidden))
      });
      if (osInfo && typeof osInfo.openAtLogin === 'boolean') {
        effectiveAutoStart = Boolean(osInfo.openAtLogin);
      }
    } catch (_) {}
  }

  return {
    ok: true,
    supported,
    isPackaged: Boolean(app.isPackaged),
    version: app.getVersion(),
    autoStart: effectiveAutoStart,
    startHidden: Boolean(desktopSettings.startHidden),
    closeToTray: Boolean(desktopSettings.closeToTray),
    autoCheckUpdates: Boolean(desktopSettings.autoCheckUpdates),
    releaseRepo: String(desktopSettings.releaseRepo || updater.DEFAULT_RELEASE_REPO),
    feedUrl: String(desktopSettings.feedUrl || ''),
    lastUpdateCheckAt: Number(desktopSettings.lastUpdateCheckAt || 0)
  };
}

function updateDesktopSettings(patch = {}) {
  const prevAutoStart = desktopSettings.autoStart;
  const prevStartHidden = desktopSettings.startHidden;

  if (Object.prototype.hasOwnProperty.call(patch, 'autoStart')) {
    desktopSettings.autoStart = Boolean(patch.autoStart);
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'startHidden')) {
    desktopSettings.startHidden = Boolean(patch.startHidden);
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'closeToTray')) {
    desktopSettings.closeToTray = Boolean(patch.closeToTray);
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'autoCheckUpdates')) {
    desktopSettings.autoCheckUpdates = Boolean(patch.autoCheckUpdates);
  }
  if (typeof patch.releaseRepo === 'string' && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(patch.releaseRepo.trim())) {
    desktopSettings.releaseRepo = patch.releaseRepo.trim();
  }
  if (typeof patch.feedUrl === 'string') {
    const cleanFeed = patch.feedUrl.trim();
    if (!cleanFeed) {
      desktopSettings.feedUrl = '';
    } else {
      try {
        const u = new URL(cleanFeed);
        if (u.protocol === 'https:') {
          desktopSettings.feedUrl = u.toString();
        }
      } catch (_) {}
    }
  }

  saveDesktopSettings();

  if (
    Object.prototype.hasOwnProperty.call(patch, 'autoStart') ||
    (desktopSettings.autoStart && (prevAutoStart !== desktopSettings.autoStart || prevStartHidden !== desktopSettings.startHidden))
  ) {
    applyAutoStartSetting(desktopSettings.autoStart, desktopSettings.startHidden);
  }

  refreshTrayMenu();
  const payload = getDesktopSettingsPayload();
  if (mainWindow && !mainWindow.isDestroyed()) {
    try {
      mainWindow.webContents.send('butcepro:desktop-settings-changed', payload);
    } catch (_) {}
  }
  return payload;
}

function clampBoundsToDisplays(raw) {
  const defaultWidth = 1280;
  const defaultHeight = 820;
  const minWidth = 380;
  const minHeight = 540;

  let width = Number(raw && raw.width) || defaultWidth;
  let height = Number(raw && raw.height) || defaultHeight;
  width = Math.max(minWidth, Math.min(width, 3840));
  height = Math.max(minHeight, Math.min(height, 2160));

  const hasPosition = Number.isFinite(raw && raw.x) && Number.isFinite(raw && raw.y);
  let x = hasPosition ? Math.round(raw.x) : undefined;
  let y = hasPosition ? Math.round(raw.y) : undefined;

  const displays = screen.getAllDisplays();
  if (displays.length > 0) {
    const targetDisplay = hasPosition
      ? screen.getDisplayMatching({ x, y, width, height })
      : screen.getPrimaryDisplay();
    const wa = targetDisplay.workArea;

    width = Math.min(width, wa.width);
    height = Math.min(height, wa.height);

    if (hasPosition) {
      x = Math.max(wa.x, Math.min(x, wa.x + wa.width - width));
      y = Math.max(wa.y, Math.min(y, wa.y + wa.height - height));
    }
  }

  return {
    x,
    y,
    width,
    height,
    isMaximized: Boolean(raw && raw.isMaximized)
  };
}

function loadWindowState() {
  try {
    if (fs.existsSync(WINDOW_STATE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(WINDOW_STATE_FILE, 'utf8'));
      return clampBoundsToDisplays(parsed);
    }
  } catch (_) {}
  return clampBoundsToDisplays(null);
}

function saveWindowStateNow() {
  if (!mainWindow || mainWindow.isDestroyed() || IS_NON_INTERACTIVE) return;
  try {
    const isMaximized = mainWindow.isMaximized();
    const bounds = isMaximized && typeof mainWindow.getNormalBounds === 'function'
      ? mainWindow.getNormalBounds()
      : mainWindow.getBounds();
    const data = {
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      isMaximized
    };
    atomicWriteJsonFileSync(WINDOW_STATE_FILE, data);
  } catch (_) {}
}

function scheduleSaveWindowState() {
  if (saveBoundsTimer) clearTimeout(saveBoundsTimer);
  saveBoundsTimer = setTimeout(() => {
    saveBoundsTimer = null;
    saveWindowStateNow();
  }, 250);
}

function showAndFocusMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  if (!mainWindow.isVisible()) {
    mainWindow.show();
  }
  mainWindow.focus();
}

function sendDesktopAction(action, revealWindow) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (revealWindow) {
    showAndFocusMainWindow();
  }
  mainWindow.webContents.send('butcepro:desktop-action', action);
}

async function savePdfReportFromWindow(win) {
  if (!win || win.isDestroyed()) {
    return { ok: false, error: 'Pencere hazir degil' };
  }
  try {
    const parentWin = win.isVisible() ? win : undefined;
    const result = await dialog.showSaveDialog(parentWin, {
      title: 'Vardenk Finansal Raporunu Kaydet',
      defaultPath: 'Vardenk-Rapor.pdf',
      filters: [{ name: 'PDF Belgesi', extensions: ['pdf'] }]
    });
    if (result.canceled || !result.filePath) {
      return { ok: false, canceled: true };
    }
    const pdfBuffer = await win.webContents.printToPDF({
      printBackground: true,
      pageSize: 'A4',
      margins: { top: 0.4, bottom: 0.4, left: 0.4, right: 0.4 }
    });
    await fs.promises.writeFile(result.filePath, pdfBuffer);
    return { ok: true, filePath: result.filePath };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : 'PDF olusturulamadi' };
  }
}

function getAppSigningInfoAsync() {
  if (cachedSigningInfo) {
    return Promise.resolve(cachedSigningInfo);
  }
  if (!app.isPackaged || process.platform !== 'win32') {
    cachedSigningInfo = {
      isPackaged: Boolean(app.isPackaged),
      signed: false,
      status: 'DevMode',
      subject: '',
      thumbprint: '',
      checkedAt: Date.now()
    };
    return Promise.resolve(cachedSigningInfo);
  }

  return new Promise((resolve) => {
    const psScript = [
      '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8;',
      '$sig = Get-AuthenticodeSignature -FilePath $env:BP_EXE_PATH;',
      '$sub = if ($sig.SignerCertificate) { [string]$sig.SignerCertificate.Subject } else { "" };',
      '$th = if ($sig.SignerCertificate) { [string]$sig.SignerCertificate.Thumbprint } else { "" };',
      '[PSCustomObject]@{ Status = [string]$sig.Status; Subject = $sub; Thumbprint = $th } | ConvertTo-Json -Compress'
    ].join(' ');

    execFile(
      'powershell.exe',
      ['-NoProfile', '-Command', psScript],
      {
        env: { ...process.env, BP_EXE_PATH: process.execPath },
        timeout: 6000
      },
      (err, stdout) => {
        if (err) {
          cachedSigningInfo = {
            isPackaged: true,
            signed: false,
            status: 'Unknown',
            subject: '',
            thumbprint: '',
            checkedAt: Date.now()
          };
          resolve(cachedSigningInfo);
          return;
        }
        try {
          const parsed = JSON.parse(String(stdout || '').trim() || '{}');
          const status = String(parsed.Status || 'NotSigned');
          cachedSigningInfo = {
            isPackaged: true,
            signed: status === 'Valid',
            status,
            subject: String(parsed.Subject || ''),
            thumbprint: String(parsed.Thumbprint || ''),
            checkedAt: Date.now()
          };
        } catch (_) {
          cachedSigningInfo = {
            isPackaged: true,
            signed: false,
            status: 'Unknown',
            subject: '',
            thumbprint: '',
            checkedAt: Date.now()
          };
        }
        resolve(cachedSigningInfo);
      }
    );
  });
}

async function performUpdateCheck(options = {}) {
  const repo = options.repo && String(options.repo).trim()
    ? String(options.repo).trim()
    : desktopSettings.releaseRepo;
  const feedUrl = options.feedUrl !== undefined
    ? String(options.feedUrl).trim()
    : String(desktopSettings.feedUrl || '').trim();
  const token = options.token ? String(options.token).trim() : '';

  const result = await updater.checkGithubRelease({
    currentVersion: app.getVersion(),
    repo,
    feedUrl,
    token,
    includeChecksums: true
  });

  if (result && result.status !== 'offline') {
    desktopSettings.lastUpdateCheckAt = Date.now();
    saveDesktopSettings();
  }

  return result;
}

async function handleAppProtocolRequest(request) {
  let reqUrl;
  try {
    reqUrl = new URL(request.url);
  } catch (_) {
    return new Response('Bad Request', { status: 400 });
  }

  if (reqUrl.hostname !== 'butcepro') {
    return new Response('Not Found', { status: 404 });
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(reqUrl.pathname || '/');
  } catch (_) {
    return new Response('Bad Request', { status: 400 });
  }

  const relPath = decodedPath === '/' ? '/index.html' : decodedPath;
  const candidate = path.resolve(WWW_DIR, `.${relPath}`);
  const rel = path.relative(WWW_DIR, candidate);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    return new Response('Forbidden', { status: 403 });
  }

  let targetPath = candidate;
  if (!fs.existsSync(targetPath)) {
    return new Response('Not Found', { status: 404 });
  }
  if (fs.statSync(targetPath).isDirectory()) {
    targetPath = path.join(targetPath, 'index.html');
    if (!fs.existsSync(targetPath)) {
      return new Response('Not Found', { status: 404 });
    }
  }

  const ext = path.extname(targetPath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const data = await fs.promises.readFile(targetPath);
  const isHtml = ext === '.html';
  const headers = {
    'Content-Type': contentType,
    'Content-Security-Policy': APP_CSP,
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Cache-Control': isHtml ? 'no-cache' : 'public, max-age=3600'
  };
  if (isHtml) {
    headers['X-Frame-Options'] = 'DENY';
    headers['Referrer-Policy'] = 'no-referrer';
    headers['Cross-Origin-Opener-Policy'] = 'same-origin-allow-popups';
    headers['Permissions-Policy'] = 'camera=(), geolocation=(), microphone=(), payment=(), usb=()';
  }

  return new Response(data, {
    status: 200,
    headers
  });
}

function registerAppProtocol(targetProtocol = protocol) {
  targetProtocol.handle('app', handleAppProtocolRequest);
}

const AUDIT_TRANSPARENT_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

function handleAuditHttpsRequest(request) {
  const urlStr = String((request && request.url) || '');
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store'
  };
  if (/favicons|\.(png|jpe?g|webp|svg|ico)(\?|$)/i.test(urlStr)) {
    return new Response(AUDIT_TRANSPARENT_PNG, {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'image/png' }
    });
  }
  let payload = {};
  if (/data-api\.binance\.vision/i.test(urlStr)) {
    payload = [
      { symbol: 'USDTTRY', lastPrice: '35.20', priceChangePercent: '0.12' },
      { symbol: 'EURUSDT', lastPrice: '1.085', priceChangePercent: '0.08' },
      { symbol: 'PAXGUSDT', lastPrice: '2710.0', priceChangePercent: '0.25' },
      { symbol: 'BTCTRY', lastPrice: '3150000', priceChangePercent: '0.65' },
      { symbol: 'ETHTRY', lastPrice: '108000', priceChangePercent: '0.40' },
      { symbol: 'BTCUSDT', lastPrice: '89500', priceChangePercent: '0.50' },
      { symbol: 'ETHUSDT', lastPrice: '3068', priceChangePercent: '0.32' }
    ];
  } else if (/frankfurter/i.test(urlStr)) {
    payload = { base: 'USD', rates: { TRY: 35.2, EUR: 0.921, GBP: 0.79, CHF: 0.88 } };
  } else if (/gold-api\.com/i.test(urlStr)) {
    payload = { price: 2710.0 };
  } else if (/coingecko\.com/i.test(urlStr)) {
    payload = {
      'pax-gold': { try: 95392, usd: 2710, try_24h_change: 0.2 },
      bitcoin: { try: 3150000, usd: 89500, try_24h_change: 0.5 },
      ethereum: { try: 108000, usd: 3068, try_24h_change: 0.3 }
    };
  }
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' }
  });
}

function setupPermissionsAndNavigation(win) {
  const sess = win.webContents.session;
  if (sess && typeof sess.setPermissionRequestHandler === 'function') {
    sess.setPermissionRequestHandler((webContents, permission, callback) => {
      const currentUrl = webContents.getURL() || '';
      const isAppOrigin = currentUrl.startsWith('app://butcepro/');
      if (isAppOrigin && permission === 'media') {
        callback(true);
        return;
      }
      callback(false);
    });
  }

  win.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(String(url || ''));
      if (parsed.protocol === 'https:') {
        shell.openExternal(parsed.toString()).catch(() => {});
      }
    } catch (_) {}
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, targetUrl) => {
    if (!String(targetUrl || '').startsWith('app://butcepro/')) {
      event.preventDefault();
    }
  });
}

function setupApplicationMenu() {
  const template = [
    {
      label: 'Dosya',
      submenu: [
        {
          label: '15 sn Hızlı İşlem',
          accelerator: 'CmdOrCtrl+N',
          click: () => sendDesktopAction('quick15', true)
        },
        {
          label: 'PDF Raporu Kaydet',
          accelerator: 'CmdOrCtrl+P',
          click: () => savePdfReportFromWindow(mainWindow)
        },
        { type: 'separator' },
        {
          label: 'Tepsiye Gizle',
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) mainWindow.hide();
          }
        },
        {
          label: 'Çıkış',
          accelerator: 'CmdOrCtrl+Q',
          click: () => {
            isQuitting = true;
            app.quit();
          }
        }
      ]
    },
    {
      label: 'İşlemler',
      submenu: [
        {
          label: 'Şimdi Eşitle (Gist)',
          accelerator: 'CmdOrCtrl+Shift+S',
          click: () => sendDesktopAction('sync-now', false)
        },
        {
          label: 'Telefonla QR Eşle',
          click: () => sendDesktopAction('open-qr', true)
        }
      ]
    },
    {
      label: 'Görünüm',
      submenu: [
        { role: 'zoomIn', label: 'Yakınlaştır' },
        { role: 'zoomOut', label: 'Uzaklaştır' },
        { role: 'resetZoom', label: 'Varsayılan Boyut' },
        { type: 'separator' },
        {
          label: 'Yeniden Yükle',
          accelerator: 'CmdOrCtrl+R',
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.reload();
          }
        },
        { role: 'togglefullscreen', label: 'Tam Ekran' }
      ]
    },
    {
      label: 'Yardım',
      submenu: [
        {
          label: 'Güncellemeleri Denetle',
          click: () => sendDesktopAction('check-updates', true)
        },
        {
          label: 'Gizlilik Politikası',
          click: () => sendDesktopAction('open-privacy', true)
        }
      ]
    }
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function refreshTrayMenu() {
  if (!tray) return;
  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Pencereyi Göster / Gizle',
      click: () => {
        if (!mainWindow || mainWindow.isDestroyed()) return;
        if (mainWindow.isVisible()) {
          mainWindow.hide();
        } else {
          showAndFocusMainWindow();
        }
      }
    },
    { type: 'separator' },
    {
      label: '15 sn Hızlı İşlem',
      click: () => sendDesktopAction('quick15', true)
    },
    {
      label: 'Şimdi Eşitle (Gist)',
      click: () => sendDesktopAction('sync-now', false)
    },
    {
      label: 'Telefonla QR Eşle',
      click: () => sendDesktopAction('open-qr', true)
    },
    {
      label: 'Gizlilik Politikası',
      click: () => sendDesktopAction('open-privacy', true)
    },
    {
      label: 'PDF Raporu Kaydet',
      click: () => savePdfReportFromWindow(mainWindow)
    },
    {
      label: 'Güncellemeleri Denetle',
      click: () => sendDesktopAction('check-updates', true)
    },
    { type: 'separator' },
    {
      label: 'Windows Açılışında Tepside Başlat',
      type: 'checkbox',
      checked: Boolean(desktopSettings.autoStart),
      click: (menuItem) => {
        updateDesktopSettings({
          autoStart: Boolean(menuItem.checked),
          startHidden: true
        });
      }
    },
    {
      label: 'Kapatınca Tepsiye Küçült',
      type: 'checkbox',
      checked: Boolean(desktopSettings.closeToTray),
      click: (menuItem) => {
        updateDesktopSettings({
          closeToTray: Boolean(menuItem.checked)
        });
      }
    },
    { type: 'separator' },
    {
      label: 'Çıkış',
      click: () => {
        isQuitting = true;
        app.quit();
      }
    }
  ]);

  tray.setContextMenu(contextMenu);
}

function setupTray() {
  if (IS_NON_INTERACTIVE || tray) return;
  const iconPath = resolveIconPath(process.platform === 'win32');
  if (!iconPath) return;

  try {
    const iconImg = nativeImage.createFromPath(iconPath);
    tray = new Tray(iconImg);
    tray.setToolTip('Vardenk — Kişisel Finans');
    refreshTrayMenu();
    tray.on('click', () => {
      showAndFocusMainWindow();
    });
    tray.on('double-click', () => {
      showAndFocusMainWindow();
    });
  } catch (_) {
    tray = null;
  }
}

function registerIpcHandlers() {
  ipcMain.handle('butcepro:sync-theme', (_ev, payload) => {
    const isLight = Boolean(payload && payload.isLight);
    const rawPalette = payload && typeof payload.palette === 'string' ? payload.palette.trim().toLowerCase() : '';
    const safePalette = Object.prototype.hasOwnProperty.call(PALETTE_BG, rawPalette)
      ? rawPalette
      : (isLight ? 'ivory' : 'obsidian');
    const safeColor = resolveThemeBgColor(isLight, payload && payload.color, safePalette);

    nativeTheme.themeSource = isLight ? 'light' : 'dark';

    if (
      !IS_NON_INTERACTIVE &&
      (desktopSettings.lastThemeIsLight !== isLight ||
        desktopSettings.lastThemeColor !== safeColor ||
        desktopSettings.lastThemePalette !== safePalette)
    ) {
      desktopSettings.lastThemeIsLight = isLight;
      desktopSettings.lastThemeColor = safeColor;
      desktopSettings.lastThemePalette = safePalette;
      saveDesktopSettings();
    }

    if (mainWindow && !mainWindow.isDestroyed()) {
      try {
        mainWindow.setBackgroundColor(safeColor);
      } catch (_) {}
      if (mainWindow.__bpHasTitleBarOverlay && typeof mainWindow.setTitleBarOverlay === 'function') {
        try {
          mainWindow.setTitleBarOverlay({
            color: safeColor,
            symbolColor: isLight ? '#1A1D29' : '#F3F5FA'
          });
        } catch (_) {}
      }
    }
    return { ok: true };
  });

  ipcMain.handle('butcepro:save-pdf', () => savePdfReportFromWindow(mainWindow));

  ipcMain.handle('butcepro:open-external', async (_ev, rawUrl) => {
    try {
      const parsed = new URL(String(rawUrl || ''));
      if (parsed.protocol !== 'https:') {
        return { ok: false, reason: 'only_https_allowed' };
      }
      await shell.openExternal(parsed.toString());
      return { ok: true };
    } catch (_) {
      return { ok: false, reason: 'invalid_url' };
    }
  });

  ipcMain.handle('butcepro:get-desktop-settings', () => getDesktopSettingsPayload());

  ipcMain.handle('butcepro:set-desktop-settings', (_ev, patch) => {
    return updateDesktopSettings(patch && typeof patch === 'object' ? patch : {});
  });

  ipcMain.handle('butcepro:get-signing-info', () => getAppSigningInfoAsync());

  ipcMain.handle('butcepro:check-updates', async (_ev, options) => {
    return performUpdateCheck(options && typeof options === 'object' ? options : {});
  });

  ipcMain.handle('butcepro:download-update', async (_ev, options) => {
    const opts = options && typeof options === 'object' ? options : {};
    const safeFileName = path.basename(String(opts.fileName || 'Vardenk-Update.exe')).replace(/[^A-Za-z0-9._-]/g, '_');
    const downloadsDir = app.getPath('downloads');
    const defaultPath = path.join(downloadsDir, safeFileName);
    const parentWin = mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() ? mainWindow : undefined;

    try {
      const saveRes = await dialog.showSaveDialog(parentWin, {
        title: 'Güncelleme Dosyasını Kaydet',
        defaultPath,
        filters: [
          { name: 'Windows Kurulum / Uygulama', extensions: ['exe'] },
          { name: 'Android Paketi', extensions: ['apk'] }
        ]
      });
      if (saveRes.canceled || !saveRes.filePath) {
        return { ok: false, canceled: true };
      }

      const dlRes = await updater.downloadReleaseAsset({
        downloadUrl: opts.downloadUrl,
        apiAssetUrl: opts.apiAssetUrl,
        token: opts.token,
        destPath: saveRes.filePath,
        expectedSha256: opts.expectedSha256,
        requireSha256: Boolean(opts.requireSha256),
        onProgress: (prog) => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            try {
              mainWindow.webContents.send('butcepro:update-download-progress', {
                ...prog,
                fileName: safeFileName
              });
            } catch (_) {}
          }
        }
      });

      verifiedDownloadedUpdates.set(dlRes.filePath, {
        sha256Verified: Boolean(dlRes.sha256Verified),
        peVerified: Boolean(dlRes.peVerified)
      });
      return {
        ok: true,
        filePath: dlRes.filePath,
        sha256: dlRes.sha256,
        bytes: dlRes.bytes,
        peVerified: dlRes.peVerified,
        sha256Verified: dlRes.sha256Verified
      };
    } catch (err) {
      return {
        ok: false,
        error: err && err.message ? err.message : 'Güncelleme indirilemedi.'
      };
    }
  });

  ipcMain.handle('butcepro:open-downloaded-update', async (_ev, options) => {
    const opts = options && typeof options === 'object' ? options : {};
    const filePath = typeof opts.filePath === 'string' ? opts.filePath : '';
    const mode = opts.mode === 'launch' ? 'launch' : 'reveal';
    const dlMeta = verifiedDownloadedUpdates.get(filePath);

    if (!filePath || !dlMeta || !fs.existsSync(filePath)) {
      return { ok: false, error: 'Doğrulanmış güncelleme dosyası bulunamadı.' };
    }

    if (mode === 'launch') {
      if (dlMeta.sha256Verified !== true || dlMeta.peVerified !== true) {
        return {
          ok: false,
          sha256Verified: false,
          error: 'SHA-256 doğrulaması bulunmadığından yükleyici çalıştırılamadı.'
        };
      }
      const errMsg = await shell.openPath(filePath);
      return errMsg ? { ok: false, error: errMsg } : { ok: true };
    }
    shell.showItemInFolder(filePath);
    return { ok: true };
  });

  ipcMain.handle('butcepro:auto-install-update', async (_ev, options) => {
    const opts = options && typeof options === 'object' ? options : {};
    const safeName = path.basename(String(opts.fileName || 'Vardenk-Update.exe')).replace(/[^A-Za-z0-9._-]/g, '_');
    const updatesDir = path.join(app.getPath('temp'), 'butcepro-updates');
    const destPath = path.join(updatesDir, safeName);
    const expectedSha = String(opts.expectedSha256 || '').trim().toLowerCase();

    if (!/^[a-f0-9]{64}$/.test(expectedSha)) {
      return {
        ok: false,
        launched: false,
        sha256Verified: false,
        error: 'Güncelleme paketinde SHA256SUMS.txt doğrulama özeti bulunamadı veya geçersiz; güvenlik nedeniyle kurulum başlatılmadı.'
      };
    }

    try {
      const dlRes = await updater.downloadReleaseAsset({
        downloadUrl: opts.downloadUrl,
        apiAssetUrl: opts.apiAssetUrl,
        token: opts.token,
        destPath,
        expectedSha256: expectedSha,
        requireSha256: true,
        onProgress: (prog) => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            try {
              mainWindow.webContents.send('butcepro:update-download-progress', {
                ...prog,
                fileName: safeName
              });
            } catch (_) {}
          }
        }
      });

      if (!dlRes || dlRes.sha256Verified !== true || dlRes.peVerified !== true) {
        try {
          if (dlRes && dlRes.filePath && fs.existsSync(dlRes.filePath)) {
            fs.unlinkSync(dlRes.filePath);
          }
        } catch (_) {}
        return {
          ok: false,
          launched: false,
          sha256Verified: false,
          error: 'SHA-256 doğrulaması başarısız oldu; güvenlik nedeniyle kurulum çalıştırılmadı.'
        };
      }

      verifiedDownloadedUpdates.set(dlRes.filePath, {
        sha256Verified: true,
        peVerified: true
      });
      const isSetupInstaller = opts.kind === 'setup' || /setup|installer|kurulum/i.test(safeName);
      if (isSetupInstaller) {
        const child = spawn(dlRes.filePath, [], {
          detached: true,
          stdio: 'ignore'
        });
        child.unref();
        setTimeout(() => {
          isQuitting = true;
          app.quit();
        }, 700);
        return {
          ok: true,
          launched: true,
          filePath: dlRes.filePath,
          sha256: dlRes.sha256,
          bytes: dlRes.bytes,
          peVerified: dlRes.peVerified,
          sha256Verified: dlRes.sha256Verified
        };
      }

      shell.showItemInFolder(dlRes.filePath);
      return {
        ok: true,
        launched: false,
        filePath: dlRes.filePath,
        sha256: dlRes.sha256,
        bytes: dlRes.bytes,
        peVerified: dlRes.peVerified,
        sha256Verified: dlRes.sha256Verified
      };
    } catch (err) {
      return {
        ok: false,
        launched: false,
        sha256Verified: false,
        error: err && err.message ? err.message : 'Otomatik güncelleme kurulumu başarısız oldu.'
      };
    }
  });

  ipcMain.handle('butcepro:vault-save', (_ev, options) => {
    if (IS_NON_INTERACTIVE) {
      return { ok: true, skipped: true, reason: 'non_interactive_mode', backupCount: 0 };
    }
    try {
      const opts = options && typeof options === 'object' ? options : {};
      return vault.writeVaultBackup(getPcVaultDir(), opts);
    } catch (err) {
      return {
        ok: false,
        reason: err && err.message ? err.message : 'vault_save_failed'
      };
    }
  });

  ipcMain.handle('butcepro:vault-read-latest', () => {
    if (IS_UI_AUDIT) {
      return { ok: false, skipped: true, backupCount: 0 };
    }
    try {
      return vault.readLatestVaultBackup(getPcVaultDir());
    } catch (err) {
      return {
        ok: false,
        reason: err && err.message ? err.message : 'vault_read_failed'
      };
    }
  });

  ipcMain.handle('butcepro:vault-list', () => {
    if (IS_UI_AUDIT) {
      return { ok: true, skipped: true, backups: [] };
    }
    try {
      return vault.listVaultBackups(getPcVaultDir());
    } catch (err) {
      return {
        ok: false,
        reason: err && err.message ? err.message : 'vault_list_failed',
        backups: []
      };
    }
  });

  ipcMain.handle('butcepro:vault-read-file', (_ev, options) => {
    try {
      const opts = options && typeof options === 'object' ? options : {};
      return vault.readVaultBackupByName(getPcVaultDir(), opts.fileName);
    } catch (err) {
      return {
        ok: false,
        reason: err && err.message ? err.message : 'vault_read_file_failed'
      };
    }
  });

  ipcMain.handle('butcepro:vault-open-folder', async () => {
    try {
      const vaultDir = getPcVaultDir();
      fs.mkdirSync(vaultDir, { recursive: true });
      const errMsg = await shell.openPath(vaultDir);
      return errMsg
        ? { ok: false, reason: errMsg, vaultDir }
        : { ok: true, vaultDir };
    } catch (err) {
      return {
        ok: false,
        reason: err && err.message ? err.message : 'vault_open_failed'
      };
    }
  });

  ipcMain.handle('butcepro:sql-sync', (_ev, options) => {
    try {
      const isObj = Boolean(options && typeof options === 'object' && !Array.isArray(options));
      const raw = isObj && ('stateJson' in options || 'state' in options)
        ? (options.stateJson !== undefined ? options.stateJson : options.state)
        : options;
      const syncOpts = isObj
        ? {
            incremental: Boolean(options.incremental),
            dirtyTxIds: Array.isArray(options.dirtyTxIds) ? options.dirtyTxIds : [],
            deletedTxIds: Array.isArray(options.deletedTxIds) ? options.deletedTxIds : []
          }
        : {};
      return getSqliteEngine().syncFromState(raw, syncOpts);
    } catch (err) {
      return {
        ok: false,
        reason: err && err.message ? err.message : 'sql_sync_failed'
      };
    }
  });

  ipcMain.handle('butcepro:sql-load-state', () => {
    try {
      return getSqliteEngine().loadState();
    } catch (err) {
      return {
        ok: false,
        reason: err && err.message ? err.message : 'sql_load_failed'
      };
    }
  });

  ipcMain.handle('butcepro:sql-search', (_ev, filters) => {
    try {
      return getSqliteEngine().searchTransactions(filters && typeof filters === 'object' ? filters : {});
    } catch (err) {
      return {
        ok: false,
        reason: err && err.message ? err.message : 'sql_search_failed'
      };
    }
  });

  ipcMain.handle('butcepro:sql-analytics', (_ev, options) => {
    try {
      return getSqliteEngine().getMultiYearAnalytics(options && typeof options === 'object' ? options : {});
    } catch (err) {
      return {
        ok: false,
        reason: err && err.message ? err.message : 'sql_analytics_failed'
      };
    }
  });

  ipcMain.handle('butcepro:sql-stats', () => {
    try {
      return getSqliteEngine().getStats();
    } catch (err) {
      return {
        ok: false,
        available: false,
        reason: err && err.message ? err.message : 'sql_stats_failed'
      };
    }
  });

  async function isSafeStorageAvailable() {
    if (!safeStorage) return false;
    if (typeof safeStorage.isAsyncEncryptionAvailable === 'function') {
      try {
        return Boolean(await safeStorage.isAsyncEncryptionAvailable());
      } catch (_) {
        return false;
      }
    }
    if (typeof safeStorage.isEncryptionAvailable === 'function') {
      return Boolean(safeStorage.isEncryptionAvailable());
    }
    return false;
  }

  async function encryptSecretString(plainText) {
    if (typeof safeStorage.encryptStringAsync === 'function') {
      return await safeStorage.encryptStringAsync(String(plainText));
    }
    return safeStorage.encryptString(String(plainText));
  }

  async function decryptSecretBuffer(encBuf) {
    if (typeof safeStorage.decryptStringAsync === 'function') {
      const dec = await safeStorage.decryptStringAsync(encBuf);
      if (dec && typeof dec === 'object') {
        return {
          plain: typeof dec.result === 'string' ? dec.result : '',
          shouldReEncrypt: Boolean(dec.shouldReEncrypt)
        };
      }
      return { plain: typeof dec === 'string' ? dec : '', shouldReEncrypt: false };
    }
    return { plain: safeStorage.decryptString(encBuf), shouldReEncrypt: false };
  }

  ipcMain.handle('butcepro:secure-store-get', async (_ev, options) => {
    try {
      const key = normalizeSecretKey(options);
      if (!key) return { ok: false, found: false, value: null, reason: 'invalid_key' };
      if (!(await isSafeStorageAvailable())) {
        return { ok: false, found: false, value: null, encrypted: false, reason: 'safe_storage_unavailable' };
      }
      const record = readSecureStoreRecord();
      const entry = record.entries ? record.entries[key] : null;
      if (!entry || typeof entry.data !== 'string') {
        return { ok: true, found: false, value: null, encrypted: true };
      }
      const encBuf = Buffer.from(entry.data, 'base64');
      let decRes = await decryptSecretBuffer(encBuf);
      if (decRes.shouldReEncrypt && typeof safeStorage.decryptStringAsync === 'function') {
        try {
          decRes = await decryptSecretBuffer(encBuf);
          const reEnc = await encryptSecretString(decRes.plain);
          record.entries[key] = {
            alg: 'safeStorage',
            data: reEnc.toString('base64'),
            updatedAt: Date.now()
          };
          writeSecureStoreRecord(record);
        } catch (_) {}
      }
      return { ok: true, found: true, value: decRes.plain, encrypted: true };
    } catch (err) {
      return {
        ok: false,
        found: false,
        value: null,
        reason: err && err.message ? err.message : 'secure_store_get_failed'
      };
    }
  });

  ipcMain.handle('butcepro:secure-store-set', async (_ev, options, directValue) => {
    try {
      const key = normalizeSecretKey(options);
      if (!key) return { ok: false, reason: 'invalid_key' };
      if (!(await isSafeStorageAvailable())) {
        return { ok: false, encrypted: false, reason: 'safe_storage_unavailable' };
      }
      const rawVal = options && typeof options === 'object' ? options.value : directValue;
      const record = readSecureStoreRecord();
      if (rawVal === null || rawVal === undefined || String(rawVal) === '') {
        if (record.entries && Object.prototype.hasOwnProperty.call(record.entries, key)) {
          delete record.entries[key];
          writeSecureStoreRecord(record);
        }
        return { ok: true, key, deleted: true, encrypted: true };
      }
      const encBuf = await encryptSecretString(String(rawVal));
      record.entries[key] = {
        alg: 'safeStorage',
        data: encBuf.toString('base64'),
        updatedAt: Date.now()
      };
      writeSecureStoreRecord(record);
      return { ok: true, key, encrypted: true };
    } catch (err) {
      return {
        ok: false,
        reason: err && err.message ? err.message : 'secure_store_set_failed'
      };
    }
  });

  ipcMain.handle('butcepro:secure-store-delete', (_ev, options) => {
    try {
      const key = normalizeSecretKey(options);
      if (!key) return { ok: false, reason: 'invalid_key' };
      const record = readSecureStoreRecord();
      const existed = Boolean(record.entries && Object.prototype.hasOwnProperty.call(record.entries, key));
      if (existed) {
        delete record.entries[key];
        writeSecureStoreRecord(record);
      }
      return { ok: true, key, deleted: existed };
    } catch (err) {
      return {
        ok: false,
        reason: err && err.message ? err.message : 'secure_store_delete_failed'
      };
    }
  });
}

function scheduleBackgroundUpdateCheck() {
  if (IS_NON_INTERACTIVE || !desktopSettings.autoCheckUpdates) return;
  const elapsed = Date.now() - Number(desktopSettings.lastUpdateCheckAt || 0);
  if (elapsed < SIX_HOURS_MS) return;

  setTimeout(async () => {
    if (!desktopSettings.autoCheckUpdates) return;
    try {
      const res = await performUpdateCheck({ feedUrl: desktopSettings.feedUrl });
      if (res && res.status === 'update-available' && mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('butcepro:update-status', res);
      }
    } catch (_) {}
  }, 5000).unref();
}

const UI_AUDIT_PARTITION = 'vardenk-ui-audit';

async function auditViewportUi(spec) {
  const { name, width, height } = spec;
  const errors = [];
  const warnings = [];
  const checks = [];

  const auditSession = session.fromPartition(UI_AUDIT_PARTITION);
  try {
    await auditSession.clearStorageData();
  } catch (_) {}

  const win = new BrowserWindow({
    title: `${APP_TITLE} (${name})`,
    width,
    height,
    minWidth: 320,
    minHeight: 480,
    resizable: false,
    show: false,
    useContentSize: true,
    backgroundColor: PALETTE_BG.obsidian,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      partition: UI_AUDIT_PARTITION,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      spellcheck: false,
      backgroundThrottling: false
    }
  });

  setupPermissionsAndNavigation(win);
  win.webContents.setZoomFactor(1);

  win.webContents.on('console-message', (details) => {
    const level = details && details.level ? String(details.level) : '';
    const message = String((details && details.message) || '');
    const line = Number((details && details.lineNumber) || 0);
    const sourceId = String((details && details.sourceId) || '');
    if (level === 'warning') {
      warnings.push({ viewport: name, source: 'console-warning', message, line, sourceId });
      return;
    }
    if (level !== 'error') return;
    const isExternalNetworkNoise =
      (sourceId.startsWith('https://') && /^Failed to load resource:/i.test(message)) ||
      /^Access to fetch at 'https:\/\/[^']+' from origin 'app:\/\/butcepro'/i.test(message);
    if (isExternalNetworkNoise) {
      warnings.push({ viewport: name, source: 'network-console', message, sourceId });
      return;
    }
    errors.push({ viewport: name, source: 'console', message, line, sourceId });
  });

  win.webContents.on('render-process-gone', (_ev, details) => {
    errors.push({
      viewport: name,
      source: 'render-process-gone',
      message: details && details.reason ? details.reason : 'crashed'
    });
  });

  try {
    await new Promise((resolve, reject) => {
      win.webContents.once('did-fail-load', (_ev, errorCode, errorDesc) => {
        reject(new Error(`did-fail-load (${errorCode}): ${errorDesc}`));
      });
      win.webContents.once('did-finish-load', resolve);
      win.loadURL(APP_URL);
    });

    let readyProbe = null;
    for (let attempt = 0; attempt < 50; attempt += 1) {
      readyProbe = await win.webContents.executeJavaScript(`(() => {
        const d = window.ButceProDesktop;
        const b = window.ButceProNativeBridge;
        const navCount = document.querySelectorAll('#mainNav .nav-item[data-view]').length;
        const vc = document.getElementById('viewContainer');
        const textLen = vc ? String(vc.innerText || '').trim().length : 0;
        return {
          ok: Boolean(d && d.isDesktopExe === true && b && b.version === '2.0' && navCount >= 12 && textLen > 40),
          vw: window.innerWidth,
          vh: window.innerHeight,
          navCount,
          textLen
        };
      })()`, true);
      if (readyProbe && readyProbe.ok) break;
      await new Promise((r) => setTimeout(r, 100));
    }

    if (!readyProbe || !readyProbe.ok) {
      errors.push({
        viewport: name,
        source: 'bootstrap',
        message: 'Renderer did not become ready: ' + JSON.stringify(readyProbe)
      });
      return { viewport: name, checks, errors, warnings };
    }

    await win.webContents.executeJavaScript(`(() => {
      if (document.body) {
        document.body.classList.add('bp-audit-static');
      }
      if (!window.__bpAuditErrorsInstalled) {
        window.__bpAuditErrorsInstalled = true;
        window.__bpAuditErrors = [];
        window.addEventListener('error', (ev) => {
          window.__bpAuditErrors.push({
            source: 'window.error',
            message: ev && ev.message ? String(ev.message) : 'Unknown script error'
          });
        });
        window.addEventListener('unhandledrejection', (ev) => {
          const reason = ev && ev.reason ? (ev.reason.message || String(ev.reason)) : 'Unhandled rejection';
          window.__bpAuditErrors.push({ source: 'unhandledrejection', message: reason });
        });
      }
    })()`, true);

    const inspectStep = async (selector, viewLabel) => {
      const result = await win.webContents.executeJavaScript(`(async () => {
        const btn = document.querySelector(${JSON.stringify(selector)});
        if (!btn) {
          return { view: ${JSON.stringify(viewLabel)}, missingButton: true, vw: window.innerWidth, scrollW: 0, overflowPx: 0, textLen: 0, offenders: [] };
        }
        btn.click();
        window.scrollTo(0, 0);
        await new Promise((r) => setTimeout(r, 95));
        void document.documentElement.offsetHeight;
        const vw = window.innerWidth;
        const scrollW = document.documentElement.scrollWidth;
        const overflowPx = Math.max(0, scrollW - vw);
        const vc = document.getElementById('viewContainer');
        const textLen = vc ? String(vc.innerText || '').trim().length : 0;
        const offenders = [];
        const isSkippedAncestor = (el, cs) => {
          let cur = el;
          let isFirst = true;
          while (cur && cur.nodeType === 1 && cur !== document.documentElement && cur !== document.body) {
            const cStyle = isFirst ? cs : window.getComputedStyle(cur);
            if (cStyle.position === 'fixed' || cur.tagName === 'ASIDE') {
              return true;
            }
            if (!isFirst) {
              const ox = cStyle.overflowX;
              if (ox === 'auto' || ox === 'scroll' || cur.classList.contains('overflow-x-auto')) {
                return true;
              }
              if ((ox === 'clip' || ox === 'hidden') && cur.tagName !== 'MAIN' && cur.id !== 'viewContainer') {
                return true;
              }
            }
            isFirst = false;
            cur = cur.parentElement;
          }
          return false;
        };
        if (document.body) {
          const candidates = overflowPx > 2
            ? document.body.querySelectorAll('*')
            : document.body.querySelectorAll('.bp-form-drawer:not(.hidden), header button, header a, #viewContainer button, #viewContainer input:not([type="hidden"]), #viewContainer select, #viewContainer textarea, #viewContainer .bp-seg-tabs');
          for (let i = 0; i < candidates.length && offenders.length < 15; i += 1) {
            const el = candidates[i];
            if (!el || typeof el.getBoundingClientRect !== 'function') continue;
            const cs = window.getComputedStyle(el);
            if (cs.display === 'none' || cs.visibility === 'hidden') continue;
            const rect = el.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0 || rect.right <= vw + 2) continue;
            if (isSkippedAncestor(el, cs)) continue;
            const tag = el.tagName.toLowerCase();
            const idPart = el.id ? '#' + el.id : '';
            const clsPart = typeof el.className === 'string' && el.className.trim()
              ? '.' + el.className.trim().split(/\\s+/).slice(0, 3).join('.')
              : '';
            offenders.push({
              selector: tag + idPart + clsPart,
              right: Math.round(rect.right),
              vw
            });
          }
        }
        return {
          view: ${JSON.stringify(viewLabel)},
          missingButton: false,
          vw,
          scrollW,
          overflowPx,
          clippedOffenders: offenders.length,
          textLen,
          offenders
        };
      })()`, true);
      checks.push({ viewport: name, ...result });
    };

    for (const mainTab of UI_AUDIT_MAIN_TABS) {
      await inspectStep(`#mainNav .nav-item[data-view="${mainTab}"]`, mainTab);
      if (mainTab === 'settings') {
        for (const subTab of UI_AUDIT_SETTINGS_TABS) {
          await inspectStep(`#settingsSubTabs [data-settings-tab="${subTab}"]`, `settings:${subTab}`);
        }
      }
    }

    const pageErrors = await win.webContents.executeJavaScript(
      'Array.isArray(window.__bpAuditErrors) ? window.__bpAuditErrors.slice() : []',
      true
    );
    for (const pe of pageErrors) {
      errors.push({ viewport: name, ...pe });
    }
  } finally {
    if (!win.isDestroyed()) {
      win.destroy();
    }
  }

  return { viewport: name, checks, errors, warnings };
}

async function runUiAudit() {
  let auditTimedOut = false;
  const auditTimeout = setTimeout(() => {
    auditTimedOut = true;
    console.error('[desktop-ui-audit] FAIL ' + JSON.stringify({ error: 'Timed out after 35000ms' }));
    app.exit(1);
  }, 35000);
  if (typeof auditTimeout.unref === 'function') {
    auditTimeout.unref();
  }

  try {
    const auditSession = session.fromPartition(UI_AUDIT_PARTITION);
    registerAppProtocol(auditSession.protocol);
    auditSession.protocol.handle('https', handleAuditHttpsRequest);

    const viewports = [
      { name: 'mobile-390', width: 390, height: 844 },
      { name: 'desktop-1440', width: 1440, height: 900 }
    ];
    const reports = [];
    for (const vp of viewports) {
      if (auditTimedOut) return;
      reports.push(await auditViewportUi(vp));
    }
    if (auditTimedOut) return;

    const allChecks = reports.flatMap((r) => r.checks);
    const allErrors = reports.flatMap((r) => r.errors);
    const allWarnings = reports.flatMap((r) => r.warnings);
    const failures = allChecks.filter(
      (c) => c.missingButton || c.textLen <= 40 || c.overflowPx > 2 || Number(c.clippedOffenders || 0) > 0
    );
    const maxOverflowPx = allChecks.reduce((m, c) => Math.max(m, Number(c.overflowPx || 0)), 0);
    const minTextLen = allChecks.reduce((m, c) => Math.min(m, Number(c.textLen || 0)), Infinity);

    clearTimeout(auditTimeout);
    if (allErrors.length > 0 || allWarnings.length > 0 || failures.length > 0 || allChecks.length < 24) {
      const failPayload = {
        viewports: viewports.map((v) => v.name),
        totalChecks: allChecks.length,
        maxOverflowPx,
        minTextLen: Number.isFinite(minTextLen) ? minTextLen : 0,
        failures,
        errors: allErrors,
        warnings: allWarnings,
        warningsCount: allWarnings.length
      };
      console.error('[desktop-ui-audit] FAIL ' + JSON.stringify(failPayload));
      cleanupUiAuditUserDataDir();
      app.exit(1);
      return;
    }

    const okPayload = {
      viewports: viewports.map((v) => v.name),
      totalChecks: allChecks.length,
      maxOverflowPx,
      minTextLen: Number.isFinite(minTextLen) ? minTextLen : 0,
      errorsCount: allErrors.length,
      warningsCount: allWarnings.length
    };
    console.log('[desktop-ui-audit] OK ' + JSON.stringify(okPayload));
    cleanupUiAuditUserDataDir();
    app.exit(0);
  } catch (err) {
    clearTimeout(auditTimeout);
    if (auditTimedOut) return;
    console.error('[desktop-ui-audit] FAIL ' + JSON.stringify({ error: err && err.message ? err.message : String(err) }));
    cleanupUiAuditUserDataDir();
    app.exit(1);
  }
}

function createMainWindow() {
  const bounds = IS_SMOKE_TEST ? { width: 1024, height: 720, isMaximized: false } : loadWindowState();
  const winIconPath = resolveIconPath(true);

  const startupBgColor = resolveThemeBgColor(
    Boolean(desktopSettings.lastThemeIsLight),
    desktopSettings.lastThemeColor,
    desktopSettings.lastThemePalette
  );

  const winOptions = {
    title: APP_TITLE,
    width: bounds.width,
    height: bounds.height,
    minWidth: 380,
    minHeight: 540,
    show: false,
    backgroundColor: startupBgColor,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      spellcheck: false
    }
  };

  if (Number.isFinite(bounds.x) && Number.isFinite(bounds.y)) {
    winOptions.x = bounds.x;
    winOptions.y = bounds.y;
  }
  if (winIconPath) {
    winOptions.icon = winIconPath;
  }

  mainWindow = new BrowserWindow(winOptions);
  if (typeof mainWindow.setMenuBarVisibility === 'function') {
    mainWindow.setMenuBarVisibility(false);
  }
  setupPermissionsAndNavigation(mainWindow);

  if (!IS_SMOKE_TEST) {
    mainWindow.on('ready-to-show', () => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      if (!IS_START_HIDDEN) {
        if (bounds.isMaximized) {
          mainWindow.maximize();
        }
        mainWindow.show();
      }
    });

    mainWindow.on('resize', scheduleSaveWindowState);
    mainWindow.on('move', scheduleSaveWindowState);
    mainWindow.on('focus', () => {
      sendDesktopAction('window-focus-sync', false);
    });
    mainWindow.on('close', (event) => {
      saveWindowStateNow();
      if (!isQuitting && tray && desktopSettings.closeToTray) {
        event.preventDefault();
        mainWindow.hide();
      }
    });
  } else {
    const smokeTimeout = setTimeout(() => {
      console.error('[desktop-smoke] Timed out waiting for Vardenk renderer readiness');
      app.exit(1);
    }, 15000);

    mainWindow.webContents.on('did-fail-load', (_ev, errorCode, errorDesc) => {
      clearTimeout(smokeTimeout);
      console.error(`[desktop-smoke] did-fail-load (${errorCode}): ${errorDesc}`);
      app.exit(1);
    });

    mainWindow.webContents.on('did-finish-load', async () => {
      try {
        let probe = null;
        for (let attempt = 0; attempt < 40; attempt += 1) {
          probe = await mainWindow.webContents.executeJavaScript(`(() => {
            const d = window.ButceProDesktop;
            const b = window.ButceProNativeBridge;
            return {
              title: document.title || '',
              isDesktopExe: Boolean(d && d.isDesktopExe === true),
              bridgeVersion: b ? b.version : null,
              hasAutoStartApi: Boolean(d && typeof d.getDesktopSettings === 'function' && typeof d.setDesktopSettings === 'function'),
              hasUpdaterApi: Boolean(d && typeof d.checkForUpdates === 'function' && typeof d.downloadUpdateAsset === 'function' && typeof d.openDownloadedUpdate === 'function'),
              hasAutoInstallApi: Boolean(d && typeof d.autoInstallUpdate === 'function'),
              hasSigningApi: Boolean(d && typeof d.getAppSigningInfo === 'function'),
              hasVaultApi: Boolean(d && typeof d.saveLocalVaultBackup === 'function'),
              hasSqlApi: Boolean(d && typeof d.sqlSearchTransactions === 'function')
            };
          })()`, true);
          if (probe && probe.isDesktopExe && probe.bridgeVersion === '2.0' && probe.hasAutoStartApi && probe.hasUpdaterApi && probe.hasAutoInstallApi && probe.hasSigningApi && probe.hasVaultApi && probe.hasSqlApi) {
            break;
          }
          await new Promise((r) => setTimeout(r, 100));
        }

        clearTimeout(smokeTimeout);
        if (!probe || !probe.isDesktopExe || probe.bridgeVersion !== '2.0' || !probe.hasAutoStartApi || !probe.hasUpdaterApi || !probe.hasAutoInstallApi || !probe.hasSigningApi || !probe.hasVaultApi || !probe.hasSqlApi) {
          console.error('[desktop-smoke] Bridge check failed:', JSON.stringify(probe));
          cleanupUiAuditUserDataDir();
          app.exit(1);
          return;
        }
        console.log('[desktop-smoke] OK ' + JSON.stringify(probe));
        cleanupUiAuditUserDataDir();
        app.exit(0);
      } catch (err) {
        clearTimeout(smokeTimeout);
        console.error('[desktop-smoke] Exception:', err && err.message ? err.message : err);
        cleanupUiAuditUserDataDir();
        app.exit(1);
      }
    });
  }

  mainWindow.loadURL(APP_URL);
}

if (!IS_NON_INTERACTIVE) {
  const gotSingleLock = app.requestSingleInstanceLock();
  if (!gotSingleLock) {
    app.quit();
  } else {
    app.on('second-instance', () => {
      showAndFocusMainWindow();
    });
  }
}

app.on('before-quit', () => {
  isQuitting = true;
  saveWindowStateNow();
});

app.on('will-quit', () => {
  if (sqliteEngine && typeof sqliteEngine.close === 'function') {
    try {
      sqliteEngine.close();
    } catch (_) {}
    sqliteEngine = null;
  }
  cleanupUiAuditUserDataDir();
});

app.on('window-all-closed', () => {
  if (IS_UI_AUDIT) return;
  if (IS_SMOKE_TEST || isQuitting || !tray || !desktopSettings.closeToTray) {
    app.quit();
  }
});

app.whenReady().then(() => {
  if (!IS_NON_INTERACTIVE && !app.hasSingleInstanceLock()) {
    return;
  }

  if (!fs.existsSync(path.join(WWW_DIR, 'index.html'))) {
    console.error('[desktop] Missing www/index.html. Run "node scripts/sync-web.mjs" first.');
    if (IS_NON_INTERACTIVE) {
      app.exit(1);
      return;
    }
  }

  if (!IS_UI_AUDIT) {
    loadDesktopSettings();
  }
  registerAppProtocol();
  registerIpcHandlers();

  if (IS_UI_AUDIT) {
    runUiAudit().catch((err) => {
      console.error('[desktop-ui-audit] FAIL ' + JSON.stringify({ error: err && err.message ? err.message : String(err) }));
      app.exit(1);
    });
    return;
  }

  if (!IS_SMOKE_TEST) {
    setupApplicationMenu();
    setupTray();
  }
  createMainWindow();
  scheduleBackgroundUpdateCheck();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    } else {
      showAndFocusMainWindow();
    }
  });
});
