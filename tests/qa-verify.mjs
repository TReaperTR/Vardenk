#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const HTML_PATH = path.join(ROOT_DIR, 'kisisel_muhasebe.html');
const WWW_DIR = path.join(ROOT_DIR, 'www');
const WWW_INDEX_PATH = path.join(WWW_DIR, 'index.html');
const VENDOR_DIR = path.join(ROOT_DIR, 'vendor');
const WEB_MOBILE_DIR = path.join(ROOT_DIR, 'web-mobile');
const ANDROID_SRC_DIR = path.join(ROOT_DIR, 'android', 'app', 'src');

const results = [];
let failures = 0;

function record(name, fn) {
  try {
    const out = fn();
    if (out && typeof out.then === 'function') {
      return out.then(
        (detail) => {
          results.push({ name, ok: true, detail: detail || '' });
          console.log(`[PASS] ${name}${detail ? ` — ${detail}` : ''}`);
        },
        (err) => {
          failures++;
          results.push({ name, ok: false, detail: err?.message || String(err) });
          console.error(`[FAIL] ${name} — ${err?.stack || err?.message || err}`);
        }
      );
    }
    results.push({ name, ok: true, detail: out || '' });
    console.log(`[PASS] ${name}${out ? ` — ${out}` : ''}`);
    return Promise.resolve();
  } catch (err) {
    failures++;
    results.push({ name, ok: false, detail: err?.message || String(err) });
    console.error(`[FAIL] ${name} — ${err?.stack || err?.message || err}`);
    return Promise.resolve();
  }
}

function runNodeCheck(code, label) {
  const tmpFile = path.join(
    os.tmpdir(),
    `butcepro-qa-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.js`
  );
  try {
    fs.writeFileSync(tmpFile, code, 'utf8');
    const res = spawnSync(process.execPath, ['--check', tmpFile], { encoding: 'utf8' });
    if (res.status !== 0) {
      throw new Error(`node --check failed for ${label}:\n${res.stderr || res.stdout}`);
    }
  } finally {
    try { fs.unlinkSync(tmpFile); } catch {}
  }
}

function extractInlineScripts(html) {
  const scripts = [];
  const rx = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = rx.exec(html)) !== null) {
    const attrs = m[1] || '';
    if (/\bsrc\s*=/i.test(attrs)) continue;
    scripts.push({ attrs, code: m[2] || '' });
  }
  return scripts;
}

function collectFilesRecursive(dir, exts) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectFilesRecursive(full, exts));
    } else if (!exts || exts.some(ext => entry.name.toLowerCase().endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

function findDisallowedEmojis(text) {
  const rx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu;
  const allowedSymbols = new Set(['✓', '✕', '▾']);
  const hits = [];
  let m;
  while ((m = rx.exec(text)) !== null) {
    if (!allowedSymbols.has(m[0])) {
      hits.push({ char: m[0], index: m.index });
    }
  }
  return hits;
}

// ============================================================
// Lightweight DOM + Browser Harness for Node `vm`
// ============================================================

const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr'
]);

function decodeEntities(s) {
  return String(s || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function parseAttributes(attrStr) {
  const attrs = {};
  const rx = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  let m;
  while ((m = rx.exec(attrStr)) !== null) {
    const key = m[1].toLowerCase();
    const val = m[2] !== undefined ? m[2] : (m[3] !== undefined ? m[3] : (m[4] !== undefined ? m[4] : ''));
    attrs[key] = decodeEntities(val);
  }
  return attrs;
}

function parseSimpleSelectorPart(part) {
  const tokens = { tag: '', id: '', classes: [], attrs: [] };
  let rest = part.trim();
  if (!rest) return null;

  const attrRx = /\[([^\]=]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/g;
  rest = rest.replace(attrRx, (_, k, v1, v2, v3) => {
    const val = v1 !== undefined ? v1 : (v2 !== undefined ? v2 : (v3 !== undefined ? v3 : null));
    tokens.attrs.push({ name: k.trim().toLowerCase(), value: val });
    return '';
  });

  rest = rest.replace(/#([A-Za-z0-9_-]+)/g, (_, id) => {
    tokens.id = id;
    return '';
  });

  rest = rest.replace(/\.([A-Za-z0-9_-]+)/g, (_, cls) => {
    tokens.classes.push(cls);
    return '';
  });

  if (rest && rest !== '*') {
    tokens.tag = rest.toLowerCase();
  }
  return tokens;
}

function matchesSimplePart(el, parsed) {
  if (!el || el.nodeType !== 1 || !parsed) return false;
  if (parsed.tag && el.tagName.toLowerCase() !== parsed.tag) return false;
  if (parsed.id && el.id !== parsed.id) return false;
  for (const c of parsed.classes) {
    if (!el.classList.contains(c)) return false;
  }
  for (const a of parsed.attrs) {
    if (!el.hasAttribute(a.name)) return false;
    if (a.value !== null && String(el.getAttribute(a.name)) !== a.value) return false;
  }
  return true;
}

function matchesSelector(el, selector) {
  if (!el || el.nodeType !== 1) return false;
  const groups = String(selector || '').split(',').map(s => s.trim()).filter(Boolean);
  for (const group of groups) {
    const parts = group.replace(/\s*>\s*/g, ' > ').trim().split(/\s+/);
    let idx = parts.length - 1;
    let cur = el;
    const leafParsed = parseSimpleSelectorPart(parts[idx]);
    if (!matchesSimplePart(cur, leafParsed)) continue;
    idx--;
    let matched = true;
    while (idx >= 0) {
      if (parts[idx] === '>') {
        idx--;
        const parentParsed = parseSimpleSelectorPart(parts[idx]);
        cur = cur.parentElement;
        if (!cur || !matchesSimplePart(cur, parentParsed)) {
          matched = false;
          break;
        }
        idx--;
      } else {
        const ancParsed = parseSimpleSelectorPart(parts[idx]);
        let p = cur.parentElement;
        let foundAnc = false;
        while (p) {
          if (matchesSimplePart(p, ancParsed)) {
            cur = p;
            foundAnc = true;
            break;
          }
          p = p.parentElement;
        }
        if (!foundAnc) {
          matched = false;
          break;
        }
        idx--;
      }
    }
    if (matched) return true;
  }
  return false;
}

function createFakeBrowser(htmlContent, opts = {}) {
  const timers = new Set();
  const intervals = new Set();
  const dispatchedEvents = [];

  class FakeClassList {
    constructor(el) {
      this.el = el;
    }
    _list() {
      const raw = (this.el._attrs.class || '').trim();
      return raw ? raw.split(/\s+/) : [];
    }
    _save(arr) {
      this.el._attrs.class = arr.join(' ');
    }
    add(...tokens) {
      const list = this._list();
      for (const t of tokens) {
        if (t && !list.includes(t)) list.push(t);
      }
      this._save(list);
    }
    remove(...tokens) {
      const set = new Set(tokens);
      this._save(this._list().filter(c => !set.has(c)));
    }
    contains(token) {
      return this._list().includes(token);
    }
    toggle(token, force) {
      const has = this.contains(token);
      if (force === undefined) {
        if (has) { this.remove(token); return false; }
        this.add(token); return true;
      }
      if (force) { this.add(token); return true; }
      this.remove(token); return false;
    }
    toString() {
      return this.el._attrs.class || '';
    }
  }

  class FakeElement {
    constructor(tagName, ownerDocument) {
      this.nodeType = 1;
      this.tagName = String(tagName || 'div').toUpperCase();
      this.ownerDocument = ownerDocument;
      this._attrs = {};
      this.children = [];
      this.parentNode = null;
      this.style = {
        setProperty: (k, v) => { this.style[k] = v; },
        getPropertyValue: (k) => this.style[k] || '',
        removeProperty: (k) => { delete this.style[k]; }
      };
      this.classList = new FakeClassList(this);
      this._listeners = new Map();
      this._textContent = '';
      this._rawInnerHtml = '';
      this._value = '';
      this._checked = false;
      this.scrollTop = 0;
      this.scrollLeft = 0;
      this.scrollHeight = 0;
      this.clientWidth = 1024;
      this.clientHeight = 768;

      this.dataset = new Proxy({}, {
        get: (_, prop) => {
          const attrName = 'data-' + String(prop).replace(/[A-Z]/g, m => '-' + m.toLowerCase());
          return this._attrs[attrName];
        },
        set: (_, prop, val) => {
          const attrName = 'data-' + String(prop).replace(/[A-Z]/g, m => '-' + m.toLowerCase());
          this._attrs[attrName] = String(val);
          return true;
        }
      });
    }

    get id() { return this._attrs.id || ''; }
    set id(v) { this._attrs.id = String(v); }

    get className() { return this._attrs.class || ''; }
    set className(v) { this._attrs.class = String(v); }

    get type() { return this._attrs.type || ''; }
    set type(v) { this._attrs.type = String(v); }

    get value() {
      if (this.tagName === 'SELECT' && !this._valueExplicit && this.children.length > 0) {
        const sel = this.children.find(c => c.hasAttribute('selected')) || this.children[0];
        if (sel && sel._attrs.value !== undefined) return sel._attrs.value;
      }
      return this._value;
    }
    set value(v) {
      this._valueExplicit = true;
      this._value = String(v ?? '');
      this._attrs.value = this._value;
    }

    get options() {
      return this.tagName === 'SELECT' ? this.querySelectorAll('option') : [];
    }
    get selectedOptions() {
      if (this.tagName !== 'SELECT') return [];
      const opts = this.options;
      const cur = this.value;
      const matches = opts.filter(o => o.value === cur || o.hasAttribute('selected'));
      return matches.length > 0 ? matches : opts.slice(0, 1);
    }

    get checked() { return this._checked; }
    set checked(v) {
      this._checked = Boolean(v);
      if (this._checked) this._attrs.checked = '';
      else delete this._attrs.checked;
    }

    get parentElement() { return this.parentNode; }

    get firstElementChild() { return this.children[0] || null; }

    get nextElementSibling() {
      if (!this.parentNode) return null;
      const idx = this.parentNode.children.indexOf(this);
      return idx >= 0 ? (this.parentNode.children[idx + 1] || null) : null;
    }

    get textContent() {
      if (this.children.length === 0) return this._textContent;
      return this._textContent + this.children.map(c => c.textContent).join('');
    }
    set textContent(v) {
      this.children = [];
      this._rawInnerHtml = '';
      this._textContent = String(v ?? '');
    }

    get innerText() { return this.textContent; }
    set innerText(v) { this.textContent = v; }

    get innerHTML() {
      if (this._rawInnerHtml && this.children.length > 0) return this._rawInnerHtml;
      return this.children.map(c => c.outerHTML).join('') || this._textContent;
    }
    set innerHTML(html) {
      const str = String(html ?? '');
      this._rawInnerHtml = str;
      this.children = [];
      this._textContent = '';
      parseFragmentInto(str, this, this.ownerDocument);
    }
    insertAdjacentHTML(position, html) {
      const pos = String(position || '').toLowerCase();
      const tmp = new FakeElement('div', this.ownerDocument);
      parseFragmentInto(String(html ?? ''), tmp, this.ownerDocument);
      const nodes = [...tmp.children];
      if (pos === 'beforeend') {
        for (const n of nodes) this.appendChild(n);
      } else if (pos === 'afterbegin') {
        for (let i = nodes.length - 1; i >= 0; i--) {
          const n = nodes[i];
          n.parentNode = this;
          this.children.unshift(n);
        }
        this._rawInnerHtml = '';
      } else if ((pos === 'beforebegin' || pos === 'afterend') && this.parentNode) {
        const idx = this.parentNode.children.indexOf(this);
        if (idx >= 0) {
          const insertAt = pos === 'beforebegin' ? idx : idx + 1;
          for (let i = 0; i < nodes.length; i++) {
            nodes[i].parentNode = this.parentNode;
          }
          this.parentNode.children.splice(insertAt, 0, ...nodes);
          this.parentNode._rawInnerHtml = '';
        }
      }
    }

    get outerHTML() {
      const tag = this.tagName.toLowerCase();
      const attrStr = Object.entries(this._attrs)
        .map(([k, v]) => (v === '' ? k : `${k}="${String(v).replace(/"/g, '&quot;')}"`))
        .join(' ');
      const open = attrStr ? `<${tag} ${attrStr}>` : `<${tag}>`;
      if (VOID_TAGS.has(tag)) return open;
      return `${open}${this.innerHTML}</${tag}>`;
    }

    getAttribute(name) {
      const k = String(name).toLowerCase();
      return Object.prototype.hasOwnProperty.call(this._attrs, k) ? this._attrs[k] : null;
    }
    setAttribute(name, val) {
      const k = String(name).toLowerCase();
      const s = String(val ?? '');
      this._attrs[k] = s;
      if (k === 'value') {
        this._value = s;
        this._valueExplicit = true;
      }
      if (k === 'checked') {
        this._checked = true;
      }
    }
    removeAttribute(name) {
      const k = String(name).toLowerCase();
      delete this._attrs[k];
      if (k === 'checked') this._checked = false;
    }
    hasAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this._attrs, String(name).toLowerCase());
    }

    appendChild(child) {
      if (!child) return child;
      if (child.parentNode) child.remove();
      child.parentNode = this;
      this.children.push(child);
      this._rawInnerHtml = '';
      return child;
    }
    append(...nodes) {
      for (const n of nodes) {
        if (typeof n === 'string') this._textContent += n;
        else if (n) this.appendChild(n);
      }
    }
    replaceChildren(...nodes) {
      for (const c of this.children) c.parentNode = null;
      this.children = [];
      this._rawInnerHtml = '';
      this._textContent = '';
      for (const n of nodes) {
        if (typeof n === 'string') this._textContent += n;
        else if (n) this.appendChild(n);
      }
    }
    get open() { return this.hasAttribute('open'); }
    set open(v) {
      if (v) this.setAttribute('open', '');
      else this.removeAttribute('open');
    }
    remove() {
      if (!this.parentNode) return;
      const idx = this.parentNode.children.indexOf(this);
      if (idx >= 0) this.parentNode.children.splice(idx, 1);
      this.parentNode = null;
    }

    addEventListener(type, fn, opts) {
      if (typeof fn !== 'function') return;
      const sig = opts && typeof opts === 'object' ? opts.signal : null;
      if (sig && sig.aborted) return;
      if (!this._listeners.has(type)) this._listeners.set(type, []);
      this._listeners.get(type).push(fn);
      if (sig && typeof sig.addEventListener === 'function') {
        sig.addEventListener('abort', () => this.removeEventListener(type, fn), { once: true });
      }
    }
    set onclick(fn) {
      this._onclick = typeof fn === 'function' ? fn : null;
    }
    get onclick() {
      return this._onclick || null;
    }
    set onchange(fn) {
      this._onchange = typeof fn === 'function' ? fn : null;
    }
    get onchange() {
      return this._onchange || null;
    }
    set onsubmit(fn) {
      this._onsubmit = typeof fn === 'function' ? fn : null;
    }
    get onsubmit() {
      return this._onsubmit || null;
    }
    removeEventListener(type, fn) {
      const arr = this._listeners.get(type);
      if (!arr) return;
      this._listeners.set(type, arr.filter(f => f !== fn));
    }
    dispatchEvent(ev) {
      if (!ev.target) ev.target = this;
      ev.currentTarget = this;
      if (typeof ev.preventDefault !== 'function') ev.preventDefault = () => {};
      if (typeof ev.stopPropagation !== 'function') ev.stopPropagation = () => {};
      const inlineProp = this[`_on${ev.type}`];
      if (typeof inlineProp === 'function') inlineProp.call(this, ev);
      const arr = this._listeners.get(ev.type) || [];
      for (const fn of [...arr]) {
        fn.call(this, ev);
      }
      return true;
    }
    click() {
      const ev = {
        type: 'click',
        target: this,
        currentTarget: this,
        preventDefault() {},
        stopPropagation() {}
      };
      let node = this;
      let stopped = false;
      ev.stopPropagation = () => { stopped = true; };
      while (node && !stopped) {
        if (typeof node._onclick === 'function') node._onclick.call(node, ev);
        const arr = node._listeners.get('click') || [];
        ev.currentTarget = node;
        for (const fn of [...arr]) fn.call(node, ev);
        node = node.parentNode;
      }
    }
    focus() {
      this.ownerDocument.activeElement = this;
      this.dispatchEvent({ type: 'focus', target: this });
    }
    blur() {
      if (this.ownerDocument.activeElement === this) {
        this.ownerDocument.activeElement = this.ownerDocument.body;
      }
      this.dispatchEvent({ type: 'blur', target: this });
    }
    select() {}
    reset() {
      for (const el of this.querySelectorAll('input, textarea, select')) {
        el.value = '';
      }
    }
    scrollIntoView() {}
    getBoundingClientRect() {
      return { top: 0, left: 0, right: 320, bottom: 48, width: 320, height: 48 };
    }
    getContext() {
      return {
        clearRect() {},
        fillRect() {},
        drawImage() {},
        getImageData: () => ({ data: new Uint8ClampedArray(16), width: 2, height: 2 }),
        beginPath() {},
        arc() {},
        fill() {},
        stroke() {}
      };
    }

    matches(selector) {
      return matchesSelector(this, selector);
    }
    closest(selector) {
      let cur = this;
      while (cur) {
        if (cur.nodeType === 1 && matchesSelector(cur, selector)) return cur;
        cur = cur.parentNode;
      }
      return null;
    }
    querySelectorAll(selector) {
      const out = [];
      const walk = (node) => {
        for (const child of node.children) {
          if (matchesSelector(child, selector)) out.push(child);
          walk(child);
        }
      };
      walk(this);
      return out;
    }
    querySelector(selector) {
      const walk = (node) => {
        for (const child of node.children) {
          if (matchesSelector(child, selector)) return child;
          const found = walk(child);
          if (found) return found;
        }
        return null;
      };
      return walk(this);
    }
    getElementById(id) {
      const walk = (node) => {
        for (const child of node.children) {
          if (child.id === id) return child;
          const found = walk(child);
          if (found) return found;
        }
        return null;
      };
      return walk(this);
    }
  }

  function parseFragmentInto(html, rootEl, doc) {
    const cleaned = String(html || '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');

    const stack = [rootEl];
    const tokenRx = /(<\/?[a-zA-Z][a-zA-Z0-9:-]*(?:\s+[^>]*)?\s*\/?>)|([^<]+)/g;
    let m;
    while ((m = tokenRx.exec(cleaned)) !== null) {
      const tagToken = m[1];
      const textToken = m[2];
      const parent = stack[stack.length - 1];

      if (textToken !== undefined) {
        const decoded = decodeEntities(textToken);
        if (decoded.trim()) {
          parent._textContent = (parent._textContent ? parent._textContent + ' ' : '') + decoded.trim();
        }
        continue;
      }

      if (tagToken.startsWith('</')) {
        const closeTag = tagToken.slice(2, -1).trim().toUpperCase();
        for (let i = stack.length - 1; i >= 1; i--) {
          if (stack[i].tagName === closeTag) {
            stack.length = i;
            break;
          }
        }
        continue;
      }

      const selfClosing = tagToken.endsWith('/>');
      const inner = tagToken.slice(1, selfClosing ? -2 : -1).trim();
      const spaceIdx = inner.search(/\s/);
      const tagName = (spaceIdx === -1 ? inner : inner.slice(0, spaceIdx)).toLowerCase();
      const attrPart = spaceIdx === -1 ? '' : inner.slice(spaceIdx + 1);
      const el = new FakeElement(tagName, doc);
      const attrs = parseAttributes(attrPart);
      for (const [k, v] of Object.entries(attrs)) {
        el.setAttribute(k, v);
      }
      parent.appendChild(el);
      if (!selfClosing && !VOID_TAGS.has(tagName)) {
        stack.push(el);
      }
    }
  }

  const docListeners = new Map();
  const winListeners = new Map();

  const titleMatch = String(htmlContent || '').match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const parsedDocTitle = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : 'Vardenk — Kişisel Finans';

  const fakeDocument = {
    nodeType: 9,
    title: parsedDocTitle,
    hidden: false,
    visibilityState: 'visible',
    documentElement: null,
    head: null,
    body: null,
    activeElement: null,
    createElement(tag) {
      return new FakeElement(tag, fakeDocument);
    },
    createTextNode(t) {
      return String(t || '');
    },
    getElementById(id) {
      return fakeDocument.documentElement.getElementById(id);
    },
    querySelector(sel) {
      return fakeDocument.documentElement.querySelector(sel);
    },
    querySelectorAll(sel) {
      return fakeDocument.documentElement.querySelectorAll(sel);
    },
    addEventListener(type, fn, opts) {
      if (typeof fn !== 'function') return;
      const sig = opts && typeof opts === 'object' ? opts.signal : null;
      if (sig && sig.aborted) return;
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
      if (sig && typeof sig.addEventListener === 'function') {
        sig.addEventListener('abort', () => fakeDocument.removeEventListener(type, fn), { once: true });
      }
    },
    removeEventListener(type, fn) {
      const arr = docListeners.get(type);
      if (arr) docListeners.set(type, arr.filter(f => f !== fn));
    },
    dispatchEvent(ev) {
      dispatchedEvents.push({ target: 'document', type: ev.type, detail: ev.detail });
      const arr = docListeners.get(ev.type) || [];
      for (const fn of [...arr]) fn(ev);
      return true;
    },
    execCommand() { return true; }
  };

  const rootDocEl = new FakeElement('html', fakeDocument);
  const headEl = new FakeElement('head', fakeDocument);
  const bodyEl = new FakeElement('body', fakeDocument);
  rootDocEl.appendChild(headEl);
  rootDocEl.appendChild(bodyEl);
  fakeDocument.documentElement = rootDocEl;
  fakeDocument.head = headEl;
  fakeDocument.body = bodyEl;
  fakeDocument.activeElement = bodyEl;

  const headMatch = htmlContent.match(/<head[^>]*>([\s\S]*?)<\/head>/i);
  const bodyMatch = htmlContent.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  if (headMatch) parseFragmentInto(headMatch[1], headEl, fakeDocument);
  if (bodyMatch) parseFragmentInto(bodyMatch[1], bodyEl, fakeDocument);

  const createStorage = (initial = {}) => {
    const store = new Map(Object.entries(initial).map(([k, v]) => [String(k), String(v)]));
    return {
      get length() { return store.size; },
      key(i) { return Array.from(store.keys())[i] ?? null; },
      getItem(k) { return store.has(String(k)) ? store.get(String(k)) : null; },
      setItem(k, v) { store.set(String(k), String(v)); },
      removeItem(k) { store.delete(String(k)); },
      clear() { store.clear(); },
      _dump() { return Object.fromEntries(store.entries()); }
    };
  };

  const localStorage = createStorage(opts.initialLocalStorage);
  const sessionStorage = createStorage(opts.initialSessionStorage);

  class FakeEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.bubbles = Boolean(init.bubbles);
      this.cancelable = Boolean(init.cancelable);
      this.detail = init.detail;
    }
  }
  class FakeCustomEvent extends FakeEvent {
    constructor(type, init = {}) {
      super(type, init);
      this.detail = init.detail;
    }
  }

  function ChartMock(ctx, cfg) {
    this.ctx = ctx;
    this.config = cfg;
    this.data = cfg?.data || {};
  }
  ChartMock.prototype.destroy = function () {};
  ChartMock.prototype.update = function () {};
  ChartMock.defaults = {
    animation: false,
    devicePixelRatio: 1,
    plugins: { tooltip: {} }
  };

  const navigatorObj = {
    onLine: opts.onLine !== undefined ? opts.onLine : true,
    userAgent: 'Mozilla/5.0 (Linux; Android 15) ButceProQA',
    clipboard: {
      _lastText: '',
      async writeText(txt) { navigatorObj.clipboard._lastText = String(txt || ''); }
    }
  };

  const windowObj = {
    innerWidth: opts.innerWidth || 1280,
    innerHeight: opts.innerHeight || 800,
    devicePixelRatio: 1,
    scrollY: 0,
    scrollTo(x, y) {
      if (typeof x === 'object' && x) windowObj.scrollY = Number(x.top || 0);
      else windowObj.scrollY = Number(y || 0);
    },
    location: {
      protocol: 'https:',
      origin: 'https://localhost',
      pathname: '/index.html',
      search: '',
      href: 'https://localhost/index.html'
    },
    history: {
      replaceState() {},
      pushState() {}
    },
    document: fakeDocument,
    navigator: navigatorObj,
    localStorage,
    sessionStorage,
    Chart: ChartMock,
    Capacitor: opts.capacitor || undefined,
    ButceProDesktop: opts.desktop || undefined,
    Event: FakeEvent,
    CustomEvent: FakeCustomEvent,
    addEventListener(type, fn, opts) {
      if (typeof fn !== 'function') return;
      const sig = opts && typeof opts === 'object' ? opts.signal : null;
      if (sig && sig.aborted) return;
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
      if (sig && typeof sig.addEventListener === 'function') {
        sig.addEventListener('abort', () => windowObj.removeEventListener(type, fn), { once: true });
      }
    },
    removeEventListener(type, fn) {
      const arr = winListeners.get(type);
      if (arr) winListeners.set(type, arr.filter(f => f !== fn));
    },
    dispatchEvent(ev) {
      dispatchedEvents.push({ target: 'window', type: ev.type, detail: ev.detail });
      const arr = winListeners.get(ev.type) || [];
      for (const fn of [...arr]) fn(ev);
      return true;
    },
    print() {},
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    getComputedStyle: () => ({ getPropertyValue: () => '' })
  };
  windowObj.window = windowObj;
  windowObj.self = windowObj;
  windowObj.globalThis = windowObj;

  const sandbox = {
    ...windowObj,
    console,
    Math,
    Date,
    JSON,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Map,
    Set,
    RegExp,
    Error,
    Promise,
    Uint8Array,
    Uint8ClampedArray,
    Int32Array,
    Uint16Array,
    URL,
    URLSearchParams,
    Blob: class FakeBlob { constructor(parts, opt) { this.parts = parts; this.type = opt?.type || ''; } },
    FileReader: class FakeFileReader { readAsDataURL() {} readAsText() {} },
    Image: class FakeImage {},
    btoa: (str) => Buffer.from(String(str), 'binary').toString('base64'),
    atob: (b64) => Buffer.from(String(b64), 'base64').toString('binary'),
    encodeURIComponent,
    decodeURIComponent,
    escape,
    unescape,
    fetch: opts.fetch || (async () => ({ ok: false, status: 503, headers: new Map(), json: async () => ({}), text: async () => '' })),
    setTimeout: (fn, ms, ...args) => {
      const h = setTimeout(() => {
        timers.delete(h);
        fn(...args);
      }, ms);
      timers.add(h);
      return h;
    },
    clearTimeout: (h) => {
      timers.delete(h);
      clearTimeout(h);
    },
    setInterval: (fn, ms, ...args) => {
      const h = setInterval(fn, ms, ...args);
      intervals.add(h);
      return h;
    },
    clearInterval: (h) => {
      intervals.delete(h);
      clearInterval(h);
    },
    requestAnimationFrame: (fn) => {
      const h = setTimeout(() => {
        timers.delete(h);
        fn(Date.now());
      }, 0);
      timers.add(h);
      return h;
    },
    cancelAnimationFrame: (h) => {
      timers.delete(h);
      clearTimeout(h);
    },
    performance: { now: () => Date.now() },
    crypto: globalThis.crypto,
    DecompressionStream: globalThis.DecompressionStream,
    CompressionStream: globalThis.CompressionStream,
    TextEncoder: globalThis.TextEncoder,
    TextDecoder: globalThis.TextDecoder,
    AbortController: globalThis.AbortController,
    structuredClone: globalThis.structuredClone,
    tailwind: { config: {} }
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;

  const context = vm.createContext(sandbox);
  const inlineScripts = extractInlineScripts(htmlContent);
  for (let i = 0; i < inlineScripts.length; i++) {
    vm.runInContext(inlineScripts[i].code, context, { filename: `kisisel_muhasebe.html#script-${i}` });
  }

  return {
    window: sandbox,
    document: fakeDocument,
    navigator: navigatorObj,
    localStorage,
    sessionStorage,
    dispatchedEvents,
    cleanup() {
      for (const h of timers) clearTimeout(h);
      for (const h of intervals) clearInterval(h);
      timers.clear();
      intervals.clear();
    }
  };
}

function createMockGistFetch() {
  const state = {
    gists: new Map(),
    calls: []
  };

  function seedGist(gistId, filesObj, etag = '"etag-1"') {
    const files = {};
    for (const [fn, content] of Object.entries(filesObj || {})) {
      files[fn] = { filename: fn, content: String(content), truncated: false };
    }
    state.gists.set(gistId, { id: gistId, etag, version: 1, files });
  }

  function makeHeaders(entries) {
    const lower = new Map(Object.entries(entries).map(([k, v]) => [k.toLowerCase(), v]));
    return {
      get(name) { return lower.get(String(name).toLowerCase()) ?? null; }
    };
  }

  async function mockFetch(url, init = {}) {
    const urlStr = String(url);
    const method = (init.method || 'GET').toUpperCase();
    state.calls.push({ url: urlStr, method, headers: init.headers || {}, body: init.body || null });

    if (urlStr.startsWith('https://api.github.com/gists')) {
      const reqHeaders = {};
      for (const [k, v] of Object.entries(init.headers || {})) {
        reqHeaders[k.toLowerCase()] = v;
      }

      if (urlStr === 'https://api.github.com/gists' && method === 'POST') {
        const body = JSON.parse(init.body || '{}');
        const id = 'gist_mock_' + (state.gists.size + 1);
        const files = {};
        for (const [fn, obj] of Object.entries(body.files || {})) {
          if (obj && obj.content !== undefined) {
            files[fn] = { filename: fn, content: String(obj.content), truncated: false };
          }
        }
        const etag = `"etag-${id}-1"`;
        state.gists.set(id, { id, etag, version: 1, files });
        return {
          ok: true,
          status: 201,
          headers: makeHeaders({ ETag: etag }),
          json: async () => ({ id, files }),
          text: async () => JSON.stringify({ id, files })
        };
      }

      const idMatch = urlStr.match(/^https:\/\/api\.github\.com\/gists\/([^/?#]+)/);
      if (idMatch) {
        const id = decodeURIComponent(idMatch[1]);
        const gist = state.gists.get(id);
        if (!gist) {
          return {
            ok: false,
            status: 404,
            headers: makeHeaders({}),
            json: async () => ({ message: 'Not Found' }),
            text: async () => '{"message":"Not Found"}'
          };
        }

        if (method === 'GET') {
          if (reqHeaders['if-none-match'] && reqHeaders['if-none-match'] === gist.etag) {
            return {
              ok: false,
              status: 304,
              headers: makeHeaders({ ETag: gist.etag }),
              json: async () => ({}),
              text: async () => ''
            };
          }
          const cloneFiles = {};
          for (const [fn, f] of Object.entries(gist.files)) {
            cloneFiles[fn] = { ...f };
          }
          return {
            ok: true,
            status: 200,
            headers: makeHeaders({ ETag: gist.etag }),
            json: async () => ({ id: gist.id, files: cloneFiles }),
            text: async () => JSON.stringify({ id: gist.id, files: cloneFiles })
          };
        }

        if (method === 'PATCH') {
          const body = JSON.parse(init.body || '{}');
          for (const [fn, val] of Object.entries(body.files || {})) {
            if (val === null) {
              delete gist.files[fn];
            } else if (val && val.content !== undefined) {
              gist.files[fn] = { filename: fn, content: String(val.content), truncated: false };
            }
          }
          gist.version += 1;
          gist.etag = `"etag-${gist.id}-${gist.version}"`;
          const cloneFiles = {};
          for (const [fn, f] of Object.entries(gist.files)) {
            cloneFiles[fn] = { ...f };
          }
          return {
            ok: true,
            status: 200,
            headers: makeHeaders({ ETag: gist.etag }),
            json: async () => ({ id: gist.id, files: cloneFiles }),
            text: async () => JSON.stringify({ id: gist.id, files: cloneFiles })
          };
        }
      }
    }

    // Market rates / offline external endpoints
    return {
      ok: true,
      status: 200,
      headers: makeHeaders({}),
      json: async () => ({}),
      text: async () => '{}'
    };
  }

  return { mockFetch, seedGist, state };
}

async function main() {
  console.log('=== Vardenk QA Verification Suite ===\n');
  assert.ok(fs.existsSync(HTML_PATH), 'kisisel_muhasebe.html must exist');
  const html = fs.readFileSync(HTML_PATH, 'utf8');

  // 1. Inline <script> syntax verification
  await record('Syntax check (node --check) on kisisel_muhasebe.html inline scripts', () => {
    const scripts = extractInlineScripts(html);
    assert.ok(scripts.length >= 2, `Expected >=2 inline scripts, found ${scripts.length}`);
    for (let i = 0; i < scripts.length; i++) {
      runNodeCheck(scripts[i].code, `kisisel_muhasebe.html#script-${i}`);
    }
    return `${scripts.length} inline scripts valid`;
  });

  if (fs.existsSync(WWW_INDEX_PATH)) {
    await record('Syntax check (node --check) on www/index.html inline scripts', () => {
      const wwwHtml = fs.readFileSync(WWW_INDEX_PATH, 'utf8');
      const scripts = extractInlineScripts(wwwHtml);
      assert.ok(scripts.length >= 2, `Expected >=2 inline scripts in www/index.html`);
      for (let i = 0; i < scripts.length; i++) {
        runNodeCheck(scripts[i].code, `www/index.html#script-${i}`);
      }
      return `${scripts.length} inline scripts valid`;
    });
  }

  for (const jsName of ['native-runtime.js', 'sw.js']) {
    const p = path.join(WEB_MOBILE_DIR, jsName);
    if (fs.existsSync(p)) {
      await record(`Syntax check (node --check) on web-mobile/${jsName}`, () => {
        runNodeCheck(fs.readFileSync(p, 'utf8'), `web-mobile/${jsName}`);
        return 'OK';
      });
    }
  }

  // 2. Protection Audit
  await record('Protection audit (12 nav tabs, 8 Excel sheets, core engines & constants)', () => {
    const expectedViews = [
      'dashboard', 'transactions', 'calendar', 'installments', 'investments',
      'sheets', 'merchants', 'planning', 'categories', 'wishlist', 'advisor', 'settings'
    ];
    const foundViews = [...new Set([...html.matchAll(/<button\b[^>]*data-view="([^"]+)"/g)].map(m => m[1]))];
    assert.equal(foundViews.length, 12, `Expected 12 nav tabs, got ${foundViews.length}: ${foundViews.join(', ')}`);
    for (const v of expectedViews) {
      assert.ok(foundViews.includes(v), `Missing nav tab: ${v}`);
    }

    assert.ok(html.includes('function buildAllExcelSheetsData()'), 'Missing buildAllExcelSheetsData()');
    const sheetsReturn = html.match(/return\s*\[\s*summarySheet\s*,\s*txSheet\s*,\s*catSheet\s*,\s*debtSheet\s*,\s*assetSheet\s*,\s*billSheet\s*,\s*goalWishSheet\s*,\s*liveMarketSheet\s*\]/);
    assert.ok(sheetsReturn, 'Expected 8 Excel sheets return array in buildAllExcelSheetsData()');

    for (const marker of ['startLiveRatesLoop', 'q15Input', 'focusMode', 'BP_SVG_ICONS']) {
      assert.ok(html.includes(marker), `Missing protected feature marker: ${marker}`);
    }

    const bankBlock = html.match(/const TR_BANKS = \[([\s\S]*?)\n\s{6}\];/);
    assert.ok(bankBlock, 'Missing TR_BANKS catalog');
    const bankCount = [...bankBlock[1].matchAll(/\{\s*id:\s*'[^']+'/g)].length;
    assert.ok(bankCount >= 36, `Expected >=36 Turkish banks, found ${bankCount}`);

    const merchBlock = html.match(/const MERCHANTS = \{([\s\S]*?)\n\s{6}\};/);
    assert.ok(merchBlock, 'Missing MERCHANTS catalog');
    const merchCount = [...merchBlock[1].matchAll(/^\s{8}[a-z0-9_]+:\s*\{/gm)].length;
    assert.ok(merchCount >= 62, `Expected >=62 merchants, found ${merchCount}`);

    assert.ok(html.includes("STORAGE_KEY = 'butcepro_state_v4'"), "Missing STORAGE_KEY = 'butcepro_state_v4'");
    assert.ok(html.includes('BP-SYNC:'), 'Missing BP-SYNC: pairing format');

    return `12 tabs, 8 Excel sheets, ${bankCount} banks, ${merchCount} merchants verified`;
  });

  await record('Zero alert/confirm/prompt calls & zero raw Unicode emojis in newly added UI code', () => {
    const scripts = extractInlineScripts(html);
    for (const s of scripts) {
      const badCalls = [...s.code.matchAll(/(?<![a-zA-Z0-9_$.])(?:alert|confirm|prompt)\s*\(/g)];
      assert.equal(badCalls.length, 0, `Disallowed alert/confirm/prompt call found in kisisel_muhasebe.html`);
    }

    // Remove legacy emoji mapping table before emoji scan on kisisel_muhasebe.html
    const htmlWithoutLegacyEmojiMap = html.replace(
      /const LEGACY_EMOJI_TO_ICON\s*=\s*\{[\s\S]*?\};/,
      'const LEGACY_EMOJI_TO_ICON = {};'
    );
    const htmlEmojiHits = findDisallowedEmojis(htmlWithoutLegacyEmojiMap);
    assert.equal(
      htmlEmojiHits.length,
      0,
      `Disallowed raw Unicode emojis found in kisisel_muhasebe.html: ${htmlEmojiHits.map(h => h.char).join(' ')}`
    );

    if (fs.existsSync(WEB_MOBILE_DIR)) {
      for (const f of collectFilesRecursive(WEB_MOBILE_DIR, ['.js', '.css', '.json', '.html'])) {
        const content = fs.readFileSync(f, 'utf8');
        if (f.endsWith('.js')) {
          const badCalls = [...content.matchAll(/(?<![a-zA-Z0-9_$.])(?:alert|confirm|prompt)\s*\(/g)];
          assert.equal(badCalls.length, 0, `Disallowed alert/confirm/prompt call in ${path.relative(ROOT_DIR, f)}`);
        }
        const hits = findDisallowedEmojis(content);
        assert.equal(hits.length, 0, `Disallowed emoji in ${path.relative(ROOT_DIR, f)}: ${hits.map(h => h.char).join(' ')}`);
      }
    }

    if (fs.existsSync(ANDROID_SRC_DIR)) {
      for (const f of collectFilesRecursive(ANDROID_SRC_DIR, ['.kt', '.java', '.xml'])) {
        const content = fs.readFileSync(f, 'utf8');
        const hits = findDisallowedEmojis(content);
        assert.equal(hits.length, 0, `Disallowed emoji in ${path.relative(ROOT_DIR, f)}: ${hits.map(h => h.char).join(' ')}`);
      }
    }

    return 'Zero alert/confirm/prompt and zero disallowed emojis';
  });

  await record('Offline vendor/* assets & zero remote http script/link in www/index.html', () => {
    const requiredVendor = [
      'app-tailwind.css',
      'chart.umd.min.js',
      'qrcode.js',
      'jsQR.js',
      'fonts.css'
    ];
    for (const vf of requiredVendor) {
      const p = path.join(VENDOR_DIR, vf);
      assert.ok(fs.existsSync(p), `Missing vendor file: vendor/${vf}`);
      const size = fs.statSync(p).size;
      assert.ok(size > 100, `Vendor file is empty/too small: vendor/${vf}`);
      if (vf === 'app-tailwind.css') {
        assert.ok(size > 15 * 1024, `vendor/app-tailwind.css expected >15KB, got ${size}`);
      }
    }

    if (fs.existsSync(WWW_INDEX_PATH)) {
      const wwwHtml = fs.readFileSync(WWW_INDEX_PATH, 'utf8');
      const remoteScripts = [...wwwHtml.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']https?:\/\//gi)];
      const remoteLinks = [...wwwHtml.matchAll(/<link\b[^>]*\bhref\s*=\s*["']https?:\/\//gi)];
      assert.equal(remoteScripts.length, 0, 'www/index.html still contains remote http(s) <script src>');
      assert.equal(remoteLinks.length, 0, 'www/index.html still contains remote http(s) <link href>');
      assert.ok(!fs.existsSync(path.join(VENDOR_DIR, 'tailwindcss-3.4.17.js')), 'Dead vendor/tailwindcss-3.4.17.js must be removed from vendor/');
      assert.ok(!wwwHtml.includes('tailwindcss-3.4.17.js'), 'www/index.html must NOT load runtime Tailwind JIT JS');
      assert.ok(!fs.existsSync(path.join(WWW_DIR, 'vendor', 'tailwindcss-3.4.17.js')), 'www/vendor must NOT copy 407KB tailwindcss-3.4.17.js');

      for (const vf of requiredVendor) {
        const wwwVendorPath = path.join(WWW_DIR, 'vendor', vf);
        assert.ok(fs.existsSync(wwwVendorPath), `Missing built file: www/vendor/${vf}`);
        assert.ok(wwwHtml.includes(`./vendor/${vf}`), `www/index.html does not reference ./vendor/${vf}`);
      }
      for (const mobileAsset of ['mobile-safe-area.css', 'manifest.json', 'native-runtime.js']) {
        assert.ok(fs.existsSync(path.join(WWW_DIR, mobileAsset)), `Missing built file: www/${mobileAsset}`);
      }
      return 'All 5 vendor/* files (static app-tailwind.css, 0 runtime Tailwind JIT) + zero remote http script/link in www/index.html verified';
    }
    return 'All 5 vendor/* files verified (www/index.html not built yet)';
  });

  // 3. End-to-End Node VM Runtime Harness (VM 1: Bridge, Notifications, QR, Themes)
  let baseSnapshotState = null;

  await record('E2E VM: Bridge v2.0, bank notification ingestion, dedup, Quick15, Biometric, BackButton, Themes', async () => {
    const gistMock = createMockGistFetch();
    const env = createFakeBrowser(html, {
      fetch: gistMock.mockFetch,
      onLine: true,
      innerWidth: 390,
      innerHeight: 844
    });

    try {
      const bridge = env.window.ButceProNativeBridge;
      assert.ok(bridge, 'window.ButceProNativeBridge must be defined');
      assert.equal(bridge.version, '2.0', `Expected ButceProNativeBridge.version === '2.0', got ${bridge.version}`);

      // Save pristine state snapshot before mutations for Sync E2E test
      const initialSaved = env.localStorage.getItem('butcepro_state_v4');
      baseSnapshotState = initialSaved ? JSON.parse(initialSaved) : null;
      if (!baseSnapshotState) {
        // Trigger a clean state write if initial boot didn't save yet
        const testRes = bridge.getQuickSummary();
        assert.ok(testRes && typeof testRes.netWorth === 'number');
      }

      // Check ready event dispatched
      assert.ok(
        env.dispatchedEvents.some(e => e.type === 'butcepro:ready'),
        'Expected butcepro:ready event on init'
      );

      // Test 1: Garanti BBVA Migros expense
      const ep1 = 1763850120000;
      const gMsg = 'Garanti BBVA | Bonus kartınızla MİGROS TİCARET iş yerinde 845,50 TL harcama yapıldı.';
      const r1 = bridge.receiveNotification(gMsg, ep1);
      assert.equal(r1.ok, true, 'Garanti Migros notification failed');
      assert.equal(r1.amount, 845.5, `Expected 845.5, got ${r1.amount}`);
      assert.equal(r1.type, 'expense', `Expected expense, got ${r1.type}`);

      const persisted1 = JSON.parse(env.localStorage.getItem('butcepro_state_v4'));
      assert.ok(persisted1 && Array.isArray(persisted1.transactions), 'butcepro_state_v4 not persisted');
      assert.ok(persisted1.transactions.some(t => t.id === r1.id && t.amount === 845.5), 'Persisted state missing Migros tx');
      baseSnapshotState = baseSnapshotState || JSON.parse(JSON.stringify(persisted1));

      // Check zero emojis in toast notification
      const toastContainer = env.document.getElementById('toastContainer');
      const toastText = toastContainer ? toastContainer.textContent : '';
      assert.equal(findDisallowedEmojis(toastText).length, 0, `Toast contained emoji: ${toastText}`);

      // Test 2: Dedup on repeat within 60s window / same hash
      const rDup = bridge.receiveNotification(gMsg, ep1 + 5000);
      assert.equal(rDup.ok, true);
      assert.equal(rDup.duplicate, true, 'Expected duplicate:true on repeated identical bank notification');
      const persistedAfterDup = JSON.parse(env.localStorage.getItem('butcepro_state_v4'));
      const migrosMatches = persistedAfterDup.transactions.filter(t => t.amount === 845.5 && t.source === 'android-notification');
      assert.equal(migrosMatches.length, 1, 'Duplicate notification created extra transaction');

      // Test 3: İşCep expense
      const rIscep = bridge.receiveNotification(
        'İşCep | Maximum kartınızla OPET İSTASYONU işyerinde 1.450,00 TL harcama gerçekleştirilmiştir.',
        ep1 + 120000
      );
      assert.equal(rIscep.ok, true, 'İşCep notification failed');
      assert.equal(rIscep.amount, 1450, `Expected 1450, got ${rIscep.amount}`);
      assert.equal(rIscep.type, 'expense');

      // Test 4: Enpara income + real-world TR FAST/EFT & taksit edge cases
      const rEnpara = bridge.receiveNotification(
        'Enpara.com | Hesabınıza 65.000,00 TL maaş ödemesi / FAST transferi yatırıldı.',
        ep1 + 240000
      );
      assert.equal(rEnpara.ok, true, 'Enpara income notification failed');
      assert.equal(rEnpara.amount, 65000, `Expected 65000, got ${rEnpara.amount}`);
      assert.equal(rEnpara.type, 'income');

      const rFastGeldi = bridge.receiveNotification(
        'FAST ile hesabınıza 2.500,00 TL geldi',
        ep1 + 360000
      );
      assert.equal(rFastGeldi.ok, true, 'FAST geldi notification failed');
      assert.equal(rFastGeldi.amount, 2500, `Expected 2500, got ${rFastGeldi.amount}`);
      assert.equal(rFastGeldi.type, 'income', `Expected income for FAST geldi, got ${rFastGeldi.type}`);

      const rGecti = bridge.receiveNotification(
        'Hesabınıza 1.250,00 TL geçti',
        ep1 + 480000
      );
      assert.equal(rGecti.ok, true, 'Hesabiniza gecti notification failed');
      assert.equal(rGecti.amount, 1250, `Expected 1250, got ${rGecti.amount}`);
      assert.equal(rGecti.type, 'income', `Expected income for hesabınıza geçti, got ${rGecti.type}`);

      const rTaksit = bridge.receiveNotification(
        '3 taksit 4.500,00 TL harcama',
        ep1 + 600000
      );
      assert.equal(rTaksit.ok, true, 'Taksit expense notification failed');
      assert.equal(rTaksit.amount, 4500, `Expected 4500, got ${rTaksit.amount}`);
      assert.equal(rTaksit.type, 'expense', `Expected expense for taksit harcama, got ${rTaksit.type}`);

      // Test 5: getQuickSummary()
      const summary = bridge.getQuickSummary();
      for (const k of ['remainingBudget', 'dailySafe', 'remainingDays', 'netWorth', 'monthlyIncome', 'monthlyExpense', 'monthlyNet', 'month', 'currency', 'updatedAt']) {
        assert.ok(summary[k] !== undefined && summary[k] !== null, `getQuickSummary missing field: ${k}`);
      }
      assert.equal(typeof summary.netWorth, 'number');
      assert.equal(typeof summary.dailySafe, 'number');

      // Test 6: unlockWithBiometric() & #pinBiometricBtn existence
      const pinBtn = env.document.getElementById('pinBiometricBtn');
      assert.ok(pinBtn, 'Missing #pinBiometricBtn inside #pinLockScreen');
      const pinScreen = env.document.getElementById('pinLockScreen');
      pinScreen.classList.remove('hidden');
      pinScreen.classList.add('flex');
      assert.equal(bridge.handleBackButton(), 'locked', 'Expected handleBackButton()==="locked" while PIN screen visible');
      assert.equal(bridge.unlockWithBiometric(), true);
      assert.ok(pinScreen.classList.contains('hidden'), 'unlockWithBiometric() must hide #pinLockScreen');
      assert.equal(env.sessionStorage.getItem('butcepro_pin_unlocked'), '1');

      // Test 7: handleBackButton() overlay, history, and dashboard exit
      const txModal = env.document.getElementById('txModal');
      txModal.classList.remove('hidden');
      txModal.classList.add('flex');
      assert.equal(bridge.handleBackButton(), true, 'handleBackButton() should close topmost modal');
      assert.ok(txModal.classList.contains('hidden'), 'handleBackButton() did not close #txModal');

      // Switch to settings, verify openQuick15() returns to dashboard & focuses #q15Input
      const settingsTab = env.document.querySelector('[data-view="settings"]');
      assert.ok(settingsTab, 'Settings tab button missing');
      settingsTab.click();
      assert.equal(bridge.openQuick15(), true);
      await new Promise(r => setTimeout(r, 90));
      assert.ok(env.document.getElementById('q15Input'), 'openQuick15() should render dashboard #q15Input');
      assert.equal(env.document.activeElement?.id, 'q15Input', 'openQuick15() should focus #q15Input');

      // Navigate settings -> backButton returns to dashboard -> backButton returns false
      settingsTab.click();
      let backGuard = 0;
      while (bridge.handleBackButton() === true && backGuard < 10) backGuard++;
      assert.ok(backGuard >= 1, 'Expected handleBackButton() to pop view history back to dashboard');
      assert.equal(bridge.handleBackButton(), false, 'Expected handleBackButton() === false on root dashboard');

      // Test 8: getThemeInfo() & theme-changed event
      const themeSwatches = env.document.querySelectorAll('#paletteSwitcher [data-set-palette]');
      assert.ok(themeSwatches.length >= 2, 'Expected palette swatches in #paletteSwitcher');
      for (const sw of themeSwatches) {
        sw.click();
        const info = bridge.getThemeInfo();
        assert.ok(info && info.palette && /^#[0-9A-Fa-f]{6}$/.test(info.statusBarColor), `Invalid getThemeInfo(): ${JSON.stringify(info)}`);
        assert.equal(info.isLight, info.palette === 'ivory');
      }
      assert.ok(
        env.dispatchedEvents.some(e => e.type === 'butcepro:theme-changed'),
        'Expected butcepro:theme-changed event on applyTheme()'
      );
      assert.ok(
        env.dispatchedEvents.some(e => e.type === 'butcepro:state-saved'),
        'Expected butcepro:state-saved event on saveState()'
      );

      return 'Garanti/İşCep/Enpara + dedup + Bridge v2.0 + themes + events verified';
    } finally {
      env.cleanup();
    }
  });

  // 4. End-to-End Node VM: Offline QR SVG Generation for BP-SYNC:...
  await record('E2E VM: Offline QR SVG generation for BP-SYNC:... (valid <svg>, zero external URLs)', async () => {
    const gistMock = createMockGistFetch();
    const token = 'ghp_offline_qr_test_token_1234567890';
    const gistId = 'gist_qr_test_abcdef123456';
    const bpSyncCode = 'BP-SYNC:' + Buffer.from(JSON.stringify({ t: token, g: gistId }), 'utf8').toString('base64');

    const env = createFakeBrowser(html, {
      fetch: gistMock.mockFetch,
      onLine: false,
      initialLocalStorage: {
        butcepro_cloud_sync_v1: JSON.stringify({ token, gistId, autoSync: true, lastSync: '' })
      }
    });

    try {
      const qrModal = env.document.getElementById('qrPairModal');
      assert.ok(qrModal, 'Missing #qrPairModal element in DOM');

      const settingsBtn = env.document.querySelector('[data-view="settings"]');
      settingsBtn.click();

      // Find QR trigger button inside Settings
      const qrTrigger =
        env.document.getElementById('openQrPairModalBtn') ||
        env.document.getElementById('openQrPairBtn') ||
        env.document.getElementById('qrPairBtn') ||
        env.document.getElementById('showQrPairBtn') ||
        env.document.querySelectorAll('#viewContainer button').find(b => /QR/i.test(b.textContent || ''));

      assert.ok(qrTrigger, 'Could not find QR Göster / Okut trigger button in Settings');
      qrTrigger.click();

      const modalHtml = qrModal.innerHTML;
      const svgEl = qrModal.querySelector('svg');
      assert.ok(svgEl, 'QR modal did not render an inline <svg> element');
      assert.ok(!/https?:\/\//i.test(svgEl.outerHTML), 'QR <svg> must not reference any external http(s) URL');

      const shapesCount = (svgEl.outerHTML.match(/<(?:rect|path)\b/gi) || []).length;
      const pathDataLen = (svgEl.outerHTML.match(/\bd=["']([^"']+)["']/gi) || [])
        .reduce((acc, s) => acc + s.length, 0);
      assert.ok(
        shapesCount >= 10 || pathDataLen >= 100,
        `Expected real QR matrix geometry in SVG, found shapes=${shapesCount}, pathDataLen=${pathDataLen}`
      );

      // Also verify applyPairCode flow decodes BP-SYNC:... cleanly
      const pairInp = env.document.getElementById('syncPairCodeInp');
      const applyBtn = env.document.getElementById('applyPairCodeBtn');
      assert.ok(pairInp && applyBtn, 'Missing #syncPairCodeInp or #applyPairCodeBtn');
      pairInp.value = bpSyncCode;
      env.navigator.onLine = true;
      gistMock.seedGist(gistId, {
        'butcepro-data.json': JSON.stringify(baseSnapshotState || { categories: [], transactions: [], _updatedAt: 1000 })
      });
      applyBtn.click();
      await new Promise(r => setTimeout(r, 80));

      const confAfter = JSON.parse(env.localStorage.getItem('butcepro_cloud_sync_v1'));
      assert.equal(confAfter.token, token, 'Pair code application did not save token');
      assert.equal(confAfter.gistId, gistId, 'Pair code application did not save gistId');

      return `SVG rendered offline (${shapesCount} vector primitives, 0 external URLs), BP-SYNC decoded`;
    } finally {
      env.cleanup();
    }
  });

  // 5. End-to-End Node VM: Concurrent PC edit + Offline Phone edit + inbox-*.txt cycle
  await record('E2E VM: Full Gist push/pull/conflict-merge + inbox-*.txt cycle with zero data loss', async () => {
    const gistMock = createMockGistFetch();
    const token = 'ghp_e2e_merge_token_001';
    const gistId = 'gist_e2e_merge_001';
    const t0 = 1763850000000;

    // Step 1: Obtain pristine state structure
    const probeEnv = createFakeBrowser(html, { fetch: gistMock.mockFetch, onLine: false });
    let baselineState;
    try {
      const r = probeEnv.window.ButceProNativeBridge.receiveNotification('Migros 100 TL harcama', t0 - 60000, 'seed_base');
      assert.equal(r.ok, true);
      baselineState = JSON.parse(probeEnv.localStorage.getItem('butcepro_state_v4'));
    } finally {
      probeEnv.cleanup();
    }

    // Ensure baseline has a deterministic shared transaction
    const sharedTx = {
      id: 'tx_shared_base',
      type: 'expense',
      title: 'Ortak Temel Kayıt',
      amount: 250,
      categoryId: baselineState.categories[0]?.id || 'exp-market',
      date: '2026-11-20',
      method: 'Kredi Kartı',
      horizon: 'short',
      _itemUpdatedAt: t0
    };
    baselineState.transactions = [sharedTx];
    baselineState._updatedAt = t0;

    // Step 2: PC (Device A) adds concurrent tx_pc_edit and pushes to Gist, plus inbox-*.txt lands on Gist
    const pcState = JSON.parse(JSON.stringify(baselineState));
    const pcTx = {
      id: 'tx_pc_concurrent',
      type: 'expense',
      title: 'PC Concurrent Market Harcaması',
      amount: 320.75,
      categoryId: sharedTx.categoryId,
      date: '2026-11-21',
      method: 'Kredi Kartı',
      horizon: 'short',
      _itemUpdatedAt: t0 + 10000
    };
    pcState.transactions.unshift(pcTx);
    pcState._updatedAt = t0 + 10000;

    const inboxFile = `inbox-${t0 + 15000}.txt`;
    gistMock.seedGist(
      gistId,
      {
        'butcepro-data.json': JSON.stringify(pcState),
        [inboxFile]: 'Yapı Kredi | World kartınızla STARBUCKS iş yerinde 185,00 TL harcama yapıldı.'
      },
      '"etag-pc-concurrent"'
    );

    // Step 3: Phone (Device B) boots OFFLINE with older baselineState (missing tx_pc_concurrent)
    const phoneEnv = createFakeBrowser(html, {
      fetch: gistMock.mockFetch,
      onLine: false,
      initialLocalStorage: {
        butcepro_state_v4: JSON.stringify(baselineState),
        butcepro_cloud_sync_v1: JSON.stringify({
          token,
          gistId,
          autoSync: true,
          pendingPush: false,
          lastSync: ''
        })
      }
    });

    try {
      // Phone records an offline transaction while disconnected
      const rOffline = phoneEnv.window.ButceProNativeBridge.receiveNotification(
        'TEB | Kartınızla BİM MARKET iş yerinde 410,25 TL harcama yapıldı.',
        t0 + 20000,
        'apk_offline_phone_bim'
      );
      assert.equal(rOffline.ok, true, 'Offline phone notification failed');
      assert.equal(rOffline.amount, 410.25);

      const confOffline = JSON.parse(phoneEnv.localStorage.getItem('butcepro_cloud_sync_v1'));
      assert.equal(confOffline.pendingPush, true, 'Expected pendingPush=true when saving offline');

      // Step 4: Phone comes back online & triggers sync
      phoneEnv.navigator.onLine = true;
      if (typeof phoneEnv.window.ButceProNativeBridge.notifySyncOnline === 'function') {
        phoneEnv.window.ButceProNativeBridge.notifySyncOnline();
      } else {
        phoneEnv.window.dispatchEvent(new phoneEnv.window.Event('online'));
      }

      // Wait until PATCH completes and inbox file is cleared
      const deadline = Date.now() + 2500;
      while (Date.now() < deadline) {
        const gistNow = gistMock.state.gists.get(gistId);
        const patchDone = gistMock.state.calls.some(c => c.method === 'PATCH');
        const inboxCleared = !gistNow.files[inboxFile];
        if (patchDone && inboxCleared) break;
        await new Promise(r => setTimeout(r, 25));
      }

      const finalLocal = JSON.parse(phoneEnv.localStorage.getItem('butcepro_state_v4'));
      const finalRemoteGist = gistMock.state.gists.get(gistId);
      assert.ok(finalRemoteGist.files['butcepro-data.json'], 'Remote butcepro-data.json missing after sync');
      const finalRemote = JSON.parse(finalRemoteGist.files['butcepro-data.json'].content);

      const checkAllFour = (txList, where) => {
        assert.ok(txList.some(t => t.id === 'tx_shared_base'), `${where} lost baseline tx`);
        assert.ok(txList.some(t => t.id === 'tx_pc_concurrent' && t.amount === 320.75), `${where} lost concurrent PC edit`);
        assert.ok(txList.some(t => Number(t.amount) === 410.25), `${where} lost offline phone edit`);
        assert.ok(txList.some(t => Number(t.amount) === 185), `${where} lost inbox-*.txt Starbucks notification`);
      };

      checkAllFour(finalLocal.transactions || [], 'Local phone state');
      checkAllFour(finalRemote.transactions || [], 'Remote Gist state');

      assert.equal(finalRemoteGist.files[inboxFile], undefined, `Inbox file ${inboxFile} was not cleared on Gist`);

      const finalSyncConf = JSON.parse(phoneEnv.localStorage.getItem('butcepro_cloud_sync_v1'));
      assert.equal(finalSyncConf.pendingPush, false, 'Expected pendingPush=false after sync completed');

      // Step 5: Verify Cross-Device Sync Test button in Settings if present
      const settingsBtn = phoneEnv.document.querySelector('[data-view="settings"]');
      settingsBtn.click();
      const syncTestBtn = phoneEnv.document.getElementById('testCrossDeviceSyncBtn');
      const syncTestBox = phoneEnv.document.getElementById('syncTestResultBox');
      assert.ok(syncTestBtn && syncTestBox, 'Missing #testCrossDeviceSyncBtn or #syncTestResultBox in Settings');
      syncTestBtn.click();
      await new Promise(r => setTimeout(r, 120));
      assert.ok((syncTestBox.textContent || '').trim().length > 10, '#syncTestResultBox should display diagnostic output');

      return `All 4 concurrent sources merged (local=${finalLocal.transactions.length}, remote=${finalRemote.transactions.length}), inbox cleared`;
    } finally {
      phoneEnv.cleanup();
    }
  });

  // 6. Hardening Regression: Fresh phone with demo state (even after theme/setting tweak + queued sync) adopts real PC Gist cleanly
  await record('E2E VM: Fresh-phone demo pairing adopts real PC Gist with zero demo tx leakage or spurious push', async () => {
    const gistMock = createMockGistFetch();
    const token = 'ghp_fresh_pair_token_001';
    const gistId = 'gist_fresh_pair_001';
    const pairCode = 'BP-SYNC:' + Buffer.from(JSON.stringify({ t: token, g: gistId }), 'utf8').toString('base64');

    const realRemoteState = {
      isSampleData: false,
      _updatedAt: 1763860000000,
      categories: [
        { id: 'exp-market', type: 'expense', name: 'Market', icon: 'cart', color: '#10B981', budget: 5000 },
        { id: 'inc-maas', type: 'income', name: 'Maaş', icon: 'briefcase', color: '#3B82F6', budget: 0 }
      ],
      transactions: [
        {
          id: 'tx_pc_real_only',
          type: 'expense',
          title: 'PC Gerçek Market Fişi',
          amount: 999,
          categoryId: 'exp-market',
          date: '2026-11-21',
          method: 'Kredi Kartı',
          horizon: 'short',
          _itemUpdatedAt: 1763860000000
        }
      ],
      cards: [],
      installments: [],
      recurringBills: [],
      goals: [],
      wallets: [],
      investments: [],
      personalDebts: [],
      subscriptions: [],
      wishlist: [],
      customMerchants: [],
      sinkingFunds: [],
      transfers: [],
      netWorthSnapshots: [],
      decisionHistory: [],
      settings: { palette: 'obsidian', currency: '₺', focusMode: false }
    };
    gistMock.seedGist(gistId, { 'butcepro-data.json': JSON.stringify(realRemoteState) }, '"etag-real-1"');

    // Fresh phone starts with NO saved state (createDefaultState() -> isSampleData: true, demo tx-1..tx-20)
    // plus an offline queued sync entry simulating demo tweaks before pairing.
    const freshPhoneEnv = createFakeBrowser(html, {
      fetch: gistMock.mockFetch,
      onLine: true,
      initialLocalStorage: {
        butcepro_sync_queue_v1: JSON.stringify({
          queue: [{ id: 'sq_demo_1', reason: 'demo-tweak', ts: Date.now() }],
          lastQueuedAt: Date.now()
        })
      }
    });

    try {
      // Tweak theme on fresh phone so state._updatedAt > 0 while state.isSampleData remains true
      const swatch = freshPhoneEnv.document.querySelector('#paletteSwitcher [data-set-palette="sapphire"]') ||
        freshPhoneEnv.document.querySelector('#paletteSwitcher [data-set-palette]');
      assert.ok(swatch, 'Missing palette swatch in #paletteSwitcher');
      swatch.click();

      const prePairState = JSON.parse(freshPhoneEnv.localStorage.getItem('butcepro_state_v4'));
      assert.equal(prePairState.isSampleData, true, 'Fresh phone pre-pair state must still be demo sample data');
      assert.ok(Number(prePairState._updatedAt || 0) > 0, 'Theme tweak should stamp state._updatedAt > 0');
      assert.ok((prePairState.transactions || []).length > 1, 'Demo state should contain sample demo transactions');

      // Navigate to Settings and pair via BP-SYNC:...
      freshPhoneEnv.document.querySelector('[data-view="settings"]').click();
      const pairInp = freshPhoneEnv.document.getElementById('syncPairCodeInp');
      const applyBtn = freshPhoneEnv.document.getElementById('applyPairCodeBtn');
      assert.ok(pairInp && applyBtn, 'Missing #syncPairCodeInp or #applyPairCodeBtn');
      pairInp.value = pairCode;
      applyBtn.click();

      const deadline = Date.now() + 1500;
      while (Date.now() < deadline) {
        const cur = JSON.parse(freshPhoneEnv.localStorage.getItem('butcepro_state_v4') || '{}');
        if (cur.isSampleData === false) break;
        await new Promise(r => setTimeout(r, 20));
      }

      const postPairState = JSON.parse(freshPhoneEnv.localStorage.getItem('butcepro_state_v4'));
      assert.equal(postPairState.isSampleData, false, 'Paired phone must adopt real remote isSampleData=false');
      assert.equal(
        (postPairState.transactions || []).length,
        1,
        `Expected only 1 real PC transaction, got ${(postPairState.transactions || []).length}`
      );
      assert.equal(postPairState.transactions[0].id, 'tx_pc_real_only', 'Unexpected transaction after demo replacement');

      const postSyncConf = JSON.parse(freshPhoneEnv.localStorage.getItem('butcepro_cloud_sync_v1'));
      assert.equal(postSyncConf.pendingPush, false, 'Expected pendingPush=false after demo replacement');
      const rawPostQueue = JSON.parse(freshPhoneEnv.localStorage.getItem('butcepro_sync_queue_v1') || '{}');
      const postQueue = Array.isArray(rawPostQueue) ? rawPostQueue : (rawPostQueue.queue || []);
      assert.equal(postQueue.length, 0, 'Expected demo offline sync queue to be cleared');

      const patchCalls = gistMock.state.calls.filter(c => c.method === 'PATCH');
      assert.equal(patchCalls.length, 0, `Expected 0 spurious PATCH requests, got ${patchCalls.length}`);

      return 'Demo tx-1..tx-20 cleanly replaced by real remote data (1 tx, 0 PATCH leaks)';
    } finally {
      freshPhoneEnv.cleanup();
    }
  });

  // 7. Hardening Regression: Service Worker (sw.js) & Native Runtime SW unregister policy
  await record('VM: web-mobile/sw.js external pass-through + Network-First shell + Cache-First vendor & native-runtime SW policy', async () => {
    const swPath = path.join(WEB_MOBILE_DIR, 'sw.js');
    const rtPath = path.join(WEB_MOBILE_DIR, 'native-runtime.js');
    assert.ok(fs.existsSync(swPath), 'Missing web-mobile/sw.js');
    assert.ok(fs.existsSync(rtPath), 'Missing web-mobile/native-runtime.js');

    const swCode = fs.readFileSync(swPath, 'utf8');
    const rtCode = fs.readFileSync(rtPath, 'utf8');

    // A) Test web-mobile/sw.js fetch handling in ServiceWorkerGlobalScope VM
    const cacheStorageMap = new Map();
    const getBucket = (name) => {
      if (!cacheStorageMap.has(name)) cacheStorageMap.set(name, new Map());
      return cacheStorageMap.get(name);
    };
    const normalizeCacheKey = (req) => {
      const u = new URL(typeof req === 'string' ? req : req.url, 'https://localhost/');
      return u.pathname;
    };
    class FakeResponse {
      constructor(body = '', init = {}) {
        this.body = body;
        this.status = init.status ?? 200;
        this.statusText = init.statusText || 'OK';
        this.ok = this.status >= 200 && this.status < 300;
        this.type = init.type || 'basic';
      }
      clone() {
        return new FakeResponse(this.body, { status: this.status, statusText: this.statusText, type: this.type });
      }
    }

    const swListeners = new Map();
    let fetchMode = 'online';
    const swFetchCalls = [];
    const swSandbox = {
      URL,
      Response: FakeResponse,
      Promise,
      Set,
      Map,
      location: { origin: 'https://localhost', href: 'https://localhost/sw.js' },
      clients: { async claim() {} },
      skipWaiting: async () => {},
      addEventListener(type, fn) {
        if (!swListeners.has(type)) swListeners.set(type, []);
        swListeners.get(type).push(fn);
      },
      caches: {
        async open(name) {
          const bucket = getBucket(name);
          return {
            async addAll(list) {
              for (const item of list) bucket.set(normalizeCacheKey(item), new FakeResponse(`cached:${item}`));
            },
            async add(item) {
              bucket.set(normalizeCacheKey(item), new FakeResponse(`cached:${item}`));
            },
            async put(req, res) {
              bucket.set(normalizeCacheKey(req), res);
            }
          };
        },
        async keys() { return Array.from(cacheStorageMap.keys()); },
        async delete(k) { return cacheStorageMap.delete(k); },
        async match(req) {
          const key = normalizeCacheKey(req);
          for (const bucket of cacheStorageMap.values()) {
            if (bucket.has(key)) return bucket.get(key);
          }
          return undefined;
        }
      },
      fetch: async (req) => {
        const u = typeof req === 'string' ? req : req.url;
        swFetchCalls.push(u);
        if (fetchMode === 'offline') throw new Error('Network offline');
        return new FakeResponse(`network:${u}`, { status: 200, type: 'basic' });
      }
    };
    swSandbox.self = swSandbox;
    vm.runInContext(swCode, vm.createContext(swSandbox), { filename: 'web-mobile/sw.js' });

    const fetchHandlers = swListeners.get('fetch') || [];
    assert.ok(fetchHandlers.length >= 1, 'sw.js must register a fetch listener');

    const dispatchSwFetch = (req) => {
      let respondPromise = null;
      const ev = {
        request: req,
        respondWith(p) { respondPromise = Promise.resolve(p); }
      };
      for (const fn of fetchHandlers) fn(ev);
      return respondPromise;
    };

    // 1. External APIs must pass through without event.respondWith()
    for (const extUrl of [
      'https://api.github.com/gists/abc123',
      'https://data-api.binance.vision/api/v3/ticker/price?symbol=BTCUSDT'
    ]) {
      const p = dispatchSwFetch({ method: 'GET', mode: 'cors', url: extUrl });
      assert.equal(p, null, `External API request must NOT call event.respondWith: ${extUrl}`);
    }

    // 2. Seed cache and test Network-First for app shell (online -> network, offline -> cached)
    const cache = await swSandbox.caches.open('butcepro-shell-v8.0.0');
    await cache.put('https://localhost/index.html', new FakeResponse('stale-shell-v1'));
    await cache.put('https://localhost/vendor/app-tailwind.css', new FakeResponse('cached-tailwind'));

    fetchMode = 'online';
    swFetchCalls.length = 0;
    const navOnlineRes = await dispatchSwFetch({
      method: 'GET',
      mode: 'navigate',
      url: 'https://localhost/index.html'
    });
    assert.ok(navOnlineRes && navOnlineRes.body === 'network:https://localhost/index.html', 'App shell must use Network-First when online');
    assert.equal(swFetchCalls.length, 1, 'Network-First app shell should attempt network fetch');

    fetchMode = 'offline';
    const navOfflineRes = await dispatchSwFetch({
      method: 'GET',
      mode: 'navigate',
      url: 'https://localhost/index.html'
    });
    assert.ok(navOfflineRes && navOfflineRes.ok, 'Offline app shell must fall back to cached response');

    // 3. Vendor asset must use Cache-First (0 network calls when cached)
    fetchMode = 'online';
    swFetchCalls.length = 0;
    const vendorRes = await dispatchSwFetch({
      method: 'GET',
      mode: 'no-cors',
      url: 'https://localhost/vendor/app-tailwind.css'
    });
    assert.ok(vendorRes && vendorRes.body === 'cached-tailwind', 'Vendor asset must return cached response');
    assert.equal(swFetchCalls.length, 0, 'Cache-First vendor asset must not hit network when cached');

    // B) Test web-mobile/native-runtime.js SW behavior (native unregister vs web register)
    const runNativeRuntime = (isNative) => {
      let registeredUrl = null;
      let unregistered = false;
      const rtSandbox = {
        Date,
        Promise,
        Boolean,
        Array,
        String,
        Number,
        setTimeout: (fn) => { return 1; },
        clearTimeout: () => {},
        requestAnimationFrame: (fn) => fn(),
        document: {
          readyState: 'complete',
          hidden: false,
          getElementById: () => null,
          querySelector: () => null,
          addEventListener: () => {}
        },
        navigator: {
          serviceWorker: {
            register: (u) => { registeredUrl = u; return Promise.resolve(); },
            getRegistrations: async () => [{ unregister: async () => { unregistered = true; return true; } }]
          }
        },
        Capacitor: isNative ? { isNativePlatform: () => true, Plugins: {} } : undefined,
        location: { protocol: 'https:' },
        addEventListener: () => {}
      };
      rtSandbox.window = rtSandbox;
      vm.runInContext(rtCode, vm.createContext(rtSandbox), { filename: 'web-mobile/native-runtime.js' });
      return new Promise(resolve => setTimeout(() => resolve({ registeredUrl, unregistered }), 20));
    };

    const nativeResult = await runNativeRuntime(true);
    assert.equal(nativeResult.registeredUrl, null, 'Native APK runtime must NOT register sw.js');
    assert.equal(nativeResult.unregistered, true, 'Native APK runtime must unregister existing SW registrations');

    const webResult = await runNativeRuntime(false);
    assert.equal(webResult.registeredUrl, './sw.js', 'Web PWA runtime must register ./sw.js');

    return 'sw.js pass-through/Network-First/Cache-First & native-runtime.js SW policy verified';
  });

  // 8. Hardening Regression: MainActivity.kt window-coordinate overlap insets + onResume() hook
  await record('Android Native: MainActivity.kt exact window-coordinate safe-area overlap & onResume() refresh', () => {
    const mainActivityPath = path.join(ANDROID_SRC_DIR, 'main', 'java', 'com', 'butcepro', 'app', 'MainActivity.kt');
    assert.ok(fs.existsSync(mainActivityPath), `Missing MainActivity.kt at ${mainActivityPath}`);
    const kt = fs.readFileSync(mainActivityPath, 'utf8');

    assert.ok(kt.includes('getLocationInWindow'), 'MainActivity.kt must use getLocationInWindow for exact inset overlap');
    for (const sym of ['alreadyTop', 'alreadyBottom', 'alreadyLeft', 'alreadyRight']) {
      assert.ok(kt.includes(sym), `MainActivity.kt missing overlap variable: ${sym}`);
    }
    assert.ok(!kt.includes('topMargin'), 'MainActivity.kt must not use fragile mlp?.topMargin subtraction');
    assert.match(kt, /override\s+fun\s+onResume\s*\(\s*\)/, 'MainActivity.kt must override onResume()');
    assert.ok(kt.includes('ButceProBridgeHolder.applyInsetsToWebView()'), 'MainActivity.kt must refresh insets in onResume()');
    assert.ok(kt.includes('ViewCompat.requestApplyInsets'), 'MainActivity.kt must request apply insets');

    return 'MainActivity.kt window-coordinate overlap & onResume() verified';
  });

  // 9. Zero-FOUC <head> theme pre-boot script check
  await record('Zero-FOUC <head> theme pre-boot script presence, syntax & VM pre-paint execution', () => {
    const headMatch = html.match(/<head[^>]*>([\s\S]*?)<\/head>/i);
    assert.ok(headMatch, 'Missing <head> section');
    const headScripts = extractInlineScripts(headMatch[1]);
    assert.ok(headScripts.length >= 2, `Expected >=2 inline scripts in <head> (theme pre-boot + tailwind.config), got ${headScripts.length}`);
    const preBoot = headScripts[0];
    assert.ok(preBoot.code.includes('butcepro_state_v4'), 'Zero-FOUC pre-boot script must read butcepro_state_v4');
    assert.ok(preBoot.code.includes('data-palette'), 'Zero-FOUC pre-boot script must set data-palette');
    runNodeCheck(preBoot.code, 'head-theme-preboot');

    // Execute pre-boot script alone against a dark palette in localStorage
    let setPal = '';
    let darkClass = false;
    let metaContent = '';
    const preBootSandbox = {
      localStorage: {
        getItem: (k) => (k === 'butcepro_state_v4' ? JSON.stringify({ settings: { palette: 'sapphire' } }) : null)
      },
      document: {
        documentElement: {
          setAttribute: (k, v) => { if (k === 'data-palette') setPal = v; },
          classList: { toggle: (cls, force) => { if (cls === 'dark') darkClass = Boolean(force); } }
        },
        querySelector: (sel) => (sel.includes('theme-color') ? { setAttribute: (_, v) => { metaContent = v; } } : null)
      }
    };
    vm.runInContext(preBoot.code, vm.createContext(preBootSandbox), { filename: 'head-preboot.js' });
    assert.equal(setPal, 'sapphire', 'Pre-boot script did not apply data-palette=sapphire');
    assert.equal(darkClass, true, 'Pre-boot script did not toggle .dark class for sapphire');
    assert.equal(metaContent, '#0A101E', 'Pre-boot script did not update meta[name="theme-color"]');

    return 'Pre-boot script valid & sets sapphire/.dark/#0A101E synchronously';
  });

  // 10. Mobile topbar parity & shared top-level #notifPopover
  await record('E2E VM: Mobile topbar (#mobileCloudSyncBtn, #mobileNotifBtn, #mobileLockBtn) & top-level #notifPopover', () => {
    const gistMock = createMockGistFetch();
    const env = createFakeBrowser(html, {
      fetch: gistMock.mockFetch,
      onLine: true,
      innerWidth: 390,
      innerHeight: 844
    });

    try {
      const mSyncBtn = env.document.getElementById('mobileCloudSyncBtn');
      const mNotifBtn = env.document.getElementById('mobileNotifBtn');
      const mLockBtn = env.document.getElementById('mobileLockBtn');
      const notifPopover = env.document.getElementById('notifPopover');

      assert.ok(mSyncBtn && mNotifBtn && mLockBtn, 'Missing mobile topbar buttons (#mobileCloudSyncBtn / #mobileNotifBtn / #mobileLockBtn)');
      assert.ok(notifPopover, 'Missing #notifPopover');

      // Ensure #notifPopover is top-level (NOT trapped inside a hidden lg:flex desktop header)
      const hiddenLgAncestor = notifPopover.closest('.lg\\:flex') || (notifPopover.parentElement && /lg:flex/.test(notifPopover.parentElement.className) ? notifPopover.parentElement : null);
      assert.equal(hiddenLgAncestor, null, '#notifPopover must NOT be nested inside a desktop-only hidden lg:flex container');
      assert.equal(notifPopover.parentElement?.tagName, 'BODY', '#notifPopover should sit directly under <body>');

      // Clicking #mobileNotifBtn must open & populate #notifPopover
      assert.ok(notifPopover.classList.contains('hidden'), '#notifPopover should start hidden');
      mNotifBtn.click();
      assert.ok(!notifPopover.classList.contains('hidden'), 'Clicking #mobileNotifBtn did not open #notifPopover');
      assert.ok((notifPopover.textContent || '').trim().length > 0, '#notifPopover was empty after clicking #mobileNotifBtn');

      return 'Mobile topbar controls present & #mobileNotifBtn opens populated top-level #notifPopover';
    } finally {
      env.cleanup();
    }
  });

  // 11. Offline logo fast-path (zero external favicon <img> when navigator.onLine === false)
  await record('E2E VM: Offline logo rendering (zero google.com/s2/favicons when offline)', () => {
    const gistMock = createMockGistFetch();
    const env = createFakeBrowser(html, {
      fetch: gistMock.mockFetch,
      onLine: false
    });

    try {
      const viewContainer = env.document.getElementById('viewContainer');
      for (const tabName of ['merchants', 'installments', 'transactions']) {
        const tabBtn = env.document.querySelector(`[data-view="${tabName}"]`);
        assert.ok(tabBtn, `Missing tab: ${tabName}`);
        tabBtn.click();
        const viewHtml = viewContainer.innerHTML || '';
        assert.ok(!/google\.com\/s2\/favicons/i.test(viewHtml), `Offline ${tabName} view emitted google.com/s2/favicons URL`);
        assert.ok(viewHtml.includes('<svg'), `Offline ${tabName} view should render inline SVG logos`);
      }
      return 'Offline merchants/installments/transactions render inline SVGs with 0 favicon URLs';
    } finally {
      env.cleanup();
    }
  });

  // 12. Memoization invalidation & performance benchmark
  await record('E2E VM: Memoization correctness on mutation & 100-call cache speed benchmark', () => {
    const gistMock = createMockGistFetch();
    const env = createFakeBrowser(html, {
      fetch: gistMock.mockFetch,
      onLine: false
    });

    try {
      const bridge = env.window.ButceProNativeBridge;
      const before = bridge.getQuickSummary();

      const tStart = performance.now();
      for (let i = 0; i < 100; i++) {
        bridge.getQuickSummary();
      }
      const elapsedMs = performance.now() - tStart;

      // Mutate state via notification -> memo cache must invalidate immediately
      const added = bridge.receiveNotification(
        'Garanti BBVA | Bonus kartınızla MİGROS iş yerinde 5.000,00 TL harcama yapıldı.',
        Date.now(),
        'memo_inval_test_1'
      );
      assert.equal(added.ok, true);
      const after = bridge.getQuickSummary();
      assert.equal(
        after.monthlyExpense,
        before.monthlyExpense + 5000,
        `Memo cache failed to invalidate after transaction add: before=${before.monthlyExpense}, after=${after.monthlyExpense}`
      );
      assert.ok(elapsedMs < 2000, `100 cached getQuickSummary() calls took too long: ${elapsedMs.toFixed(2)}ms`);

      return `100 cached calls in ${elapsedMs.toFixed(2)}ms; cache invalidated cleanly (+5000 TL)`;
    } finally {
      env.cleanup();
    }
  });

  // 13. native-runtime.js idempotent onAppReady, syncSystemBars, bp-keyboard-open & deferred QR in www/index.html
  await record('VM & Build: native-runtime.js idempotency/syncSystemBars/keyboard + deferred QR in www/index.html', async () => {
    const rtPath = path.join(WEB_MOBILE_DIR, 'native-runtime.js');
    const rtCode = fs.readFileSync(rtPath, 'utf8');

    let splashHideCount = 0;
    let bioCheckCount = 0;
    const sysBarCalls = [];
    const docListeners = new Map();
    const winListeners = new Map();
    const vvListeners = new Map();
    const htmlClasses = new Set();
    const htmlStyleProps = new Map();

    const docEl = {
      style: {
        setProperty: (k, v) => htmlStyleProps.set(String(k), String(v)),
        removeProperty: (k) => htmlStyleProps.delete(String(k)),
        getPropertyValue: (k) => htmlStyleProps.get(String(k)) || ''
      },
      classList: {
        add: (c) => htmlClasses.add(c),
        remove: (c) => htmlClasses.delete(c),
        toggle: (c, force) => (force === undefined ? (htmlClasses.has(c) ? htmlClasses.delete(c) : htmlClasses.add(c)) : (force ? htmlClasses.add(c) : htmlClasses.delete(c))),
        contains: (c) => htmlClasses.has(c)
      }
    };
    const fakeInput = { tagName: 'INPUT', type: 'text', readOnly: false, disabled: false, closest: () => null, scrollIntoView: () => {} };
    const fakeVv = {
      height: 800,
      addEventListener: (t, fn) => {
        if (!vvListeners.has(t)) vvListeners.set(t, []);
        vvListeners.get(t).push(fn);
      }
    };

    const rtSandbox = {
      Date,
      Promise,
      Boolean,
      Array,
      String,
      Number,
      setTimeout: (fn, ms) => setTimeout(fn, ms),
      clearTimeout: (h) => clearTimeout(h),
      requestAnimationFrame: (fn) => fn(),
      visualViewport: fakeVv,
      innerHeight: 800,
      document: {
        readyState: 'complete',
        hidden: false,
        documentElement: docEl,
        activeElement: null,
        getElementById: () => null,
        querySelector: () => null,
        addEventListener: (t, fn) => {
          if (!docListeners.has(t)) docListeners.set(t, []);
          docListeners.get(t).push(fn);
        }
      },
      navigator: {
        serviceWorker: {
          register: () => Promise.resolve(),
          getRegistrations: async () => []
        }
      },
      Capacitor: {
        isNativePlatform: () => true,
        Plugins: {
          SplashScreen: { hide: async () => { splashHideCount++; } },
          StatusBar: { setStyle: async () => {}, setBackgroundColor: async () => {} },
          ButceProNative: {
            checkBiometricAvailable: async () => { bioCheckCount++; return { available: false }; },
            flushQueuedNotifications: async () => ({ items: [] }),
            consumePendingLaunchAction: async () => ({ action: null }),
            updateWidgetSummary: async () => ({ updated: true }),
            syncSystemBars: async (arg) => { sysBarCalls.push(arg); return { synced: true }; }
          }
        }
      },
      ButceProNativeBridge: {
        getThemeInfo: () => ({ palette: 'obsidian', isLight: false, statusBarColor: '#0D0F16' }),
        getQuickSummary: () => ({ netWorth: 1000 }),
        receiveNotification: () => ({ ok: true })
      },
      location: { protocol: 'https:' },
      addEventListener: (t, fn) => {
        if (!winListeners.has(t)) winListeners.set(t, []);
        winListeners.get(t).push(fn);
      }
    };
    rtSandbox.window = rtSandbox;
    vm.runInContext(rtCode, vm.createContext(rtSandbox), { filename: 'native-runtime-ux.js' });

    // Fire butcepro:ready AFTER bridge-ready init already ran onAppReady()
    for (const fn of (winListeners.get('butcepro:ready') || [])) fn({});
    await new Promise(r => setTimeout(r, 30));

    assert.equal(splashHideCount, 1, `Expected idempotent onAppReady() -> SplashScreen.hide once, got ${splashHideCount}`);
    assert.equal(bioCheckCount, 1, `Expected idempotent onAppReady() -> checkBiometricAvailable once, got ${bioCheckCount}`);
    assert.ok(sysBarCalls.some(c => c.color === '#0D0F16' && c.isLight === false), 'Expected syncSystemBars({ color: "#0D0F16", isLight: false })');

    // Keyboard open/close via visualViewport resize
    rtSandbox.document.activeElement = fakeInput;
    for (const fn of (docListeners.get('focusin') || [])) fn({ target: fakeInput });
    fakeVv.height = 460;
    for (const fn of (vvListeners.get('resize') || [])) fn({});
    assert.equal(htmlClasses.has('bp-keyboard-open'), true, 'Expected bp-keyboard-open when viewport shrinks >140px on input focus');
    assert.equal(htmlStyleProps.get('--bp-vv-height'), '460px', 'Expected --bp-vv-height=460px while keyboard open');

    rtSandbox.document.activeElement = null;
    fakeVv.height = 800;
    for (const fn of (docListeners.get('focusout') || [])) fn({ target: fakeInput });
    await new Promise(r => setTimeout(r, 85));
    assert.equal(htmlClasses.has('bp-keyboard-open'), false, 'Expected bp-keyboard-open cleared after focusout/restore');
    assert.equal(htmlStyleProps.has('--bp-vv-height'), false, 'Expected --bp-vv-height cleared after keyboard closes');

    if (fs.existsSync(WWW_INDEX_PATH)) {
      const wwwHtml = fs.readFileSync(WWW_INDEX_PATH, 'utf8');
      assert.match(wwwHtml, /<script\b[^>]*src=["']\.\/vendor\/qrcode\.js["'][^>]*\bdefer\b/i, 'www/index.html must load ./vendor/qrcode.js with defer');
      assert.match(wwwHtml, /<script\b[^>]*src=["']\.\/vendor\/jsQR\.js["'][^>]*\bdefer\b/i, 'www/index.html must load ./vendor/jsQR.js with defer');
    }

    return 'onAppReady idempotent, syncSystemBars wired, bp-keyboard-open toggled, deferred QR scripts verified';
  });

  // 14. Android R8 minification, WebView force-dark prevention, syncSystemBars & Play Store compliance
  await record('Android Native: R8 minify/shrink, version 8.0.0 (code 27), Play Store compliance & listener filters', () => {
    const mainActivityPath = path.join(ANDROID_SRC_DIR, 'main', 'java', 'com', 'butcepro', 'app', 'MainActivity.kt');
    const pluginPath = path.join(ANDROID_SRC_DIR, 'main', 'java', 'com', 'butcepro', 'app', 'ButceProNativePlugin.kt');
    const listenerPath = path.join(ANDROID_SRC_DIR, 'full', 'java', 'com', 'butcepro', 'app', 'ButceProNotificationListener.kt');
    const manifestPath = path.join(ANDROID_SRC_DIR, 'main', 'AndroidManifest.xml');
    const netSecPath = path.join(ANDROID_SRC_DIR, 'main', 'res', 'xml', 'network_security_config.xml');
    const dataExtPath = path.join(ANDROID_SRC_DIR, 'main', 'res', 'xml', 'data_extraction_rules.xml');
    const backupRulesPath = path.join(ANDROID_SRC_DIR, 'main', 'res', 'xml', 'backup_rules.xml');
    const appGradlePath = path.join(ROOT_DIR, 'android', 'app', 'build.gradle');
    const proguardPath = path.join(ROOT_DIR, 'android', 'app', 'proguard-rules.pro');
    const keepXmlPath = path.join(ANDROID_SRC_DIR, 'main', 'res', 'raw', 'keep.xml');

    const mainKt = fs.readFileSync(mainActivityPath, 'utf8');
    const pluginKt = fs.readFileSync(pluginPath, 'utf8');
    const listenerKt = fs.readFileSync(listenerPath, 'utf8');
    const manifest = fs.readFileSync(manifestPath, 'utf8');
    const netSec = fs.readFileSync(netSecPath, 'utf8');
    const dataExt = fs.readFileSync(dataExtPath, 'utf8');
    const backupRules = fs.readFileSync(backupRulesPath, 'utf8');
    const appGradle = fs.readFileSync(appGradlePath, 'utf8');
    const proguard = fs.readFileSync(proguardPath, 'utf8');

    assert.ok(mainKt.includes('isForceDarkAllowed = false'), 'MainActivity.kt must disable WebView force dark');
    assert.ok(mainKt.includes('OVER_SCROLL_NEVER'), 'MainActivity.kt must set OVER_SCROLL_NEVER');
    assert.match(pluginKt, /@PluginMethod[\s\S]{0,60}fun\s+syncSystemBars\s*\(/, 'ButceProNativePlugin.kt must expose @PluginMethod syncSystemBars');
    assert.match(pluginKt, /@PluginMethod[\s\S]{0,60}fun\s+openExternalUrl\s*\(/, 'ButceProNativePlugin.kt must expose @PluginMethod openExternalUrl');
    assert.match(pluginKt, /@PluginMethod[\s\S]{0,60}fun\s+getAppInfo\s*\(/, 'ButceProNativePlugin.kt must expose @PluginMethod getAppInfo');
    assert.ok(!pluginKt.includes('ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS'), 'ButceProNativePlugin.kt must not use ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS');
    assert.ok(listenerKt.includes('FLAG_GROUP_SUMMARY'), 'full ButceProNotificationListener.kt must filter FLAG_GROUP_SUMMARY');
    assert.ok(listenerKt.includes('FLAG_ONGOING_EVENT'), 'full ButceProNotificationListener.kt must filter FLAG_ONGOING_EVENT');

    assert.ok(!manifest.includes('REQUEST_IGNORE_BATTERY_OPTIMIZATIONS'), 'AndroidManifest.xml must NOT declare REQUEST_IGNORE_BATTERY_OPTIMIZATIONS');
    assert.ok(!manifest.includes('POST_NOTIFICATIONS'), 'AndroidManifest.xml must NOT declare unused POST_NOTIFICATIONS');
    assert.match(manifest, /android:allowBackup=["']false["']/, 'AndroidManifest.xml must set android:allowBackup="false"');
    assert.match(manifest, /android:usesCleartextTraffic=["']false["']/, 'AndroidManifest.xml must set android:usesCleartextTraffic="false"');
    assert.match(manifest, /android:networkSecurityConfig=["']@xml\/network_security_config["']/, 'AndroidManifest.xml must set networkSecurityConfig');
    assert.match(manifest, /android:dataExtractionRules=["']@xml\/data_extraction_rules["']/, 'AndroidManifest.xml must set dataExtractionRules');
    assert.match(manifest, /android:fullBackupContent=["']@xml\/backup_rules["']/, 'AndroidManifest.xml must set fullBackupContent');
    assert.match(netSec, /cleartextTrafficPermitted=["']false["']/, 'network_security_config.xml must set cleartextTrafficPermitted="false"');
    assert.ok(dataExt.includes('sharedpref') && dataExt.includes('database'), 'data_extraction_rules.xml must exclude sharedpref/database');
    assert.ok(backupRules.includes('sharedpref') && backupRules.includes('database'), 'backup_rules.xml must exclude sharedpref/database');

    assert.match(appGradle, /versionCode\s+27\b/, 'android/app/build.gradle must set versionCode 27');
    assert.match(appGradle, /versionName\s+["']8\.0\.0["']/, 'android/app/build.gradle must set versionName "8.0.0"');
    assert.match(appGradle, /minifyEnabled\s+true/, 'android/app/build.gradle must enable R8 minifyEnabled true for release');
    assert.match(appGradle, /shrinkResources\s+true/, 'android/app/build.gradle must enable shrinkResources true for release');
    assert.ok(proguard.includes('-keep class com.butcepro.app.**'), 'proguard-rules.pro must keep com.butcepro.app.**');
    assert.ok(proguard.includes('NotificationFeatureBridge'), 'proguard-rules.pro must keep NotificationFeatureBridge');
    assert.ok(fs.existsSync(keepXmlPath), 'Missing res/raw/keep.xml for shrinkResources');

    return 'Play Store compliance (no battery/POST_NOTIFICATIONS, allowBackup=false, cleartext=false, FLAG_GROUP_SUMMARY), R8, v8.0.0 (code 27) verified';
  });

  // 15. Crash recovery, corrupt storage protection & in-app #privacyPolicyModal
  await record('E2E VM: Corrupt storage backup recovery, crash handlers & #privacyPolicyModal', () => {
    const gistMock = createMockGistFetch();
    const corruptRaw = '{bad_json_from_storage_!!';
    const env = createFakeBrowser(html, {
      fetch: gistMock.mockFetch,
      onLine: false,
      initialLocalStorage: {
        butcepro_state_v4: corruptRaw
      }
    });

    try {
      // Corrupt JSON must be backed up cleanly and never crash boot
      assert.equal(
        env.localStorage.getItem('butcepro_corrupt_backup_v1'),
        corruptRaw,
        'Corrupt butcepro_state_v4 must be preserved verbatim in butcepro_corrupt_backup_v1'
      );
      const summary = env.window.ButceProNativeBridge.getQuickSummary();
      assert.ok(summary && typeof summary.netWorth === 'number', 'App should recover cleanly with valid default state');
      const toastText = env.document.getElementById('toastContainer')?.textContent || '';
      assert.ok(toastText.trim().length > 0, 'Expected recovery toast after corrupt storage fallback');

      // Verify global error handlers present in HTML
      assert.ok(html.includes('butcepro_last_error_v1'), 'Missing global crash logger key butcepro_last_error_v1');

      // Verify #privacyPolicyModal & #openPrivacyPolicyBtn & v8.0.0 in Settings
      assert.ok(html.includes("APP_VERSION = '8.0.0'"), "HTML must set APP_VERSION = '8.0.0'");
      env.document.querySelector('[data-view="settings"]').click();
      const settingsHtml = env.document.getElementById('viewContainer')?.innerHTML || '';
      assert.ok(settingsHtml.includes('8.0.0'), 'Settings must display app version 8.0.0');
      const privBtn = env.document.getElementById('openPrivacyPolicyBtn');
      const privModal = env.document.getElementById('privacyPolicyModal');
      assert.ok(privBtn && privModal, 'Missing #openPrivacyPolicyBtn or #privacyPolicyModal');
      privBtn.click();
      assert.ok(!privModal.classList.contains('hidden'), 'Clicking #openPrivacyPolicyBtn must open #privacyPolicyModal');
      assert.equal(env.window.ButceProNativeBridge.handleBackButton(), true, 'handleBackButton() must close #privacyPolicyModal');
      assert.ok(privModal.classList.contains('hidden'), 'handleBackButton() did not hide #privacyPolicyModal');

      return 'Corrupt storage preserved in butcepro_corrupt_backup_v1, v8.0.0 & #privacyPolicyModal verified';
    } finally {
      env.cleanup();
    }
  });

  // 16. PC Local Server live HTTP + Wi-Fi APK Installer smoke test + Windows ICO validation
  await record('PC Server & ICO: Live HTTP smoke (--share-apk --port=4299), /favicon.ico, /install-phone, APK download & ICO header', async () => {
    const icoPath = path.join(WEB_MOBILE_DIR, 'icons', 'butcepro.ico');
    assert.ok(fs.existsSync(icoPath), 'Missing web-mobile/icons/butcepro.ico');
    const icoBuf = fs.readFileSync(icoPath);
    assert.ok(
      icoBuf.length > 64 && icoBuf[0] === 0x00 && icoBuf[1] === 0x00 && icoBuf[2] === 0x01 && icoBuf[3] === 0x00,
      'web-mobile/icons/butcepro.ico does not have valid ICO magic header 00 00 01 00'
    );

    const pcScript = path.join(ROOT_DIR, 'scripts', 'pc-server.mjs');
    assert.ok(fs.existsSync(pcScript), 'Missing scripts/pc-server.mjs');

    const child = spawn(process.execPath, [pcScript, '--no-open', '--share-apk', '--port=4299'], {
      cwd: ROOT_DIR,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let stderrBuf = '';
    child.stderr.on('data', chunk => { stderrBuf += String(chunk); });

    try {
      const baseUrl = 'http://127.0.0.1:4299';
      let ready = false;
      let healthData = null;
      const deadline = Date.now() + 8000;
      while (Date.now() < deadline) {
        if (child.exitCode !== null) {
          throw new Error(`pc-server exited early with code ${child.exitCode}: ${stderrBuf}`);
        }
        try {
          const r = await fetch(`${baseUrl}/api/health`);
          if (r.status === 200) {
            healthData = await r.json();
            ready = true;
            break;
          }
        } catch {}
        await new Promise(r => setTimeout(r, 80));
      }
      assert.ok(ready && healthData, 'pc-server did not become healthy in time');
      assert.equal(healthData.ok, true);
      assert.equal(healthData.app, 'Vardenk');
      assert.equal(healthData.version, '8.0.0');
      assert.equal(healthData.shareApk, true, 'Expected shareApk=true when launched with --share-apk');

      for (const route of ['/', '/manifest.json', '/privacy.html', '/install-phone']) {
        const res = await fetch(`${baseUrl}${route}`);
        assert.equal(res.status, 200, `Expected 200 on ${route}, got ${res.status}`);
        const body = await res.text();
        assert.ok(body.length > 50, `Empty body on ${route}`);
        if (route === '/install-phone') {
          assert.ok(body.includes('/download/Vardenk-android.apk'), '/install-phone missing Vardenk-android.apk download link');
          assert.ok(body.includes('Vardenk'), '/install-phone must show Vardenk branding');
          assert.equal(findDisallowedEmojis(body).length, 0, '/install-phone must contain zero emojis');
        }
      }

      const favRes = await fetch(`${baseUrl}/favicon.ico`);
      assert.equal(favRes.status, 200, `Expected 200 on /favicon.ico, got ${favRes.status}`);
      const favBuf = Buffer.from(await favRes.arrayBuffer());
      assert.ok(
        favBuf.length > 64 && favBuf[0] === 0x00 && favBuf[1] === 0x00 && favBuf[2] === 0x01 && favBuf[3] === 0x00,
        'GET /favicon.ico returned invalid ICO header'
      );

      const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      for (const iconRoute of ['/icons/icon-192.png', '/icons/icon-512.png']) {
        const res = await fetch(`${baseUrl}${iconRoute}`);
        assert.equal(res.status, 200, `Expected 200 on ${iconRoute}, got ${res.status}`);
        const buf = Buffer.from(await res.arrayBuffer());
        assert.ok(buf.length > 100 && buf.subarray(0, 8).equals(pngMagic), `Invalid PNG magic header on ${iconRoute}`);
      }

      const apkPath = path.join(ROOT_DIR, 'dist', 'apk', 'Vardenk-android.apk');
      const legacyApkPath = path.join(ROOT_DIR, 'dist', 'apk', 'ButcePro-release.apk');
      const apkHeadRes = await fetch(`${baseUrl}/download/Vardenk-android.apk`, { method: 'HEAD' });
      const legacyAliasRes = await fetch(`${baseUrl}/download/ButcePro-release.apk`, { method: 'HEAD' });
      const hasAnyReleaseApk = fs.existsSync(apkPath) || fs.existsSync(legacyApkPath);
      if (hasAnyReleaseApk) {
        assert.equal(apkHeadRes.status, 200, `Expected 200 on HEAD /download/Vardenk-android.apk, got ${apkHeadRes.status}`);
        assert.equal(legacyAliasRes.status, 200, `Expected backward-compat 200 on HEAD /download/ButcePro-release.apk, got ${legacyAliasRes.status}`);
        assert.equal(
          apkHeadRes.headers.get('content-type'),
          'application/vnd.android.package-archive',
          'Wrong Content-Type for APK download'
        );
      } else {
        assert.equal(apkHeadRes.status, 404, 'Expected clean 404 when APK is not yet built (e.g. CI pre-Gradle)');
      }

      return `200 OK on /, /favicon.ico, /install-phone, PNGs & APK HEAD (${hasAnyReleaseApk ? '200 APK stream' : '404 pre-build'})`;
    } finally {
      child.kill('SIGTERM');
      await new Promise(resolve => {
        const t = setTimeout(() => {
          try { child.kill('SIGKILL'); } catch {}
          resolve();
        }, 1500);
        child.once('exit', () => {
          clearTimeout(t);
          resolve();
        });
      });
    }
  });

  // 17. Required workspace & Play Store documentation files + CI workflow guard
  await record('Documentation & CI: AGENTS.md, CLAUDE.md, README.md, CHANGELOG.md, docs/* & valid android-apk.yml', () => {
    const docFiles = [
      'AGENTS.md',
      'CLAUDE.md',
      'README.md',
      'CHANGELOG.md',
      'docs/PRIVACY_POLICY.md',
      'docs/PLAY_STORE_CHECKLIST.md',
      'docs/ROADMAP.md',
      'docs/TECH_STACK_AND_ARCHITECTURE.md'
    ];
    for (const rel of docFiles) {
      const full = path.join(ROOT_DIR, rel);
      assert.ok(fs.existsSync(full), `Missing documentation file: ${rel}`);
      const content = fs.readFileSync(full, 'utf8');
      assert.ok(content.trim().length >= 200, `Documentation file is unexpectedly short: ${rel}`);
      const hits = findDisallowedEmojis(content);
      assert.equal(hits.length, 0, `Disallowed emoji found in ${rel}`);
    }

    const wfPath = path.join(ROOT_DIR, '.github', 'workflows', 'android-apk.yml');
    assert.ok(fs.existsSync(wfPath), 'Missing .github/workflows/android-apk.yml');
    const wf = fs.readFileSync(wfPath, 'utf8');
    assert.ok(!wf.includes('android-actions/setup-android@v3'), 'android-apk.yml must NOT use broken android-actions/setup-android@v3');
    assert.ok(wf.includes('--sdk_root='), 'android-apk.yml must pass --sdk_root= to sdkmanager');

    return `${docFiles.length} docs verified + android-apk.yml validated (no setup-android@v3)`;
  });

  // 18. Windows Desktop (.exe) packaging config, syntax checks, zero emojis & legacy .bat/.vbs cleanup
  await record('Windows Desktop (.exe): files, syntax checks, package.json, zero .bat/.vbs & CI workflow', () => {
    const desktopScripts = [
      'desktop/electron-main.cjs',
      'desktop/preload.cjs',
      'scripts/desktop-after-pack.cjs',
      'scripts/build-desktop.mjs',
      'scripts/build-apk.mjs',
      'scripts/sync-web.mjs',
      'scripts/pc-server.mjs',
      'scripts/install-pc-shortcut.mjs',
      'scripts/generate-icons.mjs'
    ];
    for (const rel of desktopScripts) {
      const full = path.join(ROOT_DIR, rel);
      assert.ok(fs.existsSync(full), `Missing script: ${rel}`);
      const content = fs.readFileSync(full, 'utf8');
      runNodeCheck(content, rel);
      assert.equal(findDisallowedEmojis(content).length, 0, `Disallowed emoji found in ${rel}`);
      const badCalls = [...content.matchAll(/(?<![a-zA-Z0-9_$.])(?:alert|confirm|prompt)\s*\(/g)];
      assert.equal(badCalls.length, 0, `Disallowed alert/confirm/prompt in ${rel}`);
    }

    assert.equal(fs.existsSync(path.join(ROOT_DIR, 'ButcePro-PC.bat')), false, 'ButcePro-PC.bat must be removed');
    assert.equal(fs.existsSync(path.join(ROOT_DIR, 'ButcePro-PC.vbs')), false, 'ButcePro-PC.vbs must be removed');

    const ebPath = path.join(ROOT_DIR, 'electron-builder.yml');
    assert.ok(fs.existsSync(ebPath), 'Missing electron-builder.yml');
    const eb = fs.readFileSync(ebPath, 'utf8');
    for (const marker of ['com.butcepro.desktop', 'productName: Vardenk', 'executableName: Vardenk', 'signAndEditExecutable: false', 'scripts/desktop-after-pack.cjs', 'Vardenk-Setup-', 'Portable']) {
      assert.ok(eb.includes(marker), `electron-builder.yml missing marker: ${marker}`);
    }

    const winWfPath = path.join(ROOT_DIR, '.github', 'workflows', 'windows-exe.yml');
    assert.ok(fs.existsSync(winWfPath), 'Missing .github/workflows/windows-exe.yml');
    const winWf = fs.readFileSync(winWfPath, 'utf8');
    for (const marker of ['windows-latest', 'npm run pc:exe', 'Vardenk.exe --smoke-test', 'Vardenk-Setup-', 'butcepro-windows-exe']) {
      assert.ok(winWf.includes(marker), `windows-exe.yml missing marker: ${marker}`);
    }

    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
    assert.equal(pkg.main, 'desktop/electron-main.cjs', 'package.json main must point to desktop/electron-main.cjs');
    for (const scriptName of ['pc', 'pc:exe', 'pc:web', 'pc:serve', 'pc:shortcut', 'pc:install-phone', 'sync:web', 'cap:sync', 'qa:verify', 'android:apk', 'android:aab', 'android:release-all']) {
      assert.ok(pkg.scripts && pkg.scripts[scriptName], `package.json missing script: ${scriptName}`);
    }
    for (const depName of ['electron', 'electron-builder', 'rcedit']) {
      assert.ok(pkg.devDependencies && pkg.devDependencies[depName], `package.json missing devDependency: ${depName}`);
    }

    // Ensure zero stale .bat / .vbs references across source & docs
    const filesToCheckRefs = [
      'AGENTS.md',
      'README.md',
      'CLAUDE.md',
      'docs/ROADMAP.md',
      'docs/PRIVACY_POLICY.md',
      'docs/PLAY_STORE_CHECKLIST.md',
      'kisisel_muhasebe.html',
      'package.json',
      ...desktopScripts,
      'web-mobile/native-runtime.js'
    ];
    for (const rel of filesToCheckRefs) {
      const txt = fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8');
      assert.ok(!/ButcePro-PC\.(bat|vbs)|\.vbs\b/i.test(txt), `Stale .bat/.vbs reference found in ${rel}`);
    }

    return `${desktopScripts.length} desktop/scripts valid, .bat/.vbs removed, electron-builder.yml & windows-exe.yml verified`;
  });

  // 19. Electron desktop runtime bridge in native-runtime.js & kisisel_muhasebe.html (VM)
  await record('E2E VM: Electron desktop bridge (ButceProDesktop, tray actions, SW skip, PDF report, platform label)', async () => {
    const rtCode = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'native-runtime.js'), 'utf8');

    // A) Test web-mobile/native-runtime.js inside Electron (.exe)
    let swRegisterCalls = 0;
    const themeSyncCalls = [];
    let registeredActionCb = null;
    const bridgeCalls = [];

    const rtSandbox = {
      Date,
      Promise,
      Boolean,
      Array,
      String,
      Number,
      setTimeout: (fn) => 1,
      clearTimeout: () => {},
      requestAnimationFrame: (fn) => fn(),
      document: {
        readyState: 'complete',
        hidden: false,
        getElementById: () => null,
        querySelector: () => null,
        addEventListener: () => {}
      },
      navigator: {
        serviceWorker: {
          register: () => { swRegisterCalls++; return Promise.resolve(); },
          getRegistrations: async () => []
        }
      },
      ButceProDesktop: {
        isDesktopExe: true,
        platform: 'win32',
        version: '2.1.0',
        syncWindowTheme: (info) => { themeSyncCalls.push(info); return Promise.resolve({ ok: true }); },
        onDesktopAction: (cb) => { registeredActionCb = cb; return () => {}; }
      },
      ButceProNativeBridge: {
        version: '2.0',
        getThemeInfo: () => ({ palette: 'sapphire', isLight: false, statusBarColor: '#0A101E' }),
        getQuickSummary: () => ({ netWorth: 5000 }),
        openQuick15: () => { bridgeCalls.push('quick15'); return true; },
        triggerManualSync: () => { bridgeCalls.push('sync-now'); return Promise.resolve(true); },
        openQrPair: (m) => { bridgeCalls.push(`open-qr:${m}`); return true; },
        openPrivacyPolicy: () => { bridgeCalls.push('open-privacy'); return true; }
      },
      location: { protocol: 'app:' },
      addEventListener: () => {}
    };
    rtSandbox.window = rtSandbox;
    vm.runInContext(rtCode, vm.createContext(rtSandbox), { filename: 'native-runtime-desktop.js' });
    await new Promise(r => setTimeout(r, 20));

    assert.equal(swRegisterCalls, 0, 'Electron .exe runtime must skip service worker registration');
    assert.ok(themeSyncCalls.some(c => c.color === '#0A101E' && c.isLight === false), 'native-runtime.js must sync window theme to ButceProDesktop');
    assert.equal(typeof registeredActionCb, 'function', 'native-runtime.js must subscribe to ButceProDesktop.onDesktopAction');

    registeredActionCb('quick15');
    registeredActionCb('sync-now');
    registeredActionCb('open-qr');
    registeredActionCb('open-privacy');
    assert.deepEqual(bridgeCalls, ['quick15', 'sync-now', 'open-qr:generate', 'open-privacy']);

    // B) Test kisisel_muhasebe.html & www/index.html with window.ButceProDesktop mocked
    const htmlVariants = [['kisisel_muhasebe.html', html]];
    if (fs.existsSync(WWW_INDEX_PATH)) {
      htmlVariants.push(['www/index.html', fs.readFileSync(WWW_INDEX_PATH, 'utf8')]);
    }

    for (const [label, sourceContent] of htmlVariants) {
      let pdfSaveCount = 0;
      const desktopEnv = createFakeBrowser(sourceContent, {
        onLine: false,
        desktop: {
          isDesktopExe: true,
          platform: 'win32',
          version: '2.1.0',
          syncWindowTheme: async () => ({ ok: true }),
          savePdfReport: async () => { pdfSaveCount++; return { ok: true, filePath: 'C:\\Temp\\ButcePro-Rapor.pdf' }; },
          openExternal: async () => ({ ok: true }),
          onDesktopAction: () => () => {}
        }
      });

      try {
        const bridge = desktopEnv.window.ButceProNativeBridge;
        assert.equal(typeof bridge.openQrPair, 'function', `${label}: missing openQrPair`);
        assert.equal(typeof bridge.openPrivacyPolicy, 'function', `${label}: missing openPrivacyPolicy`);
        assert.equal(typeof bridge.triggerManualSync, 'function', `${label}: missing triggerManualSync`);

        // Settings platform label
        desktopEnv.document.querySelector('[data-view="settings"]').click();
        const settingsHtml = desktopEnv.document.getElementById('viewContainer')?.innerHTML || '';
        assert.ok(settingsHtml.includes('Windows Masaüstü Uygulaması (.exe)'), `${label}: Settings missing Windows Masaüstü Uygulaması (.exe) label`);

        // openQrPair & openPrivacyPolicy bridge calls
        bridge.openQrPair('generate');
        assert.ok(!desktopEnv.document.getElementById('qrPairModal').classList.contains('hidden'), `${label}: openQrPair() did not open #qrPairModal`);
        assert.equal(bridge.handleBackButton(), true);

        bridge.openPrivacyPolicy();
        assert.ok(!desktopEnv.document.getElementById('privacyPolicyModal').classList.contains('hidden'), `${label}: openPrivacyPolicy() did not open #privacyPolicyModal`);
        assert.equal(bridge.handleBackButton(), true);

        // #printReportBtn invokes ButceProDesktop.savePdfReport()
        const printBtn = desktopEnv.document.getElementById('printReportBtn');
        assert.ok(printBtn, `${label}: missing #printReportBtn`);
        printBtn.click();
        await new Promise(r => setTimeout(r, 20));
        assert.equal(pdfSaveCount, 1, `${label}: clicking #printReportBtn should invoke ButceProDesktop.savePdfReport()`);
      } finally {
        desktopEnv.cleanup();
      }
    }

    return 'Electron SW skip, syncWindowTheme, 4 tray actions, PDF report & platform label verified across HTML & www/';
  });

  // 20. In-app GitHub release updater unit & security checks (desktop/updater.cjs)
  await record('Unit & Security: desktop/updater.cjs semver, asset classification, SHA256SUMS, mocked release states & HTTPS/auth-drop', async () => {
    const updaterPath = path.join(ROOT_DIR, 'desktop', 'updater.cjs');
    assert.ok(fs.existsSync(updaterPath), 'Missing desktop/updater.cjs');
    const updater = require(updaterPath);

    assert.equal(updater.DEFAULT_RELEASE_REPO, 'TReaperTR/Vardenk');
    assert.equal(updater.normalizeVersion('v2.1.0+build5'), '2.1.0');
    assert.equal(updater.compareSemver('2.2.0', '2.1.0'), 1);
    assert.equal(updater.compareSemver('v2.1.0', '2.1.0'), 0);
    assert.equal(updater.compareSemver('2.1.0-beta.1', '2.1.0'), -1);
    assert.equal(updater.compareSemver('2.10.0', '2.2.0'), 1);

    assert.equal(updater.classifyReleaseAsset('ButcePro-Setup-2.2.0.exe'), 'setup');
    assert.equal(updater.classifyReleaseAsset('ButcePro-2.2.0-Portable.exe'), 'portable');
    assert.equal(updater.classifyReleaseAsset('ButcePro-release.apk'), 'apk');
    assert.equal(updater.classifyReleaseAsset('SHA256SUMS.txt'), 'checksums');
    assert.equal(updater.classifyReleaseAsset('release-notes.md'), 'other');

    const hashA = 'a'.repeat(64);
    const hashB = 'B'.repeat(64);
    const sumsMap = updater.parseSha256Sums(
      `# comment\n${hashA}  ButcePro-Setup-2.2.0.exe\n${hashB} *dist/desktop/ButcePro-2.2.0-Portable.exe\n`
    );
    assert.equal(sumsMap['ButcePro-Setup-2.2.0.exe'], hashA);
    assert.equal(sumsMap['ButcePro-2.2.0-Portable.exe'], hashB.toLowerCase());

    // update-available + SHA256SUMS mapping
    const releasePayload = {
      tag_name: 'v2.2.0',
      name: 'BütçePro v2.2.0',
      body: 'Otomatik güncelleme ve imzalama hattı',
      published_at: '2026-11-22T12:00:00Z',
      html_url: 'https://github.com/TReaperTR/Vardenk/releases/tag/v2.2.0',
      assets: [
        {
          id: 101,
          name: 'ButcePro-Setup-2.2.0.exe',
          size: 134000000,
          browser_download_url: 'https://github.com/TReaperTR/Vardenk/releases/download/v2.2.0/ButcePro-Setup-2.2.0.exe',
          url: 'https://api.github.com/repos/TReaperTR/Vardenk/releases/assets/101'
        },
        {
          id: 102,
          name: 'ButcePro-2.2.0-Portable.exe',
          size: 116000000,
          browser_download_url: 'https://github.com/TReaperTR/Vardenk/releases/download/v2.2.0/ButcePro-2.2.0-Portable.exe',
          url: 'https://api.github.com/repos/TReaperTR/Vardenk/releases/assets/102'
        },
        {
          id: 103,
          name: 'SHA256SUMS.txt',
          size: 256,
          browser_download_url: 'https://github.com/TReaperTR/Vardenk/releases/download/v2.2.0/SHA256SUMS.txt',
          url: 'https://api.github.com/repos/TReaperTR/Vardenk/releases/assets/103'
        }
      ]
    };

    const resAvail = await updater.checkGithubRelease({
      currentVersion: '2.1.0',
      token: 'tok_test',
      fetchImpl: async (url) => {
        if (String(url).endsWith('/releases/latest')) {
          return { ok: true, status: 200, text: async () => JSON.stringify(releasePayload) };
        }
        return {
          ok: true,
          status: 200,
          text: async () => `${hashA}  ButcePro-Setup-2.2.0.exe\n${hashB.toLowerCase()}  ButcePro-2.2.0-Portable.exe\n`
        };
      }
    });
    assert.equal(resAvail.status, 'update-available');
    assert.equal(resAvail.latestVersion, '2.2.0');
    assert.ok(resAvail.checksumAsset && resAvail.checksumAsset.name === 'SHA256SUMS.txt');
    const setupAsset = resAvail.assets.find(a => a.kind === 'setup');
    assert.ok(setupAsset && setupAsset.expectedSha256 === hashA, 'Setup asset must receive SHA256SUMS mapping');

    // up-to-date
    const resUpToDate = await updater.checkGithubRelease({
      currentVersion: '2.2.0',
      fetchImpl: async () => ({ ok: true, status: 200, text: async () => JSON.stringify(releasePayload) })
    });
    assert.equal(resUpToDate.status, 'up-to-date');

    // auth-required (401 and 404 without token)
    const res401 = await updater.checkGithubRelease({
      currentVersion: '2.1.0',
      fetchImpl: async () => ({ ok: false, status: 401, text: async () => '{}' })
    });
    assert.equal(res401.status, 'auth-required');
    const res404NoTok = await updater.checkGithubRelease({
      currentVersion: '2.1.0',
      fetchImpl: async () => ({ ok: false, status: 404, text: async () => '{}' })
    });
    assert.equal(res404NoTok.status, 'auth-required');

    // no-release (404 with token)
    const resNoRel = await updater.checkGithubRelease({
      currentVersion: '2.1.0',
      token: 'tok_test',
      fetchImpl: async () => ({ ok: false, status: 404, text: async () => '{}' })
    });
    assert.equal(resNoRel.status, 'no-release');

    // offline
    const resOffline = await updater.checkGithubRelease({
      currentVersion: '2.1.0',
      fetchImpl: async () => { throw new Error('ECONNRESET'); }
    });
    assert.equal(resOffline.status, 'offline');

    // downloadReleaseAsset HTTPS enforcement & security source checks
    await assert.rejects(
      () => updater.downloadReleaseAsset({
        downloadUrl: 'http://example.com/ButcePro-Setup.exe',
        destPath: path.join(os.tmpdir(), 'butcepro-reject-http.exe')
      }),
      /HTTPS/i
    );
    const updaterSrc = fs.readFileSync(updaterPath, 'utf8');
    for (const secMarker of [
      "protocol !== 'https:'",
      'nextUrl.origin !== currentUrl.origin',
      'delete nextHeaders.Authorization',
      '0x4d',
      '0x5a',
      '.part',
      'fs.renameSync(partPath, destPath)'
    ]) {
      assert.ok(updaterSrc.includes(secMarker), `desktop/updater.cjs missing security marker: ${secMarker}`);
    }

    return 'Semver, asset classification, SHA256SUMS mapping, 5 release states & HTTPS/auth-drop security verified';
  });

  // 21. Windows Authenticode code-signing pipeline & CI tag/checksum release checks
  await record('Windows Authenticode signing pipeline, gitignore secrets & Tag Release CI checks', async () => {
    const gitignore = fs.readFileSync(path.join(ROOT_DIR, '.gitignore'), 'utf8');
    for (const pattern of ['certs/', '*.pfx', '*.p12', '*.cer', '*.crt', '*.key']) {
      assert.ok(gitignore.includes(pattern), `.gitignore must exclude sensitive signing files: ${pattern}`);
    }

    const newScripts = [
      'desktop/updater.cjs',
      'scripts/sign-windows.mjs',
      'scripts/setup-local-signing-cert.mjs'
    ];
    for (const rel of newScripts) {
      const full = path.join(ROOT_DIR, rel);
      assert.ok(fs.existsSync(full), `Missing signing/updater script: ${rel}`);
      const content = fs.readFileSync(full, 'utf8');
      runNodeCheck(content, rel);
      assert.equal(findDisallowedEmojis(content).length, 0, `Disallowed emoji found in ${rel}`);
      const badCalls = [...content.matchAll(/(?<![a-zA-Z0-9_$.])(?:alert|confirm|prompt)\s*\(/g)];
      assert.equal(badCalls.length, 0, `Disallowed alert/confirm/prompt in ${rel}`);
      assert.ok(!/ButcePro-PC\.(bat|vbs)|\.vbs\b/i.test(content), `Stale .bat/.vbs reference found in ${rel}`);
    }

    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
    for (const scriptName of ['pc:cert:create', 'pc:cert:trust', 'pc:exe:signed', 'pc:verify-sign']) {
      assert.ok(pkg.scripts && pkg.scripts[scriptName], `package.json missing signing script: ${scriptName}`);
    }

    const buildDesktopSrc = fs.readFileSync(path.join(ROOT_DIR, 'scripts', 'build-desktop.mjs'), 'utf8');
    for (const marker of ['--publish', 'never', '--sign-local', 'SHA256SUMS.txt', 'verifyAuthenticodeSignature']) {
      assert.ok(buildDesktopSrc.includes(marker), `scripts/build-desktop.mjs missing marker: ${marker}`);
    }

    const winWf = fs.readFileSync(path.join(ROOT_DIR, '.github', 'workflows', 'windows-exe.yml'), 'utf8');
    for (const marker of ['tags:', 'v*', 'contents: write', 'WIN_CSC_LINK', 'WIN_CSC_KEY_PASSWORD', 'SHA256SUMS.txt', 'softprops/action-gh-release']) {
      assert.ok(winWf.includes(marker), `.github/workflows/windows-exe.yml missing marker: ${marker}`);
    }

    // Read-only dynamic import test on verifyAuthenticodeSignature (never touches cert store or registry)
    const signMod = await import(pathToFileURL(path.join(ROOT_DIR, 'scripts', 'sign-windows.mjs')).href);
    assert.equal(typeof signMod.verifyAuthenticodeSignature, 'function');
    const missingSig = signMod.verifyAuthenticodeSignature(path.join(ROOT_DIR, '__nonexistent_butcepro_check__.exe'));
    assert.equal(missingSig.exists, false);
    assert.equal(missingSig.signed, false);
    assert.equal(missingSig.status, 'Missing');

    const unpackedExe = path.join(ROOT_DIR, 'dist', 'desktop', 'win-unpacked', 'Vardenk.exe');
    let unpackedSigStatus = 'not-built';
    if (fs.existsSync(unpackedExe)) {
      const liveSig = signMod.verifyAuthenticodeSignature(unpackedExe);
      assert.equal(liveSig.exists, true);
      assert.ok(typeof liveSig.status === 'string' && liveSig.status.length > 0);
      unpackedSigStatus = liveSig.status;
    }

    return `.gitignore secrets, 4 package scripts, build-desktop SHA256SUMS, CI tags/release & verifyAuthenticodeSignature (${unpackedSigStatus}) verified`;
  });

  // 22. E2E VM: Auto-start in tray, close-to-tray, signing badge & in-app update center
  await record('E2E VM: Desktop auto-start/tray prefs, signing badge, checkUpdates() & independent update config', async () => {
    const preloadSrc = fs.readFileSync(path.join(ROOT_DIR, 'desktop', 'preload.cjs'), 'utf8');
    for (const methodName of [
      'getDesktopSettings',
      'setDesktopSettings',
      'getAppSigningInfo',
      'checkForUpdates',
      'downloadUpdateAsset',
      'openDownloadedUpdate',
      'onDesktopSettingsChanged',
      'onUpdateDownloadProgress',
      'onUpdateStatus'
    ]) {
      assert.ok(preloadSrc.includes(methodName), `desktop/preload.cjs missing method: ${methodName}`);
    }

    // Verify Electron browserWindow sandbox: true remains enabled
    const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'desktop', 'electron-main.cjs'), 'utf8');
    assert.ok(/sandbox:\s*true/.test(mainSrc), 'desktop/electron-main.cjs must preserve sandbox: true');

    // Verify native-runtime.js check-updates action & live CustomEvent forwarding
    const rtCode = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'native-runtime.js'), 'utf8');
    let actionCb = null;
    let settingsCb = null;
    let updateStatusCb = null;
    let checkUpdatesCalls = 0;
    const rtEvents = [];

    const rtSandbox = {
      Date,
      Promise,
      Boolean,
      Array,
      String,
      Number,
      CustomEvent: function FakeRtCustomEvent(type, init) {
        this.type = type;
        this.detail = init?.detail;
      },
      setTimeout: () => 1,
      clearTimeout: () => {},
      requestAnimationFrame: (fn) => fn(),
      document: {
        readyState: 'complete',
        hidden: false,
        getElementById: () => null,
        querySelector: () => null,
        addEventListener: () => {}
      },
      navigator: {
        serviceWorker: {
          register: () => Promise.resolve(),
          getRegistrations: async () => []
        }
      },
      ButceProDesktop: {
        isDesktopExe: true,
        platform: 'win32',
        version: '2.1.0',
        syncWindowTheme: () => Promise.resolve({ ok: true }),
        onDesktopAction: (cb) => { actionCb = cb; return () => {}; },
        onDesktopSettingsChanged: (cb) => { settingsCb = cb; return () => {}; },
        onUpdateStatus: (cb) => { updateStatusCb = cb; return () => {}; }
      },
      ButceProNativeBridge: {
        version: '2.0',
        getThemeInfo: () => ({ palette: 'sapphire', isLight: false, statusBarColor: '#0A101E' }),
        getQuickSummary: () => ({ netWorth: 5000 }),
        checkUpdates: () => { checkUpdatesCalls++; return Promise.resolve({ status: 'up-to-date' }); }
      },
      location: { protocol: 'app:' },
      addEventListener: () => {},
      dispatchEvent: (ev) => { rtEvents.push(ev); return true; }
    };
    rtSandbox.window = rtSandbox;
    vm.runInContext(rtCode, vm.createContext(rtSandbox), { filename: 'native-runtime-updater.js' });
    await new Promise(r => setTimeout(r, 20));

    assert.equal(typeof actionCb, 'function');
    assert.equal(typeof settingsCb, 'function');
    assert.equal(typeof updateStatusCb, 'function');
    actionCb('check-updates');
    assert.equal(checkUpdatesCalls, 1, 'native-runtime.js must route check-updates action to ButceProNativeBridge.checkUpdates()');
    settingsCb({ autoStart: true, closeToTray: true });
    updateStatusCb({ status: 'update-available', latestVersion: '2.2.0' });
    assert.ok(rtEvents.some(e => e.type === 'butcepro:desktop-settings-changed' && e.detail?.autoStart === true));
    assert.ok(rtEvents.some(e => e.type === 'butcepro:update-status' && e.detail?.latestVersion === '2.2.0'));

    // E2E VM across kisisel_muhasebe.html & www/index.html
    const htmlVariants = [['kisisel_muhasebe.html', html]];
    if (fs.existsSync(WWW_INDEX_PATH)) {
      htmlVariants.push(['www/index.html', fs.readFileSync(WWW_INDEX_PATH, 'utf8')]);
    }

    for (const [label, sourceContent] of htmlVariants) {
      const desktopSettingsPatches = [];
      let currentSettings = {
        autoStart: false,
        startHidden: true,
        closeToTray: true,
        autoCheckUpdates: true,
        releaseRepo: 'TReaperTR/Vardenk'
      };
      const seedSync = JSON.stringify({
        token: 'ghp_sync_keep_123',
        gistId: 'gist_keep_99',
        autoSync: true,
        lastSync: '10:00'
      });

      const desktopEnv = createFakeBrowser(sourceContent, {
        onLine: true,
        initialLocalStorage: {
          butcepro_cloud_sync_v1: seedSync
        },
        desktop: {
          isDesktopExe: true,
          platform: 'win32',
          version: '2.1.0',
          syncWindowTheme: async () => ({ ok: true }),
          savePdfReport: async () => ({ ok: true }),
          openExternal: async () => ({ ok: true }),
          getDesktopSettings: async () => ({ ...currentSettings }),
          setDesktopSettings: async (patch) => {
            desktopSettingsPatches.push(patch);
            currentSettings = { ...currentSettings, ...patch };
            return { ok: true, settings: { ...currentSettings } };
          },
          getAppSigningInfo: async () => ({
            isPackaged: true,
            status: 'Valid',
            signed: true,
            subject: 'CN=BütçePro Test Signing'
          }),
          checkForUpdates: async () => ({
            ok: true,
            status: 'update-available',
            currentVersion: '2.1.0',
            latestVersion: '2.2.0',
            releaseNotes: 'Yeni sürüm hazır',
            repo: 'TReaperTR/Vardenk',
            releasesUrl: 'https://github.com/TReaperTR/Vardenk/releases',
            assets: [
              {
                name: 'ButcePro-Setup-2.2.0.exe',
                size: 135000000,
                kind: 'setup',
                downloadUrl: 'https://github.com/TReaperTR/Vardenk/releases/download/v2.2.0/ButcePro-Setup-2.2.0.exe',
                apiAssetUrl: ''
              }
            ]
          }),
          downloadUpdateAsset: async () => ({ ok: true, filePath: 'C:\\Temp\\ButcePro-Setup-2.2.0.exe', sha256Verified: true, peVerified: true }),
          openDownloadedUpdate: async () => ({ ok: true }),
          onDesktopAction: () => () => {},
          onDesktopSettingsChanged: () => () => {},
          onUpdateDownloadProgress: () => () => {},
          onUpdateStatus: () => () => {}
        }
      });

      try {
        const beforeStateRaw = desktopEnv.localStorage.getItem('butcepro_state_v4');
        const bridge = desktopEnv.window.ButceProNativeBridge;
        assert.equal(typeof bridge.checkUpdates, 'function', `${label}: ButceProNativeBridge.checkUpdates must exist`);

        desktopEnv.document.querySelector('[data-view="settings"]').click();
        await new Promise(r => setTimeout(r, 30));

        for (const elId of [
          'desktopUpdateCard',
          'desktopAutoStartToggle',
          'desktopCloseToTrayToggle',
          'desktopAutoUpdateToggle',
          'desktopSigningBadge',
          'checkUpdatesBtn',
          'openReleasesPageBtn',
          'updateRepoTokenInp'
        ]) {
          assert.ok(desktopEnv.document.getElementById(elId), `${label}: missing #${elId}`);
        }

        const badgeText = desktopEnv.document.getElementById('desktopSigningBadge').textContent || '';
        assert.ok(badgeText.includes('Geçerli Dijital İmza'), `${label}: unexpected signing badge text "${badgeText}"`);

        const autoStartToggle = desktopEnv.document.getElementById('desktopAutoStartToggle');
        autoStartToggle.checked = true;
        autoStartToggle.dispatchEvent(new desktopEnv.window.Event('change'));
        await new Promise(r => setTimeout(r, 20));
        assert.ok(
          desktopSettingsPatches.some(p => p.autoStart === true && p.startHidden === true),
          `${label}: toggling #desktopAutoStartToggle must persist { autoStart: true, startHidden: true }`
        );

        const tokenInp = desktopEnv.document.getElementById('updateRepoTokenInp');
        tokenInp.value = 'ghp_update_only_test';
        desktopEnv.document.getElementById('saveUpdateTokenBtn').click();

        const updateConf = JSON.parse(desktopEnv.localStorage.getItem('butcepro_update_conf_v1') || '{}');
        assert.equal(updateConf.token, 'ghp_update_only_test', `${label}: butcepro_update_conf_v1 must store update token`);
        assert.equal(
          desktopEnv.localStorage.getItem('butcepro_cloud_sync_v1'),
          seedSync,
          `${label}: butcepro_cloud_sync_v1 must not be overwritten by update config`
        );

        const checkRes = await bridge.checkUpdates();
        await new Promise(r => setTimeout(r, 65));
        assert.equal(checkRes.status, 'update-available', `${label}: checkUpdates() must return update-available`);
        assert.equal(checkRes.latestVersion, '2.2.0');

        const resultBoxHtml = desktopEnv.document.getElementById('updateCheckResultBox')?.innerHTML || '';
        assert.ok(resultBoxHtml.includes('2.2.0'), `${label}: #updateCheckResultBox must show latest version 2.2.0`);
        assert.ok(desktopEnv.document.getElementById('downloadUpdateBtn'), `${label}: #downloadUpdateBtn must render`);
        assert.equal(
          desktopEnv.localStorage.getItem('butcepro_state_v4'),
          beforeStateRaw,
          `${label}: desktop update flow must leave butcepro_state_v4 untouched`
        );
      } finally {
        desktopEnv.cleanup();
      }
    }

    return 'Preload APIs, runtime events, desktop tray/auto-start toggles, signing badge, updater UI & state isolation verified';
  });

  // 23. Play Protect security hardening, distribution flavors, custom icons & standard/full UI flow
  await record('Android Play Protect: standard/full flavor split, 15 mipmap PNGs, aapt2 security gate & UI flow', async () => {
    const appGradle = fs.readFileSync(path.join(ROOT_DIR, 'android', 'app', 'build.gradle'), 'utf8');
    assert.ok(appGradle.includes('flavorDimensions'), 'android/app/build.gradle must declare flavorDimensions');
    assert.match(appGradle, /standard\s*\{[\s\S]*isDefault\s*=\s*true/, 'standard flavor must set isDefault = true');
    assert.match(appGradle, /full\s*\{[\s\S]*dimension\s+["']distribution["']/, 'full flavor must belong to distribution dimension');

    const mainManifestPath = path.join(ANDROID_SRC_DIR, 'main', 'AndroidManifest.xml');
    const stdManifestPath = path.join(ANDROID_SRC_DIR, 'standard', 'AndroidManifest.xml');
    const fullManifestPath = path.join(ANDROID_SRC_DIR, 'full', 'AndroidManifest.xml');
    assert.ok(fs.existsSync(stdManifestPath), 'Missing android/app/src/standard/AndroidManifest.xml');
    assert.ok(fs.existsSync(fullManifestPath), 'Missing android/app/src/full/AndroidManifest.xml');

    const mainManifest = fs.readFileSync(mainManifestPath, 'utf8');
    const stdManifest = fs.readFileSync(stdManifestPath, 'utf8');
    const fullManifest = fs.readFileSync(fullManifestPath, 'utf8');
    assert.ok(!mainManifest.includes('ButceProNotificationListener'), 'main/AndroidManifest.xml must NOT declare .ButceProNotificationListener');
    assert.ok(!stdManifest.includes('ButceProNotificationListener'), 'standard/AndroidManifest.xml must remain clean without .ButceProNotificationListener');
    assert.ok(fullManifest.includes('.ButceProNotificationListener'), 'full/AndroidManifest.xml must declare .ButceProNotificationListener');
    assert.ok(fullManifest.includes('BIND_NOTIFICATION_LISTENER_SERVICE'), 'full/AndroidManifest.xml must require BIND_NOTIFICATION_LISTENER_SERVICE');

    const pluginKt = fs.readFileSync(
      path.join(ANDROID_SRC_DIR, 'main', 'java', 'com', 'butcepro', 'app', 'ButceProNativePlugin.kt'),
      'utf8'
    );
    for (const marker of [
      'NotificationFeatureBridge.SUPPORTED',
      'NotificationFeatureBridge.FLAVOR_NAME',
      'NotificationFeatureBridge.openListenerSettings',
      'NotificationFeatureBridge.simulateBankNotification',
      'openExternalUrl',
      'getAppInfo'
    ]) {
      assert.ok(pluginKt.includes(marker), `ButceProNativePlugin.kt missing bridge marker: ${marker}`);
    }

    const stdBridgePath = path.join(ANDROID_SRC_DIR, 'standard', 'java', 'com', 'butcepro', 'app', 'NotificationFeatureBridge.kt');
    const fullBridgePath = path.join(ANDROID_SRC_DIR, 'full', 'java', 'com', 'butcepro', 'app', 'NotificationFeatureBridge.kt');
    assert.ok(fs.existsSync(stdBridgePath), 'Missing standard NotificationFeatureBridge.kt');
    assert.ok(fs.existsSync(fullBridgePath), 'Missing full NotificationFeatureBridge.kt');
    const stdBridge = fs.readFileSync(stdBridgePath, 'utf8');
    const fullBridge = fs.readFileSync(fullBridgePath, 'utf8');
    assert.match(stdBridge, /const\s+val\s+SUPPORTED\s*=\s*false/, 'standard NotificationFeatureBridge.kt must set SUPPORTED = false');
    assert.match(stdBridge, /const\s+val\s+FLAVOR_NAME\s*=\s*"standard"/, 'standard NotificationFeatureBridge.kt must set FLAVOR_NAME = "standard"');
    assert.ok(stdBridge.includes('sideload_safe_variant'), 'standard NotificationFeatureBridge.kt must return sideload_safe_variant');
    assert.match(fullBridge, /const\s+val\s+SUPPORTED\s*=\s*true/, 'full NotificationFeatureBridge.kt must set SUPPORTED = true');
    assert.match(fullBridge, /const\s+val\s+FLAVOR_NAME\s*=\s*"full"/, 'full NotificationFeatureBridge.kt must set FLAVOR_NAME = "full"');

    const densitySpecs = [
      ['mipmap-mdpi', 48, 108],
      ['mipmap-hdpi', 72, 162],
      ['mipmap-xhdpi', 96, 216],
      ['mipmap-xxhdpi', 144, 324],
      ['mipmap-xxxhdpi', 192, 432]
    ];
    let verifiedPngCount = 0;
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const [dirName, legacySize, fgSize] of densitySpecs) {
      for (const [fileName, expectedDim] of [
        ['ic_launcher.png', legacySize],
        ['ic_launcher_round.png', legacySize],
        ['ic_launcher_foreground.png', fgSize]
      ]) {
        const pngPath = path.join(ANDROID_SRC_DIR, 'main', 'res', dirName, fileName);
        assert.ok(fs.existsSync(pngPath), `Missing generated launcher PNG: res/${dirName}/${fileName}`);
        const buf = fs.readFileSync(pngPath);
        assert.ok(buf.length >= 250, `Launcher PNG unexpectedly small (${buf.length}B): ${dirName}/${fileName}`);
        assert.ok(buf.subarray(0, 8).equals(pngMagic), `Invalid PNG signature in ${dirName}/${fileName}`);
        const width = buf.readUInt32BE(16);
        const height = buf.readUInt32BE(20);
        assert.equal(width, expectedDim, `${dirName}/${fileName} width must be ${expectedDim}, got ${width}`);
        assert.equal(height, expectedDim, `${dirName}/${fileName} height must be ${expectedDim}, got ${height}`);
        verifiedPngCount++;
      }
    }

    const keepXml = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'main', 'res', 'raw', 'keep.xml'), 'utf8');
    for (const resRef of [
      '@mipmap/ic_launcher',
      '@mipmap/ic_launcher_round',
      '@mipmap/ic_launcher_foreground',
      '@drawable/ic_launcher_background',
      '@drawable/ic_launcher_foreground'
    ]) {
      assert.ok(keepXml.includes(resRef), `res/raw/keep.xml missing icon keep reference: ${resRef}`);
    }
    for (const xmlName of ['ic_launcher.xml', 'ic_launcher_round.xml']) {
      const adaptiveXml = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'main', 'res', 'mipmap-anydpi-v26', xmlName), 'utf8');
      assert.match(adaptiveXml, /<monochrome\s+android:drawable=["']@drawable\/ic_launcher_foreground["']/, `${xmlName} missing <monochrome> adaptive icon layer`);
    }

    const buildApkSrc = fs.readFileSync(path.join(ROOT_DIR, 'scripts', 'build-apk.mjs'), 'utf8');
    for (const marker of ['assembleStandardDebug', 'assembleStandardRelease', 'assembleFullRelease', 'bundleFullRelease', 'verifyStandardManifestSecurityGate', 'verifyStandardDexSecurityGate', 'Vardenk-android.apk', 'Vardenk-full.apk', 'Vardenk-release.aab']) {
      assert.ok(buildApkSrc.includes(marker), `scripts/build-apk.mjs missing marker: ${marker}`);
    }

    const androidWf = fs.readFileSync(path.join(ROOT_DIR, '.github', 'workflows', 'android-apk.yml'), 'utf8');
    for (const marker of ['assembleStandardDebug', 'assembleStandardRelease', 'assembleFullRelease', 'bundleFullRelease', 'aapt2', 'dump xmltree', 'BIND_NOTIFICATION_LISTENER_SERVICE', 'verifyStandardDexSecurityGate', 'Vardenk-android.apk', 'Vardenk-full.apk', 'Vardenk-release.aab']) {
      assert.ok(androidWf.includes(marker), `.github/workflows/android-apk.yml missing marker: ${marker}`);
    }

    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
    assert.equal(pkg.version, '8.0.0', `package.json version must be 8.0.0, got ${pkg.version}`);
    assert.ok(pkg.scripts && pkg.scripts['android:apk:full'], 'package.json missing android:apk:full script');
    assert.ok(pkg.scripts && pkg.scripts['qa:ui-audit'], 'package.json missing qa:ui-audit script');
    const preloadSrc = fs.readFileSync(path.join(ROOT_DIR, 'desktop', 'preload.cjs'), 'utf8');
    assert.match(preloadSrc, /version:\s*['"]8\.0\.0['"]/, 'desktop/preload.cjs version must be 8.0.0');

    // E2E VM: Standard (Play Protect) APK notification badge & calm toast behavior
    const htmlVariants = [['kisisel_muhasebe.html', html]];
    if (fs.existsSync(WWW_INDEX_PATH)) {
      htmlVariants.push(['www/index.html', fs.readFileSync(WWW_INDEX_PATH, 'utf8')]);
    }
    for (const [label, sourceContent] of htmlVariants) {
      let openNotifSettingsCalls = 0;
      const androidEnv = createFakeBrowser(sourceContent, {
        onLine: true,
        innerWidth: 390,
        innerHeight: 844,
        capacitor: {
          isNativePlatform: () => true,
          getPlatform: () => 'android',
          Plugins: {
            ButceProNative: {
              getPermissionsStatus: async () => ({
                notificationListenerEnabled: false,
                notificationListenerSupported: false,
                distributionFlavor: 'standard',
                batteryOptimizationIgnored: false,
                cameraGranted: false,
                pendingNotificationCount: 0
              }),
              openNotificationListenerSettings: async () => {
                openNotifSettingsCalls++;
                return { opened: false, supported: false, reason: 'sideload_safe_variant' };
              }
            }
          }
        }
      });

      try {
        androidEnv.document.querySelector('[data-view="settings"]').click();
        await new Promise(r => setTimeout(r, 30));

        const badge = androidEnv.document.getElementById('nativeNotifPermBadge');
        assert.ok(badge, `${label}: missing #nativeNotifPermBadge in Android mode`);
        assert.ok(
          (badge.textContent || '').includes('Doğrudan Kurulum Modu (Play Protect Uyumlu)'),
          `${label}: unexpected standard flavor badge text "${badge.textContent}"`
        );

        const settingsBtn = androidEnv.document.getElementById('nativeNotifSettingsBtn');
        assert.ok(settingsBtn, `${label}: missing #nativeNotifSettingsBtn`);
        settingsBtn.click();
        await new Promise(r => setTimeout(r, 25));
        assert.equal(openNotifSettingsCalls, 1, `${label}: clicking #nativeNotifSettingsBtn must call plugin.openNotificationListenerSettings()`);

        const toastText = androidEnv.document.getElementById('toastContainer')?.textContent || '';
        assert.ok(
          toastText.includes('Play Protect') && toastText.includes('MacroDroid'),
          `${label}: standard variant must show calm Play Protect + MacroDroid toast, got "${toastText}"`
        );
      } finally {
        androidEnv.cleanup();
      }
    }

    return `standard/full flavors, ${verifiedPngCount} mipmap PNGs, keep/monochrome XML, aapt2/DEX CI gates & standard UI flow verified`;
  });

  // 24. DEX-Clean Android source isolation, Custom Feed / SW / One-Click Auto-Update & v2.2.0 UI/UX
  await record('DEX-Clean Isolation, In-App Auto-Update & v2.2.0 UI/UX (#appUpdateBanner, 4-tab Settings, Q15 Income/Expense)', async () => {
    // A) Source-level DEX cleanliness: ButceProNotificationListener.kt moved out of src/main into src/full
    const legacyMainListener = path.join(ANDROID_SRC_DIR, 'main', 'java', 'com', 'butcepro', 'app', 'ButceProNotificationListener.kt');
    const fullListener = path.join(ANDROID_SRC_DIR, 'full', 'java', 'com', 'butcepro', 'app', 'ButceProNotificationListener.kt');
    assert.equal(fs.existsSync(legacyMainListener), false, 'src/main/.../ButceProNotificationListener.kt MUST be deleted for DEX-clean standard builds');
    assert.ok(fs.existsSync(fullListener), 'src/full/.../ButceProNotificationListener.kt must exist');

    const stdAndMainDirs = [
      path.join(ANDROID_SRC_DIR, 'main'),
      path.join(ANDROID_SRC_DIR, 'standard')
    ];
    const forbiddenSrcMarkers = [
      'NotificationListenerService',
      'ButceProNotificationListener',
      'NotificationManagerCompat',
      'com.garanti.cepsubesi',
      '3d secure',
      'ACTION_NOTIFICATION_LISTENER_SETTINGS',
      'enabled_notification_listeners',
      'ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS',
      'isIgnoringBatteryOptimizations'
    ];
    let scannedAndroidFiles = 0;
    for (const dir of stdAndMainDirs) {
      for (const f of collectFilesRecursive(dir, ['.kt', '.java', '.xml'])) {
        scannedAndroidFiles++;
        const raw = fs.readFileSync(f, 'utf8');
        const lower = raw.toLowerCase();
        const rel = path.relative(ROOT_DIR, f);
        for (const sym of forbiddenSrcMarkers) {
          assert.ok(
            !lower.includes(sym.toLowerCase()),
            `Forbidden DEX/PlayProtect marker "${sym}" found in ${rel}`
          );
        }
        assert.ok(!/\botp\b/i.test(raw), `Forbidden OTP token found in ${rel}`);
      }
    }

    // B) verifyStandardDexSecurityGate contract & synthetic ZIP scan
    const buildApkMod = await import(pathToFileURL(path.join(ROOT_DIR, 'scripts', 'build-apk.mjs')).href);
    assert.equal(typeof buildApkMod.verifyStandardDexSecurityGate, 'function');
    assert.ok(Array.isArray(buildApkMod.FORBIDDEN_STANDARD_DEX_SYMBOLS));
    for (const sym of [
      'ButceProNotificationListener',
      'NotificationListenerService',
      'ACTION_NOTIFICATION_LISTENER_SETTINGS',
      'enabled_notification_listeners',
      'ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS',
      'isIgnoringBatteryOptimizations',
      'com.garanti.cepsubesi',
      '3d secure',
      'REQUEST_INSTALL_PACKAGES'
    ]) {
      assert.ok(buildApkMod.FORBIDDEN_STANDARD_DEX_SYMBOLS.includes(sym), `FORBIDDEN_STANDARD_DEX_SYMBOLS missing ${sym}`);
    }

    // C) desktop/updater.cjs checkCustomFeed + preload.cjs autoInstallUpdate + electron-main.cjs IPC + sw-update-ready
    const updater = require(path.join(ROOT_DIR, 'desktop', 'updater.cjs'));
    assert.equal(typeof updater.checkCustomFeed, 'function', 'desktop/updater.cjs must export checkCustomFeed');
    const httpFeedRes = await updater.checkCustomFeed({ currentVersion: '2.2.0', feedUrl: 'http://example.com/latest.json' });
    assert.equal(httpFeedRes.status, 'error', 'checkCustomFeed must reject non-HTTPS URLs');

    const customAvail = await updater.checkGithubRelease({
      currentVersion: '2.2.0',
      feedUrl: 'https://updates.example.com/latest.json',
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        text: async () => JSON.stringify({
          version: 'v2.3.0',
          releaseName: 'BütçePro v2.3.0',
          notes: 'Otomatik güncelleme testi',
          htmlUrl: 'https://updates.example.com/releases/v2.3.0',
          assets: [
            { name: 'ButcePro-Setup-2.3.0.exe', size: 140000000, downloadUrl: 'https://updates.example.com/ButcePro-Setup-2.3.0.exe' }
          ]
        })
      })
    });
    assert.equal(customAvail.status, 'update-available');
    assert.equal(customAvail.latestVersion, '2.3.0');
    assert.equal(customAvail.assets[0]?.kind, 'setup');

    const customUpToDate = await updater.checkCustomFeed({
      currentVersion: '2.3.0',
      feedUrl: 'https://updates.example.com/latest.json',
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ version: '2.3.0', assets: [] })
      })
    });
    assert.equal(customUpToDate.status, 'up-to-date');

    const preloadSrc = fs.readFileSync(path.join(ROOT_DIR, 'desktop', 'preload.cjs'), 'utf8');
    assert.ok(preloadSrc.includes('autoInstallUpdate'), 'desktop/preload.cjs must expose autoInstallUpdate');
    const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'desktop', 'electron-main.cjs'), 'utf8');
    assert.ok(mainSrc.includes("ipcMain.handle('butcepro:auto-install-update'"), 'desktop/electron-main.cjs must implement butcepro:auto-install-update');
    assert.ok(mainSrc.includes('hasAutoInstallApi'), 'desktop/electron-main.cjs --smoke-test must report hasAutoInstallApi');

    // SW updatefound -> butcepro:sw-update-ready VM test
    const rtCode = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'native-runtime.js'), 'utf8');
    let updateFoundCb = null;
    const swEvents = [];
    const swWorker = {
      state: 'installing',
      _listeners: {},
      addEventListener(type, fn) { this._listeners[type] = fn; }
    };
    const swReg = {
      installing: swWorker,
      addEventListener(type, fn) { if (type === 'updatefound') updateFoundCb = fn; }
    };
    const swSandbox = {
      Date,
      Promise,
      Boolean,
      Array,
      String,
      Number,
      CustomEvent: function FakeSwEv(type, init) { this.type = type; this.detail = init?.detail; },
      setTimeout: () => 1,
      clearTimeout: () => {},
      requestAnimationFrame: (fn) => fn(),
      document: { readyState: 'complete', hidden: false, getElementById: () => null, querySelector: () => null, addEventListener: () => {} },
      navigator: {
        serviceWorker: {
          controller: { scriptURL: 'https://localhost/sw.js' },
          register: () => Promise.resolve(swReg),
          getRegistrations: async () => []
        }
      },
      location: { protocol: 'https:', hostname: 'localhost' },
      addEventListener: () => {},
      dispatchEvent: (ev) => { swEvents.push(ev); return true; }
    };
    swSandbox.window = swSandbox;
    vm.runInContext(rtCode, vm.createContext(swSandbox), { filename: 'native-runtime-sw-update.js' });
    await new Promise(r => setTimeout(r, 20));
    assert.equal(typeof updateFoundCb, 'function', 'native-runtime.js must attach updatefound listener on SW registration');
    updateFoundCb();
    swWorker.state = 'installed';
    swWorker._listeners.statechange?.();
    assert.ok(
      swEvents.some(e => e.type === 'butcepro:sw-update-ready' && e.detail?.ready === true),
      'native-runtime.js must dispatch butcepro:sw-update-ready when updated SW installs over active controller'
    );

    // D) E2E VM across kisisel_muhasebe.html & www/index.html: Q15 mode pills, 4-tab Settings, clean UI & #appUpdateBanner
    const htmlVariants = [['kisisel_muhasebe.html', html]];
    if (fs.existsSync(WWW_INDEX_PATH)) {
      htmlVariants.push(['www/index.html', fs.readFileSync(WWW_INDEX_PATH, 'utf8')]);
    }
    for (const [label, sourceContent] of htmlVariants) {
      let autoInstallCalls = 0;
      const env = createFakeBrowser(sourceContent, {
        onLine: true,
        desktop: {
          isDesktopExe: true,
          platform: 'win32',
          version: '8.0.0',
          syncWindowTheme: async () => ({ ok: true }),
          savePdfReport: async () => ({ ok: true }),
          openExternal: async () => ({ ok: true }),
          getDesktopSettings: async () => ({ autoStart: false, startHidden: true, closeToTray: true, autoCheckUpdates: true, feedUrl: '' }),
          setDesktopSettings: async (p) => ({ ok: true, settings: p }),
          getAppSigningInfo: async () => ({ isPackaged: true, status: 'Valid', signed: true, subject: 'CN=Vardenk' }),
          checkForUpdates: async () => ({
            ok: true,
            status: 'update-available',
            currentVersion: '8.0.0',
            latestVersion: '8.1.0',
            releaseNotes: 'v8.1.0 otomatik güncelleme',
            releasesUrl: 'https://github.com/TReaperTR/Vardenk/releases',
            assets: [
              {
                name: 'Vardenk-Setup-8.1.0.exe',
                size: 136000000,
                kind: 'setup',
                downloadUrl: 'https://github.com/TReaperTR/Vardenk/releases/download/v8.1.0/Vardenk-Setup-8.1.0.exe',
                apiAssetUrl: ''
              }
            ]
          }),
          autoInstallUpdate: async () => {
            autoInstallCalls++;
            return { ok: true, launched: true, filePath: 'C:\\Temp\\Vardenk-Setup-8.1.0.exe', sha256Verified: true, peVerified: true };
          },
          onDesktopAction: () => () => {},
          onDesktopSettingsChanged: () => () => {},
          onUpdateDownloadProgress: () => () => {},
          onUpdateStatus: () => () => {}
        }
      });

      try {
        // Quick15 Income/Expense mode pills without typing '+'
        const qIncBtn = env.document.getElementById('q15ModeIncome');
        const qExpBtn = env.document.getElementById('q15ModeExpense');
        assert.ok(qIncBtn && qExpBtn, `${label}: missing #q15ModeIncome / #q15ModeExpense`);
        qIncBtn.click();
        env.document.getElementById('q15Input').value = 'Danışmanlık 4200';
        env.document.getElementById('q15Form').dispatchEvent(new env.window.Event('submit'));
        await new Promise(r => setTimeout(r, 50));
        let stAfterInc = JSON.parse(env.localStorage.getItem('butcepro_state_v4'));
        assert.equal(stAfterInc.transactions[0]?.type, 'income', `${label}: #q15ModeIncome must record income without '+' prefix`);
        assert.equal(stAfterInc.transactions[0]?.amount, 4200);

        env.document.getElementById('q15ModeExpense').click();
        env.document.getElementById('q15Input').value = 'Kahve 180';
        env.document.getElementById('q15Form').dispatchEvent(new env.window.Event('submit'));
        await new Promise(r => setTimeout(r, 50));
        let stAfterExp = JSON.parse(env.localStorage.getItem('butcepro_state_v4'));
        assert.equal(stAfterExp.transactions[0]?.type, 'expense', `${label}: #q15ModeExpense must record expense`);
        assert.equal(stAfterExp.transactions[0]?.amount, 180);

        // 4-tab Settings & clean non-technical UI
        env.document.querySelector('[data-view="settings"]').click();
        await new Promise(r => setTimeout(r, 30));
        const settingsContainerHtml = env.document.getElementById('viewContainer')?.innerHTML || '';
        for (const oldJargon of ['apkGuideBox', 'toggleApkGuideBtn', 'npx cap sync', 'npm run sync:web']) {
          assert.ok(!settingsContainerHtml.includes(oldJargon), `${label}: Settings still contains old developer jargon: ${oldJargon}`);
        }
        const subTabsEl = env.document.getElementById('settingsSubTabs');
        assert.ok(subTabsEl, `${label}: missing #settingsSubTabs`);
        const updatesTabBtn = env.document.querySelector('[data-settings-tab="updates"]');
        const generalPanel = env.document.querySelector('[data-settings-panel="general"]');
        const updatesPanel = env.document.querySelector('[data-settings-panel="updates"]');
        assert.ok(updatesTabBtn && generalPanel && updatesPanel, `${label}: missing Settings tab button/panels`);
        updatesTabBtn.click();
        assert.ok(generalPanel.classList.contains('hidden'), `${label}: switching to updates tab must hide general panel`);
        assert.ok(!updatesPanel.classList.contains('hidden'), `${label}: switching to updates tab must show updates panel`);

        // #appUpdateBanner check & one-click autoInstallUpdate
        const updRes = await env.window.ButceProNativeBridge.checkUpdates();
        await new Promise(r => setTimeout(r, 65));
        assert.equal(updRes.status, 'update-available');
        const banner = env.document.getElementById('appUpdateBanner');
        const bannerTitle = env.document.getElementById('appUpdateBannerTitle');
        const installBtn = env.document.getElementById('bannerInstallUpdateBtn');
        assert.ok(banner && !banner.classList.contains('hidden'), `${label}: #appUpdateBanner must be visible when update-available`);
        assert.ok((bannerTitle?.textContent || '').includes('8.1.0'), `${label}: banner title must show v8.1.0`);
        assert.ok(installBtn, `${label}: missing #bannerInstallUpdateBtn`);
        installBtn.click();
        await new Promise(r => setTimeout(r, 25));
        assert.equal(autoInstallCalls, 1, `${label}: clicking #bannerInstallUpdateBtn must invoke ButceProDesktop.autoInstallUpdate()`);
      } finally {
        env.cleanup();
      }
    }

    return `${scannedAndroidFiles} src/main+standard files DEX-clean, checkCustomFeed/SW update, #appUpdateBanner, 4-tab Settings & Q15 Income/Expense verified`;
  });

  // 25. v2.4.0 / v2.3.0 2026 Bento UI/UX, Excel/Transactions Mobile Cards, Turkish Decimal Parser & Developer Memory
  await record('v2.4.0 2026 UI/UX, Mobile Cards, Turkish Decimal Parser (parseTrAmount), Double-Submit & Dev Memory', async () => {
    // A) Documentation, Rules & Developer Memory checks
    const changelog = fs.readFileSync(path.join(ROOT_DIR, 'CHANGELOG.md'), 'utf8');
    assert.ok(changelog.includes('## [2.4.0]') && changelog.includes('## [2.3.0]'), 'CHANGELOG.md must contain ## [2.4.0] and ## [2.3.0]');
    assert.equal(findDisallowedEmojis(changelog).length, 0, 'CHANGELOG.md must have 0 emojis');
    assert.ok(!/ButcePro-PC\.(bat|vbs)|\.vbs\b/i.test(changelog), 'CHANGELOG.md must not reference .bat/.vbs');

    const archDoc = fs.readFileSync(path.join(ROOT_DIR, 'docs', 'TECH_STACK_AND_ARCHITECTURE.md'), 'utf8');
    assert.ok(/v(?:2\.[4567]\.0|3\.0\.[01]|3\.[123]\.0|4\.[0-9]+\.0)/.test(archDoc) && archDoc.includes('SQLite'), 'docs/TECH_STACK_AND_ARCHITECTURE.md must document current architecture version and SQLite local-first strategy');
    assert.equal(findDisallowedEmojis(archDoc).length, 0, 'docs/TECH_STACK_AND_ARCHITECTURE.md must have 0 emojis');
    assert.ok(!/ButcePro-PC\.(bat|vbs)|\.vbs\b/i.test(archDoc), 'docs/TECH_STACK_AND_ARCHITECTURE.md must not reference .bat/.vbs');

    const agentsDoc = fs.readFileSync(path.join(ROOT_DIR, 'AGENTS.md'), 'utf8');
    for (const marker of ['Kişisel kullanım önceliği ve mağaza hazırlığı', 'npm run qa:ui-audit', 'CHANGELOG.md', 'docs/TECH_STACK_AND_ARCHITECTURE.md']) {
      assert.ok(agentsDoc.includes(marker), `AGENTS.md missing permanent marker: ${marker}`);
    }
    assert.match(agentsDoc, /2026 Modern UI\/UX\b[^\n]*ve mobil görünüm kuralı/, 'AGENTS.md missing permanent marker: 2026 Modern UI/UX ... ve mobil görünüm kuralı');

    const readmeDoc = fs.readFileSync(path.join(ROOT_DIR, 'README.md'), 'utf8');
    for (const marker of ['Vanilla JavaScript', 'Electron 45', 'Capacitor 7', 'Kotlin 2.0', 'React veya Java kullanılmamaktadır']) {
      assert.ok(readmeDoc.includes(marker), `README.md technology inventory missing marker: ${marker}`);
    }

    // B) Chromium --ui-audit infrastructure checks
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
    assert.equal(pkg.version, '8.0.0');
    assert.ok(pkg.scripts && pkg.scripts['qa:ui-audit'], 'package.json missing qa:ui-audit script');
    const preloadSrc = fs.readFileSync(path.join(ROOT_DIR, 'desktop', 'preload.cjs'), 'utf8');
    assert.match(preloadSrc, /version:\s*['"]8\.0\.0['"]/);
    const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'desktop', 'electron-main.cjs'), 'utf8');
    for (const marker of ['--ui-audit', 'IS_UI_AUDIT', 'mobile-390', 'desktop-1440', '[desktop-ui-audit]']) {
      assert.ok(mainSrc.includes(marker), `desktop/electron-main.cjs missing UI audit marker: ${marker}`);
    }
    const uiAuditRunnerPath = path.join(ROOT_DIR, 'scripts', 'run-ui-audit.mjs');
    assert.ok(fs.existsSync(uiAuditRunnerPath), 'Missing scripts/run-ui-audit.mjs');
    const uiAuditSrc = fs.readFileSync(uiAuditRunnerPath, 'utf8');
    runNodeCheck(uiAuditSrc, 'scripts/run-ui-audit.mjs');
    assert.equal(findDisallowedEmojis(uiAuditSrc).length, 0, 'scripts/run-ui-audit.mjs must have 0 emojis');

    // C) E2E VM across kisisel_muhasebe.html & www/index.html: 8 Excel sheets + mobile cards, filter toggle, TR decimals & double-submit
    const htmlVariants = [['kisisel_muhasebe.html', html]];
    if (fs.existsSync(WWW_INDEX_PATH)) {
      htmlVariants.push(['www/index.html', fs.readFileSync(WWW_INDEX_PATH, 'utf8')]);
    }
    for (const [label, sourceContent] of htmlVariants) {
      const env = createFakeBrowser(sourceContent, {
        onLine: true,
        innerWidth: 390,
        innerHeight: 844
      });

      try {
        // 1) Excel Tabloları across all 8 sheets + todayISO() + mobile cards + tools toggle
        env.document.querySelector('[data-view="sheets"]').click();
        const xlSheetIds = ['summary', 'transactions', 'categories', 'debts', 'assets', 'bills', 'goals_wish', 'live_market'];
        for (const sid of xlSheetIds) {
          const tabBtn = env.document.querySelector(`[data-xl-tab="${sid}"]`);
          assert.ok(tabBtn, `${label}: missing Excel tab button [data-xl-tab="${sid}"]`);
          tabBtn.click();
          assert.ok(env.document.getElementById('xlMobileCardList'), `${label}: missing #xlMobileCardList on sheet "${sid}"`);
          assert.ok(env.document.querySelector('table.xl-table'), `${label}: missing table.xl-table on sheet "${sid}"`);
          if (sid === 'transactions') {
            assert.ok(env.document.getElementById('xlQaDate')?.value, `${label}: transactions sheet #xlQaDate missing valid date`);
          }
        }
        assert.ok(env.document.getElementById('xlMobileViewToggle'), `${label}: missing #xlMobileViewToggle`);
        env.document.querySelector('#xlMobileViewToggle [data-xl-mob-mode="table"]').click();
        assert.ok(
          env.document.getElementById('xlMobileCardList').classList.contains('hidden'),
          `${label}: switching #xlMobileViewToggle to table must hide #xlMobileCardList`
        );
        env.document.querySelector('#xlMobileViewToggle [data-xl-mob-mode="cards"]').click();
        assert.ok(
          !env.document.getElementById('xlMobileCardList').classList.contains('hidden'),
          `${label}: switching #xlMobileViewToggle back to cards must show #xlMobileCardList`
        );
        const xlToolsBtn = env.document.getElementById('xlToolsToggleBtn');
        const xlToolsDrawer = env.document.getElementById('xlToolsDrawer');
        assert.ok(xlToolsBtn && xlToolsDrawer && xlToolsDrawer.classList.contains('hidden'), `${label}: #xlToolsDrawer must start collapsed`);
        xlToolsBtn.click();
        assert.ok(!xlToolsDrawer.classList.contains('hidden'), `${label}: clicking #xlToolsToggleBtn must open #xlToolsDrawer`);

        // 2) Gelir & Giderler: #txFilterToggleBtn, parseTrAmount, negative rejection & 300ms double-submit guard
        env.document.querySelector('[data-view="transactions"]').click();
        const txFilterBtn = env.document.getElementById('txFilterToggleBtn');
        const txFilterDrawer = env.document.getElementById('mobileTxFilterDrawer');
        assert.ok(txFilterBtn && txFilterDrawer, `${label}: missing #txFilterToggleBtn or #mobileTxFilterDrawer`);
        txFilterBtn.click();
        assert.equal(txFilterBtn.getAttribute('aria-expanded'), 'true', `${label}: #txFilterToggleBtn must toggle aria-expanded`);

        // Valid Turkish formatted thousand + comma decimal ("1.250,50" -> 1250.5) & 300ms double-submit throttle
        env.document.getElementById('iqType').value = 'expense';
        env.document.getElementById('iqTitle').value = 'Elektrik Faturası';
        env.document.getElementById('iqAmount').value = '1.250,50';
        env.document.getElementById('inlineQuickTxForm').dispatchEvent(new env.window.Event('submit'));
        await new Promise(r => setTimeout(r, 50));

        // Second immediate submit with identical payload (within 300ms window) must be ignored
        env.document.getElementById('iqTitle').value = 'Elektrik Faturası';
        env.document.getElementById('iqAmount').value = '1.250,50';
        env.document.getElementById('inlineQuickTxForm').dispatchEvent(new env.window.Event('submit'));
        await new Promise(r => setTimeout(r, 50));

        let st1 = JSON.parse(env.localStorage.getItem('butcepro_state_v4'));
        const elecMatches = (st1.transactions || []).filter(t => t.title === 'Elektrik Faturası');
        assert.equal(elecMatches.length, 1, `${label}: 300ms double-submit guard must block duplicate identical transaction`);
        assert.equal(elecMatches[0].amount, 1250.5, `${label}: parseTrAmount('1.250,50') must persist 1250.5`);

        // Comma decimal ("250,75" -> 250.75) on Quick15
        env.document.querySelector('[data-view="dashboard"]').click();
        env.document.getElementById('q15ModeExpense').click();
        env.document.getElementById('q15Input').value = 'Eczane 250,75';
        env.document.getElementById('q15Form').dispatchEvent(new env.window.Event('submit'));
        await new Promise(r => setTimeout(r, 50));
        let st2 = JSON.parse(env.localStorage.getItem('butcepro_state_v4'));
        assert.equal(st2.transactions[0]?.amount, 250.75, `${label}: Quick15 'Eczane 250,75' must persist 250.75`);

        // Negative / invalid amount rejection on #inlineQuickTxForm
        const beforeRejectCount = st2.transactions.length;
        env.document.querySelector('[data-view="transactions"]').click();
        env.document.getElementById('iqTitle').value = 'Hatalı Kayıt';
        env.document.getElementById('iqAmount').value = '-99,50';
        env.document.getElementById('inlineQuickTxForm').dispatchEvent(new env.window.Event('submit'));
        await new Promise(r => setTimeout(r, 30));
        let stAfterNeg = JSON.parse(env.localStorage.getItem('butcepro_state_v4'));
        assert.equal(stAfterNeg.transactions.length, beforeRejectCount, `${label}: negative amount '-99,50' must be rejected`);
      } finally {
        env.cleanup();
      }
    }

    return 'CHANGELOG/TECH_STACK/AGENTS/README, --ui-audit infra, 8 Excel mobile sheets, #txFilterToggleBtn, TR decimals & double-submit guard verified';
  });

  // 26. v2.4.0 Progressive Disclosure, .bp-form-drawer Drawers & Mutual Exclusion across all 15 secondary forms
  await record('v2.4.0 Progressive Disclosure: 15 .bp-form-drawer forms hidden by default, toggle/cancel & mutual exclusion', () => {
    const htmlVariants = [['kisisel_muhasebe.html', html]];
    if (fs.existsSync(WWW_INDEX_PATH)) {
      htmlVariants.push(['www/index.html', fs.readFileSync(WWW_INDEX_PATH, 'utf8')]);
    }

    const secondaryFormSpecs = [
      ['addWalletForm', 'toggleAddWalletBtn'],
      ['walletTransferForm', 'toggleWalletTransferBtn'],
      ['addInvForm', 'toggleAddInvDrawerBtn'],
      ['addCardForm', 'toggleAddCardBtn'],
      ['addInstallmentForm', 'toggleAddInstDrawerBtn'],
      ['addDebtForm', 'toggleAddDebtDrawerBtn'],
      ['addSubForm', 'toggleAddSubBtn'],
      ['addPresetForm', 'toggleAddPresetDrawerBtn'],
      ['addCustomMerchantForm', 'toggleAddCustomMerchantBtn'],
      ['addBillForm', 'toggleAddBillDrawerBtn'],
      ['addWishForm', 'toggleAddWishDrawerBtn'],
      ['addSfForm', 'toggleAddSfDrawerBtn'],
      ['addGoalForm', 'toggleAddGoalDrawerBtn'],
      ['addCatForm', 'toggleAddCatDrawerBtn'],
      ['xlQuickAddTxForm', 'xlToggleQuickAddBtn']
    ];

    // A) Source / CSS / Documentation checks
    const agentsDoc = fs.readFileSync(path.join(ROOT_DIR, 'AGENTS.md'), 'utf8');
    for (const marker of ['Progresif Görünüm / İstekle Açılan Formlar', '.bp-form-drawer', '.bp-field-label']) {
      assert.ok(agentsDoc.includes(marker), `AGENTS.md missing v2.4.0 progressive drawer marker: ${marker}`);
    }
    const changelogDoc = fs.readFileSync(path.join(ROOT_DIR, 'CHANGELOG.md'), 'utf8');
    assert.ok(changelogDoc.includes('## [2.4.0]'), 'CHANGELOG.md missing ## [2.4.0]');
    const archDoc = fs.readFileSync(path.join(ROOT_DIR, 'docs', 'TECH_STACK_AND_ARCHITECTURE.md'), 'utf8');
    assert.ok(/v(?:2\.[4567]\.0|3\.0\.[01]|3\.[123]\.0)/.test(archDoc) && archDoc.includes('.bp-form-drawer') && archDoc.includes('.bp-field-label'), 'TECH_STACK_AND_ARCHITECTURE.md missing progressive drawer architecture');

    for (const [label, src] of htmlVariants) {
      for (const cssMarker of ['.bp-form-drawer', '.bp-form-drawer.hidden', '.bp-field-label']) {
        assert.ok(src.includes(cssMarker), `${label}: missing CSS rule ${cssMarker}`);
      }
      const wideFormMatches = [...src.matchAll(/<form\b[^>]*\blg:grid-cols-[67]\b[^>]*>/gi)];
      assert.equal(wideFormMatches.length, 0, `${label}: dense 6-7 col <form> strips (lg:grid-cols-6/7) must be eliminated`);

      for (const [formId, btnId] of secondaryFormSpecs) {
        const formTagRx = new RegExp(`<form\\b[^>]*\\bid=["']${formId}["'][^>]*>`, 'i');
        const formTagMatch = src.match(formTagRx);
        assert.ok(formTagMatch, `${label}: missing <form id="${formId}">`);
        const formTag = formTagMatch[0];
        assert.ok(formTag.includes('bp-form-drawer'), `${label}: #${formId} must use .bp-form-drawer`);
        assert.ok(/\bhidden\b/.test(formTag), `${label}: #${formId} must start hidden by default`);
        assert.ok(!/\bsm:(?:grid|block)\b/.test(formTag), `${label}: #${formId} must NOT force sm:grid/sm:block`);

        const btnTagRx = new RegExp(`<button\\b[^>]*\\bid=["']${btnId}["'][^>]*>`, 'i');
        const btnTagMatch = src.match(btnTagRx);
        assert.ok(btnTagMatch, `${label}: missing toggle <button id="${btnId}">`);
        assert.ok(!/\bsm:hidden\b/.test(btnTagMatch[0]), `${label}: #${btnId} must NOT use sm:hidden`);
      }
    }

    // B) E2E VM drawer open/close/cancel, mutual exclusion & primary form visibility
    function assertDrawerLifecycle(env, label, btnId, formId) {
      const btn = env.document.getElementById(btnId);
      const frm = env.document.getElementById(formId);
      assert.ok(btn && frm, `${label}: missing #${btnId} or #${formId}`);
      assert.ok(frm.classList.contains('hidden'), `${label}: #${formId} must start .hidden`);
      assert.equal(btn.getAttribute('aria-expanded'), 'false', `${label}: #${btnId} must start aria-expanded="false"`);

      btn.click();
      assert.ok(!frm.classList.contains('hidden'), `${label}: clicking #${btnId} must open #${formId}`);
      assert.equal(btn.getAttribute('aria-expanded'), 'true', `${label}: #${btnId} must set aria-expanded="true" on open`);

      const cancelBtn = frm.querySelector('[data-drawer-cancel]');
      assert.ok(cancelBtn, `${label}: #${formId} must have a [data-drawer-cancel] button`);
      cancelBtn.click();
      assert.ok(frm.classList.contains('hidden'), `${label}: clicking cancel inside #${formId} must hide it`);
      assert.equal(btn.getAttribute('aria-expanded'), 'false', `${label}: cancel must reset #${btnId} aria-expanded="false"`);
    }

    for (const [label, src] of htmlVariants) {
      const env = createFakeBrowser(src, { onLine: true, innerWidth: 1440, innerHeight: 900 });
      try {
        // Primary forms remain directly accessible
        const q15Form = env.document.getElementById('q15Form');
        assert.ok(q15Form && !q15Form.classList.contains('hidden'), `${label}: primary #q15Form must stay accessible`);
        env.document.querySelector('[data-view="transactions"]').click();
        const iqForm = env.document.getElementById('inlineQuickTxForm');
        const iqToggle = env.document.getElementById('txQuickAddToggleBtn');
        assert.ok(iqForm && iqToggle && iqForm.classList.contains('hidden'), `${label}: v5.2.0 #inlineQuickTxForm must stay in DOM and start .hidden`);
        iqToggle.click();
        assert.ok(!env.document.getElementById('inlineQuickTxForm').classList.contains('hidden'), `${label}: #txQuickAddToggleBtn must open #inlineQuickTxForm`);
        env.document.getElementById('txQuickAddCloseBtn').click();
        assert.ok(env.document.getElementById('inlineQuickTxForm').classList.contains('hidden'), `${label}: #txQuickAddCloseBtn must close #inlineQuickTxForm`);

        // 1-3: Investments (addWalletForm <-> walletTransferForm <-> addInvForm mutual exclusion)
        env.document.querySelector('[data-view="investments"]').click();
        for (const [fId, bId] of [['addWalletForm', 'toggleAddWalletBtn'], ['walletTransferForm', 'toggleWalletTransferBtn'], ['addInvForm', 'toggleAddInvDrawerBtn']]) {
          const fEl = env.document.getElementById(fId);
          const bEl = env.document.getElementById(bId);
          assert.ok(fEl && bEl && fEl.classList.contains('hidden'), `${label}: Investments #${fId} must start .hidden`);
        }
        env.document.getElementById('toggleAddWalletBtn').click();
        assert.ok(!env.document.getElementById('addWalletForm').classList.contains('hidden'));
        env.document.getElementById('toggleWalletTransferBtn').click();
        assert.ok(!env.document.getElementById('walletTransferForm').classList.contains('hidden'), `${label}: #walletTransferForm must open`);
        assert.ok(env.document.getElementById('addWalletForm').classList.contains('hidden'), `${label}: #addWalletForm must close via mutual exclusion`);
        env.document.getElementById('toggleAddInvDrawerBtn').click();
        assert.ok(!env.document.getElementById('addInvForm').classList.contains('hidden'), `${label}: #addInvForm must open`);
        assert.ok(env.document.getElementById('walletTransferForm').classList.contains('hidden'), `${label}: #walletTransferForm must close via mutual exclusion`);
        env.document.getElementById('addInvForm').querySelector('[data-drawer-cancel]').click();
        assert.ok(env.document.getElementById('addInvForm').classList.contains('hidden'));

        // 4-5: Cards & Installments (addCardForm <-> addInstallmentForm mutual exclusion)
        env.document.querySelector('[data-view="installments"]').click();
        assert.ok(env.document.getElementById('addCardForm').classList.contains('hidden'));
        assert.ok(env.document.getElementById('addInstallmentForm').classList.contains('hidden'));
        env.document.getElementById('toggleAddCardBtn').click();
        assert.ok(!env.document.getElementById('addCardForm').classList.contains('hidden'));
        env.document.getElementById('toggleAddInstDrawerBtn').click();
        assert.ok(!env.document.getElementById('addInstallmentForm').classList.contains('hidden'));
        assert.ok(env.document.getElementById('addCardForm').classList.contains('hidden'), `${label}: #addCardForm must close via mutual exclusion`);
        env.document.getElementById('addInstallmentForm').querySelector('[data-drawer-cancel]').click();
        assert.ok(env.document.getElementById('addInstallmentForm').classList.contains('hidden'));

        // 6: Personal Debts
        env.document.querySelector('[data-inst-tab="debts"]').click();
        assertDrawerLifecycle(env, label, 'toggleAddDebtDrawerBtn', 'addDebtForm');

        // 7-9: Merchants & Subscriptions (addSubForm <-> addPresetForm <-> addCustomMerchantForm mutual exclusion)
        env.document.querySelector('[data-view="merchants"]').click();
        for (const fId of ['addSubForm', 'addPresetForm', 'addCustomMerchantForm']) {
          assert.ok(env.document.getElementById(fId).classList.contains('hidden'), `${label}: Merchants #${fId} must start .hidden`);
        }
        env.document.getElementById('toggleAddSubBtn').click();
        assert.ok(!env.document.getElementById('addSubForm').classList.contains('hidden'));
        env.document.getElementById('toggleAddPresetDrawerBtn').click();
        assert.ok(!env.document.getElementById('addPresetForm').classList.contains('hidden'));
        assert.ok(env.document.getElementById('addSubForm').classList.contains('hidden'), `${label}: #addSubForm must close via mutual exclusion`);
        env.document.getElementById('toggleAddCustomMerchantBtn').click();
        assert.ok(!env.document.getElementById('addCustomMerchantForm').classList.contains('hidden'));
        assert.ok(env.document.getElementById('addPresetForm').classList.contains('hidden'), `${label}: #addPresetForm must close via mutual exclusion`);
        env.document.getElementById('toggleAddCustomMerchantBtn').click();
        assert.ok(env.document.getElementById('addCustomMerchantForm').classList.contains('hidden'));

        // 10-14: Calendar Bills, Wishlist, Planning Yearly & Goals, Categories
        env.document.querySelector('[data-view="calendar"]').click();
        assertDrawerLifecycle(env, label, 'toggleAddBillDrawerBtn', 'addBillForm');

        env.document.querySelector('[data-view="wishlist"]').click();
        assertDrawerLifecycle(env, label, 'toggleAddWishDrawerBtn', 'addWishForm');

        env.document.querySelector('[data-view="planning"]').click();
        env.document.querySelector('[data-plan-tab="yearly"]').click();
        assertDrawerLifecycle(env, label, 'toggleAddSfDrawerBtn', 'addSfForm');
        env.document.querySelector('[data-plan-tab="goals"]').click();
        assertDrawerLifecycle(env, label, 'toggleAddGoalDrawerBtn', 'addGoalForm');

        env.document.querySelector('[data-view="categories"]').click();
        assertDrawerLifecycle(env, label, 'toggleAddCatDrawerBtn', 'addCatForm');

        // 15: Excel transactions quick-add drawer
        env.document.querySelector('[data-view="sheets"]').click();
        env.document.querySelector('[data-xl-tab="transactions"]').click();
        assertDrawerLifecycle(env, label, 'xlToggleQuickAddBtn', 'xlQuickAddTxForm');
      } finally {
        env.cleanup();
      }
    }

    return '15 secondary .bp-form-drawer forms hidden by default, toggle/cancel, mutual exclusion, 0 lg:grid-cols-6/7 & primary bars verified';
  });

  // 27. v2.5.0 Vardenk Taslak 1 Zümrüt Denge Brand, Multi-Platform Icons & Zero-Data-Loss Continuity
  await record('v2.5.0 Vardenk Brand: Taslak 1 Zumrut Denge icons/SVGs, Android/Windows config, Play-Protect APK selector & Option 2 continuity', async () => {
    // A) SVG / HTML / Manifest / Privacy brand & Taslak 1 vector checks
    const iconSvg = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'icon.svg'), 'utf8');
    const manifestRaw = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'manifest.json'), 'utf8');
    const privacyRaw = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'privacy.html'), 'utf8');
    const manifest = JSON.parse(manifestRaw);
    assert.equal(manifest.name, 'Vardenk — Kişisel Finans', 'manifest.json name must be Vardenk — Kişisel Finans');
    assert.equal(manifest.short_name, 'Vardenk', 'manifest.json short_name must be Vardenk');
    assert.equal(manifest.background_color, '#0B0F17', 'manifest.json background_color must be #0B0F17');
    assert.ok(!manifestRaw.includes('BütçePro'), 'manifest.json must not contain BütçePro');
    assert.ok(privacyRaw.includes('Vardenk') && privacyRaw.includes('#10B981') && privacyRaw.includes('M 32,48'), 'web-mobile/privacy.html missing Vardenk/Taslak 1 branding');
    assert.ok(!privacyRaw.includes('BütçePro'), 'web-mobile/privacy.html must not contain BütçePro');

    for (const marker of ['#111827', '#10B981', '#34D399', 'M 32,48', 'M 126,48', 'M 64.7,118.8']) {
      assert.ok(iconSvg.includes(marker), `web-mobile/icon.svg missing Taslak 1 marker: ${marker}`);
    }
    for (const [name, txt] of [['kisisel_muhasebe.html', html], ...(fs.existsSync(WWW_INDEX_PATH) ? [['www/index.html', fs.readFileSync(WWW_INDEX_PATH, 'utf8')]] : [])]) {
      for (const marker of ['Vardenk', '#10B981', '#34D399', 'M 32,48']) {
        assert.ok(txt.includes(marker), `${name} missing Taslak 1 marker: ${marker}`);
      }
      const titleM = txt.match(/<title>([^<]*)<\/title>/i);
      assert.equal(titleM && titleM[1].trim(), 'Vardenk — Kişisel Finans', `${name} <title> must be Vardenk — Kişisel Finans`);
      assert.ok(!titleM[1].includes('BütçePro'), `${name} <title> still references BütçePro`);
      assert.ok(txt.includes('href="data:image/svg+xml,'), `${name} missing offline data-URI SVG favicon`);
      assert.ok(txt.includes('.bp-brand-badge') && txt.includes('html:not(.dark) .bp-brand-badge'), `${name} missing light/dark .bp-brand-badge CSS`);
    }

    // B) Multi-frame ICO (16/32/48/256) + 3 web PNGs + 15 Android mipmap PNGs
    const icoFiles = [path.join(WEB_MOBILE_DIR, 'icons', 'butcepro.ico')];
    if (fs.existsSync(WWW_DIR)) {
      icoFiles.push(path.join(WWW_DIR, 'icons', 'butcepro.ico'), path.join(WWW_DIR, 'favicon.ico'));
    }
    for (const icoFile of icoFiles) {
      assert.ok(fs.existsSync(icoFile), `Missing ICO file: ${path.relative(ROOT_DIR, icoFile)}`);
      const buf = fs.readFileSync(icoFile);
      assert.ok(buf.length >= 64 && buf.readUInt16LE(0) === 0 && buf.readUInt16LE(2) === 1, `Invalid ICO header: ${icoFile}`);
      const frameCount = buf.readUInt16LE(4);
      assert.ok(frameCount >= 4, `ICO must contain >= 4 frames (16/32/48/256), got ${frameCount}`);
      const widths = new Set();
      for (let i = 0; i < frameCount; i++) {
        const wByte = buf[6 + i * 16];
        widths.add(wByte === 0 ? 256 : wByte);
      }
      for (const expectedW of [16, 32, 48, 256]) {
        assert.ok(widths.has(expectedW), `${path.basename(icoFile)} missing ${expectedW}px frame (found: ${[...widths].join(',')})`);
      }
    }

    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    let verifiedPngs = 0;
    for (const [relPng, dim] of [
      ['web-mobile/icons/icon-192.png', 192],
      ['web-mobile/icons/icon-512.png', 512],
      ['web-mobile/icons/icon-maskable-512.png', 512]
    ]) {
      const p = path.join(ROOT_DIR, relPng);
      const buf = fs.readFileSync(p);
      assert.ok(buf.subarray(0, 8).equals(pngMagic), `${relPng} invalid PNG signature`);
      assert.equal(buf.readUInt32BE(16), dim, `${relPng} width mismatch`);
      assert.equal(buf.readUInt32BE(20), dim, `${relPng} height mismatch`);
      verifiedPngs++;
    }
    for (const [dirName, legDim, fgDim] of [
      ['mipmap-mdpi', 48, 108],
      ['mipmap-hdpi', 72, 162],
      ['mipmap-xhdpi', 96, 216],
      ['mipmap-xxhdpi', 144, 324],
      ['mipmap-xxxhdpi', 192, 432]
    ]) {
      for (const [fn, dim] of [['ic_launcher.png', legDim], ['ic_launcher_round.png', legDim], ['ic_launcher_foreground.png', fgDim]]) {
        const buf = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'main', 'res', dirName, fn));
        assert.ok(buf.subarray(0, 8).equals(pngMagic), `${dirName}/${fn} invalid PNG signature`);
        assert.equal(buf.readUInt32BE(16), dim);
        assert.equal(buf.readUInt32BE(20), dim);
        verifiedPngs++;
      }
    }
    assert.equal(verifiedPngs, 18, `Expected 18 verified PNGs (3 web + 15 Android), got ${verifiedPngs}`);

    // C) Android XML resources + Option 2 compatibility markers
    const stringsXml = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'main', 'res', 'values', 'strings.xml'), 'utf8');
    for (const marker of [
      '<string name="app_name">Vardenk</string>',
      '<string name="title_activity_main">Vardenk</string>',
      '<string name="package_name">com.butcepro.app</string>',
      '<string name="custom_url_scheme">com.butcepro.app</string>',
      '<string name="notification_listener_label">Vardenk Banka Bildirim Dinleyici</string>',
      '<string name="widget_name">Vardenk Finans Özeti</string>'
    ]) {
      assert.ok(stringsXml.includes(marker), `strings.xml missing marker: ${marker}`);
    }
    const colorsXml = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'main', 'res', 'values', 'colors.xml'), 'utf8');
    for (const hex of ['#10B981', '#0B0F17', '#34D399']) {
      assert.ok(colorsXml.includes(hex), `colors.xml missing hex: ${hex}`);
    }
    for (const [xmlRel, markers] of [
      ['drawable/ic_launcher_foreground.xml', ['#10B981', '#34D399', 'M 29.68,35.76', 'M 65.40,35.76', 'M 42.11,62.66']],
      ['drawable-v24/ic_launcher_foreground.xml', ['#10B981', '#34D399', 'M 29.68,35.76', 'M 65.40,35.76']],
      ['drawable/ic_splash_logo.xml', ['#10B981', '#34D399', 'M 29.68,35.76']],
      ['drawable/splash.xml', ['#0B0F17', '#10B981', '#34D399', 'M 148.0,156.0', 'M 195.0,156.0']],
      ['drawable/ic_widget_logo.xml', ['#10B981', '#34D399', 'M 32,48', 'M 126,48', 'M 64.7,118.8']]
    ]) {
      const xmlBody = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'main', 'res', xmlRel), 'utf8');
      for (const m of markers) {
        assert.ok(xmlBody.includes(m), `${xmlRel} missing Taslak 1 marker: ${m}`);
      }
    }

    // D) Package, Capacitor, Electron, Updater & Option 2 continuity
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
    assert.equal(pkg.name, 'butcepro-mobile', 'Option 2 continuity: package.json name must stay butcepro-mobile');
    assert.equal(pkg.version, '8.0.0', 'package.json version must be 8.0.0');
    const capCfg = fs.readFileSync(path.join(ROOT_DIR, 'capacitor.config.ts'), 'utf8');
    assert.ok(capCfg.includes("appId: 'com.butcepro.app'") && capCfg.includes("appName: 'Vardenk'"), 'capacitor.config.ts must preserve com.butcepro.app and set Vardenk');
    const eb = fs.readFileSync(path.join(ROOT_DIR, 'electron-builder.yml'), 'utf8');
    for (const marker of ['appId: com.butcepro.desktop', 'productName: Vardenk', 'executableName: Vardenk', 'web-mobile/icons/butcepro.ico']) {
      assert.ok(eb.includes(marker), `electron-builder.yml missing marker: ${marker}`);
    }
    const updater = require(path.join(ROOT_DIR, 'desktop', 'updater.cjs'));
    assert.equal(updater.classifyReleaseAsset('Vardenk-Setup-8.0.0.exe'), 'setup');
    assert.equal(updater.classifyReleaseAsset('Vardenk-8.0.0-Portable.exe'), 'portable');
    assert.equal(updater.classifyReleaseAsset('Vardenk-android.apk'), 'apk');
    assert.equal(updater.classifyReleaseAsset('Vardenk-full.apk'), 'apk');
    assert.equal(updater.classifyReleaseAsset('SHA256SUMS.txt'), 'checksums');

    // E) E2E VM: UI brand purity + Android updater prefers Vardenk-android.apk over Vardenk-full.apk
    const htmlVariants = [['kisisel_muhasebe.html', html]];
    if (fs.existsSync(WWW_INDEX_PATH)) {
      htmlVariants.push(['www/index.html', fs.readFileSync(WWW_INDEX_PATH, 'utf8')]);
    }
    for (const [label, sourceContent] of htmlVariants) {
      const openedUrls = [];
      const mockReleaseFetch = async (url) => {
        if (String(url).includes('/releases/latest')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              tag_name: 'v8.1.0',
              name: 'Vardenk v8.1.0',
              body: 'Play Protect uyumlu sürüm testi',
              published_at: '2026-12-02T10:00:00Z',
              html_url: 'https://github.com/TReaperTR/Vardenk/releases/tag/v8.1.0',
              assets: [
                {
                  id: 1,
                  name: 'Vardenk-full.apk',
                  size: 1520000,
                  browser_download_url: 'https://github.com/TReaperTR/Vardenk/releases/download/v8.1.0/Vardenk-full.apk'
                },
                {
                  id: 2,
                  name: 'Vardenk-Setup-8.1.0.exe',
                  size: 135000000,
                  browser_download_url: 'https://github.com/TReaperTR/Vardenk/releases/download/v8.1.0/Vardenk-Setup-8.1.0.exe'
                },
                {
                  id: 3,
                  name: 'Vardenk-android.apk',
                  size: 1500000,
                  browser_download_url: 'https://github.com/TReaperTR/Vardenk/releases/download/v8.1.0/Vardenk-android.apk'
                }
              ]
            })
          };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      };
      const env = createFakeBrowser(sourceContent, {
        onLine: true,
        innerWidth: 390,
        innerHeight: 844,
        fetch: mockReleaseFetch,
        capacitor: {
          isNativePlatform: () => true,
          getPlatform: () => 'android',
          Plugins: {
            ButceProNative: {
              getPermissionsStatus: async () => ({
                notificationListenerEnabled: false,
                notificationListenerSupported: false,
                distributionFlavor: 'standard',
                batteryOptimizationIgnored: false,
                cameraGranted: false,
                pendingNotificationCount: 0
              }),
              openExternalUrl: async ({ url }) => {
                openedUrls.push(url);
                return { ok: true };
              }
            }
          }
        }
      });

      try {
        assert.ok(env.document.title === 'Genel Bakış | Vardenk' && !env.document.title.includes('BütçePro'), `${label}: document.title mismatch (got "${env.document.title}")`);
        const mobTitle = env.document.getElementById('mobileHeaderTitle')?.textContent?.trim() || '';
        const sidebarH1 = env.document.querySelector('#sidebar h1')?.textContent?.trim() || '';
        assert.equal(mobTitle, 'Vardenk', `${label}: #mobileHeaderTitle on dashboard must be Vardenk`);
        assert.equal(sidebarH1, 'Vardenk', `${label}: #sidebar h1 must be Vardenk`);
        assert.ok(!mobTitle.includes('BütçePro') && !sidebarH1.includes('BütçePro'), `${label}: visible header/sidebar still shows BütçePro`);

        const updRes = await env.window.ButceProNativeBridge.checkUpdates();
        await new Promise(r => setTimeout(r, 40));
        assert.equal(updRes.status, 'update-available', `${label}: Android checkUpdates() should find v8.1.0`);
        const banner = env.document.getElementById('appUpdateBanner');
        const bannerSub = env.document.getElementById('appUpdateBannerSub')?.textContent || '';
        assert.ok(banner && !banner.classList.contains('hidden'), `${label}: #appUpdateBanner must open on Android update-available`);
        assert.ok(bannerSub.includes('Vardenk-android.apk') && !bannerSub.includes('Vardenk-full.apk'), `${label}: Android banner must prefer Vardenk-android.apk over Vardenk-full.apk, got "${bannerSub}"`);

        const installBtn = env.document.getElementById('bannerInstallUpdateBtn');
        assert.ok(installBtn, `${label}: missing #bannerInstallUpdateBtn`);
        installBtn.click();
        await new Promise(r => setTimeout(r, 40));
        assert.equal(openedUrls.length, 1, `${label}: clicking #bannerInstallUpdateBtn on Android must invoke openExternalUrl`);
        assert.ok(openedUrls[0].endsWith('/Vardenk-android.apk'), `${label}: Android update URL must point to Vardenk-android.apk, got ${openedUrls[0]}`);
      } finally {
        env.cleanup();
      }
    }

    // F) Documentation v2.5.0 + 0 emojis across all 8 .md files
    const changelogDoc = fs.readFileSync(path.join(ROOT_DIR, 'CHANGELOG.md'), 'utf8');
    assert.ok(changelogDoc.includes('## [2.5.0]'), 'CHANGELOG.md missing ## [2.5.0]');
    for (const relDoc of [
      'AGENTS.md',
      'CLAUDE.md',
      'README.md',
      'CHANGELOG.md',
      'docs/TECH_STACK_AND_ARCHITECTURE.md',
      'docs/ROADMAP.md',
      'docs/PLAY_STORE_CHECKLIST.md',
      'docs/PRIVACY_POLICY.md'
    ]) {
      const txt = fs.readFileSync(path.join(ROOT_DIR, relDoc), 'utf8');
      assert.equal(findDisallowedEmojis(txt).length, 0, `${relDoc} must contain 0 Unicode emojis`);
      assert.ok(txt.includes('Vardenk'), `${relDoc} must mention Vardenk`);
    }

    return `Taslak 1 Zumrut Denge, 4-frame ICO, ${verifiedPngs} PNGs, Option 2 continuity, Android Vardenk-android.apk priority & 8 zero-emoji docs verified`;
  });

  // 28. v2.6.0 Direct Real-Time Sync, VardenkLocalDB IndexedDB & 3-Layer Uninstall-Proof Vault
  await record('v2.6.0 Sync & Recovery Vault: desktop/vault.cjs unit tests, permissionless MediaStore Android vault, IndexedDB vardenk_db_v1 & E2E auto-recovery', async () => {
    // A) desktop/vault.cjs syntax, zero-emoji & isolated temp-dir unit test
    const vaultModPath = path.join(ROOT_DIR, 'desktop', 'vault.cjs');
    assert.ok(fs.existsSync(vaultModPath), 'Missing desktop/vault.cjs');
    const vaultModSrc = fs.readFileSync(vaultModPath, 'utf8');
    runNodeCheck(vaultModSrc, 'desktop/vault.cjs');
    assert.equal(findDisallowedEmojis(vaultModSrc).length, 0, 'desktop/vault.cjs must have 0 emojis');
    assert.equal([...vaultModSrc.matchAll(/(?<![a-zA-Z0-9_$.])(?:alert|confirm|prompt)\s*\(/g)].length, 0, 'desktop/vault.cjs must have 0 dialogs');

    const vault = require(vaultModPath);
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vardenk-vault-qa-'));
    try {
      const vaultDir = vault.resolveVaultDir(tmpRoot);
      assert.equal(vaultDir, path.join(tmpRoot, 'Vardenk-Yedekler'));
      fs.mkdirSync(vaultDir, { recursive: true });

      // Seed 16 older daily files -> writing today's backup must prune daily files down to 14
      const seedPayload = JSON.stringify({
        categories: [{ id: 'cat-1', name: 'Market' }],
        transactions: [{ id: 'tx-seed', title: 'Test', amount: 120, type: 'expense', catId: 'cat-1', date: '2026-10-01' }],
        isSampleData: false,
        _updatedAt: 1730000000000
      });
      for (let d = 1; d <= 16; d++) {
        fs.writeFileSync(path.join(vaultDir, `vardenk-2026-10-${String(d).padStart(2, '0')}.json`), seedPayload, 'utf8');
      }

      const dirtyState = {
        categories: [{ id: 'cat-1', name: 'Maaş' }],
        transactions: [{ id: 'tx-live-1', title: 'Gelir', amount: 45000, type: 'income', catId: 'cat-1', date: '2026-11-23' }],
        isSampleData: false,
        _updatedAt: 1732360000000,
        token: 'ghp_SECRET_SHOULD_BE_STRIPPED',
        githubToken: 'ghp_SECRET_2',
        syncToken: 'ghp_SECRET_3',
        syncConfig: { token: 'ghp_NESTED_SECRET', gistId: 'g123' },
        settings: { token: 'ghp_DEEP_SECRET', currency: 'TRY' }
      };
      const wRes = vault.writeVaultBackup(vaultDir, { stateJson: JSON.stringify(dirtyState), reason: 'auto' });
      assert.equal(wRes.ok, true, `writeVaultBackup failed: ${wRes.reason}`);
      assert.ok(fs.existsSync(wRes.filePath), 'vardenk-latest.json must exist after writeVaultBackup');
      assert.ok(fs.existsSync(wRes.dailyPath), 'daily vardenk-YYYY-MM-DD.json must exist after writeVaultBackup');

      const latestDiskRaw = fs.readFileSync(wRes.filePath, 'utf8');
      for (const secretStr of ['ghp_SECRET_SHOULD_BE_STRIPPED', 'ghp_SECRET_2', 'ghp_SECRET_3', 'ghp_NESTED_SECRET', 'ghp_DEEP_SECRET', 'syncConfig', 'githubToken', 'syncToken']) {
        assert.ok(!latestDiskRaw.includes(secretStr), `Vault file leaked secret field/value: ${secretStr}`);
      }
      const leftoverTmp = fs.readdirSync(vaultDir).filter(f => f.includes('.tmp.'));
      assert.equal(leftoverTmp.length, 0, 'Atomic write left .tmp file behind');

      const dailyFilesAfter = fs.readdirSync(vaultDir).filter(f => /^vardenk-\d{4}-\d{2}-\d{2}\.json$/.test(f));
      assert.equal(dailyFilesAfter.length, 14, `Expected max 14 daily vault files after prune, got ${dailyFilesAfter.length}`);

      // Pre-reset backups: write 6 -> max 5 retained
      for (let i = 0; i < 6; i++) {
        const preRes = vault.writeVaultBackup(vaultDir, { stateJson: JSON.stringify(dirtyState), reason: 'pre-reset' });
        assert.equal(preRes.ok, true);
      }
      const preResetFiles = fs.readdirSync(vaultDir).filter(f => /^vardenk-pre-reset-.*\.json$/.test(f));
      assert.equal(preResetFiles.length, 5, `Expected max 5 pre-reset backups retained, got ${preResetFiles.length}`);

      // Corrupt vardenk-latest.json -> readLatestVaultBackup must fall back to newest valid vardenk-*.json
      fs.writeFileSync(path.join(vaultDir, 'vardenk-latest.json'), '{corrupted_latest_json_!!!', 'utf8');
      const fallbackRes = vault.readLatestVaultBackup(vaultDir);
      assert.equal(fallbackRes.ok, true, 'readLatestVaultBackup must fall back when vardenk-latest.json is corrupt');
      assert.notEqual(fallbackRes.fileName, 'vardenk-latest.json');
      const parsedFallback = JSON.parse(fallbackRes.stateJson);
      assert.equal(parsedFallback.transactions[0]?.id, 'tx-live-1');

      // Path traversal rejection in readVaultBackupByName
      for (const badName of ['../outside.json', '..\\outside.json', 'sub/vardenk-latest.json', 'notes.txt', 'x.json.tmp.1']) {
        const badRead = vault.readVaultBackupByName(vaultDir, badName);
        assert.equal(badRead.ok, false, `readVaultBackupByName must reject unsafe name: ${badName}`);
      }
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }

    // B) Native Desktop, Android & Runtime layer checks
    const preloadSrc = fs.readFileSync(path.join(ROOT_DIR, 'desktop', 'preload.cjs'), 'utf8');
    assert.match(preloadSrc, /version:\s*['"]8\.0\.0['"]/, 'desktop/preload.cjs version must be 8.0.0');
    for (const apiName of ['saveLocalVaultBackup', 'readLatestLocalVaultBackup', 'listLocalVaultBackups', 'readLocalVaultBackupFile', 'openLocalVaultFolder']) {
      assert.ok(preloadSrc.includes(apiName), `desktop/preload.cjs missing vault API: ${apiName}`);
    }

    const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'desktop', 'electron-main.cjs'), 'utf8');
    for (const marker of ['butcepro:vault-save', 'butcepro:vault-read-latest', 'butcepro:vault-list', 'butcepro:vault-read-file', 'butcepro:vault-open-folder', 'window-focus-sync', 'hasVaultApi']) {
      assert.ok(mainSrc.includes(marker), `desktop/electron-main.cjs missing v2.6.0 marker: ${marker}`);
    }

    const pluginKt = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'main', 'java', 'com', 'butcepro', 'app', 'ButceProNativePlugin.kt'), 'utf8');
    for (const marker of ['saveLocalVaultBackup', 'readLatestLocalVaultBackup', 'getVaultBackupInfo', 'MediaStore.Downloads', 'Vardenk-Yedekler', 'vardenk-vault', '8.0.0', '27L']) {
      assert.ok(pluginKt.includes(marker), `ButceProNativePlugin.kt missing vault marker: ${marker}`);
    }

    for (const manifestRel of ['main/AndroidManifest.xml', 'standard/AndroidManifest.xml']) {
      const m = fs.readFileSync(path.join(ANDROID_SRC_DIR, manifestRel), 'utf8');
      for (const perm of ['WRITE_EXTERNAL_STORAGE', 'READ_EXTERNAL_STORAGE', 'MANAGE_EXTERNAL_STORAGE', 'POST_NOTIFICATIONS']) {
        assert.ok(!m.includes(perm), `${manifestRel} must NOT declare ${perm}`);
      }
    }

    const nativeRt = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'native-runtime.js'), 'utf8');
    for (const marker of ['notifySyncOnline', 'flushSyncBeforeBackground', 'window-focus-sync']) {
      assert.ok(nativeRt.includes(marker), `web-mobile/native-runtime.js missing v2.6.0 sync hook: ${marker}`);
    }

    // C) E2E Node VM tests across kisisel_muhasebe.html & www/index.html
    const htmlVariants = [['kisisel_muhasebe.html', html]];
    if (fs.existsSync(WWW_INDEX_PATH)) {
      htmlVariants.push(['www/index.html', fs.readFileSync(WWW_INDEX_PATH, 'utf8')]);
    }
    for (const [label, sourceContent] of htmlVariants) {
      // C1) Always-visible sync pills, #dashboardSyncVaultBar, Settings Sync/Data & #snapshotsDrawer + auto-recovery from vault
      const vaultRecoveredState = {
        categories: [{ id: 'cat-r1', name: 'Maaş', type: 'income', color: '#10B981', icon: 'wallet', budget: 0 }],
        transactions: [{ id: 'tx-vault-99', title: 'Kasa Kurtarma Maaş', amount: 8844, type: 'income', catId: 'cat-r1', date: '2026-11-23', walletId: 'w-cash' }],
        wallets: [{ id: 'w-cash', name: 'Nakit', balance: 8844, currency: 'TRY' }],
        isSampleData: false,
        _updatedAt: Date.now()
      };
      const recoveryEnv = createFakeBrowser(sourceContent, {
        onLine: false,
        initialLocalStorage: {},
        desktop: {
          isDesktopExe: true,
          platform: 'win32',
          version: '2.6.0',
          syncWindowTheme: async () => ({ ok: true }),
          readLatestLocalVaultBackup: async () => ({
            ok: true,
            fileName: 'vardenk-latest.json',
            vaultDir: 'C:\\Sandbox\\Vardenk-Yedekler',
            stateJson: JSON.stringify(vaultRecoveredState),
            updatedAt: vaultRecoveredState._updatedAt,
            txCount: 1,
            backupCount: 2
          }),
          listLocalVaultBackups: async () => ({ ok: true, backups: [{ fileName: 'vardenk-latest.json', kind: 'latest', txCount: 1, updatedAt: vaultRecoveredState._updatedAt }] }),
          saveLocalVaultBackup: async () => ({ ok: true, backupCount: 2 }),
          onDesktopAction: () => () => {}
        }
      });

      try {
        await new Promise(r => setTimeout(r, 80));

        // Unconnected sync buttons must remain visible (no 'hidden' class)
        const deskSyncBtn = recoveryEnv.document.getElementById('cloudSyncBtn');
        const mobSyncBtn = recoveryEnv.document.getElementById('mobileCloudSyncBtn');
        assert.ok(deskSyncBtn && !deskSyncBtn.classList.contains('hidden'), `${label}: #cloudSyncBtn must stay visible when disconnected`);
        assert.ok(mobSyncBtn && !mobSyncBtn.classList.contains('hidden'), `${label}: #mobileCloudSyncBtn must stay visible when disconnected`);

        // Dashboard compact bar
        assert.ok(recoveryEnv.document.getElementById('dashboardSyncVaultBar'), `${label}: missing #dashboardSyncVaultBar on dashboard`);
        assert.ok(recoveryEnv.document.getElementById('dashQuickSyncBtn'), `${label}: missing #dashQuickSyncBtn`);
        assert.ok(recoveryEnv.document.getElementById('dashQuickVaultBtn'), `${label}: missing #dashQuickVaultBtn`);

        // Auto-recovery from vault into localStorage
        const restoredRaw = recoveryEnv.localStorage.getItem('butcepro_state_v4');
        assert.ok(restoredRaw, `${label}: empty localStorage was not hydrated from local vault`);
        const restoredState = JSON.parse(restoredRaw);
        assert.equal(restoredState.isSampleData, false, `${label}: recovered state must clear isSampleData`);
        assert.ok(restoredState.transactions.some(t => t.id === 'tx-vault-99' && t.amount === 8844), `${label}: recovered state missing vault transaction tx-vault-99`);
        const toastTxt = recoveryEnv.document.getElementById('toastContainer')?.textContent || '';
        assert.ok(toastTxt.includes('kurtarıldı'), `${label}: expected recovery toast notification, got "${toastTxt}"`);

        // Settings > Sync & Settings > Data (#localDbVaultCard + #snapshotsDrawer)
        recoveryEnv.document.querySelector('[data-view="settings"]').click();
        await new Promise(r => setTimeout(r, 30));
        recoveryEnv.document.querySelector('[data-settings-tab="sync"]').click();
        assert.ok(recoveryEnv.document.getElementById('syncAutoToggle'), `${label}: missing #syncAutoToggle in Settings > Sync`);

        recoveryEnv.document.querySelector('[data-settings-tab="data"]').click();
        assert.ok(recoveryEnv.document.getElementById('localDbVaultCard'), `${label}: missing #localDbVaultCard`);
        assert.ok(recoveryEnv.document.getElementById('vaultBackupNowBtn'), `${label}: missing #vaultBackupNowBtn`);
        assert.ok(recoveryEnv.document.getElementById('vaultRestoreLatestBtn'), `${label}: missing #vaultRestoreLatestBtn`);
        const snapToggle = recoveryEnv.document.getElementById('toggleSnapshotsDrawerBtn');
        const snapDrawer = recoveryEnv.document.getElementById('snapshotsDrawer');
        assert.ok(snapToggle && snapDrawer, `${label}: missing #toggleSnapshotsDrawerBtn / #snapshotsDrawer`);
        assert.ok(snapDrawer.classList.contains('bp-form-drawer') && snapDrawer.classList.contains('hidden'), `${label}: #snapshotsDrawer must have .bp-form-drawer.hidden by default`);
        snapToggle.click();
        assert.ok(!snapDrawer.classList.contains('hidden'), `${label}: clicking #toggleSnapshotsDrawerBtn must open #snapshotsDrawer`);
        recoveryEnv.document.getElementById('cancelSnapshotsDrawerBtn')?.click();
        assert.ok(snapDrawer.classList.contains('hidden'), `${label}: clicking #cancelSnapshotsDrawerBtn must close #snapshotsDrawer`);
      } finally {
        recoveryEnv.cleanup();
      }

      // C2) flushSyncBeforeBackground() & daily Gist backup file (vardenk-backup-daily.json + keepalive: true)
      const gistMock = createMockGistFetch();
      const token = 'ghp_v260_flush_test_token';
      const gistId = 'gist_v260_flush_001';
      const seededRealState = {
        categories: [{ id: 'cat-f1', name: 'Market', type: 'expense', color: '#F43F5E', icon: 'cart', budget: 0 }],
        transactions: [{ id: 'tx-flush-1', title: 'Süpermarket', amount: 650, type: 'expense', catId: 'cat-f1', date: '2026-11-23', walletId: 'w-cash' }],
        wallets: [{ id: 'w-cash', name: 'Nakit', balance: 1000, currency: 'TRY' }],
        isSampleData: false,
        _updatedAt: Date.now()
      };
      gistMock.seedGist(gistId, { 'butcepro-data.json': JSON.stringify(seededRealState) }, '"etag-v260-1"');
      const patchCalls = [];
      const wrappedFetch = async (url, init = {}) => {
        if ((init.method || 'GET').toUpperCase() === 'PATCH') {
          patchCalls.push({ url: String(url), keepalive: Boolean(init.keepalive), body: init.body });
        }
        return gistMock.mockFetch(url, init);
      };

      const pushEnv = createFakeBrowser(sourceContent, {
        onLine: true,
        fetch: wrappedFetch,
        initialLocalStorage: {
          butcepro_state_v4: JSON.stringify(seededRealState),
          butcepro_cloud_sync_v1: JSON.stringify({
            token,
            gistId,
            autoSync: true,
            pendingPush: false,
            lastSyncedRemoteAt: seededRealState._updatedAt,
            lastEtag: '"etag-v260-1"',
            lastCloudDailyBackupDate: ''
          })
        }
      });

      try {
        await new Promise(r => setTimeout(r, 30));
        patchCalls.length = 0;

        // Add a real transaction via Q15 (schedules 800ms cloudPushTimer & marks pendingPush)
        const qInp = pushEnv.document.getElementById('q15Input');
        const qForm = pushEnv.document.getElementById('q15Form');
        assert.ok(qInp && qForm, `${label}: missing #q15Input / #q15Form for background flush test`);
        qInp.value = 'Deneme 350';
        qForm.dispatchEvent(new pushEnv.window.Event('submit'));

        // Immediately flush before moving to background -> cancels timer & sends keepalive: true PATCH
        const flushed = pushEnv.window.ButceProNativeBridge.flushSyncBeforeBackground();
        assert.equal(flushed, true, `${label}: flushSyncBeforeBackground() must return true`);
        await new Promise(r => setTimeout(r, 120));
        assert.equal(patchCalls.length, 1, `${label}: expected exactly 1 keepalive PATCH on background flush, got ${patchCalls.length}`);
        assert.equal(patchCalls[0].keepalive, true, `${label}: background flush PATCH must set keepalive: true`);
        const remoteFiles = gistMock.state.gists.get(gistId)?.files || {};
        assert.ok(remoteFiles['butcepro-data.json']?.content, `${label}: Gist missing butcepro-data.json`);
        assert.ok(remoteFiles['vardenk-backup-daily.json']?.content, `${label}: Gist cloudPush must write vardenk-backup-daily.json`);
        const dailyParsed = JSON.parse(remoteFiles['vardenk-backup-daily.json'].content);
        assert.ok(dailyParsed.transactions.some(t => t.id === 'tx-flush-1'), `${label}: vardenk-backup-daily.json missing transaction tx-flush-1`);
        assert.ok(dailyParsed.transactions.some(t => t.amount === 350), `${label}: vardenk-backup-daily.json missing newly flushed 350 transaction`);
      } finally {
        pushEnv.cleanup();
      }
    }

    // D) Documentation v2.6.0 & 0 emojis across all 8 .md files
    const changelogDoc = fs.readFileSync(path.join(ROOT_DIR, 'CHANGELOG.md'), 'utf8');
    assert.ok(changelogDoc.includes('## [2.6.0]'), 'CHANGELOG.md missing ## [2.6.0]');
    for (const relDoc of [
      'AGENTS.md',
      'CLAUDE.md',
      'README.md',
      'CHANGELOG.md',
      'docs/TECH_STACK_AND_ARCHITECTURE.md',
      'docs/ROADMAP.md',
      'docs/PLAY_STORE_CHECKLIST.md',
      'docs/PRIVACY_POLICY.md'
    ]) {
      const txt = fs.readFileSync(path.join(ROOT_DIR, relDoc), 'utf8');
      assert.equal(findDisallowedEmojis(txt).length, 0, `${relDoc} must contain 0 Unicode emojis`);
    }

    return 'desktop/vault.cjs (14 daily + 5 pre-reset + secret strip + traversal guard), permissionless Android vault, always-visible sync pills, auto-recovery & vardenk-backup-daily.json verified';
  });

  // 29. v2.7.0 Native SQLite WAL + FTS5/FTS4 Engine, 10,000-Row Multi-Year Benchmark & Turkish Diacritic Search
  await record('v2.7.0 SQLite FTS5/FTS4: desktop/sqlite-db.cjs 10,000-row benchmark (<100ms), Turkish diacritic search, Android VardenkSqliteStore & #multiYearDrawer', async () => {
    // A) desktop/sqlite-db.cjs syntax, zero-emoji & real 10,000-row temp .db benchmark
    const sqliteModPath = path.join(ROOT_DIR, 'desktop', 'sqlite-db.cjs');
    assert.ok(fs.existsSync(sqliteModPath), 'Missing desktop/sqlite-db.cjs');
    const sqliteModSrc = fs.readFileSync(sqliteModPath, 'utf8');
    runNodeCheck(sqliteModSrc, 'desktop/sqlite-db.cjs');
    assert.equal(findDisallowedEmojis(sqliteModSrc).length, 0, 'desktop/sqlite-db.cjs must have 0 emojis');
    assert.equal([...sqliteModSrc.matchAll(/(?<![a-zA-Z0-9_$.])(?:alert|confirm|prompt)\s*\(/g)].length, 0, 'desktop/sqlite-db.cjs must have 0 dialogs');

    const sqliteDb = require(sqliteModPath);
    assert.equal(sqliteDb.foldTurkishForFts('Alışveriş İŞYERİ Doğalgaz Öğle Çay'), 'alisveris isyeri dogalgaz ogle cay');

    const tmpSqlDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vardenk-sql-qa-'));
    let engine = null;
    let benchSummary = '';
    try {
      const dbPath = path.join(tmpSqlDir, 'vardenk_ledger.db');
      engine = sqliteDb.openSqliteEngine(dbPath);
      assert.equal(engine.available, true, 'openSqliteEngine must be available on Node 24+');

      const years = [2022, 2023, 2024, 2025, 2026];
      const expectedByYear = new Map(years.map(y => [y, { income: 0, expense: 0 }]));
      let expectedAlisveris = 0;
      let expectedMigrosSut = 0;
      let expectedDogalgaz = 0;
      const txs = [];

      for (let i = 0; i < 10000; i++) {
        const y = years[i % 5];
        const month = String(((i * 3) % 12) + 1).padStart(2, '0');
        const day = String(((i * 7) % 28) + 1).padStart(2, '0');
        const date = `${y}-${month}-${day}`;
        let type = 'expense';
        let title = `Günlük Harcama #${i}`;
        let amount = 120;
        let catId = 'exp-diger';
        let merchId = '';
        let items = undefined;

        if (i % 10 === 0) {
          title = `Alışveriş Merkezi Kayıt ${i}`;
          amount = 250;
          catId = 'exp-alisveris';
          expectedAlisveris++;
        } else if (i % 20 === 5) {
          title = `MİGROS Şube ${i}`;
          amount = 145.5;
          catId = 'exp-market';
          merchId = 'migros';
          items = [{ name: 'Organik Süt 1L', qty: 1, price: 45.5 }];
          expectedMigrosSut++;
        } else if (i % 20 === 11) {
          title = `Doğalgaz Faturası ${i}`;
          amount = 800;
          catId = 'exp-fatura';
          expectedDogalgaz++;
        } else if (i % 10 === 2) {
          type = 'income';
          title = `Maaş Ödemesi ${i}`;
          amount = 30000;
          catId = 'inc-maas';
        }

        const bucket = expectedByYear.get(y);
        if (type === 'income') bucket.income += amount;
        else bucket.expense += amount;

        txs.push({
          id: `tx-sql-${i}`,
          date,
          type,
          title,
          amount,
          categoryId: catId,
          merchantId: merchId,
          method: type === 'income' ? 'Havale / EFT' : 'Kredi Kartı',
          note: `Not ${y}`,
          ...(items ? { items } : {})
        });
      }

      const benchState = {
        categories: [
          { id: 'exp-alisveris', name: 'Alışveriş', type: 'expense' },
          { id: 'exp-market', name: 'Market', type: 'expense' },
          { id: 'exp-fatura', name: 'Fatura', type: 'expense' },
          { id: 'exp-diger', name: 'Diğer', type: 'expense' },
          { id: 'inc-maas', name: 'Maaş', type: 'income' }
        ],
        transactions: txs,
        isSampleData: false,
        _updatedAt: 1732400000000,
        token: 'ghp_SQL_TOKEN_MUST_BE_STRIPPED',
        githubToken: 'ghp_SQL_GH_TOKEN',
        syncToken: 'ghp_SQL_SYNC_TOKEN',
        syncConfig: { token: 'ghp_SQL_NESTED_SECRET', gistId: 'g-sql' }
      };

      const syncRes = engine.syncFromState(benchState);
      assert.equal(syncRes.ok, true, `syncFromState failed: ${syncRes.reason}`);
      assert.equal(syncRes.txCount, 10000, 'Expected 10000 synced SQLite rows');
      assert.equal(syncRes.yearCount, 5, 'Expected 5 distinct years (2022..2026)');
      assert.equal(syncRes.engine, 'node:sqlite');
      assert.equal(syncRes.ftsMode, 'fts5');

      // Token sanitization check via loadState()
      const loaded = engine.loadState();
      assert.equal(loaded.ok, true);
      assert.equal(loaded.txCount, 10000);
      for (const secretStr of ['ghp_SQL_TOKEN_MUST_BE_STRIPPED', 'ghp_SQL_GH_TOKEN', 'ghp_SQL_SYNC_TOKEN', 'ghp_SQL_NESTED_SECRET', 'githubToken', 'syncToken', 'syncConfig']) {
        assert.ok(!loaded.stateJson.includes(secretStr), `SQLite meta state_json leaked secret: ${secretStr}`);
      }

      // Diacritic-insensitive single & multi-word FTS5 searches (< 100ms)
      const qAlis = engine.searchTransactions({ query: 'alisveris', limit: 2000 });
      assert.equal(qAlis.ok, true);
      assert.equal(qAlis.totalCount, expectedAlisveris, `Expected ${expectedAlisveris} 'alisveris' matches, got ${qAlis.totalCount}`);
      assert.equal(qAlis.ids.length, expectedAlisveris);
      assert.ok(qAlis.elapsedMs < 100, `Expected 'alisveris' search <100ms, got ${qAlis.elapsedMs}ms`);

      const qMigrosSut = engine.searchTransactions({ query: 'migros sut', limit: 1000 });
      assert.equal(qMigrosSut.ok, true);
      assert.equal(qMigrosSut.totalCount, expectedMigrosSut, `Expected ${expectedMigrosSut} 'migros sut' matches, got ${qMigrosSut.totalCount}`);
      assert.equal(qMigrosSut.ids.length, expectedMigrosSut);
      assert.ok(qMigrosSut.elapsedMs < 100, `Expected 'migros sut' search <100ms, got ${qMigrosSut.elapsedMs}ms`);

      const qDogal = engine.searchTransactions({ query: 'dogalgaz', limit: 1000 });
      assert.equal(qDogal.ok, true);
      assert.equal(qDogal.totalCount, expectedDogalgaz);
      assert.ok(qDogal.elapsedMs < 100, `Expected 'dogalgaz' search <100ms, got ${qDogal.elapsedMs}ms`);

      // Multi-year GROUP BY SQL accuracy (< 100ms)
      const analytics = engine.getMultiYearAnalytics();
      assert.equal(analytics.ok, true);
      assert.equal(analytics.yearCount, 5);
      assert.equal(analytics.yearly.length, 5);
      assert.ok(analytics.elapsedMs < 100, `Expected getMultiYearAnalytics <100ms, got ${analytics.elapsedMs}ms`);
      for (const yRow of analytics.yearly) {
        const ref = expectedByYear.get(yRow.year);
        assert.ok(ref, `Unexpected year in SQL analytics: ${yRow.year}`);
        assert.ok(Math.abs(yRow.income - ref.income) < 0.01, `Year ${yRow.year} SQL income ${yRow.income} != ref ${ref.income}`);
        assert.ok(Math.abs(yRow.expense - ref.expense) < 0.01, `Year ${yRow.year} SQL expense ${yRow.expense} != ref ${ref.expense}`);
      }

      const stats = engine.getStats();
      assert.equal(stats.ok, true);
      assert.equal(stats.journalMode, 'wal');
      assert.equal(stats.txCount, 10000);
      assert.equal(stats.yearCount, 5);
      assert.ok(stats.dbBytes > 0);

      // Snapshot cap check (max 20)
      const smallSnapState = JSON.stringify({ categories: benchState.categories, transactions: txs.slice(0, 3), _updatedAt: Date.now() });
      for (let s = 0; s < 23; s++) {
        const sr = engine.saveSnapshot(smallSnapState, 'auto', `snap-${s}`);
        assert.equal(sr.ok, true);
      }
      assert.equal(engine.listSnapshots().snapshots.length, 20, 'SQLite snapshots must prune to max 20');

      benchSummary = `10k sync ${syncRes.elapsedMs}ms, 'alisveris' ${qAlis.elapsedMs}ms, 'migros sut' ${qMigrosSut.elapsedMs}ms, 5yr analytics ${analytics.elapsedMs}ms`;
    } finally {
      try { engine?.close?.(); } catch {}
      fs.rmSync(tmpSqlDir, { recursive: true, force: true });
    }

    // B) Native Desktop, Android & CI workflow SQLite contracts
    const preloadSrc = fs.readFileSync(path.join(ROOT_DIR, 'desktop', 'preload.cjs'), 'utf8');
    assert.match(preloadSrc, /version:\s*['"]8\.0\.0['"]/);
    for (const sqlApi of ['sqlSyncState', 'sqlLoadState', 'sqlSearchTransactions', 'sqlGetAnalytics', 'sqlGetStats']) {
      assert.ok(preloadSrc.includes(sqlApi), `desktop/preload.cjs missing SQL API: ${sqlApi}`);
    }

    const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'desktop', 'electron-main.cjs'), 'utf8');
    for (const marker of ['butcepro:sql-sync', 'butcepro:sql-load-state', 'butcepro:sql-search', 'butcepro:sql-analytics', 'butcepro:sql-stats', 'hasSqlApi', 'will-quit']) {
      assert.ok(mainSrc.includes(marker), `desktop/electron-main.cjs missing SQLite marker: ${marker}`);
    }

    const sqliteKtPath = path.join(ANDROID_SRC_DIR, 'main', 'java', 'com', 'butcepro', 'app', 'VardenkSqliteStore.kt');
    assert.ok(fs.existsSync(sqliteKtPath), 'Missing Android VardenkSqliteStore.kt');
    const sqliteKt = fs.readFileSync(sqliteKtPath, 'utf8');
    const pluginKt = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'main', 'java', 'com', 'butcepro', 'app', 'ButceProNativePlugin.kt'), 'utf8');
    assert.equal(findDisallowedEmojis(sqliteKt).length, 0, 'VardenkSqliteStore.kt must have 0 emojis');
    for (const marker of ['enableWriteAheadLogging', 'fts4', 'idx_tx_date', 'idx_tx_year_type', 'idx_tx_month_type', 'idx_tx_cat_year', 'idx_tx_merchant', 'foldTurkishForFts', 'syncFromStateJson', 'searchTransactions', 'getMultiYearAnalytics']) {
      assert.ok(sqliteKt.includes(marker), `VardenkSqliteStore.kt missing marker: ${marker}`);
    }
    for (const marker of ['VardenkSqliteStore', 'sqlExecutor', 'handleOnDestroy', 'sqlSyncState', 'sqlLoadState', 'sqlSearchTransactions', 'sqlGetAnalytics', 'sqlGetStats']) {
      assert.ok(pluginKt.includes(marker), `ButceProNativePlugin.kt missing SQLite marker: ${marker}`);
    }
    for (const badDexSym of ['ButceProNotificationListener', 'NotificationListenerService', 'com.garanti.cepsubesi', 'REQUEST_INSTALL_PACKAGES']) {
      assert.ok(!sqliteKt.includes(badDexSym), `VardenkSqliteStore.kt must stay DEX-clean (found ${badDexSym})`);
    }

    for (const wfRel of ['.github/workflows/windows-exe.yml', '.github/workflows/android-apk.yml']) {
      const wfTxt = fs.readFileSync(path.join(ROOT_DIR, wfRel), 'utf8');
      assert.match(wfTxt, /node-version:\s*['"]24['"]/, `${wfRel} must use Node 24 for built-in node:sqlite`);
    }

    // C) E2E Node VM tests across kisisel_muhasebe.html & www/index.html
    const htmlVariants = [['kisisel_muhasebe.html', html]];
    if (fs.existsSync(WWW_INDEX_PATH)) {
      htmlVariants.push(['www/index.html', fs.readFileSync(WWW_INDEX_PATH, 'utf8')]);
    }
    for (const [label, sourceContent] of htmlVariants) {
      const seedTxs = [
        { id: 'tx-tr-1', title: 'Alışveriş Merkezi', amount: 420, type: 'expense', categoryId: 'exp-alisveris', date: '2026-11-23', method: 'Kredi Kartı', note: 'Haftalık market' },
        { id: 'tx-tr-2', title: 'Doğalgaz Faturası', amount: 910, type: 'expense', categoryId: 'exp-fatura', date: '2026-11-22', method: 'Otomatik Ödeme', note: 'Kasım dönemi' },
        { id: 'tx-tr-3', title: 'MİGROS', amount: 185, type: 'expense', categoryId: 'exp-market', merchantId: 'migros', date: '2026-11-21', method: 'Banka Kartı', items: [{ name: 'Günlük Süt 1L', qty: 2, price: 45 }] }
      ];
      const seedState = {
        categories: [
          { id: 'exp-alisveris', name: 'Alışveriş', type: 'expense', color: '#10B981', icon: 'bag', budget: 0 },
          { id: 'exp-fatura', name: 'Faturalar', type: 'expense', color: '#F59E0B', icon: 'bolt', budget: 0 },
          { id: 'exp-market', name: 'Market', type: 'expense', color: '#3B82F6', icon: 'cart', budget: 0 }
        ],
        transactions: seedTxs,
        wallets: [{ id: 'w-cash', name: 'Nakit', balance: 5000, currency: 'TRY' }],
        isSampleData: false,
        _updatedAt: Date.now()
      };

      // C1) Web fallback VM: Turkish diacritic #filterSearch & Ctrl+K #cmdInput
      const webEnv = createFakeBrowser(sourceContent, {
        onLine: false,
        initialLocalStorage: { butcepro_state_v4: JSON.stringify(seedState) }
      });
      try {
        webEnv.document.querySelector('[data-view="transactions"]').click();
        const scopeSel = webEnv.document.getElementById('filterScope');
        assert.ok(scopeSel, `${label}: missing #filterScope`);
        scopeSel.value = 'all';
        scopeSel.dispatchEvent(new webEnv.window.Event('change'));

        const searchInp = webEnv.document.getElementById('filterSearch');
        assert.ok(searchInp, `${label}: missing #filterSearch`);
        searchInp.value = 'alisveris';
        searchInp.dispatchEvent(new webEnv.window.Event('input'));
        await new Promise(r => setTimeout(r, 190));

        const vcText1 = webEnv.document.getElementById('viewContainer')?.textContent || '';
        assert.ok(vcText1.includes('Alışveriş Merkezi'), `${label}: #filterSearch 'alisveris' must match 'Alışveriş Merkezi'`);
        assert.ok(!vcText1.includes('Doğalgaz Faturası'), `${label}: #filterSearch 'alisveris' must filter out 'Doğalgaz Faturası'`);
        const stripTxt = webEnv.document.getElementById('txSqlStatusStrip')?.textContent || '';
        assert.ok(stripTxt.includes('IndexedDB') && stripTxt.includes('tr-folded-index') && stripTxt.includes('eşleşme') && stripTxt.includes('1'), `${label}: #txSqlStatusStrip missing expected SQL status/count, got "${stripTxt}"`);

        const searchInp2 = webEnv.document.getElementById('filterSearch');
        searchInp2.value = 'dogalgaz';
        searchInp2.dispatchEvent(new webEnv.window.Event('input'));
        await new Promise(r => setTimeout(r, 190));
        const vcText2 = webEnv.document.getElementById('viewContainer')?.textContent || '';
        assert.ok(vcText2.includes('Doğalgaz Faturası'), `${label}: #filterSearch 'dogalgaz' must match 'Doğalgaz Faturası'`);

        // Ctrl+K #cmdInput multi-word Turkish diacritic search across title + receipt items
        const openCmdBtn = webEnv.document.getElementById('openCmdBtn');
        openCmdBtn?.click();
        const cmdInp = webEnv.document.getElementById('cmdInput');
        assert.ok(cmdInp, `${label}: missing #cmdInput`);
        cmdInp.value = 'migros sut';
        cmdInp.dispatchEvent(new webEnv.window.Event('input'));
        const cmdResTxt = webEnv.document.getElementById('cmdResults')?.textContent || '';
        assert.ok(cmdResTxt.includes('MİGROS'), `${label}: Ctrl+K 'migros sut' must match MİGROS transaction`);
      } finally {
        webEnv.cleanup();
      }

      // C2) Desktop SQLite Bridge VM: #sqlEngineBadge, #sqlReindexBtn, #toggleMultiYearDrawerBtn -> #multiYearDrawer
      let sqlSyncCalls = 0;
      let sqlSearchCalls = 0;
      let sqlAnalyticsCalls = 0;
      const deskSqlEnv = createFakeBrowser(sourceContent, {
        onLine: false,
        initialLocalStorage: { butcepro_state_v4: JSON.stringify(seedState) },
        desktop: {
          isDesktopExe: true,
          platform: 'win32',
          version: '8.0.0',
          syncWindowTheme: async () => ({ ok: true }),
          saveLocalVaultBackup: async () => ({ ok: true, backupCount: 1 }),
          readLatestLocalVaultBackup: async () => ({ ok: false }),
          listLocalVaultBackups: async () => ({ ok: true, backups: [] }),
          onDesktopAction: () => () => {},
          sqlSyncState: async () => {
            sqlSyncCalls++;
            return { ok: true, txCount: 3, yearCount: 1, elapsedMs: 1.4, engine: 'node:sqlite', ftsMode: 'fts5', dbBytes: 32768 };
          },
          sqlLoadState: async () => ({ ok: false }),
          sqlSearchTransactions: async () => {
            sqlSearchCalls++;
            return { ok: true, ids: ['tx-tr-1'], totalCount: 1, totalIncome: 0, totalExpense: 420, elapsedMs: 1.1, engine: 'node:sqlite', ftsMode: 'fts5' };
          },
          sqlGetAnalytics: async () => {
            sqlAnalyticsCalls++;
            return {
              ok: true,
              targetYear: 2026,
              yearly: [{ year: 2026, txCount: 3, income: 5000, expense: 1515, net: 3485 }],
              monthly: [],
              topCategories: [{ categoryId: 'exp-fatura', txCount: 1, totalAmount: 910 }],
              topMerchants: [{ merchantId: 'migros', txCount: 1, totalAmount: 185 }],
              txCount: 3,
              yearCount: 1,
              firstDate: '2026-11-21',
              lastDate: '2026-11-23',
              totalIncome: 5000,
              totalExpense: 1515,
              elapsedMs: 1.8,
              engine: 'node:sqlite',
              ftsMode: 'fts5'
            };
          },
          sqlGetStats: async () => ({ ok: true, available: true, engine: 'node:sqlite', ftsMode: 'fts5', journalMode: 'wal', dbBytes: 32768, txCount: 3, yearCount: 1, snapshotCount: 1 })
        }
      });
      try {
        deskSqlEnv.document.querySelector('[data-view="transactions"]').click();
        const sInp = deskSqlEnv.document.getElementById('filterSearch');
        sInp.value = 'alisveris';
        sInp.dispatchEvent(new deskSqlEnv.window.Event('input'));
        await new Promise(r => setTimeout(r, 190));
        assert.ok(sqlSearchCalls >= 1, `${label}: expected mocked ButceProDesktop.sqlSearchTransactions() call`);
        const stripDesk = deskSqlEnv.document.getElementById('txSqlStatusStrip')?.textContent || '';
        assert.ok(stripDesk.includes('SQLite'), `${label}: #txSqlStatusStrip should indicate SQLite backend, got "${stripDesk}"`);

        deskSqlEnv.document.querySelector('[data-view="settings"]').click();
        await new Promise(r => setTimeout(r, 30));
        deskSqlEnv.document.querySelector('[data-settings-tab="data"]').click();

        const badgeEl = deskSqlEnv.document.getElementById('sqlEngineBadge');
        assert.ok(badgeEl && badgeEl.textContent.includes('FTS5'), `${label}: #sqlEngineBadge must show FTS5 in desktop SQLite mode`);

        const reindexBtn = deskSqlEnv.document.getElementById('sqlReindexBtn');
        assert.ok(reindexBtn, `${label}: missing #sqlReindexBtn`);
        reindexBtn.click();
        await new Promise(r => setTimeout(r, 40));
        assert.ok(sqlSyncCalls >= 1, `${label}: clicking #sqlReindexBtn must invoke sqlSyncState()`);

        const multiToggle = deskSqlEnv.document.getElementById('toggleMultiYearDrawerBtn');
        const multiDrawer = deskSqlEnv.document.getElementById('multiYearDrawer');
        assert.ok(multiToggle && multiDrawer, `${label}: missing #toggleMultiYearDrawerBtn / #multiYearDrawer`);
        assert.ok(multiDrawer.classList.contains('bp-form-drawer') && multiDrawer.classList.contains('hidden'), `${label}: #multiYearDrawer must start .bp-form-drawer.hidden`);
        multiToggle.click();
        await new Promise(r => setTimeout(r, 60));
        assert.ok(!multiDrawer.classList.contains('hidden'), `${label}: clicking #toggleMultiYearDrawerBtn must open #multiYearDrawer`);
        assert.ok(sqlAnalyticsCalls >= 1, `${label}: opening #multiYearDrawer must invoke sqlGetAnalytics()`);
        const multiBoxTxt = deskSqlEnv.document.getElementById('multiYearAnalyticsContainer')?.textContent || '';
        assert.ok(multiBoxTxt.includes('2026'), `${label}: #multiYearAnalyticsContainer missing year 2026 summary`);

        deskSqlEnv.document.getElementById('cancelMultiYearDrawerBtn')?.click();
        assert.ok(multiDrawer.classList.contains('hidden'), `${label}: clicking #cancelMultiYearDrawerBtn must close #multiYearDrawer`);
      } finally {
        deskSqlEnv.cleanup();
      }
    }

    // D) Documentation v2.7.0 & 0 emojis across all 8 .md files
    const changelogDoc = fs.readFileSync(path.join(ROOT_DIR, 'CHANGELOG.md'), 'utf8');
    assert.ok(changelogDoc.includes('## [2.7.0]'), 'CHANGELOG.md missing ## [2.7.0]');
    for (const relDoc of [
      'AGENTS.md',
      'CLAUDE.md',
      'README.md',
      'CHANGELOG.md',
      'docs/TECH_STACK_AND_ARCHITECTURE.md',
      'docs/ROADMAP.md',
      'docs/PLAY_STORE_CHECKLIST.md',
      'docs/PRIVACY_POLICY.md'
    ]) {
      const txt = fs.readFileSync(path.join(ROOT_DIR, relDoc), 'utf8');
      assert.equal(findDisallowedEmojis(txt).length, 0, `${relDoc} must contain 0 Unicode emojis`);
    }

    return `${benchSummary}; Android FTS4, Turkish diacritic search, Ctrl+K & #multiYearDrawer verified`;
  });

  // 30. v3.0.0 Studio UI/UX, Zümrüt Denge Theme Engine, Onboarding Wizard, Segmented Sub-Tabs & Mobile Ergonomics
  await record('v3.0.0 Studio UI/UX: Zumrut Denge tokens (--bg-card, no purple .btn-accent), autoHideMenuBar, Onboarding, Sub-Tabs & Mobile Nav', async () => {
    // A) Zümrüt Denge CSS & Desktop frameless window contracts
    const htmlVariants = [['kisisel_muhasebe.html', html]];
    if (fs.existsSync(WWW_INDEX_PATH)) {
      htmlVariants.push(['www/index.html', fs.readFileSync(WWW_INDEX_PATH, 'utf8')]);
    }
    for (const [label, src] of htmlVariants) {
      assert.ok(src.includes('--bg-card: #FFFFFF') && src.includes('--bg-card: #11151E') && src.includes('--bg-card: var(--bg-surface-solid)'), `${label}: missing --bg-card definitions across palettes`);
      assert.ok(!src.includes('#5B3CF5'), `${label}: stale purple #5B3CF5 gradient must be removed`);
      const btnAccentMatch = src.match(/\.btn-accent\s*\{[^}]*\}/);
      assert.ok(btnAccentMatch && btnAccentMatch[0].includes('var(--btn-accent-bg'), `${label}: .btn-accent must use var(--btn-accent-bg)`);
      assert.ok(src.includes('[data-palette="ivory"]') && src.includes('--accent: #059669'), `${label}: ivory default must use #059669 emerald`);
      assert.ok(src.includes('[data-palette="obsidian"]') && src.includes('--bg-canvas: #090B10') && src.includes('--accent: #10B981'), `${label}: obsidian must use #090B10 + #10B981`);
    }

    const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'desktop', 'electron-main.cjs'), 'utf8');
    assert.ok(mainSrc.includes('autoHideMenuBar: true'), 'desktop/electron-main.cjs must set autoHideMenuBar: true');
    assert.ok(mainSrc.includes('#090B10'), 'desktop/electron-main.cjs must use #090B10 dark background');
    const mobCss = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'mobile-safe-area.css'), 'utf8');
    assert.ok(mobCss.includes('#onboardingModal'), 'web-mobile/mobile-safe-area.css must style #onboardingModal');

    // B) E2E VM across kisisel_muhasebe.html & www/index.html
    for (const [label, sourceContent] of htmlVariants) {
      const env = createFakeBrowser(sourceContent, {
        onLine: false,
        innerWidth: 390,
        innerHeight: 844
      });

      try {
        // 1) Onboarding Wizard: starts hidden, 3 steps, clean start without demo leakage, Esc close
        const obModal = env.document.getElementById('onboardingModal');
        assert.ok(obModal && obModal.classList.contains('hidden'), `${label}: #onboardingModal must start .hidden`);

        const openObBtn = env.document.getElementById('openOnboardingWizardBtn');
        assert.ok(openObBtn, `${label}: missing #openOnboardingWizardBtn on sample banner`);
        openObBtn.click();
        assert.ok(!obModal.classList.contains('hidden'), `${label}: clicking #openOnboardingWizardBtn must open #onboardingModal`);

        const step1 = env.document.getElementById('obStep1');
        const step2 = env.document.getElementById('obStep2');
        const step3 = env.document.getElementById('obStep3');
        const nextBtn = env.document.getElementById('obNextStepBtn');
        assert.ok(step1 && step2 && step3 && nextBtn, `${label}: missing onboarding steps/next button`);
        assert.ok(!step1.classList.contains('hidden') && step2.classList.contains('hidden'), `${label}: onboarding must start on step 1`);

        env.document.getElementById('obUserName').value = 'Elif Demir';
        env.document.getElementById('obCurrency').value = '€';
        env.document.querySelector('#obPaletteGrid [data-ob-palette="obsidian"]')?.click();
        assert.equal(env.document.documentElement.getAttribute('data-palette'), 'obsidian', `${label}: onboarding palette click must set data-palette=obsidian`);
        assert.ok(env.document.documentElement.classList.contains('dark'), `${label}: obsidian palette must add .dark class`);

        nextBtn.click();
        assert.ok(step1.classList.contains('hidden') && !step2.classList.contains('hidden'), `${label}: step 2 did not activate`);
        env.document.getElementById('obWalletName').value = 'Ziraat Vadesiz';
        env.document.getElementById('obWalletBalance').value = '25000';
        env.document.getElementById('obMonthlyIncome').value = '65000';

        nextBtn.click();
        assert.ok(step2.classList.contains('hidden') && !step3.classList.contains('hidden'), `${label}: step 3 did not activate`);

        const finishBtn = env.document.getElementById('obFinishCleanBtn');
        assert.ok(finishBtn, `${label}: missing #obFinishCleanBtn`);
        finishBtn.click();
        assert.ok(obModal.classList.contains('hidden'), `${label}: #obFinishCleanBtn must close #onboardingModal`);

        const savedState = JSON.parse(env.localStorage.getItem('butcepro_state_v4'));
        assert.equal(savedState.isSampleData, false, `${label}: clean onboarding must clear isSampleData`);
        assert.equal(savedState.settings.userName, 'Elif Demir');
        assert.equal(savedState.settings.currency, '€');
        assert.equal(savedState.wallets.length, 1);
        assert.equal(savedState.wallets[0].name, 'Ziraat Vadesiz');
        assert.equal(savedState.wallets[0].balance, 25000);
        assert.equal(savedState.transactions.length, 1, `${label}: expected only the 1 entered income transaction (zero sample leakage)`);
        assert.equal(savedState.transactions[0].type, 'income');
        assert.equal(savedState.transactions[0].amount, 65000);

        // Reopen from Settings > General & close via global Escape
        env.document.querySelector('[data-view="settings"]').click();
        const reopenBtn = env.document.getElementById('reopenOnboardingBtn');
        assert.ok(reopenBtn, `${label}: missing #reopenOnboardingBtn in Settings > General`);
        reopenBtn.click();
        assert.ok(!obModal.classList.contains('hidden'), `${label}: #reopenOnboardingBtn must reopen #onboardingModal`);
        const escEv = new env.window.Event('keydown');
        escEv.key = 'Escape';
        env.document.dispatchEvent(escEv);
        assert.ok(obModal.classList.contains('hidden'), `${label}: Escape key must close #onboardingModal`);

        // 2) Segmented Sub-Tabs on Investments & Merchants (all panels stay in DOM, drawers preserved)
        // v8.0.0 Wave 2B: personal/family keep Varlıklarım (portfolio) active by default (teen/student default to goals, tested in #53)
        env.document.querySelector('[data-view="investments"]').click();
        assert.ok(env.document.getElementById('investmentsSubTabs'), `${label}: missing #investmentsSubTabs`);
        const invP = env.document.querySelector('[data-inv-panel="portfolio"]');
        const invG = env.document.querySelector('[data-inv-panel="goals"]');
        const invW = env.document.querySelector('[data-inv-panel="wallets"]');
        const invM = env.document.querySelector('[data-inv-panel="markets"]');
        assert.ok(invP && invG && invW && invM, `${label}: missing 4 investment sub-panels in DOM`);
        assert.ok(!invP.classList.contains('hidden') && invG.classList.contains('hidden') && invW.classList.contains('hidden') && invM.classList.contains('hidden'), `${label}: portfolio must be default active sub-panel in personal mode`);
        env.document.querySelector('#investmentsSubTabs [data-inv-tab="wallets"]').click();
        assert.ok(invP.classList.contains('hidden') && !invW.classList.contains('hidden') && invM.classList.contains('hidden'), `${label}: wallets sub-tab failed to switch`);
        assert.ok(env.document.getElementById('addWalletForm')?.classList.contains('bp-form-drawer') && env.document.getElementById('addWalletForm')?.classList.contains('hidden'), `${label}: #addWalletForm drawer broken`);

        env.document.querySelector('[data-view="merchants"]').click();
        assert.ok(env.document.getElementById('merchantsSubTabs'), `${label}: missing #merchantsSubTabs`);
        const mS = env.document.querySelector('[data-merch-panel="subs"]');
        const mC = env.document.querySelector('[data-merch-panel="catalog"]');
        const mT = env.document.querySelector('[data-merch-panel="templates"]');
        assert.ok(mS && mC && mT, `${label}: missing 3 merchant sub-panels in DOM`);
        env.document.querySelector('#merchantsSubTabs [data-merch-tab="catalog"]').click();
        assert.ok(mS.classList.contains('hidden') && !mC.classList.contains('hidden') && mT.classList.contains('hidden'), `${label}: catalog sub-tab failed to switch`);
        env.document.querySelector('#merchantsSubTabs [data-merch-tab="templates"]').click();
        assert.ok(mS.classList.contains('hidden') && mC.classList.contains('hidden') && !mT.classList.contains('hidden'), `${label}: templates sub-tab failed to switch`);
        assert.ok(env.document.getElementById('addPresetForm')?.classList.contains('bp-form-drawer') && env.document.getElementById('addPresetForm')?.classList.contains('hidden'), `${label}: #addPresetForm drawer broken`);

        // 3) Mobile Bottom Nav 4+1 active state tracking (v7.0.0)
        const mbDash = env.document.querySelector('#mobileBottomNav [data-mnav="dashboard"]');
        const mbTx = env.document.querySelector('#mobileBottomNav [data-mnav="transactions"]');
        const mbAdd = env.document.getElementById('mobileBottomAddBtn');
        const mbCards = env.document.querySelector('#mobileBottomNav [data-mnav="installments"]');
        const mbInv = env.document.querySelector('#mobileBottomNav [data-mnav="investments"]');
        assert.ok(mbDash && mbTx && mbAdd && mbCards && mbInv, `${label}: missing #mobileBottomNav 4+1 buttons`);

        env.document.querySelector('[data-view="dashboard"]').click();
        assert.ok(mbDash.classList.contains('mnav-active') && !mbTx.classList.contains('mnav-active'), `${label}: dashboard must highlight #mobileBottomNav dashboard`);

        env.document.querySelector('[data-view="transactions"]').click();
        assert.ok(mbTx.classList.contains('mnav-active') && !mbDash.classList.contains('mnav-active'), `${label}: transactions must highlight #mobileBottomNav transactions`);

        env.document.querySelector('[data-view="installments"]').click();
        assert.ok(mbCards.classList.contains('mnav-active') && !mbTx.classList.contains('mnav-active'), `${label}: installments must highlight #mobileBottomNav installments`);

        env.document.querySelector('[data-view="investments"]').click();
        assert.ok(mbInv.classList.contains('mnav-active') && !mbCards.classList.contains('mnav-active'), `${label}: investments must highlight #mobileBottomNav investments`);
      } finally {
        env.cleanup();
      }
    }

    // C) Documentation v3.0.0 .. v8.0.0 & zero emojis across all 8 .md files
    const changelogDoc = fs.readFileSync(path.join(ROOT_DIR, 'CHANGELOG.md'), 'utf8');
    assert.ok(changelogDoc.includes('## [3.0.0]'), 'CHANGELOG.md missing ## [3.0.0]');
    assert.ok(changelogDoc.includes('## [3.0.1]'), 'CHANGELOG.md missing ## [3.0.1]');
    assert.ok(changelogDoc.includes('## [3.1.0]'), 'CHANGELOG.md missing ## [3.1.0]');
    assert.ok(changelogDoc.includes('## [3.2.0]'), 'CHANGELOG.md missing ## [3.2.0]');
    assert.ok(changelogDoc.includes('## [3.3.0]'), 'CHANGELOG.md missing ## [3.3.0]');
    assert.ok(changelogDoc.includes('## [4.0.0]'), 'CHANGELOG.md missing ## [4.0.0]');
    assert.ok(changelogDoc.includes('## [4.1.0]'), 'CHANGELOG.md missing ## [4.1.0]');
    assert.ok(changelogDoc.includes('## [4.2.0]'), 'CHANGELOG.md missing ## [4.2.0]');
    assert.ok(changelogDoc.includes('## [4.3.0]'), 'CHANGELOG.md missing ## [4.3.0]');
    assert.ok(changelogDoc.includes('## [4.4.0]'), 'CHANGELOG.md missing ## [4.4.0]');
    assert.ok(changelogDoc.includes('## [4.5.0]'), 'CHANGELOG.md missing ## [4.5.0]');
    assert.ok(changelogDoc.includes('## [5.0.0]'), 'CHANGELOG.md missing ## [5.0.0]');
    assert.ok(changelogDoc.includes('## [5.1.0]'), 'CHANGELOG.md missing ## [5.1.0]');
    assert.ok(changelogDoc.includes('## [5.2.0]'), 'CHANGELOG.md missing ## [5.2.0]');
    assert.ok(changelogDoc.includes('## [6.0.0]'), 'CHANGELOG.md missing ## [6.0.0]');
    assert.ok(changelogDoc.includes('## [7.0.0]'), 'CHANGELOG.md missing ## [7.0.0]');
    for (const relDoc of [
      'AGENTS.md',
      'CLAUDE.md',
      'README.md',
      'CHANGELOG.md',
      'docs/TECH_STACK_AND_ARCHITECTURE.md',
      'docs/ROADMAP.md',
      'docs/PLAY_STORE_CHECKLIST.md',
      'docs/PRIVACY_POLICY.md'
    ]) {
      const txt = fs.readFileSync(path.join(ROOT_DIR, relDoc), 'utf8');
      assert.equal(findDisallowedEmojis(txt).length, 0, `${relDoc} must contain 0 Unicode emojis`);
    }

    return 'Zumrut Denge --bg-card/btn-accent, autoHideMenuBar, 3-step onboarding clean start, Esc close, segmented sub-tabs, mobileBottomNav & 8 zero-emoji docs verified';
  });

  // 31. v3.0.1 Slim Desktop Bundle, CI UI-Audit/NSIS Gate & Signing Status
  await record('v3.0.1 Slim Desktop Bundle, CI UI-Audit/NSIS Gate & Signing Status', async () => {
    const eb = fs.readFileSync(path.join(ROOT_DIR, 'electron-builder.yml'), 'utf8');
    for (const marker of ['npmRebuild: false', '!node_modules/**/*', '!**/node_modules/**/*']) {
      assert.ok(eb.includes(marker), `electron-builder.yml missing v3.0.1 slim bundle rule: ${marker}`);
    }

    const buildDesktopSrc = fs.readFileSync(path.join(ROOT_DIR, 'scripts', 'build-desktop.mjs'), 'utf8');
    assert.ok(buildDesktopSrc.includes('verifyCleanDesktopBundle'), 'scripts/build-desktop.mjs missing verifyCleanDesktopBundle');

    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
    assert.equal(pkg.version, '8.0.0', `package.json version must be 8.0.0, got ${pkg.version}`);
    assert.ok(pkg.scripts && pkg.scripts['pc:cert:status'], 'package.json missing pc:cert:status script');
    assert.ok(pkg.scripts['pc:cert:status'].includes('--status'), 'pc:cert:status must invoke --status');

    const certScript = fs.readFileSync(path.join(ROOT_DIR, 'scripts', 'setup-local-signing-cert.mjs'), 'utf8');
    for (const marker of ['--status', 'Vardenk Local Publisher', 'Vardenk Local Code Signing', 'CurrentUser\\\\Root', 'CurrentUser\\\\TrustedPublisher']) {
      assert.ok(certScript.includes(marker), `scripts/setup-local-signing-cert.mjs missing marker: ${marker}`);
    }

    const winWf = fs.readFileSync(path.join(ROOT_DIR, '.github', 'workflows', 'windows-exe.yml'), 'utf8');
    for (const marker of ['pull_request:', 'Vardenk.exe --ui-audit', "Start-Process", "'/S'", 'app.asar.unpacked\\node_modules', '--smoke-test']) {
      assert.ok(winWf.includes(marker), `.github/workflows/windows-exe.yml missing v3.0.1 CI gate marker: ${marker}`);
    }

    const androidWf = fs.readFileSync(path.join(ROOT_DIR, '.github', 'workflows', 'android-apk.yml'), 'utf8');
    for (const marker of ['WRITE_EXTERNAL_STORAGE', 'READ_EXTERNAL_STORAGE', 'MANAGE_EXTERNAL_STORAGE']) {
      assert.ok(androidWf.includes(marker), `.github/workflows/android-apk.yml missing Play Store manifest forbid marker: ${marker}`);
    }

    const changelogDoc = fs.readFileSync(path.join(ROOT_DIR, 'CHANGELOG.md'), 'utf8');
    assert.ok(changelogDoc.includes('## [8.0.0]') && changelogDoc.includes('## [7.0.0]') && changelogDoc.includes('## [6.0.0]') && changelogDoc.includes('## [5.2.0]') && changelogDoc.includes('## [5.1.0]') && changelogDoc.includes('## [5.0.0]') && changelogDoc.includes('## [4.5.0]') && changelogDoc.includes('## [4.4.0]') && changelogDoc.includes('## [4.3.0]') && changelogDoc.includes('## [4.2.0]') && changelogDoc.includes('## [4.1.0]') && changelogDoc.includes('## [4.0.0]') && changelogDoc.includes('## [3.3.0]') && changelogDoc.includes('## [3.2.0]') && changelogDoc.includes('## [3.1.0]') && changelogDoc.includes('## [3.0.1]') && changelogDoc.includes('## [3.0.0]'), 'CHANGELOG.md must include ## [8.0.0] through ## [3.0.0]');

    // Dynamic unit check on verifyCleanDesktopBundle (slim <5MB passes; unpacked node_modules throws)
    const buildMod = await import(pathToFileURL(path.join(ROOT_DIR, 'scripts', 'build-desktop.mjs')).href);
    assert.equal(typeof buildMod.verifyCleanDesktopBundle, 'function', 'scripts/build-desktop.mjs must export verifyCleanDesktopBundle');
    const tmpCleanDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vardenk-clean-bundle-'));
    try {
      const resDir = path.join(tmpCleanDir, 'resources');
      fs.mkdirSync(resDir, { recursive: true });
      fs.writeFileSync(path.join(resDir, 'app.asar'), Buffer.alloc(1024));
      buildMod.verifyCleanDesktopBundle(tmpCleanDir);

      fs.mkdirSync(path.join(resDir, 'app.asar.unpacked', 'node_modules'), { recursive: true });
      assert.throws(() => buildMod.verifyCleanDesktopBundle(tmpCleanDir), /node_modules/);
    } finally {
      fs.rmSync(tmpCleanDir, { recursive: true, force: true });
    }

    // Check live dist/desktop/win-unpacked bundle if built
    const winUnpackedDir = path.join(ROOT_DIR, 'dist', 'desktop', 'win-unpacked');
    let liveBundleNote = 'dist/desktop/win-unpacked not present';
    if (fs.existsSync(winUnpackedDir)) {
      const asarPath = path.join(winUnpackedDir, 'resources', 'app.asar');
      assert.ok(fs.existsSync(asarPath), 'dist/desktop/win-unpacked missing resources/app.asar');
      const asarSize = fs.statSync(asarPath).size;
      assert.ok(asarSize < 5 * 1024 * 1024, `dist/desktop/win-unpacked/resources/app.asar must be < 5 MB, got ${asarSize} bytes`);
      const badUnpackedModules = path.join(winUnpackedDir, 'resources', 'app.asar.unpacked', 'node_modules');
      assert.ok(!fs.existsSync(badUnpackedModules), 'dist/desktop/win-unpacked must not contain resources/app.asar.unpacked/node_modules');
      buildMod.verifyCleanDesktopBundle(winUnpackedDir);
      liveBundleNote = `live app.asar=${(asarSize / (1024 * 1024)).toFixed(2)} MB, unpackedNodeModules=0`;
    }

    return `electron-builder slim filter, verifyCleanDesktopBundle, pc:cert:status (Vardenk Local Publisher), CI ui-audit/NSIS/storage gates & ${liveBundleNote} verified`;
  });

  // 32. v3.1.0 Studio Transaction Modal (#txModal): Hero Amount, Quick Brand Strip, Unified Method Bar, Collapsible Advanced/Receipt & Sticky Footer
  await record('v3.1.0 Studio Transaction Modal (#txModal): Hero Amount, Quick Brand Strip, Unified Method Bar, Collapsible Advanced/Receipt & Sticky Footer', async () => {
    const htmlVariants = [['kisisel_muhasebe.html', html]];
    if (fs.existsSync(WWW_INDEX_PATH)) {
      htmlVariants.push(['www/index.html', fs.readFileSync(WWW_INDEX_PATH, 'utf8')]);
    }

    const mobCss = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'mobile-safe-area.css'), 'utf8');
    assert.ok(mobCss.includes('#txModal > div') && mobCss.includes('#txModalFooter'), 'web-mobile/mobile-safe-area.css must move safe-area padding from #txModal > div to #txModalFooter');

    const changelogDoc = fs.readFileSync(path.join(ROOT_DIR, 'CHANGELOG.md'), 'utf8');
    assert.ok(changelogDoc.includes('## [3.1.0]'), 'CHANGELOG.md missing ## [3.1.0]');

    for (const [label, sourceContent] of htmlVariants) {
      const txModalStart = sourceContent.indexOf('<div id="txModal"');
      const txModalEnd = sourceContent.indexOf('<div id="receiptModal"');
      assert.ok(txModalStart !== -1 && txModalEnd > txModalStart, `${label}: could not isolate #txModal HTML block`);
      const txModalHtml = sourceContent.slice(txModalStart, txModalEnd);
      assert.ok(!txModalHtml.includes('hover:border-indigo-400'), `${label}: #txModal still contains stale hover:border-indigo-400`);

      const env = createFakeBrowser(sourceContent, {
        onLine: false,
        innerWidth: 390,
        innerHeight: 844
      });

      try {
        // 1) Initial #txModal layout & hidden drawers (v7.0.0 opens in #txFastSheet -> enter Detailed Mode for Studio checks)
        const openBtn = env.document.getElementById('openAddTxBtn');
        assert.ok(openBtn, `${label}: missing #openAddTxBtn`);
        openBtn.click();
        const detToggleBtn = env.document.getElementById('txDetailedToggleBtn');
        assert.ok(detToggleBtn, `${label}: missing #txDetailedToggleBtn`);
        detToggleBtn.click();

        const txModal = env.document.getElementById('txModal');
        const amountHero = env.document.getElementById('txAmountHero');
        const splitPreview = env.document.getElementById('txSplitPreview');
        const quickStrip = env.document.getElementById('txQuickBrandStrip');
        const catalogDrawer = env.document.getElementById('txMerchantCatalogDrawer');
        const merchBadge = env.document.getElementById('txSelectedMerchantBadge');
        const methodChips = env.document.getElementById('txQuickMethodChips');
        const methodSelect = env.document.getElementById('txMethod');
        const advToggleBtn = env.document.getElementById('txToggleAdvancedBtn');
        const advPanel = env.document.getElementById('txAdvancedPanel');
        const advSummary = env.document.getElementById('txAdvancedSummaryBadge');
        const modalFooter = env.document.getElementById('txModalFooter');
        const submitBtn = env.document.getElementById('txSubmitBtn');

        assert.ok(txModal && !txModal.classList.contains('hidden'), `${label}: #txModal failed to open`);
        assert.ok(amountHero && splitPreview && quickStrip && merchBadge && modalFooter && submitBtn, `${label}: missing core v3.1.0 #txModal Studio elements`);
        assert.ok(catalogDrawer && catalogDrawer.classList.contains('hidden'), `${label}: #txMerchantCatalogDrawer must start .hidden`);
        assert.ok(advToggleBtn && advPanel && advSummary && advPanel.classList.contains('hidden'), `${label}: #txAdvancedPanel must start .hidden`);
        assert.equal(submitBtn.textContent.trim(), 'Gideri Kaydet', `${label}: default expense submit button text must be Gideri Kaydet`);

        const methodBtns = methodChips ? [...methodChips.querySelectorAll('[data-qmeth]')] : [];
        assert.equal(methodBtns.length, 5, `${label}: #txQuickMethodChips must render 5 payment method chips`);
        assert.ok(methodSelect && methodSelect.classList.contains('sr-only'), `${label}: #txMethod select must remain accessible with sr-only`);
        assert.equal([...methodSelect.options].length, 5, `${label}: #txMethod must retain all 5 options`);
        for (const mb of methodBtns) {
          assert.ok([...methodSelect.options].some(o => o.value === mb.dataset.qmeth), `${label}: chip ${mb.dataset.qmeth} missing matching <option> in #txMethod`);
        }

        // 2) Merchant catalog drawer open, grid pick, badge update & auto-close
        const expandBtn = env.document.getElementById('txExpandAllMerchantsBtn');
        assert.ok(expandBtn, `${label}: missing #txExpandAllMerchantsBtn`);
        expandBtn.click();
        assert.ok(!catalogDrawer.classList.contains('hidden'), `${label}: clicking #txExpandAllMerchantsBtn must open #txMerchantCatalogDrawer`);

        const trendyolPick = env.document.querySelector('#txMerchantGrid [data-pick-merchant="trendyol"]');
        assert.ok(trendyolPick, `${label}: missing trendyol merchant inside #txMerchantGrid`);
        trendyolPick.click();
        assert.equal(env.document.getElementById('txMerchant').value, 'trendyol', `${label}: picking merchant from grid must update #txMerchant`);
        assert.ok((merchBadge.textContent || '').includes('Trendyol'), `${label}: #txSelectedMerchantBadge must display picked merchant Trendyol`);
        assert.ok(catalogDrawer.classList.contains('hidden'), `${label}: picking merchant from catalog must auto-close #txMerchantCatalogDrawer`);

        // 3) Expense <-> Income mode switching
        env.document.getElementById('txTypeIncomeBtn').click();
        assert.equal(env.document.getElementById('txType').value, 'income', `${label}: #txType must become income`);
        assert.equal(submitBtn.textContent.trim(), 'Geliri Kaydet', `${label}: income mode submit text must be Geliri Kaydet`);
        assert.ok(!env.document.getElementById('txIncomeModelWrap').classList.contains('hidden'), `${label}: #txIncomeModelWrap must be visible in income mode`);
        assert.ok(env.document.getElementById('txMerchantPickerWrap').classList.contains('hidden'), `${label}: #txMerchantPickerWrap must be hidden in income mode`);

        env.document.getElementById('txTypeExpenseBtn').click();
        assert.equal(env.document.getElementById('txType').value, 'expense', `${label}: #txType must return to expense`);
        assert.equal(submitBtn.textContent.trim(), 'Gideri Kaydet', `${label}: returning to expense must restore Gideri Kaydet`);
        assert.ok(!env.document.getElementById('txMerchantPickerWrap').classList.contains('hidden'), `${label}: #txMerchantPickerWrap must return in expense mode`);

        // Reopen cleanly so _txMerchantLocked starts false for live title detection
        env.document.getElementById('cancelTxModalBtn').click();
        openBtn.click();
        detToggleBtn.click();

        // 4) Live merchant auto-detection from #txTitle without overwriting user title
        const titleInp = env.document.getElementById('txTitle');
        titleInp.value = 'Migros süt';
        titleInp.dispatchEvent(new env.window.Event('input'));
        assert.equal(env.document.getElementById('txMerchant').value, 'migros', `${label}: typing 'Migros süt' must auto-detect migros`);
        assert.equal(titleInp.value, 'Migros süt', `${label}: live merchant detection must not overwrite user title`);

        // 5) Unified payment method chip updates #txMethod
        const cashChip = env.document.querySelector('#txQuickMethodChips [data-qmeth="Nakit"]');
        assert.ok(cashChip, `${label}: missing Nakit method chip`);
        cashChip.click();
        assert.equal(methodSelect.value, 'Nakit', `${label}: clicking Nakit chip must set #txMethod to Nakit`);

        // 6) Collapsible Advanced/Receipt drawer & live #txAdvancedSummaryBadge
        advToggleBtn.click();
        assert.ok(!advPanel.classList.contains('hidden'), `${label}: clicking #txToggleAdvancedBtn must open #txAdvancedPanel`);
        const noteInp = env.document.getElementById('txNote');
        noteInp.value = 'Haftalık #market';
        noteInp.dispatchEvent(new env.window.Event('input'));
        env.document.getElementById('itemNameInp').value = 'Süt';
        env.document.getElementById('itemPriceInp').value = '45';
        env.document.getElementById('addItemRowBtn').click();
        const badgeAfterAdv = advSummary.textContent || '';
        assert.ok(badgeAfterAdv.includes('Haftalık #market') && badgeAfterAdv.includes('1 ürün'), `${label}: #txAdvancedSummaryBadge must reflect note and item count, got "${badgeAfterAdv}"`);

        // 7) Save transaction, then reopen in edit mode and verify #txAdvancedPanel auto-opens + Güncelle button
        env.document.getElementById('txAmount').value = '185';
        env.document.getElementById('txForm').dispatchEvent(new env.window.Event('submit'));
        await new Promise(r => setTimeout(r, 30));

        const savedState = JSON.parse(env.localStorage.getItem('butcepro_state_v4'));
        const createdTx = savedState.transactions.find(t => t.title === 'Migros süt' && t.note === 'Haftalık #market');
        assert.ok(createdTx, `${label}: saved transaction with note/items missing from state`);

        env.document.querySelector('[data-view="transactions"]').click();
        const editBtn = env.document.querySelector(`[data-edit-tx="${createdTx.id}"]`);
        assert.ok(editBtn, `${label}: missing [data-edit-tx="${createdTx.id}"] in transactions view`);
        editBtn.click();

        assert.ok(!advPanel.classList.contains('hidden'), `${label}: edit mode with note/items must auto-open #txAdvancedPanel`);
        assert.equal(submitBtn.textContent.trim(), 'Güncelle', `${label}: edit mode submit button text must be Güncelle`);
      } finally {
        env.cleanup();
      }
    }

    return 'txModal Studio hero amount, quick brand strip, catalog drawer, live detectMerchant, unified methods, collapsible advanced/receipt, edit auto-open, sticky footer & 0 indigo-400 verified';
  });

  // 33. v3.2.0 Instant Affordability Engine (#affordModal), Everyday Dashboard, Enhanced Focus Mode & Advisor/Wishlist Polish
  await record('v3.2.0 Instant Affordability Engine (#affordModal), Everyday Dashboard, Enhanced Focus Mode & Advisor/Wishlist Polish', async () => {
    const htmlVariants = [['kisisel_muhasebe.html', html]];
    if (fs.existsSync(WWW_INDEX_PATH)) {
      htmlVariants.push(['www/index.html', fs.readFileSync(WWW_INDEX_PATH, 'utf8')]);
    }

    // A) Mobile safe-area (#affordModalFooter + bpViewEnter opacity: 0.96), CHANGELOG v3.2.0, zero emojis & Option 2 continuity
    const mobCss = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'mobile-safe-area.css'), 'utf8');
    for (const cssMarker of ['#affordModal', '#affordModal > div', '#affordModalFooter', 'safe-area-inset-bottom', '@keyframes bpViewEnter']) {
      assert.ok(mobCss.includes(cssMarker), `web-mobile/mobile-safe-area.css missing v3.2.0 marker: ${cssMarker}`);
    }
    const bpViewEnterMatch = mobCss.match(/@keyframes\s+bpViewEnter\s*\{[\s\S]*?\}\s*\}/);
    assert.ok(bpViewEnterMatch && bpViewEnterMatch[0].includes('opacity: 0.96'), 'mobile-safe-area.css @keyframes bpViewEnter must start at opacity: 0.96');

    const changelogDoc = fs.readFileSync(path.join(ROOT_DIR, 'CHANGELOG.md'), 'utf8');
    assert.ok(changelogDoc.includes('## [3.2.0]'), 'CHANGELOG.md missing ## [3.2.0]');
    for (const relDoc of [
      'AGENTS.md',
      'CLAUDE.md',
      'README.md',
      'CHANGELOG.md',
      'docs/TECH_STACK_AND_ARCHITECTURE.md',
      'docs/ROADMAP.md',
      'docs/PLAY_STORE_CHECKLIST.md',
      'docs/PRIVACY_POLICY.md'
    ]) {
      const txt = fs.readFileSync(path.join(ROOT_DIR, relDoc), 'utf8');
      assert.equal(findDisallowedEmojis(txt).length, 0, `${relDoc} must contain 0 Unicode emojis`);
    }

    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
    assert.equal(pkg.name, 'butcepro-mobile', 'Option 2 continuity: package.json name must stay butcepro-mobile');
    assert.equal(pkg.version, '8.0.0', `package.json version must be 8.0.0, got ${pkg.version}`);
    const eb = fs.readFileSync(path.join(ROOT_DIR, 'electron-builder.yml'), 'utf8');
    assert.ok(eb.includes('appId: com.butcepro.desktop'), 'Option 2 continuity: electron-builder.yml appId must stay com.butcepro.desktop');
    const capCfg = fs.readFileSync(path.join(ROOT_DIR, 'capacitor.config.ts'), 'utf8');
    assert.ok(capCfg.includes("appId: 'com.butcepro.app'"), 'Option 2 continuity: capacitor.config.ts appId must stay com.butcepro.app');

    // B) Source token hygiene & full E2E VM across kisisel_muhasebe.html & www/index.html
    for (const [label, sourceContent] of htmlVariants) {
      assert.ok(sourceContent.includes("STORAGE_KEY = 'butcepro_state_v4'") && sourceContent.includes('ButceProDesktop') && sourceContent.includes('ButceProNativeBridge'), `${label}: Option 2 internal bridges/keys broken`);

      const blocks = [
        ['#txModal', '<div id="txModal"', '<div id="receiptModal"'],
        ['#affordModal', '<div id="affordModal"', '<div id="confirmModal"'],
        ['renderPlanWishlist', 'function renderPlanWishlist(', 'function renderPlanYearly('],
        ['renderAdvisor', 'function renderAdvisor(', 'function buildAllExcelSheetsData(']
      ];
      for (const [blkName, startMark, endMark] of blocks) {
        const sIdx = sourceContent.indexOf(startMark);
        const eIdx = sourceContent.indexOf(endMark, sIdx > -1 ? sIdx : 0);
        assert.ok(sIdx !== -1 && eIdx > sIdx, `${label}: could not isolate ${blkName} block`);
        const slice = sourceContent.slice(sIdx, eIdx);
        assert.ok(!slice.includes('hover:border-indigo-400'), `${label}: ${blkName} still contains stale hover:border-indigo-400`);
        assert.ok(!slice.includes('bg-indigo-500'), `${label}: ${blkName} still contains stale bg-indigo-500`);
      }

      const env = createFakeBrowser(sourceContent, {
        onLine: false,
        innerWidth: 390,
        innerHeight: 844,
        initialLocalStorage: {
          butcepro_state_v4: JSON.stringify({
            settings: { userName: 'Ahmet Usta', currency: '₺', focusMode: false, monthlyIncomeTarget: 0 },
            categories: [
              { id: 'exp-genel', name: 'Genel', type: 'expense', color: '#10B981', icon: 'bag', budget: 0 },
              { id: 'inc-genel', name: 'Gelir', type: 'income', color: '#10B981', icon: 'cash', budget: 0 }
            ],
            wallets: [],
            transactions: [],
            wishlist: [],
            recurringBills: [],
            subscriptions: [],
            installments: [],
            isSampleData: false,
            _updatedAt: Date.now()
          })
        }
      });

      try {
        // 1) Pure engine evaluateSimpleAffordability: green, amber, red, zero-record overrides & readyDateLabel
        const evalFn = env.window.evaluateSimpleAffordability;
        assert.equal(typeof evalFn, 'function', `${label}: missing window.evaluateSimpleAffordability`);

        const zeroEmpty = evalFn({ title: 'Tezgah', price: 5000, count: 1 });
        assert.equal(zeroEmpty.status, 'red', `${label}: empty budget with no overrides should return red`);
        assert.ok(zeroEmpty.readyDateLabel && zeroEmpty.readyDateLabel.length > 0, `${label}: missing readyDateLabel on empty state`);

        const greenRes = evalFn({
          title: 'Kahve Makinesi',
          price: 4000,
          count: 1,
          cashOverride: 60000,
          monthlyIncomeOverride: 70000,
          monthlyExpenseOverride: 30000
        });
        assert.equal(greenRes.status, 'green', `${label}: comfortable cash purchase must be green`);
        assert.equal(greenRes.badgeLabel, 'Rahat Alabilirsin');
        assert.equal(greenRes['peşin'].feasible, true);
        assert.equal(greenRes['peşin'].cashLeft, 56000);
        assert.equal(greenRes.readyDateLabel, 'Hemen alınabilir');
        assert.equal(greenRes.inputs.effectiveCash, 60000);

        const amberRes = evalFn({
          title: 'Buzdolabı',
          price: 24000,
          count: 1,
          cashOverride: 10000,
          monthlyIncomeOverride: 65000,
          monthlyExpenseOverride: 30000
        });
        assert.equal(amberRes.status, 'amber', `${label}: cash-short but installment-feasible purchase must be amber`);
        assert.equal(amberRes['peşin'].feasible, false);
        assert.equal(amberRes.taksit.feasible, true);
        assert.ok(amberRes.readyDateLabel && amberRes.readyDateLabel.includes('ay sonra'), `${label}: amber cash-short should compute future readyDateLabel, got "${amberRes.readyDateLabel}"`);

        const redRes = evalFn({
          title: 'Ticari Araç',
          price: 240000,
          count: 6,
          cashOverride: 5000,
          monthlyIncomeOverride: 35000,
          monthlyExpenseOverride: 32000
        });
        assert.equal(redRes.status, 'red', `${label}: overburdened purchase must be red`);
        assert.equal(redRes.badgeLabel, 'Şu An Bütçeni Zorlar');
        assert.equal(redRes['peşin'].feasible, false);
        assert.equal(redRes.taksit.feasible, false);
        assert.ok(redRes.readyDateLabel && redRes.readyDateLabel.length > 0);

        // 2) Everyday Dashboard controls & #affordModal launch
        const plainSum = env.document.getElementById('dashPlainSummary');
        const everydayBar = env.document.getElementById('dashEverydayActions');
        const qExpBtn = env.document.getElementById('dashQuickExpBtn');
        const qIncBtn = env.document.getElementById('dashQuickIncBtn');
        const openAffordDashBtn = env.document.getElementById('dashOpenAffordBtn');
        assert.ok(plainSum && everydayBar && qExpBtn && qIncBtn && openAffordDashBtn, `${label}: missing v3.2.0 dashboard plain summary or everyday action buttons`);

        openAffordDashBtn.click();
        const affordModal = env.document.getElementById('affordModal');
        const overrideToggle = env.document.getElementById('affordOverrideToggleBtn');
        const overridePanel = env.document.getElementById('affordOverridePanel');
        const verdictBox = env.document.getElementById('affordVerdictBox');
        const verdictBadge = env.document.getElementById('affordVerdictBadge');
        const cashCmp = env.document.getElementById('affordCashCompare');
        const instCmp = env.document.getElementById('affordInstallmentCompare');
        const modalFooter = env.document.getElementById('affordModalFooter');
        const saveWishBtn = env.document.getElementById('affordSaveWishBtn');
        const recordBuyBtn = env.document.getElementById('affordRecordPurchaseBtn');

        assert.ok(affordModal && !affordModal.classList.contains('hidden'), `${label}: #dashOpenAffordBtn must open #affordModal`);
        assert.ok(overrideToggle && overridePanel && overridePanel.classList.contains('hidden'), `${label}: #affordOverridePanel must start .hidden`);
        assert.ok(verdictBox && verdictBadge && cashCmp && instCmp && modalFooter && saveWishBtn && recordBuyBtn, `${label}: missing core #affordModal elements`);

        // 3) Override panel toggle + live green calculation + Save to Wishlist + Record Purchase -> #txModal
        overrideToggle.click();
        assert.ok(!overridePanel.classList.contains('hidden'), `${label}: clicking #affordOverrideToggleBtn must open #affordOverridePanel`);
        const aName = env.document.getElementById('affordItemName');
        const aPrice = env.document.getElementById('affordPrice');
        const aCash = env.document.getElementById('affordCashInput');
        const aInc = env.document.getElementById('affordIncomeInput');
        const aExp = env.document.getElementById('affordExpenseInput');
        aName.value = 'Yeni Telefon';
        aPrice.value = '12000';
        aCash.value = '80000';
        aInc.value = '70000';
        aExp.value = '30000';
        aPrice.dispatchEvent(new env.window.Event('input'));
        assert.equal(verdictBadge.textContent.trim(), 'Rahat Alabilirsin', `${label}: #affordModal live verdict mismatch`);
        assert.ok((cashCmp.textContent || '').includes('Peşin Alırsan') && (instCmp.textContent || '').includes('Taksitle Alırsan'), `${label}: Peşin vs Taksit comparison cards missing text`);

        saveWishBtn.click();
        assert.ok(affordModal.classList.contains('hidden'), `${label}: #affordSaveWishBtn must close #affordModal`);
        const stAfterWish = JSON.parse(env.localStorage.getItem('butcepro_state_v4'));
        assert.ok((stAfterWish.wishlist || []).some(w => w.title === 'Yeni Telefon' && Number(w.price) === 12000), `${label}: #affordSaveWishBtn must append item to wishlist`);

        env.window.openAffordModal({ title: 'Sütlük Dolap', price: 15000 });
        assert.ok(!affordModal.classList.contains('hidden'), `${label}: window.openAffordModal() failed to open #affordModal`);
        recordBuyBtn.click();
        assert.ok(affordModal.classList.contains('hidden'), `${label}: #affordRecordPurchaseBtn must close #affordModal`);
        const txModal = env.document.getElementById('txModal');
        assert.ok(txModal && !txModal.classList.contains('hidden'), `${label}: #affordRecordPurchaseBtn must open #txModal`);
        assert.equal(env.document.getElementById('txTitle').value, 'Sütlük Dolap', `${label}: #txTitle not prefilled from #affordModal`);
        assert.equal(env.document.getElementById('txAmount').value, '15000', `${label}: #txAmount not prefilled from #affordModal`);
        env.document.getElementById('cancelTxModalBtn').click();

        // 4) Enhanced Focus Mode (Sade Mod): #dashSimpleSummaryCard + 8 visible core tabs (incl. Kartlar & Birikim in v8.0.0) / 12 DOM tabs + #focusShowAllNavBtn toggle
        const focusBtn = env.document.getElementById('focusModeToggleBtn');
        assert.ok(focusBtn, `${label}: missing #focusModeToggleBtn`);
        focusBtn.click();
        assert.equal(focusBtn.textContent.trim(), 'Sade: Açık', `${label}: #focusModeToggleBtn must show 'Sade: Açık'`);
        assert.ok(env.document.getElementById('dashSimpleSummaryCard'), `${label}: Focus mode must render #dashSimpleSummaryCard`);

        const allNavBtns = [...env.document.querySelectorAll('#mainNav [data-view]')];
        assert.equal(allNavBtns.length, 12, `${label}: all 12 [data-view] buttons must remain in DOM during Focus Mode`);
        const visibleInFocus = allNavBtns.filter(b => !b.classList.contains('hidden')).map(b => b.dataset.view).sort();
        assert.deepEqual(visibleInFocus, ['advisor', 'calendar', 'dashboard', 'installments', 'investments', 'settings', 'transactions', 'wishlist'], `${label}: Focus Mode must show exact 8 core tabs`);

        const showAllBtn = env.document.getElementById('focusShowAllNavBtn');
        assert.ok(showAllBtn && !showAllBtn.classList.contains('hidden'), `${label}: #focusShowAllNavBtn must be visible in Focus Mode`);
        assert.equal(showAllBtn.textContent.trim(), 'Tüm Menüler (12)');
        showAllBtn.click();
        const visibleAfterExpand = [...env.document.querySelectorAll('#mainNav [data-view]')].filter(b => !b.classList.contains('hidden'));
        assert.equal(visibleAfterExpand.length, 12, `${label}: clicking #focusShowAllNavBtn must reveal all 12 tabs`);
        assert.equal(showAllBtn.textContent.trim(), 'Sade Menü');
        showAllBtn.click();
        assert.equal([...env.document.querySelectorAll('#mainNav [data-view]')].filter(b => !b.classList.contains('hidden')).length, 8, `${label}: clicking #focusShowAllNavBtn again must collapse back to 8 core tabs`);
        focusBtn.click();
        assert.equal(focusBtn.textContent.trim(), 'Sade');
        assert.ok(showAllBtn.classList.contains('hidden'), `${label}: exiting Focus Mode must hide #focusShowAllNavBtn`);

        // 5) Simplified Advisor & Wishlist ('Alabilir miyim?' -> openAffordModal)
        env.document.querySelector('[data-view="advisor"]').click();
        const advAffordBtn = env.document.getElementById('advisorOpenAffordModalBtn');
        const simPreview = env.document.getElementById('simLivePreview');
        const simQBtn = env.document.getElementById('simQuestionsToggleBtn');
        const simQPanel = env.document.getElementById('simQuestionsPanel');
        assert.ok(advAffordBtn && simPreview && simQBtn && simQPanel, `${label}: missing v3.2.0 Advisor simplified elements`);
        assert.ok(simQPanel.classList.contains('hidden'), `${label}: #simQuestionsPanel must start .hidden`);
        simQBtn.click();
        assert.ok(!simQPanel.classList.contains('hidden'), `${label}: clicking #simQuestionsToggleBtn must open #simQuestionsPanel`);
        const simAmt = env.document.getElementById('simItemAmount');
        simAmt.value = '10000';
        simAmt.dispatchEvent(new env.window.Event('input'));
        assert.ok(!simPreview.classList.contains('hidden'), `${label}: entering #simItemAmount must populate and show #simLivePreview`);
        advAffordBtn.click();
        assert.ok(!affordModal.classList.contains('hidden'), `${label}: #advisorOpenAffordModalBtn must open #affordModal`);
        env.document.getElementById('closeAffordModalBtn').click();

        env.document.querySelector('[data-view="wishlist"]').click();
        const wishAffordBtn = env.document.querySelector('[data-afford-wish][data-test-wish]');
        assert.ok(wishAffordBtn, `${label}: wishlist item missing [data-afford-wish][data-test-wish] button`);
        assert.equal(wishAffordBtn.textContent.trim(), 'Alabilir miyim?', `${label}: wishlist test button label must be 'Alabilir miyim?'`);
        wishAffordBtn.click();
        assert.ok(!affordModal.classList.contains('hidden'), `${label}: wishlist 'Alabilir miyim?' button must open #affordModal`);
        assert.equal(env.document.getElementById('affordItemName').value, 'Yeni Telefon');
        assert.equal(env.document.getElementById('affordPrice').value, '12000');
      } finally {
        env.cleanup();
      }
    }

    return 'evaluateSimpleAffordability (green/amber/red/overrides), #affordModal, everyday dashboard, Sade Mod (6->12 #focusShowAllNavBtn), Advisor/Wishlist polish, #affordModalFooter/bpViewEnter & 0 indigo-400/bg-indigo-500 verified';
  });

  // 34. v3.3.0 Quick Veresiye Ledger (#dashVeresiyeCard), Down-Payment Affordability (#affordPresetStrip/#affordBudgetMeter) & Global Zumrut Denge Cleanup
  await record('v3.3.0 Quick Veresiye Ledger (#dashVeresiyeCard), Down-Payment Affordability (#affordPresetStrip/#affordBudgetMeter) & Global Zumrut Denge Cleanup', async () => {
    const htmlVariants = [['kisisel_muhasebe.html', html]];
    if (fs.existsSync(WWW_INDEX_PATH)) {
      htmlVariants.push(['www/index.html', fs.readFileSync(WWW_INDEX_PATH, 'utf8')]);
    }

    // A) Mobile 390px overflow guards, CHANGELOG v3.3.0, 0 emojis across 8 .md docs & Option 2 continuity
    const mobCss = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'mobile-safe-area.css'), 'utf8');
    for (const cssMarker of ['#affordPresetStrip', '#affordBudgetMeter', '#dashVeresiyeCard', '#debtFilterTabs']) {
      assert.ok(mobCss.includes(cssMarker), `web-mobile/mobile-safe-area.css missing v3.3.0 mobile guard: ${cssMarker}`);
    }

    const changelogDoc = fs.readFileSync(path.join(ROOT_DIR, 'CHANGELOG.md'), 'utf8');
    assert.ok(changelogDoc.includes('## [3.3.0]'), 'CHANGELOG.md missing ## [3.3.0]');
    for (const relDoc of [
      'AGENTS.md',
      'CLAUDE.md',
      'README.md',
      'CHANGELOG.md',
      'docs/TECH_STACK_AND_ARCHITECTURE.md',
      'docs/ROADMAP.md',
      'docs/PLAY_STORE_CHECKLIST.md',
      'docs/PRIVACY_POLICY.md'
    ]) {
      const txt = fs.readFileSync(path.join(ROOT_DIR, relDoc), 'utf8');
      assert.equal(findDisallowedEmojis(txt).length, 0, `${relDoc} must contain 0 Unicode emojis`);
    }

    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
    assert.equal(pkg.name, 'butcepro-mobile', 'Option 2 continuity: package.json name must stay butcepro-mobile');
    assert.equal(pkg.version, '8.0.0', `package.json version must be 8.0.0, got ${pkg.version}`);
    const eb = fs.readFileSync(path.join(ROOT_DIR, 'electron-builder.yml'), 'utf8');
    assert.ok(eb.includes('appId: com.butcepro.desktop'), 'Option 2 continuity: electron-builder.yml appId must stay com.butcepro.desktop');
    const capCfg = fs.readFileSync(path.join(ROOT_DIR, 'capacitor.config.ts'), 'utf8');
    assert.ok(capCfg.includes("appId: 'com.butcepro.app'"), 'Option 2 continuity: capacitor.config.ts appId must stay com.butcepro.app');

    // B) Global Zumrut Denge sweep (0 legacy indigo classes) & full E2E VM across kisisel_muhasebe.html and www/index.html
    for (const [label, sourceContent] of htmlVariants) {
      for (const staleCls of ['hover:border-indigo-400', 'bg-indigo-600', 'hover:bg-indigo-500']) {
        assert.ok(!sourceContent.includes(staleCls), `${label}: stale legacy class still present globally: ${staleCls}`);
      }
      assert.ok(sourceContent.includes("STORAGE_KEY = 'butcepro_state_v4'") && sourceContent.includes('ButceProDesktop') && sourceContent.includes('ButceProNativeBridge'), `${label}: Option 2 internal bridges/keys broken`);

      const env = createFakeBrowser(sourceContent, {
        onLine: false,
        innerWidth: 390,
        innerHeight: 844,
        initialLocalStorage: {
          butcepro_state_v4: JSON.stringify({
            settings: { userName: 'Esnaf Test', currency: '₺', focusMode: false, monthlyIncomeTarget: 0 },
            categories: [
              { id: 'exp-diger', name: 'Diğer Gider', type: 'expense', color: '#10B981', icon: 'bag', budget: 0 },
              { id: 'inc-diger', name: 'Diğer Gelir', type: 'income', color: '#10B981', icon: 'cash', budget: 0 }
            ],
            wallets: [{ id: 'w-cash', name: 'Kasa', balance: 45000, currency: 'TRY' }],
            transactions: [],
            personalDebts: [],
            wishlist: [],
            recurringBills: [],
            subscriptions: [],
            installments: [],
            isSampleData: false,
            _updatedAt: Date.now()
          })
        }
      });

      try {
        // 1) evaluateSimpleAffordability downPayment logic (green, amber, red, financedAmount, cashAfterDownPayment, cashUsagePct, monthlyLoadPct)
        const evalFn = env.window.evaluateSimpleAffordability;
        assert.equal(typeof evalFn, 'function', `${label}: missing window.evaluateSimpleAffordability`);

        const dpGreen = evalFn({
          title: 'Makine',
          price: 40000,
          count: 6,
          downPayment: 10000,
          cashOverride: 60000,
          monthlyIncomeOverride: 80000,
          monthlyExpenseOverride: 30000
        });
        assert.equal(dpGreen.status, 'green', `${label}: affordable downPayment + installments must be green`);
        assert.equal(dpGreen.downPayment, 10000);
        assert.equal(dpGreen.financedAmount, 30000);
        assert.equal(dpGreen.cashAfterDownPayment, 50000);
        assert.ok(dpGreen.cashUsagePct > 0 && dpGreen.cashUsagePct <= 150, `${label}: invalid cashUsagePct=${dpGreen.cashUsagePct}`);
        assert.ok(dpGreen.monthlyLoadPct > 0 && dpGreen.monthlyLoadPct <= 150, `${label}: invalid monthlyLoadPct=${dpGreen.monthlyLoadPct}`);

        const dpAmber = evalFn({
          title: 'Stok',
          price: 40000,
          count: 6,
          downPayment: 20000,
          cashOverride: 25000,
          monthlyIncomeOverride: 80000,
          monthlyExpenseOverride: 30000
        });
        assert.equal(dpAmber.status, 'amber', `${label}: downPayment thinning safety buffer must be amber`);
        assert.equal(dpAmber.financedAmount, 20000);
        assert.equal(dpAmber.cashAfterDownPayment, 5000);

        const dpRed = evalFn({
          title: 'Ekipman',
          price: 50000,
          count: 6,
          downPayment: 20000,
          cashOverride: 10000,
          monthlyIncomeOverride: 90000,
          monthlyExpenseOverride: 20000
        });
        assert.equal(dpRed.status, 'red', `${label}: downPayment exceeding ready cash must be red`);
        assert.equal(dpRed.cashAfterDownPayment, -10000);
        assert.equal(dpRed.taksit.feasible, false);
        assert.equal(dpRed.cashUsagePct, 150);

        // 2) #affordModal presets, downPaymentRow visibility & #affordBudgetMeter
        env.document.getElementById('dashOpenAffordBtn').click();
        const presetStrip = env.document.getElementById('affordPresetStrip');
        const dpRow = env.document.getElementById('affordDownPaymentRow');
        const dpInput = env.document.getElementById('affordDownPayment');
        const countSel = env.document.getElementById('affordCount');
        const budgetMeter = env.document.getElementById('affordBudgetMeter');
        const cashBar = env.document.getElementById('affordCashMeterBar');
        const monthlyBar = env.document.getElementById('affordMonthlyMeterBar');
        assert.ok(presetStrip && dpRow && dpInput && countSel && budgetMeter && cashBar && monthlyBar, `${label}: missing v3.3.0 #affordModal preset/downPayment/meter elements`);
        assert.ok(dpRow.classList.contains('hidden'), `${label}: #affordDownPaymentRow must be hidden when count===1`);

        const presetBtn = env.document.querySelector('#affordPresetStrip [data-afford-preset="cihaz"]');
        assert.ok(presetBtn, `${label}: missing cihaz preset chip in #affordPresetStrip`);
        presetBtn.click();
        assert.ok(Number(countSel.value) > 1, `${label}: cihaz preset must select installments`);
        assert.ok(!dpRow.classList.contains('hidden'), `${label}: #affordDownPaymentRow must appear when count > 1`);
        assert.ok(Number(dpInput.value) > 0, `${label}: cihaz preset must populate #affordDownPayment`);
        assert.ok(typeof cashBar.style.width === 'string' && cashBar.style.width.endsWith('%'), `${label}: #affordCashMeterBar width not updated`);
        assert.ok(typeof monthlyBar.style.width === 'string' && monthlyBar.style.width.endsWith('%'), `${label}: #affordMonthlyMeterBar width not updated`);

        countSel.value = '1';
        countSel.dispatchEvent(new env.window.Event('change'));
        assert.ok(dpRow.classList.contains('hidden'), `${label}: switching count back to 1 must hide #affordDownPaymentRow`);
        countSel.value = '6';
        countSel.dispatchEvent(new env.window.Event('change'));
        assert.ok(!dpRow.classList.contains('hidden'), `${label}: switching count to 6 must show #affordDownPaymentRow`);
        env.document.querySelector('#affordDownPctChips [data-afford-dp-pct="20"]')?.click();
        assert.equal(Number(dpInput.value), Math.round(Number(env.document.getElementById('affordPrice').value) * 0.2), `${label}: %20 chip must set 20% downPayment`);
        env.document.getElementById('closeAffordModalBtn').click();

        // 3) #dashVeresiyeCard, #dashVeresiyeDrawer, settlePersonalDebtRecord (partial/full/Undo, zero double-count) & #debtFilterTabs
        const verCard = env.document.getElementById('dashVeresiyeCard');
        const verDrawer = env.document.getElementById('dashVeresiyeDrawer');
        const verToggle = env.document.getElementById('dashVeresiyeToggleBtn');
        const verAllBtn = env.document.getElementById('dashVeresiyeAllBtn');
        assert.ok(verCard && verDrawer && verToggle && verAllBtn, `${label}: missing #dashVeresiyeCard controls on dashboard`);
        assert.ok(verDrawer.classList.contains('bp-form-drawer') && verDrawer.classList.contains('hidden'), `${label}: #dashVeresiyeDrawer must start .bp-form-drawer.hidden`);

        verToggle.click();
        assert.ok(!verDrawer.classList.contains('hidden'), `${label}: clicking #dashVeresiyeToggleBtn must open #dashVeresiyeDrawer`);
        env.document.getElementById('dashVeresiyeDir').value = 'receivable';
        env.document.getElementById('dashVeresiyePerson').value = 'Veli Usta';
        env.document.getElementById('dashVeresiyeAmount').value = '2000';
        env.document.getElementById('dashVeresiyeNote').value = 'Toptan malzeme';
        verDrawer.dispatchEvent(new env.window.Event('submit'));

        let st = JSON.parse(env.localStorage.getItem('butcepro_state_v4'));
        const createdDebt = (st.personalDebts || []).find(d => d.person === 'Veli Usta');
        assert.ok(createdDebt && createdDebt.amount === 2000 && !createdDebt.settled, `${label}: Veresiye drawer submit failed to save debt`);
        assert.equal(typeof env.window.settlePersonalDebtRecord, 'function', `${label}: missing window.settlePersonalDebtRecord`);

        const clickLatestUndo = () => {
          const toastBtns = [...env.document.querySelectorAll('#toastContainer button')].filter(b => b.textContent.trim() === 'Geri Al');
          assert.ok(toastBtns.length > 0, `${label}: expected Geri Al undo button in #toastContainer`);
          toastBtns[toastBtns.length - 1].click();
        };

        // 3a) Partial payment + single linked tx + Undo
        const partialRes = env.window.settlePersonalDebtRecord(createdDebt.id, 500);
        assert.equal(partialRes.ok, true);
        st = JSON.parse(env.localStorage.getItem('butcepro_state_v4'));
        assert.equal(st.personalDebts.find(d => d.id === createdDebt.id).amount, 1500, `${label}: partial settlement must reduce remaining debt to 1500`);
        assert.equal(st.transactions.filter(t => t.debtRefId === createdDebt.id).length, 1, `${label}: partial settlement must create exactly 1 linked transaction`);
        clickLatestUndo();
        st = JSON.parse(env.localStorage.getItem('butcepro_state_v4'));
        assert.equal(st.personalDebts.find(d => d.id === createdDebt.id).amount, 2000, `${label}: Undo must restore debt amount to 2000`);
        assert.equal(st.transactions.filter(t => t.debtRefId === createdDebt.id).length, 0, `${label}: Undo must remove linked partial transaction`);

        // 3b) Full one-click dashboard settle + zero double-count guard + Undo + re-settle
        const dashSettleBtn = env.document.querySelector(`[data-dash-settle-debt="${createdDebt.id}"]`);
        assert.ok(dashSettleBtn, `${label}: missing [data-dash-settle-debt="${createdDebt.id}"] in #dashVeresiyeCard`);
        dashSettleBtn.click();
        st = JSON.parse(env.localStorage.getItem('butcepro_state_v4'));
        assert.equal(st.personalDebts.find(d => d.id === createdDebt.id).settled, true, `${label}: full settle must mark debt settled=true`);
        assert.equal(st.transactions.filter(t => t.debtRefId === createdDebt.id).length, 1, `${label}: full settle must create exactly 1 linked transaction`);
        const dupPartial = env.window.settlePersonalDebtRecord(createdDebt.id, 100);
        assert.equal(dupPartial.ok, false, `${label}: settling already-settled debt partially must be blocked`);
        assert.equal(JSON.parse(env.localStorage.getItem('butcepro_state_v4')).transactions.filter(t => t.debtRefId === createdDebt.id).length, 1, `${label}: no double-count transaction allowed`);
        clickLatestUndo();
        st = JSON.parse(env.localStorage.getItem('butcepro_state_v4'));
        assert.equal(st.personalDebts.find(d => d.id === createdDebt.id).settled, false, `${label}: Undo must reopen settled debt`);
        assert.equal(st.transactions.filter(t => t.debtRefId === createdDebt.id).length, 0, `${label}: Undo must remove full-settle transaction`);

        // Settle Veli Usta again and add an open payable for #debtFilterTabs verification
        env.document.querySelector(`[data-dash-settle-debt="${createdDebt.id}"]`).click();
        env.document.getElementById('dashVeresiyeToggleBtn').click();
        env.document.getElementById('dashVeresiyeDir').value = 'payable';
        env.document.getElementById('dashVeresiyePerson').value = 'Tedarikçi A';
        env.document.getElementById('dashVeresiyeAmount').value = '800';
        env.document.getElementById('dashVeresiyeDrawer').dispatchEvent(new env.window.Event('submit'));

        env.document.getElementById('dashVeresiyeAllBtn').click();
        const filterTabs = env.document.getElementById('debtFilterTabs');
        assert.ok(filterTabs, `${label}: #dashVeresiyeAllBtn must navigate to Veresiye ledger with #debtFilterTabs`);
        assert.equal([...filterTabs.querySelectorAll('[data-debt-filter]')].length, 4, `${label}: #debtFilterTabs must have 4 filter tabs`);

        env.document.querySelector('#debtFilterTabs [data-debt-filter="payable"]').click();
        const payableHtml = env.document.getElementById('viewContainer')?.textContent || '';
        assert.ok(payableHtml.includes('Tedarikçi A') && !payableHtml.includes('Veli Usta'), `${label}: payable filter must show Tedarikçi A only`);

        env.document.querySelector('#debtFilterTabs [data-debt-filter="settled"]').click();
        const settledHtml = env.document.getElementById('viewContainer')?.textContent || '';
        assert.ok(settledHtml.includes('Veli Usta') && !settledHtml.includes('Tedarikçi A'), `${label}: settled filter must show Veli Usta only`);
      } finally {
        env.cleanup();
      }
    }

    return 'evaluateSimpleAffordability downPayment/meters, #affordPresetStrip/#affordDownPaymentRow/#affordBudgetMeter, #dashVeresiyeCard/settlePersonalDebtRecord/Undo/#debtFilterTabs & global 0 legacy indigo verified';
  });

  // 35. Test #40 — v4.0.0 Security, PBKDF2 PIN, XSS/CSV/JSON Sanitizers, Fail-Closed Updater, CSP, E2EE & Build-Time Tailwind
  await record('v4.0.0 Security, PBKDF2 PIN, XSS/CSV/JSON Sanitizers, Fail-Closed Updater, CSP, E2EE & Build-Time Tailwind', async () => {
    // A) Build-time Tailwind CSS + Desktop CSP, safeStorage, Fail-Closed Updater & HTTPS Strict Signing
    const buildTwPath = path.join(ROOT_DIR, 'scripts', 'build-tailwind.mjs');
    assert.ok(fs.existsSync(buildTwPath), 'Missing scripts/build-tailwind.mjs');
    runNodeCheck(fs.readFileSync(buildTwPath, 'utf8'), 'scripts/build-tailwind.mjs');
    const appTwCssPath = path.join(VENDOR_DIR, 'app-tailwind.css');
    assert.ok(fs.existsSync(appTwCssPath), 'Missing vendor/app-tailwind.css');
    const appTwSize = fs.statSync(appTwCssPath).size;
    assert.ok(appTwSize > 15 * 1024, `vendor/app-tailwind.css must be > 15 KB, got ${appTwSize}`);

    const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'desktop', 'electron-main.cjs'), 'utf8');
    for (const marker of ['Content-Security-Policy', "object-src 'none'", "frame-ancestors 'none'", 'butcepro:secure-store-get', 'butcepro:secure-store-set', 'butcepro:secure-store-delete', 'safeStorage', 'sha256Verified', 'zoomIn', 'zoomOut', 'resetZoom']) {
      assert.ok(mainSrc.includes(marker), `desktop/electron-main.cjs missing v4.0.0 security/menu marker: ${marker}`);
    }
    const preloadSrc = fs.readFileSync(path.join(ROOT_DIR, 'desktop', 'preload.cjs'), 'utf8');
    for (const marker of ['secureStoreGet', 'secureStoreSet', 'secureStoreDelete']) {
      assert.ok(preloadSrc.includes(marker), `desktop/preload.cjs missing safeStorage bridge API: ${marker}`);
    }
    const eb = fs.readFileSync(path.join(ROOT_DIR, 'electron-builder.yml'), 'utf8');
    assert.ok(eb.includes('compression: maximum') && eb.includes('electronLanguages'), 'electron-builder.yml must set compression: maximum and electronLanguages');

    // Fail-closed updater unit check (rejects missing SHA-256 when requireSha256=true)
    const updater = require(path.join(ROOT_DIR, 'desktop', 'updater.cjs'));
    await assert.rejects(
      () => updater.downloadReleaseAsset({
        downloadUrl: 'https://github.com/TReaperTR/Vardenk/releases/download/v8.0.0/Vardenk-Setup-8.0.0.exe',
        destPath: path.join(os.tmpdir(), `vardenk-failclosed-${Date.now()}.exe`),
        expectedSha256: '',
        requireSha256: true
      }),
      /SHA-256|sha256|bütünlük/i,
      'updater.downloadReleaseAsset with requireSha256=true must fail closed when expectedSha256 is empty'
    );

    // Deep pinCode + token scrubbing in desktop/vault.cjs & desktop/sqlite-db.cjs
    const vault = require(path.join(ROOT_DIR, 'desktop', 'vault.cjs'));
    const sqliteMod = require(path.join(ROOT_DIR, 'desktop', 'sqlite-db.cjs'));
    const dirtyState = {
      categories: [{ id: 'market', name: 'Market' }],
      transactions: [{ id: 't1', title: 'Test', amount: 10, date: '2026-11-26', type: 'expense' }],
      settings: { pinCode: '4242', pinSalt: 'deadbeef', pinIter: 100000, githubToken: 'sample-qa' },
      syncConfig: { token: 'ghp_sync_secret_999', gistId: 'g1' }
    };
    const tmpSecDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vardenk-sec-v4-'));
    try {
      const vRes = vault.writeVaultBackup(tmpSecDir, { stateJson: JSON.stringify(dirtyState), kind: 'auto' });
      assert.equal(vRes.ok, true, 'vault.writeVaultBackup must succeed');
      const vRead = vault.readLatestVaultBackup(tmpSecDir);
      assert.equal(vRead.ok, true);
      assert.ok(!vRead.stateJson.includes('4242') && !vRead.stateJson.includes('deadbeef') && !vRead.stateJson.includes('sample-qa') && !vRead.stateJson.includes('ghp_sync_secret_999'),
        'desktop/vault.cjs must deeply scrub pinCode/pinSalt/pinIter/tokens');

      const eng = sqliteMod.openSqliteEngine(':memory:');
      try {
        eng.syncFromState(dirtyState);
        const loaded = eng.loadState();
        assert.equal(loaded.ok, true);
        assert.ok(!loaded.stateJson.includes('4242') && !loaded.stateJson.includes('deadbeef') && !loaded.stateJson.includes('sample-qa'),
          'desktop/sqlite-db.cjs must deeply scrub pinCode/pinSalt/tokens');
      } finally {
        eng.close();
      }
    } finally {
      fs.rmSync(tmpSecDir, { recursive: true, force: true });
    }

    // HTTPS timestamp & strict signing verification + CI gates
    const signMod = await import(pathToFileURL(path.join(ROOT_DIR, 'scripts', 'sign-windows.mjs')).href);
    assert.equal(signMod.DEFAULT_TIMESTAMP_SERVER, 'https://timestamp.digicert.com', 'sign-windows.mjs must default to HTTPS DigiCert timestamp server');
    const winWf = fs.readFileSync(path.join(ROOT_DIR, '.github', 'workflows', 'windows-exe.yml'), 'utf8');
    const androidWf = fs.readFileSync(path.join(ROOT_DIR, '.github', 'workflows', 'android-apk.yml'), 'utf8');
    for (const m of ['actions/cache@v4', '.blockmap', 'latest.yml', '--strict']) {
      assert.ok(winWf.includes(m), `windows-exe.yml missing v4.0.0 marker: ${m}`);
    }
    for (const m of ['paths:', 'actions/cache@v4', 'testStandardDebugUnitTest', 'STRICT_RELEASE_SIGNING', 'mapping-']) {
      assert.ok(androidWf.includes(m), `android-apk.yml missing v4.0.0 marker: ${m}`);
    }

    // B) Live VM security tests across kisisel_muhasebe.html & www/index.html
    const htmlVariants = [['kisisel_muhasebe.html', html]];
    if (fs.existsSync(WWW_INDEX_PATH)) {
      htmlVariants.push(['www/index.html', fs.readFileSync(WWW_INDEX_PATH, 'utf8')]);
    }
    for (const [label, sourceContent] of htmlVariants) {
      const env = createFakeBrowser(sourceContent, { onLine: false });
      try {
        // Sanitizers
        assert.equal(env.window.sanitizeHttpUrl('javascript:alert(1)'), '', `${label}: javascript: URL must be blocked`);
        assert.equal(env.window.sanitizeHttpUrl('data:text/html,<svg>'), '', `${label}: data: URL must be blocked`);
        assert.equal(env.window.sanitizeHttpUrl('https://vardenk.app/item'), 'https://vardenk.app/item', `${label}: valid https URL must pass`);
        assert.ok(!env.window.sanitizeCssColor('red;background:url(x)').includes(';'), `${label}: CSS injection must be blocked`);
        assert.equal(env.window.sanitizeCssColor('#10B981'), '#10B981', `${label}: valid hex color must pass`);
        assert.equal(env.window.sanitizeCsvCell('=SUM(A1:A2)'), `"'=SUM(A1:A2)"`, `${label}: CSV formula injection must be neutralized`);
        assert.equal(env.window.sanitizeCsvCell('+cmd|x'), `"'+cmd|x"`, `${label}: CSV + prefix must be neutralized`);

        // PBKDF2 PIN hash + legacy migration + 5-fail lockout
        const legacyState = { settings: { pinCode: '1923' } };
        const migrated = env.window.VardenkPinSecurity.migrateLegacyPlaintextPinSync(legacyState);
        assert.equal(migrated, true, `${label}: legacy plaintext PIN must migrate`);
        assert.equal(legacyState.settings.pinCode, '', `${label}: legacy plaintext pinCode must be cleared after migration`);
        const pinRec = env.window.VardenkPinSecurity.readHashRecord();
        assert.ok(pinRec && pinRec.alg === 'PBKDF2-SHA256' && pinRec.salt && pinRec.hash, `${label}: PBKDF2 hash record missing`);
        const goodPin = await env.window.VardenkPinSecurity.verifyPin('1923');
        assert.equal(goodPin.ok, true, `${label}: valid migrated PIN must verify`);
        let lastFail = null;
        for (let attempt = 0; attempt < 5; attempt++) {
          lastFail = await env.window.VardenkPinSecurity.verifyPin('9999');
        }
        assert.equal(lastFail.ok, false);
        assert.equal(lastFail.locked, true, `${label}: 5 failed PIN attempts must trigger lockout`);
        assert.ok(lastFail.waitSec >= 25, `${label}: lockout waitSec must be >= 25s, got ${lastFail.waitSec}`);
        env.window.VardenkPinSecurity.resetFailures();
        await env.window.VardenkPinSecurity.clearPin();

        // Real WebCrypto Zero-Knowledge E2EE (vardenk-e2ee-v1 / PBKDF2-SHA256 + AES-256-GCM)
        const enRes = await env.window.VardenkE2EE.enable('Vardenk-QA-Secret#2026');
        assert.equal(enRes.ok, true);
        assert.ok(String(enRes.recoveryKey || '').startsWith('VDK-'), `${label}: E2EE enable must produce VDK- recovery key`);
        const plainSample = JSON.stringify({ secretTx: 'GizliEsnafOdeme', amount: 9876.5 });
        const envelope = await env.window.VardenkE2EE.encryptPayload(plainSample);
        assert.equal(env.window.VardenkE2EE.isEnvelope(envelope), true, `${label}: encrypted payload must be valid vardenk-e2ee-v1 envelope`);
        assert.equal(envelope.format, 'vardenk-e2ee-v1');
        assert.ok(!JSON.stringify(envelope).includes('GizliEsnafOdeme'), `${label}: ciphertext envelope must not leak plaintext`);
        const decrypted = await env.window.VardenkE2EE.decryptPayload(envelope);
        assert.equal(decrypted, plainSample, `${label}: E2EE decrypt must reproduce exact plaintext`);
        await env.window.VardenkE2EE.disable();
      } finally {
        env.cleanup();
      }
    }

    return `Build-time Tailwind (${(appTwSize / 1024).toFixed(1)} KB), CSP, safeStorage, fail-closed updater, PBKDF2 PIN+lockout, XSS/CSV sanitizers, deep pinCode scrub & AES-256-GCM E2EE verified`;
  });

  // 36. Test #41 — v4.0.0 Accessibility, 10k Pagination, Mobile Sade Mod Nav, Android Parity & privacy.html Sync
  await record('v4.0.0 Accessibility, 10k Pagination, Mobile Sade Mod Nav, Android Parity & privacy.html Sync', async () => {
    // A) privacy.html, sw.js, mobile-safe-area.css, run-ui-audit.mjs, run-e2e-audit.mjs & package.json
    const privacyHtml = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'privacy.html'), 'utf8');
    assert.equal(findDisallowedEmojis(privacyHtml).length, 0, 'web-mobile/privacy.html must have 0 emojis');
    for (const m of ['8.0.0', 'vardenk_ledger.db', 'vardenk_db_v1', 'Vardenk-Yedekler', 'MediaStore.Downloads', 'vardenk-e2ee-v1']) {
      assert.ok(privacyHtml.includes(m), `web-mobile/privacy.html missing v8.0.0 sync marker: ${m}`);
    }
    const swSrc = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'sw.js'), 'utf8');
    assert.ok(swSrc.includes('butcepro-shell-v8.0.0') && swSrc.includes('./vendor/app-tailwind.css') && !swSrc.includes('tailwindcss-3.4.17.js'),
      'web-mobile/sw.js must use butcepro-shell-v8.0.0 and ./vendor/app-tailwind.css');
    const mobCss = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'mobile-safe-area.css'), 'utf8');
    assert.ok(mobCss.includes('--bp-vv-height') && mobCss.includes('#dayEndCashModal') && mobCss.includes('#stmtImportModal'),
      'web-mobile/mobile-safe-area.css must define --bp-vv-height and v4.0.0 modal sheet guards');

    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
    assert.ok(pkg.scripts['build:css'] && pkg.scripts['qa:e2e'], 'package.json must expose build:css and qa:e2e scripts');
    const uiAuditSrc = fs.readFileSync(path.join(ROOT_DIR, 'scripts', 'run-ui-audit.mjs'), 'utf8');
    for (const m of ['sqlite-db.cjs', 'vault.cjs', 'app-tailwind.css']) {
      assert.ok(uiAuditSrc.includes(m), `scripts/run-ui-audit.mjs freshness check missing: ${m}`);
    }
    const e2ePath = path.join(ROOT_DIR, 'scripts', 'run-e2e-audit.mjs');
    assert.ok(fs.existsSync(e2ePath), 'Missing scripts/run-e2e-audit.mjs');
    const e2eSrc = fs.readFileSync(e2ePath, 'utf8');
    runNodeCheck(e2eSrc, 'scripts/run-e2e-audit.mjs');
    assert.equal(findDisallowedEmojis(e2eSrc).length, 0, 'scripts/run-e2e-audit.mjs must have 0 emojis');

    // B) Android v4.0.0 / versionCode 16 parity & unit tests
    const appGradle = fs.readFileSync(path.join(ROOT_DIR, 'android', 'app', 'build.gradle'), 'utf8');
    assert.ok(appGradle.includes('STRICT_RELEASE_SIGNING'), 'android/app/build.gradle must support STRICT_RELEASE_SIGNING');
    const mainManifest = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'main', 'AndroidManifest.xml'), 'utf8');
    for (const m of ['android.intent.action.SEND', 'ButceProCompactWidgetProvider', 'VardenkQuickTileService']) {
      assert.ok(mainManifest.includes(m), `AndroidManifest.xml missing v4.0.0 feature: ${m}`);
    }
    const mainActKt = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'main', 'java', 'com', 'butcepro', 'app', 'MainActivity.kt'), 'utf8');
    for (const m of ['WindowInsetsCompat.Type.ime()', '--bp-ime-height', 'butcepro:shared-content']) {
      assert.ok(mainActKt.includes(m), `MainActivity.kt missing v4.0.0 feature: ${m}`);
    }
    const sqliteKt = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'main', 'java', 'com', 'butcepro', 'app', 'VardenkSqliteStore.kt'), 'utf8');
    for (const m of ['PRAGMA synchronous = NORMAL', 'txCount', 'totalAmount']) {
      assert.ok(sqliteKt.includes(m), `VardenkSqliteStore.kt missing parity marker: ${m}`);
    }
    const widgetXml = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'main', 'res', 'layout', 'widget_butcepro.xml'), 'utf8');
    assert.ok(!widgetXml.includes('#E0E7FF'), 'widget_butcepro.xml must not contain legacy #E0E7FF indigo');
    const androidV4Files = [
      'main/java/com/butcepro/app/VardenkSecureStore.kt',
      'main/java/com/butcepro/app/VardenkHelpers.kt',
      'main/java/com/butcepro/app/ButceProCompactWidgetProvider.kt',
      'main/java/com/butcepro/app/VardenkQuickTileService.kt',
      'test/java/com/butcepro/app/VardenkUnitTests.kt'
    ];
    for (const rel of androidV4Files) {
      const full = path.join(ANDROID_SRC_DIR, rel);
      assert.ok(fs.existsSync(full), `Missing Android v4.0.0 source/test file: android/app/src/${rel}`);
      assert.equal(findDisallowedEmojis(fs.readFileSync(full, 'utf8')).length, 0, `Emoji found in android/app/src/${rel}`);
    }
    const instrTest = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'androidTest', 'java', 'com', 'getcapacitor', 'myapp', 'ExampleInstrumentedTest.java'), 'utf8');
    assert.ok(instrTest.includes('com.butcepro.app'), 'ExampleInstrumentedTest.java must assert com.butcepro.app');

    // C) Live VM: Accessible Modals, Mobile Sade Mod Nav, 10k Pagination & Shared Content Bridge
    const htmlVariants = [['kisisel_muhasebe.html', html]];
    if (fs.existsSync(WWW_INDEX_PATH)) {
      htmlVariants.push(['www/index.html', fs.readFileSync(WWW_INDEX_PATH, 'utf8')]);
    }
    for (const [label, sourceContent] of htmlVariants) {
      const bulkTxs = [];
      for (let i = 0; i < 10000; i++) {
        bulkTxs.push({
          id: `pg_tx_${i}`,
          type: i % 4 === 0 ? 'income' : 'expense',
          title: `Ölçek İşlemi #${i}`,
          amount: 100 + (i % 50),
          date: `2026-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`,
          categoryId: 'market',
          method: 'card',
          profileId: 'personal'
        });
      }
      const env = createFakeBrowser(sourceContent, {
        onLine: false,
        innerWidth: 390,
        innerHeight: 844,
        initialLocalStorage: {
          butcepro_state_v4: JSON.stringify({
            isSampleData: false,
            categories: [{ id: 'market', name: 'Market', icon: 'cart', color: '#10B981', budget: 5000 }],
            transactions: bulkTxs,
            wallets: [{ id: 'w1', name: 'Nakit', balance: 5000, currency: 'TRY' }],
            settings: { focusMode: true, theme: 'obsidian', currency: '₺' }
          })
        }
      });
      try {
        // Accessible modal manager (role="dialog", aria-modal="true", inert bg & close restore)
        env.window.openAffordModal({ title: 'Test Ürün', price: 1500 });
        const affModal = env.document.getElementById('affordModal');
        assert.ok(!affModal.classList.contains('hidden'), `${label}: affordModal must open`);
        assert.equal(affModal.getAttribute('role'), 'dialog', `${label}: openAccessibleModal must set role="dialog"`);
        assert.equal(affModal.getAttribute('aria-modal'), 'true', `${label}: openAccessibleModal must set aria-modal="true"`);
        env.window.closeAccessibleModal(affModal);
        assert.ok(affModal.classList.contains('hidden'), `${label}: closeAccessibleModal must close affordModal`);

        // Mobile Sade Mod bottom nav slot 4 -> v8.0.0 keeps Birikim direct navigation (no surprise #affordModal hijack)
        const mnavInv = env.document.querySelector('#mobileBottomNav [data-mnav="investments"]');
        assert.ok(mnavInv, `${label}: #mobileBottomNav [data-mnav="investments"] must remain in DOM`);
        assert.ok((mnavInv.textContent || '').includes('Birikim'), `${label}: Sade Mod slot 4 label must stay Birikim in v8.0.0`);
        mnavInv.click();
        assert.ok(affModal.classList.contains('hidden'), `${label}: Sade Mod slot 4 click must navigate to Birikim without hijacking #affordModal`);
        assert.ok(env.document.getElementById('investmentsSubTabs'), `${label}: clicking Birikim in Sade Mod must render Birikim view`);

        // 10,000-row single-DOM pagination capped at 100 rows
        env.document.querySelector('[data-view="transactions"]').click();
        const scopeSel = env.document.getElementById('filterScope');
        assert.ok(scopeSel, `${label}: missing #filterScope`);
        scopeSel.value = 'all';
        scopeSel.dispatchEvent(new env.window.Event('change'));
        const loadMoreBtn = env.document.getElementById('txLoadMoreBtn');
        const pageStatus = env.document.getElementById('txPageStatus');
        assert.ok(loadMoreBtn && pageStatus, `${label}: 10k transactions view must render #txLoadMoreBtn and #txPageStatus`);
        const editBtns = env.document.querySelectorAll('[data-edit-tx]');
        assert.equal(editBtns.length, 100, `${label}: 10k transactions must paginate initial render to exactly 100 rows (single DOM), got ${editBtns.length}`);

        // Shared receipt content event (Android ACTION_SEND -> #txModal prefill)
        env.window.dispatchEvent(new env.window.CustomEvent('butcepro:shared-content', {
          detail: { subject: 'Migros Dekont', text: '26.11.2026 tarihinde Migros mağazasından 345,50 TL harcama yapıldı' }
        }));
        const txModal = env.document.getElementById('txModal');
        assert.ok(!txModal.classList.contains('hidden'), `${label}: butcepro:shared-content must open #txModal`);
        assert.equal(env.document.getElementById('txAmount')?.value, '345.5', `${label}: shared-content must prefill #txAmount`);
        assert.equal(env.document.getElementById('txDate')?.value, '2026-11-26', `${label}: shared-content must parse TR date into #txDate`);
      } finally {
        env.cleanup();
      }
    }

    return 'openAccessibleModal, Sade Mod mobile nav, 10k 100-row single-DOM pagination, shared-content bridge, Android v4.0.0 parity & privacy.html sync verified';
  });

  // 37. Test #42 — v4.0.0 Esnaf Profiles, Veresiye payments[]/Wallet, Gün Sonu Kasa, Statement Importer, Card cutoffDay, Multi-Currency, Rollover & Receipt Blobs
  await record('v4.0.0 Esnaf Profiles, Veresiye payments[]/Wallet, Gün Sonu Kasa, Statement Importer, Card cutoffDay, Multi-Currency, Rollover & Receipt Blobs', async () => {
    const htmlVariants = [['kisisel_muhasebe.html', html]];
    if (fs.existsSync(WWW_INDEX_PATH)) {
      htmlVariants.push(['www/index.html', fs.readFileSync(WWW_INDEX_PATH, 'utf8')]);
    }
    for (const [label, sourceContent] of htmlVariants) {
      // Static markers for deep accounting features
      for (const marker of ['receipt_blobs', 'realizedTrades', 'rolloverEnabled', 'getCategoryEffectiveBudget', 'trFxRateWrap', 'dashFreshStartCard', 'profileSwitcherBtn', 'dayEndCashModal', 'stmtImportModal']) {
        assert.ok(sourceContent.includes(marker), `${label}: missing v4.0.0 Esnaf/Accounting marker: ${marker}`);
      }

      // 1) Empty clean start -> #dashFreshStartCard 3-step guide
      const emptyEnv = createFakeBrowser(sourceContent, {
        onLine: false,
        initialLocalStorage: {
          butcepro_state_v4: JSON.stringify({
            isSampleData: false,
            categories: [{ id: 'market', name: 'Market', icon: 'cart', color: '#10B981', budget: 4000, rolloverEnabled: true }],
            transactions: [],
            wallets: [{ id: 'w_cash', name: 'Nakit Kasa', balance: 1000, currency: 'TRY' }],
            settings: { theme: 'obsidian', currency: '₺' }
          })
        }
      });
      try {
        assert.ok(emptyEnv.document.getElementById('dashFreshStartCard'), `${label}: clean empty state must display #dashFreshStartCard`);
      } finally {
        emptyEnv.cleanup();
      }

      // 2) Full Esnaf & Deep Accounting VM journey
      const env = createFakeBrowser(sourceContent, {
        onLine: false,
        initialLocalStorage: {
          butcepro_live_rates_v1: JSON.stringify({ updatedAt: Date.now(), rates: { USD: 40, EUR: 44, GBP: 50, GRAM: 3500 } }),
          butcepro_state_v4: JSON.stringify({
            isSampleData: false,
            activeProfileId: 'personal',
            profiles: [
              { id: 'personal', name: 'Kişisel', type: 'personal' },
              { id: 'business', name: 'İşletme / Dükkân', type: 'business' }
            ],
            categories: [
              { id: 'market', name: 'Market', icon: 'cart', color: '#10B981', budget: 5000, rolloverEnabled: true },
              { id: 'diger', name: 'Diğer', icon: 'tag', color: '#10B981', budget: 3000 }
            ],
            wallets: [
              { id: 'w_cash', name: 'Nakit Kasa', balance: 5000, currency: 'TRY', profileId: 'personal' },
              { id: 'w_usd', name: 'Dolar Kasa', balance: 200, currency: 'USD', profileId: 'personal' }
            ],
            creditCards: [
              { id: 'cc_1', name: 'Bonus Kart', limit: 20000, cutoffDay: 15, dueDay: 25, profileId: 'personal' }
            ],
            transactions: [
              { id: 'tx_cc_1', type: 'expense', title: 'Kart Alışveriş', amount: 1500, date: '2026-11-10', categoryId: 'market', method: 'card', cardId: 'cc_1', profileId: 'personal' },
              { id: 'tx_cc_2', type: 'expense', title: 'Gelecek Ekstre Alışveriş', amount: 800, date: '2026-11-20', categoryId: 'market', method: 'card', cardId: 'cc_1', profileId: 'personal' },
              { id: 'tx_biz_1', type: 'income', title: 'Dükkân Satışı', amount: 3200, date: '2026-11-26', categoryId: 'diger', method: 'cash', profileId: 'business' }
            ],
            personalDebts: [
              { id: 'debt_v4', direction: 'receivable', person: 'Mehmet Usta', amount: 2000, originalAmount: 2000, settled: false, profileId: 'personal' }
            ],
            settings: { theme: 'obsidian', currency: '₺' }
          })
        }
      });
      try {
        // Veresiye payments[] history + target wallet balance sync + Undo
        const settleRes = env.window.settlePersonalDebtRecord('debt_v4', 600, { walletId: 'w_cash' });
        assert.equal(settleRes.ok, true, `${label}: Veresiye partial settle with walletId must succeed`);
        let st = JSON.parse(env.localStorage.getItem('butcepro_state_v4'));
        const updatedDebt = st.personalDebts.find(d => d.id === 'debt_v4');
        assert.equal(updatedDebt.amount, 1400, `${label}: remaining Veresiye must be 1400`);
        assert.ok(Array.isArray(updatedDebt.payments) && updatedDebt.payments.length === 1 && updatedDebt.payments[0].amount === 600,
          `${label}: Veresiye must record payment history in d.payments[]`);
        assert.equal(st.wallets.find(w => w.id === 'w_cash').balance, 5600, `${label}: receivable settle must credit target wallet (+600)`);
        const undoBtns = [...env.document.querySelectorAll('#toastContainer button')].filter(b => b.textContent.trim() === 'Geri Al');
        assert.ok(undoBtns.length > 0, `${label}: expected Undo button after Veresiye wallet settle`);
        undoBtns[undoBtns.length - 1].click();
        st = JSON.parse(env.localStorage.getItem('butcepro_state_v4'));
        assert.equal(st.personalDebts.find(d => d.id === 'debt_v4').amount, 2000, `${label}: Undo must restore Veresiye amount`);
        assert.equal(st.wallets.find(w => w.id === 'w_cash').balance, 5000, `${label}: Undo must revert target wallet balance to 5000`);

        // Gün Sonu Kasa Mutabakatı modal (#dashDayEndBtn -> #dayEndCashModal)
        const dayEndBtn = env.document.getElementById('dashDayEndBtn');
        const dayEndModal = env.document.getElementById('dayEndCashModal');
        assert.ok(dayEndBtn && dayEndModal, `${label}: missing #dashDayEndBtn / #dayEndCashModal`);
        dayEndBtn.click();
        assert.ok(!dayEndModal.classList.contains('hidden'), `${label}: clicking #dashDayEndBtn must open #dayEndCashModal`);
        assert.equal(dayEndModal.getAttribute('role'), 'dialog', `${label}: #dayEndCashModal must have role="dialog"`);
        assert.ok(env.document.getElementById('dayEndCountedCash') && env.document.getElementById('dayEndPrintBtn'), `${label}: missing #dayEndCountedCash / #dayEndPrintBtn`);
        env.window.closeAccessibleModal(dayEndModal);

        // Smart Bank Statement Importer (CSV semicolon/Turkish + #stmtImportModal)
        const csvParsed = env.window.parseStatementCsvText('Tarih;Açıklama;Tutar\n26.11.2026;Migros Market;-450,75\n26.11.2026;Müşteri Havale;1.250,00');
        assert.equal(csvParsed.delimiter, ';', `${label}: CSV must auto-detect semicolon delimiter`);
        assert.equal(csvParsed.rows.length, 2, `${label}: CSV must parse 2 data rows`);
        const openStmtBtn = env.document.getElementById('openStmtImportBtn') || (env.document.querySelector('[data-view="transactions"]').click(), env.document.getElementById('openStmtImportBtn'));
        const stmtModal = env.document.getElementById('stmtImportModal');
        assert.ok(openStmtBtn && stmtModal, `${label}: missing #openStmtImportBtn / #stmtImportModal`);
        openStmtBtn.click();
        assert.ok(!stmtModal.classList.contains('hidden'), `${label}: clicking #openStmtImportBtn must open #stmtImportModal`);
        env.window.closeAccessibleModal(stmtModal);

        // Card cutoffDay statement summary (Cari vs Gelecek Ekstre & availableLimit)
        const cardSummary = env.window.getCardStatementSummary(
          { id: 'cc_1', name: 'Bonus Kart', limit: 20000, cutoffDay: 15, dueDay: 25 },
          2026,
          10
        );
        assert.ok(cardSummary && typeof cardSummary.availableLimit === 'number', `${label}: getCardStatementSummary must return availableLimit`);
        assert.equal(cardSummary.currentStatementDue, 1500, `${label}: current cutoff cycle spend must be 1500`);
        assert.equal(cardSummary.nextStatementPreview, 800, `${label}: post-cutoff next cycle spend must be 800`);
        assert.equal(cardSummary.availableLimit, 17700, `${label}: availableLimit must reflect single-charge card spend (20000 - 2300 = 17700)`);

        // Profile Switcher (Kişisel <-> İşletme)
        const profBtn = env.document.getElementById('profileSwitcherBtn');
        assert.ok(profBtn, `${label}: missing #profileSwitcherBtn`);
        profBtn.click();
        st = JSON.parse(env.localStorage.getItem('butcepro_state_v4'));
        assert.equal(st.activeProfileId, 'business', `${label}: clicking #profileSwitcherBtn must switch to business profile`);
      } finally {
        env.cleanup();
      }
    }

    return '#dashFreshStartCard, Veresiye payments[]+wallet+Undo, #dayEndCashModal, CSV/XLSX #stmtImportModal, card cutoffDay, Kişisel/İşletme profiles, multi-currency, rollover & receipt_blobs verified';
  });

  // 38. Test #43 — v4.1.0 Rapor #2 Düzeltmeleri (DEK E2EE + Recovery, PIN 100k, liveRates.rates, 11-View Profile Isolation, detectMerchant, Card cutoffDay 31, EOCD XLSX/CSV, Orphan Blobs, Tailwind /12, CSP+Async safeStorage & Android Parity)
  await record('v4.1.0 Rapor #2 Düzeltmeleri: DEK E2EE + Recovery, PIN 100k, liveRates.rates, Profile Isolation, detectMerchant, Card cutoffDay 31, EOCD XLSX, Tailwind /12, CSP+Async safeStorage & Android Parity', async () => {
    const zlib = require('node:zlib');

    // A) Tailwind /12 opacity classes, Desktop CSP cdn.jsdelivr.net, async safeStorage, pc-server security headers & 3-way privacy parity
    const appTwCss = fs.readFileSync(path.join(VENDOR_DIR, 'app-tailwind.css'), 'utf8');
    for (const cls of ['.bg-emerald-500\\/12', '.bg-rose-500\\/12', '.bg-amber-500\\/12']) {
      assert.ok(appTwCss.includes(cls), `vendor/app-tailwind.css missing v4.1.0 /12 opacity selector: ${cls}`);
    }
    assert.ok(!fs.existsSync(path.join(VENDOR_DIR, 'tailwindcss-3.4.17.js')), 'Dead vendor/tailwindcss-3.4.17.js must not exist');

    const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'desktop', 'electron-main.cjs'), 'utf8');
    assert.ok(mainSrc.includes('https://cdn.jsdelivr.net'), 'desktop/electron-main.cjs APP_CSP connect-src must allow https://cdn.jsdelivr.net');
    assert.ok(mainSrc.includes('isAsyncEncryptionAvailable') && mainSrc.includes('encryptStringAsync') && mainSrc.includes('decryptStringAsync'),
      'desktop/electron-main.cjs must use async safeStorage APIs (isAsyncEncryptionAvailable/encryptStringAsync/decryptStringAsync)');
    assert.ok(html.includes('function inferQuickCategory('), 'kisisel_muhasebe.html must define inferQuickCategory() for statement import preview');

    const pcServerSrc = fs.readFileSync(path.join(ROOT_DIR, 'scripts', 'pc-server.mjs'), 'utf8');
    for (const hdr of ['Content-Security-Policy', 'X-Frame-Options', 'Referrer-Policy', 'build-tailwind.mjs']) {
      assert.ok(pcServerSrc.includes(hdr), `scripts/pc-server.mjs missing v4.1.0 security/freshness marker: ${hdr}`);
    }
    const buildDeskSrc = fs.readFileSync(path.join(ROOT_DIR, 'scripts', 'build-desktop.mjs'), 'utf8');
    assert.ok(buildDeskSrc.includes('.blockmap') && buildDeskSrc.includes('latest.yml'), 'scripts/build-desktop.mjs must hash .blockmap and latest.yml in SHA256SUMS.txt');

    // 3-way privacy parity (docs/PRIVACY_POLICY.md, web-mobile/privacy.html, #privacyPolicyModal in HTML)
    const privDoc = fs.readFileSync(path.join(ROOT_DIR, 'docs', 'PRIVACY_POLICY.md'), 'utf8');
    const privHtml = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'privacy.html'), 'utf8');
    for (const m of ['8.0.0', 'cdn.jsdelivr.net', 'openfoodfacts.org', 'api.microlink.io']) {
      assert.ok(privDoc.includes(m), `docs/PRIVACY_POLICY.md missing 3-way parity marker: ${m}`);
      assert.ok(privHtml.includes(m), `web-mobile/privacy.html missing 3-way parity marker: ${m}`);
      assert.ok(html.includes(m), `kisisel_muhasebe.html #privacyPolicyModal missing 3-way parity marker: ${m}`);
    }

    // B) Android v4.1.0 (versionCode 17) BackgroundPushPolicy, incremental VardenkSqliteStore, VardenkHelpers, 2x1 autoSize & >=12 JUnit tests
    const pluginKt = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'main', 'java', 'com', 'butcepro', 'app', 'ButceProNativePlugin.kt'), 'utf8');
    for (const m of ['vardenk_e2ee_conf_v1', 'BackgroundPushPolicy', 'dirtyTxIds', 'deletedTxIds']) {
      assert.ok(pluginKt.includes(m), `ButceProNativePlugin.kt missing v4.1.0 marker: ${m}`);
    }
    const helpersKt = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'main', 'java', 'com', 'butcepro', 'app', 'VardenkHelpers.kt'), 'utf8');
    for (const m of ['BackgroundPushPolicy', 'sync_github_token', 'pinSalt', 'pinIter', 'canExecutePlaintextPush']) {
      assert.ok(helpersKt.includes(m), `VardenkHelpers.kt missing v4.1.0 marker: ${m}`);
    }
    const sqliteKt = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'main', 'java', 'com', 'butcepro', 'app', 'VardenkSqliteStore.kt'), 'utf8');
    for (const m of ['profile_id', 'snapshots', 'dirtyTxIds', 'deletedTxIds']) {
      assert.ok(sqliteKt.includes(m), `VardenkSqliteStore.kt missing v4.1.0 incremental/profile marker: ${m}`);
    }
    const compactXml = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'main', 'res', 'layout', 'widget_butcepro_compact.xml'), 'utf8');
    assert.ok(compactXml.includes('widgetCompactDailySafe') && compactXml.includes('autoSizeTextType'), 'widget_butcepro_compact.xml must enable autoSizeTextType on widgetCompactDailySafe');
    const junitKt = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'test', 'java', 'com', 'butcepro', 'app', 'VardenkUnitTests.kt'), 'utf8');
    const junitTestCount = (junitKt.match(/@Test\b/g) || []).length;
    assert.ok(junitTestCount >= 12, `VardenkUnitTests.kt must contain >= 12 @Test cases, found ${junitTestCount}`);

    // CI workflow v4.1.0 hardening markers
    const winWf = fs.readFileSync(path.join(ROOT_DIR, '.github', 'workflows', 'windows-exe.yml'), 'utf8');
    assert.ok(winWf.includes('npm run qa:e2e') && winWf.includes("ArgumentList '--smoke-test' -Wait -PassThru") && winWf.includes('generate_release_notes: false'),
      'windows-exe.yml missing v4.1.0 qa:e2e / Start-Process smoke / release-notes race fix');
    const androidWf = fs.readFileSync(path.join(ROOT_DIR, '.github', 'workflows', 'android-apk.yml'), 'utf8');
    assert.ok(androidWf.includes('SHA256SUMS-android.txt') && androidWf.includes('COMPILE_SDK'), 'android-apk.yml missing v4.1.0 dynamic SDK cache or SHA256SUMS-android.txt');

    // C) Build synthetic deflated ZIP+XML .xlsx with Central Directory + EOCD (0x06054b50) for live parser verification
    function crc32Buf(buf) {
      let c = 0xffffffff;
      for (let i = 0; i < buf.length; i++) {
        c ^= buf[i];
        for (let b = 0; b < 8; b++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
      }
      return (c ^ 0xffffffff) >>> 0;
    }
    function buildDeflatedEocdXlsx() {
      const ss = '<?xml version="1.0" encoding="UTF-8"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>Tarih</t></si><si><t>Açıklama</t></si><si><t>Tutar</t></si><si><t>26.11.2026</t></si><si><t>V41 EOCD &amp; Toptancı</t></si></sst>';
      const sh = '<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row><row r="2"><c r="A2" t="s"><v>3</v></c><c r="B2" t="s"><v>4</v></c><c r="C2"><v>1890.50</v></c></row><row r="3"><c r="A3" t="inlineStr"><is><t>26.11.2026</t></is></c><c r="B3" t="inlineStr"><is><t>Kargo </t><t>&amp; Paket</t></is></c><c r="C3"><v>-120.25</v></c></row></sheetData></worksheet>';
      const files = [
        { name: 'xl/sharedStrings.xml', data: Buffer.from(ss, 'utf8') },
        { name: 'xl/worksheets/sheet1.xml', data: Buffer.from(sh, 'utf8') }
      ];
      const locals = [];
      const centrals = [];
      let off = 0;
      for (const f of files) {
        const nb = Buffer.from(f.name, 'utf8');
        const comp = zlib.deflateRawSync(f.data);
        const crc = crc32Buf(f.data);
        const lh = Buffer.alloc(30);
        lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(8, 8);
        lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(f.data.length, 22); lh.writeUInt16LE(nb.length, 26);
        locals.push(lh, nb, comp);
        const ch = Buffer.alloc(46);
        ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(8, 10);
        ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(f.data.length, 24); ch.writeUInt16LE(nb.length, 28); ch.writeUInt32LE(off, 42);
        centrals.push(ch, nb);
        off += lh.length + nb.length + comp.length;
      }
      const cBuf = Buffer.concat(centrals);
      const eocd = Buffer.alloc(22);
      eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(files.length, 8); eocd.writeUInt16LE(files.length, 10); eocd.writeUInt32LE(cBuf.length, 12); eocd.writeUInt32LE(off, 16);
      return Buffer.concat([...locals, cBuf, eocd]);
    }
    const syntheticXlsxBuf = buildDeflatedEocdXlsx();

    // D) Live VM verification across kisisel_muhasebe.html & www/index.html
    const htmlVariants = [['kisisel_muhasebe.html', html]];
    if (fs.existsSync(WWW_INDEX_PATH)) {
      htmlVariants.push(['www/index.html', fs.readFileSync(WWW_INDEX_PATH, 'utf8')]);
    }
    for (const [label, sourceContent] of htmlVariants) {
      for (const m of ['wrappedKeyPass', 'wrappedKeyRecovery', 'recoverWithKey', 'pruneOrphanReceiptBlobs', 'printing-day-end', 'dayEndModalDateSub', 'clearPinConfirmBox', 'syncE2eeRecoveryInput', 'syncE2eeRecoverBtn', "closest('.hidden')", 'liveRates.rates', 'cardStmtSettled']) {
        assert.ok(sourceContent.includes(m), `${label}: missing v4.1.0 marker: ${m}`);
      }
      assert.ok(!sourceContent.includes('py-0.2') && !sourceContent.includes('border-b-dashed'), `${label}: invalid Tailwind classes py-0.2/border-b-dashed must be removed`);

      const env = createFakeBrowser(sourceContent, {
        onLine: false,
        initialLocalStorage: {
          butcepro_live_rates_v1: JSON.stringify({ updatedAt: Date.now(), rates: { USD: 40, EUR: 44, GBP: 50, GRAM: 3500 } }),
          butcepro_state_v4: JSON.stringify({
            isSampleData: false,
            activeProfileId: 'personal',
            profiles: [
              { id: 'personal', name: 'Kişisel', type: 'personal' },
              { id: 'business', name: 'İşletme / Dükkân', type: 'business' }
            ],
            categories: [{ id: 'market', name: 'Market', icon: 'cart', color: '#10B981', budget: 5000 }],
            wallets: [
              { id: 'w_try', name: 'Nakit', balance: 1000, currency: 'TRY', profileId: 'personal' },
              { id: 'w_usd', name: 'USD Kasa', balance: 100, currency: 'USD', profileId: 'personal' },
              { id: 'w_biz', name: 'Dükkan Kasası', balance: 99999, currency: 'TRY', profileId: 'business' }
            ],
            creditCards: [
              { id: 'cc31', name: 'Ay Sonu Kart', limit: 30000, cutoffDay: 31, dueDay: 10, profileId: 'personal' }
            ],
            transactions: [
              { id: 'tx_c31', type: 'expense', title: 'Ay Sonu Harcama', amount: 1200, date: '2026-10-31', categoryId: 'market', method: 'Kredi Kartı', cardId: 'cc31', profileId: 'personal' },
              { id: 'tx_biz_only', type: 'income', title: 'İşletme Faturası', amount: 50000, date: '2026-11-10', categoryId: 'market', method: 'Nakit', profileId: 'business' }
            ],
            liveRates: { updatedAt: Date.now(), rates: { USD: 40, EUR: 44, GBP: 50, GRAM: 3500 } },
            settings: { theme: 'obsidian', currency: '₺' }
          })
        }
      });

      try {
        // 1) DEK E2EE v2 + wrappedKeyPass + wrappedKeyRecovery + BOTH recoverWithKey signatures + fail-closed when locked
        const en = await env.window.VardenkE2EE.enable('V41-Master-Pass!');
        assert.equal(en.ok, true);
        assert.ok(String(en.recoveryKey || '').startsWith('VDK-'), `${label}: missing VDK- recovery key`);
        const plain = JSON.stringify({ check: 'V41_DEK_SECRET', amount: 777 });
        const envObj = await env.window.VardenkE2EE.encryptPayload(plain);
        assert.equal(envObj.v, 2, `${label}: E2EE envelope must be v2 DEK format`);
        assert.ok(envObj.wrappedKeyPass && envObj.wrappedKeyRecovery, `${label}: DEK envelope must include wrappedKeyPass and wrappedKeyRecovery`);
        assert.ok(!JSON.stringify(envObj).includes('V41_DEK_SECRET'), `${label}: DEK envelope must not leak plaintext`);
        await assert.rejects(() => env.window.VardenkE2EE.decryptPayload(envObj, 'WrongPass999!'), /.+/, `${label}: wrong passphrase must reject`);

        // Signature 1: (envelope, recoveryKey, newPass)
        const r1 = await env.window.VardenkE2EE.recoverWithKey(envObj, en.recoveryKey, 'NewPass-One#26');
        assert.equal(r1.ok, true, `${label}: recoverWithKey(env, key, pass) must succeed`);
        assert.equal(r1.plainJson, plain);
        assert.equal(await env.window.VardenkE2EE.decryptPayload(r1.reWrappedEnvelope, 'NewPass-One#26'), plain);

        // Signature 2: (recoveryKey, newPass, envelope)
        const r2 = await env.window.VardenkE2EE.recoverWithKey(r1.recoveryKey || en.recoveryKey, 'NewPass-Two#26', r1.reWrappedEnvelope);
        assert.equal(r2.ok, true, `${label}: recoverWithKey(key, pass, env) must succeed`);
        assert.equal(r2.plainJson, plain);
        await env.window.VardenkE2EE.disable();

        // 2) PIN 100,000 iteration upgrade from legacy 2500-iter sync hash
        const legState = { settings: { pinCode: '2468' } };
        env.window.VardenkPinSecurity.migrateLegacyPlaintextPinSync(legState);
        const beforeUpg = env.window.VardenkPinSecurity.readHashRecord();
        assert.equal(beforeUpg.iter, 2500);
        const verOk = await env.window.VardenkPinSecurity.verifyPin('2468');
        assert.equal(verOk.ok, true);
        const afterUpg = env.window.VardenkPinSecurity.readHashRecord();
        assert.equal(afterUpg.iter, 100000, `${label}: first valid PIN login must upgrade iter from 2500 to 100000`);
        await env.window.VardenkPinSecurity.clearPin();

        // 3) liveRates.rates multi-currency conversion & profile isolation (personal netWorth excludes business 99,999 wallet!)
        const qSum = env.window.ButceProNativeBridge.getQuickSummary();
        assert.ok(qSum && qSum.netWorth >= 4900 && qSum.netWorth < 20000,
          `${label}: personal netWorth should convert 100 USD*40 + 1000 TRY (~5000) and exclude business 99999 wallet, got ${qSum && qSum.netWorth}`);

        // 4) detectMerchant false-positive fixes via live #txModal title input
        env.document.getElementById('openAddTxBtn').click();
        const txTitleEl = env.document.getElementById('txTitle');
        const txMerchEl = env.document.getElementById('txMerchant');
        const checkMerch = (titleVal) => {
          txMerchEl.value = '';
          txTitleEl.value = titleVal;
          txTitleEl.dispatchEvent(new env.window.Event('input'));
          return txMerchEl.value || '';
        };
        assert.notEqual(checkMerch('Depo Kira'), 'opet', `${label}: 'Depo Kira' must NOT match opet`);
        assert.notEqual(checkMerch('Rehberlik Hizmeti'), 'uber', `${label}: 'Rehberlik' must NOT match uber`);
        assert.notEqual(checkMerch('Ahmet Yılmaz — Alacak Tahsilatı'), 'thy', `${label}: Veresiye Tahsilatı must NOT match thy`);
        assert.equal(checkMerch('Opet Akaryakıt İstasyonu'), 'opet', `${label}: 'Opet Akaryakıt' must match opet`);
        env.window.closeAccessibleModal(env.document.getElementById('txModal'));

        // 5) Card cutoffDay 31 & totalUsedLimit
        const c31Sum = env.window.getCardStatementSummary(
          { id: 'cc31', name: 'Ay Sonu Kart', limit: 30000, cutoffDay: 31, dueDay: 10 },
          2026,
          9
        );
        assert.equal(c31Sum.currentStatementDue, 1200, `${label}: cutoffDay 31 must include Oct 31 spend in October statement`);
        assert.equal(c31Sum.totalUsedLimit, 1200, `${label}: getCardStatementSummary must expose totalUsedLimit=1200`);

        // 6) EOCD + deflated .xlsx parser & quoted multi-line CSV parser
        const csvRes = env.window.parseStatementCsvText('Tarih;Açıklama;Tutar\n26.11.2026;"Çok satırlı\naçıklama; test";1.250\n26.11.2026;Eksi;500,00-\n26.11.2026;Parantez;(2.400,50)');
        assert.equal(csvRes.rows.length, 3, `${label}: quoted multi-line CSV must parse 3 rows, got ${csvRes.rows.length}`);
        const xlsxRes = await env.window.parseStatementXlsxBuffer(syntheticXlsxBuf);
        assert.equal(xlsxRes.rows.length, 2, `${label}: deflated EOCD .xlsx must parse 2 rows, got ${xlsxRes.rows.length}`);
        assert.equal(xlsxRes.rows[0][1], 'V41 EOCD & Toptancı', `${label}: .xlsx XML entity decode failed`);
        assert.equal(xlsxRes.rows[1][1], 'Kargo & Paket', `${label}: .xlsx multi-<t> inlineStr decode failed`);
      } finally {
        env.cleanup();
      }
    }

    return `DEK E2EE v2 + 2-sig VDK recovery, PIN 100k upgrade, liveRates.rates FX + profile isolation, detectMerchant word-boundary, cutoffDay 31, deflated EOCD XLSX + multi-line CSV, Tailwind /12, CSP cdn.jsdelivr.net, async safeStorage, 3-way privacy & Android (${junitTestCount} JUnit) verified`;
  });

  // 39. Test #44 — v4.2.0 Zümrüt Denge 2.0 3B Stüdyo & Tipografi Kapısı (WebP 3B Varlıklar, Değişken .woff2, MIME, Bento KPI, SVG Karar Kadranı, PIN Nokta Şeridi, Buzlu Cam Mobil Bar & Android Widget 2.0)
  await record('v4.2.0 Zümrüt Denge 2.0 3B Stüdyo & Tipografi Kapısı: 5 WebP (<240 KB), 4 .woff2 (wOF2), MIME, Bento KPI, SVG Karar Kadranı, PIN 4-Nokta & Android Widget 2.0', async () => {
    // A) 5 3D WebP assets in web-mobile/assets/ & www/assets/ (RIFF....WEBP, each < 65 KB, total < 240 KB)
    const expectedWebp = [
      'hero-vault-3d.webp',
      'afford-compass-3d.webp',
      'esnaf-kasa-3d.webp',
      'portfolio-gems-3d.webp',
      'sync-orbit-3d.webp'
    ];
    let totalWebpBytes = 0;
    for (const fname of expectedWebp) {
      const srcPath = path.join(WEB_MOBILE_DIR, 'assets', fname);
      const wwwPath = path.join(ROOT_DIR, 'www', 'assets', fname);
      assert.ok(fs.existsSync(srcPath), `Missing 3D WebP source asset: web-mobile/assets/${fname}`);
      assert.ok(fs.existsSync(wwwPath), `Missing synced 3D WebP asset: www/assets/${fname}`);
      const srcBuf = fs.readFileSync(srcPath);
      const wwwBuf = fs.readFileSync(wwwPath);
      assert.ok(srcBuf.length >= 1024 && srcBuf.length < 65 * 1024, `3D WebP ${fname} size out of range (<65 KB): ${srcBuf.length} B`);
      assert.equal(srcBuf.subarray(0, 4).toString('ascii'), 'RIFF', `3D WebP ${fname} missing RIFF header`);
      assert.equal(srcBuf.subarray(8, 12).toString('ascii'), 'WEBP', `3D WebP ${fname} missing WEBP signature`);
      assert.ok(srcBuf.equals(wwwBuf), `www/assets/${fname} does not match web-mobile/assets/${fname}`);
      totalWebpBytes += srcBuf.length;
    }
    assert.ok(totalWebpBytes < 240 * 1024, `Total 3D WebP asset budget exceeded (<240 KB): ${(totalWebpBytes / 1024).toFixed(1)} KB`);

    // B) 4 Variable .woff2 fonts in vendor/fonts/ & www/vendor/fonts/ (wOF2 magic 77 4F 46 32) + offline vendor/fonts.css
    const expectedWoff2 = [
      'plus-jakarta-sans-latin.woff2',
      'plus-jakarta-sans-latin-ext.woff2',
      'inter-latin.woff2',
      'inter-latin-ext.woff2'
    ];
    let totalWoff2Bytes = 0;
    for (const fname of expectedWoff2) {
      const srcPath = path.join(VENDOR_DIR, 'fonts', fname);
      const wwwPath = path.join(ROOT_DIR, 'www', 'vendor', 'fonts', fname);
      assert.ok(fs.existsSync(srcPath), `Missing variable font: vendor/fonts/${fname}`);
      assert.ok(fs.existsSync(wwwPath), `Missing synced variable font: www/vendor/fonts/${fname}`);
      const srcBuf = fs.readFileSync(srcPath);
      const wwwBuf = fs.readFileSync(wwwPath);
      assert.ok(srcBuf.length > 10 * 1024, `Variable font ${fname} unexpectedly small: ${srcBuf.length} B`);
      assert.equal(srcBuf[0], 0x77, `${fname}: byte 0 must be 0x77 ('w')`);
      assert.equal(srcBuf[1], 0x4f, `${fname}: byte 1 must be 0x4F ('O')`);
      assert.equal(srcBuf[2], 0x46, `${fname}: byte 2 must be 0x46 ('F')`);
      assert.equal(srcBuf[3], 0x32, `${fname}: byte 3 must be 0x32 ('2')`);
      assert.ok(srcBuf.equals(wwwBuf), `www/vendor/fonts/${fname} does not match vendor/fonts/${fname}`);
      totalWoff2Bytes += srcBuf.length;
    }
    const fontsCss = fs.readFileSync(path.join(VENDOR_DIR, 'fonts.css'), 'utf8');
    assert.ok(!/https?:\/\//i.test(fontsCss), 'vendor/fonts.css must contain 0 remote http(s) URLs');
    assert.ok(fontsCss.includes('Plus Jakarta Sans') && fontsCss.includes("'Inter'") && fontsCss.includes("format('woff2')"),
      'vendor/fonts.css must declare Plus Jakarta Sans and Inter @font-face woff2 rules');

    // C) www/index.html zero remote script/link & zero Google Fonts remnants
    assert.ok(fs.existsSync(WWW_INDEX_PATH), 'Missing www/index.html');
    const wwwHtml = fs.readFileSync(WWW_INDEX_PATH, 'utf8');
    assert.ok(!/<script\b[^>]*\bsrc\s*=\s*["']https?:/i.test(wwwHtml), 'www/index.html must contain 0 remote <script src="http..."> tags');
    assert.ok(!/<link\b[^>]*\bhref\s*=\s*["']https?:/i.test(wwwHtml), 'www/index.html must contain 0 remote <link href="http..."> tags');
    assert.ok(!/fonts\.googleapis\.com|fonts\.gstatic\.com/i.test(wwwHtml), 'www/index.html must have 0 Google Fonts remnants');

    // D) Desktop electron-main.cjs & pc-server.mjs MIME_TYPES + optimize-visual-assets.mjs + mobile frosted CSS + sw.js
    const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'desktop', 'electron-main.cjs'), 'utf8');
    const pcServerSrc = fs.readFileSync(path.join(ROOT_DIR, 'scripts', 'pc-server.mjs'), 'utf8');
    for (const [fname, src] of [['desktop/electron-main.cjs', mainSrc], ['scripts/pc-server.mjs', pcServerSrc]]) {
      for (const m of ["'.webp'", 'image/webp', "'.woff2'", 'font/woff2', "'.jpg'", "'.woff'"]) {
        assert.ok(src.includes(m), `${fname} MIME_TYPES missing v4.2.0 entry: ${m}`);
      }
    }
    const optScriptPath = path.join(ROOT_DIR, 'scripts', 'optimize-visual-assets.mjs');
    assert.ok(fs.existsSync(optScriptPath), 'Missing scripts/optimize-visual-assets.mjs');
    runNodeCheck(fs.readFileSync(optScriptPath, 'utf8'), 'scripts/optimize-visual-assets.mjs');

    const mobCss = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'mobile-safe-area.css'), 'utf8');
    assert.ok(mobCss.includes('backdrop-filter') && mobCss.includes('.bp-3d-stage') && mobCss.includes('.bp-kpi-bento'),
      'web-mobile/mobile-safe-area.css must define backdrop-filter frosted glass nav and 390px .bp-3d-stage/.bp-kpi-bento guards');
    const swSrc = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'sw.js'), 'utf8');
    for (const m of ['butcepro-shell-v8.0.0', './assets/hero-vault-3d.webp', './vendor/fonts/plus-jakarta-sans-latin.woff2']) {
      assert.ok(swSrc.includes(m), `web-mobile/sw.js missing v8.0.0 cache asset: ${m}`);
    }

    // E) Android Zümrüt Banka widget drawables & layouts (zero #E0E7FF legacy indigo)
    const widgetResDir = path.join(ANDROID_SRC_DIR, 'main', 'res');
    const widgetBgXml = fs.readFileSync(path.join(widgetResDir, 'drawable', 'widget_bg.xml'), 'utf8');
    assert.ok(widgetBgXml.includes('#090B10'), 'android widget_bg.xml must use #090B10 deep obsidian gradient');
    for (const drw of ['widget_card_bg.xml', 'widget_divider_h.xml', 'widget_divider_v.xml']) {
      assert.ok(fs.existsSync(path.join(widgetResDir, 'drawable', drw)), `Missing Android v4.2.0 widget drawable: ${drw}`);
    }
    const widgetMainXml = fs.readFileSync(path.join(widgetResDir, 'layout', 'widget_butcepro.xml'), 'utf8');
    const widgetCompactXml = fs.readFileSync(path.join(widgetResDir, 'layout', 'widget_butcepro_compact.xml'), 'utf8');
    assert.ok(widgetMainXml.includes('widget_card_bg') && widgetMainXml.includes('autoSizeTextType'),
      'widget_butcepro.xml must use widget_card_bg and autoSizeTextType');
    assert.ok(widgetCompactXml.includes('widget_card_bg') && widgetCompactXml.includes('autoSizeTextType'),
      'widget_butcepro_compact.xml must use widget_card_bg and autoSizeTextType');
    for (const relXml of [
      'drawable/widget_bg.xml', 'drawable/widget_card_bg.xml', 'drawable/widget_pill_bg.xml',
      'drawable/widget_cta_bg.xml', 'drawable/widget_divider_h.xml', 'drawable/widget_divider_v.xml',
      'layout/widget_butcepro.xml', 'layout/widget_butcepro_compact.xml'
    ]) {
      const xmlText = fs.readFileSync(path.join(widgetResDir, relXml), 'utf8');
      assert.ok(!xmlText.includes('#E0E7FF'), `${relXml} must not contain legacy #E0E7FF indigo`);
    }

    // F) kisisel_muhasebe.html & www/index.html static tokens + live VM verification
    const htmlVariants = [['kisisel_muhasebe.html', html], ['www/index.html', wwwHtml]];
    for (const [label, sourceContent] of htmlVariants) {
      assert.ok(/\.font-display\s*\{[^}]*Plus Jakarta Sans/.test(sourceContent), `${label}: .font-display must declare Plus Jakarta Sans`);
      assert.ok((sourceContent.match(/--surface-glass\s*:/g) || []).length >= 6, `${label}: all 6 themes must define --surface-glass`);
      assert.ok((sourceContent.match(/--hero-mesh-1\s*:/g) || []).length >= 6, `${label}: all 6 themes must define --hero-mesh-1`);
      for (const m of [
        'resolveVisualAsset', 'dashKpiBentoRow', 'bp-3d-stage', 'bp-kpi-bento', 'bp-bank-card-pro',
        'affordGaugeSvg', 'affordGaugeArc', 'affordGaugeNeedle', 'pinDotStrip', 'buildVerticalGradient'
      ]) {
        assert.ok(sourceContent.includes(m), `${label}: missing v4.2.0 Zümrüt Denge 2.0 marker: ${m}`);
      }

      const env = createFakeBrowser(sourceContent, {
        onLine: false,
        innerWidth: 1440,
        innerHeight: 900,
        initialLocalStorage: {
          butcepro_state_v4: JSON.stringify({
            settings: { userName: 'Stüdyo Test', currency: '₺', focusMode: false, monthlyIncomeTarget: 75000, activeProfileId: 'personal' },
            categories: [
              { id: 'exp-market', name: 'Market', type: 'expense', color: '#10B981', icon: 'cart', budget: 12000 },
              { id: 'inc-maas', name: 'Maaş', type: 'income', color: '#10B981', icon: 'cash', budget: 0 }
            ],
            wallets: [{ id: 'w-main', name: 'Ana Hesap', type: 'bank', balance: 85000, currency: 'TRY', profileId: 'personal' }],
            cards: [{ id: 'c-pro', name: 'Zümrüt Kart', bank: 'Garanti BBVA', limit: 60000, cutoffDay: 20, dueDay: 1, profileId: 'personal' }],
            transactions: [
              { id: 'tx-inc1', type: 'income', title: 'Maaş', amount: 75000, categoryId: 'inc-maas', date: '2026-11-01', method: 'Havale / EFT', profileId: 'personal' },
              { id: 'tx-exp1', type: 'expense', title: 'Migros Market', amount: 3200, categoryId: 'exp-market', date: '2026-11-10', method: 'Kredi Kartı', cardId: 'c-pro', profileId: 'personal' }
            ],
            investments: [{ id: 'inv-1', name: 'Altın', type: 'gold', qty: 10, buyPrice: 2800, currentPrice: 3100, profileId: 'personal' }],
            isSampleData: false,
            _updatedAt: Date.now()
          })
        }
      });

      try {
        // 1) resolveVisualAsset output hygiene (zero inline onerror, zero remote http, fallback data attr)
        assert.equal(typeof env.window.resolveVisualAsset, 'function', `${label}: missing window.resolveVisualAsset`);
        const imgMarkup = env.window.resolveVisualAsset('hero-vault-3d.webp', 'Test Kasa', 'w-16 h-16');
        assert.ok(imgMarkup.includes('src="./assets/hero-vault-3d.webp"') && imgMarkup.includes('data-fallback-src="./web-mobile/assets/hero-vault-3d.webp"'),
          `${label}: resolveVisualAsset missing primary or fallback relative asset path`);
        assert.ok(imgMarkup.includes('loading="lazy"') && imgMarkup.includes('decoding="async"') && imgMarkup.includes('aspect-square'),
          `${label}: resolveVisualAsset missing lazy/async/aspect-square attributes`);
        assert.ok(!/onerror\s*=|https?:\/\//i.test(imgMarkup), `${label}: resolveVisualAsset must not contain inline onerror or remote URLs`);

        // 2) Dashboard 12-col Bento KPI row & 3D stage
        const dashHtml = env.document.getElementById('viewContainer')?.innerHTML || '';
        const kpiRow = env.document.getElementById('dashKpiBentoRow');
        assert.ok(kpiRow && kpiRow.querySelectorAll('.bp-kpi-bento').length === 4, `${label}: #dashKpiBentoRow must render 4 .bp-kpi-bento cards`);
        assert.ok(dashHtml.includes('hero-vault-3d.webp') && dashHtml.includes('dashScoreGrad') && dashHtml.includes('dashHeroNetSpark'),
          `${label}: dashboard hero missing 3D vault, score ring gradient or 6-month sparkline`);

        // 3) Live SVG Decision Gauge in #affordModal (green right angle vs red left angle)
        env.window.openAffordModal({ title: 'Stüdyo Test Ürün', price: 3000 });
        const aPrice = env.document.getElementById('affordPrice');
        const aCash = env.document.getElementById('affordCashInput');
        const aInc = env.document.getElementById('affordIncomeInput');
        const aExp = env.document.getElementById('affordExpenseInput');
        const gArc = env.document.getElementById('affordGaugeArc');
        const gNeedle = env.document.getElementById('affordGaugeNeedle');
        assert.ok(gArc && gNeedle, `${label}: missing #affordGaugeArc or #affordGaugeNeedle`);
        aCash.value = '85000'; aInc.value = '75000'; aExp.value = '25000'; aPrice.value = '3000';
        env.window.updateAffordabilityPreview();
        const greenDeg = Number(gNeedle.getAttribute('data-angle'));
        assert.ok(greenDeg > 0 && gArc.getAttribute('stroke') === '#10b981',
          `${label}: green affordability verdict must rotate gauge right (>0deg) with #10b981, got angle=${greenDeg}, stroke=${gArc.getAttribute('stroke')}`);
        aCash.value = '1000'; aInc.value = '30000'; aExp.value = '29000'; aPrice.value = '250000';
        env.window.updateAffordabilityPreview();
        const redDeg = Number(gNeedle.getAttribute('data-angle'));
        assert.ok(redDeg < 0 && gArc.getAttribute('stroke') === '#f43f5e',
          `${label}: red affordability verdict must rotate gauge left (<0deg) with #f43f5e, got angle=${redDeg}, stroke=${gArc.getAttribute('stroke')}`);
        env.window.closeAccessibleModal(env.document.getElementById('affordModal'));

        // 4) Live PIN 4-dot strip (#pinDotStrip) reacts to #pinUnlockInput
        const pinInp = env.document.getElementById('pinUnlockInput');
        const pinStrip = env.document.getElementById('pinDotStrip');
        assert.ok(pinInp && pinStrip && pinStrip.querySelectorAll('[data-pin-dot]').length === 4, `${label}: missing #pinDotStrip 4 dots`);
        pinInp.value = '123';
        pinInp.dispatchEvent(new env.window.Event('input'));
        assert.equal(pinStrip.querySelectorAll('[data-pin-dot].filled').length, 3, `${label}: typing 3 digits must fill 3 PIN dots`);
        pinInp.value = '';
        pinInp.dispatchEvent(new env.window.Event('input'));
        assert.equal(pinStrip.querySelectorAll('[data-pin-dot].filled').length, 0, `${label}: clearing PIN input must reset filled dots to 0`);

        // 5) Tactile physical bank card (.bp-bank-card-pro) & Investments 3D showcase
        env.document.querySelector('[data-view="installments"]').click();
        const instHtml = env.document.getElementById('viewContainer')?.innerHTML || '';
        assert.ok(instHtml.includes('bp-bank-card-pro') && instHtml.includes('bp-card-glass-strip') && instHtml.includes('emvGrad_'),
          `${label}: Cards view missing tactile .bp-bank-card-pro / EMV chip / glass strip`);
        env.document.querySelector('[data-view="investments"]').click();
        const invHtml = env.document.getElementById('viewContainer')?.innerHTML || '';
        assert.ok(invHtml.includes('portfolio-gems-3d.webp'), `${label}: Investments view missing portfolio-gems-3d.webp showcase`);
      } finally {
        env.cleanup();
      }
    }

    return `5 3D WebP (${(totalWebpBytes / 1024).toFixed(1)} KB < 240 KB), 4 variable .woff2 (${(totalWoff2Bytes / 1024).toFixed(1)} KB, wOF2), 0 remote URLs, MIME, Bento KPI, live SVG gauge & PIN dots, frosted mobile nav & Android widget 2.0 verified`;
  });

  // 40. Test #45 — v4.3.0 Modern 2026 UX, Güvenlik & Hata Düzeltme Sözleşmesi
  await record('v4.3.0 Modern 2026 UX, Güvenlik & Hata Düzeltme Sözleşmesi: EURUSDT, LIFO Escape, Local Dates, :has()/@container/ViewTransitions, Multi-Checksum, SQLite profile_id, Isolated UI-Audit, IME/Backdrop CSS & Android (19 JUnit)', async () => {
    // A) Desktop updater.cjs (multi-checksum SHA256SUMS.txt priority + 'Vardenk güncel')
    const updaterSrc = fs.readFileSync(path.join(ROOT_DIR, 'desktop', 'updater.cjs'), 'utf8');
    assert.ok(updaterSrc.includes('Vardenk güncel') && !updaterSrc.includes('BütçePro güncel'),
      'desktop/updater.cjs must use "Vardenk güncel" with 0 "BütçePro güncel" remnants');
    assert.ok(updaterSrc.includes('sortChecksumAssets') && updaterSrc.includes('fetchMergedChecksumMap'),
      'desktop/updater.cjs must support multi-checksum merge with SHA256SUMS.txt priority');
    const updaterMod = require(path.join(ROOT_DIR, 'desktop', 'updater.cjs'));
    if (typeof updaterMod.sortChecksumAssets === 'function') {
      const sorted = updaterMod.sortChecksumAssets([
        { name: 'SHA256SUMS-android.txt', kind: 'checksums' },
        { name: 'SHA256SUMS.txt', kind: 'checksums' }
      ]);
      assert.equal(sorted[0].name, 'SHA256SUMS.txt', 'sortChecksumAssets must prioritize SHA256SUMS.txt over SHA256SUMS-android.txt');
    }

    // B) Desktop sqlite-db.cjs (profile_id + supportsProfileFilter + incremental sync + SECRET_KEYS passphrase/e2eePassphrase/recoveryKey)
    const sqliteSrc = fs.readFileSync(path.join(ROOT_DIR, 'desktop', 'sqlite-db.cjs'), 'utf8');
    for (const m of ['profile_id', 'supportsProfileFilter', 'passphrase', 'e2eePassphrase', 'recoveryKey', 'idx_tx_profile_year']) {
      assert.ok(sqliteSrc.includes(m), `desktop/sqlite-db.cjs missing v4.3.0 marker: ${m}`);
    }
    const sqliteMod = require(path.join(ROOT_DIR, 'desktop', 'sqlite-db.cjs'));
    const tmpSqlDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vardenk-v43-sql-'));
    let dbInst = null;
    try {
      dbInst = sqliteMod.openSqliteEngine(path.join(tmpSqlDir, 'vardenk_ledger.db'));
      const seed = {
        settings: { passphrase: 'secret-pass', e2eePassphrase: 'secret-e2ee', recoveryKey: 'VDK-SECRET-KEY', currency: '₺' },
        categories: [
          { id: 'exp-market', name: 'Market', type: 'expense' },
          { id: 'inc-maas', name: 'Maaş', type: 'income' }
        ],
        transactions: [
          { id: 'tx-p1', type: 'expense', title: 'Kişisel Market', amount: 150, date: '2026-11-10', categoryId: 'exp-market', profileId: 'personal' },
          { id: 'tx-b1', type: 'expense', title: 'İşletme Tedarik', amount: 900, date: '2026-11-11', categoryId: 'exp-market', profileId: 'business' }
        ],
        _updatedAt: Date.now()
      };
      const syncOut = dbInst.syncFromState(seed);
      assert.equal(syncOut.ok, true);
      const statsOut = dbInst.getStats();
      assert.equal(statsOut.supportsProfileFilter, true, 'sqlite-db.cjs getStats() must report supportsProfileFilter: true');
      const persHits = dbInst.searchTransactions({ query: 'market', profileId: 'personal', limit: 20 });
      const bizHits = dbInst.searchTransactions({ query: 'market', profileId: 'business', limit: 20 });
      assert.ok(persHits.ids.includes('tx-p1') && !persHits.ids.includes('tx-b1'), 'SQLite searchTransactions must isolate personal profile');
      assert.equal(bizHits.ids.length, 0, 'SQLite searchTransactions for business profile must not return personal market tx');
      const loadedRaw = dbInst.loadState().stateJson || '';
      for (const secretVal of ['secret-pass', 'secret-e2ee', 'VDK-SECRET-KEY']) {
        assert.ok(!loadedRaw.includes(secretVal), `SQLite SECRET_KEYS failed to strip ${secretVal}`);
      }
      // Incremental upsert/delete test
      const seed2 = {
        ...seed,
        transactions: [
          seed.transactions[0],
          { id: 'tx-b2', type: 'income', title: 'İşletme Satış', amount: 2200, date: '2026-11-12', categoryId: 'inc-maas', profileId: 'business' }
        ],
        _updatedAt: Date.now() + 100
      };
      const incOut = dbInst.syncFromState(seed2, { incremental: true, dirtyTxIds: ['tx-b2'], deletedTxIds: ['tx-b1'] });
      assert.equal(incOut.ok, true, 'SQLite incremental sync failed');
      const bizHits2 = dbInst.searchTransactions({ query: 'satis', profileId: 'business', limit: 20 });
      assert.ok(bizHits2.ids.includes('tx-b2') && !bizHits2.ids.includes('tx-b1'), 'SQLite incremental sync did not upsert/delete cleanly');
    } finally {
      try { dbInst?.close?.(); } catch (_) {}
      fs.rmSync(tmpSqlDir, { recursive: true, force: true });
    }

    // C) Desktop electron-main.cjs, run-ui-audit.mjs, run-e2e-audit.mjs & CI workflows
    const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'desktop', 'electron-main.cjs'), 'utf8');
    for (const m of ['vardenk-ui-audit', 'allWarnings.length > 0', 'atomicWriteJsonFileSync']) {
      assert.ok(mainSrc.includes(m), `desktop/electron-main.cjs missing v4.3.0 marker: ${m}`);
    }
    const uiAuditSrc = fs.readFileSync(path.join(ROOT_DIR, 'scripts', 'run-ui-audit.mjs'), 'utf8');
    for (const m of ['warningsCount', 'hero-vault-3d.webp', 'plus-jakarta-sans-latin.woff2', 'mobile-safe-area.css']) {
      assert.ok(uiAuditSrc.includes(m), `scripts/run-ui-audit.mjs missing v4.3.0 marker: ${m}`);
    }
    const e2eSrc = fs.readFileSync(path.join(ROOT_DIR, 'scripts', 'run-e2e-audit.mjs'), 'utf8');
    for (const m of ['securitypolicyviolation', 'details.level', 'runSession2ModernUx', 'affordStickyVerdictBar', 'q15LivePreview']) {
      assert.ok(e2eSrc.includes(m), `scripts/run-e2e-audit.mjs missing v4.3.0 marker: ${m}`);
    }
    const winWf = fs.readFileSync(path.join(ROOT_DIR, '.github', 'workflows', 'windows-exe.yml'), 'utf8');
    for (const m of ['scripts/optimize-visual-assets.mjs', 'scripts/pc-server.mjs', '\\.blockmap', 'latest\\.yml']) {
      assert.ok(winWf.includes(m), `.github/workflows/windows-exe.yml missing v4.3.0 marker: ${m}`);
    }
    const androidWf = fs.readFileSync(path.join(ROOT_DIR, '.github', 'workflows', 'android-apk.yml'), 'utf8');
    assert.ok(androidWf.includes('scripts/optimize-visual-assets.mjs'), '.github/workflows/android-apk.yml missing scripts/optimize-visual-assets.mjs path');

    // D) web-mobile/ mobile-safe-area.css & sw.js
    const mobCss = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'mobile-safe-area.css'), 'utf8');
    for (const m of ['--bp-ime-height', '@supports not ((backdrop-filter', 'prefers-reduced-transparency', '#affordStickyVerdictBar']) {
      assert.ok(mobCss.includes(m), `web-mobile/mobile-safe-area.css missing v4.3.0 marker: ${m}`);
    }
    const swSrc = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'sw.js'), 'utf8');
    for (const m of ['butcepro-shell-v8.0.0', '/api/', '/download/']) {
      assert.ok(swSrc.includes(m), `web-mobile/sw.js missing v7.0.0 marker: ${m}`);
    }

    // E) Android v4.3.0+ fixes & >= 17 JUnit tests
    const sqliteKt = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'main', 'java', 'com', 'butcepro', 'app', 'VardenkSqliteStore.kt'), 'utf8');
    const helpersKtV43 = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'main', 'java', 'com', 'butcepro', 'app', 'VardenkHelpers.kt'), 'utf8');
    assert.ok(sqliteKt.includes('ensureProfileIdColumn') && (sqliteKt.includes('IN (SELECT') || (sqliteKt.includes('FTS_SUBQUERY_WHERE_CLAUSE') && helpersKtV43.includes('IN (SELECT'))),
      'VardenkSqliteStore.kt / VardenkHelpers.kt missing ensureProfileIdColumn or FTS4 IN (SELECT fix');
    const onUpgIdx = sqliteKt.indexOf('override fun onUpgrade(');
    assert.ok(onUpgIdx !== -1, 'VardenkSqliteStore.kt missing onUpgrade');
    const onUpgBody = sqliteKt.slice(onUpgIdx, onUpgIdx + 900);
    assert.ok(onUpgBody.includes('ensureProfileIdColumn') && onUpgBody.indexOf('ensureProfileIdColumn') < (onUpgBody.indexOf('idx_tx_profile_year') > -1 ? onUpgBody.indexOf('idx_tx_profile_year') : onUpgBody.length),
      'VardenkSqliteStore.kt onUpgrade must run ensureProfileIdColumn before creating idx_tx_profile_year');

    const pluginKt = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'main', 'java', 'com', 'butcepro', 'app', 'ButceProNativePlugin.kt'), 'utf8');
    assert.ok(pluginKt.includes('SECURE_TOKEN_KEY_PRIORITY') && pluginKt.includes('8.0.0') && pluginKt.includes('27L'),
      'ButceProNativePlugin.kt missing SECURE_TOKEN_KEY_PRIORITY or v8.0.0/27L');

    const mainActKt = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'main', 'java', 'com', 'butcepro', 'app', 'MainActivity.kt'), 'utf8');
    assert.ok(mainActKt.includes('ExifInterface') && mainActKt.includes('JSONObject.quote'),
      'MainActivity.kt missing ExifInterface EXIF rotation or JSONObject.quote safe injection');

    const widgetMainXml = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'main', 'res', 'layout', 'widget_butcepro.xml'), 'utf8');
    const widgetCompactXml = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'main', 'res', 'layout', 'widget_butcepro_compact.xml'), 'utf8');
    assert.ok(/android:layout_height="1[6-9]dp"|android:layout_height="2[0-4]dp"/.test(widgetMainXml),
      'widget_butcepro.xml must use fixed dp height for autoSizeTextType metrics');
    assert.ok(/android:layout_height="1[8-9]dp"|android:layout_height="2[0-4]dp"/.test(widgetCompactXml),
      'widget_butcepro_compact.xml must use fixed dp height for autoSizeTextType metrics');

    const junitKt = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'test', 'java', 'com', 'butcepro', 'app', 'VardenkUnitTests.kt'), 'utf8');
    const junitCount = (junitKt.match(/@Test\b/g) || []).length;
    assert.ok(junitCount >= 17, `VardenkUnitTests.kt must contain >= 17 @Test cases, found ${junitCount}`);

    // F) kisisel_muhasebe.html & www/index.html static contracts + live VM verification
    const wwwHtml = fs.readFileSync(WWW_INDEX_PATH, 'utf8');
    const htmlVariants = [['kisisel_muhasebe.html', html], ['www/index.html', wwwHtml]];
    for (const [label, sourceContent] of htmlVariants) {
      assert.ok(sourceContent.includes("'EURUSDT'") && !sourceContent.includes("'EURTRY'"),
        `${label}: Binance query must use 'EURUSDT' and remove invalid 'EURTRY'`);
      for (const m of [
        'topEntry.modal',
        'toLocalIsoDate',
        'addMonthsLocal',
        ':has(',
        '@container',
        'scrollbar-gutter: stable',
        'content-visibility: auto',
        'runSmoothTransition',
        'startViewTransition',
        'q15LivePreview',
        'affordStickyVerdictBar'
      ]) {
        assert.ok(sourceContent.includes(m), `${label}: missing v4.3.0 marker: ${m}`);
      }
      // Verify 0 legacy teal-400 or un-paired amber-400 tokens in body/JS markup (outside <style> light-mode overrides)
      const bodyStart = sourceContent.indexOf('</style>');
      const bodySlice = bodyStart > -1 ? sourceContent.slice(bodyStart) : sourceContent;
      assert.ok(!/(?:text|bg|border|from|to|via)-teal-400\b/.test(bodySlice), `${label}: legacy teal-400 token found outside <style>`);
      const unpairedAmber = bodySlice.replace(/dark:text-amber-400/g, '').match(/\btext-amber-400\b/g) || [];
      assert.equal(unpairedAmber.length, 0, `${label}: found ${unpairedAmber.length} unpaired legacy text-amber-400 tokens outside <style>`);

      const env = createFakeBrowser(sourceContent, {
        onLine: false,
        innerWidth: 1440,
        innerHeight: 900,
        initialLocalStorage: {
          butcepro_state_v4: JSON.stringify({
            settings: { userName: 'V43 Test', currency: '₺', focusMode: false, monthlyIncomeTarget: 75000 },
            activeProfileId: 'personal',
            categories: [
              { id: 'exp-market', name: 'Market', type: 'expense', color: '#10B981', icon: 'cart', budget: 12000 },
              { id: 'inc-maas', name: 'Maaş', type: 'income', color: '#10B981', icon: 'cash', budget: 0 }
            ],
            wallets: [{ id: 'w-main', name: 'Ana Hesap', type: 'bank', balance: 60000, currency: 'TRY', profileId: 'personal' }],
            transactions: [
              { id: 'tx-ok', type: 'expense', title: 'Geçerli İşlem', amount: 300, categoryId: 'exp-market', date: '2026-11-10', method: 'Kredi Kartı', profileId: 'personal' },
              { id: 'tx-bad-date', type: 'expense', title: 'Bozuk Tarihli İşlem', amount: 120, categoryId: 'exp-market', date: 'gecersiz-tarih', method: 'Nakit', profileId: 'personal' }
            ],
            isSampleData: false,
            _updatedAt: Date.now()
          })
        }
      });

      try {
        // 1) Local date helpers & month-end clamping
        assert.equal(env.window.toLocalIsoDate(new Date(2026, 0, 31)), '2026-01-31', `${label}: toLocalIsoDate mismatch`);
        assert.equal(env.window.toLocalIsoDate(env.window.addMonthsLocal(new Date(2026, 0, 31), 1)), '2026-02-28',
          `${label}: addMonthsLocal must clamp Jan 31 + 1 month to Feb 28`);

        // 2) #q15LivePreview & +500 Turkish thousands formatting
        const q15Inp = env.document.getElementById('q15Input');
        const q15Prev = env.document.getElementById('q15LivePreview');
        assert.ok(q15Inp && q15Prev, `${label}: missing #q15Input / #q15LivePreview`);
        q15Inp.value = 'migros 1.250,50';
        q15Inp.dispatchEvent(new env.window.Event('input'));
        assert.ok(!q15Prev.classList.contains('hidden') && (q15Prev.textContent || '').includes('1.250,5'),
          `${label}: #q15LivePreview did not render live parsed preview`);
        const add500 = env.document.querySelector('[data-q15-add="500"]');
        assert.ok(add500, `${label}: missing [data-q15-add="500"]`);
        add500.click();
        assert.ok(String(q15Inp.value || '').includes('1.750,50'), `${label}: +500 chip broke TR format: ${q15Inp.value}`);

        // 3) #affordStickyVerdictBar live update
        env.window.openAffordModal({ title: 'V43 Test', price: 8000 });
        const stickyLbl = env.document.getElementById('affordStickyLabel');
        const stickyRem = env.document.getElementById('affordStickyRemain');
        assert.ok(stickyLbl && stickyRem && stickyLbl.textContent.trim() !== 'Tutar Gir' && stickyRem.textContent.trim() !== '—',
          `${label}: #affordStickyVerdictBar did not populate live verdict`);
        env.window.closeAccessibleModal(env.document.getElementById('affordModal'));

        // 4) Invalid date NaN guard in planning daily/weekly view
        env.document.querySelector('[data-view="planning"]').click();
        const planHtml = env.document.getElementById('viewContainer')?.innerHTML || '';
        assert.ok(!/\bNaN\b/.test(planHtml), `${label}: Planning view leaked NaN on invalid transaction date`);
      } finally {
        env.cleanup();
      }
    }

    return `EURUSDT, LIFO Escape, toLocalIsoDate/addMonthsLocal, :has()/@container/ViewTransitions, #q15LivePreview, #affordStickyVerdictBar, multi-checksum updater, SQLite profile_id+incremental, isolated ui-audit (warningsCount=0), IME/backdrop CSS & Android (${junitCount} JUnit) verified`;
  });

  // 41. Test #46 — v4.4.0 "Zümrüt Banka 2026" — Papara x Garanti BBVA x ChromeDev 2026 Sözleşmesi
  await record('v4.4.0 Zümrüt Banka 2026 (Papara x Garanti BBVA x ChromeDev 2026): OKLCH/Geist Material, Chrome 2026 CSS, #dashAccountsRail, #dashBalanceModeToggle, #dashUtilityDock, #dashEverydayActions & Android (20 JUnit)', async () => {
    // A) Desktop & web-mobile v4.4.0 parity
    const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'desktop', 'electron-main.cjs'), 'utf8');
    assert.ok(mainSrc.includes('#090B10') && mainSrc.includes('#F6F8FA'),
      'desktop/electron-main.cjs must calibrate Zümrüt Banka 2026 palette (#090B10 / #F6F8FA)');
    const mobCss = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'mobile-safe-area.css'), 'utf8');
    assert.ok(!mobCss.includes('color-mix(in oklch'), 'web-mobile/mobile-safe-area.css must have 0 color-mix(in oklch (Chromium 565837690)');
    for (const m of ['#dashAccountsRail', '.bp-bank-rail-card', '#dashEverydayActions', '#dashUtilityDock', 'scroll-state', 'color-mix(in oklab']) {
      assert.ok(mobCss.includes(m), `web-mobile/mobile-safe-area.css missing v4.4.0 marker: ${m}`);
    }
    const swSrc = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'sw.js'), 'utf8');
    assert.ok(swSrc.includes('butcepro-shell-v8.0.0'), 'web-mobile/sw.js must use butcepro-shell-v8.0.0');

    // B) Android v5.0.0 (versionCode 22), widget_bg.xml #090B10 & >= 20 JUnit tests
    const appGradle = fs.readFileSync(path.join(ROOT_DIR, 'android', 'app', 'build.gradle'), 'utf8');
    assert.match(appGradle, /versionCode\s+27\b/, 'android/app/build.gradle must set versionCode 27');
    assert.match(appGradle, /versionName\s+["']8\.0\.0["']/, 'android/app/build.gradle must set versionName "8.0.0"');
    const pluginKt = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'main', 'java', 'com', 'butcepro', 'app', 'ButceProNativePlugin.kt'), 'utf8');
    assert.ok(pluginKt.includes('27L') && pluginKt.includes('"8.0.0"'),
      'ButceProNativePlugin.kt must set FALLBACK_VERSION_CODE 27L and FALLBACK_VERSION_NAME "8.0.0"');
    const widgetBgXml = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'main', 'res', 'drawable', 'widget_bg.xml'), 'utf8');
    assert.ok(widgetBgXml.includes('#090B10'), 'android widget_bg.xml must use #090B10 deep obsidian gradient');
    const junitKt = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'test', 'java', 'com', 'butcepro', 'app', 'VardenkUnitTests.kt'), 'utf8');
    const junitCount = (junitKt.match(/@Test\b/g) || []).length;
    assert.ok(junitCount >= 20, `VardenkUnitTests.kt must contain >= 20 @Test cases, found ${junitCount}`);

    // C) kisisel_muhasebe.html & www/index.html static contract + live VM verification
    const wwwHtml = fs.readFileSync(WWW_INDEX_PATH, 'utf8');
    const htmlVariants = [['kisisel_muhasebe.html', html], ['www/index.html', wwwHtml]];
    for (const [label, sourceContent] of htmlVariants) {
      for (const m of [
        'color-mix(in oklab',
        'interpolate-size: allow-keywords',
        '@starting-style',
        'transition-behavior: allow-discrete',
        'text-wrap: balance',
        'text-wrap: pretty',
        'scroll-state',
        'animation-timeline: scroll()',
        '--mat-base',
        '--mat-raised',
        '--mat-floating',
        '--hairline',
        'id="dashAccountsRail"',
        'bp-bank-rail-card',
        'id="dashBalanceModeToggle"',
        'id="dashHeroBalanceLabel"',
        'id="dashHeroBalanceAmount"',
        'id="dashUtilityDock"',
        'id="dashEverydayActions"',
        'bp-action-tile',
        'id="mobileTopHeader"',
        'id="desktopTopbar"',
        'bp-sticky-chrome'
      ]) {
        assert.ok(sourceContent.includes(m), `${label}: missing v4.4.0 Zümrüt Banka marker: ${m}`);
      }

      // Zero color-mix(in oklch anywhere (Chromium 565837690 fix) & zero color-mix(in oklab leakage after </style>
      assert.ok(!sourceContent.includes('color-mix(in oklch'),
        `${label}: must contain 0 color-mix(in oklch (use color-mix(in oklab))`);
      const styleEndIdx = sourceContent.indexOf('</style>');
      assert.ok(styleEndIdx > 0, `${label}: missing </style> closing tag`);
      const afterStyle = sourceContent.slice(styleEndIdx + '</style>'.length);
      assert.ok(!afterStyle.includes('color-mix(in oklab'),
        `${label}: color-mix(in oklab must remain strictly inside <style>, never in HTML classes/body`);

      // Live VM verification
      const env = createFakeBrowser(sourceContent, {
        onLine: false,
        innerWidth: 1440,
        innerHeight: 900,
        initialLocalStorage: {
          butcepro_live_rates_v1: JSON.stringify({ updatedAt: Date.now(), rates: { USD: 40, EUR: 44, GBP: 50, GRAM: 3500 } }),
          butcepro_state_v4: JSON.stringify({
            settings: { userName: 'Banka Test', currency: '₺', focusMode: false, monthlyIncomeTarget: 85000 },
            activeProfileId: 'personal',
            profiles: [
              { id: 'personal', name: 'Kişisel', type: 'personal' },
              { id: 'business', name: 'İşletme / Dükkân', type: 'business' }
            ],
            categories: [
              { id: 'exp-market', name: 'Market', type: 'expense', color: '#10B981', icon: 'cart', budget: 12000 },
              { id: 'inc-maas', name: 'Maaş', type: 'income', color: '#10B981', icon: 'cash', budget: 0 }
            ],
            wallets: [
              { id: 'w-try', name: 'Ana Hesap', type: 'bank', bankId: 'garanti', balance: 45000, currency: 'TRY', profileId: 'personal' },
              { id: 'w-usd', name: 'USD Kasa', type: 'bank', balance: 200, currency: 'USD', profileId: 'personal' },
              { id: 'w-biz', name: 'İşletme Kasa', type: 'bank', balance: 500000, currency: 'TRY', profileId: 'business' }
            ],
            cards: [
              { id: 'cc-garanti', name: 'Garanti Bonus', bankId: 'garanti', limit: 60000, cutoffDay: 15, dueDay: 25, profileId: 'personal' },
              { id: 'cc-biz', name: 'İşletme Kart', limit: 120000, cutoffDay: 10, dueDay: 20, profileId: 'business' }
            ],
            investments: [
              { id: 'inv-altin', name: 'Gram Altın', symbol: 'GRAM', qty: 10, avgCost: 2500, currentPrice: 3500, type: 'gold', profileId: 'personal' }
            ],
            transactions: [
              { id: 'tx-card1', type: 'expense', title: 'Migros Market', amount: 4200, categoryId: 'exp-market', date: '2026-11-12', method: 'Kredi Kartı', cardId: 'cc-garanti', profileId: 'personal' }
            ],
            liveRates: { updatedAt: Date.now(), rates: { USD: 40, EUR: 44, GBP: 50, GRAM: 3500 } },
            isSampleData: false,
            _updatedAt: Date.now()
          })
        }
      });

      try {
        // 1) #dashAccountsRail renders active profile wallets + cards (and isolates business profile)
        const railEl = env.document.getElementById('dashAccountsRail');
        assert.ok(railEl, `${label}: missing #dashAccountsRail in dashboard DOM`);
        const railCards = railEl.querySelectorAll('.bp-bank-rail-card');
        const railWallets = railEl.querySelectorAll('[data-rail-goto="wallets"]');
        const railCreditCards = railEl.querySelectorAll('[data-rail-goto="cards"]');
        assert.ok(railCards.length >= 4, `${label}: expected >= 4 .bp-bank-rail-card tiles (2 wallets + 1 card + add), got ${railCards.length}`);
        assert.equal(railWallets.length, 2, `${label}: expected 2 active personal wallet tiles in #dashAccountsRail, got ${railWallets.length}`);
        assert.equal(railCreditCards.length, 1, `${label}: expected 1 active personal credit card tile in #dashAccountsRail, got ${railCreditCards.length}`);
        const railText = railEl.textContent || '';
        assert.ok(railText.includes('Ana Hesap') && railText.includes('USD Kasa') && railText.includes('Garanti Bonus'),
          `${label}: #dashAccountsRail missing personal wallet/card names`);
        assert.ok(!railText.includes('İşletme Kasa') && !railText.includes('İşletme Kart'),
          `${label}: #dashAccountsRail leaked business profile wallets/cards`);

        // 2) #dashBalanceModeToggle live Net Varlık <-> Cebimdeki Nakit switch
        const balToggle = env.document.getElementById('dashBalanceModeToggle');
        const lblEl = env.document.getElementById('dashHeroBalanceLabel');
        const amtEl = env.document.getElementById('dashHeroBalanceAmount');
        assert.ok(balToggle && lblEl && amtEl, `${label}: missing #dashBalanceModeToggle / #dashHeroBalanceLabel / #dashHeroBalanceAmount`);
        assert.equal(lblEl.textContent.trim(), 'Net Varlık', `${label}: initial hero balance label must be Net Varlık`);
        const netWorthText = amtEl.textContent.trim();
        assert.ok(netWorthText.length > 0, `${label}: initial #dashHeroBalanceAmount must not be empty`);

        const cashBtn = balToggle.querySelector('[data-dash-bal-mode="cash"]');
        const netBtn = balToggle.querySelector('[data-dash-bal-mode="networth"]');
        assert.ok(cashBtn && netBtn, `${label}: missing networth/cash tab buttons inside #dashBalanceModeToggle`);
        cashBtn.click();
        assert.equal(lblEl.textContent.trim(), 'Cebimdeki Nakit', `${label}: clicking cash toggle must change label to Cebimdeki Nakit`);
        const cashText = amtEl.textContent.trim();
        assert.ok(cashText.length > 0 && cashText !== netWorthText,
          `${label}: switching to Cebimdeki Nakit must update #dashHeroBalanceAmount (net="${netWorthText}", cash="${cashText}")`);
        assert.equal(cashBtn.getAttribute('aria-selected'), 'true', `${label}: cash toggle button must set aria-selected=true`);

        netBtn.click();
        assert.equal(lblEl.textContent.trim(), 'Net Varlık', `${label}: clicking networth toggle must restore Net Varlık label`);
        assert.equal(amtEl.textContent.trim(), netWorthText, `${label}: switching back to Net Varlık must restore exact amount`);

        // 3) #dashUtilityDock combines #dashboardSyncVaultBar + live currency rates
        const dockEl = env.document.getElementById('dashUtilityDock');
        assert.ok(dockEl, `${label}: missing #dashUtilityDock`);
        assert.ok(dockEl.querySelector('#dashboardSyncVaultBar'), `${label}: #dashUtilityDock must contain #dashboardSyncVaultBar`);
        const rateNodes = dockEl.querySelectorAll('[data-live-rate-key]');
        assert.ok(rateNodes.length >= 3, `${label}: #dashUtilityDock must render live currency rates, got ${rateNodes.length}`);

        // 4) #dashEverydayActions 4 action tiles + sticky headers
        const actionsEl = env.document.getElementById('dashEverydayActions');
        assert.ok(actionsEl && actionsEl.querySelectorAll('.bp-action-tile').length === 4,
          `${label}: #dashEverydayActions must render 4 .bp-action-tile buttons`);
        const mobHdr = env.document.getElementById('mobileTopHeader');
        const deskHdr = env.document.getElementById('desktopTopbar');
        assert.ok(mobHdr && mobHdr.classList.contains('bp-sticky-chrome') && deskHdr && deskHdr.classList.contains('bp-sticky-chrome'),
          `${label}: #mobileTopHeader and #desktopTopbar must carry .bp-sticky-chrome`);
      } finally {
        env.cleanup();
      }
    }

    return `OKLCH/Geist Material (--mat-*/--hairline, 0 body leaks), Chrome 2026 CSS (interpolate-size/@starting-style/text-wrap/scroll-state), #dashAccountsRail (wallet+card+profile isolation), #dashBalanceModeToggle live switch, #dashUtilityDock, #dashEverydayActions & Android v4.5.0 (code 21, #090B10, ${junitCount} JUnit) verified`;
  });

  // 42. Test #47 — v4.5.0 Adım Adım Bankacılık Sihirbazları (#txModal, #affordModal, #stmtImportModal, #dayEndCashModal, #addCardForm, #addInstallmentForm & Mobil CSS / Android 21 JUnit)
  await record('v4.5.0 Adım Adım Bankacılık Sihirbazları — #txModal, #affordModal, #stmtImportModal, #dayEndCashModal, #addCardForm, #addInstallmentForm & Mobil CSS / Android 21 JUnit', async () => {
    // A) Mobile CSS, SW, CHANGELOG & Android v4.5.0 (versionCode 21 / 21L / >= 21 JUnit)
    const mobCss = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'mobile-safe-area.css'), 'utf8');
    for (const m of ['.bp-wizard-stepper', '.bp-wizard-shell', '.bp-wizard-step-btn', '.bp-wizard-crumb', 'bp-keyboard-open']) {
      assert.ok(mobCss.includes(m), `web-mobile/mobile-safe-area.css missing v4.5.0 wizard rule: ${m}`);
    }
    const swSrc = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'sw.js'), 'utf8');
    assert.ok(swSrc.includes('butcepro-shell-v8.0.0'), 'web-mobile/sw.js must use butcepro-shell-v8.0.0');
    const changelogDoc = fs.readFileSync(path.join(ROOT_DIR, 'CHANGELOG.md'), 'utf8');
    assert.ok(changelogDoc.includes('## [4.5.0]'), 'CHANGELOG.md missing ## [4.5.0]');

    const appGradle = fs.readFileSync(path.join(ROOT_DIR, 'android', 'app', 'build.gradle'), 'utf8');
    assert.match(appGradle, /versionCode\s+27\b/, 'android/app/build.gradle must set versionCode 27');
    assert.match(appGradle, /versionName\s+["']8\.0\.0["']/, 'android/app/build.gradle must set versionName "8.0.0"');
    const pluginKt = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'main', 'java', 'com', 'butcepro', 'app', 'ButceProNativePlugin.kt'), 'utf8');
    assert.ok(pluginKt.includes('27L') && pluginKt.includes('"8.0.0"'),
      'ButceProNativePlugin.kt must set 27L and "8.0.0"');
    const junitKt = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'test', 'java', 'com', 'butcepro', 'app', 'VardenkUnitTests.kt'), 'utf8');
    const junitCount = (junitKt.match(/@Test\b/g) || []).length;
    assert.ok(junitCount >= 21, `VardenkUnitTests.kt must contain >= 21 @Test cases, found ${junitCount}`);

    // B) Static + Live VM verification on BOTH kisisel_muhasebe.html & www/index.html (1440x900 & 390x844)
    const wwwHtml = fs.readFileSync(WWW_INDEX_PATH, 'utf8');
    const htmlVariants = [['kisisel_muhasebe.html', html], ['www/index.html', wwwHtml]];
    for (const [label, sourceContent] of htmlVariants) {
      for (const m of [
        'body.printing-day-end [data-dayend-step] { display: block !important; }',
        '.bp-wizard-stepper',
        '.bp-wizard-review-card',
        '.bp-wizard-mode-toggle',
        'syncWizardStepperUi',
        'id="txWizardStepper"',
        'id="txWizardProgressFill"',
        'id="txWizardShowAllBtn"',
        'id="affordWizardStepper"',
        'id="stmtWizardStepper"',
        'id="dayEndWizardStepper"',
        'id="cardWizardStepper"',
        'id="instWizardStepper"'
      ]) {
        assert.ok(sourceContent.includes(m), `${label}: missing v4.5.0 wizard marker: ${m}`);
      }

      const makeSeedState = () => JSON.stringify({
        settings: { userName: 'Wizard Test', currency: '₺', focusMode: false, monthlyIncomeTarget: 85000 },
        activeProfileId: 'personal',
        profiles: [
          { id: 'personal', name: 'Kişisel', type: 'personal' },
          { id: 'business', name: 'İşletme / Dükkân', type: 'business' }
        ],
        categories: [
          { id: 'exp-market', name: 'Market', type: 'expense', color: '#10B981', icon: 'cart', budget: 12000 },
          { id: 'inc-maas', name: 'Maaş', type: 'income', color: '#10B981', icon: 'cash', budget: 0 }
        ],
        wallets: [
          { id: 'w-cash', name: 'Nakit Kasa', type: 'cash', balance: 25000, currency: 'TRY', profileId: 'personal' },
          { id: 'w-bank', name: 'Ana Hesap', type: 'bank', bankId: 'garanti', balance: 60000, currency: 'TRY', profileId: 'personal' }
        ],
        cards: [
          { id: 'cc-main', name: 'Garanti Bonus', bankId: 'garanti', limit: 60000, cutoffDay: 15, dueDay: 25, profileId: 'personal' }
        ],
        transactions: [
          { id: 'tx-seed-1', type: 'income', title: 'Nakit Satış', amount: 1200, categoryId: 'inc-maas', date: '2026-11-30', method: 'Nakit', profileId: 'personal' }
        ],
        isSampleData: false,
        _updatedAt: Date.now()
      });

      // B1) Full 6-wizard lifecycle on 1440x900
      const env = createFakeBrowser(sourceContent, {
        onLine: false,
        innerWidth: 1440,
        innerHeight: 900,
        initialLocalStorage: { butcepro_state_v4: makeSeedState() }
      });

      try {
        const doc = env.document;

        // 1) #txModal (3-step wizard + novalidate + value preservation + Show All + submit)
        const txForm = doc.getElementById('txForm');
        assert.ok(txForm && txForm.hasAttribute('novalidate'), `${label}: #txForm must carry novalidate`);
        doc.getElementById('openAddTxBtn').click();
        const txModal = doc.getElementById('txModal');
        assert.ok(txModal && !txModal.classList.contains('hidden'), `${label}: #txModal did not open`);
        const txFast = doc.getElementById('txFastSheet');
        const txDetBtn = doc.getElementById('txDetailedToggleBtn');
        assert.ok(txFast && !txFast.classList.contains('hidden') && txDetBtn, `${label}: #txModal must open in #txFastSheet mode first`);
        txDetBtn.click();
        const txS1 = doc.querySelector('[data-tx-step="1"]');
        const txS2 = doc.querySelector('[data-tx-step="2"]');
        const txS3 = doc.querySelector('[data-tx-step="3"]');
        assert.ok(txS1 && txS2 && txS3, `${label}: missing [data-tx-step="1|2|3"] panels`);
        assert.ok(!txS1.classList.contains('hidden') && txS2.classList.contains('hidden') && txS3.classList.contains('hidden'),
          `${label}: #txModal must open on Step 1 with Steps 2 & 3 hidden`);
        assert.ok(doc.getElementById('txWizardStepper') && doc.querySelectorAll('#txWizardStepper [data-tx-step-jump]').length === 3,
          `${label}: #txWizardStepper must contain 3 step jump buttons`);
        assert.ok(doc.getElementById('txWizardProgressFill') && doc.getElementById('txWizardShowAllBtn'),
          `${label}: missing #txWizardProgressFill or #txWizardShowAllBtn`);

        // Step 1 -> Step 2
        const txTitle = doc.getElementById('txTitle');
        txTitle.value = 'Migros Haftalık';
        txTitle.dispatchEvent(new env.window.Event('input'));
        doc.getElementById('txStepNextBtn').click();
        assert.ok(txS1.classList.contains('hidden') && !txS2.classList.contains('hidden') && txS3.classList.contains('hidden'),
          `${label}: #txStepNextBtn did not advance #txModal to Step 2`);
        const txS1Chip = doc.getElementById('txStep1SummaryChip');
        assert.ok(txS1Chip && (txS1Chip.textContent || '').includes('Migros Haftalık'),
          `${label}: #txStep1SummaryChip missing 'Migros Haftalık'`);

        // Step 2 -> Step 3
        const txAmount = doc.getElementById('txAmount');
        txAmount.value = '420';
        txAmount.dispatchEvent(new env.window.Event('input'));
        const nakitChip = doc.querySelector('#txQuickMethodChips [data-qmeth="Nakit"]');
        assert.ok(nakitChip, `${label}: missing Nakit method chip in #txQuickMethodChips`);
        nakitChip.click();
        doc.getElementById('txStepNextBtn').click();
        assert.ok(txS1.classList.contains('hidden') && txS2.classList.contains('hidden') && !txS3.classList.contains('hidden'),
          `${label}: #txStepNextBtn did not advance #txModal to Step 3`);
        const txReview = doc.getElementById('txReviewSummaryCard');
        assert.ok(txReview && (txReview.textContent || '').includes('Migros Haftalık') && (txReview.textContent || '').includes('420'),
          `${label}: #txReviewSummaryCard missing title/amount summary`);
        const txAdvPanel = doc.getElementById('txAdvancedPanel');
        assert.ok(txAdvPanel && !txAdvPanel.classList.contains('hidden'),
          `${label}: #txAdvancedPanel should auto-open on interactive Step 3 entry`);

        // Back 3 -> 2 -> 1 preserving values
        doc.getElementById('txStepBackBtn').click();
        assert.ok(!txS2.classList.contains('hidden') && txS3.classList.contains('hidden'), `${label}: #txStepBackBtn failed 3 -> 2`);
        doc.getElementById('txStepBackBtn').click();
        assert.ok(!txS1.classList.contains('hidden') && txS2.classList.contains('hidden'), `${label}: #txStepBackBtn failed 2 -> 1`);
        assert.equal(doc.getElementById('txTitle').value, 'Migros Haftalık', `${label}: #txTitle value lost after back navigation`);
        assert.equal(doc.getElementById('txAmount').value, '420', `${label}: #txAmount value lost after back navigation`);
        assert.equal(doc.getElementById('txMethod').value, 'Nakit', `${label}: #txMethod value lost after back navigation`);

        // Show All toggle & clean submit
        const txShowAllBtn = doc.getElementById('txWizardShowAllBtn');
        txShowAllBtn.click();
        assert.ok(!txS1.classList.contains('hidden') && !txS2.classList.contains('hidden') && !txS3.classList.contains('hidden'),
          `${label}: #txWizardShowAllBtn must show all 3 steps simultaneously`);
        assert.ok((txShowAllBtn.textContent || '').includes('Adım Adım'),
          `${label}: #txWizardShowAllBtn label should toggle to Adım Adım`);
        txForm.dispatchEvent(new env.window.Event('submit', { bubbles: true, cancelable: true }));
        const savedAfterTx = JSON.parse(env.localStorage.getItem('butcepro_state_v4') || '{}');
        const createdWizTx = (savedAfterTx.transactions || []).find((t) => t && t.title === 'Migros Haftalık');
        assert.ok(createdWizTx && Number(createdWizTx.amount) === 420 && createdWizTx.method === 'Nakit',
          `${label}: #txModal wizard submit did not persist transaction cleanly`);

        // 2) #affordModal (3-step wizard + #affordStickyVerdictBar + 1->2->3->1 preservation)
        env.window.openAffordModal();
        const affModal = doc.getElementById('affordModal');
        const affBar = doc.getElementById('affordStickyVerdictBar');
        const affS1 = doc.querySelector('[data-afford-step="1"]');
        const affS2 = doc.querySelector('[data-afford-step="2"]');
        const affS3 = doc.querySelector('[data-afford-step="3"]');
        assert.ok(affModal && !affModal.classList.contains('hidden') && affBar && !affBar.classList.contains('hidden'),
          `${label}: #affordModal or #affordStickyVerdictBar not visible on open`);
        assert.ok(!affS1.classList.contains('hidden') && affS2.classList.contains('hidden') && affS3.classList.contains('hidden'),
          `${label}: #affordModal must open at Step 1`);
        for (const id of ['affordWizardStepper', 'affordStep1SummaryChip', 'affordStep2SummaryChip', 'affordWizardShowAllBtn', 'affordStepBackBtn', 'affordStepNextBtn']) {
          assert.ok(doc.getElementById(id), `${label}: missing #${id} in #affordModal`);
        }
        const affTitle = doc.getElementById('affordItemName');
        const affPrice = doc.getElementById('affordPrice');
        affTitle.value = 'Kahve Makinesi';
        affTitle.dispatchEvent(new env.window.Event('input'));
        affPrice.value = '9500';
        affPrice.dispatchEvent(new env.window.Event('input'));
        doc.getElementById('affordStepNextBtn').click();
        assert.ok(!affS2.classList.contains('hidden') && (doc.getElementById('affordStep1SummaryChip').textContent || '').includes('Kahve Makinesi'),
          `${label}: #affordModal failed 1 -> 2 transition or summary chip`);
        doc.getElementById('affordStepNextBtn').click();
        assert.ok(!affS3.classList.contains('hidden') && (doc.getElementById('affordStep2SummaryChip').textContent || '').trim().length > 0,
          `${label}: #affordModal failed 2 -> 3 transition`);
        doc.getElementById('affordStepBackBtn').click();
        doc.getElementById('affordStepBackBtn').click();
        assert.ok(!affS1.classList.contains('hidden'), `${label}: #affordModal failed 3 -> 2 -> 1 back`);
        assert.equal(doc.getElementById('affordItemName').value, 'Kahve Makinesi', `${label}: #affordItemName lost on back`);
        assert.equal(doc.getElementById('affordPrice').value, '9500', `${label}: #affordPrice lost on back`);
        env.window.closeAccessibleModal(affModal);

        // 3) #stmtImportModal (3-step wizard + auto-advance to Step 2 on CSV parse)
        env.window.openStmtImportModal();
        const stmtModal = doc.getElementById('stmtImportModal');
        assert.ok(stmtModal && !stmtModal.classList.contains('hidden'), `${label}: #stmtImportModal did not open`);
        for (const id of ['stmtWizardStepper', 'stmtStep1FileChip', 'stmtStepBackBtn', 'stmtStepNextBtn']) {
          assert.ok(doc.getElementById(id), `${label}: missing #${id} in #stmtImportModal`);
        }
        const stmtS1 = doc.querySelector('[data-stmt-step="1"]');
        const stmtS2 = doc.querySelector('[data-stmt-step="2"]');
        const stmtS3 = doc.querySelector('[data-stmt-step="3"]');
        assert.ok(!stmtS1.classList.contains('hidden') && stmtS2.classList.contains('hidden') && stmtS3.classList.contains('hidden'),
          `${label}: #stmtImportModal must open at Step 1`);
        const stmtFileInput = doc.getElementById('stmtFileInput');
        const csvBytes = Buffer.from('Tarih;Açıklama;Tutar\n30.11.2026;V45 Test Market;250,00-\n30.11.2026;V45 Test Gelir;1.500,00', 'utf8');
        stmtFileInput.files = [{
          name: 'v45-ekstre.csv',
          arrayBuffer: async () => csvBytes.buffer.slice(csvBytes.byteOffset, csvBytes.byteOffset + csvBytes.byteLength)
        }];
        stmtFileInput.dispatchEvent(new env.window.Event('change'));
        await new Promise((r) => setTimeout(r, 40));
        assert.ok(stmtS1.classList.contains('hidden') && !stmtS2.classList.contains('hidden'),
          `${label}: #stmtImportModal must auto-advance to Step 2 after CSV parse`);
        assert.ok((doc.getElementById('stmtStep1FileChip').textContent || '').includes('v45-ekstre.csv'),
          `${label}: #stmtStep1FileChip missing filename after CSV parse`);
        assert.equal(doc.getElementById('stmtConfirmImportBtn').disabled, false,
          `${label}: #stmtConfirmImportBtn.disabled must be false after valid CSV parse`);
        doc.getElementById('stmtStepNextBtn').click();
        assert.ok(!stmtS3.classList.contains('hidden'), `${label}: #stmtImportModal failed 2 -> 3`);
        env.window.closeAccessibleModal(stmtModal);

        // 4) #dayEndCashModal (3-step wizard + #dayEndFillExpectedBtn + #dayEndReviewStrip)
        env.window.openDayEndCashModal();
        const deModal = doc.getElementById('dayEndCashModal');
        const deS1 = doc.querySelector('[data-dayend-step="1"]');
        const deS2 = doc.querySelector('[data-dayend-step="2"]');
        const deS3 = doc.querySelector('[data-dayend-step="3"]');
        assert.ok(deModal && !deModal.classList.contains('hidden') && !deS1.classList.contains('hidden') && deS2.classList.contains('hidden') && deS3.classList.contains('hidden'),
          `${label}: #dayEndCashModal must open at Step 1`);
        doc.getElementById('dayEndStepNextBtn').click();
        assert.ok(!deS2.classList.contains('hidden'), `${label}: #dayEndCashModal failed 1 -> 2`);
        doc.getElementById('dayEndFillExpectedBtn').click();
        const countedVal = String(doc.getElementById('dayEndCountedCash').value || '').trim();
        assert.ok(countedVal.length > 0 && Number.isFinite(Number(countedVal)),
          `${label}: #dayEndFillExpectedBtn did not fill numeric expected cash: "${countedVal}"`);
        doc.getElementById('dayEndStepNextBtn').click();
        assert.ok(!deS3.classList.contains('hidden'), `${label}: #dayEndCashModal failed 2 -> 3`);
        assert.ok((doc.getElementById('dayEndReviewStrip').textContent || '').trim().length > 10,
          `${label}: #dayEndReviewStrip missing Z-Özet review content`);
        assert.ok(!doc.getElementById('dayEndSaveBtn').disabled, `${label}: #dayEndSaveBtn must never be disabled`);
        env.window.closeAccessibleModal(deModal);

        // 5) #addCardForm & #addInstallmentForm (2-step drawers + novalidate + mutual exclusion + [data-drawer-cancel] + value preservation)
        doc.querySelector('[data-view="installments"]').click();
        const cardForm = doc.getElementById('addCardForm');
        const instForm = doc.getElementById('addInstallmentForm');
        assert.ok(cardForm && cardForm.hasAttribute('novalidate') && cardForm.classList.contains('hidden'),
          `${label}: #addCardForm must have novalidate and start hidden`);
        assert.ok(instForm && instForm.hasAttribute('novalidate') && instForm.classList.contains('hidden'),
          `${label}: #addInstallmentForm must have novalidate and start hidden`);
        assert.ok(cardForm.querySelector('[data-drawer-cancel]') && instForm.querySelector('[data-drawer-cancel]'),
          `${label}: #addCardForm and #addInstallmentForm must keep [data-drawer-cancel]`);

        doc.getElementById('toggleAddCardBtn').click();
        assert.ok(!cardForm.classList.contains('hidden'), `${label}: #addCardForm did not open`);
        const cardS1 = cardForm.querySelector('[data-card-step="1"]');
        const cardS2 = cardForm.querySelector('[data-card-step="2"]');
        assert.ok(!cardS1.classList.contains('hidden') && cardS2.classList.contains('hidden'),
          `${label}: #addCardForm must open on Step 1`);
        doc.getElementById('newCardName').value = 'Bonus V45';
        doc.getElementById('newCardName').dispatchEvent(new env.window.Event('input'));
        doc.getElementById('cardStepNextBtn').click();
        assert.ok(cardS1.classList.contains('hidden') && !cardS2.classList.contains('hidden'),
          `${label}: #addCardForm failed 1 -> 2`);
        doc.getElementById('newCardLimit').value = '75000';
        doc.getElementById('cardStepBackBtn').click();
        assert.ok(!cardS1.classList.contains('hidden') && doc.getElementById('newCardName').value === 'Bonus V45' && doc.getElementById('newCardLimit').value === '75000',
          `${label}: #addCardForm lost field values on 2 -> 1`);

        // Opening #addInstallmentForm closes #addCardForm (mutual exclusion) and starts at Step 1
        doc.getElementById('toggleAddInstDrawerBtn').click();
        assert.ok(cardForm.classList.contains('hidden') && !instForm.classList.contains('hidden'),
          `${label}: mutual exclusion failed between #addCardForm and #addInstallmentForm`);
        const instS1 = instForm.querySelector('[data-inst-step="1"]');
        const instS2 = instForm.querySelector('[data-inst-step="2"]');
        assert.ok(!instS1.classList.contains('hidden') && instS2.classList.contains('hidden'),
          `${label}: #addInstallmentForm must open on Step 1`);
        doc.getElementById('instTitle').value = 'Laptop V45';
        doc.getElementById('instTitle').dispatchEvent(new env.window.Event('input'));
        doc.getElementById('instStepNextBtn').click();
        assert.ok(instS1.classList.contains('hidden') && !instS2.classList.contains('hidden'),
          `${label}: #addInstallmentForm failed 1 -> 2`);
        doc.getElementById('instTotal').value = '24000';
        doc.getElementById('instStepBackBtn').click();
        assert.ok(!instS1.classList.contains('hidden') && doc.getElementById('instTitle').value === 'Laptop V45' && doc.getElementById('instTotal').value === '24000',
          `${label}: #addInstallmentForm lost field values on 2 -> 1`);
        instForm.querySelector('[data-drawer-cancel]').click();
        assert.ok(instForm.classList.contains('hidden'), `${label}: [data-drawer-cancel] did not close #addInstallmentForm`);
      } finally {
        env.cleanup();
      }

      // B2) Mobile 390x844 VM wizard smoke (#txModal + #affordModal)
      const mobEnv = createFakeBrowser(sourceContent, {
        onLine: false,
        innerWidth: 390,
        innerHeight: 844,
        initialLocalStorage: { butcepro_state_v4: makeSeedState() }
      });
      try {
        mobEnv.document.getElementById('openAddTxBtn').click();
        const mDetBtn = mobEnv.document.getElementById('txDetailedToggleBtn');
        if (mDetBtn && !mobEnv.document.getElementById('txFastSheet')?.classList.contains('hidden')) mDetBtn.click();
        const mS1 = mobEnv.document.querySelector('[data-tx-step="1"]');
        const mS2 = mobEnv.document.querySelector('[data-tx-step="2"]');
        assert.ok(!mS1.classList.contains('hidden') && mS2.classList.contains('hidden'), `${label} (390px): #txModal not on Step 1`);
        mobEnv.document.getElementById('txTitle').value = 'Mobil Test';
        mobEnv.document.getElementById('txStepNextBtn').click();
        assert.ok(!mS2.classList.contains('hidden'), `${label} (390px): #txModal failed 1 -> 2`);
        mobEnv.window.closeAccessibleModal(mobEnv.document.getElementById('txModal'));

        mobEnv.window.openAffordModal();
        assert.ok(!mobEnv.document.getElementById('affordStickyVerdictBar').classList.contains('hidden'),
          `${label} (390px): #affordStickyVerdictBar missing`);
        mobEnv.document.getElementById('affordStepNextBtn').click();
        assert.ok(!mobEnv.document.querySelector('[data-afford-step="2"]').classList.contains('hidden'),
          `${label} (390px): #affordModal failed 1 -> 2`);
        mobEnv.window.closeAccessibleModal(mobEnv.document.getElementById('affordModal'));
      } finally {
        mobEnv.cleanup();
      }
    }

    return `6 banking wizards (#txModal, #affordModal, #stmtImportModal, #dayEndCashModal, #addCardForm, #addInstallmentForm) 1440+390 VM, novalidate/value-preserve/Show-All/print-Z, mobile CSS & Android v8.0.0 (code 27, ${junitCount} JUnit) verified`;
  });

  // 43. Test #48 — v5.0.0 Herkese Açık Yayın Altyapısı (Zero-Knowledge Relay, LAN Sync, .vardenk Dosya, Public Web/PWA Portal, Fastlane & Winget)
  await record('v5.0.0 Herkese Açık Yayın Altyapısı — Zero-Knowledge Relay, LAN Sync, .vardenk Dosya, Public Web/PWA Portal, Fastlane & Winget', async () => {
    // A) Live Zero-Knowledge Cloud Relay Server (cloud-relay/server.mjs, port: 0 + temp SQLite DB)
    const relayMod = await import(pathToFileURL(path.join(ROOT_DIR, 'cloud-relay', 'server.mjs')).href);
    const { DatabaseSync } = await import('node:sqlite');
    const tmpRelayDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vardenk-v50-relay-'));
    const relayDbPath = path.join(tmpRelayDir, 'relay.db');
    let relayInst = null;
    try {
      relayInst = await relayMod.startRelayServer({ port: 0, host: '127.0.0.1', dbPath: relayDbPath });
      const base = relayInst.url;

      const hRes = await fetch(`${base}/health`);
      assert.equal(hRes.status, 200, 'Relay GET /health must return 200');
      const hJson = await hRes.json();
      assert.equal(hJson.ok, true);
      assert.equal(hJson.protocol, 'vardenk-e2ee-v1');
      assert.equal(hJson.zeroKnowledge, true);

      const createRes = await fetch(`${base}/v1/vaults`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}'
      });
      assert.equal(createRes.status, 201, 'Relay POST /v1/vaults must return 201');
      const created = await createRes.json();
      assert.ok(created.ok && created.vaultId && created.syncKey, 'Relay POST /v1/vaults missing vaultId/syncKey');

      // Verify raw syncKey is NEVER stored in SQLite DB
      const checkDb = new DatabaseSync(relayDbPath, { readOnly: true });
      try {
        const row = checkDb.prepare('SELECT id, auth_hash, auth_salt, ciphertext FROM vaults WHERE id = ?').get(created.vaultId);
        assert.ok(row && row.auth_hash && row.auth_salt, 'Relay SQLite row missing auth_hash/auth_salt');
        assert.ok(!JSON.stringify(row).includes(created.syncKey), 'Relay SQLite must NEVER store plaintext syncKey');
      } finally {
        checkDb.close();
      }

      // Plaintext PUT -> 422 PLAIN_TEXT_FORBIDDEN
      const plainPut = await fetch(`${base}/v1/vaults/${encodeURIComponent(created.vaultId)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${created.syncKey}`
        },
        body: JSON.stringify({ transactions: [{ id: 't1', title: 'Gizli', amount: 500 }] })
      });
      assert.equal(plainPut.status, 422, `Relay plaintext PUT must return 422, got ${plainPut.status}`);
      const plainErr = await plainPut.json();
      assert.equal(plainErr.code, 'PLAIN_TEXT_FORBIDDEN', `Expected PLAIN_TEXT_FORBIDDEN, got ${plainErr.code}`);

      // Valid vardenk-e2ee-v1 PUT -> 200 + ETag
      const validEnvelope = {
        format: 'vardenk-e2ee-v1',
        v: 2,
        alg: 'AES-256-GCM',
        kdf: 'PBKDF2-SHA256',
        iterations: 250000,
        salt: 'AAAAAAAAAAAAAAAAAAAAAA==',
        iv: 'AAAAAAAAAAAAAAAA',
        wrappedKeyPass: {
          kdf: 'PBKDF2-SHA256',
          iterations: 250000,
          salt: 'AAAAAAAAAAAAAAAAAAAAAA==',
          iv: 'AAAAAAAAAAAAAAAA',
          wrapped: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='
        },
        ciphertext: 'YWJjZGVmZ2hpamtsbW5vcHFyc3R1dnd4eXo=',
        updatedAt: Date.now()
      };
      const encPut = await fetch(`${base}/v1/vaults/${encodeURIComponent(created.vaultId)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${created.syncKey}`
        },
        body: JSON.stringify(validEnvelope)
      });
      assert.equal(encPut.status, 200, `Relay valid E2EE PUT must return 200, got ${encPut.status}`);
      const putEtag = encPut.headers.get('etag');
      assert.ok(putEtag && putEtag.includes('vdk-'), `Relay PUT missing vdk- ETag, got ${putEtag}`);

      // GET with If-None-Match -> 304
      const notMod = await fetch(`${base}/v1/vaults/${encodeURIComponent(created.vaultId)}`, {
        headers: {
          Authorization: `Bearer ${created.syncKey}`,
          'If-None-Match': putEtag
        }
      });
      assert.equal(notMod.status, 304, `Relay GET with matching If-None-Match must return 304, got ${notMod.status}`);

      // PUT with stale If-Match -> 409
      const stalePut = await fetch(`${base}/v1/vaults/${encodeURIComponent(created.vaultId)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${created.syncKey}`,
          'If-Match': '"vdk-stale-etag-0000"'
        },
        body: JSON.stringify(validEnvelope)
      });
      assert.equal(stalePut.status, 409, `Relay PUT with stale If-Match must return 409, got ${stalePut.status}`);

      // Wrong Bearer -> 401
      const wrongAuth = await fetch(`${base}/v1/vaults/${encodeURIComponent(created.vaultId)}`, {
        headers: { Authorization: 'Bearer wrong-sync-key-0000' }
      });
      assert.equal(wrongAuth.status, 401, `Relay GET with wrong Bearer must return 401, got ${wrongAuth.status}`);

      // DELETE -> 204
      const delRes = await fetch(`${base}/v1/vaults/${encodeURIComponent(created.vaultId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${created.syncKey}` }
      });
      assert.equal(delRes.status, 204, `Relay DELETE must return 204, got ${delRes.status}`);
    } finally {
      if (relayInst) await relayInst.close();
      try { fs.rmSync(tmpRelayDir, { recursive: true, force: true, maxRetries: 6, retryDelay: 50 }); } catch (_) {}
    }

    // B) Live Same-Wi-Fi LAN Sync (scripts/pc-server.mjs createPcServer port: 0)
    const pcSrvMod = await import(pathToFileURL(path.join(ROOT_DIR, 'scripts', 'pc-server.mjs')).href);
    const { server: lanServer, lanSync } = pcSrvMod.createPcServer({ port: 0, shareApk: false });
    try {
      await new Promise((resolve, reject) => {
        lanServer.once('error', reject);
        lanServer.listen(0, '127.0.0.1', resolve);
      });
      const lanPort = lanServer.address().port;
      const lanBase = `http://127.0.0.1:${lanPort}`;

      const stRes1 = await fetch(`${lanBase}/api/lan-sync/status`);
      assert.equal(stRes1.status, 200);
      const stTxt1 = await stRes1.text();
      assert.ok(!stTxt1.includes('sessionToken') && !/"pin"\s*:/.test(stTxt1), 'LAN /status must never expose plaintext PIN or sessionToken');

      const startRes = await fetch(`${lanBase}/api/lan-sync/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state: { marker: 'host-initial', _updatedAt: Date.now() - 5000 } })
      });
      assert.equal(startRes.status, 200);
      const started = await startRes.json();
      assert.ok(started.ok && /^\d{6}$/.test(String(started.pin || '')), `LAN /start must return 6-digit PIN, got ${started.pin}`);

      // Verify active /status still never leaks PIN/sessionToken
      const stRes2 = await fetch(`${lanBase}/api/lan-sync/status`);
      const stTxt2 = await stRes2.text();
      assert.ok(!stTxt2.includes(started.pin) && !stTxt2.includes(started.sessionToken), 'Active LAN /status leaked PIN or sessionToken');

      // Wrong PIN -> 401
      const wrongPin = started.pin === '000000' ? '111111' : '000000';
      const badEx = await fetch(`${lanBase}/api/lan-sync/exchange`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: wrongPin })
      });
      assert.equal(badEx.status, 401, `LAN exchange with wrong PIN must return 401, got ${badEx.status}`);

      // Correct PIN -> 200
      const goodEx = await fetch(`${lanBase}/api/lan-sync/exchange`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: started.pin, payload: { marker: 'lan-v50-ok', _updatedAt: Date.now() } })
      });
      assert.equal(goodEx.status, 200, `LAN exchange with valid PIN must return 200, got ${goodEx.status}`);
      const goodExBody = await goodEx.json();
      assert.equal(goodExBody.ok, true);
      assert.equal(goodExBody.payload?.marker, 'lan-v50-ok');
    } finally {
      lanSync.reset();
      await new Promise((resolve) => lanServer.close(() => resolve()));
    }

    // C) Public Web & PWA Site build verification (dist/public-site/)
    const siteOutDir = path.join(ROOT_DIR, 'dist', 'public-site');
    assert.ok(fs.existsSync(siteOutDir), 'Missing dist/public-site/ — run npm run build:site first');
    const requiredSiteFiles = [
      'index.html',
      'download.html',
      'privacy.html',
      'terms.html',
      'support.html',
      'robots.txt',
      'sitemap.xml',
      path.join('app', 'index.html'),
      '_headers',
      '.nojekyll'
    ];
    for (const rel of requiredSiteFiles) {
      const full = path.join(siteOutDir, rel);
      assert.ok(fs.existsSync(full), `dist/public-site missing required file: ${rel}`);
      if (rel !== '.nojekyll') {
        assert.ok(fs.statSync(full).size > 20, `dist/public-site/${rel} unexpectedly empty`);
      }
    }
    const siteAppHtml = fs.readFileSync(path.join(siteOutDir, 'app', 'index.html'), 'utf8');
    assert.ok(!/<script\b[^>]*\bsrc\s*=\s*["']https?:/i.test(siteAppHtml), 'dist/public-site/app/index.html must have 0 remote <script src>');
    assert.ok(!/<link\b[^>]*\bhref\s*=\s*["']https?:/i.test(siteAppHtml), 'dist/public-site/app/index.html must have 0 remote <link href>');

    // D) Live VM verification across kisisel_muhasebe.html & www/index.html
    const wwwHtml = fs.readFileSync(WWW_INDEX_PATH, 'utf8');
    const htmlVariants = [['kisisel_muhasebe.html', html], ['www/index.html', wwwHtml]];
    for (const [label, sourceContent] of htmlVariants) {
      assert.ok(!sourceContent.includes('[GELISTIRICI_EPOSTA_ADRESI]'), `${label}: placeholder email [GELISTIRICI_EPOSTA_ADRESI] must be removed`);
      const seedStateObj = {
        settings: { userName: 'V50 Gizli Kullanici', currency: '₺', focusMode: false, monthlyIncomeTarget: 90000, pinCode: '1357' },
        activeProfileId: 'personal',
        profiles: [
          { id: 'personal', name: 'Kişisel', type: 'personal' },
          { id: 'business', name: 'İşletme / Dükkân', type: 'business' }
        ],
        categories: [
          { id: 'exp-market', name: 'Market', type: 'expense', color: '#10B981', icon: 'cart', budget: 12000 },
          { id: 'inc-maas', name: 'Maaş', type: 'income', color: '#10B981', icon: 'cash', budget: 0 }
        ],
        wallets: [{ id: 'w-main', name: 'Ana Hesap', type: 'bank', balance: 50000, currency: 'TRY', profileId: 'personal' }],
        transactions: [
          { id: 'tx-priv-1', type: 'income', title: 'Gizli Maaş Başlığı', amount: 987654, categoryId: 'inc-maas', date: '2026-12-02', method: 'Havale / EFT', profileId: 'personal' }
        ],
        syncConfig: { token: 'ghp_secret_leak_test', relayKey: 'sk_secret_relay_leak', passphrase: 'secret_pass_leak' },
        isSampleData: false,
        _updatedAt: Date.now()
      };

      // D1) Desktop mode VM check (adapters, VDK-RELAY pair decode, .vardenk backup, #termsModal, buildAnonymousDiagnostics, PWA banner hidden, I18N, 3 personas)
      const env = createFakeBrowser(sourceContent, {
        onLine: false,
        innerWidth: 1440,
        innerHeight: 900,
        desktop: { isDesktopExe: true, platform: 'win32', version: '8.0.0', syncWindowTheme: async () => ({ ok: true }), onDesktopAction: () => () => {} },
        initialLocalStorage: { butcepro_state_v4: JSON.stringify(seedStateObj) }
      });
      try {
        // 1) VardenkSyncAdapters (3 adapters)
        const adapters = env.window.VardenkSyncAdapters;
        assert.ok(adapters && adapters['github-gist'] && adapters['vardenk-relay'] && adapters['lan-direct'],
          `${label}: window.VardenkSyncAdapters must expose github-gist, vardenk-relay and lan-direct`);
        for (const k of ['github-gist', 'vardenk-relay', 'lan-direct']) {
          assert.equal(typeof adapters[k].push, 'function', `${label}: VardenkSyncAdapters[${k}].push missing`);
          assert.equal(typeof adapters[k].pull, 'function', `${label}: VardenkSyncAdapters[${k}].pull missing`);
          assert.equal(typeof adapters[k].testConnection, 'function', `${label}: VardenkSyncAdapters[${k}].testConnection missing`);
        }

        // 2) VDK-RELAY: pair code decode via Settings -> Sync
        env.document.querySelector('[data-view="settings"]').click();
        const syncTabBtn = env.document.querySelector('[data-settings-tab="sync"]');
        assert.ok(syncTabBtn, `${label}: missing Settings sync tab`);
        syncTabBtn.click();
        const vdkPayload = Buffer.from(JSON.stringify({
          u: 'https://relay.vardenk.app',
          v: 'vault_v50_1234567890',
          k: 'sk_test_relay_key_v50'
        }), 'utf8').toString('base64');
        const pairInp = env.document.getElementById('syncPairCodeInp');
        const applyBtn = env.document.getElementById('applyPairCodeBtn');
        assert.ok(pairInp && applyBtn, `${label}: missing #syncPairCodeInp / #applyPairCodeBtn`);
        pairInp.value = `VDK-RELAY:${vdkPayload}`;
        applyBtn.click();
        await new Promise((r) => setTimeout(r, 40));
        assert.equal(env.document.getElementById('relayUrlInp')?.value, 'https://relay.vardenk.app', `${label}: VDK-RELAY URL decode failed`);
        assert.equal(env.document.getElementById('relayVaultIdInp')?.value, 'vault_v50_1234567890', `${label}: VDK-RELAY vaultId decode failed`);
        assert.equal(env.document.getElementById('relaySyncKeyInp')?.value, 'sk_test_relay_key_v50', `${label}: VDK-RELAY syncKey decode failed`);

        // 3) VardenkPortableBackup (.vardenk encrypt/decrypt + zero secret leakage)
        assert.ok(env.window.VardenkPortableBackup && typeof env.window.VardenkPortableBackup.exportEncryptedBlob === 'function',
          `${label}: missing window.VardenkPortableBackup`);
        const exported = await env.window.VardenkPortableBackup.exportEncryptedBlob('V50-Backup#Pass!', seedStateObj);
        assert.ok(exported && exported.json && exported.fileName.endsWith('.vardenk'), `${label}: exportEncryptedBlob did not produce .vardenk`);
        assert.equal(exported.envelope.format, 'vardenk-e2ee-v1', `${label}: .vardenk envelope format mismatch`);
        for (const leaked of ['Gizli Maaş Başlığı', 'ghp_secret_leak_test', 'sk_secret_relay_leak', 'secret_pass_leak', '1357']) {
          assert.ok(!exported.json.includes(leaked), `${label}: .vardenk ciphertext leaked plaintext/secret: ${leaked}`);
        }
        const imported = await env.window.VardenkPortableBackup.importEncryptedBlob(exported.json, 'V50-Backup#Pass!');
        assert.equal(imported.ok, true, `${label}: importEncryptedBlob failed`);
        assert.ok(imported.state.transactions.some((t) => t.title === 'Gizli Maaş Başlığı'), `${label}: .vardenk restore lost transaction`);
        const restoredJson = JSON.stringify(imported.state);
        for (const secretVal of ['ghp_secret_leak_test', 'sk_secret_relay_leak', 'secret_pass_leak', '1357']) {
          assert.ok(!restoredJson.includes(secretVal), `${label}: .vardenk restore did not strip secret: ${secretVal}`);
        }
        await assert.rejects(
          () => env.window.VardenkPortableBackup.importEncryptedBlob(exported.json, 'WrongBackupPass!'),
          /.+/,
          `${label}: .vardenk must reject wrong passphrase`
        );

        // 4) #termsModal + window.buildAnonymousDiagnostics() zero PII
        const genTabBtn = env.document.querySelector('[data-settings-tab="general"]');
        if (genTabBtn) genTabBtn.click();
        const termsBtn = env.document.getElementById('openTermsModalBtn');
        const termsModal = env.document.getElementById('termsModal');
        assert.ok(termsBtn && termsModal, `${label}: missing #openTermsModalBtn or #termsModal`);
        termsBtn.click();
        assert.ok(!termsModal.classList.contains('hidden') && termsModal.getAttribute('role') === 'dialog' && termsModal.getAttribute('aria-modal') === 'true',
          `${label}: #termsModal did not open as accessible dialog`);
        assert.ok((termsModal.textContent || '').includes('KVKK') && (termsModal.textContent || '').includes('destek@vardenk.app'),
          `${label}: #termsModal missing KVKK or destek@vardenk.app`);
        env.window.closeAccessibleModal(termsModal);

        assert.equal(typeof env.window.buildAnonymousDiagnostics, 'function', `${label}: missing window.buildAnonymousDiagnostics`);
        const diag = env.window.buildAnonymousDiagnostics();
        assert.equal(diag.appVersion, '8.0.0', `${label}: buildAnonymousDiagnostics appVersion must be 8.0.0`);
        const diagStr = JSON.stringify(diag);
        for (const pii of ['Gizli Maaş Başlığı', '987654', 'V50 Gizli Kullanici', 'ghp_secret_leak_test', 'sk_secret_relay_leak', '1357']) {
          assert.ok(!diagStr.includes(pii), `${label}: buildAnonymousDiagnostics leaked private data: ${pii}`);
        }

        // 5) #pwaInstallBanner stays hidden in Desktop mode even on beforeinstallprompt
        const pwaBannerDesk = env.document.getElementById('pwaInstallBanner');
        assert.ok(pwaBannerDesk, `${label}: missing #pwaInstallBanner`);
        env.window.dispatchEvent(new env.window.Event('beforeinstallprompt'));
        assert.ok(pwaBannerDesk.classList.contains('hidden'), `${label}: #pwaInstallBanner must stay hidden in Desktop mode`);

        // 6) window.VARDENK_I18N (tr / en) & 3 onboarding personas
        assert.ok(env.window.VARDENK_I18N && env.window.VARDENK_I18N.tr && env.window.VARDENK_I18N.en,
          `${label}: window.VARDENK_I18N must expose tr and en dictionaries`);
        assert.ok(Object.keys(env.window.VARDENK_I18N.tr).length >= 10 && Object.keys(env.window.VARDENK_I18N.en).length >= 10,
          `${label}: VARDENK_I18N dictionaries unexpectedly small`);
        const personas = env.document.querySelectorAll('#onboardingModal [data-ob-persona]');
        assert.equal(personas.length, 6, `${label}: #onboardingModal must render 6 [data-ob-persona] buttons, found ${personas.length}`);
      } finally {
        env.cleanup();
      }

      // D2) Native Capacitor Android mode: #pwaInstallBanner must also stay hidden
      const natEnv = createFakeBrowser(sourceContent, {
        onLine: false,
        innerWidth: 390,
        innerHeight: 844,
        capacitor: { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {} }
      });
      try {
        const pwaBannerNat = natEnv.document.getElementById('pwaInstallBanner');
        natEnv.window.dispatchEvent(new natEnv.window.Event('beforeinstallprompt'));
        assert.ok(pwaBannerNat && pwaBannerNat.classList.contains('hidden'), `${label}: #pwaInstallBanner must stay hidden in Native Android mode`);
      } finally {
        natEnv.cleanup();
      }
    }

    // E) Static configs, Fastlane metadata, Winget, Community docs, Deploy workflow & Android (22 JUnit)
    const pubCfg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'public-config.json'), 'utf8'));
    assert.equal(pubCfg.brandName, 'Vardenk');
    assert.equal(pubCfg.version, '8.0.0');
    assert.equal(pubCfg.supportEmail, 'destek@vardenk.app');

    const webManifest = JSON.parse(fs.readFileSync(path.join(WEB_MOBILE_DIR, 'manifest.json'), 'utf8'));
    assert.equal(webManifest.name, 'Vardenk — Kişisel Finans');
    assert.ok(Array.isArray(webManifest.shortcuts) && webManifest.shortcuts.length >= 3, 'web-mobile/manifest.json must define >= 3 PWA shortcuts');

    const ebYml = fs.readFileSync(path.join(ROOT_DIR, 'electron-builder.yml'), 'utf8');
    assert.ok(ebYml.includes('appId: com.butcepro.desktop') && /\nmac:/.test(ebYml) && /\nlinux:/.test(ebYml),
      'electron-builder.yml must preserve com.butcepro.desktop and include mac & linux targets');

    const fastlaneChecks = [
      ['tr-TR/title.txt', 30],
      ['tr-TR/short_description.txt', 80],
      ['tr-TR/full_description.txt', 4000],
      ['tr-TR/changelogs/22.txt', 500],
      ['en-US/title.txt', 30],
      ['en-US/short_description.txt', 80],
      ['en-US/full_description.txt', 4000],
      ['en-US/changelogs/22.txt', 500]
    ];
    for (const [rel, maxLen] of fastlaneChecks) {
      const fPath = path.join(ROOT_DIR, 'fastlane', 'metadata', 'android', rel);
      assert.ok(fs.existsSync(fPath), `Missing Fastlane metadata file: ${rel}`);
      const txt = fs.readFileSync(fPath, 'utf8').trim();
      assert.ok(txt.length > 0 && txt.length <= maxLen, `Fastlane ${rel} length ${txt.length} exceeds limit ${maxLen}`);
      assert.ok(!txt.includes('**'), `Fastlane ${rel} must not contain markdown **`);
      assert.equal(findDisallowedEmojis(txt).length, 0, `Fastlane ${rel} must contain 0 Unicode emojis`);
    }

    const publicFilesToVerify = [
      'packaging/winget/Vardenk.Vardenk.yaml',
      'packaging/winget/Vardenk.Vardenk.installer.yaml',
      'packaging/winget/Vardenk.Vardenk.locale.tr-TR.yaml',
      'packaging/winget/README.md',
      'SECURITY.md',
      'CONTRIBUTING.md',
      'SUPPORT.md',
      'docs/PUBLIC_LAUNCH_ARCHITECTURE.md',
      '.github/workflows/deploy-web.yml'
    ];
    for (const rel of publicFilesToVerify) {
      const fPath = path.join(ROOT_DIR, rel);
      assert.ok(fs.existsSync(fPath), `Missing v5.0.0 public launch file: ${rel}`);
      const txt = fs.readFileSync(fPath, 'utf8');
      assert.equal(findDisallowedEmojis(txt).length, 0, `${rel} must contain 0 Unicode emojis`);
      assert.ok(!txt.includes('[GELISTIRICI_EPOSTA_ADRESI]'), `${rel} must not contain placeholder email`);
    }
    const privMd = fs.readFileSync(path.join(ROOT_DIR, 'docs', 'PRIVACY_POLICY.md'), 'utf8');
    const privHtml = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'privacy.html'), 'utf8');
    assert.ok(!privMd.includes('[GELISTIRICI_EPOSTA_ADRESI]') && !privHtml.includes('[GELISTIRICI_EPOSTA_ADRESI]'),
      'Privacy docs must not contain [GELISTIRICI_EPOSTA_ADRESI]');

    const appGradle = fs.readFileSync(path.join(ROOT_DIR, 'android', 'app', 'build.gradle'), 'utf8');
    assert.match(appGradle, /versionCode\s+27\b/, 'android/app/build.gradle must set versionCode 27');
    assert.match(appGradle, /versionName\s+["']8\.0\.0["']/, 'android/app/build.gradle must set versionName "8.0.0"');
    const pluginKt = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'main', 'java', 'com', 'butcepro', 'app', 'ButceProNativePlugin.kt'), 'utf8');
    assert.ok(pluginKt.includes('27L') && pluginKt.includes('"8.0.0"'), 'ButceProNativePlugin.kt must set 27L and "8.0.0"');
    const junitKt = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'test', 'java', 'com', 'butcepro', 'app', 'VardenkUnitTests.kt'), 'utf8');
    const junitCount = (junitKt.match(/@Test\b/g) || []).length;
    assert.ok(junitCount >= 22, `VardenkUnitTests.kt must contain >= 22 @Test cases, found ${junitCount}`);

    return `Live Zero-Knowledge Relay (422/200/304/409/401/204), live LAN Sync (401/200), dist/public-site/ (10 files, 0 remote), VardenkSyncAdapters + VDK-RELAY + .vardenk + #termsModal + zero-PII diagnostics + I18N + 3 personas + Fastlane/Winget/Android (code 27, ${junitCount} JUnit) verified`;
  });

  // 44. Test #49 — v5.1.0 Sade Alım Kontrolü, Adım Adım Karar & Windows Güvenlik Paketi
  await record('v5.1.0 Sade Alım Kontrolü, Adım Adım Karar & Windows Güvenlik Paketi', async () => {
    // A) Mobile CSS, SW, CHANGELOG & Android v5.1.0 (versionCode 23 / 23L / >= 22 JUnit) & Fastlane 23.txt
    const mobCss = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'mobile-safe-area.css'), 'utf8');
    for (const m of ['#advisorSubTabs', '#planMonthlyModeTabs', '#purchaseSimForm', '#loanWizardShell', '#yearlyTableCollapse', '#simHistoryDrawer']) {
      assert.ok(mobCss.includes(m), `web-mobile/mobile-safe-area.css missing v5.1.0 marker: ${m}`);
    }
    const swSrc = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'sw.js'), 'utf8');
    assert.ok(swSrc.includes('butcepro-shell-v8.0.0'), 'web-mobile/sw.js must use butcepro-shell-v8.0.0');
    const changelogDoc = fs.readFileSync(path.join(ROOT_DIR, 'CHANGELOG.md'), 'utf8');
    assert.ok(changelogDoc.includes('## [5.1.0]'), 'CHANGELOG.md missing ## [5.1.0]');

    const appGradle = fs.readFileSync(path.join(ROOT_DIR, 'android', 'app', 'build.gradle'), 'utf8');
    assert.match(appGradle, /versionCode\s+27\b/, 'android/app/build.gradle must set versionCode 27');
    assert.match(appGradle, /versionName\s+["']8\.0\.0["']/, 'android/app/build.gradle must set versionName "8.0.0"');
    const pluginKt = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'main', 'java', 'com', 'butcepro', 'app', 'ButceProNativePlugin.kt'), 'utf8');
    assert.ok(pluginKt.includes('27L') && pluginKt.includes('"8.0.0"'), 'ButceProNativePlugin.kt must set 27L and "8.0.0"');
    const junitKt = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'test', 'java', 'com', 'butcepro', 'app', 'VardenkUnitTests.kt'), 'utf8');
    const junitCount = (junitKt.match(/@Test\b/g) || []).length;
    assert.ok(junitCount >= 22, `VardenkUnitTests.kt must contain >= 22 @Test cases, found ${junitCount}`);

    for (const rel of ['tr-TR/changelogs/23.txt', 'en-US/changelogs/23.txt']) {
      const fPath = path.join(ROOT_DIR, 'fastlane', 'metadata', 'android', rel);
      assert.ok(fs.existsSync(fPath), `Missing v5.1.0 Fastlane changelog: ${rel}`);
      const txt = fs.readFileSync(fPath, 'utf8').trim();
      assert.ok(txt.length > 0 && txt.length < 500, `Fastlane ${rel} length ${txt.length} must be in (0, 500)`);
      assert.ok(!txt.includes('**'), `Fastlane ${rel} must not contain markdown **`);
      assert.equal(findDisallowedEmojis(txt).length, 0, `Fastlane ${rel} must contain 0 Unicode emojis`);
    }

    // B) Windows Store MSIX/APPX pipeline, 4 PNG store tiles, ASAR build/ exclusion, SAC diagnostics, workflow & public-site anchors
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
    assert.equal(pkg.version, '8.0.0', `package.json version must be 8.0.0, got ${pkg.version}`);
    assert.ok(pkg.scripts && pkg.scripts['pc:store-assets'] && pkg.scripts['pc:msix'],
      'package.json must expose pc:store-assets and pc:msix scripts');

    const ebYml = fs.readFileSync(path.join(ROOT_DIR, 'electron-builder.yml'), 'utf8');
    const ebStorePath = path.join(ROOT_DIR, 'electron-builder.store.yml');
    assert.ok(fs.existsSync(ebStorePath), 'Missing electron-builder.store.yml');
    const ebStoreYml = fs.readFileSync(ebStorePath, 'utf8');
    assert.ok(ebStoreYml.includes('appId: com.butcepro.desktop') && ebStoreYml.includes('target: appx') && ebStoreYml.includes('Vardenk-Store-${version}-${arch}.${ext}'),
      'electron-builder.store.yml missing appId/appx/artifactName markers');
    assert.ok(ebStoreYml.includes('!build/**/*'), 'electron-builder.store.yml must explicitly exclude !build/**/* from ASAR');
    // electron-builder.yml uses explicit files whitelist: ensure build/ is never whitelisted into ASAR
    const ebFilesMatch = ebYml.match(/\nfiles:\s*\n([\s\S]*?)(?:\n[a-zA-Z]|$)/);
    assert.ok(ebFilesMatch && !/^\s*-\s+["']?build\//m.test(ebFilesMatch[1]),
      'electron-builder.yml must not package build/ tiles into ASAR');

    for (const relScript of ['scripts/generate-store-assets.mjs', 'scripts/build-msix.mjs']) {
      const sPath = path.join(ROOT_DIR, relScript);
      assert.ok(fs.existsSync(sPath), `Missing Windows Store script: ${relScript}`);
      const sTxt = fs.readFileSync(sPath, 'utf8');
      runNodeCheck(sTxt, relScript);
      assert.equal(findDisallowedEmojis(sTxt).length, 0, `${relScript} must contain 0 Unicode emojis`);
    }

    const storeTiles = ['Square44x44Logo.png', 'Square150x150Logo.png', 'Wide310x150Logo.png', 'StoreLogo.png'];
    for (const tile of storeTiles) {
      const tPath = path.join(ROOT_DIR, 'build', 'appx', tile);
      assert.ok(fs.existsSync(tPath), `Missing Microsoft Store PNG tile: build/appx/${tile}`);
      const buf = fs.readFileSync(tPath);
      assert.ok(buf.length > 100 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47,
        `build/appx/${tile} failed PNG header signature (89 50 4E 47) check`);
    }

    const signMod = await import(pathToFileURL(path.join(ROOT_DIR, 'scripts', 'sign-windows.mjs')).href);
    assert.equal(typeof signMod.resolveArtifactSigningConfig, 'function', 'scripts/sign-windows.mjs must export resolveArtifactSigningConfig');
    assert.equal(typeof signMod.diagnoseSmartAppControlReadiness, 'function', 'scripts/sign-windows.mjs must export diagnoseSmartAppControlReadiness');
    assert.equal(signMod.resolveArtifactSigningConfig({}), null, 'resolveArtifactSigningConfig({}) must return null when unconfigured');
    const azCfg = signMod.resolveArtifactSigningConfig({
      AZURE_SIGN_ENDPOINT: 'https://eus.codesigning.azure.net/',
      AZURE_SIGN_ACCOUNT: 'vardenk-test',
      AZURE_SIGN_CERT_PROFILE: 'vardenk-profile'
    });
    assert.ok(azCfg && azCfg.configured === true && azCfg.provider === 'azure-artifact-signing' && azCfg.account === 'vardenk-test',
      'resolveArtifactSigningConfig must parse AZURE_SIGN_* configuration');
    const sacDiag = signMod.diagnoseSmartAppControlReadiness(path.join(os.tmpdir(), 'nonexistent-vardenk-v51-sac-check.exe'));
    assert.ok(sacDiag && sacDiag.exists === false && sacDiag.passesSmartAppControl === false && sacDiag.status === 'Missing' && Array.isArray(sacDiag.recommendations) && sacDiag.recommendations.length >= 2,
      'diagnoseSmartAppControlReadiness must return structured missing-file SAC diagnosis');

    const msixWfPath = path.join(ROOT_DIR, '.github', 'workflows', 'windows-msix.yml');
    assert.ok(fs.existsSync(msixWfPath), 'Missing .github/workflows/windows-msix.yml');
    const msixWf = fs.readFileSync(msixWfPath, 'utf8');
    assert.ok(msixWf.includes('generate-store-assets.mjs') && msixWf.includes('pc:msix'),
      '.github/workflows/windows-msix.yml must generate store assets and run pc:msix');
    assert.equal(findDisallowedEmojis(msixWf).length, 0, '.github/workflows/windows-msix.yml must have 0 Unicode emojis');

    const winSecDocPath = path.join(ROOT_DIR, 'docs', 'WINDOWS_SECURITY_AND_SIGNING.md');
    assert.ok(fs.existsSync(winSecDocPath), 'Missing docs/WINDOWS_SECURITY_AND_SIGNING.md');
    const winSecDoc = fs.readFileSync(winSecDocPath, 'utf8');
    assert.equal(findDisallowedEmojis(winSecDoc).length, 0, 'docs/WINDOWS_SECURITY_AND_SIGNING.md must have 0 Unicode emojis');
    assert.ok(winSecDoc.includes('Smart App Control') && winSecDoc.includes('Microsoft Store') && winSecDoc.includes('Azure Artifact Signing'),
      'docs/WINDOWS_SECURITY_AND_SIGNING.md missing core SAC / Store / Azure Artifact Signing sections');

    const siteDlSrc = fs.readFileSync(path.join(ROOT_DIR, 'site', 'download.html'), 'utf8');
    const siteSupSrc = fs.readFileSync(path.join(ROOT_DIR, 'site', 'support.html'), 'utf8');
    assert.ok(siteDlSrc.includes('id="win11-sac-box"'), 'site/download.html missing #win11-sac-box');
    assert.ok(siteSupSrc.includes('id="akilli-uygulama-denetimi"'), 'site/support.html missing #akilli-uygulama-denetimi');

    const distSiteDir = path.join(ROOT_DIR, 'dist', 'public-site');
    for (const relSite of ['index.html', 'download.html', 'support.html', 'privacy.html', 'terms.html', 'app/index.html']) {
      const fullSite = path.join(distSiteDir, relSite);
      assert.ok(fs.existsSync(fullSite), `dist/public-site/${relSite} missing (run npm run build:site)`);
      const sTxt = fs.readFileSync(fullSite, 'utf8');
      if (relSite !== 'app/index.html') {
        assert.equal(findDisallowedEmojis(sTxt).length, 0, `dist/public-site/${relSite} must have 0 Unicode emojis`);
      }
      const remoteScripts = sTxt.match(/<script\b[^>]*\bsrc\s*=\s*["']https?:\/\//gi) || [];
      assert.equal(remoteScripts.length, 0, `dist/public-site/${relSite} must not contain remote <script src> tags`);
      const remoteLinks = (sTxt.match(/<link\b[^>]*\bhref\s*=\s*["']https?:\/\/[^>]*>/gi) || [])
        .filter((tag) => relSite === 'app/index.html' || !/\brel\s*=\s*["']canonical["']/i.test(tag));
      assert.equal(remoteLinks.length, 0, `dist/public-site/${relSite} must not contain remote resource <link href> tags`);
    }
    assert.ok(fs.readFileSync(path.join(distSiteDir, 'download.html'), 'utf8').includes('id="win11-sac-box"'),
      'dist/public-site/download.html missing #win11-sac-box');
    assert.ok(fs.readFileSync(path.join(distSiteDir, 'support.html'), 'utf8').includes('id="akilli-uygulama-denetimi"'),
      'dist/public-site/support.html missing #akilli-uygulama-denetimi');

    // C) Live VM verification on BOTH kisisel_muhasebe.html & www/index.html
    const wwwHtml = fs.readFileSync(WWW_INDEX_PATH, 'utf8');
    const htmlVariants = [['kisisel_muhasebe.html', html], ['www/index.html', wwwHtml]];
    for (const [label, sourceContent] of htmlVariants) {
      const makeSeedState = () => JSON.stringify({
        settings: { userName: 'V51 Test', currency: '₺', focusMode: false, monthlyIncomeTarget: 90000 },
        activeProfileId: 'personal',
        profiles: [
          { id: 'personal', name: 'Kişisel', type: 'personal' },
          { id: 'business', name: 'İşletme / Dükkân', type: 'business' }
        ],
        categories: [
          { id: 'exp-market', name: 'Market', type: 'expense', color: '#10B981', icon: 'cart', budget: 15000 },
          { id: 'inc-maas', name: 'Maaş', type: 'income', color: '#10B981', icon: 'cash', budget: 0 }
        ],
        wallets: [
          { id: 'w-bank', name: 'Ana Hesap', type: 'bank', bankId: 'garanti', balance: 85000, currency: 'TRY', profileId: 'personal' }
        ],
        transactions: [
          { id: 'tx-v51-1', type: 'income', title: 'Maaş', amount: 85000, categoryId: 'inc-maas', date: '2026-12-01', method: 'Banka / Nakit', profileId: 'personal' },
          { id: 'tx-v51-2', type: 'expense', title: 'Market', amount: 12000, categoryId: 'exp-market', date: '2026-12-02', method: 'Banka / Nakit', profileId: 'personal' }
        ],
        wishlist: [],
        decisionHistory: [],
        isSampleData: false,
        _updatedAt: Date.now()
      });

      const env = createFakeBrowser(sourceContent, {
        onLine: false,
        innerWidth: 1440,
        innerHeight: 900,
        initialLocalStorage: { butcepro_state_v4: makeSeedState() }
      });

      try {
        const doc = env.document;

        // 1) Advisor: #advisorSubTabs (3 segmented tabs) + 3-step #purchaseSimForm + empty submit -> Step 1 + valid submit -> #simResultBox + #simHistoryDrawer + #simNewQueryBtn
        doc.querySelector('[data-view="advisor"]').click();
        const advTabs = doc.querySelectorAll('#advisorSubTabs [data-advisor-tab]');
        assert.equal(advTabs.length, 3, `${label}: #advisorSubTabs must contain 3 tab buttons, found ${advTabs.length}`);
        const pDec = doc.getElementById('advisorPanelDecision');
        const pHealth = doc.getElementById('advisorPanelHealth');
        const pCalc = doc.getElementById('advisorPanelCalculators');
        assert.ok(pDec && pHealth && pCalc, `${label}: missing #advisorPanelDecision / #advisorPanelHealth / #advisorPanelCalculators`);
        assert.ok(!pDec.classList.contains('hidden') && pHealth.classList.contains('hidden') && pCalc.classList.contains('hidden'),
          `${label}: Advisor must default to decision panel with health & calculators hidden`);

        doc.querySelector('#advisorSubTabs [data-advisor-tab="health"]').click();
        assert.ok(pDec.classList.contains('hidden') && !pHealth.classList.contains('hidden') && pCalc.classList.contains('hidden'),
          `${label}: switching to health advisor tab failed`);
        doc.querySelector('#advisorSubTabs [data-advisor-tab="calculators"]').click();
        assert.ok(pDec.classList.contains('hidden') && pHealth.classList.contains('hidden') && !pCalc.classList.contains('hidden'),
          `${label}: switching to calculators advisor tab failed`);
        doc.querySelector('#advisorSubTabs [data-advisor-tab="decision"]').click();
        assert.ok(!pDec.classList.contains('hidden') && pHealth.classList.contains('hidden') && pCalc.classList.contains('hidden'),
          `${label}: switching back to decision advisor tab failed`);

        const simForm = doc.getElementById('purchaseSimForm');
        assert.ok(simForm && simForm.hasAttribute('novalidate'), `${label}: #purchaseSimForm must carry novalidate`);
        const simS1 = doc.querySelector('[data-sim-step="1"]');
        const simS2 = doc.querySelector('[data-sim-step="2"]');
        const simS3 = doc.querySelector('[data-sim-step="3"]');
        assert.ok(simS1 && simS2 && simS3, `${label}: missing [data-sim-step="1|2|3"] panels`);
        assert.ok(!simS1.classList.contains('hidden') && simS2.classList.contains('hidden') && simS3.classList.contains('hidden'),
          `${label}: #purchaseSimForm must open on Step 1`);

        // Advance 1 -> 2 -> 3
        doc.getElementById('simWizardNextBtn').click();
        assert.ok(simS1.classList.contains('hidden') && !simS2.classList.contains('hidden') && simS3.classList.contains('hidden'),
          `${label}: #simWizardNextBtn failed 1 -> 2`);
        doc.getElementById('simWizardNextBtn').click();
        assert.ok(simS1.classList.contains('hidden') && simS2.classList.contains('hidden') && !simS3.classList.contains('hidden'),
          `${label}: #simWizardNextBtn failed 2 -> 3`);

        // Empty submit on Step 3 jumps back to Step 1
        simForm.dispatchEvent(new env.window.Event('submit', { bubbles: true, cancelable: true }));
        assert.ok(!simS1.classList.contains('hidden') && simS2.classList.contains('hidden') && simS3.classList.contains('hidden'),
          `${label}: empty submit on #purchaseSimForm Step 3 must jump back to Step 1`);

        // Show-All mode toggle & restore
        const simModeBtn = doc.getElementById('simWizardModeBtn');
        assert.ok(simModeBtn, `${label}: missing #simWizardModeBtn`);
        simModeBtn.click();
        assert.ok(!simS1.classList.contains('hidden') && !simS2.classList.contains('hidden') && !simS3.classList.contains('hidden'),
          `${label}: #simWizardModeBtn must reveal all 3 steps`);
        simModeBtn.click();
        assert.ok(!simS1.classList.contains('hidden') && simS2.classList.contains('hidden') && simS3.classList.contains('hidden'),
          `${label}: #simWizardModeBtn second click must restore step-by-step mode`);

        // Valid 3-step submission -> #simResultBox populated + #simHistoryToggleBtn / #simHistoryDrawer + #simNewQueryBtn
        doc.getElementById('simItemName').value = 'Laptop Pro';
        doc.getElementById('simItemName').dispatchEvent(new env.window.Event('input'));
        doc.getElementById('simItemAmount').value = '28000';
        doc.getElementById('simItemAmount').dispatchEvent(new env.window.Event('input'));
        doc.getElementById('simWizardNextBtn').click();
        assert.ok(!simS2.classList.contains('hidden'), `${label}: failed 1 -> 2 with filled item`);
        doc.getElementById('simWizardNextBtn').click();
        assert.ok(!simS3.classList.contains('hidden'), `${label}: failed 2 -> 3 with filled item`);
        doc.getElementById('simWizardPrevBtn').click();
        assert.ok(!simS2.classList.contains('hidden'), `${label}: #simWizardPrevBtn failed 3 -> 2`);
        doc.getElementById('simWizardNextBtn').click();
        assert.ok(!simS3.classList.contains('hidden'), `${label}: #simWizardNextBtn failed 2 -> 3 again`);
        simForm.dispatchEvent(new env.window.Event('submit', { bubbles: true, cancelable: true }));

        const resBox = doc.getElementById('simResultBox');
        const newQueryBtn = doc.getElementById('simNewQueryBtn');
        const histBtn = doc.getElementById('simHistoryToggleBtn');
        const histDrawer = doc.getElementById('simHistoryDrawer');
        assert.ok(resBox && !resBox.classList.contains('hidden') && (resBox.textContent || '').includes('Laptop Pro'),
          `${label}: valid #purchaseSimForm submit must populate visible #simResultBox`);
        assert.ok(newQueryBtn, `${label}: missing #simNewQueryBtn after submit`);
        assert.ok(histBtn && histDrawer && histDrawer.classList.contains('hidden'),
          `${label}: #simHistoryDrawer must render and start .hidden after submit`);
        histBtn.click();
        assert.ok(!histDrawer.classList.contains('hidden') && histBtn.getAttribute('aria-expanded') === 'true',
          `${label}: clicking #simHistoryToggleBtn must open #simHistoryDrawer`);
        histBtn.click();
        assert.ok(histDrawer.classList.contains('hidden') && histBtn.getAttribute('aria-expanded') === 'false',
          `${label}: second click on #simHistoryToggleBtn must hide #simHistoryDrawer`);

        newQueryBtn.click();
        assert.ok(doc.getElementById('simResultBox').classList.contains('hidden'),
          `${label}: #simNewQueryBtn must clear and hide #simResultBox`);
        assert.ok(!doc.querySelector('[data-sim-step="1"]').classList.contains('hidden'),
          `${label}: #simNewQueryBtn must return #purchaseSimForm to Step 1`);

        // 2) Installments -> Loan: 2-step #loanWizardShell + #toggleLoanTableBtn / #loanScheduleCollapse
        doc.querySelector('[data-view="installments"]').click();
        doc.querySelector('[data-inst-tab="loan"]').click();
        const loanShell = doc.getElementById('loanWizardShell');
        const loanS1 = doc.querySelector('[data-loan-step="1"]');
        const loanS2 = doc.querySelector('[data-loan-step="2"]');
        assert.ok(loanShell && loanS1 && loanS2, `${label}: missing #loanWizardShell or [data-loan-step="1|2"]`);
        assert.ok(!loanS1.classList.contains('hidden') && loanS2.classList.contains('hidden'),
          `${label}: #loanWizardShell must open on Step 1`);
        doc.getElementById('loanWizardNextBtn').click();
        assert.ok(loanS1.classList.contains('hidden') && !loanS2.classList.contains('hidden'),
          `${label}: #loanWizardNextBtn failed 1 -> 2`);
        doc.getElementById('loanWizardPrevBtn').click();
        assert.ok(!loanS1.classList.contains('hidden') && loanS2.classList.contains('hidden'),
          `${label}: #loanWizardPrevBtn failed 2 -> 1`);
        const loanModeBtn = doc.getElementById('loanWizardModeBtn');
        loanModeBtn.click();
        assert.ok(!loanS1.classList.contains('hidden') && !loanS2.classList.contains('hidden'),
          `${label}: #loanWizardModeBtn must show both loan steps`);
        loanModeBtn.click();
        assert.ok(!loanS1.classList.contains('hidden') && loanS2.classList.contains('hidden'),
          `${label}: #loanWizardModeBtn second click must restore step-by-step loan mode`);

        const loanTblBtn = doc.getElementById('toggleLoanTableBtn');
        const loanTblCollapse = doc.getElementById('loanScheduleCollapse');
        assert.ok(loanTblBtn && loanTblCollapse && loanTblCollapse.classList.contains('hidden'),
          `${label}: #loanScheduleCollapse must start .hidden`);
        loanTblBtn.click();
        assert.ok(!loanTblCollapse.classList.contains('hidden') && loanTblBtn.getAttribute('aria-expanded') === 'true',
          `${label}: #toggleLoanTableBtn must reveal #loanScheduleCollapse`);
        loanTblBtn.click();
        assert.ok(loanTblCollapse.classList.contains('hidden') && loanTblBtn.getAttribute('aria-expanded') === 'false',
          `${label}: second click on #toggleLoanTableBtn must collapse #loanScheduleCollapse`);

        // 3) Planning: #planMonthlyModeTabs (summary/details) + yearly #toggleYearlyTableBtn / #yearlyTableCollapse
        doc.querySelector('[data-view="planning"]').click();
        const planMonthlyTab = doc.querySelector('[data-plan-tab="monthly"]');
        if (planMonthlyTab) planMonthlyTab.click();
        const pmBtns = doc.querySelectorAll('#planMonthlyModeTabs [data-plan-monthly-tab]');
        assert.equal(pmBtns.length, 2, `${label}: #planMonthlyModeTabs must have 2 mode buttons`);
        const pmSum = doc.getElementById('planMonthlySummaryPanel');
        const pmDet = doc.getElementById('planMonthlyDetailsPanel');
        assert.ok(pmSum && pmDet && !pmSum.classList.contains('hidden') && pmDet.classList.contains('hidden'),
          `${label}: Planning monthly must default to #planMonthlySummaryPanel with #planMonthlyDetailsPanel hidden`);
        doc.querySelector('#planMonthlyModeTabs [data-plan-monthly-tab="details"]').click();
        assert.ok(pmSum.classList.contains('hidden') && !pmDet.classList.contains('hidden'),
          `${label}: switching #planMonthlyModeTabs to details failed`);
        doc.querySelector('#planMonthlyModeTabs [data-plan-monthly-tab="summary"]').click();
        assert.ok(!pmSum.classList.contains('hidden') && pmDet.classList.contains('hidden'),
          `${label}: switching #planMonthlyModeTabs back to summary failed`);

        doc.querySelector('[data-plan-tab="yearly"]').click();
        const yrTblBtn = doc.getElementById('toggleYearlyTableBtn');
        const yrTblCollapse = doc.getElementById('yearlyTableCollapse');
        assert.ok(yrTblBtn && yrTblCollapse && yrTblCollapse.classList.contains('hidden'),
          `${label}: #yearlyTableCollapse must start .hidden`);
        yrTblBtn.click();
        assert.ok(!yrTblCollapse.classList.contains('hidden') && yrTblBtn.getAttribute('aria-expanded') === 'true',
          `${label}: #toggleYearlyTableBtn must reveal #yearlyTableCollapse`);
        yrTblBtn.click();
        assert.ok(yrTblCollapse.classList.contains('hidden') && yrTblBtn.getAttribute('aria-expanded') === 'false',
          `${label}: second click on #toggleYearlyTableBtn must collapse #yearlyTableCollapse`);

        // 4) Wishlist: 2-step #addWishForm drawer wizard (novalidate + step 1/2 + value preservation + Show All + cancel)
        doc.querySelector('[data-view="wishlist"]').click();
        const wishForm = doc.getElementById('addWishForm');
        const wishToggle = doc.getElementById('toggleAddWishDrawerBtn');
        assert.ok(wishForm && wishToggle && wishForm.hasAttribute('novalidate') && wishForm.classList.contains('hidden'),
          `${label}: #addWishForm must carry novalidate and start .hidden`);
        wishToggle.click();
        assert.ok(!wishForm.classList.contains('hidden'), `${label}: #toggleAddWishDrawerBtn did not open #addWishForm`);
        const wishS1 = doc.querySelector('[data-wish-step="1"]');
        const wishS2 = doc.querySelector('[data-wish-step="2"]');
        assert.ok(wishS1 && wishS2 && !wishS1.classList.contains('hidden') && wishS2.classList.contains('hidden'),
          `${label}: #addWishForm must open on Step 1 with Step 2 hidden`);
        doc.getElementById('wishTitle').value = 'Mekanik Klavye';
        doc.getElementById('wishTitle').dispatchEvent(new env.window.Event('input'));
        doc.getElementById('wishWizardNextBtn').click();
        assert.ok(wishS1.classList.contains('hidden') && !wishS2.classList.contains('hidden'),
          `${label}: #wishWizardNextBtn failed 1 -> 2`);
        doc.getElementById('wishWizardPrevBtn').click();
        assert.ok(!wishS1.classList.contains('hidden') && wishS2.classList.contains('hidden'),
          `${label}: #wishWizardPrevBtn failed 2 -> 1`);
        assert.equal(doc.getElementById('wishTitle').value, 'Mekanik Klavye',
          `${label}: #wishTitle value lost during 1 -> 2 -> 1 step navigation`);
        const wishModeBtn = doc.getElementById('wishWizardModeBtn');
        wishModeBtn.click();
        assert.ok(!wishS1.classList.contains('hidden') && !wishS2.classList.contains('hidden'),
          `${label}: #wishWizardModeBtn must show both wishlist steps`);
        wishModeBtn.click();
        assert.ok(!wishS1.classList.contains('hidden') && wishS2.classList.contains('hidden'),
          `${label}: #wishWizardModeBtn second click must restore step-by-step mode`);
        const wishCancel = wishForm.querySelector('[data-drawer-cancel]');
        assert.ok(wishCancel, `${label}: #addWishForm missing [data-drawer-cancel]`);
        wishCancel.click();
        assert.ok(wishForm.classList.contains('hidden'), `${label}: [data-drawer-cancel] did not close #addWishForm`);
      } finally {
        env.cleanup();
      }
    }

    return `v5.1.0 Advisor (#advisorSubTabs 3 tabs, 3-step #purchaseSimForm, empty-submit->Step1, #simResultBox/#simHistoryDrawer), Loan 2-step + collapse, Planning monthly/yearly, Wishlist 2-step, Store MSIX/APPX + 4 PNG tiles + SAC diagnostics + public-site & Android (code 27, ${junitCount} JUnit) verified`;
  });

  // 45. Test #50 — v5.2.0 Garanti x Papara Sade Hesap Hareketleri
  await record('v5.2.0 Garanti x Papara Sade Hesap Hareketleri', async () => {
    // A) Mobile CSS, SW, CHANGELOG, Config, Android (versionCode 24 / 24L / >= 22 JUnit) & Fastlane 24.txt
    const mobCss = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'mobile-safe-area.css'), 'utf8');
    for (const m of ['#txTypeQuickTabs', '#txQuickAddToggleBtn', '#txBulkModeToggleBtn', '#inlineQuickTxForm', '#mobileTxFilterDrawer', '.bp-stmt-list', '.bp-tx-item', '[data-tx-amt-trigger]', '[data-tx-inline-amt]']) {
      assert.ok(mobCss.includes(m), `web-mobile/mobile-safe-area.css missing v5.2.0 marker: ${m}`);
    }
    const swSrc = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'sw.js'), 'utf8');
    assert.ok(swSrc.includes('butcepro-shell-v8.0.0'), 'web-mobile/sw.js must use butcepro-shell-v8.0.0');
    const changelogDoc = fs.readFileSync(path.join(ROOT_DIR, 'CHANGELOG.md'), 'utf8');
    assert.ok(changelogDoc.includes('## [5.2.0]'), 'CHANGELOG.md missing ## [5.2.0]');
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
    assert.equal(pkg.version, '8.0.0', `package.json version must be 8.0.0, got ${pkg.version}`);
    const pubCfg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'public-config.json'), 'utf8'));
    assert.equal(pubCfg.version, '8.0.0', `public-config.json version must be 8.0.0, got ${pubCfg.version}`);

    const appGradle = fs.readFileSync(path.join(ROOT_DIR, 'android', 'app', 'build.gradle'), 'utf8');
    assert.match(appGradle, /versionCode\s+27\b/, 'android/app/build.gradle must set versionCode 27');
    assert.match(appGradle, /versionName\s+["']8\.0\.0["']/, 'android/app/build.gradle must set versionName "8.0.0"');
    const pluginKt = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'main', 'java', 'com', 'butcepro', 'app', 'ButceProNativePlugin.kt'), 'utf8');
    assert.ok(pluginKt.includes('27L') && pluginKt.includes('"8.0.0"'), 'ButceProNativePlugin.kt must set 27L and "8.0.0"');
    const junitKt = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'test', 'java', 'com', 'butcepro', 'app', 'VardenkUnitTests.kt'), 'utf8');
    const junitCount = (junitKt.match(/@Test\b/g) || []).length;
    assert.ok(junitCount >= 22 && junitKt.includes('pluginFallbackMetadata_matchesV800AndVersionCode27'),
      `VardenkUnitTests.kt must contain >= 22 @Test cases and pluginFallbackMetadata_matchesV800AndVersionCode27 (found ${junitCount})`);

    for (const rel of ['tr-TR/changelogs/24.txt', 'en-US/changelogs/24.txt']) {
      const fPath = path.join(ROOT_DIR, 'fastlane', 'metadata', 'android', rel);
      assert.ok(fs.existsSync(fPath), `Missing v5.2.0 Fastlane changelog: ${rel}`);
      const txt = fs.readFileSync(fPath, 'utf8').trim();
      assert.ok(txt.length > 0 && txt.length < 500, `Fastlane ${rel} length ${txt.length} must be in (0, 500)`);
      assert.ok(!txt.includes('**'), `Fastlane ${rel} must not contain markdown **`);
      assert.equal(findDisallowedEmojis(txt).length, 0, `Fastlane ${rel} must contain 0 Unicode emojis`);
    }

    // B) Live VM verification on BOTH kisisel_muhasebe.html & www/index.html (Desktop 1440 + Mobile 390 + 0-tx empty state)
    const now = new Date();
    const ymPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const wwwHtml = fs.readFileSync(WWW_INDEX_PATH, 'utf8');
    const htmlVariants = [['kisisel_muhasebe.html', html], ['www/index.html', wwwHtml]];

    for (const [label, sourceContent] of htmlVariants) {
      const makeSeedState = (withTxs = true) => JSON.stringify({
        settings: { userName: 'V52 Test', currency: '₺', focusMode: false, monthlyIncomeTarget: 90000 },
        activeProfileId: 'personal',
        profiles: [
          { id: 'personal', name: 'Kişisel', type: 'personal' },
          { id: 'business', name: 'İşletme / Dükkân', type: 'business' }
        ],
        categories: [
          { id: 'exp-market', name: 'Market', type: 'expense', color: '#10B981', icon: 'cart', budget: 15000 },
          { id: 'inc-maas', name: 'Maaş', type: 'income', color: '#10B981', icon: 'cash', budget: 0 }
        ],
        wallets: [
          { id: 'w-bank', name: 'Ana Hesap', type: 'bank', bankId: 'garanti', balance: 85000, currency: 'TRY', profileId: 'personal' }
        ],
        transactions: withTxs ? [
          { id: 'tx-v52-inc', type: 'income', title: 'Maaş Yatırımı', amount: 85000, categoryId: 'inc-maas', date: `${ymPrefix}-01`, method: 'Banka / Nakit', profileId: 'personal' },
          { id: 'tx-v52-exp', type: 'expense', title: 'Migros Sepeti', amount: 1200, categoryId: 'exp-market', date: `${ymPrefix}-02`, method: 'Kredi Kartı', profileId: 'personal' }
        ] : [],
        isSampleData: false,
        _updatedAt: Date.now()
      });

      // B1) Desktop 1440x900 full statement flow
      const env = createFakeBrowser(sourceContent, {
        onLine: false,
        innerWidth: 1440,
        innerHeight: 900,
        initialLocalStorage: { butcepro_state_v4: makeSeedState(true) }
      });
      try {
        const doc = env.document;
        doc.querySelector('[data-view="transactions"]').click();

        // 1) #txTypeQuickTabs (3 segmented tabs all|expense|income + filtering + #filterType sync)
        const tabWrap = doc.getElementById('txTypeQuickTabs');
        assert.ok(tabWrap, `${label}: missing #txTypeQuickTabs`);
        const tabBtns = doc.querySelectorAll('#txTypeQuickTabs [data-tx-type-tab]');
        assert.equal(tabBtns.length, 3, `${label}: #txTypeQuickTabs must have 3 segmented tabs, got ${tabBtns.length}`);
        assert.equal(doc.getElementById('filterType').value, 'all', `${label}: default #filterType must be all`);
        assert.equal(doc.querySelectorAll('.bp-stmt-list .bp-tx-item').length, 2, `${label}: default all tab must render 2 .bp-tx-item rows`);

        doc.querySelector('#txTypeQuickTabs [data-tx-type-tab="expense"]').click();
        assert.equal(doc.getElementById('filterType').value, 'expense', `${label}: expense tab must sync #filterType to expense`);
        assert.equal(doc.querySelectorAll('.bp-stmt-list .bp-tx-item').length, 1, `${label}: expense tab must filter to 1 row`);
        assert.ok((doc.querySelector('.bp-stmt-list .bp-tx-item').textContent || '').includes('Migros Sepeti'), `${label}: expense filter row mismatch`);

        doc.querySelector('#txTypeQuickTabs [data-tx-type-tab="income"]').click();
        assert.equal(doc.getElementById('filterType').value, 'income', `${label}: income tab must sync #filterType to income`);
        assert.equal(doc.querySelectorAll('.bp-stmt-list .bp-tx-item').length, 1, `${label}: income tab must filter to 1 row`);
        assert.ok((doc.querySelector('.bp-stmt-list .bp-tx-item').textContent || '').includes('Maaş Yatırımı'), `${label}: income filter row mismatch`);

        doc.querySelector('#txTypeQuickTabs [data-tx-type-tab="all"]').click();
        assert.equal(doc.getElementById('filterType').value, 'all', `${label}: all tab must restore #filterType to all`);
        assert.equal(doc.querySelectorAll('.bp-stmt-list .bp-tx-item').length, 2, `${label}: all tab must restore 2 rows`);

        // 2) #inlineQuickTxForm starts .hidden while keeping #iqTitle & #iqAmount in DOM; toggle open/close
        const iqForm = doc.getElementById('inlineQuickTxForm');
        const iqToggle = doc.getElementById('txQuickAddToggleBtn');
        assert.ok(iqForm && iqToggle, `${label}: missing #inlineQuickTxForm or #txQuickAddToggleBtn`);
        assert.ok(iqForm.classList.contains('hidden'), `${label}: #inlineQuickTxForm must start .hidden`);
        assert.ok(doc.getElementById('iqTitle') && doc.getElementById('iqAmount'),
          `${label}: #iqTitle and #iqAmount must stay in DOM even while #inlineQuickTxForm is .hidden`);
        iqToggle.click();
        assert.ok(!doc.getElementById('inlineQuickTxForm').classList.contains('hidden'), `${label}: #txQuickAddToggleBtn must open #inlineQuickTxForm`);
        assert.equal(doc.getElementById('txQuickAddToggleBtn').getAttribute('aria-expanded'), 'true', `${label}: #txQuickAddToggleBtn must set aria-expanded=true`);
        const iqClose = doc.getElementById('txQuickAddCloseBtn');
        assert.ok(iqClose, `${label}: missing #txQuickAddCloseBtn`);
        iqClose.click();
        assert.ok(doc.getElementById('inlineQuickTxForm').classList.contains('hidden'), `${label}: #txQuickAddCloseBtn must close #inlineQuickTxForm`);

        // 3) #mobileTxFilterDrawer starts .hidden on desktop too (no md:flex) & #txFilterToggleBtn has no md:hidden
        const fltDrawer = doc.getElementById('mobileTxFilterDrawer');
        const fltBtn = doc.getElementById('txFilterToggleBtn');
        assert.ok(fltDrawer && fltBtn, `${label}: missing #mobileTxFilterDrawer or #txFilterToggleBtn`);
        assert.ok(fltDrawer.classList.contains('hidden'), `${label}: #mobileTxFilterDrawer must start .hidden on desktop`);
        assert.ok(!fltDrawer.classList.contains('md:flex'), `${label}: #mobileTxFilterDrawer must NOT carry md:flex`);
        assert.ok(!fltBtn.classList.contains('md:hidden'), `${label}: #txFilterToggleBtn must NOT carry md:hidden`);
        fltBtn.click();
        assert.ok(!doc.getElementById('mobileTxFilterDrawer').classList.contains('hidden'), `${label}: #txFilterToggleBtn must reveal #mobileTxFilterDrawer`);
        fltBtn.click();
        assert.ok(doc.getElementById('mobileTxFilterDrawer').classList.contains('hidden'), `${label}: second click on #txFilterToggleBtn must collapse #mobileTxFilterDrawer`);

        // 4) #openStmtImportBtn directly visible & outside collapsed drawers
        const stmtBtn = doc.getElementById('openStmtImportBtn');
        assert.ok(stmtBtn && !stmtBtn.classList.contains('hidden'), `${label}: #openStmtImportBtn must be directly visible`);
        assert.ok(!stmtBtn.closest('#mobileTxFilterDrawer') && !stmtBtn.closest('#inlineQuickTxForm'),
          `${label}: #openStmtImportBtn must stay outside collapsed drawers`);

        // 5) #txBulkModeToggleBtn toggles [data-bulk-chk] checkboxes (0 by default!)
        assert.equal(doc.querySelectorAll('[data-bulk-chk]').length, 0, `${label}: default statement list must render 0 [data-bulk-chk] checkboxes`);
        const bulkToggle = doc.getElementById('txBulkModeToggleBtn');
        assert.ok(bulkToggle, `${label}: missing #txBulkModeToggleBtn`);
        bulkToggle.click();
        assert.equal(doc.querySelectorAll('[data-bulk-chk]').length, 2, `${label}: clicking #txBulkModeToggleBtn must reveal 2 [data-bulk-chk] checkboxes`);
        doc.getElementById('txBulkModeToggleBtn').click();
        assert.equal(doc.querySelectorAll('[data-bulk-chk]').length, 0, `${label}: second click on #txBulkModeToggleBtn must hide checkboxes again`);

        // 6) Unified .bp-stmt-list / .bp-tx-item & click-to-edit [data-tx-amt-trigger] -> [data-tx-inline-amt] save
        assert.ok(doc.querySelector('.bp-stmt-list'), `${label}: missing .bp-stmt-list container`);
        const amtTrig = doc.querySelector('[data-tx-amt-trigger="tx-v52-exp"]');
        const amtInp = doc.querySelector('[data-tx-inline-amt="tx-v52-exp"]');
        assert.ok(amtTrig && amtInp, `${label}: missing [data-tx-amt-trigger] or [data-tx-inline-amt] for tx-v52-exp`);
        assert.ok(!amtTrig.classList.contains('hidden') && amtInp.classList.contains('hidden'),
          `${label}: [data-tx-amt-trigger] must start visible and [data-tx-inline-amt] must start .hidden`);
        amtTrig.click();
        assert.ok(amtTrig.classList.contains('hidden') && !amtInp.classList.contains('hidden'),
          `${label}: clicking [data-tx-amt-trigger] must reveal [data-tx-inline-amt]`);
        assert.equal(doc.activeElement, amtInp, `${label}: clicking [data-tx-amt-trigger] must focus [data-tx-inline-amt]`);
        amtInp.value = '1750,50';
        amtInp.dispatchEvent(new env.window.Event('change', { bubbles: true }));
        const savedAfterEdit = JSON.parse(env.localStorage.getItem('butcepro_state_v4') || '{}');
        const editedTx = (savedAfterEdit.transactions || []).find(t => t && t.id === 'tx-v52-exp');
        assert.ok(editedTx && Number(editedTx.amount) === 1750.5,
          `${label}: inline amount edit did not persist 1750.5 (got ${editedTx && editedTx.amount})`);

        // 7) #txSqlStatusStrip rendered and visible
        const sqlStrip = doc.getElementById('txSqlStatusStrip');
        assert.ok(sqlStrip && !sqlStrip.classList.contains('hidden'), `${label}: #txSqlStatusStrip must stay rendered and visible`);
      } finally {
        env.cleanup();
      }

      // B2) Mobile 390x844 + 0-transaction empty state: drawers hidden & #txSqlStatusStrip still rendered without .hidden
      const emptyEnv = createFakeBrowser(sourceContent, {
        onLine: false,
        innerWidth: 390,
        innerHeight: 844,
        initialLocalStorage: { butcepro_state_v4: makeSeedState(false) }
      });
      try {
        const doc = emptyEnv.document;
        doc.querySelector('[data-view="transactions"]').click();
        const mIqForm = doc.getElementById('inlineQuickTxForm');
        const mFltDrawer = doc.getElementById('mobileTxFilterDrawer');
        const mFltBtn = doc.getElementById('txFilterToggleBtn');
        const mSqlStrip = doc.getElementById('txSqlStatusStrip');
        assert.ok(mIqForm && mIqForm.classList.contains('hidden') && doc.getElementById('iqTitle') && doc.getElementById('iqAmount'),
          `${label} (390/empty): #inlineQuickTxForm must start .hidden with #iqTitle/#iqAmount in DOM`);
        assert.ok(mFltDrawer && mFltDrawer.classList.contains('hidden') && !mFltDrawer.classList.contains('md:flex'),
          `${label} (390/empty): #mobileTxFilterDrawer must start .hidden without md:flex`);
        assert.ok(mFltBtn && !mFltBtn.classList.contains('md:hidden'),
          `${label} (390/empty): #txFilterToggleBtn must not carry md:hidden`);
        assert.ok(mSqlStrip && !mSqlStrip.classList.contains('hidden'),
          `${label} (390/empty): #txSqlStatusStrip must remain rendered and NOT .hidden even with 0 transactions`);
      } finally {
        emptyEnv.cleanup();
      }
    }

    return `v5.2.0 Garanti x Papara Hesap Hareketleri (#txTypeQuickTabs 3 tabs, hidden #inlineQuickTxForm/#mobileTxFilterDrawer without md:flex/md:hidden, #txBulkModeToggleBtn, .bp-stmt-list/.bp-tx-item, click-to-edit [data-tx-amt-trigger]->[data-tx-inline-amt], 0-tx #txSqlStatusStrip, CSS, Fastlane 24.txt & Android code 27/${junitCount} JUnit) verified`;
  });

  // 46. Test #51 — v6.0.0 A-Z Modern Web Platform & Sade Tasarım
  await record('v6.0.0 A-Z Modern Web Platform & Sade Tasarım', async () => {
    // A) Static checks across HTML, site/, mobile CSS, desktop headers, dist/public-site/_headers, docs, SW, Android & Fastlane 25.txt
    const wwwHtml = fs.readFileSync(WWW_INDEX_PATH, 'utf8');
    const htmlVariants = [['kisisel_muhasebe.html', html], ['www/index.html', wwwHtml]];
    for (const [label, src] of htmlVariants) {
      assert.ok(src.includes('<meta name="color-scheme" content="light dark"'), `${label}: missing <meta name="color-scheme" content="light dark">`);
      assert.ok(!src.includes('data-theme="dark"'), `${label}: must not hardcode data-theme="dark"`);
      assert.ok(!src.includes('decodeURIComponent(escape(atob'), `${label}: legacy decodeURIComponent(escape(atob(...)) must be removed`);
      assert.ok(!src.includes('color-mix(in oklch'), `${label}: must contain 0 color-mix(in oklch (Chromium 565837690)`);
      assert.ok(src.includes('color-mix(in oklab'), `${label}: missing color-mix(in oklab`);
      for (const m of [
        'isComposing',
        'keyCode === 229',
        '.toSorted(',
        '.toReversed(',
        '.replaceChildren(',
        'structuredClone(',
        'forced-colors: active',
        'accent-color',
        ':user-invalid',
        'bp-skip-link',
        'bp-disclosure',
        'details-content',
        'VardenkA11yFormSync',
        'yieldToMain',
        'aria-label="Bildirimler"',
        '<search',
        "APP_VERSION = '8.0.0'"
      ]) {
        assert.ok(src.includes(m), `${label}: missing v6.0.0 modern web platform marker: ${m}`);
      }
    }

    for (const siteFile of ['index.html', 'download.html', 'support.html', 'terms.html']) {
      const sTxt = fs.readFileSync(path.join(ROOT_DIR, 'site', siteFile), 'utf8');
      assert.ok(sTxt.includes('<meta name="color-scheme" content="light dark"'), `site/${siteFile}: missing <meta name="color-scheme" content="light dark">`);
      assert.ok(!sTxt.includes('data-theme="dark"') && !/\bdata-theme=/.test(sTxt), `site/${siteFile}: must not contain fixed data-theme attribute`);
      assert.equal(findDisallowedEmojis(sTxt).length, 0, `site/${siteFile}: must contain 0 Unicode emojis`);
    }

    const mobCss = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'mobile-safe-area.css'), 'utf8');
    assert.ok(!mobCss.includes('color-mix(in oklch'), 'web-mobile/mobile-safe-area.css must have 0 color-mix(in oklch');
    for (const m of ['color-mix(in oklab', 'forced-colors: active', '#cardsSubTabs', '.bp-disclosure', '.bp-skip-link', '.bp-h-scroll-fade']) {
      assert.ok(mobCss.includes(m), `web-mobile/mobile-safe-area.css missing v6.0.0 marker: ${m}`);
    }

    const electronMainSrc = fs.readFileSync(path.join(ROOT_DIR, 'desktop', 'electron-main.cjs'), 'utf8');
    for (const hdr of ['Cross-Origin-Opener-Policy', 'Cross-Origin-Resource-Policy', 'Permissions-Policy']) {
      assert.ok(electronMainSrc.includes(hdr), `desktop/electron-main.cjs missing security header: ${hdr}`);
    }

    const siteHeadersPath = path.join(ROOT_DIR, 'dist', 'public-site', '_headers');
    assert.ok(fs.existsSync(siteHeadersPath), 'Missing dist/public-site/_headers (run npm run build:site)');
    const siteHeadersTxt = fs.readFileSync(siteHeadersPath, 'utf8');
    for (const hdr of ['Cross-Origin-Opener-Policy', 'Cross-Origin-Resource-Policy', 'Permissions-Policy', 'Strict-Transport-Security', "form-action 'self'"]) {
      assert.ok(siteHeadersTxt.includes(hdr), `dist/public-site/_headers missing security header/directive: ${hdr}`);
    }

    for (const docName of ['AGENTS.md', 'CLAUDE.md']) {
      const dTxt = fs.readFileSync(path.join(ROOT_DIR, docName), 'utf8');
      assert.ok(dTxt.includes('Tarayıcı Destek Politikası') && dTxt.includes('Baseline Widely Available') && dTxt.includes('8.0.0'),
        `${docName} missing Tarayıcı Destek Politikası / Baseline Widely Available / 8.0.0`);
    }

    const swSrc = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'sw.js'), 'utf8');
    assert.ok(swSrc.includes('butcepro-shell-v8.0.0'), 'web-mobile/sw.js must use butcepro-shell-v8.0.0');
    const changelogDoc = fs.readFileSync(path.join(ROOT_DIR, 'CHANGELOG.md'), 'utf8');
    assert.ok(changelogDoc.includes('## [6.0.0]'), 'CHANGELOG.md missing ## [6.0.0]');

    const appGradle = fs.readFileSync(path.join(ROOT_DIR, 'android', 'app', 'build.gradle'), 'utf8');
    assert.match(appGradle, /versionCode\s+27\b/, 'android/app/build.gradle must set versionCode 27');
    assert.match(appGradle, /versionName\s+["']8\.0\.0["']/, 'android/app/build.gradle must set versionName "8.0.0"');
    const pluginKt = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'main', 'java', 'com', 'butcepro', 'app', 'ButceProNativePlugin.kt'), 'utf8');
    assert.ok(pluginKt.includes('27L') && pluginKt.includes('"8.0.0"'), 'ButceProNativePlugin.kt must set 27L and "8.0.0"');
    const junitKt = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'test', 'java', 'com', 'butcepro', 'app', 'VardenkUnitTests.kt'), 'utf8');
    const junitCount = (junitKt.match(/@Test\b/g) || []).length;
    assert.ok(junitCount >= 22 && junitKt.includes('pluginFallbackMetadata_matchesV800AndVersionCode27'),
      `VardenkUnitTests.kt must contain >= 22 @Test cases and pluginFallbackMetadata_matchesV800AndVersionCode27 (found ${junitCount})`);

    for (const rel of ['tr-TR/changelogs/25.txt', 'en-US/changelogs/25.txt']) {
      const fPath = path.join(ROOT_DIR, 'fastlane', 'metadata', 'android', rel);
      assert.ok(fs.existsSync(fPath), `Missing v6.0.0 Fastlane changelog: ${rel}`);
      const txt = fs.readFileSync(fPath, 'utf8').trim();
      assert.ok(txt.length > 0 && txt.length < 500, `Fastlane ${rel} length ${txt.length} must be in (0, 500)`);
      assert.ok(!txt.includes('**'), `Fastlane ${rel} must not contain markdown **`);
      assert.equal(findDisallowedEmojis(txt).length, 0, `Fastlane ${rel} must contain 0 Unicode emojis`);
    }

    // B) Live VM flows on BOTH kisisel_muhasebe.html & www/index.html across 1440x900 AND 390x844
    for (const [label, sourceContent] of htmlVariants) {
      for (const [vpLabel, vw, vh] of [['1440', 1440, 900], ['390', 390, 844]]) {
        const env = createFakeBrowser(sourceContent, {
          onLine: false,
          innerWidth: vw,
          innerHeight: vh,
          initialLocalStorage: {
            butcepro_state_v4: JSON.stringify({
              settings: { userName: 'V60 Test', currency: '₺', focusMode: false, monthlyIncomeTarget: 90000, palette: 'obsidian' },
              activeProfileId: 'personal',
              profiles: [
                { id: 'personal', name: 'Kişisel', type: 'personal' },
                { id: 'business', name: 'İşletme / Dükkân', type: 'business' }
              ],
              categories: [
                { id: 'exp-market', name: 'Market', type: 'expense', color: '#10B981', icon: 'cart', budget: 15000 },
                { id: 'inc-maas', name: 'Maaş', type: 'income', color: '#10B981', icon: 'cash', budget: 0 }
              ],
              wallets: [
                { id: 'w-bank', name: 'Ana Hesap', type: 'bank', bankId: 'garanti', balance: 85000, currency: 'TRY', profileId: 'personal' }
              ],
              cards: [
                { id: 'cc-v60', name: 'Garanti Bonus', bankId: 'garanti', limit: 60000, cutoffDay: 15, dueDay: 25, profileId: 'personal' }
              ],
              installments: [],
              transactions: [],
              isSampleData: false,
              _updatedAt: Date.now()
            })
          }
        });
        try {
          const doc = env.document;
          const tag = `${label} (${vpLabel})`;

          // 1) Skip link & <meta name="color-scheme"> live theme sync
          const skipLink = doc.querySelector('a.bp-skip-link');
          assert.ok(skipLink && skipLink.getAttribute('href') === '#viewContainer', `${tag}: missing .bp-skip-link -> #viewContainer`);
          const csMeta = doc.querySelector('meta[name="color-scheme"]');
          assert.ok(csMeta, `${tag}: missing meta[name="color-scheme"]`);

          // 2) Cards & Installments: #cardsSubTabs switch, #addCardForm <-> #addInstallmentForm mutual exclusion, <details class="bp-disclosure"> & dynamic document.title
          doc.querySelector('[data-view="installments"]').click();
          const instTitle = String(doc.title || '');
          assert.ok(instTitle.endsWith('| Vardenk'), `${tag}: document.title must end with '| Vardenk' on installments (got "${instTitle}")`);

          const cardsTabs = doc.querySelectorAll('#cardsSubTabs [data-cards-tab]');
          assert.equal(cardsTabs.length, 2, `${tag}: #cardsSubTabs must have 2 tabs (cards & installments), got ${cardsTabs.length}`);
          const panelCards = doc.querySelector('[data-cards-panel="cards"]');
          const panelInst = doc.querySelector('[data-cards-panel="installments"]');
          assert.ok(panelCards && panelInst && !panelCards.classList.contains('hidden') && panelInst.classList.contains('hidden'),
            `${tag}: #cardsSubTabs must default to cards panel visible and installments panel hidden`);
          doc.querySelector('#cardsSubTabs [data-cards-tab="installments"]').click();
          assert.ok(doc.querySelector('[data-cards-panel="cards"]').classList.contains('hidden') && !doc.querySelector('[data-cards-panel="installments"]').classList.contains('hidden'),
            `${tag}: switching #cardsSubTabs to installments failed`);
          doc.querySelector('#cardsSubTabs [data-cards-tab="cards"]').click();
          assert.ok(!doc.querySelector('[data-cards-panel="cards"]').classList.contains('hidden') && doc.querySelector('[data-cards-panel="installments"]').classList.contains('hidden'),
            `${tag}: switching #cardsSubTabs back to cards failed`);

          // Mutual exclusion between #addCardForm and #addInstallmentForm preserved
          doc.getElementById('toggleAddCardBtn').click();
          assert.ok(!doc.getElementById('addCardForm').classList.contains('hidden') && doc.getElementById('addInstallmentForm').classList.contains('hidden'),
            `${tag}: #toggleAddCardBtn did not open #addCardForm exclusively`);
          doc.getElementById('toggleAddInstDrawerBtn').click();
          assert.ok(!doc.getElementById('addInstallmentForm').classList.contains('hidden') && doc.getElementById('addCardForm').classList.contains('hidden'),
            `${tag}: #toggleAddInstDrawerBtn must open #addInstallmentForm and close #addCardForm`);
          doc.getElementById('toggleAddCardBtn').click();
          assert.ok(!doc.getElementById('addCardForm').classList.contains('hidden') && doc.getElementById('addInstallmentForm').classList.contains('hidden'),
            `${tag}: #toggleAddCardBtn must re-open #addCardForm and close #addInstallmentForm`);

          assert.ok(doc.querySelectorAll('details.bp-disclosure').length >= 1,
            `${tag}: Cards & Installments must contain at least one <details class="bp-disclosure">`);

          // 3) Categories: <details class="bp-disclosure"> & dynamic document.title change
          doc.querySelector('[data-view="categories"]').click();
          const catTitle = String(doc.title || '');
          assert.ok(catTitle.endsWith('| Vardenk') && catTitle !== instTitle,
            `${tag}: document.title must update on categories view (inst="${instTitle}", cat="${catTitle}")`);
          assert.ok(doc.querySelectorAll('details.bp-disclosure').length >= 1,
            `${tag}: Categories must contain <details class="bp-disclosure"> (#incomeCatsDisclosure)`);

          // 4) Transactions: <search> landmark & dynamic document.title
          doc.querySelector('[data-view="transactions"]').click();
          const txTitle = String(doc.title || '');
          assert.ok(txTitle.endsWith('| Vardenk') && txTitle !== catTitle,
            `${tag}: document.title must update on transactions view (got "${txTitle}")`);
          assert.ok(doc.querySelector('search') && doc.querySelector('search #filterSearch'),
            `${tag}: Transactions view must wrap #filterSearch in a <search> landmark`);

          // 5) Settings: <details class="bp-disclosure"> & theme switch updates <meta name="color-scheme">
          doc.querySelector('[data-view="settings"]').click();
          const setTitle = String(doc.title || '');
          assert.ok(setTitle.endsWith('| Vardenk') && setTitle !== txTitle,
            `${tag}: document.title must update on settings view (got "${setTitle}")`);
          assert.ok(doc.querySelectorAll('details.bp-disclosure').length >= 1,
            `${tag}: Settings must contain <details class="bp-disclosure">`);

          const ivoryBtn = doc.querySelector('#paletteSwitcher [data-set-palette="ivory"]');
          const obsBtn = doc.querySelector('#paletteSwitcher [data-set-palette="obsidian"]');
          if (ivoryBtn && obsBtn) {
            ivoryBtn.click();
            assert.equal(doc.querySelector('meta[name="color-scheme"]').getAttribute('content'), 'light',
              `${tag}: switching to ivory must set meta[name="color-scheme"] to light`);
            obsBtn.click();
            assert.equal(doc.querySelector('meta[name="color-scheme"]').getAttribute('content'), 'dark',
              `${tag}: switching to obsidian must set meta[name="color-scheme"] to dark`);
          }
        } finally {
          env.cleanup();
        }
      }
    }

    return `v6.0.0 A-Z Modern Web Platform (color-scheme light/dark + 0 data-theme, 0 oklch/29+ oklab, 0 legacy decodeURIComponent/atob, IME Enter, toSorted/toReversed/replaceChildren/structuredClone, forced-colors, :user-invalid, VardenkA11yFormSync, yieldToMain, <search>, .bp-skip-link, COOP/CORP/Permissions-Policy/HSTS, #cardsSubTabs, <details class="bp-disclosure">, dynamic | Vardenk title, Fastlane 25.txt & Android code 27/${junitCount} JUnit) verified`;
  });

  // 47. Test #52 — v7.0.0 Tek Bakışta Sade Finans
  await record('v7.0.0 Tek Bakışta Sade Finans', async () => {
    // A) Static metadata, CSS, SW, Desktop, PC Server, Native Runtime, Android (code 26 / 27L / 22+ JUnit) & Fastlane 26.txt
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
    assert.equal(pkg.version, '8.0.0', `package.json version must be 8.0.0, got ${pkg.version}`);
    const pubCfg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'public-config.json'), 'utf8'));
    assert.equal(pubCfg.version, '8.0.0', `public-config.json version must be 8.0.0, got ${pubCfg.version}`);
    const preloadSrc = fs.readFileSync(path.join(ROOT_DIR, 'desktop', 'preload.cjs'), 'utf8');
    assert.match(preloadSrc, /version:\s*['"]8\.0\.0['"]/, 'desktop/preload.cjs must set version 8.0.0');
    const pcSrvSrc = fs.readFileSync(path.join(ROOT_DIR, 'scripts', 'pc-server.mjs'), 'utf8');
    assert.ok(pcSrvSrc.includes("APP_VERSION = '8.0.0'"), "scripts/pc-server.mjs must set APP_VERSION = '8.0.0'");
    const swSrc = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'sw.js'), 'utf8');
    assert.ok(swSrc.includes('butcepro-shell-v8.0.0'), 'web-mobile/sw.js must use butcepro-shell-v8.0.0');
    const natRtSrc = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'native-runtime.js'), 'utf8');
    assert.ok(natRtSrc.includes('8.0.0') && natRtSrc.includes('#0A0B10'), 'web-mobile/native-runtime.js must include v8.0.0 and indigo #0A0B10 status bar color');
    const mobCss = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'mobile-safe-area.css'), 'utf8');
    assert.ok(!mobCss.includes('color-mix(in oklch'), 'web-mobile/mobile-safe-area.css must contain 0 color-mix(in oklch');
    for (const m of ['#v7CardCarousel', '#v7CardCarouselDots', '#v7BudgetRingsRail', '#v7MiniMarketsRow', '#v7SpendPaceCard', '#v7MonthSummaryCard', '#v7PendingNotifBar', '#txFastCategoryList', '#profileToolsDrawer', '#v7GoalSheetModal']) {
      assert.ok(mobCss.includes(m), `web-mobile/mobile-safe-area.css missing v7.0.0 marker: ${m}`);
    }
    const changelogDoc = fs.readFileSync(path.join(ROOT_DIR, 'CHANGELOG.md'), 'utf8');
    assert.ok(changelogDoc.includes('## [7.0.0]'), 'CHANGELOG.md missing ## [7.0.0]');

    const appGradle = fs.readFileSync(path.join(ROOT_DIR, 'android', 'app', 'build.gradle'), 'utf8');
    assert.match(appGradle, /versionCode\s+27\b/, 'android/app/build.gradle must set versionCode 27');
    assert.match(appGradle, /versionName\s+["']8\.0\.0["']/, 'android/app/build.gradle must set versionName "8.0.0"');
    const pluginKt = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'main', 'java', 'com', 'butcepro', 'app', 'ButceProNativePlugin.kt'), 'utf8');
    assert.ok(pluginKt.includes('27L') && pluginKt.includes('"8.0.0"'), 'ButceProNativePlugin.kt must set 27L and "8.0.0"');
    const junitKt = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'test', 'java', 'com', 'butcepro', 'app', 'VardenkUnitTests.kt'), 'utf8');
    const junitCount = (junitKt.match(/@Test\b/g) || []).length;
    assert.ok(junitCount >= 22 && junitKt.includes('pluginFallbackMetadata_matchesV800AndVersionCode27'),
      `VardenkUnitTests.kt must contain >= 22 @Test cases and pluginFallbackMetadata_matchesV800AndVersionCode27 (found ${junitCount})`);

    for (const rel of ['tr-TR/changelogs/26.txt', 'en-US/changelogs/26.txt']) {
      const fPath = path.join(ROOT_DIR, 'fastlane', 'metadata', 'android', rel);
      assert.ok(fs.existsSync(fPath), `Missing v7.0.0 Fastlane changelog: ${rel}`);
      const txt = fs.readFileSync(fPath, 'utf8').trim();
      assert.ok(txt.length > 0 && txt.length < 500, `Fastlane ${rel} length ${txt.length} must be in (0, 500)`);
      assert.ok(!txt.includes('**'), `Fastlane ${rel} must not contain markdown **`);
      assert.equal(findDisallowedEmojis(txt).length, 0, `Fastlane ${rel} must contain 0 Unicode emojis`);
    }

    // B) Live VM verification on BOTH kisisel_muhasebe.html & www/index.html across BOTH 1440x900 & 390x844
    const now = new Date();
    const ymPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const wwwHtml = fs.readFileSync(WWW_INDEX_PATH, 'utf8');
    const htmlVariants = [['kisisel_muhasebe.html', html], ['www/index.html', wwwHtml]];

    for (const [label, sourceContent] of htmlVariants) {
      assert.ok(sourceContent.includes("APP_VERSION = '8.0.0'"), `${label}: missing APP_VERSION = '8.0.0'`);
      assert.ok(!sourceContent.includes('color-mix(in oklch'), `${label}: must contain 0 color-mix(in oklch`);
      assert.ok(sourceContent.includes('[data-palette="indigo"]') && sourceContent.includes('#0A0B10'),
        `${label}: missing [data-palette="indigo"] (#0A0B10) theme tokens`);

      for (const [vpLabel, vw, vh] of [['1440', 1440, 900], ['390', 390, 844]]) {
        const tag = `${label} (${vpLabel})`;
        const env = createFakeBrowser(sourceContent, {
          onLine: false,
          innerWidth: vw,
          innerHeight: vh,
          initialLocalStorage: {
            butcepro_live_rates_v1: JSON.stringify({ updatedAt: Date.now(), rates: { USD: 41.2, EUR: 44.8, GBP: 52.1, GRAM: 3650 } }),
            butcepro_state_v4: JSON.stringify({
              settings: { userName: 'V7 Test', currency: '₺', focusMode: false, monthlyIncomeTarget: 95000, palette: 'obsidian', annualInflationPct: 38 },
              activeProfileId: 'personal',
              profiles: [
                { id: 'personal', name: 'Kişisel', type: 'personal' },
                { id: 'business', name: 'İşletme / Dükkân', type: 'business' }
              ],
              categories: [
                { id: 'exp-market', name: 'Market', type: 'expense', color: '#10B981', icon: 'cart', budget: 15000 },
                { id: 'exp-yemek', name: 'Yemek', type: 'expense', color: '#F59E0B', icon: 'coffee', budget: 8000 },
                { id: 'inc-maas', name: 'Maaş', type: 'income', color: '#10B981', icon: 'cash', budget: 0 }
              ],
              wallets: [
                { id: 'w-bank', name: 'Ana Hesap', type: 'bank', bankId: 'garanti', balance: 85000, currency: 'TRY', profileId: 'personal' }
              ],
              cards: [
                { id: 'cc-v7-1', name: 'Garanti Bonus', bankId: 'garanti', limit: 60000, cutoffDay: 15, dueDay: 25, profileId: 'personal' },
                { id: 'cc-v7-2', name: 'İşCep Maximum', bankId: 'isbank', limit: 45000, cutoffDay: 10, dueDay: 20, profileId: 'personal' }
              ],
              installments: [
                { id: 'inst-v7-1', title: 'Kulaklık', cardId: 'cc-v7-1', totalAmount: 6000, totalCount: 6, paidCount: 2, startMonth: ymPrefix, dueDay: 25, categoryId: 'exp-market', profileId: 'personal' }
              ],
              investments: [
                { id: 'inv-v7-1', name: 'Gram Altın', type: 'gold', symbol: 'GRAM', qty: 10, buyPrice: 3200, currentPrice: 3650, profileId: 'personal' }
              ],
              savingsGoals: [
                { id: 'sg-v7-1', name: 'Acil Fon', target: 100000, current: 40000, targetMonth: 12, targetYear: 2027, icon: 'shield', color: '#10B981', includeInNetWorth: true, profileId: 'personal' }
              ],
              transactions: [
                { id: 'tx-v7-inc', type: 'income', title: 'Maaş', amount: 95000, categoryId: 'inc-maas', date: `${ymPrefix}-01`, method: 'Banka / Nakit', profileId: 'personal' },
                { id: 'tx-v7-exp', type: 'expense', title: 'Migros', amount: 4200, categoryId: 'exp-market', date: `${ymPrefix}-02`, method: 'Kredi Kartı', cardId: 'cc-v7-1', profileId: 'personal' }
              ],
              isSampleData: false,
              _updatedAt: Date.now()
            })
          }
        });

        try {
          const doc = env.document;

          // 1) 7th theme "Gece İndigo" (indigo)
          const indigoSwatch = doc.querySelector('#paletteSwitcher [data-set-palette="indigo"]');
          assert.ok(indigoSwatch, `${tag}: missing [data-set-palette="indigo"] in #paletteSwitcher`);
          indigoSwatch.click();
          assert.equal(doc.documentElement.getAttribute('data-palette'), 'indigo', `${tag}: clicking indigo did not set data-palette="indigo"`);
          assert.ok(doc.documentElement.classList.contains('dark'), `${tag}: indigo must set dark class`);
          assert.equal(doc.querySelector('meta[name="color-scheme"]')?.getAttribute('content'), 'dark', `${tag}: indigo must set color-scheme=dark`);
          assert.equal(doc.querySelector('meta[name="theme-color"]')?.getAttribute('content'), '#0A0B10', `${tag}: indigo must set theme-color=#0A0B10`);

          // 2) 4+1 #mobileBottomNav, 3-item #desktopTopbar, #profileToolsDrawer & #sidebarToolsDisclosure (12 nav views)
          const mnavSlots = doc.querySelectorAll('#mobileBottomNav [data-mnav]');
          assert.equal(mnavSlots.length, 4, `${tag}: #mobileBottomNav must have 4 [data-mnav] tabs + center +, got ${mnavSlots.length}`);
          assert.ok(doc.getElementById('mobileBottomAddBtn'), `${tag}: missing #mobileBottomAddBtn`);
          assert.ok((doc.querySelector('#mobileBottomNav [data-mnav="investments"]')?.textContent || '').includes('Birikim'),
            `${tag}: #mobileBottomNav investments slot must be labeled Birikim`);
          assert.ok(doc.getElementById('desktopTopbar') && doc.getElementById('desktopProfileMenuBtn') && doc.getElementById('mobileProfileMenuBtn'),
            `${tag}: missing #desktopTopbar or profile avatar buttons`);
          assert.ok(doc.getElementById('sidebarToolsDisclosure') && doc.querySelectorAll('#mainNav [data-view]').length === 12,
            `${tag}: #sidebarToolsDisclosure missing or #mainNav [data-view] count != 12`);

          const profDrawer = doc.getElementById('profileToolsDrawer');
          assert.ok(profDrawer && profDrawer.classList.contains('hidden'), `${tag}: #profileToolsDrawer must start .hidden`);
          const profBtn = doc.getElementById(vw >= 1024 ? 'desktopProfileMenuBtn' : 'mobileProfileMenuBtn');
          profBtn.click();
          assert.ok(!profDrawer.classList.contains('hidden'), `${tag}: profile avatar button did not open #profileToolsDrawer`);
          assert.ok(profDrawer.querySelector('#paletteSwitcher') && profDrawer.querySelector('#focusModeToggleBtn'),
            `${tag}: #profileToolsDrawer missing #paletteSwitcher or #focusModeToggleBtn`);
          const escEv = new env.window.Event('keydown');
          escEv.key = 'Escape';
          doc.dispatchEvent(escEv);
          assert.ok(profDrawer.classList.contains('hidden'), `${tag}: Escape did not close #profileToolsDrawer`);

          // 3) Calm Özet (Dashboard): spend pace SVG, income remain strip, budget card, rings rail, 4-col summary table & closed #dashMoreToolsDisclosure
          const paceCard = doc.getElementById('v7SpendPaceCard');
          assert.ok(paceCard && paceCard.querySelector('svg') && paceCard.querySelectorAll('polyline, path').length >= 2,
            `${tag}: #v7SpendPaceCard missing dual-curve SVG`);
          assert.ok(doc.getElementById('v7IncomeRemainStrip') && doc.getElementById('v7MonthlyBudgetCard') && doc.getElementById('v7BudgetRingsRail'),
            `${tag}: missing v7 dashboard cards (#v7IncomeRemainStrip / #v7MonthlyBudgetCard / #v7BudgetRingsRail)`);
          const monthSumCard = doc.getElementById('v7MonthSummaryCard');
          assert.ok(monthSumCard && monthSumCard.querySelectorAll('th').length >= 4,
            `${tag}: #v7MonthSummaryCard missing 4-column comparison table`);
          const moreTools = doc.getElementById('dashMoreToolsDisclosure');
          assert.ok(moreTools && !moreTools.open, `${tag}: #dashMoreToolsDisclosure must start closed`);
          moreTools.open = true;
          assert.ok(moreTools.open && doc.getElementById('dashAccountsRail') && doc.getElementById('dashBalanceModeToggle'),
            `${tag}: #dashMoreToolsDisclosure failed to reveal legacy tools`);
          moreTools.open = false;

          // 4) #v7PendingNotifBar via VardenkPendingNotif.enqueue -> [Ekle] adds tx & dismisses bar
          assert.ok(env.window.VardenkPendingNotif && typeof env.window.VardenkPendingNotif.enqueue === 'function',
            `${tag}: missing window.VardenkPendingNotif.enqueue`);
          const pnItem = env.window.VardenkPendingNotif.enqueue({ title: 'V7 Kahve', amount: 185, type: 'expense', source: 'TestBank' });
          assert.ok(pnItem && pnItem.id, `${tag}: VardenkPendingNotif.enqueue did not return queued item`);
          const pnBar = doc.getElementById('v7PendingNotifBar');
          assert.ok(pnBar && (pnBar.textContent || '').includes('V7 Kahve'), `${tag}: #v7PendingNotifBar did not render queued notification`);
          const pnConfirmBtn = pnBar.querySelector(`[data-pn-confirm="${pnItem.id}"]`);
          assert.ok(pnConfirmBtn, `${tag}: missing [data-pn-confirm] button inside #v7PendingNotifBar`);
          pnConfirmBtn.click();
          const stAfterPn = JSON.parse(env.localStorage.getItem('butcepro_state_v4') || '{}');
          assert.ok((stAfterPn.transactions || []).some(t => t && t.title === 'V7 Kahve' && Number(t.amount) === 185),
            `${tag}: clicking [Ekle] on #v7PendingNotifBar did not persist V7 Kahve (185)`);
          assert.ok(!doc.getElementById('v7PendingNotifBar'), `${tag}: #v7PendingNotifBar must close after confirming last pending notification`);

          // 5) 2-tap #txModal (#txFastSheet + auto-title from selected category + #txDetailedToggleBtn -> 3-step wizard)
          doc.getElementById('mobileBottomAddBtn').click();
          const txModal = doc.getElementById('txModal');
          const txFastSheet = doc.getElementById('txFastSheet');
          const txFastCatBtns = doc.querySelectorAll('#txFastCategoryList [data-fast-cat]');
          assert.ok(txModal && !txModal.classList.contains('hidden') && txFastSheet && !txFastSheet.classList.contains('hidden'),
            `${tag}: #txModal must open in #txFastSheet mode`);
          assert.ok(txFastCatBtns.length >= 2, `${tag}: #txFastCategoryList must render category rows`);
          const chosenCatBtn = txFastCatBtns[0];
          const chosenCatId = chosenCatBtn.getAttribute('data-fast-cat');
          chosenCatBtn.click();
          doc.getElementById('txTitle').value = '';
          doc.getElementById('txAmount').value = '240';
          doc.getElementById('txAmount').dispatchEvent(new env.window.Event('input'));
          doc.getElementById('txForm').dispatchEvent(new env.window.Event('submit', { bubbles: true, cancelable: true }));
          const stAfterFast = JSON.parse(env.localStorage.getItem('butcepro_state_v4') || '{}');
          const fastTx = (stAfterFast.transactions || []).find(t => t && Number(t.amount) === 240 && t.categoryId === chosenCatId);
          assert.ok(fastTx && String(fastTx.title || '').trim().length > 0,
            `${tag}: 2-tap fast #txModal submit with empty title did not auto-fill category name & persist`);

          // Re-open -> #txDetailedToggleBtn -> 3-step #txWizardStepper
          doc.getElementById('mobileBottomAddBtn').click();
          doc.getElementById('txDetailedToggleBtn').click();
          assert.ok(doc.getElementById('txFastSheet').classList.contains('hidden') && !doc.querySelector('[data-tx-step="1"]').classList.contains('hidden'),
            `${tag}: #txDetailedToggleBtn did not switch #txModal to 3-step #txWizardStepper`);
          env.window.closeAccessibleModal(txModal);

          // 6) Kartlar: #v7CardCarousel + #v7CardCarouselDots + #v7SelectedCardPanel + #cardsSubTabs
          doc.querySelector('[data-view="installments"]').click();
          const carousel = doc.getElementById('v7CardCarousel');
          const carouselDots = doc.getElementById('v7CardCarouselDots');
          const selPanel = doc.getElementById('v7SelectedCardPanel');
          assert.ok(carousel && carouselDots && selPanel, `${tag}: missing #v7CardCarousel / #v7CardCarouselDots / #v7SelectedCardPanel`);
          assert.ok(carousel.querySelectorAll('.bp-bank-card-pro').length >= 2, `${tag}: #v7CardCarousel must render >= 2 cards`);
          assert.ok((selPanel.textContent || '').includes('Garanti Bonus'), `${tag}: #v7SelectedCardPanel missing active card details`);
          doc.querySelector('#cardsSubTabs [data-cards-tab="installments"]').click();
          assert.ok(!doc.querySelector('[data-cards-panel="installments"]').classList.contains('hidden'), `${tag}: #cardsSubTabs installments switch failed`);
          doc.querySelector('#cardsSubTabs [data-cards-tab="cards"]').click();

          // 7) Birikim: 4 panels, Varlıklarım (#v7MiniMarketsRow + #v7SavingsUnifiedCard), Hedefler (#v7NetWorthCard, #v7InflationDisclosure, #v7GoalsSection milestones) & #v7GoalSheetModal Ekle/Çek + net-worth save
          doc.querySelector('[data-view="investments"]').click();
          assert.equal(doc.querySelectorAll('[data-inv-panel]').length, 4, `${tag}: Birikim must keep 4 [data-inv-panel] panels in DOM`);
          const miniRow = doc.getElementById('v7MiniMarketsRow');
          assert.ok(miniRow && miniRow.querySelectorAll('svg').length >= 4 && (miniRow.textContent || '').includes('Çeyrek Altın') && doc.getElementById('v7SavingsUnifiedCard'),
            `${tag}: Birikim Varlıklarım missing #v7MiniMarketsRow (4 sparklines incl. Çeyrek Altın) or #v7SavingsUnifiedCard`);
          doc.querySelector('#investmentsSubTabs [data-inv-tab="goals"]').click();
          const goalsSec = doc.getElementById('v7GoalsSection');
          assert.ok(doc.getElementById('v7NetWorthCard') && doc.getElementById('v7InflationDisclosure') && goalsSec,
            `${tag}: Birikim Hedefler missing #v7NetWorthCard / #v7InflationDisclosure / #v7GoalsSection`);
          const goalsTxt = goalsSec.textContent || '';
          for (const ms of ['%25', '%50', '%75', '%100']) {
            assert.ok(goalsTxt.includes(ms), `${tag}: #v7GoalsSection missing milestone ${ms}`);
          }

          doc.getElementById('v7OpenAddGoalBtn').click();
          const goalModal = doc.getElementById('v7GoalSheetModal');
          assert.ok(goalModal && !goalModal.classList.contains('hidden') && goalModal.getAttribute('role') === 'dialog' && goalModal.getAttribute('aria-modal') === 'true',
            `${tag}: #v7GoalSheetModal did not open as accessible dialog`);
          doc.getElementById('v7GoalName').value = 'Tatil Fonu';
          doc.getElementById('v7GoalTarget').value = '50000';
          doc.getElementById('v7GoalDeltaAmount').value = '12000';
          doc.getElementById('v7GoalDepositBtn').click();
          doc.getElementById('v7GoalDeltaAmount').value = '2000';
          doc.getElementById('v7GoalWithdrawBtn').click();
          doc.getElementById('v7GoalIncludeNw').checked = true;
          doc.getElementById('v7GoalForm').dispatchEvent(new env.window.Event('submit', { bubbles: true, cancelable: true }));
          const stAfterGoal = JSON.parse(env.localStorage.getItem('butcepro_state_v4') || '{}');
          const savedGoal = (stAfterGoal.savingsGoals || []).find(g => g && g.name === 'Tatil Fonu');
          assert.ok(savedGoal && Number(savedGoal.target) === 50000 && Number(savedGoal.current) === 10000 && savedGoal.includeInNetWorth === true,
            `${tag}: #v7GoalSheetModal deposit/withdraw/includeInNetWorth save mismatch: ${JSON.stringify(savedGoal)}`);
        } finally {
          env.cleanup();
        }
      }
    }

    return `v7.0.0 Tek Bakışta Sade Finans (7th theme indigo/#0A0B10, 4+1 #mobileBottomNav, #profileToolsDrawer, #sidebarToolsDisclosure, #v7SpendPaceCard/#v7MonthSummaryCard, #v7PendingNotifBar, 2-tap #txFastSheet + 3-step wizard, #v7CardCarousel/#v7SelectedCardPanel, Birikim/Hedefler/#v7GoalSheetModal, Fastlane 26.txt & Android code 27/${junitCount} JUnit) verified`;
  });

  // 48. Test #53 — v8.0.0 Herkes İçin 2026 & Modern Çekirdek
  await record('v8.0.0 Herkes İçin 2026 & Modern Çekirdek', async () => {
    // A) Direct ESM import & unit verification of all 4 core modules in src/core/
    const intlMod = await import(pathToFileURL(path.join(ROOT_DIR, 'src', 'core', 'vardenk-intl.mjs')).href);
    const storeMod = await import(pathToFileURL(path.join(ROOT_DIR, 'src', 'core', 'vardenk-store.mjs')).href);
    const xlsxMod = await import(pathToFileURL(path.join(ROOT_DIR, 'src', 'core', 'vardenk-xlsx.mjs')).href);
    const personasMod = await import(pathToFileURL(path.join(ROOT_DIR, 'src', 'core', 'vardenk-personas.mjs')).href);

    // A1) VardenkIntl
    assert.equal(intlMod.formatRelativeDays(0), 'bugün', 'VardenkIntl.formatRelativeDays(0) must return bugün');
    assert.equal(intlMod.formatRelativeDays(1), 'yarın', 'VardenkIntl.formatRelativeDays(1) must return yarın');
    assert.equal(intlMod.formatRelativeDays(-1), 'dün', 'VardenkIntl.formatRelativeDays(-1) must return dün');
    assert.ok(intlMod.formatRelativeDays(3).includes('3') && intlMod.formatRelativeDays(3).includes('gün'), 'VardenkIntl.formatRelativeDays(3) must format 3 gün sonra');
    assert.ok(intlMod.formatCurrency(12345.5, { currency: '₺', decimals: 2 }).includes('12.345,50'), 'VardenkIntl.formatCurrency TR grouping check failed');
    assert.ok(intlMod.formatMonthLabel('2026-12').includes('Aralık'), 'VardenkIntl.formatMonthLabel failed');

    // A2) VardenkStore (signal, computed, effect, batch, createViewScope + dispose)
    const countSig = storeMod.signal(2);
    const doubled = storeMod.computed(() => countSig.get() * 2);
    assert.equal(doubled.get(), 4);
    let effRuns = 0;
    let lastDoubled = 0;
    const stopEff = storeMod.effect(() => { effRuns++; lastDoubled = doubled.get(); });
    assert.equal(lastDoubled, 4);
    storeMod.batch(() => { countSig.set(5); countSig.set(7); });
    assert.equal(doubled.get(), 14);
    assert.equal(lastDoubled, 14);
    stopEff();
    const runsAfterStop = effRuns;
    countSig.set(9);
    assert.equal(effRuns, runsAfterStop, 'VardenkStore effect disposer did not unsubscribe');

    const scope = storeMod.createViewScope();
    let mockClicks = 0;
    const mockListeners = new Map();
    const mockTarget = {
      addEventListener(t, fn) { mockListeners.set(t, fn); },
      removeEventListener(t, fn) { if (mockListeners.get(t) === fn) mockListeners.delete(t); },
      fire(t) { const fn = mockListeners.get(t); if (fn) fn(); }
    };
    scope.on(mockTarget, 'click', () => { mockClicks++; });
    mockTarget.fire('click');
    assert.equal(mockClicks, 1);
    scope.dispose();
    assert.equal(scope.signal.aborted, true, 'VardenkStore.createViewScope().dispose() must abort signal');
    mockTarget.fire('click');
    assert.equal(mockClicks, 1, 'VardenkStore.createViewScope().dispose() must remove listener');

    // A3) VardenkXlsx (8-sheet genuine ECMA-376 OOXML .xlsx PKZIP)
    assert.equal(xlsxMod.crc32(new TextEncoder().encode('123456789')), 0xcbf43926, 'VardenkXlsx.crc32 standard test vector failed');
    const eightSheets = Array.from({ length: 8 }, (_, idx) => ({
      name: `Sayfa ${idx + 1} Özet`,
      headers: ['Kalem', 'Tutar', 'Açıklama'],
      rows: [
        ['Gelir Kalemi', 12500.5 + idx, 'Türkçe ğüşöçıİĞÜŞÖÇ'],
        ['Gider Kalemi', 3200.25, 'Örnek satır']
      ],
      footer: ['Toplam', 9300.25 + idx, '']
    }));
    const xlsxBytes = xlsxMod.buildWorkbookBytes(eightSheets, { title: 'Vardenk v8.0.0 QA' });
    assert.ok(xlsxBytes instanceof Uint8Array && xlsxBytes.length > 2000, 'VardenkXlsx.buildWorkbookBytes produced empty output');
    assert.equal(xlsxMod.verifyXlsxMagic(xlsxBytes), true, 'VardenkXlsx.verifyXlsxMagic must return true for PK\\x03\\x04');
    const xlsxAscii = Buffer.from(xlsxBytes).toString('latin1');
    for (const part of ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/sharedStrings.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet8.xml']) {
      assert.ok(xlsxAscii.includes(part), `Generated .xlsx missing required OOXML part: ${part}`);
    }

    // A4) VardenkPersonas (6 personas + createRelativeDates + proportional starter data)
    assert.deepEqual(personasMod.PERSONA_IDS, ['personal', 'business', 'family', 'retiree', 'student', 'teen']);
    const relDates = personasMod.createRelativeDates(new Date(2026, 2, 31)); // 2026-03-31 -> clamps Feb to 28
    assert.equal(relDates.ym, '2026-03');
    assert.equal(relDates.prevYm, '2026-02');
    assert.equal(relDates.dayInMonth('2026-02', 31), '2026-02-28', 'createRelativeDates.dayInMonth must clamp Feb 31 -> Feb 28');
    const teenStarter = personasMod.buildPersonaStarterData('teen', { monthlyIncome: 2000, cashStart: 400 });
    const teenBudgetSum = (teenStarter.categories || []).filter(c => c.type === 'expense').reduce((a, c) => a + Number(c.budget || 0), 0);
    assert.ok(teenBudgetSum > 0 && teenBudgetSum <= 2500, `Teen 2000 TL starter budgets must scale proportionally (<=2500), got ${teenBudgetSum}`);
    const stuPresets = personasMod.getAffordPresetsForPersona('student', 'personal');
    assert.ok(!stuPresets.some(p => p.id === 'stok' || p.id === 'makine'), 'Student afford presets must not leak business stok/makine');
    const bizPresets = personasMod.getAffordPresetsForPersona('business', 'business');
    assert.ok(bizPresets.some(p => p.id === 'stok') && bizPresets.some(p => p.id === 'makine'), 'Business afford presets must include stok and makine');

    // B) Static v8.0.0 metadata, CSS @layer, 48px touch targets, 0 oklch, 0 emoji, Android (code 27 / 27L) & Fastlane 27.txt
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
    assert.equal(pkg.version, '8.0.0');
    assert.ok(pkg.scripts && pkg.scripts['build:core'], 'package.json missing build:core script');
    const twCss = fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'app-tailwind.css'), 'utf8');
    assert.ok(twCss.includes('@layer tailwind'), 'vendor/app-tailwind.css must wrap utilities in @layer tailwind');
    const mobCss = fs.readFileSync(path.join(WEB_MOBILE_DIR, 'mobile-safe-area.css'), 'utf8');
    assert.ok(mobCss.includes('@layer overrides'), 'web-mobile/mobile-safe-area.css must use @layer overrides');
    assert.ok(mobCss.includes('48px') && mobCss.includes('pointer: coarse'), 'web-mobile/mobile-safe-area.css missing 48px coarse touch target rule');
    assert.ok(mobCss.includes('data-font-scale="large"') && mobCss.includes('data-font-scale="xlarge"'), 'web-mobile/mobile-safe-area.css missing fontScale rules');
    assert.ok(!mobCss.includes('color-mix(in oklch'), 'web-mobile/mobile-safe-area.css must have 0 color-mix(in oklch');
    assert.equal(findDisallowedEmojis(mobCss).length, 0, 'web-mobile/mobile-safe-area.css must have 0 emojis');

    const changelogDoc = fs.readFileSync(path.join(ROOT_DIR, 'CHANGELOG.md'), 'utf8');
    assert.ok(changelogDoc.includes('## [8.0.0]'), 'CHANGELOG.md missing ## [8.0.0]');
    const appGradle = fs.readFileSync(path.join(ROOT_DIR, 'android', 'app', 'build.gradle'), 'utf8');
    assert.match(appGradle, /versionCode\s+27\b/);
    assert.match(appGradle, /versionName\s+["']8\.0\.0["']/);
    const pluginKt = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'main', 'java', 'com', 'butcepro', 'app', 'ButceProNativePlugin.kt'), 'utf8');
    assert.ok(pluginKt.includes('27L') && pluginKt.includes('"8.0.0"'));
    const junitKt = fs.readFileSync(path.join(ANDROID_SRC_DIR, 'test', 'java', 'com', 'butcepro', 'app', 'VardenkUnitTests.kt'), 'utf8');
    const junitCount = (junitKt.match(/@Test\b/g) || []).length;
    assert.ok(junitCount >= 22 && junitKt.includes('pluginFallbackMetadata_matchesV800AndVersionCode27'),
      `VardenkUnitTests.kt missing pluginFallbackMetadata_matchesV800AndVersionCode27 or <22 @Test (${junitCount})`);
    for (const rel of ['tr-TR/changelogs/27.txt', 'en-US/changelogs/27.txt']) {
      const fPath = path.join(ROOT_DIR, 'fastlane', 'metadata', 'android', rel);
      assert.ok(fs.existsSync(fPath), `Missing v8.0.0 Fastlane changelog: ${rel}`);
      const txt = fs.readFileSync(fPath, 'utf8').trim();
      assert.ok(txt.length > 0 && txt.length <= 500, `Fastlane ${rel} length ${txt.length} out of range`);
      assert.ok(!txt.includes('**'), `Fastlane ${rel} must not contain markdown **`);
      assert.equal(findDisallowedEmojis(txt).length, 0, `Fastlane ${rel} must contain 0 Unicode emojis`);
    }

    // C) Live HTML & www/index.html checks: @layer, zero hardcoded 2026-11 in createDefaultState(), and all 6 persona VM flows
    const wwwHtml = fs.readFileSync(WWW_INDEX_PATH, 'utf8');
    const htmlVariants = [['kisisel_muhasebe.html', html], ['www/index.html', wwwHtml]];
    const liveRatesSeed = JSON.stringify({ updatedAt: Date.now(), rates: { USD: 41.2, EUR: 44.8, GBP: 52.1, GRAM: 3650, CEYREK: 5968 } });

    for (const coreFile of ['vardenk-intl.mjs', 'vardenk-store.mjs', 'vardenk-xlsx.mjs', 'vardenk-personas.mjs']) {
      const coreSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'core', coreFile), 'utf8');
      assert.equal(findDisallowedEmojis(coreSrc).length, 0, `src/core/${coreFile} must have 0 Unicode emojis`);
    }

    for (const [label, sourceContent] of htmlVariants) {
      assert.ok(sourceContent.includes('@layer reset, tokens, base, components, tailwind, overrides;'),
        `${label}: missing CSS @layer order declaration`);
      assert.ok(!sourceContent.includes('color-mix(in oklch'), `${label}: must have 0 color-mix(in oklch`);
      const strippedLegacyMap = sourceContent.replace(/const LEGACY_EMOJI_TO_ICON\s*=\s*\{[\s\S]*?\};/, 'const LEGACY_EMOJI_TO_ICON = {};');
      assert.equal(findDisallowedEmojis(strippedLegacyMap).length, 0, `${label}: must have 0 Unicode emojis outside LEGACY_EMOJI_TO_ICON`);

      // Verify createDefaultState() contains ZERO hardcoded 2026-11 / 2026-10 / 2026-09 literals
      const cdsIdx = sourceContent.indexOf('function createDefaultState(');
      assert.ok(cdsIdx > 0, `${label}: missing createDefaultState()`);
      const cdsNextFn = sourceContent.indexOf('\n      function ', cdsIdx + 40);
      const cdsBody = sourceContent.slice(cdsIdx, cdsNextFn > cdsIdx ? cdsNextFn : cdsIdx + 8000);
      assert.ok(!/2026-(?:09|10|11)/.test(cdsBody), `${label}: createDefaultState() still contains hardcoded 2026-09/10/11 dates`);

      // Helper to run clean onboarding for any persona inside isolated VM
      const runCleanPersonaOnboarding = (personaId, opts = {}) => {
        const env = createFakeBrowser(sourceContent, {
          onLine: false,
          innerWidth: opts.vw || 390,
          innerHeight: opts.vh || 844,
          initialLocalStorage: { butcepro_live_rates_v1: liveRatesSeed }
        });
        const doc = env.document;
        // Fresh default state must NOT auto-open blocking #onboardingModal, must show inline #v8PersonaHeroStrip
        if (opts.checkFreshSample) {
          assert.ok(doc.getElementById('onboardingModal').classList.contains('hidden'), `${label}: #onboardingModal must NOT auto-open on fresh load`);
          const heroBtns = doc.querySelectorAll('#v8PersonaHeroStrip [data-v8-quick-persona]');
          assert.equal(heroBtns.length, 6, `${label}: #v8PersonaHeroStrip must show 6 quick persona buttons`);
        }
        doc.getElementById('openOnboardingWizardBtn').click();
        const obPersonaBtn = doc.querySelector(`#onboardingModal [data-ob-persona="${personaId}"]`);
        assert.ok(obPersonaBtn, `${label}: missing [data-ob-persona="${personaId}"]`);
        obPersonaBtn.click();
        if (opts.userName) doc.getElementById('obUserName').value = opts.userName;
        doc.getElementById('obNextStepBtn').click();
        if (opts.walletName) doc.getElementById('obWalletName').value = opts.walletName;
        if (opts.walletBalance !== undefined) doc.getElementById('obWalletBalance').value = String(opts.walletBalance);
        if (opts.monthlyIncome !== undefined) doc.getElementById('obMonthlyIncome').value = String(opts.monthlyIncome);
        if (opts.salaryDay !== undefined && doc.getElementById('obSalaryDay')) doc.getElementById('obSalaryDay').value = String(opts.salaryDay);
        if (opts.includeStarterBills !== undefined && doc.getElementById('obStarterBillsChk')) doc.getElementById('obStarterBillsChk').checked = Boolean(opts.includeStarterBills);
        doc.getElementById('obNextStepBtn').click();
        doc.getElementById('obFinishCleanBtn').click();
        return env;
      };

      // 1) BUSINESS persona: dual-wallet split (w-biz-cash & w-biz-bank), separate Nakit vs POS wallet posting, #v8ShopActionBar + #v8ShopVeresiyeCard, business afford presets
      {
        const env = runCleanPersonaOnboarding('business', { checkFreshSample: true, walletName: 'Dükkân Kasası (Nakit)', walletBalance: 12000, monthlyIncome: 80000, vw: 1440, vh: 900 });
        try {
          const st = JSON.parse(env.localStorage.getItem('butcepro_state_v4') || '{}');
          assert.equal(st.activeProfileId, 'business', `${label} [business]: activeProfileId must be business`);
          const cashWal0 = (st.wallets || []).find(w => w.id === 'w-biz-cash');
          const posWal0 = (st.wallets || []).find(w => w.id === 'w-biz-bank');
          assert.ok(cashWal0 && cashWal0.profileId === 'business', `${label} [business]: missing w-biz-cash wallet with profileId='business'`);
          assert.ok(posWal0 && posWal0.profileId === 'business', `${label} [business]: missing w-biz-bank (POS) wallet with profileId='business'`);
          assert.equal(st.transactions?.[0]?.profileId, 'business', `${label} [business]: opening income must be tagged profileId='business'`);
          assert.ok(env.document.getElementById('v8ShopActionBar') && env.document.getElementById('v8ShopVeresiyeCard'),
            `${label} [business]: Dashboard must render #v8ShopActionBar and #v8ShopVeresiyeCard`);
          assert.ok(env.window.VardenkIntl && env.window.VardenkStore && env.window.VardenkXlsx && env.window.VardenkPersonas && env.window.VardenkAppSignals,
            `${label} [business]: missing injected global core modules or VardenkAppSignals`);

          // Nakit sale posts to w-biz-cash; POS sale posts to w-biz-bank without inflating cash wallet
          const cashBefore = Number(cashWal0.balance);
          const posBefore = Number(posWal0.balance);
          env.document.getElementById('v8ShopCashSaleBtn').click();
          assert.equal(env.document.getElementById('txFastWalletSelect')?.value, 'w-biz-cash', `${label} [business]: #v8ShopCashSaleBtn must preselect w-biz-cash`);
          env.document.getElementById('txAmount').value = '500';
          env.document.getElementById('txTitle').value = 'Nakit Tezgah Satışı';
          env.document.getElementById('txForm').dispatchEvent(new env.window.Event('submit', { bubbles: true, cancelable: true }));

          env.document.getElementById('v8ShopPosSaleBtn').click();
          assert.equal(env.document.getElementById('txFastWalletSelect')?.value, 'w-biz-bank', `${label} [business]: #v8ShopPosSaleBtn must preselect w-biz-bank`);
          env.document.getElementById('txAmount').value = '800';
          env.document.getElementById('txTitle').value = 'POS Kart Satışı';
          env.document.getElementById('txForm').dispatchEvent(new env.window.Event('submit', { bubbles: true, cancelable: true }));

          const stSales = JSON.parse(env.localStorage.getItem('butcepro_state_v4') || '{}');
          const cashAfter = Number((stSales.wallets || []).find(w => w.id === 'w-biz-cash')?.balance);
          const posAfter = Number((stSales.wallets || []).find(w => w.id === 'w-biz-bank')?.balance);
          assert.equal(cashAfter, cashBefore + 500, `${label} [business]: Nakit sale must update w-biz-cash only (${cashBefore} + 500 != ${cashAfter})`);
          assert.equal(posAfter, posBefore + 800, `${label} [business]: POS sale must update w-biz-bank only (${posBefore} + 800 != ${posAfter})`);

          env.window.openAffordModal();
          assert.ok(env.document.querySelector('#affordPresetStrip [data-afford-preset="stok"]'),
            `${label} [business]: #affordPresetStrip must include Mal / Stok in business mode`);
          env.window.closeAccessibleModal(env.document.getElementById('affordModal'));
        } finally { env.cleanup(); }
      }

      // 2) TEEN persona: adult goals & sample cards cleared, proportional budgets <= 2500 TL for 2000 TL allowance, +20/+50 fast chips, #txFastSplitStrip hidden, #v8DashAddBillBtn -> #addBillForm drawer, Birikim opens Hedefler
      {
        const env = runCleanPersonaOnboarding('teen', { walletBalance: 350, monthlyIncome: 2000, vw: 390, vh: 844 });
        try {
          const st = JSON.parse(env.localStorage.getItem('butcepro_state_v4') || '{}');
          assert.equal((st.cards || []).length, 0, `${label} [teen]: #obFinishCleanBtn must clear sample credit cards`);
          assert.ok(!(st.savingsGoals || []).some(g => Number(g.target) >= 100000),
            `${label} [teen]: old adult 150.000 TL goals must be cleared on clean teen setup`);
          const budgetTotal = (st.categories || []).filter(c => c.type === 'expense').reduce((a, c) => a + Number(c.budget || 0), 0);
          assert.ok(budgetTotal > 0 && budgetTotal <= 2500, `${label} [teen]: expense budgets must scale to 2000 TL allowance (<=2500), got ${budgetTotal}`);

          // #v8DashAddBillBtn opens calendar view and triggers #toggleAddBillDrawerBtn -> #addBillForm visible
          const addBillDashBtn = env.document.getElementById('v8DashAddBillBtn');
          assert.ok(addBillDashBtn, `${label} [teen]: empty #v8UpcomingBillsCard must render #v8DashAddBillBtn`);
          addBillDashBtn.click();
          await new Promise(r => setTimeout(r, 80));
          const billDrawer = env.document.getElementById('addBillForm');
          assert.ok(billDrawer && !billDrawer.classList.contains('hidden'),
            `${label} [teen]: #v8DashAddBillBtn must navigate to calendar and open #addBillForm via #toggleAddBillDrawerBtn`);

          env.document.getElementById('mobileBottomAddBtn').click();
          const chipTxt = env.document.getElementById('txFastQuickChips')?.textContent || '';
          assert.ok(chipTxt.includes('+20') && chipTxt.includes('+50'), `${label} [teen]: #txFastQuickChips must include +20 and +50, got "${chipTxt}"`);
          assert.ok(env.document.getElementById('txFastSplitStrip')?.classList.contains('hidden'),
            `${label} [teen]: #txFastSplitStrip must stay hidden when showSplitHelper is false`);
          env.window.closeAccessibleModal(env.document.getElementById('txModal'));
          env.document.querySelector('[data-view="investments"]').click();
          assert.ok(!env.document.querySelector('[data-inv-panel="goals"]').classList.contains('hidden'),
            `${label} [teen]: Birikim must default to Hedefler (goals) tab for teen`);
        } finally { env.cleanup(); }
      }

      // 3) RETIREE persona: explicit salaryDay=1 preserved (not overwritten to 17), diffDays===0 full next-month cycle, formatDayOrdinalTr, TR thousands '18.000' -> 18000, fontScale='large', computeSafeSpendSummary zero double-count & income=0 fallback, #txFastSplitStrip hidden
      {
        const env = runCleanPersonaOnboarding('retiree', { walletBalance: '2.500', monthlyIncome: '18.000', salaryDay: 1, includeStarterBills: true, vw: 390, vh: 844 });
        try {
          const st = JSON.parse(env.localStorage.getItem('butcepro_state_v4') || '{}');
          assert.equal(st.settings?.fontScale, 'large', `${label} [retiree]: fontScale must default to large`);
          assert.equal(Number(st.settings?.salaryDay), 1, `${label} [retiree]: explicit salaryDay=1 must NOT be overwritten to 17, got ${st.settings?.salaryDay}`);
          assert.equal(Number(st.wallets?.[0]?.balance), 2500, `${label} [retiree]: TR thousands '2.500' wallet balance must parse to 2500, got ${st.wallets?.[0]?.balance}`);
          assert.equal(Number(st.transactions?.[0]?.amount), 18000, `${label} [retiree]: TR thousands '18.000' monthly income must parse to 18000, got ${st.transactions?.[0]?.amount}`);
          assert.equal(env.document.documentElement.getAttribute('data-font-scale'), 'large', `${label} [retiree]: html[data-font-scale] must be large`);
          assert.ok(env.document.getElementById('v8SafeSpendHero') && env.document.getElementById('v8UpcomingBillsCard'),
            `${label} [retiree]: Dashboard must render #v8SafeSpendHero and #v8UpcomingBillsCard`);

          // formatDayOrdinalTr Turkish suffixes
          assert.equal(typeof env.window.formatDayOrdinalTr, 'function', `${label} [retiree]: missing window.formatDayOrdinalTr`);
          for (const [d, exp] of [[1, "1'i"], [2, "2'si"], [6, "6'sı"], [10, "10'u"], [20, "20'si"], [22, "22'si"], [30, "30'u"]]) {
            assert.equal(env.window.formatDayOrdinalTr(d), exp, `${label} [retiree]: formatDayOrdinalTr(${d}) expected "${exp}", got "${env.window.formatDayOrdinalTr(d)}"`);
          }

          assert.equal(typeof env.window.computeSafeSpendSummary, 'function', `${label} [retiree]: missing window.computeSafeSpendSummary`);
          const safeNoDouble = env.window.computeSafeSpendSummary(
            st,
            null,
            { income: 30000, totalExpense: 12000, unpaidBills: 3000, unpaidInstallments: 4000 },
            { remainingDays: 10 }
          );
          assert.equal(safeNoDouble.safeLeftAmt, 15000, `${label} [retiree]: computeSafeSpendSummary must not double-subtract unpaidInstallments (expected 15000, got ${safeNoDouble.safeLeftAmt})`);

          // diffDays === 0 (payday today) -> 'Maaş günün bugün!' and full next-month cycle (28..31 days, not 1)
          const todayDayNum = new Date().getDate();
          const safePaydayToday = env.window.computeSafeSpendSummary(
            { ...st, settings: { ...st.settings, persona: 'retiree', salaryDay: todayDayNum } },
            null,
            { income: 30000, totalExpense: 0, unpaidBills: 0, unpaidInstallments: 0 },
            { remainingDays: 1 }
          );
          assert.equal(safePaydayToday.nextSalInfo?.diffDays, 0, `${label} [retiree]: payday today must report diffDays === 0`);
          assert.equal(safePaydayToday.nextSalInfo?.relText, 'Maaş günün bugün!', `${label} [retiree]: payday today relText mismatch`);
          assert.ok(safePaydayToday.calcCycleDays >= 28 && safePaydayToday.calcCycleDays <= 31,
            `${label} [retiree]: payday today must divide across next month cycle (28..31), got ${safePaydayToday.calcCycleDays}`);

          const safeWalletFallback = env.window.computeSafeSpendSummary(
            { ...st, settings: { ...st.settings, persona: 'personal' } },
            null,
            { income: 0, totalExpense: 0, unpaidBills: 500, unpaidInstallments: 0 },
            { remainingDays: 10 }
          );
          assert.equal(safeWalletFallback.usedWalletFallback, true, `${label} [retiree]: computeSafeSpendSummary must activate wallet fallback when income === 0`);
          assert.equal(safeWalletFallback.safeLeftAmt, 2000, `${label} [retiree]: income===0 fallback safeLeftAmt mismatch (${safeWalletFallback.safeLeftAmt})`);
          assert.equal(safeWalletFallback.safeDailyAmt, 200, `${label} [retiree]: income===0 fallback safeDailyAmt must not collapse to 0 (${safeWalletFallback.safeDailyAmt})`);

          env.document.getElementById('mobileBottomAddBtn').click();
          assert.ok(env.document.getElementById('txFastSplitStrip')?.classList.contains('hidden'),
            `${label} [retiree]: #txFastSplitStrip must stay hidden when showSplitHelper is false`);
          env.window.closeAccessibleModal(env.document.getElementById('txModal'));

          env.document.querySelector('#v8FontScaleBar [data-font-scale-btn="xlarge"]').click();
          assert.equal(env.document.documentElement.getAttribute('data-font-scale'), 'xlarge', `${label} [retiree]: xlarge fontScale toggle failed`);
          env.document.querySelector('#v8FontScaleBar [data-font-scale-btn="normal"]').click();
          assert.equal(env.document.documentElement.getAttribute('data-font-scale'), 'normal', `${label} [retiree]: normal fontScale toggle failed`);
        } finally { env.cleanup(); }
      }

      // 4) STUDENT persona: clean cards=[], starter bills (Yurt / Ev Kirası & Telefon & İnternet), inline Ortak Böl (/2, /3, /4) + #txFastSplitDebtCb deducts full upfront rawTxAmtVal from wallet & creates friend receivable; no Mal / Stok in #affordPresetStrip
      {
        const env = runCleanPersonaOnboarding('student', { walletBalance: 4000, monthlyIncome: 12000, vw: 390, vh: 844 });
        try {
          const stInit = JSON.parse(env.localStorage.getItem('butcepro_state_v4') || '{}');
          assert.equal((stInit.cards || []).length, 0, `${label} [student]: #obFinishCleanBtn must clear sample credit cards`);
          const billNames = (stInit.recurringBills || []).map(b => String(b && b.title || b && b.name || ''));
          assert.ok(billNames.some(n => n.includes('Yurt') || n.includes('Kira')) && billNames.some(n => n.includes('Telefon') || n.includes('İnternet')),
            `${label} [student]: missing starter bills (Yurt / Ev Kirası, Telefon & İnternet), got ${JSON.stringify(billNames)}`);
          const stuWalBalBefore = Number(stInit.wallets?.[0]?.balance || 0);

          env.window.openAffordModal();
          assert.ok(!env.document.querySelector('#affordPresetStrip [data-afford-preset="stok"]'),
            `${label} [student]: #affordPresetStrip must NOT show Mal / Stok in student mode`);
          env.window.closeAccessibleModal(env.document.getElementById('affordModal'));

          env.document.getElementById('mobileBottomAddBtn').click();
          for (const d of ['2', '3', '4']) {
            assert.ok(env.document.querySelector(`#txFastSplitStrip [data-fast-split="${d}"]`), `${label} [student]: missing /${d} split chip`);
          }
          env.document.querySelector('#txFastSplitStrip [data-fast-split="4"]').click();
          const splitCb = env.document.getElementById('txFastSplitDebtCb');
          assert.ok(splitCb, `${label} [student]: missing #txFastSplitDebtCb`);
          splitCb.checked = true;
          splitCb.dispatchEvent(new env.window.Event('change'));
          env.document.getElementById('txAmount').value = '600';
          env.document.getElementById('txAmount').dispatchEvent(new env.window.Event('input'));
          env.document.getElementById('txTitle').value = 'Akşam Yemeği';
          env.document.getElementById('txForm').dispatchEvent(new env.window.Event('submit', { bubbles: true, cancelable: true }));
          const st = JSON.parse(env.localStorage.getItem('butcepro_state_v4') || '{}');
          const splitTx = (st.transactions || []).find(t => t && t.title === 'Akşam Yemeği');
          assert.ok(splitTx && Number(splitTx.amount) === 150, `${label} [student]: /4 split on 600 must save personal share 150, got ${splitTx?.amount}`);
          const friendDebt = (st.personalDebts || []).find(d => d && d.direction === 'receivable' && Number(d.amount) === 450);
          assert.ok(friendDebt, `${label} [student]: #txFastSplitDebtCb must record 450 TL friend receivable in personalDebts`);
          const stuWalBalAfter = Number(st.wallets?.[0]?.balance || 0);
          assert.equal(stuWalBalAfter, stuWalBalBefore - 600,
            `${label} [student]: #txFastSplitDebtCb must deduct full upfront rawTxAmtVal (600) from selected wallet (${stuWalBalBefore} - 600 != ${stuWalBalAfter})`);
        } finally { env.cleanup(); }
      }

      // 5) FAMILY persona: Birikim opens Varlıklarım (portfolio) directly, #v7MiniMarketsRow includes Çeyrek Altın (4 cards), #invAvg & #invCur are NOT required & offline Çeyrek Altın saves with auto unit price
      {
        const env = runCleanPersonaOnboarding('family', { walletBalance: 30000, monthlyIncome: 85000, vw: 1440, vh: 900 });
        try {
          env.document.querySelector('[data-view="investments"]').click();
          assert.ok(!env.document.querySelector('[data-inv-panel="portfolio"]').classList.contains('hidden'),
            `${label} [family]: Birikim must open Varlıklarım (portfolio) directly for family mode`);
          const miniRow = env.document.getElementById('v7MiniMarketsRow');
          assert.ok(miniRow && (miniRow.textContent || '').includes('Çeyrek Altın') && miniRow.querySelectorAll('svg').length >= 4,
            `${label} [family]: #v7MiniMarketsRow must include Çeyrek Altın (4 cards)`);
          const invAvgEl = env.document.getElementById('invAvg');
          const invCurEl = env.document.getElementById('invCur');
          assert.ok(invAvgEl && !invAvgEl.hasAttribute('required'), `${label} [family]: #invAvg must NOT have required attribute`);
          assert.ok(invCurEl && !invCurEl.hasAttribute('required'), `${label} [family]: #invCur must NOT have required attribute`);
          env.document.getElementById('invType').value = 'Altın';
          env.document.getElementById('invName').value = 'Çeyrek Altın';
          env.document.getElementById('invQty').value = '2';
          invAvgEl.value = '';
          invCurEl.value = '';
          env.document.getElementById('addInvForm').dispatchEvent(new env.window.Event('submit', { bubbles: true, cancelable: true }));
          const st = JSON.parse(env.localStorage.getItem('butcepro_state_v4') || '{}');
          const savedInv = (st.investments || []).find(i => i && i.name === 'Çeyrek Altın');
          assert.ok(savedInv && Number(savedInv.qty) === 2 && Number(savedInv.avgCost) > 0 && Number(savedInv.currentPrice) > 0,
            `${label} [family]: saving Çeyrek Altın with empty #invAvg and #invCur must auto-fill live/offline unit price: ${JSON.stringify(savedInv)}`);
        } finally { env.cleanup(); }
      }

      // 6) PERSONAL persona: #v8ProfileBadgeBtn & #v8DrawerPersonaGrid & personal #dashVeresiyeCard heading ("Ortak Hesap & Borç/Alacak")
      {
        const env = runCleanPersonaOnboarding('personal', { walletBalance: 20000, monthlyIncome: 65000, vw: 1440, vh: 900 });
        try {
          assert.ok(env.document.getElementById('v8ProfileBadgeBtn') && env.document.getElementById('v8MobileProfileBadgeBtn'),
            `${label} [personal]: missing topbar #v8ProfileBadgeBtn / #v8MobileProfileBadgeBtn`);
          assert.equal(env.document.querySelectorAll('#v8DrawerPersonaGrid [data-drawer-persona]').length, 6,
            `${label} [personal]: #v8DrawerPersonaGrid must render 6 persona switch buttons`);
          const moreTools = env.document.getElementById('dashMoreToolsDisclosure');
          if (moreTools) moreTools.open = true;
          const verTxt = env.document.getElementById('dashVeresiyeCard')?.textContent || '';
          assert.ok(verTxt.includes('Ortak Hesap'), `${label} [personal]: #dashVeresiyeCard must show Ortak Hesap & Borç/Alacak in personal mode`);
        } finally { env.cleanup(); }
      }
    }

    return `v8.0.0 Herkes İçin 2026 & Modern Çekirdek (5 ESM core modules, 8-sheet OOXML .xlsx PK\\x03\\x04, VardenkStore/VardenkIntl, 0 hardcoded 2026-11 dates, 6 persona flows, CSS @layer, 48px touch targets, WCAG AAA fontScale, Fastlane 27.txt & Android code 27/${junitCount} JUnit) verified`;
  });

  // 54. Test #54 - 16 Aralik 2026 Sadelik guncellemesi (Sade Mod Ayrintilari + Akilli Zam Uyarisi)
  await record('Sadelik guncellemesi - Sade Mod Ayrintilari & Akilli Zam Uyarisi (VardenkInsights)', async () => {
    const insightsPath = path.join(ROOT_DIR, 'src', 'core', 'vardenk-insights.mjs');
    assert.ok(fs.existsSync(insightsPath), 'Missing src/core/vardenk-insights.mjs');
    const insightsSrc = fs.readFileSync(insightsPath, 'utf8');
    assert.equal(findDisallowedEmojis(insightsSrc).length, 0, 'vardenk-insights.mjs must contain 0 Unicode emojis');
    assert.ok(!/^\s*import\s+/m.test(insightsSrc), 'vardenk-insights.mjs must be standalone (zero imports)');
    assert.ok(!/^\s*export\s+default\b/m.test(insightsSrc), 'vardenk-insights.mjs must use named exports only');
    assert.ok(!/<\/script>/i.test(insightsSrc), 'vardenk-insights.mjs must not contain a raw closing script tag');
    const insights = await import(pathToFileURL(insightsPath).href);
    assert.equal(typeof insights.groupRecurringExpenses, 'function', 'Missing groupRecurringExpenses export');
    assert.equal(typeof insights.analyzeSubscriptionChanges, 'function', 'Missing analyzeSubscriptionChanges export');

    // A) Pure module: recurring candidates + price rise detection
    const mkTx = (id, type, title, amount, date, extra = {}) => ({ id, type, title, amount, date, ...extra });
    const resolveM = t => {
      const s = String(t.title || '').toLocaleLowerCase('tr-TR');
      if (s.includes('netflix')) return { id: 'netflix', name: 'Netflix' };
      if (s.includes('aidat')) return { id: 'aidat', name: 'Site Aidati' };
      return null;
    };
    const recurringSeed = [
      mkTx('r1', 'expense', 'Netflix', 100, '2026-09-05'),
      mkTx('r2', 'expense', 'Netflix', 100, '2026-10-05'),
      mkTx('r3', 'expense', 'Netflix', 150, '2026-11-05'),
      mkTx('r4', 'expense', 'Site Aidati 2026', 400, '2026-09-10'),
      mkTx('r5', 'expense', 'Site Aidati 2027', 400, '2026-10-10'),
      mkTx('r6', 'expense', 'Kahve', 80, '2026-10-01'),
      mkTx('r7', 'expense', 'Netflix', 0, '2026-11-06'),
      mkTx('r8', 'income', 'Netflix', 999, '2026-11-07'),
      { id: 'r9', type: 'expense', title: 'Netflix', amount: 70, date: 'bozuk-tarih' }
    ];
    const rec = insights.groupRecurringExpenses({ transactions: recurringSeed, resolveMerchant: resolveM });
    assert.equal(rec.length, 2, `groupRecurringExpenses must return 2 candidates, got ${rec.length}`);
    assert.equal(rec[0].key, 'm:netflix');
    assert.equal(rec[0].title, 'Netflix');
    assert.equal(rec[0].monthCount, 3);
    assert.equal(rec[0].avgAmount, 116.67);
    assert.equal(rec[0].firstAmount, 100);
    assert.equal(rec[0].latestAmount, 150);
    assert.equal(rec[0].recommendedAmount, 150);
    assert.equal(rec[0].changePct, 50);
    assert.equal(rec[0].priceRose, true);
    assert.equal(rec[0].yearly, 1800);
    assert.equal(rec[0].dueDay, 5);
    assert.equal(rec[1].key, 'm:aidat');
    assert.equal(rec[1].priceRose, false);
    assert.equal(rec[1].changePct, 0);
    assert.equal(rec[1].recommendedAmount, 400);
    const exactRec = insights.groupRecurringExpenses({
      transactions: [
        mkTx('e1', 'expense', 'Tam Zam', 100, '2026-09-04'),
        mkTx('e2', 'expense', 'Tam Zam', 103, '2026-10-04')
      ]
    });
    assert.equal(exactRec.length, 1);
    assert.equal(exactRec[0].priceRose, true, 'Exact +3% must count as a price rise');
    assert.equal(exactRec[0].changePct, 3);
    assert.equal(exactRec[0].recommendedAmount, 103);
    assert.equal(exactRec[0].yearly, 1236);
    const underRec = insights.groupRecurringExpenses({
      transactions: [
        mkTx('u1', 'expense', 'Sinir Alti', 100, '2026-09-04'),
        mkTx('u2', 'expense', 'Sinir Alti', 102.99, '2026-10-04')
      ]
    });
    assert.equal(underRec[0].priceRose, false, '+2.99% must not count as a price rise');
    assert.deepEqual(insights.groupRecurringExpenses({
      transactions: [
        mkTx('n1', 'expense', '   ', 50, '2026-09-01'),
        mkTx('n2', 'expense', '', 50, '2026-10-01')
      ]
    }), [], 'Untitled non-merchant expenses must not become a fake recurring candidate');
    assert.deepEqual(
      insights.groupRecurringExpenses({ transactions: recurringSeed, subscriptions: [{ title: 'NETFLIX' }], resolveMerchant: resolveM }).map(x => x.key),
      ['m:aidat'],
      'Tracked subscriptions must hide matching recurring candidates'
    );
    assert.deepEqual(
      insights.groupRecurringExpenses({ transactions: recurringSeed, bills: [{ merchantId: 'aidat' }], resolveMerchant: resolveM }).map(x => x.key),
      ['m:netflix'],
      'Tracked bills must hide matching recurring candidates'
    );
    assert.deepEqual(
      insights.groupRecurringExpenses({ transactions: recurringSeed, dismissed: ['m:netflix'], resolveMerchant: resolveM }).map(x => x.key),
      ['m:aidat'],
      'Dismissed recurring keys must be hidden'
    );
    assert.equal(
      insights.groupRecurringExpenses({
        transactions: [mkTx('d1', 'expense', 'Işık', 50, '2026-09-01'), mkTx('d2', 'expense', 'Işık', 50, '2026-10-01')],
        dismissed: ['t:ışık']
      }).length,
      0,
      'Legacy dismissed title keys must stay hidden despite tr-TR I/ı folding'
    );
    assert.deepEqual(insights.groupRecurringExpenses({
      transactions: [
        mkTx('inv1', 'expense', 'Gecersiz', 100, '2026-13-01'),
        mkTx('inv2', 'expense', 'Gecersiz', 120, '2026-02-30'),
        mkTx('inv3', 'expense', 'Gecersiz', 130, '2026-10-01')
      ]
    }), [], 'Impossible calendar dates must be ignored');
    assert.deepEqual(insights.groupRecurringExpenses({
      transactions: [
        mkTx('huge1', 'expense', 'Dev Tutar', 1e308, '2026-09-01'),
        mkTx('huge2', 'expense', 'Dev Tutar', 1e308, '2026-10-01')
      ]
    }), [], 'Overflow-risk extreme amounts must be ignored safely');
    assert.equal(insights.groupRecurringExpenses({
      transactions: [
        mkTx('kn1', 'expense', 'Netflix 2026', 100, '2026-09-01'),
        mkTx('kn2', 'expense', 'Netflix 2027', 100, '2026-10-01')
      ]
    }).length, 1, 'Digit-suffixed titles must fold into one recurring candidate');
    assert.deepEqual(insights.groupRecurringExpenses({
      transactions: [
        mkTx('kn3', 'expense', 'Netflix 2026', 100, '2026-09-01'),
        mkTx('kn4', 'expense', 'Netflix 2027', 100, '2026-10-01')
      ],
      subscriptions: [{ title: 'Netflix 2027' }]
    }), [], 'Tracked title with digits must hide the digit-folded recurring candidate');
    assert.equal(insights.groupRecurringExpenses({ transactions: recurringSeed, resolveMerchant: resolveM, maxItems: 1 }).length, 1);
    assert.equal(insights.groupRecurringExpenses({ transactions: recurringSeed, resolveMerchant: resolveM, maxItems: 0 }).length, 0);
    assert.deepEqual(insights.groupRecurringExpenses(), [], 'Empty input must return []');
    assert.deepEqual(
      insights.groupRecurringExpenses({ transactions: [null, {}, { type: 'expense', amount: NaN, date: '2026-01-01' }] }),
      [],
      'Malformed transactions must not throw'
    );

    // B) Pure module: subscription price-hike alerts
    const subsSeed = [
      { id: 'sub-1', title: 'Netflix', merchantId: 'netflix', amount: 200, active: true },
      { id: 'sub-2', title: 'Spotify', amount: 60, active: true },
      { id: 'sub-3', title: 'Dergi', amount: 100, active: false },
      { id: 'sub-4', title: 'Indirimli', amount: 200, active: true },
      { id: 'sub-5', title: 'Bulut', amount: 100, active: true },
      { id: 'sub-6', title: '', merchantId: 'ozel', amount: 50, active: true },
      { id: 'sub-7', title: 'Tek Ay', amount: 30, active: true }
    ];
    const subTxSeed = [
      mkTx('s1', 'expense', 'Netflix', 200, '2026-09-12', { subId: 'sub-1' }),
      mkTx('s2', 'expense', 'Netflix', 250, '2026-10-12', { subId: 'sub-1' }),
      mkTx('s3', 'expense', 'Spotify', 60, '2026-09-03'),
      mkTx('s4', 'expense', 'spotify', 80, '2026-10-03'),
      mkTx('s5', 'expense', 'Dergi', 100, '2026-09-04', { subId: 'sub-3' }),
      mkTx('s6', 'expense', 'Dergi', 200, '2026-10-04', { subId: 'sub-3' }),
      mkTx('s7', 'expense', 'Indirimli', 200, '2026-09-05', { subId: 'sub-4' }),
      mkTx('s8', 'expense', 'Indirimli', 150, '2026-10-05', { subId: 'sub-4' }),
      mkTx('s9', 'expense', 'Bulut', 100, '2026-09-01', { subId: 'sub-5' }),
      mkTx('s10', 'expense', 'Bulut', 120, '2026-09-28', { subId: 'sub-5' }),
      mkTx('s11', 'expense', 'Bulut', 150, '2026-10-02', { subId: 'sub-5' }),
      mkTx('s12', 'expense', 'Ozel Fatura', 50, '2026-09-06', { merchantId: 'ozel' }),
      mkTx('s13', 'expense', 'Ozel Fatura', 70, '2026-10-06', { merchantId: 'ozel' }),
      mkTx('s14', 'expense', 'Tek Ay', 30, '2026-10-07', { subId: 'sub-7' })
    ];
    const alerts = insights.analyzeSubscriptionChanges({ subscriptions: subsSeed, transactions: subTxSeed });
    assert.deepEqual(alerts.map(a => a.subscriptionId), ['sub-6', 'sub-2', 'sub-1', 'sub-5'],
      `Unexpected subscription alert order: ${JSON.stringify(alerts)}`);
    const nfAlert = alerts.find(a => a.subscriptionId === 'sub-1');
    assert.equal(nfAlert.previousAmount, 200);
    assert.equal(nfAlert.latestAmount, 250);
    assert.equal(nfAlert.changePct, 25);
    assert.equal(nfAlert.monthlyDiff, 50);
    assert.equal(nfAlert.yearlyDiff, 600);
    assert.equal(nfAlert.previousMonth, '2026-09');
    assert.equal(nfAlert.latestMonth, '2026-10');
    assert.equal(nfAlert.monthCount, 2);
    assert.equal(nfAlert.lastDate, '2026-10-12');
    const bulutAlert = alerts.find(a => a.subscriptionId === 'sub-5');
    assert.equal(bulutAlert.previousAmount, 120, 'Same-month earlier payment must not be used');
    assert.equal(bulutAlert.latestAmount, 150);
    assert.equal(bulutAlert.yearlyDiff, 360);
    assert.ok(!alerts.some(a => a.subscriptionId === 'sub-3'), 'Inactive subscription must not alert');
    assert.ok(!alerts.some(a => a.subscriptionId === 'sub-4'), 'Price drop must not alert');
    assert.ok(!alerts.some(a => a.subscriptionId === 'sub-7'), 'Single-month subscription must not alert');
    const alertsHigh = insights.analyzeSubscriptionChanges({ subscriptions: subsSeed, transactions: subTxSeed, minChangePct: 30 });
    assert.deepEqual(alertsHigh.map(a => a.subscriptionId), ['sub-6', 'sub-2'], 'minChangePct=30 must filter 25% alerts');
    const subsAck = subsSeed.map(s => s.id === 'sub-1' ? { ...s, amount: 250 } : s);
    assert.ok(!insights.analyzeSubscriptionChanges({ subscriptions: subsAck, transactions: subTxSeed }).some(a => a.subscriptionId === 'sub-1'),
      'Subscription already updated to latest amount must not alert');
    const boundarySubs = [{ id: 'b1', title: 'Sinir Alti', amount: 100, active: true }, { id: 'b2', title: 'Sinir Tam', amount: 100, active: true }];
    const boundaryTxs = [
      mkTx('b1a', 'expense', 'Sinir Alti', 100, '2026-09-01'),
      mkTx('b1b', 'expense', 'Sinir Alti', 102.9, '2026-10-01'),
      mkTx('b2a', 'expense', 'Sinir Tam', 100, '2026-09-01'),
      mkTx('b2b', 'expense', 'Sinir Tam', 103, '2026-10-01')
    ];
    assert.deepEqual(insights.analyzeSubscriptionChanges({ subscriptions: boundarySubs, transactions: boundaryTxs }).map(a => a.subscriptionId), ['b2'],
      '3% boundary must alert while 2.9% must not');
    assert.deepEqual(insights.analyzeSubscriptionChanges({ subscriptions: boundarySubs, transactions: boundaryTxs, minChangeAmount: 5 }), [],
      'minChangeAmount=5 must suppress a 3 TL rise');
    const exactPctSubs = [
      { id: 'ep1', title: 'Kurus Bir', amount: 35, active: true },
      { id: 'ep2', title: 'Kurus Iki', amount: 36, active: true },
      { id: 'ep3', title: 'Kurus Uc', amount: 1000, active: true }
    ];
    const exactPctTxs = [
      mkTx('ep1a', 'expense', 'Kurus Bir', 35, '2026-09-02'),
      mkTx('ep1b', 'expense', 'Kurus Bir', 36.05, '2026-10-02'),
      mkTx('ep2a', 'expense', 'Kurus Iki', 36, '2026-09-02'),
      mkTx('ep2b', 'expense', 'Kurus Iki', 37.08, '2026-10-02'),
      mkTx('ep3a', 'expense', 'Kurus Uc', 1000, '2026-09-02'),
      mkTx('ep3b', 'expense', 'Kurus Uc', 1030, '2026-10-02')
    ];
    const exactAlerts = insights.analyzeSubscriptionChanges({ subscriptions: exactPctSubs, transactions: exactPctTxs });
    assert.deepEqual(exactAlerts.map(a => a.subscriptionId).sort(), ['ep1', 'ep2', 'ep3'], 'Exact +3% with cents must alert');
    assert.ok(exactAlerts.every(a => a.changePct === 3), 'Exact +3% must report changePct=3');
    const matchSubs = [
      { id: 'ms1', title: 'Netflix Aile', merchantId: 'netflix', amount: 100, active: true },
      { id: 'ms2', title: 'Karma Abonelik', amount: 100, active: true },
      { id: 'ms3', title: '   ', merchantId: 'bosluk', amount: 100, active: true }
    ];
    const matchTxs = [
      mkTx('ms1a', 'expense', 'Netflix', 100, '2026-09-03', { merchantId: 'netflix' }),
      mkTx('ms1b', 'expense', 'Netflix', 150, '2026-10-03', { merchantId: 'netflix' }),
      mkTx('ms2a', 'expense', 'Karma Abonelik', 100, '2026-09-04', { subId: 'ms2' }),
      mkTx('ms2b', 'expense', 'Karma Abonelik', 130, '2026-10-04'),
      mkTx('ms3a', 'expense', 'Bosluk Faturasi', 100, '2026-09-05', { merchantId: 'bosluk' }),
      mkTx('ms3b', 'expense', 'Bosluk Faturasi', 140, '2026-10-05', { merchantId: 'bosluk' })
    ];
    const matchAlerts = insights.analyzeSubscriptionChanges({ subscriptions: matchSubs, transactions: matchTxs });
    const matchById = new Map(matchAlerts.map(a => [a.subscriptionId, a]));
    assert.ok(matchById.get('ms1') && matchById.get('ms1').changePct === 50, 'MerchantId fallback must detect Netflix Aile hike');
    assert.ok(matchById.get('ms2') && matchById.get('ms2').changePct === 30, 'Mixed subId + manual title months must combine');
    assert.ok(matchById.get('ms3') && matchById.get('ms3').title === 'Abonelik' && matchById.get('ms3').changePct === 40,
      'Whitespace title must fall back to Abonelik');
    const dupSubs = [
      { id: 'd1', title: 'Netflix Standart', merchantId: 'netflix', amount: 100, active: true },
      { id: 'd2', title: 'Netflix Aile', merchantId: 'netflix', amount: 200, active: true }
    ];
    const dupTxs = [
      mkTx('d1a', 'expense', 'Netflix Standart', 100, '2026-09-01', { merchantId: 'netflix' }),
      mkTx('d1b', 'expense', 'Netflix Standart', 120, '2026-10-01', { merchantId: 'netflix' }),
      mkTx('d2a', 'expense', 'Netflix Aile', 200, '2026-09-01', { merchantId: 'netflix' }),
      mkTx('d2b', 'expense', 'Netflix Aile', 260, '2026-10-01', { merchantId: 'netflix' })
    ];
    const dupAlerts = insights.analyzeSubscriptionChanges({ subscriptions: dupSubs, transactions: dupTxs });
    assert.deepEqual(dupAlerts.map(a => a.subscriptionId).sort(), ['d1', 'd2'], 'Per-title matches must stay on their own subscription');
    assert.equal(dupAlerts.find(a => a.subscriptionId === 'd1').changePct, 20);
    assert.equal(dupAlerts.find(a => a.subscriptionId === 'd2').changePct, 30);
    const inactiveLinkedSubs = [
      { id: 'in1', title: 'Pasif Abonelik', amount: 100, active: false },
      { id: 'ac1', title: 'Pasif Abonelik', amount: 100, active: true }
    ];
    const inactiveLinkedTxs = [
      mkTx('il1', 'expense', 'Pasif Abonelik', 100, '2026-09-01', { subId: 'in1' }),
      mkTx('il2', 'expense', 'Pasif Abonelik', 150, '2026-10-01', { subId: 'in1' })
    ];
    assert.deepEqual(insights.analyzeSubscriptionChanges({ subscriptions: inactiveLinkedSubs, transactions: inactiveLinkedTxs }), [],
      'Expenses explicitly linked to an inactive subscription must not be claimed by an active namesake');
    assert.deepEqual(insights.analyzeSubscriptionChanges({
      subscriptions: [{ id: 'new-sub', title: 'Netflix', amount: 100, active: true }],
      transactions: [
        mkTx('del1', 'expense', 'Netflix', 100, '2026-09-12', { subId: 'deleted-sub' }),
        mkTx('del2', 'expense', 'Netflix', 150, '2026-10-12', { subId: 'deleted-sub' })
      ]
    }), [], 'Expenses carrying a deleted/unknown subId must not be reassigned to a new namesake subscription');
    const numericIdAlerts = insights.analyzeSubscriptionChanges({
      subscriptions: [{ id: 5, title: 'Sayisal Abonelik', amount: 100, active: true }],
      transactions: [
        mkTx('num1', 'expense', 'Sayisal Abonelik', 100, '2026-09-12', { subId: '5' }),
        mkTx('num2', 'expense', 'Sayisal Abonelik', 150, '2026-10-12', { subId: '5' })
      ]
    });
    assert.equal(numericIdAlerts.length, 1, 'Numeric subscription id and string subId must match');
    assert.equal(numericIdAlerts[0].subscriptionId, '5');
    assert.equal(numericIdAlerts[0].changePct, 50);
    const numericTitleAlerts = insights.analyzeSubscriptionChanges({
      subscriptions: [{ id: 5, title: 'Sayisal Baslik', amount: 100, active: true }],
      transactions: [
        mkTx('nt1', 'expense', 'Sayisal Baslik', 100, '2026-09-12'),
        mkTx('nt2', 'expense', 'Sayisal Baslik', 150, '2026-10-12')
      ]
    });
    assert.equal(numericTitleAlerts.length, 1, 'Numeric subscription id must work via title fallback');
    assert.equal(numericTitleAlerts[0].subscriptionId, '5');
    assert.equal(numericTitleAlerts[0].changePct, 50);
    const numericMerchantAlerts = insights.analyzeSubscriptionChanges({
      subscriptions: [{ id: 7, title: 'Farkli Baslik', merchantId: 'netflix', amount: 100, active: true }],
      transactions: [
        mkTx('nm1', 'expense', 'Netflix', 100, '2026-09-12', { merchantId: 'netflix' }),
        mkTx('nm2', 'expense', 'Netflix', 150, '2026-10-12', { merchantId: 'netflix' })
      ]
    });
    assert.equal(numericMerchantAlerts.length, 1, 'Numeric subscription id must work via merchantId fallback');
    assert.equal(numericMerchantAlerts[0].subscriptionId, '7');
    assert.equal(numericMerchantAlerts[0].changePct, 50);
    const mixedNumericAlerts = insights.analyzeSubscriptionChanges({
      subscriptions: [
        { id: 'ok-text', title: 'Metin Abonelik', amount: 100, active: true },
        { id: 5, title: 'Sayisal Baslik', amount: 100, active: true }
      ],
      transactions: [
        mkTx('mx1', 'expense', 'Sayisal Baslik', 100, '2026-09-12'),
        mkTx('mx2', 'expense', 'Sayisal Baslik', 150, '2026-10-12'),
        mkTx('mx3', 'expense', 'Metin Abonelik', 100, '2026-09-12'),
        mkTx('mx4', 'expense', 'Metin Abonelik', 120, '2026-10-12')
      ]
    });
    assert.deepEqual(mixedNumericAlerts.map(a => a.subscriptionId).sort(), ['5', 'ok-text'],
      'A numeric-id subscription must not wipe other subscriptions alerts');
    const duplicateIdAlerts = insights.analyzeSubscriptionChanges({
      subscriptions: [
        { id: 'dup', title: 'Bir', amount: 100, active: true },
        { id: 'dup', title: 'Iki', amount: 100, active: true }
      ],
      transactions: [
        mkTx('dupa', 'expense', 'Bir', 100, '2026-09-01'),
        mkTx('dupb', 'expense', 'Bir', 150, '2026-10-01'),
        mkTx('dupc', 'expense', 'Iki', 100, '2026-09-01'),
        mkTx('dupd', 'expense', 'Iki', 120, '2026-10-01')
      ]
    });
    assert.equal(duplicateIdAlerts.length, 1, 'Duplicate active subscription ids must be deduplicated');
    assert.equal(duplicateIdAlerts[0].title, 'Bir');
    assert.equal(duplicateIdAlerts[0].changePct, 50);
    const trimmedMerchant = insights.groupRecurringExpenses({
      transactions: [
        mkTx('tm1', 'expense', 'Marka Bir', 100, '2026-09-01'),
        mkTx('tm2', 'expense', 'Marka Iki', 120, '2026-10-01')
      ],
      resolveMerchant: () => ({ id: '  mid  ', name: 'Mid Marka' })
    });
    assert.equal(trimmedMerchant.length, 1);
    assert.equal(trimmedMerchant[0].key, 'm:mid', 'Merchant ids must be trimmed for stable grouping keys');
    assert.equal(trimmedMerchant[0].merchantId, 'mid');
    assert.equal(insights.groupRecurringExpenses({
      transactions: [
        mkTx('fy1', 'expense', 'Eski Yil', 10, '0099-01-01'),
        mkTx('fy2', 'expense', 'Eski Yil', 10, '0099-02-01')
      ]
    }).length, 1, 'Four-digit years 0000-0099 must not be rejected by Date century mapping');
    assert.deepEqual(insights.analyzeSubscriptionChanges(), [], 'Empty input must return []');
    assert.deepEqual(insights.analyzeSubscriptionChanges({ subscriptions: [null, {}], transactions: [null, {}] }), [], 'Malformed input must not throw');

    // C) Live VM: Sade Mod disclosure + Merchants price alerts + apply latest amount + add recommended subscription
    const now = new Date();
    const ym = off => {
      const d = new Date(now.getFullYear(), now.getMonth() + off, 1);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    };
    const m0 = ym(0), m1 = ym(-1), m2 = ym(-2);
    const buildState = focusMode => ({
      settings: { userName: 'Sade Test', currency: 'TRY', focusMode, monthlyIncomeTarget: 50000, palette: 'obsidian', annualInflationPct: 38 },
      activeProfileId: 'personal',
      profiles: [
        { id: 'personal', name: 'Kisisel', type: 'personal' },
        { id: 'business', name: 'Isletme', type: 'business' }
      ],
      categories: [
        { id: 'exp-market', name: 'Market', type: 'expense', color: '#10B981', icon: 'cart', budget: 15000 },
        { id: 'exp-fatura', name: 'Faturalar', type: 'expense', color: '#F59E0B', icon: 'bolt', budget: 5000 },
        { id: 'inc-maas', name: 'Maas', type: 'income', color: '#10B981', icon: 'cash', budget: 0 }
      ],
      wallets: [
        { id: 'w-bank', name: 'Ana Hesap', type: 'bank', bankId: 'garanti', balance: 85000, currency: 'TRY', profileId: 'personal' }
      ],
      cards: [
        { id: 'cc-1', name: 'Garanti Bonus', bankId: 'garanti', limit: 60000, cutoffDay: 15, dueDay: 25, profileId: 'personal' }
      ],
      installments: [], investments: [],
      savingsGoals: [
        { id: 'sg-1', name: 'Acil Fon', target: 100000, current: 10000, targetMonth: 12, targetYear: 2027, icon: 'shield', color: '#10B981', includeInNetWorth: true, profileId: 'personal' }
      ],
      subscriptions: [
        { id: 'sub-nf', title: 'Netflix', merchantId: 'netflix', amount: 200, dueDay: 12, active: true, profileId: 'personal' }
      ],
      recurringBills: [], personalDebts: [],
      transactions: [
        { id: 'tx-sal', type: 'income', title: 'Maas', amount: 50000, categoryId: 'inc-maas', date: `${m0}-01`, method: 'Banka / Nakit', profileId: 'personal' },
        { id: 'tx-nf-1', type: 'expense', title: 'Netflix', merchantId: 'netflix', amount: 200, categoryId: 'exp-fatura', date: `${m1}-12`, method: 'Kredi Karti', subId: 'sub-nf', profileId: 'personal' },
        { id: 'tx-nf-2', type: 'expense', title: 'Netflix', merchantId: 'netflix', amount: 250, categoryId: 'exp-fatura', date: `${m0}-12`, method: 'Kredi Karti', subId: 'sub-nf', profileId: 'personal' },
        { id: 'tx-bt-1', type: 'expense', title: 'BluTV', merchantId: 'blutv', amount: 100, categoryId: 'exp-fatura', date: `${m2}-08`, method: 'Kredi Karti', profileId: 'personal' },
        { id: 'tx-bt-2', type: 'expense', title: 'BluTV', merchantId: 'blutv', amount: 100, categoryId: 'exp-fatura', date: `${m1}-08`, method: 'Kredi Karti', profileId: 'personal' },
        { id: 'tx-bt-3', type: 'expense', title: 'BluTV', merchantId: 'blutv', amount: 150, categoryId: 'exp-fatura', date: `${m0}-08`, method: 'Kredi Karti', profileId: 'personal' }
      ],
      isSampleData: false,
      _updatedAt: Date.now()
    });
    const liveRatesSeed = JSON.stringify({ updatedAt: Date.now(), rates: { USD: 41.2, EUR: 44.8, GBP: 52.1, GRAM: 3650, CEYREK: 5968 } });
    const wwwHtmlNow = fs.readFileSync(WWW_INDEX_PATH, 'utf8');
    const variants = [['kisisel_muhasebe.html', html], ['www/index.html', wwwHtmlNow]];
    for (const [label, sourceContent] of variants) {
      assert.ok(sourceContent.includes('globalThis.VardenkInsights'), `${label}: core bundle must inject VardenkInsights`);
      assert.ok(sourceContent.includes('v8SimpleDetailsDisclosure') && sourceContent.includes('subPriceAlertStrip'),
        `${label}: missing Sade Mod / price alert markup`);
      for (const [vpLabel, vw, vh] of [['1440', 1440, 900], ['390', 390, 844]]) {
        const tag = `${label} (${vpLabel})`;
        const env = createFakeBrowser(sourceContent, {
          onLine: false,
          innerWidth: vw,
          innerHeight: vh,
          initialLocalStorage: { butcepro_live_rates_v1: liveRatesSeed, butcepro_state_v4: JSON.stringify(buildState(true)) }
        });
        try {
          const doc = env.document;
          assert.ok(env.window.VardenkInsights && typeof env.window.VardenkInsights.groupRecurringExpenses === 'function' && typeof env.window.VardenkInsights.analyzeSubscriptionChanges === 'function',
            `${tag}: missing global VardenkInsights`);
          assert.ok(doc.getElementById('dashSimpleSummaryCard'), `${tag}: Sade Mod summary card missing`);
          const simpleDetails = doc.getElementById('v8SimpleDetailsDisclosure');
          assert.ok(simpleDetails, `${tag}: Sade Mod must render #v8SimpleDetailsDisclosure`);
          assert.ok(!simpleDetails.open, `${tag}: #v8SimpleDetailsDisclosure must start closed`);
          assert.ok(simpleDetails.querySelector('#v7BudgetRingsRail') && simpleDetails.querySelector('#v7MonthSummaryCard'),
            `${tag}: budget rings and month summary must live inside the Sade Mod disclosure`);
          assert.ok((simpleDetails.textContent || '').includes('Ayrintilar') || (simpleDetails.textContent || '').includes('Ayrıntılar'),
            `${tag}: disclosure summary label missing`);
          assert.ok(doc.getElementById('v8SafeSpendHero') && doc.getElementById('v8UpcomingBillsCard') && doc.getElementById('v8ActiveGoalDashCard'),
            `${tag}: Sade Mod must keep hero, upcoming bills and active goal card visible`);

          doc.querySelector('[data-view="merchants"]').click();
          const recCard = doc.getElementById('recurringCandidatesCard');
          assert.ok(recCard, `${tag}: missing #recurringCandidatesCard`);
          const recText = recCard.textContent || '';
          assert.ok(recText.includes('BluTV') && recText.includes('Zam: %50'),
            `${tag}: recurring candidate must show BluTV with Zam: %50, got: ${recText.slice(0, 300)}`);
          assert.ok(!recText.includes('Netflix'), `${tag}: tracked Netflix must not appear in recurring candidates`);
          const addRecBtn = recCard.querySelector('[data-add-rec-sub]');
          const recBtnTitle = String(addRecBtn && addRecBtn.dataset.recTitle || '');
          assert.ok(addRecBtn && recBtnTitle.includes('BluTV') && Number(addRecBtn.dataset.recAmt) === 150,
            `${tag}: add-rec button must use recommended latest amount 150 (got title="${recBtnTitle}", amt=${addRecBtn && addRecBtn.dataset.recAmt})`);

          const alertStrip = doc.getElementById('subPriceAlertStrip');
          assert.ok(alertStrip, `${tag}: missing #subPriceAlertStrip`);
          const alertText = alertStrip.textContent || '';
          assert.ok(alertText.includes('Netflix') && alertText.includes('+%25') && alertText.includes('600'),
            `${tag}: subscription alert must show Netflix +25% and yearly 600, got: ${alertText}`);
          const applyBtn = alertStrip.querySelector('[data-apply-sub-amt="sub-nf"]');
          assert.ok(applyBtn, `${tag}: missing apply-latest-amount button`);
          applyBtn.click();
          const stAfterApply = JSON.parse(env.localStorage.getItem('butcepro_state_v4') || '{}');
          const nfAfter = (stAfterApply.subscriptions || []).find(s => s && s.id === 'sub-nf');
          assert.equal(Number(nfAfter && nfAfter.amount), 250, `${tag}: apply button must persist Netflix amount 250`);
          assert.ok(!doc.getElementById('subPriceAlertStrip'), `${tag}: alert must disappear after applying the latest amount`);
          const recCard2 = doc.getElementById('recurringCandidatesCard');
          const addBtn2 = recCard2 && recCard2.querySelector('[data-add-rec-sub]');
          assert.ok(addBtn2, `${tag}: recurring add button missing after re-render`);
          addBtn2.click();
          const stAfterAdd = JSON.parse(env.localStorage.getItem('butcepro_state_v4') || '{}');
          const bluSub = (stAfterAdd.subscriptions || []).find(s => s && String(s.title || '').includes('BluTV'));
          assert.ok(bluSub && Number(bluSub.amount) === 150, `${tag}: adding recurring candidate must store latest amount 150`);
        } finally {
          env.cleanup();
        }
      }
    }

    // D) Focus mode OFF keeps the dashboard unwrapped (no disclosure)
    {
      const env = createFakeBrowser(html, {
        onLine: false,
        innerWidth: 1440,
        innerHeight: 900,
        initialLocalStorage: { butcepro_live_rates_v1: liveRatesSeed, butcepro_state_v4: JSON.stringify(buildState(false)) }
      });
      try {
        assert.ok(!env.document.getElementById('v8SimpleDetailsDisclosure'),
          'Focus mode OFF must not wrap rings/month summary in #v8SimpleDetailsDisclosure');
        assert.ok(env.document.getElementById('v7BudgetRingsRail') && env.document.getElementById('v7MonthSummaryCard'),
          'Focus mode OFF must keep #v7BudgetRingsRail and #v7MonthSummaryCard visible');
      } finally {
        env.cleanup();
      }
    }

    // E) More than 3 hiked subscriptions: every alert must expose previous->latest, yearly cost and applies action (scrollable strip)
    {
      const manyState = buildState(true);
      for (let i = 1; i <= 4; i++) {
        manyState.subscriptions.push({ id: `sub-x-${i}`, title: `Zamli ${i}`, merchantId: '', amount: 100, dueDay: 10, active: true, profileId: 'personal' });
        manyState.transactions.push({ id: `tx-x-${i}-a`, type: 'expense', title: `Zamli ${i}`, merchantId: '', amount: 100, categoryId: 'exp-fatura', date: `${m1}-10`, method: 'Kredi Karti', subId: `sub-x-${i}`, profileId: 'personal' });
        manyState.transactions.push({ id: `tx-x-${i}-b`, type: 'expense', title: `Zamli ${i}`, merchantId: '', amount: 150, categoryId: 'exp-fatura', date: `${m0}-10`, method: 'Kredi Karti', subId: `sub-x-${i}`, profileId: 'personal' });
      }
      const env = createFakeBrowser(html, {
        onLine: false,
        innerWidth: 390,
        innerHeight: 844,
        initialLocalStorage: { butcepro_live_rates_v1: liveRatesSeed, butcepro_state_v4: JSON.stringify(manyState) }
      });
      try {
        env.document.querySelector('[data-view="merchants"]').click();
        const strip = env.document.getElementById('subPriceAlertStrip');
        assert.ok(strip, 'many-alerts: missing #subPriceAlertStrip');
        assert.equal(strip.querySelectorAll('[data-apply-sub-amt]').length, 5, 'many-alerts: all 5 hiked subscriptions must have an apply button');
        assert.ok((strip.textContent || '').includes('Zamli 4') && (strip.textContent || '').includes('+%50'),
          'many-alerts: 4th hiked subscription must not be cut off');
        assert.ok(strip.className.includes('overflow-y-auto') && strip.className.includes('max-h-56'),
          'many-alerts: alert strip must scroll inside a bounded area');
        const applyFourth = strip.querySelector('[data-apply-sub-amt="sub-x-4"]');
        applyFourth.click();
        const stAfterFourth = JSON.parse(env.localStorage.getItem('butcepro_state_v4') || '{}');
        const fourth = (stAfterFourth.subscriptions || []).find(s => s && s.id === 'sub-x-4');
        assert.equal(Number(fourth && fourth.amount), 150, 'many-alerts: 4th subscription amount must update to 150');
        assert.equal(env.document.getElementById('subPriceAlertStrip').querySelectorAll('[data-apply-sub-amt]').length, 4,
          'many-alerts: applied subscription must leave the strip while others stay');
      } finally {
        env.cleanup();
      }
    }

    // F) XSS: malicious subscription id/title/dueDay must stay escaped text inside the merchants view
    {
      const evilId = 'sub-evil"><img src=x onerror="window.__xss=1">';
      const evilState = buildState(true);
      evilState.subscriptions[0].id = evilId;
      evilState.subscriptions[0].title = '<img src=x onerror="window.__xss=2">Kotu Abonelik';
      evilState.subscriptions[0].dueDay = '"><img src=x onerror="window.__xss=3">';
      evilState.transactions.forEach(t => { if (t && t.subId === 'sub-nf') t.subId = evilId; });
      const env = createFakeBrowser(html, {
        onLine: false,
        innerWidth: 390,
        innerHeight: 844,
        initialLocalStorage: { butcepro_live_rates_v1: liveRatesSeed, butcepro_state_v4: JSON.stringify(evilState) }
      });
      try {
        env.document.querySelector('[data-view="merchants"]').click();
        const container = env.document.getElementById('viewContainer');
        assert.ok(container, 'xss: missing #viewContainer');
        assert.equal(container.querySelectorAll('img').length, 0, 'xss: malicious subscription id/title/dueDay must not inject any <img> element');
        const injectedAttr = [...container.querySelectorAll('*')].some(el => el.hasAttribute && el.hasAttribute('onerror'));
        assert.ok(!injectedAttr, 'xss: no parsed element may carry an onerror attribute');
        assert.ok((container.textContent || '').includes('Kotu Abonelik'), 'xss: escaped subscription title must remain readable text');
        const evilStrip = env.document.getElementById('subPriceAlertStrip');
        assert.ok(evilStrip, 'xss: alert strip must actually render for the malicious subscription');
        assert.equal(evilStrip.querySelectorAll('img').length, 0, 'xss: alert strip must not inject <img> elements');
        assert.equal([...evilStrip.querySelectorAll('*')].filter(el => el.hasAttribute && el.hasAttribute('onerror')).length, 0,
          'xss: alert strip must not contain parsed onerror attributes');
        const evilApply = evilStrip.querySelector('[data-apply-sub-amt]');
        assert.ok(evilApply && evilApply.dataset.applySubAmt === evilId,
          `xss: apply button dataset must round-trip the escaped subscription id (got ${evilApply && evilApply.dataset.applySubAmt})`);
        assert.equal(env.window.__xss, undefined, 'xss: no inline handler may execute');
      } finally {
        env.cleanup();
      }
    }

    return 'Sade Mod Ayrintilari (kapali #v8SimpleDetailsDisclosure), tekrarlayan harcamada Zam: %X + son ay onerisi, abonelik zam uyarisi + geri alinabilir Yeni tutari isle, VardenkInsights (5. cekirdek modul) 60+ birim/VM senaryosu dogrulandi';
  });

  // 55. Test #55 - 16 Aralik 2026 Akilli Uyarilar guncellemesi (Harcama Anomalisi + Sade Mod Birikim)
  await record('Akilli Uyarilar guncellemesi - Harcama Anomalisi & Sade Mod Birikim Katlamasi', async () => {
    const insightsPath = path.join(ROOT_DIR, 'src', 'core', 'vardenk-insights.mjs');
    const insights = await import(pathToFileURL(insightsPath).href);
    assert.equal(typeof insights.detectSpendingAnomalies, 'function', 'VardenkInsights.detectSpendingAnomalies export missing');
    const insightsSrc = fs.readFileSync(insightsPath, 'utf8');
    assert.equal(findDisallowedEmojis(insightsSrc).length, 0, 'vardenk-insights.mjs must keep 0 emojis after anomaly addition');

    const now = new Date();
    const pad2 = n => String(n).padStart(2, '0');
    const ym = off => {
      const d = new Date(now.getFullYear(), now.getMonth() + off, 1);
      return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
    };
    const daysIn = key => {
      const [y, m] = String(key).split('-').map(Number);
      return new Date(y, m, 0).getDate();
    };
    const dayStr = String(Math.min(now.getDate(), 9)).padStart(2, '0');
    const m0 = ym(0), m1 = ym(-1), m2 = ym(-2), m3 = ym(-3), m4 = ym(-4);
    const mkTx = (id, title, amount, date, cat) => ({ id, type: 'expense', title, amount, date, categoryId: cat });

    // A) Pure anomaly engine: same-day baseline, median, fixed exclusions, thresholds, invalid inputs
    const baseBudget = [];

    // A1) Median vs mean: [1000, 1000, 100000] -> median 1000, so 3000 (+200%) is an anomaly
    const medData = [
      mkTx('med1', 'Kitap', 1000, `${m1}-05`, 'kitap'),
      mkTx('med2', 'Kitap', 1000, `${m2}-05`, 'kitap'),
      mkTx('med3', 'Kitap', 100000, `${m3}-05`, 'kitap'),
      mkTx('med4', 'Kitap', 3000, `${m0}-05`, 'kitap')
    ];
    const medRes = insights.detectSpendingAnomalies({ transactions: medData, monthKey: m0, asOfDay: 10 });
    assert.equal(medRes.length, 1, 'Median baseline must flag Kitap 3000');
    assert.equal(medRes[0].categoryId, 'kitap');
    assert.equal(medRes[0].baselineAmount, 1000, 'Baseline must use median (1000), not mean (34000)');
    assert.equal(medRes[0].currentAmount, 3000);
    assert.equal(medRes[0].diff, 2000);
    assert.equal(medRes[0].ratioPct, 200);
    assert.equal(medRes[0].baselineMonths, 3);
    assert.equal(medRes[0].referenceDay, 10);

    // A2) Same-day window & full dataset: late current tx and late baseline tx are ignored; fixed categories excluded
    const mainData = [
      mkTx('b1', 'Market', 3000, `${m1}-05`, 'market'),
      mkTx('b2', 'Market', 4000, `${m2}-05`, 'market'),
      mkTx('b3', 'Market', 3500, `${m3}-05`, 'market'),
      mkTx('b4', 'Market', 2500, `${m0}-05`, 'market'),
      mkTx('b5', 'Market', 6500, `${m0}-08`, 'market'),
      mkTx('b6', 'Market', 999999, `${m1}-25`, 'market'),
      mkTx('b7', 'Market', 999999, `${m0}-20`, 'market'),
      mkTx('k1', 'Kira', 5000, `${m1}-05`, 'exp-kira'),
      mkTx('k2', 'Kira', 5000, `${m2}-05`, 'exp-kira'),
      mkTx('k3', 'Kira', 5000, `${m3}-05`, 'exp-kira'),
      mkTx('k4', 'Kira', 20000, `${m0}-05`, 'exp-kira'),
      mkTx('y1', 'Yemek', 500, `${m1}-05`, 'yemek'),
      mkTx('y2', 'Yemek', 500, `${m2}-05`, 'yemek'),
      mkTx('y3', 'Yemek', 500, `${m3}-05`, 'yemek'),
      mkTx('y4', 'Yemek', 900, `${m0}-05`, 'yemek'),
      mkTx('c1', 'Kahve', 1000, `${m1}-05`, 'kahve'),
      mkTx('c2', 'Kahve', 5000, `${m0}-05`, 'kahve')
    ];
    const mainRes = insights.detectSpendingAnomalies({ transactions: mainData, monthKey: m0, asOfDay: 10 });
    assert.equal(mainRes.length, 1, `Only Market should be anomalous, got ${JSON.stringify(mainRes)}`);
    assert.equal(mainRes[0].categoryId, 'market');
    assert.equal(mainRes[0].currentAmount, 9000, 'Late-day current spending must be excluded by asOfDay=10');
    assert.equal(mainRes[0].baselineAmount, 3500, 'Late-day baseline spending must be excluded by cutoff day');
    assert.equal(mainRes[0].diff, 5500);
    assert.equal(mainRes[0].ratioPct, 157);
    assert.ok(!mainRes.some(a => a.categoryId === 'exp-kira'), 'Fixed categories must be excluded');
    assert.ok(!mainRes.some(a => a.categoryId === 'yemek'), 'Diff below minAmount (400 < 1000) must not flag');
    assert.ok(!mainRes.some(a => a.categoryId === 'kahve'), 'Only one baseline month must not flag');
    const customExcluded = insights.detectSpendingAnomalies({ transactions: medData, monthKey: m0, asOfDay: 10, excludeCategoryIds: ['kitap'] });
    assert.deepEqual(customExcluded, [], 'Caller excludeCategoryIds must be honored');
    const emptyExcluded = insights.detectSpendingAnomalies({
      transactions: [...medData, mkTx('kk1', 'Kira', 5000, `${m1}-05`, 'exp-kira'), mkTx('kk2', 'Kira', 5000, `${m2}-05`, 'exp-kira'), mkTx('kk3', 'Kira', 20000, `${m0}-05`, 'exp-kira')],
      monthKey: m0, asOfDay: 10, excludeCategoryIds: ['']
    });
    assert.deepEqual(emptyExcluded.map(a => a.categoryId).sort(), ['exp-kira', 'kitap'],
      'Non-empty excludeCategoryIds list replaces default exclusions; the UI must therefore merge its fixed ids with defaults');

    // A3) Threshold boundaries: exactly 1.6x is not an anomaly; above 1.6x with >= minAmount is
    const mkBoundary = curAmt => [
      mkTx('tb1', 'Sinir', 1000, `${m1}-05`, 'sinir'),
      mkTx('tb2', 'Sinir', 1000, `${m2}-05`, 'sinir'),
      mkTx('tb3', 'Sinir', curAmt, `${m0}-05`, 'sinir')
    ];
    assert.deepEqual(insights.detectSpendingAnomalies({ transactions: mkBoundary(1600), monthKey: m0, asOfDay: 10, minAmount: 0 }), [],
      'Exactly 1.6x must not be flagged as above normal');
    const justOver = insights.detectSpendingAnomalies({ transactions: mkBoundary(1601), monthKey: m0, asOfDay: 10 });
    assert.equal(justOver.length, 0, '1.601x with only 601 TL diff is below the default 1000 TL floor');
    const justOverLowFloor = insights.detectSpendingAnomalies({ transactions: mkBoundary(1601), monthKey: m0, asOfDay: 10, minAmount: 0 });
    assert.equal(justOverLowFloor.length, 1, '1.601x must flag when minAmount=0');
    const exactFloor = insights.detectSpendingAnomalies({ transactions: mkBoundary(2000), monthKey: m0, asOfDay: 10 });
    assert.equal(exactFloor.length, 1, 'Exactly +1000 TL over a 1000 TL median must flag (minAmount is inclusive)');
    assert.equal(exactFloor[0].diff, 1000);
    assert.deepEqual(insights.detectSpendingAnomalies({ transactions: mkBoundary(1999.99), monthKey: m0, asOfDay: 10 }), [],
      'A +999.99 TL diff (0.01 below minAmount) must not flag');
    assert.equal(insights.detectSpendingAnomalies({ transactions: mkBoundary(2000.01), monthKey: m0, asOfDay: 10 }).length, 1,
      'A +1000.01 TL diff must flag');
    const dayEdge = insights.detectSpendingAnomalies({
      transactions: [
        mkTx('de1', 'Kenar', 1000, `${m1}-01`, 'kenar'),
        mkTx('de2', 'Kenar', 1000, `${m2}-01`, 'kenar'),
        mkTx('de3', 'Kenar', 5000, `${m0}-01`, 'kenar'),
        mkTx('de4', 'Kenar', 5000, `${m0}-02`, 'kenar')
      ],
      monthKey: m0, asOfDay: 1
    });
    assert.equal(dayEdge.length, 1);
    assert.equal(dayEdge[0].currentAmount, 5000, 'asOfDay=1 must include day 1 and exclude day 2');
    assert.equal(dayEdge[0].referenceDay, 1);
    assert.deepEqual(insights.detectSpendingAnomalies({ transactions: medData, monthKey: m0, asOfDay: 10, lookbackMonths: 1 }), [],
      'lookbackMonths=1 leaves a single baseline month, so it must not flag');
    const twoMonthLookback = insights.detectSpendingAnomalies({ transactions: medData, monthKey: m0, asOfDay: 10, lookbackMonths: 2 });
    assert.equal(twoMonthLookback.length, 1);
    assert.equal(twoMonthLookback[0].baselineMonths, 2, 'lookbackMonths=2 must use exactly the two most recent baseline months');

    // A4) Past month compares full month; future month and malformed input return []
    const pastRes = insights.detectSpendingAnomalies({
      transactions: [
        mkTx('p1', 'Gecmis', 1000, `${m2}-05`, 'gecmis'),
        mkTx('p2', 'Gecmis', 1000, `${m3}-05`, 'gecmis'),
        mkTx('p3', 'Gecmis', 1000, `${m4}-05`, 'gecmis'),
        mkTx('p4', 'Gecmis', 5000, `${m1}-25`, 'gecmis')
      ],
      monthKey: m1
    });
    assert.equal(pastRes.length, 1, 'Completed past month must compare the full month');
    assert.equal(pastRes[0].referenceDay, daysIn(m1));
    assert.deepEqual(insights.detectSpendingAnomalies({ transactions: mainData, monthKey: ym(1) }), [], 'Future month must return []');
    assert.deepEqual(insights.detectSpendingAnomalies({ transactions: mainData, monthKey: '2026-13' }), [], 'Invalid monthKey must return []');
    assert.deepEqual(insights.detectSpendingAnomalies(), [], 'Empty options must return []');
    assert.deepEqual(insights.detectSpendingAnomalies({ transactions: [null, {}, { type: 'expense', amount: NaN, date: '2026-01-01' }], monthKey: m0 }), [],
      'Malformed transactions must not throw');
    assert.deepEqual(insights.detectSpendingAnomalies({ transactions: medData, monthKey: m0, asOfDay: 10, maxItems: 0 }), [], 'maxItems=0 must return []');
    assert.deepEqual(insights.detectSpendingAnomalies({ transactions: medData, monthKey: m0, asOfDay: 10, maxItems: -Infinity }), [], 'maxItems=-Infinity must return []');
    assert.equal(insights.detectSpendingAnomalies({ transactions: medData, monthKey: m0, asOfDay: 10, maxItems: 1 }).length, 1);

    // B) Live VM: Advisor anomaly strip only when anomalous, click jumps to expense transactions, Sade Mod investments disclosure
    const buildAnomalyState = (focusMode, withAnomaly) => ({
      settings: { userName: 'Anomali Test', currency: 'TRY', focusMode, monthlyIncomeTarget: 50000, palette: 'obsidian', annualInflationPct: 38 },
      activeProfileId: 'personal',
      profiles: [{ id: 'personal', name: 'Kisisel', type: 'personal' }, { id: 'business', name: 'Isletme', type: 'business' }],
      categories: [
        { id: 'exp-market', name: 'Market', type: 'expense', color: '#10B981', icon: 'cart', budget: 15000 },
        { id: 'exp-kira', name: 'Kira', type: 'expense', color: '#818CF8', icon: 'home', budget: 8000 },
        { id: 'exp-fatura', name: 'Faturalar', type: 'expense', color: '#F59E0B', icon: 'bolt', budget: 5000 },
        { id: 'exp-evil', name: '<img src=x onerror="window.__xss=9">Kotu Kategori', type: 'expense', color: '#F43F5E', icon: 'tag', budget: 1000 },
        { id: 'inc-maas', name: 'Maas', type: 'income', color: '#10B981', icon: 'cash', budget: 0 }
      ],
      wallets: [{ id: 'w-bank', name: 'Ana Hesap', type: 'bank', bankId: 'garanti', balance: 85000, currency: 'TRY', profileId: 'personal' }],
      cards: [{ id: 'cc-1', name: 'Garanti Bonus', bankId: 'garanti', limit: 60000, cutoffDay: 15, dueDay: 25, profileId: 'personal' }],
      installments: [],
      investments: [{ id: 'inv-1', name: 'Gram Altin', type: 'Gold', symbol: 'GRAM', qty: 2, avgCost: 3000, currentPrice: 3500, profileId: 'personal' }],
      savingsGoals: [],
      subscriptions: [], recurringBills: [], personalDebts: [],
      transactions: [
        { id: 'tx-sal', type: 'income', title: 'Maas', amount: 50000, categoryId: 'inc-maas', date: `${m0}-01`, method: 'Banka / Nakit', profileId: 'personal' },
        mkTx('am1', 'Market', 3000, `${m1}-${dayStr}`, 'exp-market'),
        mkTx('am2', 'Market', 4000, `${m2}-${dayStr}`, 'exp-market'),
        mkTx('am3', 'Market', 3500, `${m3}-${dayStr}`, 'exp-market'),
        mkTx('am4', 'Market', withAnomaly ? 9000 : 3200, `${m0}-${dayStr}`, 'exp-market'),
        mkTx('ak1', 'Kira', 5000, `${m1}-${dayStr}`, 'exp-kira'),
        mkTx('ak2', 'Kira', 5000, `${m2}-${dayStr}`, 'exp-kira'),
        mkTx('ak3', 'Kira', 5000, `${m3}-${dayStr}`, 'exp-kira'),
        mkTx('ak4', 'Kira', 20000, `${m0}-${dayStr}`, 'exp-kira'),
        mkTx('ae1', '<img src=x onerror="window.__xss=9">Kotu Kategori', 1000, `${m1}-${dayStr}`, 'exp-evil'),
        mkTx('ae2', '<img src=x onerror="window.__xss=9">Kotu Kategori', 1000, `${m2}-${dayStr}`, 'exp-evil'),
        mkTx('ae3', '<img src=x onerror="window.__xss=9">Kotu Kategori', 1000, `${m3}-${dayStr}`, 'exp-evil'),
        mkTx('ae4', '<img src=x onerror="window.__xss=9">Kotu Kategori', withAnomaly ? 6000 : 1000, `${m0}-${dayStr}`, 'exp-evil')
      ],
      isSampleData: false,
      _updatedAt: Date.now()
    });
    const liveRatesSeed = JSON.stringify({ updatedAt: Date.now(), rates: { USD: 41.2, EUR: 44.8, GBP: 52.1, GRAM: 3650, CEYREK: 5968 } });
    const wwwHtml = fs.readFileSync(WWW_INDEX_PATH, 'utf8');
    for (const [label, sourceContent] of [['kisisel_muhasebe.html', html], ['www/index.html', wwwHtml]]) {
      assert.ok(sourceContent.includes('spendingAnomalyStrip') && sourceContent.includes('v8SimpleInvestExtrasDisclosure'),
        `${label}: missing wave 2 anomaly/investment markup`);
      const env = createFakeBrowser(sourceContent, {
        onLine: false, innerWidth: 390, innerHeight: 844,
        initialLocalStorage: { butcepro_live_rates_v1: liveRatesSeed, butcepro_state_v4: JSON.stringify(buildAnomalyState(true, true)) }
      });
      try {
        const doc = env.document;
        doc.querySelector('[data-view="advisor"]').click();
        doc.querySelector('#advisorSubTabs [data-advisor-tab="health"]').click();
        const strip = doc.getElementById('spendingAnomalyStrip');
        assert.ok(strip, `${label}: #spendingAnomalyStrip must render when anomalies exist`);
        const stripText = strip.textContent || '';
        assert.ok(stripText.includes('Market') && stripText.includes('9.000') && stripText.includes('3.500') && stripText.includes('+%157'),
          `${label}: anomaly strip must show Market 9.000 vs 3.500 median (+157%), got: ${stripText}`);
        assert.ok(!stripText.includes('Kira'), `${label}: fixed Kira category must not appear in anomaly strip`);
        assert.equal(strip.querySelectorAll('img').length, 0, `${label}: malicious category name must not inject <img> in anomaly strip`);
        assert.equal([...strip.querySelectorAll('*')].filter(el => el.hasAttribute && el.hasAttribute('onerror')).length, 0,
          `${label}: anomaly strip must contain no parsed onerror attribute`);
        assert.ok(stripText.includes('Kotu Kategori'), `${label}: escaped malicious category name must stay readable text`);
        assert.equal(env.window.__xss, undefined, `${label}: inline handler must not run in anomaly strip`);
        const txBtn = strip.querySelector('[data-anomaly-show-tx="expense"]');
        assert.ok(txBtn, `${label}: anomaly strip missing İşlemleri Gör action`);
        txBtn.click();
        assert.ok(doc.getElementById('txTypeQuickTabs'), `${label}: anomaly action must land on Transactions view`);
        assert.ok(!doc.getElementById('spendingAnomalyStrip'), `${label}: anomaly strip must disappear after leaving Advisor`);

        // Sade Mod investments: market row collapses into closed disclosure while focus mode is ON
        doc.querySelector('[data-view="investments"]').click();
        const invDisc = doc.getElementById('v8SimpleInvestExtrasDisclosure');
        assert.ok(invDisc, `${label}: Sade Mod must render #v8SimpleInvestExtrasDisclosure on investments`);
        assert.ok(!invDisc.open, `${label}: #v8SimpleInvestExtrasDisclosure must start closed`);
        assert.ok(invDisc.querySelector('#v7MiniMarketsRow'), `${label}: market row must live inside the Sade Mod disclosure`);
        assert.ok(doc.getElementById('v7SavingsUnifiedCard') && !invDisc.querySelector('#v7SavingsUnifiedCard'),
          `${label}: Birikimlerim card must stay visible outside the disclosure`);
        assert.ok(doc.querySelectorAll('[data-inv-panel="portfolio"] #v7MiniMarketsRow').length === 1,
          `${label}: #v7MiniMarketsRow must exist exactly once`);

        // Turning Sade Mod OFF restores the unwrapped market row
        doc.getElementById('focusModeToggleBtn').click();
        assert.ok(!doc.getElementById('v8SimpleInvestExtrasDisclosure'),
          `${label}: Sade Mod OFF must remove #v8SimpleInvestExtrasDisclosure`);
        assert.ok(doc.querySelector('[data-inv-panel="portfolio"] #v7MiniMarketsRow'),
          `${label}: Sade Mod OFF must show #v7MiniMarketsRow directly in Varliklarim`);
      } finally {
        env.cleanup();
      }

      // No anomaly -> no strip
      const envClean = createFakeBrowser(sourceContent, {
        onLine: false, innerWidth: 390, innerHeight: 844,
        initialLocalStorage: { butcepro_live_rates_v1: liveRatesSeed, butcepro_state_v4: JSON.stringify(buildAnomalyState(false, false)) }
      });
      try {
        envClean.document.querySelector('[data-view="advisor"]').click();
        envClean.document.querySelector('#advisorSubTabs [data-advisor-tab="health"]').click();
        assert.ok(!envClean.document.getElementById('spendingAnomalyStrip'),
          `${label}: anomaly strip must not render when there is no unusual spending`);
        envClean.document.querySelector('[data-view="investments"]').click();
        assert.ok(!envClean.document.getElementById('v8SimpleInvestExtrasDisclosure'),
          `${label}: non-simple mode must not wrap investments market row`);
      } finally {
        envClean.cleanup();
      }
    }

    // C) Performance smoke: 10k mixed transactions should stay fast in the browser-side engine
    const perfTxs = [];
    for (let i = 0; i < 10000; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - (i % 6), 1 + (i % 9));
      perfTxs.push(mkTx(`perf-${i}`, 'Kategori', 10 + (i % 100), `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`, `cat-${i % 25}`));
    }
    const p0 = performance.now();
    const perfRes = insights.detectSpendingAnomalies({ transactions: perfTxs, monthKey: m0 });
    const perfMs = performance.now() - p0;
    assert.ok(Array.isArray(perfRes) && perfMs < 300, `10k anomaly scan must finish under 300ms, got ${perfMs.toFixed(1)}ms`);

    return 'Harcama Anomalisi (#spendingAnomalyStrip: ayni gun araligi, medyan, sabit giderler haric, 1.6x/1.000 TL, en fazla 2, XSS guvenli, Islemleri Gor) + Sade Mod Birikim (#v8SimpleInvestExtrasDisclosure) + 10k performans dogrulandi';
  });

  // 56. Test #56 - 16 Aralik 2026 Yillik Karsilastirma guncellemesi
  await record('Yillik Karsilastirma guncellemesi - Gecen Yilla Ayni Donem & Anomali Iyilestirmeleri', async () => {
    const insightsPath = path.join(ROOT_DIR, 'src', 'core', 'vardenk-insights.mjs');
    const insights = await import(pathToFileURL(insightsPath).href);
    assert.equal(typeof insights.compareYearlyTotals, 'function', 'VardenkInsights.compareYearlyTotals export missing');
    const insightsSrc = fs.readFileSync(insightsPath, 'utf8');
    assert.equal(findDisallowedEmojis(insightsSrc).length, 0, 'vardenk-insights.mjs must keep 0 emojis after yearly comparison');

    const pad2 = n => String(n).padStart(2, '0');
    const mkTx = (id, type, title, amount, date, extra = {}) => ({ id, type, title, amount, date, ...extra });
    const Y = 2031, PY = 2030;
    const cmpData = [
      mkTx('c1', 'income', 'Maas', 100000, `${PY}-01-05`, { categoryId: 'inc-maas' }),
      mkTx('c2', 'expense', 'Market', 30000, `${PY}-01-10`, { categoryId: 'exp-market' }),
      mkTx('c3', 'expense', 'Kira', 20000, `${PY}-01-12`, { categoryId: 'exp-kira' }),
      mkTx('c4', 'expense', 'Market', 40000, `${PY}-08-10`, { categoryId: 'exp-market' }),
      mkTx('c5', 'income', 'Maas', 150000, `${Y}-01-05`, { categoryId: 'inc-maas' }),
      mkTx('c6', 'expense', 'Market', 60000, `${Y}-01-10`, { categoryId: 'exp-market' }),
      mkTx('c7', 'expense', 'Kira', 20000, `${Y}-01-12`, { categoryId: 'exp-kira' }),
      mkTx('c8', 'expense', 'Market', 10000, `${Y}-08-10`, { categoryId: 'exp-market' }),
      mkTx('c9', 'expense', 'Gecersiz', 99999, `${Y}-02-30`, { categoryId: 'exp-market' }),
      mkTx('c10', 'expense', 'Sifir', 0, `${Y}-01-15`, { categoryId: 'exp-market' }),
      { id: 'c11', type: 'expense', title: 'Bozuk', amount: NaN, date: `${Y}-01-15`, categoryId: 'exp-market' }
    ];
    const cmp = insights.compareYearlyTotals({ transactions: cmpData, year: Y, throughMonth: 1 });
    assert.equal(cmp.year, Y);
    assert.equal(cmp.previousYear, PY);
    assert.equal(cmp.throughMonth, 1);
    assert.equal(cmp.hasCurrentData, true);
    assert.equal(cmp.hasPreviousData, true);
    assert.deepEqual(cmp.current, { income: 150000, expense: 80000, net: 70000, savingsRate: 47, txCount: 3 });
    assert.deepEqual(cmp.previous, { income: 100000, expense: 50000, net: 50000, savingsRate: 50, txCount: 3 });
    assert.equal(cmp.delta.income, 50000);
    assert.equal(cmp.delta.expense, 30000);
    assert.equal(cmp.delta.net, 20000);
    assert.equal(cmp.delta.savingsRate, -3);
    assert.equal(cmp.delta.incomePct, 50);
    assert.equal(cmp.delta.expensePct, 60);
    assert.deepEqual(cmp.categories.map(c => c.categoryId), ['exp-market', 'exp-kira']);
    assert.equal(cmp.categories[0].currentAmount, 60000);
    assert.equal(cmp.categories[0].previousAmount, 30000);
    assert.equal(cmp.categories[0].diff, 30000);
    assert.equal(cmp.categories[0].changePct, 100);
    assert.equal(cmp.categories[1].diff, 0);
    assert.equal(cmp.categories[1].changePct, 0);
    const cmpFull = insights.compareYearlyTotals({ transactions: cmpData, year: Y, throughMonth: 12 });
    assert.equal(cmpFull.current.expense, 90000, 'throughMonth=12 must include August');
    assert.equal(cmpFull.current.net, 60000);
    assert.equal(cmpFull.previous.expense, 90000);
    assert.equal(cmpFull.previous.net, 10000);
    const onlyCur = insights.compareYearlyTotals({
      transactions: [mkTx('oc1', 'income', 'Maas', 5000, `${Y}-02-01`), mkTx('oc2', 'expense', 'Market', 1000, `${Y}-02-02`, { categoryId: 'exp-market' })],
      year: Y
    });
    assert.equal(onlyCur.hasPreviousData, false);
    assert.equal(onlyCur.hasCurrentData, true);
    assert.equal(onlyCur.delta.incomePct, null, 'incomePct must be null without previous income');
    assert.equal(onlyCur.delta.expensePct, null, 'expensePct must be null without previous expense');
    const negNet = insights.compareYearlyTotals({
      transactions: [mkTx('nn1', 'income', 'Az', 1000, `${Y}-01-01`), mkTx('nn2', 'expense', 'Cok', 3000, `${Y}-01-02`, { categoryId: 'exp-market' })],
      year: Y
    });
    assert.equal(negNet.current.net, -2000);
    assert.equal(negNet.current.savingsRate, -200);
    assert.deepEqual(insights.compareYearlyTotals(), {
      year: new Date().getFullYear(), previousYear: new Date().getFullYear() - 1, throughMonth: 12,
      hasCurrentData: false, hasPreviousData: false,
      current: { income: 0, expense: 0, net: 0, savingsRate: 0, txCount: 0 },
      previous: { income: 0, expense: 0, net: 0, savingsRate: 0, txCount: 0 },
      delta: { income: 0, expense: 0, net: 0, savingsRate: 0, incomePct: null, expensePct: null },
      categories: []
    }, 'Empty compareYearlyTotals must return a safe zero summary');
    const badYear = insights.compareYearlyTotals({ transactions: [mkTx('by1', 'expense', 'X', 100, '2040-03-01', { categoryId: 'exp-market' }), { type: 'expense', amount: 1e308, date: '2040-03-02' }], year: 'bozuk', throughMonth: 99 });
    assert.equal(badYear.year, 2040, 'Invalid year must fall back to the latest valid transaction year');
    assert.equal(badYear.throughMonth, 12, 'Invalid throughMonth must fall back to 12');
    assert.equal(badYear.current.expense, 100, 'Overflow and malformed amounts must be ignored');
    const perfTxs = [];
    for (let i = 0; i < 10000; i++) {
      const yy = i % 2 === 0 ? Y : PY;
      perfTxs.push(mkTx(`py-${i}`, i % 5 === 0 ? 'income' : 'expense', 'Kalem', 10 + (i % 500), `${yy}-${pad2(1 + (i % 12))}-${pad2(1 + (i % 9))}`, { categoryId: `cat-${i % 20}` }));
    }
    const p0 = performance.now();
    const perfCmp = insights.compareYearlyTotals({ transactions: perfTxs, year: Y, throughMonth: 12 });
    const perfMs = performance.now() - p0;
    assert.ok(perfCmp.categories.length > 0 && perfMs < 100, `10k yearly comparison must finish under 100ms, got ${perfMs.toFixed(1)}ms`);

    // B) Live VM: Planning > Yearly comparison card
    const now = new Date();
    const cy = now.getFullYear(), py = cy - 1;
    const mkBaseState = (transactions, categories) => ({
      settings: { userName: 'Yillik Test', currency: 'TRY', focusMode: false, monthlyIncomeTarget: 50000, palette: 'obsidian', annualInflationPct: 38 },
      activeProfileId: 'personal',
      profiles: [{ id: 'personal', name: 'Kisisel', type: 'personal' }, { id: 'business', name: 'Isletme', type: 'business' }],
      categories: categories || [
        { id: 'exp-market', name: 'Market', type: 'expense', color: '#10B981', icon: 'cart', budget: 15000 },
        { id: 'exp-kira', name: 'Kira', type: 'expense', color: '#818CF8', icon: 'home', budget: 8000 },
        { id: 'inc-maas', name: 'Maas', type: 'income', color: '#10B981', icon: 'cash', budget: 0 }
      ],
      wallets: [{ id: 'w-bank', name: 'Ana Hesap', type: 'bank', bankId: 'garanti', balance: 50000, currency: 'TRY', profileId: 'personal' }],
      cards: [], installments: [], investments: [], savingsGoals: [], subscriptions: [], recurringBills: [], personalDebts: [],
      transactions, isSampleData: false, _updatedAt: Date.now()
    });
    const yearlyTxs = [
      { id: 'yt1', type: 'income', title: 'Maas', amount: 100000, categoryId: 'inc-maas', date: `${py}-01-05`, method: 'Banka', profileId: 'personal' },
      { id: 'yt2', type: 'expense', title: 'Market', amount: 30000, categoryId: 'exp-market', date: `${py}-01-10`, method: 'Kredi Karti', profileId: 'personal' },
      { id: 'yt3', type: 'expense', title: 'Kira', amount: 20000, categoryId: 'exp-kira', date: `${py}-01-12`, method: 'Havale', profileId: 'personal' },
      { id: 'yt4', type: 'income', title: 'Maas', amount: 150000, categoryId: 'inc-maas', date: `${cy}-01-05`, method: 'Banka', profileId: 'personal' },
      { id: 'yt5', type: 'expense', title: 'Market', amount: 60000, categoryId: 'exp-market', date: `${cy}-01-10`, method: 'Kredi Karti', profileId: 'personal' },
      { id: 'yt6', type: 'expense', title: 'Kira', amount: 20000, categoryId: 'exp-kira', date: `${cy}-01-12`, method: 'Havale', profileId: 'personal' }
    ];
    const liveRatesSeed = JSON.stringify({ updatedAt: Date.now(), rates: { USD: 41.2, EUR: 44.8, GBP: 52.1, GRAM: 3650, CEYREK: 5968 } });
    const htmlSources = [['kisisel_muhasebe.html', html]];
    if (fs.existsSync(WWW_INDEX_PATH)) htmlSources.push(['www/index.html', fs.readFileSync(WWW_INDEX_PATH, 'utf8')]);
    for (const [label, sourceContent] of htmlSources) {
      assert.ok(sourceContent.includes('yearlyComparisonCard') && sourceContent.includes('compareYearlyTotals'),
        `${label}: missing yearly comparison markup or compareYearlyTotals`);
      const env = createFakeBrowser(sourceContent, {
        onLine: false, innerWidth: 390, innerHeight: 844,
        initialLocalStorage: { butcepro_live_rates_v1: liveRatesSeed, butcepro_state_v4: JSON.stringify(mkBaseState(yearlyTxs)) }
      });
      try {
        const doc = env.document;
        doc.querySelector('[data-view="planning"]').click();
        doc.querySelector('[data-plan-tab="yearly"]').click();
        const card = doc.getElementById('yearlyComparisonCard');
        assert.ok(card, `${label}: #yearlyComparisonCard must render when previous year has data`);
        const cardTxt = card.textContent || '';
        for (const expected of [`${cy}`, `${py} ile karşılaştırma`, '150.000', '100.000', '80.000', '50.000', '70.000', '+%50', '+%60', 'Tasarruf oranı %47', 'geçen yıl %50', '-3 puan', 'En çok artan gider', 'Market', '+30.000']) {
          assert.ok(cardTxt.includes(expected), `${label}: #yearlyComparisonCard missing "${expected}", got: ${cardTxt.slice(0, 500)}`);
        }
        assert.ok(doc.getElementById('yearlySavingsRateBadge'), `${label}: missing #yearlySavingsRateBadge`);
        assert.ok(doc.getElementById('toggleYearlyTableBtn'), `${label}: yearly table toggle must remain after adding the comparison card`);
      } finally {
        env.cleanup();
      }
      const envNoPrev = createFakeBrowser(sourceContent, {
        onLine: false, innerWidth: 390, innerHeight: 844,
        initialLocalStorage: { butcepro_live_rates_v1: liveRatesSeed, butcepro_state_v4: JSON.stringify(mkBaseState(yearlyTxs.filter(t => !t.date.startsWith(String(py))))) }
      });
      try {
        envNoPrev.document.querySelector('[data-view="planning"]').click();
        envNoPrev.document.querySelector('[data-plan-tab="yearly"]').click();
        assert.ok(!envNoPrev.document.getElementById('yearlyComparisonCard'),
          `${label}: yearly comparison card must stay hidden when previous year has no data`);
      } finally {
        envNoPrev.cleanup();
      }
    }

    // C) Live VM: anomaly action resets stale tx filters; fixed categories are merged with defaults and Turkish İ is folded
    {
      const dayStr = String(Math.min(now.getDate(), 9)).padStart(2, '0');
      const ym = off => { const d = new Date(now.getFullYear(), now.getMonth() + off, 1); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`; };
      const a0 = ym(0), a1 = ym(-1), a2 = ym(-2), a3 = ym(-3);
      const anomalyCats = [
        { id: 'exp-market', name: 'Market', type: 'expense', color: '#10B981', icon: 'cart', budget: 15000 },
        { id: 'ozel-sabit', name: 'KİRA', type: 'expense', color: '#818CF8', icon: 'home', budget: 8000 },
        { id: 'exp-taksit', name: 'Taksitler', type: 'expense', color: '#FB923C', icon: 'credit-card', budget: 5000 },
        { id: 'inc-maas', name: 'Maas', type: 'income', color: '#10B981', icon: 'cash', budget: 0 }
      ];
      const anomalyTxs = [
        { id: 'ax0', type: 'income', title: 'Maas', amount: 50000, categoryId: 'inc-maas', date: `${a0}-01`, method: 'Banka', profileId: 'personal' },
        mkTx('ax1', 'expense', 'Market', 3000, `${a1}-${dayStr}`, { categoryId: 'exp-market', method: 'Kredi Karti', profileId: 'personal' }),
        mkTx('ax2', 'expense', 'Market', 4000, `${a2}-${dayStr}`, { categoryId: 'exp-market', method: 'Kredi Karti', profileId: 'personal' }),
        mkTx('ax3', 'expense', 'Market', 3500, `${a3}-${dayStr}`, { categoryId: 'exp-market', method: 'Kredi Karti', profileId: 'personal' }),
        mkTx('ax4', 'expense', 'Market', 9000, `${a0}-${dayStr}`, { categoryId: 'exp-market', method: 'Kredi Karti', profileId: 'personal' }),
        mkTx('ak1', 'expense', 'KİRA', 5000, `${a1}-${dayStr}`, { categoryId: 'ozel-sabit', method: 'Havale', profileId: 'personal' }),
        mkTx('ak2', 'expense', 'KİRA', 5000, `${a2}-${dayStr}`, { categoryId: 'ozel-sabit', method: 'Havale', profileId: 'personal' }),
        mkTx('ak3', 'expense', 'KİRA', 5000, `${a3}-${dayStr}`, { categoryId: 'ozel-sabit', method: 'Havale', profileId: 'personal' }),
        mkTx('ak4', 'expense', 'KİRA', 20000, `${a0}-${dayStr}`, { categoryId: 'ozel-sabit', method: 'Havale', profileId: 'personal' }),
        mkTx('at1', 'expense', 'Taksit', 1000, `${a1}-${dayStr}`, { categoryId: 'exp-taksit', method: 'Kredi Karti', profileId: 'personal' }),
        mkTx('at2', 'expense', 'Taksit', 1000, `${a2}-${dayStr}`, { categoryId: 'exp-taksit', method: 'Kredi Karti', profileId: 'personal' }),
        mkTx('at3', 'expense', 'Taksit', 1000, `${a3}-${dayStr}`, { categoryId: 'exp-taksit', method: 'Kredi Karti', profileId: 'personal' }),
        mkTx('at4', 'expense', 'Taksit', 15000, `${a0}-${dayStr}`, { categoryId: 'exp-taksit', method: 'Kredi Karti', profileId: 'personal' })
      ];
      const env = createFakeBrowser(html, {
        onLine: false, innerWidth: 390, innerHeight: 844,
        initialLocalStorage: { butcepro_live_rates_v1: liveRatesSeed, butcepro_state_v4: JSON.stringify(mkBaseState(anomalyTxs, anomalyCats)) }
      });
      try {
        const doc = env.document;
        doc.querySelector('[data-view="transactions"]').click();
        const catSel = doc.getElementById('filterCat');
        assert.ok(catSel, 'anomaly reset: #filterCat missing in transactions view');
        catSel.value = 'inc-maas';
        catSel.dispatchEvent(new env.window.Event('change', { bubbles: true }));
        doc.querySelector('[data-view="advisor"]').click();
        doc.querySelector('#advisorSubTabs [data-advisor-tab="health"]').click();
        const strip = doc.getElementById('spendingAnomalyStrip');
        assert.ok(strip, 'anomaly reset: strip must render');
        const stripTxt = strip.textContent || '';
        assert.ok(stripTxt.includes('Market') && stripTxt.includes('+%157'), 'anomaly reset: Market anomaly missing');
        assert.ok(!stripTxt.includes('KİRA') && !stripTxt.includes('Taksit'), 'anomaly reset: Turkish İ fixed category and default exp-taksit must be excluded');
        strip.querySelector('[data-anomaly-show-tx="expense"]').click();
        assert.equal(doc.getElementById('filterCat').value, 'all', 'anomaly reset: stale category filter must be cleared');
        const listTxt = doc.querySelector('.bp-stmt-list')?.textContent || '';
        assert.ok(listTxt.includes('Market'), 'anomaly reset: Market expenses must be visible after the jump (got: ' + listTxt.slice(0, 200) + ')');
        assert.ok(!listTxt.includes('Maas'), 'anomaly reset: income rows must not appear in expense jump');
      } finally {
        env.cleanup();
      }
    }

    return 'Yillik Karsilastirma (#yearlyComparisonCard ayni donem, compareYearlyTotals) + anomali Islemleri Gor filtre sifirlama + sabit kategori birlestirme/Turkce I + 10k performans dogrulandi';
  });

  console.log(`\n=== QA Summary: ${results.length - failures}/${results.length} passed ===`);
  if (failures > 0) {
    process.exitCode = 1;
  }
}

main().catch(err => {
  console.error('[FATAL]', err);
  process.exit(1);
});
