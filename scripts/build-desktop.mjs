import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  cleanupSigningConfig,
  diagnoseSmartAppControlReadiness,
  resolveArtifactSigningConfig,
  resolveSigningConfig,
  signWindowsBinary,
  verifyAuthenticodeSignature
} from './sign-windows.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const WWW_INDEX = path.join(ROOT_DIR, 'www', 'index.html');
const CONFIG_YML = path.join(ROOT_DIR, 'electron-builder.yml');
const DIST_DESKTOP = path.join(ROOT_DIR, 'dist', 'desktop');
const PKG_JSON = path.join(ROOT_DIR, 'package.json');

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function verifyPeHeaderAndHash(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Expected desktop build output missing: ${filePath}`);
  }
  const stat = fs.statSync(filePath);
  if (stat.size < 1024 * 1024) {
    throw new Error(`Desktop binary unexpectedly small (${stat.size} bytes): ${filePath}`);
  }

  const fd = fs.openSync(filePath, 'r');
  const magic = Buffer.alloc(2);
  try {
    fs.readSync(fd, magic, 0, 2, 0);
  } finally {
    fs.closeSync(fd);
  }
  if (magic[0] !== 0x4d || magic[1] !== 0x5a) {
    throw new Error(`Invalid Windows PE 'MZ' header in ${filePath}`);
  }

  return { size: stat.size, sha256: sha256File(filePath) };
}

function findForbiddenUnpackedDirs(rootDir) {
  const hits = [];
  const stack = [rootDir];
  while (stack.length > 0) {
    const dir = stack.pop();
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.name === 'node_modules' || entry.name === '@capacitor') {
        hits.push(fullPath);
        continue;
      }
      stack.push(fullPath);
    }
  }
  return hits;
}

export function verifyCleanDesktopBundle(winUnpackedDir) {
  const resourcesDir = path.join(winUnpackedDir, 'resources');
  const appAsarPath = path.join(resourcesDir, 'app.asar');
  if (!fs.existsSync(appAsarPath)) {
    throw new Error(`[build-desktop] Missing resources/app.asar in ${winUnpackedDir}`);
  }

  const asarStat = fs.statSync(appAsarPath);
  const maxAsarBytes = 5 * 1024 * 1024;
  if (asarStat.size >= maxAsarBytes) {
    const mb = (asarStat.size / (1024 * 1024)).toFixed(2);
    throw new Error(`[build-desktop] resources/app.asar exceeds 5 MB clean-bundle limit (${mb} MB >= 5.00 MB): ${appAsarPath}`);
  }

  const unpackedRoot = path.join(resourcesDir, 'app.asar.unpacked');
  const unpackedNodeModules = path.join(unpackedRoot, 'node_modules');
  if (fs.existsSync(unpackedNodeModules)) {
    throw new Error(`[build-desktop] Forbidden resources/app.asar.unpacked/node_modules directory present: ${unpackedNodeModules}`);
  }

  if (fs.existsSync(unpackedRoot)) {
    const forbidden = findForbiddenUnpackedDirs(unpackedRoot);
    if (forbidden.length > 0) {
      throw new Error(`[build-desktop] Forbidden unpacked dependency directory found: ${forbidden.join(', ')}`);
    }
  }

  const mb = (asarStat.size / (1024 * 1024)).toFixed(2);
  console.log(`[build-desktop] Clean bundle gate PASSED: app.asar=${mb} MB, unpackedNodeModules=0`);
}

function main() {
  if (!fs.existsSync(WWW_INDEX)) {
    throw new Error(`Missing ${WWW_INDEX}. Run "node scripts/sync-web.mjs" first.`);
  }
  if (!fs.existsSync(CONFIG_YML)) {
    throw new Error(`Missing ${CONFIG_YML}.`);
  }

  const signLocal = process.argv.includes('--sign-local');
  const pkg = JSON.parse(fs.readFileSync(PKG_JSON, 'utf8'));
  const version = String(pkg.version || '5.1.0');
  const builderCli = path.join(ROOT_DIR, 'node_modules', 'electron-builder', 'cli.js');
  if (!fs.existsSync(builderCli)) {
    throw new Error(`Missing electron-builder CLI at ${builderCli}. Run "npm install" first.`);
  }

  const winUnpackedDir = path.join(DIST_DESKTOP, 'win-unpacked');
  if (fs.existsSync(winUnpackedDir)) {
    console.log('[build-desktop] Cleaning previous dist/desktop/win-unpacked to avoid MAX_PATH locks...');
    fs.rmSync(winUnpackedDir, { recursive: true, force: true });
  }

  const buildEnv = {
    ...process.env,
    CSC_IDENTITY_AUTO_DISCOVERY: 'false'
  };
  if (signLocal) {
    buildEnv.BUTCEPRO_LOCAL_SIGN = '1';
  }

  console.log('[build-desktop] Packaging Windows x64 NSIS + Portable + unpacked .exe (--publish never)...');
  execFileSync(
    process.execPath,
    [builderCli, '--win', '--x64', '--config', CONFIG_YML, '--publish', 'never'],
    {
      cwd: ROOT_DIR,
      stdio: 'inherit',
      env: buildEnv
    }
  );

  verifyCleanDesktopBundle(winUnpackedDir);

  const setupExe = path.join(DIST_DESKTOP, `Vardenk-Setup-${version}.exe`);
  const portableExe = path.join(DIST_DESKTOP, `Vardenk-${version}-Portable.exe`);
  const unpackedExe = path.join(DIST_DESKTOP, 'win-unpacked', 'Vardenk.exe');

  const signCfg = resolveSigningConfig({ allowLocal: signLocal });
  if (signCfg) {
    try {
      for (const targetExe of [setupExe, portableExe]) {
        if (fs.existsSync(targetExe)) {
          const signRes = signWindowsBinary(targetExe, signCfg);
          console.log(`[build-desktop] Signed ${path.basename(targetExe)} (${signCfg.source}): status=${signRes.status}`);
        }
      }
    } finally {
      cleanupSigningConfig(signCfg);
    }
  } else if (signLocal) {
    console.warn('[build-desktop] --sign-local requested, ancak certs/butcepro-local-codesign.pfx bulunamadı. Önce "npm run pc:cert:create" çalıştırın.');
  }

  const azureCfg = resolveArtifactSigningConfig();
  if (azureCfg && !signCfg) {
    console.log(
      `[build-desktop] Azure Artifact Signing yapilandirmasi algilandi (account=${azureCfg.account}, profile=${azureCfg.certProfile}); harici imzalama adimi icin hazir.`
    );
  }

  const outputs = [setupExe, portableExe, unpackedExe];
  const checksumLines = [];
  let sacBlockedCount = 0;

  console.log('\n[build-desktop] Verified Windows PE binaries:');
  for (const outPath of outputs) {
    const info = verifyPeHeaderAndHash(outPath);
    const sigInfo = verifyAuthenticodeSignature(outPath);
    const sacDiag = diagnoseSmartAppControlReadiness(outPath);
    if (!sacDiag.passesSmartAppControl) {
      sacBlockedCount += 1;
    }
    const mb = (info.size / (1024 * 1024)).toFixed(2);
    console.log(
      `  - ${path.relative(ROOT_DIR, outPath)} | ${info.size} bytes (${mb} MB) | MZ=OK | Sign=${sigInfo.status} | SAC=${sacDiag.passesSmartAppControl ? 'PASS' : 'BLOCKED'} | SHA-256: ${info.sha256}`
    );
    if (outPath === setupExe || outPath === portableExe) {
      checksumLines.push(`${info.sha256}  ${path.basename(outPath)}`);
    }
  }
  if (sacBlockedCount > 0) {
    console.log(
      '[build-desktop] Not: Imzasiz/oz-imzali .exe dosyalari Windows 11 Akilli Uygulama Denetimi tarafindan engellenebilir. Ucretsiz Microsoft Store paketi icin "npm run pc:msix" veya ayrintilar icin "node scripts/sign-windows.mjs --diagnose" calistirin.'
    );
  }

  const releaseMetaFiles = [
    path.join(DIST_DESKTOP, `Vardenk-Setup-${version}.exe.blockmap`),
    path.join(DIST_DESKTOP, 'latest.yml')
  ];
  for (const metaPath of releaseMetaFiles) {
    if (!fs.existsSync(metaPath)) {
      throw new Error(`Expected release metadata missing for SHA256SUMS.txt: ${metaPath}`);
    }
    const metaSha = sha256File(metaPath);
    const metaStat = fs.statSync(metaPath);
    checksumLines.push(`${metaSha}  ${path.basename(metaPath)}`);
    console.log(`  - ${path.relative(ROOT_DIR, metaPath)} | ${metaStat.size} bytes | SHA-256: ${metaSha}`);
  }

  const sumsPath = path.join(DIST_DESKTOP, 'SHA256SUMS.txt');
  fs.writeFileSync(sumsPath, `${checksumLines.join('\n')}\n`, 'utf8');
  console.log(`[build-desktop] Wrote ${path.relative(ROOT_DIR, sumsPath)}`);
}

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isEntrypoint) {
  main();
}
