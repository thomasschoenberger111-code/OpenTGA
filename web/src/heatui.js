// ===================== heat load: window with all rooms and the way of calculation (inside app.js) =====================
let heatEdgeC = null; const heatEdgesOf = a => { if (!heatEdgeC || heatEdgeC.a !== a) heatEdgeC = { a, e: heatEdges(a) }; return heatEdgeC.e; };
const HEAT_IN = ['uWall', 'uWin', 'uDoor', 'uRoof', 'uFloor', 'uInner', 'dU', 'nInf', 'hr', 'reheat'];
/** the inputs: project values, changed by the planner in P.arch.heat */
function heatCfg() {
  const B = P.building, o = (P.arch && P.arch.heat) || {}, d = { uWall: consU('ext_wall', B.cons.ext_wall).U, uWin: B.cons.window.u, uDoor: HEAT_DOOR_U, uRoof: consU('roof', B.cons.roof).U, uFloor: consU('floor_ground', B.cons.floor_ground).U, uInner: 0.5, dU: 0.05, nInf: B.vent.n_inf, hr: B.vent.hr, reheat: 0 };
  const c = { te: B.site.te, tm: B.site.tm, model: o.model !== false }; for (const k of HEAT_IN) c[k] = Number.isFinite(o[k]) ? o[k] : d[k]; return c;
}
const HEAT_COL = { wall: '#b98a5e', win: '#4aa3df', door: '#8c6bb1', roof: '#7f8c9b', ground: '#7a9a57', tb: '#d8b13c', adj: '#c46a8f', air: '#46b3a5', reheat: '#e2703a' };
const heatK = k => (['inf', 'over', 'mech', 'free'].includes(k) ? 'air' : k);
/** rows for all rooms: [{ id, no, name, lv, A, ti, total, parts, lines }] */
function heatData() {
  if (arch()) return archRooms().map(r => ({ id: r.id, no: r.no, name: r.name + (r.sure ? '' : ' ?'), lv: archLevelName(arch(), r.lv), A: r.A, ti: r.ti, total: r.hl.total, lines: r.hl.lines, T: r.hl.T, V: r.hl.V, rad: r.rad.length }));
  if (!HLR) return [];
  return P.building.rooms.map(r => { const l = HLR.rooms[r.id], f = P.building.floors.find(q => q.id === r.floor), V = l.vent; return { id: r.id, no: roomNo(r), name: r.name || r.id, lv: f ? f.name : '', A: l.A, ti: r.ti, total: l.total, lines: ['wall', 'win', 'tb', 'ground', 'roof', 'adj', 'vent'].filter(k => Math.abs(l[k]) >= 0.5).map(k => ({ k: k === 'vent' ? 'mech' : k, W: l[k] })), T: l.total - V, V, rad: Object.values(P.nodes).filter(n => n.kind === 'terminal' && (q => q && q.id === r.id)(roomAt(P.building, n.x, n.y, n.z))).length }; });
}
const heatBar = (lines, max) => { const s = {}; for (const l of lines) s[heatK(l.k)] = (s[heatK(l.k)] || 0) + Math.max(0, l.W); return `<div style="display:flex;height:10px;border-radius:3px;overflow:hidden;min-width:120px;background:var(--panel2)">${Object.keys(HEAT_COL).filter(k => s[k]).map(k => `<i title="${esc(t('hk_' + k))}: ${fmt(s[k])} W" style="display:block;width:${(s[k] / max * 100).toFixed(2)}%;background:${HEAT_COL[k]}"></i>`).join('')}</div>`; };
function heatLineTable(lines) {
  const src = l => (l.src === true ? t('hk_src_ifc') : l.src === false || ['win', 'door', 'tb'].includes(l.k) ? t('hk_src_prj') : '');
  return `<div class="scroll"><table class="t"><thead><tr><th style="text-align:left">${esc(t('hk_part'))}</th><th>m² / m³/h</th><th>U W/m²K</th><th>Δϑ K</th><th>W</th><th style="text-align:left">${esc(t('hk_src'))}</th></tr></thead><tbody>${lines.map(l => `<tr><td style="text-align:left"><span style="display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:6px;background:${HEAT_COL[heatK(l.k)]}"></span>${esc(t('hk_' + l.k) + (l.n ? ` · ${l.n}` : '') + (l.room ? ` · ${(archRoom(l.room) || {}).no || ''}` : ''))}</td><td>${l.q != null ? fmt(l.q) : l.A != null ? fmt(l.A, 1) : ''}</td><td>${l.q != null ? '0,34' : l.U != null ? fmt(l.U, l.k === 'reheat' ? 0 : 3) + (l.f ? ` × ${fmt(l.f, 2)}` : '') : ''}</td><td>${l.dT != null ? fmt(l.dT, 1) : ''}</td><td><b>${fmt(l.W)}</b></td><td style="text-align:left">${esc(src(l))}</td></tr>`).join('')}</tbody></table></div>`;
}
let heatOpenRoom = null;
function heatHtml() {
  const R = heatData(), S = R.reduce((s, r) => s + r.total, 0), A = R.reduce((s, r) => s + r.A, 0), mx = Math.max(1, ...R.map(r => r.total)), all = R.flatMap(r => r.lines), sum = {}; for (const l of all) sum[heatK(l.k)] = (sum[heatK(l.k)] || 0) + l.W;
  const kpi = (a, b) => `<div style="padding:8px 14px 8px 0"><div style="color:var(--sub);font-size:12px">${esc(a)}</div><div style="font-size:22px;font-weight:700">${b}</div></div>`;
  let h = `<div style="display:flex;flex-wrap:wrap;gap:6px 22px">${kpi(t('hk_total'), `${fmt(S / 1000, 1)} kW`)}${kpi(t('ar_spec'), `${fmt(S / Math.max(1, A))} W/m²`)}${kpi(t('hk_te'), `${fmt(P.building.site.te)} °C`)}${kpi(t('hk_rooms'), fmt(R.length))}</div>` + heatBar(all, Math.max(1, S)) + `<div style="display:flex;flex-wrap:wrap;gap:4px 14px;margin:6px 0 10px;font-size:12.5px">${Object.keys(HEAT_COL).filter(k => Math.abs(sum[k] || 0) > 1).map(k => `<span><i style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${HEAT_COL[k]};margin-right:5px"></i>${esc(t('hk_' + k))} ${fmt(sum[k] / 1000, 1)} kW</span>`).join('')}</div>`;
  if (arch()) { const c = heatCfg(), i = (k, u, d) => `<label class="f"><span>${esc(t('hk_i_' + k))}</span><span class="u"><input type="text" class="num" inputmode="decimal" data-hc="${k}" value="${esc(fnum(k === 'hr' ? c[k] * 100 : +c[k].toFixed(d)))}"><em>${u}</em></span></label>`;
    h += `<details style="margin:6px 0 10px"><summary style="cursor:pointer;font-weight:600">${esc(t('hk_inputs'))}</summary><label class="f"><span>${esc(t('hk_i_model'))}</span><input type="checkbox" data-hc="model"${c.model ? ' checked' : ''} style="justify-self:end;width:22px;height:22px"></label><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:0 24px">${i('te', '°C', 1)}${['uWall', 'uWin', 'uDoor', 'uRoof', 'uFloor', 'uInner'].map(k => i(k, 'W/m²K', 3)).join('')}${i('dU', 'W/m²K', 2)}${i('nInf', '1/h', 2)}${i('hr', '%', 0)}${i('reheat', 'W/m²', 0)}</div><p class="note">${esc(t('hk_inputs_note'))}</p></details>`; }
  h += `<div class="scroll"><table class="t"><thead><tr><th style="text-align:left">Nr.</th><th style="text-align:left">${esc(t('room'))}</th><th>°C</th><th>m²</th><th>${esc(t('hk_T'))} W</th><th>${esc(t('hk_V'))} W</th><th>${esc(t('hk_total'))} W</th><th>W/m²</th><th>${esc(t('ar_radn'))}</th><th style="text-align:left">${esc(t('hk_split'))}</th></tr></thead><tbody>`;
  let lv = null; for (const r of R) { if (r.lv !== lv) { lv = r.lv; const q = R.filter(x => x.lv === lv); h += `<tr class="idx"><td style="text-align:left" colspan="3">${esc(lv)}</td><td>${fmt(q.reduce((s, x) => s + x.A, 0))}</td><td>${fmt(q.reduce((s, x) => s + x.T, 0))}</td><td>${fmt(q.reduce((s, x) => s + x.V, 0))}</td><td>${fmt(q.reduce((s, x) => s + x.total, 0))}</td><td></td><td></td><td></td></tr>`; }
    h += `<tr data-hr="${esc(r.id)}" style="cursor:pointer"><td style="text-align:left">${heatOpenRoom === r.id ? '▾' : '▸'} ${esc(r.no)}</td><td style="text-align:left">${esc(r.name)}</td><td>${fmt(r.ti)}</td><td>${fmt(r.A, 1)}</td><td>${fmt(r.T)}</td><td>${fmt(r.V)}</td><td><b>${fmt(r.total)}</b></td><td>${fmt(r.total / Math.max(0.1, r.A))}</td><td>${r.rad || '–'}</td><td>${heatBar(r.lines, mx)}</td></tr>`;
    if (heatOpenRoom === r.id) h += `<tr><td colspan="10" style="text-align:left;background:var(--panel2);padding:8px 12px">${heatLineTable(r.lines)}</td></tr>`; }
  return h + `</tbody></table></div><p class="note">${esc(t(arch() ? 'hk_note' : 'hk_note_b'))}</p>`;
}
function heatCsv(q) { const L = [t('hk_title')].map(q); L.push(['Nr.', t('room'), '°C', 'm²', t('hk_part'), 'm² / m³/h', 'U', 'ΔT', 'W'].map(q).join(';')); for (const r of heatData()) { for (const l of r.lines) L.push([r.no, r.name, fmt(r.ti), fmt(r.A, 1), t('hk_' + l.k) + (l.n ? ' ' + l.n : ''), l.q != null ? fmt(l.q) : l.A != null ? fmt(l.A, 2) : '', l.U != null ? fmt(l.U, 3) : '', l.dT != null ? fmt(l.dT, 1) : '', fmt(l.W)].map(q).join(';')); L.push([r.no, r.name, fmt(r.ti), fmt(r.A, 1), 'Σ', '', '', '', fmt(r.total)].map(q).join(';')); } return L; }
function heatOpen(room) {
  if (!arch() && !HLR) { toast(t('hk_none'), 5000); return; } if (room) heatOpenRoom = room;
  openModal(t('hk_title'), '', [{ label: 'CSV', fn: () => { const q = s => '"' + String(s).replace(/"/g, '""') + '"'; saveFile(`${fileBase()}_Heizlast.csv`, '\ufeff' + heatCsv(q).join('\r\n') + '\r\n'); } }, { label: t('close'), cls: 'pri', fn: closeModal }], () => { $('#modal').classList.remove('wide'); heatOpenRoom = null; });
  $('#modal').classList.add('wide');
  const fill = () => { const b = $('#mBody'), y = b.scrollTop, o = b.querySelector('details'), op = o && o.open; b.innerHTML = heatHtml(); if (op) b.querySelector('details').open = true; b.scrollTop = y;
    b.querySelectorAll('[data-hr]').forEach(e => { e.onclick = () => { heatOpenRoom = heatOpenRoom === e.dataset.hr ? null : e.dataset.hr; fill(); }; });
    b.querySelectorAll('[data-hc]').forEach(e => { e.onchange = () => { const k = e.dataset.hc, v = parseNum(e.value); pushUndo(); const H = P.arch.heat = { ...(P.arch.heat || {}) }; if (k === 'model') H.model = e.checked; else if (k === 'te') { if (Number.isFinite(v)) { P.building.site.te = clamp(v, -40, 10); P.building.site.key = 'custom'; P.info.theta_e = P.building.site.te; } } else if (Number.isFinite(v)) H[k] = clamp(k === 'hr' ? v / 100 : v, 0, k === 'reheat' ? 100 : k === 'hr' ? 0.95 : 10); else delete H[k]; commit(); fill(); }; }); };
  fill(); if (room) { const e = $(`#mBody [data-hr="${CSS.escape(room)}"]`); if (e) e.scrollIntoView({ block: 'center' }); }
}
/** short block on top of the results tab */
function paneHeat() {
  const R = heatData(); if (!R.length) return ''; const S = R.reduce((s, r) => s + r.total, 0), A = R.reduce((s, r) => s + r.A, 0);
  return `<h3>${esc(t('hk_title'))}</h3>` + ro(t('hk_total'), `${fmt(S / 1000, 1)} kW`, 'hl') + ro(t('ar_spec'), `${fmt(S / Math.max(1, A))} W/m²`) + `<div class="btnrow"><button class="btn pri" data-act="heat">${esc(t('hk_open'))}</button></div>`;
}
