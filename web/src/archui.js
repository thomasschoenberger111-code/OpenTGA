// ===================== architect's model (IFC): import, plan, rooms, demand per room (inside app.js) =====================
// The geometry never changes and is large: it lives in ARCHS by id and in IndexedDB. The project keeps only { id, rooms: { edits } }.
const ARCHS = new Map();
const arch = () => (P && P.arch ? ARCHS.get(P.arch.id) || null : null);
const archDb = mode => new Promise((ok, no) => { const q = indexedDB.open('opentga', 1); q.onupgradeneeded = () => q.result.createObjectStore('arch'); q.onerror = () => no(q.error); q.onsuccess = () => ok(q.result.transaction('arch', mode).objectStore('arch')); });
async function archPut(id, a) { try { const s = await archDb('readwrite'); await new Promise((ok, no) => { const q = s.put(a, id); q.onsuccess = ok; q.onerror = () => no(q.error); }); return true; } catch (e) { return false; } }
async function archGet(id) { try { const s = await archDb('readonly'); return await new Promise((ok, no) => { const q = s.get(id); q.onsuccess = () => ok(q.result || null); q.onerror = () => no(q.error); }); } catch (e) { return null; } }
/** checks a model that comes from a file */
function sanitizeArch(a) {
  if (!a || typeof a !== 'object' || a.v !== 1 || !Array.isArray(a.levels) || !a.levels.length || !Array.isArray(a.rooms) || !Array.isArray(a.mesh)) return null;
  const S = (v, n = 160) => String(v ?? '').slice(0, n), nums = l => (Array.isArray(l) ? l.filter(Number.isFinite) : []), polys = l => (Array.isArray(l) ? l.map(nums) : []), nl = a.levels.length, L = v => clamp(Math.round(num(v)), 0, nl - 1);
  return { v: 1, name: S(a.name), file: S(a.file), num: S(a.num, 40), address: S(a.address), latlon: Array.isArray(a.latlon) && a.latlon.length === 2 && a.latlon.every(Number.isFinite) ? a.latlon : null, date: S(a.date, 10), schema: S(a.schema, 20), dup: num(a.dup), T: Object.fromEntries(['rot', 'ox', 'oy', 'x0', 'y0', 'z0'].map(k => [k, num(a.T && a.T[k])])), dirs: nums(a.dirs), bbox: [0, 1, 2, 3].map(i => num(a.bbox && a.bbox[i])), q: [0, 1, 2, 3].map(i => num(a.q && a.q[i])), tri: nums(a.tri), cnt: Object.fromEntries(Object.entries(a.cnt || {}).slice(0, 40).map(([k, v]) => [S(k, 20), num(v)])),
    levels: a.levels.slice(0, 200).map((l, i) => ({ id: 'F' + i, name: S(l.name, 60), elev: num(l.elev), height: num(l.height, 3000), nhn: num(l.nhn), wall: polys(l.wall), col: polys(l.col), furn: polys(l.furn), stair: polys(l.stair), wallE: nums(l.wallE), colE: nums(l.colE), furnE: nums(l.furnE), stairE: nums(l.stairE) })),
    rooms: a.rooms.map(r => ({ id: S(r.id, 20), lv: L(r.lv), no: S(r.no, 20), A: num(r.A), h: num(r.h, 2.5), V: num(r.V), ext: num(r.ext), win: num(r.win), x: num(r.x), y: num(r.y), poly: nums(r.poly), has: (r.has || []).map(q => S(q, 60)) })),
    openings: (a.openings || []).map(o => ({ k: o.k === 'door' ? 'door' : 'window', lv: L(o.lv), ext: !!o.ext, r: (o.r || []).slice(0, 2).map(q => (q == null ? null : S(q, 20))), x: num(o.x), y: num(o.y), w: num(o.w), d: num(o.d), a: num(o.a), sill: num(o.sill), head: num(o.head) })),
    els: (Array.isArray(a.els) ? a.els : []).map(e => ({ k: S(e.k, 12), f: S(e.f, 80), n: S(e.n, 120), t: S(e.t, 20), g: S(e.g, 30), m: S(e.m, 120), lv: L(e.lv), s: [0, 1, 2].map(i => num(e.s && e.s[i])), z: [0, 1].map(i => num(e.z && e.z[i])), c: [0, 1].map(i => num(e.c && e.c[i])), p: Object.fromEntries(Object.entries(e.p && typeof e.p === 'object' ? e.p : {}).slice(0, 14).map(([k, v]) => [S(k, 40), typeof v === 'number' ? v : S(v, 80)])) })),
    devs: (a.devs || []).map(d => ({ el: Number.isInteger(d.el) ? d.el : -1, k: d.k === 'vent' ? 'vent' : 'rad', name: S(d.name), lv: L(d.lv), x: num(d.x), y: num(d.y), z: num(d.z), w: num(d.w), d: num(d.d), h: num(d.h), a: num(d.a), room: d.room ? S(d.room, 20) : null })),
    ...(a.ex ? { ex: sanitizeEx(a.ex) } : {}),
    mesh: a.mesh.filter(m => typeof m.v === 'string' && typeof m.i === 'string').map(m => ({ k: S(m.k, 12), lv: L(m.lv), c: [0, 1, 2, 3].map(i => clamp(num(m.c && m.c[i], 0.8), 0, 1)), v: m.v, i: m.i, e: nums(m.e) })) };
}
const sanitizeArchRef = r => (r && typeof r.id === 'string' && r.id ? { id: r.id.slice(0, 60), ...(r.heat && typeof r.heat === 'object' ? { heat: Object.fromEntries(Object.entries(r.heat).filter(([k, v]) => (HEAT_IN.includes(k) && Number.isFinite(v)) || (k === 'model' && typeof v === 'boolean'))) } : {}), ...(r.open && typeof r.open === 'object' ? { open: Object.fromEntries(Object.entries(r.open).slice(0, 5000).filter(([, v]) => AR_OPEN.includes(v))) } : {}), rooms: Object.fromEntries(Object.entries(r.rooms && typeof r.rooms === 'object' ? r.rooms : {}).slice(0, 5000).map(([k, v]) => [k.slice(0, 20), { ...(v.name != null ? { name: String(v.name).slice(0, 60) } : {}), ...(USES.includes(v.use) ? { use: v.use } : {}), ...(Number.isFinite(v.pers) ? { pers: clamp(v.pers, 0, 5000) } : {}), ...(Number.isFinite(v.ti) ? { ti: clamp(v.ti, 5, 35) } : {}) }])) } : null);

// ---------- what a room is and what it needs
/** first guess of the use from the furniture, the devices and the shape; the planner confirms or changes it */
function archGuess(a, r) {
  const has = q => r.has.some(n => q.test(n)), dv = a.devs.filter(d => d.room === r.id && d.k === 'vent'), kita = /kita|kinder|krippe|garderobe|wickel/i.test(a.name + ' ' + a.rooms.map(q => q.has.join()).join());
  if (has(/treppe|stair/i)) return 'hall'; if (has(/wickel/i)) return 'bath'; if (has(/küche|kitchen/i) && r.A < 45) return 'kitchen';
  if (dv.length) return kita ? 'kita' : 'class'; if (has(/garderobe|sitzbank/i)) return 'hall'; if (r.A > 80 && r.poly.length > 40) return 'hall';
  if (r.poly.length >= 34 && r.A < 16) return 'wc'; if (!r.win) return r.A >= 18 ? 'hall' : 'store'; return 'other';
}
const VENT_NONE = ['hall', 'store', 'tech'];
/** demand of every room: air (DIN EN 16798-1), heat load (rough), with the assumptions used */
function archRooms() {
  const a = arch(); if (!a) return [];
  const B = P.building, cat = VENT_CAT[B.vent.cat] ? B.vent.cat : 'II', [qp, qa] = VENT_CAT[cat];
  const key = JSON.stringify([P.arch, B.site.te, B.site.tm, B.vent, B.cons, lang]); if (archRC && archRC.a === a && archRC.key === key) return archRC.R;
  const R = a.rooms.map(r => {
    const e = P.arch.rooms[r.id] || {}, use = e.use || archGuess(a, r), dens = (VENT_USE[use] || VENT_USE.other)[0], wet = ['wc', 'bath', 'kitchen'].includes(use), pers = e.pers != null ? e.pers : VENT_NONE.includes(use) || wet ? 0 : dens ? Math.max(1, Math.round(r.A / dens)) : 0;
    const q = wet ? Math.max(60, Math.ceil(r.A * 11 / 5) * 5) : VENT_NONE.includes(use) && !pers ? 0 : Math.ceil((pers * qp + r.A * qa) / 5) * 5;
    const ti = e.ti != null ? e.ti : use === 'bath' ? 24 : ['kita'].includes(use) ? 22 : ['hall', 'store', 'tech'].includes(use) ? 18 : 20, dv = a.devs.filter(d => d.room === r.id);
    return { ...r, name: e.name || t('use_' + use), use, sure: !!e.use, pers, q, wet, ti, mech: B.vent.system === 'mech', own: dv.some(d => d.k === 'vent'), co2: pers && q && !wet ? 420 + pers * 20e3 / q : null, rad: dv.filter(d => d.k === 'rad'), vent: dv.filter(d => d.k === 'vent') };
  });
  const H = heatRooms(a, heatEdgesOf(a), R, heatCfg()); for (const r of R) { r.hl = H[r.id]; r.hT = r.hl.T; r.hV = r.hl.V; r.heat = r.hl.total; }
  archRC = { a, key, R }; return R;
}
let archRC = null;
const archRoom = id => archRooms().find(r => r.id === id) || null;

// ---------- plan
let archPaths = null; // { id, lv: [{ wall, col, furn, stair, rooms: Map }] }
function archPath(a) {
  if (archPaths && archPaths.a === a) return archPaths.lv;
  const mk = (l, close) => { const p = new Path2D(); for (const q of l) { p.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 2) p.lineTo(q[i], q[i + 1]); if (close) p.closePath(); } return p; };
  archPaths = { a, lv: a.levels.map((l, k) => ({ wall: mk(l.wall, 1), col: mk(l.col, 1), furn: mk(l.furn), stair: mk(l.stair), rooms: a.rooms.filter(r => r.lv === k).map(r => [r.id, mk([r.poly], 1)]) })) }; return archPaths.lv;
}
const archLv = () => { const a = arch(), f = activeFloor(); return a ? a.levels.findIndex(l => l.id === f.id) : -1; };
const ARCH_COL = { kita: '#f2c14e', class: '#f2c14e', hall: '#b9c2cc', wc: '#6fb7e9', bath: '#6fb7e9', kitchen: '#e58f65', store: '#c7b299', tech: '#a7a2c9', office: '#8cc084', meeting: '#8cc084' };
function drawArch() {
  const a = arch(), k = archLv(); if (!a || k < 0 || !layerOn('a_wall')) return;
  const L = archPath(a)[k], RS = archRooms().filter(r => r.lv === k), by = Object.fromEntries(RS.map(r => [r.id, r])), px = 1 / view.scale;
  ctx.save(); ctx.setTransform(DPR * view.scale, 0, 0, -DPR * view.scale, DPR * (W / 2 - view.cx * view.scale), DPR * (H / 2 + view.cy * view.scale));
  const bst = exPhase() === 'b', kp = exHid(), shut = exShut(); if (bst) { const q = new Path2D(); a.levels[k].wall.forEach((w, i) => { if (kp.has(a.levels[k].wallE[i])) return; q.moveTo(w[0], w[1]); for (let j = 2; j < w.length; j += 2) q.lineTo(w[j], w[j + 1]); q.closePath(); }); L.wallB = q; }
  if (!bst) for (const [id, p] of L.rooms) { const on = sel && sel.t === 'ar' && sel.id === id; ctx.globalAlpha = on ? 0.45 : 0.16; ctx.fillStyle = on ? COL.sel : ARCH_COL[by[id].use] || '#9fb3c8'; ctx.fill(p); }
  ctx.globalAlpha = 0.55; ctx.lineWidth = px; ctx.strokeStyle = COL.sub; if (arSee('furn') && !bst) ctx.stroke(L.furn); if (arSee('stair')) { if (!bst) ctx.stroke(L.stair); else { const l = a.levels[k]; ctx.beginPath(); l.stair.forEach((q, i) => { if (kp.has(l.stairE[i])) return; ctx.moveTo(q[0], q[1]); for (let j = 2; j < q.length; j += 2) ctx.lineTo(q[j], q[j + 1]); }); ctx.stroke(); } }
  if (arSee('wall')) { ctx.globalAlpha = 0.72; ctx.fillStyle = COL.ink; ctx.fill(bst ? L.wallB : L.wall); ctx.globalAlpha = 1; ctx.lineWidth = 1.2 * px; ctx.strokeStyle = COL.ink; ctx.stroke(bst ? L.wallB : L.wall); } ctx.globalAlpha = 1;
  if (arSee('column')) { ctx.fillStyle = '#b5622b'; ctx.fill(L.col); }
  // openings: glass line in outside walls, clear width in inside walls
  a.openings.forEach((o, i) => { if (o.lv !== k || (bst && (!o.ext || shut.has(i)))) return; const kd = archOpen(i), C = Math.cos(o.a), S = Math.sin(o.a), at = (u, v) => [o.x + u * C - v * S, o.y + u * S + v * C]; ctx.strokeStyle = o.ext ? '#2f80c2' : COL.ink;
    if (kd === 'win') { if (!arSee('window')) return; for (const v of [-0.12, 0.12]) { ctx.beginPath(); ctx.moveTo(...at(-o.w / 2, o.d * v)); ctx.lineTo(...at(o.w / 2, o.d * v)); ctx.lineWidth = 1.4 * px; ctx.stroke(); } return; }
    if (kd === 'pass') { ctx.beginPath(); ctx.moveTo(...at(-o.w / 2, 0)); ctx.lineTo(...at(o.w / 2, 0)); ctx.lineWidth = px; ctx.setLineDash([4 * px, 3 * px]); ctx.stroke(); ctx.setLineDash([]); return; }
    if (!arSee('door')) return; // leaf and swing
    for (const f of archLeaves(o, i)) { const h = f.hinge, e = f.side, r = f.w; ctx.beginPath(); ctx.moveTo(...at(h, e * o.d / 2)); ctx.lineTo(...at(h, e * (o.d / 2 + r))); ctx.lineWidth = 2.4 * px; ctx.stroke(); ctx.beginPath(); for (let q = 0; q <= 14; q++) { const w = q / 14 * Math.PI / 2, p = at(h + f.dir * r * Math.sin(w), e * (o.d / 2 + r * Math.cos(w))); q ? ctx.lineTo(...p) : ctx.moveTo(...p); } ctx.lineWidth = 0.8 * px; ctx.stroke(); } });
  ctx.setLineDash([]); ctx.lineWidth = 1.2 * px;
  if (exPhase() === 'n') for (const d of a.devs) if (d.lv === k && arSee(d.k) && layerOn(d.k === 'rad' ? 'h_rad' : 'l_unit')) { const C = Math.cos(d.a), S = Math.sin(d.a), q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [d.x + u * d.w / 2 * C - v * d.d / 2 * S, d.y + u * d.w / 2 * S + v * d.d / 2 * C]); ctx.beginPath(); q.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); ctx.closePath(); ctx.fillStyle = d.k === 'rad' ? '#d42a3c' : '#3fa0e8'; ctx.globalAlpha = 0.85; ctx.fill(); if (d.k === 'vent') { ctx.moveTo(...q[0]); ctx.lineTo(...q[2]); ctx.moveTo(...q[1]); ctx.lineTo(...q[3]); } ctx.strokeStyle = COL.ink; ctx.stroke(); ctx.globalAlpha = 1; }
  // the selected part or all parts of the selected type
  const on = arSelSet(); if (on) { const l = a.levels[k]; ctx.fillStyle = COL.sel; ctx.strokeStyle = COL.sel; ctx.lineWidth = 3 * px;
    for (const c of ['wall', 'col', 'furn', 'stair']) { const p = new Path2D(); let n = 0; (l[c + 'E'] || []).forEach((e, i) => { if (!on.has(e)) return; const q = l[c][i]; n++; p.moveTo(q[0], q[1]); for (let j = 2; j < q.length; j += 2) p.lineTo(q[j], q[j + 1]); }); if (n) { if (c !== 'stair') ctx.fill(p); ctx.stroke(p); } }
    for (const d of a.devs) if (d.lv === k && on.has(d.el)) { ctx.beginPath(); devRing(d).forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); ctx.closePath(); ctx.fill(); ctx.stroke(); } }
  if (sel && sel.t === 'ao' && a.openings[sel.id] && a.openings[sel.id].lv === k) { const o = a.openings[sel.id], C = Math.cos(o.a) * o.w / 2, S = Math.sin(o.a) * o.w / 2; ctx.beginPath(); ctx.moveTo(o.x - C, o.y - S); ctx.lineTo(o.x + C, o.y + S); ctx.lineWidth = Math.max(6 * px, o.d * 0.6); ctx.strokeStyle = COL.sel; ctx.globalAlpha = 0.8; ctx.stroke(); }
  drawExist(); ctx.restore(); drawExistText();
  if (opts.labels && layerOn('a_stamp') && !bst) for (const r of RS) { const [x, y] = w2s(r.x, r.y), s = Math.sqrt(r.A) * 1000 * view.scale; if (s < 34 || x < -60 || y < -40 || x > W + 60 || y > H + 40) continue; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const big = s > 78;
    htext(r.no, x, y - (big ? 14 : 0), COL.ink, `700 ${big ? 12 : 10}px ${FONT}`, 'force'); if (big) { htext(s > 110 ? `${r.name}${r.sure || (P.arch.rooms[r.id] || {}).name ? '' : ' ?'}` : `${fmt(r.A, 1)} m²`, x, y + 1, COL.ink, `11px ${FONT}`); if (s > 110) htext(`${fmt(r.A, 1)} m²${r.q ? ` · ${fmt(r.q)} m³/h` : ''}`, x, y + 15, COL.sub, `11px ${FONT}`); } }
}
const AR_OPEN = ['door', 'pass', 'win'];
/** kind of an opening: chosen by the planner, else by its size (inside openings wider than 2.3 m or without lintel are passages) */
function archOpen(i) { const a = arch(), o = a.openings[i], e = P.arch.open && P.arch.open[i]; if (e) return e; if (o.k === 'window') return o.ext ? 'win' : 'pass'; return !o.ext && (o.w > 2300 || o.head > 2700) ? 'pass' : 'door'; }
/** door leaves: hinge along the opening, side of the swing (into the smaller room, outside doors open outwards) */
function archLeaves(o) { const a = arch(), A = id => (id === 'out' || id == null ? 0 : (a.rooms.find(r => r.id === id) || {}).A || 0), side = o.r[0] === 'out' ? 1 : o.r[1] === 'out' ? -1 : A(o.r[0]) <= A(o.r[1]) ? 1 : -1; return o.w > 1450 ? [{ hinge: -o.w / 2, dir: 1, side, w: o.w / 2 }, { hinge: o.w / 2, dir: -1, side, w: o.w / 2 }] : [{ hinge: -o.w / 2, dir: 1, side, w: o.w }]; }
const devRing = d => { const C = Math.cos(d.a), S = Math.sin(d.a); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [d.x + u * d.w / 2 * C - v * d.d / 2 * S, d.y + u * d.w / 2 * S + v * d.d / 2 * C]); };
const inRing = (p, x, y) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > y) !== (p[j + 1] > y) && x < (p[j] - p[i]) * (y - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
/** the part under the pointer: devices, columns, openings, walls, furniture, stairs; the room comes last */
function hitArch(sx, sy) {
  const a = arch(), k = archLv(); if (!a || k < 0) return null; const [x, y] = s2w(sx, sy), l = a.levels[k], tol = 5 / view.scale, bst = exPhase() === 'b', kp = exHid(), ax = hitExist(x, y, k); if (ax) return ax;
  if (a.els.length) {
    if (exPhase() === 'n') for (const d of a.devs) if (d.lv === k && d.el >= 0 && arSee(d.k)) { const C = Math.cos(d.a), S = Math.sin(d.a), u = (x - d.x) * C + (y - d.y) * S, v = -(x - d.x) * S + (y - d.y) * C; if (Math.abs(u) < d.w / 2 + tol / 2 && Math.abs(v) < d.d / 2 + tol) return { t: 'ae', id: d.el }; }
    for (const c of ['col', 'wall']) if (arSee(c === 'col' ? 'column' : c)) { if (c === 'wall') { const i = a.openings.findIndex((o, i) => { if (o.lv !== k || (bst && (!o.ext || exShut().has(i)))) return false; const C = Math.cos(o.a), S = Math.sin(o.a); return Math.abs((x - o.x) * C + (y - o.y) * S) < o.w / 2 && Math.abs(-(x - o.x) * S + (y - o.y) * C) < Math.max(o.d / 2, tol); }); if (i >= 0) return { t: 'ao', id: i }; } for (let i = 0; i < l[c].length; i++) if (l[c + 'E'][i] != null && (!bst || !kp.has(l[c + 'E'][i])) && inRing(l[c][i], x, y)) return { t: 'ae', id: l[c + 'E'][i] }; }
    if (arSee('furn') && !bst) for (let i = 0; i < l.furn.length; i++) { const q = l.furn[i]; for (let j = 0; j + 3 < q.length; j += 2) { const dx = q[j + 2] - q[j], dy = q[j + 3] - q[j + 1], L2 = dx * dx + dy * dy || 1, u = clamp(((x - q[j]) * dx + (y - q[j + 1]) * dy) / L2, 0, 1); if (Math.hypot(x - q[j] - u * dx, y - q[j + 1] - u * dy) < tol) return { t: 'ae', id: l.furnE[i] }; } }
  }
  const r = bst ? null : hitArchRoom(k, x, y); return r ? { t: 'ar', id: r } : null;
}
function hitArchRoom(k, x, y) {
  const a = arch();
  for (const r of a.rooms) if (r.lv === k) { let c = false; const p = r.poly; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > y) !== (p[j + 1] > y) && x < (p[j] - p[i]) * (y - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; if (c) return r.id; } return null;
}

// ---------- panels
function paneArchRoom(id) {
  const r = archRoom(id), a = arch(); if (!r) return ''; const ops = a.openings.filter(o => o.r.includes(id)), cnt = (k, e) => ops.filter(o => o.k === k && o.ext === e).length;
  let h = `<h2>${esc(r.no)} · ${esc(r.name)}</h2>` + (r.sure ? '' : `<p class="note">${esc(t('ar_guess'))}</p>`);
  h += fTxt(t('p_name'), 'ar.name', (P.arch.rooms[id] || {}).name || '') + fSel(t('r_use'), 'ar.use', r.use, USES.map(u => [u, t('use_' + u)])) + fIn(t('vc_pers'), 'ar.pers', r.pers, '') + fIn(t('ar_ti'), 'ar.ti', r.ti, '°C');
  h += `<h3>${esc(t('ar_from'))}</h3>` + ro(t('ar_area'), `${fmt(r.A, 2)} m²`) + ro(t('ar_h'), `${fmt(r.h, 2)} m`) + ro(t('ar_vol'), `${fmt(r.V, 1)} m³`) + ro(t('ar_ext'), `${fmt(r.ext, 2)} m`) + ro(t('ar_win'), `${fmt(r.win, 1)} m²`) + ro(t('ar_ops'), `${cnt('door', false) + cnt('door', true)} / ${cnt('window', true) + cnt('window', false)}`);
  const g = {}; for (const d of [...r.rad, ...r.vent]) { const n = d.name.split(':').pop(); g[n] = (g[n] || 0) + 1; } for (const [n, c] of Object.entries(g)) h += ro(n, `${c} ×`); if (r.has.length) h += ro(t('ar_furn'), r.has.join(', '));
  h += `<h3>${esc(t('ar_need'))}</h3>` + ro(r.wet ? t('sy_abl') : t('sy_zul'), `${fmt(r.q)} m³/h`, 'hl') + (r.co2 ? ro('CO₂', `${fmt(r.co2)} ppm`) : '') + ro(t('ar_heat'), `${fmt(r.heat)} W`, 'hl') + ro(t('ar_hsplit'), `${fmt(r.hT)} + ${fmt(r.hV)} W`) + ro(t('ar_spec'), `${fmt(r.heat / Math.max(1, r.A))} W/m²`);
  return h + `<div class="btnrow"><button class="btn pri" data-act="heatroom">${esc(t('hk_how'))}</button></div>`;
}
function paneArch() {
  const a = arch(); if (!P.arch) return `<h3>${esc(t('ar_title'))}</h3><p class="note">${esc(t('ar_none'))}</p><div class="btnrow"><button class="btn" data-act="ifcin">${esc(t('ar_import'))}</button></div>`;
  if (!a) return `<h3>${esc(t('ar_title'))}</h3><p class="note">${esc(t('ar_lost'))}</p><div class="btnrow"><button class="btn pri" data-act="ifcin">${esc(t('ar_import'))}</button></div>`;
  const R = archRooms(), s = f => R.reduce((q, r) => q + f(r), 0);
  let h = `<h3>${esc(t('ar_title'))}</h3>` + ro(t('u_file'), a.file) + ro(t('ar_state'), [a.date, a.schema].filter(Boolean).join(' · ')) + ro(t('ar_rooms'), `${R.length} · ${fmt(s(r => r.A))} m²`) + ro(t('ar_ops'), `${a.openings.filter(o => o.k === 'door').length} / ${a.openings.filter(o => o.k === 'window').length}`) + ro(t('ar_devs'), `${a.devs.filter(d => d.k === 'rad').length} / ${a.devs.filter(d => d.k === 'vent').length}`);
  h += ro(t('sy_zul'), `${fmt(s(r => (r.wet ? 0 : r.q)))} m³/h`) + ro(t('ar_heat'), `${fmt(s(r => r.heat) / 1000, 1)} kW`) + ro(t('ar_unsure'), fmt(R.filter(r => !r.sure).length), R.some(r => !r.sure) ? 'w' : '');
  h += ro(t('ar_zero'), `${fmt(a.T.z0, 2)} m`) + ro(t('ar_rot'), `${fmt(a.T.rot, 2)}°`);
  h += paneExSum();
  h += `<h3>${esc(t('ar_place'))}</h3>` + ro(t('ar_addr'), P.info.address || '–') + fIn(t('si_north'), 'si.north', P.building.site.north || 0, '°') + `<p class="note">${esc(t('ar_north_note'))}${a.latlon && Math.abs(a.latlon[0] - 42.4) < 0.3 && Math.abs(a.latlon[1] + 71.2) < 0.4 ? ' ' + esc(t('ar_boston')) : ''}</p>` + (P.info.address ? `<div class="btnrow"><a class="btn" style="text-decoration:none;display:inline-flex;align-items:center" target="_blank" rel="noopener" href="https://www.openstreetmap.org/search?query=${encodeURIComponent(P.info.address)}">${esc(t('ar_map'))}</a></div>` : '');
  if (a.dup) h += `<p class="note">${esc(t('ar_dup', a.dup))}</p>`; if (!a.cnt.door && !a.cnt.window) h += `<p class="note">${esc(t('ar_nodoor'))}</p>`; if (!a.cnt.space) h += `<p class="note">${esc(t('ar_nospace'))}</p>`;
  return h + `<div class="btnrow"><button class="btn pri" data-act="arlist">${esc(t('ar_list'))}</button><button class="btn" data-act="ifcin">${esc(t('ar_newupd'))}</button></div>` + archParts();
}
const AR_HEAD = () => ['Nr.', t('room'), 'm²', 'h m', 'm³', t('vc_pers'), t('sy_zul') + ' m³/h', t('sy_abl') + ' m³/h', t('ar_heat') + ' W', 'W/m²', t('ar_win') + ' m²', t('ar_radn'), t('ar_ventn')];
const arRow = r => [r.no, r.name + (r.sure ? '' : ' ?'), fmt(r.A, 1), fmt(r.h, 2), fmt(r.V, 0), r.pers ? fmt(r.pers) : '–', r.wet || !r.q ? '–' : fmt(r.q), r.wet ? fmt(r.q) : '–', fmt(r.heat), fmt(r.heat / Math.max(1, r.A)), fmt(r.win, 1), r.rad.length || '–', r.vent.length || '–'];
function archTable(pick) {
  const a = arch(), R = archRooms(); return a.levels.map((l, k) => { const q = R.filter(r => r.lv === k), s = f => fmt(q.reduce((x, r) => x + f(r), 0)); return `<h2 style="font-size:15px;margin:16px 0 4px">${esc(archLevelName(a, k))}</h2><div class="scroll"><table class="t"><thead><tr>${AR_HEAD().map((x, i) => `<th${i < 2 ? ' style="text-align:left"' : ''}>${esc(x)}</th>`).join('')}</tr></thead><tbody>${q.map(r => `<tr${pick ? ` data-ar="${esc(r.id)}" style="cursor:pointer"` : ''}>${arRow(r).map((x, i) => `<td${i < 2 ? ' style="text-align:left"' : ''}>${esc(x)}</td>`).join('')}</tr>`).join('')}<tr class="idx"><td style="text-align:left">Σ</td><td></td><td>${s(r => r.A)}</td><td></td><td>${s(r => r.V)}</td><td>${s(r => r.pers)}</td><td>${s(r => (r.wet ? 0 : r.q))}</td><td>${s(r => (r.wet ? r.q : 0))}</td><td>${s(r => r.heat)}</td><td></td><td>${s(r => r.win)}</td><td>${s(r => r.rad.length)}</td><td>${s(r => r.vent.length)}</td></tr></tbody></table></div>`; }).join('') + `<p class="note">${esc(t('ar_list_note'))}</p>`;
}
function archCsv(q) { const L = ['', q(t('ar_title')), AR_HEAD().map(q).join(';')]; for (const r of archRooms()) L.push(arRow(r).map(q).join(';')); return L; }
function archListOpen() {
  if (!arch()) return; openModal(t('ar_list'), archTable(true), [
    { label: 'CSV', fn: () => { const q = s => '"' + String(s).replace(/"/g, '""') + '"'; saveFile(`${fileBase()}_${t('ar_file')}.csv`, '\ufeff' + archCsv(q).slice(1).join('\r\n') + '\r\n'); } }, { label: t('close'), cls: 'pri', fn: closeModal }], () => $('#modal').classList.remove('wide'));
  $('#modal').classList.add('wide'); $$('#mBody [data-ar]').forEach(el => { el.onclick = () => { const r = arch().rooms.find(q => q.id === el.dataset.ar); closeModal(); setFloor(arch().levels[r.lv].id); centerOn(r.x, r.y); activeTab = 'props'; select({ t: 'ar', id: r.id }); }; });
}
const archLevelName = (a, k) => { const z = a.levels.findIndex(l => l.elev === 0), d = k - Math.max(0, z); return `${d === 0 ? t('fl_eg') : d > 0 ? (d === 1 ? t('fl_og') : t('ar_og', d, d + 1)) : t('ar_ug', -d)}`; };

// ---------- parts of the model
const AR_CLS = ['wall', 'column', 'beam', 'slab', 'roof', 'cover', 'stair', 'rail', 'door', 'window', 'rad', 'vent', 'furn', 'other'];
const arSee = k => !(opts.arHide && opts.arHide[k]);
const arKey = e => e.k + '|' + e.f + '|' + e.n;
/** indices of the selected parts */
let arSetC = null; function arSelSet() { const a = arch(); if (!a || !sel || (sel.t !== 'ae' && sel.t !== 'at' && sel.t !== 'ao' && sel.t !== 'ax')) return null; if (arSetC && arSetC.a === a && arSetC.t === sel.t && arSetC.id === sel.id) return arSetC.s; const s = new Set(); if (sel.t === 'ae') s.add(sel.id); else if (sel.t === 'ao') s.add(1e6 + sel.id); else if (sel.t === 'ax') s.add(2e6 + sel.id); else a.els.forEach((e, i) => { if (arKey(e) === sel.id) s.add(i); }); arSetC = { a, t: sel.t, id: sel.id, s }; return s; }
const arM = z => `${z < 0 ? '−' : z > 0 ? '+' : '±'}${fmt(Math.abs(z) / 1000, 2)} m`;
function paneArchEl(i) {
  const a = arch(), e = a.els[i], d = a.devs.find(q => q.el === i), n = a.els.filter(q => arKey(q) === arKey(e)).length;
  let h = `<h2>${esc(t('ac_' + e.k))}</h2><p class="note">${esc([e.f, e.n].filter(Boolean).join(': '))}</p>` + ro(t('ar_state0'), archLevelName(a, e.lv));
  h += ro(t('ar_len'), `${fmt(e.s[0])} mm`) + ro(e.k === 'wall' ? t('ar_thick') : t('ar_wid'), `${fmt(e.s[1])} mm`) + ro(t('ar_hei'), `${fmt(e.s[2])} mm`) + ro(t('ar_z'), `${arM(e.z[0])} … ${arM(e.z[1])}`);
  if (e.m) h += ro(t('ar_mat'), e.m); if (d && d.room) { const r = archRoom(d.room); if (r) h += ro(t('room'), `${r.no} · ${r.name}`); } h += ro(t('ar_same'), `${fmt(n)}`);
  const p = Object.entries(e.p || {}); if (p.length) h += `<h3>${esc(t('ar_props'))}</h3>` + p.map(([k, v]) => ro(k, typeof v === 'number' ? fmt(v, Number.isInteger(v) ? 0 : 3) : String(v))).join('');
  h += `<h3>IFC</h3>` + (e.t ? ro('Revit-ID', e.t) : '') + (e.g ? ro('GlobalId', e.g) : '');
  return h + `<div class="btnrow"><button class="btn pri" data-act="arfocus">${esc(t('ar_focus'))}</button><button class="btn" data-act="artype">${esc(t('ar_alltype'))}</button><button class="btn" data-act="arhide">${esc(t('ar_hide', t('ac_' + e.k)))}</button></div>`;
}
function paneArchType(key) {
  const a = arch(), L = a.els.filter(e => arKey(e) === key); if (!L.length) return ''; const e = L[0];
  return `<h2>${esc(e.n)}</h2><p class="note">${esc(t('ac_' + e.k))}${e.f ? ' · ' + esc(e.f) : ''}</p>` + ro(t('ar_same'), fmt(L.length), 'hl') + a.levels.map((l, k) => ro(archLevelName(a, k), fmt(L.filter(q => q.lv === k).length))).join('') + (e.m ? ro(t('ar_mat'), e.m) : '') + (e.k === 'wall' ? ro(t('ar_sumlen'), `${fmt(L.reduce((s, q) => s + q.s[0], 0) / 1000, 1)} m`) : '') + `<p class="note">${esc(t('ar_marked'))}</p>`;
}
function paneArchOpening(i) {
  const a = arch(), o = a.openings[i]; if (!o) return ''; const nm = r => (r === 'out' ? t('outside') : r ? (q => (q ? `${q.no} · ${q.name}` : r))(archRoom(r)) : '–');
  const kd = archOpen(i);
  return `<h2>${esc(t('ao_' + kd))}</h2><p class="note">${esc(t('ar_opfound'))}</p>` + fSel(t('ao_kind'), 'ao.k', kd, AR_OPEN.map(k => [k, t('ao_' + k)])) + ro(t('ar_wid'), `${fmt(o.w)} mm`) + ro(t('ar_hei'), `${fmt(o.head - o.sill)} mm`) + ro(t('ar_sill'), `${fmt(o.sill)} mm`) + ro(t('ar_between'), `${nm(o.r[0])} / ${nm(o.r[1])}`);
}
/** what the model consists of, with switches */
function archParts() {
  const a = arch(); if (!a || !a.els.length) return `<p class="note">${esc(t('ar_old'))}</p>`;
  return `<h3>${esc(t('ar_struct'))}</h3><p class="note">${esc(t('ar_struct_note'))}</p>` + AR_CLS.map(k => { const n = k === 'door' || k === 'window' ? a.openings.filter((o, i) => archOpen(i) === (k === 'door' ? 'door' : 'win')).length : a.els.filter(e => e.k === k).length; return n ? `<label class="f"><span>${esc(t('ac_' + k))} · ${fmt(n)}</span><input type="checkbox" data-k="ah.${k}"${arSee(k) ? ' checked' : ''} style="justify-self:end;width:22px;height:22px"></label>` : ''; }).join('') + `<div class="btnrow"><button class="btn" data-act="artypes">${esc(t('ar_types'))}</button></div>`;
}
function archTypesOpen() {
  const a = arch(); if (!a) return; const G = new Map(); for (const e of a.els) { const k = arKey(e); let g = G.get(k); if (!g) G.set(k, g = { e, n: a.levels.map(() => 0) }); g.n[e.lv]++; }
  const R = [...G.entries()].sort(([, p], [, q]) => AR_CLS.indexOf(p.e.k) - AR_CLS.indexOf(q.e.k) || p.e.n.localeCompare(q.e.n, 'de', { numeric: true }));
  openModal(t('ar_types'), `<p class="note">${esc(t('ar_types_note'))}</p><div class="scroll"><table class="t"><thead><tr><th style="text-align:left">${esc(t('ar_cls'))}</th><th style="text-align:left">${esc(t('ar_type'))}</th><th style="text-align:left">${esc(t('ar_mat'))}</th>${a.levels.map((l, k) => `<th>${esc(archLevelName(a, k))}</th>`).join('')}<th>Σ</th></tr></thead><tbody>${R.map(([k, g], i) => `<tr data-at="${i}" style="cursor:pointer"><td style="text-align:left">${esc(t('ac_' + g.e.k))}</td><td style="text-align:left">${esc(g.e.n)}</td><td style="text-align:left">${esc(g.e.m.slice(0, 40))}</td>${g.n.map(n => `<td>${n || '–'}</td>`).join('')}<td>${g.n.reduce((x, y) => x + y, 0)}</td></tr>`).join('')}</tbody></table></div>`, [{ label: t('close'), cls: 'pri', fn: closeModal }], () => $('#modal').classList.remove('wide'));
  $('#modal').classList.add('wide'); $$('#mBody [data-at]').forEach(el => { el.onclick = () => { closeModal(); select({ t: 'at', id: R[+el.dataset.at][0] }); }; });
}
/** labels of the section: levels and the rooms that are cut */
function archSectionLabels(g, project, w, h) {
  const a = arch(), q = SECQ; if (!a || !q) return; const dx = q.b[0] - q.a[0], dy = q.b[1] - q.a[1], L = Math.hypot(dx, dy) || 1, k = q.flip ? -1 : 1, tag = (x, y, s, b, al = 'center') => { g.font = `${b ? 700 : 500} 12px ${FONT}`; g.textAlign = al; g.textBaseline = 'middle'; g.lineWidth = 4; g.strokeStyle = COL['cv-bg']; g.strokeText(s, x, y); g.fillStyle = b ? COL.ink : COL.sub; g.fillText(s, x, y); };
  const left = k > 0 ? q.a : q.b; void left;
  a.levels.forEach((l, i) => { const p = project(q.a[0], q.a[1], l.elev), r = project(q.b[0], q.b[1], l.elev); if (!p || !r) return; tag(Math.max(8, Math.min(p[0], r[0]) - 118), p[1] - 9, `${arM(l.elev)}  ${archLevelName(a, i)}`, true, 'left');
    if (exPhase() === 'b') return; // the names of the model belong to the conversion
    let run = null; const N = Math.ceil(L / 100), end = u => { if (!run) return; const m = (run.u + u) / 2, c = project(q.a[0] + dx * m, q.a[1] + dy * m, l.elev + 1500), e = project(q.a[0] + dx * run.u, q.a[1] + dy * run.u, 0), f = project(q.a[0] + dx * u, q.a[1] + dy * u, 0), R = archRoom(run.id); if (c && e && f && R && Math.abs(e[0] - f[0]) > 26) { tag(c[0], c[1] - 7, R.no, true); if (Math.abs(e[0] - f[0]) > 90) tag(c[0], c[1] + 8, R.name, false); } run = null; };
    for (let s = 0; s <= N; s++) { const u = s / N, id = hitArchRoom(i, q.a[0] + dx * u, q.a[1] + dy * u); if (run && run.id !== id) end(u); if (!run && id) run = { id, u }; } end(1); });
}

// ---------- import
async function unpack64(id) { const s = atob(document.getElementById(id).textContent), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }
let archBusy = false;
async function importIfc(f) {
  if (archBusy) return; archBusy = true; let w = null, stop = false;
  const say = s => { const e = $('#arStep'); if (e) e.textContent = s; };
  openModal(t('ar_import'), `<p><b>${esc(f.name)}</b> · ${fmt(f.size / 1e6, 1)} MB</p><p id="arStep">${esc(t('ar_s_open'))}</p><progress style="width:100%"></progress><p class="note">${esc(t('ar_wait'))}</p>`, [{ label: t('cancel'), fn: closeModal }], () => { stop = true; if (w) w.terminate(); archBusy = false; });
  try {
    const [js, wasm, buf] = await Promise.all([unpack64('ifcjs'), unpack64('ifcwasm'), f.arrayBuffer()]); if (stop) return;
    const url = URL.createObjectURL(new Blob([js], { type: 'text/javascript' })); w = new Worker(url);
    const a = await new Promise((ok, no) => { w.onmessage = e => { const m = e.data; if (m.step) say(t('ar_s_' + m.step)); else if (m.arch) ok(m.arch); else no(new Error(I18N['ar_e_' + m.error] ? t('ar_e_' + m.error) : m.error)); }; w.onerror = e => no(new Error(e.message || 'Worker')); w.postMessage({ buf, wasm, name: f.name }, [buf, wasm]); });
    w.terminate(); w = null; URL.revokeObjectURL(url); if (stop) return;
    const A = sanitizeArch(a); if (P.arch) { archBusy = false; const how = await new Promise(r => openModal(t('ar_import'), `<p>${esc(t('ar_ask', P.name))}</p>`, [{ label: t('ar_new'), fn: () => r('new') }, { label: t('ar_upd'), cls: 'pri', fn: () => r('upd') }], () => r(null))); if (!how) return; closeModal(); if (how === 'upd') { archUpdate(A); toast(t('ar_done', A.levels.length, A.rooms.length, A.openings.length), 7000); return; } }
    archProject(A, f.name); closeModal(); toast(t('ar_done', arch().levels.length, arch().rooms.length, arch().openings.length), 7000);
  } catch (e) { if (!stop) { closeModal(); toast(`${t('err_open')}: ${e && e.message ? e.message : e}`, 7000); } } finally { archBusy = false; }
}
/** a new state of the model in the same project: names and uses of the rooms stay with the place they were given for */
function archUpdate(a) {
  pushUndo(true); const o = arch(), id = uuid(), ed = P.arch.rooms, op0 = P.arch.open || {}, rooms = {}; ARCHS.set(id, a); archPut(id, a).then(ok => { if (!ok) toast(t('ar_nostore'), 8000); });
  const rad = Math.PI / 180, to = (T, x, y) => { const u = x / 1000 + T.x0, v = y / 1000 + T.y0, c = Math.cos(-T.rot * rad), s = Math.sin(-T.rot * rad); return [u * c - v * s + T.ox, u * s + v * c + T.oy]; }, back = (T, x, y) => { const c = Math.cos(T.rot * rad), s = Math.sin(T.rot * rad), u = x - T.ox, v = y - T.oy; return [(u * c - v * s - T.x0) * 1000, (u * s + v * c - T.y0) * 1000]; };
  if (o && o.ex && !a.ex && Math.abs(o.bbox[2] - a.bbox[2]) < 60 && Math.abs(o.bbox[3] - a.bbox[3]) < 60 && ['rot', 'x0', 'y0'].every(q => Math.abs(o.T[q] - a.T[q]) < 0.05)) a.ex = { ...o.ex, hid: [], shut: [] }; P.arch = { ...P.arch, id, rooms, open: {} }; if (o) for (const [i, v] of Object.entries(op0)) { const q = o.openings[i]; if (!q) continue; const [x, y] = back(a.T, ...to(o.T, q.x, q.y)), j = a.openings.findIndex(z => z.lv === q.lv && Math.hypot(z.x - x, z.y - y) < 200); if (j >= 0) P.arch.open[j] = v; } if (o) for (const r of o.rooms) if (ed[r.id]) { const [x, y] = back(a.T, ...to(o.T, r.x, r.y)); const k = a.levels.findIndex(l => Math.abs(l.nhn - o.levels[r.lv].nhn) < 1), n = k < 0 ? null : hitArchRoom(k, x, y); if (n) rooms[n] = ed[r.id]; } if (!o) P.arch.rooms = ed;
  sel = null; P.building.floors = a.levels.map((l, k) => ({ ...(P.building.floors[k] || {}), id: l.id, name: (P.building.floors[k] || {}).name || archLevelName(a, k), elev: l.elev, height: l.height })); commit(); fit(); if (V3) { V3.invalidate(); V3.fit(); }
}
/** a new project on the architect's model */
function archProject(a) {
  pushUndo(true); const id = uuid(); ARCHS.set(id, a); archPut(id, a).then(ok => { if (!ok) toast(t('ar_nostore'), 8000); });
  P = emptyProject(); P.name = a.name || a.file.replace(/\.ifc$/i, ''); P.arch = { id, rooms: {} }; P.info = sanitizeInfo({ number: a.num, address: a.address, theta_e: P.building.site.te });
  const B = P.building; B.floors = a.levels.map((l, k) => ({ id: l.id, name: archLevelName(a, k), elev: l.elev, height: l.height })); B.rooms = []; B.vent = { ...B.vent, system: 'mech', kind: 'use', cat: 'II', hr: B.vent.hr || 0.8 }; B.site.north = -a.T.rot;
  const s = Object.entries(SITES).find(([, v]) => a.address.toLowerCase().includes(v[0].toLowerCase().split(' ')[0])); if (s) { B.site.key = s[0]; B.site.te = s[1][1]; B.site.tm = s[1][2]; P.info.theta_e = s[1][1]; }
  resetSeq(); sel = null; drawStart = null; uPath = null; uDirty = true; activeTab = 'props'; setFloor((a.levels.find(l => l.elev === 0) || a.levels[0]).id); updateDrawbar(); commit(); fit(); if (V3) requestAnimationFrame(() => V3.fit());
}
/** model that belongs to a stored project */
async function archRestore() { if (!P.arch || ARCHS.has(P.arch.id)) return; const id = P.arch.id, a = sanitizeArch(await archGet(id)); if (a && P.arch && P.arch.id === id) { ARCHS.set(id, a); updatePanel(); render(); updateEmpty(); fit(); if (V3) { V3.invalidate(); V3.fit(); } } }
