// ===================================================================
// Schema view: editor for the schematics of scheme.js, both directions
//   model -> schematic   ("From model": heating, ventilation, electrical, drinking water, textbook AHU)
//   schematic -> model   ("→ Model": radiators, rooms' air flows, fixtures)
// Runs in the one global scope of the app (see build.py); the pure logic is in scheme.js.
// ===================================================================
const SCH = { open: false, id: null, sel: new Set(), tool: null, pend: null, sim: false, vb: null, msgs: null, bad: {}, drag: null, rub: null, ptr: new Map(), dirty: false };
const scCur = () => (P && P.schemes || []).find(s => s.id === SCH.id) || null;
const scLi = () => LI[lang];
const SC_KINDS = ['heat', 'vent', 'el', 'water', 'rlt'];
// default values for new symbols (what the inspector offers)
const SC_PDEF = { rad: { w: 1000, room: '' }, fbh: { w: 1000, room: '' }, konv: { w: 1000, room: '' }, ahx: { w: 1000, room: '' }, outlet: { q: 30, room: '' },
  fan: { q: 0 }, pump: { q: 0, h: 0 }, boiler: { kw: 10 }, hp: { kw: 8 }, wrg: { eta: 80 } };
const SC_PFIELD = { w: 'sc_p_w', kw: 'sc_p_kw', q: 'sc_p_q', h: 'sc_p_h', eta: 'sc_p_eta' };

function sanitizeSchemes(a) {
  if (!Array.isArray(a)) return [];
  const out = [];
  for (const s of a.slice(0, 40)) {
    if (!s || typeof s !== 'object' || typeof s.id !== 'string' || !['heat', 'vent', 'el', 'water'].includes(s.dom)) continue;
    const ids = new Set(), items = [], pnum = (o) => { const r = {}; for (const k in o || {}) { const v = o[k]; if (k === 'pm' && v && typeof v === 'object') { r.pm = {}; for (const q in v) if (SC_MED[v[q]]) r.pm[String(q).slice(0, 12)] = v[q]; } else if (typeof v === 'number' && Number.isFinite(v)) r[k] = v; else if (typeof v === 'boolean') r[k] = v; else if (typeof v === 'string') r[k] = v.slice(0, 200); } return r; };
    for (const it of (Array.isArray(s.items) ? s.items : []).slice(0, 2000)) {
      if (!it || typeof it.id !== 'string' || ids.has(it.id) || !SC_SYM[it.type]) continue;
      ids.add(it.id);
      items.push({ id: it.id.slice(0, 20), type: it.type, x: num(it.x), y: num(it.y), rot: [0, 90, 180, 270].includes(+it.rot) ? +it.rot : 0, label: String(it.label ?? '').slice(0, 120),
        no: it.no == null || it.no === '' ? null : num(it.no), p: pnum(it.p), ref: it.ref && typeof it.ref === 'object' ? pnum(it.ref) : null });
    }
    const links = [], lids = new Set();
    for (const l of (Array.isArray(s.links) ? s.links : []).slice(0, 4000)) {
      if (!l || typeof l.id !== 'string' || lids.has(l.id) || typeof l.a !== 'string' || typeof l.b !== 'string') continue;
      const ok = k => { const [i, pn] = k.split(':'); return ids.has(i) && scPorts(items.find(q => q.id === i)).includes(pn); };
      if (!ok(l.a) || !ok(l.b)) continue;
      lids.add(l.id);
      links.push({ id: l.id.slice(0, 20), a: l.a, b: l.b, ...(l.mid != null && Number.isFinite(+l.mid) ? { mid: +l.mid } : {}), ...(SC_MED[l.med] ? { med: l.med } : {}), ...(typeof l.col === 'string' && /^#[0-9a-f]{3,8}$/i.test(l.col) ? { col: l.col } : {}) });
    }
    const mx = (a, p) => a.reduce((m, q) => { const r = new RegExp('^' + p + '(\\d+)$').exec(q.id); return r ? Math.max(m, +r[1]) : m; }, 0);
    out.push({ id: s.id.slice(0, 30), name: String(s.name ?? '').slice(0, 80), dom: s.dom, gen: !!s.gen, kind: SC_KINDS.includes(s.kind) ? s.kind : null,
      refs: Array.isArray(s.refs) ? s.refs.filter(x => typeof x === 'string').slice(0, 2000) : [], seq: { i: Math.max(num(s.seq && s.seq.i), mx(items, 'i')), l: Math.max(num(s.seq && s.seq.l), mx(links, 'l')) }, items, links });
  }
  return out;
}

// ---------------- generation ----------------
function scCtx(kind) {
  const names = { heat: t('sc_dom_heat'), vent: t('sc_dom_vent'), el: t('sc_dom_el'), water: t('sc_dom_water'), rlt: t('sc_tpl_name') };
  return { P, B: P.building, SYS, EP: EPLAN, li: scLi(), name: names[kind] };
}
function scGenerate(kind) {
  if (kind !== 'rlt' && !P.building.rooms.length) { toast(t('sc_nomodel'), 4500); return null; }
  const c = scCtx(kind);
  const s = kind === 'heat' ? schemeHeat(c) : kind === 'vent' ? schemeVent(c) : kind === 'el' ? schemeEl(c) : kind === 'water' ? schemeWater(c) : schemeRltFull(c);
  s.kind = kind; s.gen = true;
  s.refs = s.items.filter(i => i.ref && i.ref.node).map(i => i.ref.node);
  pushUndo();
  P.schemes = P.schemes || [];
  const k = P.schemes.findIndex(q => q.gen && q.kind === kind);
  if (k >= 0) { s.id = P.schemes[k].id; P.schemes[k] = s; } else P.schemes.push(s);
  SCH.id = s.id; SCH.sel = new Set(); SCH.msgs = null; SCH.bad = {}; SCH.vb = null;
  scChanged(); toast(t('sc_made', s.name, s.items.length));
  return s;
}
function scNewEmpty(kind) {
  const dom = kind === 'rlt' ? 'vent' : kind, nm = { heat: t('sc_dom_heat'), vent: t('sc_dom_vent'), el: t('sc_dom_el'), water: t('sc_dom_water') }[dom];
  pushUndo(); P.schemes = P.schemes || [];
  const s = scNew(dom, nm + ' ' + (P.schemes.filter(q => q.dom === dom).length + 1)); s.refs = [];
  P.schemes.push(s); SCH.id = s.id; SCH.sel = new Set(); SCH.msgs = null; SCH.bad = {}; SCH.vb = null;
  scChanged();
}

// ---------------- state changes ----------------
function scChanged(keepMsgs) {
  if (!keepMsgs) { SCH.msgs = null; SCH.bad = {}; }
  scheduleSave(); scRefresh();
}
function scRefresh() { if (!SCH.open) return; scBar(); scPalette(); scDraw(); scInfo(); }

// ---------------- toolbar, palette ----------------
function scBar() {
  const sel = $('#scSel'), list = P.schemes || [];
  sel.innerHTML = list.map(s => `<option value="${esc(s.id)}"${s.id === SCH.id ? ' selected' : ''}>${esc(s.name)}</option>`).join('') || `<option>–</option>`;
  const gs = $('#scGenSel'), cur = gs.value || 'heat';
  gs.innerHTML = SC_KINDS.map(k => `<option value="${k}"${k === cur ? ' selected' : ''}>${esc(k === 'rlt' ? t('sc_rltfull') : t('sc_dom_' + k))}</option>`).join('');
  const s = scCur();
  $('#scCheckBtn').disabled = !s; $('#scModBtn').disabled = !s; $('#scSvgBtn').disabled = !s; $('#scPngBtn').disabled = !s; $('#scDelBtn').disabled = !s;
  $('#scSimBtn').classList.toggle('on', SCH.sim); $('#scsvg').classList.toggle('sim', SCH.sim);
  $('#scempty').textContent = s ? '' : t('sc_none'); $('#schint').textContent = s ? (SCH.tool ? t('sc_place', scLabel(SC_SYM[SCH.tool].n, scLi())) : t('sc_hint')) : '';
}
function scMini(id) {
  const S = SC_SYM[id]; let body = '';
  try { body = S.draw({ id: 'p', type: id, x: 0, y: 0, rot: 0, label: '', p: {} }); } catch (e) { body = ''; }
  const w = Math.max(S.w, 20) + 12, h = Math.max(S.h, 20) + 12;
  return `<svg viewBox="${-w / 2} ${-h / 2} ${w} ${h}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="--scfill:none">${body}</svg>`;
}
function scPalette() {
  const s = scCur(), el = $('#scpal'); if (!s) { el.innerHTML = ''; return; }
  const by = {};
  for (const S of Object.values(SC_SYM)) if (S.dom === s.dom || S.dom === 'all') (by[S.grp] = by[S.grp] || []).push(S);
  const order = Object.keys(SC_GROUPS).filter(g => by[g]);
  el.innerHTML = order.map(g => `<h4>${esc(scLabel(SC_GROUPS[g], scLi()))}</h4><div class="g">` + by[g].map(S =>
    `<button data-sym="${S.id}" class="${SCH.tool === S.id ? 'on' : ''}" title="${esc(scLabel(S.n, scLi()))}">${scMini(S.id)}<span>${esc(scLabel(S.n, scLi()))}</span></button>`).join('') + '</div>').join('');
}
$('#scpal').addEventListener('click', e => {
  const b = e.target.closest('[data-sym]'); if (!b) return;
  SCH.tool = SCH.tool === b.dataset.sym ? null : b.dataset.sym; SCH.pend = null; scBar(); scPalette();
  if (SCH.tool) toast(t('sc_place', scLabel(SC_SYM[SCH.tool].n, scLi())), 2200);
});

// ---------------- drawing ----------------
function scVB() {
  const s = scCur(), svg = $('#scsvg'), W = svg.clientWidth || 800, H = svg.clientHeight || 500;
  if (!SCH.vb) {
    const bb = s ? scBBox(s) : { x: 0, y: 0, w: 800, h: 500 }, k = Math.max(bb.w / W, bb.h / H, 0.2);
    SCH.vb = { x: bb.x + bb.w / 2 - W * k / 2, y: bb.y + bb.h / 2 - H * k / 2, k };
  }
  return { W, H, k: SCH.vb.k, x: SCH.vb.x, y: SCH.vb.y };
}
function scDraw() {
  if (!SCH.open) return;
  const s = scCur(), svg = $('#scsvg'), V = scVB();
  svg.setAttribute('viewBox', `${V.x} ${V.y} ${V.W * V.k} ${V.H * V.k}`);
  if (!s) { svg.innerHTML = ''; return; }
  const linked = new Set(); for (const l of s.links) { linked.add(l.a); linked.add(l.b); }
  let g = scDefs + scSvg(s, { li: scLi(), sel: SCH.sel, bad: SCH.bad, sim: SCH.sim, legend: true });
  const r = 5 * Math.max(0.8, Math.min(2.2, V.k));
  g += '<g class="scports">';
  for (const it of s.items) {
    const S = SC_SYM[it.type]; if (!S || S.plain) continue;
    const names = it.type === 'jn' ? ['e'] : scPorts(it);
    for (const pn of names) {
      const p = scPort(it, pn), key = it.id + ':' + pn;
      if (it.type !== 'jn' && linked.has(key)) continue;
      g += `<circle class="scport${SCH.pend === key ? ' hot' : ''}" data-k="${key}" cx="${p.x}" cy="${p.y}" r="${r}"><title>${esc(scLabel(SC_MED[p.m] ? SC_MED[p.m].n : SC_MED.x.n, scLi()))}</title></circle>`;
    }
  }
  g += '</g>';
  if (SCH.rub) g += `<path d="M${SCH.rub.x0} ${SCH.rub.y0}L${SCH.rub.x1} ${SCH.rub.y1}" stroke="var(--accent)" stroke-width="2" stroke-dasharray="5 4" fill="none" pointer-events="none"/>`;
  svg.innerHTML = g;
}
function scXY(e) {
  const svg = $('#scsvg'), r = svg.getBoundingClientRect(), V = scVB();
  return { x: V.x + (e.clientX - r.left) * V.k, y: V.y + (e.clientY - r.top) * V.k };
}
function scFit() { SCH.vb = null; scDraw(); }

// ---------------- pointer interaction ----------------
const scSnap = v => Math.round(v / 10) * 10;
$('#scsvg').addEventListener('pointerdown', e => {
  const s = scCur(); if (!s) return;
  const svg = $('#scsvg'); svg.setPointerCapture(e.pointerId);
  SCH.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (SCH.ptr.size === 2) { SCH.drag = { kind: 'pinch', d0: scPinch(), vb: { ...SCH.vb }, moved: true }; return; }
  const pt = scXY(e), port = e.target.closest && e.target.closest('.scport'), it = e.target.closest && e.target.closest('[data-i]'), ln = e.target.closest && e.target.closest('[data-l]');
  if (port) { SCH.drag = { kind: 'port', key: port.dataset.k, x: e.clientX, y: e.clientY, moved: false }; const q = scEndPt(s, port.dataset.k); SCH.rub = { x0: q.x, y0: q.y, x1: q.x, y1: q.y }; return; }
  if (it) {
    const id = it.dataset.i;
    if (e.shiftKey || e.ctrlKey) { SCH.sel.has(id) ? SCH.sel.delete(id) : SCH.sel.add(id); } else if (!SCH.sel.has(id)) SCH.sel = new Set([id]);
    SCH.drag = { kind: 'items', x: pt.x, y: pt.y, cx: e.clientX, cy: e.clientY, moved: false, start: new Map([...SCH.sel].map(i => { const q = scItem(s, i); return [i, q ? [q.x, q.y] : [0, 0]]; })) };
    scInfo(); scDraw(); return;
  }
  if (ln) { SCH.sel = new Set([ln.dataset.l]); SCH.drag = { kind: 'none', moved: false }; scInfo(); scDraw(); return; }
  SCH.drag = { kind: 'pan', cx: e.clientX, cy: e.clientY, vb: { ...SCH.vb }, moved: false, x: pt.x, y: pt.y };
});
function scEndPt(s, key) { const q = scEnd(s, key); return q || { x: 0, y: 0 }; }
function scPinch() { const a = [...SCH.ptr.values()]; return { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1, cx: (a[0].x + a[1].x) / 2, cy: (a[0].y + a[1].y) / 2 }; }
$('#scsvg').addEventListener('pointermove', e => {
  const s = scCur(), D = SCH.drag; if (!s || !D) return;
  if (SCH.ptr.has(e.pointerId)) SCH.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const V = scVB();
  if (D.kind === 'pinch' && SCH.ptr.size >= 2) {
    const c = scPinch(), k = Math.max(0.15, Math.min(8, D.vb.k * D.d0.d / c.d));
    const r = $('#scsvg').getBoundingClientRect();
    SCH.vb = { k, x: D.vb.x + (D.d0.cx - r.left) * D.vb.k - (c.cx - r.left) * k, y: D.vb.y + (D.d0.cy - r.top) * D.vb.k - (c.cy - r.top) * k };
    scDraw(); return;
  }
  if (D.kind === 'pan') {
    const dx = e.clientX - D.cx, dy = e.clientY - D.cy; if (Math.hypot(dx, dy) > 4) D.moved = true;
    if (D.moved) { SCH.vb = { k: D.vb.k, x: D.vb.x - dx * D.vb.k, y: D.vb.y - dy * D.vb.k }; scDraw(); }
  } else if (D.kind === 'items') {
    const pt = scXY(e), dx = pt.x - D.x, dy = pt.y - D.y;
    if (!D.moved && Math.hypot(e.clientX - D.cx, e.clientY - D.cy) < 4) return;
    if (!D.moved) { pushUndo(); D.moved = true; }
    for (const [id, [x, y]] of D.start) { const q = scItem(s, id); if (q) { q.x = scSnap(x + dx); q.y = scSnap(y + dy); } }
    scDraw();
  } else if (D.kind === 'port') {
    const pt = scXY(e); if (Math.hypot(e.clientX - D.x, e.clientY - D.y) > 5) D.moved = true;
    SCH.rub.x1 = pt.x; SCH.rub.y1 = pt.y; scDraw();
  }
});
function scUp(e) {
  const s = scCur(), D = SCH.drag; SCH.ptr.delete(e.pointerId);
  if (SCH.ptr.size < 2 && D && D.kind === 'pinch') { SCH.drag = null; return; }
  if (!s || !D) { SCH.drag = null; return; }
  SCH.drag = null;
  if (D.kind === 'port') {
    SCH.rub = null;
    const hit = document.elementFromPoint(e.clientX, e.clientY), tp = hit && hit.closest && hit.closest('.scport');
    if (D.moved && tp && tp.dataset.k !== D.key) { SCH.pend = null; scLinkPorts(D.key, tp.dataset.k); return; }
    if (!D.moved) {
      if (SCH.pend && SCH.pend !== D.key) { const a = SCH.pend; SCH.pend = null; scLinkPorts(a, D.key); return; }
      SCH.pend = SCH.pend === D.key ? null : D.key; if (SCH.pend) toast(t('sc_link_from'), 1800);
    }
    scDraw(); return;
  }
  if (D.kind === 'items') { if (D.moved) scChanged(); return; }
  if (D.kind === 'pan' && !D.moved) {
    if (SCH.tool) { scPlace(SCH.tool, D.x, D.y); return; }
    SCH.sel = new Set(); SCH.pend = null; scInfo(); scDraw();
  }
}
$('#scsvg').addEventListener('pointerup', scUp);
$('#scsvg').addEventListener('pointercancel', e => { SCH.ptr.delete(e.pointerId); SCH.drag = null; SCH.rub = null; scDraw(); });
$('#scsvg').addEventListener('wheel', e => {
  if (!scCur()) return; e.preventDefault();
  const pt = scXY(e), f = Math.exp(e.deltaY * 0.0015), V = scVB(), k = Math.max(0.15, Math.min(8, V.k * f)), r = $('#scsvg').getBoundingClientRect();
  SCH.vb = { k, x: pt.x - (e.clientX - r.left) * k, y: pt.y - (e.clientY - r.top) * k }; scDraw();
}, { passive: false });
$('#scsvg').addEventListener('dblclick', e => { if (!(e.target.closest && (e.target.closest('[data-i]') || e.target.closest('.scport')))) scFit(); });

function scPlace(type, x, y) {
  const s = scCur(); if (!s) return;
  pushUndo();
  const it = scAdd(s, type, x, y, { p: Object.assign({}, SC_PDEF[type] || {}, SC_SYM[type].fx ? { room: '' } : {}), label: '' });
  if (type === 'txt') { it.label = 'Text'; it.p.text = 'Text'; }
  else if (SC_SYM[type].cons || SC_SYM[type].fx) it.label = scLabel(SC_SYM[type].n, scLi()) + (SC_SYM[type].cons ? '\n' + scWatt(it.p.w || 0) : '');
  SCH.sel = new Set([it.id]); scChanged();
}
// the two ends of a new pipe; junctions pick the side that faces the other end
function scJnPort(s, key, other) {
  const [i, pn] = key.split(':'), it = scItem(s, i); if (!it || it.type !== 'jn') return key;
  const q = scEnd(s, other); if (!q) return key;
  const dx = q.x - it.x, dy = q.y - it.y;
  return i + ':' + (Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'e' : 'w') : (dy >= 0 ? 's' : 'n'));
}
function scLinkPorts(a, b) {
  const s = scCur(); if (!s || a === b) return;
  if (a.split(':')[0] === b.split(':')[0]) return;
  const a2 = scJnPort(s, a, b), b2 = scJnPort(s, b, a), isIn = k => /^(in|vli|rli|a|c1)/.test(k.split(':')[1]) && !/^(out)/.test(k.split(':')[1]);
  let from = a2, to = b2; if (isIn(a2) && !isIn(b2)) { from = b2; to = a2; }
  if (s.links.some(l => (l.a === from && l.b === to) || (l.a === to && l.b === from))) { toast(t('sc_linked')); return; }
  pushUndo(); scLink(s, from, to); SCH.sel = new Set(); scChanged();
}
function scDeleteSel() {
  const s = scCur(); if (!s || !SCH.sel.size) return;
  pushUndo();
  s.links = s.links.filter(l => !SCH.sel.has(l.id) && ![...SCH.sel].some(i => l.a.startsWith(i + ':') || l.b.startsWith(i + ':')));
  s.items = s.items.filter(i => !SCH.sel.has(i.id));
  SCH.sel = new Set(); scChanged();
}
function scRotateSel() {
  const s = scCur(); if (!s) return; const its = [...SCH.sel].map(i => scItem(s, i)).filter(Boolean); if (!its.length) return;
  pushUndo(); for (const it of its) it.rot = ((it.rot || 0) + 90) % 360; scChanged();
}

// ---------------- inspector and messages ----------------
function scRoomOptions(cur) {
  const B = P.building, fl = Object.fromEntries(B.floors.map(f => [f.id, f.name]));
  return `<option value="">${esc(t('sc_noroomsel'))}</option>` + B.rooms.map(r => `<option value="${esc(r.id)}"${r.id === cur ? ' selected' : ''}>${esc((r.name || r.id) + ' · ' + (fl[r.floor] || ''))}</option>`).join('');
}
function scInfo() {
  const s = scCur(), el = $('#scinfo'); let h = '';
  if (s && SCH.msgs) {
    h += `<div class="hd"><span>${esc(t('sc_msgs'))}</span><button data-sc="closemsg" aria-label="Close">✕</button></div>` +
      SCH.msgs.map((m, k) => `<button class="msg ${m.lvl}" data-sc="msg" data-k="${k}">${esc(t(m.k, ...m.a))}</button>`).join('');
  }
  if (s && SCH.sel.size === 1) {
    const id = [...SCH.sel][0], it = scItem(s, id), l = s.links.find(q => q.id === id);
    if (it) {
      const S = SC_SYM[it.type], p = it.p || (it.p = {});
      h += `<div class="hd"><span>${esc(scLabel(S.n, scLi()))}</span><span><button data-sc="rot" title="${esc(t('sc_rot'))}">⟳</button><button data-sc="del" title="${esc(t('sc_delitem'))}">🗑</button></span></div>`;
      if (it.type !== 'jn') h += `<label><span>${esc(t('sc_label'))}</span><textarea data-sc="label">${esc(it.label)}</textarea></label>`;
      if (S.cons || S.fx || it.type === 'outlet') h += `<label><span>${esc(t('sc_room'))}</span><select data-sc="room">${scRoomOptions(p.room)}</select></label>`;
      for (const k of Object.keys(SC_PFIELD)) if (k in p) h += `<label><span>${esc(t(SC_PFIELD[k]))}</span><input data-sc="p" data-pk="${k}" inputmode="decimal" value="${esc(p[k])}"></label>`;
    } else if (l) {
      const NT = scNets(s), med = l.med || scMedOf(NT, l.a), M = SC_MED[med] || SC_MED.x;
      h += `<div class="hd"><span>${esc(scLabel(M.n, scLi()))}</span><button data-sc="del" title="${esc(t('sc_delitem'))}">🗑</button></div>`;
    }
  } else if (s && SCH.sel.size > 1) h += `<div class="hd"><span>${SCH.sel.size} ×</span><span><button data-sc="rot">⟳</button><button data-sc="del">🗑</button></span></div>`;
  if (s && !h && s.items.some(i => i.no != null && i.no !== '')) {
    h += `<div class="hd"><span>${esc(t('sc_legend'))}</span></div>` + scLegend(s, scLi()).map(q => `<div style="font-size:12px"><b>${q.no}</b> ${esc(q.name)}</div>`).join('');
  }
  el.innerHTML = h; el.classList.toggle('on', !!h);
}
$('#scinfo').addEventListener('click', e => {
  const b = e.target.closest('[data-sc]'); if (!b) return; const a = b.dataset.sc, s = scCur();
  if (a === 'del') scDeleteSel(); else if (a === 'rot') scRotateSel();
  else if (a === 'closemsg') { SCH.msgs = null; SCH.bad = {}; scRefresh(); }
  else if (a === 'msg' && s) {
    const m = SCH.msgs[+b.dataset.k], it = m && m.item && scItem(s, m.item);
    if (it) { SCH.sel = new Set([it.id]); const V = scVB(); SCH.vb = { k: V.k, x: it.x - V.W * V.k / 2, y: it.y - V.H * V.k / 2 }; scDraw(); scInfo(); }
  }
});
$('#scinfo').addEventListener('change', e => {
  const s = scCur(), a = e.target.dataset.sc; if (!s || !a) return;
  const it = scItem(s, [...SCH.sel][0]); if (!it) return;
  pushUndo();
  if (a === 'label') it.label = e.target.value.slice(0, 120);
  else if (a === 'room') { it.p.room = e.target.value; }
  else if (a === 'p') { const v = parseFloat(String(e.target.value).replace(',', '.')); it.p[e.target.dataset.pk] = Number.isFinite(v) ? v : 0; if (it.p.w != null && SC_SYM[it.type].cons) it.label = (it.label || '').split('\n')[0] + '\n' + scWatt(it.p.w); }
  scChanged(false); scInfo();
});

// ---------------- check, simulation, export ----------------
function scRunCheck() {
  const s = scCur(); if (!s) return;
  SCH.msgs = scCheck(s); SCH.bad = {};
  for (const m of SCH.msgs) if (m.item && m.lvl !== 'ok') SCH.bad[m.item] = SCH.bad[m.item] === 'err' || m.lvl === 'err' ? 'err' : 'warn';
  scDraw(); scInfo();
}
function scSvgString() { const s = scCur(); return s ? scSvgFile(s, scLi()) : ''; }
function scExportSvg() { const s = scCur(); if (!s) return; saveFile(`${s.name.replace(/[^\wÀ-ɏЀ-ӿ .-]+/g, '_')}.svg`, scSvgString()); }
function scExportPng() {
  const s = scCur(); if (!s) return; const bb = scBBox(s), k = 2, url = URL.createObjectURL(new Blob([scSvgString()], { type: 'image/svg+xml' })), img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas'); c.width = Math.round(bb.w * k); c.height = Math.round(bb.h * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
    c.toBlob(b => saveFile(`${s.name.replace(/[^\wÀ-ɏЀ-ӿ .-]+/g, '_')}.png`, b), 'image/png');
  };
  img.onerror = () => { URL.revokeObjectURL(url); toast(t('save_unavail')); };
  img.src = url;
}

// ---------------- schematic -> model ----------------
function scFloorOfRoom(room) { return P.building.floors.find(f => f.id === room.floor); }
function scLevelZ(room) {
  const fl = scFloorOfRoom(room), zs = Object.values(P.nodes).filter(n => { const r = n.room && P.building.rooms.find(q => q.id === n.room); return r && r.floor === room.floor; }).map(n => n.z).sort((a, b) => a - b);
  return zs.length ? zs[zs.length >> 1] : (fl ? fl.elev + 100 : 0);
}
function scRadSpot(room) {
  const sp = typeof windowSpots === 'function' ? windowSpots(room)[0] : null, cx = (room.x0 + room.x1) / 2, cy = (room.y0 + room.y1) / 2;
  if (!sp) return { x: Math.round(cx / 10) * 10, y: Math.round(cy / 10) * 10 };
  const mx = (sp.x0 + sp.x1) / 2, my = (sp.y0 + sp.y1) / 2, d = 150;
  return { x: Math.round((sp.sd === 'W' ? mx + d : sp.sd === 'E' ? mx - d : mx) / 10) * 10, y: Math.round((sp.sd === 'S' ? my + d : sp.sd === 'N' ? my - d : my) / 10) * 10 };
}
/** connect a new terminal to the nearest horizontal pipe on its level (orthogonal, with an elbow) */
function scConnectTerminal(tid) {
  const T = P.nodes[tid]; let best = null;
  for (const sg of Object.values(P.segs)) {
    const A = P.nodes[sg.a], B = P.nodes[sg.b]; if (!A || !B || A.id === tid || B.id === tid) continue;
    if (Math.abs(A.z - T.z) > 400 || Math.abs(B.z - T.z) > 400 || (A.kind === 'terminal' && B.kind === 'terminal')) continue;
    if (A.kind === 'terminal' || B.kind === 'terminal') continue;
    const dx = B.x - A.x, dy = B.y - A.y, L2 = dx * dx + dy * dy; if (!L2) continue;
    const u = clamp(((T.x - A.x) * dx + (T.y - A.y) * dy) / L2, 0, 1), px = A.x + u * dx, py = A.y + u * dy, d = Math.abs(T.x - px) + Math.abs(T.y - py);
    if (!best || d < best.d) best = { d, sid: sg.id, px, py };
  }
  if (!best) return false;
  const j = splitSeg(best.sid, Math.round(best.px), Math.round(best.py));
  const J = P.nodes[j];
  if (J.x === T.x || J.y === T.y) addSeg(j, tid, P.segs[best.sid]);
  else { const e = addNode('junction', T.x, J.y, J.z); addSeg(j, e, P.segs[best.sid]); addSeg(e, tid, P.segs[best.sid]); }
  return true;
}
function scApplyHeat(s, rep) {
  const pl = scHeatPlan(s), B = P.building; let upd = 0, add = 0, del = 0, skip = 0;
  const seen = new Set();
  for (const c of pl.consumers) {
    const it = scItem(s, c.id), n = c.ref && c.ref.node && P.nodes[c.ref.node];
    if (n) { seen.add(n.id); if (c.w > 0 && Math.round(n.demand_w) !== Math.round(c.w)) { n.demand_w = c.w; n.auto = false; upd++; } continue; }
    const room = c.room && B.rooms.find(r => r.id === c.room);
    if (!room) { skip++; continue; }
    const sp = scRadSpot(room), id = addNode('terminal', sp.x, sp.y, scLevelZ(room)), nd = P.nodes[id];
    nd.name = String(c.name || '').slice(0, 60) || nd.name; if (c.w > 0) { nd.demand_w = c.w; nd.auto = false; }
    if (!scConnectTerminal(id)) { rep.warn.push(t('sc_mod_nonet', nd.name)); }
    it.ref = { node: id }; seen.add(id); add++;
  }
  for (const id of (s.refs || [])) {
    const n = P.nodes[id]; if (!n || seen.has(id) || n.kind !== 'terminal') continue;
    for (const sg of Object.values(P.segs)) if (sg.a === id || sg.b === id) delete P.segs[sg.id];
    delete P.nodes[id]; delete P.rooms[id]; del++;
  }
  if (del) cleanup();
  s.refs = [...seen];
  if (pl.gen && (pl.gen.type === 'gas' || pl.gen.type === 'hp')) B.equip.gen = pl.gen.type;
  rep.lines.push(t('sc_mod_heat', upd, add, del, pl.gen ? pl.gen.type === 'gas' ? 'Gas' : 'WP' : '–'));
  if (skip) rep.warn.push(t('sc_mod_noroom', skip));
}
function scApplyVent(s, rep) {
  const pl = scVentPlan(s), B = P.building, by = {}; let n = 0;
  for (const r of pl.rooms) { const o = by[r.room] = by[r.room] || { sup: 0, ext: 0 }; o[r.kind] += r.q; }
  for (const id in by) {
    const room = B.rooms.find(r => r.id === id); if (!room) continue;
    const o = by[id]; room.role = o.sup >= o.ext ? 'supply' : 'extract'; room.sup = Math.round(o.sup); room.ext = Math.round(o.ext); n++;
  }
  B.vent.system = 'mech'; B.vent.hr = clamp(pl.eta, 0, 0.95);
  rep.lines.push(t('sc_mod_vent', n, Math.round(pl.eta * 100)));
}
function scApplyWater(s, rep) {
  const plan = scWaterPlan(s), B = P.building; let add = 0, extra = 0;
  const want = {}; for (const f of plan) { const k = f.room + '|' + f.type; want[k] = (want[k] || 0) + 1; }
  for (const k in want) {
    const [rid, type] = k.split('|'), room = B.rooms.find(r => r.id === rid), T = FIXTURES[type]; if (!room || !T) continue;
    const have = B.fixtures.filter(f => f.room === rid && f.type === type).length;
    for (let i = have; i < want[k]; i++) {
      const sides = ['S', 'E', 'N', 'W'], side = sides[(B.fixtures.filter(f => f.room === rid).length) % 4], rot = { S: 0, E: 90, N: 180, W: 270 }[side], turned = rot === 90 || rot === 270;
      const hw = (turned ? T.d : T.w) / 2, hd = (turned ? T.w : T.d) / 2, gap = 10 + (T.pw || 0), g = 50, k2 = B.fixtures.filter(f => f.room === rid).length;
      let x = clamp(Math.round((room.x0 + (room.x1 - room.x0) * (((k2 * 0.37) % 0.8) + 0.1)) / g) * g, room.x0 + hw, room.x1 - hw), y = clamp(Math.round((room.y0 + (room.y1 - room.y0) * (((k2 * 0.37) % 0.8) + 0.1)) / g) * g, room.y0 + hd, room.y1 - hd);
      if (side === 'S') y = room.y0 + hd + gap; else if (side === 'N') y = room.y1 - hd - gap; else if (side === 'W') x = room.x0 + hw + gap; else x = room.x1 - hw - gap;
      let nn = B.fixtures.length + 1; while (B.fixtures.some(f => f.id === 'S' + nn)) nn++;
      B.fixtures.push({ id: 'S' + nn, type, room: rid, x: Math.round(x), y: Math.round(y), rot }); add++;
    }
    if (have > want[k]) extra += have - want[k];
  }
  rep.lines.push(t('sc_mod_water', add, extra));
}
function scApplyModel() {
  const s = scCur(); if (!s) return;
  if (s.dom === 'el' || s.kind === 'rlt') { toast(t('sc_mod_none'), 5000); return; }
  if (!P.building.rooms.length) { toast(t('sc_nomodel'), 4500); return; }
  const rep = { lines: [], warn: [] };
  pushUndo();
  if (s.dom === 'heat') scApplyHeat(s, rep); else if (s.dom === 'vent') scApplyVent(s, rep); else scApplyWater(s, rep);
  commit();
  SCH.msgs = scCheck(s); SCH.bad = {}; scRefresh();
  toast([...rep.lines, ...rep.warn].join(' · '), 7000);
}

// ---------------- open / close, wiring ----------------
function schemeOpen() {
  if (typeof stationClose === 'function') stationClose();
  SCH.open = true; stage.classList.add('vscheme'); $$('#viewSw button').forEach(b => b.classList.toggle('on', b.id === 'scBtn'));
  P.schemes = P.schemes || [];
  if (!scCur()) SCH.id = P.schemes.length ? P.schemes[0].id : null;
  SCH.vb = null; requestAnimationFrame(() => { scRefresh(); });
}
function schemeClose() { if (!SCH.open) return; SCH.open = false; SCH.tool = null; SCH.pend = null; stage.classList.remove('vscheme'); $('#scBtn').classList.remove('on'); }
$('#scBtn').addEventListener('click', () => { if (SCH.open) { schemeClose(); setView(viewMode); } else schemeOpen(); });
$('#scSel').addEventListener('change', e => { SCH.id = e.target.value; SCH.sel = new Set(); SCH.msgs = null; SCH.bad = {}; SCH.vb = null; scRefresh(); });
$('#scNewBtn').onclick = () => scNewEmpty($('#scGenSel').value);
$('#scGenBtn').onclick = () => scGenerate($('#scGenSel').value);
$('#scCheckBtn').onclick = scRunCheck;
$('#scSimBtn').onclick = () => { SCH.sim = !SCH.sim; scBar(); scDraw(); };
$('#scModBtn').onclick = scApplyModel;
$('#scSvgBtn').onclick = scExportSvg;
$('#scPngBtn').onclick = scExportPng;
$('#scDelBtn').onclick = () => {
  const s = scCur(); if (!s) return;
  pushUndo(); P.schemes = P.schemes.filter(q => q.id !== s.id); SCH.id = P.schemes.length ? P.schemes[0].id : null; SCH.sel = new Set(); SCH.msgs = null; scChanged();
};
window.addEventListener('keydown', e => {
  if (!SCH.open || !$('#modal').hidden) return;
  const tag = e.target.tagName; if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (e.ctrlKey || e.metaKey) return;
  const k = e.key.toLowerCase();
  if (k === 'delete' || k === 'backspace') { e.preventDefault(); scDeleteSel(); } else if (k === 'r') { e.preventDefault(); scRotateSel(); }
  else if (k === 'escape') { SCH.tool = null; SCH.pend = null; SCH.sel = new Set(); scRefresh(); } else if (k === 'f') scFit();
  e.stopImmediatePropagation();
}, true);
new ResizeObserver(() => { if (SCH.open) scDraw(); }).observe($('#scwrap'));
