// ===================================================================
// OpenTGA web app: editor, panels, files. Depends on calc.js + i18n.js
// ===================================================================
{
'use strict';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const cv = $('#cv'), ctx = cv.getContext('2d'), stage = $('#stage');
const VERSION = '0.11.0';
const FONT = '"IBM Plex Sans", system-ui, -apple-system, "Segoe UI", sans-serif';
const LS = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const num = (v, d = 0) => { const x = Number(v); return Number.isFinite(x) ? x : d; };
const parseNum = s => { const v = String(s ?? '').trim().replace(/\s/g, '').replace(',', '.'); return v === '' ? NaN : Number(v); };

// ---------------- i18n ----------------
let lang = LS.get('otga_lang') || (navigator.language || 'de').slice(0, 2).toLowerCase();
if (!['de', 'ru', 'en'].includes(lang)) lang = 'de';
const LI = { de: 0, ru: 1, en: 2 }, LOC = { de: 'de-DE', ru: 'ru-RU', en: 'en-GB' };
function t(k, ...a) { const e = I18N[k]; const s = e ? (e[LI[lang]] ?? e[2]) : k; return s.replace(/\{(\d)\}/g, (_, i) => a[i] ?? ''); }
const fmt = (x, d = 0) => (Number.isFinite(x) ? x.toLocaleString(LOC[lang], { minimumFractionDigits: d, maximumFractionDigits: d }) : '–');
const fnum = v => String(+(+v).toFixed(4)).replace('.', lang === 'en' ? '.' : ',');
const matName = m => (CATALOG[m] ? CATALOG[m].name[LI[lang]] : m);
function applyI18n() {
  document.documentElement.lang = lang;
  $$('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  $$('[data-i18n-title]').forEach(el => { el.title = t(el.dataset.i18nTitle); el.setAttribute('aria-label', el.title); });
}

// ---------------- state ----------------
let P = null, RES = null, FIT = null, ADJ = {};
const seq = { n: 0, s: 0 };
let tool = 'select', sel = null, hover = null;
let drawStart = null, cursorSnap = null, shiftDown = false, lastDir = [1, 0];
let drawZ = num(LS.get('otga_z'), 150);   // drawing height above the active floor [mm]
let floorId = LS.get('otga_floor') || 'F0';
let BG = null, AIR = null, HLR = null;    // building geometry, air flows, room heat loads
let WL = null, QTY = null;                // wall solids per floor, quantities
let SYS = null;                           // generated building services (water, drainage, ventilation, plant)
let FS = null, GREASE = null, SITEC = null;  // fire safety, grease separator check, site checks
let EPLAN = null;                          // distribution board: RCD groups, phases, design currents (phasePlan)
let roomStart = null, secStart = null;         // first corner of a room / first point of a section line
let SIM = null, simOn = false, simT = 0, simPlay = false, simSpeed = 3600, simDirty = true;
const simOpt = { scenario: 'winter', days: 1 };
try { Object.assign(simOpt, JSON.parse(LS.get('otga_sim') || '{}')); } catch (e) { /* ignore */ }
let CLR = [], V3 = null;
let viewMode = LS.get('otga_view') || (window.matchMedia('(min-width: 1100px)').matches ? 'split' : '2d');
let activeTab = 'props';
let opts = { ortho: false, labels: true, color: 'system', walls: true, layers: { hzg: true, tw: true, aw: true, lu: true, el: true } };
try { Object.assign(opts, JSON.parse(LS.get('otga_opts') || '{}')); } catch (e) { /* ignore */ }
const view = { cx: 6000, cy: 4500, scale: 0.06 };
let W = 0, H = 0, DPR = 1;
const undoStack = [], redoStack = [];
let uPath = null, uDirty = false, uWarned = false;
const COL = {};
const isNarrow = () => window.matchMedia('(max-width: 760px)').matches;

// ---------------- project model ----------------
function emptyProject() {
  return { name: t('untitled'), supply_temp_c: 55, return_temp_c: 45, criteria: DEFAULT_CRITERIA(),
    origin: { x: 0, y: 0 }, nodes: {}, segs: {}, rooms: {}, underlay: null, info: sanitizeInfo({}), issues: [], building: DEFAULT_BUILDING(), schemes: [], stations: [] };
}
function sanitizeBuilding(b) {
  const D = DEFAULT_BUILDING();
  if (!b || typeof b !== 'object') return D;
  const site = b.site || {}, vent = b.vent || {};
  const DS = DEFAULT_SITE(), st0 = site.street || {}, sw0 = site.sewer || {};
  D.site = { key: SITES[site.key] ? site.key : 'custom', te: num(site.te, -12), tm: num(site.tm, 9.5), altitude: num(site.altitude, 0), level0: num(site.level0, 0),
    north: ((num(site.north, 0) % 360) + 360) % 360, ground: clamp(num(site.ground, DS.ground), -5000, 5000), front: clamp(num(site.front, DS.front), 1500, 100000), back: clamp(num(site.back, DS.back), 1500, 100000), lateral: clamp(num(site.lateral, DS.lateral), 1500, 100000),
    street: { side: SIDES_ALL.includes(st0.side) ? st0.side : 'N', name: String(st0.name ?? '').slice(0, 60), level: clamp(num(st0.level, DS.street.level), -5000, 5000), walk: clamp(num(st0.walk, DS.street.walk), 500, 6000), road: clamp(num(st0.road, DS.street.road), 3000, 30000) },
    sewer: { sys: sw0.sys === 'misch' ? 'misch' : 'trenn', swDN: clamp(num(sw0.swDN, 300), 150, 2000), swDepth: clamp(num(sw0.swDepth, DS.sewer.swDepth), 800, 10000), rwDN: clamp(num(sw0.rwDN, 400), 150, 2000), rwDepth: clamp(num(sw0.rwDepth, DS.sewer.rwDepth), 800, 10000) },
    rain: clamp(num(site.rain, 300), 50, 1000), use: site.use === 'gastro' ? 'gastro' : 'wohnen', units: clamp(Math.round(num(site.units, 1)), 1, 99), detached: site.detached !== false };
  const fl = (Array.isArray(b.floors) ? b.floors : []).filter(f => f && typeof f.id === 'string').slice(0, 30)
    .map(f => ({ id: f.id.slice(0, 20), name: String(f.name ?? f.id).slice(0, 30), elev: num(f.elev), height: Math.max(1500, num(f.height, 2750)) }));
  if (fl.length) D.floors = fl;
  const fids = new Set(D.floors.map(f => f.id));
  D.rooms = (Array.isArray(b.rooms) ? b.rooms : []).filter(r => r && typeof r.id === 'string' && fids.has(r.floor)).slice(0, 500).map(r => {
    const x0 = num(r.x0), x1 = num(r.x1), y0 = num(r.y0), y1 = num(r.y1);
    return { id: r.id.slice(0, 20), floor: r.floor, name: String(r.name ?? '').slice(0, 60), x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0: Math.min(y0, y1), y1: Math.max(y0, y1),
      ti: num(r.ti, 20), role: ['supply', 'extract', 'hall', 'none'].includes(r.role) ? r.role : 'none', sup: Math.max(0, num(r.sup)), ext: Math.max(0, num(r.ext)),
      use: USES.includes(r.use) ? r.use : (r.role === 'hall' ? 'hall' : r.role === 'none' ? 'tech' : 'other'), finish: FINISHES.includes(r.finish) ? r.finish : 'estrich', ...(r.pers != null && Number.isFinite(+r.pers) ? { pers: clamp(+r.pers, 0, 5000) } : {}) };
  }).filter(r => r.x1 - r.x0 >= 300 && r.y1 - r.y0 >= 300);
  const rids = new Set(D.rooms.map(r => r.id));
  D.windows = (Array.isArray(b.windows) ? b.windows : []).filter(w => w && rids.has(w.room) && SIDES_ALL.includes(w.side)).slice(0, 2000)
    .map(w => ({ id: String(w.id || uuid()).slice(0, 40), room: w.room, side: w.side, w: Math.max(200, num(w.w, 1260)), h: Math.max(200, num(w.h, 1385)), ...(w.pos != null && Number.isFinite(+w.pos) ? { pos: +w.pos } : {}) }));
  D.doors = (Array.isArray(b.doors) ? b.doors : []).filter(d => d && rids.has(d.room) && SIDES_ALL.includes(d.side)).slice(0, 2000)
    .map(d => ({ id: String(d.id || uuid()).slice(0, 40), room: d.room, side: d.side, pos: num(d.pos), w: Math.max(400, num(d.w, 885)), h: Math.max(1500, num(d.h, 2135)), kind: d.kind === 'front' ? 'front' : 'door' }));
  const fd = b.found || {};
  D.found = { frost: clamp(num(fd.frost, 800), 300, 3000), mesh: MESHES[fd.mesh] ? fd.mesh : 'Q188A' };
  const c = b.cons || {};
  for (const k of ['ext_wall', 'int_wall', 'roof', 'floor_ground', 'ceiling']) {
    const L = (c[k] && Array.isArray(c[k].layers) ? c[k].layers : []).filter(l => Array.isArray(l) && MATERIALS[l[0]] && num(l[1]) > 0).slice(0, 12).map(l => [l[0], num(l[1])]);
    if (L.length) D.cons[k] = { layers: L };
  }
  if (c.window) D.cons.window = { u: Math.max(0.3, num(c.window.u, 0.95)), g: clamp(num(c.window.g, 0.5), 0, 1) };
  if (c.door) D.cons.door = { u: Math.max(0.3, num(c.door.u, 1.3)) };
  D.vent = { system: vent.system === 'none' ? 'none' : 'mech', hr: clamp(num(vent.hr, 0.8), 0, 0.95), n_inf: clamp(num(vent.n_inf, 0.1), 0, 3), kind: vent.kind === 'use' ? 'use' : 'dwell', cat: ['I', 'II', 'III'].includes(vent.cat) ? vent.cat : 'II', bsk: vent.bsk === true };
  D.fixtures = (Array.isArray(b.fixtures) ? b.fixtures : []).filter(f => f && FIXTURES[f.type] && rids.has(f.room)).slice(0, 1000)
    .map(f => ({ id: String(f.id || uuid()).slice(0, 40), type: f.type, room: f.room, x: num(f.x), y: num(f.y), rot: [0, 90, 180, 270].includes(+f.rot) ? +f.rot : 0 }));
  D.stairs = (Array.isArray(b.stairs) ? b.stairs : []).filter(q => q && fids.has(q.floor)).slice(0, 50).map(q => {
    const x0 = num(q.x0), x1 = num(q.x1), y0 = num(q.y0), y1 = num(q.y1);
    return { id: String(q.id || uuid()).slice(0, 20), floor: q.floor, type: q.type === 'I' ? 'I' : 'U', x0: Math.min(x0, x1), y0: Math.min(y0, y1), x1: Math.max(x0, x1), y1: Math.max(y0, y1),
      open: SIDES_ALL.includes(q.open) ? q.open : 'S', first: q.first === 'R' ? 'R' : 'L', w: clamp(num(q.w, 900), 500, 3000), going: clamp(num(q.going, 260), 150, 450), ...(Number.isFinite(+q.n) && +q.n > 0 ? { n: clamp(Math.round(+q.n), 3, 40) } : {}) };
  }).filter(q => q.x1 - q.x0 >= 600 && q.y1 - q.y0 >= 600);
  // fire detection: home smoke alarms (DIN 14676-1) or a fire alarm system with the project's area and distance
  const fi = b.fire && typeof b.fire === 'object' ? b.fire : {};
  D.fire = { det: fi.det === 'bma' ? 'bma' : 'rwm', amax: clamp(num(fi.amax, 80), 10, 200), dh: clamp(num(fi.dh, 6.7), 2, 15) };
  // section lines (A-A, B-B ...): from a to b, looking to the left of a->b unless flipped, depth in mm
  D.sections = (Array.isArray(b.sections) ? b.sections : []).filter(q => q && Array.isArray(q.a) && Array.isArray(q.b)).slice(0, 26).map((q, i) => ({
    id: String(q.id || 'SEC' + (i + 1)).slice(0, 20), name: String(q.name || String.fromCharCode(65 + i)).slice(0, 4), floor: fids.has(q.floor) ? q.floor : D.floors[0].id,
    a: [num(q.a[0]), num(q.a[1])], b: [num(q.b[0]), num(q.b[1])], depth: clamp(num(q.depth, 3000), 200, 50000), flip: !!q.flip }))
    .filter(q => Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]) >= 500);
  const e = b.equip && typeof b.equip === 'object' ? b.equip : {};
  D.equip = { persons: clamp(Math.round(num(e.persons, 4)), 1, 50), gen: e.gen === 'gas' ? 'gas' : 'hp' };
  for (const k of EQUIP_KEYS) if (e[k] && Number.isFinite(+e[k].x) && Number.isFinite(+e[k].y)) D.equip[k] = { x: +e[k].x, y: +e[k].y };
  return D;
}
const EQUIP_KEYS = ['meter', 'store', 'buffer', 'mag', 'unit', 'shaft', 'vshaft', 'exit', 'outdoor', 'entry', 'board'];
const SIDES_ALL = ['S', 'E', 'N', 'W'];
const floors = () => [...P.building.floors].sort((a, b) => a.elev - b.elev);
const activeFloor = () => P.building.floors.find(f => f.id === floorId) || floors()[0];
const absZ = () => activeFloor().elev + drawZ;
const onFloor = (z, f = activeFloor()) => z >= f.elev - 500 && z < f.elev + f.height - 500; // pipes in the floor build-up belong to the storey above
const floorRooms = (f = activeFloor()) => P.building.rooms.filter(r => r.floor === f.id);
const today = () => new Date().toISOString().slice(0, 10);
function sanitizeInfo(i) {
  i = i && typeof i === 'object' ? i : {};
  const s = (k, n = 120) => String(i[k] ?? '').slice(0, n);
  return { number: s('number', 40), client: s('client'), address: s('address', 200), planner: s('planner'), author: s('author', 80),
    date: /^\d{4}-\d{2}-\d{2}$/.test(i.date || '') ? i.date : today(), note: s('note', 500), theta_e: num(i.theta_e, -12),
    pid: typeof i.pid === 'string' && /^[0-9a-f-]{36}$/.test(i.pid) ? i.pid : uuid() };
}
function uuid() {
  if (window.crypto && crypto.randomUUID) { try { return crypto.randomUUID(); } catch (e) { /* insecure context */ } }
  const b = new Uint8Array(16); crypto.getRandomValues(b); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
function sanitizeIssues(a) {
  return (Array.isArray(a) ? a : []).filter(q => q && typeof q === 'object').slice(0, 500).map(q => ({
    id: typeof q.id === 'string' && q.id ? q.id.slice(0, 40) : uuid(), x: num(q.x), y: num(q.y),
    title: String(q.title ?? '').slice(0, 120), desc: String(q.desc ?? '').slice(0, 2000), status: q.status === 'closed' ? 'closed' : 'open',
    author: String(q.author ?? '').slice(0, 80), created: typeof q.created === 'string' ? q.created.slice(0, 30) : new Date().toISOString() }));
}
function sanitizeRoom(r) {
  r = r || {};
  return { area: num(r.area, 15), height: num(r.height, 2.6), ti: num(r.ti, 20), te: num(r.te, -12), n: num(r.n, 0.5), dU: num(r.dU, 0.05),
    comps: (Array.isArray(r.comps) ? r.comps : []).slice(0, 40).map(c => ({ name: String(c.name ?? '').slice(0, 40), a: num(c.a), u: num(c.u), f: num(c.f, 1) })) };
}
function bboxOf(polys, texts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const a of polys) for (let i = 0; i < a.length; i += 2) { const x = a[i], y = a[i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  for (const q of texts) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }
  return Number.isFinite(x0) ? [x0, y0, x1, y1] : null;
}
function sanitizeUnderlay(u) {
  if (!u || !Array.isArray(u.polys)) return null;
  const polys = u.polys.filter(Array.isArray).map(a => a.map(Number)).filter(a => a.length >= 4 && a.length % 2 === 0 && a.every(Number.isFinite));
  const texts = (Array.isArray(u.texts) ? u.texts : []).filter(q => Array.isArray(q) && q.length >= 4)
    .map(q => [num(q[0]), num(q[1]), num(q[2], 250), String(q[3]).slice(0, 80), num(q[4])]);
  return { name: String(u.name ?? 'plan.dxf').slice(0, 120), unit: num(u.unit, 1) || 1, visible: u.visible !== false,
    opacity: clamp(num(u.opacity, 0.85), 0.1, 1), polys, texts, bbox: bboxOf(polys, texts) };
}
function fromFile(d) {
  if (!d || typeof d !== 'object' || (!d.network && !d.nodes)) throw new Error(t('err_file'));
  if (num(d.schema_version, 1) > 1) throw new Error(t('err_schema'));
  const p = emptyProject(), dc = DEFAULT_CRITERIA(), c = d.criteria || {}, z = c.zeta || {};
  p.name = String(d.name ?? p.name).slice(0, 120);
  p.supply_temp_c = num(d.supply_temp_c, 55); p.return_temp_c = num(d.return_temp_c, 45);
  p.criteria = { v_max: num(c.v_max, dc.v_max), r_max: num(c.r_max, dc.r_max), min_d_inner_mm: num(c.min_d_inner_mm, dc.min_d_inner_mm),
    default_material: CATALOG[c.default_material] ? c.default_material : dc.default_material, snap_mm: num(c.snap_mm, dc.snap_mm),
    clear_mm: num(c.clear_mm, dc.clear_mm), insulation: c.insulation === 'none' ? 'none' : 'geg', wall_h_mm: num(c.wall_h_mm, dc.wall_h_mm),
    zeta: { elbow_90: num(z.elbow_90, dc.zeta.elbow_90), elbow_45: num(z.elbow_45, dc.zeta.elbow_45),
      tee_through: num(z.tee_through, dc.zeta.tee_through), tee_branch: num(z.tee_branch, dc.zeta.tee_branch) } };
  p.origin = { x: num(d.origin && d.origin.x), y: num(d.origin && d.origin.y) };
  const net = d.network || {};
  for (const n of (Array.isArray(net.nodes) ? net.nodes : [])) {
    if (!n || typeof n.id !== 'string' || !n.id || p.nodes[n.id]) continue;
    const kind = ['source', 'junction', 'terminal'].includes(n.kind) ? n.kind : 'junction';
    p.nodes[n.id] = { id: n.id, x: num(n.x), y: num(n.y), z: num(n.z), kind, name: String(n.name ?? '').slice(0, 80),
      demand_w: num(n.demand_w), dp_fixed_pa: num(n.dp_fixed_pa), source_dp_pa: num(n.source_dp_pa), auto: n.auto !== false };
  }
  for (const s of (Array.isArray(net.segments) ? net.segments : [])) {
    if (!s || typeof s.id !== 'string' || !s.id || p.segs[s.id] || !p.nodes[s.a] || !p.nodes[s.b] || s.a === s.b) continue;
    p.segs[s.id] = { id: s.id, a: s.a, b: s.b, material: CATALOG[s.material] ? s.material : p.criteria.default_material,
      size: typeof s.size === 'string' && s.size ? s.size : null, zeta_extra: num(s.zeta_extra), system: 'HEATING' };
  }
  if (d.rooms && typeof d.rooms === 'object') for (const k in d.rooms) if (p.nodes[k]) p.rooms[k] = sanitizeRoom(d.rooms[k]);
  if (d.underlay) p.underlay = sanitizeUnderlay(d.underlay);
  p.info = sanitizeInfo(d.info);
  p.building = sanitizeBuilding(d.building);
  p.schemes = sanitizeSchemes(d.schemes);
  p.stations = stationSanitize(d.stations);
  // layer state saved with the project (on/off per group and sub-layer)
  if (d.layers && typeof d.layers === 'object') {
    const g = {}, sl = {};
    for (const [k] of LAYERS) if (d.layers.g && typeof d.layers.g[k] === 'boolean') g[k] = d.layers.g[k];
    for (const k of Object.keys(LGROUP)) if (d.layers.s && typeof d.layers.s[k] === 'boolean') sl[k] = d.layers.s[k];
    p.layers = { g, s: sl }; opts.layers = Object.assign({}, opts.layers, g); opts.ly = Object.assign({}, sl);
  }
  p.criteria.auto_rad = c.auto_rad !== false; p.criteria.reserve_pct = clamp(num(c.reserve_pct, 10), 0, 100);
  p.issues = sanitizeIssues(d.issues);
  const ar = sanitizeArchRef(d.arch); if (ar) p.arch = ar;
  if (ar && d.archData && !ARCHS.has(ar.id)) { const a = sanitizeArch(d.archData); if (a) { ARCHS.set(ar.id, a); archPut(ar.id, a); } }
  return p;
}
// Same schema as the Python core (opentga.core.Project); extra keys are ignored there.
function toFile(withUnderlay, withArch) {
  const o = {
    schema_version: 1, app: 'OpenTGA ' + VERSION, name: P.name, supply_temp_c: P.supply_temp_c, return_temp_c: P.return_temp_c,
    network: {
      nodes: Object.values(P.nodes).map(n => ({ id: n.id, x: n.x, y: n.y, z: n.z, kind: n.kind, name: n.name,
        demand_w: n.demand_w, dp_fixed_pa: n.dp_fixed_pa, source_dp_pa: n.source_dp_pa, auto: n.auto !== false })),
      segments: Object.values(P.segs).map(s => ({ id: s.id, a: s.a, b: s.b, material: s.material, size: s.size,
        zeta_extra: s.zeta_extra, system: 'HEATING' })),
    },
    criteria: P.criteria, origin: P.origin, rooms: P.rooms, info: P.info, issues: P.issues, building: P.building, schemes: P.schemes || [], stations: P.stations || [],
    layers: { g: Object.assign({}, opts.layers || {}), s: Object.assign({}, opts.ly || {}) },
  };
  if (P.arch) o.arch = P.arch;
  if (withArch && arch()) o.archData = arch();
  if (withUnderlay) o.underlay = P.underlay ? { name: P.underlay.name, unit: P.underlay.unit, visible: P.underlay.visible,
    opacity: P.underlay.opacity, polys: P.underlay.polys, texts: P.underlay.texts } : null;
  return o;
}
function resetSeq() {
  seq.n = 0; seq.s = 0;
  for (const id in P.nodes) { const m = /^N(\d+)$/.exec(id); if (m) seq.n = Math.max(seq.n, +m[1]); }
  for (const id in P.segs) { const m = /^L(\d+)$/.exec(id); if (m) seq.s = Math.max(seq.s, +m[1]); }
}
function newId(prefix, key, map) { let id; do { id = prefix + (++seq[key]); } while (map[id]); return id; }
function nextName(prefix) {
  const used = new Set(Object.values(P.nodes).map(n => n.name));
  for (let i = 1; ; i++) { const s = prefix + ' ' + i; if (!used.has(s)) return s; }
}
function applyKindDefaults(n) {
  if (n.kind === 'terminal') {
    if (!(n.demand_w > 0)) n.demand_w = 1000;
    if (!(n.dp_fixed_pa > 0)) n.dp_fixed_pa = 3000;
    if (!n.name) n.name = nextName(t('hk'));
  } else if (n.kind === 'source' && !n.name) n.name = t('src_name');
}
function addNode(kind, x, y, z = 0) {
  const id = newId('N', 'n', P.nodes);
  const n = { id, x: Math.round(x), y: Math.round(y), z: Math.round(z), kind, name: '', demand_w: 0, dp_fixed_pa: 0, source_dp_pa: 0, auto: true };
  P.nodes[id] = n; applyKindDefaults(n); return id;
}
function addSeg(a, b, tmpl) {
  const id = newId('L', 's', P.segs);
  P.segs[id] = { id, a, b, material: tmpl ? tmpl.material : P.criteria.default_material, size: tmpl ? tmpl.size : null, zeta_extra: 0, system: 'HEATING' };
  return id;
}
function distToSegW(x, y, s) {
  const A = P.nodes[s.a], B = P.nodes[s.b], dx = B.x - A.x, dy = B.y - A.y, L2 = dx * dx + dy * dy;
  const u = L2 > 0 ? clamp(((x - A.x) * dx + (y - A.y) * dy) / L2, 0, 1) : 0;
  return Math.hypot(x - (A.x + u * dx), y - (A.y + u * dy));
}
function segAtPoint(x, y, tol = 2) {
  let best = null, bd = tol;
  for (const s of Object.values(P.segs)) { const d = distToSegW(x, y, s); if (d <= bd) { bd = d; best = s.id; } }
  return best;
}
function splitSeg(sid, x, y) {
  const s = P.segs[sid], A = P.nodes[s.a], B = P.nodes[s.b];
  if (Math.hypot(A.x - x, A.y - y) < 1) return s.a;
  if (Math.hypot(B.x - x, B.y - y) < 1) return s.b;
  const L = Math.hypot(B.x - A.x, B.y - A.y) || 1, u = Math.hypot(x - A.x, y - A.y) / L;
  const id = addNode('junction', x, y, A.z + (B.z - A.z) * u);
  const nb = s.b; s.b = id; addSeg(id, nb, s);
  return id;
}
const segBetween = (a, b) => Object.values(P.segs).some(s => (s.a === a && s.b === b) || (s.a === b && s.b === a));
const degree = id => (ADJ[id] || []).length;
function cleanup() {
  const adj = adjacency(P);
  for (const id in P.nodes) if (P.nodes[id].kind === 'junction' && adj[id].length === 0) { delete P.nodes[id]; delete P.rooms[id]; }
}

// ---------------- demo project (sample data) ----------------
function demoProject() {
  const p = emptyProject();
  p.name = t('demo_name'); p.supply_temp_c = 55; p.return_temp_c = 45;
  p.building = demoBuilding({ eg: t('fl_eg'), og: t('fl_og'), living: t('room_living'), kitchen: t('room_kitchen'), office: t('room_office'),
    hall: t('room_hall'), wc: t('room_wc'), tech: t('room_tech'), sleep: t('room_sleep'), kid1: t('room_kid') + ' 1', kid2: t('room_kid') + ' 2', bath: t('room_bath') });
  ventApply(p.building);
  p.info.theta_e = p.building.site.te;
  const net = demoNetwork({ hk: t('hk'), src: t('src_name'), hallEG: t('room_hall') + ' ' + t('fl_eg'), hallOG: t('room_hall') + ' ' + t('fl_og'), wc: t('room_wc'), kitchen: t('room_kitchen'),
    living: t('room_living'), office: t('room_office'), sleep: t('room_sleep'), kid1: t('room_kid') + ' 1', kid2: t('room_kid') + ' 2', bath: t('room_bath') });
  p.nodes = net.nodes; p.segs = net.segs;
  return p;
}

// ---------------- undo / commit / autosave ----------------
const snapshot = withU => JSON.stringify(toFile(!!withU));
function updateUndo() { $('#undoBtn').disabled = !undoStack.length; $('#redoBtn').disabled = !redoStack.length; }
function pushUndo(withU) { undoStack.push(snapshot(withU)); if (undoStack.length > 200) undoStack.shift(); redoStack.length = 0; updateUndo(); }
function restore(str) {
  const d = JSON.parse(str), u = P.underlay, o = P.origin, keepU = !('underlay' in d);
  P = fromFile(d);
  if (keepU) { P.underlay = u; P.origin = o; } else { uPath = null; uDirty = true; }
  resetSeq();
  if (sel && !selExists(sel)) sel = null;
  drawStart = null; updateDrawbar(); commit();
  if (typeof SCH !== 'undefined' && SCH.open) { SCH.sel = new Set(); SCH.msgs = null; SCH.bad = {}; if (!scCur()) SCH.id = P.schemes.length ? P.schemes[0].id : null; scRefresh(); }
  if (typeof STN !== 'undefined' && STN.open) { if (!stCur()) STN.id = P.stations.length ? P.stations[0].id : null; stRefresh(); }
}
function undo() {
  if (drawStart) { drawStart = null; updateDrawbar(); render(); }
  if (!undoStack.length) return;
  const top = undoStack.pop(); redoStack.push(snapshot('underlay' in JSON.parse(top))); restore(top); updateUndo();
}
function redo() {
  if (!redoStack.length) return;
  const top = redoStack.pop(); undoStack.push(snapshot('underlay' in JSON.parse(top))); restore(top); updateUndo();
}
let saveT = 0;
function scheduleSave() { clearTimeout(saveT); saveT = setTimeout(saveLocal, 400); }
function saveLocal() {
  LS.set('otga_project', JSON.stringify(toFile(false)));
  if (uDirty) {
    uDirty = false;
    const ok = LS.set('otga_underlay', P.underlay ? JSON.stringify(toFile(true).underlay) : '');
    if (!ok && !uWarned) { uWarned = true; toast(t('ls_full'), 6000); }
  }
}
// Building physics feeding the heating design: room heat loads -> radiator outputs
function buildingCalc() {
  const B = P.building;
  if (!B.rooms.length) { BG = null; AIR = null; HLR = null; WL = null; QTY = null; return []; }
  BG = buildingGeometry(B); AIR = airflowNetwork(B, BG); HLR = roomHeatLoads(B, BG, AIR);
  WL = wallLayout(B, BG); QTY = buildingQuantities(B, BG, WL);
  const issues = [], byRoom = {};
  for (const n of Object.values(P.nodes)) {
    if (n.kind !== 'terminal') continue;
    const r = roomAt(B, n.x, n.y, n.z); n.room = r ? r.id : null;
    if (r) (byRoom[r.id] = byRoom[r.id] || []).push(n);
  }
  const k = 1 + (P.criteria.reserve_pct || 0) / 100;
  for (const r of B.rooms) {
    const list = byRoom[r.id] || [], load = HLR.rooms[r.id].total;
    if (P.criteria.auto_rad) for (const n of list) if (n.auto !== false) n.demand_w = Math.ceil(load * k / list.length / 10) * 10;
    if (!list.length && r.role !== 'none' && load > 50) issues.push({ lvl: 'warn', k: 'iss_noheater', a: [r.name || r.id, Math.round(load)], room: r.id });
  }
  return issues;
}
function recalc(light) {
  ADJ = adjacency(P);
  const bIss = buildingCalc();
  RES = solveNetwork(P);
  RES.issues.push(...bIss);
  if (!light) {
    SYS = P.building.rooms.length && BG ? buildSystems(P, P.building, BG, WL, RES) : null;
    FS = SYS ? fireSafety(P.building, BG, WL, SYS) : null;
    EPLAN = SYS && SYS.el && SYS.el.circuits.length ? phasePlan(SYS.el.circuits) : null;
    // site: drain points below the backflow level, grease separator
    if (SYS) {
      const L = siteLayout(P.building, WL), f0 = floors()[0], kitchenQ = (P.building.fixtures || []).filter(f => ['sp', 'gs'].includes(f.type)).reduce((a, f) => a + FIXTURES[f.type].du, 0);
      const below = (P.building.fixtures || []).filter(f => { const r = P.building.rooms.find(q => q.id === f.room), fl = r && P.building.floors.find(q => q.id === r.floor); return fl && fl.elev + FIXTURES[f.type].zw < L.backflow; });
      SITEC = { below, L }; GREASE = greaseCheck(P.building, kitchenQ); void f0;
    } else { SITEC = null; GREASE = null; }
  }
  if (SYS) RES.issues.push(...SYS.issues);
  { const pi = light ? null : partsInfo(); if (pi && (pi.zaehl.fehlt || pi.eng.length)) RES.issues.push({ lvl: 'info', k: 'iss_parts', a: [pi.zaehl.fehlt, pi.eng.length] }); }
  if (FS) for (const c of FS.checks) if (!c.ok && c.k !== 'fs_win') { const fl = P.building.floors.find(q => q.id === c.a[0]), rm = P.building.rooms.find(q => q.id === c.a[0]); RES.issues.push({ lvl: 'warn', k: 'iss_' + c.k, a: [fl ? fl.name : rm ? rm.name : c.a[0], ...c.a.slice(1)] }); }
  if (FS) for (const r of FS.floors) if (r.kind === 'upper') for (const id of r.noWin || []) { const rm = P.building.rooms.find(q => q.id === id); RES.issues.push({ lvl: 'warn', k: 'iss_fs_nowin', a: [rm ? rm.name : id] }); }
  if (SYS && SYS.site && SYS.site.drain) for (const c of SYS.site.drain.checks) if (!c.ok) RES.issues.push({ lvl: 'warn', k: 'iss_' + c.k, a: c.a });
  if (GREASE && GREASE.required) RES.issues.push({ lvl: 'warn', k: 'iss_grease', a: [GREASE.size] });
  if (SITEC && SITEC.below.length) RES.issues.push({ lvl: 'warn', k: 'iss_backflow', a: [SITEC.below.length] });
  simDirty = true; if (simOn) scheduleSim();
  FIT = countFittings(P, sid => (RES.segs[sid] && RES.segs[sid].size) || P.segs[sid].size);
  CLR = clearanceCheck(P, RES);
  for (const c of CLR.slice(0, 50)) RES.issues.push({ lvl: 'warn', k: 'iss_clear', a: [c.a, c.b, c.clear], seg: c.a });
  renderSummary();
  if (V3) V3.invalidate();
}
function commit() { recalc(); updatePanel(); render(); scheduleSave(); updateEmpty(); }

// ---------------- view ----------------
const w2s = (x, y) => [(x - view.cx) * view.scale + W / 2, H / 2 - (y - view.cy) * view.scale];
const s2w = (sx, sy) => [(sx - W / 2) / view.scale + view.cx, view.cy - (sy - H / 2) / view.scale];
function zoomAt(sx, sy, f) {
  const [wx, wy] = s2w(sx, sy);
  view.scale = clamp(view.scale * f, 0.002, 6);
  view.cx = wx - (sx - W / 2) / view.scale; view.cy = wy + (sy - H / 2) / view.scale;
  render();
}
function bounds() {
  let b = null;
  const ext = (x0, y0, x1, y1) => { b = b ? [Math.min(b[0], x0), Math.min(b[1], y0), Math.max(b[2], x1), Math.max(b[3], y1)] : [x0, y0, x1, y1]; };
  for (const n of Object.values(P.nodes)) ext(n.x, n.y, n.x, n.y);
  for (const r of P.building.rooms) ext(r.x0, r.y0, r.x1, r.y1);
  if (arch()) ext(...arch().bbox);
  if (P.underlay && P.underlay.visible && P.underlay.bbox) ext(...P.underlay.bbox);
  if (siteMode() && WL && P.building.rooms.length) { const L = siteLayout(P.building, WL); ext(L.plot[0], L.plot[1], L.plot[2], L.plot[3]); ext(L.road[0], L.road[1], L.road[2], L.road[3]); }
  return b;
}
function fit() {
  const b = bounds();
  if (!W || !H) return;
  if (!b) { view.cx = 6000; view.cy = 4000; view.scale = Math.min(W, H) / 14000; render(); return; }
  const pad = isNarrow() ? 56 : 64, w = Math.max(b[2] - b[0], 2000), h = Math.max(b[3] - b[1], 2000);
  view.scale = clamp(Math.min((W - 2 * pad) / w, (H - 2 * pad) / h), 0.002, 6);
  view.cx = (b[0] + b[2]) / 2; view.cy = (b[1] + b[3]) / 2;
  render();
}
function centerOn(x, y) { view.cx = x; view.cy = y; if (view.scale < 0.04) view.scale = 0.06; render(); }
function resize() {
  const r = cv.getBoundingClientRect();
  DPR = window.devicePixelRatio || 1; W = r.width; H = r.height;
  cv.width = Math.max(1, Math.round(W * DPR)); cv.height = Math.max(1, Math.round(H * DPR));
  render();
}
function readColors() {
  const cs = getComputedStyle(document.documentElement);
  for (const k of ['cv-bg', 'cv-grid', 'cv-grid2', 'ink', 'sub', 'pipe', 'under', 'warn', 'err', 'sel', 'panel', 'accent', 'ok']) COL[k] = cs.getPropertyValue('--' + k).trim() || '#888';
  render();
}

// ---------------- rendering ----------------
let needDraw = false;
function render() { if (!needDraw) { needDraw = true; requestAnimationFrame(draw); } }
const VEL = [[0, [47, 128, 237]], [0.6, [39, 174, 96]], [0.9, [226, 180, 40]], [1.0, [242, 133, 50]], [1.25, [225, 50, 60]]];
function velColor(r) {
  if (r <= 0) return 'rgb(47,128,237)';
  for (let i = 1; i < VEL.length; i++) if (r <= VEL[i][0]) {
    const [a, ca] = VEL[i - 1], [b, cb] = VEL[i], u = (r - a) / (b - a);
    return `rgb(${ca.map((c, j) => Math.round(c + (cb[j] - c) * u)).join(',')})`;
  }
  return 'rgb(225,50,60)';
}
function drawGrid() {
  const levels = [[100, 1000], [500, 5000], [1000, 5000], [5000, 50000], [10000, 50000], [50000, 500000]];
  let minor = 50000, major = 500000;
  for (const [a, b] of levels) if (a * view.scale >= 12) { minor = a; major = b; break; }
  const [x0, y1] = s2w(0, 0), [x1, y0] = s2w(W, H);
  const lines = (step, color) => {
    ctx.beginPath();
    for (let x = Math.ceil(x0 / step) * step; x <= x1; x += step) { const sx = Math.round(w2s(x, 0)[0]) + 0.5; ctx.moveTo(sx, 0); ctx.lineTo(sx, H); }
    for (let y = Math.ceil(y0 / step) * step; y <= y1; y += step) { const sy = Math.round(w2s(0, y)[1]) + 0.5; ctx.moveTo(0, sy); ctx.lineTo(W, sy); }
    ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.stroke();
  };
  lines(minor, COL['cv-grid']); lines(major, COL['cv-grid2']);
}
function drawUnderlay() {
  const u = P.underlay;
  if (!u || !u.visible || (u.floor || floors()[0].id) !== activeFloor().id) return;
  if (!uPath) { uPath = new Path2D(); for (const a of u.polys) { uPath.moveTo(a[0], a[1]); for (let i = 2; i < a.length; i += 2) uPath.lineTo(a[i], a[i + 1]); } }
  ctx.save();
  ctx.globalAlpha = u.opacity;
  ctx.setTransform(DPR * view.scale, 0, 0, -DPR * view.scale, DPR * (W / 2 - view.cx * view.scale), DPR * (H / 2 + view.cy * view.scale));
  ctx.lineWidth = 1 / view.scale; ctx.strokeStyle = COL.under;
  ctx.stroke(uPath);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = COL.under; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  for (const [x, y, h, s, rot] of u.texts) {
    const px = h * view.scale;
    if (px < 6) continue;
    const [sx, sy] = w2s(x, y);
    if (sx < -400 || sx > W + 50 || sy < -50 || sy > H + 400) continue;
    ctx.font = `${Math.min(px, 48)}px ${FONT}`;
    if (rot) { ctx.save(); ctx.translate(sx, sy); ctx.rotate(-rot); ctx.fillText(s, 0, 0); ctx.restore(); } else ctx.fillText(s, sx, sy);
  }
  ctx.restore();
}
// ---- temperature colours and simulation frame
const TSTOPS = [[0, [49, 99, 206]], [0.3, [43, 170, 214]], [0.5, [64, 184, 110]], [0.7, [236, 196, 56]], [1, [221, 62, 52]]];
function tempColor(T, lo = 14, hi = 26, a = 1) {
  const u = clamp((T - lo) / (hi - lo), 0, 1);
  for (let i = 1; i < TSTOPS.length; i++) if (u <= TSTOPS[i][0]) {
    const [p0, c0] = TSTOPS[i - 1], [p1, c1] = TSTOPS[i], k = (u - p0) / (p1 - p0);
    return `rgba(${c0.map((c, j) => Math.round(c + (c1[j] - c) * k)).join(',')},${a})`;
  }
  return `rgba(221,62,52,${a})`;
}
const simFrame = () => (simOn && SIM && SIM.frames.length ? SIM.frames[clamp(Math.round(simT / 300), 0, SIM.frames.length - 1)] : null);
const roomIdx = id => (SIM ? SIM.rooms.indexOf(id) : -1);
function activeSegsOf(F) {
  const set = new Set();
  if (!F || !RES || !RES.ok) return set;
  for (const r of F.rad) if (r.Q > 5 && RES.terms[r.id]) RES.terms[r.id].path.forEach(sid => set.add(sid));
  return set;
}
// rooms, walls and windows of the active floor
function wallSegs(r) { // exterior intervals per side in world coordinates
  const g = BG && BG[r.id]; const out = [];
  if (!g) return out;
  for (const sd of SIDES_ALL) for (const [a, b] of g.extInt[sd]) {
    if (sd === 'S') out.push([sd, a, r.y0, b, r.y0]); else if (sd === 'N') out.push([sd, a, r.y1, b, r.y1]);
    else if (sd === 'W') out.push([sd, r.x0, a, r.x0, b]); else out.push([sd, r.x1, a, r.x1, b]);
  }
  return out;
}
function windowSpots(r) { // [{w, x0,y0,x1,y1}] windows placed evenly on the longest exterior interval of their side
  const res = [], g = BG && BG[r.id]; if (!g) return res;
  for (const sd of SIDES_ALL) {
    const ws = P.building.windows.filter(w => w.room === r.id && w.side === sd); if (!ws.length) continue;
    const iv = g.extInt[sd].slice().sort((p, q) => (q[1] - q[0]) - (p[1] - p[0]))[0]; if (!iv) continue;
    ws.forEach((w, k) => {
      const c = iv[0] + (iv[1] - iv[0]) * (k + 1) / (ws.length + 1), h = Math.min(w.w, (iv[1] - iv[0]) / ws.length) / 2;
      if (sd === 'S' || sd === 'N') { const y = sd === 'S' ? r.y0 : r.y1; res.push({ w, sd, x0: c - h, y0: y, x1: c + h, y1: y }); }
      else { const x = sd === 'W' ? r.x0 : r.x1; res.push({ w, sd, x0: x, y0: c - h, x1: x, y1: c + h }); }
    });
  }
  return res;
}
// ---- materials: plan colours and hatching (simplified DIN 1356 style)
const MATSTYLE = {
  plaster_gypsum: ['#efe8da', null], plaster_lime: ['#e6ddcb', null], sand_lime: ['#dcc3ad', 'diag'], brick_hlz: ['#dba98a', 'diag'],
  brick_solid: ['#c98f72', 'diag'], aac: ['#e7e0cf', 'dots'], concrete: ['#c6c6c6', 'cross'], screed: ['#d4cfc4', 'dots'],
  eps: ['#fbf3c4', 'zig'], xps: ['#f3dcc8', 'zig'], mineral_wool: ['#f8edb8', 'zig'], wood_fibre: ['#e9d3a6', 'zig'],
  timber: ['#d9b98a', 'grain'], gypsum_board: ['#eeeeee', null],
};
const matColor = m => (MATSTYLE[m] || ['#cccccc'])[0];
const PATS = {};
function matPattern(m) {
  const st = MATSTYLE[m] || ['#cccccc', null];
  if (!st[1]) return st[0];
  if (PATS[m]) return PATS[m];
  const c = document.createElement('canvas'); c.width = c.height = 12; const g = c.getContext('2d');
  g.fillStyle = st[0]; g.fillRect(0, 0, 12, 12); g.strokeStyle = 'rgba(60,50,40,0.55)'; g.fillStyle = 'rgba(60,50,40,0.5)'; g.lineWidth = 1;
  if (st[1] === 'diag' || st[1] === 'cross') { g.beginPath(); g.moveTo(-2, 14); g.lineTo(14, -2); g.moveTo(-8, 8); g.lineTo(8, -8); g.moveTo(4, 20); g.lineTo(20, 4); g.stroke(); }
  if (st[1] === 'cross') { g.beginPath(); g.moveTo(-2, -2); g.lineTo(14, 14); g.stroke(); }
  if (st[1] === 'dots') { g.fillRect(2, 3, 1.5, 1.5); g.fillRect(8, 8, 1.5, 1.5); }
  if (st[1] === 'zig') { g.beginPath(); g.moveTo(0, 6); g.lineTo(3, 2); g.lineTo(6, 10); g.lineTo(9, 2); g.lineTo(12, 6); g.stroke(); }
  if (st[1] === 'grain') { g.beginPath(); g.moveTo(0, 3); g.quadraticCurveTo(6, 0, 12, 3); g.moveTo(0, 9); g.quadraticCurveTo(6, 6, 12, 9); g.stroke(); }
  PATS[m] = ctx.createPattern(c, 'repeat');
  return PATS[m];
}
// plan box of an opening across its wall [x0, y0, x1, y1]
function openingBox(r, o) {
  const L = WL && WL[r.floor], T = L ? L.T : 360;
  let depth = T + 2;
  if (!o.ext && o.to) { const q = o.to; depth = (o.side === 'S' ? r.y0 - q.y1 : o.side === 'N' ? q.y0 - r.y1 : o.side === 'W' ? r.x0 - q.x1 : q.x0 - r.x1) + 2; }
  const h = o.w / 2;
  if (o.side === 'S') return [o.c - h, r.y0 - depth, o.c + h, r.y0 + 1];
  if (o.side === 'N') return [o.c - h, r.y1 - 1, o.c + h, r.y1 + depth];
  if (o.side === 'W') return [r.x0 - depth, o.c - h, r.x0 + 1, o.c + h];
  return [r.x1 - 1, o.c - h, r.x1 + depth, o.c + h];
}
const fillRectW = (R) => { const [p0, q0] = w2s(R[0], R[3]), [p1, q1] = w2s(R[2], R[1]); ctx.fillRect(p0, q0, p1 - p0, q1 - q0); };
function drawRooms(F) {
  const rooms = floorRooms(); if (!rooms.length) return;
  const fl = activeFloor(), L = WL && WL[fl.id];
  // room floors (temperature in simulation)
  for (const r of rooms) {
    const isSel = sel && sel.t === 'r' && sel.id === r.id, isHov = hover && hover.t === 'r' && hover.id === r.id, i = roomIdx(r.id);
    ctx.fillStyle = F && i >= 0 ? tempColor(F.Ta[i], 14, 26, 0.5) : (isSel ? 'rgba(76,148,255,0.12)' : isHov ? 'rgba(76,148,255,0.06)' : 'rgba(127,127,127,0.04)');
    fillRectW([r.x0, r.y0, r.x1, r.y1]);
  }
  if (!L) return;
  const fine = L.T * view.scale >= 5, wallsOn = layerOn('a_wall');
  const selWall = sel && sel.t === 'wall' && sel.floor === fl.id ? sel.kind : null, hovWall = hover && hover.t === 'wall' ? hover.kind : null;
  if (!wallsOn) { /* walls switched off */ } else if (fine) {
    for (const ly of L.ext) { ctx.fillStyle = matPattern(ly.mat); ly.rects.forEach(fillRectW); }
    ctx.fillStyle = matPattern(L.coreMat); L.intCore.forEach(fillRectW);
    ctx.fillStyle = matPattern(L.finMat); L.intFin.forEach(fillRectW);
  } else {
    ctx.fillStyle = COL.ink; for (const ly of L.ext) ly.rects.forEach(fillRectW); L.intCore.forEach(fillRectW); L.intFin.forEach(fillRectW);
  }
  // outlines of the wall solids
  const outline = (R, col, w) => { ctx.strokeStyle = col; ctx.lineWidth = w; for (const x of R) { const [p0, q0] = w2s(x[0], x[3]), [p1, q1] = w2s(x[2], x[1]); ctx.strokeRect(p0, q0, p1 - p0, q1 - q0); } };
  if (fine && wallsOn) { ctx.globalAlpha = 0.35; outline(L.ext.flatMap(l => l.rects), COL.ink, 0.6); outline(L.intCore, COL.ink, 0.6); ctx.globalAlpha = 1; }
  if (selWall || hovWall) {
    ctx.globalAlpha = selWall ? 0.35 : 0.2; ctx.fillStyle = COL.sel;
    ((selWall || hovWall) === 'ext' ? L.ext.flatMap(l => l.rects) : L.intCore.concat(L.intFin)).forEach(fillRectW); ctx.globalAlpha = 1;
  }
  // openings: clear the wall, then window or door symbol
  if (layerOn('a_open')) for (const r of rooms) for (const o of openingsOf(P.building, BG, r)) {
    const bx = openingBox(r, o), isSel = sel && sel.t === 'o' && sel.id === o.el.id;
    const horiz = o.side === 'S' || o.side === 'N';
    ctx.fillStyle = COL['cv-bg']; fillRectW(bx);
    const [p0, q0] = w2s(bx[0], bx[3]), [p1, q1] = w2s(bx[2], bx[1]);
    ctx.strokeStyle = isSel ? COL.sel : COL.ink; ctx.lineWidth = isSel ? 2 : 1;
    if (o.kind === 'window') {
      ctx.strokeRect(p0, q0, p1 - p0, q1 - q0);
      ctx.strokeStyle = '#3d8fd1'; ctx.lineWidth = isSel ? 2.5 : 1.6; ctx.beginPath();
      if (horiz) { const m = (q0 + q1) / 2; ctx.moveTo(p0, m - 1.5); ctx.lineTo(p1, m - 1.5); ctx.moveTo(p0, m + 1.5); ctx.lineTo(p1, m + 1.5); }
      else { const m = (p0 + p1) / 2; ctx.moveTo(m - 1.5, q0); ctx.lineTo(m - 1.5, q1); ctx.moveTo(m + 1.5, q0); ctx.lineTo(m + 1.5, q1); }
      ctx.stroke();
    } else {
      // jambs, leaf and swing into the owning room (DIN 1356 style)
      const wpx = o.w * view.scale;
      const face = o.side === 'S' ? w2s(o.c - o.w / 2, r.y0) : o.side === 'N' ? w2s(o.c - o.w / 2, r.y1) : o.side === 'W' ? w2s(r.x0, o.c - o.w / 2) : w2s(r.x1, o.c - o.w / 2);
      const inward = o.side === 'S' ? [0, -1] : o.side === 'N' ? [0, 1] : o.side === 'W' ? [1, 0] : [-1, 0]; // screen direction into the room
      const along = horiz ? [1, 0] : [0, -1];
      const hx = face[0], hy = face[1], lx = hx + inward[0] * wpx, ly = hy + inward[1] * wpx, ex = hx + along[0] * wpx, ey = hy + along[1] * wpx;
      ctx.strokeStyle = isSel ? COL.sel : (o.kind === 'front' ? COL.ink : COL.sub); ctx.lineWidth = isSel ? 2.4 : 1.4;
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(lx, ly); ctx.stroke();
      ctx.setLineDash([3, 3]); ctx.beginPath();
      const a0 = Math.atan2(ly - hy, lx - hx), a1 = Math.atan2(ey - hy, ex - hx);
      let da = a1 - a0; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
      ctx.arc(hx, hy, wpx, a0, a1, da < 0); ctx.stroke(); ctx.setLineDash([]);
    }
  }
  // overall dimensions of the floor (outer faces)
  if (!layerOn('a_dim')) return;
  const ob = L.outer.reduce((b, x) => [Math.min(b[0], x[0]), Math.min(b[1], x[1]), Math.max(b[2], x[2]), Math.max(b[3], x[3])], [Infinity, Infinity, -Infinity, -Infinity]);
  const [bx0, by0] = w2s(ob[0], ob[1]), [bx1, by1] = w2s(ob[2], ob[3]);
  ctx.strokeStyle = COL.sub; ctx.lineWidth = 1; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
  const yD = by0 + 26, xD = bx1 + 26;
  ctx.beginPath(); ctx.moveTo(bx0, yD); ctx.lineTo(bx1, yD); ctx.moveTo(bx0, yD - 5); ctx.lineTo(bx0, yD + 5); ctx.moveTo(bx1, yD - 5); ctx.lineTo(bx1, yD + 5);
  ctx.moveTo(xD, by0); ctx.lineTo(xD, by1); ctx.moveTo(xD - 5, by0); ctx.lineTo(xD + 5, by0); ctx.moveTo(xD - 5, by1); ctx.lineTo(xD + 5, by1); ctx.stroke();
  htext(`${fmt((ob[2] - ob[0]) / 1000, 2)} m`, (bx0 + bx1) / 2, yD - 3, COL.sub, `600 11px ${FONT}`);
  ctx.save(); ctx.translate(xD - 3, (by0 + by1) / 2); ctx.rotate(-Math.PI / 2); htext(`${fmt((ob[3] - ob[1]) / 1000, 2)} m`, 0, 0, COL.sub, `600 11px ${FONT}`); ctx.restore();
  if (hover && hover.t === 'wall' && hover.at) {
    const [hx, hy] = w2s(hover.at[0], hover.at[1]); ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    htext(hover.kind === 'ext' ? `AW1 · ${t('cons_ext_wall')} ${fmt(L.T / 10, 1)} cm: ${consText(P.building.cons.ext_wall.layers)}` : `IW1 · ${t('cons_int_wall')} ${fmt(consThickness(P.building.cons.int_wall) / 10, 1)} cm: ${consText(P.building.cons.int_wall.layers)}`, hx + 12, hy - 8, COL.sel, `600 12px ${FONT}`, 'ui');
  }
}
function drawAir() {
  if (!AIR || !AIR.mech || !(simOn || opts.air)) return;
  const rooms = {}; for (const r of floorRooms()) rooms[r.id] = r;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const arrow = (x, y, ang, q, col) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -7); ctx.lineTo(-3, 0); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill();
    ctx.restore();
    htext(`${fmt(q, 0)} m³/h`, x, y + 15, col, `600 10.5px ${FONT}`);
  };
  for (const f of AIR.flows) {
    const a = rooms[f.from], b = rooms[f.to];
    if (a && b) {
      let x, y;
      if (Math.abs(a.x1 - b.x0) <= 400 || Math.abs(b.x1 - a.x0) <= 400) { x = Math.abs(a.x1 - b.x0) <= 400 ? (a.x1 + b.x0) / 2 : (b.x1 + a.x0) / 2; y = (Math.max(a.y0, b.y0) + Math.min(a.y1, b.y1)) / 2; }
      else { y = Math.abs(a.y1 - b.y0) <= 400 ? (a.y1 + b.y0) / 2 : (b.y1 + a.y0) / 2; x = (Math.max(a.x0, b.x0) + Math.min(a.x1, b.x1)) / 2; }
      const [sx, sy] = w2s(x, y), [ax, ay] = w2s((a.x0 + a.x1) / 2, (a.y0 + a.y1) / 2), [bx, by] = w2s((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2);
      arrow(sx, sy, Math.atan2(by - ay, bx - ax), f.q, '#2a8fd6');
    } else if (a || b) {
      const r = a || b, [sx, sy] = w2s((r.x0 + r.x1) / 2 + 600, (r.y0 + r.y1) / 2 - 900);
      htext(`${a ? '↕ ' + t('air_stairs') : '↕ ' + t('air_stairs')} ${fmt(f.q, 0)} m³/h`, sx, sy, '#2a8fd6', `600 10.5px ${FONT}`);
    }
  }
  for (const r of Object.values(rooms)) {
    const [sx, sy] = w2s(r.x0 + 500, r.y1 - 450);
    if (r.sup > 0) htext(`↓ ${t('air_sup')} ${fmt(r.sup, 0)}`, sx + 30, sy, '#2a8fd6', `700 10.5px ${FONT}`);
    if (r.ext > 0) htext(`↑ ${t('air_ext')} ${fmt(r.ext, 0)}`, sx + 30, sy, '#c46a1b', `700 10.5px ${FONT}`);
  }
}
// ---------------- layers by trade (Ebenen) ----------------
// group, colour, sub-layers; every drawn element belongs to one sub-layer (2D, 3D and DXF)
const LAYERS = [
  ['arch', '#8a7a66', ['a_wall', 'a_open', 'a_stair', 'a_stamp', 'a_dim', 'a_wtype']],
  ['hzg', '#d42a3c', ['h_pipe', 'h_rad', 'h_plant']],
  ['tw', '#2e9e4f', ['t_pipe', 't_obj', 't_plant']],
  ['aw', '#8a6a3f', ['d_pipe', 'd_ground', 'd_rain']],
  ['lu', '#3fa0e8', ['l_duct', 'l_term', 'l_unit']],
  ['el', '#d4a017', ['e_cable', 'e_dev', 'e_board', 'e_earth']],
  ['bs', '#d93b30', ['b_route', 'b_rwm', 'b_rwmc', 'b_fw']],
  ['ex', '#a0643c', ['x_heat', 'x_rad', 'x_vent', 'x_dev', 'x_water', 'x_waste', 'x_ground', 'x_um']],
  ['site', '#6e8b3d', ['s_plot', 's_sewer', 's_util']],
  ['gen', '#7d8590', ['g_fit', 'g_ins', 'g_sup', 'g_check', 'g_text']],
];
const LGROUP = {}; for (const [g, , subs] of LAYERS) for (const k of subs) LGROUP[k] = g;
const LAYER_OFF = new Set(['b_rwmc', 'x_ground']); // sub-layers that start switched off (monitored areas of the detectors)
const subOn = k => (LAYER_OFF.has(k) ? !!(opts.ly && opts.ly[k] === true) : !opts.ly || opts.ly[k] !== false);
const layerOn = k => { const g = LGROUP[k] || k; if (opts.layers && opts.layers[g] === false) return false; return !LGROUP[k] || subOn(k); };
const segLayer = s => (s.sys === 'vl' || s.sys === 'rl' ? 'h_pipe' : s.sys === 'ww' ? (s.under ? 'd_ground' : 'd_pipe') : s.sys === 'rw' ? 'd_rain' : s.sys === 'el' ? 'e_cable' : s.sys === 'pe' ? 'e_earth' : LAYER_OF[s.sys] === 'lu' ? 'l_duct' : 't_pipe');
const eqLayer = k => ({ unit: 'l_unit', zul: 'l_term', abl: 'l_term', grille: 'l_term', vshaft: 'l_duct', gen: 'h_plant', buffer: 'h_plant', mag: 'h_plant', outdoor: 'h_plant', rad: 'h_rad', store: 't_plant', meter: 't_plant', entry: 't_plant', shaft: 't_pipe', board: 'e_board', pit: 'd_ground', exit: 'd_ground' })[k] || 'h_plant';
const LYCOL = { x_heat: '#d42a3c', x_rad: '#c8323f', x_vent: '#3f9fe8', x_dev: '#4a5fd0', x_water: '#2e9e4f', x_waste: '#96562a', x_ground: '#6b4a2a', x_um: '#e0a800' };
let lyOpen = null;
function saveLayers() { LS.set('otga_opts', JSON.stringify(opts)); P.layers = { g: Object.assign({}, opts.layers), s: Object.assign({}, opts.ly || {}) }; scheduleSave(); render(); if (V3) V3.invalidate(); }
function renderSysSw() {
  const el = $('#sysSw'); if (!el) return;
  const xx = exOf(), only = !P.building.rooms.length; if (only && !xx) { el.innerHTML = ''; return; }
  const coll = opts.lyColl ?? isNarrow();
  el.classList.toggle('coll', !!coll);
  let h = xx ? `<div class="lph">${['b', 'u', 'n'].map(k => `<button data-xph="${k}" class="${exPhase() === k ? 'on' : ''}" title="${esc(t('ex_ph_' + k + '_n'))}">${esc(t('ex_ph_' + k))}</button>`).join('')}</div>` : '';
  h += `<div class="lyh"><b data-lcoll="1">${coll ? '▸' : '▾'} ${esc(t('ly_title'))}</b><button data-lall="1" title="${esc(t('ly_all'))}">${esc(t('ly_all'))}</button><button data-lall="0" title="${esc(t('ly_none'))}">${esc(t('ly_none'))}</button></div>`;
  for (const [g, c, subs] of LAYERS) {
    if ((g === 'ex' && !xx) || (only && !['ex', 'arch'].includes(g))) continue;
    const on = layerOn(g), open = lyOpen === g || (only && g === 'ex' && lyOpen !== '-');
    h += `<div class="lyg"><button data-lg="${g}" class="${on ? 'on' : ''}" title="${esc(t('ly_' + g))}"><i style="color:${c};background:${on ? c : 'transparent'}"></i><span>${esc(t('ly_' + g))}</span></button><button class="lyx" data-lx="${g}" aria-label="${esc(t('ly_sub'))}">${open ? '▾' : '▸'}</button></div>`;
    if (open) for (const k of subs) { const so = subOn(k), c = LYCOL[k] || LAYERS.find(q => q[0] === g)[1]; h += `<button class="lys ${so ? 'on' : ''}" data-ly="${k}"><i style="color:${c};background:${so ? c : 'transparent'}"></i><span>${esc(t('ly_' + k))}</span></button>`; }
  }
  el.innerHTML = h;
}
$('#sysSw').addEventListener('click', e => {
  if (e.target.closest('[data-lcoll]')) { opts.lyColl = !(opts.lyColl ?? isNarrow()); LS.set('otga_opts', JSON.stringify(opts)); renderSysSw(); return; }
  const b = e.target.closest('button'); if (!b) return;
  opts.layers = Object.assign({}, opts.layers || {}); opts.ly = Object.assign({}, opts.ly || {});
  if (b.dataset.xph) { setPhase(b.dataset.xph); return; }
  if (b.dataset.lx) { lyOpen = lyOpen === b.dataset.lx || (lyOpen == null && b.dataset.lx === 'ex' && !P.building.rooms.length) ? '-' : b.dataset.lx; renderSysSw(); return; }
  if (b.dataset.lall) { const v = b.dataset.lall === '1'; for (const [g, , subs] of LAYERS) { opts.layers[g] = v; for (const k of subs) opts.ly[k] = true; } }
  else if (b.dataset.lg) opts.layers[b.dataset.lg] = !layerOn(b.dataset.lg);
  else if (b.dataset.ly) { const k = b.dataset.ly; opts.ly[k] = !subOn(k); if (opts.ly[k]) opts.layers[LGROUP[k]] = true; }
  renderSysSw(); saveLayers();
});

// ---------------- text: scaled like drawing text, collected and placed without overlaps ----------------
// Font sizes in the code are the sizes at 1:50 on paper (1 mm ≈ 4.4 px); text grows and shrinks with the zoom and
// is left out when it would be smaller than 5.5 px or would cover text of a higher priority.
let TQ = [], TPRIO = 1, TK = 1, LBL = [];
const siteMode = () => floorId === 'SITE';
const sheetScale = () => (siteMode() ? 200 : num(opts.sheet, 50));
function htext(s, x, y, color, font, mode) {
  if (mode === 'ui') { ctx.font = font; ctx.lineJoin = 'round'; ctx.lineWidth = 3.5; ctx.strokeStyle = COL['cv-bg']; ctx.strokeText(s, x, y); ctx.fillStyle = color; ctx.fillText(s, x, y); return; }
  TQ.push({ s: String(s), x, y, color, font, force: mode === 'force', prio: TPRIO + (mode === 'force' ? 100 : 0), T: ctx.getTransform(), al: ctx.textAlign, bl: ctx.textBaseline, i: TQ.length });
}
function flushText() {
  TQ.sort((a, b) => b.prio - a.prio || a.i - b.i);
  for (const q of TQ) {
    const m = /(\d+(?:\.\d+)?)px/.exec(q.font); if (!m) continue;
    const px = parseFloat(m[1]) * TK; if (px < 5.5 && !q.force) continue;
    const f = q.font.replace(m[0], Math.max(px, 5.5).toFixed(1) + 'px');
    ctx.setTransform(q.T); ctx.textAlign = q.al; ctx.textBaseline = q.bl; ctx.font = f;
    const w = ctx.measureText(q.s).width, h = Math.max(px, 5.5);
    const x0 = q.al === 'center' ? q.x - w / 2 : q.al === 'right' || q.al === 'end' ? q.x - w : q.x;
    const y0 = q.bl === 'middle' ? q.y - h / 2 : q.bl === 'top' ? q.y : q.y - h;
    const T = q.T, c4 = [[x0 - 1, y0 - 1], [x0 + w + 1, y0 - 1], [x0 + w + 1, y0 + h + 1], [x0 - 1, y0 + h + 1]].map(([a, b]) => [T.a * a + T.c * b + T.e, T.b * a + T.d * b + T.f]);
    const bb = [Math.min(...c4.map(p => p[0])), Math.min(...c4.map(p => p[1])), Math.max(...c4.map(p => p[0])), Math.max(...c4.map(p => p[1]))];
    if (!q.force && LBL.some(r => r[0] < bb[2] && r[2] > bb[0] && r[1] < bb[3] && r[3] > bb[1])) continue;
    LBL.push(bb);
    ctx.lineJoin = 'round'; ctx.lineWidth = 3.5; ctx.strokeStyle = COL['cv-bg']; ctx.strokeText(q.s, q.x, q.y); ctx.fillStyle = q.color; ctx.fillText(q.s, q.x, q.y);
  }
  TQ = []; ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
// reserve a screen box (device px) for a frame drawn by the caller (room stamps)
const reserve = (x0, y0, x1, y1) => LBL.push([x0 * DPR, y0 * DPR, x1 * DPR, y1 * DPR]);

// ---------------- room stamps (DIN 277 terms: net floor area, perimeter, clear height) ----------------
const USES = ['living', 'kitchen', 'office', 'sleep', 'kid', 'hall', 'wc', 'bath', 'tech', 'store', 'kita', 'meeting', 'class', 'shop', 'resto', 'work', 'other'];
const FINISHES = ['parkett', 'fliesen', 'vinyl', 'estrich', 'teppich'];
function roomNo(r) {
  const fl = floors(), i = fl.findIndex(f => f.id === r.floor), list = P.building.rooms.filter(q => q.floor === r.floor);
  return `${Math.max(0, i)}.${String(list.indexOf(r) + 1).padStart(2, '0')}`;
}
function clearHeight(r) {
  const fl = floors(), i = fl.findIndex(f => f.id === r.floor), f = fl[i], nx = fl[i + 1], B = P.building;
  const roofBelow = (B.cons.roof.layers || []).filter(l => MATERIALS[l[0]] && MATERIALS[l[0]].l >= 0.06).reduce((s, l) => s + l[1], 0);
  const C = nx ? nx.elev - consThickness(B.cons.ceiling) : f.elev + f.height - roofBelow;
  return C - f.elev;
}
function drawRoomStamps(F) {
  if (!layerOn('a_stamp')) return;
  const B = P.building, sc = view.scale;
  TPRIO = 60;
  for (const r of floorRooms()) {
    const wpx = (r.x1 - r.x0) * sc, hpx = (r.y1 - r.y0) * sc; if (wpx < 40 || hpx < 30) continue;
    const i = roomIdx(r.id), A = (r.x1 - r.x0) * (r.y1 - r.y0) / 1e6, U = 2 * (r.x1 - r.x0 + r.y1 - r.y0) / 1000, hl = HLR && HLR.rooms[r.id];
    const lines = [[`${roomNo(r)}  ${r.name || r.id}`, `700 12px ${FONT}`, COL.ink], [`NGF ${fmt(A, 2)} m²`, `600 11px ${FONT}`, COL.ink],
      [`U ${fmt(U, 2)} m · LH ${fmt(clearHeight(r) / 1000, 2)} m`, `10px ${FONT}`, COL.sub],
      [`${t('fin_' + (r.finish || 'estrich'))} · ${fmt(r.ti, 0)} °C${hl ? ' · ' + fmt(hl.total, 0) + ' W' : ''}`, `10px ${FONT}`, COL.sub]];
    if (F && i >= 0) lines.splice(1, 0, [`${fmt(F.Ta[i], 1)} °C · ${t('sim_valve')} ${fmt(F.valve[i] * 100, 0)} %`, `700 12px ${FONT}`, COL.ink]);
    const k = Math.min(1.4, TK), lh = 13 * k;
    ctx.font = `600 ${11 * k}px ${FONT}`;
    const w = Math.max(...lines.map(l => { ctx.font = l[1].replace(/(\d+(?:\.\d+)?)px/, (_, p) => (parseFloat(p) * k).toFixed(1) + 'px'); return ctx.measureText(l[0]).width; })) + 10 * k, h = lines.length * lh + 6 * k;
    if (w > wpx - 6 || h > hpx - 6 || 9 * k < 5.5) { // small room or far out: name only
      if (wpx > 30) { ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const [cx, cy] = w2s((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2); htext(`${roomNo(r)} ${r.name || ''}`, cx, cy, COL.ink, `700 11px ${FONT}`); }
      continue;
    }
    // position: centre of the room, moved off fixtures, stairs and plant
    const obst = [];
    for (const f of B.fixtures || []) if (f.room === r.id) { const T2 = FIXTURES[f.type], tr = f.rot === 90 || f.rot === 270; obst.push([f.x - (tr ? T2.d : T2.w) / 2, f.y - (tr ? T2.w : T2.d) / 2, f.x + (tr ? T2.d : T2.w) / 2, f.y + (tr ? T2.w : T2.d) / 2]); }
    for (const s of B.stairs || []) { const g = stairGeom(B, s); if (g.f.id === r.floor || (g.up && g.up.id === r.floor)) obst.push([s.x0, s.y0, s.x1, s.y1]); }
    if (SYS) for (const e of SYS.equip) if (e.floor === r.floor && !['zul', 'abl', 'grille', 'pit'].includes(e.kind)) obst.push([e.x - e.w / 2, e.y - (e.d || e.w) / 2, e.x + e.w / 2, e.y + (e.d || e.w) / 2]);
    const ww = w / sc, hh = h / sc, cx0 = (r.x0 + r.x1) / 2, cy0 = (r.y0 + r.y1) / 2;
    let best = [cx0, cy0], bs = Infinity;
    for (let a = 0; a <= 6; a++) for (let b = 0; b <= 6; b++) {
      const cx = r.x0 + ww / 2 + 80 + (r.x1 - r.x0 - ww - 160) * a / 6, cy = r.y0 + hh / 2 + 80 + (r.y1 - r.y0 - hh - 160) * b / 6;
      const box = [cx - ww / 2, cy - hh / 2, cx + ww / 2, cy + hh / 2], hit = obst.some(o => o[0] < box[2] && o[2] > box[0] && o[1] < box[3] && o[3] > box[1]);
      const s = (hit ? 1e9 : 0) + Math.hypot(cx - cx0, cy - cy0); if (s < bs) { bs = s; best = [cx, cy]; }
    }
    const [sx, sy] = w2s(best[0], best[1]), x0 = sx - w / 2, y0 = sy - h / 2;
    ctx.fillStyle = COL['cv-bg']; ctx.globalAlpha = 0.92; ctx.fillRect(x0, y0, w, h); ctx.globalAlpha = 1;
    const isSel = sel && sel.t === 'r' && sel.id === r.id;
    ctx.strokeStyle = isSel ? COL.sel : COL.sub; ctx.lineWidth = isSel ? 1.6 : 0.8; ctx.strokeRect(x0, y0, w, h);
    ctx.beginPath(); ctx.moveTo(x0, y0 + lh + 3 * k); ctx.lineTo(x0 + w, y0 + lh + 3 * k); ctx.stroke();
    reserve(x0, y0, x0 + w, y0 + h);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    lines.forEach((l, j) => htext(l[0], x0 + 5 * k, y0 + 3 * k + lh * (j + 0.5), l[2], l[1], 'force'));
  }
  TPRIO = 1;
}

// ---------------- wall types (tags on the walls, legend with the build-ups) ----------------
function consText(L) { return L.map(([m, d]) => `${fmt(d)} ${matLabel(m)}`).join(' | '); }
function drawWallTypes() {
  const fl = activeFloor(), L = WL && WL[fl.id], B = P.building; if (!L || !layerOn('a_wtype')) return;
  const sc = view.scale, k = TK;
  const tag = (txt, R, out) => {
    if (!R || !R.length) return null;
    const r = R.reduce((a, q) => (Math.max(q[2] - q[0], q[3] - q[1]) > Math.max(a[2] - a[0], a[3] - a[1]) ? q : a), R[0]);
    const horiz = r[2] - r[0] >= r[3] - r[1], cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2;
    const [ax, ay] = w2s(cx, cy), d = (out ? 900 : 700) * sc;
    const [tx, ty] = horiz ? [ax + d * 0.6, ay + (out ? (cy < (L.outer[0][1] + L.outer[0][3]) / 2 ? d : -d) : -d)] : [ax + (out ? (cx < (L.outer[0][0] + L.outer[0][2]) / 2 ? -d : d) : d), ay - d * 0.6];
    ctx.strokeStyle = COL.ink; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.beginPath(); ctx.arc(ax, ay, 2, 0, 7); ctx.fillStyle = COL.ink; ctx.fill();
    const w = 30 * k, h = 15 * k;
    ctx.fillStyle = COL['cv-bg']; ctx.beginPath(); ctx.ellipse(tx, ty, w / 2, h / 2, 0, 0, 7); ctx.fill(); ctx.stroke();
    TPRIO = 40; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; htext(txt, tx, ty, COL.ink, `700 10px ${FONT}`, 'force'); TPRIO = 1;
    return [tx, ty];
  };
  if (9 * k < 5.5) return;
  tag('AW1', L.ext[L.ext.length - 1] && L.ext[L.ext.length - 1].rects, true);
  tag('IW1', L.intCore, false);
  TPRIO = 1;
}
// legend of the build-ups (fixed size, bottom left of the plan): layer strip to scale and the layers in words
function drawLegend() {
  const fl = activeFloor(), B = P.building; if (!WL || !WL[fl.id] || !layerOn('a_wtype') || W < 640 || H < 560 || simOn) return;
  const fi = floors().findIndex(f => f.id === fl.id), gk = fi === 0 ? 'floor_ground' : 'ceiling';
  const rows = [['AW1', t('cons_ext_wall'), B.cons.ext_wall.layers, consU('ext_wall', B.cons.ext_wall).U], ['IW1', t('cons_int_wall'), B.cons.int_wall.layers, null], [fi === 0 ? 'BP1' : 'DE1', t('cons_' + gk), B.cons[gk].layers, consU(gk, B.cons[gk]).U]];
  ctx.font = `10px ${FONT}`;
  const ls = $('#leftSw') ? $('#leftSw').getBoundingClientRect() : null, cr = cv.getBoundingClientRect();
  let left = Math.min(W - 300, (ls ? ls.right - cr.left : 0) + 12), bw = Math.min(W - left - 70, 420);
  if (bw < 220) return;
  const wrap = L => { const out = [[]]; for (const [m, d] of L) { const s2 = `${fmt(d)} ${matLabel(m)}`, cur = out[out.length - 1], tr = cur.concat([s2]).join(' | '); if (cur.length && ctx.measureText(tr).width > bw - 16) out.push([s2]); else cur.push(s2); } return out.map(q => q.join(' | ')); };
  let wr = rows.map(r => wrap(r[2])), bh = 18 + rows.reduce((a, r, k) => a + 30 + wr[k].length * 12, 0);
  if (ls && H - bh - 24 > ls.bottom - cr.top && W > 520) { left = 12; bw = Math.min(W - 90, 420); wr = rows.map(r => wrap(r[2])); bh = 18 + rows.reduce((a, r, k) => a + 30 + wr[k].length * 12, 0); }
  const x0 = Math.max(12, left), y0 = H - bh - 12;
  ctx.fillStyle = COL['cv-bg']; ctx.globalAlpha = 0.93; ctx.fillRect(x0, y0, bw, bh); ctx.globalAlpha = 1; ctx.strokeStyle = COL.sub; ctx.lineWidth = 0.8; ctx.strokeRect(x0, y0, bw, bh);
  ctx.fillStyle = COL.ink; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = `700 11px ${FONT}`; ctx.fillText(t('lg_title'), x0 + 8, y0 + 10);
  let y = y0 + 20;
  rows.forEach(([code, name, layers, U], k) => {
    const d = layers.reduce((a, l) => a + l[1], 0);
    ctx.font = `700 10.5px ${FONT}`; ctx.fillStyle = COL.ink; ctx.fillText(`${code} · ${name} · d = ${fmt(d / 10, 1)} cm${U ? ` · U = ${fmt(U, 2)} W/(m²K)` : ''}`, x0 + 8, y + 7);
    let x = x0 + 8; const sw = bw - 16;
    for (const [m, dd] of layers) { const w = Math.max(3, sw * dd / d); ctx.fillStyle = matPattern(m); ctx.fillRect(x, y + 14, w, 9); ctx.strokeStyle = COL.sub; ctx.lineWidth = 0.5; ctx.strokeRect(x, y + 14, w, 9); x += w; }
    ctx.font = `10px ${FONT}`; ctx.fillStyle = COL.sub; wr[k].forEach((ln, i) => ctx.fillText(ln, x0 + 8, y + 32 + i * 12));
    y += 30 + wr[k].length * 12;
  });
  reserve(x0, y0, x0 + bw, y0 + bh);
}

// ---------------- north arrow ----------------
function drawNorth() {
  const ang = num(P.building.site && P.building.site.north, 0) * Math.PI / 180, x = W - 40, y = viewMode === 'split' ? 46 : 150, r = 19;
  ctx.save(); ctx.translate(x, y);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fillStyle = COL['cv-bg']; ctx.globalAlpha = 0.9; ctx.fill(); ctx.globalAlpha = 1; ctx.strokeStyle = COL.ink; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.rotate(ang);
  ctx.beginPath(); ctx.moveTo(0, -r + 2); ctx.lineTo(7, 9); ctx.lineTo(0, 4); ctx.closePath(); ctx.fillStyle = COL.ink; ctx.fill();
  ctx.beginPath(); ctx.moveTo(0, -r + 2); ctx.lineTo(-7, 9); ctx.lineTo(0, 4); ctx.closePath(); ctx.stroke();
  ctx.fillStyle = COL.ink; ctx.font = `800 11px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillText('N', 0, -r - 2);
  ctx.restore();
}

// ---------------- stairs in the plan (DIN 1356-1: cut at about 1 m, parts above dashed; walking line) ----------------
function drawStairs() {
  if (!layerOn('a_stair')) return;
  const B = P.building, fl = activeFloor(), sc = view.scale;
  for (const s of B.stairs || []) {
    const g = stairGeom(B, s), lower = g.f.id === fl.id, upper = g.up && g.up.id === fl.id; if (!lower && !upper) continue;
    const isSel = sel && sel.t === 'st' && sel.id === s.id, col = isSel ? COL.sel : COL.ink;
    const rectS = (R, dash, fill) => { const [p0, q0] = w2s(R[0], R[3]), [p1, q1] = w2s(R[2], R[1]); if (fill) { ctx.fillStyle = fill; ctx.fillRect(p0, q0, p1 - p0, q1 - q0); } ctx.setLineDash(dash ? [6, 4] : []); ctx.strokeRect(p0, q0, p1 - p0, q1 - q0); ctx.setLineDash([]); };
    ctx.strokeStyle = col; ctx.lineWidth = isSel ? 1.8 : 1;
    const cutZ = g.f.elev + 1000;
    if (lower) {
      for (const st of g.steps) rectS(st.r, st.z > cutZ, st.z > cutZ ? null : 'rgba(200,190,170,0.18)');
      if (g.landing) rectS(g.landing.r, true, null);
      // break line across the flight at the cut
      const cut = g.steps.find(st => st.z > cutZ);
      if (cut) { const r = cut.r, [p0, q0] = w2s(r[0], r[1]), [p1, q1] = w2s(r[2], r[3]); ctx.lineWidth = 1.4; ctx.beginPath(); const mx = (p0 + p1) / 2, my = (q0 + q1) / 2; ctx.moveTo(p0, q1); ctx.lineTo(mx - 4, my); ctx.lineTo(mx + 4, my); ctx.lineTo(p1, q0); ctx.stroke(); }
    } else {
      ctx.fillStyle = 'rgba(127,127,127,0.06)'; const [v0, w0] = w2s(g.voidR[0], g.voidR[3]), [v1, w1] = w2s(g.voidR[2], g.voidR[1]); ctx.fillRect(v0, w0, v1 - v0, w1 - w0);
      for (const st of g.steps) rectS(st.r, false, null);
      if (g.landing) rectS(g.landing.r, false, null);
      ctx.lineWidth = 2.4; ctx.strokeStyle = isSel ? COL.sel : COL.ink;
      for (const rl of g.rails) { const [a0, b0] = w2s(rl[0], rl[1]), [a1, b1] = w2s(rl[2], rl[3]); ctx.beginPath(); ctx.moveTo(a0, b0); ctx.lineTo(a1, b1); ctx.stroke(); }
    }
    // walking line from the first riser (circle) to the last (arrow)
    ctx.strokeStyle = col; ctx.lineWidth = 1.2;
    const pts = g.walk.map(p => w2s(p[0], p[1]));
    let cutAt = lower ? g.walk.findIndex(p => p[2] > cutZ) : -1;
    ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    if (lower && cutAt > 0) { ctx.stroke(); ctx.setLineDash([5, 4]); ctx.beginPath(); pts.slice(cutAt - 1).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); }
    ctx.stroke(); ctx.setLineDash([]);
    const [fx, fy] = pts[0]; ctx.beginPath(); ctx.arc(fx, fy, Math.max(3, 60 * sc), 0, 7); ctx.fillStyle = COL['cv-bg']; ctx.fill(); ctx.stroke();
    const [ex, ey] = pts[pts.length - 1], [px, py] = pts[pts.length - 2], an = Math.atan2(ey - py, ex - px), ah = Math.max(6, 150 * sc);
    ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex - ah * Math.cos(an - 0.4), ey - ah * Math.sin(an - 0.4)); ctx.lineTo(ex - ah * Math.cos(an + 0.4), ey - ah * Math.sin(an + 0.4)); ctx.closePath(); ctx.fillStyle = col; ctx.fill();
    TPRIO = 20; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    htext(`${g.n} STG ${fmt(g.rise / 10, 2)}/${fmt(g.a / 10, 1)}`, fx + 8, fy + 6, col, `600 10.5px ${FONT}`);
    if (lower) htext(t('st_up'), fx + 8, fy + 20, COL.sub, `10px ${FONT}`);
    TPRIO = 1;
  }
}
function hitStair(sx, sy) {
  const [wx, wy] = s2w(sx, sy), fl = activeFloor();
  for (const s of P.building.stairs || []) { const g = stairGeom(P.building, s); if ((g.f.id === fl.id || (g.up && g.up.id === fl.id)) && wx >= s.x0 && wx <= s.x1 && wy >= s.y0 && wy <= s.y1) return s; }
  return null;
}

// ---------------- fire protection in the plan ----------------
const FIRE = '#d93b30', ESC = '#1f9d55';
function drawFire() {
  if (!FS) return;
  const fl = activeFloor(), sc = view.scale, f0 = floors()[0];
  const inFl = z => z >= fl.elev - 300 && z < fl.elev + fl.height - 300;
  // escape routes (first route over the stairs to the front door)
  if (layerOn('b_route')) {
    TPRIO = 15;
    const drawn = new Set();
    for (const rt of FS.routes) {
      if (!rt.pts.length) continue;
      const pts = rt.pts.filter(p => inFl(p[2])); if (pts.length < 2) continue;
      const key = pts.map(p => p.map(Math.round).join(',')).join(';'); if (drawn.has(key)) continue; drawn.add(key);
      const S = pts.map(p => w2s(p[0], p[1]));
      ctx.strokeStyle = ESC; ctx.lineWidth = 2.2; ctx.setLineDash([10, 5]); ctx.beginPath(); S.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); ctx.setLineDash([]);
      for (let i = 1; i < S.length; i++) { const [ax, ay] = S[i - 1], [bx, by] = S[i], L = Math.hypot(bx - ax, by - ay); if (L < 40) continue; const mx = (ax + bx) / 2, my = (ay + by) / 2, an = Math.atan2(by - ay, bx - ax); ctx.save(); ctx.translate(mx, my); ctx.rotate(an); ctx.fillStyle = ESC; ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(-5, -5); ctx.lineTo(-5, 5); ctx.closePath(); ctx.fill(); ctx.restore(); }
      const r0 = P.building.rooms.find(q => q.id === rt.room);
      if (r0 && r0.floor === fl.id) { ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; htext(`${t('fs_rw1')} ${fmt(rt.len / 1000, 1)} m`, S[0][0] + 6, S[0][1] - 4, ESC, `700 10px ${FONT}`); }
    }
    // exits and rescue windows
    for (const x of FS.exits) if (fl === f0) {
      const [ex, ey] = w2s(x.out[0], x.out[1]), w = 22, h = 13;
      ctx.fillStyle = ESC; ctx.fillRect(ex - w / 2, ey - h / 2, w, h); ctx.fillStyle = '#fff'; ctx.font = `800 9px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('➜', ex, ey);
      ctx.textBaseline = 'top'; htext(t(x.kind === 'front' ? 'fs_exit' : 'fs_exit2'), ex, ey + 9, ESC, `700 10px ${FONT}`);
    }
    for (const w of FS.win) if (w.floor === fl.id && w.ok) {
      const [x, y] = w2s(w.at[0], w.at[1]), r = Math.max(7, 160 * sc);
      ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = FIRE; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = FIRE; ctx.font = `800 ${Math.max(7, r * 0.9)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('R', x, y + 0.5);
      ctx.textBaseline = 'top'; htext(`${t('fs_rwin')} ${fmt(w.clear.w / 1000, 2)} × ${fmt(w.clear.h / 1000, 2)}`, x, y + r + 2, FIRE, `600 9.5px ${FONT}`);
    }
    TPRIO = 1;
  }
  // smoke alarms
  // monitored area of every detector (circle of the horizontal distance, corridor: along the axis)
  if (layerOn('b_rwm') && layerOn('b_rwmc')) for (const s of FS.smoke) {
    if (s.floor !== fl.id) continue;
    const r = P.building.rooms.find(q => q.id === s.room); if (!r) continue;
    const [ax, ay] = w2s(r.x0, r.y1), [bx, by] = w2s(r.x1, r.y0), [x, y] = w2s(s.x, s.y);
    ctx.save(); ctx.beginPath(); ctx.rect(ax, ay, bx - ax, by - ay); ctx.clip();
    ctx.beginPath(); ctx.arc(x, y, s.cover * sc, 0, 7); ctx.fillStyle = 'rgba(217,59,48,0.07)'; ctx.fill();
    ctx.strokeStyle = 'rgba(217,59,48,0.55)'; ctx.lineWidth = 1; ctx.setLineDash([5, 4]); ctx.stroke(); ctx.setLineDash([]); ctx.restore();
  }
  if (layerOn('b_rwm')) for (const s of FS.smoke) {
    if (s.floor !== fl.id) continue;
    const [x, y] = w2s(s.x, s.y), r = Math.max(6, 110 * sc);
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = FIRE; ctx.lineWidth = 1.6; ctx.setLineDash(s.req ? [] : [3, 2]); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = FIRE; ctx.font = `800 ${Math.max(6, r * 0.75)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('RM', x, y + 0.5);
  }
  // fire brigade: access path, ladder positions, shut-off valves and main switch (ground floor plan)
  if (layerOn('b_fw') && fl === f0) drawFireBrigade();
}
function drawFireBrigade() {
  const sc = view.scale;
  TPRIO = 12;
  for (const a of FS.access) {
    const [p, q] = a.pts, horiz = Math.abs(q[1] - p[1]) < 1, h = a.w / 2;
    const R = horiz ? [Math.min(p[0], q[0]), p[1] - h, Math.max(p[0], q[0]), p[1] + h] : [p[0] - h, Math.min(p[1], q[1]), p[0] + h, Math.max(p[1], q[1])];
    const [x0, y0] = w2s(R[0], R[3]), [x1, y1] = w2s(R[2], R[1]);
    ctx.fillStyle = 'rgba(217,59,48,0.08)'; ctx.fillRect(x0, y0, x1 - x0, y1 - y0); ctx.strokeStyle = FIRE; ctx.lineWidth = 1.2; ctx.setLineDash([8, 4]); ctx.strokeRect(x0, y0, x1 - x0, y1 - y0); ctx.setLineDash([]);
    ctx.save(); ctx.translate((x0 + x1) / 2, (y0 + y1) / 2); if (!horiz) ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; htext(t('fs_access'), 0, 0, FIRE, `700 10px ${FONT}`); ctx.restore();
  }
  for (const l of FS.ladders) {
    const [x, y] = w2s(l.x, l.y), [tx, ty] = w2s(l.top[0], l.top[1]), w = Math.max(5, 250 * sc);
    const an = Math.atan2(ty - y, tx - x), nx = -Math.sin(an) * w, ny = Math.cos(an) * w;
    ctx.strokeStyle = FIRE; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x + nx, y + ny); ctx.lineTo(tx + nx, ty + ny); ctx.moveTo(x - nx, y - ny); ctx.lineTo(tx - nx, ty - ny);
    for (let i = 1; i < 6; i++) { const u = i / 6, mx = x + (tx - x) * u, my = y + (ty - y) * u; ctx.moveTo(mx + nx, my + ny); ctx.lineTo(mx - nx, my - ny); } ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'top'; htext(`${t('fs_ladder')} · ${t('fs_sill')} ${fmt(l.sillAbove / 1000, 2)} m`, x, y + 6, l.ok ? FIRE : COL.err, `600 9.5px ${FONT}`);
  }
  if (SYS && SYS.E) {
    const mark = (p, txt) => { const [x, y] = w2s(p.x, p.y); ctx.fillStyle = FIRE; ctx.fillRect(x - 5, y - 5, 10, 10); ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; htext(txt, x + 8, y, FIRE, `700 9.5px ${FONT}`); };
    if (SYS.E.entry) mark({ x: SYS.E.entry.x - 300, y: SYS.E.entry.y - 300 }, t('fs_shut_w'));
    if (SYS.el && SYS.el.board) mark({ x: SYS.el.board.x + SYS.el.board.nx * 400, y: SYS.el.board.y + SYS.el.board.ny * 400 }, t('fs_shut_e'));
  }
  TPRIO = 1;
}

// ---------------- site plan (Lageplan): plot, street, sewers, house connections, fire brigade ----------------
function drawSite() {
  if (!WL) return;
  const B = P.building, L = siteLayout(B, WL), sc = view.scale, f0 = floors()[0], SI = SYS && SYS.site;
  const R = (r, fill, stroke, dash, lw) => { const [x0, y0] = w2s(r[0], r[3]), [x1, y1] = w2s(r[2], r[1]); if (fill) { ctx.fillStyle = fill; ctx.fillRect(x0, y0, x1 - x0, y1 - y0); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.setLineDash(dash || []); ctx.strokeRect(x0, y0, x1 - x0, y1 - y0); ctx.setLineDash([]); } };
  const line = (a, b, col, lw, dash) => { const [x0, y0] = w2s(a[0], a[1]), [x1, y1] = w2s(b[0], b[1]); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.setLineDash(dash || []); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.setLineDash([]); };
  const lvl = v => (v >= 0 ? '+' : '−') + fmt(Math.abs(v) / 1000, 2);
  const label = (txt, wx, wy, col, font, prio, al) => { const [x, y] = w2s(wx, wy); TPRIO = prio || 5; ctx.textAlign = al || 'left'; ctx.textBaseline = 'middle'; htext(txt, x, y, col, font || `600 10px ${FONT}`); TPRIO = 1; };
  if (layerOn('s_plot')) {
    R(L.road, 'rgba(120,120,125,0.22)', null); R(L.walk, 'rgba(170,170,175,0.18)', null);
    R(L.plot, 'rgba(110,139,61,0.07)', '#4f6b2a', [16, 4, 3, 4], 1.6);
    const mid = L.at(L.S.street.walk + L.S.street.road / 2, L.ns ? (L.plot[0] + L.plot[2]) / 2 : (L.plot[1] + L.plot[3]) / 2);
    label(`${L.name || t('si_street')} · ${t('si_okstr')} ${lvl(L.street)}`, mid[0], mid[1], COL.ink, `700 12px ${FONT}`, 8, 'center');
    const wk = L.at(L.S.street.walk / 2, L.ns ? L.plot[0] + 1500 : L.plot[1] + 1500); label(t('si_walk'), wk[0], wk[1], COL.sub, `10px ${FONT}`, 4);
    label(t('si_plot'), L.plot[0] + 600, L.plot[1] + 600, '#4f6b2a', `700 11px ${FONT}`, 6);
    label(`${t('si_ground')} ${lvl(L.ground)}`, L.plot[0] + 600, L.plot[1] + 1400, COL.sub, `10px ${FONT}`, 5);
  }
  // house: walls of the ground floor, outline of the upper floors and roof, finished floor level
  const L0 = WL[f0.id];
  if (L0) {
    for (const ly of L0.ext) { ctx.fillStyle = matPattern(ly.mat); ly.rects.forEach(fillRectW); }
    ctx.fillStyle = matPattern(L0.coreMat); L0.intCore.forEach(fillRectW);
    const hb = L.hb; R(hb, null, COL.ink, [], 1.4);
    label(`${t('si_house')} · FFB EG ±0,00 = ${fmt((B.site.altitude || 0) + (B.site.level0 || 0) / 1000, 2)} m NN`, (hb[0] + hb[2]) / 2, (hb[1] + hb[3]) / 2, COL.ink, `700 12px ${FONT}`, 9, 'center');
    for (const d of B.doors.filter(q => q.kind === 'front')) { const r = B.rooms.find(q => q.id === d.room); if (!r) continue; const o = openingsOf(B, BG, r).find(q => q.el === d); if (!o) continue; const bx = openingBox(r, o); label('▲ ' + t('lbl_entry'), (bx[0] + bx[2]) / 2 + 300, (bx[1] + bx[3]) / 2 + (o.side === 'N' ? 900 : -900), COL.accent, `700 11px ${FONT}`, 7); }
  }
  // public sewers and supply lines in the street
  if (layerOn('s_sewer')) for (const s of L.sewers) {
    const col = s.k === 'sw' ? SYSCOL.ww : SYSCOL.rw;
    line(s.line[0], s.line[1], col, clamp(s.dn * sc, 2.5, 9));
    const p = L.at(s.d, L.ns ? L.plot[2] + 2500 : L.plot[3] + 2500);
    label(`${t(s.k === 'sw' ? 'si_sw' : 'si_rw')} DN ${s.dn} · ${t('si_inv')} ${lvl(s.inv)}`, p[0], p[1] + (L.ns ? 260 : 0), col, `700 10.5px ${FONT}`, 6);
  }
  if (layerOn('s_util')) for (const u of L.utils) {
    const col = u.k === 'pw' ? SYSCOL.pwc : u.k === 'el' ? '#c48a00' : '#8e44ad';
    line(u.line[0], u.line[1], col, 1.4, u.k === 'tel' ? [2, 3] : u.k === 'el' ? [10, 3, 2, 3] : []);
    const p = L.at(u.d, L.ns ? L.plot[0] - 3000 : L.plot[1] - 3000); label(t('si_u_' + u.k), p[0], p[1], col, `600 9.5px ${FONT}`, 4);
  }
  // house connections: drain, rainwater, supply lines (from the generated services)
  if (SYS) {
    for (const s of SYS.segs) {
      const lay = segLayer(s); if (!layerOn(lay)) continue;
      const site = s.site || (s.under && (s.sys === 'ww' || s.sys === 'pwc')) || s.sys === 'rw';
      if (!site || Math.hypot(s.a[0] - s.b[0], s.a[1] - s.b[1]) < 1) continue;
      const col = SYSCOL[s.sys], inside = !s.site && s.sys === 'ww';
      line(s.a, s.b, col, s.sys === 'pwc' ? 1.6 : clamp((s.d || 110) * sc, 2, 6), inside ? [9, 4] : s.ak ? [14, 4] : []);
    }
    if (SI && SI.drain && layerOn('d_ground')) {
      const D = SI.drain, sh = D.shaft, ln = D.lines.filter(l => !l.vert && !l.conn), last = ln[ln.length - 1];
      shaft(sh, SYSCOL.ww, `${t('si_ks_sw')} DN 1000`, [`${t('si_lid')} ${lvl(sh.lid)} · ${t('si_inv')} ${lvl(sh.invIn)}${sh.drop > 0 ? ' / ' + lvl(sh.invOut) : ''}`, sh.drop > 0 ? `${t('si_drop')} ${fmt(sh.drop / 1000, 2)} m` : '']);
      if (last) { const m = [(ln[0].a[0] + last.b[0]) / 2, (ln[0].a[1] + last.b[1]) / 2]; label(`KG DN 150 · I = ${fmt(parseFloat(D.checks.find(c => c.k === 'ss_slope').a[1]), 1)} %`, m[0] + 250, m[1], SYSCOL.ww, `600 10px ${FONT}`, 6); }
      const cm = [(sh.x + D.conn.x) / 2, (sh.y + D.conn.y) / 2]; label(`${t('si_ak')} DN 150 · I = ${fmt(D.conn.slope * 100, 1)} %`, cm[0] + 250, cm[1], SYSCOL.ww, `600 10px ${FONT}`, 6);
    }
    if (SI && SI.rain && SI.rain.shaft && layerOn('d_rain')) {
      const RW = SI.rain, sh = RW.shaft;
      shaft(sh, SYSCOL.rw, `${t('si_ks_rw')} DN 1000`, [`${t('si_lid')} ${lvl(sh.lid)} · ${t('si_inv')} ${lvl(sh.invIn)}`, `Q_r = ${fmt(RW.Q, 2)} l/s (A ${fmt(RW.A, 0)} m²)`]);
      for (const d of RW.downpipes) { const [x, y] = w2s(d.x, d.y); ctx.beginPath(); ctx.arc(x, y, Math.max(3, 60 * sc), 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = SYSCOL.rw; ctx.lineWidth = 1.6; ctx.stroke(); label(t('si_dp'), d.x - 250, d.y + 250, SYSCOL.rw, `600 9.5px ${FONT}`, 5, 'right'); }
    }
    for (const e of SYS.equip) if (e.kind === 'outdoor' && layerOn('h_plant')) { R([e.x - e.w / 2, e.y - e.d / 2, e.x + e.w / 2, e.y + e.d / 2], 'rgba(154,165,177,0.4)', COL.ink); label(t('eq_outdoor'), e.x + e.w / 2 + 150, e.y, COL.ink, `600 10px ${FONT}`, 6); }
    if (SI && SI.utils && layerOn('s_util')) for (const u of SI.utils) { if (u.k === 'pw') continue; line(u.a, u.b, u.k === 'el' ? '#c48a00' : '#8e44ad', 1.6, u.k === 'tel' ? [2, 3] : [10, 3, 2, 3]); }
    if (SYS.E && SYS.E.entry && layerOn('s_util')) { const p = SYS.E.entry; label(t('si_msh'), p.x + 300, p.y + 900, COL.ink, `600 10px ${FONT}`, 5); }
  }
  // backflow level and grease separator
  TPRIO = 7; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  const notes = [`${t('si_rsl')} ${lvl(L.backflow)} (${t('si_rsl_note')})`, t(SITEC && SITEC.below.length ? 'si_rsl_need' : 'si_rsl_ok'), GREASE && GREASE.required ? t('si_fett_req', GREASE.size) : t('si_fett_no')];
  const [nx, ny] = w2s(L.hb[0], L.plot[1] + 3200); notes.forEach((s, i) => htext(s, nx, ny + i * 15 * TK, COL.ink, `600 10.5px ${FONT}`, 'force'));
  TPRIO = 1;
  if (FS && layerOn('b_fw')) drawFireBrigade();
  if (FS && layerOn('b_fw')) { const p = L.at(400, L.ns ? (L.hb[0] + L.hb[2]) / 2 - 2500 : (L.hb[1] + L.hb[3]) / 2); const [x, y] = w2s(p[0], p[1]); ctx.fillStyle = ESC; ctx.fillRect(x - 9, y - 9, 18, 18); ctx.fillStyle = '#fff'; ctx.font = `800 11px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('S', x, y + 0.5); label(t('fs_assembly'), p[0] + 400, p[1], ESC, `700 10px ${FONT}`, 8); }
  function shaft(sh, col, title, more) {
    const [x, y] = w2s(sh.x, sh.y), r = Math.max(5, 500 * sc);
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r * 0.6, 0, 7); ctx.lineWidth = 1; ctx.stroke();
    TPRIO = 9; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    htext(title, x + r + 6, y - 7 * TK, col, `700 10.5px ${FONT}`); more.filter(Boolean).forEach((s, i) => htext(s, x + r + 6, y + (7 + i * 13) * TK, col, `600 9.5px ${FONT}`));
    TPRIO = 1;
  }
}

// ---------------- building services: plan drawing ----------------
const LAYER_OF = { pwc: 'tw', pwh: 'tw', pwhc: 'tw', ww: 'aw', rw: 'aw', zul: 'lu', abl: 'lu', aul: 'lu', fol: 'lu', vl: 'hzg', rl: 'hzg', el: 'el', pe: 'el' };
const EQ_LAYER = k => (['zul', 'abl', 'grille', 'unit', 'vshaft'].includes(k) ? 'lu' : ['pit', 'exit'].includes(k) ? 'aw' : ['meter', 'store', 'shaft', 'entry'].includes(k) ? 'tw' : k === 'board' ? 'el' : 'hzg');
const EQ_KEY = { meter: 'meter', store: 'store', buffer: 'buffer', mag: 'mag', unit: 'unit', outdoor: 'outdoor', shaft: 'shaft', vshaft: 'vshaft', exit: 'exit', board: 'board', entry: 'entry' };
const floorOfZ = z => { let f = floors()[0]; for (const q of floors()) if (z >= q.elev - 1) f = q; return f; };
const fxName = type => (FIXTURES[type] ? FIXTURES[type].name[LI[lang]] : type);
const SYS_ABBR = { pwc: 'PWC', pwh: 'PWH', pwhc: 'PWH-C', ww: 'SW', rw: 'RW', zul: 'ZUL', abl: 'ABL', aul: 'AUL', fol: 'FOL', vl: 'VL', rl: 'RL', el: 'E', pe: 'PE' };
function fxFrame(f) { // (u across, v from back -d/2 to front +d/2) -> screen
  const r = (f.rot || 0) * Math.PI / 180, bx = Math.sin(r), by = -Math.cos(r), sx = Math.cos(r), sy = Math.sin(r);
  return (u, v) => w2s(f.x + sx * u - bx * v, f.y + sy * u - by * v);
}
function drawFixtures() {
  const B = P.building, fl = activeFloor();
  for (const f of B.fixtures || []) {
    const T = FIXTURES[f.type], r = B.rooms.find(q => q.id === f.room);
    if (!T || !r || r.floor !== fl.id) continue;
    const S = fxFrame(f), w = T.w / 2, d = T.d / 2;
    const [cx, cy] = S(0, 0); if (cx < -80 || cx > W + 80 || cy < -80 || cy > H + 80) continue;
    const isSel = sel && sel.t === 'fx' && sel.id === f.id, isHov = hover && hover.t === 'fx' && hover.id === f.id;
    const st = isSel || isHov ? COL.sel : COL.ink;
    const poly = (pts, fill) => { ctx.beginPath(); pts.forEach(([u, v], i) => { const [x, y] = S(u, v); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill(); } ctx.stroke(); };
    const rect = (u0, v0, u1, v1, fill) => poly([[u0, v0], [u1, v0], [u1, v1], [u0, v1]], fill);
    const ell = (cu, cv, ru, rv, fill) => { const pts = []; for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; pts.push([cu + Math.cos(a) * ru, cv + Math.sin(a) * rv]); } poly(pts, fill); };
    ctx.strokeStyle = st; ctx.lineWidth = isSel ? 2 : 1.2; const bg = COL['cv-bg'];
    if (f.type === 'wc') { ell(0, 20, w - 10, d - 25, bg); ell(0, 40, w - 70, d - 110); rect(-w + 40, -d - 120, w - 40, -d - 105); }
    else if (f.type === 'du') { rect(-w, -d, w, d, bg); poly([[-w, -d], [w, d]]); poly([[w, -d], [-w, d]]); ell(0, 0, 45, 45, bg); }
    else if (f.type === 'bw') { rect(-w, -d, w, d, bg); ell(0, 0, w - 70, d - 70); ell(-w + 220, 0, 35, 35); }
    else if (f.type === 'gs' || f.type === 'wm') {
      rect(-w, -d, w, d, bg); if (f.type === 'wm') ell(0, 30, w - 110, w - 110);
      const [tx, ty] = S(0, f.type === 'wm' ? 30 : 0); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; if (view.scale > 0.03) htext(f.type === 'gs' ? 'GS' : 'WM', tx, ty, st, `700 ${clamp(view.scale * 200, 9, 13)}px ${FONT}`);
    } else if (f.type === 'sp') { rect(-w, -d, w, d, bg); rect(-w + 70, -d + 80, w - 70, d - 60); ell(0, -d + 45, 22, 22, st); }
    else { rect(-w, -d, w, d, bg); ell(0, 30, w - 70, d - 100); ell(0, -d + 45, 22, 22, st); }
  }
}
function drawSystems(F) {
  if (!SYS) return;
  const fl = activeFloor(), f0 = floors()[0], sc = view.scale;
  const inFloor = s => floorOfZ(Math.min(s.a[2], s.b[2]) + 300) === fl;
  const rectW = (b, fill, stroke, hatch) => {
    const [p0, q0] = w2s(b[0], b[4] ?? b[3]), [p1, q1] = w2s(b[3] ?? b[2], b[1]);
    const x = Math.min(p0, p1), y = Math.min(q0, q1), w = Math.abs(p1 - p0), h = Math.abs(q1 - q0);
    ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.strokeRect(x, y, w, h);
    if (hatch) { ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.beginPath(); for (let k = -h; k < w; k += 7) { ctx.moveTo(x + k, y + h); ctx.lineTo(x + k + h, y); } ctx.strokeStyle = stroke; ctx.globalAlpha = 0.5; ctx.stroke(); ctx.restore(); }
    return [x, y, w, h];
  };
  // pre-walls (hatched) and service shafts (crossed rectangle) under the lines
  for (const pw of SYS.prewalls) if (pw.floor === fl.id && layerOn('t_obj')) rectW([pw.box[0], pw.box[1], 0, pw.box[3], pw.box[4]], 'rgba(160,150,130,0.18)', 'rgba(120,110,95,0.8)', true);
  for (const sh of SYS.shafts) if (sh.floor === fl.id && layerOn(sh.kind === 'vshaft' ? 'l_duct' : 't_pipe')) {
    const [x, y, w, h] = rectW([sh.box[0], sh.box[1], 0, sh.box[3], sh.box[4]], 'rgba(120,120,120,0.08)', COL.sub, false);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y + h); ctx.moveTo(x + w, y); ctx.lineTo(x, y + h); ctx.strokeStyle = COL.sub; ctx.lineWidth = 0.8; ctx.stroke();
  }
  const segs = SYS.segs.filter(s => layerOn(segLayer(s)) && !(s.dp && s.a[2] > fl.elev + fl.height));
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const risers = [];
  for (const sys of ['pe', 'ww', 'rw', 'rl', 'vl', 'pwc', 'pwh', 'pwhc', 'zul', 'abl', 'aul', 'fol', 'el']) for (const s of segs) {
    if (s.sys !== sys) continue;
    if (Math.hypot(s.a[0] - s.b[0], s.a[1] - s.b[1]) < 1) {
      const zl = Math.min(s.a[2], s.b[2]), zh = Math.max(s.a[2], s.b[2]);
      if (sys !== 'el' && sys !== 'pe' && zh >= fl.elev - 300 && zl <= fl.elev + fl.height - 1) risers.push(s);
      continue;
    }
    if (!inFloor(s)) continue;
    const [ax, ay] = w2s(s.a[0], s.a[1]), [bx, by] = w2s(s.b[0], s.b[1]);
    if (Math.max(ax, bx) < -40 || Math.min(ax, bx) > W + 40 || Math.max(ay, by) < -40 || Math.min(ay, by) > H + 40) continue;
    const col = SYSCOL[sys];
    if (LAYER_OF[sys] === 'lu') {
      const w = Math.max(4, s.d * sc), L = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / L * w / 2, ny = (bx - ax) / L * w / 2;
      ctx.lineCap = 'butt'; ctx.globalAlpha = 0.2; ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(ax + nx, ay + ny); ctx.lineTo(bx + nx, by + ny); ctx.moveTo(ax - nx, ay - ny); ctx.lineTo(bx - nx, by - ny); ctx.stroke(); ctx.lineCap = 'round';
    } else if (sys === 'el' || sys === 'pe') {
      ctx.strokeStyle = col; ctx.lineWidth = sys === 'pe' ? 1.6 : 1; ctx.setLineDash(sys === 'pe' ? [10, 3, 2, 3] : [5, 3]);
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]);
      continue;
    } else {
      ctx.strokeStyle = col; ctx.lineWidth = sys === 'ww' || sys === 'rw' ? clamp(s.d * sc, 2.4, 6) : clamp(2 * s.r * sc, 1.6, 4);
      ctx.setLineDash(sys === 'pwh' ? [9, 4] : sys === 'pwhc' ? [2, 4] : (sys === 'ww' || sys === 'rw') && s.under ? [12, 5] : []);
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]);
      if (sys === 'ww' && s.conn) { // flow arrow towards the sewer
        const mx = (ax + bx) / 2, my = (ay + by) / 2, an = Math.atan2(by - ay, bx - ax);
        ctx.save(); ctx.translate(mx, my); ctx.rotate(an); ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-5, -6); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill(); ctx.restore();
      }
    }
    if (opts.labels && layerOn('g_text') && !F && s.label && !s.hop && !s.radConn && (LAYER_OF[sys] === 'lu' || sys === 'ww' || sys === 'rw' || s.conn || (s.q && s.d >= 26))) {
      const len = Math.hypot(bx - ax, by - ay); if (len < 90) continue;
      let ang = Math.atan2(by - ay, bx - ax); if (ang > Math.PI / 2 || ang <= -Math.PI / 2) ang += Math.PI;
      const txt = `${SYS_ABBR[sys]} ${s.label}` + (s.q ? LAYER_OF[sys] === 'lu' ? ` · ${fmt(s.q, 0)} m³/h` : ` · ${fmt(s.q, 2)} l/s` : '');
      ctx.save(); ctx.translate((ax + bx) / 2, (ay + by) / 2); ctx.rotate(ang); ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      htext(txt, 0, -Math.max(3, s.d * sc / 2 + 2), col, `600 10.5px ${FONT}`); ctx.restore();
    }
  }
  // crossings: the upper line is drawn with a small bridge arc
  for (const f2 of SYS.fits) {
    if (f2.kind !== 'bridge' || !layerOn('g_fit') || !layerOn(segLayer({ sys: f2.sys })) || floorOfZ(f2.at[2] + 300) !== fl) continue;
    const [x, y] = w2s(f2.at[0], f2.at[1]); if (x < -20 || x > W + 20 || y < -20 || y > H + 20) continue;
    ctx.beginPath(); ctx.arc(x, y, Math.max(4, (f2.d || 30) * sc * 0.9), Math.PI, 0); ctx.strokeStyle = SYSCOL[f2.sys] || COL.ink; ctx.lineWidth = 1.4; ctx.stroke();
  }
  // vertical lines through this floor (stack, risers, connections)
  risers.forEach(s => {
    const [x, y] = w2s(s.a[0], s.a[1]), col = SYSCOL[s.sys];
    if (x < -20 || x > W + 20 || y < -20 || y > H + 20) return;
    if (s.stub) { ctx.beginPath(); ctx.arc(x, y, clamp(s.r * sc, 2.2, 4), 0, 7); ctx.fillStyle = col; ctx.fill(); return; }
    const r = clamp(s.r * sc, 5, 12);
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = COL['cv-bg']; ctx.fill(); ctx.lineWidth = 2.2; ctx.strokeStyle = col; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 2.2, 0, 7); ctx.fillStyle = col; ctx.fill();
  });
  // supports: hangers of the ducts and clamps of the stack; floor clips when zoomed in
  for (const sp of SYS.sups) {
    if (!sp.at || !layerOn('g_sup') || (sp.sys && !layerOn(segLayer({ sys: sp.sys }))) || floorOfZ(sp.at[2] + 300) !== fl) continue;
    if (sp.kind === 'clip' && sc < 0.12) continue;
    if (sp.kind === 'bed' || sp.kind === 'bracket') continue;
    const [x, y] = w2s(sp.at[0], sp.at[1]); if (x < -10 || x > W + 10 || y < -10 || y > H + 10) continue;
    ctx.strokeStyle = COL.ink; ctx.lineWidth = 1;
    if (sp.kind === 'hanger') { const h = 3.5; ctx.strokeRect(x - h, y - h, 2 * h, 2 * h); ctx.beginPath(); ctx.moveTo(x - h, y - h); ctx.lineTo(x + h, y + h); ctx.moveTo(x + h, y - h); ctx.lineTo(x - h, y + h); ctx.stroke(); }
    else if (sp.kind === 'clamp') { ctx.beginPath(); ctx.arc(x, y, clamp(sp.r * sc + 3, 5, 14), 0, 7); ctx.stroke(); if (sp.wall) { const [wx, wy] = w2s(sp.wall[0], sp.wall[1]); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(wx, wy); ctx.stroke(); } }
    else if (sp.kind === 'clip') { const d = sp.dir || [1, 0], L = Math.hypot(d[0], d[1]) || 1, nx = -d[1] / L, ny = -d[0] / L, h = Math.max(3, sp.r * sc + 2); ctx.beginPath(); ctx.moveTo(x - nx * h, y - ny * h); ctx.lineTo(x + nx * h, y + ny * h); ctx.stroke(); }
  }
  // electrical outlets (symbols in the style of DIN EN 60617-11)
  if (SYS.el && layerOn('el')) {
    const elc = SYSCOL.el;
    for (const p of SYS.el.points) {
      if (p.floor !== fl.id || !layerOn('e_dev')) continue;
      const [x, y] = w2s(p.x, p.y); if (x < -20 || x > W + 20 || y < -20 || y > H + 20) continue;
      const nx = p.nx || 0, ny = -(p.ny || 0); // screen: y is flipped
      ctx.strokeStyle = elc; ctx.fillStyle = COL['cv-bg']; ctx.lineWidth = 1.5;
      if (p.kind === 'light' || p.kind === 'wall_light') {
        const r = 6; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x - r * 0.7, y - r * 0.7); ctx.lineTo(x + r * 0.7, y + r * 0.7); ctx.moveTo(x + r * 0.7, y - r * 0.7); ctx.lineTo(x - r * 0.7, y + r * 0.7); ctx.stroke();
      } else if (p.kind === 'switch') {
        const cx2 = x + nx * 5, cy2 = y + ny * 5; ctx.beginPath(); ctx.arc(cx2, cy2, 3.2, 0, 7); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx2 + 2, cy2 - 2); ctx.lineTo(cx2 + 8, cy2 - 8); ctx.stroke();
      } else if (p.kind === 'socket') {
        const cx2 = x + nx * 2, cy2 = y + ny * 2, an = Math.atan2(ny, nx);
        ctx.beginPath(); ctx.arc(cx2, cy2, 5.5, an - Math.PI / 2, an + Math.PI / 2); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx2 + nx * 8 - ny * 5, cy2 + ny * 8 + nx * 5); ctx.lineTo(cx2 + nx * 8 + ny * 5, cy2 + ny * 8 - nx * 5); ctx.stroke();
      } else { ctx.fillStyle = elc; ctx.fillRect(x - 4 + nx * 4, y - 4 + ny * 4, 8, 8); }
      if (opts.labels && layerOn('g_text') && !F) { ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; const er = EPLAN && EPLAN.rows.find(q => q.id === p.circ); htext(er ? `${p.circ}·${er.phase === 'L1-L3' ? '3~' : er.phase}` : p.circ, x + nx * 12 + 4, y + ny * 12, elc, `600 9.5px ${FONT}`); }
    }
    const b = SYS.el.board;
    if (b && fl === f0 && layerOn('e_board')) { const [x0, y0] = w2s(b.box[0], b.box[4]), [x1, y1] = w2s(b.box[3], b.box[1]); ctx.fillStyle = '#7a8691'; ctx.fillRect(x0, y0, x1 - x0, y1 - y0); ctx.fillStyle = COL['cv-bg']; ctx.fillRect(x0, y0, (x1 - x0) / 2, y1 - y0); ctx.strokeStyle = COL.ink; ctx.strokeRect(x0, y0, x1 - x0, y1 - y0); ctx.textAlign = 'left'; htext('UV / ZS', x1 + 4, (y0 + y1) / 2, COL.ink, `700 10.5px ${FONT}`); }
  }
  // clash markers
  for (const c of SYS.clashes || []) {
    if (floorOfZ(c.at[2] + 300) !== fl) continue;
    const [x, y] = w2s(c.at[0], c.at[1]);
    ctx.beginPath(); ctx.arc(x, y, 10, 0, 7); ctx.strokeStyle = COL.err; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = COL.err; ctx.font = `800 12px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', x, y);
  }
  // plant and terminals
  for (const e of SYS.equip) {
    if (e.floor !== fl.id || !layerOn(e.rw ? 'd_rain' : eqLayer(e.kind)) || e.kind === 'board' || e.kind === 'rad') continue;
    const [x, y] = w2s(e.x, e.y); if (x < -60 || x > W + 60 || y < -60 || y > H + 60) continue;
    const k = EQ_KEY[e.kind], isSel = k && sel && sel.t === 'eq' && sel.k === k, isHov = k && hover && hover.t === 'eq' && hover.k === k;
    ctx.strokeStyle = isSel || isHov ? COL.sel : e.col; ctx.lineWidth = isSel ? 2.6 : 1.6;
    if (e.kind === 'zul' || e.kind === 'abl') {
      const r = Math.max(5, 100 * sc); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = COL['cv-bg']; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - r * 0.55, y); ctx.lineTo(x + r * 0.55, y); if (e.kind === 'zul') { ctx.moveTo(x, y - r * 0.55); ctx.lineTo(x, y + r * 0.55); } ctx.stroke();
      if (opts.labels && !F) { ctx.textAlign = 'center'; ctx.textBaseline = 'top'; htext(`${SYS_ABBR[e.kind]} ${e.label}`, x, y + r + 2, e.col, `600 10.5px ${FONT}`); }
      continue;
    }
    ctx.fillStyle = e.col + '40';
    if (e.shape === 'cyl') { ctx.beginPath(); ctx.arc(x, y, Math.max(6, e.w / 2 * sc), 0, 7); ctx.fill(); ctx.stroke(); if (e.kind === 'pit') { ctx.beginPath(); ctx.arc(x, y, Math.max(3, e.w / 3 * sc), 0, 7); ctx.stroke(); } }
    else { const [p0, q0] = w2s(e.x - e.w / 2, e.y + e.d / 2); ctx.fillRect(p0, q0, Math.max(6, e.w * sc), Math.max(4, e.d * sc)); ctx.strokeRect(p0, q0, Math.max(6, e.w * sc), Math.max(4, e.d * sc)); }
    if (sc > 0.025) { ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; htext(e.label, x, y, isSel ? COL.sel : COL.ink, `700 10.5px ${FONT}`); }
  }
  // shafts and the drain outlet
  for (const m of SYS.marks) {
    if (!(m.all || m.floor === fl.id) || !layerOn(eqLayer(m.k))) continue;
    const isSel = sel && sel.t === 'eq' && sel.k === m.k, isHov = hover && hover.t === 'eq' && hover.k === m.k;
    const [x, y] = w2s(m.x, m.y), col = isSel || isHov ? COL.sel : COL.sub;
    if (m.k === 'exit') { ctx.fillStyle = isSel || isHov ? COL.sel : SYSCOL.ww; ctx.beginPath(); ctx.moveTo(x - 7, y - 2); ctx.lineTo(x + 7, y - 2); ctx.lineTo(x, y - 14); ctx.closePath(); ctx.fill(); continue; }
    const h = Math.max(10, 250 * sc);
    ctx.setLineDash([5, 3]); ctx.strokeStyle = col; ctx.lineWidth = isSel ? 2.4 : 1.4; ctx.strokeRect(x - h, y - h, 2 * h, 2 * h); ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(x - h, y - h); ctx.lineTo(x + h, y + h); ctx.moveTo(x + h, y - h); ctx.lineTo(x - h, y + h); ctx.lineWidth = 0.8; ctx.stroke();
  }
  // where things come in and go out
  if (fl === f0) {
    for (const l of SYS.labels) {
      if (!layerOn(l.key === 'lbl_conn_in' ? 't_pipe' : 'd_ground')) continue;
      const [x, y] = w2s(l.x, l.y); ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      htext(t(l.key), x, y - 4, l.col, `700 12px ${FONT}`);
    }
  }
  for (const d of P.building.doors.filter(q => q.kind === 'front')) {
    const r = P.building.rooms.find(q => q.id === d.room); if (!r || r.floor !== fl.id || !BG) continue;
    const o = openingsOf(P.building, BG, r).find(q => q.el === d); if (!o) continue;
    const bx = openingBox(r, o), out = { S: [0, -1], N: [0, 1], W: [-1, 0], E: [1, 0] }[o.side];
    const px = (bx[0] + bx[2]) / 2 + out[0] * 900, py = (bx[1] + bx[3]) / 2 + out[1] * 900, [x, y] = w2s(px, py);
    ctx.fillStyle = COL.accent; ctx.beginPath();
    const [ix, iy] = w2s(px - out[0] * 500, py - out[1] * 500), dx = ix - x, dy = iy - y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
    ctx.moveTo(ix, iy); ctx.lineTo(x - uy * 7, y + ux * 7); ctx.lineTo(x + uy * 7, y - ux * 7); ctx.closePath(); ctx.fill();
    const ns = o.side === 'N' || o.side === 'S';
    ctx.textAlign = ns ? 'left' : 'center'; ctx.textBaseline = 'middle'; htext(t('lbl_entry'), ns ? x + 12 : x, ns ? y : y + 18, COL.accent, `700 12px ${FONT}`);
  }
}
function hitFixture(sx, sy) {
  const fl = activeFloor(), [wx, wy] = s2w(sx, sy), tol = 6 / view.scale;
  for (const f of P.building.fixtures || []) {
    const T = FIXTURES[f.type], r = P.building.rooms.find(q => q.id === f.room); if (!T || !r || r.floor !== fl.id) continue;
    const turned = f.rot === 90 || f.rot === 270, hw = (turned ? T.d : T.w) / 2 + tol, hd = (turned ? T.w : T.d) / 2 + tol;
    if (Math.abs(wx - f.x) <= hw && Math.abs(wy - f.y) <= hd) return f;
  }
  return null;
}
function hitEquip(sx, sy) {
  if (!SYS) return null;
  const fl = activeFloor(), [wx, wy] = s2w(sx, sy), tol = 8 / view.scale;
  for (const m of SYS.marks) if ((m.all || m.floor === fl.id) && layerOn(eqLayer(m.k)) && Math.abs(wx - m.x) <= 260 + tol && Math.abs(wy - m.y) <= 260 + tol) return m.k;
  for (const e of SYS.equip) {
    const k = EQ_KEY[e.kind]; if (!k || e.floor !== fl.id || !layerOn(eqLayer(e.kind))) continue;
    if (Math.abs(wx - e.x) <= e.w / 2 + tol && Math.abs(wy - e.y) <= (e.d || e.w) / 2 + tol) return k;
  }
  return null;
}
// place a fixture with its back against the nearest wall of the room
function placeFixture(sx, sy) {
  const [wx, wy] = s2w(sx, sy), fl = activeFloor(), B = P.building;
  const r = B.rooms.find(q => q.floor === fl.id && wx >= q.x0 && wx <= q.x1 && wy >= q.y0 && wy <= q.y1);
  if (!r) { toast(t('fx_noroom')); return; }
  const type = fxTool, T = FIXTURES[type], gap = 10 + (T.pw || 0), g = 50;
  const dists = [['S', wy - r.y0], ['N', r.y1 - wy], ['W', wx - r.x0], ['E', r.x1 - wx]].sort((a, b) => a[1] - b[1]);
  const side = dists[0][0], rot = { S: 0, E: 90, N: 180, W: 270 }[side], turned = rot === 90 || rot === 270;
  const hw = (turned ? T.d : T.w) / 2, hd = (turned ? T.w : T.d) / 2;
  let x = clamp(Math.round(wx / g) * g, r.x0 + hw, r.x1 - hw), y = clamp(Math.round(wy / g) * g, r.y0 + hd, r.y1 - hd);
  if (side === 'S') y = r.y0 + hd + gap; else if (side === 'N') y = r.y1 - hd - gap; else if (side === 'W') x = r.x0 + hw + gap; else x = r.x1 - hw - gap;
  pushUndo();
  let n = B.fixtures.length + 1; while (B.fixtures.some(f => f.id === 'S' + n)) n++;
  const f = { id: 'S' + n, type, room: r.id, x: Math.round(x), y: Math.round(y), rot };
  B.fixtures.push(f);
  sel = { t: 'fx', id: f.id };
  commit();
}
let fxTool = LS.get('otga_fx') || 'wc';
function labelPos(n, x, y, dist) {
  const sids = ADJ[n.id] || [];
  let ux = 0, uy = -1;
  if (sids.length) {
    const o = P.nodes[otherEnd(P.segs[sids[0]], n.id)], [ox, oy] = w2s(o.x, o.y), d = Math.hypot(x - ox, y - oy);
    if (d > 0.5) { ux = (x - ox) / d; uy = (y - oy) / d; }
  }
  return { ux, uy, lx: x + ux * dist, ly: y + uy * dist };
}
function drawDeviceLabel(lp, lines) {
  let align = 'center', base = lp.uy > 0 ? 'top' : 'bottom';
  if (Math.abs(lp.ux) > Math.abs(lp.uy)) { align = lp.ux > 0 ? 'left' : 'right'; base = 'middle'; }
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  const lh = 14, total = lines.length * lh;
  let y0 = base === 'top' ? lp.ly + lh / 2 : base === 'bottom' ? lp.ly - total + lh / 2 : lp.ly - total / 2 + lh / 2;
  lines.forEach(([s, c, f], i) => htext(s, lp.lx, y0 + i * lh, c, f));
}
// radiator in the plan where it hangs: on the wall, with the valve block; label into the room
function drawRadiator(n, rd, F, stroke, isSel, isIdx) {
  const [x0, y0] = w2s(rd.b[0], rd.b[4]), [x1, y1] = w2s(rd.b[3], rd.b[1]);
  const fr = F && F.rad.find(q => q.id === n.id);
  ctx.fillStyle = fr && F.Ts != null && fr.Q > 5 ? tempColor((F.Ts + fr.Tr) / 2, 20, 60) : COL['cv-bg'];
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0); ctx.strokeStyle = stroke; ctx.lineWidth = isSel ? 2.4 : 1.4; ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
  ctx.beginPath(); const nn = Math.max(2, Math.round(rd.len / 150));
  for (let i = 1; i < nn; i++) { const u = i / nn; if (rd.horiz) { const x = x0 + (x1 - x0) * u; ctx.moveTo(x, y0); ctx.lineTo(x, y1); } else { const y = y0 + (y1 - y0) * u; ctx.moveTo(x0, y); ctx.lineTo(x1, y); } }
  ctx.lineWidth = 0.6; ctx.stroke();
  // valve block (flow and return 50 mm apart) under the radiator end
  const mid = rd.wall + rd.inw * 90, pv = rd.horiz ? w2s(rd.aV, mid) : w2s(mid, rd.aV), pr = rd.horiz ? w2s(rd.aR, mid) : w2s(mid, rd.aR);
  ctx.fillStyle = SYSCOL.vl; ctx.beginPath(); ctx.arc(pv[0], pv[1], 2.4, 0, 7); ctx.fill(); ctx.fillStyle = SYSCOL.rl; ctx.beginPath(); ctx.arc(pr[0], pr[1], 2.4, 0, 7); ctx.fill();
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, side = rd.side, off = 14;
  const lx = side === 'W' ? x1 + off : side === 'E' ? x0 - off : cx, ly = side === 'S' ? y0 - off : side === 'N' ? y1 + off : cy;
  TPRIO = 25; ctx.textAlign = side === 'W' ? 'left' : side === 'E' ? 'right' : 'center'; ctx.textBaseline = side === 'S' ? 'bottom' : side === 'N' ? 'top' : 'middle';
  const lines = [[n.name || n.id, stroke, `600 10.5px ${FONT}`], [fr ? `${fmt(fr.Q, 0)} / ${fmt(n.demand_w, 0)} W` : `${fmt(n.demand_w, 0)} W · ${t('rad_t22')} ${fmt(rd.len)}` + (isIdx ? ' · ' + t('idx_tag') : ''), isIdx && !fr ? COL.accent : COL.sub, `10px ${FONT}`]];
  const step = 13 * TK, dir = side === 'S' ? -1 : 1, base = side === 'S' ? ly - step : ly;
  lines.forEach(([s2, c, f], i) => htext(s2, lx, side === 'S' ? base + (i - lines.length + 2) * step : ly + i * step * (side === 'N' ? 1 : 1) - (side === 'W' || side === 'E' ? step / 2 : 0), c, f));
  void dir;
  TPRIO = 1;
}
function draw() {
  needDraw = false;
  if (!P) return;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = COL['cv-bg']; ctx.fillRect(0, 0, W, H);
  TQ = []; LBL = []; TPRIO = 1; TK = Math.min(1.4, view.scale * sheetScale() / 4.4);
  drawGrid();
  if (siteMode()) { drawSite(); flushText(); drawNorth(); return; }
  drawUnderlay();
  drawArch();
  const F = simFrame(), act = F ? activeSegsOf(F) : null;
  drawRooms(F);
  drawStairs();
  if (layerOn('t_obj')) drawFixtures();
  drawSystems(F);
  drawFire();
  drawWallTypes();
  const S = {};
  for (const n of Object.values(P.nodes)) S[n.id] = w2s(n.x, n.y);
  const ok = RES && RES.ok;
  const C = P.criteria;
  // highlighted path: selected terminal, or index circuit when the source is selected
  let path = null;
  if (ok && sel && sel.t === 'n') {
    const n = P.nodes[sel.id];
    if (n && n.kind === 'terminal' && RES.terms[n.id]) path = new Set(RES.terms[n.id].path);
    else if (n && n.kind === 'source' && RES.index) path = new Set(RES.terms[RES.index].path);
  }
  ctx.lineCap = 'round';
  // segments
  const segVis = s => onFloor(P.nodes[s.a].z) || onFloor(P.nodes[s.b].z), hOn = layerOn('h_pipe'), rOn = layerOn('h_rad');
  if (hOn) for (const s of Object.values(P.segs)) {
    const [ax, ay] = S[s.a], [bx, by] = S[s.b];
    if (Math.max(ax, bx) < -20 || Math.min(ax, bx) > W + 20 || Math.max(ay, by) < -20 || Math.min(ay, by) > H + 20) continue;
    const r = ok ? RES.segs[s.id] : null;
    if (!segVis(s)) { ctx.globalAlpha = 0.16; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.strokeStyle = COL.sub; ctx.lineWidth = 2; ctx.stroke(); ctx.globalAlpha = 1; continue; }
    const isSel = sel && sel.t === 's' && sel.id === s.id, isHov = hover && hover.t === 's' && hover.id === s.id;
    if (isSel || isHov || (path && path.has(s.id))) {
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
      ctx.strokeStyle = COL.sel; ctx.globalAlpha = isSel ? 0.45 : 0.25; ctx.lineWidth = isSel ? 10 : 8; ctx.stroke(); ctx.globalAlpha = 1;
    }
    const vlrl = !F && opts.color !== 'vel' && layerOn('hzg') && P.building.rooms.length;
    let color = vlrl ? SYSCOL.vl : COL.pipe, dash = null;
    if (!ok && RES && RES.loopSeg === s.id) color = COL.err;
    else if (ok && !r) { color = COL.sub; dash = [6, 5]; }
    else if (F && F.Ts != null) color = act.has(s.id) ? tempColor(F.Ts, 20, 60) : 'rgba(120,150,180,0.9)';
    else if (r && opts.color === 'vel') color = velColor(r.v / C.v_max);
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
    ctx.setLineDash(dash || []); ctx.strokeStyle = color; ctx.lineWidth = r ? clamp(1.6 + r.d_inner / 12, 2, 5) : 2.2; ctx.stroke(); ctx.setLineDash([]);
  }
  // segment labels
  if (opts.labels && layerOn('g_text') && hOn && ok && !F) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    for (const s of Object.values(P.segs)) {
      const r = RES.segs[s.id]; if (!r || !segVis(s)) continue;
      const [ax, ay] = S[s.a], [bx, by] = S[s.b];
      const len = Math.hypot(bx - ax, by - ay);
      if (len < 40) continue;
      const mx = (ax + bx) / 2, my = (ay + by) / 2;
      if (mx < -100 || mx > W + 100 || my < -40 || my > H + 40) continue;
      const txt = r.m > 0 ? `${r.size} · ${fmt(r.lh, 0)} l/h` : r.size;
      ctx.font = `600 11px ${FONT}`;
      const tw = ctx.measureText(txt).width;
      const show = tw + 16 < len ? txt : (ctx.measureText(r.size).width + 12 < len ? r.size : null);
      if (!show) continue;
      let ang = Math.atan2(by - ay, bx - ax);
      if (ang > Math.PI / 2 || ang <= -Math.PI / 2) ang += Math.PI;
      ctx.save(); ctx.translate(mx, my); ctx.rotate(ang);
      htext(show, 0, -4, r.warn.length ? COL.warn : COL.ink, `600 11px ${FONT}`);
      ctx.restore();
    }
  }
  // risers (vertical pipes) as DIN-style circle symbols
  if (hOn) for (const s of Object.values(P.segs)) {
    const A = P.nodes[s.a], B = P.nodes[s.b];
    if (Math.hypot(B.x - A.x, B.y - A.y) >= 1 || Math.abs(B.z - A.z) < 1) continue;
    const fl = activeFloor(), zl = Math.min(A.z, B.z), zh = Math.max(A.z, B.z);
    if (zh < fl.elev - 500 || zl > fl.elev + fl.height - 500) continue;
    const [x, y] = S[s.a];
    if (x < -30 || x > W + 30 || y < -30 || y > H + 30) continue;
    const isSel = sel && sel.t === 's' && sel.id === s.id, isHov = hover && hover.t === 's' && hover.id === s.id;
    const vr = opts.color !== 'vel' && layerOn('hzg') && P.building.rooms.length, pc = vr ? SYSCOL.vl : COL.pipe;
    ctx.beginPath(); ctx.arc(x, y, 8, 0, 7); ctx.fillStyle = COL['cv-bg']; ctx.fill();
    ctx.lineWidth = isSel || isHov ? 3 : 2; ctx.strokeStyle = isSel || isHov ? COL.sel : pc; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 7); ctx.fillStyle = pc; ctx.fill();
    if (opts.labels) { ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; const r = ok && RES.segs[s.id]; htext(`↕ ${fmt(Math.abs(B.z - A.z) / 1000, 2)} m${r ? ' · ' + r.size : ''}`, x + 12, y + 12, COL.ink, `600 11px ${FONT}`); }
  }
  // clearance problems
  for (const c of CLR) {
    if (!onFloor(c.at[2])) continue;
    const [x, y] = w2s(c.at[0], c.at[1]);
    if (x < -20 || x > W + 20 || y < -20 || y > H + 20) continue;
    ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.strokeStyle = COL.warn; ctx.lineWidth = 2.5; ctx.setLineDash([4, 3]); ctx.stroke(); ctx.setLineDash([]);
  }
  // nodes
  for (const n of Object.values(P.nodes)) {
    const [x, y] = S[n.id];
    if (x < -120 || x > W + 120 || y < -80 || y > H + 80) continue;
    if (!onFloor(n.z)) {
      if (n.kind !== 'junction') { ctx.globalAlpha = 0.18; ctx.strokeStyle = COL.sub; ctx.lineWidth = 1.5; ctx.strokeRect(x - 8, y - 8, 16, 16); ctx.globalAlpha = 1; }
      continue;
    }
    const isSel = sel && sel.t === 'n' && sel.id === n.id, isHov = hover && hover.t === 'n' && hover.id === n.id;
    const reach = !ok || RES.reach[n.id];
    const deg = degree(n.id);
    if (n.kind === 'junction') {
      if (isSel || isHov) { ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.strokeStyle = COL.sel; ctx.lineWidth = 2; ctx.stroke(); }
      if (deg >= 3) { ctx.beginPath(); ctx.arc(x, y, 3.6, 0, 7); ctx.fillStyle = reach ? COL.pipe : COL.sub; ctx.fill(); }
      else if (deg <= 1) { ctx.beginPath(); ctx.arc(x, y, 3.6, 0, 7); ctx.fillStyle = COL['cv-bg']; ctx.fill(); ctx.strokeStyle = COL.sub; ctx.lineWidth = 1.5; ctx.stroke(); }
      continue;
    }
    const lp = labelPos(n, x, y, n.kind === 'terminal' ? 26 : 24);
    const isIdx = ok && RES.index === n.id;
    const stroke = isSel || isHov ? COL.sel : (isIdx ? COL.accent : (reach ? COL.ink : COL.sub));
    const rd = n.kind === 'terminal' && SYS && SYS.rads && SYS.rads.find(q => q.id === n.id);
    if (n.kind === 'terminal' && !rOn) continue;
    if (rd) { drawRadiator(n, rd, F, stroke, isSel, isIdx); continue; }
    if (n.kind === 'terminal') {
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(lp.uy, lp.ux));
      const fr = F && F.rad.find(q => q.id === n.id);
      ctx.fillStyle = fr && F.Ts != null && fr.Q > 5 ? tempColor((F.Ts + fr.Tr) / 2, 20, 60) : COL['cv-bg']; ctx.strokeStyle = stroke; ctx.lineWidth = isSel ? 2.4 : 1.6;
      ctx.beginPath(); ctx.rect(0, -16, 11, 32); ctx.fill(); ctx.stroke();
      ctx.beginPath(); for (const yy of [-8, 0, 8]) { ctx.moveTo(0, yy); ctx.lineTo(11, yy); } ctx.lineWidth = 1; ctx.stroke();
      ctx.restore();
      const frr = F && F.rad.find(q => q.id === n.id);
      const lines = [[n.name || n.id, stroke, `600 11.5px ${FONT}`], [frr ? `${fmt(frr.Q, 0)} / ${fmt(n.demand_w, 0)} W` : `${fmt(n.demand_w, 0)} W` + (isIdx ? ' · ' + t('idx_tag') : ''), isIdx && !frr ? COL.accent : COL.sub, `11px ${FONT}`]];
      drawDeviceLabel(lp, lines);
    } else {
      ctx.fillStyle = reach ? COL.pipe : COL.sub; ctx.strokeStyle = isSel || isHov ? COL.sel : COL['cv-bg']; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.rect(x - 13, y - 13, 26, 26); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath();
      ctx.moveTo(x, y - 8); ctx.bezierCurveTo(x + 6, y - 2, x + 6, y + 2, x + 5, y + 4); ctx.bezierCurveTo(x + 4, y + 9, x - 4, y + 9, x - 5, y + 4);
      ctx.bezierCurveTo(x - 6, y, x - 3, y - 2, x - 2, y - 5); ctx.bezierCurveTo(x - 1, y - 2, x + 1, y - 2, x, y - 8); ctx.fill();
      const lines = [[n.name || n.id, isSel ? COL.sel : COL.ink, `600 11.5px ${FONT}`]];
      if (ok && RES.index) lines.push([`${fmt(RES.pumpPa / 1000, 1)} kPa · ${fmt(RES.volLH, 0)} l/h`, COL.sub, `11px ${FONT}`]);
      drawDeviceLabel(lp, lines);
    }
  }
  drawRoomStamps(F);
  drawAir();
  if (tool === 'room' && roomStart && cursorSnap) {
    const [p0, q0] = w2s(roomStart.x, roomStart.y), [p1, q1] = w2s(cursorSnap.x, cursorSnap.y);
    ctx.setLineDash([6, 4]); ctx.strokeStyle = COL.sel; ctx.lineWidth = 2; ctx.strokeRect(Math.min(p0, p1), Math.min(q0, q1), Math.abs(p1 - p0), Math.abs(q1 - q0)); ctx.setLineDash([]);
    ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    htext(`${fmt(Math.abs(cursorSnap.x - roomStart.x) / 1000, 2)} × ${fmt(Math.abs(cursorSnap.y - roomStart.y) / 1000, 2)} m`, Math.max(p0, p1) + 8, Math.min(q0, q1) - 4, COL.sel, `600 12px ${FONT}`, 'ui');
  }
  drawSections();
  if (tool === 'section' && secStart && cursorSnap) {
    const [p0, q0] = w2s(secStart.x, secStart.y), [p1, q1] = w2s(cursorSnap.x, cursorSnap.y);
    ctx.setLineDash([14, 4, 2, 4]); ctx.strokeStyle = COL.sel; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(p0, q0); ctx.lineTo(p1, q1); ctx.stroke(); ctx.setLineDash([]);
    ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; htext(`${fmt(Math.hypot(cursorSnap.x - secStart.x, cursorSnap.y - secStart.y) / 1000, 2)} m`, p1 + 8, q1 - 4, COL.sel, `600 12px ${FONT}`, 'ui');
  }
  if (cursorSnap && (cursorSnap.gx || cursorSnap.gy)) {   // tracking lines to the reference points
    const [cx2, cy2] = w2s(cursorSnap.x, cursorSnap.y);
    ctx.setLineDash([2, 4]); ctx.strokeStyle = COL.sel; ctx.lineWidth = 1;
    for (const q of [cursorSnap.gx, cursorSnap.gy]) if (q) { const [rx, ry] = w2s(q.x, q.y); ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(cx2, cy2); ctx.stroke(); ctx.beginPath(); ctx.arc(rx, ry, 3.5, 0, 7); ctx.stroke(); }
    ctx.setLineDash([]);
  }
  // issue markers (BCF topics)
  P.issues.forEach((q, i) => {
    const [x, y] = w2s(q.x, q.y);
    if (x < -30 || x > W + 30 || y < -40 || y > H + 30) return;
    const isSel = sel && sel.t === 'i' && sel.id === q.id, isHov = hover && hover.t === 'i' && hover.id === q.id;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 6, y - 12); ctx.arc(x, y - 20, 11, Math.PI * 0.72, Math.PI * 2.28); ctx.closePath();
    ctx.fillStyle = q.status === 'closed' ? COL.sub : COL.warn; ctx.fill();
    ctx.lineWidth = isSel || isHov ? 3 : 1.5; ctx.strokeStyle = isSel || isHov ? COL.sel : COL['cv-bg']; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = `700 11px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(i + 1), x, y - 20);
    if (q.title && view.scale > 0.02) { ctx.textAlign = 'left'; htext(q.title.slice(0, 40), x + 14, y - 20, q.status === 'closed' ? COL.sub : COL.ink, `600 11px ${FONT}`); }
  });
  drawLegend();
  flushText();
  drawNorth();
  // drawing preview
  if (tool !== 'select' && cursorSnap) {
    const [cx, cy] = w2s(cursorSnap.x, cursorSnap.y);
    if (tool === 'pipe' && drawStart) {
      const [sx, sy] = w2s(drawStart.x, drawStart.y);
      ctx.setLineDash([7, 5]); ctx.strokeStyle = COL.sel; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(cx, cy); ctx.stroke(); ctx.setLineDash([]);
      const L = Math.hypot(cursorSnap.x - drawStart.x, cursorSnap.y - drawStart.y);
      if (L > 0) { ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; htext(`${fmt(L / 1000, 2)} m`, cx + 12, cy - 8, COL.sel, `600 12px ${FONT}`, 'ui'); }
    }
    ctx.strokeStyle = COL.sel; ctx.lineWidth = 1.8; ctx.beginPath();
    if (cursorSnap.kind === 'node') ctx.rect(cx - 7, cy - 7, 14, 14);
    else if (cursorSnap.kind === 'seg') { ctx.moveTo(cx - 6, cy - 6); ctx.lineTo(cx + 6, cy + 6); ctx.moveTo(cx + 6, cy - 6); ctx.lineTo(cx - 6, cy + 6); }
    else { ctx.moveTo(cx - 8, cy); ctx.lineTo(cx + 8, cy); ctx.moveTo(cx, cy - 8); ctx.lineTo(cx, cy + 8); }
    ctx.stroke();
  }
}

// ---------------- hit testing / snapping ----------------
function hitNode(sx, sy, tol = 12) {
  // Nodes above each other (risers) share a plan position: prefer the one at the current drawing height.
  let best = null, bd = Infinity;
  for (const n of Object.values(P.nodes)) {
    const [x, y] = w2s(n.x, n.y), d = Math.hypot(x - sx, y - sy);
    if (d >= (n.kind === 'junction' ? tol : Math.max(tol, 18))) continue;
    if (!onFloor(n.z)) continue;
    if (d < bd - 1.5 || (Math.abs(d - bd) <= 1.5 && Math.abs(n.z - absZ()) < Math.abs(best.z - absZ()))) { bd = Math.min(d, bd); best = n; }
  }
  return best;
}
function hitRoom(sx, sy) {
  const [x, y] = s2w(sx, sy);
  let best = null;
  for (const r of floorRooms()) if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1 && (!best || (r.x1 - r.x0) * (r.y1 - r.y0) < (best.x1 - best.x0) * (best.y1 - best.y0))) best = r;
  return best;
}
// nearest exterior side of a room on the active floor within tol px: {room, side}
function hitRoomSide(sx, sy, tol = 14) {
  let best = null, bd = tol;
  for (const r of floorRooms()) for (const [sd, ax, ay, bx, by] of wallSegs(r)) {
    const [p0, q0] = w2s(ax, ay), [p1, q1] = w2s(bx, by), dx = p1 - p0, dy = q1 - q0, L2 = dx * dx + dy * dy;
    const u = L2 > 0 ? clamp(((sx - p0) * dx + (sy - q0) * dy) / L2, 0, 1) : 0, d = Math.hypot(sx - p0 - u * dx, sy - q0 - u * dy);
    if (d < bd) { bd = d; best = { room: r, side: sd }; }
  }
  return best;
}
function hitOpening(sx, sy) {
  if (!BG) return null;
  const [x, y] = s2w(sx, sy), tol = 6 / view.scale;
  for (const r of floorRooms()) for (const o of openingsOf(P.building, BG, r)) {
    const b = openingBox(r, o);
    if (x >= b[0] - tol && x <= b[2] + tol && y >= b[1] - tol && y <= b[3] + tol) return { r, o };
  }
  return null;
}
function hitWall(sx, sy) {
  const L = WL && WL[activeFloor().id]; if (!L) return null;
  const [x, y] = s2w(sx, sy), inR = R => R.some(q => x >= q[0] && x <= q[2] && y >= q[1] && y <= q[3]);
  if (L.ext.some(l => inR(l.rects))) return { t: 'wall', kind: 'ext', floor: activeFloor().id, at: [x, y] };
  if (inR(L.intCore) || inR(L.intFin)) return { t: 'wall', kind: 'int', floor: activeFloor().id, at: [x, y] };
  return null;
}
// nearest side of any room on the active floor (for doors): {room, side, c}
function hitRoomEdge(sx, sy, tol = 16) {
  const [x, y] = s2w(sx, sy); let best = null, bd = tol / view.scale;
  for (const r of floorRooms()) {
    const cand = [['S', Math.abs(y - r.y0), x, r.x0, r.x1], ['N', Math.abs(y - r.y1), x, r.x0, r.x1], ['W', Math.abs(x - r.x0), y, r.y0, r.y1], ['E', Math.abs(x - r.x1), y, r.y0, r.y1]];
    for (const [sd, d, c, a, b] of cand) if (c >= a && c <= b && d < bd) { bd = d; best = { room: r, side: sd, c }; }
  }
  return best;
}
function hitIssue(sx, sy) {
  let best = null, bd = 14;
  for (const q of P.issues) { const [x, y] = w2s(q.x, q.y), d = Math.hypot(x - sx, y - 20 - sy); if (d < bd) { bd = d; best = q; } }
  return best;
}
function hitSeg(sx, sy, tol = 8) {
  let best = null, bd = tol;
  for (const s of Object.values(P.segs)) {
    const A = P.nodes[s.a], B = P.nodes[s.b], [ax, ay] = w2s(A.x, A.y), [bx, by] = w2s(B.x, B.y);
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
    const u = L2 > 0 ? clamp(((sx - ax) * dx + (sy - ay) * dy) / L2, 0, 1) : 0;
    const d = Math.hypot(sx - (ax + u * dx), sy - (ay + u * dy));
    if (d < bd) { bd = d; best = { id: s.id, x: Math.round(A.x + u * (B.x - A.x)), y: Math.round(A.y + u * (B.y - A.y)) }; }
  }
  return best;
}
function snapAt(sx, sy, forDraw) {
  const n = hitNode(sx, sy, 13);
  if (n) return { x: n.x, y: n.y, z: n.z, node: n.id, kind: 'node' };
  let [x, y] = s2w(sx, sy);
  const z = absZ();
  const g = P.criteria.snap_mm > 0 ? P.criteria.snap_mm : 0;
  const ortho = (opts.ortho || shiftDown) && drawStart;
  if (forDraw && !ortho) {
    const h = hitSeg(sx, sy, 9);
    if (h) {
      const s = P.segs[h.id], A = P.nodes[s.a], B = P.nodes[s.b];
      let hx = h.x, hy = h.y;
      if (g && A.y === B.y) hx = clamp(Math.round(hx / g) * g, Math.min(A.x, B.x), Math.max(A.x, B.x));
      else if (g && A.x === B.x) hy = clamp(Math.round(hy / g) * g, Math.min(A.y, B.y), Math.max(A.y, B.y));
      const L = Math.hypot(B.x - A.x, B.y - A.y), u = L > 0 ? Math.hypot(hx - A.x, hy - A.y) / L : 0;
      return { x: hx, y: hy, z: Math.round(A.z + (B.z - A.z) * u), seg: h.id, kind: 'seg' };
    }
  }
  if (ortho) {
    if (Math.abs(x - drawStart.x) >= Math.abs(y - drawStart.y)) { y = drawStart.y; if (g) x = Math.round(x / g) * g; }
    else { x = drawStart.x; if (g) y = Math.round(y / g) * g; }
    return { x, y, z, kind: 'ortho' };
  }
  if (g) { x = Math.round(x / g) * g; y = Math.round(y / g) * g; }
  // tracking lines: line up with distant points (nodes, room corners, the start point) within 8 px
  if (TRACK_TOOLS.has(tool)) { const a = alignSnap(x, y, trackRefs(z), 8 / view.scale); if (a.gx || a.gy) return { x: a.x, y: a.y, z, kind: 'track', gx: a.gx, gy: a.gy }; }
  return { x, y, z, kind: g ? 'grid' : 'free' };
}
const TRACK_TOOLS = new Set(['pipe', 'room', 'section', 'term', 'source']);
function trackRefs(z) {
  const refs = [], fl = activeFloor();
  for (const n of Object.values(P.nodes)) if (onFloor(n.z || 0, fl) || Math.abs((n.z || 0) - z) < 1500) refs.push({ x: n.x, y: n.y });
  for (const r of floorRooms(fl)) refs.push({ x: r.x0, y: r.y0 }, { x: r.x1, y: r.y0 }, { x: r.x1, y: r.y1 }, { x: r.x0, y: r.y1 });
  for (const q of [drawStart, roomStart, secStart]) if (q) refs.push({ x: q.x, y: q.y });
  return refs;
}

// ---------------- tools ----------------
function setTool(tl) {
  if (tool === 'pipe' && tl !== 'pipe') finishDraw();
  tool = tl;
  $$('.tool[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === tl));
  cv.className = tl === 'select' ? '' : 'c-draw';
  cursorSnap = null; hover = null; roomStart = null; secStart = null;
  updateDrawbar(); render();
}
function updateDrawbar() {
  $('#drawbar').hidden = tool !== 'pipe' && tool !== 'fixture';
  $('#drawbar').classList.toggle('fx', tool === 'fixture');
  $('#finishBtn').disabled = !drawStart;
  $('#orthoChip').classList.toggle('on', !!opts.ortho);
  $('#orthoSt').classList.toggle('on', !!opts.ortho);
}
function select(s, switchTab = true) {
  sel = s; hover = null;
  if (switchTab) activeTab = 'props';
  if (s && isNarrow() && tool === 'select') $('#app').classList.add('sheet');
  updatePanel(); render();
  if (V3) V3.invalidate();
}
function resolvePt(sn) {
  const z = sn.z ?? absZ();
  if (sn.node && P.nodes[sn.node]) return sn.node;
  for (const n of Object.values(P.nodes)) if (Math.hypot(n.x - sn.x, n.y - sn.y) < 1 && Math.abs(n.z - z) < 1) return n.id;
  let sid = sn.seg && P.segs[sn.seg] && distToSegW(sn.x, sn.y, P.segs[sn.seg]) <= 2 ? sn.seg : null;
  if (!sid) { const c = segAtPoint(sn.x, sn.y, Math.max(2, 3 / view.scale)); if (c) { const s = P.segs[c]; if (Math.abs(P.nodes[s.a].z - z) < 1 && Math.abs(P.nodes[s.b].z - z) < 1) sid = c; } }
  if (sid) return splitSeg(sid, sn.x, sn.y);
  return addNode('junction', sn.x, sn.y, z);
}
// Vertical pipe (riser) from the current drawing point to the height in the drawing bar
function riserHere() {
  if (!drawStart) { toast(t('len_first')); return; }
  const zIn = parseNum($('#zIn').value);
  if (Number.isFinite(zIn)) drawZ = Math.round(zIn);
  pushUndo();
  const a = resolvePt(drawStart), A = P.nodes[a], zt = absZ();
  if (Math.abs(A.z - zt) < 1) { undoStack.pop(); updateUndo(); toast(t('riser_same')); return; }
  const b = addNode('junction', A.x, A.y, zt);
  addSeg(a, b);
  drawStart = { x: A.x, y: A.y, z: zt, node: b, kind: 'node' };
  commit(); updateDrawbar();
  toast(t('riser_done', fmt(Math.abs(zt - A.z) / 1000, 2)));
}
function placePipePoint(sn) {
  if (!drawStart) { drawStart = sn; cursorSnap = sn; updateDrawbar(); render(); return; }
  if ((sn.node && sn.node === drawStart.node) || Math.hypot(sn.x - drawStart.x, sn.y - drawStart.y) < 1) {
    const zNow = drawStart.node && P.nodes[drawStart.node] ? P.nodes[drawStart.node].z : (drawStart.z ?? absZ());
    if (Math.abs(zNow - absZ()) >= 1) riserHere(); else finishDraw();
    return;
  }
  pushUndo();
  const bExisted = !!(sn.node && P.nodes[sn.node]);
  const a = resolvePt(drawStart), b = resolvePt(sn);
  if (a === b) { undoStack.pop(); updateUndo(); return; }
  const A = P.nodes[a], B = P.nodes[b], d = Math.hypot(B.x - A.x, B.y - A.y);
  if (Math.abs(A.z - B.z) >= 1 && d >= 1) {
    // different heights: horizontal run plus an automatic riser (at the start for new points, at the target for existing ones)
    const r = bExisted ? addNode('junction', B.x, B.y, A.z) : addNode('junction', A.x, A.y, B.z);
    addSeg(a, r); addSeg(r, b);
  } else if (!segBetween(a, b)) addSeg(a, b);
  if (d > 0) lastDir = [(B.x - A.x) / d, (B.y - A.y) / d];
  const endsAtDevice = !!sn.node && B.kind !== 'junction';
  drawStart = { x: B.x, y: B.y, z: B.z, node: b, kind: 'node' };
  commit(); updateDrawbar();
  if (endsAtDevice) finishDraw();
}
function finishDraw() {
  if (!drawStart) return;
  drawStart = null; cursorSnap = null;
  cleanup(); recalc(); updatePanel(); render(); updateDrawbar(); scheduleSave();
}
function applyLength(str) {
  const L = parseNum(str);
  if (!(L > 0)) { toast(t('bad_number')); return; }
  if (!drawStart) { toast(t('len_first')); return; }
  let [dx, dy] = lastDir;
  if (cursorSnap) { const ddx = cursorSnap.x - drawStart.x, ddy = cursorSnap.y - drawStart.y, d = Math.hypot(ddx, ddy); if (d > 1) { dx = ddx / d; dy = ddy / d; } }
  if (opts.ortho || shiftDown) { if (Math.abs(dx) >= Math.abs(dy)) { dx = Math.sign(dx) || 1; dy = 0; } else { dy = Math.sign(dy); dx = 0; } }
  const pt = { x: Math.round(drawStart.x + dx * L), y: Math.round(drawStart.y + dy * L), kind: 'len' };
  placePipePoint(pt);
  cursorSnap = { ...pt };
  $('#lenIn').value = '';
}
function placeDevice(kind, sx, sy) {
  const n = hitNode(sx, sy, 13);
  if (kind === 'source') {
    const ex = Object.values(P.nodes).find(m => m.kind === 'source');
    if (ex && (!n || n.id !== ex.id)) { select({ t: 'n', id: ex.id }); toast(t('t_onesource')); return; }
  }
  if (n) {
    if (n.kind === kind) { select({ t: 'n', id: n.id }); return; }
    if (n.kind !== 'junction') { toast(t('t_occupied')); return; }
    if (kind === 'terminal' && degree(n.id) > 1) { toast(t('t_endonly')); return; }
    pushUndo(); n.kind = kind; applyKindDefaults(n); commit(); select({ t: 'n', id: n.id }); return;
  }
  const h = hitSeg(sx, sy, 8);
  if (h && kind === 'terminal') { toast(t('t_endonly')); return; }
  pushUndo();
  let id;
  if (h) { id = splitSeg(h.id, h.x, h.y); const m = P.nodes[id]; if (m.kind === 'junction') { m.kind = kind; applyKindDefaults(m); } }
  else { const sn = snapAt(sx, sy, false); id = addNode(kind, sn.x, sn.y, absZ()); }
  commit(); select({ t: 'n', id });
}
// Room tool: two opposite corners
function placeRoomPoint(sn) {
  if (!roomStart) { roomStart = { x: sn.x, y: sn.y }; cursorSnap = sn; render(); return; }
  const x0 = Math.min(roomStart.x, sn.x), x1 = Math.max(roomStart.x, sn.x), y0 = Math.min(roomStart.y, sn.y), y1 = Math.max(roomStart.y, sn.y);
  roomStart = null;
  if (x1 - x0 < 800 || y1 - y0 < 800) { toast(t('room_small')); render(); return; }
  pushUndo();
  const B = P.building; let k = B.rooms.length + 1, id;
  do { id = 'R' + k++; } while (B.rooms.some(r => r.id === id));
  B.rooms.push({ id, floor: activeFloor().id, name: `${t('room')} ${B.rooms.length + 1}`, x0, y0, x1, y1, ti: 20, role: 'supply', sup: 0, ext: 0 });
  balanceSupply(B);
  commit(); select({ t: 'r', id });
}
// ---------------- sections ----------------
const secDir = q => { const dx = q.b[0] - q.a[0], dy = q.b[1] - q.a[1], L = Math.hypot(dx, dy) || 1, k = q.flip ? -1 : 1; return { ux: dx / L, uy: dy / L, nx: -dy / L * k, ny: dx / L * k, L }; };
function placeSectionPoint(sn) {
  if (!secStart) { secStart = { x: sn.x, y: sn.y }; cursorSnap = sn; render(); return; }
  const a = [secStart.x, secStart.y], b = [sn.x, sn.y]; secStart = null;
  if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 500) { toast(t('sec_short')); render(); return; }
  pushUndo();
  const B = P.building; B.sections = B.sections || [];
  let k = 0; while (B.sections.some(q => q.name === String.fromCharCode(65 + k)) && k < 25) k++;
  let n = 1; while (B.sections.some(q => q.id === 'SEC' + n)) n++;
  B.sections.push({ id: 'SEC' + n, name: String.fromCharCode(65 + k), floor: activeFloor().id, a, b, depth: 3000, flip: false });
  commit(); select({ t: 'sec', id: 'SEC' + n }); toast(t('sec_made'), 3500);
}
function drawSections() {
  const L = P.building.sections || []; if (!L.length || !layerOn('a_dim')) return;
  for (const q of L) {
    const d = secDir(q), isSel = sel && sel.t === 'sec' && sel.id === q.id, col = isSel ? COL.sel : '#1f4fbf';
    const [ax, ay] = w2s(q.a[0], q.a[1]), [bx, by] = w2s(q.b[0], q.b[1]);
    ctx.strokeStyle = col; ctx.lineWidth = isSel ? 2.4 : 1.6; ctx.setLineDash([16, 4, 3, 4]); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]);
    const nxs = d.nx, nys = -d.ny;                    // screen: y flipped
    for (const [x, y] of [[ax, ay], [bx, by]]) {
      ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(x - d.ux * 10, y + d.uy * 10); ctx.lineTo(x + d.ux * 10, y - d.uy * 10); ctx.stroke();
      const tx = x + nxs * 16, ty = y + nys * 16;      // arrow in the viewing direction
      ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(tx, ty); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(tx + nxs * 5, ty + nys * 5); ctx.lineTo(tx - nys * 4, ty + nxs * 4); ctx.lineTo(tx + nys * 4, ty - nxs * 4); ctx.closePath(); ctx.fillStyle = col; ctx.fill();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; htext(q.name, x - nxs * 14 - d.ux * 16 * (x === ax ? 1 : -1), y - nys * 14 + d.uy * 16 * (x === ax ? 1 : -1), col, `800 15px ${FONT}`, 'ui');
    }
    if (isSel) {                                      // depth of the view
      const far = [[q.a[0] + d.nx * q.depth, q.a[1] + d.ny * q.depth], [q.b[0] + d.nx * q.depth, q.b[1] + d.ny * q.depth]].map(v => w2s(v[0], v[1]));
      ctx.setLineDash([4, 4]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(far[0][0], far[0][1]); ctx.lineTo(far[1][0], far[1][1]); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]);
    }
  }
}
function hitSection(sx, sy) {
  let best = null, bd = 8;
  for (const q of P.building.sections || []) {
    const [ax, ay] = w2s(q.a[0], q.a[1]), [bx, by] = w2s(q.b[0], q.b[1]), dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1;
    const u = clamp(((sx - ax) * dx + (sy - ay) * dy) / L2, 0, 1), d = Math.hypot(sx - ax - u * dx, sy - ay - u * dy);
    if (d < bd) { bd = d; best = q; }
  }
  return best;
}
function paneSection(q) {
  if (!q) return paneProject();
  const d = secDir(q);
  return `<h3>${esc(t('sec_title'))} ${esc(q.name)}–${esc(q.name)}</h3>` + fTxt(t('sec_name'), 'sec.name', q.name)
    + fIn(t('sec_depth'), 'sec.depth', q.depth, 'mm') + `<label class="f"><span>${esc(t('sec_flip'))}</span><input type="checkbox" data-k="sec.flip"${q.flip ? ' checked' : ''} style="justify-self:end;width:22px;height:22px"></label>`
    + ro(t('sec_len'), `${fmt(d.L / 1000, 2)} m`)
    + `<div class="btnrow"><button class="btn pri" data-act="secview">${esc(t('sec_view'))}</button><button class="btn danger" data-act="delete">${esc(t('delete'))}</button></div><p class="note">${esc(t('sec_note'))}</p>`;
}
let SECQ = null; // the section shown at the moment
function showSection(q) {
  if (!q) return; SECQ = q;
  if (viewMode === '2d') setView(isNarrow() ? '3d' : 'split');
  const go = () => { if (!V3) return; V3.section({ a: q.a, b: q.b, depth: q.depth, flip: q.flip }); toast(t('sec_on', q.name), 4000); };
  requestAnimationFrame(() => requestAnimationFrame(go));
}
function endSection() { if (V3 && V3.section) V3.section(null); }
// ---------------- room from the DXF plan ----------------
function captureRoom(sx, sy) {
  const u = P.underlay; if (!u || !u.polys.length) { toast(t('cap_nodxf'), 4000); return; }
  const [x, y] = s2w(sx, sy), res = captureRegion(u.polys, x, y);
  if (!res.ok) { toast(t('cap_' + res.reason), 4500); return; }
  if (res.x1 - res.x0 < 800 || res.y1 - res.y0 < 800) { toast(t('room_small')); return; }
  const B = P.building, fl = activeFloor();
  if (B.rooms.some(r => r.floor === fl.id && r.x0 < res.x1 - 100 && r.x1 > res.x0 + 100 && r.y0 < res.y1 - 100 && r.y1 > res.y0 + 100)) { toast(t('cap_exists'), 4000); return; }
  const tx = roomFromTexts(u.texts, res);
  pushUndo();
  let k = B.rooms.length + 1, id; do { id = 'R' + k++; } while (B.rooms.some(r => r.id === id));
  const room = { id, floor: fl.id, name: tx.name || `${t('room')} ${B.rooms.length + 1}`, x0: res.x0, y0: res.y0, x1: res.x1, y1: res.y1, ti: 20, role: 'supply', sup: 0, ext: 0 };
  if (tx.use) { room.use = tx.use; if (['bath', 'wc', 'kitchen'].includes(tx.use)) room.role = 'extract'; else if (tx.use === 'hall') room.role = 'hall'; else if (['tech', 'store'].includes(tx.use)) room.role = 'none'; if (tx.use === 'bath') room.ti = 24; }
  B.rooms.push(room); balanceSupply(B);
  commit(); select({ t: 'r', id });
  toast(t(res.rect ? 'cap_ok' : 'cap_notrect', room.name, fmt((res.x1 - res.x0) / 1000, 2), fmt((res.y1 - res.y0) / 1000, 2)), 4500);
}
function openingClash(r, side, c, w) {
  return openingsOf(P.building, BG, r).some(o => o.side === side && Math.abs(o.c - c) < (o.w + w) / 2 + 100);
}
function placeWindow(sx, sy) {
  const h = hitRoomSide(sx, sy);
  if (!h) { toast(t('win_ext')); return; }
  const [x, y] = s2w(sx, sy), r = h.room, horiz = h.side === 'S' || h.side === 'N';
  const w = 1260, c = clamp(Math.round((horiz ? x : y) / 10) * 10, (horiz ? r.x0 : r.y0) + w / 2, (horiz ? r.x1 : r.y1) - w / 2);
  if (openingClash(r, h.side, c, w)) { toast(t('open_clash')); return; }
  pushUndo();
  const id = uuid();
  P.building.windows.push({ id, room: r.id, side: h.side, w, h: 1385, pos: c - (horiz ? r.x0 : r.y0) });
  commit(); select({ t: 'o', id });
}
function placeDoor(sx, sy) {
  const h = hitRoomEdge(sx, sy);
  if (!h) { toast(t('door_wall')); return; }
  const r = h.room, horiz = h.side === 'S' || h.side === 'N', a = horiz ? r.x0 : r.y0, b = horiz ? r.x1 : r.y1;
  const nb = neighbourAt(P.building, BG, r, h.side, h.c), w = nb ? 885 : 1135;
  const c = clamp(Math.round(h.c / 10) * 10, a + w / 2 + 50, b - w / 2 - 50);
  if (b - a < w + 100) { toast(t('door_wall')); return; }
  if (openingClash(r, h.side, c, w) || (nb && openingClash(nb, { S: 'N', N: 'S', E: 'W', W: 'E' }[h.side], c, w))) { toast(t('open_clash')); return; }
  pushUndo();
  const id = uuid();
  P.building.doors.push({ id, room: r.id, side: h.side, pos: c - a, w, h: 2135, kind: nb ? 'door' : 'front' });
  commit(); select({ t: 'o', id });
}
function placeIssue(sx, sy) {
  const q0 = hitIssue(sx, sy);
  if (q0) { select({ t: 'i', id: q0.id }); return; }
  const [x, y] = s2w(sx, sy);
  pushUndo();
  const q = { id: uuid(), x: Math.round(x), y: Math.round(y), title: t('issue_new', P.issues.length + 1), desc: '', status: 'open',
    author: P.info.author || '', created: new Date().toISOString() };
  P.issues.push(q);
  commit(); setTool('select'); select({ t: 'i', id: q.id });
  if (isNarrow()) $('#app').classList.add('sheet');
  setTimeout(() => { const el = $('[data-k="is.title"]'); if (el) { el.focus(); el.select(); } }, 50);
}
function deleteSel() {
  if (!sel) { toast(t('nothing_sel')); return; }
  pushUndo();
  if (sel.t === 'i') P.issues = P.issues.filter(q => q.id !== sel.id);
  else if (sel.t === 'o') { P.building.windows = P.building.windows.filter(w => w.id !== sel.id); P.building.doors = P.building.doors.filter(d => d.id !== sel.id); }
  else if (sel.t === 'wall') { undoStack.pop(); updateUndo(); toast(t('wall_auto'), 4000); return; }
  else if (sel.t === 'eq') { undoStack.pop(); updateUndo(); toast(t('eq_drag'), 4000); return; }
  else if (sel.t === 'fx') P.building.fixtures = P.building.fixtures.filter(f => f.id !== sel.id);
  else if (sel.t === 'st') P.building.stairs = P.building.stairs.filter(q => q.id !== sel.id);
  else if (sel.t === 'sec') P.building.sections = (P.building.sections || []).filter(q => q.id !== sel.id);
  else if (sel.t === 'r') { P.building.rooms = P.building.rooms.filter(r => r.id !== sel.id); P.building.windows = P.building.windows.filter(w => w.room !== sel.id); P.building.doors = P.building.doors.filter(d => d.room !== sel.id); P.building.fixtures = P.building.fixtures.filter(f => f.room !== sel.id); balanceSupply(P.building); }
  else if (sel.t === 'n') {
    for (const sid of Object.keys(P.segs)) { const s = P.segs[sid]; if (s.a === sel.id || s.b === sel.id) delete P.segs[sid]; }
    delete P.nodes[sel.id]; delete P.rooms[sel.id];
  } else delete P.segs[sel.id];
  sel = null; cleanup(); commit();
}
function onTap(sx, sy) {
  if (tool === 'select') {
    const q = hitIssue(sx, sy);
    if (q) { select({ t: 'i', id: q.id }); return; }
    const n = hitNode(sx, sy);
    if (n) { select({ t: 'n', id: n.id }); return; }
    const s = hitSeg(sx, sy);
    if (s) { select({ t: 's', id: s.id }); return; }
    const eq = hitEquip(sx, sy);
    if (eq) { select({ t: 'eq', k: eq }); return; }
    const fx = hitFixture(sx, sy);
    if (fx) { select({ t: 'fx', id: fx.id }); return; }
    const op = hitOpening(sx, sy);
    if (op) { select({ t: 'o', id: op.o.el.id }); return; }
    const wl = hitWall(sx, sy);
    if (wl) { select(wl); return; }
    const stp = hitStair(sx, sy);
    if (stp) { select({ t: 'st', id: stp.id }); return; }
    const sc0 = hitSection(sx, sy);
    if (sc0) { select({ t: 'sec', id: sc0.id }); return; }
    const rm = hitRoom(sx, sy);
    if (rm) { select({ t: 'r', id: rm.id }); return; }
    const am = hitArch(sx, sy);
    if (am) { select(am); return; }
    if (sel) select(null);
    if (isNarrow()) $('#app').classList.remove('sheet');
    return;
  }
  if (tool === 'pipe') { const sn = snapAt(sx, sy, true); placePipePoint(sn); cursorSnap = sn; render(); return; }
  if (tool === 'issue') { placeIssue(sx, sy); return; }
  if (tool === 'room') { placeRoomPoint(snapAt(sx, sy, false)); return; }
  if (tool === 'section') { placeSectionPoint(snapAt(sx, sy, false)); return; }
  if (tool === 'capture') { captureRoom(sx, sy); return; }
  if (tool === 'window') { placeWindow(sx, sy); return; }
  if (tool === 'door') { placeDoor(sx, sy); return; }
  if (tool === 'fixture') { placeFixture(sx, sy); return; }
  placeDevice(tool === 'term' ? 'terminal' : 'source', sx, sy);
}

// ---------------- pointer input ----------------
const ptrs = new Map();
let gest = null;
const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
function onHover(sx, sy) {
  const [wx, wy] = s2w(sx, sy);
  $('#coords').textContent = `X ${fmt(wx / 1000, 2)}  Y ${fmt(wy / 1000, 2)} m`;
  let h = null;
  if (tool === 'select') {
    const q = hitIssue(sx, sy), n = !q && hitNode(sx, sy);
    if (q) h = { t: 'i', id: q.id }; else if (n) h = { t: 'n', id: n.id }; else { const s = hitSeg(sx, sy), eq = !s && hitEquip(sx, sy), fx = !s && !eq && hitFixture(sx, sy); if (s) h = { t: 's', id: s.id }; else if (eq) h = { t: 'eq', k: eq }; else if (fx) h = { t: 'fx', id: fx.id }; else { const op = hitOpening(sx, sy), wl = !op && hitWall(sx, sy), rm = !op && !wl && hitRoom(sx, sy); if (op) h = { t: 'o', id: op.o.el.id }; else if (wl) h = wl; else if (rm) h = { t: 'r', id: rm.id }; } }
  }
  hover = h;
  cursorSnap = tool !== 'select' ? snapAt(sx, sy, tool === 'pipe') : null;
  const am = tool === 'select' && !h && arch() ? hitArch(sx, sy) : null; tipShow(am, cv, sx, sy); cv.style.cursor = tool === 'select' && (h || am) ? 'pointer' : '';
  render();
}
/** name of the part next to the pointer */
function tipShow(s, el, x, y) {
  const T = $('#tip'), a = arch(); let tx = ''; if (s && a) { if (s.t === 'ae' && a.els[s.id]) { const e = a.els[s.id]; tx = `${t('ac_' + e.k)}: ${e.n}`; } else if (s.t === 'ao') tx = `${t('ao_' + archOpen(s.id))} ${fmt(a.openings[s.id].w)} × ${fmt(a.openings[s.id].head - a.openings[s.id].sill)}`; else if (s.t === 'ar') { const r = archRoom(s.id); if (r) tx = `${r.no} ${r.name}`; } else if (s.t === 'ax') tx = exTip(s.id); }
  if (!tx) { T.hidden = true; return; } const r = el.getBoundingClientRect(), q = stage.getBoundingClientRect(); T.textContent = tx; T.hidden = false; T.style.left = Math.max(4, Math.min(q.width - T.offsetWidth - 6, r.left - q.left + x + 16)) + 'px'; T.style.top = Math.min(q.height - 30, r.top - q.top + y + 18) + 'px';
}
cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId);
  const [sx, sy] = pos(e);
  ptrs.set(e.pointerId, [sx, sy]);
  if (ptrs.size === 2) {
    const [p1, p2] = [...ptrs.values()];
    const mid = [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2];
    gest = { type: 'pinch', d0: Math.hypot(p1[0] - p2[0], p1[1] - p2[1]) || 1, s0: view.scale, w: s2w(...mid) };
    return;
  }
  if (ptrs.size > 2) return;
  if (e.button === 1 || (e.button === 2 && tool !== 'pipe')) { gest = { type: 'pan', sx, sy, cx: view.cx, cy: view.cy, moved: true }; cv.classList.add('c-pan'); return; }
  if (e.button === 2) { gest = { type: 'rclick' }; return; }
  const node = tool === 'select' ? hitNode(sx, sy) : null;
  const eq = tool === 'select' && !node && !hitSeg(sx, sy) ? hitEquip(sx, sy) : null, fx = tool === 'select' && !node && !eq && !hitSeg(sx, sy) ? hitFixture(sx, sy) : null;
  gest = { type: node || eq || fx ? 'maybeDrag' : 'maybeTap', sx, sy, cx: view.cx, cy: view.cy, node: node && node.id, eq, fx: fx && fx.id, touch: e.pointerType !== 'mouse' };
});
cv.addEventListener('pointermove', e => {
  const [sx, sy] = pos(e);
  if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, [sx, sy]);
  if (!gest) { if (e.pointerType === 'mouse') onHover(sx, sy); return; }
  if (gest.type === 'pinch') {
    if (ptrs.size < 2) return;
    const [p1, p2] = [...ptrs.values()];
    const mid = [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2];
    view.scale = clamp(gest.s0 * Math.hypot(p1[0] - p2[0], p1[1] - p2[1]) / gest.d0, 0.002, 6);
    view.cx = gest.w[0] - (mid[0] - W / 2) / view.scale; view.cy = gest.w[1] + (mid[1] - H / 2) / view.scale;
    render(); return;
  }
  if (gest.type === 'maybeTap' || gest.type === 'maybeDrag') {
    if (Math.hypot(sx - gest.sx, sy - gest.sy) > (gest.touch ? 10 : 5)) {
      if (gest.type === 'maybeDrag' && (gest.eq || gest.fx)) {
        pushUndo();
        const [wx, wy] = s2w(gest.sx, gest.sy), B = P.building;
        let o;
        if (gest.eq) { const k = gest.eq; if (!B.equip[k]) B.equip[k] = { x: SYS.E[k].x, y: SYS.E[k].y }; o = B.equip[k]; select({ t: 'eq', k }, false); }
        else { o = B.fixtures.find(f => f.id === gest.fx); select({ t: 'fx', id: o.id }, false); }
        gest = { type: 'dragObj', obj: o, fx: gest.fx, ox: o.x - wx, oy: o.y - wy };
        cv.classList.add('c-move');
      } else if (gest.type === 'maybeDrag') {
        pushUndo();
        const n = P.nodes[gest.node], [wx, wy] = s2w(gest.sx, gest.sy);
        gest = { type: 'drag', node: gest.node, ox: n.x - wx, oy: n.y - wy };
        select({ t: 'n', id: n.id }, false);
        cv.classList.add('c-move');
      } else { gest.type = 'pan'; cv.classList.add('c-pan'); }
    } else return;
  }
  if (gest.type === 'pan') {
    view.cx = gest.cx - (sx - gest.sx) / view.scale; view.cy = gest.cy + (sy - gest.sy) / view.scale; render();
  } else if (gest.type === 'drag') {
    const [wx, wy] = s2w(sx, sy), g = P.criteria.snap_mm > 0 ? P.criteria.snap_mm : 1, n = P.nodes[gest.node];
    n.x = Math.round((wx + gest.ox) / g) * g; n.y = Math.round((wy + gest.oy) / g) * g;
    recalc(true); render();
  } else if (gest.type === 'dragObj') {
    const [wx, wy] = s2w(sx, sy), o = gest.obj;
    o.x = Math.round((wx + gest.ox) / 50) * 50; o.y = Math.round((wy + gest.oy) / 50) * 50;
    if (gest.fx) { const r = P.building.rooms.find(q => q.floor === activeFloor().id && o.x >= q.x0 && o.x <= q.x1 && o.y >= q.y0 && o.y <= q.y1); if (r) o.room = r.id; }
    render();
  }
});
function endPointer(e) {
  const had = ptrs.has(e.pointerId);
  ptrs.delete(e.pointerId);
  if (!gest || !had) return;
  const g = gest;
  if (g.type === 'pinch') { if (ptrs.size === 0) gest = null; return; }
  gest = null;
  cv.classList.remove('c-pan', 'c-move');
  if (e.type === 'pointercancel') return;
  const [sx, sy] = pos(e);
  if (g.type === 'maybeTap' || g.type === 'maybeDrag') onTap(sx, sy);
  else if (g.type === 'drag' || g.type === 'dragObj') commit();
  else if (g.type === 'rclick' && tool === 'pipe') finishDraw();
}
cv.addEventListener('pointerup', endPointer);
cv.addEventListener('pointercancel', endPointer);
cv.addEventListener('pointerleave', () => tipShow(null));
cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !gest) { hover = null; if (tool !== 'pipe') cursorSnap = null; render(); } });
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('dblclick', () => { if (tool === 'pipe') finishDraw(); });
cv.addEventListener('wheel', e => {
  e.preventDefault();
  const [sx, sy] = pos(e);
  zoomAt(sx, sy, Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0016)));
}, { passive: false });

// ---------------- keyboard ----------------
window.addEventListener('keydown', e => {
  if (e.key === 'Shift') { shiftDown = true; }
  if (!$('#modal').hidden) { if (e.key === 'Escape') closeModal(); return; }
  if (!$('#fileMenu').hidden && e.key === 'Escape') { hideMenu(); return; }
  const tag = e.target.tagName, typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  const k = e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey) {
    if (k === 'z' && !typing) { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    else if (k === 'y' && !typing) { e.preventDefault(); redo(); }
    else if (k === 's') { e.preventDefault(); act('save'); }
    else if (k === 'o') { e.preventDefault(); act('open'); }
    return;
  }
  if (typing) {
    if (e.target.id === 'lenIn') {
      if (e.key === 'Enter') { e.preventDefault(); applyLength(e.target.value); }
      else if (e.key === 'Escape') { e.target.value = ''; e.target.blur(); finishDraw(); }
    }
    return;
  }
  if (tool === 'pipe' && drawStart && /^[0-9]$/.test(e.key)) { const li = $('#lenIn'); li.focus(); li.value = e.key; e.preventDefault(); return; }
  switch (k) {
    case 'v': setTool('select'); break;
    case 'l': setTool('pipe'); break;
    case 'h': setTool('term'); break;
    case 'k': setTool('source'); break;
    case 'i': setTool('issue'); break;
    case 'r': setTool('room'); break;
    case 'w': setTool('window'); break;
    case 'd': setTool('door'); break;
    case 's': setTool('fixture'); break;
    case 'e': setTool('capture'); break;
    case 'a': setTool('section'); break;
    case 'f': fit(); break;
    case 'o': toggleOrtho(); break;
    case 'enter': finishDraw(); break;
    case 'escape': if (V3 && V3.sectionOn && V3.sectionOn()) { endSection(); } else if (secStart) { secStart = null; render(); } else if (roomStart) { roomStart = null; render(); } else if (drawStart) finishDraw(); else if (tool !== 'select') setTool('select'); else if (sel) select(null); break;
    case 'delete': case 'backspace': e.preventDefault(); deleteSel(); break;
    case '?': showHelp(); break;
    default: return;
  }
});
window.addEventListener('keyup', e => { if (e.key === 'Shift') { shiftDown = false; } });
window.addEventListener('blur', () => { shiftDown = false; });
function toggleOrtho() { opts.ortho = !opts.ortho; LS.set('otga_opts', JSON.stringify(opts)); updateDrawbar(); toast(opts.ortho ? t('ortho_on') : t('ortho_off'), 1400); }

// ---------------- toast / modal / menu ----------------
let toastT = 0;
function toast(msg, ms = 2600) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), ms);
}
let modalClose = null;
function openModal(title, body, buttons = [], onClose = null) {
  $('#mTitle').textContent = title; $('#mBody').innerHTML = body;
  const foot = $('#mFoot'); foot.innerHTML = '';
  for (const b of buttons) { const el = document.createElement('button'); el.className = 'btn' + (b.cls ? ' ' + b.cls : ''); el.textContent = b.label; el.onclick = b.fn; foot.appendChild(el); }
  foot.hidden = !buttons.length; modalClose = onClose;
  $('#modal').hidden = false; $('#mClose').focus();
}
function closeModal() { $('#modal').hidden = true; const f = modalClose; modalClose = null; if (f) f(); }
$('#mClose').onclick = closeModal;
$('#modal').addEventListener('pointerdown', e => { if (e.target.id === 'modal') closeModal(); });
function showMenu() {
  const m = $('#fileMenu'), r = $('#fileBtn').getBoundingClientRect();
  m.hidden = false;
  m.style.left = Math.max(8, Math.min(r.left, window.innerWidth - m.offsetWidth - 8)) + 'px';
  m.style.top = (r.bottom + 6) + 'px';
}
function hideMenu() { $('#fileMenu').hidden = true; }
$('#fileBtn').addEventListener('click', e => { e.stopPropagation(); $('#fileMenu').hidden ? showMenu() : hideMenu(); });
document.addEventListener('click', e => {
  const a = e.target.closest('[data-act]');
  if (a) { act(a.dataset.act, a); return; }
  if (!e.target.closest('#fileMenu')) hideMenu();
});

// ---------------- side panel ----------------
function issueText(i) {
  const a = i.a || [];
  const segName = id => id, nodeName = id => (P.nodes[id] && P.nodes[id].name) || id;
  switch (i.k) {
    case 'w_vel': return t('w_vel', segName(a[0]), fmt(a[1], 2), fmt(a[2], 2));
    case 'w_r': return t('w_r', segName(a[0]), fmt(a[1], 0), fmt(a[2], 0));
    case 'iss_demand': return t('iss_demand', a[0]);
    case 'iss_clear': return a[2] < 0 ? t('iss_collide', a[0], a[1]) : t('iss_clear', a[0], a[1], fmt(a[2], 0), fmt(P.criteria.clear_mm, 0));
    case 'iss_unreach': return t('iss_unreach', fmt(a[0]));
    case 'iss_overlap': return t('iss_overlap', objName(a[0]), objName(a[1]));
    default: return t(i.k, ...a.map(x => (typeof x === 'number' ? fmt(x) : (P.nodes[x] ? nodeName(x) : x))));
  }
}
function objName(lb) {
  if (!lb || typeof lb !== 'object') return String(lb ?? '');
  if (lb.t === 'fx') return fxName(lb.id);
  if (lb.t === 'eq') return lb.name || t('eq_' + lb.id);
  if (lb.t === 'zone') return t('zone_' + lb.id);
  if (lb.t === 'door') { const r = P.building.rooms.find(q => q.id === lb.room); return t('zone_door', r ? r.name : ''); }
  if (lb.t === 'stair') return t('st_title');
  if (lb.t === 'void') return t('st_void');
  return lb.id;
}
function renderSummary() {
  const ok = RES.ok;
  const q = ok ? RES.qTotal : Object.values(P.nodes).filter(n => n.kind === 'terminal').reduce((s, n) => s + Math.max(0, n.demand_w), 0);
  let h = '<div class="kpis">';
  h += `<div class="kpi"><span>${esc(t('k_load'))}</span><b>${fmt(q / 1000, 2)} kW</b><small>${fmt(Object.values(P.nodes).filter(n => n.kind === 'terminal').length)} ${esc(t('k_terms'))}</small></div>`;
  h += `<div class="kpi"><span>${esc(t('k_flow'))}</span><b>${ok ? fmt(RES.volLH, 0) : '–'} l/h</b><small>${ok ? fmt(RES.volLH / 1000, 2) + ' m³/h' : ''}</small></div>`;
  h += `<div class="kpi"><span>${esc(t('k_pump'))}</span><b>${ok && RES.index ? fmt(RES.pumpPa / 1000, 1) : '–'} kPa</b><small>${ok && RES.index ? fmt(RES.headM, 2) + ' m ' + esc(t('k_head')) : ''}</small></div>`;
  h += '</div><ul class="issues">';
  const iss = RES.issues;
  iss.slice(0, 4).forEach((i, k) => { h += `<li class="${i.lvl === 'err' ? 'err' : ''}" data-iss="${k}">${esc(issueText(i))}</li>`; });
  if (iss.length > 4) h += `<li data-iss="more">${esc(t('more_issues', iss.length - 4))}</li>`;
  if (!iss.length && ok && RES.index) h += `<li class="ok">${esc(t('all_ok'))}</li>`;
  h += '</ul>';
  $('#summary').innerHTML = h;
  $('#calcSt').textContent = ok ? t('calc_ok', fmt(Object.keys(RES.segs).length)) : t('calc_err');
}
$('#summary').addEventListener('click', e => {
  const li = e.target.closest('[data-iss]'); if (!li) return;
  if (li.dataset.iss === 'more') { activeTab = 'res'; updatePanel(); if (isNarrow()) $('#app').classList.add('sheet'); return; }
  const i = RES.issues[+li.dataset.iss]; if (!i) return;
  if (i.seg && P.segs[i.seg]) { const s = P.segs[i.seg], A = P.nodes[s.a], B = P.nodes[s.b]; centerOn((A.x + B.x) / 2, (A.y + B.y) / 2); select({ t: 's', id: i.seg }); }
  else if (i.node && P.nodes[i.node]) { centerOn(P.nodes[i.node].x, P.nodes[i.node].y); select({ t: 'n', id: i.node }); }
});
const fIn = (label, key, val, unit) => `<label class="f"><span>${esc(label)}</span><span class="u"><input type="text" class="num" inputmode="decimal" data-k="${key}" value="${esc(fnum(val))}"><em>${esc(unit || '')}</em></span></label>`;
const fTxt = (label, key, val) => `<label class="f"><span>${esc(label)}</span><input type="text" data-k="${key}" value="${esc(val)}" maxlength="80"></label>`;
const fSel = (label, key, val, options) => `<label class="f"><span>${esc(label)}</span><select data-k="${key}">${options.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(val) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
const ro = (label, value, cls = '') => `<div class="ro ${cls}${String(value).length > 30 ? ' lng' : ''}"><span>${esc(label)}</span><b>${esc(value)}</b></div>`;
const matOptions = () => Object.keys(CATALOG).map(m => [m, matName(m)]);
const kindLabel = k => t('k_' + k);
function fittingLabel(n) {
  const d = degree(n.id);
  if (d === 0) return t('fit_none'); if (d === 1) return t('fit_end'); if (d === 3) return t('fit_tee'); if (d >= 4) return t('fit_cross');
  const [s1, s2] = ADJ[n.id].map(id => P.segs[id]);
  const vIn = [n.x - P.nodes[otherEnd(s1, n.id)].x, n.y - P.nodes[otherEnd(s1, n.id)].y], vOut = [P.nodes[otherEnd(s2, n.id)].x - n.x, P.nodes[otherEnd(s2, n.id)].y - n.y];
  const ang = Math.acos(clamp((vIn[0] * vOut[0] + vIn[1] * vOut[1]) / ((Math.hypot(...vIn) * Math.hypot(...vOut)) || 1), -1, 1)) * 180 / Math.PI;
  return ang >= 60 ? t('fit_e90') : ang >= 10 ? t('fit_e45') : t('fit_straight');
}
function paneProject() {
  const c = P.criteria, z = c.zeta;
  let h = `<h2>${esc(t('project'))}</h2><p class="note">${esc(t('project_hint'))}</p>`;
  h += fTxt(t('p_name'), 'p.name', P.name);
  h += fIn(t('p_tv'), 'p.supply_temp_c', P.supply_temp_c, '°C') + fIn(t('p_tr'), 'p.return_temp_c', P.return_temp_c, '°C');
  h += ro(t('p_dt'), `${fmt(P.supply_temp_c - P.return_temp_c, 1)} K`);
  h += paneArch();
  h += paneInfo();
  h += paneBuilding();
  h += `<h3>${esc(t('h_design'))}</h3>`;
  h += fSel(t('p_mat'), 'c.default_material', c.default_material, matOptions());
  h += `<div class="btnrow" style="margin:2px 0 8px"><button class="btn" data-act="matall">${esc(t('mat_all'))}</button></div>`;
  h += fIn(t('p_vmax'), 'c.v_max', c.v_max, 'm/s') + fIn(t('p_rmax'), 'c.r_max', c.r_max, 'Pa/m') + fIn(t('p_dmin'), 'c.min_d_inner_mm', c.min_d_inner_mm, 'mm');
  h += fSel(t('snap'), 'c.snap_mm', c.snap_mm, [[0, '–'], [10, '10 mm'], [50, '50 mm'], [100, '100 mm'], [250, '250 mm'], [500, '500 mm']]);
  h += `<h3>${esc(t('h_rules'))}</h3>`;
  h += fSel(t('p_ins'), 'c.insulation', c.insulation, [['geg', t('ins_geg')], ['none', t('ins_none')]]);
  h += fIn(t('p_clear'), 'c.clear_mm', c.clear_mm, 'mm') + `<p class="note">${esc(t('clear_note'))}</p>`;
  h += fIn(t('p_wallh'), 'c.wall_h_mm', c.wall_h_mm, 'mm');
  h += `<label class="f"><span>${esc(t('walls3d'))}</span><input type="checkbox" data-k="o.walls"${opts.walls ? ' checked' : ''} style="justify-self:end;width:22px;height:22px"></label>`;
  h += `<h3>${esc(t('h_zeta'))}</h3>`;
  h += fIn(t('z_e90'), 'z.elbow_90', z.elbow_90, 'ζ') + fIn(t('z_e45'), 'z.elbow_45', z.elbow_45, 'ζ') + fIn(t('z_tt'), 'z.tee_through', z.tee_through, 'ζ') + fIn(t('z_tb'), 'z.tee_branch', z.tee_branch, 'ζ');
  h += `<p class="note">${esc(t('zeta_note'))}</p>`;
  h += `<h3>${esc(t('h_under'))}</h3>`;
  const u = P.underlay;
  if (u) {
    h += ro(t('u_file'), u.name) + ro(t('u_count'), `${fmt(u.polys.length)} / ${fmt(u.texts.length)}`);
    h += `<label class="f"><span>${esc(t('u_vis'))}</span><input type="checkbox" data-k="u.visible"${u.visible ? ' checked' : ''} style="justify-self:end;width:22px;height:22px"></label>`;
    h += `<label class="f"><span>${esc(t('u_op'))}</span><input type="range" min="0.15" max="1" step="0.05" data-k="u.opacity" value="${u.opacity}"></label>`;
    h += fSel(t('u_unit'), 'u.unit', u.unit, [[1, 'mm'], [10, 'cm'], [1000, 'm'], [25.4, 'inch']]);
    h += `<div class="btnrow"><button class="btn" data-act="dxfin">${esc(t('u_replace'))}</button><button class="btn danger" data-act="uremove">${esc(t('u_remove'))}</button></div>`;
  } else h += `<p class="note">${esc(t('u_none'))}</p><div class="btnrow"><button class="btn" data-act="dxfin">${esc(t('import_dxf'))}</button></div>`;
  h += `<h3>${esc(t('h_about'))}</h3><p class="note">${esc(t('about', VERSION))}</p>`;
  return h;
}
const ROLE_OPTS = () => [['supply', t('role_supply')], ['extract', t('role_extract')], ['hall', t('role_hall')], ['none', t('role_none')]];
const CONS_LIST = ['ext_wall', 'int_wall', 'roof', 'floor_ground', 'ceiling'];
function paneBuilding() {
  const B = P.building, st = B.site;
  let h = `<h3>${esc(t('h_site'))}</h3>`;
  h += fSel(t('b_site'), 'b.site', st.key, [...Object.entries(SITES).map(([k, v]) => [k, `${v[0]} (θe ${v[1]} °C)`]), ['custom', t('b_custom')]]);
  h += fIn(t('pi_te'), 'b.te', st.te, '°C') + fIn(t('b_tm'), 'b.tm', st.tm, '°C') + fIn(t('b_alt'), 'b.altitude', st.altitude, 'm NN');
  h += `<p class="note">${esc(t('b_site_note'))}</p>`;
  h += `<h3>${esc(t('h_plot'))}</h3>`;
  h += fIn(t('si_north'), 'si.north', st.north || 0, '°') + fSel(t('si_side'), 'si.side', (st.street || {}).side || 'N', SIDES_ALL.map(sd => [sd, t('side_' + sd)]));
  h += fTxt(t('si_sname'), 'si.name', (st.street || {}).name || '') + fIn(t('si_ground'), 'si.ground', st.ground ?? -250, 'mm') + fIn(t('si_okstr'), 'si.level', (st.street || {}).level ?? -350, 'mm');
  h += fIn(t('si_front'), 'si.front', st.front ?? 6000, 'mm') + fIn(t('si_back'), 'si.back', st.back ?? 9000, 'mm') + fIn(t('si_lat'), 'si.lateral', st.lateral ?? 4000, 'mm');
  h += fSel(t('si_sys'), 'si.sys', (st.sewer || {}).sys || 'trenn', [['trenn', t('si_trenn')], ['misch', t('si_misch')]]);
  h += fIn(t('si_swdepth'), 'si.swDepth', (st.sewer || {}).swDepth ?? 2600, 'mm') + fIn(t('si_rwdepth'), 'si.rwDepth', (st.sewer || {}).rwDepth ?? 2000, 'mm') + fIn(t('si_rain'), 'si.rain', st.rain ?? 300, 'l/(s·ha)');
  h += fSel(t('si_use'), 'si.use', st.use || 'wohnen', [['wohnen', t('si_use_w')], ['gastro', t('si_use_g')]]);
  h += `<p class="note">${esc(t('si_note'))}</p>`;
  h += `<h3>${esc(t('h_floors'))}</h3><table class="t hl-tbl"><thead><tr><th style="text-align:left">${esc(t('fl_name'))}</th><th>${esc(t('fl_elev'))}</th><th>${esc(t('fl_h'))}</th><th></th></tr></thead><tbody>`;
  for (const f of floors()) h += `<tr><td><input data-k="fl.name" data-fid="${esc(f.id)}" value="${esc(f.name)}" style="min-width:70px"></td><td><input data-k="fl.elev" data-fid="${esc(f.id)}" inputmode="decimal" value="${esc(fnum(f.elev))}" style="width:72px"></td><td><input data-k="fl.height" data-fid="${esc(f.id)}" inputmode="decimal" value="${esc(fnum(f.height))}" style="width:64px"></td><td>${B.floors.length > 1 ? `<button class="btn" data-act="delfloor" data-fid="${esc(f.id)}" aria-label="−">−</button>` : ''}</td></tr>`;
  h += `</tbody></table><div class="btnrow" style="margin-top:4px"><button class="btn" data-act="addfloor">+ ${esc(t('h_floor'))}</button></div>`;
  h += `<h3>${esc(t('h_cons'))}</h3>`;
  for (const k of CONS_LIST) { const u = consU(k, B.cons[k]); h += `<div class="ro"><span>${esc(t('cons_' + k))}</span><b><button class="btn" data-act="editcons" data-cons="${k}" style="height:30px">U = ${fmt(u.U, 3)}</button></b></div>`; }
  h += fIn(t('b_uw'), 'b.uwin', B.cons.window.u, 'W/m²K') + fIn(t('b_g'), 'b.gwin', B.cons.window.g, '');
  h += `<h3>${esc(t('h_found'))}</h3><button class="btn" data-act="showfound" style="display:block;width:100%;height:auto;padding:0;border:0;background:none" aria-label="${esc(t('h_found'))}">${foundationSVG()}</button>`;
  h += fIn(t('b_frost'), 'b.frost', B.found.frost, 'mm') + fSel(t('b_mesh'), 'b.mesh', B.found.mesh, Object.keys(MESHES).map(k => [k, `${k} (${fmt(MESHES[k], 2)} kg/m²)`]));
  if (QTY) h += ro(t('q_slab'), `${fmt(QTY.slab, 1)} m²`) + ro(t('q_strip'), `${fmt(QTY.strip, 1)} m`) + ro(t('q_concrete'), `${fmt(QTY.concrete, 1)} m³`) + ro(t('q_rebar'), `${fmt(QTY.rebar / 1000, 2)} t`);
  h += `<h3>${esc(t('h_vent'))}</h3>`;
  h += fSel(t('b_vsys'), 'b.vsys', B.vent.system, [['mech', t('vent_mech')], ['none', t('vent_none')]]);
  if (B.vent.system === 'mech') h += fIn(t('b_hr'), 'b.hr', Math.round(B.vent.hr * 100), '%');
  h += fIn(t('b_ninf'), 'b.ninf', B.vent.n_inf, '1/h');
  h += `<label class="f"><span>${esc(t('b_airshow'))}</span><input type="checkbox" data-k="o.air"${opts.air ? ' checked' : ''} style="justify-self:end;width:22px;height:22px"></label>`;
  h += `<h3>${esc(t('h_radauto'))}</h3>`;
  h += `<label class="f"><span>${esc(t('b_auto'))}</span><input type="checkbox" data-k="c.auto_rad"${P.criteria.auto_rad ? ' checked' : ''} style="justify-self:end;width:22px;height:22px"></label>`;
  h += fIn(t('b_reserve'), 'c.reserve_pct', P.criteria.reserve_pct, '%');
  if (HLR) {
    let tot = 0;
    h += `<h3>${esc(t('h_loads'))}</h3><div class="scroll"><table class="t"><thead><tr><th>${esc(t('room'))}</th><th>${esc(t('h_floor'))}</th><th>m²</th><th>°C</th><th>W</th><th>W/m²</th></tr></thead><tbody>`;
    for (const r of B.rooms) { const l = HLR.rooms[r.id]; tot += l.total; const f = B.floors.find(q => q.id === r.floor); h += `<tr data-pick="r:${esc(r.id)}"><td>${esc(r.name)}</td><td>${esc(f ? f.name : '')}</td><td>${fmt(l.A, 1)}</td><td>${fmt(r.ti)}</td><td>${fmt(l.total)}</td><td>${fmt(l.total / Math.max(1, l.A))}</td></tr>`; }
    h += `<tr><td><b>${esc(t('total'))}</b></td><td></td><td></td><td></td><td><b>${fmt(tot)}</b></td><td></td></tr></tbody></table></div>`;
  } else h += `<p class="note">${esc(t('b_norooms'))}</p>`;
  return h;
}
function paneRoom(r) {
  const B = P.building, l = HLR && HLR.rooms[r.id], f = B.floors.find(q => q.id === r.floor);
  let h = `<h2>${esc(r.name || r.id)}</h2><p class="note">${esc(f ? f.name : '')} · ${l ? `${fmt(l.A, 1)} m² · ${fmt(l.V, 1)} m³` : ''}</p>`;
  h += fTxt(t('n_name'), 'r.name', r.name) + fIn(t('r_ti'), 'r.ti', r.ti, '°C');
  h += ro(t('r_no'), roomNo(r)) + fSel(t('r_use'), 'r.use', r.use || 'other', USES.map(u => [u, t('use_' + u)])) + fSel(t('r_finish'), 'r.finish', r.finish || 'estrich', FINISHES.map(u => [u, t('fin_' + u)]));
  h += ro(t('r_lh'), `${fmt(clearHeight(r) / 1000, 2)} m`) + ro(t('r_perim'), `${fmt(2 * (r.x1 - r.x0 + r.y1 - r.y0) / 1000, 2)} m`);
  h += fSel(t('r_role'), 'r.role', r.role, ROLE_OPTS());
  const vUse = B.vent.kind === 'use';
  if (r.role === 'extract' || (vUse && r.role === 'hall')) h += fIn(t('air_ext_l'), 'r.ext', r.ext, 'm³/h');
  if (r.role === 'supply') h += (vUse ? fIn(t('air_sup_l'), 'r.sup', r.sup, 'm³/h') : ro(t('air_sup_l'), `${fmt(r.sup)} m³/h`)) + fIn(t('vc_pers'), 'r.pers', ventDesign(B).rooms[r.id].pers, '');
  const F = simFrame(), i = roomIdx(r.id);
  if (F && i >= 0) {
    h += `<h3>${esc(t('h_simnow'))}</h3>` + ro(t('sim_ta'), `${fmt(F.Ta[i], 1)} °C (${t('sim_sp')} ${fmt(F.sp[i], 0)} °C)`, 'hl') + ro(t('sim_valve'), `${fmt(F.valve[i] * 100, 0)} %`) + ro(t('sim_heat'), `${fmt(F.qRoom[i])} W`) + ro(t('sim_sun'), `${fmt(F.qSol[i])} W`);
  }
  if (l) {
    h += `<h3>${esc(t('h_load'))}</h3>`;
    for (const k of ['wall', 'win', 'tb', 'ground', 'roof', 'adj', 'vent']) if (Math.abs(l[k]) >= 1) h += ro(t('hl_' + k + '_l'), `${fmt(l[k])} W`);
    h += ro(t('hl_total'), `${fmt(l.total)} W`, 'hl');
    const rads = Object.values(P.nodes).filter(n => n.kind === 'terminal' && n.room === r.id);
    h += rads.length ? ro(t('k_terms'), rads.map(n => `${n.name} ${fmt(n.demand_w)} W`).join(', ')) : `<p class="note" style="color:var(--warn)">${esc(t('r_norad'))}</p>`;
  }
  h += `<h3>${esc(t('h_windows'))}</h3>`;
  const ws = B.windows.filter(w => w.room === r.id);
  if (ws.length) {
    h += `<table class="t hl-tbl"><thead><tr><th style="text-align:left">${esc(t('w_side'))}</th><th>${esc(t('w_w'))}</th><th>${esc(t('w_h'))}</th><th></th></tr></thead><tbody>`;
    for (const w of ws) h += `<tr><td><select data-k="w.side" data-wid="${esc(w.id)}">${SIDES_ALL.map(sd => `<option value="${sd}"${sd === w.side ? ' selected' : ''}>${esc(t('side_' + sd))}</option>`).join('')}</select></td><td><input data-k="w.w" data-wid="${esc(w.id)}" inputmode="decimal" value="${fnum(w.w)}" style="width:64px"></td><td><input data-k="w.h" data-wid="${esc(w.id)}" inputmode="decimal" value="${fnum(w.h)}" style="width:64px"></td><td><button class="btn" data-act="delwin" data-wid="${esc(w.id)}" aria-label="−">−</button></td></tr>`;
    h += '</tbody></table>';
  } else h += `<p class="note">${esc(t('w_none'))}</p>`;
  h += `<div class="btnrow" style="margin-top:6px"><button class="btn" data-act="wintool">+ ${esc(t('t_window'))}</button>${(r.use === 'hall' || r.role === 'hall') && !(B.stairs || []).some(q => q.floor === r.floor && q.x0 >= r.x0 - 1 && q.x1 <= r.x1 + 1 && q.y0 >= r.y0 - 1 && q.y1 <= r.y1 + 1) && floors().findIndex(f => f.id === r.floor) < floors().length - 1 ? `<button class="btn" data-act="addstair">+ ${esc(t('st_title'))}</button>` : ''}</div>`;
  h += `<h3>${esc(t('h_geom'))}</h3>` + fSel(t('h_floor'), 'r.floor', r.floor, floors().map(q => [q.id, q.name]));
  h += fIn('X1', 'r.x0', r.x0, 'mm') + fIn('Y1', 'r.y0', r.y0, 'mm') + fIn('X2', 'r.x1', r.x1, 'mm') + fIn('Y2', 'r.y1', r.y1, 'mm');
  h += `<div class="btnrow"><button class="btn danger" data-act="delete">${esc(t('delete'))}</button><button class="btn" data-act="deselect">${esc(t('to_project'))}</button></div>`;
  return h;
}
function paneStair(s) {
  if (!s) return paneProject();
  const g = stairGeom(P.building, s), c = g.chk, L = STAIR_LIM;
  let h = `<h2>${esc(t('st_title'))}</h2><p class="note">${esc(t('st_note'))}</p>`;
  h += fSel(t('st_type'), 'st.type', g.type, [['U', t('st_U')], ['I', t('st_I')]]) + fSel(t('st_open'), 'st.open', s.open || 'S', SIDES_ALL.map(sd => [sd, t('side_' + sd)]));
  if (g.type === 'U') h += fSel(t('st_first'), 'st.first', s.first || 'L', [['L', t('st_L')], ['R', t('st_R')]]);
  h += fIn(t('st_n'), 'st.n', g.n, '') + fIn(t('st_going'), 'st.going', g.a, 'mm') + fIn(t('st_w'), 'st.w', g.w, 'mm');
  h += `<h3>${esc(t('st_check'))}</h3>`;
  h += ro(t('st_rise'), `${fmt(g.rise, 1)} mm (${L.s[0]}–${L.s[1]})`, c.s ? '' : 'w') + ro(t('st_a'), `${fmt(g.a)} mm (${L.a[0]}–${L.a[1]})`, c.a ? '' : 'w');
  h += ro(t('st_sm'), `${fmt(g.sm, 0)} mm (${L.sm[0]}–${L.sm[1]})`, c.sm ? '' : 'w') + ro(t('st_w'), `${fmt(g.w)} mm (≥ ${L.w})`, c.w ? '' : 'w');
  if (g.type === 'U') h += ro(t('st_land'), `${fmt(g.D)} mm (≥ ${fmt(g.w)})`, c.land ? '' : 'w');
  h += ro(t('st_fit'), c.fit ? t('ok') : t('st_nofit'), c.fit ? '' : 'w') + ro(t('st_void'), `${fmt((g.voidR[2] - g.voidR[0]) / 1000, 2)} × ${fmt((g.voidR[3] - g.voidR[1]) / 1000, 2)} m`);
  h += `<p class="note">${esc(t('st_din'))}</p>`;
  h += `<h3>${esc(t('h_geom'))}</h3>` + fIn('X1', 'st.x0', s.x0, 'mm') + fIn('Y1', 'st.y0', s.y0, 'mm') + fIn('X2', 'st.x1', s.x1, 'mm') + fIn('Y2', 'st.y1', s.y1, 'mm');
  h += `<div class="btnrow"><button class="btn danger" data-act="delete">${esc(t('delete'))}</button><button class="btn" data-act="deselect">${esc(t('to_project'))}</button></div>`;
  return h;
}
const hhmm = sec => { const d = Math.floor(sec / 86400), m = Math.floor((sec % 86400) / 60); return `${t('sim_day')} ${d + 1} · ${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
function paneSim() {
  let h = `<p class="note">${esc(t('sim_intro'))}</p>`;
  h += fSel(t('sim_scen'), 'sim.scenario', simOpt.scenario, [['winter', t('scen_winter')], ['design', t('scen_design')], ['warmup', t('scen_warmup')]]);
  h += fSel(t('sim_days'), 'sim.days', simOpt.days, [[1, '1'], [2, '2'], [7, '7']]);
  if (!P.building.rooms.length) return h + `<p class="note">${esc(t('sim_norooms'))}</p>`;
  if (!simOn) return h + `<div class="btnrow"><button class="btn pri" data-act="simon">${esc(t('sim_start'))}</button></div>`;
  if (!SIM) return h + `<p class="note">…</p>`;
  const F = simFrame();
  h += `<div class="ro hl"><span>${esc(hhmm(simT))}</span><b>${esc(t('sim_out'))} ${fmt(F.tO, 1)} °C</b></div>`;
  h += ro(t('sim_gen'), F.Ts != null ? `${fmt(F.Q / 1000, 2)} kW` : t('sim_off'));
  if (F.Ts != null) h += ro(`${t('p_tv')} / ${t('p_tr')}`, `${fmt(F.Ts, 1)} / ${F.Tr != null ? fmt(F.Tr, 1) : '–'} °C`);
  h += ro(t('sim_energy', simOpt.days), `${fmt(SIM.kWh, 1)} kWh`);
  h += `<div style="position:relative;height:210px;margin:10px 0"><canvas id="simChart" style="position:absolute;inset:0;width:100%;height:100%"></canvas></div>`;
  h += `<div class="scroll"><table class="t"><thead><tr><th>${esc(t('room'))}</th><th>°C</th><th>${esc(t('sim_sp'))}</th><th>${esc(t('sim_valve'))}</th><th>${esc(t('sim_heat'))} W</th><th>${esc(t('sim_sun'))} W</th></tr></thead><tbody>`;
  SIM.rooms.forEach((id, i) => {
    const r = P.building.rooms.find(q => q.id === id); if (!r) return;
    h += `<tr data-pick="r:${esc(id)}"><td><span style="display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:6px;background:${CHART_COL[i % CHART_COL.length]}"></span>${esc(r.name)}</td><td style="background:${tempColor(F.Ta[i], 14, 26, 0.35)}">${fmt(F.Ta[i], 1)}</td><td>${fmt(F.sp[i])}</td><td>${fmt(F.valve[i] * 100)} %</td><td>${fmt(F.qRoom[i])}</td><td>${fmt(F.qSol[i])}</td></tr>`;
  });
  h += `</tbody></table></div><p class="note">${esc(t('sim_note'))}</p>`;
  return h;
}
const CHART_COL = ['#d42a3c', '#1f63d6', '#2f9e44', '#e8590c', '#7048e8', '#0c8599', '#c2255c', '#5c940d', '#e67700', '#1971c2', '#862e9c', '#495057'];
function drawSimChart() {
  const c = $('#simChart'); if (!c || !SIM) return;
  const r = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
  const g = c.getContext('2d'); g.scale(dpr, dpr);
  const w = r.width, h = r.height, L = 30, Rr = 34, T = 8, Bm = 22, fr = SIM.frames, n = fr.length;
  let lo = Infinity, hi = -Infinity, oLo = Infinity, oHi = -Infinity;
  for (const f of fr) { for (const v of f.Ta) { lo = Math.min(lo, v); hi = Math.max(hi, v); } oLo = Math.min(oLo, f.tO); oHi = Math.max(oHi, f.tO); }
  lo = Math.floor(lo - 0.5); hi = Math.ceil(hi + 0.5); if (hi - lo < 4) { lo -= 1; hi += 1; }
  oLo = Math.floor(oLo - 1); oHi = Math.ceil(oHi + 1); if (oHi - oLo < 4) { oLo -= 2; oHi += 2; }
  const X = k => L + (w - L - Rr) * k / Math.max(1, n - 1), Y = v => T + (h - T - Bm) * (1 - (v - lo) / Math.max(1, hi - lo));
  const YO = v => T + (h - T - Bm) * (1 - (v - oLo) / Math.max(1, oHi - oLo));
  g.font = `11px ${FONT}`; g.fillStyle = COL.sub; g.strokeStyle = COL['cv-grid2']; g.lineWidth = 1; g.textAlign = 'right'; g.textBaseline = 'middle';
  const step = hi - lo > 12 ? 4 : hi - lo > 6 ? 2 : 1;
  for (let v = lo; v <= hi; v += step) { g.beginPath(); g.moveTo(L, Y(v) + 0.5); g.lineTo(w - Rr, Y(v) + 0.5); g.stroke(); g.fillText(String(v), L - 4, Y(v)); }
  g.textAlign = 'left'; const ost = oHi - oLo > 12 ? 4 : 2;
  for (let v = Math.ceil(oLo / ost) * ost; v <= oHi; v += ost) g.fillText(String(v), w - Rr + 4, YO(v));
  g.fillText(t('sim_out'), w - Rr + 2, T + 2);
  g.textAlign = 'center'; g.textBaseline = 'top';
  const hours = SIM.days * 24, hs = hours <= 24 ? 6 : hours <= 48 ? 12 : 24;
  for (let hr = 0; hr <= hours; hr += hs) g.fillText(`${hr % 24}h`, X(hr * 12), h - Bm + 5);
  g.setLineDash([4, 3]); g.strokeStyle = COL.sub; g.beginPath(); fr.forEach((f, k) => (k ? g.lineTo(X(k), YO(f.tO)) : g.moveTo(X(k), YO(f.tO)))); g.stroke(); g.setLineDash([]);
  SIM.rooms.forEach((id, i) => { g.strokeStyle = CHART_COL[i % CHART_COL.length]; g.lineWidth = 1.6; g.beginPath(); fr.forEach((f, k) => (k ? g.lineTo(X(k), Y(f.Ta[i])) : g.moveTo(X(k), Y(f.Ta[i])))); g.stroke(); });
  const k = clamp(Math.round(simT / 300), 0, n - 1);
  g.strokeStyle = COL.ink; g.lineWidth = 1.5; g.beginPath(); g.moveTo(X(k) + 0.5, T); g.lineTo(X(k) + 0.5, h - Bm); g.stroke();
}
// ---- construction drawings (SVG): wall layers side by side, slabs stacked; foundation detail
function svgPatterns() {
  let d = '<defs>';
  for (const [m, [c, h]] of Object.entries(MATSTYLE)) {
    d += `<pattern id="p_${m}" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="${c}"/>`;
    const k = 'stroke="#5a4a3a" stroke-opacity=".55" stroke-width="0.8" fill="none"';
    if (h === 'diag' || h === 'cross') d += `<path d="M-2 12L12 -2M-7 7L7 -7M3 17L17 3" ${k}/>`;
    if (h === 'cross') d += `<path d="M-2 -2L12 12" ${k}/>`;
    if (h === 'dots') d += '<circle cx="2.5" cy="3" r=".8" fill="#5a4a3a" fill-opacity=".6"/><circle cx="7.5" cy="8" r=".8" fill="#5a4a3a" fill-opacity=".6"/>';
    if (h === 'zig') d += `<path d="M0 5L2.5 1.5L5 8.5L7.5 1.5L10 5" ${k}/>`;
    if (h === 'grain') d += `<path d="M0 3Q5 0 10 3M0 8Q5 5 10 8" ${k}/>`;
    d += '</pattern>';
  }
  return d + '</defs>';
}
const matLabel = m => (MATERIALS[m] ? MATERIALS[m].name[LI[lang]] : m);
function consSVG(kind, layers) {
  const tot = layers.reduce((s, l) => s + l[1], 0) || 1, vertical = kind === 'ext_wall' || kind === 'int_wall';
  const W0 = 560, H0 = vertical ? 300 : 250, ink = '#222', sub = '#666';
  let g = `<svg viewBox="0 0 ${W0} ${H0}" style="width:100%;height:auto;background:#fff;border:1px solid #ddd;border-radius:8px" xmlns="http://www.w3.org/2000/svg" font-family="IBM Plex Sans, sans-serif">${svgPatterns()}`;
  if (vertical) {
    const x0 = 70, span = W0 - 140, k = span / tot, y0 = 46, y1 = 230; let x = x0;
    g += `<text x="${x0 - 10}" y="${y0 + 12}" text-anchor="end" font-size="12" fill="${sub}">${esc(t('inside'))}</text><text x="${x0 + span + 10}" y="${y0 + 12}" font-size="12" fill="${sub}">${esc(t('outside'))}</text>`;
    layers.forEach(([m, d], i) => {
      const w = Math.max(2, d * k);
      g += `<rect x="${x.toFixed(1)}" y="${y0}" width="${w.toFixed(1)}" height="${y1 - y0}" fill="url(#p_${m})" stroke="${ink}" stroke-width="1"/>`;
      const cx = x + w / 2, ty = y1 + 16 + (i % 2) * 30;
      g += `<path d="M${cx.toFixed(1)} ${y1}V${ty - 10}" stroke="${sub}" stroke-width=".7"/><text x="${cx.toFixed(1)}" y="${ty}" text-anchor="middle" font-size="11" fill="${ink}">${esc(matLabel(m))}</text><text x="${cx.toFixed(1)}" y="${ty + 13}" text-anchor="middle" font-size="11" fill="${sub}">${fmt(d)} mm</text>`;
      x += w;
    });
    g += `<path d="M${x0} 26H${x0 + span}M${x0} 20V32M${x0 + span} 20V32" stroke="${ink}" stroke-width="1"/><text x="${x0 + span / 2}" y="20" text-anchor="middle" font-size="12" font-weight="600" fill="${ink}">${fmt(tot)} mm</text>`;
  } else {
    const y0 = 34, span = H0 - 64, k = span / tot, x0 = 40, x1 = 300; let y = y0;
    const order = kind === 'floor_ground' ? layers : kind === 'ceiling' ? layers : layers.slice().reverse();
    g += `<text x="${x0}" y="${y0 - 10}" font-size="12" fill="${sub}">${esc(kind === 'roof' ? t('outside') : kind === 'floor_ground' ? t('inside') : t('above'))}</text>`;
    order.forEach(([m, d]) => {
      const h = Math.max(2, d * k);
      g += `<rect x="${x0}" y="${y.toFixed(1)}" width="${x1 - x0}" height="${h.toFixed(1)}" fill="url(#p_${m})" stroke="${ink}" stroke-width="1"/>`;
      g += `<path d="M${x1} ${(y + h / 2).toFixed(1)}H${x1 + 18}" stroke="${sub}" stroke-width=".7"/><text x="${x1 + 22}" y="${(y + h / 2 + 4).toFixed(1)}" font-size="11.5" fill="${ink}">${esc(matLabel(m))} · ${fmt(d)} mm</text>`;
      y += h;
    });
    g += `<text x="${x0}" y="${(y + 16).toFixed(1)}" font-size="12" fill="${sub}">${esc(kind === 'roof' ? t('inside') : kind === 'floor_ground' ? t('ground') : t('below'))} · ${fmt(tot)} mm</text>`;
  }
  return g + '</svg>';
}
function foundationSVG() {
  const B = P.building, ext = B.cons.ext_wall.layers, T = consThickness(B.cons.ext_wall), slab = B.cons.floor_ground.layers, frost = B.found.frost;
  const sc = 0.3, W0 = 660, H0 = Math.round(380 + (frost + 250) * 0.3), ox = 20 + (T + 300) * sc, oz = 350; // origin: inner wall face at FFB +-0.00
  const X = x => (ox + x * sc).toFixed(1), Z = z => (oz - z * sc).toFixed(1), ink = '#222', sub = '#666';
  let g = `<svg viewBox="0 0 ${W0} ${H0}" style="width:100%;height:auto;background:#fff;border:1px solid #ddd;border-radius:8px" xmlns="http://www.w3.org/2000/svg" font-family="IBM Plex Sans, sans-serif">${svgPatterns()}`;
  g += `<pattern id="soil" width="14" height="14" patternUnits="userSpaceOnUse"><rect width="14" height="14" fill="#efe6d6"/><path d="M0 14L14 0M7 14L14 7M0 7L7 0" stroke="#a8916f" stroke-width=".8"/></pattern>`;
  const xIn = 650, zBot = -frost - 250;
  g += `<rect x="${X(-T - 300)}" y="${Z(-150)}" width="${((T + 300) * sc).toFixed(1)}" height="${((frost + 100) * sc).toFixed(1)}" fill="url(#soil)"/>`;
  g += `<rect x="${X(-T - 300)}" y="${Z(-frost)}" width="${((T + 300 + xIn) * sc).toFixed(1)}" height="${(250 * sc).toFixed(1)}" fill="url(#soil)"/>`;
  // slab layers inside (top down), concrete continues under the wall
  let z = 0;
  for (const [m, d] of slab) {
    const under = m === 'concrete';
    g += `<rect x="${X(under ? -T : 0)}" y="${Z(z)}" width="${((under ? T + xIn : xIn) * sc).toFixed(1)}" height="${(d * sc).toFixed(1)}" fill="url(#p_${m})" stroke="${ink}" stroke-width=".8"/>`;
    g += `<path d="M${X(xIn)} ${Z(z - d / 2)}H${X(xIn + 40)}" stroke="${sub}" stroke-width=".7"/><text x="${X(xIn + 48)}" y="${(+Z(z - d / 2) + 5).toFixed(1)}" font-size="15" fill="${ink}">${esc(matLabel(m))} ${fmt(d)}</text>`;
    if (under) {
      for (let x = -T + 60; x < xIn; x += 150) { g += `<circle cx="${X(x)}" cy="${Z(z - 40)}" r="1.6" fill="#b3261e"/><circle cx="${X(x)}" cy="${Z(z - d + 40)}" r="1.6" fill="#b3261e"/>`; }
      g += `<path d="M${X(-T + 40)} ${Z(z - 45)}H${X(xIn)}M${X(-T + 40)} ${Z(z - d + 45)}H${X(xIn)}" stroke="#b3261e" stroke-width="1.2"/>`;
    }
    z -= d;
  }
  const zc = -(slab.reduce((s, l) => s + (l[0] === 'concrete' ? 0 : 0), 0)), slabT = consThickness(B.cons.floor_ground);
  const concBot = (() => { let zz = 0; for (const [m, d] of slab) { zz -= d; if (m === 'concrete') return zz; } return -slabT; })();
  // strip foundation (frost apron) under the exterior wall with reinforcement
  g += `<rect x="${X(-T)}" y="${Z(concBot)}" width="${(T * sc).toFixed(1)}" height="${((frost + concBot) * sc).toFixed(1)}" fill="url(#p_concrete)" stroke="${ink}" stroke-width=".8"/>`;
  const sx0 = -T + 50, sx1 = -50, sz0 = concBot - 50, sz1 = -frost + 50;
  g += `<rect x="${X(sx0)}" y="${Z(sz0)}" width="${((sx1 - sx0) * sc).toFixed(1)}" height="${((sz0 - sz1) * sc).toFixed(1)}" fill="none" stroke="#b3261e" stroke-width="1.2"/>`;
  for (const [x, zz] of [[sx0 + 8, sz0 - 8], [sx1 - 8, sz0 - 8], [sx0 + 8, sz1 + 8], [sx1 - 8, sz1 + 8]]) g += `<circle cx="${X(x)}" cy="${Z(zz)}" r="2.6" fill="#b3261e"/>`;
  // wall above the slab: layers from inside (x=0) to outside
  let x = 0;
  for (const [m, d] of ext) { g += `<rect x="${X(x - d)}" y="${Z(1100)}" width="${(d * sc).toFixed(1)}" height="${(1100 * sc).toFixed(1)}" fill="url(#p_${m})" stroke="${ink}" stroke-width=".8"/>`; x -= d; }
  // perimeter insulation outside the apron
  g += `<rect x="${X(-T - 100)}" y="${Z(-30)}" width="${(100 * sc).toFixed(1)}" height="${((frost - 30) * sc).toFixed(1)}" fill="url(#p_xps)" stroke="${ink}" stroke-width=".8"/>`;
  // ground line and levels
  g += `<path d="M${X(-T - 300)} ${Z(-150)}H${X(-T - 100)}" stroke="#5b8a3a" stroke-width="2"/>`;
  const lv = (zz, label) => `<path d="M${X(-T - 300)} ${Z(zz)}H${X(-T - 200)}" stroke="${sub}"/><text x="${X(-T - 290)}" y="${(+Z(zz) - 5).toFixed(1)}" font-size="14" fill="${sub}">${label}</text>`;
  g += lv(0, `±0,00 ${t('ffb')}`) + lv(-150, `-0,15 ${t('terrain')}`) + lv(-frost, `${fmt(-frost / 1000, 2)} ${t('frost')}`);
  g += `<text x="${X(-T / 2)}" y="${(+Z(-frost) + 22).toFixed(1)}" text-anchor="middle" font-size="14" fill="#b3261e">4 Ø12, Bü Ø8/25</text>`;
  g += `<text x="${X(40)}" y="${(+Z(concBot) + 22).toFixed(1)}" font-size="14" fill="#b3261e">${esc(B.found.mesh)} ${t('top_bottom')}</text>`;
  let xl = 0; ext.forEach(([m, d], i) => { const cx = xl - d / 2; xl -= d; g += `<text x="${X(cx)}" y="${(+Z(1100) - 8 - (i % 2) * 18).toFixed(1)}" text-anchor="middle" font-size="13" fill="${ink}">${fmt(d)}</text>`; });
  g += `<text x="${X(40)}" y="${(+Z(900)).toFixed(1)}" font-size="14" fill="${sub}">${esc(t('cons_ext_wall'))} ${fmt(T)} mm</text>`;
  void zc; void zBot;
  return g + '</svg>';
}
function paneWall(w) {
  const B = P.building, kind = w.kind === 'ext' ? 'ext_wall' : 'int_wall', cons = B.cons[kind], u = consU(kind, cons), f = B.floors.find(q => q.id === w.floor);
  let h = `<h2>${esc(t('cons_' + kind))}</h2><p class="note">${esc(f ? f.name : '')} · ${esc(t('wall_auto'))}</p>`;
  h += consSVG(kind, cons.layers);
  h += ro(t('wall_thick'), `${fmt(consThickness(cons))} mm`) + ro('R_T', `${fmt(u.R, 2)} m²K/W`) + ro(t('uvalue'), `${fmt(u.U, 3)} W/(m²K)`, 'hl');
  if (QTY && QTY.walls[kind] != null) h += ro(t('wall_area_all'), `${fmt(QTY.walls[kind], 1)} m²`);
  h += `<table class="t" style="margin-top:8px"><thead><tr><th style="text-align:left">${esc(t('cons_mat'))}</th><th>d mm</th><th>λ</th><th>R</th></tr></thead><tbody>`;
  for (const [m, d] of cons.layers) h += `<tr><td style="text-align:left">${esc(matLabel(m))}</td><td>${fmt(d)}</td><td>${fmt(MATERIALS[m].l, 3)}</td><td>${fmt(d / 1000 / MATERIALS[m].l, 3)}</td></tr>`;
  h += `</tbody></table><div class="btnrow"><button class="btn pri" data-act="editcons" data-cons="${kind}">${esc(t('cons_edit'))}</button><button class="btn" data-act="deselect">${esc(t('to_project'))}</button></div>`;
  return h;
}
function paneOpening(el) {
  const B = P.building, isDoor = B.doors.includes(el), r = B.rooms.find(q => q.id === el.room);
  const o = r && BG ? openingsOf(B, BG, r).find(q => q.el === el) : null;
  let h = `<h2>${esc(isDoor ? (el.kind === 'front' ? t('door_front') : t('door')) : t('window'))}</h2><p class="note">${esc(r ? r.name : '')}${o && o.to ? ' ↔ ' + esc(o.to.name) : ''} · ${esc(t('side_' + el.side))}</p>`;
  h += fIn(t('w_w'), 'op.w', el.w, 'mm') + fIn(t('w_h'), 'op.h', el.h, 'mm') + fIn(t('op_pos'), 'op.pos', o ? Math.round(o.c - (el.side === 'S' || el.side === 'N' ? r.x0 : r.y0)) : (el.pos || 0), 'mm');
  if (isDoor) h += fSel(t('op_kind'), 'op.kind', el.kind, [['door', t('door')], ['front', t('door_front')]]);
  else h += ro(t('op_sill'), `${fmt(el.h > 1900 ? 0 : 900)} mm`) + ro(t('uvalue'), `${fmt(B.cons.window.u, 2)} W/(m²K) · g ${fmt(B.cons.window.g, 2)}`);
  if (isDoor && el.kind === 'front') h += ro(t('uvalue'), `${fmt((B.cons.door || { u: 1.3 }).u, 2)} W/(m²K)`);
  h += ro(t('op_area'), `${fmt(el.w * el.h / 1e6, 2)} m²`);
  h += `<div class="btnrow"><button class="btn danger" data-act="delete">${esc(t('delete'))}</button><button class="btn" data-act="deselect">${esc(t('to_project'))}</button></div>`;
  return h;
}
function paneIssue(q) {
  const i = P.issues.indexOf(q) + 1;
  let h = `<h2>${esc(t('issue'))} ${i}</h2><p class="note">${esc(new Date(q.created).toLocaleString(LOC[lang]))}</p>`;
  h += fTxt(t('is_title'), 'is.title', q.title);
  h += `<label class="f" style="grid-template-columns:1fr"><span>${esc(t('is_desc'))}</span><textarea data-k="is.desc" rows="5" maxlength="2000" style="width:100%;border:1px solid var(--line);border-radius:7px;background:var(--panel2);padding:8px;font-size:15px">${esc(q.desc)}</textarea></label>`;
  h += fSel(t('is_status'), 'is.status', q.status, [['open', t('is_open')], ['closed', t('is_closed')]]);
  h += fTxt(t('is_author'), 'is.author', q.author);
  h += `<div class="btnrow"><button class="btn danger" data-act="delete">${esc(t('delete'))}</button><button class="btn" data-act="deselect">${esc(t('to_project'))}</button></div>`;
  return h;
}
function paneIssues() {
  let h = `<p class="note">${esc(t('iss_hint'))}</p><div class="btnrow" style="margin-bottom:8px"><button class="btn" data-act="issuetool">+ ${esc(t('issue'))}</button><button class="btn" data-act="bcf"${P.issues.length ? '' : ' disabled'}>${esc(t('m_bcf'))}</button></div>`;
  if (!P.issues.length) return h + `<p class="note">${esc(t('iss_none'))}</p>`;
  h += `<table class="t"><thead><tr><th>#</th><th style="text-align:left">${esc(t('is_title'))}</th><th>${esc(t('is_status'))}</th></tr></thead><tbody>`;
  P.issues.forEach((q, i) => { h += `<tr data-pick="i:${esc(q.id)}"><td>${i + 1}</td><td style="text-align:left;white-space:normal">${esc(q.title)}</td><td class="${q.status === 'open' ? 'w' : ''}">${esc(t(q.status === 'open' ? 'is_open' : 'is_closed'))}</td></tr>`; });
  return h + '</tbody></table>';
}
function paneInfo() {
  const i = P.info;
  let h = `<h3>${esc(t('h_info'))}</h3>`;
  h += fTxt(t('pi_number'), 'pi.number', i.number) + fTxt(t('pi_client'), 'pi.client', i.client) + fTxt(t('pi_address'), 'pi.address', i.address);
  h += fTxt(t('pi_planner'), 'pi.planner', i.planner) + fTxt(t('pi_author'), 'pi.author', i.author);
  h += `<label class="f"><span>${esc(t('pi_date'))}</span><input type="date" data-k="pi.date" value="${esc(i.date)}" style="width:100%;height:34px;border:1px solid var(--line);border-radius:7px;background:var(--panel2);padding:0 8px"></label>`;
  h += fIn(t('pi_te'), 'pi.theta_e', i.theta_e, '°C') + `<p class="note">${esc(t('pi_te_note'))}</p>`;
  return h;
}
function paneNode(n) {
  const ok = RES.ok;
  let h = `<h2>${esc(n.name || n.id)}</h2><p class="note">${esc(kindLabel(n.kind))} · ${esc(n.id)}</p>`;
  h += fSel(t('n_kind'), 'n.kind', n.kind, [['junction', t('k_junction')], ['terminal', t('k_terminal')], ['source', t('k_source')]]);
  if (n.kind !== 'junction') h += fTxt(t('n_name'), 'n.name', n.name);
  if (n.kind === 'terminal') {
    h += fIn(t('n_q'), 'n.demand_w', n.demand_w, 'W');
    h += `<div class="btnrow" style="margin:2px 0 8px"><button class="btn" data-act="heatload">${esc(t('hl_btn'))}</button></div>`;
    h += fIn(t('n_dp'), 'n.dp_fixed_pa', n.dp_fixed_pa, 'Pa') + `<p class="note">${esc(t('n_dp_note'))}</p>`;
    const tr = ok && RES.terms[n.id];
    if (tr) {
      const len = tr.path.reduce((s, sid) => s + RES.segs[sid].L, 0);
      h += `<h3>${esc(t('h_results'))}</h3>`;
      h += ro(t('r_flow'), `${fmt(tr.lh, 1)} l/h`) + ro(t('r_pathlen'), `${fmt(len, 1)} m`) + ro(t('r_pipesdp'), `${fmt(tr.pipesPa)} Pa`) + ro(t('r_pathdp'), `${fmt(tr.pathPa)} Pa`);
      h += ro(t('r_throttle'), RES.index === n.id ? t('idx_long') : `${fmt(tr.excess)} Pa`, 'hl');
      h += `<p class="note">${esc(t('throttle_note'))}</p>`;
    }
  } else if (n.kind === 'source') {
    h += fIn(t('n_srcdp'), 'n.source_dp_pa', n.source_dp_pa, 'Pa') + `<p class="note">${esc(t('n_srcdp_note'))}</p>`;
    if (ok && RES.index) {
      h += `<h3>${esc(t('h_results'))}</h3>`;
      h += ro(t('k_load'), `${fmt(RES.qTotal / 1000, 2)} kW`) + ro(t('k_flow'), `${fmt(RES.volLH, 0)} l/h (${fmt(RES.volLH / 1000, 2)} m³/h)`);
      h += ro(t('r_index'), P.nodes[RES.index].name || RES.index) + ro(t('k_pump'), `${fmt(RES.pumpPa)} Pa`, 'hl') + ro(t('k_head'), `${fmt(RES.headM, 2)} m`);
      h += `<p class="note">${esc(t('pump_note'))}</p>`;
    }
  } else h += ro(t('n_fitting'), fittingLabel(n));
  h += `<h3>${esc(t('h_geom'))}</h3>` + fIn('X', 'n.x', n.x, 'mm') + fIn('Y', 'n.y', n.y, 'mm') + fIn(t('n_z'), 'n.z', n.z, 'mm');
  h += `<div class="btnrow"><button class="btn danger" data-act="delete">${esc(t('delete'))}</button><button class="btn" data-act="deselect">${esc(t('to_project'))}</button></div>`;
  return h;
}
function paneSeg(s) {
  const r = RES.ok ? RES.segs[s.id] : null;
  const A = P.nodes[s.a], B = P.nodes[s.b];
  let h = `<h2>${esc(t('seg'))} ${esc(s.id)}</h2><p class="note">${esc(A.name || A.id)} — ${esc(B.name || B.id)}</p>`;
  h += fSel(t('s_mat'), 's.material', s.material, matOptions());
  const sizes = catalogSizes(s.material).map(z => [z.label, `${z.label}  (dᵢ ${fmt(z.d_inner, 1)})`]);
  h += fSel(t('s_size'), 's.size', s.size || '', [['', t('auto') + (r && r.auto ? ` → ${r.size}` : '')], ...sizes]);
  h += fIn(t('s_zx'), 's.zeta_extra', s.zeta_extra, 'ζ');
  h += ro(t('s_len'), `${fmt(segLenMM(P, s) / 1000, 2)} m`) + ro(t('s_heights'), `${fmt(A.z / 1000, 2)} → ${fmt(B.z / 1000, 2)} m`);
  if (r) {
    h += `<h3>${esc(t('h_results'))}</h3>`;
    h += ro(t('r_flow'), `${fmt(r.lh, 1)} l/h`) + ro(t('r_v'), `${fmt(r.v, 2)} m/s`) + ro(t('r_r'), `${fmt(r.r, 1)} Pa/m`);
    const ins = P.criteria.insulation === 'none' ? 0 : insulationGEG(r.d_inner);
    h += ro(t('r_ins'), ins ? `${fmt(ins)} mm · Ø ${fmt(r.d_outer + 2 * ins, 0)} mm` : '–');
    h += ro(t('r_zeta'), fmt(r.zeta, 2)) + ro(t('r_dpf'), `${fmt(r.dpf)} Pa`) + ro(t('r_dpl'), `${fmt(r.dpl)} Pa`) + ro(t('r_dp'), `${fmt(r.dp)} Pa`, 'hl') + ro('Re', fmt(r.re, 0));
    if (r.warn.length) h += `<ul class="wlist">${r.warn.map(w => `<li>${esc(issueText({ k: w[0], a: [s.id, ...w.slice(1)] }))}</li>`).join('')}</ul>`;
  } else h += `<p class="note">${esc(t('s_nores'))}</p>`;
  h += `<div class="btnrow"><button class="btn danger" data-act="delete">${esc(t('delete'))}</button><button class="btn" data-act="deselect">${esc(t('to_project'))}</button></div>`;
  return h;
}
function paneResults() {
  const hp = paneHeat();
  if (!RES.ok) return hp + `<p class="note">${esc(t('no_results'))}</p>`;
  let h = hp + `<h3>${esc(t('r_pipes'))}</h3><div class="scroll"><table class="t"><thead><tr><th>${esc(t('c_seg'))}</th><th>${esc(t('c_dim'))}</th><th>L m</th><th>l/h</th><th>v m/s</th><th>R Pa/m</th><th>ζ</th><th>Δp Pa</th></tr></thead><tbody>`;
  for (const sid of RES.segOrder) {
    const r = RES.segs[sid]; if (!r) continue;
    h += `<tr data-pick="s:${esc(sid)}"><td>${esc(sid)}</td><td>${esc(r.size)}</td><td>${fmt(r.L, 2)}</td><td>${fmt(r.lh, 0)}</td><td class="${r.v > P.criteria.v_max ? 'w' : ''}">${fmt(r.v, 2)}</td><td class="${r.r > P.criteria.r_max ? 'w' : ''}">${fmt(r.r, 0)}</td><td>${fmt(r.zeta, 1)}</td><td>${fmt(r.dp, 0)}</td></tr>`;
  }
  h += `</tbody></table></div><h3>${esc(t('r_terms'))}</h3><div class="scroll"><table class="t"><thead><tr><th>${esc(t('c_term'))}</th><th>W</th><th>l/h</th><th>Δp Pa</th><th>${esc(t('c_throttle'))}</th></tr></thead><tbody>`;
  for (const id of Object.keys(RES.terms)) {
    const tr = RES.terms[id], n = P.nodes[id];
    h += `<tr data-pick="n:${esc(id)}" class="${RES.index === id ? 'idx' : ''}"><td>${esc(n.name || id)}</td><td>${fmt(tr.q)}</td><td>${fmt(tr.lh, 0)}</td><td>${fmt(tr.pathPa)}</td><td>${RES.index === id ? esc(t('idx_tag')) : fmt(tr.excess)}</td></tr>`;
  }
  h += `</tbody></table></div><p class="note">${esc(t('res_note'))}</p>`;
  return h;
}
// ---------------- building services: panels ----------------
const EQ_INFO = { meter: 'eq_meter', store: 'eq_store', buffer: 'eq_buffer', mag: 'eq_mag', unit: 'eq_unit', shaft: 'eq_shaft', vshaft: 'eq_vshaft', exit: 'eq_exit', outdoor: 'eq_outdoor', entry: 'eq_entry', board: 'eq_board' };
function paneFixture(f) {
  const T = FIXTURES[f.type], r = P.building.rooms.find(q => q.id === f.room);
  let h = `<h2>${esc(fxName(f.type))}</h2><p class="note">${esc(r ? r.name : '')} · ${esc(f.id)}</p>`;
  h += fSel(t('fx_type'), 'fx.type', f.type, Object.keys(FIXTURES).map(k => [k, fxName(k)]));
  h += fSel(t('fx_rot'), 'fx.rot', f.rot, [[0, t('side_S')], [90, t('side_E')], [180, t('side_N')], [270, t('side_W')]]);
  h += fIn('X', 'fx.x', f.x, 'mm') + fIn('Y', 'fx.y', f.y, 'mm');
  h += ro(t('fx_vr'), `${fmt(T.c, 2)} / ${fmt(T.h, 2)} l/s`) + ro(t('fx_du'), `${fmt(T.du, 1)} l/s`) + ro(t('fx_dn'), `DN ${T.dn}`) + ro(t('fx_p'), `${fmt(T.p, 1)} bar`);
  h += ro(t('fx_conn'), t('fx_conn_v', T.h > 0 ? t('fx_hot') : '', T.dn));
  h += `<p class="note">${esc(t('eq_drag'))}</p><div class="btnrow"><button class="btn danger" data-act="delete">${esc(t('delete'))}</button><button class="btn" data-act="deselect">${esc(t('to_project'))}</button></div>`;
  return h;
}
function paneEquip(k) {
  const B = P.building, E = SYS && SYS.E, pos = (B.equip[k] || (E && E[k]) || { x: 0, y: 0 });
  let h = `<h2>${esc(t(EQ_INFO[k] || 'eq_gen'))}</h2>`;
  h += fIn('X', 'eq.' + k + '.x', pos.x, 'mm') + fIn('Y', 'eq.' + k + '.y', pos.y, 'mm');
  h += ro(t('eq_auto'), B.equip[k] ? '–' : '✓');
  const W2 = SYS && SYS.water, D = SYS && SYS.drain, Vn = SYS && SYS.vent, Hp = SYS && SYS.heat;
  if (k === 'meter' && W2) h += ro(t('w_vs'), `${fmt(W2.vsHouse, 2)} l/s`) + `<p class="note">${esc(t('w_conn'))}</p>`;
  if (k === 'store' && W2) h += ro(t('w_store'), `${fmt(W2.store)} l`) + (W2.circ ? ro(t('w_circ'), `${fmt(W2.circ.qLoss)} W · ${fmt(W2.circ.flow, 0)} l/h`) : '');
  if ((k === 'mag' || k === 'buffer' || k === 'outdoor') && Hp) h += ro(t('hp_mag'), `${fmt(Hp.Vn, 1)} / ${fmt(Hp.mag)} l`) + ro(t('hp_p0'), `${fmt(Hp.p0, 1)} / ${fmt(Hp.sv, 1)} bar`) + (Hp.buffer ? ro(t('hp_buffer'), `${fmt(Hp.buffer)} l`) : '');
  if ((k === 'unit' || k === 'vshaft') && Vn) h += ro(t('v_q'), `${fmt(Vn.q)} m³/h`) + ro(t('v_dp'), `${fmt(Vn.dpExt)} Pa`) + ro(t('v_duct'), `DN ${Vn.dn}`);
  if ((k === 'exit' || k === 'shaft') && D) h += ro(t('d_q'), `${fmt(D.q, 2)} l/s`) + ro(t('d_depth'), `${fmt(D.depth / 1000, 2)} m`);
  if (k === 'board' && SYS && SYS.el) h += ro(t('el_circuits'), fmt(SYS.el.circuits.length)) + ro(t('el_rcd'), fmt(SYS.el.rcd)) + ro(t('el_cabinet_s'), t('el_rows', SYS.el.rows));
  if (k === 'entry' && W2) h += ro(t('w_vs'), `${fmt(W2.vsHouse, 2)} l/s`) + `<p class="note">${esc(t('w_conn'))}</p>`;
  h += `<p class="note">${esc(t('eq_drag'))}</p><div class="btnrow">${B.equip[k] ? `<button class="btn" data-act="eqauto">${esc(t('eq_reset'))}</button>` : ''}<button class="btn" data-act="deselect">${esc(t('to_project'))}</button></div>`;
  return h;
}
// key values of the generated systems: [{key, rows: [[label, value, cls]]}]
function sysSummary() {
  const out = []; if (!SYS) return out;
  const W2 = SYS.water, D = SYS.drain, Vn = SYS.vent, Hp = SYS.heat;
  const pl = { key: 'h_plant', rows: [] };
  if (Hp) {
    pl.rows.push([t('gen_type'), t(Hp.gen === 'hp' ? 'gen_hp' : 'gen_gas')], [t('hp_load'), `${fmt(Hp.qKW, 2)} kW`], [t('hp_pump'), `${fmt(Hp.pumpQ, 2)} m³/h · ${fmt(Hp.pumpH, 2)} m`],
      [t('hp_va'), `${fmt(Hp.Va, 0)} l`], [t('hp_mag'), `${fmt(Hp.Vn, 1)} / ${fmt(Hp.mag)} l`], [t('hp_p0'), `${fmt(Hp.p0, 1)} / ${fmt(Hp.sv, 1)} bar`]);
    if (Hp.buffer) pl.rows.push([t('hp_buffer'), `${fmt(Hp.buffer)} l`]);
  }
  out.push(pl);
  const wa = { key: 'h_water', rows: [] };
  if (W2 && W2.n) {
    wa.rows.push([t('h_fixtures'), fmt(W2.n)], [t('w_sumvr'), `${fmt(W2.sumC, 2)} / ${fmt(W2.sumH, 2)} l/s`], [t('w_vs'), `${fmt(W2.vsHouse, 2)} l/s`], [t('w_vs_pwc'), `${fmt(W2.pwc.vs, 2)} / ${fmt(W2.pwh.vs, 2)} l/s`],
      [t('w_len'), `${fmt(W2.pwc.L, 1)} / ${fmt(W2.pwh.L, 1)} / ${fmt(W2.circ ? W2.circ.L : 0, 1)} m`],
      [t('w_res'), `${fmt(W2.reserve, 2)} bar` + (W2.worst ? ` · ${fxName(W2.worst.type)}` : ''), W2.reserve < 0 ? 'w' : ''], [t('w_store'), `${fmt(W2.store)} l`]);
    if (W2.circ) wa.rows.push([t('w_circ'), `${fmt(W2.circ.qLoss)} W · ${fmt(W2.circ.flow, 0)} l/h`]);
  }
  out.push(wa);
  const dr = { key: 'h_drain', rows: [] };
  if (D) {
    dr.rows.push([t('d_sumdu'), `${fmt(D.sumDU, 1)} l/s`], [t('d_q'), `${fmt(D.q, 2)} l/s`]);
    if (D.qStack) dr.rows.push([t('d_stack'), `${fmt(D.qStack, 2)} / ${fmt(4, 1)} l/s`]);
    dr.rows.push([t('d_exit'), `${fmt(D.q, 2)} l/s`], [t('d_depth'), `${fmt(D.depth / 1000, 2)} m`]);
  }
  out.push(dr);
  const cl = { key: 'h_clash', rows: [[t('cl_count'), SYS.clashes.length ? t('cl_n', SYS.clashes.length) : t('cl_none'), SYS.clashes.length ? 'w' : ''], [t('cl_rule'), `≥ 10 mm`]] };
  out.unshift(cl);
  const ve = { key: 'h_vent', rows: [] };
  if (Vn) ve.rows.push([t('v_q'), `${fmt(Vn.q)} m³/h`], [t('v_terms'), `${fmt(Vn.nZ)} / ${fmt(Vn.nA)}`], [t('v_dp'), `${fmt(Vn.dpExt)} Pa`], [t('v_duct'), `DN ${Vn.dn}`], [t('b_hr'), `${fmt(Vn.hr * 100)} %`]);
  if (Vn && Vn.calc) ve.rows.push([t('vc_power'), `${fmt(Vn.calc.P)} W · ${fmt(Vn.calc.spec, 2)} Wh/m³`], [t('vc_loud'), Object.keys(Vn.calc.rooms).length ? `${fmt(Math.max(...Object.values(Vn.calc.rooms).map(r => r.L)))} dB(A)` : '–', Vn.calc.okNoise ? '' : 'w']);
  out.push(ve);
  const el = { key: 'h_elec', rows: [] };
  if (SYS.el) {
    const E2 = SYS.el, worst = E2.circuits.reduce((a, c) => (c.du > (a ? a.du : -1) ? c : a), null);
    el.rows.push([t('el_circuits'), fmt(E2.circuits.length)], [t('el_rcd'), fmt(E2.rcd)], [t('el_cabinet_s'), t('el_rows', E2.rows)],
      [t('el_points'), `${fmt(E2.points.filter(p => p.kind === 'socket').length)} / ${fmt(E2.points.filter(p => p.kind === 'switch').length)} / ${fmt(E2.points.filter(p => p.kind === 'light' || p.kind === 'wall_light').length)}`]);
    if (worst) el.rows.push([t('el_du'), `${fmt(worst.du, 2)} % · ${worst.id}`, worst.du > 3 ? 'w' : '']);
  }
  out.push(el);
  // fire protection: building class, escape and rescue routes, smoke alarms, fire brigade
  if (FS) {
    const B = P.building, nm = id => { const r = B.rooms.find(q => q.id === id); return r ? r.name : id; }, fs = { key: 'h_fire', rows: [] };
    fs.rows.push([t('fs_gk_l'), t('fs_gk_v', FS.bc.gk, fmt(FS.bc.h / 1000, 2), FS.bc.ne, fmt(FS.bc.area, 0))]);
    for (const f of FS.floors) { const fl = B.floors.find(q => q.id === f.floor); fs.rows.push([`${t('fs_routes')} · ${fl ? fl.name : f.floor}`, f.kind === 'ground' ? t('fs_r_ground', f.n) : f.ok ? t('fs_r_upper') : t('fs_r_missing'), f.ok ? '' : 'w']); }
    for (const rt of FS.routes) if (!rt.missing) fs.rows.push([`${t('fs_rw1')} · ${nm(rt.room)}`, `${fmt(rt.len / 1000, 1)} m → ${t(rt.exit.kind === 'front' ? 'fs_exit' : 'fs_exit2')}`]);
    const f0 = floors()[0];
    for (const r of B.rooms.filter(q => q.floor !== f0.id && LIVING_USES.includes(q.use || 'other'))) {
      const ws = FS.win.filter(w => w.room === r.id).sort((a, b) => b.ok - a.ok || b.clear.w * b.clear.h - a.clear.w * a.clear.h), w = ws[0];
      fs.rows.push([`${t('fs_rwin')} · ${r.name}`, w && w.ok ? `${fmt(w.clear.w / 1000, 2)} × ${fmt(w.clear.h / 1000, 2)} m · ${t('fs_sill')} ${fmt(w.sill / 1000, 2)} m` : t('fs_nowin'), w && w.ok ? '' : 'w']);
    }
    if (FS.ladders.length) fs.rows.push([t('fs_ladder'), t('fs_ladder_v', FS.ladders.length, fmt(Math.max(...FS.ladders.map(l => l.sillAbove)) / 1000, 2)), FS.ladders.every(l => l.ok) ? '' : 'w']);
    fs.rows.push([t('fs_access'), t('fs_access_v')]);
    fs.rows.push([t('fs_rwm_l'), t('fs_rwm_v', FS.smoke.filter(q => q.req).length, FS.smoke.filter(q => !q.req).length)]);
    out.push(fs);
  }
  // site drainage: inspection chambers, levels, slopes, backflow level, grease separator, rainwater
  if (SYS.site && SYS.site.drain) {
    const D = SYS.site.drain, sh = D.shaft, R2 = SYS.site.rain, lv = v => (v >= 0 ? '+' : '−') + fmt(Math.abs(v) / 1000, 2) + ' m', sd = { key: 'h_sitedrain', rows: [] };
    const ck = k => D.checks.find(c => c.k === k);
    sd.rows.push([t('si_ks_sw'), `DN 1000 · ${t('si_lid')} ${lv(sh.lid)} · ${t('si_depth')} ${fmt(sh.depth / 1000, 2)} m`]);
    sd.rows.push([t('si_inv'), `${t('si_in')} ${lv(sh.invIn)} / ${t('si_out')} ${lv(sh.invOut)}` + (sh.drop > 0 ? ` · ${t('si_drop')} ${fmt(sh.drop / 1000, 2)} m` : '')]);
    sd.rows.push([t('si_dist'), `${ck('ss_dist').a[0].replace('.', lang === 'en' ? '.' : ',')} m (≤ 15 m)`, ck('ss_dist').ok ? '' : 'w']);
    sd.rows.push([t('si_cover'), `${fmt(ck('ss_cover').a[0])} mm (≥ 800 mm)`, ck('ss_cover').ok ? '' : 'w']);
    sd.rows.push([t('si_slopes'), `${t('si_s_in')} ${fmt(parseFloat(ck('ss_slope').a[0]), 1)} % · KG ${fmt(parseFloat(ck('ss_slope').a[1]), 1)} % · ${t('si_ak')} ${fmt(parseFloat(ck('ss_slope').a[2]), 1)} %`]);
    sd.rows.push([t('si_ak'), `DN 150 · L ${fmt(D.conn.L / 1000, 1)} m · ${t('si_conn_at')} ${lv(D.conn.z)}`]);
    sd.rows.push([t('si_rsl'), `${lv(SITEC ? SITEC.L.backflow : -350)} · ${t(SITEC && SITEC.below.length ? 'si_rsl_need' : 'si_rsl_ok')}`, SITEC && SITEC.below.length ? 'w' : '']);
    sd.rows.push([t('si_fett'), GREASE && GREASE.required ? t('si_fett_req', GREASE.size) : t('si_fett_no'), GREASE && GREASE.required ? 'w' : '']);
    if (R2 && R2.shaft) { sd.rows.push([t('si_rain_l'), `A ${fmt(R2.A, 0)} m² · Q_r ${fmt(R2.Q, 2)} l/s · ${R2.downpipes.length} × ${t('si_dp')}`]); sd.rows.push([t('si_ks_rw'), `DN 1000 · ${t('si_lid')} ${lv(R2.shaft.lid)} · ${t('si_inv')} ${lv(R2.shaft.invIn)}`]); }
    out.push(sd);
  }
  const pr = { key: 'h_products', rows: [] };
  const usedP = new Set(SYS.equip.map(e => e.product).filter(Boolean));
  if ((P.building.fixtures || []).some(f => f.type === 'wc')) usedP.add('wcframe');
  if (SYS.el && SYS.el.board) usedP.add('board');
  if (SYS.equip.some(e => e.kind === 'entry')) usedP.add('msh');
  for (const k of ['wcframe', 'kwl', 'kwl450', 'kwl600', 'rlt1000', 'rlt2000', 'rlt4000', 'rlt8000', 'hpOut', 'dhw', 'mag', 'board', 'msh']) if (usedP.has(k)) pr.rows.push([t('pr_' + (/^(kwl|rlt)/.test(k) ? 'kwl' : k)), `${PRODUCTS[k].name}${PRODUCTS[k].dims ? ' · ' + PRODUCTS[k].dims + ' mm' : ''}${PRODUCTS[k].note ? ' · ' + PRODUCTS[k].note : ''}`]);
  if (pr.rows.length) out.push(pr);
  const ovl = SYS.overlaps || [];
  cl.rows.push([t('ov_count'), ovl.length ? t('ov_n', ovl.length) : t('ov_none'), ovl.length ? 'w' : '']);
  return out;
}
// smoke detectors: rule (homes / fire alarm system) and the result per room
function detectorPane() {
  if (!FS || !FS.detRooms) return '';
  const B = P.building, fd = B.fire || { det: 'rwm', amax: 80, dh: 6.7 };
  let h = `<h3>${esc(t('fd_title'))}</h3>` + fSel(t('fd_mode'), 'fd.det', fd.det, [['rwm', t('fd_rwm')], ['bma', t('fd_bma')]]);
  if (fd.det === 'bma') h += fIn(t('fd_amax'), 'fd.amax', fd.amax, 'm²') + fIn(t('fd_dh'), 'fd.dh', fd.dh, 'm');
  h += `<div class="scroll"><table class="t"><thead><tr><th style="text-align:left">${esc(t('room'))}</th><th>A m²</th><th>n</th><th>nx×ny</th><th>dx / dy m</th></tr></thead><tbody>`;
  for (const d of FS.detRooms) {
    const r = B.rooms.find(q => q.id === d.room); if (!r) continue;
    h += `<tr data-pick="r:${esc(r.id)}"><td style="text-align:left">${esc(r.name || r.id)}${d.corridor ? ` · ${esc(t('fd_corr'))}` : ''}${d.req ? '' : ' (' + esc(t('fd_rec')) + ')'}</td><td>${fmt(d.A, 1)}</td><td class="${d.ok ? '' : 'w'}">${d.n}</td><td>${d.nx}×${d.ny}</td><td>${fmt(d.dx / 1000, 2)} / ${fmt(d.dy / 1000, 2)}</td></tr>`;
  }
  h += `</tbody></table></div><p class="note">${esc(t(fd.det === 'bma' ? 'fd_note_bma' : 'fd_note_rwm'))}</p>`;
  return h;
}
// system navigator of the electrical installation: board -> RCD -> circuit -> outlets, phases L1/L2/L3
function elNavigator() {
  if (!SYS || !SYS.el || !EPLAN) return '';
  const B = P.building, E2 = SYS.el, nm = id => { const r = B.rooms.find(q => q.id === id); return r ? r.name || r.id : ''; };
  const kinds = cc => { const c = {}; for (const p of cc.points) c[p.kind] = (c[p.kind] || 0) + 1; return Object.entries(c).map(([k, n]) => `${n}× ${t('ek_' + k)}`).join(', '); };
  const ph = EPLAN.phases;
  let h = `<h3>${esc(t('nav_title'))}</h3>`;
  h += ro(t('nav_phases'), `L1 ${fmt(ph.L1, 1)} A · L2 ${fmt(ph.L2, 1)} A · L3 ${fmt(ph.L3, 1)} A`, EPLAN.unbalance > 0.3 ? 'w' : '');
  h += `<div class="nav"><details open><summary><b>${esc(t('nav_board'))}</b> · ${esc(t('el_main'))} · ${E2.circuits.length} ${esc(t('nav_circs'))}</summary>`;
  for (const g of EPLAN.groups) {
    h += `<details open class="nv1"><summary><b>${esc(g.id)}</b> ${esc(g.kind)}</summary>`;
    for (const r of g.rows) {
      const cc = E2.circuits.find(q => q.id === r.id), rooms = [...new Set(cc.points.map(q => q.room).filter(Boolean))].map(nm).join(', ');
      h += `<details class="nv2"><summary><span class="nvid">${esc(r.id)}</span> ${esc(t('ec_' + r.type))} · <b>${esc(r.phase)}</b> · ${esc(r.mcb)} · Ib ${fmt(r.ib, 2)} A · <span class="${(r.du || 0) > 3 ? 'w' : ''}">ΔU ${fmt(r.du || 0, 2)} %</span></summary>`
        + `<div class="nvb">${esc(r.cable)}${r.A ? ` (${fmt(r.A, 1)} mm²)` : ''} · L ${fmt(r.L, 1)} m · ${fmt(r.p_va, 0)} VA<br>${esc(kinds(cc))}${rooms ? '<br>' + esc(rooms) : ''}</div></details>`;
    }
    h += '</details>';
  }
  h += `</details></div><p class="note">${esc(t('nav_note'))}</p>`;
  return h;
}
//@@ARCHUI@@
//@@EXISTUI@@
//@@HEATUI@@
//@@CHECKUI@@
//@@VENTUI@@
function paneSystems() {
  const B = P.building;
  if (!B.rooms.length || !SYS) return `<p class="note">${esc(t('no_results'))}</p>`;
  let h = '';
  for (const sec of sysSummary()) {
    h += `<h3>${esc(t(sec.key))}</h3>`;
    if (sec.key === 'h_plant') h += fSel(t('gen_type'), 'eq.gen', B.equip.gen, [['hp', t('gen_hp')], ['gas', t('gen_gas')]]);
    if (sec.key === 'h_vent') h += ventPane();
    if (sec.key === 'h_water') h += fIn(t('persons'), 'eq.persons', B.equip.persons, '');
    for (const [l, v, c] of sec.rows) if (l !== t('gen_type')) h += ro(l, v, c || '');
    if (sec.key === 'h_fire') h += detectorPane();
    if (!sec.rows.length) h += `<p class="note">${esc(t(sec.key === 'h_plant' ? 'hp_none' : sec.key === 'h_vent' ? 'v_none' : 'n_fixtures', 0))}</p>`;
    if (sec.key === 'h_water' && sec.rows.length) h += `<p class="note">${esc(t('w_conn'))}</p>`;
  }
  h += elNavigator();
  const fx = B.fixtures || [];
  h += `<h3>${esc(t('h_fixtures'))}</h3>`;
  if (fx.length) {
    h += `<div class="scroll"><table class="t"><thead><tr><th style="text-align:left">${esc(t('fx_type'))}</th><th style="text-align:left">${esc(t('room'))}</th><th>V_R l/s</th><th>DU</th></tr></thead><tbody>`;
    for (const f of fx) { const T = FIXTURES[f.type], r = B.rooms.find(q => q.id === f.room); h += `<tr data-pick="f:${esc(f.id)}"><td style="text-align:left">${esc(fxName(f.type))}</td><td style="text-align:left">${esc(r ? r.name : '')}</td><td>${fmt(T.c + T.h, 2)}</td><td>${fmt(T.du, 1)}</td></tr>`; }
    h += `</tbody></table></div>`;
  }
  h += `<p class="note">${esc(t('sys_note'))}</p>`;
  return h;
}
// lines by system and dimension, and the components of all trades
function sysBom() {
  if (!SYS) return { lines: [], comps: [] };
  const L = {};
  for (const s of SYS.segs) { const k = s.sys + '|' + s.label; (L[k] = L[k] || { sys: s.sys, label: s.label || '–', len: 0 }).len += Math.hypot(s.a[0] - s.b[0], s.a[1] - s.b[1], s.a[2] - s.b[2]) / 1000; }
  if (P.building.rooms.length) for (const s of Object.values(P.segs)) { const size = (RES.ok && RES.segs[s.id] && RES.segs[s.id].size) || s.size || '?', k = 'vl|' + size; (L[k] = L[k] || { sys: 'vl', label: size, len: 0 }).len += segLenMM(P, s) / 1000; }
  const order = ['vl', 'rl', 'pwc', 'pwh', 'pwhc', 'ww', 'rw', 'zul', 'abl', 'aul', 'fol'];
  const lines = Object.values(L).sort((a, b) => order.indexOf(a.sys) - order.indexOf(b.sys) || a.label.localeCompare(b.label, 'de', { numeric: true }));
  const c = [], add = (sys, txt, n) => { if (n > 0) c.push({ sys, txt, n }); };
  const Hp = SYS.heat, rads = Object.values(P.nodes).filter(n => n.kind === 'terminal').length, fx = P.building.fixtures || [];
  if (Hp) {
    add('hzg', t(Hp.gen === 'hp' ? 'cp_gen_hp' : 'cp_gen_gas'), 1); if (Hp.buffer) add('hzg', t('cp_buffer', Hp.buffer), 1);
    add('hzg', t('cp_pump', fmt(Hp.pumpQ, 2), fmt(Hp.pumpH, 1)), 1); add('hzg', t('cp_mag', Hp.mag, fmt(Hp.p0, 1)), 1); add('hzg', t('cp_sv'), 1);
    add('hzg', t('cp_sep'), 1); add('hzg', t('cp_ball'), 2); add('hzg', t('cp_kfe'), 2); add('hzg', t('cp_trv'), rads); add('hzg', t('cp_lock'), rads);
  }
  if (fx.length) {
    add('tw', t('cp_hst'), 1);
    if (fx.some(f => FIXTURES[f.type].h > 0)) { add('tw', t('cp_store', SYS.water.store), 1); add('tw', t('cp_circ'), 1); }
    add('tw', t('cp_angle'), fx.reduce((a, f) => a + (FIXTURES[f.type].c > 0) + (FIXTURES[f.type].h > 0), 0));
    for (const k of Object.keys(FIXTURES)) add('tw', fxName(k), fx.filter(f => f.type === k).length);
    add('aw', t('cp_trap'), fx.filter(f => f.type !== 'wc').length); add('aw', t('cp_pit'), 1); add('aw', t('cp_clean'), 2);
    if (SYS.drain && SYS.drain.qStack) add('aw', t('cp_roofvent'), 1);
  }
  if (SYS.vent) {
    add('lu', t('cp_unit', fmt(SYS.vent.q), fmt(SYS.vent.hr * 100)), 1); add('lu', t('eq_zul'), SYS.vent.nZ); add('lu', t('eq_abl'), SYS.vent.nA);
    if (SYS.vent.calc) { for (const k of ['zul', 'abl']) { const f = SYS.vent.calc.fans[k]; if (f && f.sil) add('lu', `${t('cp_sil')} DN ${SYS.vent.dn}, L = ${f.sil.L} mm`, 1); } } else add('lu', t('cp_sil'), 2); add('lu', t('cp_grille'), 2);
  }
  // real products, site drainage, fire protection, stairs
  const wcs = fx.filter(f => f.type === 'wc').length; if (wcs) add('tw', PRODUCTS.wcframe.name, wcs);
  for (const e of SYS.equip) if (e.product && PRODUCTS[e.product]) add(/^(kwl|rlt)/.test(e.product) ? 'lu' : e.product === 'dhw' ? 'tw' : 'hzg', `${PRODUCTS[e.product].name} (${PRODUCTS[e.product].dims} mm)`, 1);
  if (SYS.site && SYS.site.drain) { add('site', t('cp_ks', t('si_ks_sw')), 1); add('site', t('cp_ak'), 1); }
  if (SYS.site && SYS.site.rain && SYS.site.rain.shaft) { add('site', t('cp_ks', t('si_ks_rw')), 1); add('site', t('cp_dp'), SYS.site.rain.downpipes.length); add('site', t('cp_standrohr'), SYS.site.rain.downpipes.length); }
  if (SYS.equip.some(e => e.kind === 'entry')) add('site', PRODUCTS.msh.name, 1);
  if (FS) { add('bs', t('cp_rwm'), FS.smoke.filter(q => q.req).length); add('bs', t('cp_rwm_rec'), FS.smoke.filter(q => !q.req).length); add('bs', t('cp_fl'), 1); }
  for (const st of P.building.stairs || []) { const g = stairGeom(P.building, st); add('arch', t('cp_stair', g.n, fmt(g.rise, 1), g.a, g.w), 1); }
  // fittings as the installer orders them
  const FK = { elbow: 'ft_elbow', tee: 'ft_tee', reducer: 'ft_reducer', bend90: 'ft_bend90', tee_duct: 'ft_tee_duct', bend45: 'ft_bend45', ybranch: 'ft_ybranch', tee87: 'ft_tee87', bridge: 'ft_bridge', trap: 'ft_trap', clean: 'ft_clean', sleeve: 'ft_sleeve', capvalve: 'ft_capvalve', hblock: 'ft_hblock' };
  const fc = {}, PI = partsInfo(), pc = {}; if (PI) for (const q of PI.teile) { const k = (LAYER_OF[q.sys] || 'hzg') + '|' + q.part.bezeichnung; pc[k] = (pc[k] || 0) + q.n; }
  for (const [k, n] of Object.entries(pc)) { const i = k.indexOf('|'); add(k.slice(0, i), k.slice(i + 1), n); }
  const rc = {}; for (const q of SYS.rads || []) if (q.part) { const k = `${t('cp_rad')} Purmo ${t('ck_typ', q.part.hk_typ, q.hgt, q.len)}`; rc[k] = (rc[k] || 0) + 1; } for (const [k, n] of Object.entries(rc)) add('hzg', k, n);
  for (const f of SYS.fits) { if (!FK[f.kind] || (PI && /^(elbow|tee|reducer|bend90|tee_duct|bend45|ybranch|tee87)$/.test(f.kind))) continue; const g = LAYER_OF[f.sys] || 'hzg', k = g + '|' + f.kind; fc[k] = (fc[k] || 0) + (f.n || 1) * (f.kind === 'bridge' ? 2 : 1); }
  for (const [k, n] of Object.entries(fc).sort()) { const [g, kind] = k.split('|'); add(g, t(FK[kind]), n); }
  // supports
  const sc = {}; for (const sp of SYS.sups) sc[sp.kind] = (sc[sp.kind] || 0) + (sp.n || 1);
  const rod = SYS.sups.filter(sp => sp.kind === 'hanger').reduce((a, sp) => a + (sp.top - sp.at[2] - sp.r) / 1000, 0);
  const bed = SYS.sups.filter(sp => sp.kind === 'bed').reduce((a, sp) => a + Math.hypot(sp.a[0] - sp.b[0], sp.a[1] - sp.b[1]) / 1000 * ((2 * sp.r + 200) / 1000) ** 2, 0);
  add('fix', t('su_clip'), sc.clip || 0); add('fix', t('su_hanger', fmt(rod, 1)), sc.hanger || 0); add('fix', t('su_clamp'), sc.clamp || 0); add('fix', t('su_bracket'), sc.bracket || 0);
  if (bed > 0) add('fix', t('su_bed', fmt(bed, 2)), 1);
  add('fix', t('su_prewall'), SYS.prewalls.length); add('fix', t('su_shaft'), SYS.shafts.length);
  // electrical installation
  if (SYS.el) {
    const E2 = SYS.el, pc = k => E2.points.filter(p => p.kind === k).length;
    add('el', t('el_socket'), pc('socket')); add('el', t('el_switch'), pc('switch')); add('el', t('el_light'), pc('light') + pc('wall_light')); add('el', t('el_cooker'), pc('cooker') + pc('box'));
    add('el', t('el_boxes'), E2.points.filter(p => p.kind !== 'light').length);
    const mcb = {}; for (const cc of E2.circuits) mcb[cc.mcb] = (mcb[cc.mcb] || 0) + 1;
    for (const [k, n] of Object.entries(mcb)) add('el', t('el_mcb', k), n);
    add('el', t('el_rcd'), E2.rcd); add('el', t('el_spd'), 1); add('el', t('el_main'), 1); add('el', t('el_cabinet', E2.rows), 1);
    if (E2.earthL) { add('el', t('el_earth', fmt(E2.earthL, 1)), 1); add('el', t('el_pas'), 1); }
  }
  return { lines, comps: c };
}
function bomData() {
  const pipes = {};
  for (const s of Object.values(P.segs)) {
    const size = (RES.ok && RES.segs[s.id] && RES.segs[s.id].size) || s.size || '?';
    const k = s.material + '|' + size;
    (pipes[k] = pipes[k] || { mat: s.material, size, len: 0, n: 0 }).len += segLenMM(P, s) / 1000;
    pipes[k].n++;
  }
  const order = m => Object.keys(CATALOG).indexOf(m);
  const rows = Object.values(pipes).sort((a, b) => order(a.mat) - order(b.mat) || (catalogSizes(a.mat).findIndex(z => z.label === a.size) - catalogSizes(b.mat).findIndex(z => z.label === b.size)));
  const terms = Object.values(P.nodes).filter(n => n.kind === 'terminal');
  return { rows, terms, fit: FIT };
}
function paneBom() {
  const b = bomData();
  const insOf = r => { if (P.criteria.insulation === 'none') return '–'; const z = catalogSizes(r.mat).find(q => q.label === r.size); return z ? `${insulationGEG(z.d_inner)} mm` : '–'; };
  let h = `<h3>${esc(t('bom_pipes'))}</h3><div class="scroll"><table class="t"><thead><tr><th>${esc(t('s_mat'))}</th><th>${esc(t('c_dim'))}</th><th>${esc(t('c_ins'))}</th><th>${esc(t('c_count'))}</th><th>${esc(t('c_len'))}</th></tr></thead><tbody>`;
  let tot = 0;
  for (const r of b.rows) { tot += r.len; h += `<tr><td>${esc(matName(r.mat))}</td><td>${esc(r.size)}</td><td>${esc(insOf(r))}</td><td>${fmt(r.n)}</td><td>${fmt(r.len, 2)} m</td></tr>`; }
  h += `<tr><td><b>${esc(t('total'))}</b></td><td></td><td></td><td></td><td><b>${fmt(tot, 2)} m</b></td></tr></tbody></table></div>`;
  const own = partsInfo(); // real fittings stand in the list of the services
  if (!own) h += `<h3>${esc(t('bom_fit'))}</h3>`;
  if (!own) for (const k of ['elbow_90', 'elbow_45', 'tee', 'cross', 'reducer']) h += ro(t('f_' + k), fmt(b.fit[k]));
  h += `<h3>${esc(t('bom_dev'))}</h3>` + ro(t('k_terms'), fmt(b.terms.length)) + ro(t('k_load'), `${fmt(b.terms.reduce((s, n) => s + n.demand_w, 0) / 1000, 2)} kW`);
  if (QTY) {
    h += `<h3>${esc(t('bom_build'))}</h3>`;
    h += ro(t('cons_ext_wall'), `${fmt(QTY.walls.ext_wall || 0, 1)} m²`) + ro(t('cons_int_wall'), `${fmt(QTY.walls.int_wall || 0, 1)} m²`);
    h += ro(t('q_concrete'), `${fmt(QTY.concrete, 1)} m³`) + ro(t('q_rebar'), `${fmt(QTY.rebar, 0)} kg`);
    h += `<table class="t" style="margin-top:6px"><thead><tr><th style="text-align:left">${esc(t('cons_mat'))}</th><th>m³</th></tr></thead><tbody>`;
    for (const [m, v] of Object.entries(QTY.mat).sort((a, b) => b[1] - a[1])) h += `<tr><td style="text-align:left">${esc(matLabel(m))}</td><td>${fmt(v, 2)}</td></tr>`;
    h += `</tbody></table><p class="note">${esc(t('bom_build_note'))}</p>`;
  }
  h += stationReportHtml();
  const sb = sysBom();
  if (sb.lines.length) {
    h += `<h3>${esc(t('bom_sys'))}</h3><div class="scroll"><table class="t"><thead><tr><th style="text-align:left">${esc(t('c_sys'))}</th><th>${esc(t('c_dim'))}</th><th>${esc(t('c_len'))}</th></tr></thead><tbody>`;
    for (const l of sb.lines) h += `<tr><td style="text-align:left"><i style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${SYSCOL[l.sys]};margin-right:6px"></i>${esc(t('sy_' + l.sys))}</td><td>${esc(l.label)}</td><td>${fmt(l.len, 1)} m</td></tr>`;
    h += `</tbody></table></div>`;
  }
  if (sb.comps.length) {
    h += `<h3>${esc(t('bom_comp'))}</h3><div class="scroll"><table class="t"><thead><tr><th style="text-align:left">${esc(t('c_sys'))}</th><th style="text-align:left">${esc(t('bom_dev'))}</th><th>${esc(t('c_count'))}</th></tr></thead><tbody>`;
    for (const c of sb.comps) h += `<tr><td style="text-align:left">${esc(t('ly_' + c.sys))}</td><td style="text-align:left;white-space:normal">${esc(c.txt)}</td><td>${fmt(c.n)}</td></tr>`;
    h += `</tbody></table></div>`;
  }
  h += `<p class="note">${esc(t(own ? 'bom_note2' : 'bom_note'))}</p><div class="btnrow"><button class="btn" data-act="csv">${esc(t('m_csv'))}</button><button class="btn" data-act="gaeb">${esc(t('m_gaeb'))}</button></div>`;
  return h;
}
const findOpening = id => P.building.windows.find(w => w.id === id) || P.building.doors.find(d => d.id === id);
const selExists = s => (s.t === 'ax' ? !!(exOf() && (exOf().it[s.id] || exOf().wall[s.id - EX_W0])) : s.t === 'ae' ? !!(arch() && arch().els[s.id]) : s.t === 'at' ? !!(arch() && arch().els.some(e => arKey(e) === s.id)) : s.t === 'ao' ? !!(arch() && arch().openings[s.id]) : s.t === 'ar' ? !!(arch() && arch().rooms.some(q => q.id === s.id)) : s.t === 'sec' ? (P.building.sections || []).some(q => q.id === s.id) : s.t === 'st' ? (P.building.stairs || []).some(q => q.id === s.id) : s.t === 'fx' ? (P.building.fixtures || []).some(f => f.id === s.id) : s.t === 'eq' ? !!EQ_INFO[s.k] : s.t === 'n' ? !!P.nodes[s.id] : s.t === 's' ? !!P.segs[s.id] : s.t === 'r' ? P.building.rooms.some(r => r.id === s.id) : s.t === 'o' ? !!findOpening(s.id) : s.t === 'wall' ? !!(WL && WL[s.floor]) : P.issues.some(q => q.id === s.id));
function updatePanel() {
  if (sel && !selExists(sel)) sel = null;
  $$('.tab').forEach(b => b.classList.toggle('on', b.dataset.tab === activeTab));
  let h;
  if (activeTab === 'res') h = paneResults();
  else if (activeTab === 'bom') h = paneBom();
  else if (activeTab === 'chk') h = paneCheck();
  else if (activeTab === 'iss') h = paneIssues();
  else if (activeTab === 'sim') h = paneSim();
  else if (activeTab === 'sys') h = paneSystems();
  else h = !sel ? paneProject() : sel.t === 'ax' ? paneExist(sel.id) : sel.t === 'ar' ? paneArchRoom(sel.id) : sel.t === 'ae' ? paneArchEl(sel.id) : sel.t === 'at' ? paneArchType(sel.id) : sel.t === 'ao' ? paneArchOpening(sel.id) : sel.t === 'sec' ? paneSection((P.building.sections || []).find(q => q.id === sel.id)) : sel.t === 'st' ? paneStair(P.building.stairs.find(q => q.id === sel.id)) : sel.t === 'fx' ? paneFixture(P.building.fixtures.find(f => f.id === sel.id)) : sel.t === 'eq' ? paneEquip(sel.k) : sel.t === 'n' ? paneNode(P.nodes[sel.id]) : sel.t === 's' ? paneSeg(P.segs[sel.id]) : sel.t === 'r' ? paneRoom(P.building.rooms.find(r => r.id === sel.id)) : sel.t === 'o' ? paneOpening(findOpening(sel.id)) : sel.t === 'wall' ? paneWall(sel) : paneIssue(P.issues.find(q => q.id === sel.id));
  const pane = $('#pane'), st = pane.scrollTop;
  pane.innerHTML = h;
  if (activeTab !== 'props') pane.scrollTop = st;
  if (activeTab === 'sim') drawSimChart();
  renderFloorSw(); renderSysSw();
  const tb = $('.tab.on'); if (tb && tb.scrollIntoView) tb.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  $('#pname').textContent = '· ' + P.name;
  $('#snapSel').value = String(P.criteria.snap_mm);
  document.title = `${P.name} – OpenTGA`;
}
$$('.tab').forEach(b => b.addEventListener('click', () => { activeTab = b.dataset.tab; updatePanel(); }));
$('#pane').addEventListener('click', e => {
  const tr = e.target.closest('tr[data-pick]'); if (!tr) return;
  const [k, id] = [tr.dataset.pick.slice(0, 1), tr.dataset.pick.slice(2)];
  if (k === 's' && P.segs[id]) { const s = P.segs[id]; centerOn((P.nodes[s.a].x + P.nodes[s.b].x) / 2, (P.nodes[s.a].y + P.nodes[s.b].y) / 2); select({ t: 's', id }); }
  else if (k === 'n' && P.nodes[id]) { centerOn(P.nodes[id].x, P.nodes[id].y); select({ t: 'n', id }); }
  else if (k === 'i') { const q = P.issues.find(z => z.id === id); if (q) { centerOn(q.x, q.y); select({ t: 'i', id }); } }
  else if (k === 'f') { const f = P.building.fixtures.find(z => z.id === id), r = f && P.building.rooms.find(z => z.id === f.room); if (f && r) { if (r.floor !== floorId) setFloor(r.floor); centerOn(f.x, f.y); activeTab = 'props'; select({ t: 'fx', id }); } }
  else if (k === 'r') { const r = P.building.rooms.find(z => z.id === id); if (r) { if (r.floor !== floorId) setFloor(r.floor); centerOn((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2); select({ t: 'r', id }); } }
});
const NUMF = new Set(['reserve_pct', 'clear_mm', 'wall_h_mm', 'supply_temp_c', 'return_temp_c', 'v_max', 'r_max', 'min_d_inner_mm', 'snap_mm', 'elbow_90', 'elbow_45', 'tee_through', 'tee_branch', 'x', 'y', 'z', 'demand_w', 'dp_fixed_pa', 'source_dp_pa', 'zeta_extra']);
function setField(key, el) {
  const [o, f] = key.split('.');
  if (o === 'u') {
    const u = P.underlay; if (!u) return;
    if (f === 'visible') u.visible = el.checked;
    else if (f === 'opacity') u.opacity = clamp(num(el.value, 0.85), 0.1, 1);
    else if (f === 'unit') rescaleUnderlay(num(el.value, 1));
    uDirty = true; scheduleSave(); render(); return;
  }
  if (o === 'o') { opts[f] = el.checked; LS.set('otga_opts', JSON.stringify(opts)); if (V3) V3.invalidate(); render(); return; }
  if (o === 'sim') { simOpt[f] = f === 'days' ? num(el.value, 1) : el.value; LS.set('otga_sim', JSON.stringify(simOpt)); simT = 0; simDirty = true; if (simOn) runSim(); else updatePanel(); return; }
  if (o === 'c' && f === 'auto_rad') { pushUndo(); P.criteria.auto_rad = el.checked; commit(); return; }
  if (o === 'fx') {
    const fx = sel && sel.t === 'fx' && P.building.fixtures.find(q => q.id === sel.id); if (!fx) return;
    const nv = parseNum(el.value);
    if ((f === 'x' || f === 'y') && !Number.isFinite(nv)) { toast(t('bad_number')); updatePanel(); return; }
    pushUndo();
    if (f === 'type' && FIXTURES[el.value]) fx.type = el.value; else if (f === 'rot') fx.rot = [0, 90, 180, 270].includes(+el.value) ? +el.value : 0; else if (f === 'x' || f === 'y') fx[f] = Math.round(nv);
    const r = P.building.rooms.find(q => q.floor === (P.building.rooms.find(z => z.id === fx.room) || {}).floor && fx.x >= q.x0 && fx.x <= q.x1 && fx.y >= q.y0 && fx.y <= q.y1); if (r) fx.room = r.id;
    commit(); return;
  }
  if (o === 'eq') {
    const B = P.building, parts = key.split('.');
    if (f === 'gen') { pushUndo(); B.equip.gen = el.value === 'gas' ? 'gas' : 'hp'; commit(); return; }
    const nv = parseNum(el.value);
    if (!Number.isFinite(nv)) { toast(t('bad_number')); updatePanel(); return; }
    pushUndo();
    if (f === 'persons') B.equip.persons = clamp(Math.round(nv), 1, 50);
    else if (EQ_INFO[f] && (parts[2] === 'x' || parts[2] === 'y')) { const E = SYS && SYS.E; if (!B.equip[f]) B.equip[f] = { x: E ? E[f].x : 0, y: E ? E[f].y : 0 }; B.equip[f][parts[2]] = Math.round(nv); }
    commit(); return;
  }
  if (o === 'op') {
    const el2 = findOpening(sel && sel.id), r = el2 && P.building.rooms.find(q => q.id === el2.room); if (!el2 || !r) return;
    const nv = parseNum(el.value);
    if (f !== 'kind' && !Number.isFinite(nv)) { toast(t('bad_number')); updatePanel(); return; }
    pushUndo();
    const len = el2.side === 'S' || el2.side === 'N' ? r.x1 - r.x0 : r.y1 - r.y0;
    if (f === 'kind') el2.kind = el.value === 'front' ? 'front' : 'door';
    else if (f === 'w') el2.w = clamp(Math.round(nv), 300, len);
    else if (f === 'h') el2.h = clamp(Math.round(nv), 300, 4000);
    else if (f === 'pos') el2.pos = clamp(Math.round(nv), el2.w / 2, len - el2.w / 2);
    commit(); return;
  }
  if (o === 'st') {
    const st = (P.building.stairs || []).find(q => q.id === (sel && sel.id)); if (!st) return;
    const nv = parseNum(el.value), txt = ['type', 'open', 'first'].includes(f);
    if (!txt && !Number.isFinite(nv)) { toast(t('bad_number')); updatePanel(); return; }
    pushUndo();
    if (f === 'type') st.type = el.value === 'I' ? 'I' : 'U'; else if (f === 'open') st.open = SIDES_ALL.includes(el.value) ? el.value : 'S'; else if (f === 'first') st.first = el.value === 'R' ? 'R' : 'L';
    else if (f === 'n') st.n = clamp(Math.round(nv), 3, 40); else if (f === 'going') st.going = clamp(Math.round(nv), 150, 450); else if (f === 'w') st.w = clamp(Math.round(nv), 500, 3000);
    else if (['x0', 'x1', 'y0', 'y1'].includes(f)) { st[f] = Math.round(nv); const [a, b] = f[0] === 'x' ? ['x0', 'x1'] : ['y0', 'y1']; if (st[a] > st[b]) [st[a], st[b]] = [st[b], st[a]]; if (st[b] - st[a] < 600) st[b] = st[a] + 600; }
    commit(); return;
  }
  if (o === 'fd') {
    const B = P.building; B.fire = B.fire || { det: 'rwm', amax: 80, dh: 6.7 };
    if (f === 'det') { pushUndo(); B.fire.det = el.value === 'bma' ? 'bma' : 'rwm'; commit(); return; }
    const nv = parseNum(el.value); if (!Number.isFinite(nv)) { toast(t('bad_number')); updatePanel(); return; }
    pushUndo(); if (f === 'amax') B.fire.amax = clamp(nv, 10, 200); else if (f === 'dh') B.fire.dh = clamp(nv, 2, 15); commit(); return;
  }
  if (o === 'sec') {
    const q = (P.building.sections || []).find(z => z.id === (sel && sel.id)); if (!q) return;
    pushUndo();
    if (f === 'name') q.name = String(el.value).slice(0, 4) || q.name; else if (f === 'flip') q.flip = el.checked;
    else if (f === 'depth') { const nv = parseNum(el.value); if (Number.isFinite(nv)) q.depth = clamp(Math.round(nv), 200, 50000); }
    commit(); return;
  }
  if (o === 'si') {
    const S = P.building.site; S.street = S.street || {}; S.sewer = S.sewer || {};
    const nv = parseNum(el.value), txt = ['side', 'name', 'sys', 'use'].includes(f);
    if (!txt && !Number.isFinite(nv)) { toast(t('bad_number')); updatePanel(); return; }
    pushUndo();
    if (f === 'north') S.north = ((Math.round(nv * 10) / 10 % 360) + 360) % 360; else if (f === 'side') S.street.side = SIDES_ALL.includes(el.value) ? el.value : 'N';
    else if (f === 'name') S.street.name = String(el.value).slice(0, 60); else if (f === 'level') S.street.level = clamp(Math.round(nv), -5000, 5000);
    else if (f === 'ground') S.ground = clamp(Math.round(nv), -5000, 5000); else if (['front', 'back', 'lateral'].includes(f)) S[f] = clamp(Math.round(nv), 1500, 100000);
    else if (f === 'sys') S.sewer.sys = el.value === 'misch' ? 'misch' : 'trenn'; else if (f === 'swDepth' || f === 'rwDepth') S.sewer[f] = clamp(Math.round(nv), 800, 10000);
    else if (f === 'rain') S.rain = clamp(nv, 50, 1000); else if (f === 'use') S.use = el.value === 'gastro' ? 'gastro' : 'wohnen';
    commit(); return;
  }
  if (o === 'ao') { if (sel && sel.t === 'ao') { pushUndo(); P.arch.open = { ...(P.arch.open || {}), [sel.id]: el.value }; archTick(); commit(); } return; }
  if (o === 'ah') { opts.arHide = { ...(opts.arHide || {}), [f]: !el.checked }; LS.set('otga_opts', JSON.stringify(opts)); render(); if (V3) V3.invalidate(); return; }
  if (o === 'ar') {
    if (!sel || sel.t !== 'ar') return; const nv = parseNum(el.value), e = P.arch.rooms[sel.id] = { ...(P.arch.rooms[sel.id] || {}) }; pushUndo();
    if (f === 'name') { if (el.value.trim()) e.name = el.value.trim().slice(0, 60); else delete e.name; } else if (f === 'use') e.use = USES.includes(el.value) ? el.value : 'other'; else if (Number.isFinite(nv)) e[f] = f === 'pers' ? clamp(Math.round(nv), 0, 5000) : clamp(nv, 5, 35); else delete e[f];
    commit(); return;
  }
  if (['b', 'r', 'w', 'fl'].includes(o)) {
    const B = P.building, v = el.value, nv = parseNum(v);
    const numeric = !['site', 'vsys', 'name', 'role', 'side', 'floor', 'mesh', 'kind', 'use', 'finish', 'vkind', 'vcat', 'vbsk', 'pers'].includes(f);
    if (numeric && !Number.isFinite(nv)) { toast(t('bad_number')); updatePanel(); return; }
    pushUndo();
    if (o === 'b') {
      if (f === 'site') { B.site.key = v; if (SITES[v]) { B.site.te = SITES[v][1]; B.site.tm = SITES[v][2]; P.info.theta_e = B.site.te; } }
      else if (f === 'te') { B.site.te = clamp(nv, -40, 10); B.site.key = 'custom'; P.info.theta_e = B.site.te; }
      else if (f === 'tm') B.site.tm = clamp(nv, -10, 25);
      else if (f === 'altitude') B.site.altitude = nv;
      else if (f === 'uwin') B.cons.window.u = clamp(nv, 0.3, 6);
      else if (f === 'gwin') B.cons.window.g = clamp(nv, 0, 1);
      else if (f === 'vsys') { B.vent.system = v === 'none' ? 'none' : 'mech'; balanceSupply(B); }
      else if (f === 'vkind') { B.vent.kind = v === 'use' ? 'use' : 'dwell'; B.vent.bsk = v === 'use'; ventApply(B); }
      else if (f === 'vcat') { B.vent.cat = v; ventApply(B); }
      else if (f === 'vbsk') B.vent.bsk = el.checked;
      else if (f === 'hr') B.vent.hr = clamp(nv / 100, 0, 0.95);
      else if (f === 'ninf') B.vent.n_inf = clamp(nv, 0, 3);
      else if (f === 'frost') B.found.frost = clamp(Math.round(nv), 300, 3000);
      else if (f === 'mesh') B.found.mesh = MESHES[v] ? v : 'Q188A';
    } else if (o === 'r') {
      const r = B.rooms.find(q => q.id === (sel && sel.id)); if (!r) return;
      if (f === 'name') r.name = String(v).slice(0, 60);
      else if (f === 'role') { r.role = v; if (v === 'extract' && !r.ext) r.ext = 45; balanceSupply(B); }
      else if (f === 'use') { r.use = USES.includes(v) ? v : 'other'; if (B.vent.kind === 'use') ventApply(B); }
      else if (f === 'finish') r.finish = FINISHES.includes(v) ? v : 'estrich';
      else if (f === 'floor') r.floor = v;
      else if (f === 'ti') r.ti = clamp(nv, 5, 35);
      else if (f === 'pers') { if (String(v).trim() === '' || !Number.isFinite(nv)) delete r.pers; else r.pers = clamp(Math.round(nv), 0, 5000); if (B.vent.kind === 'use') ventApply(B); }
      else if (f === 'sup') r.sup = clamp(nv, 0, 10000);
      else if (f === 'ext') { r.ext = clamp(nv, 0, 10000); if (B.vent.kind !== 'use') balanceSupply(B); }
      else if (['x0', 'x1', 'y0', 'y1'].includes(f)) { r[f] = Math.round(nv); const [a, b] = f[0] === 'x' ? ['x0', 'x1'] : ['y0', 'y1']; if (r[a] > r[b]) [r[a], r[b]] = [r[b], r[a]]; if (r[b] - r[a] < 300) r[b] = r[a] + 300; }
    } else if (o === 'w') {
      const w = B.windows.find(q => q.id === el.dataset.wid); if (!w) return;
      if (f === 'side') w.side = v; else w[f] = clamp(Math.round(nv), 200, 20000);
    } else if (o === 'fl') {
      const fl = B.floors.find(q => q.id === el.dataset.fid); if (!fl) return;
      if (f === 'name') fl.name = String(v).slice(0, 30); else if (f === 'elev') fl.elev = Math.round(nv); else fl.height = clamp(Math.round(nv), 1500, 10000);
    }
    commit(); return;
  }
  if (o === 'pi' || o === 'is') {
    const tg = o === 'pi' ? P.info : sel && sel.t === 'i' && P.issues.find(q => q.id === sel.id);
    if (!tg) return;
    let v = el.value;
    if (f === 'theta_e') { v = parseNum(v); if (!Number.isFinite(v) || v < -60 || v > 30) { toast(t('bad_number')); updatePanel(); return; } }
    else if (f === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(v)) { updatePanel(); return; }
    else if (f !== 'status') v = String(v).slice(0, f === 'desc' ? 2000 : 200);
    pushUndo(); tg[f] = v; commit(); return;
  }
  const target = o === 'p' ? P : o === 'c' ? P.criteria : o === 'z' ? P.criteria.zeta : o === 'n' ? sel && P.nodes[sel.id] : o === 's' ? sel && P.segs[sel.id] : null;
  if (!target) return;
  let v = el.value;
  if (NUMF.has(f)) {
    v = parseNum(v);
    const bad = !Number.isFinite(v) || (['v_max', 'r_max', 'min_d_inner_mm'].includes(f) && v <= 0) || (['demand_w', 'dp_fixed_pa', 'source_dp_pa', 'snap_mm', 'clear_mm', 'wall_h_mm'].includes(f) && v < 0) || (o === 'z' && v < 0) || (f === 'zeta_extra' && v < 0);
    if (bad) { toast(t('bad_number')); updatePanel(); return; }
  }
  if (o === 'n' && f === 'kind' && v === 'source' && Object.values(P.nodes).some(n => n.kind === 'source' && n.id !== target.id)) { toast(t('t_onesource')); updatePanel(); return; }
  if (o === 'p' && f === 'name') { v = String(v).trim() || t('untitled'); }
  pushUndo();
  if (o === 'n' && f === 'kind') { target.kind = v; applyKindDefaults(target); }
  else if (o === 's' && f === 'material') { target.material = v; target.size = null; }
  else if (o === 's' && f === 'size') target.size = v || null;
  else if (o === 'n' && ['x', 'y', 'z'].includes(f)) target[f] = Math.round(v);
  else target[f] = v;
  commit();
}
$('#pane').addEventListener('change', e => { const el = e.target.closest('[data-k]'); if (el) setField(el.dataset.k, el); });
$('#pane').addEventListener('input', e => { const el = e.target.closest('[data-k="u.opacity"]'); if (el) setField('u.opacity', el); });

// ---------------- heat load helper (simplified) ----------------
function heatLoadModal(nid) {
  const n = P.nodes[nid]; if (!n) return;
  const R = sanitizeRoom(P.rooms[nid] || { te: P.info.theta_e, comps: [{ name: t('hl_wall'), a: 10, u: 0.24, f: 1 }, { name: t('hl_win'), a: 2.5, u: 1.1, f: 1 }] });
  const field = (k, label, unit) => `<label class="f"><span>${esc(label)}</span><span class="u"><input type="text" class="num" inputmode="decimal" data-h="${k}" value="${esc(fnum(R[k]))}"><em>${esc(unit)}</em></span></label>`;
  const body = () => {
    let h = `<p class="note">${esc(t('hl_note'))}</p>`;
    h += field('area', t('hl_area'), 'm²') + field('height', t('hl_height'), 'm') + field('ti', t('hl_ti'), '°C') + field('te', t('hl_te'), '°C') + field('n', t('hl_n'), '1/h') + field('dU', t('hl_du'), 'W/m²K');
    h += `<h3 style="margin:14px 0 4px">${esc(t('hl_comps'))}</h3><div class="scroll"><table class="t hl-tbl"><thead><tr><th>${esc(t('hl_cname'))}</th><th>A m²</th><th>U W/m²K</th><th>f</th><th></th></tr></thead><tbody>`;
    R.comps.forEach((c, i) => { h += `<tr><td><input data-c="${i}.name" value="${esc(c.name)}" style="min-width:110px"></td><td><input data-c="${i}.a" inputmode="decimal" value="${esc(fnum(c.a))}" style="width:64px"></td><td><input data-c="${i}.u" inputmode="decimal" value="${esc(fnum(c.u))}" style="width:64px"></td><td><input data-c="${i}.f" inputmode="decimal" value="${esc(fnum(c.f))}" style="width:52px"></td><td><button class="btn" data-del="${i}" aria-label="−">−</button></td></tr>`; });
    h += `</tbody></table></div><div class="btnrow"><button class="btn" id="hlAdd">+ ${esc(t('hl_add'))}</button></div><div id="hlRes" style="margin-top:12px"></div>`;
    return h;
  };
  const result = () => {
    const r = heatLoadSimple(R);
    $('#hlRes').innerHTML = ro(t('hl_vol'), `${fmt(r.vol, 1)} m³`) + ro(t('hl_phit'), `${fmt(r.phiT)} W`) + ro(t('hl_phiv'), `${fmt(r.phiV)} W`) + ro(t('hl_total'), `${fmt(r.total)} W`, 'hl');
    return r;
  };
  const mount = () => { $('#mBody').innerHTML = body(); result(); };
  openModal(t('hl_title', n.name || n.id), '', [
    { label: t('cancel'), fn: closeModal },
    { label: t('hl_apply'), cls: 'pri', fn: () => { const r = heatLoadSimple(R); if (!(r.total > 0)) { toast(t('bad_number')); return; } pushUndo(); P.rooms[nid] = R; n.demand_w = Math.round(r.total); closeModal(); commit(); } },
  ]);
  mount();
  const mb = $('#mBody');
  mb.oninput = e => {
    const el = e.target;
    if (el.dataset.h) { const v = parseNum(el.value); if (Number.isFinite(v)) R[el.dataset.h] = v; }
    else if (el.dataset.c) { const [i, k] = el.dataset.c.split('.'); if (k === 'name') R.comps[+i].name = el.value.slice(0, 40); else { const v = parseNum(el.value); if (Number.isFinite(v)) R.comps[+i][k] = v; } }
    result();
  };
  mb.onclick = e => {
    if (e.target.id === 'hlAdd') { R.comps.push({ name: t('hl_wall'), a: 5, u: 0.24, f: 1 }); mount(); }
    else if (e.target.dataset.del) { R.comps.splice(+e.target.dataset.del, 1); mount(); }
  };
}

// ---------------- help ----------------
function showHelp() {
  const keys = [['V', t('t_select')], ['L', t('t_pipe')], ['H', t('t_term')], ['K', t('t_source')], ['S', t('t_fixture')], ['R', t('t_room')], ['E', t('t_capture')], ['A', t('t_section')], ['I', t('t_issue')], ['Shift / O', t('key_ortho')], ['0–9 + Enter', t('key_len')],
    ['Enter / Esc / ' + t('key_dbl'), t('finish')], ['Del', t('delete')], ['F', t('fit')], ['Ctrl+Z / Ctrl+Y', t('undo') + ' / ' + t('redo')], ['Ctrl+S', t('m_save')]];
  let h = `<div class="help"><p>${esc(t('help_intro'))}</p><h3>${esc(t('help_start'))}</h3><ol>`;
  for (let i = 1; i <= 6; i++) h += `<li>${esc(t('help_s' + i))}</li>`;
  h += `</ol><h3>${esc(t('help_nav'))}</h3><p>${esc(t('help_nav_t'))}</p><h3>${esc(t('help_keys'))}</h3><table>`;
  for (const [k, d] of keys) h += `<tr><td><span class="kbd">${esc(k)}</span></td><td>${esc(d)}</td></tr>`;
  h += `</table><h3>${esc(t('help_3d'))}</h3><p>${esc(t('help_3d_t'))}</p><h3>${esc(t('help_files'))}</h3><p>${esc(t('help_files_t'))}</p><h3>${esc(t('help_limits'))}</h3><p class="note">${esc(t('help_limits_t'))}</p></div>`;
  openModal(t('help'), h, [{ label: t('ok'), cls: 'pri', fn: closeModal }]);
}

// ---------------- files: save / export / import ----------------
const IN_CLAUDE = !!(window.claude && typeof window.claude.use === 'function');
let DL = null, DESK = null;
const DL_EXT = ['json', 'csv', 'html', 'txt', 'md', 'zip', 'svg', 'pdf', 'png'];
const fileBase = () => (P.name || 'OpenTGA').replace(/\s*[\\/:*?"<>|]+\s*/g, ' - ').replace(/^[\s-]+|[\s-]+$/g, '').slice(0, 60) || 'OpenTGA';
const CRC_T = (() => { const tb = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; tb[n] = c >>> 0; } return tb; })();
function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC_T[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function zipStore(files) {
  const enc = new TextEncoder(), parts = [], central = [], d = new Date();
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  let off = 0;
  for (const f of files) {
    const name = enc.encode(f.name), data = f.data, crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, time, 2], [12, date, 2], [14, crc, 4], [18, data.length, 4], [22, data.length, 4], [26, name.length, 2], [28, 0, 2]]
      .forEach(([o, v, n]) => (n === 4 ? lh.setUint32(o, v, true) : lh.setUint16(o, v, true)));
    parts.push(new Uint8Array(lh.buffer), name, data);
    const ch = new DataView(new ArrayBuffer(46));
    [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, time, 2], [14, date, 2], [16, crc, 4], [20, data.length, 4], [24, data.length, 4], [28, name.length, 2], [30, 0, 2], [32, 0, 2], [34, 0, 2], [36, 0, 2], [38, 0, 4], [42, off, 4]]
      .forEach(([o, v, n]) => (n === 4 ? ch.setUint32(o, v, true) : ch.setUint16(o, v, true)));
    central.push(new Uint8Array(ch.buffer), name);
    off += 30 + name.length + data.length;
  }
  const cd = central.reduce((a, b) => a + b.length, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cd, true); end.setUint32(16, off, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
}
function exportModal(name, text) {
  const body = `<p class="note">${esc(t('export_note', name))}</p><textarea readonly id="expTa">${esc(text.length > 2e6 ? text.slice(0, 2e6) : text)}</textarea>`;
  openModal(t('export_title'), body, [
    { label: t('close'), fn: closeModal },
    { label: t('copy'), cls: 'pri', fn: async () => { try { await navigator.clipboard.writeText(text); toast(t('copied')); } catch (e) { const ta = $('#expTa'); ta.focus(); ta.select(); toast(t('copy_manual')); } } },
  ]);
}
async function saveFile(name, text) {
  const isBlob = text instanceof Blob;
  if (!IN_CLAUDE) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(isBlob ? text : new Blob([text], { type: 'application/octet-stream' })); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast(t('saved', name)); return;
  }
  if (!DL) { if (isBlob) toast(t('save_unavail'), 5000); else exportModal(name, text); return; }
  let fname = name, data = text, hint = '';
  const ext = name.split('.').pop().toLowerCase();
  if (!DL_EXT.includes(ext)) {
    if (isBlob) { fname = name + '.zip'; hint = t('rename_hint', name); }
    else { data = zipStore([{ name, data: new TextEncoder().encode(text) }]); fname = name.replace(/\.[^.]+$/, '') + '.zip'; }
  }
  try { const r = await DL.save({ filename: fname, data }); if (r && r.status === 'saved') toast(hint || t('saved', fname), hint ? 6000 : 2600); }
  catch (e) {
    const c = e && e.code;
    if (c === 'declined') return;
    if (c === 'rate_limited') { toast(t('busy')); return; }
    if (isBlob) toast(t('save_unavail'), 5000); else exportModal(name, text);
  }
}
// Project archive (analogue of an "Archiver"): everything in one ZIP
function archiveProject() {
  const b = fileBase(), enc = new TextEncoder();
  const files = [[`${b}.opentga.json`, JSON.stringify(toFile(true))], [`${b}.dxf`, dxfExport()], [`${b}.csv`, csvExport()], [`${b}_${t('report_file')}.html`, reportDoc()]];
  saveFile(`${b}_${t('archive_file')}.zip`, zipStore(files.map(([name, str]) => ({ name, data: enc.encode(str) }))));
}
// BCF 2.1 export (open buildingSMART issue format)
async function snapshotPNG(q) {
  const keepView = { ...view }, keepSel = sel, keepHover = hover;
  view.cx = q.x; view.cy = q.y; view.scale = Math.max(view.scale, 0.05); sel = { t: 'i', id: q.id }; hover = null;
  draw();
  const w = Math.min(W, 900), h = Math.min(H, 600);
  const c = document.createElement('canvas'); c.width = Math.round(w * DPR); c.height = Math.round(h * DPR);
  c.getContext('2d').drawImage(cv, Math.round((W - w) / 2 * DPR), Math.round((H - h) / 2 * DPR), c.width, c.height, 0, 0, c.width, c.height);
  const scale = view.scale;
  Object.assign(view, keepView); sel = keepSel; hover = keepHover; draw();
  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  return { png: new Uint8Array(await blob.arrayBuffer()), heightM: h / scale / 1000 };
}
async function exportBCF() {
  if (!P.issues.length) { toast(t('iss_none')); return; }
  const enc = new TextEncoder(), files = [], X = esc;
  const head = '<?xml version="1.0" encoding="UTF-8"?>\n', ns = 'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"';
  files.push({ name: 'bcf.version', data: enc.encode(`${head}<Version VersionId="2.1" ${ns} xsi:noNamespaceSchemaLocation="version.xsd">\n  <DetailedVersion>2.1</DetailedVersion>\n</Version>\n`) });
  files.push({ name: 'project.bcfp', data: enc.encode(`${head}<ProjectExtension ${ns} xsi:noNamespaceSchemaLocation="project.xsd">\n  <Project ProjectId="${P.info.pid}">\n    <Name>${X(P.name)}</Name>\n  </Project>\n  <ExtensionSchema></ExtensionSchema>\n</ProjectExtension>\n`) });
  for (const q of P.issues) {
    const vp = uuid(), snap = await snapshotPNG(q);
    const cx = ((q.x + P.origin.x) / 1000).toFixed(3), cy = ((q.y + P.origin.y) / 1000).toFixed(3);
    files.push({ name: `${q.id}/markup.bcf`, data: enc.encode(`${head}<Markup ${ns} xsi:noNamespaceSchemaLocation="markup.xsd">
  <Topic Guid="${q.id}" TopicType="Issue" TopicStatus="${q.status === 'closed' ? 'Closed' : 'Open'}">
    <Title>${X(q.title || t('issue'))}</Title>
    <CreationDate>${X(q.created)}</CreationDate>
    <CreationAuthor>${X(q.author || P.info.author || 'OpenTGA')}</CreationAuthor>
    <Description>${X(q.desc)}</Description>
  </Topic>
  <Viewpoints Guid="${vp}">
    <Viewpoint>viewpoint.bcfv</Viewpoint>
    <Snapshot>snapshot.png</Snapshot>
  </Viewpoints>
</Markup>
`) });
    files.push({ name: `${q.id}/viewpoint.bcfv`, data: enc.encode(`${head}<VisualizationInfo Guid="${vp}" ${ns} xsi:noNamespaceSchemaLocation="visinfo.xsd">
  <OrthogonalCamera>
    <CameraViewPoint><X>${cx}</X><Y>${cy}</Y><Z>10.000</Z></CameraViewPoint>
    <CameraDirection><X>0</X><Y>0</Y><Z>-1</Z></CameraDirection>
    <CameraUpVector><X>0</X><Y>1</Y><Z>0</Z></CameraUpVector>
    <ViewToWorldScale>${snap.heightM.toFixed(3)}</ViewToWorldScale>
  </OrthogonalCamera>
</VisualizationInfo>
`) });
    files.push({ name: `${q.id}/snapshot.png`, data: snap.png });
  }
  saveFile(`${fileBase()}.bcf`, zipStore(files));
}
// New project wizard (analogue of a start page / wizard dialog)
function newProjectWizard() {
  const presets = [[70, 55], [55, 45], [45, 35], [35, 28]];
  const tx = (id, label, val = '') => `<label class="f"><span>${esc(label)}</span><input type="text" id="${id}" value="${esc(val)}" maxlength="120"></label>`;
  let h = `<p class="note">${esc(t('wiz_note'))}</p>`;
  h += tx('wzName', t('p_name'), t('untitled')) + tx('wzNum', t('pi_number')) + tx('wzClient', t('pi_client')) + tx('wzAddr', t('pi_address')) + tx('wzAuthor', t('pi_author'), P.info.author);
  h += `<label class="f"><span>${esc(t('wiz_system'))}</span><select id="wzSys">${presets.map(([a, b], i) => `<option value="${i}"${i === 1 ? ' selected' : ''}>${a}/${b} °C · ${esc(t('wiz_sys_' + i))}</option>`).join('')}</select></label>`;
  h += `<label class="f"><span>${esc(t('p_mat'))}</span><select id="wzMat">${matOptions().map(([v, l]) => `<option value="${v}"${v === P.criteria.default_material ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  h += `<label class="f"><span>${esc(t('pi_te'))}</span><span class="u"><input type="text" class="num" inputmode="decimal" id="wzTe" value="${esc(fnum(P.info.theta_e))}"><em>°C</em></span></label>`;
  h += `<label class="f"><span>${esc(t('wiz_dxf'))}</span><input type="checkbox" id="wzDxf" style="justify-self:end;width:22px;height:22px"></label>`;
  openModal(t('m_new'), h, [
    { label: t('cancel'), fn: closeModal },
    { label: t('wiz_create'), cls: 'pri', fn: () => {
      const v = id => $('#' + id).value.trim(), te = parseNum(v('wzTe'));
      if (!Number.isFinite(te) || te < -60 || te > 30) { toast(t('bad_number')); return; }
      const [tv, tr] = presets[+v('wzSys')] || presets[1], withDxf = $('#wzDxf').checked;
      pushUndo(true);
      P = emptyProject();
      P.name = v('wzName') || t('untitled'); P.supply_temp_c = tv; P.return_temp_c = tr;
      P.criteria.default_material = CATALOG[v('wzMat')] ? v('wzMat') : 'copper';
      Object.assign(P.info, { number: v('wzNum'), client: v('wzClient'), address: v('wzAddr'), author: v('wzAuthor'), theta_e: te });
      resetSeq(); sel = null; drawStart = null; uPath = null; uDirty = true;
      closeModal(); updateDrawbar(); commit(); fit();
      if (withDxf) act('dxfin'); else { setTool('source'); toast(t('wiz_next'), 4000); }
    } },
  ]);
  setTimeout(() => { const el = $('#wzName'); el.focus(); el.select(); }, 30);
}
// bill of quantities as GAEB DA XML 3.3 (X83): one lot per trade, items with short and long text
function gaebExport() {
  const sb = sysBom(), lots = {}, order = ['hzg', 'tw', 'aw', 'lu', 'el', 'bs', 'fix', 'site', 'arch'];
  const lot = g => (lots[g] = lots[g] || { title: t('ly_' + g), items: [] });
  for (const l of sb.lines) {
    const g = l.sys === 'rl' || l.sys === 'vl' ? 'hzg' : (LAYER_OF[l.sys] || 'hzg'), short = `${t('sy_' + l.sys)} ${l.label}`;
    lot(g).items.push({ short, long: `${short}\n${t('gx_pipe')}`, qty: Math.ceil(l.len * 10) / 10, unit: 'm' });
  }
  for (const c of sb.comps) lot(order.includes(c.sys) ? c.sys : 'gen').items.push({ short: c.txt, long: `${c.txt}\n${t('gx_comp')}\n${t('gx_make')}`, qty: c.n, unit: t('gx_pcs') });
  const now = new Date(), keys = Object.keys(lots).sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99));
  return gaebX83({ name: P.name, label: P.info.number ? `${P.info.number} ${P.name}` : P.name, date: today(), time: now.toTimeString().slice(0, 8), prog: 'OpenTGA ' + VERSION }, keys.map(k => lots[k]));
}
function csvExport() {
  const dec = lang === 'en' ? '.' : ',', N = (x, d) => (Number.isFinite(x) ? x.toFixed(d).replace('.', dec) : ''), q = s => '"' + String(s).replace(/"/g, '""') + '"';
  const L = [q(P.name), q(`${P.supply_temp_c}/${P.return_temp_c} °C`), ''];
  if (RES.ok) {
    L.push(q(t('r_pipes')), [t('c_seg'), t('s_mat'), t('c_dim'), 'L [m]', 'V [l/h]', 'v [m/s]', 'R [Pa/m]', 'zeta', 'dp [Pa]'].map(q).join(';'));
    for (const sid of RES.segOrder) { const r = RES.segs[sid]; L.push([q(sid), q(matName(P.segs[sid].material)), q(r.size), N(r.L, 2), N(r.lh, 1), N(r.v, 3), N(r.r, 1), N(r.zeta, 2), N(r.dp, 0)].join(';')); }
    L.push('', q(t('r_terms')), [t('c_term'), 'Q [W]', 'V [l/h]', 'dp [Pa]', t('c_throttle') + ' [Pa]'].map(q).join(';'));
    for (const id in RES.terms) { const tr = RES.terms[id]; L.push([q(P.nodes[id].name || id), N(tr.q, 0), N(tr.lh, 1), N(tr.pathPa, 0), N(tr.excess, 0)].join(';')); }
    L.push('', [q(t('k_pump') + ' [Pa]'), N(RES.pumpPa, 0)].join(';'), [q(t('k_flow') + ' [l/h]'), N(RES.volLH, 1)].join(';'), '');
  }
  const b = bomData();
  L.push(q(t('bom_pipes')), [t('s_mat'), t('c_dim'), t('c_count'), t('c_len') + ' [m]'].map(q).join(';'));
  for (const r of b.rows) L.push([q(matName(r.mat)), q(r.size), r.n, N(r.len, 2)].join(';'));
  if (!partsInfo()) L.push('', q(t('bom_fit')));
  if (!partsInfo()) for (const k of ['elbow_90', 'elbow_45', 'tee', 'cross', 'reducer']) L.push([q(t('f_' + k)), b.fit[k]].join(';'));
  const sb = sysBom();
  if (sb.lines.length) { L.push('', q(t('bom_sys')), [t('c_sys'), t('c_dim'), t('c_len') + ' [m]'].map(q).join(';')); for (const l of sb.lines) L.push([q(t('sy_' + l.sys)), q(l.label), N(l.len, 2)].join(';')); }
  if (sb.comps.length) { L.push('', q(t('bom_comp')), [t('c_sys'), t('bom_dev'), t('c_count')].map(q).join(';')); for (const c of sb.comps) L.push([q(t('ly_' + c.sys)), q(c.txt), c.n].join(';')); }
  if (arch()) L.push(...archCsv(q));
  L.push(...ventCsv(q));
  for (const sec of sysSummary()) if (sec.rows.length) { L.push('', q(t(sec.key))); for (const [l, v] of sec.rows) L.push([q(l), q(v)].join(';')); }
  return '﻿' + L.join('\r\n') + '\r\n';
}
// DXF R12 with one layer per sub-layer of the layer system (switched-off layers are written as "off")
const DXF_LAYERS = [['A_WAND', 8, 'a_wall'], ['A_OEFFNUNG', 4, 'a_open'], ['A_TREPPE', 6, 'a_stair'], ['A_RAUMSTEMPEL', 7, 'a_stamp'], ['A_WANDTYP', 7, 'a_wtype'],
  ['H_VL', 1, 'h_pipe'], ['H_RL', 5, 'h_pipe'], ['H_TEXT', 7, 'h_pipe'], ['H_HK', 5, 'h_rad'], ['H_WE', 30, 'h_plant'],
  ['S_PWC', 3, 't_pipe'], ['S_PWH', 1, 't_pipe'], ['S_PWHC', 6, 't_pipe'], ['S_OBJ', 8, 't_obj'], ['S_SW', 34, 'd_pipe'], ['S_GL', 34, 'd_ground'], ['S_RW', 150, 'd_rain'],
  ['L_ZUL', 4, 'l_duct'], ['L_ABL', 40, 'l_duct'], ['L_AUL', 3, 'l_duct'], ['L_FOL', 42, 'l_duct'], ['L_GERAET', 8, 'l_unit'],
  ['E_KABEL', 2, 'e_cable'], ['E_GERAET', 2, 'e_dev'], ['E_PE', 82, 'e_earth'], ['B_FLUCHT', 3, 'b_route'], ['B_RWM', 1, 'b_rwm'], ['B_FW', 1, 'b_fw'],
  ['G_GRENZE', 94, 's_plot'], ['G_KANAL', 34, 's_sewer'], ['G_LEITUNG', 3, 's_util'], ['TGA_TEXT', 7, 'g_text']];
function dxfExport() {
  const ox = P.origin.x, oy = P.origin.y, L = [], B = P.building;
  const p = (c, v) => { L.push(String(c), String(v)); };
  const f = x => String(Math.round(x * 1000) / 1000);
  const ascii = s => String(s).replace(/[^\x20-\x7e]/g, ch => '\\U+' + ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0'));
  p(0, 'SECTION'); p(2, 'HEADER'); p(9, '$ACADVER'); p(1, 'AC1009'); p(9, '$DWGCODEPAGE'); p(3, 'ANSI_1252'); p(0, 'ENDSEC');
  p(0, 'SECTION'); p(2, 'TABLES');
  p(0, 'TABLE'); p(2, 'LTYPE'); p(70, 1); p(0, 'LTYPE'); p(2, 'CONTINUOUS'); p(70, 0); p(3, 'Solid line'); p(72, 65); p(73, 0); p(40, '0.0'); p(0, 'ENDTAB');
  p(0, 'TABLE'); p(2, 'LAYER'); p(70, DXF_LAYERS.length);
  for (const [n, c, k] of DXF_LAYERS) { p(0, 'LAYER'); p(2, n); p(70, 0); p(62, layerOn(k) ? c : -c); p(6, 'CONTINUOUS'); }
  p(0, 'ENDTAB'); p(0, 'ENDSEC');
  p(0, 'SECTION'); p(2, 'ENTITIES');
  const line = (ly, x1, y1, x2, y2, z1 = 0, z2 = z1) => { p(0, 'LINE'); p(8, ly); p(10, f(x1 + ox)); p(20, f(y1 + oy)); p(30, f(z1)); p(11, f(x2 + ox)); p(21, f(y2 + oy)); p(31, f(z2)); };
  const text = (ly, x, y, h, s, rot = 0, z = 0) => { p(0, 'TEXT'); p(8, ly); p(10, f(x + ox)); p(20, f(y + oy)); p(30, f(z)); p(40, h); p(1, ascii(s)); if (rot) p(50, f(rot)); p(72, 1); p(11, f(x + ox)); p(21, f(y + oy)); p(31, f(z)); };
  const circle = (ly, x, y, r, z = 0) => { p(0, 'CIRCLE'); p(8, ly); p(10, f(x + ox)); p(20, f(y + oy)); p(30, f(z)); p(40, f(r)); };
  const rect = (ly, R, z = 0) => { line(ly, R[0], R[1], R[2], R[1], z); line(ly, R[2], R[1], R[2], R[3], z); line(ly, R[2], R[3], R[0], R[3], z); line(ly, R[0], R[3], R[0], R[1], z); };
  const poly = (ly, pts) => { for (let i = 1; i < pts.length; i++) line(ly, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], pts[i - 1][2] || 0, pts[i][2] || 0); };
  const ok = RES.ok;
  // building: walls (outlines of the layers), openings, stairs, room stamps per floor
  if (WL) for (const fl of floors()) {
    const Lw = WL[fl.id]; if (!Lw) continue; const z = fl.elev;
    for (const ly of Lw.ext) for (const R of ly.rects) rect('A_WAND', R, z);
    for (const R of Lw.intCore.concat(Lw.intFin)) rect('A_WAND', R, z);
    for (const r of B.rooms.filter(q => q.floor === fl.id)) {
      for (const o of openingsOf(B, BG, r)) rect('A_OEFFNUNG', openingBox(r, o), z);
      const A = (r.x1 - r.x0) * (r.y1 - r.y0) / 1e6, cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2;
      text('A_RAUMSTEMPEL', cx, cy + 260, 150, `${roomNo(r)} ${r.name}`, 0, z);
      text('A_RAUMSTEMPEL', cx, cy + 40, 110, `NGF ${fmt(A, 2)} m2  U ${fmt(2 * (r.x1 - r.x0 + r.y1 - r.y0) / 1000, 2)} m`, 0, z);
      text('A_RAUMSTEMPEL', cx, cy - 150, 110, `LH ${fmt(clearHeight(r) / 1000, 2)} m  ${t('fin_' + (r.finish || 'estrich'))}  ${fmt(r.ti, 0)} C`, 0, z);
    }
    const ext = Lw.ext[Lw.ext.length - 1]; if (ext && ext.rects.length) { const R = ext.rects[0]; text('A_WANDTYP', (R[0] + R[2]) / 2, (R[1] + R[3]) / 2 - 500, 120, `AW1: ${consText(B.cons.ext_wall.layers)}`, 0, z); }
  }
  for (const st of B.stairs || []) {
    const g = stairGeom(B, st);
    for (const s2 of g.steps) rect('A_TREPPE', s2.r, g.f.elev);
    if (g.landing) rect('A_TREPPE', g.landing.r, g.f.elev);
    poly('A_TREPPE', g.walk.map(q => [q[0], q[1], g.f.elev]));
    if (g.up) { rect('A_TREPPE', g.voidR, g.up.elev); for (const rl of g.rails) line('A_TREPPE', rl[0], rl[1], rl[2], rl[3], g.up.elev); }
    text('A_TREPPE', g.walk[0][0], g.walk[0][1] - 250, 100, `${g.n} STG ${fmt(g.rise / 10, 2)}/${fmt(g.a / 10, 1)}`, 0, g.f.elev);
  }
  // heating network as drawn
  for (const s of Object.values(P.segs)) {
    const A = P.nodes[s.a], Bn = P.nodes[s.b];
    line('H_VL', A.x, A.y, Bn.x, Bn.y, A.z, Bn.z);
    if (B.rooms.length) line('H_RL', A.x + 100, A.y - 100, Bn.x + 100, Bn.y - 100, A.z, Bn.z);
    const r = ok && RES.segs[s.id], len = Math.hypot(Bn.x - A.x, Bn.y - A.y);
    if (!r || len < 400) continue;
    let ang = Math.atan2(Bn.y - A.y, Bn.x - A.x) * 180 / Math.PI;
    if (ang > 90 || ang <= -90) ang += 180;
    const a = ang * Math.PI / 180, nx = -Math.sin(a) * 90, ny = Math.cos(a) * 90;
    text('H_TEXT', (A.x + Bn.x) / 2 + nx, (A.y + Bn.y) / 2 + ny, 100, r.m > 0 ? `${r.size}  ${Math.round(r.lh)} l/h` : r.size, ang, (A.z + Bn.z) / 2);
  }
  for (const n of Object.values(P.nodes)) {
    if (n.kind === 'junction') continue;
    const rd = SYS && SYS.rads && SYS.rads.find(q => q.id === n.id);
    if (rd) { rect('H_HK', [rd.b[0], rd.b[1], rd.b[3], rd.b[4]], rd.z0); text('H_HK', (rd.b[0] + rd.b[3]) / 2, (rd.b[1] + rd.b[4]) / 2 + (rd.side === 'S' ? 300 : -300), 110, `${n.name || n.id} ${Math.round(n.demand_w)} W`, 0, rd.z0); continue; }
    const c = [[-250, -250], [250, -250], [250, 250], [-250, 250]].map(([a, b]) => [n.x + a, n.y + b]);
    for (let i = 0; i < 4; i++) line(n.kind === 'terminal' ? 'H_HK' : 'H_WE', c[i][0], c[i][1], c[(i + 1) % 4][0], c[(i + 1) % 4][1], n.z || 0);
    text(n.kind === 'terminal' ? 'H_HK' : 'H_WE', n.x, n.y + 400, 120, n.name || n.id, 0, n.z || 0);
  }
  // generated services, fixtures, plant
  const DXL = { vl: 'H_VL', rl: 'H_RL', pwc: 'S_PWC', pwh: 'S_PWH', pwhc: 'S_PWHC', ww: 'S_SW', rw: 'S_RW', zul: 'L_ZUL', abl: 'L_ABL', aul: 'L_AUL', fol: 'L_FOL', el: 'E_KABEL', pe: 'E_PE' };
  if (SYS) for (const s of SYS.segs) {
    if (s.user) continue;
    const ly = s.sys === 'ww' && s.under ? 'S_GL' : DXL[s.sys] || 'TGA_TEXT';
    line(ly, s.a[0], s.a[1], s.b[0], s.b[1], s.a[2], s.b[2]);
    const len = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
    if (len >= 800 && s.label && (s.q || s.conn) && !s.cable) { let ang = Math.atan2(s.b[1] - s.a[1], s.b[0] - s.a[0]) * 180 / Math.PI; if (ang > 90 || ang <= -90) ang += 180; text('TGA_TEXT', (s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2 + 80, 80, `${SYS_ABBR[s.sys]} ${s.label}`, ang, s.a[2]); }
  }
  for (const fx of B.fixtures || []) {
    const T = FIXTURES[fx.type], r = B.rooms.find(q => q.id === fx.room), fl = r && B.floors.find(q => q.id === r.floor); if (!T) continue;
    const turned = fx.rot === 90 || fx.rot === 270, hw = (turned ? T.d : T.w) / 2, hd = (turned ? T.w : T.d) / 2, z = fl ? fl.elev : 0;
    rect('S_OBJ', [fx.x - hw, fx.y - hd, fx.x + hw, fx.y + hd], z);
    text('S_OBJ', fx.x, fx.y, 70, fxName(fx.type), 0, z);
  }
  if (SYS) {
    for (const e of SYS.equip) if (EQ_KEY[e.kind] || e.kind === 'pit') {
      const ly = e.kind === 'unit' ? 'L_GERAET' : e.kind === 'board' ? 'E_GERAET' : e.kind === 'pit' ? (e.rw ? 'S_RW' : 'S_GL') : ['meter', 'store', 'entry'].includes(e.kind) ? 'S_OBJ' : 'H_WE';
      if (e.shape === 'cyl') circle(ly, e.x, e.y, e.w / 2, e.z); else rect(ly, [e.x - e.w / 2, e.y - (e.d || e.w) / 2, e.x + e.w / 2, e.y + (e.d || e.w) / 2], e.z);
      text(ly, e.x, e.y, 90, e.label, 0, e.z);
    }
    if (SYS.el) for (const q of SYS.el.points) circle('E_GERAET', q.x, q.y, q.kind === 'light' ? 80 : 40, q.z);
  }
  // fire protection
  if (FS) {
    for (const rt of FS.routes) if (rt.pts.length > 1) poly('B_FLUCHT', rt.pts);
    for (const sm of FS.smoke) { circle('B_RWM', sm.x, sm.y, 110, sm.z); text('B_RWM', sm.x, sm.y - 40, 80, 'RM', 0, sm.z); }
    for (const w of FS.win) if (w.ok) text('B_FLUCHT', w.at[0], w.at[1], 100, `RF ${fmt(w.clear.w / 1000, 2)}x${fmt(w.clear.h / 1000, 2)}`, 0, (B.floors.find(q => q.id === w.floor) || {}).elev || 0);
    for (const l of FS.ladders) { line('B_FW', l.x, l.y, l.top[0], l.top[1], FS.L.ground, l.top[2]); text('B_FW', l.x, l.y - 200, 100, t('fs_ladder'), 0, FS.L.ground); }
    for (const a of FS.access) { const [q0, q1] = a.pts, hz = Math.abs(q1[1] - q0[1]) < 1, h = a.w / 2; rect('B_FW', hz ? [Math.min(q0[0], q1[0]), q0[1] - h, Math.max(q0[0], q1[0]), q0[1] + h] : [q0[0] - h, Math.min(q0[1], q1[1]), q0[0] + h, Math.max(q0[1], q1[1])], FS.L.ground); }
  }
  // site: plot, street, public sewers, supply lines
  if (WL && B.rooms.length) {
    const SL = siteLayout(B, WL);
    rect('G_GRENZE', SL.plot, SL.ground); rect('G_GRENZE', SL.walk, SL.street); rect('G_GRENZE', SL.road, SL.street);
    for (const sw of SL.sewers) { line('G_KANAL', sw.line[0][0], sw.line[0][1], sw.line[1][0], sw.line[1][1], sw.inv, sw.inv); text('G_KANAL', (sw.line[0][0] + sw.line[1][0]) / 2, sw.line[0][1] + 150, 150, `${sw.k === 'sw' ? 'SW' : 'RW'} DN ${sw.dn} Sohle ${fmt(sw.inv / 1000, 2)}`, 0, sw.inv); }
    for (const u of SL.utils) line('G_LEITUNG', u.line[0][0], u.line[0][1], u.line[1][0], u.line[1][1], SL.ground - 700, SL.ground - 700);
  }
  p(0, 'ENDSEC'); p(0, 'EOF');
  return L.join('\r\n') + '\r\n';
}
const REPORT_CSS = '.rep{font:13px/1.45 "IBM Plex Sans",system-ui,sans-serif;color:#111;background:#fff;max-width:1000px;margin:0 auto;padding:16px}.rep h1{font-size:22px;margin:0 0 2px}.rep h2{font-size:15px;margin:22px 0 6px}.rep table{border-collapse:collapse;width:100%;margin:6px 0 10px;font-variant-numeric:tabular-nums}.rep th,.rep td{border-bottom:1px solid #ddd;padding:4px 6px;text-align:right;white-space:nowrap}.rep th{color:#555;font-weight:600}.rep th:first-child,.rep td:first-child{text-align:left}.rep svg{width:100%;height:auto;border:1px solid #ddd;background:#fff}.rep .note{color:#555;font-size:12px}.rep .idx td{font-weight:700}.rep table.stamp{width:auto;min-width:50%;margin:8px 0 12px}.rep table.stamp td{text-align:left;padding:3px 14px 3px 0}.rep table.stamp td:first-child{color:#555}.rep table.kv td{white-space:normal}.rep table.kv td:last-child{text-align:left}@page{size:A4;margin:14mm}';
function planSVG() {
  const b = bounds(); if (!b) return '';
  const pad = 700, w = b[2] - b[0] + 2 * pad, h = b[3] - b[1] + 2 * pad, k = w / 1000;
  const X = x => (x - b[0] + pad).toFixed(0), Y = y => (b[3] - y + pad).toFixed(0);
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w.toFixed(0)} ${h.toFixed(0)}">`;
  const u = P.underlay;
  if (u && u.visible) {
    s += `<g fill="none" stroke="#9aa0aa" stroke-width="${(1 * k).toFixed(1)}">`;
    for (const a of u.polys) { let pts = ''; for (let i = 0; i < a.length; i += 2) pts += X(a[i]) + ',' + Y(a[i + 1]) + ' '; s += `<polyline points="${pts}"/>`; }
    s += `</g><g fill="#9aa0aa" font-family="sans-serif">`;
    for (const [x, y, hh, str] of u.texts) s += `<text x="${X(x)}" y="${Y(y)}" font-size="${hh.toFixed(0)}">${esc(str)}</text>`;
    s += '</g>';
  }
  s += `<g stroke="#d42a3c" stroke-width="${(2.6 * k).toFixed(1)}" stroke-linecap="round">`;
  for (const sg of Object.values(P.segs)) { const A = P.nodes[sg.a], B = P.nodes[sg.b]; s += `<line x1="${X(A.x)}" y1="${Y(A.y)}" x2="${X(B.x)}" y2="${Y(B.y)}"/>`; }
  s += `</g><g font-family="sans-serif" font-size="${(9 * k).toFixed(0)}" fill="#111">`;
  if (RES.ok) for (const sg of Object.values(P.segs)) {
    const r = RES.segs[sg.id]; if (!r) continue;
    const A = P.nodes[sg.a], B = P.nodes[sg.b];
    if (Math.hypot(B.x - A.x, B.y - A.y) < 60 * k) continue;
    let ang = -Math.atan2(B.y - A.y, B.x - A.x) * 180 / Math.PI; if (ang > 90 || ang <= -90) ang += 180;
    const mx = X((A.x + B.x) / 2), my = Y((A.y + B.y) / 2);
    s += `<text x="${mx}" y="${my}" dy="${(-4 * k).toFixed(0)}" text-anchor="middle" transform="rotate(${ang.toFixed(1)} ${mx} ${my})">${esc(r.size)}</text>`;
  }
  for (const n of Object.values(P.nodes)) {
    if (n.kind === 'junction') continue;
    const x = +X(n.x), y = +Y(n.y);
    if (n.kind === 'terminal') s += `<rect x="${(x - 14 * k).toFixed(0)}" y="${(y - 5 * k).toFixed(0)}" width="${(28 * k).toFixed(0)}" height="${(10 * k).toFixed(0)}" fill="#fff" stroke="#111" stroke-width="${(1.2 * k).toFixed(1)}"/>`;
    else s += `<rect x="${(x - 12 * k).toFixed(0)}" y="${(y - 12 * k).toFixed(0)}" width="${(24 * k).toFixed(0)}" height="${(24 * k).toFixed(0)}" fill="#d42a3c"/>`;
    s += `<text x="${x}" y="${(y + 22 * k).toFixed(0)}" text-anchor="middle" font-weight="600">${esc(n.name || n.id)}</text>`;
  }
  P.issues.forEach((q, i) => {
    const x = +X(q.x), y = +Y(q.y);
    s += `<circle cx="${x}" cy="${(y - 16 * k).toFixed(0)}" r="${(10 * k).toFixed(0)}" fill="${q.status === 'closed' ? '#9aa0aa' : '#b86e00'}"/><text x="${x}" y="${(y - 12.5 * k).toFixed(0)}" text-anchor="middle" fill="#fff" font-weight="700">${i + 1}</text>`;
  });
  return s + '</g></svg>';
}
function reportBody() {
  const d = new Date().toLocaleDateString(LOC[lang]);
  let h = `<h1>${esc(P.name)}</h1><p class="note">${esc(t('r_sub', P.supply_temp_c, P.return_temp_c))} · ${esc(d)} · OpenTGA ${VERSION}</p>`;
  const I = P.info, rows = [['pi_number', I.number], ['pi_client', I.client], ['pi_address', I.address], ['pi_planner', I.planner], ['pi_author', I.author],
    ['pi_date', I.date ? new Date(I.date + 'T12:00:00').toLocaleDateString(LOC[lang]) : ''], ['pi_te', `${fmt(I.theta_e, 1)} °C`]].filter(r => r[1]);
  h += `<table class="stamp"><tbody>${rows.map(([k, v]) => `<tr><td>${esc(t(k))}</td><td>${esc(v)}</td></tr>`).join('')}</tbody></table>`;
  h += planSVG();
  h += `<h2>${esc(t('r_summary'))}</h2><table><tbody>`;
  const ok = RES.ok && RES.index;
  h += `<tr><td>${esc(t('k_load'))}</td><td>${fmt(RES.qTotal / 1000, 2)} kW</td></tr>`;
  if (ok) h += `<tr><td>${esc(t('k_flow'))}</td><td>${fmt(RES.volLH, 0)} l/h</td></tr><tr><td>${esc(t('k_pump'))}</td><td>${fmt(RES.pumpPa)} Pa · ${fmt(RES.headM, 2)} m</td></tr><tr><td>${esc(t('r_index'))}</td><td>${esc(P.nodes[RES.index].name || RES.index)}</td></tr>`;
  h += '</tbody></table>';
  if (RES.issues.length) h += `<p class="note">${RES.issues.map(i => esc(issueText(i))).join('<br>')}</p>`;
  if (RES.ok) {
    h += `<h2>${esc(t('r_pipes'))}</h2><table><thead><tr><th>${esc(t('c_seg'))}</th><th>${esc(t('s_mat'))}</th><th>${esc(t('c_dim'))}</th><th>L m</th><th>l/h</th><th>v m/s</th><th>R Pa/m</th><th>ζ</th><th>Δp Pa</th></tr></thead><tbody>`;
    for (const sid of RES.segOrder) { const r = RES.segs[sid]; h += `<tr><td>${esc(sid)}</td><td>${esc(matName(P.segs[sid].material))}</td><td>${esc(r.size)}</td><td>${fmt(r.L, 2)}</td><td>${fmt(r.lh, 0)}</td><td>${fmt(r.v, 2)}</td><td>${fmt(r.r, 0)}</td><td>${fmt(r.zeta, 1)}</td><td>${fmt(r.dp)}</td></tr>`; }
    h += `</tbody></table><h2>${esc(t('r_terms'))}</h2><table><thead><tr><th>${esc(t('c_term'))}</th><th>Q W</th><th>l/h</th><th>Δp Pa</th><th>${esc(t('c_throttle'))} Pa</th></tr></thead><tbody>`;
    for (const id in RES.terms) { const tr = RES.terms[id]; h += `<tr class="${RES.index === id ? 'idx' : ''}"><td>${esc(P.nodes[id].name || id)}</td><td>${fmt(tr.q)}</td><td>${fmt(tr.lh, 0)}</td><td>${fmt(tr.pathPa)}</td><td>${RES.index === id ? esc(t('idx_tag')) : fmt(tr.excess)}</td></tr>`; }
    h += '</tbody></table>';
  }
  const b = bomData();
  h += `<h2>${esc(t('tab_bom'))}</h2><table><thead><tr><th>${esc(t('s_mat'))}</th><th>${esc(t('c_dim'))}</th><th>${esc(t('c_count'))}</th><th>${esc(t('c_len'))}</th></tr></thead><tbody>`;
  for (const r of b.rows) h += `<tr><td>${esc(matName(r.mat))}</td><td>${esc(r.size)}</td><td>${fmt(r.n)}</td><td>${fmt(r.len, 2)} m</td></tr>`;
  for (const k of ['elbow_90', 'elbow_45', 'tee', 'cross', 'reducer']) if (b.fit[k] && !partsInfo()) h += `<tr><td>${esc(t('f_' + k))}</td><td></td><td>${fmt(b.fit[k])}</td><td></td></tr>`;
  h += '</tbody></table>';
  for (const sec of sysSummary()) if (sec.rows.length) { h += `<h2>${esc(t(sec.key))}</h2><table class="kv"><tbody>`; for (const [l, v] of sec.rows) h += `<tr><td>${esc(l)}</td><td>${esc(v)}</td></tr>`; h += '</tbody></table>'; }
  const sb = sysBom();
  h += stationReportHtml();
  if (sb.lines.length) { h += `<h2>${esc(t('bom_sys'))}</h2><table><thead><tr><th>${esc(t('c_sys'))}</th><th>${esc(t('c_dim'))}</th><th>${esc(t('c_len'))}</th></tr></thead><tbody>`; for (const l of sb.lines) h += `<tr><td>${esc(t('sy_' + l.sys))}</td><td>${esc(l.label)}</td><td>${fmt(l.len, 1)} m</td></tr>`; h += '</tbody></table>'; }
  if (sb.comps.length) { h += `<h2>${esc(t('bom_comp'))}</h2><table><thead><tr><th>${esc(t('c_sys'))}</th><th>${esc(t('bom_dev'))}</th><th>${esc(t('c_count'))}</th></tr></thead><tbody>`; for (const c of sb.comps) h += `<tr><td>${esc(t('ly_' + c.sys))}</td><td style="text-align:left;white-space:normal">${esc(c.txt)}</td><td>${fmt(c.n)}</td></tr>`; h += '</tbody></table>'; }
  if (P.issues.length) {
    h += `<h2>${esc(t('tab_iss'))}</h2><table><thead><tr><th>#</th><th>${esc(t('is_title'))}</th><th>${esc(t('is_status'))}</th><th>${esc(t('is_author'))}</th></tr></thead><tbody>`;
    P.issues.forEach((q, i) => { h += `<tr><td>${i + 1}</td><td style="text-align:left;white-space:normal">${esc(q.title)}${q.desc ? `<br><span class="note">${esc(q.desc)}</span>` : ''}</td><td>${esc(t(q.status === 'open' ? 'is_open' : 'is_closed'))}</td><td>${esc(q.author)}</td></tr>`; });
    h += '</tbody></table>';
  }
  if (arch()) h += `<h1>${esc(t('ar_list'))}</h1><p class="note">${esc(arch().file)}</p>` + archTable(false);
  if (SYS && SYS.vent && SYS.vent.calc) h += `<h1>${esc(t('vc_title'))}</h1>` + ventCalcHtml(false);
  h += `<p class="note">${esc(t('r_disclaimer'))}</p>`;
  return h;
}
const reportDoc = () => `<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(P.name)} – OpenTGA</title><style>body{margin:0;background:#fff}${REPORT_CSS}</style></head><body><div class="rep">${reportBody()}</div></body></html>`;
async function doPrint() {
  $('#printArea').innerHTML = `<style>${REPORT_CSS}</style><div class="rep">${reportBody()}</div>`;
  try {
    if (DESK && DESK.window) await DESK.window.print();
    else if (!IN_CLAUDE) window.print();
    else saveFile(`${fileBase()}_${t('report_file')}.html`, reportDoc());
  } catch (e) { toast(t('print_fail')); }
}
function updatePrintItem() { $('#printItem').hidden = IN_CLAUDE && !(DESK && DESK.window); }

// DXF underlay import (ASCII DXF: LINE, LWPOLYLINE, POLYLINE, CIRCLE, ARC, ELLIPSE, TEXT, MTEXT, INSERT)
function parseDXF(text) {
  if (text.startsWith('AutoCAD Binary DXF')) throw new Error(t('dxf_binary'));
  const ln = text.split(/\r\n|\r|\n/), ents = [];
  let cur = null;
  for (let i = 0; i + 1 < ln.length; i += 2) {
    const code = parseInt(ln[i], 10);
    if (Number.isNaN(code)) { i -= 1; continue; }
    const val = ln[i + 1].trim();
    if (code === 0) { cur = { type: val, g: [] }; ents.push(cur); } else if (cur) cur.g.push([code, val]);
  }
  const gv = (e, c, d) => { for (const p of e.g) if (p[0] === c) return p[1]; return d; };
  const gn = (e, c, d = 0) => num(gv(e, c, d), d);
  let sec = null, blk = null, insunits = 0;
  const blocks = {}, model = [];
  for (const e of ents) {
    if (e.type === 'SECTION') {
      sec = gv(e, 2);
      if (sec === 'HEADER') { const g = e.g; for (let k = 0; k < g.length; k++) if (g[k][0] === 9 && g[k][1] === '$INSUNITS') { const v = g.slice(k + 1).find(q => q[0] === 70); if (v) insunits = parseInt(v[1], 10); } }
      continue;
    }
    if (e.type === 'ENDSEC') { sec = null; continue; }
    if (sec === 'BLOCKS') {
      if (e.type === 'BLOCK') blk = { name: gv(e, 2, ''), bx: gn(e, 10), by: gn(e, 20), ents: [] };
      else if (e.type === 'ENDBLK') { if (blk) blocks[blk.name] = blk; blk = null; }
      else if (blk) blk.ents.push(e);
    } else if (sec === 'ENTITIES') model.push(e);
  }
  const unit = { 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000 }[insunits] || 1;
  const polys = [], texts = [], MAX = 400000;
  let count = 0, truncated = false;
  const tf = (M, x, y) => [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]];
  const mul = (A, B) => [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3], A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]];
  const out = pts => { if (pts.length >= 4) { if (count > MAX) { truncated = true; return; } polys.push(pts.map(v => v * unit)); count += pts.length / 2; } };
  const arcPts = (M, cx, cy, r, a1, a2) => {
    if (!(r > 0)) return;
    if (a2 <= a1) a2 += 360;
    const n = clamp(Math.ceil((a2 - a1) / 10), 4, 72), pts = [];
    for (let i = 0; i <= n; i++) { const a = (a1 + (a2 - a1) * i / n) * Math.PI / 180, q = tf(M, cx + r * Math.cos(a), cy + r * Math.sin(a)); pts.push(q[0], q[1]); }
    out(pts);
  };
  const clean = s => s.replace(/\\U\+([0-9A-Fa-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\[PpNn~]/g, ' ')
    .replace(/\\[A-Za-z][^;\\{}]*;/g, '').replace(/\\[LlOoKk]/g, '').replace(/[{}]/g, '').replace(/%%[cC]/g, 'Ø').replace(/%%[dD]/g, '°').replace(/%%[pP]/g, '±').trim();
  const emit = (list, M, depth) => {
    for (let k = 0; k < list.length; k++) {
      const e = list[k];
      if (gv(e, 67) === '1') { while (k + 1 < list.length && ['VERTEX', 'SEQEND', 'ATTRIB'].includes(list[k + 1].type)) k++; continue; }
      switch (e.type) {
        case 'LINE': { const a = tf(M, gn(e, 10), gn(e, 20)), b = tf(M, gn(e, 11), gn(e, 21)); out([a[0], a[1], b[0], b[1]]); break; }
        case 'LWPOLYLINE': {
          const xs = e.g.filter(q => q[0] === 10).map(q => num(q[1])), ys = e.g.filter(q => q[0] === 20).map(q => num(q[1])), pts = [];
          for (let i = 0; i < Math.min(xs.length, ys.length); i++) { const q = tf(M, xs[i], ys[i]); pts.push(q[0], q[1]); }
          if ((gn(e, 70) & 1) && pts.length >= 4) pts.push(pts[0], pts[1]);
          out(pts); break;
        }
        case 'POLYLINE': {
          const flags = gn(e, 70), pts = [];
          while (k + 1 < list.length && list[k + 1].type === 'VERTEX') { k++; const v = list[k]; if (gn(v, 70) & 16) continue; const q = tf(M, gn(v, 10), gn(v, 20)); pts.push(q[0], q[1]); }
          if (k + 1 < list.length && list[k + 1].type === 'SEQEND') k++;
          if (flags & (16 | 64)) break;
          if ((flags & 1) && pts.length >= 4) pts.push(pts[0], pts[1]);
          out(pts); break;
        }
        case 'CIRCLE': arcPts(M, gn(e, 10), gn(e, 20), gn(e, 40), 0, 360); break;
        case 'ARC': arcPts(M, gn(e, 10), gn(e, 20), gn(e, 40), gn(e, 50), gn(e, 51)); break;
        case 'ELLIPSE': {
          const cx = gn(e, 10), cy = gn(e, 20), mx = gn(e, 11), my = gn(e, 21), ra = gn(e, 40, 1);
          let t1 = gn(e, 41, 0), t2 = gn(e, 42, Math.PI * 2); if (t2 <= t1) t2 += Math.PI * 2;
          const n = clamp(Math.ceil((t2 - t1) / 0.15), 8, 96), pts = [];
          for (let i = 0; i <= n; i++) { const a = t1 + (t2 - t1) * i / n, q = tf(M, cx + mx * Math.cos(a) - ra * my * Math.sin(a), cy + my * Math.cos(a) + ra * mx * Math.sin(a)); pts.push(q[0], q[1]); }
          out(pts); break;
        }
        case 'TEXT': case 'MTEXT': {
          if (texts.length >= 6000) break;
          const raw = e.type === 'TEXT' ? gv(e, 1, '') : e.g.filter(q => q[0] === 3).map(q => q[1]).join('') + gv(e, 1, '');
          const s = clean(raw); if (!s) break;
          const q = tf(M, gn(e, 10), gn(e, 20)), sc = Math.hypot(M[0], M[1]);
          const rot = (e.type === 'TEXT' ? gn(e, 50) * Math.PI / 180 : gn(e, 50)) + Math.atan2(M[1], M[0]);
          texts.push([q[0] * unit, q[1] * unit, gn(e, 40, 250) * sc * unit, s.slice(0, 80), rot]);
          break;
        }
        case 'INSERT': {
          const b = blocks[gv(e, 2, '')];
          if (b && depth < 8) {
            const sx = gn(e, 41, 1) || 1, sy = gn(e, 42, 1) || 1, r = gn(e, 50) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
            emit(b.ents, mul(M, mul([c * sx, s * sx, -s * sy, c * sy, gn(e, 10), gn(e, 20)], [1, 0, 0, 1, -b.bx, -b.by])), depth + 1);
          }
          while (k + 1 < list.length && (list[k + 1].type === 'ATTRIB' || list[k + 1].type === 'SEQEND')) k++;
          break;
        }
        default: break;
      }
    }
  };
  emit(model, [1, 0, 0, 1, 0, 0], 0);
  return { polys, texts, unit, truncated };
}
function importUnderlay(text, name) {
  const r = parseDXF(text);
  if (!r.polys.length && !r.texts.length) throw new Error(t('dxf_empty'));
  const bb = bboxOf(r.polys, r.texts);
  if (!Object.keys(P.nodes).length) P.origin = { x: Math.floor(bb[0] / 1000) * 1000, y: Math.floor(bb[1] / 1000) * 1000 };
  const ox = P.origin.x, oy = P.origin.y;
  const polys = r.polys.map(a => a.map((v, i) => Math.round(v - (i % 2 ? oy : ox))));
  const texts = r.texts.map(([x, y, h, s, rot]) => [Math.round(x - ox), Math.round(y - oy), Math.round(h), s, rot]);
  P.underlay = { name: String(name).slice(0, 120), unit: r.unit, visible: true, opacity: 0.85, polys, texts, bbox: bboxOf(polys, texts) };
  uPath = null; uDirty = true;
  commit(); fit();
  toast(r.truncated ? t('dxf_trunc') : t('dxf_ok', fmt(polys.length)), 4000);
}
function rescaleUnderlay(newUnit) {
  const u = P.underlay; if (!u || newUnit === u.unit) return;
  const k = newUnit / u.unit, o = P.origin;
  const absX = x => (x + o.x) * k, absY = y => (y + o.y) * k;
  let polys = u.polys.map(a => a.map((v, i) => (i % 2 ? absY(v) : absX(v))));
  let texts = u.texts.map(([x, y, h, s, r]) => [absX(x), absY(y), h * k, s, r]);
  let no = o;
  if (!Object.keys(P.nodes).length) { const bb = bboxOf(polys, texts); no = { x: Math.floor(bb[0] / 1000) * 1000, y: Math.floor(bb[1] / 1000) * 1000 }; }
  polys = polys.map(a => a.map((v, i) => Math.round(v - (i % 2 ? no.y : no.x))));
  texts = texts.map(([x, y, h, s, r]) => [Math.round(x - no.x), Math.round(y - no.y), Math.round(h), s, r]);
  P.origin = no; Object.assign(u, { unit: newUnit, polys, texts, bbox: bboxOf(polys, texts) });
  uPath = null; fit();
}
function decodeText(buf) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { return new TextDecoder('windows-1252').decode(buf); }
}
async function openFile(f) {
  if (/\.ifc$/i.test(f.name)) { importIfc(f); return; }
  try {
    const text = decodeText(await f.arrayBuffer());
    if (/\.dxf$/i.test(f.name)) { importUnderlay(text, f.name); return; }
    const p = fromFile(JSON.parse(text));
    pushUndo(true);
    P = p; resetSeq(); sel = null; drawStart = null; uPath = null; uDirty = true;
    updateDrawbar(); commit(); fit(); if (V3) requestAnimationFrame(() => V3.fit()); archRestore(); toast(t('opened', f.name));
  } catch (err) { toast(`${t('err_open')}: ${err && err.message ? err.message : err}`, 5000); }
}
$('#fileIn').addEventListener('change', e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) openFile(f); });
stage.addEventListener('dragover', e => { e.preventDefault(); });
stage.addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) openFile(f); });

// ---------------- actions ----------------
function act(a, el) {
  if (/^ck/.test(a) && chkAct(a)) return;
  hideMenu();
  switch (a) {
    case 'simon': setSim(true); break;
    case 'wintool': setTool('window'); if (isNarrow()) $('#app').classList.remove('sheet'); toast(t('win_place'), 3000); break;
    case 'delwin': pushUndo(); P.building.windows = P.building.windows.filter(w => w.id !== el.dataset.wid); commit(); break;
    case 'ventauto': { const B = P.building; pushUndo(); const D = ventApply(B); commit(); toast(t('vc_done', fmt(D.q), SYS && SYS.vent ? SYS.vent.dn : '–', SYS && SYS.vent ? fmt(SYS.vent.dpExt) : '–'), 6000); break; }
    case 'ventcalc': ventCalcOpen(); break;
    case 'addfloor': {
      pushUndo(); const top = floors()[floors().length - 1]; let k = P.building.floors.length, id;
      do { id = 'F' + k++; } while (P.building.floors.some(f => f.id === id));
      P.building.floors.push({ id, name: `${t('h_floor')} ${P.building.floors.length}`, elev: top.elev + top.height, height: top.height });
      commit(); break;
    }
    case 'delfloor': {
      const id = el.dataset.fid; if (P.building.floors.length < 2) break;
      pushUndo(); P.building.floors = P.building.floors.filter(f => f.id !== id);
      const gone = new Set(P.building.rooms.filter(r => r.floor === id).map(r => r.id));
      P.building.rooms = P.building.rooms.filter(r => !gone.has(r.id)); P.building.windows = P.building.windows.filter(w => !gone.has(w.room));
      if (floorId === id) floorId = floors()[0].id;
      commit(); break;
    }
    case 'editcons': consModal(el.dataset.cons); break;
    case 'showfound': openModal(t('h_found'), `<div style="max-width:900px">${foundationSVG()}</div><p class="note">${esc(t('found_note'))}</p>`, [{ label: t('close'), fn: closeModal }]); $('#modal .card').style.width = 'min(980px,100%)'; break;
    case 'new': newProjectWizard(); break;
    case 'archive': archiveProject(); break;
    case 'bcf': exportBCF(); break;
    case 'issuetool': setTool('issue'); if (isNarrow()) $('#app').classList.remove('sheet'); toast(t('iss_place'), 3000); break;
    case 'demo': pushUndo(true); P = demoProject(); resetSeq(); sel = null; drawStart = null; uPath = null; uDirty = true; updateDrawbar(); commit(); fit(); break;
    case 'open': $('#fileIn').accept = '.json,application/json'; $('#fileIn').click(); break;
    case 'ifcin': $('#fileIn').accept = '.ifc'; $('#fileIn').click(); break;
    case 'heat': heatOpen(); break;
    case 'heatroom': if (sel && sel.t === 'ar') heatOpen(sel.id); break;
    case 'arlist': archListOpen(); break;
    case 'artypes': archTypesOpen(); break;
    case 'exlist': exListOpen(); break;
    case 'artype': if (sel && sel.t === 'ae') select({ t: 'at', id: arKey(arch().els[sel.id]) }); break;
    case 'arhide': if (sel && sel.t === 'ae') { opts.arHide = { ...(opts.arHide || {}), [arch().els[sel.id].k]: true }; LS.set('otga_opts', JSON.stringify(opts)); select(null); } break;
    case 'arfocus': if (sel && sel.t === 'ae') { const e = arch().els[sel.id]; if (floorId !== arch().levels[e.lv].id) { const s = sel; setFloor(arch().levels[e.lv].id); sel = s; updatePanel(); } endSection(); if (viewMode === '2d') setView(isNarrow() ? '3d' : 'split'); centerOn(...e.c); requestAnimationFrame(() => requestAnimationFrame(() => { if (V3) V3.focus(e.c[0], e.c[1], (e.z[0] + e.z[1]) / 2, clamp(Math.max(...e.s) / 1000 * 2.2, 5, 40)); })); } break;
    case 'dxfin': $('#fileIn').accept = '.dxf'; $('#fileIn').click(); break;
    case 'save': saveFile(`${fileBase()}.opentga.json`, JSON.stringify(toFile(true, true))); break;
    case 'dxf': saveFile(`${fileBase()}.dxf`, dxfExport()); break;
    case 'csv': saveFile(`${fileBase()}.csv`, csvExport()); break;
    case 'report': saveFile(`${fileBase()}_${t('report_file')}.html`, reportDoc()); break;
    case 'print': doPrint(); break;
    case 'matall': pushUndo(); for (const s of Object.values(P.segs)) { s.material = P.criteria.default_material; s.size = null; } commit(); toast(t('mat_done')); break;
    case 'delete': deleteSel(); break;
    case 'deselect': select(null); break;
    case 'eqauto': if (sel && sel.t === 'eq') { pushUndo(); delete P.building.equip[sel.k]; commit(); } break;
    case 'addstair': { // half-turn stair in the selected hall: 16 risers, 260 mm going, against the room's west and north walls
      const r = sel && sel.t === 'r' && P.building.rooms.find(q => q.id === sel.id); if (!r) break;
      const wd = Math.min(1800, r.x1 - r.x0), ln = Math.min(2720, r.y1 - r.y0);
      pushUndo(); P.building.stairs = P.building.stairs || [];
      let k = 1; while (P.building.stairs.some(q => q.id === 'T' + k)) k++;
      P.building.stairs.push({ id: 'T' + k, floor: r.floor, type: 'U', x0: r.x0, y0: r.y1 - ln, x1: r.x0 + wd, y1: r.y1, open: 'S', first: 'L', w: Math.floor((wd - 60) / 2), going: 260 });
      sel = { t: 'st', id: 'T' + k }; commit(); break;
    }
    case 'heatload': if (sel && sel.t === 'n') heatLoadModal(sel.id); break;
    case 'secview': if (sel && sel.t === 'sec') showSection((P.building.sections || []).find(q => q.id === sel.id)); break;
    case 'secoff': endSection(); break;
    case 'captool': setTool('capture'); toast(t('cap_hint'), 4000); break;
    case 'gaeb': saveFile(`${fileBase()}.X83`, gaebExport()); break;
    case 'uremove': P.underlay = null; uPath = null; uDirty = true; commit(); break;
    default: break;
  }
}

// ---------------- wiring ----------------
$$('.tool[data-tool]').forEach(b => b.addEventListener('click', () => { setTool(b.dataset.tool); if (b.dataset.tool === 'capture') toast(t('cap_hint'), 4000); if (b.dataset.tool === 'section') toast(t('sec_hint'), 4000); }));
$('#delBtn').onclick = deleteSel;
$('#fitBtn').onclick = fit;
$('#sheetBtn').onclick = () => $('#app').classList.toggle('sheet');
$('#undoBtn').onclick = undo;
$('#redoBtn').onclick = redo;
$('#helpBtn').onclick = showHelp;
// the fire simulator lies beside OpenTGA in the Windows program
if (/^(127\.0\.0\.1|localhost)$/.test(location.hostname)) { $('#fireBtn').hidden = false; $('#fireBtn').onclick = () => { location.href = '/sim/'; }; }
$('#finishBtn').onclick = finishDraw;
$('#orthoChip').onclick = toggleOrtho;
$('#orthoSt').onclick = toggleOrtho;
$('#emptyDemo').onclick = () => act('demo');
$('#emptyDxf').onclick = () => act('dxfin');
$('#labelSt').onclick = () => { opts.labels = !opts.labels; LS.set('otga_opts', JSON.stringify(opts)); $('#labelSt').classList.toggle('on', opts.labels); render(); };
$('#colorSel').onchange = e => { opts.color = e.target.value; LS.set('otga_opts', JSON.stringify(opts)); updateLegend(); render(); if (V3) V3.invalidate(); };
$('#snapSel').onchange = e => { pushUndo(); P.criteria.snap_mm = num(e.target.value, 0); commit(); };
$('#lang').onchange = e => { lang = e.target.value; LS.set('otga_lang', lang); applyI18n(); fillFxType(); updateLegend(); recalc(); updatePanel(); render(); };
function fillFxType() {
  if (!FIXTURES[fxTool]) fxTool = 'wc';
  $('#fxType').innerHTML = Object.keys(FIXTURES).map(k => `<option value="${k}"${k === fxTool ? ' selected' : ''}>${esc(fxName(k))}</option>`).join('');
}
$('#fxType').onchange = e => { fxTool = FIXTURES[e.target.value] ? e.target.value : 'wc'; LS.set('otga_fx', fxTool); };
function updateLegend() {
  const lg = $('#legend');
  if (simOn) {
    lg.hidden = false;
    lg.innerHTML = `<span>${esc(t('sim_room'))}</span>` + [14, 17, 20, 23, 26].map(v => `<span><i style="background:${tempColor(v)}"></i>${v}</span>`).join('') + ' °C';
    return;
  }
  lg.hidden = opts.color !== 'vel';
  if (!lg.hidden) lg.innerHTML = `<span>v / v<sub>max</sub></span>` + [[0.3, '< 60 %'], [0.75, '60–90 %'], [0.95, '90–100 %'], [1.3, '> 100 %']].map(([r, l]) => `<span><i style="background:${velColor(r)}"></i>${l}</span>`).join('');
}
function updateEmpty() { $('#empty').hidden = !!(Object.keys(P.nodes).length || (P.underlay && P.underlay.polys.length) || P.arch); }
new ResizeObserver(() => { resize(); if (V3) V3.render(); }).observe(stage);
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', readColors);
new MutationObserver(readColors).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
$('#installBtn').onclick = async () => {
  try { const r = await DESK.install.request(); if (r === 'installed') { $('#installBtn').hidden = true; toast(t('installed')); } }
  catch (e) { toast(t('install_fail')); }
};
function appIcon() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); g.scale(8, 8);
  g.fillStyle = '#1d2027'; g.beginPath(); g.roundRect ? g.roundRect(1, 1, 30, 30, 7) : g.rect(1, 1, 30, 30); g.fill();
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = '#ff5d63'; g.lineWidth = 3; g.stroke(new Path2D('M6 23h8V9h12'));
  g.strokeStyle = '#e8eaef'; g.lineWidth = 1.8; g.strokeRect(18, 18, 9, 7);
  g.fillStyle = '#e8eaef'; g.beginPath(); g.arc(14, 9, 2.4, 0, 7); g.fill();
  return c.toDataURL('image/png');
}
if (IN_CLAUDE) {
  window.claude.use('downloads').then(d => { DL = d; }).catch(() => {});
  window.claude.use('desktop').then(async d => {
    DESK = d; updatePrintItem();
    if (!d) return;
    if (d.window) { try { await d.app.dock.setIcon(appIcon()); } catch (e) { /* ignore */ } }
    else if (d.install) { try { if ((await d.install.state()) === 'available') $('#installBtn').hidden = false; } catch (e) { /* ignore */ } }
  }).catch(() => {});
}

// ---------------- construction editor ----------------
function consModal(kind) {
  const B = P.building, L = B.cons[kind].layers.map(l => l.slice());
  const mats = Object.entries(MATERIALS);
  const body = () => {
    const u = consU(kind, { layers: L });
    let h = `<p class="note">${esc(t('cons_note'))}</p><table class="t hl-tbl"><thead><tr><th style="text-align:left">${esc(t('cons_mat'))}</th><th>λ</th><th>d mm</th><th>R</th><th></th></tr></thead><tbody>`;
    L.forEach(([m, d], i) => {
      const mat = MATERIALS[m];
      h += `<tr><td><select data-ci="${i}" data-cf="m">${mats.map(([k, v]) => `<option value="${k}"${k === m ? ' selected' : ''}>${esc(v.name[LI[lang]])}</option>`).join('')}</select></td><td>${fmt(mat.l, 3)}</td><td><input data-ci="${i}" data-cf="d" inputmode="decimal" value="${fnum(d)}" style="width:64px"></td><td>${fmt(d / 1000 / mat.l, 3)}</td><td><button class="btn" data-cdel="${i}">−</button></td></tr>`;
    });
    h += `</tbody></table><div class="btnrow"><button class="btn" id="cAdd">+ ${esc(t('cons_layer'))}</button></div>`;
    h += `<div style="margin-top:10px">${consSVG(kind, L)}</div>`;
    h += `<div style="margin-top:10px">${ro(t('cons_rsi'), `${fmt(CONS_KINDS[kind].rsi, 2)} + ${fmt(CONS_KINDS[kind].rse, 2)} m²K/W`)}${ro('R_T', `${fmt(u.R, 3)} m²K/W`)}${ro('U = 1 / R_T', `${fmt(u.U, 3)} W/(m²K)`, 'hl')}</div>`;
    return h;
  };
  const mount = () => { $('#mBody').innerHTML = body(); };
  openModal(`${t('cons_' + kind)}: ${t('cons_title')}`, '', [
    { label: t('cancel'), fn: closeModal },
    { label: t('ok'), cls: 'pri', fn: () => { if (!L.length) { toast(t('bad_number')); return; } pushUndo(); B.cons[kind] = { layers: L.map(l => [l[0], l[1]]) }; closeModal(); commit(); } },
  ]);
  mount();
  const mb = $('#mBody');
  mb.onchange = e => { const el = e.target, i = +el.dataset.ci; if (!(i >= 0)) return; if (el.dataset.cf === 'm') L[i][0] = el.value; else { const v = parseNum(el.value); if (v > 0 && v < 2000) L[i][1] = v; } mount(); };
  mb.onclick = e => { if (e.target.id === 'cAdd') { L.push(['eps', 100]); mount(); } else if (e.target.dataset.cdel) { L.splice(+e.target.dataset.cdel, 1); mount(); } };
}

// ---------------- simulation runner and timeline ----------------
let simTimer = 0, lastPanelT = 0, last3D = 0;
function scheduleSim() { clearTimeout(simTimer); simTimer = setTimeout(runSim, 250); }
function runSim() {
  if (!P.building.rooms.length) { SIM = null; updateSimbar(); return; }
  SIM = simulate(P, P.building, simOpt); simDirty = false;
  simT = clamp(simT, 0, SIM.days * 86400);
  updateSimbar(); render(); if (V3) V3.invalidate(); if (activeTab === 'sim' || (sel && sel.t === 'r')) updatePanel();
}
function setSim(on) {
  if (on && !P.building.rooms.length) { toast(t('sim_norooms'), 4000); on = false; }
  simOn = on; if (!on) simPlay = false;
  $('#simBtn').classList.toggle('on', on); $('#simbar').hidden = !on;
  if (on && (simDirty || !SIM)) runSim();
  if (on && activeTab !== 'sim' && !isNarrow()) activeTab = 'sim';
  updateSimbar(); render(); if (V3) V3.invalidate(); updatePanel(); updateLegend();
}
function updateSimbar() {
  if (!SIM) return;
  const max = SIM.days * 86400, F = simFrame();
  const sl = $('#simSlider'); sl.max = String(max); sl.value = String(Math.round(simT));
  $('#simTime').textContent = hhmm(simT);
  $('#simInfo').textContent = F ? `${t('sim_out')} ${fmt(F.tO, 1)} °C · ${F.Ts != null ? `${t('p_tv')} ${fmt(F.Ts, 0)} °C · ${fmt(F.Q / 1000, 1)} kW` : t('sim_off')}` : '';
  $('#simPlay').textContent = simPlay ? '❚❚' : '▶';
}
function simTick(ts) {
  if (simPlay && SIM && simOn) {
    const dtR = Math.min(0.1, (ts - (simTick.last || ts)) / 1000), max = SIM.days * 86400;
    simT += dtR * simSpeed;
    if (simT >= max) { simT = max; simPlay = false; }
    updateSimbar(); render();
    if (V3 && ts - last3D > 90) { V3.invalidate(); last3D = ts; }
    if (ts - lastPanelT > 300 && (activeTab === 'sim' || (sel && sel.t === 'r'))) { updatePanel(); lastPanelT = ts; }
  }
  simTick.last = ts;
  requestAnimationFrame(simTick);
}
requestAnimationFrame(simTick);
$('#simBtn').onclick = () => setSim(!simOn);
$('#simPlay').onclick = () => { if (!SIM) return; if (simT >= SIM.days * 86400) simT = 0; simPlay = !simPlay; updateSimbar(); };
$('#simSlider').addEventListener('input', e => { simT = num(e.target.value); simPlay = false; updateSimbar(); render(); if (V3) V3.invalidate(); if (activeTab === 'sim' || (sel && sel.t === 'r')) updatePanel(); });
$('#simSpeed').onchange = e => { simSpeed = num(e.target.value, 3600); };
$('#simClose').onclick = () => setSim(false);

// ---------------- floors ----------------
function setFloor(id) {
  if (id !== 'SITE' && !P.building.floors.some(f => f.id === id)) return;
  if (id === 'SITE' !== siteMode()) requestAnimationFrame(fit);
  floorId = id; LS.set('otga_floor', id); roomStart = null;
  if (sel && sel.t === 'r') { const r = P.building.rooms.find(q => q.id === sel.id); if (r && r.floor !== id) sel = null; }
  renderFloorSw(); updateDrawbar(); render(); if (V3) V3.invalidate(); updatePanel();
}
function renderFloorSw() {
  const el = $('#floorSw'), fl = floors();
  if (floorId !== 'SITE' && !P.building.floors.some(f => f.id === floorId)) floorId = fl[0].id;
  const html = fl.slice().reverse().map(f => `<button data-fl="${esc(f.id)}" class="${f.id === floorId ? 'on' : ''}" title="${esc(f.name)} ${fmt(f.elev / 1000, 2)} m">${esc(f.name)}</button>`).join('')
    + (P.building.rooms.length ? `<button data-fl="SITE" class="${floorId === 'SITE' ? 'on' : ''}" title="${esc(t('si_title'))}">${esc(t('si_short'))}</button>` : '');
  if (el.innerHTML !== html) el.innerHTML = html;
}
$('#floorSw').addEventListener('click', e => { const b = e.target.closest('[data-fl]'); if (b) setFloor(b.dataset.fl); });

// ---------------- 3D view and view modes ----------------
const glCanvas = $('#gl');
let arOpenV = 0; const archTick = () => { arOpenV++; };
// ---------------- borders between plan, 3D and side panel can be moved ----------------
{
  const R = document.documentElement.style, store = (k, v) => LS.set(k, v == null ? '' : String(v)), redo = () => { resize(); if (V3) V3.render(); };
  const sp = parseFloat(LS.get('otga_split')), sw = parseFloat(LS.get('otga_side')); if (sp >= 10 && sp <= 90) R.setProperty('--split', sp + '%'); if (sw >= 240) R.setProperty('--sidew', `min(${sw}px,75vw)`);
  const drag = (id, move, reset) => { const h = $(id); let on = false; h.addEventListener('pointerdown', e => { on = true; h.setPointerCapture(e.pointerId); h.classList.add('on'); e.preventDefault(); }); h.addEventListener('pointermove', e => { if (on) { move(e); redo(); } }); const end = () => { on = false; h.classList.remove('on'); }; h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end); h.addEventListener('dblclick', () => { reset(); redo(); }); };
  drag('#spView', e => { const r = stage.getBoundingClientRect(), v = clamp((e.clientX - r.left) / r.width * 100, 12, 88); R.setProperty('--split', v.toFixed(2) + '%'); store('otga_split', v.toFixed(2)); }, () => { R.removeProperty('--split'); store('otga_split', null); });
  drag('#spSide', e => { const v = clamp(window.innerWidth - e.clientX, 260, window.innerWidth * 0.75); R.setProperty('--sidew', `min(${Math.round(v)}px,75vw)`); store('otga_side', Math.round(v)); }, () => { R.removeProperty('--sidew'); store('otga_side', null); });
}
function setView(m) {
  schemeClose(); stationClose();
  if (isNarrow() && m === 'split') m = '3d';
  viewMode = m; LS.set('otga_view', m);
  stage.classList.toggle('v3d', m === '3d'); stage.classList.toggle('vsplit', m === 'split');
  $$('#viewSw button').forEach(b => b.classList.toggle('on', b.dataset.view === m));
  if (m !== '2d' && !V3) {
    V3 = View3D(glCanvas, {
      model: () => ({ P, RES, COL, sel, index: RES && RES.ok ? RES.index : null, walls: opts.walls, BG, floorId,
        F: simFrame(), act: activeSegsOf(simFrame()), tempColor, windowSpots, wallSegs, simRooms: SIM ? SIM.rooms : [],
        WL, openingsOf, openingBox, matColor, xray: !!opts.xray, showRoof: !!opts.roof,
        arch: arch(), arSee, arSel: arSelSet(), arOpens: arch() ? arch().openings.map((o, i) => archOpen(i)) : [], arOpenV: arOpenV + exPhase(), exMesh, exSee, exHid: exPhase() === 'b' ? exHid() : null, exShut: exPhase() === 'b' ? exShut() : null, exPhase: exPhase(), sys: SYS, layers: opts.layers, SYSCOL, layerOf: LAYER_OF, FIXTURES, tga: !!opts.tga, real: opts.real !== false, netMat: netMat(), marks: chkMarks(), marks: chkMarks(), lay: layerOn, segLayer, eqLayer, FS, siteOn: !!P.building.rooms.length,
        warnSegs: new Set(CLR.flatMap(c => [c.a, c.b])), colorOf: r => (opts.color === 'vel' && r ? velColor(r.v / P.criteria.v_max).match(/\d+/g).map(v => v / 255) : null) }),
      visible: () => viewMode !== '2d',
      pick: s => { if (!s && arch() && !arch().els.length) toast(t('ar_old'), 7000); select(s); },
      hover: (s, x, y) => tipShow(s, glCanvas, x, y),
      overlay: draw3DLabels,
    });
    if (!V3) { toast(t('gl_fail'), 5000); viewMode = '2d'; stage.classList.remove('v3d', 'vsplit'); return; }
    requestAnimationFrame(() => V3.fit());
  }
  if (m === '2d') endSection();
  requestAnimationFrame(() => { resize(); if (V3) V3.render(); });
}
$$('#viewSw button[data-view]').forEach(b => b.addEventListener('click', () => setView(b.dataset.view)));
/** material of most pipes of the heating net: decides which fittings are installed */
function netMat() { const c = {}; for (const s of Object.values(P.segs)) c[s.material] = (c[s.material] || 0) + 1; return Object.keys(c).sort((a, b) => c[b] - c[a])[0] || 'copper'; }
function update3Dtools() { $('#realBtn').classList.toggle('on', opts.real !== false); $('#roofBtn').classList.toggle('on', !!opts.roof); $('#xrayBtn').classList.toggle('on', !!opts.xray); $('#tgaBtn').classList.toggle('on', !!opts.tga); }
$('#realBtn').onclick = () => { opts.real = opts.real === false; LS.set('otga_opts', JSON.stringify(opts)); update3Dtools(); if (V3) V3.invalidate(); };
$('#tgaBtn').onclick = () => { opts.tga = !opts.tga; LS.set('otga_opts', JSON.stringify(opts)); update3Dtools(); if (V3) V3.invalidate(); };
// names of fixtures and plant next to the objects in the 3D view
/** compass in the 3D window: turns with the camera */
function compass3D(g, w, h) {
  const c = V3.camera(), n = num(P.building.site.north, 0) * Math.PI / 180, nx = Math.sin(n), ny = Math.cos(n), k = Math.max(0.35, Math.sin(c.pitch)), x = w - 46, y = h - 52, r = 24, pr = (a, b) => [x + (-Math.sin(c.yaw) * a + Math.cos(c.yaw) * b) * r, y + (Math.cos(c.yaw) * a + Math.sin(c.yaw) * b) * r * k];
  g.save(); g.beginPath(); g.ellipse(x, y, r + 5, (r + 5) * k, 0, 0, 7); g.fillStyle = COL.panel; g.globalAlpha = 0.85; g.fill(); g.globalAlpha = 1; g.lineWidth = 1; g.strokeStyle = COL.sub; g.stroke();
  const N = pr(nx, ny), S = pr(-nx, -ny), E = pr(ny * 0.28, -nx * 0.28), W_ = pr(-ny * 0.28, nx * 0.28); g.beginPath(); g.moveTo(...N); g.lineTo(...E); g.lineTo(...W_); g.closePath(); g.fillStyle = '#e0413a'; g.fill(); g.beginPath(); g.moveTo(...S); g.lineTo(...E); g.lineTo(...W_); g.closePath(); g.fillStyle = COL.sub; g.fill();
  g.font = `800 12px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; const T = pr(nx * 1.55, ny * 1.55); g.lineWidth = 4; g.strokeStyle = COL['cv-bg']; g.strokeText('N', ...T); g.fillStyle = COL.ink; g.fillText('N', ...T); g.restore();
}
function draw3DLabels(project, w, h, dpr) {
  const c = $('#glo'), g = c.getContext('2d');
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  if (V3 && !V3.sectionOn()) compass3D(g, w, h);
  if (V3 && V3.sectionOn && V3.sectionOn()) { if (opts.labels && arch()) archSectionLabels(g, project, w, h); return; }
  if (!opts.labels || !SYS) return;
  const fl = floors(), act = activeFloor(), zCut = act === fl[fl.length - 1] ? Infinity : act.elev + act.height;
  const items = [];
  for (const f of P.building.fixtures || []) { const r = P.building.rooms.find(q => q.id === f.room); if (!r || r.floor !== act.id) continue; items.push([f.x, f.y, act.elev + FIXTURES[f.type].ht + 250, fxName(f.type), '#5b6470']); }
  for (const e of SYS.equip) { if (['zul', 'abl', 'grille', 'pit'].includes(e.kind) || e.floor !== act.id) continue; items.push([e.x, e.y, e.z + (e.h || 0) + 150, e.label, '#333a44']); }
  void zCut;
  g.font = `600 11px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'bottom';
  const placed = [];
  for (const [x, y, z, txt, col] of items) {
    const p = project(x, y, z); if (!p || p[0] < 0 || p[1] < 0 || p[0] > w || p[1] > h) continue;
    const tw = g.measureText(txt).width + 8;
    if (placed.some(q => Math.abs(q[0] - p[0]) < (q[2] + tw) / 2 && Math.abs(q[1] - p[1]) < 15)) continue;
    placed.push([p[0], p[1], tw]);
    g.fillStyle = 'rgba(255,255,255,0.82)'; g.fillRect(p[0] - tw / 2, p[1] - 15, tw, 15); g.fillStyle = col; g.fillText(txt, p[0], p[1] - 2);
  }
}
$('#roofBtn').onclick = () => { opts.roof = !opts.roof; LS.set('otga_opts', JSON.stringify(opts)); update3Dtools(); if (V3) V3.invalidate(); };
$('#xrayBtn').onclick = () => { opts.xray = !opts.xray; LS.set('otga_opts', JSON.stringify(opts)); update3Dtools(); if (V3) V3.invalidate(); };
$('#zIn').addEventListener('change', e => { const v = parseNum(e.target.value); if (Number.isFinite(v) && Math.abs(v) < 1e6) { drawZ = Math.round(v); LS.set('otga_z', String(drawZ)); } e.target.value = fnum(drawZ); });
$('#zIn').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } });
$('#riserBtn').onclick = riserHere;

// ---------------- start ----------------
function init() {
  applyI18n(); fillFxType();
  $('#lang').value = lang;
  $('#labelSt').classList.toggle('on', !!opts.labels);
  $('#colorSel').value = opts.color === 'vel' ? 'vel' : 'system';
  updatePrintItem();
  const saved = LS.get('otga_project');
  if (saved) {
    try {
      const raw = JSON.parse(saved);
      P = fromFile(raw);
      // the sample house saved by an older version is replaced by the current sample (installation zones, fixtures, plant)
      if (raw.building && (!(raw.building.equip && raw.building.equip.board) || !Array.isArray(raw.building.stairs))) {
        const D = demoBuilding({}), same = D.rooms.length === P.building.rooms.length && D.rooms.every(r => P.building.rooms.some(q => q.id === r.id && q.x0 === r.x0 && q.y0 === r.y0 && q.x1 === r.x1 && q.y1 === r.y1));
        if (same) P = demoProject();
      }
      const u = LS.get('otga_underlay');
      if (u) P.underlay = sanitizeUnderlay(JSON.parse(u));
    } catch (e) { P = null; }
  }
  const first = !P;
  if (!P) { P = demoProject(); uDirty = true; }
  resetSeq();
  readColors();
  resize();
  recalc(); setTool('select'); updatePanel(); updateUndo(); updateLegend(); updateEmpty();
  $('#snapSel').value = String(P.criteria.snap_mm);
  $('#zIn').value = fnum(drawZ);
  renderFloorSw();
  update3Dtools();
  setView(viewMode);
  requestAnimationFrame(() => { resize(); fit(); });
  archRestore();
  if (first) { scheduleSave(); setTimeout(() => toast(t('welcome'), 5200), 400); }
  window.__otga = { chkRun, get CHK() { return CHK; }, chkHouse, get P() { return P; }, get sel() { return sel; }, select, showSection, w2s, arch, get RES() { return RES; }, get SYS() { return SYS; }, get V3() { return V3; }, get FS() { return FS; }, get EPLAN() { return EPLAN; }, get opts() { return opts; }, tab(k) { activeTab = k; updatePanel(); }, setFloor, floors, commit, render, gaebExport, captureRoom, s2w, view, w2s, act, setTool, toFile, parseDXF, zipStore, dxfExport, csvExport, reportDoc, select };
}
//@@SCHEMEUI@@
//@@STATIONUI@@
init();
}
