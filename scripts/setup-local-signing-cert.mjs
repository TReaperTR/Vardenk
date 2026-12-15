import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const CERTS_DIR = path.join(ROOT_DIR, 'certs');
const PFX_PATH = path.join(CERTS_DIR, 'butcepro-local-codesign.pfx');
const CER_PATH = path.join(CERTS_DIR, 'butcepro-local-codesign.cer');
const PASS_PATH = path.join(CERTS_DIR, 'butcepro-local-codesign.pass');

function createLocalCert() {
  if (process.platform !== 'win32') {
    throw new Error('Yerel Windows kod imzalama sertifikası yalnızca Windows üzerinde oluşturulabilir.');
  }

  fs.mkdirSync(CERTS_DIR, { recursive: true });
  const password = crypto.randomBytes(18).toString('base64url');

  const psScript = [
    '$cert = New-SelfSignedCertificate',
    '  -Type CodeSigningCert',
    '  -Subject "CN=Vardenk Local Publisher"',
    '  -FriendlyName "Vardenk Local Code Signing"',
    '  -CertStoreLocation "Cert:\\CurrentUser\\My"',
    '  -KeyAlgorithm RSA',
    '  -KeyLength 2048',
    '  -HashAlgorithm SHA256',
    '  -NotAfter (Get-Date).AddYears(3);',
    '$sec = ConvertTo-SecureString -String $env:BP_CERT_PASS -Force -AsPlainText;',
    'Export-PfxCertificate -Cert $cert -FilePath $env:BP_PFX_PATH -Password $sec -Force | Out-Null;',
    'Export-Certificate -Cert $cert -FilePath $env:BP_CER_PATH -Force | Out-Null;',
    '[string]$cert.Thumbprint'
  ].join(' ');

  const thumbprint = execFileSync(
    'powershell.exe',
    ['-NoProfile', '-Command', psScript],
    {
      encoding: 'utf8',
      env: {
        ...process.env,
        BP_CERT_PASS: password,
        BP_PFX_PATH: PFX_PATH,
        BP_CER_PATH: CER_PATH
      }
    }
  ).trim();

  fs.writeFileSync(PASS_PATH, `${password}\n`, { encoding: 'utf8', mode: 0o600 });

  console.log('[pc:cert:create] Yerel kod imzalama sertifikası oluşturuldu:');
  console.log(`  - PFX : ${path.relative(ROOT_DIR, PFX_PATH)}`);
  console.log(`  - CER : ${path.relative(ROOT_DIR, CER_PATH)}`);
  console.log(`  - PASS: ${path.relative(ROOT_DIR, PASS_PATH)}`);
  console.log(`  - Thumbprint: ${thumbprint}`);
  console.log('');
  console.log('NOT: Bu kendi imzalı (self-signed) sertifika, "npm run pc:cert:trust" sonrası YALNIZCA bu PC üzerinde yerel test güveni sağlar.');
  console.log('Kamuya açık kullanıcıların Windows SmartScreen uyarısını tamamen kaldırmak için ticari bir CA kod imzalama sertifikası (WIN_CSC_LINK) gerekir.');
}

function trustLocalCert() {
  if (process.platform !== 'win32') {
    throw new Error('Yerel Windows sertifika güveni yalnızca Windows üzerinde ayarlanabilir.');
  }
  if (!fs.existsSync(CER_PATH)) {
    throw new Error(`Sertifika bulunamadı: ${CER_PATH}. Önce "npm run pc:cert:create" çalıştırın.`);
  }

  const psScript = [
    '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8;',
    '$cRoot = Import-Certificate -FilePath $env:BP_CER_PATH -CertStoreLocation "Cert:\\CurrentUser\\Root";',
    '$cPub = Import-Certificate -FilePath $env:BP_CER_PATH -CertStoreLocation "Cert:\\CurrentUser\\TrustedPublisher";',
    '[PSCustomObject]@{ RootThumbprint = [string]$cRoot.Thumbprint; PublisherThumbprint = [string]$cPub.Thumbprint } | ConvertTo-Json -Compress'
  ].join(' ');

  const raw = execFileSync(
    'powershell.exe',
    ['-NoProfile', '-Command', psScript],
    {
      encoding: 'utf8',
      env: {
        ...process.env,
        BP_CER_PATH: CER_PATH
      }
    }
  ).trim();

  const parsed = JSON.parse(raw || '{}');
  if (!parsed.RootThumbprint || !parsed.PublisherThumbprint || parsed.RootThumbprint !== parsed.PublisherThumbprint) {
    throw new Error(`Sertifika doğrulaması başarısız: ${raw}`);
  }

  console.log(`[pc:cert:trust] Sertifika CurrentUser\\Root ve CurrentUser\\TrustedPublisher depolarına eklendi (${parsed.RootThumbprint}).`);
}

function inspectWindowsCertStoresReadOnly() {
  if (process.platform !== 'win32') {
    return { supported: false, localThumbprint: '', subject: '', inRoot: false, inTrustedPublisher: false, storeHits: [] };
  }

  const psScript = [
    '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8;',
    '$localThumb = ""; $localSubject = "";',
    'if ($env:BP_CER_PATH -and (Test-Path -LiteralPath $env:BP_CER_PATH)) {',
    '  $cert = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2($env:BP_CER_PATH);',
    '  $localThumb = [string]$cert.Thumbprint;',
    '  $localSubject = [string]$cert.Subject;',
    '}',
    '$rootAll = @(Get-ChildItem Cert:\\CurrentUser\\Root -ErrorAction SilentlyContinue);',
    '$pubAll = @(Get-ChildItem Cert:\\CurrentUser\\TrustedPublisher -ErrorAction SilentlyContinue);',
    '$inRoot = [bool]($localThumb -and ($rootAll | Where-Object { $_.Thumbprint -eq $localThumb }));',
    '$inPub = [bool]($localThumb -and ($pubAll | Where-Object { $_.Thumbprint -eq $localThumb }));',
    '$matching = @();',
    'foreach ($c in $rootAll) {',
    '  if ($c.Subject -match "Vardenk Local Publisher|BütçePro Local Publisher") {',
    '    $hasPub = [bool]($pubAll | Where-Object { $_.Thumbprint -eq $c.Thumbprint });',
    '    $matching += [PSCustomObject]@{ Thumbprint = [string]$c.Thumbprint; Subject = [string]$c.Subject; TrustedPublisher = $hasPub };',
    '  }',
    '}',
    '[PSCustomObject]@{ localThumbprint = $localThumb; subject = $localSubject; inRoot = $inRoot; inTrustedPublisher = $inPub; storeHits = $matching } | ConvertTo-Json -Compress -Depth 4'
  ].join(' ');

  try {
    const raw = execFileSync(
      'powershell.exe',
      ['-NoProfile', '-Command', psScript],
      {
        encoding: 'utf8',
        env: {
          ...process.env,
          BP_CER_PATH: fs.existsSync(CER_PATH) ? CER_PATH : ''
        }
      }
    ).trim();
    const parsed = JSON.parse(raw || '{}');
    return {
      supported: true,
      localThumbprint: String(parsed.localThumbprint || ''),
      subject: String(parsed.subject || ''),
      inRoot: Boolean(parsed.inRoot),
      inTrustedPublisher: Boolean(parsed.inTrustedPublisher),
      storeHits: Array.isArray(parsed.storeHits) ? parsed.storeHits : []
    };
  } catch (err) {
    return {
      supported: true,
      error: err && err.message ? err.message : 'store_query_failed',
      localThumbprint: '',
      subject: '',
      inRoot: false,
      inTrustedPublisher: false,
      storeHits: []
    };
  }
}

function showCertStatus() {
  const hasWinCscLink = Boolean(String(process.env.WIN_CSC_LINK || process.env.CSC_LINK || '').trim());
  const hasWinCscPass = Boolean(String(process.env.WIN_CSC_KEY_PASSWORD || process.env.CSC_KEY_PASSWORD || '').trim());
  const hasPfx = fs.existsSync(PFX_PATH);
  const hasCer = fs.existsSync(CER_PATH);
  const hasPass = fs.existsSync(PASS_PATH);

  console.log('[pc:cert:status] Vardenk Windows Kod İmzalama Durumu (salt okunur):');
  console.log(`  - Ortam değişkeni WIN_CSC_LINK / CSC_LINK      : ${hasWinCscLink ? 'Ayarlı' : 'Ayarlı değil'}`);
  console.log(`  - Ortam değişkeni WIN_CSC_KEY_PASSWORD         : ${hasWinCscPass ? 'Ayarlı' : 'Ayarlı değil'}`);
  console.log(`  - Yerel PFX dosyası (${path.relative(ROOT_DIR, PFX_PATH)}) : ${hasPfx ? 'Mevcut' : 'Yok'}`);
  console.log(`  - Yerel CER dosyası (${path.relative(ROOT_DIR, CER_PATH)}) : ${hasCer ? 'Mevcut' : 'Yok'}`);
  console.log(`  - Yerel parola dosyası                         : ${hasPass ? 'Mevcut' : 'Yok'}`);

  const store = inspectWindowsCertStoresReadOnly();
  if (!store.supported) {
    console.log('  - Windows Sertifika Deposu                   : Bu platformda kullanılamaz (yalnız Windows)');
    return;
  }
  if (store.error) {
    console.log(`  - Windows Sertifika Deposu                   : Okunamadı (${store.error})`);
    return;
  }

  if (store.localThumbprint) {
    console.log(`  - Yerel CER Parmak İzi (Thumbprint)            : ${store.localThumbprint}`);
    console.log(`  - Yerel CER Konusu (Subject)                   : ${store.subject}`);
    console.log(`  - Cert:\\CurrentUser\\Root güveni               : ${store.inRoot ? 'Güvenilen Kök içinde mevcut' : 'Bulunamadı'}`);
    console.log(`  - Cert:\\CurrentUser\\TrustedPublisher güveni   : ${store.inTrustedPublisher ? 'Güvenilen Yayımcılar içinde mevcut' : 'Bulunamadı'}`);
  } else {
    console.log('  - Yerel CER Parmak İzi (Thumbprint)            : Yerel sertifika henüz oluşturulmamış');
  }

  if (store.storeHits.length > 0) {
    console.log(`  - Depodaki Vardenk/BütçePro Kök Sertifikaları : ${store.storeHits.length} kayıt`);
    for (const hit of store.storeHits) {
      console.log(`      * ${hit.Thumbprint} | ${hit.Subject} | TrustedPublisher=${hit.TrustedPublisher ? 'Evet' : 'Hayır'}`);
    }
  } else {
    console.log('  - Depodaki Vardenk/BütçePro Kök Sertifikaları : Kayıt yok');
  }
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes('--create')) {
    createLocalCert();
    return;
  }
  if (args.includes('--trust')) {
    trustLocalCert();
    return;
  }
  if (args.includes('--status')) {
    showCertStatus();
    return;
  }
  console.log('Kullanım: node scripts/setup-local-signing-cert.mjs [--create | --trust | --status]');
  process.exit(1);
}

main();
