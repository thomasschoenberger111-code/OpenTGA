// OpenTGA native: small host layer between the engine/editor scripts and the C++ program (main.cpp).
// There is no browser here. It provides: a light element tree for panels (drawn by C++ with Dear ImGui),
// a 2D drawing recorder (drawn with NanoVG/OpenGL), a thin GL interface for the 3D view, files, timers.
'use strict';
globalThis.window = globalThis;
globalThis.self = globalThis;
const __voids = new Set(['input', 'br', 'hr', 'img', 'meta', 'link', 'path', 'rect', 'circle', 'line', 'ellipse', 'polyline', 'polygon', 'stop', 'use']);
const __ents = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: '\u00a0', apos: "'" };
const __dec = s => s.includes('&') ? s.replace(/&(#?\w+);/g, (m, e) => __ents[e] ?? (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : m)) : s;
let __uid = 0, __ver = 0;
const __byId = new Map(), __nodes = new Map();
const __camel = k => k.replace(/-([a-z])/g, (_, c) => c.toUpperCase()), __kebab = k => k.replace(/[A-Z]/g, c => '-' + c.toLowerCase());
function __touch(el) { const v = ++__ver; for (let e = el; e; e = e.parentNode) e._v = v; }

class El {
  constructor(tag) { this.tagName = tag.toUpperCase(); this.tag = tag; this.attrs = {}; this.childNodes = []; this.parentNode = null; this._uid = ++__uid; this._v = 0; this._l = null; this._cls = new Set(); this.scrollTop = 0; this.scrollLeft = 0; this._rect = null; }
  get id() { return this.attrs.id || ''; } set id(v) { this.setAttribute('id', v); }
  get className() { return [...this._cls].join(' '); } set className(v) { this._cls = new Set(String(v).split(/\s+/).filter(Boolean)); __touch(this); }
  get classList() { const s = this._cls, el = this; return {
    add(...a) { for (const c of a) if (!s.has(c)) { s.add(c); __touch(el); } }, remove(...a) { for (const c of a) if (s.delete(c)) __touch(el); },
    toggle(c, f) { const on = f === undefined ? !s.has(c) : !!f; if (on !== s.has(c)) { on ? s.add(c) : s.delete(c); __touch(el); } return on; }, contains: c => s.has(c) }; }
  get dataset() { return this._ds || (this._ds = new Proxy(this, { get: (t, k) => typeof k === 'string' ? t.attrs['data-' + __kebab(k)] : undefined, set: (t, k, v) => { t.setAttribute('data-' + __kebab(k), String(v)); return true; } })); }
  get style() { return this._st || (this._st = new Proxy(this, { get: (t, k) => k === 'setProperty' ? (p, v) => __setStyle(t, p, v) : (__style(t)[__kebab(k)] ?? ''), set: (t, k, v) => { __setStyle(t, __kebab(k), v); return true; } })); }
  getAttribute(k) { return k === 'class' ? this.className : (this.attrs[k] ?? null); }
  hasAttribute(k) { return k in this.attrs; }
  setAttribute(k, v) { v = String(v); if (k === 'class') { this.className = v; return; } if (k === 'id') __byId.set(v, this); if (k === 'style') this._sc = null; this.attrs[k] = v; __touch(this); }
  removeAttribute(k) { delete this.attrs[k]; __touch(this); }
  get hidden() { return 'hidden' in this.attrs; } set hidden(v) { if (!!v === this.hidden) return; if (v) this.attrs.hidden = ''; else delete this.attrs.hidden; __touch(this); }
  get disabled() { return 'disabled' in this.attrs; } set disabled(v) { if (!!v === this.disabled) return; if (v) this.attrs.disabled = ''; else delete this.attrs.disabled; __touch(this); }
  get checked() { return this._chk ?? ('checked' in this.attrs); } set checked(v) { this._chk = !!v; __touch(this); }
  get type() { return this.attrs.type || (this.tag === 'input' ? 'text' : ''); } set type(v) { this.setAttribute('type', v); }
  get title() { return this.attrs.title || ''; } set title(v) { this.setAttribute('title', v); }
  get options() { return this.querySelectorAll('option'); }
  get value() {
    if (this.tag === 'select') { const o = this.options; if (this._val !== undefined && o.some(q => q.value === this._val)) return this._val; const s = o.find(q => 'selected' in q.attrs) || o[0]; return s ? s.value : ''; }
    if (this.tag === 'option') return this.attrs.value ?? this.textContent;
    if (this.tag === 'textarea') return this._val ?? this.textContent;
    return this._val ?? this.attrs.value ?? '';
  }
  set value(v) { v = String(v); if (this._val === v && this.tag !== 'input') return; this._val = v; this._vv = (this._vv || 0) + 1; __touch(this); }
  get min() { return this.attrs.min; } set min(v) { this.setAttribute('min', v); } get max() { return this.attrs.max; } set max(v) { this.setAttribute('max', v); }
  get children() { return this.childNodes.filter(c => c.tag); }
  get firstElementChild() { return this.children[0] || null; }
  get textContent() { let s = ''; for (const c of this.childNodes) s += c.tag ? c.textContent : c.text; return s; }
  set textContent(v) { v = String(v ?? ''); if (this.childNodes.length === 1 && !this.childNodes[0].tag && this.childNodes[0].text === v) return; __drop(this); this.childNodes = v ? [{ text: v, parentNode: this }] : []; __touch(this); }
  get innerHTML() { return this._html ?? ''; }
  set innerHTML(h) { h = String(h); __drop(this); this.childNodes = []; this._html = h; this._val = this.tag === 'select' ? undefined : this._val; __parse(h, this); __touch(this); }
  insertAdjacentHTML(_, h) { __parse(h, this); __touch(this); }
  appendChild(c) { if (c.parentNode) c.remove(); c.parentNode = this; this.childNodes.push(c); __touch(this); return c; }
  remove() { const p = this.parentNode; if (p) { p.childNodes = p.childNodes.filter(c => c !== this); this.parentNode = null; __touch(p); } }
  matches(sel) { return __sel(sel).some(ch => __match(this, ch, ch.length - 1)); }
  closest(sel) { for (let e = this; e && e.tag; e = e.parentNode) if (e.matches(sel)) return e; return null; }
  querySelectorAll(sel) { const L = __sel(sel), out = []; (function w(e) { for (const c of e.childNodes) if (c.tag) { if (L.some(ch => __match(c, ch, ch.length - 1))) out.push(c); w(c); } })(this); return out; }
  querySelector(sel) { const m = /^#([\w-]+)$/.exec(sel); if (m) { const e = __byId.get(m[1]); if (e && __inDoc(e)) return e; return null; } return this.querySelectorAll(sel)[0] || null; }
  addEventListener(t, f) { (this._l || (this._l = {})); (this._l[t] || (this._l[t] = [])).push(f); }
  removeEventListener(t, f) { if (this._l && this._l[t]) this._l[t] = this._l[t].filter(q => q !== f); }
  dispatchEvent(ev) { ev.target = ev.target || this; for (let e = this; e; e = e.parentNode) { ev.currentTarget = e; __fire(e, ev); if (ev._stop || ev.bubbles === false) break; if (!e.parentNode && e !== document && e._root) __fire(document, ev); } return !ev.defaultPrevented; }
  click() {
    if (this.id === 'fileIn') { const f = native.openDialog(this.attrs.accept || this.accept || ''); if (f) { const F = new File([new Uint8Array(f.data)], f.name); F.path = f.path; this.files = [F]; __curPath = /\.json$/i.test(f.name) ? f.path : __curPath; this.dispatchEvent(new Event('change')); } return; }
    if (this.disabled) return; this.dispatchEvent(new Event('click'));
  }
  focus() { native.focus(this._uid); } blur() {} select() {} scrollIntoView() { native.scrollTo(this._uid); } setPointerCapture() {} releasePointerCapture() {}
  getBoundingClientRect() { const r = this._rect || [0, 0, this.tag === 'canvas' ? 320 : 0, this.tag === 'canvas' ? 190 : 0]; return { left: r[0], top: r[1], x: r[0], y: r[1], width: r[2], height: r[3], right: r[0] + r[2], bottom: r[1] + r[3] }; }
  get clientWidth() { return this.getBoundingClientRect().width; } get clientHeight() { return this.getBoundingClientRect().height; } get offsetWidth() { return this.clientWidth; } get offsetHeight() { return this.clientHeight; }
  // canvas
  getContext(kind) { if (kind === '2d') return this._ctx || (this._ctx = new Ctx2D(this)); return kind === 'webgl' ? (this._gl || (this._gl = __makeGL())) : null; }
  get width() { return this._w || 0; } set width(v) { this._w = v; if (this._ctx) this._ctx._reset(); } get height() { return this._h || 0; } set height(v) { this._h = v; if (this._ctx) this._ctx._reset(); }
  toBlob(cb) { const png = native.canvasPNG(this._ctx._buf(), this._ctx.strs, this._w, this._h); cb(new Blob([new Uint8Array(png)], { type: 'image/png' })); }
}
function __style(el) { if (!el._sc) { el._sc = {}; for (const p of (el.attrs.style || '').split(';')) { const i = p.indexOf(':'); if (i > 0) el._sc[p.slice(0, i).trim()] = p.slice(i + 1).trim(); } } return el._sc; }
function __setStyle(el, k, v) { const s = __style(el); if (s[k] === String(v)) return; s[k] = String(v); el.attrs.style = Object.entries(s).map(([a, b]) => a + ':' + b).join(';'); __touch(el); }
function __inDoc(e) { while (e.parentNode) e = e.parentNode; return !!e._root; }
function __drop(el) { for (const c of el.childNodes) if (c.tag) { __nodes.delete(c._uid); if (c.attrs.id && __byId.get(c.attrs.id) === c) __byId.delete(c.attrs.id); __drop(c); } }
function __fire(e, ev) { const h = e['on' + ev.type]; if (typeof h === 'function') h.call(e, ev); if (e._l && e._l[ev.type]) for (const f of e._l[ev.type].slice()) { f.call(e, ev); if (ev._now) break; } }
class Event { constructor(type, o) { this.type = type; this.bubbles = true; Object.assign(this, o || {}); } preventDefault() { this.defaultPrevented = true; } stopPropagation() { this._stop = true; } stopImmediatePropagation() { this._stop = this._now = true; } }
globalThis.Event = Event;
const __reTag = /<!--[\s\S]*?-->|<\/([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>|<!DOCTYPE[^>]*>/g, __reAt = /([^\s=\/"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
function __parse(h, root) {
  let cur = root, last = 0, m; __reTag.lastIndex = 0;
  const text = s => { if (s && (s.trim() || (s === ' ' && cur.childNodes.length))) cur.childNodes.push({ text: __dec(s.replace(/\s+/g, cur.tag === 'textarea' ? '$&' : ' ')), parentNode: cur }); };
  while ((m = __reTag.exec(h))) {
    text(h.slice(last, m.index)); last = __reTag.lastIndex;
    if (m[1]) { const t = m[1].toLowerCase(); let e = cur; while (e !== root && e.tag !== t) e = e.parentNode; if (e !== root) cur = e.parentNode; }
    else if (m[2]) {
      const tag = m[2].toLowerCase(), el = new El(tag); let a; __reAt.lastIndex = 0; const src = m[3];
      while ((a = __reAt.exec(src))) { const k = a[1], v = __dec(a[2] ?? a[3] ?? a[4] ?? ''); if (k === 'class') el._cls = new Set(v.split(/\s+/).filter(Boolean)); else { el.attrs[k] = v; if (k === 'id') __byId.set(v, el); } }
      if ((tag === 'li' || tag === 'option' || tag === 'tr') && cur.tag === tag) cur = cur.parentNode;
      el.parentNode = cur; cur.childNodes.push(el); __nodes.set(el._uid, el);
      if (tag === 'style' || tag === 'script') { const end = h.indexOf('</' + tag, last); last = __reTag.lastIndex = end < 0 ? h.length : end; cur = el; } else if (!__voids.has(tag) && !/\/\s*$/.test(src)) cur = el;
    }
  }
  text(h.slice(last));
}
const __selC = new Map();
function __sel(s) {
  let r = __selC.get(s); if (r) return r;
  r = s.split(',').map(p => p.trim().split(/\s+/).map(c => { const o = { tag: null, id: null, cls: [], at: [] };
    c.replace(/^[a-zA-Z][\w-]*/, t => { o.tag = t.toLowerCase(); return ''; }).replace(/#([\w-]+)|\.([\w-]+)|\[([\w-]+)(?:="?([^"\]]*)"?)?\]/g, (_, id, cl, an, av) => { if (id) o.id = id; else if (cl) o.cls.push(cl); else o.at.push([an, av]); return ''; }); return o; }));
  __selC.set(s, r); return r;
}
function __match(e, ch, i) {
  const o = ch[i]; if ((o.tag && e.tag !== o.tag) || (o.id && e.attrs.id !== o.id)) return false;
  for (const c of o.cls) if (!e._cls.has(c)) return false;
  for (const [k, v] of o.at) if (!(k in e.attrs) || (v !== undefined && e.attrs[k] !== v)) return false;
  if (i === 0) return true;
  for (let p = e.parentNode; p && p.tag; p = p.parentNode) if (__match(p, ch, i - 1)) return true; return false;
}
globalThis.document = new El('html'); document._root = true;
document.createElement = t => { const e = new El(t); __nodes.set(e._uid, e); return e; };
document.documentElement = document; document.body = document;
let __hits = [];
document.elementFromPoint = (x, y) => { for (const id of ['scsvg', 'stsvg']) { const s = __byId.get(id); if (!s) continue; const r = s.getBoundingClientRect(); if (r.width > 1 && x >= r.left && y >= r.top && x <= r.right && y <= r.bottom) return __svgHit(s, x - r.left, y - r.top) || s; } return document; };

// ---------- platform ----------
window._l = null; window.addEventListener = (t, f) => { (window._l || (window._l = {})); (window._l[t] || (window._l[t] = [])).push(f); };
globalThis.navigator = { language: native.lang, clipboard: { writeText: async s => native.clip(s) } };
globalThis.devicePixelRatio = 1; globalThis.innerWidth = 1440; globalThis.innerHeight = 900;
globalThis.console = globalThis.console || {}; console.log = (...a) => native.log(a.map(String).join(' ')); console.warn = console.error = console.info = console.log;
globalThis.matchMedia = q => ({ matches: /min-width/.test(q) && innerWidth >= 1100, addEventListener() {} });
globalThis.localStorage = { _c: {}, getItem(k) { if (!(k in this._c)) this._c[k] = native.load(k); return this._c[k]; }, setItem(k, v) { v = String(v); if (this._c[k] === v) return; this._c[k] = v; if (!native.store(k, v)) throw new Error('store'); } };
globalThis.crypto = { getRandomValues: a => { for (let i = 0; i < a.length; i++) a[i] = Math.random() * 256; return a; } };
class Blob { constructor(p, o) { const L = p.map(x => typeof x === 'string' ? new Uint8Array(native.utf8(x)) : x instanceof Blob ? x._b : x instanceof ArrayBuffer ? new Uint8Array(x) : x); const n = L.reduce((a, b) => a + b.length, 0); this._b = L.length === 1 ? L[0] : new Uint8Array(n); if (L.length !== 1) { let i = 0; for (const b of L) { this._b.set(b, i); i += b.length; } } this.type = (o && o.type) || ''; this.size = n; }
  async arrayBuffer() { return this._b.buffer.slice(this._b.byteOffset, this._b.byteOffset + this._b.length); } }
globalThis.Blob = Blob; class File extends Blob { constructor(p, n) { super(p); this.name = n; } } globalThis.File = File;
globalThis.TextEncoder = class { encode(s) { return new Uint8Array(native.utf8(s)); } };
globalThis.TextDecoder = class { constructor(e, o) { this.e = e || 'utf-8'; this.f = !!(o && o.fatal); } decode(b) { const s = native.decode(b instanceof ArrayBuffer ? b : b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), this.e === 'utf-8'); if (s === null) throw new TypeError('encoding'); return s; } };
const __urls = new Map(); globalThis.URL = { createObjectURL: b => { const u = 'mem:' + (++__uid); __urls.set(u, b); return u; }, revokeObjectURL: u => __urls.delete(u) };
globalThis.Image = class { set src(u) { const b = __urls.get(u), d = new El('div'); __parse(native.decode(b._b.buffer.slice(b._b.byteOffset, b._b.byteOffset + b._b.length), true).replace(/^<\?xml[^>]*>/, ''), d); this._svg = d.children[0]; setTimeout(() => this.onload && this.onload(), 0); } };
globalThis.ResizeObserver = class { constructor(f) { __ro.push(this); this.f = f; this.t = null; } observe(e) { this.t = e; } }; const __ro = [];
globalThis.MutationObserver = class { observe() {} };
const __theme = { light: { bg: '#ecebe6', panel: '#ffffff', panel2: '#f6f6f3', ink: '#16181d', sub: '#5b6270', line: '#d9d8d1', accent: '#1f63d6', 'accent-ink': '#fff', 'cv-bg': '#fbfbf8', 'cv-grid': '#eeede8', 'cv-grid2': '#dddcd4', pipe: '#d42a3c', under: '#7d828c', warn: '#b86e00', err: '#c1121f', ok: '#1a7f37', sel: '#1f63d6', scfill: '#fbfbf8', scbg: '#fbfbf8' } };
globalThis.getComputedStyle = () => ({ getPropertyValue: k => __theme.light[k.slice(2)] || '' });
let __timers = [], __raf = [], __tid = 0;
globalThis.setTimeout = (f, ms = 0) => { __timers.push({ id: ++__tid, f, at: native.now() + ms }); return __tid; }; globalThis.clearTimeout = id => { __timers = __timers.filter(t => t.id !== id); };
globalThis.setInterval = (f, ms) => { const id = ++__tid, go = () => { __timers.push({ id, f: () => { go(); f(); }, at: native.now() + ms }); }; go(); return id; }; globalThis.clearInterval = globalThis.clearTimeout;
globalThis.requestAnimationFrame = f => { __raf.push(f); return ++__tid; };
// number and date formats of the three languages (the script engine has no Intl)
const __loc = { de: ['.', ','], ru: ['\u00a0', ','], en: [',', '.'] };
Number.prototype.toLocaleString = function (l, o) { const [g, d] = __loc[(l || 'de').slice(0, 2)] || __loc.de; let s = Math.abs(this).toFixed(o && o.maximumFractionDigits != null ? o.maximumFractionDigits : 3); if (!o) s = s.replace(/\.?0+$/, ''); const [a, b] = s.split('.'); const z = !/[1-9]/.test(s); return (this < 0 && !z ? '-' : '') + a.replace(/\B(?=(\d{3})+(?!\d))/g, g) + (b ? d + b : ''); };
const __p2 = n => String(n).padStart(2, '0');
Date.prototype.toLocaleDateString = function (l) { const y = this.getFullYear(), m = this.getMonth() + 1, d = this.getDate(); return (l || 'de').startsWith('en') ? `${__p2(d)}/${__p2(m)}/${y}` : (l || '').startsWith('ru') ? `${__p2(d)}.${__p2(m)}.${y}` : `${d}.${m}.${y}`; };
Date.prototype.toLocaleString = function (l) { return this.toLocaleDateString(l) + ', ' + __p2(this.getHours()) + ':' + __p2(this.getMinutes()); };
// files: project file is written back to where it came from, everything else asks for a place
let __curPath = null;
globalThis.__save = (name, text) => { const b = (text instanceof Blob ? text : new Blob([text]))._b, buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.length), prj = /\.opentga\.json$/i.test(name);
  if (prj && __curPath && !__saveAs) return native.write(__curPath, buf) ? __curPath : null; const p = native.saveDialog(name, buf); if (p && prj) __curPath = p; return p; };
let __saveAs = false; globalThis.__doSaveAs = () => { __saveAs = true; try { __act('save'); } finally { __saveAs = false; } };
globalThis.__act = a => { if (a === 'new' || a === 'demo') __curPath = null; const e = document.querySelector(`#fileMenu [data-act="${a}"]`); if (e) e.click(); };

// ---------- 2D recorder ----------
const __cc = new Map(), __named = { white: [1, 1, 1, 1], black: [0, 0, 0, 1], none: [0, 0, 0, 0], transparent: [0, 0, 0, 0], red: [1, 0, 0, 1], gray: [.5, .5, .5, 1], grey: [.5, .5, .5, 1] };
function __col(s) {
  let c = __cc.get(s); if (c) return c; const q = String(s).trim(); let m;
  if (__named[q]) c = __named[q];
  else if (q[0] === '#') { const h = q.slice(1), f = h.length < 6 ? [...h].map(x => x + x).join('') : h; c = [0, 2, 4].map(i => parseInt(f.slice(i, i + 2), 16) / 255); c.push(f.length >= 8 ? parseInt(f.slice(6, 8), 16) / 255 : 1); }
  else if ((m = /^rgba?\(([^)]*)\)/.exec(q))) { const v = m[1].split(/[\s,\/]+/).filter(Boolean).map(x => x.endsWith('%') ? parseFloat(x) / 100 : +x); c = [v[0] / 255, v[1] / 255, v[2] / 255, v[3] ?? 1]; }
  else if ((m = /^hsla?\(([^)]*)\)/.exec(q))) { const v = m[1].split(/[\s,\/]+/).filter(Boolean).map(parseFloat), a = v[1] / 100 * Math.min(v[2] / 100, 1 - v[2] / 100), f = n => { const k = (n + v[0] / 30) % 12; return v[2] / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; c = [f(0), f(8), f(4), v[3] ?? 1]; }
  else c = [0, 0, 0, 1];
  if (__cc.size > 4000) __cc.clear(); __cc.set(s, c); return c;
}
const __fc = new Map(); function __font(f) { let r = __fc.get(f); if (!r) { const m = /(\d+(?:\.\d+)?)px/.exec(f), w = /\b(bold|[1-9]00)\b/.exec(f); r = [m ? +m[1] : 10, w ? (w[1] === 'bold' ? 700 : +w[1]) : 400]; if (__fc.size > 2000) __fc.clear(); __fc.set(f, r); } return r; }
const __AL = { left: 0, start: 0, center: 1, right: 2, end: 2 }, __BL = { alphabetic: 0, top: 1, hanging: 1, middle: 2, bottom: 3, ideographic: 3 }, __CAP = { butt: 0, round: 1, square: 2 }, __JN = { miter: 0, round: 1, bevel: 2 };
class Ctx2D {
  constructor(cv) { this.canvas = cv; this._reset(); }
  _reset() { this.b = []; this.strs = []; this.M = [1, 0, 0, 1, 0, 0]; this.fillStyle = '#000'; this.strokeStyle = '#000'; this.lineWidth = 1; this.lineCap = 'butt'; this.lineJoin = 'miter'; this.globalAlpha = 1; this.font = '10px sans'; this.textAlign = 'start'; this.textBaseline = 'alphabetic'; this.dash = []; this.clipR = null; this.st = []; this._r = null; this.ver = ++__ver; this.b.push(8, 1, 0, 0, 1, 0, 0); }
  _buf() { return new Float32Array(this.b).buffer; }
  _emitT() { this.b.push(8, ...this.M); }
  save() { this.st.push([this.M, this.fillStyle, this.strokeStyle, this.lineWidth, this.lineCap, this.lineJoin, this.globalAlpha, this.font, this.textAlign, this.textBaseline, this.dash, this.clipR]); }
  restore() { const s = this.st.pop(); if (!s) return; const c = this.clipR; [this.M, this.fillStyle, this.strokeStyle, this.lineWidth, this.lineCap, this.lineJoin, this.globalAlpha, this.font, this.textAlign, this.textBaseline, this.dash, this.clipR] = s; this._emitT(); if (c !== this.clipR) { this.b.push(15); if (this.clipR) this.b.push(14, ...this.clipR); } }
  setTransform(a, b, c, d, e, f) { this.M = typeof a === 'object' ? [a.a, a.b, a.c, a.d, a.e, a.f] : [a, b, c, d, e, f]; this._emitT(); }
  getTransform() { const [a, b, c, d, e, f] = this.M; return { a, b, c, d, e, f }; }
  transform(a, b, c, d, e, f) { const m = this.M; this.M = [m[0] * a + m[2] * b, m[1] * a + m[3] * b, m[0] * c + m[2] * d, m[1] * c + m[3] * d, m[0] * e + m[2] * f + m[4], m[1] * e + m[3] * f + m[5]]; this._emitT(); }
  translate(x, y) { this.transform(1, 0, 0, 1, x, y); } scale(x, y) { this.transform(x, 0, 0, y ?? x, 0, 0); } rotate(r) { const c = Math.cos(r), s = Math.sin(r); this.transform(c, s, -s, c, 0, 0); }
  setLineDash(a) { this.dash = a; }
  beginPath() { this.b.push(7); this._r = null; } moveTo(x, y) { this.b.push(1, x, y); this.px = x; this.py = y; } lineTo(x, y) { this.b.push(2, x, y); this.px = x; this.py = y; } closePath() { this.b.push(6); }
  bezierCurveTo(a, b, c, d, e, f) { this.b.push(3, a, b, c, d, e, f); this.px = e; this.py = f; }
  quadraticCurveTo(a, b, e, f) { const x = this.px, y = this.py; this.bezierCurveTo(x + (a - x) * 2 / 3, y + (b - y) * 2 / 3, e + (a - e) * 2 / 3, f + (b - f) * 2 / 3, e, f); }
  arc(x, y, r, a0, a1, ccw) { this.b.push(5, x, y, r, r, 0, a0, a1, ccw ? 1 : 0); } ellipse(x, y, rx, ry, rot, a0, a1, ccw) { this.b.push(5, x, y, rx, ry, rot, a0, a1, ccw ? 1 : 0); }
  rect(x, y, w, h) { this._r = [x, y, w, h]; this.b.push(1, x, y, 2, x + w, y, 2, x + w, y + h, 2, x, y + h, 6); }
  roundRect(x, y, w, h, r) { r = Math.min(Math.abs(+r || 0), w / 2, h / 2); if (r <= 0) return this.rect(x, y, w, h); const k = r * 0.4477; this.moveTo(x + r, y); this.lineTo(x + w - r, y); this.bezierCurveTo(x + w - k, y, x + w, y + k, x + w, y + r); this.lineTo(x + w, y + h - r); this.bezierCurveTo(x + w, y + h - k, x + w - k, y + h, x + w - r, y + h); this.lineTo(x + r, y + h); this.bezierCurveTo(x + k, y + h, x, y + h - k, x, y + h - r); this.lineTo(x, y + r); this.bezierCurveTo(x, y + k, x + k, y, x + r, y); this.closePath(); }
  clip() { if (!this._r) return; const m = this.M, [x, y, w, h] = this._r, X = [x, x + w].flatMap(u => [y, y + h].map(v => [m[0] * u + m[2] * v + m[4], m[1] * u + m[3] * v + m[5]])), xs = X.map(p => p[0]), ys = X.map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys); this.clipR = [x0, y0, Math.max(...xs) - x0, Math.max(...ys) - y0]; this.b.push(14, ...this.clipR); }
  _fs() { const f = this.fillStyle; if (typeof f === 'object') { if (f.pat) this.b.push(17, f.pat); else if (f.grad) this.b.push(18, f.x0, f.y0, f.x1, f.y1, f.grad.length, ...f.grad.flatMap(([o, c]) => [o, ...__col(c)])); return; } const c = __col(f); this.b.push(11, c[0], c[1], c[2], c[3] * this.globalAlpha); }
  _ss() { const c = __col(this.strokeStyle); this.b.push(12, c[0], c[1], c[2], c[3] * this.globalAlpha); }
  fill() { this._fs(); this.b.push(9); } stroke() { this._ss(); this.b.push(10, this.lineWidth, __CAP[this.lineCap] ?? 0, __JN[this.lineJoin] ?? 0, this.dash.length, ...this.dash); }
  fillRect(x, y, w, h) { if (x <= 0 && y <= 0 && this.M[1] === 0 && this.M[4] <= 0 && this.M[5] <= 0 && (x + w) * this.M[0] + this.M[4] >= this.canvas._w && (y + h) * this.M[3] + this.M[5] >= this.canvas._h && this.globalAlpha === 1 && !this.clipR && typeof this.fillStyle === 'string' && __col(this.fillStyle)[3] === 1) this._wipe(); this._fs(); this.b.push(20, x, y, w, h); } _wipe() { this.b.length = 0; this.strs.length = 0; this._emitT(); this.ver = ++__ver; } clearRect() { this._wipe(); }
  strokeRect(x, y, w, h) { this._ss(); this.b.push(21, x, y, w, h, this.lineWidth, this.dash.length, ...this.dash); }
  _txt(op, s, x, y, col, ex) { const [sz, w] = __font(this.font), c = __col(col); this.strs.push(String(s)); this.b.push(op, this.strs.length - 1, x, y, sz, w, __AL[this.textAlign] ?? 0, __BL[this.textBaseline] ?? 0, c[0], c[1], c[2], c[3] * this.globalAlpha, ex); }
  fillText(s, x, y) { this._txt(13, s, x, y, typeof this.fillStyle === 'object' ? '#000' : this.fillStyle, 0); } strokeText(s, x, y) { this._txt(13, s, x, y, this.strokeStyle, this.lineWidth); }
  measureText(s) { const [sz, w] = __font(this.font); return { width: native.measure(String(s), sz, w) }; }
  createPattern(c) { return { pat: native.pattern(c._ctx._buf(), c._w, c._h) }; }
  drawImage(im, ...a) { if (im._svg) { const vb = (im._svg.attrs.viewBox || '').split(/[\s,]+/).map(Number); this.save(); this.translate(a[0], a[1]); this.scale((a[2] || vb[2]) / vb[2], (a[3] || vb[3]) / vb[3]); this.translate(-vb[0], -vb[1]); __svgKids(im._svg, this, __svgRoot(im._svg)); this.restore(); }
    else { const [sx, sy, sw, , dx, dy, dw] = a, k = dw / sw, off = this.strs.length; this.b.push(22, dx - sx * k, dy - sy * k, k, im._ctx.b.length, off, ...[]); for (const v of im._ctx.b) this.b.push(v); this.strs.push(...im._ctx.strs); } }
}

// ---------- SVG drawings (schemes, station, wall build-ups, icons) onto the recorder ----------
const __svgIn = ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin', 'font-size', 'font-weight', 'text-anchor', 'dominant-baseline', 'color', 'opacity', 'fill-opacity', 'stroke-opacity', 'font-family'];
function __svgRoot(el) { let S = { fill: '#000', stroke: 'none', 'stroke-width': '1', 'font-size': '16', color: __theme.light.ink, vars: { ...__theme.light }, op: 1 }; if (el._cls.has('i')) Object.assign(S, { fill: 'none', stroke: 'currentColor', 'stroke-width': '1.7', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }); return __svgStyle(el, S); }
function __svgStyle(el, P) {
  const S = Object.assign(Object.create(null), P), a = el.attrs, st = a.style ? __style(el) : null; S.opacity = undefined;
  if (st) for (const k in st) if (k.startsWith('--')) { S.vars = { ...S.vars, [k.slice(2)]: st[k] }; }
  if (el._cls.has('scport')) { S.fill = el._cls.has('hot') ? 'var(--accent)' : 'var(--panel)'; S.stroke = 'var(--accent)'; S['stroke-width'] = '1.6'; }
  for (const k of __svgIn) { const v = st && st[k] !== undefined ? st[k] : a[k]; if (v !== undefined && v !== 'inherit') S[k] = v; }
  if (S.opacity !== undefined) S.op = P.op * +S.opacity; return S;
}
const __paint = (v, S) => { for (let i = 0; i < 4 && v; i++) { if (v === 'currentColor') v = S.color; const m = /^var\(--([\w-]+)(?:\s*,\s*(.*))?\)$/.exec(v); if (!m) break; v = S.vars[m[1]] ?? m[2]; } return v || 'none'; };
const __ptok = new Map();
function __svgPath(d, c) {
  let T = __ptok.get(d); if (!T) { T = []; d.replace(/([a-zA-Z])([^a-zA-Z]*)/g, (_, k, n) => { let v; if (k === 'a' || k === 'A') { v = []; const re = /\s*,?\s*([-+]?[\d.]+(?:e[-+]?\d+)?)\s*,?\s*([-+]?[\d.]+(?:e[-+]?\d+)?)\s*,?\s*([-+]?[\d.]+)\s*,?\s*([01])\s*,?\s*([01])\s*,?\s*([-+]?(?:\d+\.?\d*|\.\d+))\s*,?\s*([-+]?(?:\d+\.?\d*|\.\d+))/g; let m; while ((m = re.exec(n))) v.push(...m.slice(1).map(Number)); } else v = (n.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) || []).map(Number); T.push([k, v]); return ''; }); if (__ptok.size > 3000) __ptok.clear(); __ptok.set(d, T); }
  let x = 0, y = 0, sx = 0, sy = 0, cx = 0, cy = 0, pk = '';
  for (const [k0, v] of T) {
    const r = k0 >= 'a', K = k0.toUpperCase(), n = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 }[K]; if (n === undefined) continue; if (K === 'Z') { c.closePath(); x = sx; y = sy; pk = 'Z'; continue; }
    for (let i = 0; i + n <= v.length; i += n) {
      const o = v.slice(i, i + n), X = r ? x : 0, Y = r ? y : 0;
      if (K === 'M') { x = X + o[0]; y = Y + o[1]; if (i === 0) { c.moveTo(x, y); sx = x; sy = y; } else c.lineTo(x, y); }
      else if (K === 'L') { x = X + o[0]; y = Y + o[1]; c.lineTo(x, y); } else if (K === 'H') { x = X + o[0]; c.lineTo(x, y); } else if (K === 'V') { y = Y + o[0]; c.lineTo(x, y); }
      else if (K === 'C' || K === 'S') { const s = K === 'S', a1 = s ? ('CS'.includes(pk) ? 2 * x - cx : x) : X + o[0], b1 = s ? ('CS'.includes(pk) ? 2 * y - cy : y) : Y + o[1], q = s ? 0 : 2; cx = X + o[q]; cy = Y + o[q + 1]; x = X + o[q + 2]; y = Y + o[q + 3]; c.bezierCurveTo(a1, b1, cx, cy, x, y); }
      else if (K === 'Q' || K === 'T') { if (K === 'Q') { cx = X + o[0]; cy = Y + o[1]; x = X + o[2]; y = Y + o[3]; } else { cx = 'QT'.includes(pk) ? 2 * x - cx : x; cy = 'QT'.includes(pk) ? 2 * y - cy : y; x = X + o[0]; y = Y + o[1]; } c.quadraticCurveTo(cx, cy, x, y); }
      else if (K === 'A') { const x2 = X + o[5], y2 = Y + o[6]; __svgArc(c, x, y, o[0], o[1], o[2], o[3], o[4], x2, y2); x = x2; y = y2; c.px = x; c.py = y; }
      pk = K;
    }
  }
}
function __svgArc(c, x1, y1, rx, ry, phi, fa, fs, x2, y2) {
  if (!rx || !ry || (x1 === x2 && y1 === y2)) { c.lineTo(x2, y2); return; } phi *= Math.PI / 180; const cp = Math.cos(phi), sp = Math.sin(phi), dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, xp = cp * dx + sp * dy, yp = -sp * dx + cp * dy; rx = Math.abs(rx); ry = Math.abs(ry);
  const l = xp * xp / rx / rx + yp * yp / ry / ry; if (l > 1) { rx *= Math.sqrt(l); ry *= Math.sqrt(l); }
  const q = Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp) / (rx * rx * yp * yp + ry * ry * xp * xp))) * (fa === fs ? -1 : 1), cxp = q * rx * yp / ry, cyp = -q * ry * xp / rx;
  const cx = cp * cxp - sp * cyp + (x1 + x2) / 2, cy = sp * cxp + cp * cyp + (y1 + y2) / 2, a = Math.atan2((yp - cyp) / ry, (xp - cxp) / rx); let d = Math.atan2((-yp - cyp) / ry, (-xp - cxp) / rx) - a;
  if (fs && d < 0) d += 2 * Math.PI; else if (!fs && d > 0) d -= 2 * Math.PI; c.ellipse(cx, cy, rx, ry, phi, a, a + d, !fs);
}
function __svgTf(s, c) { s.replace(/(\w+)\(([^)]*)\)/g, (_, k, a) => { const v = a.split(/[\s,]+/).filter(Boolean).map(Number); if (k === 'translate') c.translate(v[0], v[1] || 0); else if (k === 'scale') c.scale(v[0], v[1] ?? v[0]); else if (k === 'matrix') c.transform(...v); else if (k === 'rotate') { if (v.length > 1) c.translate(v[1], v[2]); c.rotate(v[0] * Math.PI / 180); if (v.length > 1) c.translate(-v[1], -v[2]); } return ''; }); }
function __svgKids(el, c, S) { for (const k of el.childNodes) if (k.tag) __svgEl(k, c, S); }
function __svgEl(el, c, P) {
  const t = el.tag; if (t === 'defs' || t === 'title' || t === 'style' || t === 'filter' || t === 'lineargradient' || t === 'pattern' || t === 'clippath') return;
  const S = __svgStyle(el, P), a = el.attrs, n = (k, d = 0) => { const v = parseFloat(a[k]); return Number.isFinite(v) ? v : d; }; if (S.display === 'none') return;
  c.save(); if (a.transform) __svgTf(a.transform, c);
  if (t === 'g' || t === 'svg' || t === 'a') { __svgKids(el, c, S); c.restore(); return; }
  c.el = el; c.globalAlpha = S.op;
  if (t === 'text') { const px = parseFloat(S['font-size']), an = S['text-anchor'], bl = S['dominant-baseline']; c.font = `${S['font-weight'] || 400} ${px}px x`; c.textAlign = an === 'middle' ? 'center' : an === 'end' ? 'right' : 'left'; c.textBaseline = bl === 'middle' || bl === 'central' ? 'middle' : bl === 'hanging' ? 'top' : 'alphabetic'; c.fillStyle = __paint(S.fill, S); let ty = n('y'); const sp = el.childNodes.filter(q => q.tag === 'tspan'); if (sp.length) for (const q of sp) { ty = q.attrs.y !== undefined ? +q.attrs.y : ty + (/em$/.test(q.attrs.dy || '') ? parseFloat(q.attrs.dy) * px : parseFloat(q.attrs.dy) || 0); c.fillText(q.textContent, q.attrs.x !== undefined ? +q.attrs.x : n('x'), ty); } else if (c.fillStyle !== 'none') c.fillText(el.textContent, n('x'), ty); c.restore(); return; }
  c.beginPath(); let bb = null;
  if (t === 'path') __svgPath(a.d || '', c); else if (t === 'rect') { bb = [n('x'), n('y'), n('width'), n('height')]; const r = Math.max(n('rx'), n('ry')); r > 0 ? c.roundRect(...bb, r) : c.rect(...bb); }
  else if (t === 'circle') { c.arc(n('cx'), n('cy'), n('r'), 0, 7); bb = [n('cx') - n('r'), n('cy') - n('r'), 2 * n('r'), 2 * n('r')]; } else if (t === 'ellipse') { c.ellipse(n('cx'), n('cy'), n('rx'), n('ry'), 0, 0, 7); bb = [n('cx') - n('rx'), n('cy') - n('ry'), 2 * n('rx'), 2 * n('ry')]; }
  else if (t === 'line') { c.moveTo(n('x1'), n('y1')); c.lineTo(n('x2'), n('y2')); } else if (t === 'polyline' || t === 'polygon') { const v = (a.points || '').split(/[\s,]+/).filter(Boolean).map(Number); for (let i = 0; i + 1 < v.length; i += 2) i ? c.lineTo(v[i], v[i + 1]) : c.moveTo(v[i], v[i + 1]); if (t === 'polygon') c.closePath(); }
  const f = __paint(S.fill, S), s = __paint(S.stroke, S);
  if (f !== 'none' && t !== 'line') { const u = /^url\(#([^)]+)\)/.exec(f); c.fillStyle = f; if (u) c.fillStyle = __svgRef(u[1], bb || (c.pathBox ? c.pathBox() : [0, 0, 1, 1])) || '#bbb'; c.globalAlpha = S.op * +(S['fill-opacity'] || 1); if (c.fillStyle !== 'transparent' || c.hit) c.fill(); }
  if (s !== 'none' && parseFloat(S['stroke-width']) > 0) { const u = /^url\(#([^)]+)\)/.exec(s); c.strokeStyle = u ? '#aab0b8' : s; c.lineWidth = parseFloat(S['stroke-width']); c.lineCap = S['stroke-linecap'] || 'butt'; c.lineJoin = S['stroke-linejoin'] || 'miter'; c.globalAlpha = S.op * +(S['stroke-opacity'] || 1); c.setLineDash(S['stroke-dasharray'] && S['stroke-dasharray'] !== 'none' ? S['stroke-dasharray'].split(/[\s,]+/).map(Number) : []); c.stroke(); }
  c.restore();
}
const __pats = new Map();
function __svgRef(id, bb) {
  const d = __byId.get(id); if (!d) return null;
  if (d.tag === 'lineargradient') { const g = k => { const v = d.attrs[k]; return v === undefined ? (k === 'x2' ? 1 : 0) : parseFloat(v) * (/%$/.test(v) ? 0.01 : 1); }; return { grad: d.childNodes.filter(q => q.tag === 'stop').map(q => [parseFloat(q.attrs.offset) * (/%$/.test(q.attrs.offset) ? 0.01 : 1), q.attrs['stop-color']]), x0: bb[0] + g('x1') * bb[2], y0: bb[1] + g('y1') * bb[3], x1: bb[0] + g('x2') * bb[2], y1: bb[1] + g('y2') * bb[3] }; }
  if (d.tag === 'pattern') { let p = __pats.get(id); if (!p) { const c = new El('canvas'); c.width = +d.attrs.width || 12; c.height = +d.attrs.height || 12; __svgKids(d, c.getContext('2d'), __svgRoot(d)); p = c._ctx.createPattern(c); __pats.set(id, p); } return p; }
  return null;
}
// drawing of an <svg> element at a pixel size
function __svgDraw(el, w, h) { const c = new El('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), vb = (el.attrs.viewBox || `0 0 ${w} ${h}`).split(/[\s,]+/).map(Number), k = Math.min(w / vb[2], h / vb[3]); g.translate((w - vb[2] * k) / 2, (h - vb[3] * k) / 2); g.scale(k, k); g.translate(-vb[0], -vb[1]); __svgKids(el, g, __svgRoot(el)); return g; }
// hit test: replay with a context that only keeps shapes
class HitCtx extends Ctx2D {
  constructor() { super({}); this.hit = true; this.shapes = []; this.p = []; }
  _emitT() {} _pt(x, y) { const m = this.M; this.p.push([m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]); this.px = x; this.py = y; }
  beginPath() { this.p = []; } moveTo(x, y) { this.p.push(null); this._pt(x, y); } lineTo(x, y) { this._pt(x, y); } closePath() {} bezierCurveTo(a, b, c, d, e, f) { this._pt((a + c) / 2, (b + d) / 2); this._pt(e, f); }
  arc(x, y, r, a0, a1) { this.ellipse(x, y, r, r, 0, a0, a1); } ellipse(x, y, rx, ry, _, a0, a1) { for (let i = 0; i <= 8; i++) { const q = a0 + (a1 - a0) * i / 8; this._pt(x + Math.cos(q) * rx, y + Math.sin(q) * ry); } } rect(x, y, w, h) { this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.lineTo(x, y); }
  fill() { this.shapes.push([this.el, this.p, true, 0]); } stroke() { this.shapes.push([this.el, this.p, false, this.lineWidth * Math.hypot(this.M[0], this.M[1])]); }
  fillText(s, x, y) { const w = this.measureText(s).width, h = __font(this.font)[0], a = this.textAlign === 'center' ? w / 2 : this.textAlign === 'right' ? w : 0; this.p = []; this.rect(x - a, y - h * 0.8, w, h); this.fill(); }
}
function __svgHit(el, x, y) {
  const g = new HitCtx(), vb = (el.attrs.viewBox || '0 0 1 1').split(/[\s,]+/).map(Number), k = el.clientWidth / vb[2]; g.M = [k, 0, 0, k, -vb[0] * k, -vb[1] * k]; __svgKids(el, g, __svgRoot(el));
  for (let i = g.shapes.length - 1; i >= 0; i--) { const [e, pts, fill, lw] = g.shapes[i]; if (e.closest('[pointer-events="none"]')) continue; const P = pts.filter(Boolean); if (!P.length) continue;
    if (fill) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of P) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); } if (x >= x0 - 1 && x <= x1 + 1 && y >= y0 - 1 && y <= y1 + 1) return e; }
    else for (let j = 1; j < pts.length; j++) { const a = pts[j - 1], b = pts[j]; if (!a || !b) continue; const dx = b[0] - a[0], dy = b[1] - a[1], u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); if (Math.hypot(x - a[0] - u * dx, y - a[1] - u * dy) <= lw / 2 + 4) return e; } }
  return null;
}

// ---------- GL for the 3D view ----------
function __makeGL() {
  let cur = 0; const src = {}; let nb = 0;
  return { VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, ARRAY_BUFFER: 1, STATIC_DRAW: 1, FLOAT: 1, TRIANGLES: 4, LINES: 1, DEPTH_TEST: 1, BLEND: 1, LINK_STATUS: 1, SRC_ALPHA: 1, ONE_MINUS_SRC_ALPHA: 1, COLOR_BUFFER_BIT: 1, DEPTH_BUFFER_BIT: 2,
    isContextLost: () => false, createShader: t => ({ t }), shaderSource: (o, s) => { src[o.t] = s; }, compileShader() {}, createProgram: () => ({}), attachShader() {}, bindAttribLocation() {}, linkProgram() { native.gl3Program(src[1], src[2]); }, getProgramParameter: () => true, useProgram() {}, enable() {}, blendFunc() {}, enableVertexAttribArray() {}, vertexAttribPointer() {},
    getUniformLocation: (_, n) => n, uniform1f: (n, a) => native.gl3Uniform(n, a), uniform3f: (n, a, b, c) => native.gl3Uniform(n, a, b, c), uniform4f: (n, a, b, c, d) => native.gl3Uniform(n, a, b, c, d), uniformMatrix4fv: (n, _, m) => native.gl3Uniform(n, ...m),
    createBuffer: () => ++nb, deleteBuffer: b => native.gl3Delete(b), bindBuffer: (_, b) => { cur = b; }, bufferData: (_, d) => native.gl3Data(cur, d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength)), clearColor: (r, g, b) => native.gl3Clear(r, g, b), clear() {}, viewport: (x, y, w, h) => native.gl3Begin(w, h), depthMask: v => native.gl3Depth(v), drawArrays: (m, f, n) => native.gl3Draw(cur, m, f, n) };
}

// ---------- calls from C++ ----------
const __RS = '\x1e', __FS = '\x1f';
function __ser(el, out) {
  const kids = el.childNodes, a = el.attrs, fl = (el.hidden ? 1 : 0) | (el.disabled ? 2 : 0) | (el.checked ? 4 : 0) | (a['data-pick'] || a['data-pos'] || a['data-iss'] ? 8 : 0) | ('open' in a ? 16 : 0), leaf = el.tag === 'svg' || el.tag === 'canvas' || el.tag === 'select';
  let ex = ''; if (el.tag === 'select') ex = el.options.map(o => o.value + '\x1d' + o.textContent).join('\x1c'); else if (el.tag === 'input' || el.tag === 'textarea') ex = `${el.type}|${a.min || ''}|${a.max || ''}|${a.step || ''}|${el._vv || 0}`; else if (el.tag === 'svg' || el.tag === 'canvas') ex = (a.viewBox || '') + '|' + (el.style.height || '') + '|' + (el.style.width || a.width || '');
  out.push([el._uid, el.tag, a.id || '', el.className, fl, 'value' in el && (el.tag === 'select' || el.tag === 'input' || el.tag === 'textarea') ? el.value : '', ex, a.title || a.placeholder || '', (a['data-act'] || a['data-tool'] || a['data-view'] || ''), (el._st || a.style) ? (__style(el).background || __style(el).color || '') : '', leaf ? 0 : kids.length].join(__FS));
  if (!leaf) for (const k of kids) k.tag ? __ser(k, out) : out.push([0, '', '', '', 0, k.text, '', '', '', '', 0].join(__FS));
}
const __sent = {};
globalThis.__sync = ids => { const r = {}; let any = false; for (const id of ids) { const e = __byId.get(id); if (e && __sent[id] !== e._v) { __sent[id] = e._v; const o = []; __ser(e, o); r[id] = o.join(__RS); any = true; } } return any ? r : null; };
const __cver = {};
globalThis.__canvases = () => { const r = []; for (const id of ['cv', 'glo']) { const c = __byId.get(id), g = c && c._ctx; if (g && g._w0 !== g.b.length + ':' + g.ver) { g._w0 = g.b.length + ':' + g.ver; r.push(id, g._buf(), g.strs, c._w, c._h); } } return r; };
globalThis.__image = (uid, w, h) => { const e = __nodes.get(uid); if (!e) return null; if (e.tag === 'canvas') { if (!e._ctx) return null; return [e._ctx._buf(), e._ctx.strs, e._w, e._h]; } const g = __svgDraw(e, w, h); return [g._buf(), g.strs, w, h]; };
globalThis.__svgById = (id, w, h) => { const e = __byId.get(id), g = __svgDraw(e, w, h); return [g._buf(), g.strs, w, h]; };
globalThis.__svgVer = id => { const e = __byId.get(id); return e ? e._v : 0; };
globalThis.__rect = (id, x, y, w, h) => { const e = __byId.get(id); if (!e) return; const o = e._rect; e._rect = [x, y, w, h]; if (!o || Math.abs(o[2] - w) > 0.5 || Math.abs(o[3] - h) > 0.5) { const t = id === 'cv' || id === 'gl' ? __byId.get('stage') : e; for (const r of __ro) if (r.t === t || (id === 'scsvg' && r.t && r.t.id === 'scwrap') || (id === 'stsvg' && r.t && r.t.id === 'stdraw')) r.f(); } if (!__fitted && id === 'cv') { __fitted = true; requestAnimationFrame(() => { __clickSel('#fitBtn'); if (__otga.V3) __otga.V3.fit(); }); } };
let __fitted = false;
globalThis.__rectUid = (u, x, y, w, h) => { const e = __nodes.get(u); if (!e) return; const o = e._rect; e._rect = [x, y, w, h]; if (e.id === 'simChart' && (!o || Math.abs(o[2] - w) > 1) && globalThis.__chart) __chart(); };
globalThis.__click = uid => { const e = __nodes.get(uid); if (e) e.click(); };
globalThis.__clickSel = s => { const e = document.querySelector(s); if (e) e.click(); };
globalThis.__change = (uid, v, isChk, kind) => { const e = __nodes.get(uid); if (!e) return; if (isChk) e.checked = v === '1'; else e._val = v; e.dispatchEvent(new Event('input')); if (kind && __nodes.get(uid) === e) e.dispatchEvent(new Event('change')); };
globalThis.__keyEl = (uid, key) => { const e = __nodes.get(uid); if (!e) return; const ev = new Event('keydown', { key, target: e }); e.dispatchEvent(ev); __fire(window, ev); };
globalThis.__key = (type, key, ctrl, shift) => { const ev = new Event(type, { key, ctrlKey: !!ctrl, shiftKey: !!shift, target: document }); __fire(window, ev); };
globalThis.__ptr = (id, type, x, y, button, shift, ctrl, dy) => { const e = __byId.get(id); if (!e) return; let tg = e; if (e.tag === 'svg' && (type === 'pointerdown' || type === 'dblclick')) { const r = e.getBoundingClientRect(); tg = __svgHit(e, x - r.left, y - r.top) || e; }
  tg.dispatchEvent(new Event(type, { target: tg, clientX: x, clientY: y, button, shiftKey: !!shift, ctrlKey: !!ctrl, metaKey: false, pointerId: 1, pointerType: 'mouse', deltaY: dy || 0, deltaMode: 0 })); };
globalThis.__drop_ = (name, path, data) => { const F = new File([new Uint8Array(data)], name); if (/\.json$/i.test(name)) __curPath = path; const s = __byId.get('stage'); s.dispatchEvent(new Event('drop', { dataTransfer: { files: [F] } })); };
globalThis.__frame = () => { const n = native.now(), due = __timers.filter(t => t.at <= n); if (due.length) { __timers = __timers.filter(t => t.at > n); for (const t of due) t.f(); } const r = __raf; __raf = []; for (const f of r) f(n); let nx = 1000; for (const t of __timers) nx = Math.min(nx, t.at - n); return Math.max(0, nx); };
globalThis.__stageCls = () => __byId.get('stage').className + '|' + document.title;
