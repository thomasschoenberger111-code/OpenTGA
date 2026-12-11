// ===================================================================
// Station view ("Anlage"): detailed model of the water distribution station, parts list, designations
// (pure logic in station.js; this file is the thin UI, inlined into the app's block scope by build.py)
// ===================================================================
const STN = { open: false, id: null, hi: 0, vb: null, drag: null };
const stCur = () => (P && P.stations || []).find(s => s.id === STN.id) || null;
function stGenerate() {
  const B = P.building;
  if (!B.fixtures.length) { toast(t('st_nomodel'), 5000); return; }
  const fresh = stationFromModel({ B, FIXTURES, water: SYS && SYS.water, li: scLi(), name: t('st_tpl_name') });
  pushUndo(); P.stations = P.stations || [];
  const old = stCur();
  if (old) { for (const k of ['leak', 'meter', 'prvKW', 'prvWW', 'check', 'drain', 'um', 'reserve']) fresh.cfg[k] = old.cfg[k]; fresh.id = old.id; fresh.name = old.name; P.stations[P.stations.indexOf(old)] = fresh; }
  else P.stations.push(fresh);
  STN.id = fresh.id; STN.hi = 0; STN.vb = null;
  stChanged(); toast(t('st_made', fresh.name, fresh.cfg.outlets.length, stationBom(fresh, scLi()).rows.length), 5000);
}
function stChanged() { scheduleSave(); stRefresh(); }
function stRefresh() { if (!STN.open) return; stBar(); stDraw(); stSide(); }
function stBar() {
  const list = P.stations || [];
  $('#stSel').innerHTML = list.map(s => `<option value="${esc(s.id)}"${s.id === STN.id ? ' selected' : ''}>${esc(s.name)}</option>`).join('') || '<option>–</option>';
  const s = stCur(); for (const id of ['stCsvBtn', 'stSvgBtn', 'stPngBtn', 'stDelBtn', 'stFitBtn']) $('#' + id).disabled = !s;
  $('#stempty').textContent = s ? '' : t('st_none');
}
function stVB() {
  const svg = $('#stsvg'), W = svg.clientWidth || 600, H = svg.clientHeight || 600;
  if (!STN.vb) { const s = stCur(), bb = s ? stationBBox(s) : { x: 0, y: 0, w: 800, h: 1200 }, k = Math.max(bb.w / W, bb.h / H); STN.vb = { k, x: bb.x + bb.w / 2 - W * k / 2, y: bb.y + bb.h / 2 - H * k / 2 }; }
  return { W, H, ...STN.vb };
}
function stDraw() {
  const s = stCur(), svg = $('#stsvg'), V = stVB();
  svg.setAttribute('viewBox', `${V.x} ${V.y} ${V.W * V.k} ${V.H * V.k}`);
  svg.style.color = 'var(--ink)';
  svg.innerHTML = s ? STN_DEFS + stationSvg(s, { li: scLi(), hi: STN.hi }) : '';
}
function stSide() {
  const s = stCur(), el = $('#stside'); if (!s) { el.innerHTML = ''; return; }
  const c = s.cfg, li = scLi(), B = stationBom(s, li), chk = (k, key) => `<label><input type="checkbox" data-st="${k}"${c[k] ? ' checked' : ''}><span>${esc(t(key))}</span></label>`;
  let h = `<h3>${esc(t('st_opts'))}</h3>` +
    `<label><span>${esc(t('st_dn'))}</span><select data-st="dn">${[20, 25, 32, 40].map(v => `<option${v === c.dn ? ' selected' : ''}>${v}</option>`).join('')}</select></label>` +
    `<label><span>${esc(t('st_um'))}</span><select data-st="um">${[50, 100, 200].map(v => `<option${v === c.um ? ' selected' : ''}>${v}</option>`).join('')}</select></label>` +
    chk('leak', 'st_leak') + `<label><span>${esc(t('st_sensors'))}</span><input type="number" min="0" max="40" data-st="sensors" value="${c.sensors}"></label>` +
    chk('meter', 'st_meter') + chk('prvKW', 'st_prvkw') + chk('prvWW', 'st_prvww') + chk('check', 'st_check') + chk('zirc', 'st_zirc') + chk('drain', 'st_drain') +
    `<label><span>${esc(t('st_reserve'))}</span><input type="number" min="0" max="8" data-st="reserve" value="${c.reserve}"></label>`;
  h += `<h3>${esc(t('st_parts'))}</h3><table><thead><tr><th>${esc(t('st_c_pos'))}</th><th>${esc(t('st_c_bmk'))}</th><th>${esc(t('st_c_name'))}</th><th>${esc(t('st_c_dn'))}</th><th>${esc(t('st_c_qty'))}</th></tr></thead><tbody>`;
  for (const r of B.rows) h += `<tr data-pos="${r.pos}" class="${STN.hi === r.pos ? 'hi' : ''}"><td><b>${r.pos}</b></td><td class="bmk">${esc(r.bmk)}</td><td><b>${esc(r.name)}</b><span class="sub">${esc(r.spec)}</span>${r.std ? `<span class="sub">${esc(r.std)}</span>` : ''}</td><td>${esc(r.dn)}</td><td>${fmt(r.qty, r.unit === 'm' ? 1 : 0)} ${esc(r.unit)}</td></tr>`;
  h += `</tbody></table><h3>${esc(t('st_outs'))} (${c.outlets.length})</h3>`;
  c.outlets.forEach((o, k) => { h += `<div class="ol"><b style="color:${STN_MEDC[o.med]}">${o.med === 'kw' ? 'KW' : 'WW'}</b><input type="text" data-ol="${k}" value="${esc(o.label)}"><button data-del="${k}" aria-label="Delete">✕</button></div>`; });
  h += `<div class="add" style="display:flex;gap:6px;margin-top:6px"><button data-add="kw">${esc(t('st_add_kw'))}</button><button data-add="ww">${esc(t('st_add_ww'))}</button></div><p class="note">${esc(t('st_note'))}</p>`;
  const keep = el.scrollTop; el.innerHTML = h; el.scrollTop = keep;
}
function stEdit(fn) { const s = stCur(); if (!s) return; pushUndo(); fn(s.cfg); s.cfg = stationSanitize([s]).length ? stationSanitize([s])[0].cfg : s.cfg; stChanged(); }
$('#stside').addEventListener('change', e => {
  const k = e.target.dataset.st, o = e.target.dataset.ol; if (k) stEdit(c => { c[k] = e.target.type === 'checkbox' ? e.target.checked : +e.target.value; });
  else if (o != null) stEdit(c => { c.outlets[+o].label = e.target.value; });
});
$('#stside').addEventListener('click', e => {
  const del = e.target.closest('[data-del]'), add = e.target.closest('[data-add]'), row = e.target.closest('tr[data-pos]');
  if (del) stEdit(c => { c.outlets.splice(+del.dataset.del, 1); });
  else if (add) stEdit(c => { c.outlets.push({ id: 'o' + (Date.now() % 1e6), med: add.dataset.add, label: (add.dataset.add === 'kw' ? 'KW ' : 'WW ') + (c.outlets.length + 1), room: '', fx: '', d: 16 }); });
  else if (row) { STN.hi = STN.hi === +row.dataset.pos ? 0 : +row.dataset.pos; stDraw(); stSide(); }
});
$('#stsvg').addEventListener('pointerdown', e => {
  const part = e.target.closest && e.target.closest('.stpart'), V = stVB();
  STN.drag = { x: e.clientX, y: e.clientY, vb: { ...STN.vb }, moved: false, part: part ? +part.dataset.pos : null };
  $('#stsvg').setPointerCapture(e.pointerId);
});
$('#stsvg').addEventListener('pointermove', e => {
  const D = STN.drag; if (!D) return; const dx = e.clientX - D.x, dy = e.clientY - D.y;
  if (Math.hypot(dx, dy) > 4) D.moved = true;
  if (D.moved) { STN.vb = { k: D.vb.k, x: D.vb.x - dx * D.vb.k, y: D.vb.y - dy * D.vb.k }; stDraw(); }
});
$('#stsvg').addEventListener('pointerup', () => {
  const D = STN.drag; STN.drag = null; if (!D || D.moved) return;
  STN.hi = D.part && D.part !== STN.hi ? D.part : 0; stDraw(); stSide();
  const r = STN.hi && $(`#stside tr[data-pos="${STN.hi}"]`); if (r) r.scrollIntoView({ block: 'nearest' });
});
$('#stsvg').addEventListener('wheel', e => {
  if (!stCur()) return; e.preventDefault(); const V = stVB(), r = $('#stsvg').getBoundingClientRect(), k = Math.max(0.3, Math.min(8, V.k * Math.exp(e.deltaY * 0.0015)));
  const px = V.x + (e.clientX - r.left) * V.k, py = V.y + (e.clientY - r.top) * V.k;
  STN.vb = { k, x: px - (e.clientX - r.left) * k, y: py - (e.clientY - r.top) * k }; stDraw();
}, { passive: false });
const stFile = () => (stCur().name || 'station').replace(/[^\wÀ-ɏЀ-ӿ .-]+/g, '_');
function stExportPng() {
  const s = stCur(); if (!s) return; const bb = stationBBox(s), url = URL.createObjectURL(new Blob([stationSvgFile(s, scLi())], { type: 'image/svg+xml' })), img = new Image();
  img.onload = () => { const c = document.createElement('canvas'); c.width = Math.round(bb.w); c.height = Math.round(bb.h); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); c.toBlob(b => saveFile(stFile() + '.png', b), 'image/png'); };
  img.onerror = () => { URL.revokeObjectURL(url); toast(t('save_unavail')); }; img.src = url;
}
/** parts list of all stations for the printed report */
function stationReportHtml() {
  let h = ''; const li = scLi();
  for (const s of (P.stations || [])) {
    const B = stationBom(s, li);
    h += `<h2>${esc(s.name)}</h2><table><thead><tr><th>${esc(t('st_c_pos'))}</th><th>${esc(t('st_c_bmk'))}</th><th>${esc(t('st_c_name'))}</th><th>${esc(t('st_c_std'))}</th><th>${esc(t('st_c_dn'))}</th><th>${esc(t('st_c_qty'))}</th></tr></thead><tbody>` +
      B.rows.map(r => `<tr><td>${r.pos}</td><td>${esc(r.bmk)}</td><td style="text-align:left;white-space:normal"><b>${esc(r.name)}</b><br><span class="note">${esc(r.spec)}</span></td><td>${esc(r.std)}</td><td>${esc(r.dn)}</td><td>${fmt(r.qty, r.unit === 'm' ? 1 : 0)} ${esc(r.unit)}</td></tr>`).join('') + '</tbody></table>';
  }
  return h;
}
function stationOpen() { if (typeof schemeClose === 'function') schemeClose(); STN.open = true; stage.classList.add('vstation'); $$('#viewSw button').forEach(b => b.classList.toggle('on', b.id === 'stBtn')); P.stations = P.stations || []; if (!stCur()) STN.id = P.stations.length ? P.stations[0].id : null; STN.vb = null; requestAnimationFrame(stRefresh); }
function stationClose() { if (!STN.open) return; STN.open = false; stage.classList.remove('vstation'); $('#stBtn').classList.remove('on'); }
$('#stBtn').addEventListener('click', () => { if (STN.open) { stationClose(); setView(viewMode); } else stationOpen(); });
$('#stSel').addEventListener('change', e => { STN.id = e.target.value; STN.hi = 0; STN.vb = null; stRefresh(); });
$('#stGenBtn').onclick = stGenerate;
$('#stFitBtn').onclick = () => { STN.vb = null; stDraw(); };
$('#stCsvBtn').onclick = () => { const s = stCur(); if (s) saveFile(stFile() + '.csv', stationCsv(s, scLi())); };
$('#stSvgBtn').onclick = () => { const s = stCur(); if (s) saveFile(stFile() + '.svg', stationSvgFile(s, scLi())); };
$('#stPngBtn').onclick = stExportPng;
$('#stDelBtn').onclick = () => { const s = stCur(); if (!s) return; pushUndo(); P.stations = P.stations.filter(q => q.id !== s.id); STN.id = P.stations.length ? P.stations[0].id : null; STN.hi = 0; stChanged(); };
window.addEventListener('keydown', e => {
  if (!STN.open || !$('#modal').hidden) return; const tag = e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.ctrlKey || e.metaKey) return;
  if (e.key.toLowerCase() === 'f') STN.vb = null, stDraw(); e.stopImmediatePropagation();
}, true);
new ResizeObserver(() => { if (STN.open) stDraw(); }).observe($('#stdraw'));
