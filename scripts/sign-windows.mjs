import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const LOCAL_PFX_PATH = path.join(ROOT_DIR, 'certs', 'butcepro-local-codesign.pfx');
const LOCAL_PASS_PATH = path.join(ROOT_DIR, 'certs', 'butcepro-local-codesign.pass');
const DIST_DESKTOP = path.join(ROOT_DIR, 'dist', 'desktop');
export const DEFAULT_TIMESTAMP_SERVER = 'https://timestamp.digicert.com';

function resolveTimestampServer() {
  const raw = String(process.env.WIN_TIMESTAMP_SERVER || '').trim();
  if (raw && /^https:\/\//i.test(raw)) {
    return raw;
  }
  return DEFAULT_TIMESTAMP_SERVER;
}

function isStrictMode(options = {}) {
  return Boolean(options.strict)
    || process.argv.includes('--strict')
    || process.env.BUTCEPRO_SIGN_STRICT === '1';
}

function findWindowsSigntool() {
  if (process.platform !== 'win32') return null;

  try {
    const found = execFileSync('where.exe', ['signtool.exe'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      .split(/\r?\n/)
      .map((s) => s.trim())
      .find((s) => s && fs.existsSync(s));
    if (found) return found;
  } catch (_) {}

  const kitsBase = path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Windows Kits', '10', 'bin');
  if (fs.existsSync(kitsBase)) {
    const versions = fs.readdirSync(kitsBase, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort()
      .reverse();
    for (const ver of versions) {
      const candidate = path.join(kitsBase, ver, 'x64', 'signtool.exe');
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return null;
}

export function resolveSigningConfig(options = {}) {
  const envLink = String(process.env.WIN_CSC_LINK || process.env.CSC_LINK || '').trim();
  const envPass = String(process.env.WIN_CSC_KEY_PASSWORD || process.env.CSC_KEY_PASSWORD || '');

  if (envLink) {
    const candidatePath = path.isAbsolute(envLink) ? envLink : path.resolve(ROOT_DIR, envLink);
    if (fs.existsSync(candidatePath) && fs.statSync(candidatePath).isFile()) {
      return {
        source: 'env',
        pfxPath: candidatePath,
        password: envPass,
        tempFile: null
      };
    }

    const strippedB64 = envLink.replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
    if (/^[A-Za-z0-9+/=]+$/.test(strippedB64) && strippedB64.length >= 64) {
      const pfxBuf = Buffer.from(strippedB64, 'base64');
      if (pfxBuf.length >= 64) {
        const tempFile = path.join(os.tmpdir(), `butcepro-csc-${process.pid}-${Date.now()}.pfx`);
        fs.writeFileSync(tempFile, pfxBuf, { mode: 0o600 });
        return {
          source: 'env-base64',
          pfxPath: tempFile,
          password: envPass,
          tempFile
        };
      }
    }
  }

  const allowLocal = Boolean(options.allowLocal) || process.env.BUTCEPRO_LOCAL_SIGN === '1';
  if (allowLocal && fs.existsSync(LOCAL_PFX_PATH)) {
    let localPass = String(process.env.BUTCEPRO_LOCAL_CERT_PASSWORD || '');
    if (!localPass && fs.existsSync(LOCAL_PASS_PATH)) {
      localPass = fs.readFileSync(LOCAL_PASS_PATH, 'utf8').trim();
    }
    return {
      source: 'local',
      pfxPath: LOCAL_PFX_PATH,
      password: localPass,
      tempFile: null
    };
  }

  return null;
}

export function cleanupSigningConfig(config) {
  if (config && config.tempFile) {
    try {
      if (fs.existsSync(config.tempFile)) {
        fs.unlinkSync(config.tempFile);
      }
    } catch (_) {}
  }
}

export function resolveArtifactSigningConfig(env = process.env) {
  const endpoint = String(env.AZURE_SIGN_ENDPOINT || '').trim();
  const account = String(env.AZURE_SIGN_ACCOUNT || '').trim();
  const certProfile = String(env.AZURE_SIGN_CERT_PROFILE || '').trim();
  if (!endpoint || !account || !certProfile) {
    return null;
  }
  return {
    provider: 'azure-artifact-signing',
    endpoint,
    account,
    certProfile,
    timestampServer: resolveTimestampServer(),
    configured: true
  };
}

export function verifyAuthenticodeSignature(filePath) {
  if (!filePath || !fs.existsSync(filePath)) {
    return {
      exists: false,
      signed: false,
      timestamped: false,
      status: 'Missing',
      subject: '',
      issuer: '',
      isSelfSigned: false,
      thumbprint: '',
      timestampSubject: '',
      statusMessage: 'Dosya bulunamadı'
    };
  }
  if (process.platform !== 'win32') {
    return {
      exists: true,
      signed: false,
      timestamped: false,
      status: 'UnsupportedPlatform',
      subject: '',
      issuer: '',
      isSelfSigned: false,
      thumbprint: '',
      timestampSubject: '',
      statusMessage: 'Authenticode yalnızca Windows üzerinde doğrulanır'
    };
  }

  const psScript = [
    '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8;',
    '$sig = Get-AuthenticodeSignature -FilePath $env:BP_TARGET_EXE;',
    '$sub = if ($sig.SignerCertificate) { [string]$sig.SignerCertificate.Subject } else { "" };',
    '$iss = if ($sig.SignerCertificate) { [string]$sig.SignerCertificate.Issuer } else { "" };',
    '$isSelf = [bool]($sig.SignerCertificate -and $sub -and $iss -and ($sub -eq $iss));',
    '$th = if ($sig.SignerCertificate) { [string]$sig.SignerCertificate.Thumbprint } else { "" };',
    '$tsSub = if ($sig.TimeStamperCertificate) { [string]$sig.TimeStamperCertificate.Subject } else { "" };',
    '$hasTs = [bool]($null -ne $sig.TimeStamperCertificate);',
    '[PSCustomObject]@{ Status = [string]$sig.Status; Subject = $sub; Issuer = $iss; IsSelfSigned = $isSelf; Thumbprint = $th; Timestamped = $hasTs; TimestampSubject = $tsSub; StatusMessage = [string]$sig.StatusMessage } | ConvertTo-Json -Compress'
  ].join(' ');

  const raw = execFileSync(
    'powershell.exe',
    ['-NoProfile', '-Command', psScript],
    {
      encoding: 'utf8',
      env: { ...process.env, BP_TARGET_EXE: path.resolve(filePath) }
    }
  ).trim();

  const parsed = JSON.parse(raw || '{}');
  const status = String(parsed.Status || 'NotSigned');
  const subject = String(parsed.Subject || '');
  const issuer = String(parsed.Issuer || '');
  const isSelfSigned = Boolean(parsed.IsSelfSigned) || Boolean(subject && issuer && subject === issuer);
  return {
    exists: true,
    signed: status === 'Valid',
    timestamped: Boolean(parsed.Timestamped),
    status,
    subject,
    issuer,
    isSelfSigned,
    thumbprint: String(parsed.Thumbprint || ''),
    timestampSubject: String(parsed.TimestampSubject || ''),
    statusMessage: String(parsed.StatusMessage || '')
  };
}

export function diagnoseSmartAppControlReadiness(filePath) {
  const recommendations = [
    'Microsoft Store (.appx / MSIX): Ucretsiz ($0) bireysel Partner Center hesabiyla "npm run pc:msix" paketini yukleyin; Microsoft kendi kok sertifikasiyla otomatik imzalar.',
    'Azure Artifact Signing (AZURE_SIGN_ENDPOINT / AZURE_SIGN_ACCOUNT / AZURE_SIGN_CERT_PROFILE) veya ticari CA EV/OV PFX (WIN_CSC_LINK) ile bagimsiz .exe imzalayin.',
    'Hemen engelsiz masaustu kullanimi icin Edge/Chrome uzerinden Vardenk Web PWA uygulamasini ("Uygulamayi Yukle") kurun.'
  ];

  const info = verifyAuthenticodeSignature(filePath);
  const subject = String(info.subject || '');
  const issuer = String(info.issuer || '');
  const isLocalPublisher = /\b(local\s+publisher|self-?signed|butcepro\s+local|vardenk\s+local)\b/i.test(
    `${subject} ${issuer}`
  );

  if (!info.exists) {
    return {
      filePath: filePath ? path.resolve(filePath) : '',
      exists: false,
      passesSmartAppControl: false,
      status: info.status,
      trustedRoot: false,
      isSelfSigned: false,
      timestamped: false,
      subject: '',
      issuer: '',
      reason: 'Hedef ikili dosya bulunamadi; once "npm run pc:exe" veya "npm run pc:msix" calistirin.',
      recommendations
    };
  }

  if (info.status === 'UnsupportedPlatform') {
    return {
      filePath: path.resolve(filePath),
      exists: true,
      passesSmartAppControl: false,
      status: info.status,
      trustedRoot: false,
      isSelfSigned: false,
      timestamped: false,
      subject: '',
      issuer: '',
      reason: 'Windows Authenticode / Smart App Control tanilamasi yalnizca Windows uzerinde dogrulanabilir.',
      recommendations
    };
  }

  if (info.status === 'NotSigned' || (!info.signed && !subject)) {
    return {
      filePath: path.resolve(filePath),
      exists: true,
      passesSmartAppControl: false,
      status: info.status,
      trustedRoot: false,
      isSelfSigned: false,
      timestamped: false,
      subject: '',
      issuer: '',
      reason: 'Dosya imzasiz (NotSigned). Windows 11 Akilli Uygulama Denetimi (Smart App Control) imzasiz .exe kurulumlarini "Yayimcisi dogrulanamadigi icin engellendi" uyarisiyla durdurur.',
      recommendations
    };
  }

  if (info.isSelfSigned || isLocalPublisher) {
    return {
      filePath: path.resolve(filePath),
      exists: true,
      passesSmartAppControl: false,
      status: info.status,
      trustedRoot: false,
      isSelfSigned: true,
      timestamped: info.timestamped,
      subject,
      issuer,
      reason: 'Dosya oz-imzali / yerel sertifika ile imzalanmis. Windows 11 Akilli Uygulama Denetimi yalnizca Microsoft guvenilir kok CA veya Microsoft Store imzasini kabul eder; oz-imzali PFX engellenir.',
      recommendations
    };
  }

  if (!info.signed) {
    return {
      filePath: path.resolve(filePath),
      exists: true,
      passesSmartAppControl: false,
      status: info.status,
      trustedRoot: false,
      isSelfSigned: false,
      timestamped: info.timestamped,
      subject,
      issuer,
      reason: `Authenticode zinciri guvenilir degil (status=${info.status}). Akilli Uygulama Denetimi guvenilir kok zinciri gerektirir.`,
      recommendations
    };
  }

  if (!info.timestamped) {
    return {
      filePath: path.resolve(filePath),
      exists: true,
      passesSmartAppControl: false,
      status: info.status,
      trustedRoot: true,
      isSelfSigned: false,
      timestamped: false,
      subject,
      issuer,
      reason: 'Guvenilir sertifika mevcut ancak RFC 3161 HTTPS zaman damgasi eksik; sertifika suresi doldugunda Windows 11 engelleme riski olusur.',
      recommendations
    };
  }

  return {
    filePath: path.resolve(filePath),
    exists: true,
    passesSmartAppControl: true,
    status: info.status,
    trustedRoot: true,
    isSelfSigned: false,
    timestamped: true,
    subject,
    issuer,
    reason: 'Guvenilir kok sertifikasi ve HTTPS zaman damgasi dogrulandi (Windows 11 Smart App Control uyumlu).',
    recommendations: []
  };
}

export function signWindowsBinary(filePath, config, options = {}) {
  const strict = isStrictMode({ strict: Boolean(options && options.strict) || Boolean(config && config.strict) });
  if (process.platform !== 'win32') {
    if (strict) {
      throw new Error('Sıkı Windows Authenticode imzalama yalnızca Windows üzerinde çalıştırılabilir.');
    }
    return verifyAuthenticodeSignature(filePath);
  }
  if (!filePath || !fs.existsSync(filePath)) {
    throw new Error(`İmzalanacak dosya bulunamadı: ${filePath}`);
  }
  if (!config || !config.pfxPath || !fs.existsSync(config.pfxPath)) {
    throw new Error('Geçerli PFX kod imzalama sertifikası bulunamadı.');
  }

  const absTarget = path.resolve(filePath);
  const absPfx = path.resolve(config.pfxPath);
  const password = String(config.password || '');
  const timestampServer = resolveTimestampServer();
  const signtool = findWindowsSigntool();

  if (signtool) {
    const baseArgs = ['sign', '/fd', 'SHA256', '/f', absPfx];
    if (password) {
      baseArgs.push('/p', password);
    }
    try {
      execFileSync(
        signtool,
        [...baseArgs, '/tr', timestampServer, '/td', 'SHA256', absTarget],
        { stdio: 'pipe' }
      );
    } catch (tsErr) {
      if (strict) {
        throw new Error(`Sıkı modda HTTPS zaman damgalı imzalama (${timestampServer}) başarısız oldu: ${tsErr && tsErr.message ? tsErr.message : tsErr}`);
      }
      execFileSync(signtool, [...baseArgs, absTarget], { stdio: 'pipe' });
    }
    const verified = verifyAuthenticodeSignature(absTarget);
    if (strict && (!verified.signed || !verified.timestamped)) {
      throw new Error(`Sıkı imza doğrulaması başarısız (${path.basename(absTarget)}): status=${verified.status}, timestamped=${verified.timestamped}`);
    }
    return verified;
  }

  const psBase = [
    '$cert = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2($env:BP_PFX_PATH, $env:BP_PFX_PASS);',
    'if (-not $cert.HasPrivateKey) { throw "PFX sertifikası özel anahtar içermiyor." };'
  ];
  const psTimestamped = [
    ...psBase,
    '$res = Set-AuthenticodeSignature -FilePath $env:BP_TARGET_EXE -Certificate $cert -HashAlgorithm SHA256 -TimestampServer $env:BP_TIMESTAMP_URL;',
    strict
      ? 'if ($res.Status -ne "Valid" -and $res.Status -ne "UnknownError") { throw ("İmzalama başarısız: " + $res.Status + " - " + $res.StatusMessage) }; if ($null -eq $res.TimeStamperCertificate) { throw ("Sıkı modda HTTPS zaman damgası eklenemedi (" + $env:BP_TIMESTAMP_URL + "): " + $res.StatusMessage) }'
      : 'if ($res.Status -eq "UnknownError") { $res = Set-AuthenticodeSignature -FilePath $env:BP_TARGET_EXE -Certificate $cert -HashAlgorithm SHA256 }; if ($res.Status -eq "NotSigned") { throw ("İmzalama başarısız: " + $res.StatusMessage) }'
  ].join(' ');

  try {
    execFileSync(
      'powershell.exe',
      ['-NoProfile', '-Command', psTimestamped],
      {
        stdio: 'pipe',
        env: {
          ...process.env,
          BP_PFX_PATH: absPfx,
          BP_PFX_PASS: password,
          BP_TARGET_EXE: absTarget,
          BP_TIMESTAMP_URL: timestampServer
        }
      }
    );
  } catch (tsErr) {
    if (strict) {
      throw new Error(`Sıkı modda PowerShell HTTPS zaman damgalı imzalama (${timestampServer}) başarısız oldu: ${tsErr && tsErr.message ? tsErr.message : tsErr}`);
    }
    const psFallback = [
      ...psBase,
      '$res = Set-AuthenticodeSignature -FilePath $env:BP_TARGET_EXE -Certificate $cert -HashAlgorithm SHA256;',
      'if ($res.Status -eq "NotSigned") { throw ("İmzalama başarısız: " + $res.StatusMessage) }'
    ].join(' ');
    execFileSync(
      'powershell.exe',
      ['-NoProfile', '-Command', psFallback],
      {
        stdio: 'pipe',
        env: {
          ...process.env,
          BP_PFX_PATH: absPfx,
          BP_PFX_PASS: password,
          BP_TARGET_EXE: absTarget
        }
      }
    );
  }

  const verified = verifyAuthenticodeSignature(absTarget);
  if (strict && (!verified.signed || !verified.timestamped)) {
    throw new Error(`Sıkı imza doğrulaması başarısız (${path.basename(absTarget)}): status=${verified.status}, timestamped=${verified.timestamped}`);
  }
  return verified;
}

function collectDesktopExecutables() {
  const targets = [];
  if (!fs.existsSync(DIST_DESKTOP)) return targets;

  for (const entry of fs.readdirSync(DIST_DESKTOP, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.toLowerCase().endsWith('.exe')) {
      targets.push(path.join(DIST_DESKTOP, entry.name));
    }
  }
  for (const exeName of ['Vardenk.exe', 'ButcePro.exe']) {
    const unpackedExe = path.join(DIST_DESKTOP, 'win-unpacked', exeName);
    if (fs.existsSync(unpackedExe) && !targets.includes(unpackedExe)) {
      targets.push(unpackedExe);
    }
  }
  return targets;
}

function runVerifyCli(options = {}) {
  const strict = isStrictMode(options);
  const files = collectDesktopExecutables();
  if (files.length === 0) {
    const msg = '[sign-windows] dist/desktop altında henüz .exe çıktısı yok. Önce "npm run pc:exe" çalıştırın.';
    if (strict) {
      console.error(`${msg} (--strict kapısı başarısız)`);
      process.exit(1);
    }
    console.log(msg);
    return;
  }

  console.log(`[sign-windows] Windows Authenticode İmza Durumu${strict ? ' (STRICT)' : ''}:`);
  const failed = [];
  for (const filePath of files) {
    const info = verifyAuthenticodeSignature(filePath);
    const rel = path.relative(ROOT_DIR, filePath);
    console.log(
      `  - ${rel} | status=${info.status} | signed=${info.signed} | timestamped=${info.timestamped} | subject=${info.subject || '-'} | thumbprint=${info.thumbprint || '-'}`
    );
    if (!info.signed || !info.timestamped) {
      failed.push(`${rel} (status=${info.status}, timestamped=${info.timestamped})`);
    }
  }

  if (strict && failed.length > 0) {
    console.error(`[sign-windows] STRICT doğrulama başarısız — geçerli ve zaman damgalı imza eksik:\n  - ${failed.join('\n  - ')}`);
    process.exit(1);
  }
}

function runDiagnoseCli(options = {}) {
  const strict = isStrictMode(options);
  const explicitTarget = process.argv.slice(2).find((arg) => !arg.startsWith('--'));
  const files = explicitTarget ? [path.resolve(ROOT_DIR, explicitTarget)] : collectDesktopExecutables();
  const azureCfg = resolveArtifactSigningConfig();
  const pfxCfg = resolveSigningConfig({ allowLocal: false });
  cleanupSigningConfig(pfxCfg);

  console.log('[sign-windows] Windows 11 Akilli Uygulama Denetimi (Smart App Control) Hazirlik Tanilamasi:');
  console.log(
    `  - Yapilandirma: PFX(WIN_CSC_LINK)=${pfxCfg ? pfxCfg.source : 'yok'} | AzureArtifactSigning=${azureCfg ? `${azureCfg.account}/${azureCfg.certProfile}` : 'yok'}`
  );

  if (files.length === 0) {
    const msg = '[sign-windows] dist/desktop altinda henuz .exe ciktisi yok. Once "npm run pc:exe" veya Microsoft Store icin "npm run pc:msix" calistirin.';
    console.log(msg);
    if (strict) {
      process.exit(1);
    }
    return;
  }

  let blockedCount = 0;
  for (const filePath of files) {
    const diag = diagnoseSmartAppControlReadiness(filePath);
    const rel = path.relative(ROOT_DIR, filePath);
    console.log(
      `  - ${rel} | passesSmartAppControl=${diag.passesSmartAppControl} | status=${diag.status} | trustedRoot=${diag.trustedRoot} | subject=${diag.subject || '-'}`
    );
    console.log(`    Neden: ${diag.reason}`);
    if (!diag.passesSmartAppControl) {
      blockedCount += 1;
    }
  }

  if (blockedCount > 0) {
    console.log('  - Onerilen kalici cozumler:');
    console.log('    1) Ucretsiz ($0): Microsoft Store bireysel hesabi ile "npm run pc:msix" (.appx -> Microsoft otomatik imzalar).');
    console.log('    2) Bagimsiz .exe: Azure Artifact Signing (AZURE_SIGN_*) veya ticari CA EV/OV sertifikasi (WIN_CSC_LINK).');
    console.log('    3) Aninda engelsiz masaustu: Edge/Chrome uzerinden Vardenk PWA kurulumu.');
    if (strict) {
      console.error(`[sign-windows] --diagnose --strict basarisiz: ${blockedCount} ikili Smart App Control testinden gecemiyor.`);
      process.exit(1);
    }
  }
}

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isEntrypoint) {
  if (process.argv.includes('--diagnose')) {
    runDiagnoseCli({ strict: process.argv.includes('--strict') });
  } else if (process.argv.includes('--verify')) {
    runVerifyCli({ strict: process.argv.includes('--strict') });
  }
}
