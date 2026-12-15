#!/usr/bin/env node
/**
 * Vardenk Chromium UI/UX Audit Runner (v4.3.0)
 * Launches Electron in headless --ui-audit mode at 390x844 (mobile) and 1440x900 (desktop),
 * verifies all 12 main tabs + 4 settings subtabs render with 0 JS/console errors, 0 warnings, and 0px horizontal overflow.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const WWW_INDEX = path.join(ROOT_DIR, 'www', 'index.html');
const UNPACKED_EXE_CANDIDATES = [
  path.join(ROOT_DIR, 'dist', 'desktop', 'win-unpacked', 'Vardenk.exe'),
  path.join(ROOT_DIR, 'dist', 'desktop', 'win-unpacked', 'ButcePro.exe')
];
const UNPACKED_ASAR = path.join(ROOT_DIR, 'dist', 'desktop', 'win-unpacked', 'resources', 'app.asar');

function getMtimeMs(filePath) {
  try {
    return fs.statSync(filePath).mtimeMs;
  } catch (_) {
    return 0;
  }
}

function findUnpackedExe() {
  return UNPACKED_EXE_CANDIDATES.find((candidate) => fs.existsSync(candidate)) || '';
}

function isUnpackedExeFresh(unpackedExe) {
  if (!unpackedExe || !fs.existsSync(unpackedExe) || !fs.existsSync(UNPACKED_ASAR)) {
    return false;
  }
  const asarMtime = getMtimeMs(UNPACKED_ASAR);
  const exeMtime = getMtimeMs(unpackedExe);
  const packageTime = Math.max(asarMtime, exeMtime);
  const sourceTimes = [
    getMtimeMs(WWW_INDEX),
    getMtimeMs(path.join(ROOT_DIR, 'desktop', 'electron-main.cjs')),
    getMtimeMs(path.join(ROOT_DIR, 'desktop', 'preload.cjs')),
    getMtimeMs(path.join(ROOT_DIR, 'desktop', 'updater.cjs')),
    getMtimeMs(path.join(ROOT_DIR, 'desktop', 'sqlite-db.cjs')),
    getMtimeMs(path.join(ROOT_DIR, 'desktop', 'vault.cjs')),
    getMtimeMs(path.join(ROOT_DIR, 'vendor', 'app-tailwind.css')),
    getMtimeMs(path.join(ROOT_DIR, 'vendor', 'fonts.css')),
    getMtimeMs(path.join(ROOT_DIR, 'vendor', 'fonts', 'plus-jakarta-sans-latin.woff2')),
    getMtimeMs(path.join(ROOT_DIR, 'vendor', 'fonts', 'plus-jakarta-sans-latin-ext.woff2')),
    getMtimeMs(path.join(ROOT_DIR, 'vendor', 'fonts', 'inter-latin.woff2')),
    getMtimeMs(path.join(ROOT_DIR, 'vendor', 'fonts', 'inter-latin-ext.woff2')),
    getMtimeMs(path.join(ROOT_DIR, 'web-mobile', 'mobile-safe-area.css')),
    getMtimeMs(path.join(ROOT_DIR, 'web-mobile', 'assets', 'hero-vault-3d.webp')),
    getMtimeMs(path.join(ROOT_DIR, 'web-mobile', 'assets', 'afford-compass-3d.webp')),
    getMtimeMs(path.join(ROOT_DIR, 'web-mobile', 'assets', 'esnaf-kasa-3d.webp')),
    getMtimeMs(path.join(ROOT_DIR, 'web-mobile', 'assets', 'portfolio-gems-3d.webp')),
    getMtimeMs(path.join(ROOT_DIR, 'web-mobile', 'assets', 'sync-orbit-3d.webp'))
  ];
  return packageTime >= Math.max(...sourceTimes);
}

function resolveRunnerCommand(args) {
  const forceElectron = args.includes('--electron');
  const require = createRequire(import.meta.url);
  const unpackedExe = findUnpackedExe();
  if (!forceElectron && isUnpackedExeFresh(unpackedExe)) {
    return {
      cmd: unpackedExe,
      cmdArgs: ['--ui-audit'],
      mode: 'packaged-unpacked'
    };
  }
  const electronBin = require('electron');
  return {
    cmd: electronBin,
    cmdArgs: ['.', '--ui-audit'],
    mode: 'local-electron'
  };
}

function main() {
  if (!fs.existsSync(WWW_INDEX)) {
    console.error('[ui-audit] Missing www/index.html. Run "node scripts/sync-web.mjs" first.');
    process.exit(1);
  }

  const cliArgs = process.argv.slice(2);
  const runner = resolveRunnerCommand(cliArgs);
  console.log(`[ui-audit] Mode: ${runner.mode} -> ${path.relative(ROOT_DIR, runner.cmd) || runner.cmd} ${runner.cmdArgs.join(' ')}`);

  const cleanEnv = { ...process.env };
  delete cleanEnv.ELECTRON_RUN_AS_NODE;

  const res = spawnSync(runner.cmd, runner.cmdArgs, {
    cwd: ROOT_DIR,
    env: cleanEnv,
    encoding: 'utf8',
    timeout: 60000
  });

  if (res.stdout) process.stdout.write(res.stdout);
  if (res.stderr) process.stderr.write(res.stderr);

  if (res.error) {
    console.error(`[ui-audit] Spawn error: ${res.error.message}`);
    process.exit(1);
  }

  const outText = String(res.stdout || '');
  const match = outText.match(/\[desktop-ui-audit\]\s+OK\s+(\{.*\})/);
  if (res.status !== 0 || !match) {
    console.error(`[ui-audit] FAILED (exit=${res.status}).`);
    process.exit(1);
  }

  let summary;
  try {
    summary = JSON.parse(match[1]);
  } catch (err) {
    console.error(`[ui-audit] Invalid JSON summary: ${err.message}`);
    process.exit(1);
  }

  if (
    summary.errorsCount !== 0 ||
    Number(summary.warningsCount || 0) !== 0 ||
    summary.maxOverflowPx > 0 ||
    Number(summary.totalChecks || 0) < 24
  ) {
    console.error('[ui-audit] Audit threshold failed:', JSON.stringify(summary));
    process.exit(1);
  }

  console.log(`[ui-audit] PASSED (${summary.totalChecks} views, maxOverflow=${summary.maxOverflowPx}px, errors=${summary.errorsCount}, warnings=${summary.warningsCount}).`);
}

main();
