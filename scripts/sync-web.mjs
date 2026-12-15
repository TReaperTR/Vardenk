import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { buildTailwindCss } from './build-tailwind.mjs';
import { syncCoreModules } from './sync-core-modules.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const SOURCE_HTML = path.join(ROOT_DIR, 'kisisel_muhasebe.html');
const VENDOR_DIR = path.join(ROOT_DIR, 'vendor');
const WEB_MOBILE_DIR = path.join(ROOT_DIR, 'web-mobile');
const WWW_DIR = path.join(ROOT_DIR, 'www');
const OUT_HTML = path.join(WWW_DIR, 'index.html');

const VENDOR_INTEGRITY = {
  'chart.umd.min.js': {
    minBytes: 150 * 1024,
    sha256: '74401d738dd3e03ee5dfb3b6841210fe2c4ead8a960c4011ca4ba0b78a9fd8f3'
  },
  'jsQR.js': {
    minBytes: 150 * 1024,
    sha256: 'bc40c8a15196236b2314db0856f72ca0b49980cd5413b8c852a7349f5fee0859'
  },
  'qrcode.js': {
    minBytes: 40 * 1024,
    sha256: '79ec86f82856005b1c887905cfccfcfbec3821ca61c7fd5a952faa5f778f791c'
  },
  'fonts.css': {
    minBytes: 1024
  },
  'fonts/plus-jakarta-sans-latin.woff2': {
    minBytes: 10 * 1024,
    magicAscii: 'wOF2'
  },
  'fonts/plus-jakarta-sans-latin-ext.woff2': {
    minBytes: 10 * 1024,
    magicAscii: 'wOF2'
  },
  'fonts/inter-latin.woff2': {
    minBytes: 10 * 1024,
    magicAscii: 'wOF2'
  },
  'fonts/inter-latin-ext.woff2': {
    minBytes: 10 * 1024,
    magicAscii: 'wOF2'
  },
  'app-tailwind.css': {
    minBytes: 15 * 1024
  }
};

const REQUIRED_WEB_MOBILE_FILES = [
  'native-runtime.js',
  'sw.js',
  'manifest.json',
  'mobile-safe-area.css',
  'privacy.html',
  path.join('icons', 'icon-192.png'),
  path.join('icons', 'icon-512.png'),
  path.join('icons', 'icon-maskable-512.png'),
  path.join('icons', 'butcepro.ico'),
  path.join('assets', 'hero-vault-3d.webp'),
  path.join('assets', 'afford-compass-3d.webp'),
  path.join('assets', 'esnaf-kasa-3d.webp'),
  path.join('assets', 'portfolio-gems-3d.webp'),
  path.join('assets', 'sync-orbit-3d.webp')
];

function ensureExists(filePath, label) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing required ${label}: ${filePath}`);
  }
}

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function verifyVendorIntegrity(tailwindResult) {
  const runtimeTailwindFiles = fs.readdirSync(VENDOR_DIR).filter((name) => /^tailwindcss.*\.js$/i.test(name));
  if (runtimeTailwindFiles.length > 0) {
    throw new Error(`Deprecated runtime Tailwind file(s) must be removed from vendor/: ${runtimeTailwindFiles.join(', ')}`);
  }
  for (const [name, spec] of Object.entries(VENDOR_INTEGRITY)) {
    const filePath = path.join(VENDOR_DIR, name);
    ensureExists(filePath, 'vendor file');
    const size = fs.statSync(filePath).size;
    if (size <= spec.minBytes) {
      throw new Error(`vendor/${name} is unexpectedly small (${size} bytes <= ${spec.minBytes})`);
    }
    if (spec.magicAscii) {
      const head = fs.readFileSync(filePath).subarray(0, spec.magicAscii.length).toString('ascii');
      if (head !== spec.magicAscii) {
        throw new Error(`vendor/${name} invalid signature (expected ${spec.magicAscii}, got ${head})`);
      }
    }
    if (name === 'fonts.css') {
      const fontsCss = fs.readFileSync(filePath, 'utf8');
      if (!fontsCss.includes('@font-face') || !fontsCss.includes('.woff2')) {
        throw new Error('vendor/fonts.css must declare local @font-face .woff2 rules');
      }
      if (/https?:\/\//i.test(fontsCss)) {
        throw new Error('vendor/fonts.css must contain zero remote http(s) URLs');
      }
    }
    const actualSha = sha256File(filePath);
    const expectedSha = spec.sha256 || (name === 'app-tailwind.css' && tailwindResult ? tailwindResult.sha256 : '');
    if (expectedSha && actualSha !== expectedSha) {
      throw new Error(`vendor/${name} SHA-256 mismatch (expected ${expectedSha}, got ${actualSha})`);
    }
  }
}

function copyDirectoryContents(srcDir, destDir, skipFileNames = null) {
  fs.mkdirSync(destDir, { recursive: true });
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    if (skipFileNames && skipFileNames.has(entry.name)) {
      continue;
    }
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDirectoryContents(srcPath, destPath, null);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function hasScriptTag(html, src) {
  const escaped = src.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`<script\\b[^>]*\\bsrc\\s*=\\s*["']${escaped}["']`, 'i').test(html);
}

function hasLinkTag(html, href) {
  const escaped = href.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`<link\\b[^>]*\\bhref\\s*=\\s*["']${escaped}["']`, 'i').test(html);
}

function transformHtml(rawHtml) {
  let html = rawHtml;

  // 1. Remove Google Fonts preconnect hints (never consume next line's indentation)
  html = html.replace(/^[ \t]*<link[^>]+href=["']https?:\/\/fonts\.(?:googleapis|gstatic)\.com[^"']*["'][^>]*rel=["']preconnect["'][^>]*>[ \t]*\r?\n?/gim, '');
  html = html.replace(/^[ \t]*<link[^>]+rel=["']preconnect["'][^>]+href=["']https?:\/\/fonts\.(?:googleapis|gstatic)\.com[^"']*["'][^>]*>[ \t]*\r?\n?/gim, '');

  // 2. Replace Google Fonts stylesheet link with local vendor/fonts.css
  const googleFontCssRegex = /<link[^>]+href=["']https?:\/\/fonts\.googleapis\.com\/css2[^"']*["'][^>]*>/i;
  if (googleFontCssRegex.test(html)) {
    html = html.replace(googleFontCssRegex, '<link rel="stylesheet" href="./vendor/fonts.css" />');
  } else if (!hasLinkTag(html, './vendor/fonts.css')) {
    html = html.replace(/<\/head>/i, '  <link rel="stylesheet" href="./vendor/fonts.css" />\n</head>');
  }

  // 3. Replace runtime Tailwind CDN/JIT script with prebuilt static vendor/app-tailwind.css
  const tailwindRegex = /<script[^>]+src=["']https?:\/\/cdn\.tailwindcss\.com\/[^"']*["'][^>]*>\s*<\/script>/i;
  if (tailwindRegex.test(html)) {
    html = html.replace(tailwindRegex, '<link rel="stylesheet" href="./vendor/app-tailwind.css" />');
  } else if (!hasLinkTag(html, './vendor/app-tailwind.css')) {
    throw new Error('Could not locate Tailwind script or static CSS link in kisisel_muhasebe.html');
  }

  // Strip inline tailwind.config = { ... } runtime block so removing JIT JS never throws ReferenceError
  html = html.replace(/^[ \t]*<script>\s*tailwind\.config\s*=\s*\{[\s\S]*?\};\s*<\/script>[ \t]*\r?\n?/im, '');

  // 4. Replace Chart.js CDN with local vendor/chart.umd.min.js
  const chartRegex = /<script[^>]+src=["']https?:\/\/cdn\.jsdelivr\.net\/npm\/chart\.js@4\.4\.1\/dist\/chart\.umd\.min\.js["'][^>]*>\s*<\/script>/i;
  if (chartRegex.test(html)) {
    html = html.replace(chartRegex, '<script src="./vendor/chart.umd.min.js"></script>');
  } else if (!hasScriptTag(html, './vendor/chart.umd.min.js')) {
    throw new Error('Could not locate Chart.js CDN <script> tag in kisisel_muhasebe.html');
  }

  // 5. Inject manifest.json and mobile-safe-area.css into <head> before </head>
  const headAdditions = [];
  if (!hasLinkTag(html, './manifest.json')) {
    headAdditions.push('  <link rel="manifest" href="./manifest.json" />');
  }
  if (!hasLinkTag(html, './mobile-safe-area.css')) {
    headAdditions.push('  <link rel="stylesheet" href="./mobile-safe-area.css" />');
  }
  if (headAdditions.length > 0) {
    if (!/<\/head>/i.test(html)) {
      throw new Error('Could not locate </head> in kisisel_muhasebe.html');
    }
    html = html.replace(/<\/head>/i, `${headAdditions.join('\n')}\n</head>`);
  }

  // 6. Inject deferred QR libraries and native-runtime.js before </body>
  const bodyScripts = [];
  if (!hasScriptTag(html, './vendor/qrcode.js')) {
    bodyScripts.push('  <script src="./vendor/qrcode.js" defer></script>');
  }
  if (!hasScriptTag(html, './vendor/jsQR.js')) {
    bodyScripts.push('  <script src="./vendor/jsQR.js" defer></script>');
  }
  if (!hasScriptTag(html, './native-runtime.js')) {
    bodyScripts.push('  <script src="./native-runtime.js"></script>');
  }
  if (bodyScripts.length > 0) {
    if (!/<\/body>/i.test(html)) {
      throw new Error('Could not locate </body> in kisisel_muhasebe.html');
    }
    html = html.replace(/<\/body>/i, `${bodyScripts.join('\n')}\n</body>`);
  }

  return html;
}

function assertOfflineHtml(html) {
  const remoteScriptMatches = html.match(/<script\b[^>]*\bsrc\s*=\s*["']\s*http[^"']*["'][^>]*>/gi) || [];
  if (remoteScriptMatches.length > 0) {
    throw new Error(`Remote <script src="http..."> tags remain in www/index.html:\n${remoteScriptMatches.join('\n')}`);
  }

  const remoteLinkMatches = html.match(/<link\b[^>]*\bhref\s*=\s*["']\s*http[^"']*["'][^>]*>/gi) || [];
  if (remoteLinkMatches.length > 0) {
    throw new Error(`Remote <link href="http..."> tags remain in www/index.html:\n${remoteLinkMatches.join('\n')}`);
  }

  if (/<script\b[^>]*\bsrc\s*=\s*["'][^"']*tailwindcss[^"']*\.js["']/i.test(html)) {
    throw new Error('Runtime Tailwind JIT script should not be referenced in www/index.html');
  }

  const requiredLinkRefs = [
    './vendor/app-tailwind.css',
    './vendor/fonts.css',
    './manifest.json',
    './mobile-safe-area.css'
  ];
  for (const ref of requiredLinkRefs) {
    if (!hasLinkTag(html, ref)) {
      throw new Error(`Expected offline <link> missing from www/index.html: ${ref}`);
    }
  }

  const requiredScriptRefs = [
    './vendor/chart.umd.min.js',
    './vendor/qrcode.js',
    './vendor/jsQR.js',
    './native-runtime.js'
  ];
  for (const ref of requiredScriptRefs) {
    if (!hasScriptTag(html, ref)) {
      throw new Error(`Expected offline <script> missing from www/index.html: ${ref}`);
    }
  }
}

function assertWebMobileParity() {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
  const expectedVersion = String(pkg.version || '8.0.0');
  const expectedShellCache = `butcepro-shell-v${expectedVersion}`;
  const swText = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'sw.js'), 'utf8');
  if (!swText.includes(`'${expectedShellCache}'`)) {
    throw new Error(`web-mobile/sw.js CACHE_NAME must be '${expectedShellCache}'`);
  }
  if (!swText.includes("'./vendor/app-tailwind.css'") || /tailwindcss[^'"]*\.js/i.test(swText)) {
    throw new Error('web-mobile/sw.js SHELL_ASSETS must cache ./vendor/app-tailwind.css without runtime Tailwind JS');
  }
  const privacyText = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'privacy.html'), 'utf8');
  if (!privacyText.includes(expectedVersion)) {
    throw new Error(`web-mobile/privacy.html must be aligned to v${expectedVersion}`);
  }
  const requiredAssets = [
    'hero-vault-3d.webp',
    'afford-compass-3d.webp',
    'esnaf-kasa-3d.webp',
    'portfolio-gems-3d.webp',
    'sync-orbit-3d.webp'
  ];
  const MAX_SINGLE_WEBP_BYTES = 65 * 1024;
  const MAX_TOTAL_WEBP_BYTES = 240 * 1024;
  let totalWebpBytes = 0;
  for (const assetName of requiredAssets) {
    const assetPath = path.join(WEB_MOBILE_DIR, 'assets', assetName);
    const buf = fs.readFileSync(assetPath);
    if (buf.length < 16 || buf.subarray(0, 4).toString('ascii') !== 'RIFF' || buf.subarray(8, 12).toString('ascii') !== 'WEBP') {
      throw new Error(`web-mobile/assets/${assetName} must have valid RIFF/WEBP header`);
    }
    if (buf.length >= MAX_SINGLE_WEBP_BYTES) {
      throw new Error(`web-mobile/assets/${assetName} exceeds single-asset budget (${buf.length} >= ${MAX_SINGLE_WEBP_BYTES})`);
    }
    totalWebpBytes += buf.length;
    if (!swText.includes(`./assets/${assetName}`)) {
      throw new Error(`web-mobile/sw.js must precache ./assets/${assetName}`);
    }
  }
  if (totalWebpBytes >= MAX_TOTAL_WEBP_BYTES) {
    throw new Error(`Total web-mobile/assets/*.webp size exceeds budget (${totalWebpBytes} >= ${MAX_TOTAL_WEBP_BYTES})`);
  }
  for (const fontName of [
    'plus-jakarta-sans-latin.woff2',
    'plus-jakarta-sans-latin-ext.woff2',
    'inter-latin.woff2',
    'inter-latin-ext.woff2'
  ]) {
    if (!swText.includes(`./vendor/fonts/${fontName}`)) {
      throw new Error(`web-mobile/sw.js must precache ./vendor/fonts/${fontName}`);
    }
  }
}

function main() {
  ensureExists(SOURCE_HTML, 'source HTML');
  syncCoreModules();
  for (const name of REQUIRED_WEB_MOBILE_FILES) {
    ensureExists(path.join(WEB_MOBILE_DIR, name), 'web-mobile file');
  }
  assertWebMobileParity();

  const tailwindResult = buildTailwindCss();
  verifyVendorIntegrity(tailwindResult);

  fs.rmSync(WWW_DIR, { recursive: true, force: true });
  fs.mkdirSync(WWW_DIR, { recursive: true });

  copyDirectoryContents(VENDOR_DIR, path.join(WWW_DIR, 'vendor'));
  copyDirectoryContents(WEB_MOBILE_DIR, WWW_DIR);

  const icoSrc = path.join(WEB_MOBILE_DIR, 'icons', 'butcepro.ico');
  const faviconDest = path.join(WWW_DIR, 'favicon.ico');
  fs.copyFileSync(icoSrc, faviconDest);

  ensureExists(path.join(WWW_DIR, 'privacy.html'), 'synced privacy.html');
  ensureExists(path.join(WWW_DIR, 'vendor', 'app-tailwind.css'), 'synced vendor/app-tailwind.css');
  ensureExists(path.join(WWW_DIR, 'vendor', 'fonts', 'plus-jakarta-sans-latin.woff2'), 'synced plus-jakarta-sans-latin.woff2');
  ensureExists(path.join(WWW_DIR, 'vendor', 'fonts', 'plus-jakarta-sans-latin-ext.woff2'), 'synced plus-jakarta-sans-latin-ext.woff2');
  ensureExists(path.join(WWW_DIR, 'vendor', 'fonts', 'inter-latin.woff2'), 'synced inter-latin.woff2');
  ensureExists(path.join(WWW_DIR, 'vendor', 'fonts', 'inter-latin-ext.woff2'), 'synced inter-latin-ext.woff2');
  ensureExists(path.join(WWW_DIR, 'assets', 'hero-vault-3d.webp'), 'synced hero-vault-3d.webp');
  ensureExists(path.join(WWW_DIR, 'assets', 'afford-compass-3d.webp'), 'synced afford-compass-3d.webp');
  ensureExists(path.join(WWW_DIR, 'assets', 'esnaf-kasa-3d.webp'), 'synced esnaf-kasa-3d.webp');
  ensureExists(path.join(WWW_DIR, 'assets', 'portfolio-gems-3d.webp'), 'synced portfolio-gems-3d.webp');
  ensureExists(path.join(WWW_DIR, 'assets', 'sync-orbit-3d.webp'), 'synced sync-orbit-3d.webp');
  ensureExists(path.join(WWW_DIR, 'icons', 'icon-192.png'), 'synced icon-192.png');
  ensureExists(path.join(WWW_DIR, 'icons', 'icon-512.png'), 'synced icon-512.png');
  ensureExists(path.join(WWW_DIR, 'icons', 'icon-maskable-512.png'), 'synced icon-maskable-512.png');
  ensureExists(path.join(WWW_DIR, 'icons', 'butcepro.ico'), 'synced butcepro.ico');
  ensureExists(faviconDest, 'synced favicon.ico');

  const sourceHtml = fs.readFileSync(SOURCE_HTML, 'utf8');
  const transformedHtml = transformHtml(sourceHtml);
  assertOfflineHtml(transformedHtml);

  fs.writeFileSync(OUT_HTML, transformedHtml, 'utf8');

  const outStat = fs.statSync(OUT_HTML);
  console.log(`[sync-web] Built ${path.relative(ROOT_DIR, OUT_HTML)} (${(outStat.size / 1024).toFixed(1)} KB) with static app-tailwind.css and 0 remote script/link tags.`);
}

main();
