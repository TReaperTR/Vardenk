import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { verifyCleanDesktopBundle } from './build-desktop.mjs';
import { generateStoreAssets, STORE_ASSET_SPECS } from './generate-store-assets.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const WWW_INDEX = path.join(ROOT_DIR, 'www', 'index.html');
const STORE_CONFIG_YML = path.join(ROOT_DIR, 'electron-builder.store.yml');
const STORE_ASSETS_DIR = path.join(ROOT_DIR, 'build', 'appx');
const DIST_STORE = path.join(ROOT_DIR, 'dist', 'store');
const PKG_JSON = path.join(ROOT_DIR, 'package.json');

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

export function resolveMsixIdentityConfig(env = process.env) {
  const rawIdentity = String(env.MSIX_IDENTITY_NAME || '').trim();
  const rawPublisher = String(env.MSIX_PUBLISHER || '').trim();
  const rawPublisherDisplay = String(env.MSIX_PUBLISHER_DISPLAY_NAME || '').trim();
  const hasPartnerCenterIdentity = Boolean(rawIdentity && rawPublisher);

  return {
    identityName: rawIdentity || 'Vardenk.Vardenk',
    publisher: rawPublisher || 'CN=Vardenk',
    publisherDisplayName: rawPublisherDisplay || 'Vardenk',
    isPreviewIdentity: !hasPartnerCenterIdentity
  };
}

export function verifyAppxArchive(filePath) {
  if (!filePath || !fs.existsSync(filePath)) {
    throw new Error(`[build-msix] Expected .appx output missing: ${filePath}`);
  }
  const stat = fs.statSync(filePath);
  if (stat.size < 1024 * 1024) {
    throw new Error(`[build-msix] .appx package unexpectedly small (${stat.size} bytes): ${filePath}`);
  }

  const fd = fs.openSync(filePath, 'r');
  const magic = Buffer.alloc(2);
  try {
    fs.readSync(fd, magic, 0, 2, 0);
  } finally {
    fs.closeSync(fd);
  }
  if (magic[0] !== 0x50 || magic[1] !== 0x4b) {
    throw new Error(`[build-msix] Invalid ZIP 'PK' header in ${filePath}`);
  }

  return { size: stat.size, sha256: sha256File(filePath) };
}

function ensureStoreAssetsExist(forceRegen = false) {
  const missing = STORE_ASSET_SPECS.filter(
    (spec) => !fs.existsSync(path.join(STORE_ASSETS_DIR, spec.file))
  );
  if (forceRegen || missing.length > 0) {
    console.log(
      `[build-msix] Generating Microsoft Store visual tiles in build/appx/ (${missing.length} missing)...`
    );
    generateStoreAssets({ outDir: STORE_ASSETS_DIR });
  }
}

export function buildMsixPackage(options = {}) {
  if (!fs.existsSync(WWW_INDEX)) {
    throw new Error(`Missing ${WWW_INDEX}. Run "node scripts/sync-web.mjs" first.`);
  }
  if (!fs.existsSync(STORE_CONFIG_YML)) {
    throw new Error(`Missing ${STORE_CONFIG_YML}.`);
  }

  const builderCli = path.join(ROOT_DIR, 'node_modules', 'electron-builder', 'cli.js');
  if (!fs.existsSync(builderCli)) {
    throw new Error(`Missing electron-builder CLI at ${builderCli}. Run "npm install" first.`);
  }

  ensureStoreAssetsExist(Boolean(options.regenAssets) || process.argv.includes('--regen-assets'));

  const pkg = JSON.parse(fs.readFileSync(PKG_JSON, 'utf8'));
  const version = String(pkg.version || '5.1.0');
  const identity = resolveMsixIdentityConfig(options.env || process.env);

  if (identity.isPreviewIdentity) {
    console.log(
      '[build-msix] MSIX_IDENTITY_NAME / MSIX_PUBLISHER tanimli degil; yerel onizleme kimligi kullaniliyor ' +
      `(${identity.identityName} / ${identity.publisher} / ${identity.publisherDisplayName}). ` +
      'Microsoft Partner Center uzerine yuklendiginde Microsoft kendi kok sertifikasiyla paketi ucretsiz otomatik imzalar (Windows 11 Smart App Control uyumlu).'
    );
  } else {
    console.log(
      `[build-msix] Partner Center Store kimligi aktif: identityName=${identity.identityName}, publisher=${identity.publisher}, publisherDisplayName=${identity.publisherDisplayName}`
    );
  }

  const winUnpackedDir = path.join(DIST_STORE, 'win-unpacked');
  if (fs.existsSync(winUnpackedDir)) {
    console.log('[build-msix] Cleaning previous dist/store/win-unpacked...');
    fs.rmSync(winUnpackedDir, { recursive: true, force: true });
  }

  const buildEnv = {
    ...process.env,
    CSC_IDENTITY_AUTO_DISCOVERY: 'false'
  };

  const cliArgs = [
    builderCli,
    '--win',
    'appx',
    '--x64',
    '--config',
    STORE_CONFIG_YML,
    '--publish',
    'never',
    `-c.appx.identityName=${identity.identityName}`,
    `-c.appx.publisher=${identity.publisher}`,
    `-c.appx.publisherDisplayName=${identity.publisherDisplayName}`
  ];

  console.log('[build-msix] Packaging Microsoft Store Windows x64 .appx (--publish never)...');
  execFileSync(process.execPath, cliArgs, {
    cwd: ROOT_DIR,
    stdio: 'inherit',
    env: buildEnv
  });

  verifyCleanDesktopBundle(winUnpackedDir);

  let appxPath = path.join(DIST_STORE, `Vardenk-Store-${version}-x64.appx`);
  if (!fs.existsSync(appxPath) && fs.existsSync(DIST_STORE)) {
    const found = fs.readdirSync(DIST_STORE).find((name) => name.toLowerCase().endsWith('.appx'));
    if (found) {
      appxPath = path.join(DIST_STORE, found);
    }
  }

  const verified = verifyAppxArchive(appxPath);
  const mb = (verified.size / (1024 * 1024)).toFixed(2);
  console.log(
    `[build-msix] Verified .appx archive: ${path.relative(ROOT_DIR, appxPath)} | ${verified.size} bytes (${mb} MB) | PK=OK | SHA-256: ${verified.sha256}`
  );

  const sumsPath = path.join(DIST_STORE, 'SHA256SUMS.txt');
  fs.writeFileSync(sumsPath, `${verified.sha256}  ${path.basename(appxPath)}\n`, 'utf8');
  console.log(`[build-msix] Wrote ${path.relative(ROOT_DIR, sumsPath)}`);

  return {
    appxPath,
    sumsPath,
    size: verified.size,
    sha256: verified.sha256,
    identity
  };
}

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isEntrypoint) {
  buildMsixPackage();
}
