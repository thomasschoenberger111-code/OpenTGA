// ===================== ventilation calculation: tables in the panel, the report and the CSV file (inside app.js) =====================
const vcRoom = id => { const r = P.building.rooms.find(q => q.id === id); return r ? r.name || r.id : id; };
const vcPart = p => (p.k === 'bend' ? t('ft_bend90') : t('vc_p_' + p.k)) + (p.n > 1 ? ` ×${p.n}` : '');
/** all tables of the calculation: [{ title, note, head, rows: [{ c: [...], idx, w }] }] */
function ventTables() {
  const Vn = SYS && SYS.vent, C = Vn && Vn.calc; if (!C) return [];
  const D = Vn.design, out = [], S = D.steps, B = P.building;
  const how = D.dwell ? `${t('vc_f_dw')}\nA = ${fmt(S.A, 1)} m²: −0,002·A² + 1,15·A + 11 = ${fmt(S.qA)} m³/h · ${t('vc_pers')}: ${fmt(B.equip.persons)} × 30 = ${fmt(S.qP)} m³/h · Σ ${t('air_ext')} = ${fmt(S.qE)} m³/h (≤ 1,2·qA)\n→ ${t('vc_req')}: ${fmt(D.q)} m³/h${S.over ? ' · ' + t('vc_over210') : ''}` : `${t('vc_f_use', D.cat)}\nq = n · ${fmt(VENT_CAT[D.cat][0], 1)} + A · ${fmt(VENT_CAT[D.cat][1], 2)} [m³/h]`;
  out.push({ title: t('vc_t_rooms'), note: how, head: [t('room'), 'm²', t('vc_pers'), t('vc_need'), t('vc_set'), '1/h', 'CO₂ ppm', 'dB(A)', t('vc_lim')], rows: B.rooms.filter(r => D.rooms[r.id].sup || D.rooms[r.id].ext || r.sup || r.ext).map(r => {
    const o = D.rooms[r.id], set = r.sup || r.ext, need = o.sup || o.ext, L = C.rooms[r.id], co2 = o.pers && r.sup ? 420 + o.pers * 20e3 / r.sup : null;
    return { pick: 'r:' + r.id, w: set < need * 0.95 || (L && L.L > L.lim + 0.5), c: [`${r.name || r.id} ${r.sup ? '↓' : '↑'}`, fmt(o.A, 1), o.pers ? fmt(o.pers) : '–', fmt(need), fmt(set), fmt(set / o.V, 1), co2 ? fmt(co2) : '–', L ? fmt(L.L) : '–', L ? '≤ ' + L.lim : '–'] };
  }) });
  const F = C.fans, both = f => ['zul', 'abl'].map(k => (F[k] ? f(F[k], k) : '–'));
  const U = PRODUCTS[C.unit.key];
  out.push({ title: t('vc_t_fan'), note: `${U.name} · ${t('vc_fan_note', C.unit.qMax, C.unit.dpMax)}`, head: ['', t('sy_zul'), t('sy_abl')], rows: [
    ['q', f => `${fmt(f.q)} m³/h`], [t('vc_net'), f => `${fmt(f.net)} Pa`], [t('vc_side'), f => `${fmt(f.side)} Pa`], [t('vc_sil'), f => (f.sil ? `L = ${fmt(f.sil.L)} mm · ${fmt(f.sil.dp)} Pa` : t('vc_no'))],
    [t('vc_ext'), f => `${fmt(f.ext)} Pa`], [t('vc_inner'), f => `${fmt(f.inner)} Pa`], [t('vc_power'), f => `${fmt(f.P)} W (η ${fmt(f.eta, 1)})`], ['SFP', f => { const k = C.sfpClass(f); return `${fmt(f.sfp)} W/(m³/s) · SFP ${k < 0 ? 7 : k}`; }],
  ].map(([l, f]) => ({ c: [l, ...both(f)], idx: l === t('vc_ext') })) });
  const H = C.heat;
  out.push({ title: t('vc_t_heat'), note: `Q = 0,34 · q · Δϑ; ϑe = ${fmt(H.te)} °C, ${t('b_hr')} ${fmt(Vn.hr * 100)} %`, head: ['', ''], rows: [[t('vc_tsup'), `${fmt(H.tSup, 1)} °C`], [t('vc_rec'), `${fmt(H.rec / 1000, 2)} kW`], [t('vc_re'), `${fmt(H.re / 1000, 2)} kW`]].map(c => ({ c })) });
  for (const k of ['zul', 'abl', 'aul', 'fol']) {
    const N = C.S[k]; if (!N) continue;
    if (k === 'zul' || k === 'abl') out.push({ title: `${t('sy_' + k)}: ${t('vc_t_paths')}`, note: t('vc_paths_note'), head: [t('room'), t('vc_term'), 'm³/h', 'R·l Pa', 'Z Pa', t('vc_termdp') + ' Pa', t('vc_bal') + ' Pa', 'Δp Pa', t('vc_via')], rows: N.paths.map(p => ({ idx: p.crit, pick: 'r:' + p.term.room, w: p.term.over, c: [vcRoom(p.term.room), `${t('vc_tt_' + p.term.type)} ${p.term.size}`, fmt(p.q), fmt(p.RL, 1), fmt(p.Z + p.C, 1), fmt(p.T, 1), p.crit ? t('idx_tag') : fmt(p.thr, 1), fmt(p.dp + p.thr, 1), p.secs.map(i => N.sections[i].no).join('→')] })) });
    const serves = s => [...new Set(N.paths.filter(p => p.secs.includes(s.no - 1)).map(p => (p.term.type === 'louvre' ? t('vc_tt_louvre') : vcRoom(p.term.room))))];
    out.push({ title: `${t('sy_' + k)}: ${t('vc_t_sec')}`, head: ['Nr.', t('vc_serves'), 'm³/h', 'DN', 'a × b', 'v m/s', 'l m', 'R Pa/m', 'R·l Pa', 'Σζ', 'Z Pa', 'Δp Pa', t('vc_parts')], rows: N.sections.map(s => {
      const sv = serves(s), pc = {}; for (const p of s.parts) { const n = vcPart({ ...p, n: 1 }); pc[n] = (pc[n] || 0) + p.n; } for (const c of s.comp) pc[t('vc_p_' + c.k)] = (pc[t('vc_p_' + c.k)] || 0) + 1;
      return { w: s.v > ventVmax(s.q, D.dwell) * 1.02, c: [s.no, sv.length > 3 ? `${sv.slice(0, 2).join(', ')} +${sv.length - 2}` : sv.join(', '), fmt(s.q), s.d, s.rect ? `${s.rect.w} × ${s.rect.h}` : '–', fmt(s.v, 2), fmt(s.L, 2), fmt(s.R, 2), fmt(s.RL, 1), fmt(s.zeta, 2), fmt(s.Z + s.C, 1), fmt(s.dp, 1), Object.entries(pc).map(([n, c]) => (c > 1 ? `${c}× ${n}` : n)).join(', ')] };
    }) });
  }
  return out;
}
function ventCalcHtml(pick) {
  return ventTables().map(T => `<h2 style="font-size:15px;margin:18px 0 4px">${esc(T.title)}</h2>${T.note ? `<p class="note">${esc(T.note).replace(/\n/g, '<br>')}</p>` : ''}<div class="scroll"><table class="t"><thead><tr>${T.head.map((x, i) => `<th${i ? '' : ' style="text-align:left"'}>${esc(x)}</th>`).join('')}</tr></thead><tbody>${T.rows.map(r => `<tr${r.idx ? ' class="idx"' : ''}${pick && r.pick ? ` data-pick="${esc(r.pick)}"` : ''}>${r.c.map((x, i) => `<td${i ? (r.w ? ' class="w"' : '') : ` style="text-align:left"`}>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`).join('') + `<p class="note">${esc(t('vc_disc'))}</p>`;
}
function ventCsv(q) { const L = []; for (const T of ventTables()) { L.push('', q(T.title)); if (T.head.some(Boolean)) L.push(T.head.map(q).join(';')); for (const r of T.rows) L.push(r.c.map(q).join(';')); } return L; }
function ventCalcOpen() {
  if (!SYS || !SYS.vent || !SYS.vent.calc) { toast(t('v_none')); return; }
  openModal(t('vc_title'), ventCalcHtml(false), [
    { label: 'CSV', fn: () => { const q = s => '"' + String(s).replace(/"/g, '""') + '"'; saveFile(`${(P.name || 'OpenTGA').replace(/[^\p{L}\d._-]+/gu, '_')}_${t('vc_file')}.csv`, '\ufeff' + ventCsv(q).join('\r\n') + '\r\n'); } },
    { label: t('close'), cls: 'pri', fn: closeModal }], () => $('#modal').classList.remove('wide'));
  $('#modal').classList.add('wide');
}
/** inputs and buttons above the ventilation results */
function ventPane() {
  const V = P.building.vent; if (V.system !== 'mech') return '';
  const dw = V.kind !== 'use', D = ventDesign(P.building);
  let h = fSel(t('vc_kind'), 'b.vkind', dw ? 'dwell' : 'use', [['dwell', t('vc_k_dw')], ['use', t('vc_k_use')]]);
  if (!dw) h += fSel(t('vc_cat'), 'b.vcat', V.cat || 'II', [['I', t('vc_c1')], ['II', t('vc_c2')], ['III', t('vc_c3')]]);
  h += `<label class="f"><span>${esc(t('vc_bsk'))}</span><input type="checkbox" data-k="b.vbsk"${V.bsk ? ' checked' : ''} style="justify-self:end;width:22px;height:22px"></label>`;
  h += ro(t('vc_req'), D.incomplete ? t('vc_incomplete') : `${fmt(D.q)} m³/h`, 'hl');
  return h + `<div class="btnrow" style="margin:6px 0"><button class="btn pri" data-act="ventauto"${D.incomplete ? ' disabled' : ''}>${esc(t('vc_apply'))}</button><button class="btn" data-act="ventcalc">${esc(t('vc_show'))}</button></div>`;
}
