'use strict';

const fs = require('node:fs');
const path = require('node:path');

module.exports = async function afterPack(context) {
  if (!context || context.electronPlatformName !== 'win32') {
    return;
  }

  const rootDir = path.resolve(__dirname, '..');
  const iconPath = path.join(rootDir, 'web-mobile', 'icons', 'butcepro.ico');
  const pkgPath = path.join(rootDir, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const version = String(pkg.version || '2.1.0');

  if (!fs.existsSync(iconPath)) {
    throw new Error(`[desktop-after-pack] Missing icon file: ${iconPath}`);
  }

  const productFilename = context.packager && context.packager.appInfo
    ? context.packager.appInfo.productFilename
    : 'Vardenk';
  let exePath = path.join(context.appOutDir, `${productFilename}.exe`);

  if (!fs.existsSync(exePath)) {
    const fallbackCandidates = ['Vardenk.exe', 'ButcePro.exe'];
    for (const name of fallbackCandidates) {
      const candidate = path.join(context.appOutDir, name);
      if (fs.existsSync(candidate)) {
        exePath = candidate;
        break;
      }
    }
  }

  if (!fs.existsSync(exePath)) {
    const exeFile = fs.readdirSync(context.appOutDir).find((f) => f.toLowerCase().endsWith('.exe'));
    if (exeFile) {
      exePath = path.join(context.appOutDir, exeFile);
    }
  }

  if (!fs.existsSync(exePath)) {
    throw new Error(`[desktop-after-pack] Could not find target .exe in ${context.appOutDir}`);
  }

  const { rcedit } = await import('rcedit');
  await rcedit(exePath, {
    icon: iconPath,
    'file-version': version,
    'product-version': version,
    'version-string': {
      ProductName: 'Vardenk',
      FileDescription: 'Vardenk — Kişisel Finans Masaüstü Uygulaması',
      CompanyName: 'Vardenk',
      InternalName: 'Vardenk',
      OriginalFilename: 'Vardenk.exe'
    }
  });

  console.log(`[desktop-after-pack] Embedded icon & PE metadata v${version} into ${path.basename(exePath)}`);

  const { resolveSigningConfig, signWindowsBinary, cleanupSigningConfig } = await import('./sign-windows.mjs');
  const signCfg = resolveSigningConfig({ allowLocal: process.env.BUTCEPRO_LOCAL_SIGN === '1' });
  if (signCfg) {
    try {
      const signRes = signWindowsBinary(exePath, signCfg);
      console.log(`[desktop-after-pack] Signed ${path.basename(exePath)} (${signCfg.source}): status=${signRes.status}`);
    } finally {
      cleanupSigningConfig(signCfg);
    }
  }
};
