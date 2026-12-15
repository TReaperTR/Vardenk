#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const ANDROID_DIR = path.join(ROOT_DIR, 'android');
const DIST_APK_DIR = path.join(ROOT_DIR, 'dist', 'apk');

const FORBIDDEN_STANDARD_MANIFEST_SYMBOLS = [
  'BIND_NOTIFICATION_LISTENER_SERVICE',
  'NotificationListenerService',
  'POST_NOTIFICATIONS',
  'REQUEST_IGNORE_BATTERY_OPTIMIZATIONS'
];

const FORBIDDEN_STANDARD_DEX_SYMBOLS = [
  'ButceProNotificationListener',
  'NotificationListenerService',
  'ACTION_NOTIFICATION_LISTENER_SETTINGS',
  'enabled_notification_listeners',
  'ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS',
  'isIgnoringBatteryOptimizations',
  'com.garanti.cepsubesi',
  '3d secure',
  'REQUEST_INSTALL_PACKAGES'
];

function printHelp() {
  console.log(`
Vardenk Android APK & AAB Builder

Usage:
  node scripts/build-apk.mjs [options]

Options:
  --debug        Build standard debug APK (dist/apk/Vardenk-debug.apk)
  --release      Build Play-Protect-safe standard release APK (dist/apk/Vardenk-android.apk)
  --full         Build full release APK with NotificationListener (dist/apk/Vardenk-full.apk)
  --aab          Build Play Store full release AAB (dist/apk/Vardenk-release.aab)
  --all          Build debug APK + standard release APK + full release APK + full release AAB
  --skip-sync    Skip sync-web.mjs and npx cap sync android
  --verify       Run tests/qa-verify.mjs before building
  -h, --help     Show this help message

Default (no --debug / --release / --full / --aab / --all): builds Standard Debug and Standard Release APKs.

Environment variables (optional for release signing):
  BUTCEPRO_KEYSTORE_PATH
  BUTCEPRO_KEYSTORE_PASSWORD
  BUTCEPRO_KEYSTORE_ALIAS (or BUTCEPRO_KEY_ALIAS)
  BUTCEPRO_KEY_PASSWORD
`.trim());
}

function parseArgs(argv) {
  let wantDebug = false;
  let wantRelease = false;
  let wantFull = false;
  let wantAab = false;
  let skipSync = false;
  let runVerify = false;

  for (const arg of argv) {
    if (arg === '--debug') wantDebug = true;
    else if (arg === '--release') wantRelease = true;
    else if (arg === '--full') wantFull = true;
    else if (arg === '--aab') wantAab = true;
    else if (arg === '--all') {
      wantDebug = true;
      wantRelease = true;
      wantFull = true;
      wantAab = true;
    } else if (arg === '--skip-sync') skipSync = true;
    else if (arg === '--verify') runVerify = true;
    else if (arg === '-h' || arg === '--help') {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  if (!wantDebug && !wantRelease && !wantFull && !wantAab) {
    wantDebug = true;
    wantRelease = true;
  }

  return { wantDebug, wantRelease, wantFull, wantAab, skipSync, runVerify };
}

function isDir(p) {
  try {
    return Boolean(p) && fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

function isFile(p) {
  try {
    return Boolean(p) && fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

function readJavaMajorVersion(jdkHome) {
  const exe = process.platform === 'win32' ? 'java.exe' : 'java';
  const javaBin = path.join(jdkHome, 'bin', exe);
  if (!isFile(javaBin)) return 0;
  const res = spawnSync(javaBin, ['-version'], { encoding: 'utf8' });
  const output = `${res.stdout || ''}\n${res.stderr || ''}`;
  const m = output.match(/version\s+"(\d+)(?:\.(\d+))?/i);
  if (!m) return 0;
  const major = Number(m[1]);
  if (major === 1 && m[2]) return Number(m[2]);
  return Number.isFinite(major) ? major : 0;
}

function expandSubdirs(parentDir, prefixFilter = '') {
  if (!isDir(parentDir)) return [];
  try {
    return fs.readdirSync(parentDir, { withFileTypes: true })
      .filter(d => d.isDirectory() && (!prefixFilter || d.name.toLowerCase().includes(prefixFilter.toLowerCase())))
      .map(d => path.join(parentDir, d.name));
  } catch {
    return [];
  }
}

function detectJavaHome() {
  const candidates = [];
  const push = (p) => {
    if (p && !candidates.includes(p)) candidates.push(p);
  };

  if (process.env.JAVA_HOME) push(process.env.JAVA_HOME);

  if (process.platform === 'win32') {
    const localApp = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    const progFiles = process.env.ProgramFiles || 'C:\\Program Files';
    const toolsDir = path.join(localApp, 'ButceProTools');

    push(path.join(toolsDir, 'jdk-21'));
    for (const sub of expandSubdirs(toolsDir, 'jdk-')) push(sub);
    push(path.join(toolsDir, 'jdk-17'));

    for (const base of [
      path.join(progFiles, 'Eclipse Adoptium'),
      path.join(progFiles, 'Java'),
      path.join(progFiles, 'Microsoft'),
      path.join(progFiles, 'AdoptOpenJDK'),
      path.join(progFiles, 'BellSoft'),
      path.join(progFiles, 'Zulu')
    ]) {
      for (const sub of expandSubdirs(base, '21')) push(sub);
      for (const sub of expandSubdirs(base, '17')) push(sub);
      for (const sub of expandSubdirs(base, 'jdk')) push(sub);
    }

    push(path.join(progFiles, 'Android', 'Android Studio', 'jbr'));
  } else if (process.platform === 'darwin') {
    const macJvms = '/Library/Java/JavaVirtualMachines';
    for (const sub of expandSubdirs(macJvms)) {
      push(path.join(sub, 'Contents', 'Home'));
    }
    push('/Applications/Android Studio.app/Contents/jbr/Contents/Home');
  } else {
    const jvmDir = '/usr/lib/jvm';
    for (const sub of expandSubdirs(jvmDir, '21')) push(sub);
    for (const sub of expandSubdirs(jvmDir, '17')) push(sub);
    for (const sub of expandSubdirs(jvmDir)) push(sub);
  }

  let best = null;
  for (const dir of candidates) {
    let resolved = dir;
    if (!isFile(path.join(resolved, 'bin', process.platform === 'win32' ? 'java.exe' : 'java'))) {
      const nested = expandSubdirs(resolved, 'jdk');
      if (nested.length > 0) resolved = nested[0];
    }
    const major = readJavaMajorVersion(resolved);
    if (major >= 17) {
      const score = major === 21 ? 1000 : major >= 17 ? 500 + major : major;
      if (!best || score > best.score) {
        best = { path: resolved, major, score };
      }
    }
  }

  if (!best) {
    throw new Error(
      'JDK 21 (or JDK 17+) was not found. Install Temurin JDK 21 in %LOCALAPPDATA%\\ButceProTools\\jdk-21 or set JAVA_HOME.'
    );
  }
  return best;
}

function isValidAndroidSdk(dir) {
  if (!isDir(dir)) return false;
  return (
    isDir(path.join(dir, 'platforms')) ||
    isDir(path.join(dir, 'platform-tools')) ||
    isDir(path.join(dir, 'cmdline-tools')) ||
    isDir(path.join(dir, 'build-tools'))
  );
}

function detectAndroidSdk() {
  const candidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    process.env.ANDROID_SDK_HOME
  ];

  if (process.platform === 'win32') {
    const localApp = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    candidates.push(path.join(localApp, 'Android', 'Sdk'));
    candidates.push(path.join(os.homedir(), 'AppData', 'Local', 'Android', 'Sdk'));
  } else if (process.platform === 'darwin') {
    candidates.push(path.join(os.homedir(), 'Library', 'Android', 'sdk'));
  } else {
    candidates.push(path.join(os.homedir(), 'Android', 'Sdk'));
    candidates.push('/usr/local/lib/android/sdk');
    candidates.push('/opt/android-sdk');
  }

  for (const dir of candidates) {
    if (dir && isValidAndroidSdk(dir)) {
      return path.resolve(dir);
    }
  }

  throw new Error(
    'Android SDK was not found. Install Android SDK in %LOCALAPPDATA%\\Android\\Sdk or set ANDROID_HOME.'
  );
}

function escapeGradlePropertiesPath(p) {
  return p.replace(/\\/g, '\\\\').replace(/:/g, '\\:');
}

function writeLocalProperties(androidDir, sdkDir) {
  const propPath = path.join(androidDir, 'local.properties');
  const escaped = escapeGradlePropertiesPath(sdkDir);
  let lines = [];
  if (isFile(propPath)) {
    lines = fs.readFileSync(propPath, 'utf8')
      .split(/\r?\n/)
      .filter(l => !/^\s*sdk\.dir\s*=/.test(l) && l.trim() !== '');
  }
  lines.unshift(`sdk.dir=${escaped}`);
  fs.writeFileSync(propPath, lines.join('\n') + '\n', 'utf8');
  return propPath;
}

function readCompileSdkVersion(androidDir) {
  const varsPath = path.join(androidDir, 'variables.gradle');
  if (!isFile(varsPath)) return null;
  const content = fs.readFileSync(varsPath, 'utf8');
  const m = content.match(/compileSdkVersion\s*=\s*(\d+)/);
  return m ? Number(m[1]) : null;
}

function runCommand(cmd, args, opts = {}) {
  const label = [cmd, ...args].join(' ');
  console.log(`\n> ${label}`);
  const useCmdWrapper = Boolean(opts.useWinCmd) && process.platform === 'win32';
  const actualCmd = useCmdWrapper ? (process.env.ComSpec || 'cmd.exe') : cmd;
  const actualArgs = useCmdWrapper ? ['/d', '/c', cmd, ...args] : args;
  const res = spawnSync(actualCmd, actualArgs, {
    stdio: 'inherit',
    cwd: opts.cwd || ROOT_DIR,
    env: opts.env || process.env
  });
  if (res.error) throw res.error;
  if (res.status !== 0) {
    throw new Error(`Command failed with exit code ${res.status}: ${label}`);
  }
}

function runCapacitorSync(env) {
  const localCapBin = path.join(ROOT_DIR, 'node_modules', '@capacitor', 'cli', 'bin', 'capacitor');
  if (isFile(localCapBin)) {
    runCommand(process.execPath, [localCapBin, 'sync', 'android'], { env });
    return;
  }
  runCommand('npx', ['cap', 'sync', 'android'], {
    env,
    useWinCmd: true
  });
}

function ensureKeystore(jdkHome, env) {
  const envKsPath = (env.BUTCEPRO_KEYSTORE_PATH || env.KEYSTORE_PATH || '').trim();
  const storePass = (env.BUTCEPRO_KEYSTORE_PASSWORD || env.KEYSTORE_PASSWORD || 'butcepro2026').trim();
  const keyAlias = (env.BUTCEPRO_KEYSTORE_ALIAS || env.BUTCEPRO_KEY_ALIAS || env.KEY_ALIAS || 'butcepro').trim();
  const keyPass = (env.BUTCEPRO_KEY_PASSWORD || storePass).trim();

  const keystorePath = envKsPath
    ? path.resolve(ROOT_DIR, envKsPath)
    : path.join(ANDROID_DIR, 'butcepro-release.jks');

  if (!isFile(keystorePath)) {
    if (envKsPath) {
      throw new Error(`BUTCEPRO_KEYSTORE_PATH does not exist: ${keystorePath}`);
    }
    console.log(`[build-apk] Generating local release keystore at ${path.relative(ROOT_DIR, keystorePath)}`);
    const keytoolBin = path.join(jdkHome, 'bin', process.platform === 'win32' ? 'keytool.exe' : 'keytool');
    if (!isFile(keytoolBin)) {
      throw new Error(`keytool not found in ${jdkHome}`);
    }
    const res = spawnSync(
      keytoolBin,
      [
        '-genkeypair',
        '-v',
        '-keystore', keystorePath,
        '-storetype', 'PKCS12',
        '-keyalg', 'RSA',
        '-keysize', '2048',
        '-validity', '10000',
        '-alias', keyAlias,
        '-storepass', storePass,
        '-keypass', keyPass,
        '-dname', 'CN=ButcePro, OU=Mobile, O=ButcePro, L=Istanbul, ST=Istanbul, C=TR'
      ],
      { stdio: 'inherit', env }
    );
    if (res.error) throw res.error;
    if (res.status !== 0) {
      throw new Error(`keytool failed with exit code ${res.status}`);
    }
  } else {
    console.log(`[build-apk] Using keystore: ${path.relative(ROOT_DIR, keystorePath)} (alias: ${keyAlias})`);
  }

  return { keystorePath, storePass, keyAlias, keyPass };
}

function findBuildTool(sdkDir, binNames) {
  const buildToolsDir = path.join(sdkDir, 'build-tools');
  if (!isDir(buildToolsDir)) return null;
  const versions = fs.readdirSync(buildToolsDir)
    .filter(v => isDir(path.join(buildToolsDir, v)))
    .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  const names = Array.isArray(binNames) ? binNames : [binNames];
  for (const ver of versions) {
    for (const name of names) {
      const candidate = path.join(buildToolsDir, ver, name);
      if (isFile(candidate)) return candidate;
    }
  }
  return null;
}

function findApkSigner(sdkDir) {
  return findBuildTool(sdkDir, process.platform === 'win32' ? ['apksigner.bat'] : ['apksigner']);
}

function findAapt2(sdkDir) {
  return findBuildTool(sdkDir, process.platform === 'win32' ? ['aapt2.exe'] : ['aapt2']);
}

function signApkWithApkSigner(sdkDir, unsignedApk, signedApk, ks) {
  const apksigner = findApkSigner(sdkDir);
  if (!apksigner) {
    throw new Error(`Release APK is unsigned (${unsignedApk}) and apksigner was not found in ${sdkDir}\\build-tools.`);
  }
  console.log(`[build-apk] Signing ${path.basename(unsignedApk)} via apksigner...`);
  runCommand(
    apksigner,
    [
      'sign',
      '--ks', ks.keystorePath,
      '--ks-pass', `pass:${ks.storePass}`,
      '--ks-key-alias', ks.keyAlias,
      '--key-pass', `pass:${ks.keyPass}`,
      '--out', signedApk,
      unsignedApk
    ],
    { useWinCmd: true }
  );
}

function verifyApkSignatureIfPossible(sdkDir, apkPath) {
  const apksigner = findApkSigner(sdkDir);
  if (!apksigner) return null;
  const useCmd = process.platform === 'win32';
  const actualCmd = useCmd ? (process.env.ComSpec || 'cmd.exe') : apksigner;
  const actualArgs = useCmd
    ? ['/d', '/c', apksigner, 'verify', '--print-certs', apkPath]
    : ['verify', '--print-certs', apkPath];
  const res = spawnSync(actualCmd, actualArgs, { encoding: 'utf8' });
  return res.status === 0;
}

function verifyAabSignature(jdkHome, aabPath) {
  const jarsignerBin = path.join(jdkHome, 'bin', process.platform === 'win32' ? 'jarsigner.exe' : 'jarsigner');
  if (!isFile(jarsignerBin)) return null;
  const res = spawnSync(jarsignerBin, ['-verify', '-verbose', '-certs', aabPath], { encoding: 'utf8' });
  const combined = `${res.stdout || ''}\n${res.stderr || ''}`;
  return res.status === 0 && /jar verified/i.test(combined);
}

function readZipEntriesMatching(zipPath, namePattern) {
  const buf = fs.readFileSync(zipPath);
  const minEocdOffset = Math.max(0, buf.length - 65557);
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= minEocdOffset; i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error(`Invalid APK/ZIP archive (EOCD not found): ${zipPath}`);
  }

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  const results = [];
  let pos = cdOffset;

  for (let idx = 0; idx < totalEntries && pos + 46 <= eocdOffset; idx += 1) {
    if (buf.readUInt32LE(pos) !== 0x02014b50) {
      throw new Error(`Invalid ZIP central directory signature at offset ${pos}`);
    }
    const compressionMethod = buf.readUInt16LE(pos + 10);
    const compressedSize = buf.readUInt32LE(pos + 20);
    const fileNameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localHeaderOffset = buf.readUInt32LE(pos + 42);
    const fileName = buf.toString('utf8', pos + 46, pos + 46 + fileNameLen);
    pos += 46 + fileNameLen + extraLen + commentLen;

    if (!namePattern.test(fileName)) continue;

    if (buf.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      throw new Error(`Invalid ZIP local file header for ${fileName}`);
    }
    const lfNameLen = buf.readUInt16LE(localHeaderOffset + 26);
    const lfExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lfNameLen + lfExtraLen;
    const rawSlice = buf.subarray(dataStart, dataStart + compressedSize);

    let data;
    if (compressionMethod === 0) {
      data = rawSlice;
    } else if (compressionMethod === 8) {
      data = zlib.inflateRawSync(rawSlice);
    } else {
      throw new Error(`Unsupported ZIP compression method ${compressionMethod} for ${fileName}`);
    }
    results.push({ name: fileName, data });
  }

  return results;
}

function verifyStandardDexSecurityGate(apkPath) {
  const dexEntries = readZipEntriesMatching(apkPath, /^classes\d*\.dex$/i);
  if (dexEntries.length === 0) {
    throw new Error(`Standard release APK contains no classes*.dex files: ${apkPath}`);
  }

  const hits = [];
  for (const entry of dexEntries) {
    const latin = entry.data.toString('latin1');
    const lower = latin.toLowerCase();
    for (const sym of FORBIDDEN_STANDARD_DEX_SYMBOLS) {
      if (latin.includes(sym) || lower.includes(sym.toLowerCase())) {
        hits.push(`${entry.name}:${sym}`);
      }
    }
  }

  if (hits.length > 0) {
    throw new Error(
      `Standard release APK DEX bytecode failed Play Protect security gate! Found forbidden symbol(s): ${hits.join(', ')}`
    );
  }

  console.log(`[build-apk] DEX security gate PASSED: scanned ${dexEntries.length} classes*.dex file(s), 0 forbidden symbols.`);
}

function verifyStandardManifestSecurityGate(sdkDir, apkPath) {
  const aapt2 = findAapt2(sdkDir);
  if (!aapt2) {
    throw new Error(`aapt2 binary was not found in ${sdkDir}\\build-tools to verify standard release manifest.`);
  }
  const res = spawnSync(aapt2, ['dump', 'xmltree', apkPath, '--file', 'AndroidManifest.xml'], {
    encoding: 'utf8'
  });
  if (res.error) throw res.error;
  if (res.status !== 0) {
    throw new Error(`aapt2 dump xmltree failed (${res.status}): ${res.stderr || res.stdout}`);
  }
  const tree = String(res.stdout || '');
  const foundForbidden = FORBIDDEN_STANDARD_MANIFEST_SYMBOLS.filter((sym) => tree.includes(sym));
  if (foundForbidden.length > 0) {
    throw new Error(
      `Standard release APK manifest failed Play Protect security gate! Found forbidden symbol(s): ${foundForbidden.join(', ')}`
    );
  }
  console.log('[build-apk] aapt2 manifest gate PASSED: 0 NotificationListener / POST_NOTIFICATIONS / BatteryOptimization entries in standard APK.');
}

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  const buf = fs.readFileSync(filePath);
  hash.update(buf);
  return { sha256: hash.digest('hex'), size: buf.length };
}

function copyOrSignReleaseApk({ releaseDir, signedNames, unsignedNames, dstPath, sdkDir, ks, variantLabel }) {
  const signedSrc = signedNames.map(n => path.join(releaseDir, n)).find(isFile);
  const unsignedSrc = unsignedNames.map(n => path.join(releaseDir, n)).find(isFile);

  if (signedSrc) {
    fs.copyFileSync(signedSrc, dstPath);
  } else if (unsignedSrc) {
    const outSigned = path.join(releaseDir, signedNames[0]);
    signApkWithApkSigner(sdkDir, unsignedSrc, outSigned, ks);
    fs.copyFileSync(outSigned, dstPath);
  } else {
    throw new Error(`${variantLabel} APK output not found in ${releaseDir}`);
  }

  const verified = verifyApkSignatureIfPossible(sdkDir, dstPath);
  if (verified === false) {
    throw new Error(`${variantLabel} APK signature verification failed: ${dstPath}`);
  }
  const meta = sha256File(dstPath);
  return { variant: variantLabel, path: dstPath, verified, ...meta };
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const jdk = detectJavaHome();
  const sdkDir = detectAndroidSdk();

  console.log(`[build-apk] Using JDK ${jdk.major}: ${jdk.path}`);
  console.log(`[build-apk] Using Android SDK: ${sdkDir}`);

  const env = { ...process.env };
  env.JAVA_HOME = jdk.path;
  env.ANDROID_HOME = sdkDir;
  env.ANDROID_SDK_ROOT = sdkDir;

  const extraPath = [
    path.join(jdk.path, 'bin'),
    path.join(sdkDir, 'platform-tools'),
    path.join(sdkDir, 'cmdline-tools', 'latest', 'bin')
  ].filter(isDir);
  env.PATH = `${extraPath.join(path.delimiter)}${path.delimiter}${env.PATH || ''}`;

  if (opts.runVerify) {
    const qaScript = path.join(ROOT_DIR, 'tests', 'qa-verify.mjs');
    if (isFile(qaScript)) {
      runCommand(process.execPath, [qaScript], { env });
    }
  }

  if (!isDir(ANDROID_DIR)) {
    throw new Error('android/ directory does not exist. Run "npx cap add android" first.');
  }

  if (!opts.skipSync) {
    const syncWebScript = path.join(ROOT_DIR, 'scripts', 'sync-web.mjs');
    if (!isFile(syncWebScript)) {
      throw new Error('scripts/sync-web.mjs was not found.');
    }
    runCommand(process.execPath, [syncWebScript], { env });
    runCapacitorSync(env);
  }

  const localProps = writeLocalProperties(ANDROID_DIR, sdkDir);
  console.log(`[build-apk] Updated ${path.relative(ROOT_DIR, localProps)}`);

  const compileSdk = readCompileSdkVersion(ANDROID_DIR);
  if (compileSdk && !isDir(path.join(sdkDir, 'platforms', `android-${compileSdk}`))) {
    console.warn(`[build-apk] Warning: SDK platform android-${compileSdk} not found under ${sdkDir}\\platforms`);
  }

  let ks = null;
  if (opts.wantRelease || opts.wantFull || opts.wantAab) {
    ks = ensureKeystore(jdk.path, env);
    env.BUTCEPRO_KEYSTORE_PATH = ks.keystorePath;
    env.BUTCEPRO_KEYSTORE_PASSWORD = ks.storePass;
    env.BUTCEPRO_KEYSTORE_ALIAS = ks.keyAlias;
    env.BUTCEPRO_KEY_ALIAS = ks.keyAlias;
    env.BUTCEPRO_KEY_PASSWORD = ks.keyPass;
  }

  const gradleTasks = [];
  if (opts.wantDebug) gradleTasks.push(':app:assembleStandardDebug');
  if (opts.wantRelease) gradleTasks.push(':app:assembleStandardRelease');
  if (opts.wantFull) gradleTasks.push(':app:assembleFullRelease');
  if (opts.wantAab) gradleTasks.push(':app:bundleFullRelease');

  const gradleArgs = [...gradleTasks];
  if (process.env.CI) gradleArgs.push('--no-daemon');
  if (ks) {
    gradleArgs.push(
      `-PBUTCEPRO_KEYSTORE_PATH=${ks.keystorePath}`,
      `-PBUTCEPRO_KEYSTORE_PASSWORD=${ks.storePass}`,
      `-PBUTCEPRO_KEYSTORE_ALIAS=${ks.keyAlias}`,
      `-PBUTCEPRO_KEY_ALIAS=${ks.keyAlias}`,
      `-PBUTCEPRO_KEY_PASSWORD=${ks.keyPass}`
    );
  }

  const isWin = process.platform === 'win32';
  const gradlewPath = path.join(ANDROID_DIR, isWin ? 'gradlew.bat' : 'gradlew');
  if (!isFile(gradlewPath)) {
    throw new Error(`Gradle wrapper not found: ${gradlewPath}`);
  }
  if (!isWin) {
    fs.chmodSync(gradlewPath, 0o755);
  }

  runCommand(isWin ? gradlewPath : './gradlew', gradleArgs, {
    cwd: ANDROID_DIR,
    env,
    useWinCmd: isWin
  });

  fs.mkdirSync(DIST_APK_DIR, { recursive: true });
  const outputs = [];

  if (opts.wantDebug) {
    const debugCandidates = [
      path.join(ANDROID_DIR, 'app', 'build', 'outputs', 'apk', 'standard', 'debug', 'app-standard-debug.apk'),
      path.join(ANDROID_DIR, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk')
    ];
    const srcDebug = debugCandidates.find(isFile);
    if (!srcDebug) {
      throw new Error(`Standard Debug APK output not found in ${path.join(ANDROID_DIR, 'app', 'build', 'outputs', 'apk')}`);
    }
    const dstDebug = path.join(DIST_APK_DIR, 'Vardenk-debug.apk');
    fs.copyFileSync(srcDebug, dstDebug);
    const meta = sha256File(dstDebug);
    const verified = verifyApkSignatureIfPossible(sdkDir, dstDebug);
    outputs.push({ variant: 'debug', path: dstDebug, verified, ...meta });
  }

  if (opts.wantRelease) {
    const releaseDir = path.join(ANDROID_DIR, 'app', 'build', 'outputs', 'apk', 'standard', 'release');
    const dstRelease = path.join(DIST_APK_DIR, 'Vardenk-android.apk');
    const out = copyOrSignReleaseApk({
      releaseDir,
      signedNames: ['app-standard-release.apk'],
      unsignedNames: ['app-standard-release-unsigned.apk'],
      dstPath: dstRelease,
      sdkDir,
      ks,
      variantLabel: 'standard-release'
    });
    verifyStandardManifestSecurityGate(sdkDir, dstRelease);
    verifyStandardDexSecurityGate(dstRelease);
    outputs.push(out);
  }

  if (opts.wantFull) {
    const fullReleaseDir = path.join(ANDROID_DIR, 'app', 'build', 'outputs', 'apk', 'full', 'release');
    const dstFullRelease = path.join(DIST_APK_DIR, 'Vardenk-full.apk');
    const out = copyOrSignReleaseApk({
      releaseDir: fullReleaseDir,
      signedNames: ['app-full-release.apk'],
      unsignedNames: ['app-full-release-unsigned.apk'],
      dstPath: dstFullRelease,
      sdkDir,
      ks,
      variantLabel: 'full-release'
    });
    outputs.push(out);
  }

  if (opts.wantAab) {
    const aabCandidates = [
      path.join(ANDROID_DIR, 'app', 'build', 'outputs', 'bundle', 'fullRelease', 'app-full-release.aab'),
      path.join(ANDROID_DIR, 'app', 'build', 'outputs', 'bundle', 'release', 'app-release.aab')
    ];
    const srcAab = aabCandidates.find(isFile);
    if (!srcAab) {
      throw new Error(`Full Release AAB output not found in ${path.join(ANDROID_DIR, 'app', 'build', 'outputs', 'bundle')}`);
    }
    const dstAab = path.join(DIST_APK_DIR, 'Vardenk-release.aab');
    fs.copyFileSync(srcAab, dstAab);
    const verified = verifyAabSignature(jdk.path, dstAab);
    if (verified === false) {
      throw new Error(`Release AAB signature verification failed: ${dstAab}`);
    }
    const meta = sha256File(dstAab);
    outputs.push({ variant: 'aab', path: dstAab, verified, ...meta });
  }

  console.log('\n=== Vardenk Android Build Summary ===');
  for (const out of outputs) {
    const mb = (out.size / (1024 * 1024)).toFixed(2);
    const sigStr = out.verified === true ? 'signed:verified' : out.verified === false ? 'signed:FAILED' : 'signed:unchecked';
    console.log(
      `[${out.variant}] ${path.relative(ROOT_DIR, out.path)} | ${mb} MB (${out.size} bytes) | ${sigStr} | SHA-256: ${out.sha256}`
    );
  }
}

export {
  FORBIDDEN_STANDARD_MANIFEST_SYMBOLS,
  FORBIDDEN_STANDARD_DEX_SYMBOLS,
  verifyStandardManifestSecurityGate,
  verifyStandardDexSecurityGate
};

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isEntrypoint) {
  try {
    main();
  } catch (err) {
    console.error(`\n[build-apk] ERROR: ${err && err.message ? err.message : err}`);
    process.exit(1);
  }
}
