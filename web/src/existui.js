// ===================== existing building inside the architect's model (inside app.js) =====================
// a.ex holds what older drawings show: pipes, ducts, devices, walls and rooms as built, and the lines of the conversion plan.
// Three states: 'b' as built · 'u' conversion with the services that are there, new and demolished parts · 'n' the architect's model alone.
const EX_SYS = { hv: ['x_heat', '#d42a3c'], hr: ['x_heat', '#2f6fdb'], gas: ['x_heat', '#d99a00'], rad: ['x_rad', '#c8323f'], dev: ['x_dev', '#4a5fd0'], zu: ['x_vent', '#3f9fe8'], ab: ['x_vent', '#d9a21b'], au: ['x_vent', '#37b24d'], fo: ['x_vent', '#b5783c'], sd: ['x_vent', '#19a5b4'], kw: ['x_water', '#2e9e4f'], sw: ['x_waste', '#96562a'], sg: ['x_ground', '#96562a'], rg: ['x_ground', '#1f6fb5'] };
const EX_W0 = 1e5; // number of the first wall as built in the numbering of the parts
function sanitizeEx(x) {
  if (!x || typeof x !== 'object' || !Array.isArray(x.it)) return null; const S = (v, n = 160) => String(v ?? '').slice(0, n), nums = l => (Array.isArray(l) ? l.filter(Number.isFinite) : []), lv = v => clamp(Math.round(num(v)), 0, 199);
  const it = x.it.filter(e => e && EX_SYS[e.y] && 'pdbc'.includes(e.k)).slice(0, 40000).map(e => {
    const o = { y: e.y, k: e.k, lv: lv(e.lv), ...(e.n ? { n: S(e.n) } : {}) };
    if (e.k === 'p') { o.p = nums(e.p); o.d = num(e.d, 15); o.ok = !!e.ok; if (Array.isArray(e.rs)) { o.rs = nums(e.rs).slice(0, 2); o.ex = !!e.ex; } if (o.p.length !== 6) return null; }
    else if (e.k === 'd') { o.p = (Array.isArray(e.p) ? e.p : []).map(nums).filter(q => q.length >= 6); o.z0 = num(e.z0); o.z1 = num(e.z1); if (!o.p.length) return null; }
    else for (const k of ['x', 'yy', 'w', 'd', 'h', 'a', 'z', 'm', 'W']) if (Number.isFinite(e[k])) o[k] = e[k];
    if (e.room) o.room = S(e.room, 20); return o; }).filter(Boolean);
  return { v: 1, it, wall: (x.wall || []).map(w => ({ lv: lv(w.lv), p: nums(w.p).slice(0, 4), t: num(w.t, 100), o: (w.o || []).filter(Array.isArray).map(o => [num(o[0]), num(o[1]), o[2] === 'd' ? 'd' : 'p', num(o[3]), num(o[4])]) })).filter(w => w.p.length === 4), rooms: (x.rooms || []).map(r => ({ lv: lv(r.lv), no: S(r.no, 20), n: S(r.n, 60), ...(['A', 'zu', 'ab'].reduce((o, k) => (Number.isFinite(r[k]) ? { ...o, [k]: r[k] } : o), {})), x: num(r.x), y: num(r.y) })), um: (x.um || []).map(u => ({ lv: lv(u.lv), neu: (u.neu || []).map(nums).filter(q => q.length === 4), ab: (u.ab || []).map(nums).filter(q => q.length === 4) })), hid: nums(x.hid), shut: nums(x.shut), src: (x.src || []).slice(0, 40).map(s => ({ n: S(s.n), d: S(s.d) })), note: S(x.note, 600) };
}
const exOf = () => { const a = arch(); return a && a.ex ? a.ex : null; };
const exPhase = () => (exOf() ? (['b', 'u', 'n'].includes(opts.exPhase) ? opts.exPhase : 'b') : 'n');
const exOn = y => exPhase() !== 'n' && layerOn(EX_SYS[y][0]);
const exColor = e => EX_SYS[e.y][1];
/** parts of the model that were not there: new inside walls, new outside stairs and terraces */
let exHidC = null; const exHid = () => { const x = exOf(); if (!exHidC || exHidC.x !== x) exHidC = { x, s: new Set(x ? x.hid : []), c: new Set(x ? x.shut : []) }; return exHidC.s; };
/** openings that were cut only for the conversion */
const exShut = () => { exHid(); return exHidC.c; };
/** pieces of a wall as built between its openings: [from, to] along the axis */
function exWallRuns(w) { const L = Math.hypot(w.p[2] - w.p[0], w.p[3] - w.p[1]), r = []; let s = 0; for (const o of w.o) { if (o[0] > s) r.push([s, o[0]]); s = Math.max(s, o[1]); } if (L > s) r.push([s, L]); return { L, r }; }
function setPhase(p) { opts.exPhase = p; LS.set('otga_opts', JSON.stringify(opts)); if (sel && ['ax', 'ar', 'ae', 'ao', 'at'].includes(sel.t)) select(null); renderSysSw(); updatePanel(); render(); if (V3) V3.invalidate(); }

// ---------- plan
function drawExist() { // called with the transform of the plan (mm)
  const x = exOf(), k = archLv(), ph = exPhase(); if (!x || k < 0 || ph === 'n') return; const px = 1 / view.scale, dev = (e, c) => { const C = Math.cos(e.a || 0), S = Math.sin(e.a || 0); ctx.beginPath(); if (e.k === 'c') ctx.arc(e.x, e.yy, e.w / 2, 0, 7); else { [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([u, v], i) => { const q = [e.x + u * e.w / 2 * C - v * e.d / 2 * S, e.yy + u * e.w / 2 * S + v * e.d / 2 * C]; i ? ctx.lineTo(...q) : ctx.moveTo(...q); }); ctx.closePath(); } ctx.globalAlpha = 0.75; ctx.fillStyle = c; ctx.fill(); ctx.globalAlpha = 1; ctx.lineWidth = px; ctx.strokeStyle = c; ctx.stroke(); };
  if (ph === 'b' && layerOn('a_wall') && arSee('wall')) for (const w of x.wall) if (w.lv === k) { const { L, r } = exWallRuns(w), ux = (w.p[2] - w.p[0]) / L, uy = (w.p[3] - w.p[1]) / L, at = (s, v) => [w.p[0] + ux * s - uy * v, w.p[1] + uy * s + ux * v], h = w.t / 2;
    ctx.globalAlpha = 0.8; ctx.fillStyle = COL.ink; for (const [a, b] of r) { ctx.beginPath(); [at(a, -h), at(b, -h), at(b, h), at(a, h)].forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); ctx.fill(); } ctx.globalAlpha = 1; ctx.strokeStyle = COL.ink;
    for (const [a, b, kd, hg, sd] of w.o) if (kd === 'd') { const s0 = hg > 0 ? a : b, dir = hg > 0 ? 1 : -1, R = b - a; ctx.beginPath(); ctx.moveTo(...at(s0, sd * h)); ctx.lineTo(...at(s0, sd * (h + R))); ctx.lineWidth = 2 * px; ctx.stroke(); ctx.beginPath(); for (let i = 0; i <= 12; i++) { const q = i / 12 * Math.PI / 2, p = at(s0 + dir * R * Math.sin(q), sd * (h + R * Math.cos(q))); i ? ctx.lineTo(...p) : ctx.moveTo(...p); } ctx.lineWidth = 0.7 * px; ctx.stroke(); } }
  if (ph === 'b' && layerOn('a_wall') && arSee('wall')) for (const i of exShut()) { const o = arch().openings[i]; if (!o || o.lv !== k) continue; const C = Math.cos(o.a), S = Math.sin(o.a); ctx.beginPath(); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([u, v], j) => { const q = [o.x + u * o.w / 2 * C - v * o.d / 2 * S, o.y + u * o.w / 2 * S + v * o.d / 2 * C]; j ? ctx.lineTo(...q) : ctx.moveTo(...q); }); ctx.globalAlpha = 0.72; ctx.fillStyle = COL.ink; ctx.fill(); ctx.globalAlpha = 1; }
  if (ph === 'u' && layerOn('x_um')) for (const u of x.um) if (u.lv === k) for (const [l, c, w] of [[u.ab, '#d9b100', 2.2], [u.neu, '#e02020', 1.3]]) { ctx.beginPath(); for (const q of l) { ctx.moveTo(q[0], q[1]); ctx.lineTo(q[2], q[3]); } ctx.strokeStyle = c; ctx.lineWidth = w * px; ctx.stroke(); }
  const s = sel && sel.t === 'ax' ? sel.id : -1;
  for (const pass of ['g', 'd', 'p', 'b']) x.it.forEach((e, i) => { if (e.lv !== k || !exOn(e.y)) return; const gr = e.y === 'sg' || e.y === 'rg'; if ((pass === 'g') !== gr || (!gr && (e.k === 'c' ? 'b' : e.k) !== pass)) return; const on = i === s, c = on ? COL.sel : exColor(e);
    if (e.k === 'p') { const [x0, y0, , x1, y1] = e.p; if (Math.hypot(x1 - x0, y1 - y0) < 20) { ctx.beginPath(); ctx.arc(x0, y0, Math.max(3.2 * px, e.d * 0.7), 0, 7); ctx.fillStyle = COL['cv-bg']; ctx.fill(); ctx.lineWidth = 1.4 * px; ctx.strokeStyle = c; ctx.stroke(); return; } ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineWidth = Math.max((on ? 4 : e.d >= 40 ? 2.4 : 1.5) * px, gr ? e.d * 0.9 : e.d); ctx.strokeStyle = c; ctx.globalAlpha = gr && !on ? 0.75 : 1; if (gr) ctx.setLineDash([260, 110]); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; }
    else if (e.k === 'd') { const p = new Path2D(); for (const q of e.p) { p.moveTo(q[0], q[1]); for (let j = 2; j < q.length; j += 2) p.lineTo(q[j], q[j + 1]); p.closePath(); } ctx.globalAlpha = 0.6; ctx.fillStyle = c; ctx.fill(p, 'evenodd'); ctx.globalAlpha = 1; ctx.lineWidth = px; ctx.strokeStyle = c; ctx.stroke(p); }
    else dev(e, c); });
}
/** room stamps as built and pipe sizes */
function drawExistText() {
  const x = exOf(), k = archLv(), ph = exPhase(); if (!x || k < 0 || ph === 'n' || !opts.labels) return;
  if (ph === 'b' && layerOn('a_stamp')) for (const r of x.rooms) { if (r.lv !== k) continue; const [sx, sy] = w2s(r.x, r.y), s = Math.sqrt(r.A || 5) * 1000 * view.scale; if (s < 30 || sx < -60 || sy < -40 || sx > W + 60 || sy > H + 40) continue; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const big = s > 70; htext(r.no, sx, sy - (big ? 14 : 0), COL.ink, `700 ${big ? 12 : 10}px ${FONT}`, 'force'); if (big) { htext(r.n, sx, sy + 1, COL.ink, `11px ${FONT}`); htext([r.A ? `${fmt(r.A, 1)} m²` : '', r.zu || r.ab ? `${fmt(r.zu || r.ab)} m³/h` : ''].filter(Boolean).join(' · '), sx, sy + 15, COL.sub, `11px ${FONT}`); } }
  if (view.scale < 0.055) return; const seen = [];
  x.it.forEach(e => { if (e.k !== 'p' || e.lv !== k || !e.ok || !exOn(e.y) || e.y === 'hr') return; const [x0, y0, , x1, y1] = e.p; if (Math.hypot(x1 - x0, y1 - y0) * view.scale < 60) return; const [sx, sy] = w2s((x0 + x1) / 2, (y0 + y1) / 2); if (sx < 0 || sy < 0 || sx > W || sy > H || seen.some(q => Math.hypot(q[0] - sx, q[1] - sy) < 46)) return; seen.push([sx, sy]); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; htext(exDim(e), sx, sy - 8, exColor(e), `600 10.5px ${FONT}`); });
}
const EX_DA = { 15: '15 × 1', 18: '18 × 1', 22: '22 × 1,2', 28: '28 × 1,2', 35: '35 × 1,5', 42: '42 × 1,5', 54: '54 × 1,5', 64: '64 × 2', 63: '63 × 5,8' };
const exDim = e => (e.y === 'gas' ? '28 × 1,5' : ['sw', 'sg', 'rg'].includes(e.y) ? `DN ${e.d}` : EX_DA[e.d] || `${e.d}`);
const exVert = e => Math.hypot(e.p[3] - e.p[0], e.p[4] - e.p[1]) < 20; // rises and drops: heights are assumed, listed apart
const exLen = e => Math.hypot(e.p[3] - e.p[0], e.p[4] - e.p[1], e.p[5] - e.p[2]);
function hitExist(x, y, k) {
  const q = exOf(); if (!q || exPhase() === 'n') return null; const tol = 6 / view.scale; let b = null;
  q.it.forEach((e, i) => { if (e.lv !== k || !exOn(e.y)) return; let d = 1e9;
    if (e.k === 'p') { const dx = e.p[3] - e.p[0], dy = e.p[4] - e.p[1], L2 = dx * dx + dy * dy, u = L2 ? clamp(((x - e.p[0]) * dx + (y - e.p[1]) * dy) / L2, 0, 1) : 0; d = Math.hypot(x - e.p[0] - u * dx, y - e.p[1] - u * dy) - e.d / 2 + (e.y === 'sg' || e.y === 'rg' ? tol * 0.4 : 0); }
    else if (e.k === 'd') { let c = false; for (const r of e.p) if (inRing(r, x, y)) c = !c; d = c ? tol * 0.8 : 1e9; }
    else { const C = Math.cos(e.a || 0), S = Math.sin(e.a || 0), u = Math.abs((x - e.x) * C + (y - e.yy) * S) - e.w / 2, v = Math.abs(-(x - e.x) * S + (y - e.yy) * C) - e.d / 2; d = Math.max(u, v, 0); }
    if (d < tol && (!b || d < b[0])) b = [d, i]; });
  if (b) return { t: 'ax', id: b[1] };
  if (exPhase() === 'b') { const i = q.wall.findIndex(w => { if (w.lv !== k) return false; const L = Math.hypot(w.p[2] - w.p[0], w.p[3] - w.p[1]), ux = (w.p[2] - w.p[0]) / L, uy = (w.p[3] - w.p[1]) / L, s = (x - w.p[0]) * ux + (y - w.p[1]) * uy, v = -(x - w.p[0]) * uy + (y - w.p[1]) * ux; return s > 0 && s < L && Math.abs(v) < w.t / 2 && !w.o.some(o => s > o[0] && s < o[1]); }); if (i >= 0) return { t: 'ax', id: EX_W0 + i }; }
  return null;
}
const exTip = id => { const x = exOf(); if (!x) return ''; if (id >= EX_W0) return t('ex_wall'); const e = x.it[id]; return !e ? '' : e.k === 'p' ? `${t('xs_' + e.y)} ${exDim(e)}` : e.n || t('xs_' + e.y); };

// ---------- panels
function paneExist(id) {
  const x = exOf(), a = arch(); if (!x) return ''; if (id >= EX_W0) { const w = x.wall[id - EX_W0]; if (!w) return ''; return `<h2>${esc(t('ex_wall'))}</h2>` + ro(t('ar_state0'), archLevelName(a, w.lv)) + ro(t('ar_len'), `${fmt(Math.hypot(w.p[2] - w.p[0], w.p[3] - w.p[1]))} mm`) + ro(t('ar_thick'), `${fmt(w.t)} mm`) + ro(t('ac_door'), fmt(w.o.filter(o => o[2] === 'd').length)) + `<p class="note">${esc(t('ex_wall_note'))}</p>`; }
  const e = x.it[id]; if (!e) return ''; let h = `<h2>${esc(t('xs_' + e.y))}</h2>` + (e.n ? `<p class="note">${esc(e.n)}</p>` : '') + ro(t('ar_state0'), archLevelName(a, e.lv));
  if (e.k === 'p') { h += ro(t('ex_dim'), exDim(e), 'hl') + ro('', t(e.ok ? 'ex_read' : 'ex_derived')) + ro(t('ar_len'), `${fmt(exLen(e) / 1000, 2)} m`); if (e.rs) h += ro(t('ex_rs'), `${fmt(e.rs[0], 2)} / ${fmt(e.rs[1], 2)} m ü. NN`) + ro('', t(e.ex ? 'ex_read' : 'ex_derived')); else h += ro(t('ex_z'), e.p[2] === e.p[5] ? `${fmt(e.p[2] / 1000, 2)} m` : `${fmt(e.p[2] / 1000, 2)} … ${fmt(e.p[5] / 1000, 2)} m`) + `<p class="note">${esc(t('ex_znote'))}</p>`; }
  else { if (e.w) h += ro(t('ar_len') + ' × ' + t('ar_wid') + ' × ' + t('ar_hei'), `${fmt(e.w)} × ${fmt(e.d)} × ${fmt(e.h || 0)} mm`); if (e.m) h += ro(t('ex_flow'), `${fmt(e.m, 1)} kg/h`, 'hl') + ro(t('ex_pow'), `${fmt(e.W)} W`, 'hl') + `<p class="note">${esc(t('ex_pow_note'))}</p>`; if (e.room) { const r = archRoom(e.room); if (r) h += ro(t('ex_now'), `${r.no} · ${r.name}`); } }
  return h;
}
/** quantities as built: lengths per system and size, devices, radiators per room */
function exBom() {
  const x = exOf(), L = new Map(), D = new Map(); for (const e of x.it) if (e.k === 'p') { const k = e.y + '|' + (exVert(e) ? 'v' : e.d); L.set(k, (L.get(k) || 0) + exLen(e) / 1000); } else if (e.k !== 'd' && e.n) { const k = e.y + '|' + e.n; D.set(k, (D.get(k) || 0) + 1); }
  const o = Object.keys(EX_SYS), by = (p, q) => o.indexOf(p[0].split('|')[0]) - o.indexOf(q[0].split('|')[0]) || (parseFloat(p[0].split('|')[1]) || 999) - (parseFloat(q[0].split('|')[1]) || 999) || p[0].localeCompare(q[0]);
  return { L: [...L].sort(by).map(([k, v]) => { const [y, d] = k.split('|'); return [t('xs_' + y), d === 'v' ? t('ex_vert') : exDim({ y, d: +d }), v]; }), D: [...D].sort(by).map(([k, v]) => { const [y, n] = k.split('|'); return [t('xs_' + y), n, v]; }) };
}
function paneExSum() {
  const x = exOf(); if (!x) return ''; const R = x.it.filter(e => e.y === 'rad'), m = R.reduce((s, e) => s + (e.m || 0), 0), ln = y => x.it.filter(e => e.k === 'p' && y.includes(e.y) && !exVert(e)).reduce((s, e) => s + exLen(e), 0) / 1000;
  return `<h3>${esc(t('ex_title'))}</h3><p class="note">${esc(t('ex_ph_' + exPhase() + '_n'))}</p>` + ro(t('xs_rad'), `${fmt(R.length)} · ${fmt(m)} kg/h · ${fmt(R.reduce((s, e) => s + (e.W || 0), 0) / 1000, 1)} kW`, 'hl') + ro(t('x_heat'), `${fmt(ln(['hv', 'hr']))} m`) + ro(t('x_water'), `${fmt(ln(['kw']))} m`) + ro(t('x_waste'), `${fmt(ln(['sw']))} m`) + ro(t('x_ground'), `${fmt(ln(['sg', 'rg']))} m`) + ro(t('x_dev'), fmt(x.it.filter(e => e.y === 'dev').length)) + (x.note ? `<p class="note">${esc(x.note)}</p>` : '') + `<div class="btnrow"><button class="btn pri" data-act="exlist">${esc(t('ex_list'))}</button></div>`;
}
function exListOpen() {
  const x = exOf(); if (!x) return; const B = exBom(), tb = (hd, R, f) => `<div class="scroll"><table class="t"><thead><tr>${hd.map((q, i) => `<th${i < 2 ? ' style="text-align:left"' : ''}>${esc(q)}</th>`).join('')}</tr></thead><tbody>${R.map(r => `<tr>${f(r).map((q, i) => `<td${i < 2 ? ' style="text-align:left"' : ''}>${esc(q)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`, h2 = s => `<h2 style="font-size:15px;margin:16px 0 4px">${esc(s)}</h2>`, a = arch();
  openModal(t('ex_list'), h2(t('ex_pipes')) + tb([t('ex_sys'), t('ex_dim'), 'm'], B.L, r => [r[0], r[1], fmt(r[2], 1)]) + h2(t('ex_devs')) + tb([t('ex_sys'), t('ar_type'), '×'], B.D, r => [r[0], r[1], fmt(r[2])]) + a.levels.map((l, k) => h2(`${t('ex_rooms')} · ${archLevelName(a, k)}`) + tb(['Nr.', t('room'), 'm²', t('sy_zul') + ' m³/h', t('sy_abl') + ' m³/h'], x.rooms.filter(r => r.lv === k), r => [r.no, r.n, r.A ? fmt(r.A, 2) : '–', r.zu ? fmt(r.zu) : '–', r.ab ? fmt(r.ab) : '–'])).join('') + h2(t('ex_src')) + `<ul>${x.src.map(s => `<li>${esc(s.n)} – ${esc(s.d)}</li>`).join('')}</ul>`, [
    { label: 'CSV', fn: () => { const q = s => '"' + String(s).replace(/"/g, '""') + '"', L = [[t('ex_sys'), t('ex_dim'), 'm'], ...B.L.map(r => [r[0], r[1], fmt(r[2], 1)]), [], [t('ex_sys'), t('ar_type'), '×'], ...B.D.map(r => [r[0], r[1], r[2]]), [], ['Nr.', t('room'), 'm²', t('sy_zul'), t('sy_abl')], ...x.rooms.map(r => [r.no, r.n, r.A ? fmt(r.A, 2) : '', r.zu || '', r.ab || ''])]; saveFile(`${fileBase()}_${t('ex_file')}.csv`, '\ufeff' + L.map(r => r.map(q).join(';')).join('\r\n') + '\r\n'); } }, { label: t('close'), cls: 'pri', fn: closeModal }], () => $('#modal').classList.remove('wide'));
  $('#modal').classList.add('wide');
}
/** triangles for the 3D view, one list per system and storey: { y, lv, c, T: [corner …] in mm, E: [part number, first triangle …] } */
function exMesh(a) {
  const x = a.ex, G = new Map(); if (!x) return []; const get = (y, lv, c) => { const k = y + lv; if (!G.has(k)) G.set(k, { y, lv, c, T: [], E: [], L: [] }); return G.get(k); }, hexc = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const quad = (g, p, q, r, s) => g.T.push(p, q, r, p, r, s), prism = (g, B, z0, z1) => { const n = B.length, lo = B.map(p => [p[0], p[1], z0]), hi = B.map(p => [p[0], p[1], z1]); for (let i = 0; i < n; i++) { const j = (i + 1) % n; quad(g, lo[i], lo[j], hi[j], hi[i]); } for (let i = 1; i + 1 < n; i++) g.T.push(hi[0], hi[i], hi[i + 1], lo[0], lo[i + 1], lo[i]); };
  const rectB = (cx, cy, w, d, an) => { const C = Math.cos(an), S = Math.sin(an); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [cx + u * w / 2 * C - v * d / 2 * S, cy + u * w / 2 * S + v * d / 2 * C]); };
  x.it.forEach((e, i) => { const ev = a.levels[e.lv] ? a.levels[e.lv].elev : 0, g = get(e.y, e.lv, hexc(EX_SYS[e.y][1])); if (e.k === 'p') g.L.push([e.p[0], e.p[1], e.p[2] + ev], [e.p[3], e.p[4], e.p[5] + ev]); // centre line: thin pipes stay visible from far away
    g.E.push(2e6 + i, g.T.length / 3);
    if (e.k === 'p') { const A = [e.p[0], e.p[1], e.p[2] + ev], B = [e.p[3], e.p[4], e.p[5] + ev], d = [0, 1, 2].map(q => B[q] - A[q]), L = Math.hypot(...d) || 1, w = d.map(q => q / L), u = Math.abs(w[2]) > 0.9 ? [1, 0, 0] : [-w[1], w[0], 0], ul = Math.hypot(...u) || 1; for (let q = 0; q < 3; q++) u[q] /= ul; const v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]], n = e.d > 60 ? 12 : 8, r = Math.max(9, e.d / 2), ring = P => Array.from({ length: n }, (_, j) => { const f = j / n * 2 * Math.PI, c = Math.cos(f) * r, s = Math.sin(f) * r; return [P[0] + u[0] * c + v[0] * s, P[1] + u[1] * c + v[1] * s, P[2] + u[2] * c + v[2] * s]; }), a0 = ring(A), b0 = ring(B); for (let j = 0; j < n; j++) quad(g, a0[j], a0[(j + 1) % n], b0[(j + 1) % n], b0[j]); for (let j = 1; j + 1 < n; j++) g.T.push(a0[0], a0[j + 1], a0[j], b0[0], b0[j], b0[j + 1]); }
    else if (e.k === 'd') { const z0 = ev + e.z0, z1 = ev + e.z1; for (const q of e.p) for (let j = 0; j < q.length; j += 2) { const m = (j + 2) % q.length; quad(g, [q[j], q[j + 1], z0], [q[m], q[m + 1], z0], [q[m], q[m + 1], z1], [q[j], q[j + 1], z1]); } exFill(e.p, (p, q, r, s) => { quad(g, [...p, z1], [...q, z1], [...r, z1], [...s, z1]); quad(g, [...s, z0], [...r, z0], [...q, z0], [...p, z0]); }); }
    else prism(g, e.k === 'c' ? Array.from({ length: 20 }, (_, j) => [e.x + e.w / 2 * Math.cos(j * Math.PI / 10), e.yy + e.w / 2 * Math.sin(j * Math.PI / 10)]) : rectB(e.x, e.yy, e.w, e.d, e.a || 0), ev + e.z, ev + e.z + e.h); });
  x.wall.forEach((w, i) => { const l = a.levels[w.lv]; if (!l) return; const g = get('wall', w.lv, [0.86, 0.84, 0.8]), { L, r } = exWallRuns(w), ux = (w.p[2] - w.p[0]) / L, uy = (w.p[3] - w.p[1]) / L, an = Math.atan2(uy, ux), top = l.elev + 3120, box = (s0, s1, z0, z1) => prism(g, rectB(w.p[0] + ux * (s0 + s1) / 2, w.p[1] + uy * (s0 + s1) / 2, s1 - s0, w.t, an), z0, z1); g.E.push(2e6 + EX_W0 + i, g.T.length / 3); for (const [p, q] of r) box(p, q, l.elev, top); for (const o of w.o) box(o[0], o[1], l.elev + (o[2] === 'd' ? 2135 : 2500), top); });
  for (const i of x.shut) { const o = a.openings[i], l = o && a.levels[o.lv]; if (!l) continue; const g = get('wall', o.lv, [0.86, 0.84, 0.8]); g.E.push(-1, g.T.length / 3); prism(g, rectB(o.x, o.y, o.w, o.d, o.a), l.elev + o.sill, l.elev + o.head); }
  for (const u of x.um) { const l = a.levels[u.lv]; if (l) for (const [k, L, c, w] of [['neu', u.neu, [0.88, 0.12, 0.12], 25], ['abr', u.ab, [0.95, 0.76, 0.05], 40]]) { const g = get(k, u.lv, c); g.E.push(-1, 0); for (const q of L) prism(g, rectB((q[0] + q[2]) / 2, (q[1] + q[3]) / 2, Math.hypot(q[2] - q[0], q[3] - q[1]), w, Math.atan2(q[3] - q[1], q[2] - q[0])), l.elev + 8, l.elev + (k === 'neu' ? 26 : 34)); } }
  return [...G.values()].filter(g => g.T.length);
}
/** even-odd filling of rings with strips (plan) */
function exFill(R, out) {
  const ys = [...new Set(R.flatMap(q => q.filter((_, i) => i % 2)))].sort((a, b) => a - b);
  for (let k = 0; k + 1 < ys.length; k++) { const a = ys[k], b = ys[k + 1]; if (b - a < 0.5) continue; const m = (a + b) / 2, X = []; for (const q of R) for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) if ((q[i + 1] > m) !== (q[j + 1] > m)) { const f = y => q[j] + (q[i] - q[j]) * (y - q[j + 1]) / (q[i + 1] - q[j + 1]); X.push([f(m), f(a), f(b)]); } X.sort((p, q) => p[0] - q[0]); for (let i = 0; i + 1 < X.length; i += 2) out([X[i][1], a], [X[i + 1][1], a], [X[i + 1][2], b], [X[i][2], b]); }
}
/** which list of exMesh is visible */
const exSee = y => { const ph = exPhase(); return y === 'wall' ? ph === 'b' && layerOn('a_wall') && arSee('wall') && !opts.tga : y === 'neu' || y === 'abr' ? ph === 'u' && layerOn('x_um') : exOn(y); };
