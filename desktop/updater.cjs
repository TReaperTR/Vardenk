'use strict';

const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');
const crypto = require('node:crypto');

const DEFAULT_RELEASE_REPO = 'TReaperTR/Vardenk';
const REPO_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

function normalizeVersion(raw) {
  const cleaned = String(raw || '').trim().replace(/^[vV]+/, '').split('+')[0];
  return cleaned || '0.0.0';
}

function parseSemverParts(raw) {
  const norm = normalizeVersion(raw);
  const dashIdx = norm.indexOf('-');
  const coreStr = dashIdx === -1 ? norm : norm.slice(0, dashIdx);
  const preStr = dashIdx === -1 ? '' : norm.slice(dashIdx + 1);
  const nums = coreStr.split('.').map((part) => {
    const m = String(part).match(/^(\d+)/);
    return m ? Number(m[1]) : 0;
  });
  return {
    major: nums[0] || 0,
    minor: nums[1] || 0,
    patch: nums[2] || 0,
    pre: preStr ? preStr.split('.') : []
  };
}

function compareSemver(a, b) {
  const pa = parseSemverParts(a);
  const pb = parseSemverParts(b);

  if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1;
  if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1;
  if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1;

  if (pa.pre.length === 0 && pb.pre.length === 0) return 0;
  if (pa.pre.length === 0) return 1;
  if (pb.pre.length === 0) return -1;

  const maxLen = Math.max(pa.pre.length, pb.pre.length);
  for (let i = 0; i < maxLen; i += 1) {
    if (i >= pa.pre.length) return -1;
    if (i >= pb.pre.length) return 1;
    const sa = pa.pre[i];
    const sb = pb.pre[i];
    const na = /^\d+$/.test(sa) ? Number(sa) : null;
    const nb = /^\d+$/.test(sb) ? Number(sb) : null;
    if (na !== null && nb !== null) {
      if (na !== nb) return na > nb ? 1 : -1;
    } else if (na !== null) {
      return -1;
    } else if (nb !== null) {
      return 1;
    } else if (sa !== sb) {
      return sa > sb ? 1 : -1;
    }
  }
  return 0;
}

function classifyReleaseAsset(name) {
  const s = String(name || '');
  if (/sha256sums/i.test(s) || /\.sha256$/i.test(s)) return 'checksums';
  if (/\.exe$/i.test(s) && /setup|installer|kurulum/i.test(s)) return 'setup';
  if (/\.exe$/i.test(s) && /portable/i.test(s)) return 'portable';
  if (/\.apk$/i.test(s)) return 'apk';
  return 'other';
}

function parseSha256Sums(text) {
  const map = {};
  const lines = String(text || '').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const m = trimmed.match(/^([a-fA-F0-9]{64})\s+[*]?(.+)$/);
    if (!m) continue;
    const hash = m[1].toLowerCase();
    const rawName = m[2].trim();
    const base = path.posix.basename(rawName.replace(/\\/g, '/'));
    if (rawName) map[rawName] = hash;
    if (base) map[base] = hash;
  }
  return map;
}

function httpsGetTextWithRedirects(urlString, headers, timeoutMs, maxRedirects = 5) {
  return new Promise((resolve, reject) => {
    let currentUrl;
    try {
      currentUrl = new URL(urlString);
    } catch (err) {
      reject(err);
      return;
    }

    if (currentUrl.protocol !== 'https:') {
      reject(new Error('Yalnızca HTTPS bağlantıları desteklenir.'));
      return;
    }

    const req = https.request(
      currentUrl,
      {
        method: 'GET',
        headers: { ...headers }
      },
      (res) => {
        const status = res.statusCode || 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          if (maxRedirects <= 0) {
            reject(new Error('Çok fazla yönlendirme (redirect).'));
            return;
          }
          let nextUrl;
          try {
            nextUrl = new URL(res.headers.location, currentUrl);
          } catch (err) {
            reject(err);
            return;
          }
          if (nextUrl.protocol !== 'https:') {
            reject(new Error('HTTPS dışı yönlendirme reddedildi.'));
            return;
          }
          const nextHeaders = { ...headers };
          if (nextUrl.origin !== currentUrl.origin) {
            delete nextHeaders.Authorization;
            delete nextHeaders.authorization;
          }
          httpsGetTextWithRedirects(nextUrl.toString(), nextHeaders, timeoutMs, maxRedirects - 1)
            .then(resolve, reject);
          return;
        }

        const chunks = [];
        res.setEncoding('utf8');
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          resolve({
            ok: status >= 200 && status < 300,
            status,
            textBody: chunks.join('')
          });
        });
      }
    );

    req.setTimeout(timeoutMs, () => {
      const err = new Error('İstek zaman aşımına uğradı.');
      err.code = 'ETIMEDOUT';
      req.destroy(err);
    });
    req.on('error', reject);
    req.end();
  });
}

async function performTextFetch({ url, headers, timeoutMs, fetchImpl }) {
  if (typeof fetchImpl === 'function') {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const res = await fetchImpl(url, {
        method: 'GET',
        headers,
        signal: controller ? controller.signal : undefined
      });
      const textBody = typeof res.text === 'function'
        ? await res.text()
        : (typeof res.json === 'function' ? JSON.stringify(await res.json()) : '');
      return {
        ok: Boolean(res.ok),
        status: Number(res.status || 0),
        textBody
      };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  return httpsGetTextWithRedirects(url, headers, timeoutMs);
}

async function fetchChecksumMap({ checksumAsset, token, currentVersion, timeoutMs = 10000, fetchImpl }) {
  if (!checksumAsset) return {};
  const cleanToken = String(token || '').trim();
  const targetUrl = cleanToken && checksumAsset.apiAssetUrl
    ? checksumAsset.apiAssetUrl
    : (checksumAsset.downloadUrl || checksumAsset.apiAssetUrl);
  if (!targetUrl) return {};

  const headers = {
    Accept: 'application/octet-stream',
    'User-Agent': `ButcePro-Desktop/${normalizeVersion(currentVersion || '2.1.0')}`
  };
  if (cleanToken) {
    headers.Authorization = `Bearer ${cleanToken}`;
  }

  try {
    const res = await performTextFetch({ url: targetUrl, headers, timeoutMs, fetchImpl });
    if (!res.ok) return {};
    return parseSha256Sums(res.textBody);
  } catch (_) {
    return {};
  }
}

function sortChecksumAssets(assets) {
  const rank = (name) => {
    const low = String(name || '').trim().toLowerCase();
    if (low === 'sha256sums.txt') return 0;
    if (low.includes('desktop') || low.includes('win')) return 1;
    if (low.includes('android')) return 3;
    return 2;
  };
  return (Array.isArray(assets) ? assets : [])
    .filter((a) => a && a.kind === 'checksums')
    .sort((a, b) => {
      const ra = rank(a.name);
      const rb = rank(b.name);
      if (ra !== rb) return ra - rb;
      return String(a.name || '').localeCompare(String(b.name || ''));
    });
}

async function fetchMergedChecksumMap({ checksumAssets, token, currentVersion, timeoutMs = 10000, fetchImpl }) {
  const merged = {};
  const list = Array.isArray(checksumAssets) ? checksumAssets : [];
  for (const checksumAsset of list) {
    const partial = await fetchChecksumMap({
      checksumAsset,
      token,
      currentVersion,
      timeoutMs,
      fetchImpl
    });
    for (const [k, v] of Object.entries(partial)) {
      if (!Object.prototype.hasOwnProperty.call(merged, k)) {
        merged[k] = v;
      }
    }
  }
  return merged;
}

async function checkCustomFeed(options = {}) {
  const currentVersion = normalizeVersion(options.currentVersion || '2.2.0');
  const rawFeedUrl = String(options.feedUrl || '').trim();
  const timeoutMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : 10000;
  const fetchImpl = options.fetchImpl;

  let parsedFeed;
  try {
    parsedFeed = new URL(rawFeedUrl);
  } catch (_) {
    return {
      status: 'error',
      currentVersion,
      latestVersion: '',
      feedUrl: rawFeedUrl,
      releasesUrl: rawFeedUrl,
      assets: [],
      checksumAsset: null,
      message: 'Geçersiz güncelleme besleme (feedUrl) adresi.'
    };
  }

  if (parsedFeed.protocol !== 'https:') {
    return {
      status: 'error',
      currentVersion,
      latestVersion: '',
      feedUrl: rawFeedUrl,
      releasesUrl: rawFeedUrl,
      assets: [],
      checksumAsset: null,
      message: 'Güvenlik nedeniyle yalnızca HTTPS güncelleme beslemeleri kabul edilir.'
    };
  }

  const headers = {
    Accept: 'application/json',
    'User-Agent': `ButcePro-Desktop/${currentVersion}`
  };

  let res;
  try {
    res = await performTextFetch({ url: parsedFeed.toString(), headers, timeoutMs, fetchImpl });
  } catch (err) {
    return {
      status: 'offline',
      currentVersion,
      latestVersion: '',
      feedUrl: parsedFeed.toString(),
      releasesUrl: parsedFeed.toString(),
      assets: [],
      checksumAsset: null,
      message: 'Güncelleme beslemesine erişilemedi (çevrimdışı veya zaman aşımı).',
      error: err && err.message ? err.message : 'network_error'
    };
  }

  if (res.status === 401 || res.status === 403) {
    return {
      status: 'auth-required',
      currentVersion,
      latestVersion: '',
      feedUrl: parsedFeed.toString(),
      releasesUrl: parsedFeed.toString(),
      assets: [],
      checksumAsset: null,
      message: 'Güncelleme beslemesi erişim izni gerektiriyor.'
    };
  }

  if (!res.ok) {
    return {
      status: 'error',
      currentVersion,
      latestVersion: '',
      feedUrl: parsedFeed.toString(),
      releasesUrl: parsedFeed.toString(),
      assets: [],
      checksumAsset: null,
      message: `Güncelleme beslemesi okunamadı (HTTP ${res.status}).`
    };
  }

  let data;
  try {
    data = JSON.parse(res.textBody || '{}');
  } catch (_) {
    return {
      status: 'error',
      currentVersion,
      latestVersion: '',
      feedUrl: parsedFeed.toString(),
      releasesUrl: parsedFeed.toString(),
      assets: [],
      checksumAsset: null,
      message: 'Güncelleme beslemesi JSON yanıtı çözümlenemedi.'
    };
  }

  const latestVersion = normalizeVersion(data.version || data.tag_name || data.name || '');
  const rawAssets = Array.isArray(data.assets) ? data.assets : [];
  const assets = rawAssets.map((a, idx) => {
    const name = String(a && a.name ? a.name : '');
    return {
      id: a && a.id !== undefined ? a.id : idx + 1,
      name,
      size: Number((a && a.size) || 0),
      downloadUrl: String((a && (a.downloadUrl || a.browser_download_url || a.url)) || ''),
      apiAssetUrl: String((a && (a.apiAssetUrl || a.url)) || ''),
      kind: (a && a.kind) ? String(a.kind) : classifyReleaseAsset(name),
      expectedSha256: String((a && (a.expectedSha256 || a.sha256)) || '').trim().toLowerCase()
    };
  });
  const checksumAssets = sortChecksumAssets(assets);
  const checksumAsset = checksumAssets[0] || null;
  if (checksumAssets.length > 0 && options.includeChecksums !== false) {
    const sums = await fetchMergedChecksumMap({
      checksumAssets,
      token: '',
      currentVersion,
      timeoutMs,
      fetchImpl
    });
    for (const asset of assets) {
      const baseName = path.posix.basename(String(asset.name || '').replace(/\\/g, '/'));
      const matched = sums[asset.name] || sums[baseName] || '';
      if (!asset.expectedSha256 && matched && /^[a-f0-9]{64}$/i.test(matched)) {
        asset.expectedSha256 = matched.toLowerCase();
      }
    }
  }

  const htmlUrl = String(data.htmlUrl || data.html_url || parsedFeed.toString());
  const cmp = compareSemver(latestVersion, currentVersion);
  return {
    status: cmp > 0 ? 'update-available' : 'up-to-date',
    currentVersion,
    latestVersion,
    releaseName: String(data.releaseName || data.name || `v${latestVersion}`),
    releaseNotes: String(data.notes || data.body || ''),
    publishedAt: String(data.publishedAt || data.published_at || ''),
    htmlUrl,
    releasesUrl: htmlUrl,
    feedUrl: parsedFeed.toString(),
    assets,
    checksumAsset,
    message: cmp > 0
      ? `Yeni sürüm kullanılabilir: v${latestVersion} (mevcut: v${currentVersion}).`
      : `Vardenk güncel (v${currentVersion}).`
  };
}

async function checkGithubRelease(options = {}) {
  const customFeedUrl = String(options.feedUrl || '').trim();
  if (customFeedUrl) {
    return checkCustomFeed({
      currentVersion: options.currentVersion,
      feedUrl: customFeedUrl,
      timeoutMs: options.timeoutMs,
      includeChecksums: options.includeChecksums,
      fetchImpl: options.fetchImpl
    });
  }

  const currentVersion = normalizeVersion(options.currentVersion || '2.2.0');
  const rawRepo = String(options.repo || DEFAULT_RELEASE_REPO).trim();
  const repo = REPO_PATTERN.test(rawRepo) ? rawRepo : DEFAULT_RELEASE_REPO;
  const cleanToken = String(options.token || '').trim();
  const timeoutMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : 10000;
  const fetchImpl = options.fetchImpl;
  const releasesUrl = `https://github.com/${repo}/releases`;
  const apiUrl = `https://api.github.com/repos/${repo}/releases/latest`;

  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': `ButcePro-Desktop/${currentVersion}`
  };
  if (cleanToken) {
    headers.Authorization = `Bearer ${cleanToken}`;
  }

  let res;
  try {
    res = await performTextFetch({ url: apiUrl, headers, timeoutMs, fetchImpl });
  } catch (err) {
    return {
      status: 'offline',
      currentVersion,
      latestVersion: '',
      repo,
      releasesUrl,
      assets: [],
      checksumAsset: null,
      message: 'GitHub sürüm sunucusuna erişilemedi (çevrimdışı veya zaman aşımı).',
      error: err && err.message ? err.message : 'network_error'
    };
  }

  if (res.status === 401 || res.status === 403 || (res.status === 404 && !cleanToken)) {
    return {
      status: 'auth-required',
      currentVersion,
      latestVersion: '',
      repo,
      releasesUrl,
      assets: [],
      checksumAsset: null,
      message: 'Depo özel veya erişim belirteci gerekiyor. Özel Depo Erişim Ayarından belirteç girebilir veya GitHub Sürümleri sayfasını açabilirsiniz.'
    };
  }

  if (res.status === 404 && cleanToken) {
    return {
      status: 'no-release',
      currentVersion,
      latestVersion: '',
      repo,
      releasesUrl,
      assets: [],
      checksumAsset: null,
      message: 'Bu depoda henüz yayınlanmış bir sürüm bulunamadı.'
    };
  }

  if (!res.ok) {
    return {
      status: 'error',
      currentVersion,
      latestVersion: '',
      repo,
      releasesUrl,
      assets: [],
      checksumAsset: null,
      message: `Sürüm denetimi başarısız oldu (HTTP ${res.status}).`
    };
  }

  let data;
  try {
    data = JSON.parse(res.textBody || '{}');
  } catch (_) {
    return {
      status: 'error',
      currentVersion,
      latestVersion: '',
      repo,
      releasesUrl,
      assets: [],
      checksumAsset: null,
      message: 'GitHub sürüm yanıtı çözümlenemedi.'
    };
  }

  const latestVersion = normalizeVersion(data.tag_name || data.name || '');
  const rawAssets = Array.isArray(data.assets) ? data.assets : [];
  const assets = rawAssets.map((a) => ({
    id: a.id,
    name: String(a.name || ''),
    size: Number(a.size || 0),
    downloadUrl: String(a.browser_download_url || ''),
    apiAssetUrl: String(a.url || ''),
    kind: classifyReleaseAsset(a.name),
    expectedSha256: ''
  }));
  const checksumAssets = sortChecksumAssets(assets);
  const checksumAsset = checksumAssets[0] || null;

  if (checksumAssets.length > 0 && options.includeChecksums !== false) {
    const sums = await fetchMergedChecksumMap({
      checksumAssets,
      token: cleanToken,
      currentVersion,
      timeoutMs,
      fetchImpl
    });
    for (const asset of assets) {
      const baseName = path.posix.basename(String(asset.name || '').replace(/\\/g, '/'));
      const matched = sums[asset.name] || sums[baseName] || '';
      if (matched && /^[a-f0-9]{64}$/i.test(matched)) {
        asset.expectedSha256 = matched.toLowerCase();
      }
    }
  }

  const cmp = compareSemver(latestVersion, currentVersion);
  return {
    status: cmp > 0 ? 'update-available' : 'up-to-date',
    currentVersion,
    latestVersion,
    releaseName: String(data.name || data.tag_name || latestVersion),
    releaseNotes: String(data.body || ''),
    publishedAt: String(data.published_at || ''),
    htmlUrl: String(data.html_url || releasesUrl),
    releasesUrl,
    repo,
    assets,
    checksumAsset,
    message: cmp > 0
      ? `Yeni sürüm kullanılabilir: v${latestVersion} (mevcut: v${currentVersion}).`
      : `Vardenk güncel (v${currentVersion}).`
  };
}

function downloadReleaseAsset(options = {}) {
  const {
    downloadUrl,
    apiAssetUrl,
    token,
    destPath,
    expectedSha256,
    requireSha256 = false,
    onProgress,
    timeoutMs = 120000
  } = options;

  return new Promise((resolve, reject) => {
    if (!destPath) {
      reject(new Error('Hedef dosya yolu belirtilmedi.'));
      return;
    }

    const cleanToken = String(token || '').trim();
    const initialUrlStr = cleanToken && apiAssetUrl ? apiAssetUrl : (downloadUrl || apiAssetUrl);
    if (!initialUrlStr) {
      reject(new Error('İndirme bağlantısı bulunamadı.'));
      return;
    }

    let initialUrl;
    try {
      initialUrl = new URL(initialUrlStr);
    } catch (err) {
      reject(err);
      return;
    }

    if (initialUrl.protocol !== 'https:') {
      reject(new Error('Güvenlik nedeniyle yalnızca HTTPS indirme bağlantıları kabul edilir.'));
      return;
    }

    const partPath = `${destPath}.part`;
    const isExe = destPath.toLowerCase().endsWith('.exe');
    const cleanExpectedSha = String(expectedSha256 || '').trim().toLowerCase();
    const hasValidExpectedSha = /^[a-f0-9]{64}$/.test(cleanExpectedSha);

    if (cleanExpectedSha && !hasValidExpectedSha) {
      reject(new Error('Geçersiz beklenen SHA-256 sağlama toplamı biçimi.'));
      return;
    }
    if (requireSha256 && !hasValidExpectedSha) {
      reject(new Error('Güvenlik nedeniyle SHA-256 doğrulama özeti (SHA256SUMS.txt) zorunludur.'));
      return;
    }

    function cleanupPart() {
      try {
        if (fs.existsSync(partPath)) fs.unlinkSync(partPath);
      } catch (_) {}
    }

    const initialHeaders = {
      Accept: 'application/octet-stream',
      'User-Agent': 'ButcePro-Desktop-Updater/2.1.0'
    };
    if (cleanToken) {
      initialHeaders.Authorization = `Bearer ${cleanToken}`;
    }

    function requestWithRedirects(currentUrl, headers, remainingRedirects) {
      if (currentUrl.protocol !== 'https:') {
        cleanupPart();
        reject(new Error('HTTPS dışı yönlendirme engellendi.'));
        return;
      }

      const req = https.request(
        currentUrl,
        {
          method: 'GET',
          headers
        },
        (res) => {
          const status = res.statusCode || 0;
          if (status >= 300 && status < 400 && res.headers.location) {
            res.resume();
            if (remainingRedirects <= 0) {
              cleanupPart();
              reject(new Error('Çok fazla indirme yönlendirmesi.'));
              return;
            }
            let nextUrl;
            try {
              nextUrl = new URL(res.headers.location, currentUrl);
            } catch (err) {
              cleanupPart();
              reject(err);
              return;
            }
            if (nextUrl.protocol !== 'https:') {
              cleanupPart();
              reject(new Error('HTTPS dışı yönlendirme engellendi.'));
              return;
            }
            const nextHeaders = { ...headers };
            if (nextUrl.origin !== currentUrl.origin) {
              delete nextHeaders.Authorization;
              delete nextHeaders.authorization;
            }
            requestWithRedirects(nextUrl, nextHeaders, remainingRedirects - 1);
            return;
          }

          if (status < 200 || status >= 300) {
            res.resume();
            cleanupPart();
            reject(new Error(`Dosya indirilemedi (HTTP ${status}).`));
            return;
          }

          try {
            fs.mkdirSync(path.dirname(destPath), { recursive: true });
          } catch (err) {
            res.resume();
            reject(err);
            return;
          }

          const totalBytes = Number(res.headers['content-length'] || 0);
          let receivedBytes = 0;
          const headBytes = [];
          const hasher = crypto.createHash('sha256');
          const out = fs.createWriteStream(partPath);
          let settled = false;

          function fail(err) {
            if (settled) return;
            settled = true;
            try { out.destroy(); } catch (_) {}
            try { res.destroy(); } catch (_) {}
            cleanupPart();
            reject(err);
          }

          out.on('error', fail);
          res.on('error', fail);

          res.on('data', (chunk) => {
            receivedBytes += chunk.length;
            hasher.update(chunk);
            if (headBytes.length < 2) {
              for (let i = 0; i < chunk.length && headBytes.length < 2; i += 1) {
                headBytes.push(chunk[i]);
              }
            }
            if (typeof onProgress === 'function') {
              const percent = totalBytes > 0
                ? Math.min(100, Math.round((receivedBytes / totalBytes) * 100))
                : 0;
              try {
                onProgress({ receivedBytes, totalBytes, percent });
              } catch (_) {}
            }
          });

          res.pipe(out);

          out.on('finish', () => {
            if (settled) return;
            settled = true;
            try {
              const peVerified = isExe
                ? (headBytes.length >= 2 && headBytes[0] === 0x4d && headBytes[1] === 0x5a)
                : true;
              if (isExe && !peVerified) {
                cleanupPart();
                reject(new Error('İndirilen .exe dosyası geçerli PE (MZ) imzasına sahip değil.'));
                return;
              }

              const actualSha256 = hasher.digest('hex').toLowerCase();
              const sha256Verified = Boolean(hasValidExpectedSha && actualSha256 === cleanExpectedSha);
              if (hasValidExpectedSha && !sha256Verified) {
                cleanupPart();
                reject(new Error(`SHA-256 doğrulaması başarısız (beklenen: ${cleanExpectedSha.slice(0, 12)}..., alınan: ${actualSha256.slice(0, 12)}...).`));
                return;
              }
              if (requireSha256 && !sha256Verified) {
                cleanupPart();
                reject(new Error('SHA-256 doğrulaması sağlanamadı; dosya reddedildi.'));
                return;
              }

              fs.renameSync(partPath, destPath);
              if (typeof onProgress === 'function') {
                try {
                  onProgress({ receivedBytes, totalBytes: totalBytes || receivedBytes, percent: 100 });
                } catch (_) {}
              }
              resolve({
                ok: true,
                filePath: destPath,
                bytes: receivedBytes,
                sha256: actualSha256,
                peVerified,
                sha256Verified
              });
            } catch (err) {
              cleanupPart();
              reject(err);
            }
          });
        }
      );

      req.setTimeout(timeoutMs, () => {
        const err = new Error('İndirme zaman aşımına uğradı.');
        err.code = 'ETIMEDOUT';
        req.destroy(err);
      });
      req.on('error', (err) => {
        cleanupPart();
        reject(err);
      });
      req.end();
    }

    requestWithRedirects(initialUrl, initialHeaders, 5);
  });
}

module.exports = {
  DEFAULT_RELEASE_REPO,
  normalizeVersion,
  compareSemver,
  classifyReleaseAsset,
  parseSha256Sums,
  checkCustomFeed,
  checkGithubRelease,
  downloadReleaseAsset
};
