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
  return { v: 1, name: S(a.name), file: S(a.file), num: S(a.num, 40), address: S(a.address), date: S(a.date, 10), schema: S(a.schema, 20), dup: num(a.dup), T: Object.fromEntries(['rot', 'ox', 'oy', 'x0', 'y0', 'z0'].map(k => [k, num(a.T && a.T[k])])), dirs: nums(a.dirs), bbox: [0, 1, 2, 3].map(i => num(a.bbox && a.bbox[i])), q: [0, 1, 2, 3].map(i => num(a.q && a.q[i])), tri: nums(a.tri), cnt: Object.fromEntries(Object.entries(a.cnt || {}).slice(0, 40).map(([k, v]) => [S(k, 20), num(v)])),
    levels: a.levels.slice(0, 200).map((l, i) => ({ id: 'F' + i, name: S(l.name, 60), elev: num(l.elev), height: num(l.height, 3000), nhn: num(l.nhn), wall: polys(l.wall), col: polys(l.col), furn: polys(l.furn), stair: polys(l.stair) })),
    rooms: a.rooms.map(r => ({ id: S(r.id, 20), lv: L(r.lv), no: S(r.no, 20), A: num(r.A), h: num(r.h, 2.5), V: num(r.V), ext: num(r.ext), win: num(r.win), x: num(r.x), y: num(r.y), poly: nums(r.poly), has: (r.has || []).map(q => S(q, 60)) })),
    openings: (a.openings || []).map(o => ({ k: o.k === 'door' ? 'door' : 'window', lv: L(o.lv), ext: !!o.ext, r: (o.r || []).slice(0, 2).map(q => (q == null ? null : S(q, 20))), x: num(o.x), y: num(o.y), w: num(o.w), d: num(o.d), a: num(o.a), sill: num(o.sill), head: num(o.head) })),
    devs: (a.devs || []).map(d => ({ k: d.k === 'vent' ? 'vent' : 'rad', name: S(d.name), lv: L(d.lv), x: num(d.x), y: num(d.y), z: num(d.z), w: num(d.w), d: num(d.d), h: num(d.h), a: num(d.a), room: d.room ? S(d.room, 20) : null })),
    mesh: a.mesh.filter(m => typeof m.v === 'string' && typeof m.i === 'string').map(m => ({ k: S(m.k, 12), lv: L(m.lv), c: [0, 1, 2, 3].map(i => clamp(num(m.c && m.c[i], 0.8), 0, 1)), v: m.v, i: m.i })) };
}
const sanitizeArchRef = r => (r && typeof r.id === 'string' && r.id ? { id: r.id.slice(0, 60), rooms: Object.fromEntries(Object.entries(r.rooms && typeof r.rooms === 'object' ? r.rooms : {}).slice(0, 5000).map(([k, v]) => [k.slice(0, 20), { ...(v.name != null ? { name: String(v.name).slice(0, 60) } : {}), ...(USES.includes(v.use) ? { use: v.use } : {}), ...(Number.isFinite(v.pers) ? { pers: clamp(v.pers, 0, 5000) } : {}), ...(Number.isFinite(v.ti) ? { ti: clamp(v.ti, 5, 35) } : {}) }])) } : null);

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
  const B = P.building, cat = VENT_CAT[B.vent.cat] ? B.vent.cat : 'II', [qp, qa] = VENT_CAT[cat], U = {}; for (const k of ['ext_wall', 'roof', 'floor_ground']) U[k] = consU(k, B.cons[k]).U;
  return a.rooms.map(r => {
    const e = P.arch.rooms[r.id] || {}, use = e.use || archGuess(a, r), dens = (VENT_USE[use] || VENT_USE.other)[0], wet = ['wc', 'bath', 'kitchen'].includes(use), pers = e.pers != null ? e.pers : VENT_NONE.includes(use) || wet ? 0 : dens ? Math.max(1, Math.round(r.A / dens)) : 0;
    const q = wet ? Math.max(60, Math.ceil(r.A * 11 / 5) * 5) : VENT_NONE.includes(use) && !pers ? 0 : Math.ceil((pers * qp + r.A * qa) / 5) * 5;
    const ti = e.ti != null ? e.ti : use === 'bath' ? 24 : ['kita'].includes(use) ? 22 : ['hall', 'store', 'tech'].includes(use) ? 18 : 20, dT = ti - B.site.te, lv = a.levels[r.lv], top = r.lv === a.levels.length - 1, Aw = Math.max(0, r.ext * lv.height / 1000 - r.win);
    const hT = (Aw * U.ext_wall + r.win * B.cons.window.u + (top ? r.A * U.roof : 0)) * dT + (r.lv === 0 ? r.A * U.floor_ground * Math.max(0, ti - B.site.tm) : 0), hV = 0.34 * dT * (B.vent.n_inf * r.V + (B.vent.system === 'mech' && !wet ? q * (1 - B.vent.hr) : wet ? 0 : q)), dv = a.devs.filter(d => d.room === r.id);
    return { ...r, name: e.name || t('use_' + use), use, sure: !!e.use, pers, q, wet, ti, hT, hV, heat: hT + hV, co2: pers && q && !wet ? 420 + pers * 20e3 / q : null, rad: dv.filter(d => d.k === 'rad'), vent: dv.filter(d => d.k === 'vent') };
  });
}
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
  for (const [id, p] of L.rooms) { const on = sel && sel.t === 'ar' && sel.id === id; ctx.globalAlpha = on ? 0.45 : 0.16; ctx.fillStyle = on ? COL.sel : ARCH_COL[by[id].use] || '#9fb3c8'; ctx.fill(p); }
  ctx.globalAlpha = 0.55; ctx.lineWidth = px; ctx.strokeStyle = COL.sub; ctx.stroke(L.furn); ctx.stroke(L.stair);
  ctx.globalAlpha = 1; ctx.fillStyle = COL.ink; ctx.globalAlpha = 0.72; ctx.fill(L.wall); ctx.globalAlpha = 1; ctx.lineWidth = 1.2 * px; ctx.strokeStyle = COL.ink; ctx.stroke(L.wall); ctx.fillStyle = '#b5622b'; ctx.fill(L.col);
  // openings: glass line in outside walls, clear width in inside walls
  for (const o of a.openings) if (o.lv === k) { const C = Math.cos(o.a) * o.w / 2, S = Math.sin(o.a) * o.w / 2; ctx.beginPath(); ctx.moveTo(o.x - C, o.y - S); ctx.lineTo(o.x + C, o.y + S); ctx.lineWidth = (o.ext ? 2 : 1) * px; ctx.setLineDash(o.k === 'door' ? [4 * px, 3 * px] : []); ctx.strokeStyle = o.ext ? '#2f80c2' : COL.sub; ctx.stroke(); }
  ctx.setLineDash([]); ctx.lineWidth = 1.2 * px;
  for (const d of a.devs) if (d.lv === k && layerOn(d.k === 'rad' ? 'h_rad' : 'l_unit')) { const C = Math.cos(d.a), S = Math.sin(d.a), q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [d.x + u * d.w / 2 * C - v * d.d / 2 * S, d.y + u * d.w / 2 * S + v * d.d / 2 * C]); ctx.beginPath(); q.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); ctx.closePath(); ctx.fillStyle = d.k === 'rad' ? '#d42a3c' : '#3fa0e8'; ctx.globalAlpha = 0.85; ctx.fill(); if (d.k === 'vent') { ctx.moveTo(...q[0]); ctx.lineTo(...q[2]); ctx.moveTo(...q[1]); ctx.lineTo(...q[3]); } ctx.strokeStyle = COL.ink; ctx.stroke(); ctx.globalAlpha = 1; }
  ctx.restore();
  if (opts.labels && layerOn('a_stamp')) for (const r of RS) { const [x, y] = w2s(r.x, r.y), s = Math.sqrt(r.A) * 1000 * view.scale; if (s < 34 || x < -60 || y < -40 || x > W + 60 || y > H + 40) continue; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const big = s > 78;
    htext(r.no, x, y - (big ? 14 : 0), COL.ink, `700 ${big ? 12 : 10}px ${FONT}`, 'force'); if (big) { htext(s > 110 ? `${r.name}${r.sure || (P.arch.rooms[r.id] || {}).name ? '' : ' ?'}` : `${fmt(r.A, 1)} m²`, x, y + 1, COL.ink, `11px ${FONT}`); if (s > 110) htext(`${fmt(r.A, 1)} m²${r.q ? ` · ${fmt(r.q)} m³/h` : ''}`, x, y + 15, COL.sub, `11px ${FONT}`); } }
}
function hitArch(sx, sy) {
  const a = arch(), k = archLv(); if (!a || k < 0) return null; const [x, y] = s2w(sx, sy);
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
  return h + `<p class="note">${esc(t('ar_heat_note'))}</p>`;
}
function paneArch() {
  const a = arch(); if (!P.arch) return `<h3>${esc(t('ar_title'))}</h3><p class="note">${esc(t('ar_none'))}</p><div class="btnrow"><button class="btn" data-act="ifcin">${esc(t('ar_import'))}</button></div>`;
  if (!a) return `<h3>${esc(t('ar_title'))}</h3><p class="note">${esc(t('ar_lost'))}</p><div class="btnrow"><button class="btn pri" data-act="ifcin">${esc(t('ar_import'))}</button></div>`;
  const R = archRooms(), s = f => R.reduce((q, r) => q + f(r), 0);
  let h = `<h3>${esc(t('ar_title'))}</h3>` + ro(t('u_file'), a.file) + ro(t('ar_state'), [a.date, a.schema].filter(Boolean).join(' · ')) + ro(t('ar_rooms'), `${R.length} · ${fmt(s(r => r.A))} m²`) + ro(t('ar_ops'), `${a.openings.filter(o => o.k === 'door').length} / ${a.openings.filter(o => o.k === 'window').length}`) + ro(t('ar_devs'), `${a.devs.filter(d => d.k === 'rad').length} / ${a.devs.filter(d => d.k === 'vent').length}`);
  h += ro(t('sy_zul'), `${fmt(s(r => (r.wet ? 0 : r.q)))} m³/h`) + ro(t('ar_heat'), `${fmt(s(r => r.heat) / 1000, 1)} kW`) + ro(t('ar_unsure'), fmt(R.filter(r => !r.sure).length), R.some(r => !r.sure) ? 'w' : '');
  h += ro(t('ar_zero'), `${fmt(a.T.z0, 2)} m`) + ro(t('ar_rot'), `${fmt(a.T.rot, 2)}°`);
  if (a.dup) h += `<p class="note">${esc(t('ar_dup', a.dup))}</p>`; if (!a.cnt.door && !a.cnt.window) h += `<p class="note">${esc(t('ar_nodoor'))}</p>`; if (!a.cnt.space) h += `<p class="note">${esc(t('ar_nospace'))}</p>`;
  return h + `<div class="btnrow"><button class="btn pri" data-act="arlist">${esc(t('ar_list'))}</button><button class="btn" data-act="ifcin">${esc(t('ar_new'))}</button></div>`;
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
    archProject(sanitizeArch(a), f.name); closeModal(); toast(t('ar_done', arch().levels.length, arch().rooms.length, arch().openings.length), 7000);
  } catch (e) { if (!stop) { closeModal(); toast(`${t('err_open')}: ${e && e.message ? e.message : e}`, 7000); } } finally { archBusy = false; }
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
