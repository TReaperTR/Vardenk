import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const PKG_JSON = path.join(ROOT_DIR, 'package.json');

function getDesktopDir() {
  if (process.platform === 'win32') {
    try {
      const out = execFileSync(
        'powershell.exe',
        ['-NoProfile', '-Command', "[Environment]::GetFolderPath('Desktop')"],
        { encoding: 'utf8' }
      ).trim();
      if (out && fs.existsSync(out)) return out;
    } catch (_) {}
  }
  return path.join(os.homedir(), 'Desktop');
}

function escapePsSingleQuoted(value) {
  return String(value).replace(/'/g, "''");
}

function resolveVardenkExe() {
  let version = '2.5.0';
  try {
    const pkg = JSON.parse(fs.readFileSync(PKG_JSON, 'utf8'));
    if (pkg && pkg.version) version = String(pkg.version);
  } catch (_) {}

  const localAppData = process.env.LOCALAPPDATA || '';
  const candidates = [
    path.join(localAppData, 'Programs', 'Vardenk', 'Vardenk.exe'),
    path.join(ROOT_DIR, 'dist', 'desktop', 'win-unpacked', 'Vardenk.exe'),
    path.join(ROOT_DIR, 'dist', 'desktop', `Vardenk-${version}-Portable.exe`),
    path.join(localAppData, 'Programs', 'BütçePro', 'ButcePro.exe'),
    path.join(localAppData, 'Programs', 'ButcePro', 'ButcePro.exe'),
    path.join(ROOT_DIR, 'dist', 'desktop', 'win-unpacked', 'ButcePro.exe'),
    path.join(ROOT_DIR, 'dist', 'desktop', `ButcePro-${version}-Portable.exe`)
  ];

  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    'Vardenk.exe bulunamadi. Once "npm run pc:exe" calistirarak masaustu uygulamasini derleyin veya Vardenk-Setup ile kurulum yapin.'
  );
}

function cleanupLegacyShortcutIfOwned(desktopDir) {
  const legacyNames = ['BütçePro.lnk', 'ButcePro.lnk'];
  const normRoot = path.resolve(ROOT_DIR).toLowerCase();

  for (const name of legacyNames) {
    const legacyPath = path.join(desktopDir, name);
    if (!fs.existsSync(legacyPath)) continue;

    try {
      const inspectScript = [
        '$ws = New-Object -ComObject WScript.Shell;',
        `$s = $ws.CreateShortcut('${escapePsSingleQuoted(legacyPath)}');`,
        '[PSCustomObject]@{ Target = [string]$s.TargetPath; Work = [string]$s.WorkingDirectory } | ConvertTo-Json -Compress'
      ].join(' ');
      const raw = execFileSync(
        'powershell.exe',
        ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', inspectScript],
        { encoding: 'utf8' }
      ).trim();
      const parsed = JSON.parse(raw || '{}');
      const target = String(parsed.Target || '').toLowerCase();
      const work = String(parsed.Work || '').toLowerCase();
      const pointsToLegacyApp =
        target.includes(normRoot) ||
        work.includes(normRoot) ||
        /butcepro\.exe$/i.test(target) ||
        /\\programs\\(?:bütçepro|butcepro)\\/i.test(target);

      if (pointsToLegacyApp) {
        fs.unlinkSync(legacyPath);
        console.log(`[pc-shortcut] Removed legacy shortcut: ${legacyPath}`);
      }
    } catch (_) {}
  }
}

function main() {
  if (process.platform !== 'win32') {
    throw new Error('Desktop .lnk shortcut installer only runs on Windows.');
  }

  const exePath = resolveVardenkExe();
  const desktopDir = getDesktopDir();
  if (!fs.existsSync(desktopDir)) {
    fs.mkdirSync(desktopDir, { recursive: true });
  }

  cleanupLegacyShortcutIfOwned(desktopDir);

  const shortcutPath = path.join(desktopDir, 'Vardenk.lnk');
  const psScript = [
    '$ws = New-Object -ComObject WScript.Shell;',
    `$s = $ws.CreateShortcut('${escapePsSingleQuoted(shortcutPath)}');`,
    `$s.TargetPath = '${escapePsSingleQuoted(exePath)}';`,
    "$s.Arguments = '';",
    `$s.WorkingDirectory = '${escapePsSingleQuoted(path.dirname(exePath))}';`,
    `$s.IconLocation = '${escapePsSingleQuoted(exePath)},0';`,
    '$s.WindowStyle = 1;',
    "$s.Description = 'Vardenk - Kişisel Finans Masaüstü Uygulaması';",
    '$s.Save();'
  ].join(' ');

  execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psScript], {
    stdio: 'inherit'
  });

  if (!fs.existsSync(shortcutPath)) {
    throw new Error(`Failed to create shortcut at ${shortcutPath}`);
  }

  console.log(`[pc-shortcut] Linked Desktop shortcut ${shortcutPath} -> ${exePath}`);
}

main();
