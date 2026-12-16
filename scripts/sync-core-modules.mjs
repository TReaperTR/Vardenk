import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const CORE_DIR = path.join(ROOT_DIR, 'src', 'core');
const SOURCE_HTML = path.join(ROOT_DIR, 'kisisel_muhasebe.html');

export const CORE_MODULE_SPECS = [
  { file: 'vardenk-intl.mjs', globalName: 'VardenkIntl' },
  { file: 'vardenk-store.mjs', globalName: 'VardenkStore' },
  { file: 'vardenk-xlsx.mjs', globalName: 'VardenkXlsx' },
  { file: 'vardenk-personas.mjs', globalName: 'VardenkPersonas' },
  { file: 'vardenk-insights.mjs', globalName: 'VardenkInsights' }
];

export const CORE_START_MARKER = '<!-- VARDENK_CORE_MODULES_START -->';
export const CORE_END_MARKER = '<!-- VARDENK_CORE_MODULES_END -->';

function transformStandaloneEsmToIife(sourceText, spec) {
  if (/^\s*import\s+/m.test(sourceText)) {
    throw new Error(`[sync-core-modules] src/core/${spec.file} must be 100% standalone (zero import statements)`);
  }
  if (/^\s*export\s+default\b/m.test(sourceText)) {
    throw new Error(`[sync-core-modules] src/core/${spec.file} must use named exports (no export default)`);
  }
  if (/<\/script>/i.test(sourceText)) {
    throw new Error(`[sync-core-modules] src/core/${spec.file} must not contain raw </script> tag`);
  }

  const exportedNames = [];
  const stripped = sourceText.replace(
    /^export\s+(async\s+function|function|const|let|var|class)\s+([A-Za-z_$][A-Za-z0-9_$]*)/gm,
    (_match, decl, name) => {
      if (!exportedNames.includes(name)) {
        exportedNames.push(name);
      }
      return `${decl} ${name}`;
    }
  );

  if (exportedNames.length === 0) {
    throw new Error(`[sync-core-modules] src/core/${spec.file} declared no named exports`);
  }
  if (/^\s*export\s+/m.test(stripped)) {
    throw new Error(`[sync-core-modules] Unsupported export syntax remaining in src/core/${spec.file}`);
  }

  const exportsLiteral = exportedNames.join(', ');
  return [
    `  // --- ${spec.file} -> globalThis.${spec.globalName} ---`,
    '  (function (root) {',
    "    'use strict';",
    stripped.trimEnd(),
    `    root.${spec.globalName} = Object.freeze({ ${exportsLiteral} });`,
    '  })(typeof globalThis !== "undefined" ? globalThis : window);'
  ].join('\n');
}

export function buildCoreBundleJs(options = {}) {
  const coreDir = options.coreDir ? path.resolve(options.coreDir) : CORE_DIR;
  const parts = [
    '/* Auto-generated from src/core/vardenk-*.mjs via scripts/sync-core-modules.mjs — do not edit inline */'
  ];

  for (const spec of CORE_MODULE_SPECS) {
    const filePath = path.join(coreDir, spec.file);
    if (!fs.existsSync(filePath)) {
      throw new Error(`[sync-core-modules] Missing core module: ${filePath}`);
    }
    const raw = fs.readFileSync(filePath, 'utf8');
    parts.push(transformStandaloneEsmToIife(raw, spec));
  }

  const bundleJs = `${parts.join('\n\n')}\n`;

  // Syntax verification with vm.Script
  const compiled = new vm.Script(bundleJs, { filename: 'vardenk-core-modules.bundle.js' });

  // Runtime sandbox smoke check to confirm all core globals attach cleanly
  const sandbox = {
    Intl,
    Map,
    Set,
    Array,
    Object,
    String,
    Number,
    Boolean,
    Date,
    Math,
    Uint8Array,
    Uint32Array,
    DataView,
    ArrayBuffer,
    TextEncoder,
    TextDecoder,
    AbortController,
    Blob,
    TypeError,
    Error
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  compiled.runInContext(vm.createContext(sandbox));

  for (const spec of CORE_MODULE_SPECS) {
    if (!sandbox[spec.globalName] || typeof sandbox[spec.globalName] !== 'object') {
      throw new Error(`[sync-core-modules] Bundle failed to attach globalThis.${spec.globalName}`);
    }
  }

  return {
    bundleJs,
    bytes: Buffer.byteLength(bundleJs, 'utf8'),
    globals: CORE_MODULE_SPECS.map((s) => s.globalName)
  };
}

export function syncCoreModules(options = {}) {
  const dryRun = Boolean(options.dryRun) || process.argv.includes('--dry-run');
  const htmlPath = options.htmlPath ? path.resolve(options.htmlPath) : SOURCE_HTML;
  const built = buildCoreBundleJs(options);

  if (dryRun) {
    console.log(
      `[sync-core-modules] DRY-RUN OK (${(built.bytes / 1024).toFixed(1)} KB, globals=${built.globals.join(', ')})`
    );
    return { ...built, dryRun: true, updated: false };
  }

  if (!fs.existsSync(htmlPath)) {
    throw new Error(`[sync-core-modules] Missing target HTML: ${htmlPath}`);
  }

  const html = fs.readFileSync(htmlPath, 'utf8');
  const startIdx = html.indexOf(CORE_START_MARKER);
  const endIdx = html.indexOf(CORE_END_MARKER);
  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new Error(
      `[sync-core-modules] Missing ${CORE_START_MARKER} ... ${CORE_END_MARKER} markers in ${path.relative(ROOT_DIR, htmlPath)}`
    );
  }

  const eol = html.includes('\r\n') ? '\r\n' : '\n';
  const normalizedJs = built.bundleJs.replace(/\r?\n/g, eol).trimEnd();
  const replacement = [
    CORE_START_MARKER,
    '  <script id="vardenkCoreModulesScript">',
    normalizedJs,
    '  </script>',
    `  ${CORE_END_MARKER}`
  ].join(eol);

  const lineStart = html.lastIndexOf('\n', startIdx);
  const prefixSlice = html.slice(0, startIdx);
  const suffixSlice = html.slice(endIdx + CORE_END_MARKER.length);
  const nextHtml = `${prefixSlice}${replacement}${suffixSlice}`;

  const changed = nextHtml !== html;
  if (changed) {
    fs.writeFileSync(htmlPath, nextHtml, 'utf8');
  }
  console.log(
    `[sync-core-modules] ${changed ? 'Injected' : 'Up-to-date'} core bundle (${(built.bytes / 1024).toFixed(1)} KB, ${built.globals.length} modules) in ${path.relative(ROOT_DIR, htmlPath)}`
  );

  return { ...built, dryRun: false, updated: changed, lineStart };
}

const isDirectRun = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isDirectRun) {
  syncCoreModules();
}
