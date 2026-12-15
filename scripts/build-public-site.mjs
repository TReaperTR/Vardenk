/**
 * Vardenk Public Product Website & PWA Portal Builder
 *
 * Produces a self-contained static bundle at `dist/public-site/` suitable for
 * GitHub Pages, Cloudflare Pages, or Netlify:
 *   - `/`              -> Landing page, download portal, support, privacy, terms
 *   - `/app/`          -> Full offline-capable Vardenk PWA (from `www/`)
 *   - `/icons/`, `/assets/`, `/favicon.ico`
 *   - `.nojekyll` & `_headers` (strict CSP + security headers)
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const PUBLIC_CONFIG_PATH = path.join(ROOT_DIR, 'public-config.json');
const SOURCE_HTML_PATH = path.join(ROOT_DIR, 'kisisel_muhasebe.html');
const PKG_JSON_PATH = path.join(ROOT_DIR, 'package.json');
const SITE_SRC_DIR = path.join(ROOT_DIR, 'site');
const WEB_MOBILE_DIR = path.join(ROOT_DIR, 'web-mobile');
const VENDOR_DIR = path.join(ROOT_DIR, 'vendor');
const WWW_DIR = path.join(ROOT_DIR, 'www');
const SYNC_WEB_SCRIPT = path.join(ROOT_DIR, 'scripts', 'sync-web.mjs');
const DEFAULT_OUT_DIR = path.join(ROOT_DIR, 'dist', 'public-site');

export const DEFAULT_PUBLIC_CONFIG = Object.freeze({
  brandName: 'Vardenk',
  version: '8.0.0',
  publicWebUrl: 'https://treapertr.github.io/Vardenk/',
  githubRepo: 'TReaperTR/Vardenk',
  supportUrl: 'https://github.com/TReaperTR/Vardenk/issues',
  supportEmail: 'destek@vardenk.app',
  cloudRelayDefaultUrl: '',
  legalJurisdiction: 'Türkiye (KVKK 6698)'
});

const TEMPLATE_EXTS = new Set(['.html', '.xml', '.txt', '.json', '.css', '.js', '.svg']);
const DISALLOWED_EMOJI_RX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu;

export function findDisallowedEmojis(text) {
  const hits = [];
  const str = String(text ?? '');
  DISALLOWED_EMOJI_RX.lastIndex = 0;
  let match;
  while ((match = DISALLOWED_EMOJI_RX.exec(str)) !== null) {
    hits.push({ char: match[0], index: match.index });
  }
  return hits;
}

function normalizeBaseUrl(url) {
  const clean = String(url || DEFAULT_PUBLIC_CONFIG.publicWebUrl).trim();
  return clean.endsWith('/') ? clean : `${clean}/`;
}

export function loadPublicConfig(configPath = PUBLIC_CONFIG_PATH) {
  let fileConf = {};
  if (fs.existsSync(configPath)) {
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      fileConf = parsed;
    }
  }
  const merged = {
    ...DEFAULT_PUBLIC_CONFIG,
    ...fileConf
  };
  merged.publicWebUrl = normalizeBaseUrl(merged.publicWebUrl);
  return merged;
}

function getLatestMtimeMs(targetPath, ignoreNames = new Set()) {
  if (!fs.existsSync(targetPath)) return 0;
  const stat = fs.statSync(targetPath);
  if (stat.isFile()) return stat.mtimeMs;
  if (!stat.isDirectory()) return 0;
  let latest = 0;
  for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
    if (ignoreNames.has(entry.name)) continue;
    const childPath = path.join(targetPath, entry.name);
    const childTime = getLatestMtimeMs(childPath, ignoreNames);
    if (childTime > latest) latest = childTime;
  }
  return latest;
}

function isWwwFresh() {
  const required = [
    path.join(WWW_DIR, 'index.html'),
    path.join(WWW_DIR, 'manifest.json'),
    path.join(WWW_DIR, 'sw.js'),
    path.join(WWW_DIR, 'privacy.html'),
    path.join(WWW_DIR, 'vendor', 'app-tailwind.css'),
    path.join(WWW_DIR, 'vendor', 'fonts.css')
  ];
  for (const file of required) {
    if (!fs.existsSync(file)) return false;
  }
  const wwwMtime = fs.statSync(path.join(WWW_DIR, 'index.html')).mtimeMs;
  const sourceTimes = [
    getLatestMtimeMs(SOURCE_HTML_PATH),
    getLatestMtimeMs(PKG_JSON_PATH),
    getLatestMtimeMs(WEB_MOBILE_DIR),
    getLatestMtimeMs(VENDOR_DIR, new Set(['app-tailwind.css']))
  ];
  const latestSource = Math.max(...sourceTimes);
  return wwwMtime >= latestSource;
}

function ensureWwwFresh({ forceSync = false } = {}) {
  if (forceSync || !isWwwFresh()) {
    console.log('[build-public-site] Syncing www/ via scripts/sync-web.mjs...');
    execFileSync(process.execPath, [SYNC_WEB_SCRIPT], {
      cwd: ROOT_DIR,
      stdio: 'inherit'
    });
  }
}

function renderTemplate(content, config, tourOnly = false) {
  const replacements = {
    '{{PORTAL_LINKS}}': tourOnly ? '' : '<a href="./app/">Uygulamayı aç</a><a href="./download.html">İndir</a><a href="./support.html">Destek</a><a href="./terms.html">Koşullar</a>',
    '{{BRAND_NAME}}': String(config.brandName),
    '{{VERSION}}': String(config.version),
    '{{PUBLIC_WEB_URL}}': String(config.publicWebUrl),
    '{{GITHUB_REPO}}': String(config.githubRepo),
    '{{SUPPORT_URL}}': String(config.supportUrl),
    '{{SUPPORT_EMAIL}}': String(config.supportEmail),
    '{{CLOUD_RELAY_URL}}': String(config.cloudRelayDefaultUrl || ''),
    '{{LEGAL_JURISDICTION}}': String(config.legalJurisdiction)
  };
  let out = content;
  for (const [token, value] of Object.entries(replacements)) {
    out = out.split(token).join(value);
  }
  return out;
}

function copyDirectory(srcDir, destDir, transformTextFn = null) {
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDirectory(srcPath, destPath, transformTextFn);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (transformTextFn && TEMPLATE_EXTS.has(ext)) {
        const raw = fs.readFileSync(srcPath, 'utf8');
        fs.writeFileSync(destPath, transformTextFn(raw, srcPath), 'utf8');
      } else {
        fs.copyFileSync(srcPath, destPath);
      }
    }
  }
}

function collectFilesRecursive(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectFilesRecursive(full));
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out;
}

function buildHeadersFileContent() {
  const csp = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://www.google.com https://*.gstatic.com",
    "font-src 'self' data:",
    "connect-src 'self' https: http://127.0.0.1:* http://localhost:* http://192.168.*:* http://10.*:*",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'"
  ].join('; ');

  return [
    '/*',
    '  X-Frame-Options: DENY',
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: no-referrer',
    '  Permissions-Policy: geolocation=(), microphone=(), payment=(), usb=()',
    '  Cross-Origin-Opener-Policy: same-origin-allow-popups',
    '  Cross-Origin-Resource-Policy: same-origin',
    '  Strict-Transport-Security: max-age=31536000; includeSubDomains',
    `  Content-Security-Policy: ${csp}`,
    '',
    '/app/sw.js',
    '  Cache-Control: no-cache',
    '',
    '/app/vendor/*',
    '  Cache-Control: public, max-age=31536000, immutable',
    '',
    '/assets/*',
    '  Cache-Control: public, max-age=31536000, immutable',
    '',
    '/icons/*',
    '  Cache-Control: public, max-age=31536000, immutable',
    ''
  ].join('\n');
}

function assertZeroRemoteAssetTags(html, label) {
  const remoteScripts = html.match(/<script\b[^>]*\bsrc\s*=\s*["']\s*http[^"']*["'][^>]*>/gi) || [];
  if (remoteScripts.length > 0) {
    throw new Error(`${label} contains remote <script src="http..."> tags:\n${remoteScripts.join('\n')}`);
  }
  const remoteLinks = html.match(/<link\b[^>]*\bhref\s*=\s*["']\s*http[^"']*["'][^>]*>/gi) || [];
  if (remoteLinks.length > 0) {
    // Allow canonical/meta links, reject remote stylesheets/scripts/fonts/icons
    const disallowedRemoteLinks = remoteLinks.filter((tag) => !/\brel\s*=\s*["']canonical["']/i.test(tag));
    if (disallowedRemoteLinks.length > 0) {
      throw new Error(`${label} contains remote <link href="http..."> tags:\n${disallowedRemoteLinks.join('\n')}`);
    }
  }
}

function verifyBuildOutputs(outDir) {
  const requiredOutputs = [
    'index.html',
    'download.html',
    'terms.html',
    'support.html',
    'privacy.html',
    'robots.txt',
    'sitemap.xml',
    '.nojekyll',
    '_headers',
    'favicon.ico',
    path.join('app', 'index.html'),
    path.join('app', 'manifest.json'),
    path.join('app', 'sw.js'),
    path.join('icons', 'icon-192.png'),
    path.join('assets', 'hero-vault-3d.webp')
  ];

  for (const rel of requiredOutputs) {
    const full = path.join(outDir, rel);
    if (!fs.existsSync(full)) {
      throw new Error(`Missing expected public-site output: ${rel}`);
    }
  }

  // 1. Verify packaged app HTML has zero remote script/link tags
  const appHtmlPath = path.join(outDir, 'app', 'index.html');
  const appHtml = fs.readFileSync(appHtmlPath, 'utf8');
  assertZeroRemoteAssetTags(appHtml, 'dist/public-site/app/index.html');

  // 2. Verify all public site HTML pages: zero remote assets, zero unreplaced tokens, zero alert/confirm/prompt, zero legacy brand text
  const publicHtmlFiles = ['index.html', 'download.html', 'terms.html', 'support.html', 'privacy.html'];
  for (const rel of publicHtmlFiles) {
    const full = path.join(outDir, rel);
    const content = fs.readFileSync(full, 'utf8');
    assertZeroRemoteAssetTags(content, `dist/public-site/${rel}`);

    const unresolved = content.match(/\{\{[A-Z0-9_]+\}\}/g);
    if (unresolved && unresolved.length > 0) {
      throw new Error(`Unreplaced template tokens in dist/public-site/${rel}: ${unresolved.join(', ')}`);
    }

    if (/\b(?:alert|confirm|prompt)\s*\(/.test(content)) {
      throw new Error(`Disallowed browser dialog call found in dist/public-site/${rel}`);
    }

    if (/BütçePro/i.test(content)) {
      throw new Error(`Legacy brand text "BütçePro" found in public page dist/public-site/${rel}`);
    }

    const emojiHits = findDisallowedEmojis(content);
    if (emojiHits.length > 0) {
      throw new Error(`Disallowed Unicode emojis in dist/public-site/${rel}: ${emojiHits.map((h) => h.char).join(' ')}`);
    }
  }

  // 3. Verify zero Unicode emojis across source site/ and scripts/build-public-site.mjs
  const checkedSourceFiles = [...collectFilesRecursive(SITE_SRC_DIR), __filename];
  for (const filePath of checkedSourceFiles) {
    const ext = path.extname(filePath).toLowerCase();
    if (!TEMPLATE_EXTS.has(ext) && ext !== '.mjs') continue;
    const text = fs.readFileSync(filePath, 'utf8');
    const hits = findDisallowedEmojis(text);
    if (hits.length > 0) {
      throw new Error(
        `Disallowed Unicode emojis in ${path.relative(ROOT_DIR, filePath)}: ${hits.map((h) => h.char).join(' ')}`
      );
    }
  }

  // 4. Verify sitemap and robots have no unreplaced tokens
  for (const rel of ['robots.txt', 'sitemap.xml']) {
    const text = fs.readFileSync(path.join(outDir, rel), 'utf8');
    if (/\{\{[A-Z0-9_]+\}\}/.test(text)) {
      throw new Error(`Unreplaced template tokens in dist/public-site/${rel}`);
    }
  }

  return checkedSourceFiles.length;
}

function copyTourResources(outDir) {
  fs.copyFileSync(path.join(WEB_MOBILE_DIR, 'icon.svg'), path.join(outDir, 'icon.svg'));
  copyDirectory(path.join(VENDOR_DIR, 'fonts'), path.join(outDir, 'vendor', 'fonts'));
  fs.copyFileSync(path.join(VENDOR_DIR, 'fonts.css'), path.join(outDir, 'vendor', 'fonts.css'));
}

// An independent allowlist for the public tour. No app bundle, service worker,
// installer links, user state or third-party assets are part of this target.
export function buildTour() {
  const config = loadPublicConfig();
  const outDir = path.join(ROOT_DIR, 'dist', 'tour');
  const siteText = file => renderTemplate(fs.readFileSync(path.join(SITE_SRC_DIR, file), 'utf8'), config, true);
  const page = siteText('index.html');
  assertZeroRemoteAssetTags(page, 'tour');
  if (/\{\{[A-Z0-9_]+\}\}|<form\b|(?:href|src)="\.\/(?:app\/|download\.html)/i.test(page)) {
    throw new Error('Unexpected application link, form or unexpanded token in product tour');
  }
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(outDir, 'media'), { recursive: true });
  const media = new Set(['ev-ve-dukkan.webp', 'vardenk.png']);
  for (const [, name] of page.matchAll(/data-(?:profile|shot)="([a-zA-Z]+)"/g)) media.add(name + '.png');
  for (const file of media) {
    fs.copyFileSync(path.join(SITE_SRC_DIR, 'media', file), path.join(outDir, 'media', file));
  }
  for (const file of ['tour.css', 'tour.js', 'robots.txt', 'index.html']) {
    fs.writeFileSync(path.join(outDir, file), siteText(file));
  }
  copyTourResources(outDir);
  fs.writeFileSync(path.join(outDir, '.nojekyll'), '');
  fs.writeFileSync(path.join(outDir, 'sitemap.xml'),
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>' +
    config.publicWebUrl + '</loc></url></urlset>\n');
  for (const [, file] of page.matchAll(/(?:href|src)="\.\/([^"]+)"/g)) {
    if (!fs.existsSync(path.join(outDir, file))) throw new Error('Missing local tour file: ' + file);
  }
  console.log('[tour] Built ' + media.size + ' images, local fonts and static tour in dist/tour');
}

export function buildPublicSite({
  outDir = DEFAULT_OUT_DIR,
  forceSync = false,
  skipSync = false
} = {}) {
  if (!fs.existsSync(SITE_SRC_DIR)) {
    throw new Error(`Missing source directory: ${SITE_SRC_DIR}`);
  }
  if (!fs.existsSync(path.join(WEB_MOBILE_DIR, 'privacy.html'))) {
    throw new Error(`Missing privacy policy source: ${path.join(WEB_MOBILE_DIR, 'privacy.html')}`);
  }

  const config = loadPublicConfig();

  if (!skipSync) {
    ensureWwwFresh({ forceSync });
  }

  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  // 1. Copy site/* with config placeholder injection
  copyDirectory(SITE_SRC_DIR, outDir, (raw) => renderTemplate(raw, config));
  copyTourResources(outDir);

  // 2. Copy privacy.html, icons/, assets/, favicon.ico from web-mobile/
  fs.copyFileSync(path.join(WEB_MOBILE_DIR, 'privacy.html'), path.join(outDir, 'privacy.html'));
  copyDirectory(path.join(WEB_MOBILE_DIR, 'icons'), path.join(outDir, 'icons'));
  copyDirectory(path.join(WEB_MOBILE_DIR, 'assets'), path.join(outDir, 'assets'));
  const icoPath = path.join(WEB_MOBILE_DIR, 'icons', 'butcepro.ico');
  if (fs.existsSync(icoPath)) {
    fs.copyFileSync(icoPath, path.join(outDir, 'favicon.ico'));
  }

  // 3. Copy full offline PWA www/ -> dist/public-site/app/
  copyDirectory(WWW_DIR, path.join(outDir, 'app'));

  // 4. Write GitHub Pages .nojekyll and Cloudflare Pages / Netlify _headers
  fs.writeFileSync(path.join(outDir, '.nojekyll'), '', 'utf8');
  fs.writeFileSync(path.join(outDir, '_headers'), buildHeadersFileContent(), 'utf8');

  // 5. Self-verify build outputs
  const checkedFiles = verifyBuildOutputs(outDir);

  const allFiles = collectFilesRecursive(outDir);
  let totalBytes = 0;
  for (const file of allFiles) {
    totalBytes += fs.statSync(file).size;
  }

  console.log(
    `[build-public-site] Built ${path.relative(ROOT_DIR, outDir)} (v${config.version}, ${allFiles.length} files, ${(totalBytes / 1024).toFixed(1)} KB, 0 remote tags, 0 emojis).`
  );

  return {
    ok: true,
    outDir,
    version: config.version,
    fileCount: allFiles.length,
    totalBytes,
    checkedFiles
  };
}

const isDirectExecution =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectExecution) {
  const forceSync = process.argv.includes('--force-sync');
  if (process.argv.includes('--tour-only')) buildTour();
  else buildPublicSite({ forceSync });
}
