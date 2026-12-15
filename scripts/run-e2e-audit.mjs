#!/usr/bin/env node
/**
 * Vardenk Real Chromium / Electron E2E Audit Runner (v4.3.0)
 * Launches real Electron (desktop/electron-main.cjs) with isolated userData/documents/temp directories
 * across three OS process lifetimes to verify:
 *   1. Cold restart persistence & Kisisel <-> Isletme profile isolation (localStorage, IndexedDB, SQLite, safeStorage)
 *   2. Veresiye payments[] + target wallet sync + Undo & Gun Sonu Kasa reconciliation save
 *   3. Live .csv (Turkish thousands 1.250, trailing minus 500,00-, ; delimiter) & synthetic deflated EOCD .xlsx import + Undo
 *   4. receipt_blobs real IndexedDB add + orphan blob cleanup when deleting the transaction
 *   5. Local HTTP Mock Gist + ETag 304 + DEK E2EE (vardenk-e2ee-v1) wrong-passphrase guard & real VDK-... recovery key unlock/reset
 *   6. Modals (#txModal, #affordModal, #dayEndCashModal, #stmtImportModal), role="dialog", focus trap & ivory/obsidian themes
 *   7. v4.3.0 Modern 2026 UX: :has() active sidebar dot, single-line .bp-bank-card-pro strip, #q15LivePreview +500 TR format,
 *      Ctrl+K ArrowDown aria-activedescendant + Escape focus return, 1440->390->1440 resize draft/focus & 390x844 #affordStickyVerdictBar
 *   8. 10,000-row real Chromium pagination render & Turkish diacritic-folded SQLite search latency
 *   9. Cold restart PBKDF2 PIN deferred render (#pinLockScreen, dataset.pinDeferred) + wrong/right unlock
 *  10. Zero Electron safeStorage deprecation warnings, zero console errors (Electron 45 details API) & zero CSP violations
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const WWW_INDEX = path.join(ROOT_DIR, 'www', 'index.html');
const ELECTRON_MAIN = path.join(ROOT_DIR, 'desktop', 'electron-main.cjs');

const E2E_TX_TITLE = 'E2E_PERSIST_TX_V4';
const E2E_TX_AMOUNT = 432.5;
const E2E_VERESIYE_PERSON = 'E2E_VERESIYE_KISI';
const E2E_VERESIYE_AMOUNT = 750;
const E2E_VERESIYE_NOTE = 'E2E_VERESIYE_NOT';
const E2E_BIZ_TX_TITLE = 'E2E_BIZ_TX_V41';
const E2E_BIZ_TX_AMOUNT = 1850;
const E2E_BIZ_VERESIYE_PERSON = 'E2E_BIZ_VERESIYE';
const E2E_BIZ_VERESIYE_AMOUNT = 920;
const E2E_GIST_ID = 'e2e-gist-v41';
const E2E_TOKEN = 'ghp_e2e_mock_token_vardenk_410_test';
const E2E_PASSPHRASE = 'Vardenk-E2E-ZeroKnowledge#2026!';
const E2E_NEW_PASSPHRASE = 'Vardenk-E2E-Recovered#2026!';
const E2E_PIN_CODE = '1923';
const E2E_TINY_PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';

function computeCrc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i];
    for (let b = 0; b < 8; b += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildSyntheticDeflatedXlsxBase64() {
  const sharedStringsXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="5" uniqueCount="5">',
    '<si><t>Tarih</t></si>',
    '<si><t>Açıklama</t></si>',
    '<si><t>Tutar</t></si>',
    '<si><t>26.11.2026</t></si>',
    '<si><t>E2E XLSX Toptancı &amp; Ltd</t></si>',
    '</sst>'
  ].join('');

  const sheet1Xml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
    '<sheetData>',
    '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row>',
    '<row r="2"><c r="A2" t="s"><v>3</v></c><c r="B2" t="s"><v>4</v></c><c r="C2"><v>2450.75</v></c></row>',
    '<row r="3"><c r="A3" t="inlineStr"><is><t>26.11.2026</t></is></c><c r="B3" t="inlineStr"><is><t>E2E XLSX </t><t>Kargo &amp; Fiş</t></is></c><c r="C3"><v>-315.25</v></c></row>',
    '</sheetData>',
    '</worksheet>'
  ].join('');

  const files = [
    { name: 'xl/sharedStrings.xml', data: Buffer.from(sharedStringsXml, 'utf8') },
    { name: 'xl/worksheets/sheet1.xml', data: Buffer.from(sheet1Xml, 'utf8') }
  ];

  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const f of files) {
    const nameBuf = Buffer.from(f.name, 'utf8');
    const compressed = zlib.deflateRawSync(f.data);
    const crc = computeCrc32(f.data);

    const localHdr = Buffer.alloc(30);
    localHdr.writeUInt32LE(0x04034b50, 0);
    localHdr.writeUInt16LE(20, 4);
    localHdr.writeUInt16LE(0, 6);
    localHdr.writeUInt16LE(8, 8);
    localHdr.writeUInt16LE(0, 10);
    localHdr.writeUInt16LE(0, 12);
    localHdr.writeUInt32LE(crc, 14);
    localHdr.writeUInt32LE(compressed.length, 18);
    localHdr.writeUInt32LE(f.data.length, 22);
    localHdr.writeUInt16LE(nameBuf.length, 26);
    localHdr.writeUInt16LE(0, 28);

    localParts.push(localHdr, nameBuf, compressed);

    const centralHdr = Buffer.alloc(46);
    centralHdr.writeUInt32LE(0x02014b50, 0);
    centralHdr.writeUInt16LE(20, 4);
    centralHdr.writeUInt16LE(20, 6);
    centralHdr.writeUInt16LE(0, 8);
    centralHdr.writeUInt16LE(8, 10);
    centralHdr.writeUInt16LE(0, 12);
    centralHdr.writeUInt16LE(0, 14);
    centralHdr.writeUInt32LE(crc, 16);
    centralHdr.writeUInt32LE(compressed.length, 20);
    centralHdr.writeUInt32LE(f.data.length, 24);
    centralHdr.writeUInt16LE(nameBuf.length, 28);
    centralHdr.writeUInt16LE(0, 30);
    centralHdr.writeUInt16LE(0, 32);
    centralHdr.writeUInt16LE(0, 34);
    centralHdr.writeUInt16LE(0, 36);
    centralHdr.writeUInt32LE(0, 38);
    centralHdr.writeUInt32LE(offset, 42);

    centralParts.push(centralHdr, nameBuf);
    offset += localHdr.length + nameBuf.length + compressed.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]).toString('base64');
}

function startMockGistServer() {
  return new Promise((resolve, reject) => {
    const state = {
      gistId: E2E_GIST_ID,
      revision: 1,
      etag: '"vardenk-e2e-etag-1"',
      getCount: 0,
      status304Count: 0,
      patchCount: 0,
      postCount: 0,
      files: {
        'butcepro-data.json': {
          filename: 'butcepro-data.json',
          truncated: false,
          content: ''
        }
      }
    };

    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
      'Access-Control-Allow-Headers': '*',
      'Access-Control-Expose-Headers': 'ETag, Content-Type'
    };

    function sendJson(res, statusCode, payload, extraHeaders = {}) {
      const body = JSON.stringify(payload);
      res.writeHead(statusCode, {
        'Content-Type': 'application/json; charset=utf-8',
        ...corsHeaders,
        ...extraHeaders
      });
      res.end(body);
    }

    function readBody(req) {
      return new Promise((resBody, rejBody) => {
        const chunks = [];
        req.on('data', (chunk) => chunks.push(chunk));
        req.on('end', () => resBody(Buffer.concat(chunks).toString('utf8')));
        req.on('error', rejBody);
      });
    }

    const server = http.createServer(async (req, res) => {
      try {
        const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
        const pathname = reqUrl.pathname;

        if (req.method === 'OPTIONS') {
          res.writeHead(204, corsHeaders);
          res.end();
          return;
        }

        if (req.method === 'GET' && pathname === '/__e2e_stats') {
          sendJson(res, 200, {
            gistId: state.gistId,
            revision: state.revision,
            etag: state.etag,
            getCount: state.getCount,
            status304Count: state.status304Count,
            patchCount: state.patchCount,
            postCount: state.postCount,
            files: state.files
          });
          return;
        }

        if (req.method === 'POST' && pathname === '/__e2e_bump_etag') {
          state.revision += 1;
          state.etag = `"vardenk-e2e-etag-${state.revision}"`;
          sendJson(res, 200, { ok: true, revision: state.revision, etag: state.etag });
          return;
        }

        if (req.method === 'POST' && pathname === '/gists') {
          state.postCount += 1;
          const raw = await readBody(req);
          const parsed = raw ? JSON.parse(raw) : {};
          if (parsed && parsed.files && typeof parsed.files === 'object') {
            for (const [fname, fobj] of Object.entries(parsed.files)) {
              if (fobj === null) {
                delete state.files[fname];
              } else if (fobj && typeof fobj.content === 'string') {
                state.files[fname] = { filename: fname, truncated: false, content: fobj.content };
              }
            }
          }
          state.revision += 1;
          state.etag = `"vardenk-e2e-etag-${state.revision}"`;
          sendJson(res, 201, {
            id: state.gistId,
            html_url: `https://gist.github.com/${state.gistId}`,
            files: state.files
          }, { ETag: state.etag });
          return;
        }

        const gistMatch = pathname.match(/^\/gists\/([^/]+)$/);
        if (gistMatch) {
          const requestedId = decodeURIComponent(gistMatch[1]);
          if (req.method === 'GET') {
            state.getCount += 1;
            const inm = String(req.headers['if-none-match'] || '').trim();
            if (inm && (inm === state.etag || inm === `W/${state.etag}` || inm.replace(/^W\//, '') === state.etag)) {
              state.status304Count += 1;
              res.writeHead(304, { ...corsHeaders, ETag: state.etag });
              res.end();
              return;
            }
            sendJson(res, 200, {
              id: requestedId || state.gistId,
              html_url: `https://gist.github.com/${requestedId || state.gistId}`,
              files: state.files
            }, { ETag: state.etag });
            return;
          }

          if (req.method === 'PATCH') {
            state.patchCount += 1;
            const raw = await readBody(req);
            const parsed = raw ? JSON.parse(raw) : {};
            if (parsed && parsed.files && typeof parsed.files === 'object') {
              for (const [fname, fobj] of Object.entries(parsed.files)) {
                if (fobj === null) {
                  delete state.files[fname];
                } else if (fobj && typeof fobj.content === 'string') {
                  state.files[fname] = { filename: fname, truncated: false, content: fobj.content };
                }
              }
            }
            state.revision += 1;
            state.etag = `"vardenk-e2e-etag-${state.revision}"`;
            sendJson(res, 200, {
              id: requestedId || state.gistId,
              html_url: `https://gist.github.com/${requestedId || state.gistId}`,
              files: state.files
            }, { ETag: state.etag });
            return;
          }
        }

        sendJson(res, 404, { message: 'Not Found', path: pathname });
      } catch (err) {
        sendJson(res, 500, { message: err && err.message ? err.message : String(err) });
      }
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        server,
        port: addr.port,
        baseUrl: `http://127.0.0.1:${addr.port}`,
        getState: () => state
      });
    });
  });
}

function buildElectronDriverSource() {
  return `'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { app } = require('electron');

const ROOT_DIR = process.env.VARDENK_E2E_ROOT_DIR;
const USER_DATA_DIR = process.env.VARDENK_E2E_USER_DATA;
const DOCS_DIR = process.env.VARDENK_E2E_DOCS_DIR;
const TEMP_DIR = process.env.VARDENK_E2E_TEMP_DIR;
const PHASE = process.env.VARDENK_E2E_PHASE;
const OUT_FILE = process.env.VARDENK_E2E_OUT_FILE;
const MOCK_GIST_URL = process.env.VARDENK_E2E_MOCK_GIST_URL;
const CONFIG = JSON.parse(process.env.VARDENK_E2E_CONFIG || '{}');

fs.mkdirSync(USER_DATA_DIR, { recursive: true });
fs.mkdirSync(DOCS_DIR, { recursive: true });
fs.mkdirSync(TEMP_DIR, { recursive: true });

app.setPath('userData', USER_DATA_DIR);
app.setPath('documents', DOCS_DIR);
app.setPath('temp', TEMP_DIR);

const desktopSettingsPath = path.join(USER_DATA_DIR, 'desktop-settings.json');
if (!fs.existsSync(desktopSettingsPath)) {
  fs.writeFileSync(desktopSettingsPath, JSON.stringify({
    autoStart: false,
    startHidden: true,
    closeToTray: false,
    autoCheckUpdates: false,
    lastUpdateCheckAt: Date.now()
  }, null, 2), 'utf8');
}

const IGNORED_EXTERNAL_CONSOLE_RE = /https?:\\/\\/(?:api\\.binance\\.com|data-api\\.binance\\.vision|open\\.er-api\\.com|api\\.frankfurter\\.app|api\\.frankfurter\\.dev|api\\.coingecko\\.com|api\\.gold-api\\.com|cdn\\.jsdelivr\\.net|finans\\.truncgil\\.com|world\\.openfoodfacts\\.org|tr\\.openfoodfacts\\.org|api\\.microlink\\.io|www\\.google\\.com\\/s2\\/favicons)|ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|Failed to load resource: net::/i;
const CSP_VIOLATION_RE = /Content Security Policy|Refused to (?:connect|load|execute|apply)/i;

let settledDriver = false;
function writeResultAndQuit(payload, exitCode) {
  if (settledDriver) return;
  settledDriver = true;
  try {
    fs.writeFileSync(OUT_FILE, JSON.stringify(payload, null, 2), 'utf8');
  } catch (err) {
    console.error('[e2e-driver] Failed to write output file:', err && err.message ? err.message : err);
  }
  if (exitCode !== 0) {
    setTimeout(() => app.exit(exitCode), 150);
    return;
  }
  setTimeout(() => {
    try {
      app.quit();
    } catch (_) {
      app.exit(0);
    }
  }, 200);
  setTimeout(() => app.exit(0), 5000).unref();
}

let lastStepTrace = 'init';
const hardTimeout = setTimeout(() => {
  writeResultAndQuit({
    ok: false,
    phase: PHASE,
    lastStep: lastStepTrace,
    error: 'E2E phase timed out after 75s at step=' + lastStepTrace
  }, 1);
}, 75000);
hardTimeout.unref();

let handledWindow = false;

app.on('browser-window-created', (_ev, win) => {
  if (handledWindow) return;
  handledWindow = true;

  const consoleErrors = [];
  const cspViolations = [];
  const consoleWarnings = [];

  win.webContents.on('console-message', (details, legacyLevel, legacyMessage, legacyLine, legacySourceId) => {
    const isDetailsObj = details && typeof details === 'object' && ('message' in details || 'level' in details);
    const level = isDetailsObj ? details.level : legacyLevel;
    const msg = String((isDetailsObj ? details.message : legacyMessage) || '');
    const line = Number((isDetailsObj ? details.lineNumber : legacyLine) || 0);
    const sourceId = String((isDetailsObj ? details.sourceId : legacySourceId) || '');
    if (msg.startsWith('[e2e-step]')) {
      lastStepTrace = msg.slice(10).trim();
      console.log(msg);
      return;
    }
    if (CSP_VIOLATION_RE.test(msg)) {
      cspViolations.push({ level, message: msg, line, sourceId });
      consoleErrors.push({ level, message: msg, line, sourceId });
      return;
    }
    const isErr = level === 'error' || level === 3;
    if (isErr) {
      if (IGNORED_EXTERNAL_CONSOLE_RE.test(msg)) {
        consoleWarnings.push({ level, message: msg, line, sourceId });
      } else {
        consoleErrors.push({ level, message: msg, line, sourceId });
      }
    }
  });

  win.webContents.on('did-fail-load', (_e, code, desc, url) => {
    clearTimeout(hardTimeout);
    writeResultAndQuit({
      ok: false,
      phase: PHASE,
      error: 'did-fail-load (' + code + '): ' + desc + ' [' + url + ']'
    }, 1);
  });

  win.webContents.on('render-process-gone', (_e, details) => {
    clearTimeout(hardTimeout);
    writeResultAndQuit({
      ok: false,
      phase: PHASE,
      error: 'render-process-gone: ' + JSON.stringify(details)
    }, 1);
  });

  win.webContents.once('did-finish-load', async () => {
    try {
      await win.setContentSize(1440, 900);
      let ready = false;
      for (let i = 0; i < 80; i += 1) {
        ready = await win.webContents.executeJavaScript(\`(() => {
          return Boolean(
            window.ButceProDesktop &&
            window.ButceProDesktop.isDesktopExe === true &&
            document.querySelector('#mainNav') &&
            document.querySelector('#pageTitle') &&
            document.querySelector('#openAddTxBtn')
          );
        })()\`, true);
        if (ready) break;
        await new Promise((r) => setTimeout(r, 100));
      }
      if (!ready) {
        throw new Error('Renderer did not become ready within 8s');
      }

      await win.webContents.executeJavaScript(\`(() => {
        window.__e2ePageErrors = [];
        window.__e2eCspViolations = [];
        window.addEventListener('error', (ev) => {
          window.__e2ePageErrors.push('error: ' + (ev.message || String(ev.error || 'unknown')));
        });
        window.addEventListener('unhandledrejection', (ev) => {
          const reason = ev.reason && ev.reason.message ? ev.reason.message : String(ev.reason || 'rejected');
          if (!/Failed to fetch|NetworkError|AbortError|binance|frankfurter|er-api|truncgil|jsdelivr|coingecko|gold-api/i.test(reason)) {
            window.__e2ePageErrors.push('rejection: ' + reason);
          }
        });
        window.addEventListener('securitypolicyviolation', (ev) => {
          window.__e2eCspViolations.push({
            blockedURI: String(ev.blockedURI || ''),
            violatedDirective: String(ev.violatedDirective || ''),
            effectiveDirective: String(ev.effectiveDirective || '')
          });
        });
      })()\`, true);

      let result;
      if (PHASE === 'session1') {
        result = await runSession1(win);
      } else if (PHASE === 'session2') {
        const part1 = await runSession2(win);
        const modernUx = await runSession2ModernUx(win);
        const part2 = await runSession2ScaleAndPin(win);
        result = { ok: true, ...part1, modernUx, ...part2 };
      } else if (PHASE === 'session3') {
        result = await runSession3(win);
      } else {
        throw new Error('Unknown E2E phase: ' + PHASE);
      }

      const pageErrors = await win.webContents.executeJavaScript('Array.isArray(window.__e2ePageErrors) ? window.__e2ePageErrors : []', true);
      const domCspViolations = await win.webContents.executeJavaScript('Array.isArray(window.__e2eCspViolations) ? window.__e2eCspViolations : []', true);
      for (const v of domCspViolations) {
        cspViolations.push({ level: 'error', message: 'CSP ' + v.violatedDirective + ' blocked ' + v.blockedURI, sourceId: 'securitypolicyviolation' });
      }
      const allErrors = [
        ...consoleErrors.map((e) => 'console: ' + e.message),
        ...pageErrors
      ];
      clearTimeout(hardTimeout);

      const passed = Boolean(result && result.ok) && allErrors.length === 0 && cspViolations.length === 0;
      writeResultAndQuit({
        ok: passed,
        phase: PHASE,
        result,
        consoleErrorCount: consoleErrors.length,
        cspViolationCount: cspViolations.length,
        pageErrorCount: pageErrors.length,
        errors: allErrors,
        ignoredExternalWarnings: consoleWarnings.length
      }, passed ? 0 : 1);
    } catch (err) {
      clearTimeout(hardTimeout);
      writeResultAndQuit({
        ok: false,
        phase: PHASE,
        lastStep: lastStepTrace,
        error: err && err.stack ? err.stack : String(err),
        consoleErrors,
        cspViolations
      }, 1);
    }
  });
});

async function runSession1(win) {
  const cfgJson = JSON.stringify(CONFIG);
  return win.webContents.executeJavaScript(\`(async () => {
    const cfg = \${cfgJson};
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const waitFor = async (fn, timeoutMs = 3000, intervalMs = 40) => {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        try {
          const val = await fn();
          if (val) return val;
        } catch (_) {}
        await sleep(intervalMs);
      }
      return false;
    };
    const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
    const step = (name) => console.log('[e2e-step] ' + name);

    step('s1:start');
    const onboarding = document.getElementById('onboardingModal');
    if (onboarding && !onboarding.classList.contains('hidden')) {
      const closeBtn = document.getElementById('closeOnboardingModalBtn');
      if (closeBtn) closeBtn.click();
      else onboarding.classList.add('hidden');
      await waitFor(() => onboarding.classList.contains('hidden'), 1500);
    }

    const dashNav = document.querySelector('[data-view="dashboard"]');
    if (dashNav) dashNav.click();
    await waitFor(() => document.getElementById('openAddTxBtn') && document.getElementById('dashVeresiyeToggleBtn'), 2500);

    // 1) Personal profile: create transaction + Veresiye
    step('s1:personal-tx');
    const addBtn = document.getElementById('openAddTxBtn');
    assert(addBtn, 'Missing #openAddTxBtn');
    addBtn.click();
    assert(await waitFor(() => {
      const m = document.getElementById('txModal');
      return m && !m.classList.contains('hidden') && document.getElementById('txTitle');
    }, 2000), 'Session1: #txModal did not open');
    document.getElementById('txTitle').value = cfg.txTitle;
    document.getElementById('txTitle').dispatchEvent(new Event('input', { bubbles: true }));
    document.getElementById('txAmount').value = String(cfg.txAmount);
    document.getElementById('txAmount').dispatchEvent(new Event('input', { bubbles: true }));
    document.getElementById('txForm').requestSubmit();
    assert(await waitFor(() => {
      const st = JSON.parse(localStorage.getItem('butcepro_state_v4') || '{}');
      return (st.transactions || []).some((t) => t && t.title === cfg.txTitle);
    }, 2500), 'Session1: personal tx not persisted');

    step('s1:personal-veresiye');
    if (dashNav) dashNav.click();
    assert(await waitFor(() => document.getElementById('dashVeresiyeToggleBtn') && document.getElementById('dashVeresiyeDrawer'), 2000), 'Missing Veresiye drawer controls');
    const s1MoreD = document.getElementById('dashMoreToolsDisclosure');
    if (s1MoreD) s1MoreD.open = true;
    const verToggle = document.getElementById('dashVeresiyeToggleBtn');
    const verDrawer = document.getElementById('dashVeresiyeDrawer');
    if (verDrawer.classList.contains('hidden')) {
      verToggle.click();
      await waitFor(() => !verDrawer.classList.contains('hidden'), 1500);
    }
    document.getElementById('dashVeresiyePerson').value = cfg.veresiyePerson;
    document.getElementById('dashVeresiyeAmount').value = String(cfg.veresiyeAmount);
    if (document.getElementById('dashVeresiyeNote')) {
      document.getElementById('dashVeresiyeNote').value = cfg.veresiyeNote;
    }
    verDrawer.requestSubmit();
    assert(await waitFor(() => {
      const st = JSON.parse(localStorage.getItem('butcepro_state_v4') || '{}');
      return (st.personalDebts || []).some((d) => d && d.person === cfg.veresiyePerson);
    }, 2500), 'Session1: personal Veresiye not persisted');

    // 2) Switch to Business profile (#profileSwitcherBtn) & write isolated business tx + Veresiye
    step('s1:business-profile');
    const profBtn = document.getElementById('profileSwitcherBtn');
    assert(profBtn, 'Missing #profileSwitcherBtn');
    profBtn.click();
    assert(await waitFor(() => {
      const st = JSON.parse(localStorage.getItem('butcepro_state_v4') || '{}');
      return st.activeProfileId === 'business';
    }, 2000), 'Session1: failed to switch to business profile');

    addBtn.click();
    assert(await waitFor(() => {
      const m = document.getElementById('txModal');
      return m && !m.classList.contains('hidden');
    }, 2000), 'Session1: #txModal did not open for business tx');
    document.getElementById('txTitle').value = cfg.bizTxTitle;
    document.getElementById('txAmount').value = String(cfg.bizTxAmount);
    document.getElementById('txForm').requestSubmit();
    assert(await waitFor(() => {
      const st = JSON.parse(localStorage.getItem('butcepro_state_v4') || '{}');
      return (st.transactions || []).some((t) => t && t.title === cfg.bizTxTitle);
    }, 2500), 'Session1: business tx not persisted');

    if (dashNav) dashNav.click();
    await waitFor(() => document.getElementById('dashVeresiyeToggleBtn'), 2000);
    const s1BizMoreD = document.getElementById('dashMoreToolsDisclosure');
    if (s1BizMoreD) s1BizMoreD.open = true;
    const bizVerToggle = document.getElementById('dashVeresiyeToggleBtn');
    const bizVerDrawer = document.getElementById('dashVeresiyeDrawer');
    if (bizVerToggle && bizVerDrawer) {
      if (bizVerDrawer.classList.contains('hidden')) {
        bizVerToggle.click();
        await waitFor(() => !bizVerDrawer.classList.contains('hidden'), 1500);
      }
      document.getElementById('dashVeresiyePerson').value = cfg.bizVeresiyePerson;
      document.getElementById('dashVeresiyeAmount').value = String(cfg.bizVeresiyeAmount);
      bizVerDrawer.requestSubmit();
      assert(await waitFor(() => {
        const st = JSON.parse(localStorage.getItem('butcepro_state_v4') || '{}');
        return (st.personalDebts || []).some((d) => d && d.person === cfg.bizVeresiyePerson);
      }, 2500), 'Session1: business Veresiye not persisted');
    }

    // Switch back to Personal profile before shutdown
    const profBtnBack = document.getElementById('profileSwitcherBtn');
    if (profBtnBack) {
      profBtnBack.click();
      await waitFor(() => {
        const st = JSON.parse(localStorage.getItem('butcepro_state_v4') || '{}');
        return !st.activeProfileId || st.activeProfileId === 'personal';
      }, 2000);
    }

    // 3) Exercise Electron async safeStorage IPC write/read
    step('s1:safe-storage');
    assert(typeof window.ButceProDesktop.secureStoreSet === 'function', 'Missing ButceProDesktop.secureStoreSet');
    const secSet = await window.ButceProDesktop.secureStoreSet('e2e_v41_probe', 'v41_safe_storage_ok');
    assert(secSet && secSet.ok, 'safeStorage secureStoreSet failed: ' + JSON.stringify(secSet));
    const secGet = await window.ButceProDesktop.secureStoreGet('e2e_v41_probe');
    assert(secGet && secGet.ok && secGet.value === 'v41_safe_storage_ok', 'safeStorage immediate read mismatch');

    // Verify localStorage + wait for SQLite disk flush
    step('s1:flush-sqlite');
    const lsRaw = localStorage.getItem('butcepro_state_v4') || '';
    const lsState = JSON.parse(lsRaw || '{}');
    const createdTx = (lsState.transactions || []).find((t) => t && t.title === cfg.txTitle);
    const createdBizTx = (lsState.transactions || []).find((t) => t && t.title === cfg.bizTxTitle);
    const hasDebt = (lsState.personalDebts || []).some((d) => d && d.person === cfg.veresiyePerson);
    const hasBizDebt = (lsState.personalDebts || []).some((d) => d && d.person === cfg.bizVeresiyePerson);
    assert(createdTx && createdBizTx, 'Session1: personal or business tx missing in localStorage');
    assert(hasDebt && hasBizDebt, 'Session1: personal or business Veresiye missing in localStorage');

    let sqlFound = false;
    for (let attempt = 0; attempt < 25; attempt += 1) {
      await sleep(150);
      const res = await window.ButceProDesktop.sqlSearchTransactions({ query: cfg.txTitle, limit: 10 });
      if (res && res.ok && Array.isArray(res.ids) && (res.ids.includes(String(createdTx.id)) || res.totalCount >= 1)) {
        sqlFound = true;
        break;
      }
    }
    if (!sqlFound) {
      await window.ButceProDesktop.sqlSyncState({ stateJson: lsRaw });
      const res2 = await window.ButceProDesktop.sqlSearchTransactions({ query: cfg.txTitle, limit: 10 });
      sqlFound = Boolean(res2 && res2.ok && Array.isArray(res2.ids) && (res2.ids.includes(String(createdTx.id)) || res2.totalCount >= 1));
    }
    assert(sqlFound, 'Session1: tx not found in vardenk_ledger.db before shutdown');

    return {
      ok: true,
      hasTxInLs: true,
      hasBizTxInLs: true,
      hasDebtInLs: true,
      hasBizDebtInLs: true,
      safeStorageWritten: true,
      sqlFound,
      txCount: (lsState.transactions || []).length,
      debtCount: (lsState.personalDebts || []).length
    };
  })()\`, true);
}

async function runSession2(win) {
  const cfgJson = JSON.stringify({ ...CONFIG, mockGistUrl: MOCK_GIST_URL });
  return win.webContents.executeJavaScript(\`(async () => {
    const cfg = \${cfgJson};
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const waitFor = async (fn, timeoutMs = 3000, intervalMs = 40) => {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        try {
          const val = await fn();
          if (val) return val;
        } catch (_) {}
        await sleep(intervalMs);
      }
      return false;
    };
    const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
    const step = (name) => console.log('[e2e-step] ' + name);

    function clickLatestUndo() {
      const btns = Array.from(document.querySelectorAll('#toastContainer button')).filter((b) => b.textContent.trim() === 'Geri Al');
      assert(btns.length > 0, 'Expected Geri Al undo button in #toastContainer');
      btns[btns.length - 1].click();
    }

    async function readReceiptBlobFromIdb(blobId) {
      return new Promise((resolve, reject) => {
        const req = indexedDB.open('vardenk_db_v1');
        req.onerror = () => reject(new Error('Failed to open vardenk_db_v1 for receipt_blobs'));
        req.onsuccess = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('receipt_blobs')) {
            db.close();
            resolve(null);
            return;
          }
          const tx = db.transaction(['receipt_blobs'], 'readonly');
          const g = tx.objectStore('receipt_blobs').get(String(blobId));
          g.onsuccess = () => { const val = g.result || null; db.close(); resolve(val); };
          g.onerror = () => { db.close(); reject(new Error('receipt_blobs get failed')); };
        };
      });
    }

    function base64ToUint8Array(b64) {
      const bin = atob(b64);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
      return out;
    }

    step('s2:start');
    const onboarding = document.getElementById('onboardingModal');
    if (onboarding && !onboarding.classList.contains('hidden')) {
      const closeBtn = document.getElementById('closeOnboardingModalBtn');
      if (closeBtn) closeBtn.click();
      await sleep(150);
    }

    // =========================================================================
    // A) Cold Restart Persistence + safeStorage + Profile Isolation
    // =========================================================================
    step('s2:persistence-ls');
    const lsRaw = localStorage.getItem('butcepro_state_v4') || '';
    const lsState = JSON.parse(lsRaw || '{}');
    const lsTx = (lsState.transactions || []).find((t) => t && t.title === cfg.txTitle);
    const lsBizTx = (lsState.transactions || []).find((t) => t && t.title === cfg.bizTxTitle);
    const lsDebt = (lsState.personalDebts || []).find((d) => d && d.person === cfg.veresiyePerson);
    const lsBizDebt = (lsState.personalDebts || []).find((d) => d && d.person === cfg.bizVeresiyePerson);
    assert(lsTx && Number(lsTx.amount) === cfg.txAmount, 'Restart FAIL: personal tx missing in localStorage');
    assert(lsBizTx && Number(lsBizTx.amount) === cfg.bizTxAmount, 'Restart FAIL: business tx missing in localStorage');
    assert(lsDebt && Number(lsDebt.amount) === cfg.veresiyeAmount, 'Restart FAIL: personal Veresiye missing');
    assert(lsBizDebt && Number(lsBizDebt.amount) === cfg.bizVeresiyeAmount, 'Restart FAIL: business Veresiye missing');

    // Verify safeStorage persisted across restart
    const secRestart = await window.ButceProDesktop.secureStoreGet('e2e_v41_probe');
    assert(secRestart && secRestart.ok && secRestart.value === 'v41_safe_storage_ok', 'safeStorage did not persist across restart');
    await window.ButceProDesktop.secureStoreDelete('e2e_v41_probe');

    step('s2:persistence-idb');
    const idbCheck = await new Promise((resolve, reject) => {
      const req = indexedDB.open('vardenk_db_v1');
      req.onerror = () => reject(new Error('Failed to open IndexedDB vardenk_db_v1'));
      req.onsuccess = () => {
        const db = req.result;
        const stores = Array.from(db.objectStoreNames || []);
        const out = { stores, hasTx: false, hasDebt: false };
        if (stores.length === 0) { db.close(); resolve(out); return; }
        const tx = db.transaction(stores.filter((s) => s === 'meta' || s === 'transactions'), 'readonly');
        if (stores.includes('transactions')) {
          const getAll = tx.objectStore('transactions').getAll();
          getAll.onsuccess = () => {
            const rows = Array.isArray(getAll.result) ? getAll.result : [];
            if (rows.some((r) => r && r.title === cfg.txTitle)) out.hasTx = true;
          };
        }
        if (stores.includes('meta')) {
          const getAllMeta = tx.objectStore('meta').getAll();
          getAllMeta.onsuccess = () => {
            const blob = JSON.stringify(getAllMeta.result || []);
            if (blob.includes(cfg.txTitle)) out.hasTx = true;
            if (blob.includes(cfg.veresiyePerson)) out.hasDebt = true;
          };
        }
        tx.oncomplete = () => { db.close(); resolve(out); };
        tx.onerror = () => { db.close(); reject(new Error('IndexedDB read transaction failed')); };
      };
    });
    assert(idbCheck.hasTx && idbCheck.hasDebt, 'Restart FAIL: records missing in IndexedDB vardenk_db_v1');

    step('s2:persistence-sqlite');
    const sqlSearchRes = await window.ButceProDesktop.sqlSearchTransactions({ query: cfg.txTitle, limit: 10 });
    assert(sqlSearchRes && sqlSearchRes.ok && Array.isArray(sqlSearchRes.ids) && (sqlSearchRes.ids.includes(String(lsTx.id)) || sqlSearchRes.totalCount >= 1),
      'Restart FAIL: tx missing in vardenk_ledger.db');
    const sqlStateRes = await window.ButceProDesktop.sqlLoadState();
    assert(sqlStateRes && sqlStateRes.ok && String(sqlStateRes.stateJson || '').includes(cfg.veresiyePerson),
      'Restart FAIL: Veresiye missing in vardenk_ledger.db');

    // Profile isolation check across Dashboard & Transactions
    step('s2:profile-isolation');
    const txNav = document.querySelector('[data-view="transactions"]');
    const dashNav = document.querySelector('[data-view="dashboard"]');
    txNav.click();
    assert(await waitFor(() => (document.getElementById('viewContainer')?.textContent || '').includes(cfg.txTitle), 2500),
      'Profile isolation FAIL: personal transactions view missing personal tx');
    const personalTxDom = document.getElementById('viewContainer').textContent || '';
    assert(personalTxDom.includes(cfg.txTitle) && !personalTxDom.includes(cfg.bizTxTitle),
      'Profile isolation FAIL: personal transactions view leaked business tx');

    document.getElementById('profileSwitcherBtn').click();
    assert(await waitFor(() => (document.getElementById('viewContainer')?.textContent || '').includes(cfg.bizTxTitle), 2500),
      'Profile isolation FAIL: business transactions view missing business tx');
    const bizTxDom = document.getElementById('viewContainer').textContent || '';
    assert(bizTxDom.includes(cfg.bizTxTitle) && !bizTxDom.includes(cfg.txTitle),
      'Profile isolation FAIL: business transactions view leaked personal tx');

    dashNav.click();
    assert(await waitFor(() => document.getElementById('dashVeresiyeToggleBtn') && (document.getElementById('viewContainer')?.textContent || '').includes(cfg.bizVeresiyePerson), 2500),
      'Profile isolation FAIL: business dashboard missing business Veresiye (debts=' + JSON.stringify((JSON.parse(localStorage.getItem('butcepro_state_v4') || '{}').personalDebts || []).map((d) => ({ p: d.person, pid: d.profileId }))) + ')');
    const bizDashDom = document.getElementById('viewContainer').textContent || '';
    assert(bizDashDom.includes(cfg.bizVeresiyePerson) && !bizDashDom.includes(cfg.veresiyePerson),
      'Profile isolation FAIL: business dashboard leaked personal Veresiye');

    // Switch back to Personal
    document.getElementById('profileSwitcherBtn').click();
    assert(await waitFor(() => {
      const st = JSON.parse(localStorage.getItem('butcepro_state_v4') || '{}');
      return (!st.activeProfileId || st.activeProfileId === 'personal') && (document.getElementById('viewContainer')?.textContent || '').includes(cfg.veresiyePerson);
    }, 2500), 'Profile isolation FAIL: could not switch back to personal dashboard');
    const persistenceResult = {
      localStorageOk: true,
      indexedDbOk: true,
      sqliteOk: true,
      safeStorageRestartOk: true,
      profileIsolationOk: true,
      indexedDbStores: idbCheck.stores
    };

    // =========================================================================
    // B) Veresiye payments[] + Target Wallet Balance Sync + Undo
    // =========================================================================
    step('s2:veresiye-wallet');
    const stBeforeVer = JSON.parse(localStorage.getItem('butcepro_state_v4') || '{}');
    const targetWallet = (stBeforeVer.wallets || []).find((w) => w && (!w.currency || w.currency === 'TRY') && (!w.profileId || w.profileId === 'personal')) || (stBeforeVer.wallets || [])[0];
    assert(targetWallet && typeof window.settlePersonalDebtRecord === 'function', 'Missing target wallet or settlePersonalDebtRecord');
    const startBal = Number(targetWallet.balance || 0);
    const settleRes = window.settlePersonalDebtRecord(lsDebt.id, 250, { walletId: targetWallet.id });
    assert(settleRes && settleRes.ok, 'Veresiye partial settle with wallet failed');
    await sleep(200);
    const stAfterVer = JSON.parse(localStorage.getItem('butcepro_state_v4') || '{}');
    const updDebt = (stAfterVer.personalDebts || []).find((d) => d.id === lsDebt.id);
    const updWallet = (stAfterVer.wallets || []).find((w) => w.id === targetWallet.id);
    assert(updDebt && Number(updDebt.amount) === cfg.veresiyeAmount - 250, 'Veresiye remaining balance mismatch');
    assert(Array.isArray(updDebt.payments) && updDebt.payments.length === 1 && Number(updDebt.payments[0].amount) === 250, 'Veresiye payments[] history missing');
    const expectedBal = Number((startBal + (lsDebt.direction === 'payable' ? -250 : 250)).toFixed(2));
    assert(Number(updWallet.balance) === expectedBal, 'Target wallet balance did not sync: expected ' + expectedBal + ', got ' + updWallet.balance);
    clickLatestUndo();
    await sleep(250);
    const stUndoVer = JSON.parse(localStorage.getItem('butcepro_state_v4') || '{}');
    assert(Number((stUndoVer.personalDebts || []).find((d) => d.id === lsDebt.id).amount) === cfg.veresiyeAmount, 'Undo did not restore Veresiye');
    assert(Number((stUndoVer.wallets || []).find((w) => w.id === targetWallet.id).balance) === startBal, 'Undo did not restore wallet balance');
    const veresiyeWalletResult = { ok: true, walletId: targetWallet.id, partialPaid: 250, paymentsRecorded: 1, undoReverted: true };

    // =========================================================================
    // C) Gun Sonu Kasa Mutabakati (#dayEndCashModal live diff + save)
    // =========================================================================
    step('s2:day-end-cash');
    dashNav.click();
    assert(await waitFor(() => document.getElementById('dashDayEndBtn'), 2500), 'Missing #dashDayEndBtn');
    const dayEndBtn = document.getElementById('dashDayEndBtn');
    dayEndBtn.click();
    const dayEndModal = document.getElementById('dayEndCashModal');
    assert(await waitFor(() => dayEndModal && !dayEndModal.classList.contains('hidden'), 2000), '#dayEndCashModal did not open');
    const countedInp = document.getElementById('dayEndCountedCash');
    const diffBadge = document.getElementById('dayEndDiffBadge');
    const dayEndNote = document.getElementById('dayEndNote');
    const dayEndSaveBtn = document.getElementById('dayEndSaveBtn');
    assert(countedInp && diffBadge && dayEndSaveBtn, 'Missing #dayEndCashModal controls');
    countedInp.value = '1500';
    countedInp.dispatchEvent(new Event('input', { bubbles: true }));
    assert(await waitFor(() => (diffBadge.textContent || '').trim().length > 0, 1500), '#dayEndDiffBadge did not update');
    const diffText = (diffBadge.textContent || '').trim();
    if (dayEndNote) dayEndNote.value = 'E2E Vardiya Kapanışı';
    dayEndSaveBtn.click();
    assert(await waitFor(() => {
      const st = JSON.parse(localStorage.getItem('butcepro_state_v4') || '{}');
      return (st.dayEndClosings || []).some((l) => l && l.note === 'E2E Vardiya Kapanışı');
    }, 2500), 'Day-end cash closing was not saved to state.dayEndClosings');
    if (!dayEndModal.classList.contains('hidden')) {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      await waitFor(() => dayEndModal.classList.contains('hidden'), 1500);
    }
    const dayEndCashResult = { ok: true, diffText, savedToState: true };

    // =========================================================================
    // D) Live .csv (1.250, 500,00-, ;) & Real Deflated EOCD .xlsx Import + Undo
    // =========================================================================
    step('s2:stmt-import-csv');
    async function runStatementFileImport(fileObj, verifyFn) {
      let openBtn = document.getElementById('openStmtImportBtn');
      if (!openBtn) {
        txNav.click();
        await waitFor(() => document.getElementById('openStmtImportBtn'), 2500);
        openBtn = document.getElementById('openStmtImportBtn');
      }
      assert(openBtn, 'Missing #openStmtImportBtn');
      openBtn.click();
      const modal = document.getElementById('stmtImportModal');
      assert(await waitFor(() => modal && !modal.classList.contains('hidden'), 2000), '#stmtImportModal did not open');
      const fileInp = document.getElementById('stmtFileInput');
      assert(fileInp, 'Missing #stmtFileInput');
      const dt = new DataTransfer();
      dt.items.add(fileObj);
      fileInp.files = dt.files;
      fileInp.dispatchEvent(new Event('change', { bubbles: true }));

      const mapSec = document.getElementById('stmtMappingSection');
      const confirmBtn = document.getElementById('stmtConfirmImportBtn');
      await waitFor(() => mapSec && !mapSec.classList.contains('hidden') && confirmBtn && !confirmBtn.disabled, 3500, 60);
      assert(mapSec && !mapSec.classList.contains('hidden'), 'Statement mapping section did not appear for ' + fileObj.name + ' (meta=' + (document.getElementById('stmtFileMeta')?.textContent || '') + ')');
      assert(confirmBtn && !confirmBtn.disabled, 'Statement confirm button stayed disabled for ' + fileObj.name + ' (meta=' + (document.getElementById('stmtFileMeta')?.textContent || '') + ', summary=' + (document.getElementById('stmtPreviewSummary')?.textContent || '') + ', amtCol=' + (document.getElementById('stmtMapAmount')?.value || '') + ', rows=' + document.querySelectorAll('#stmtPreviewBody tr').length + ')');
      const previewRows = document.querySelectorAll('#stmtPreviewBody tr').length;
      assert(previewRows >= 2, 'Expected >=2 preview rows for ' + fileObj.name + ', got ' + previewRows);

      confirmBtn.click();
      assert(await waitFor(() => modal.classList.contains('hidden'), 2000), '#stmtImportModal did not close after import');
      const stImported = JSON.parse(localStorage.getItem('butcepro_state_v4') || '{}');
      verifyFn(stImported);

      assert(await waitFor(() => Array.from(document.querySelectorAll('#toastContainer button')).some((b) => b.textContent.trim() === 'Geri Al'), 2000), 'Missing undo toast after statement import');
      clickLatestUndo();
      await sleep(120);
      return previewRows;
    }

    const csvText = [
      'Tarih;Açıklama;Tutar',
      '26.11.2026;E2E CSV Binlik Market;1.250',
      '26.11.2026;E2E CSV Eksi Gider;500,00-'
    ].join(String.fromCharCode(10));
    const csvFile = new File([csvText], 'banka-ekstre.csv', { type: 'text/csv;charset=utf-8' });
    const csvPreviewRows = await runStatementFileImport(csvFile, (st) => {
      const txThousand = (st.transactions || []).find((t) => t && String(t.title || '').includes('E2E CSV Binlik Market'));
      const txMinus = (st.transactions || []).find((t) => t && String(t.title || '').includes('E2E CSV Eksi Gider'));
      assert(txThousand && Number(txThousand.amount) === 1250, 'CSV Turkish thousands 1.250 failed: got ' + (txThousand ? txThousand.amount : 'missing'));
      assert(txMinus && Number(txMinus.amount) === 500 && txMinus.type === 'expense', 'CSV trailing minus 500,00- failed: got ' + JSON.stringify(txMinus));
    });
    assert(await waitFor(() => {
      const st = JSON.parse(localStorage.getItem('butcepro_state_v4') || '{}');
      return !(st.transactions || []).some((t) => String(t.title || '').includes('E2E CSV Binlik Market'));
    }, 2000), 'CSV batch undo failed');

    step('s2:stmt-import-xlsx');
    const xlsxBytes = base64ToUint8Array(cfg.syntheticXlsxB64);
    const xlsxFile = new File([xlsxBytes], 'banka-ekstre.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const xlsxPreviewRows = await runStatementFileImport(xlsxFile, (st) => {
      const txXlsx1 = (st.transactions || []).find((t) => t && String(t.title || '').includes('E2E XLSX Toptancı & Ltd'));
      const txXlsx2 = (st.transactions || []).find((t) => t && String(t.title || '').includes('E2E XLSX Kargo & Fiş'));
      assert(txXlsx1 && Number(txXlsx1.amount) === 2450.75, 'XLSX EOCD/sharedStrings import failed: ' + JSON.stringify(txXlsx1));
      assert(txXlsx2 && Number(txXlsx2.amount) === 315.25 && txXlsx2.type === 'expense', 'XLSX inlineStr multi-<t> import failed: ' + JSON.stringify(txXlsx2));
    });
    assert(await waitFor(() => {
      const st = JSON.parse(localStorage.getItem('butcepro_state_v4') || '{}');
      return !(st.transactions || []).some((t) => String(t.title || '').includes('E2E XLSX Toptancı'));
    }, 2000), 'XLSX batch undo failed');
    const statementImportResult = { csvPreviewRows, csvTurkishThousandsOk: true, csvTrailingMinusOk: true, xlsxPreviewRows, xlsxDeflatedEocdOk: true, undoVerified: true };

    // =========================================================================
    // E) receipt_blobs Real IndexedDB Add + Orphan Blob Cleanup on Delete
    // =========================================================================
    step('s2:receipt-blobs');
    document.getElementById('openAddTxBtn').click();
    assert(await waitFor(() => {
      const m = document.getElementById('txModal');
      return m && !m.classList.contains('hidden') && document.getElementById('txReceiptPhotoInput');
    }, 2000), '#txModal did not open for receipt blob test');
    const photoInp = document.getElementById('txReceiptPhotoInput');
    const blobIdInp = document.getElementById('txReceiptBlobId');
    assert(photoInp && blobIdInp, 'Missing #txReceiptPhotoInput / #txReceiptBlobId');
    const pngFile = new File([base64ToUint8Array(cfg.tinyPngB64)], 'fis-test.png', { type: 'image/png' });
    const dtImg = new DataTransfer();
    dtImg.items.add(pngFile);
    photoInp.files = dtImg.files;
    photoInp.dispatchEvent(new Event('change', { bubbles: true }));
    assert(await waitFor(() => blobIdInp.value && blobIdInp.value.trim().length > 0, 3500, 60),
      'Uploading receipt photo did not populate #txReceiptBlobId');
    const savedBlobId = blobIdInp.value.trim();
    document.getElementById('txTitle').value = 'E2E_RECEIPT_BLOB_TX';
    document.getElementById('txAmount').value = '99';
    document.getElementById('txForm').requestSubmit();
    assert(await waitFor(() => {
      const st = JSON.parse(localStorage.getItem('butcepro_state_v4') || '{}');
      return (st.transactions || []).some((t) => t && t.title === 'E2E_RECEIPT_BLOB_TX' && t.receiptBlobId === savedBlobId);
    }, 2500), 'Transaction missing receiptBlobId link');

    const blobBeforeDel = await readReceiptBlobFromIdb(savedBlobId);
    assert(Boolean(blobBeforeDel), 'Saved receipt blob missing in IndexedDB receipt_blobs');
    const stWithBlob = JSON.parse(localStorage.getItem('butcepro_state_v4') || '{}');
    const blobTx = (stWithBlob.transactions || []).find((t) => t && t.title === 'E2E_RECEIPT_BLOB_TX');

    txNav.click();
    assert(await waitFor(() => document.querySelector('[data-del-tx="' + blobTx.id + '"]'), 2500),
      'Missing delete button for E2E_RECEIPT_BLOB_TX');
    document.querySelector('[data-del-tx="' + blobTx.id + '"]').click();
    const delConfirmOk = document.getElementById('confirmOkBtn');
    if (await waitFor(() => delConfirmOk && !document.getElementById('confirmModal').classList.contains('hidden'), 1000)) {
      delConfirmOk.click();
    }
    const blobRemoved = await waitFor(async () => (await readReceiptBlobFromIdb(savedBlobId)) === null, 3000, 80);
    assert(blobRemoved, 'Orphan receipt_blob was NOT cleaned up from IndexedDB after deleting transaction');
    const receiptBlobsResult = { savedBlobId, storedInIndexedDb: true, orphanCleanedOnDelete: true };

    // =========================================================================
    // F) Local HTTP Mock Gist + ETag 304 + DEK E2EE Wrong-Pass & VDK-... Recovery
    // =========================================================================
    step('s2:gist-setup');
    const origFetch = window.fetch.bind(window);
    window.fetch = function e2eMockFetch(input, init) {
      const urlStr = typeof input === 'string' ? input : (input && input.url ? input.url : '');
      if (urlStr.startsWith('https://api.github.com/gists')) {
        const rewritten = urlStr.replace('https://api.github.com', cfg.mockGistUrl);
        return origFetch(rewritten, init);
      }
      return origFetch(input, init);
    };

    let mockGistE2eeResult;
    try {
      const settingsNav = document.querySelector('[data-view="settings"]');
      settingsNav.click();
      assert(await waitFor(() => document.querySelector('[data-settings-tab="sync"]'), 2500), 'Missing settings sync subtab');
      document.querySelector('[data-settings-tab="sync"]').click();
      assert(await waitFor(() => document.getElementById('syncTokenInp') && document.getElementById('cloudSyncForm'), 2000), 'Missing cloudSyncForm');

      document.getElementById('syncTokenInp').value = cfg.token;
      document.getElementById('syncGistInp').value = cfg.gistId;
      document.getElementById('cloudSyncForm').requestSubmit();
      assert(await waitFor(() => document.getElementById('syncE2eePassphrase') && document.getElementById('syncE2eeEnableBtn'), 3000),
        'Missing E2EE controls after cloudSyncForm submit');

      step('s2:gist-e2ee-enable');
      const e2eePassInp = document.getElementById('syncE2eePassphrase');
      const e2eeBtn = document.getElementById('syncE2eeEnableBtn');
      e2eePassInp.value = cfg.passphrase;
      e2eeBtn.click();
      await waitFor(() => {
        const cm = document.getElementById('confirmModal');
        const rk = document.getElementById('syncE2eeRecoveryKey');
        const rkTxt = rk ? (rk.value || rk.textContent || '').trim() : '';
        return (cm && !cm.classList.contains('hidden')) || rkTxt.startsWith('VDK-');
      }, 3000, 60);

      const confirmModal = document.getElementById('confirmModal');
      if (confirmModal && !confirmModal.classList.contains('hidden')) {
        const confirmOk = document.getElementById('confirmOkBtn');
        if (confirmOk) confirmOk.click();
      }
      assert(await waitFor(() => {
        const rk = document.getElementById('syncE2eeRecoveryKey');
        return rk && (rk.value || rk.textContent || '').trim().startsWith('VDK-');
      }, 3500, 60), 'Expected VDK-... recovery key after E2EE enable');
      const recoveryEl = document.getElementById('syncE2eeRecoveryKey');
      const recoveryKey = (recoveryEl.value || recoveryEl.textContent || '').trim();

      step('s2:gist-push');
      document.getElementById('manualPushBtn').click();
      let stats1 = null;
      await waitFor(async () => {
        const r = await origFetch(cfg.mockGistUrl + '/__e2e_stats');
        stats1 = await r.json();
        const rawUp = String((stats1.files && stats1.files['butcepro-data.json'] && stats1.files['butcepro-data.json'].content) || '');
        return stats1.patchCount >= 1 && rawUp.includes('vardenk-e2ee-v1');
      }, 4500, 100);
      assert(stats1 && stats1.patchCount >= 1, 'Mock Gist did not receive PATCH push');
      const encryptedWire = String((stats1.files && stats1.files['butcepro-data.json'] && stats1.files['butcepro-data.json'].content) || '');
      const envelopeObj = JSON.parse(encryptedWire);
      assert(envelopeObj && envelopeObj.format === 'vardenk-e2ee-v1', 'Uploaded Gist payload is not vardenk-e2ee-v1');
      assert(!encryptedWire.includes(cfg.txTitle) && !encryptedWire.includes(cfg.veresiyePerson), 'E2EE plaintext leak detected');

      // Conditional GET -> HTTP 304
      document.getElementById('manualPullBtn').click();
      let stats2 = null;
      await waitFor(async () => {
        const r = await origFetch(cfg.mockGistUrl + '/__e2e_stats');
        stats2 = await r.json();
        return stats2.status304Count >= 1;
      }, 4000, 100);
      assert(stats2 && stats2.status304Count >= 1, 'Expected HTTP 304 Not Modified');

      // Bump ETag -> encrypted 200 OK pull & conflict-free merge
      await origFetch(cfg.mockGistUrl + '/__e2e_bump_etag', { method: 'POST' });
      const getCountBefore = stats2.getCount;
      document.getElementById('manualPullBtn').click();
      let stats3 = null;
      await waitFor(async () => {
        const r = await origFetch(cfg.mockGistUrl + '/__e2e_stats');
        stats3 = await r.json();
        return stats3.getCount > getCountBefore;
      }, 4500, 100);
      await sleep(250);
      assert(stats3 && stats3.getCount > getCountBefore, 'Expected encrypted 200 OK pull');

      // Wrong passphrase protection + Real VDK-... recovery key unlock & passphrase reset
      step('s2:e2ee-wrong-pass-and-recovery');
      const toggleRecBtn = document.getElementById('syncE2eeToggleRecoverBtn');
      if (toggleRecBtn) {
        toggleRecBtn.click();
        await waitFor(() => document.getElementById('syncE2eeRecoveryInput'), 1000);
      }
      assert(document.getElementById('syncE2eeRecoveryInput') && document.getElementById('syncE2eeNewPassInput') && document.getElementById('syncE2eeRecoverBtn'),
        'Missing E2EE recovery UI controls (#syncE2eeRecoveryInput/#syncE2eeNewPassInput/#syncE2eeRecoverBtn)');

      let wrongPassRejected = false;
      try {
        await window.VardenkE2EE.decryptPayload(envelopeObj, 'YanlisParola123!');
      } catch (_) {
        wrongPassRejected = true;
      }
      assert(wrongPassRejected, 'Wrong E2EE passphrase must be rejected');

      assert(typeof window.VardenkE2EE.recoverWithKey === 'function', 'Missing VardenkE2EE.recoverWithKey');
      const recRes = await window.VardenkE2EE.recoverWithKey(envelopeObj, recoveryKey, cfg.newPassphrase);
      assert(recRes && recRes.ok && recRes.plainJson && recRes.plainJson.includes(cfg.txTitle),
        'VDK-... recovery key failed to decrypt DEK envelope: ' + JSON.stringify(recRes));
      assert(recRes.reWrappedEnvelope && recRes.reWrappedEnvelope.format === 'vardenk-e2ee-v1',
        'recoverWithKey must produce re-wrapped envelope for new passphrase');
      const decWithNewPass = await window.VardenkE2EE.decryptPayload(recRes.reWrappedEnvelope, cfg.newPassphrase);
      assert(decWithNewPass.includes(cfg.txTitle), 'Decrypting re-wrapped envelope with new passphrase failed');

      mockGistE2eeResult = {
        patchCount: stats3.patchCount,
        getCount: stats3.getCount,
        status304Count: stats3.status304Count,
        envelopeFormat: 'vardenk-e2ee-v1',
        hasDekWrapping: Boolean(envelopeObj.wrappedKeyPass && envelopeObj.wrappedKeyRecovery),
        ciphertextBytes: encryptedWire.length,
        zeroPlaintextLeak: true,
        wrongPassRejected: true,
        recoveryKeyVerified: true,
        conflictFreeRoundtrip: true
      };

      await window.VardenkE2EE.disable();
      const discBtn = document.getElementById('disconnectCloudBtn');
      if (discBtn) {
        discBtn.click();
        const cModal = document.getElementById('confirmModal');
        if (await waitFor(() => cModal && !cModal.classList.contains('hidden'), 1000)) {
          const okBtn = document.getElementById('confirmOkBtn');
          if (okBtn) okBtn.click();
          await waitFor(() => cModal.classList.contains('hidden'), 1500);
        }
      }
      localStorage.removeItem('butcepro_cloud_sync_v1');
    } finally {
      window.fetch = origFetch;
    }

    // =========================================================================
    // G) Modals, role="dialog", Focus Trap & ivory / obsidian Themes
    // =========================================================================
    step('s2:modals-themes');
    dashNav.click();
    assert(await waitFor(() => document.getElementById('dashOpenAffordBtn'), 2500), 'Dashboard did not render before modal tests');

    async function testModalLifecycle(modalId, openSelector, preView) {
      if (preView) {
        const navBtn = document.querySelector('[data-view="' + preView + '"]');
        if (navBtn) {
          navBtn.click();
          await waitFor(() => document.querySelector(openSelector), 2500);
        }
      }
      const trigger = document.querySelector(openSelector);
      assert(trigger, 'Missing modal opener ' + openSelector + ' for ' + modalId);
      trigger.focus();
      trigger.click();

      const modal = document.getElementById(modalId);
      assert(await waitFor(() => modal && !modal.classList.contains('hidden'), 2000), 'Modal #' + modalId + ' did not open');
      const role = modal.getAttribute('role') || '';
      const ariaModal = modal.getAttribute('aria-modal') || '';
      assert(role === 'dialog' && ariaModal === 'true', 'Modal #' + modalId + ' missing role=dialog/aria-modal=true');

      const focusInsideAfterOpen = modal.contains(document.activeElement);
      const focusables = Array.from(modal.querySelectorAll('button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])'))
        .filter((el) => !el.disabled && el.offsetParent !== null);
      if (focusables.length >= 2) {
        focusables[focusables.length - 1].focus();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
      }
      const focusStillInside = focusables.length === 0 ? true : modal.contains(document.activeElement);
      assert(focusInsideAfterOpen || focusStillInside, 'Modal #' + modalId + ' failed focus trap');

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      assert(await waitFor(() => modal.classList.contains('hidden'), 1500), 'Modal #' + modalId + ' did not close on Escape');
      return { modalId, role, ariaModal, closedOnEscape: true };
    }

    const modalChecks = [];
    modalChecks.push(await testModalLifecycle('txModal', '#openAddTxBtn', 'dashboard'));
    modalChecks.push(await testModalLifecycle('affordModal', '#dashOpenAffordBtn', 'dashboard'));
    modalChecks.push(await testModalLifecycle('dayEndCashModal', '#dashDayEndBtn', 'dashboard'));
    modalChecks.push(await testModalLifecycle('stmtImportModal', '#openStmtImportBtn', 'transactions'));

    const ivoryBtn = document.querySelector('[data-set-palette="ivory"]');
    const obsidianBtn = document.querySelector('[data-set-palette="obsidian"]');
    ivoryBtn.click();
    assert(await waitFor(() => document.documentElement.getAttribute('data-palette') === 'ivory' && !document.documentElement.classList.contains('dark'), 1500),
      'Theme switch to ivory failed');
    const ivoryOk = true;
    obsidianBtn.click();
    assert(await waitFor(() => document.documentElement.getAttribute('data-palette') === 'obsidian' && document.documentElement.classList.contains('dark'), 1500),
      'Theme switch to obsidian failed');
    const obsidianOk = true;
    const modalsAndThemesResult = { modalsVerified: modalChecks.length, ivoryOk, obsidianOk };

    return {
      ok: true,
      persistence: persistenceResult,
      veresiyeWallet: veresiyeWalletResult,
      dayEndCash: dayEndCashResult,
      statementImport: statementImportResult,
      receiptBlobs: receiptBlobsResult,
      mockGistE2ee: mockGistE2eeResult,
      modalsAndThemes: modalsAndThemesResult
    };
  })()\`, true);
}

async function runSession2ModernUx(win) {
  // Desktop 1440x900 live DOM + getBoundingClientRect() checks
  await win.setMinimumSize(320, 480);
  await win.setContentSize(1440, 900);
  const desktopChecks = await win.webContents.executeJavaScript(\`(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const waitFor = async (fn, timeoutMs = 3000, intervalMs = 40) => {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        try {
          const val = await fn();
          if (val) return val;
        } catch (_) {}
        await sleep(intervalMs);
      }
      return false;
    };
    const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
    const step = (name) => console.log('[e2e-step] ' + name);

    // 1) Active sidebar :has() dot suppression on badged items (investments Canli & calendar badge)
    step('s2:ux-sidebar-dot');
    const dashNav = document.querySelector('#mainNav .nav-item[data-view="dashboard"]');
    const invNav = document.querySelector('#mainNav .nav-item[data-view="investments"]');
    const calNav = document.querySelector('#mainNav .nav-item[data-view="calendar"]');
    assert(dashNav && invNav && calNav, 'Missing sidebar nav buttons for :has() dot test');

    dashNav.click();
    assert(await waitFor(() => dashNav.classList.contains('active'), 1500), 'Dashboard nav did not become active');
    const dashAfterContent = getComputedStyle(dashNav, '::after').content;
    assert(dashAfterContent !== 'none', 'Active dashboard nav without badge should render ::after dot, got ' + dashAfterContent);

    invNav.click();
    assert(await waitFor(() => invNav.classList.contains('active'), 1500), 'Investments nav did not become active');
    const invAfterContent = getComputedStyle(invNav, '::after').content;
    assert(invAfterContent === 'none', 'Active investments nav with Canli badge must suppress ::after dot, got ' + invAfterContent);

    const sbToolsD = document.getElementById('sidebarToolsDisclosure');
    if (sbToolsD) sbToolsD.open = true;
    const calBadge = document.getElementById('navUpcomingBadge');
    const calBadgeWasHidden = calBadge ? calBadge.classList.contains('hidden') : false;
    const calBadgePrevText = calBadge ? calBadge.textContent : '';
    if (calBadge && calBadgeWasHidden) {
      calBadge.textContent = '10';
      calBadge.classList.remove('hidden');
    }
    calNav.click();
    assert(await waitFor(() => calNav.classList.contains('active'), 1500), 'Calendar nav did not become active');
    const calAfterContent = getComputedStyle(calNav, '::after').content;
    assert(calAfterContent === 'none', 'Active calendar nav with visible count badge must suppress ::after dot, got ' + calAfterContent);
    if (calBadge && calBadgeWasHidden) {
      calBadge.textContent = calBadgePrevText;
      calBadge.classList.add('hidden');
    }
    if (sbToolsD) sbToolsD.open = false;

    // 2) .bp-bank-card-pro top glass strip single-line & non-overflow check
    step('s2:ux-bank-card-strip');
    const instNav = document.querySelector('#mainNav .nav-item[data-view="installments"]');
    assert(instNav, 'Missing installments nav button');
    instNav.click();
    assert(await waitFor(() => document.querySelector('.bp-bank-card-pro .bp-card-cycle-text'), 2500), 'Missing .bp-bank-card-pro card cycle strip');
    const cardStrip = document.querySelector('.bp-bank-card-pro .bp-card-glass-strip');
    const cycleEl = document.querySelector('.bp-bank-card-pro .bp-card-cycle-text');
    const pillEl = document.querySelector('.bp-bank-card-pro .bp-card-usage-pill');
    assert(cardStrip && cycleEl && pillEl, 'Missing .bp-card-glass-strip / .bp-card-cycle-text / .bp-card-usage-pill');
    const stripRect = cardStrip.getBoundingClientRect();
    const cycleRect = cycleEl.getBoundingClientRect();
    const pillRect = pillEl.getBoundingClientRect();
    assert(cycleRect.height > 0 && cycleRect.height <= 24, 'Card cycle text wrapped onto multiple lines: height=' + Math.round(cycleRect.height));
    assert(pillRect.height > 0 && pillRect.height <= 28, 'Card usage pill wrapped unexpectedly: height=' + Math.round(pillRect.height));
    assert(cycleRect.right <= pillRect.left + 2, 'Card cycle text overlapped usage pill: ' + Math.round(cycleRect.right) + ' > ' + Math.round(pillRect.left));
    assert(pillRect.right <= stripRect.right + 2, 'Card usage pill overflowed strip: ' + Math.round(pillRect.right) + ' > ' + Math.round(stripRect.right));

    // 3) v4.4.0 Zümrüt Banka 2026 live checks on 1440x900 Dashboard:
    //    #desktopTopbar.bp-sticky-chrome, #dashAccountsRail, #dashBalanceModeToggle & #q15LivePreview
    step('s2:ux-q15-preview');
    dashNav.click();
    assert(await waitFor(() => document.getElementById('q15Input') && document.getElementById('q15LivePreview') && document.getElementById('dashAccountsRail') && document.getElementById('dashBalanceModeToggle'), 2500),
      'Missing Dashboard v4.4.0 controls (#q15Input/#dashAccountsRail/#dashBalanceModeToggle)');
    const deskMoreToolsD = document.getElementById('dashMoreToolsDisclosure');
    if (deskMoreToolsD) deskMoreToolsD.open = true;

    // 3a) #desktopTopbar sticky chrome + 0px horizontal overflow at 1440x900
    step('s2:ux-v44-desktop-bank');
    const desktopTopbar = document.getElementById('desktopTopbar');
    assert(desktopTopbar && desktopTopbar.classList.contains('bp-sticky-chrome'), 'Missing #desktopTopbar.bp-sticky-chrome');
    const topbarRect = desktopTopbar.getBoundingClientRect();
    assert(topbarRect.height > 0 && topbarRect.right <= window.innerWidth + 1,
      '#desktopTopbar layout invalid: h=' + Math.round(topbarRect.height) + ', right=' + Math.round(topbarRect.right) + ', vw=' + window.innerWidth);
    assert(document.documentElement.scrollWidth <= window.innerWidth,
      'Desktop 1440 dashboard horizontal overflow: scrollWidth=' + document.documentElement.scrollWidth + ' > innerWidth=' + window.innerWidth);

    // 3b) #dashAccountsRail wallet + card tiles & scrollable container with 0 viewport overflow
    const deskRail = document.getElementById('dashAccountsRail');
    const deskRailCards = deskRail ? deskRail.querySelectorAll('.bp-bank-rail-card') : [];
    assert(deskRail && deskRailCards.length >= 2, 'Desktop #dashAccountsRail missing .bp-bank-rail-card items: count=' + deskRailCards.length);
    assert(deskRail.scrollWidth >= deskRail.clientWidth && deskRail.clientWidth > 0,
      'Desktop #dashAccountsRail invalid scroll metrics: scrollWidth=' + deskRail.scrollWidth + ', clientWidth=' + deskRail.clientWidth);
    const deskRailRect = deskRail.getBoundingClientRect();
    assert(deskRailRect.right <= window.innerWidth + 1, 'Desktop #dashAccountsRail overflowed viewport: right=' + Math.round(deskRailRect.right));

    // 3c) #dashBalanceModeToggle live Net Varlık <-> Cebimdeki Nakit switch
    const deskBalToggle = document.getElementById('dashBalanceModeToggle');
    const deskBalLabel = document.getElementById('dashHeroBalanceLabel');
    const deskBalAmt = document.getElementById('dashHeroBalanceAmount');
    const deskCashBtn = deskBalToggle.querySelector('[data-dash-bal-mode="cash"]');
    const deskNetBtn = deskBalToggle.querySelector('[data-dash-bal-mode="networth"]');
    assert(deskBalLabel && deskBalAmt && deskCashBtn && deskNetBtn, 'Missing #dashBalanceModeToggle elements on desktop');
    const initialBalLabel = deskBalLabel.textContent.trim();
    const initialBalAmt = deskBalAmt.textContent.trim();
    deskCashBtn.click();
    assert(await waitFor(() => deskBalLabel.textContent.trim() === 'Cebimdeki Nakit' && deskCashBtn.getAttribute('aria-selected') === 'true', 1500),
      'Desktop #dashBalanceModeToggle failed switching to Cebimdeki Nakit');
    const cashBalAmt = deskBalAmt.textContent.trim();
    assert(cashBalAmt.length > 0, 'Desktop Cebimdeki Nakit balance amount empty');
    deskNetBtn.click();
    assert(await waitFor(() => deskBalLabel.textContent.trim() === 'Net Varlık' && deskNetBtn.getAttribute('aria-selected') === 'true', 1500),
      'Desktop #dashBalanceModeToggle failed switching back to Net Varlık');
    assert(deskBalAmt.textContent.trim() === initialBalAmt && initialBalLabel === 'Net Varlık',
      'Desktop #dashBalanceModeToggle did not cleanly restore Net Varlık');

    // 3d) #dashUtilityDock + #dashEverydayActions check
    const utilDock = document.getElementById('dashUtilityDock');
    const everydayActions = document.getElementById('dashEverydayActions');
    assert(utilDock && utilDock.querySelector('#dashboardSyncVaultBar') && utilDock.querySelectorAll('[data-live-rate-key]').length >= 3,
      '#dashUtilityDock missing #dashboardSyncVaultBar or live rates');
    assert(everydayActions && everydayActions.querySelectorAll('.bp-action-tile').length === 4,
      '#dashEverydayActions must render 4 .bp-action-tile controls');

    // 3e) #q15LivePreview + +500 Turkish thousands formatting
    const q15Inp = document.getElementById('q15Input');
    const q15Prev = document.getElementById('q15LivePreview');
    q15Inp.value = 'migros 1.250,50';
    q15Inp.dispatchEvent(new Event('input', { bubbles: true }));
    assert(await waitFor(() => !q15Prev.classList.contains('hidden') && (q15Prev.textContent || '').includes('1.250,5') && (q15Prev.textContent || '').includes('Migros'), 1500),
      '#q15LivePreview did not show parsed 1.250,5 / Migros chips: ' + (q15Prev.textContent || ''));
    const q15OptsToggle = document.getElementById('q15ToggleOptsBtn');
    const q15OptsDrawer = document.getElementById('q15OptionsDrawer');
    if (q15OptsToggle && q15OptsDrawer && q15OptsDrawer.classList.contains('hidden')) {
      q15OptsToggle.click();
      await waitFor(() => !q15OptsDrawer.classList.contains('hidden'), 1000);
    }
    const add500Btn = document.querySelector('[data-q15-add="500"]');
    assert(add500Btn, 'Missing [data-q15-add="500"] chip');
    add500Btn.click();
    assert(await waitFor(() => String(q15Inp.value || '').includes('1.750,50'), 1500),
      '+500 chip broke Turkish thousands format: got "' + q15Inp.value + '"');
    const q15AddedVal = String(q15Inp.value || '');
    q15Inp.value = '';
    q15Inp.dispatchEvent(new Event('input', { bubbles: true }));

    // 3f) v4.5.0 Desktop 1440x900 #txModal 3-step banking wizard live flow
    step('s2:ux-v45-desktop-tx-wizard');
    const openTxWizBtn = document.getElementById('openAddTxBtn');
    assert(openTxWizBtn, 'Missing #openAddTxBtn for v4.5.0 desktop wizard test');
    openTxWizBtn.click();
    const txWizModal = document.getElementById('txModal');
    assert(await waitFor(() => txWizModal && !txWizModal.classList.contains('hidden'), 2000), 'Desktop #txModal wizard did not open');
    const deskTxDetBtn = document.getElementById('txDetailedToggleBtn');
    if (deskTxDetBtn && !document.getElementById('txFastSheet')?.classList.contains('hidden')) {
      deskTxDetBtn.click();
    }
    const txWizS1 = txWizModal.querySelector('[data-tx-step="1"]');
    const txWizS2 = txWizModal.querySelector('[data-tx-step="2"]');
    const txWizS3 = txWizModal.querySelector('[data-tx-step="3"]');
    assert(txWizS1 && txWizS2 && txWizS3 && !txWizS1.classList.contains('hidden') && txWizS2.classList.contains('hidden') && txWizS3.classList.contains('hidden'),
      'Desktop #txModal must open on Step 1 with Steps 2 & 3 hidden');
    const txWizStepper = document.getElementById('txWizardStepper');
    assert(txWizStepper && txWizStepper.getBoundingClientRect().right <= window.innerWidth + 1,
      'Desktop #txWizardStepper overflowed viewport');
    const txWizTitle = document.getElementById('txTitle');
    txWizTitle.value = 'E2E_WIZ_KAHVE';
    txWizTitle.dispatchEvent(new Event('input', { bubbles: true }));
    document.getElementById('txStepNextBtn').click();
    assert(await waitFor(() => !txWizS2.classList.contains('hidden') && txWizS1.classList.contains('hidden'), 1500),
      'Desktop #txModal failed Step 1 -> Step 2');
    assert((document.getElementById('txStep1SummaryChip')?.textContent || '').includes('E2E_WIZ_KAHVE'),
      'Desktop #txStep1SummaryChip missing E2E_WIZ_KAHVE');
    const txWizAmt = document.getElementById('txAmount');
    txWizAmt.value = '145';
    txWizAmt.dispatchEvent(new Event('input', { bubbles: true }));
    document.getElementById('txStepNextBtn').click();
    assert(await waitFor(() => !txWizS3.classList.contains('hidden') && txWizS2.classList.contains('hidden'), 1500),
      'Desktop #txModal failed Step 2 -> Step 3');
    const txWizReview = document.getElementById('txReviewSummaryCard')?.textContent || '';
    assert(txWizReview.includes('E2E_WIZ_KAHVE') && txWizReview.includes('145'),
      'Desktop #txReviewSummaryCard missing title/amount: ' + txWizReview);
    document.getElementById('txStepBackBtn').click();
    assert(await waitFor(() => !txWizS2.classList.contains('hidden') && txWizS3.classList.contains('hidden'), 1500),
      'Desktop #txModal failed Step 3 -> Step 2 back');
    assert(document.getElementById('txAmount').value === '145', 'Desktop #txModal lost amount 145 on Step 3 -> Step 2 back');
    document.getElementById('txWizardShowAllBtn').click();
    assert(await waitFor(() => !txWizS1.classList.contains('hidden') && !txWizS2.classList.contains('hidden') && !txWizS3.classList.contains('hidden'), 1500),
      'Desktop #txWizardShowAllBtn did not show all 3 steps');
    assert(document.getElementById('cancelTxModalBtn'), 'Missing #cancelTxModalBtn in #txModal');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    assert(await waitFor(() => txWizModal.classList.contains('hidden'), 1500), 'Escape did not close Desktop #txModal wizard');

    // 4) Ctrl+K command palette: quick actions, ArrowDown aria-activedescendant & LIFO Escape focus return
    step('s2:ux-ctrl-k');
    const cmdTrigger = document.getElementById('sidebarAddTxBtn') || document.getElementById('openAddTxBtn');
    assert(cmdTrigger, 'Missing #sidebarAddTxBtn trigger for Ctrl+K focus return test');
    const cmdTriggerId = cmdTrigger.id;
    cmdTrigger.focus();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true }));
    const cmdModal = document.getElementById('cmdModal');
    const cmdInp = document.getElementById('cmdInput');
    assert(await waitFor(() => cmdModal && !cmdModal.classList.contains('hidden') && document.querySelectorAll('#cmdResults [data-cmd-idx]').length >= 5, 2000),
      'Ctrl+K did not open #cmdModal with quick actions');
    const cmdActionCount = document.querySelectorAll('#cmdResults [data-cmd-idx]').length;
    const activeBefore = cmdInp ? (cmdInp.getAttribute('aria-activedescendant') || '') : '';
    assert(activeBefore.length > 0, 'Ctrl+K #cmdInput missing initial aria-activedescendant');
    cmdInp.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    assert(await waitFor(() => (cmdInp.getAttribute('aria-activedescendant') || '') !== activeBefore, 1000),
      'ArrowDown did not update #cmdInput aria-activedescendant (stayed ' + activeBefore + ')');
    const activeAfter = cmdInp.getAttribute('aria-activedescendant') || '';
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    assert(await waitFor(() => cmdModal.classList.contains('hidden'), 1500), 'Escape did not close #cmdModal');
    const focusReturnedToTrigger = document.activeElement && document.activeElement.id === cmdTriggerId;
    assert(focusReturnedToTrigger, 'Escape from #cmdModal did not restore focus to #' + cmdTriggerId + ' (active=' + (document.activeElement ? document.activeElement.id : 'none') + ')');

    // 4b) v5.0.0 Public Launch live checks (1440x900): Settings General (#publicSupportCard, #termsModal, buildAnonymousDiagnostics), Sync (#syncProviderTabs 4 tabs + #cloudSyncForm/#syncE2eeCard) & #onboardingModal 3 personas
    step('s2:ux-v50-public-launch');
    const settingsNav = document.querySelector('#mainNav .nav-item[data-view="settings"]');
    assert(settingsNav, 'Missing settings nav for v5.0.0 public launch checks');
    settingsNav.click();
    assert(await waitFor(() => document.getElementById('publicSupportCard') && document.getElementById('openTermsModalBtn') && document.getElementById('copyDiagBundleBtn'), 2500),
      'Settings -> General missing #publicSupportCard / #openTermsModalBtn / #copyDiagBundleBtn');

    // #termsModal open & Escape close
    document.getElementById('openTermsModalBtn').click();
    const termsModal = document.getElementById('termsModal');
    assert(await waitFor(() => termsModal && !termsModal.classList.contains('hidden'), 2000), '#termsModal did not open');
    assert(termsModal.getAttribute('role') === 'dialog' && termsModal.getAttribute('aria-modal') === 'true', '#termsModal missing accessible dialog attributes');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    assert(await waitFor(() => termsModal.classList.contains('hidden'), 1500), 'Escape did not close #termsModal');

    // window.buildAnonymousDiagnostics() zero financial data
    assert(typeof window.buildAnonymousDiagnostics === 'function', 'Missing window.buildAnonymousDiagnostics');
    const diagObj = window.buildAnonymousDiagnostics();
    const diagJson = JSON.stringify(diagObj || {});
    assert(diagObj && diagObj.appVersion === '8.0.0', 'buildAnonymousDiagnostics appVersion mismatch: ' + diagJson);
    assert(!diagJson.includes('E2E_PERSIST') && !diagJson.includes('E2E_BIZ') && !diagJson.includes('ghp_'),
      'buildAnonymousDiagnostics leaked financial/secret data: ' + diagJson);

    // #reopenOnboardingBtn -> #onboardingModal 6 personas & Escape close
    const reopenObBtn = document.getElementById('reopenOnboardingBtn');
    assert(reopenObBtn, 'Missing #reopenOnboardingBtn in Settings');
    reopenObBtn.click();
    const obModal = document.getElementById('onboardingModal');
    assert(await waitFor(() => obModal && !obModal.classList.contains('hidden'), 2000), '#onboardingModal did not open');
    const personaBtns = obModal.querySelectorAll('[data-ob-persona]');
    assert(personaBtns.length === 6, 'Expected 6 [data-ob-persona] cards in #onboardingModal, got ' + personaBtns.length);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    assert(await waitFor(() => obModal.classList.contains('hidden'), 1500), 'Escape did not close #onboardingModal');

    // Settings -> Sync: #syncProviderTabs (4 tabs), #vardenkRelayWrap / #lanSyncWrap switch, #cloudSyncForm & #syncE2eeCard visible
    const syncTab = document.querySelector('[data-settings-tab="sync"]');
    assert(syncTab, 'Missing Settings -> Sync tab');
    syncTab.click();
    assert(await waitFor(() => document.getElementById('syncProviderTabs') && document.getElementById('cloudSyncForm') && document.getElementById('syncE2eeCard'), 2000),
      'Settings -> Sync missing #syncProviderTabs / #cloudSyncForm / #syncE2eeCard');
    const providerTabBtns = document.querySelectorAll('#syncProviderTabs [data-sync-provider-tab]');
    assert(providerTabBtns.length === 4, 'Expected 4 #syncProviderTabs buttons, got ' + providerTabBtns.length);
    const relayTabBtn = document.querySelector('#syncProviderTabs [data-sync-provider-tab="vardenk-relay"]');
    const lanTabBtn = document.querySelector('#syncProviderTabs [data-sync-provider-tab="lan-direct"]');
    assert(relayTabBtn && lanTabBtn, 'Missing vardenk-relay or lan-direct tab button');
    relayTabBtn.click();
    assert(await waitFor(() => !document.getElementById('vardenkRelayWrap').classList.contains('hidden') && document.getElementById('lanSyncWrap').classList.contains('hidden'), 1500),
      'Switching to vardenk-relay tab did not reveal #vardenkRelayWrap');
    lanTabBtn.click();
    assert(await waitFor(() => !document.getElementById('lanSyncWrap').classList.contains('hidden') && document.getElementById('vardenkRelayWrap').classList.contains('hidden'), 1500),
      'Switching to lan-direct tab did not reveal #lanSyncWrap');
    assert(!document.getElementById('cloudSyncForm').classList.contains('hidden') && !document.getElementById('syncE2eeCard').classList.contains('hidden'),
      '#cloudSyncForm and #syncE2eeCard must stay visible');

    // 4c) v5.1.0 Sade Alım Kontrolü, Kredi & Planlama live checks (1440x900)
    step('s2:ux-v51-advisor-loan-plan');
    const v51AdvNav = document.querySelector('#mainNav .nav-item[data-view="advisor"]');
    assert(v51AdvNav, 'Missing advisor nav for v5.1.0 checks');
    v51AdvNav.click();
    assert(await waitFor(() => document.getElementById('advisorSubTabs') && document.getElementById('purchaseSimForm'), 2500),
      'Advisor view missing #advisorSubTabs or #purchaseSimForm');
    const advSubTabBtns = document.querySelectorAll('#advisorSubTabs [data-advisor-tab]');
    assert(advSubTabBtns.length === 3, 'Expected 3 #advisorSubTabs buttons, got ' + advSubTabBtns.length);
    document.querySelector('#advisorSubTabs [data-advisor-tab="health"]').click();
    assert(await waitFor(() => !document.getElementById('advisorPanelHealth').classList.contains('hidden') && document.getElementById('advisorPanelDecision').classList.contains('hidden'), 1500),
      'Advisor health sub-tab did not reveal #advisorPanelHealth');
    document.querySelector('#advisorSubTabs [data-advisor-tab="calculators"]').click();
    assert(await waitFor(() => !document.getElementById('advisorPanelCalculators').classList.contains('hidden') && document.getElementById('advisorPanelHealth').classList.contains('hidden'), 1500),
      'Advisor calculators sub-tab did not reveal #advisorPanelCalculators');
    document.querySelector('#advisorSubTabs [data-advisor-tab="decision"]').click();
    assert(await waitFor(() => !document.getElementById('advisorPanelDecision').classList.contains('hidden'), 1500),
      'Advisor decision sub-tab did not restore #advisorPanelDecision');

    // 3-step #purchaseSimForm flow -> #simResultBox visible
    const simItemInp = document.getElementById('simItemName');
    const simAmtInp = document.getElementById('simItemAmount');
    assert(simItemInp && simAmtInp, 'Missing #simItemName / #simItemAmount');
    simItemInp.value = 'E2E Laptop';
    simItemInp.dispatchEvent(new Event('input', { bubbles: true }));
    simAmtInp.value = '25000';
    simAmtInp.dispatchEvent(new Event('input', { bubbles: true }));
    document.getElementById('simWizardNextBtn').click();
    assert(await waitFor(() => !document.querySelector('[data-sim-step="2"]').classList.contains('hidden') && document.querySelector('[data-sim-step="1"]').classList.contains('hidden'), 1500),
      '#purchaseSimForm failed 1 -> 2 transition');
    document.getElementById('simWizardNextBtn').click();
    assert(await waitFor(() => !document.querySelector('[data-sim-step="3"]').classList.contains('hidden') && !document.getElementById('simSubmitBtn').classList.contains('hidden'), 1500),
      '#purchaseSimForm failed 2 -> 3 transition');
    document.getElementById('simSubmitBtn').click();
    assert(await waitFor(() => {
      const rb = document.getElementById('simResultBox');
      return rb && !rb.classList.contains('hidden') && (rb.textContent || '').includes('E2E Laptop');
    }, 2500), '#purchaseSimForm submit did not populate visible #simResultBox');

    // Installments -> Loan: 2-step #loanWizardShell + #loanScheduleCollapse
    const v51InstNav = document.querySelector('#mainNav .nav-item[data-view="installments"]');
    assert(v51InstNav, 'Missing installments nav for v5.1.0 loan checks');
    v51InstNav.click();
    assert(await waitFor(() => document.querySelector('[data-inst-tab="loan"]'), 2500), 'Missing [data-inst-tab="loan"]');
    document.querySelector('[data-inst-tab="loan"]').click();
    assert(await waitFor(() => document.getElementById('loanWizardShell') && document.getElementById('loanScheduleCollapse'), 2500),
      'Loan tab missing #loanWizardShell or #loanScheduleCollapse');
    assert(!document.querySelector('[data-loan-step="1"]').classList.contains('hidden') && document.querySelector('[data-loan-step="2"]').classList.contains('hidden'),
      '#loanWizardShell must start on Step 1');
    document.getElementById('loanWizardNextBtn').click();
    assert(await waitFor(() => !document.querySelector('[data-loan-step="2"]').classList.contains('hidden') && document.querySelector('[data-loan-step="1"]').classList.contains('hidden'), 1500),
      '#loanWizardNextBtn failed 1 -> 2');
    document.getElementById('loanWizardPrevBtn').click();
    assert(await waitFor(() => !document.querySelector('[data-loan-step="1"]').classList.contains('hidden') && document.querySelector('[data-loan-step="2"]').classList.contains('hidden'), 1500),
      '#loanWizardPrevBtn failed 2 -> 1');
    assert(document.getElementById('loanScheduleCollapse').classList.contains('hidden'),
      '#loanScheduleCollapse must start .hidden');
    document.getElementById('toggleLoanTableBtn').click();
    assert(await waitFor(() => !document.getElementById('loanScheduleCollapse').classList.contains('hidden'), 1500),
      '#toggleLoanTableBtn did not reveal #loanScheduleCollapse');

    // Planning -> Monthly (#planMonthlyModeTabs) & Yearly (#yearlyTableCollapse)
    const v51PlanNav = document.querySelector('#mainNav .nav-item[data-view="planning"]');
    assert(v51PlanNav, 'Missing planning nav for v5.1.0 checks');
    v51PlanNav.click();
    assert(await waitFor(() => document.querySelector('[data-plan-tab="monthly"]'), 2500), 'Missing [data-plan-tab="monthly"]');
    document.querySelector('[data-plan-tab="monthly"]').click();
    assert(await waitFor(() => document.getElementById('planMonthlyModeTabs') && document.getElementById('planMonthlySummaryPanel') && document.getElementById('planMonthlyDetailsPanel'), 2500),
      'Planning monthly missing #planMonthlyModeTabs / panels');
    assert(!document.getElementById('planMonthlySummaryPanel').classList.contains('hidden') && document.getElementById('planMonthlyDetailsPanel').classList.contains('hidden'),
      'Planning monthly must default to summary panel');
    document.querySelector('#planMonthlyModeTabs [data-plan-monthly-tab="details"]').click();
    assert(await waitFor(() => !document.getElementById('planMonthlyDetailsPanel').classList.contains('hidden') && document.getElementById('planMonthlySummaryPanel').classList.contains('hidden'), 1500),
      '#planMonthlyModeTabs failed switching to details');
    document.querySelector('#planMonthlyModeTabs [data-plan-monthly-tab="summary"]').click();
    assert(await waitFor(() => !document.getElementById('planMonthlySummaryPanel').classList.contains('hidden') && document.getElementById('planMonthlyDetailsPanel').classList.contains('hidden'), 1500),
      '#planMonthlyModeTabs failed switching back to summary');

    document.querySelector('[data-plan-tab="yearly"]').click();
    assert(await waitFor(() => document.getElementById('toggleYearlyTableBtn') && document.getElementById('yearlyTableCollapse'), 2500),
      'Planning yearly missing #toggleYearlyTableBtn / #yearlyTableCollapse');
    assert(document.getElementById('yearlyTableCollapse').classList.contains('hidden'),
      '#yearlyTableCollapse must start .hidden');
    document.getElementById('toggleYearlyTableBtn').click();
    assert(await waitFor(() => !document.getElementById('yearlyTableCollapse').classList.contains('hidden'), 1500),
      '#toggleYearlyTableBtn did not reveal #yearlyTableCollapse');

    // 4d) v5.2.0 Garanti x Papara Sade Hesap Hareketleri live checks (1440x900)
    step('s2:ux-v52-tx-statement');
    const v52TxNav = document.querySelector('#mainNav .nav-item[data-view="transactions"]');
    assert(v52TxNav, 'Missing transactions nav for v5.2.0 checks');
    v52TxNav.click();
    assert(await waitFor(() => document.getElementById('txTypeQuickTabs') && document.getElementById('inlineQuickTxForm') && document.getElementById('mobileTxFilterDrawer') && document.querySelector('.bp-stmt-list'), 2500),
      'Transactions view missing v5.2.0 statement elements');

    const v52TypeTabs = document.querySelectorAll('#txTypeQuickTabs [data-tx-type-tab]');
    assert(v52TypeTabs.length === 3, 'Expected 3 #txTypeQuickTabs buttons, got ' + v52TypeTabs.length);
    document.querySelector('#txTypeQuickTabs [data-tx-type-tab="expense"]').click();
    assert(await waitFor(() => document.getElementById('filterType')?.value === 'expense', 1500),
      '#txTypeQuickTabs expense tab did not sync #filterType');
    document.querySelector('#txTypeQuickTabs [data-tx-type-tab="all"]').click();
    assert(await waitFor(() => document.getElementById('filterType')?.value === 'all' && document.querySelectorAll('.bp-stmt-list .bp-tx-item').length >= 1, 1500),
      '#txTypeQuickTabs all tab did not restore statement items');

    // #inlineQuickTxForm hidden by default -> #txQuickAddToggleBtn open -> #txQuickAddCloseBtn close
    assert(document.getElementById('inlineQuickTxForm').classList.contains('hidden'),
      '#inlineQuickTxForm must start .hidden in v5.2.0');
    document.getElementById('txQuickAddToggleBtn').click();
    assert(await waitFor(() => !document.getElementById('inlineQuickTxForm').classList.contains('hidden'), 1500),
      '#txQuickAddToggleBtn did not reveal #inlineQuickTxForm');
    document.getElementById('txQuickAddCloseBtn').click();
    assert(await waitFor(() => document.getElementById('inlineQuickTxForm').classList.contains('hidden'), 1500),
      '#txQuickAddCloseBtn did not hide #inlineQuickTxForm');

    // #mobileTxFilterDrawer hidden on desktop 1440x900 too -> #txFilterToggleBtn opens it
    const v52FltDrawer = document.getElementById('mobileTxFilterDrawer');
    assert(v52FltDrawer.classList.contains('hidden') && !v52FltDrawer.classList.contains('md:flex'),
      '#mobileTxFilterDrawer must start .hidden on desktop without md:flex');
    document.getElementById('txFilterToggleBtn').click();
    assert(await waitFor(() => !document.getElementById('mobileTxFilterDrawer').classList.contains('hidden'), 1500),
      '#txFilterToggleBtn did not reveal #mobileTxFilterDrawer on desktop');
    document.getElementById('txFilterToggleBtn').click();
    assert(await waitFor(() => document.getElementById('mobileTxFilterDrawer').classList.contains('hidden'), 1500),
      '#txFilterToggleBtn did not collapse #mobileTxFilterDrawer');

    // #txBulkModeToggleBtn toggles [data-bulk-chk] checkboxes (0 by default)
    assert(document.querySelectorAll('[data-bulk-chk]').length === 0,
      'Expected 0 [data-bulk-chk] checkboxes before enabling bulk select mode');
    document.getElementById('txBulkModeToggleBtn').click();
    assert(await waitFor(() => document.querySelectorAll('[data-bulk-chk]').length >= 1, 1500),
      '#txBulkModeToggleBtn did not reveal [data-bulk-chk] checkboxes');
    document.getElementById('txBulkModeToggleBtn').click();
    assert(await waitFor(() => document.querySelectorAll('[data-bulk-chk]').length === 0, 1500),
      '#txBulkModeToggleBtn did not hide [data-bulk-chk] checkboxes');

    // Unified .bp-stmt-list / .bp-tx-item & click-to-edit [data-tx-amt-trigger] -> focuses [data-tx-inline-amt]
    const v52StmtRows = document.querySelectorAll('.bp-stmt-list .bp-tx-item');
    assert(v52StmtRows.length >= 1, 'Expected >= 1 .bp-tx-item inside .bp-stmt-list');
    const v52AmtTrig = document.querySelector('[data-tx-amt-trigger]');
    assert(v52AmtTrig, 'Missing [data-tx-amt-trigger] button in .bp-stmt-list');
    const v52AmtTxId = v52AmtTrig.getAttribute('data-tx-amt-trigger');
    v52AmtTrig.click();
    const v52AmtInp = document.querySelector('[data-tx-inline-amt="' + v52AmtTxId + '"]');
    assert(await waitFor(() => v52AmtInp && !v52AmtInp.classList.contains('hidden') && document.activeElement === v52AmtInp, 1500),
      'Clicking [data-tx-amt-trigger] did not reveal and focus [data-tx-inline-amt]');
    v52AmtInp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    assert(await waitFor(() => v52AmtInp.classList.contains('hidden'), 1500),
      'Escape did not close [data-tx-inline-amt]');

    // 4e) v6.0.0 A-Z Modern Web Platform live checks (1440x900): skip link, <search>, dynamic | Vardenk title, #cardsSubTabs, .bp-disclosure toggle & <meta name="color-scheme"> ivory <-> obsidian sync
    step('s2:ux-v60-modern-platform');
    const v60SkipLink = document.querySelector('a.bp-skip-link');
    assert(v60SkipLink && v60SkipLink.getAttribute('href') === '#viewContainer', 'Missing a.bp-skip-link -> #viewContainer');
    assert(Boolean(document.querySelector('search #filterSearch')), 'Transactions view missing <search> landmark wrapping #filterSearch');
    const v60TxTitle = String(document.title || '');
    assert(v60TxTitle.endsWith('| Vardenk'), 'Transactions document.title must end with | Vardenk (got "' + v60TxTitle + '")');

    const v60InstNav = document.querySelector('#mainNav .nav-item[data-view="installments"]');
    assert(v60InstNav, 'Missing installments nav for v6.0.0 checks');
    v60InstNav.click();
    assert(await waitFor(() => document.querySelector('[data-inst-tab="cards"]'), 2500), 'Missing [data-inst-tab="cards"]');
    document.querySelector('[data-inst-tab="cards"]').click();
    assert(await waitFor(() => document.getElementById('cardsSubTabs') && document.getElementById('cardsStrategyDisclosure'), 2500),
      'Installments view missing #cardsSubTabs or #cardsStrategyDisclosure');
    const v60InstTitle = String(document.title || '');
    assert(v60InstTitle.endsWith('| Vardenk') && v60InstTitle !== v60TxTitle,
      'document.title did not update on installments view (tx="' + v60TxTitle + '", inst="' + v60InstTitle + '")');
    const v60CardsTabs = document.querySelectorAll('#cardsSubTabs [data-cards-tab]');
    assert(v60CardsTabs.length === 2, 'Expected 2 #cardsSubTabs buttons, got ' + v60CardsTabs.length);
    document.querySelector('#cardsSubTabs [data-cards-tab="installments"]').click();
    assert(await waitFor(() => !document.querySelector('[data-cards-panel="installments"]').classList.contains('hidden') && document.querySelector('[data-cards-panel="cards"]').classList.contains('hidden'), 1500),
      '#cardsSubTabs switch to installments failed');
    document.querySelector('#cardsSubTabs [data-cards-tab="cards"]').click();
    assert(await waitFor(() => !document.querySelector('[data-cards-panel="cards"]').classList.contains('hidden') && document.querySelector('[data-cards-panel="installments"]').classList.contains('hidden'), 1500),
      '#cardsSubTabs switch back to cards failed');

    // Native <details class="bp-disclosure"> open & close via <summary> click
    const v60Disc = document.getElementById('cardsStrategyDisclosure');
    const v60DiscSum = v60Disc.querySelector('summary');
    assert(v60Disc && v60DiscSum && !v60Disc.open, '#cardsStrategyDisclosure must start closed');
    v60DiscSum.click();
    assert(await waitFor(() => v60Disc.open === true, 1500), 'Clicking #cardsStrategyDisclosure summary did not open details');
    v60DiscSum.click();
    assert(await waitFor(() => v60Disc.open === false, 1500), 'Second click on #cardsStrategyDisclosure summary did not close details');

    // Settings: <meta name="color-scheme"> live ivory <-> obsidian sync + <details class="bp-disclosure">
    const v60SetNav = document.querySelector('#mainNav .nav-item[data-view="settings"]');
    assert(v60SetNav, 'Missing settings nav for v6.0.0 color-scheme check');
    v60SetNav.click();
    assert(await waitFor(() => document.querySelector('#paletteSwitcher [data-set-palette="ivory"]') && document.querySelectorAll('details.bp-disclosure').length >= 1, 2500),
      'Settings view missing #paletteSwitcher or details.bp-disclosure');
    const v60CsMeta = document.querySelector('meta[name="color-scheme"]');
    assert(v60CsMeta, 'Missing meta[name="color-scheme"]');
    document.querySelector('#paletteSwitcher [data-set-palette="ivory"]').click();
    assert(await waitFor(() => v60CsMeta.getAttribute('content') === 'light', 1500),
      'Switching theme to ivory did not set meta[name="color-scheme"] to light (got "' + v60CsMeta.getAttribute('content') + '")');
    document.querySelector('#paletteSwitcher [data-set-palette="obsidian"]').click();
    assert(await waitFor(() => v60CsMeta.getAttribute('content') === 'dark', 1500),
      'Switching theme to obsidian did not set meta[name="color-scheme"] to dark (got "' + v60CsMeta.getAttribute('content') + '")');

    // 4f) v7.0.0 Tek Bakışta Sade Finans live checks (1440x900): 7th theme indigo, #v7SpendPaceCard, 2-tap #txFastSheet, #v7CardCarousel & Birikim/#v7GoalSheetModal
    step('s2:ux-v70-sade-finans');
    const v70IndigoBtn = document.querySelector('#paletteSwitcher [data-set-palette="indigo"]');
    assert(v70IndigoBtn, 'Missing [data-set-palette="indigo"] button');
    v70IndigoBtn.click();
    assert(await waitFor(() => document.documentElement.getAttribute('data-palette') === 'indigo' && v60CsMeta.getAttribute('content') === 'dark', 1500),
      'Switching theme to indigo failed');
    document.querySelector('#paletteSwitcher [data-set-palette="obsidian"]').click();
    assert(await waitFor(() => document.documentElement.getAttribute('data-palette') === 'obsidian', 1500),
      'Restoring obsidian theme after indigo check failed');

    dashNav.click();
    assert(await waitFor(() => document.getElementById('v7SpendPaceCard') && document.getElementById('v7MonthSummaryCard') && document.getElementById('dashMoreToolsDisclosure'), 2500),
      'Dashboard missing v7.0.0 cards (#v7SpendPaceCard / #v7MonthSummaryCard / #dashMoreToolsDisclosure)');
    assert(Boolean(document.querySelector('#v7SpendPaceCard svg')), '#v7SpendPaceCard missing SVG chart');

    document.getElementById('sidebarAddTxBtn').click();
    const v70TxModal = document.getElementById('txModal');
    assert(await waitFor(() => v70TxModal && !v70TxModal.classList.contains('hidden') && !document.getElementById('txFastSheet').classList.contains('hidden') && document.querySelectorAll('#txFastCategoryList [data-fast-cat]').length >= 2, 2000),
      '2-tap #txFastSheet did not open cleanly from #sidebarAddTxBtn');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    assert(await waitFor(() => v70TxModal.classList.contains('hidden'), 1500), 'Escape did not close #txModal fast sheet');

    v60InstNav.click();
    assert(await waitFor(() => document.getElementById('v7CardCarousel') && document.getElementById('v7SelectedCardPanel'), 2500),
      'Cards view missing #v7CardCarousel or #v7SelectedCardPanel');

    invNav.click();
    assert(await waitFor(() => document.getElementById('v7MiniMarketsRow') && document.getElementById('v7SavingsUnifiedCard') && document.querySelector('#investmentsSubTabs [data-inv-tab="goals"]'), 2500),
      'Birikim view missing #v7MiniMarketsRow / #v7SavingsUnifiedCard / goals tab');
    document.querySelector('#investmentsSubTabs [data-inv-tab="goals"]').click();
    assert(await waitFor(() => document.getElementById('v7NetWorthCard') && document.getElementById('v7GoalsSection') && document.getElementById('v7OpenAddGoalBtn'), 2000),
      'Birikim Hedefler tab missing #v7NetWorthCard / #v7GoalsSection / #v7OpenAddGoalBtn');
    document.getElementById('v7OpenAddGoalBtn').click();
    const v70GoalModal = document.getElementById('v7GoalSheetModal');
    assert(await waitFor(() => v70GoalModal && !v70GoalModal.classList.contains('hidden') && v70GoalModal.getAttribute('role') === 'dialog', 2000),
      '#v7GoalSheetModal did not open cleanly');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    assert(await waitFor(() => v70GoalModal.classList.contains('hidden'), 1500), 'Escape did not close #v7GoalSheetModal');

    // 4g) v8.0.0 Herkes İçin 2026 & Modern Çekirdek live checks (1440x900): VardenkXlsx, VardenkStore, VardenkIntl, #v8PersonaHeroStrip & fontScale
    step('s2:ux-v80-herkes-icin');
    assert(window.VardenkIntl && window.VardenkStore && window.VardenkXlsx && window.VardenkPersonas && window.VardenkAppSignals,
      'Missing v8.0.0 global core modules (VardenkIntl/VardenkStore/VardenkXlsx/VardenkPersonas/VardenkAppSignals)');
    assert(window.VardenkIntl.formatRelativeDays(0) === 'bugün' && window.VardenkIntl.formatRelativeDays(1) === 'yarın',
      'VardenkIntl.formatRelativeDays mismatch');
    const v8Sig = window.VardenkStore.signal(3);
    const v8Comp = window.VardenkStore.computed(() => v8Sig.get() * 10);
    assert(v8Comp.get() === 30, 'VardenkStore computed initial value mismatch');
    v8Sig.set(4);
    assert(v8Comp.get() === 40, 'VardenkStore computed update mismatch');
    const v8Scope = window.VardenkStore.createViewScope();
    v8Scope.dispose();
    assert(v8Scope.signal.aborted === true, 'VardenkStore createViewScope dispose failed');
    const v8XlsxBytes = window.VardenkXlsx.buildWorkbookBytes([
      { name: 'Özet', headers: ['Kalem', 'Tutar'], rows: [['Gelir', 45000], ['Gider', 12500]] }
    ], { title: 'Vardenk E2E' });
    assert(window.VardenkXlsx.verifyXlsxMagic(v8XlsxBytes) === true && v8XlsxBytes.length > 500,
      'VardenkXlsx.buildWorkbookBytes failed PK magic check in live Chromium');
    const v8HeroBtns = document.querySelectorAll('#v8PersonaHeroStrip [data-v8-quick-persona]');
    assert(v8HeroBtns.length === 6, 'Expected 6 [data-v8-quick-persona] buttons inside #v8PersonaHeroStrip, got ' + v8HeroBtns.length);
    assert(Boolean(document.getElementById('v8ProfileBadgeBtn')), 'Missing topbar #v8ProfileBadgeBtn');
    const v8LargeBtn = document.querySelector('#v8FontScaleBar [data-font-scale-btn="large"]');
    const v8XlargeBtn = document.querySelector('#v8FontScaleBar [data-font-scale-btn="xlarge"]');
    const v8NormalBtn = document.querySelector('#v8FontScaleBar [data-font-scale-btn="normal"]');
    assert(v8LargeBtn && v8XlargeBtn && v8NormalBtn, 'Missing #v8FontScaleBar buttons');
    v8LargeBtn.click();
    assert(await waitFor(() => document.documentElement.getAttribute('data-font-scale') === 'large' && parseFloat(getComputedStyle(document.documentElement).fontSize) >= 18, 1500),
      'fontScale large did not scale root font-size >= 18px');
    v8XlargeBtn.click();
    assert(await waitFor(() => document.documentElement.getAttribute('data-font-scale') === 'xlarge' && parseFloat(getComputedStyle(document.documentElement).fontSize) >= 21, 1500),
      'fontScale xlarge did not scale root font-size >= 21px');
    v8NormalBtn.click();
    assert(await waitFor(() => document.documentElement.getAttribute('data-font-scale') === 'normal' && Math.round(parseFloat(getComputedStyle(document.documentElement).fontSize)) === 16, 1500),
      'fontScale normal did not restore root font-size 16px');

    // 5) Prepare transactions draft + #filterSearch focus before 1440 -> 390 resize
    step('s2:ux-resize-prep');
    const txNav = document.querySelector('#mainNav .nav-item[data-view="transactions"]');
    if (document.querySelector('#mainNav .nav-item.active')?.dataset?.view !== 'transactions') {
      txNav.click();
    }
    assert(await waitFor(() => document.getElementById('iqTitle') && document.getElementById('filterSearch'), 2500),
      'Missing #iqTitle / #filterSearch on transactions view');
    const fSearchInit = document.getElementById('filterSearch');
    fSearchInit.value = 'E2E_PERSIST';
    fSearchInit.dispatchEvent(new Event('input', { bubbles: true }));
    // Deterministically wait for 140ms debounced filterSearch re-render to replace the DOM node
    assert(await waitFor(() => {
      const cur = document.getElementById('filterSearch');
      return cur && cur !== fSearchInit;
    }, 2500), 'Debounced filterSearch re-render did not complete before resize prep');
    document.getElementById('iqTitle').value = 'E2E_RESIZE_TASLAK';
    document.getElementById('iqAmount').value = '450,50';
    window.__e2eResizeEvents = 0;
    window.__e2eResizeListener = () => { window.__e2eResizeEvents += 1; };
    window.addEventListener('resize', window.__e2eResizeListener);
    window.__e2ePrevIqEl = document.getElementById('iqTitle');
    const fSearchAfter = document.getElementById('filterSearch');
    if (fSearchAfter) fSearchAfter.focus();

    return {
      sidebarDotSuppressedOk: true,
      bankCardSingleLineOk: true,
      cycleHeightPx: Math.round(cycleRect.height),
      desktopTopbarStickyOk: true,
      desktopAccountsRailCards: deskRailCards.length,
      desktopAccountsRailScrollableOk: true,
      desktopBalanceModeToggleOk: true,
      desktopTxWizardOk: true,
      q15PreviewAndAdd500Ok: true,
      q15AddedVal,
      ctrlKActionCount: cmdActionCount,
      ctrlKActiveTransition: activeBefore + '->' + activeAfter,
      ctrlKEscapeFocusReturned: focusReturnedToTrigger,
      v50PublicSupportAndTermsOk: true,
      v50SyncProviderTabsCount: providerTabBtns.length,
      v50OnboardingPersonasCount: personaBtns.length,
      v51AdvisorSubTabsCount: advSubTabBtns.length,
      v51PurchaseSimWizardOk: true,
      v51LoanWizardAndCollapseOk: true,
      v51PlanningModesAndYearlyOk: true,
      v52TxQuickTabsCount: v52TypeTabs.length,
      v52QuickAddDrawerToggleOk: true,
      v52DesktopFilterDrawerHiddenOk: true,
      v52BulkToggleOk: true,
      v52InlineAmtFocusOk: true,
      v60ColorSchemeSyncOk: true,
      v60CardsSubTabsCount: v60CardsTabs.length,
      v60SkipLinkAndSearchOk: true,
      v60DisclosureToggleOk: true,
      v60DynamicTitleOk: true,
      v70IndigoThemeOk: true,
      v70DashboardPaceOk: true,
      v70FastTxSheetOk: true,
      v70CardCarouselOk: true,
      v70SavingsGoalModalOk: true,
      v80CoreModulesOk: true,
      v80XlsxMagicOk: true,
      v80PersonaHeroCount: v8HeroBtns.length,
      v80FontScaleOk: true
    };
  })()\`, true);

  // Resize real Electron window to 390x844 (mobile breakpoint < 768px)
  await win.setContentSize(390, 844);
  const mobileChecks = await win.webContents.executeJavaScript(\`(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const waitFor = async (fn, timeoutMs = 3000, intervalMs = 40) => {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        try {
          const val = await fn();
          if (val) return val;
        } catch (_) {}
        await sleep(intervalMs);
      }
      return false;
    };
    const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
    const step = (name) => console.log('[e2e-step] ' + name);

    step('s2:ux-mobile-390-resize');
    assert(await waitFor(() => window.innerWidth <= 420, 2500), 'Window did not resize to mobile width (vw=' + window.innerWidth + ')');
    // On show:false Electron windows, Chromium can coalesce/throttle BeginMainFrame resize dispatch; nudge once if needed
    await waitFor(() => window.__e2eResizeEvents > 0, 500);
    if (window.__e2eResizeEvents === 0) {
      window.dispatchEvent(new Event('resize'));
    }
    // Deterministically wait for debounced 180ms resize re-render to replace #iqTitle node
    assert(await waitFor(() => {
      const cur = document.getElementById('iqTitle');
      return cur && cur !== window.__e2ePrevIqEl;
    }, 2500), 'Mobile 768px breakpoint resize did not re-render transactions layout (vw=' + window.innerWidth + ', mm=' + window.matchMedia('(max-width: 767px)').matches + ', resizes=' + window.__e2eResizeEvents + ', hasIq=' + Boolean(document.getElementById('iqTitle')) + ', same=' + (document.getElementById('iqTitle') === window.__e2ePrevIqEl) + ', activeNav=' + (document.querySelector('#mainNav .nav-item.active')?.dataset?.view || 'none') + ')');
    if (window.__e2eResizeListener) window.removeEventListener('resize', window.__e2eResizeListener);
    const iqTitleMob = document.getElementById('iqTitle');
    const iqAmtMob = document.getElementById('iqAmount');
    const fSearchMob = document.getElementById('filterSearch');
    assert(iqTitleMob && iqTitleMob.value === 'E2E_RESIZE_TASLAK', 'Mobile resize lost #iqTitle draft (got="' + (iqTitleMob ? iqTitleMob.value : 'missing') + '", vw=' + window.innerWidth + ', active=' + (document.activeElement ? document.activeElement.id : 'none') + ', fSearch=' + (fSearchMob ? fSearchMob.value : 'missing') + ')');
    assert(iqAmtMob && iqAmtMob.value === '450,50', 'Mobile resize lost #iqAmount draft: ' + (iqAmtMob ? iqAmtMob.value : 'missing'));
    assert(fSearchMob && fSearchMob.value === 'E2E_PERSIST', 'Mobile resize lost #filterSearch value');
    const mobileFocusKept = document.activeElement && document.activeElement.id === 'filterSearch';
    assert(mobileFocusKept, 'Mobile 768px resize lost #filterSearch focus (active=' + (document.activeElement ? document.activeElement.id : 'none') + ')');

    // Mobile 390x844 #affordModal above-the-fold #affordStickyVerdictBar live check
    step('s2:ux-mobile-afford-sticky');
    window.openAffordModal();
    const affordModal = document.getElementById('affordModal');
    const stickyBar = document.getElementById('affordStickyVerdictBar');
    assert(await waitFor(() => affordModal && !affordModal.classList.contains('hidden') && stickyBar && stickyBar.getBoundingClientRect().height > 0, 2000),
      'Mobile #affordModal / #affordStickyVerdictBar did not open visibly');
    const barRect = stickyBar.getBoundingClientRect();
    assert(barRect.height > 0 && barRect.top >= 0 && barRect.bottom <= 844,
      '#affordStickyVerdictBar not above fold on 390x844: top=' + Math.round(barRect.top) + ', bottom=' + Math.round(barRect.bottom) + ', h=' + Math.round(barRect.height));
    const affordPrice = document.getElementById('affordPrice');
    affordPrice.value = '15000';
    affordPrice.dispatchEvent(new Event('input', { bubbles: true }));
    const stickyLbl = document.getElementById('affordStickyLabel');
    const stickyRem = document.getElementById('affordStickyRemain');
    assert(await waitFor(() => stickyLbl && stickyLbl.textContent.trim() !== 'Tutar Gir' && stickyRem && stickyRem.textContent.trim() !== '—', 1500),
      '#affordStickyVerdictBar did not update live on price input');
    const stickyVerdictText = stickyLbl.textContent.trim();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    assert(await waitFor(() => affordModal.classList.contains('hidden'), 1500), 'Mobile #affordModal did not close on Escape');

    // Re-focus #filterSearch and record current node before resizing back to 1440x900
    window.__e2eResizeEvents = 0;
    window.__e2eResizeListener = () => { window.__e2eResizeEvents += 1; };
    window.addEventListener('resize', window.__e2eResizeListener);
    window.__e2ePrevIqEl = document.getElementById('iqTitle');
    const fsAgain = document.getElementById('filterSearch');
    if (fsAgain) fsAgain.focus();

    return {
      mobileResizeDraftOk: true,
      mobileFocusKept,
      stickyBarBottomPx: Math.round(barRect.bottom),
      stickyBarHeightPx: Math.round(barRect.height),
      stickyVerdictText
    };
  })()\`, true);

  // Resize real Electron window back to 1440x900 (desktop breakpoint >= 768px)
  await win.setContentSize(1440, 900);
  const backDesktopChecks = await win.webContents.executeJavaScript(\`(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const waitFor = async (fn, timeoutMs = 3000, intervalMs = 40) => {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        try {
          const val = await fn();
          if (val) return val;
        } catch (_) {}
        await sleep(intervalMs);
      }
      return false;
    };
    const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
    const step = (name) => console.log('[e2e-step] ' + name);

    step('s2:ux-desktop-1440-restore');
    assert(await waitFor(() => window.innerWidth >= 1024, 2500), 'Window did not restore to desktop width (vw=' + window.innerWidth + ')');
    await waitFor(() => window.__e2eResizeEvents > 0, 500);
    if (window.__e2eResizeEvents === 0) {
      window.dispatchEvent(new Event('resize'));
    }
    assert(await waitFor(() => {
      const cur = document.getElementById('iqTitle');
      return cur && cur !== window.__e2ePrevIqEl;
    }, 2500), 'Desktop 768px breakpoint restore did not re-render transactions layout');
    if (window.__e2eResizeListener) window.removeEventListener('resize', window.__e2eResizeListener);
    const iqTitleDesk = document.getElementById('iqTitle');
    const iqAmtDesk = document.getElementById('iqAmount');
    const fSearchDesk = document.getElementById('filterSearch');
    assert(iqTitleDesk && iqTitleDesk.value === 'E2E_RESIZE_TASLAK', 'Desktop restore lost #iqTitle draft');
    assert(iqAmtDesk && iqAmtDesk.value === '450,50', 'Desktop restore lost #iqAmount draft');
    assert(fSearchDesk && fSearchDesk.value === 'E2E_PERSIST', 'Desktop restore lost #filterSearch value');
    const desktopFocusKept = document.activeElement && document.activeElement.id === 'filterSearch';
    assert(desktopFocusKept, 'Desktop 768px restore lost #filterSearch focus (active=' + (document.activeElement ? document.activeElement.id : 'none') + ')');

    // Clean up draft/search inputs before mobile dashboard check & 10k benchmark
    iqTitleDesk.value = '';
    iqAmtDesk.value = '';
    fSearchDesk.value = '';
    fSearchDesk.dispatchEvent(new Event('input', { bubbles: true }));

    // Navigate back to Dashboard for 390x844 Zümrüt Banka rail/toggle/header check
    const dashNavBack = document.querySelector('#mainNav .nav-item[data-view="dashboard"]');
    assert(dashNavBack, 'Missing dashboard nav before mobile bank check');
    dashNavBack.click();
    assert(await waitFor(() => document.getElementById('dashAccountsRail') && document.getElementById('dashBalanceModeToggle'), 2500),
      'Dashboard did not render before mobile 390x844 Zümrüt Banka check');

    return { desktopRestoreDraftOk: true, desktopFocusKept };
  })()\`, true);

  // Mobile 390x844 Zümrüt Banka 2026 live check: #mobileTopHeader.bp-sticky-chrome, #dashAccountsRail & #dashBalanceModeToggle
  await win.setContentSize(390, 844);
  const mobileBankChecks = await win.webContents.executeJavaScript(\`(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const waitFor = async (fn, timeoutMs = 3000, intervalMs = 40) => {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        try {
          const val = await fn();
          if (val) return val;
        } catch (_) {}
        await sleep(intervalMs);
      }
      return false;
    };
    const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
    const step = (name) => console.log('[e2e-step] ' + name);

    step('s2:ux-v44-mobile-390-bank');
    assert(await waitFor(() => window.innerWidth <= 420 && document.getElementById('dashAccountsRail') && document.getElementById('dashBalanceModeToggle'), 2500),
      'Mobile 390x844 dashboard did not stabilize (vw=' + window.innerWidth + ')');
    const mobMoreToolsD = document.getElementById('dashMoreToolsDisclosure');
    if (mobMoreToolsD) mobMoreToolsD.open = true;

    const mobHeader = document.getElementById('mobileTopHeader');
    assert(mobHeader && mobHeader.classList.contains('bp-sticky-chrome'), 'Missing #mobileTopHeader.bp-sticky-chrome');
    const mobHeaderRect = mobHeader.getBoundingClientRect();
    assert(mobHeaderRect.height > 0 && mobHeaderRect.right <= window.innerWidth + 1,
      '#mobileTopHeader layout invalid on 390x844: h=' + Math.round(mobHeaderRect.height) + ', right=' + Math.round(mobHeaderRect.right));

    const mobRail = document.getElementById('dashAccountsRail');
    const mobRailCards = mobRail ? mobRail.querySelectorAll('.bp-bank-rail-card') : [];
    assert(mobRail && mobRailCards.length >= 2, 'Mobile #dashAccountsRail missing .bp-bank-rail-card items: count=' + mobRailCards.length);
    assert(mobRail.scrollWidth >= mobRail.clientWidth && mobRail.clientWidth > 0,
      'Mobile #dashAccountsRail invalid scroll metrics: scrollWidth=' + mobRail.scrollWidth + ', clientWidth=' + mobRail.clientWidth);
    const mobOverflowPx = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
    assert(mobOverflowPx === 0, 'Mobile 390x844 dashboard horizontal overflow: ' + mobOverflowPx + 'px (scrollWidth=' + document.documentElement.scrollWidth + ', vw=' + window.innerWidth + ')');

    const mobToggle = document.getElementById('dashBalanceModeToggle');
    const mobLbl = document.getElementById('dashHeroBalanceLabel');
    const mobCashBtn = mobToggle.querySelector('[data-dash-bal-mode="cash"]');
    const mobNetBtn = mobToggle.querySelector('[data-dash-bal-mode="networth"]');
    assert(mobLbl && mobCashBtn && mobNetBtn, 'Missing mobile #dashBalanceModeToggle buttons');
    mobCashBtn.click();
    assert(await waitFor(() => mobLbl.textContent.trim() === 'Cebimdeki Nakit' && mobCashBtn.getAttribute('aria-selected') === 'true', 1500),
      'Mobile #dashBalanceModeToggle failed switching to Cebimdeki Nakit');
    mobNetBtn.click();
    assert(await waitFor(() => mobLbl.textContent.trim() === 'Net Varlık' && mobNetBtn.getAttribute('aria-selected') === 'true', 1500),
      'Mobile #dashBalanceModeToggle failed switching back to Net Varlık');

    // v4.5.0 Mobile 390x844 #txModal 3-step zero-overflow & stepper bounds check
    step('s2:ux-v45-mobile-390-wizards');
    document.getElementById('openAddTxBtn').click();
    const mobTxModal = document.getElementById('txModal');
    assert(await waitFor(() => mobTxModal && !mobTxModal.classList.contains('hidden'), 2000), 'Mobile #txModal did not open');
    const mobTxDetBtn = document.getElementById('txDetailedToggleBtn');
    if (mobTxDetBtn && !document.getElementById('txFastSheet')?.classList.contains('hidden')) {
      mobTxDetBtn.click();
    }
    const mobStepper = document.getElementById('txWizardStepper');
    let mobTxWizardMaxOverflowPx = 0;
    let mobStepperMaxRightPx = 0;
    const checkMobTxBounds = (stage) => {
      const ov = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
      const stRect = mobStepper ? mobStepper.getBoundingClientRect() : { right: 9999 };
      mobTxWizardMaxOverflowPx = Math.max(mobTxWizardMaxOverflowPx, ov);
      mobStepperMaxRightPx = Math.max(mobStepperMaxRightPx, Math.round(stRect.right));
      assert(ov === 0, 'Mobile 390x844 #txModal ' + stage + ' overflowed viewport: ' + ov + 'px');
      assert(stRect.right <= Math.max(390, window.innerWidth) + 1, 'Mobile 390x844 #txWizardStepper ' + stage + ' overflowed: right=' + Math.round(stRect.right));
    };
    checkMobTxBounds('step1');
    document.getElementById('txTitle').value = 'E2E_MOB_WIZ';
    document.getElementById('txTitle').dispatchEvent(new Event('input', { bubbles: true }));
    document.getElementById('txStepNextBtn').click();
    assert(await waitFor(() => !mobTxModal.querySelector('[data-tx-step="2"]').classList.contains('hidden'), 1500), 'Mobile #txModal failed Step 1 -> Step 2');
    checkMobTxBounds('step2');
    document.getElementById('txAmount').value = '95';
    document.getElementById('txAmount').dispatchEvent(new Event('input', { bubbles: true }));
    document.getElementById('txStepNextBtn').click();
    assert(await waitFor(() => !mobTxModal.querySelector('[data-tx-step="3"]').classList.contains('hidden'), 1500), 'Mobile #txModal failed Step 2 -> Step 3');
    checkMobTxBounds('step3');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    assert(await waitFor(() => mobTxModal.classList.contains('hidden'), 1500), 'Mobile #txModal did not close on Escape');

    // v4.5.0 Mobile 390x844 #affordModal 3-step #affordStickyVerdictBar above-fold check
    window.openAffordModal();
    const mobAffModal = document.getElementById('affordModal');
    const mobAffBar = document.getElementById('affordStickyVerdictBar');
    assert(await waitFor(() => mobAffModal && !mobAffModal.classList.contains('hidden') && mobAffBar && mobAffBar.getBoundingClientRect().height > 0, 2000),
      'Mobile #affordModal did not open for 3-step check');
    let mobAffMaxBottomPx = 0;
    const checkMobAffBar = (stage) => {
      const r = mobAffBar.getBoundingClientRect();
      mobAffMaxBottomPx = Math.max(mobAffMaxBottomPx, Math.round(r.bottom));
      assert(r.height > 0 && r.bottom <= 844, 'Mobile #affordStickyVerdictBar ' + stage + ' below fold: bottom=' + Math.round(r.bottom));
      const ov = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
      assert(ov === 0, 'Mobile #affordModal ' + stage + ' overflowed: ' + ov + 'px');
    };
    document.getElementById('affordItemName').value = 'E2E Kulaklık';
    document.getElementById('affordItemName').dispatchEvent(new Event('input', { bubbles: true }));
    document.getElementById('affordPrice').value = '6000';
    document.getElementById('affordPrice').dispatchEvent(new Event('input', { bubbles: true }));
    checkMobAffBar('step1');
    document.getElementById('affordStepNextBtn').click();
    assert(await waitFor(() => !mobAffModal.querySelector('[data-afford-step="2"]').classList.contains('hidden'), 1500), 'Mobile #affordModal failed Step 1 -> Step 2');
    checkMobAffBar('step2');
    document.getElementById('affordStepNextBtn').click();
    assert(await waitFor(() => !mobAffModal.querySelector('[data-afford-step="3"]').classList.contains('hidden'), 1500), 'Mobile #affordModal failed Step 2 -> Step 3');
    checkMobAffBar('step3');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    assert(await waitFor(() => mobAffModal.classList.contains('hidden'), 1500), 'Mobile #affordModal did not close on Escape');

    return {
      mobileTopHeaderStickyOk: true,
      mobileAccountsRailCards: mobRailCards.length,
      mobileAccountsRailScrollWidth: mobRail.scrollWidth,
      mobileAccountsRailClientWidth: mobRail.clientWidth,
      mobileDashboardOverflowPx: mobOverflowPx,
      mobileBalanceModeToggleOk: true,
      mobileTxWizardMaxOverflowPx: mobTxWizardMaxOverflowPx,
      mobileTxStepperMaxRightPx: mobStepperMaxRightPx,
      mobileAffordWizardStickyMaxBottomPx: mobAffMaxBottomPx
    };
  })()\`, true);

  // Restore desktop 1440x900 before 10k benchmark
  await win.setContentSize(1440, 900);
  await win.webContents.executeJavaScript(\`(async () => {
    const deadline = Date.now() + 2500;
    while (Date.now() < deadline && window.innerWidth < 1024) {
      await new Promise((r) => setTimeout(r, 40));
    }
  })()\`, true);

  return { ...desktopChecks, ...mobileChecks, ...backDesktopChecks, ...mobileBankChecks };
}

async function runSession2ScaleAndPin(win) {
  const cfgJson = JSON.stringify({ ...CONFIG, mockGistUrl: MOCK_GIST_URL });
  return win.webContents.executeJavaScript(\`(async () => {
    const cfg = \${cfgJson};
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const waitFor = async (fn, timeoutMs = 3000, intervalMs = 40) => {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        try {
          const val = await fn();
          if (val) return val;
        } catch (_) {}
        await sleep(intervalMs);
      }
      return false;
    };
    const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
    const step = (name) => console.log('[e2e-step] ' + name);
    const txNav = document.querySelector('[data-view="transactions"]');

    // =========================================================================
    // H) 10,000-Row Real Chromium Pagination & Turkish SQLite Search Benchmark
    // =========================================================================
    step('s2:scale10k-build');
    const baseState = JSON.parse(localStorage.getItem('butcepro_state_v4') || '{}');
    const categories = Array.isArray(baseState.categories) && baseState.categories.length > 0
      ? baseState.categories.map((c) => c.id)
      : ['market', 'fatura', 'ulasim', 'yemeicme'];
    const sampleTitles = [
      'Migros Market Alışverişi',
      'Şehir İçi Ulaşım Kartı',
      'Öğle Yemeği Lokanta',
      'Güneş Enerji Elektrik Faturası',
      'Mahalle Fırını Ekmek',
      'Kırtasiye Malzeme Gideri',
      'İnternet Abonelik Ödemesi',
      'Toptancı Ürün Alımı'
    ];
    const bulkTxs = [];
    const totalRows = 10000;
    const targetPhrase = 'İstanbul Çiğköfte Şubesi Özel Menü';
    const targetCount = 15;
    for (let i = 0; i < totalRows; i += 1) {
      const yr = 2024 + (i % 3);
      const mo = String((i % 12) + 1).padStart(2, '0');
      const dy = String((i % 28) + 1).padStart(2, '0');
      const isTarget = i < targetCount;
      bulkTxs.push({
        id: 'e2e_10k_' + i,
        type: i % 5 === 0 ? 'income' : 'expense',
        title: isTarget ? (targetPhrase + ' #' + (i + 1)) : (sampleTitles[i % sampleTitles.length] + ' #' + i),
        amount: Number(((i % 450) + 12.5).toFixed(2)),
        date: yr + '-' + mo + '-' + dy,
        categoryId: categories[i % categories.length],
        method: i % 2 === 0 ? 'card' : 'cash',
        note: isTarget ? 'Şişli şube öğle siparişi' : 'Otomatik ölçek testi',
        profileId: 'personal',
        createdAt: Date.now() - i * 1000
      });
    }
    baseState.transactions = bulkTxs;
    baseState.isSampleData = false;
    baseState._updatedAt = Math.max(Date.now(), Number(baseState._updatedAt || 0)) + 10000;
    const bulkJson = JSON.stringify(baseState);
    localStorage.setItem('butcepro_state_v4', bulkJson);

    const tSqlSyncStart = performance.now();
    const syncRes = await window.ButceProDesktop.sqlSyncState({ stateJson: bulkJson });
    const sqlSyncMs = Number((performance.now() - tSqlSyncStart).toFixed(1));
    assert(syncRes && syncRes.ok, '10k SQLite sync failed');

    const tSqlSearchStart = performance.now();
    const turkishRes = await window.ButceProDesktop.sqlSearchTransactions({ query: 'istanbul cigkofte', limit: 50 });
    const sqlSearchMs = Number((performance.now() - tSqlSearchStart).toFixed(1));
    assert(turkishRes && turkishRes.ok && Array.isArray(turkishRes.ids) && turkishRes.ids.length >= targetCount,
      '10k Turkish SQLite search returned insufficient hits');
    assert(sqlSearchMs < 250, '10k SQLite search exceeded 250ms budget: ' + sqlSearchMs + 'ms');

    window.dispatchEvent(new StorageEvent('storage', { key: 'butcepro_state_v4', newValue: bulkJson }));
    const tRenderStart = performance.now();
    txNav.click();
    await waitFor(() => document.getElementById('filterScope'), 1500, 20);
    const scopeSel = document.getElementById('filterScope');
    if (scopeSel) {
      scopeSel.value = 'all';
      scopeSel.dispatchEvent(new Event('change', { bubbles: true }));
      await waitFor(() => document.getElementById('txLoadMoreBtn'), 1500, 20);
    }
    const renderMs = Number((performance.now() - tRenderStart).toFixed(1));
    const renderedTxButtons = document.querySelectorAll('[data-edit-tx], [data-del-tx]').length;
    const loadMoreBtn = document.getElementById('txLoadMoreBtn');
    const pageStatusEl = document.getElementById('txPageStatus');
    assert(renderMs < 2000, '10k renderTransactions exceeded 2000ms budget: ' + renderMs + 'ms');
    assert(Boolean(loadMoreBtn), 'Expected #txLoadMoreBtn for 10k pagination');
    assert(renderedTxButtons <= 600, 'Pagination failed: excessive tx DOM controls (' + renderedTxButtons + ')');

    const filterSearch = document.getElementById('filterSearch');
    filterSearch.focus();
    const tUiSearchStart = performance.now();
    filterSearch.value = 'istanbul cigkofte';
    filterSearch.dispatchEvent(new Event('input', { bubbles: true }));
    await waitFor(() => {
      const strip = document.getElementById('txSqlStatusStrip');
      return strip && !strip.classList.contains('hidden');
    }, 2000, 30);
    const uiSearchMs = Number((performance.now() - tUiSearchStart).toFixed(1));
    const focusKept = document.activeElement && document.activeElement.id === 'filterSearch';
    assert(focusKept, '#filterSearch lost focus after async SQLite search');

    const scale10kResult = {
      injectedRows: totalRows,
      sqlSyncMs,
      sqlSearchMs,
      sqlTurkishHits: turkishRes.ids.length,
      renderMs,
      renderedTxControls: renderedTxButtons,
      hasLoadMoreBtn: Boolean(loadMoreBtn),
      pageStatusText: pageStatusEl ? pageStatusEl.textContent.trim() : '',
      uiSearchMs,
      filterSearchFocusKept: focusKept
    };

    // =========================================================================
    // I) Enable PBKDF2 PIN so Session 3 verifies deferred render on cold restart
    // =========================================================================
    step('s2:set-pin');
    assert(window.VardenkPinSecurity && typeof window.VardenkPinSecurity.setPin === 'function', 'Missing VardenkPinSecurity.setPin');
    await window.VardenkPinSecurity.setPin(cfg.pinCode);
    try { sessionStorage.removeItem('butcepro_pin_unlocked'); } catch (_) {}

    return { scale10k: scale10kResult };
  })()\`, true);
}

async function runSession3(win) {
  const cfgJson = JSON.stringify(CONFIG);
  return win.webContents.executeJavaScript(\`(async () => {
    const cfg = \${cfgJson};
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const waitFor = async (fn, timeoutMs = 3000, intervalMs = 40) => {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        try {
          const val = await fn();
          if (val) return val;
        } catch (_) {}
        await sleep(intervalMs);
      }
      return false;
    };
    const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
    const step = (name) => console.log('[e2e-step] ' + name);

    step('s3:pin-deferred-check');
    const pinScreen = document.getElementById('pinLockScreen');
    const viewContainer = document.getElementById('viewContainer');
    assert(pinScreen && !pinScreen.classList.contains('hidden'), 'Session3: #pinLockScreen must be visible on locked cold boot');
    assert(viewContainer && viewContainer.dataset.pinDeferred === '1', 'Session3: #viewContainer must defer private render (dataset.pinDeferred=1)');

    // Wrong PIN attempt -> stays locked & shows error
    const pinInp = document.getElementById('pinUnlockInput');
    const pinForm = document.getElementById('pinUnlockForm');
    assert(pinInp && pinForm, 'Session3: missing #pinUnlockInput / #pinUnlockForm');
    pinInp.value = '0000';
    pinForm.requestSubmit();
    const pinErr = document.getElementById('pinUnlockError');
    assert(await waitFor(() => !pinScreen.classList.contains('hidden') && pinErr && !pinErr.classList.contains('hidden'), 2500),
      'Session3: wrong PIN must keep lock screen open and display #pinUnlockError');

    // Correct PIN -> unlocks & clears pinDeferred
    step('s3:pin-unlock');
    pinInp.value = cfg.pinCode;
    pinForm.requestSubmit();
    assert(await waitFor(() => pinScreen.classList.contains('hidden'), 3000), 'Session3: correct PIN did not unlock #pinLockScreen');
    assert(viewContainer.dataset.pinDeferred !== '1', 'Session3: #viewContainer must render after PIN unlock');

    return {
      ok: true,
      deferredBeforeUnlock: true,
      wrongPinRejected: true,
      unlockedWithCorrectPin: true
    };
  })()\`, true);
}

require(path.join(ROOT_DIR, 'desktop', 'electron-main.cjs'));
`;
}

function runElectronPhase(electronBin, driverPath, envOverrides) {
  return new Promise((resolve) => {
    const cleanEnv = { ...process.env, ...envOverrides };
    delete cleanEnv.ELECTRON_RUN_AS_NODE;

    const child = spawn(electronBin, [driverPath, '--hidden'], {
      cwd: ROOT_DIR,
      env: cleanEnv,
      stdio: ['ignore', 'pipe', 'pipe']
    });

    let stdout = '';
    let stderr = '';
    let finished = false;

    const timer = setTimeout(() => {
      if (finished) return;
      finished = true;
      try { child.kill('SIGKILL'); } catch (_) {}
      resolve({ status: 1, stdout, stderr, error: new Error('Electron phase exceeded 110s timeout') });
    }, 110000);
    timer.unref();

    child.stdout.on('data', (chunk) => { stdout += chunk.toString('utf8'); });
    child.stderr.on('data', (chunk) => { stderr += chunk.toString('utf8'); });
    child.on('error', (err) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      resolve({ status: 1, stdout, stderr, error: err });
    });
    child.on('close', (code) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      resolve({ status: code === null ? 1 : code, stdout, stderr, error: null });
    });
  });
}

async function main() {
  if (!fs.existsSync(WWW_INDEX)) {
    console.error('[e2e-audit] Missing www/index.html. Run "node scripts/sync-web.mjs" first.');
    process.exit(1);
  }
  if (!fs.existsSync(ELECTRON_MAIN)) {
    console.error('[e2e-audit] Missing desktop/electron-main.cjs.');
    process.exit(1);
  }

  const require = createRequire(import.meta.url);
  const electronBin = require('electron');

  const e2eRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vardenk-e2e-'));
  const userDataDir = path.join(e2eRoot, 'userData');
  const docsDir = path.join(e2eRoot, 'documents');
  const tempDir = path.join(e2eRoot, 'temp');
  const driverPath = path.join(e2eRoot, 'e2e-electron-driver.cjs');
  const phase1Out = path.join(e2eRoot, 'phase-session1.json');
  const phase2Out = path.join(e2eRoot, 'phase-session2.json');
  const phase3Out = path.join(e2eRoot, 'phase-session3.json');

  const mockServer = await startMockGistServer();
  const startedAt = Date.now();

  try {
    fs.writeFileSync(driverPath, buildElectronDriverSource(), 'utf8');

    const configPayload = JSON.stringify({
      txTitle: E2E_TX_TITLE,
      txAmount: E2E_TX_AMOUNT,
      veresiyePerson: E2E_VERESIYE_PERSON,
      veresiyeAmount: E2E_VERESIYE_AMOUNT,
      veresiyeNote: E2E_VERESIYE_NOTE,
      bizTxTitle: E2E_BIZ_TX_TITLE,
      bizTxAmount: E2E_BIZ_TX_AMOUNT,
      bizVeresiyePerson: E2E_BIZ_VERESIYE_PERSON,
      bizVeresiyeAmount: E2E_BIZ_VERESIYE_AMOUNT,
      gistId: E2E_GIST_ID,
      token: E2E_TOKEN,
      passphrase: E2E_PASSPHRASE,
      newPassphrase: E2E_NEW_PASSPHRASE,
      pinCode: E2E_PIN_CODE,
      tinyPngB64: E2E_TINY_PNG_B64,
      syntheticXlsxB64: buildSyntheticDeflatedXlsxBase64()
    });

    const baseEnv = {
      VARDENK_E2E_ROOT_DIR: ROOT_DIR,
      VARDENK_E2E_USER_DATA: userDataDir,
      VARDENK_E2E_DOCS_DIR: docsDir,
      VARDENK_E2E_TEMP_DIR: tempDir,
      VARDENK_E2E_MOCK_GIST_URL: mockServer.baseUrl,
      VARDENK_E2E_CONFIG: configPayload
    };

    const allStderr = [];

    console.log(`[e2e-audit] Session 1 (Personal + Business Profiles & safeStorage Flush) -> isolated userData=${userDataDir}`);
    const p1Spawn = await runElectronPhase(electronBin, driverPath, {
      ...baseEnv,
      VARDENK_E2E_PHASE: 'session1',
      VARDENK_E2E_OUT_FILE: phase1Out
    });
    allStderr.push(p1Spawn.stderr || '');
    if (p1Spawn.error) throw new Error(`Session 1 spawn error: ${p1Spawn.error.message}`);
    if (!fs.existsSync(phase1Out)) throw new Error(`Session 1 did not write result file (exit=${p1Spawn.status}). stderr=${(p1Spawn.stderr || '').slice(0, 600)}`);
    const phase1Data = JSON.parse(fs.readFileSync(phase1Out, 'utf8'));
    if (!phase1Data.ok) throw new Error(`Session 1 FAILED: ${JSON.stringify(phase1Data)}`);

    const dbFile = path.join(userDataDir, 'vardenk_ledger.db');
    if (!fs.existsSync(dbFile) || fs.statSync(dbFile).size === 0) {
      throw new Error(`Expected disk SQLite database missing or empty after Session 1: ${dbFile}`);
    }
    const dbSizeBytes = fs.statSync(dbFile).size;

    console.log('[e2e-audit] Session 2 (Restart Persistence, Profile Isolation, Veresiye+Wallet, DayEnd, CSV/XLSX, receipt_blobs, Mock Gist E2EE+Recovery, Modals/Themes, 10k)');
    const p2Spawn = await runElectronPhase(electronBin, driverPath, {
      ...baseEnv,
      VARDENK_E2E_PHASE: 'session2',
      VARDENK_E2E_OUT_FILE: phase2Out
    });
    allStderr.push(p2Spawn.stderr || '');
    if (p2Spawn.error) throw new Error(`Session 2 spawn error: ${p2Spawn.error.message}`);
    if (!fs.existsSync(phase2Out)) throw new Error(`Session 2 did not write result file (exit=${p2Spawn.status}). stderr=${(p2Spawn.stderr || '').slice(0, 600)}`);
    const phase2Data = JSON.parse(fs.readFileSync(phase2Out, 'utf8'));
    if (!phase2Data.ok) throw new Error(`Session 2 FAILED: ${JSON.stringify(phase2Data)}`);

    console.log('[e2e-audit] Session 3 (Cold Restart PBKDF2 PIN Deferred Render & Unlock)');
    const p3Spawn = await runElectronPhase(electronBin, driverPath, {
      ...baseEnv,
      VARDENK_E2E_PHASE: 'session3',
      VARDENK_E2E_OUT_FILE: phase3Out
    });
    allStderr.push(p3Spawn.stderr || '');
    if (p3Spawn.error) throw new Error(`Session 3 spawn error: ${p3Spawn.error.message}`);
    if (!fs.existsSync(phase3Out)) throw new Error(`Session 3 did not write result file (exit=${p3Spawn.status}). stderr=${(p3Spawn.stderr || '').slice(0, 600)}`);
    const phase3Data = JSON.parse(fs.readFileSync(phase3Out, 'utf8'));
    if (!phase3Data.ok) throw new Error(`Session 3 FAILED: ${JSON.stringify(phase3Data)}`);

    const combinedStderr = allStderr.join('\n');
    const deprecationHits = combinedStderr.match(/safeStorage\.isEncryptionAvailable|is deprecated and will be removed/gi) || [];
    if (deprecationHits.length > 0) {
      throw new Error(`Unexpected Electron safeStorage deprecation warning in stderr (${deprecationHits.length} hits)`);
    }

    const totalMs = Date.now() - startedAt;
    const summary = {
      status: 'PASS',
      totalMs,
      sqliteDbBytesAfterSession1: dbSizeBytes,
      persistence: phase2Data.result.persistence,
      veresiyeWallet: phase2Data.result.veresiyeWallet,
      dayEndCash: phase2Data.result.dayEndCash,
      statementImport: phase2Data.result.statementImport,
      receiptBlobs: phase2Data.result.receiptBlobs,
      mockGistE2ee: phase2Data.result.mockGistE2ee,
      modalsAndThemes: phase2Data.result.modalsAndThemes,
      modernUx: phase2Data.result.modernUx,
      scale10k: phase2Data.result.scale10k,
      pinLock: phase3Data.result,
      consoleErrors: (phase1Data.consoleErrorCount || 0) + (phase2Data.consoleErrorCount || 0) + (phase3Data.consoleErrorCount || 0),
      cspViolations: (phase1Data.cspViolationCount || 0) + (phase2Data.cspViolationCount || 0) + (phase3Data.cspViolationCount || 0),
      pageErrors: (phase1Data.pageErrorCount || 0) + (phase2Data.pageErrorCount || 0) + (phase3Data.pageErrorCount || 0),
      safeStorageDeprecations: deprecationHits.length
    };

    console.log(`[e2e-audit] PASS ${JSON.stringify(summary)}`);
  } catch (err) {
    console.error(`[e2e-audit] FAIL ${JSON.stringify({ error: err && err.message ? err.message : String(err) })}`);
    process.exitCode = 1;
  } finally {
    await new Promise((res) => mockServer.server.close(() => res()));
    try {
      fs.rmSync(e2eRoot, { recursive: true, force: true });
    } catch (_) {}
  }
}

main();
