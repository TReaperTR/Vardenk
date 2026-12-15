import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const VENDOR_DIR = path.join(ROOT_DIR, 'vendor');
const OUT_CSS_PATH = path.join(VENDOR_DIR, 'app-tailwind.css');
const MIN_TAILWIND_CSS_BYTES = 15 * 1024;

export function wrapTailwindInCascadeLayer(rawCss) {
  const text = String(rawCss || '');
  if (/^\s*(?:\/\*[\s\S]*?\*\/\s*)*@layer\s+tailwind\s*\{/.test(text)) {
    return text;
  }
  const bannerMatch = text.match(/^(?:\uFEFF)?(?:\s*\/\*[\s\S]*?\*\/\s*)*/);
  const leadingBanner = bannerMatch ? bannerMatch[0] : '';
  const bodyCss = text.slice(leadingBanner.length).trim();
  const headerComment = leadingBanner.trim()
    ? `${leadingBanner.trimEnd()}\n`
    : '/* Vardenk Tailwind CSS compiled utilities */\n';
  return `${headerComment}@layer tailwind {\n${bodyCss}\n}\n`;
}

function buildSafelist() {
  const colors = ['emerald', 'rose', 'amber', 'teal', 'sky', 'indigo', 'violet', 'slate'];
  const opacityLevels = ['5', '10', '12', '15', '20', '25', '30', '35', '40', '50'];
  const explicitOpacityClasses = [];

  for (const c of colors) {
    for (const op of opacityLevels) {
      explicitOpacityClasses.push(`bg-${c}-500/${op}`);
      explicitOpacityClasses.push(`border-${c}-500/${op}`);
      explicitOpacityClasses.push(`hover:bg-${c}-500/${op}`);
      explicitOpacityClasses.push(`hover:border-${c}-500/${op}`);
    }
    explicitOpacityClasses.push(`bg-${c}-500/[0.04]`, `bg-${c}-500/[0.06]`, `bg-${c}-500/[0.07]`);
    explicitOpacityClasses.push(`text-${c}-300`, `text-${c}-400`, `text-${c}-500`, `text-${c}-600`, `dark:text-${c}-300`, `dark:text-${c}-400`);
  }

  for (let i = 1; i <= 12; i += 1) {
    explicitOpacityClasses.push(
      `grid-cols-${i}`,
      `sm:grid-cols-${i}`,
      `md:grid-cols-${i}`,
      `lg:grid-cols-${i}`,
      `col-span-${i}`,
      `sm:col-span-${i}`,
      `lg:col-span-${i}`
    );
  }

  return [
    ...explicitOpacityClasses,
    {
      pattern: 'RE_COLOR_UTILITIES',
      variants: ['hover', 'dark', 'focus']
    },
    {
      pattern: 'RE_DISPLAY_UTILITIES',
      variants: ['sm', 'md', 'lg']
    },
    'animate-pulse',
    'animate-ping',
    'animate-spin'
  ];
}

export function buildTailwindCss() {
  const cliPath = path.join(ROOT_DIR, 'node_modules', 'tailwindcss', 'lib', 'cli.js');
  if (!fs.existsSync(cliPath)) {
    throw new Error(`Missing Tailwind CSS CLI at ${cliPath}. Run "npm install -D tailwindcss@3.4.17" first.`);
  }

  fs.mkdirSync(VENDOR_DIR, { recursive: true });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vardenk-tw-'));

  try {
    const tmpInput = path.join(tmpDir, 'input.css');
    const tmpConfig = path.join(tmpDir, 'tailwind.config.cjs');

    fs.writeFileSync(
      tmpInput,
      '@tailwind base;\n@tailwind components;\n@tailwind utilities;\n',
      'utf8'
    );

    const contentGlobs = [
      path.join(ROOT_DIR, 'kisisel_muhasebe.html').replace(/\\/g, '/'),
      path.join(ROOT_DIR, 'web-mobile', '*.{js,html}').replace(/\\/g, '/')
    ];

    const configObj = {
      darkMode: 'class',
      content: contentGlobs,
      safelist: buildSafelist(),
      theme: {
        extend: {
          opacity: {
            12: '0.12'
          },
          fontFamily: {
            sans: ['Inter', 'system-ui', 'sans-serif'],
            display: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif']
          }
        }
      }
    };

    const configJs = `'use strict';
module.exports = ${JSON.stringify(configObj, null, 2)
      .replace('"RE_COLOR_UTILITIES"', '/^(bg|text|border)-(emerald|rose|amber|teal|sky|indigo|violet|slate)-(100|200|300|400|500|600|700|800|900)$/')
      .replace('"RE_DISPLAY_UTILITIES"', '/^(hidden|block|inline|inline-flex|flex|grid)$/')};
`;

    fs.writeFileSync(tmpConfig, configJs, 'utf8');

    execFileSync(
      process.execPath,
      [cliPath, '-c', tmpConfig, '-i', tmpInput, '-o', OUT_CSS_PATH, '--minify'],
      { cwd: ROOT_DIR, stdio: 'pipe' }
    );

    if (!fs.existsSync(OUT_CSS_PATH)) {
      throw new Error(`Tailwind output was not generated at ${OUT_CSS_PATH}`);
    }

    const rawCss = fs.readFileSync(OUT_CSS_PATH, 'utf8');
    const wrappedCss = wrapTailwindInCascadeLayer(rawCss);
    fs.writeFileSync(OUT_CSS_PATH, wrappedCss, 'utf8');

    const buf = fs.readFileSync(OUT_CSS_PATH);
    if (buf.length <= MIN_TAILWIND_CSS_BYTES) {
      throw new Error(`Generated vendor/app-tailwind.css is unexpectedly small (${buf.length} bytes <= ${MIN_TAILWIND_CSS_BYTES})`);
    }

    const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
    console.log(`[build-tailwind] Generated ${path.relative(ROOT_DIR, OUT_CSS_PATH)} (${(buf.length / 1024).toFixed(1)} KB, sha256=${sha256.slice(0, 12)}...)`);
    return {
      ok: true,
      outPath: OUT_CSS_PATH,
      bytes: buf.length,
      sha256
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

const isDirectRun = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isDirectRun) {
  buildTailwindCss();
}
