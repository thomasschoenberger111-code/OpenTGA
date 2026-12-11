// ===================================================================
// OpenTGA plant assemblies: detailed model of a drinking-water distribution station
// (mounting board with leak protection, filters, pressure reducers, meters, check valves
//  and cold/hot distribution manifolds), its parts list and its designations.
//
//   station = { id, name, cfg }       cfg is all that is stored; geometry and parts list are derived
//   cfg     = { dn, pitch, leak, meter, prvKW, prvWW, check, zirc, drain, um, sensors, reserve,
//               outlets: [{ id, med: 'kw'|'ww', label, room, fx, d }] }
//
//   stationFromModel(ctx)   outlets from the fixtures of the building model
//   stationLayout(cfg)      positions (mm) of all parts and pipes on the board
//   stationBom(st, li)      parts list: position, designation, type/standard, DN, quantity
//   stationSvg(st, o)       drawing (front view of the board, to scale, shaded)
//   stationCsv(st, li)      parts list as CSV
// Parts are described generically (no manufacturer data, see ADR-7); the standards given are the
// product standards the parts have to meet, they do not replace the manufacturer's approval.
// ===================================================================

const STN_MEDC = { kw: '#2563d6', ww: '#d42a3c' };
const STN_MEDN = { kw: ['Kaltwasser', 'Холодная вода', 'Cold water'], ww: ['Warmwasser', 'Горячая вода', 'Hot water'] };
const stL = (a, li) => (a && (a[li] != null ? a[li] : a[2])) || '';
const stEsc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// order of the positions in the list = flow order from the supply line to the consumer
const STN_ORDER = ['mkh', 'kh', 'flt', 'gau', 'prv', 'wzh', 'rv', 'col', 'zrv', 'drn', 'ab', 'abp', 'plug', 'ctl', 'sen', 'plt', 'pipe', 'fit', 'clp', 'lbl'];
const STN_PART = {
  mkh: { code: 'MKH', n: ['Motor-Kugelhahn (Leckageschutz)', 'Шаровой кран с электроприводом (защита от протечек)', 'Motorised ball valve (leak protection)'], std: 'DIN EN 13828' },
  kh: { code: 'KH', n: ['Absperr-Kugelhahn', 'Запорный шаровой кран', 'Isolating ball valve'], std: 'DIN EN 13828' },
  flt: { code: 'FLT', n: ['Rückspülfilter (Feinfilter)', 'Промывной фильтр тонкой очистки', 'Back-flushing fine filter'], std: 'DIN EN 13443-1' },
  gau: { code: 'MAN', n: ['Manometer 0–10 bar', 'Манометр 0–10 бар', 'Pressure gauge 0–10 bar'], std: 'DIN EN 837-1' },
  prv: { code: 'DM', n: ['Druckminderer', 'Редуктор давления', 'Pressure reducing valve'], std: 'DIN EN 1567' },
  wzh: { code: 'WZ', n: ['Wasserzähler', 'Счётчик воды', 'Water meter'], std: 'DIN EN ISO 4064 / MID' },
  rv: { code: 'RV', n: ['Rückflussverhinderer (Typ EA)', 'Обратный клапан (тип EA)', 'Backflow preventer (type EA)'], std: 'DIN EN 13959, DIN EN 1717' },
  col: { code: 'VB', n: ['Verteilerbalken', 'Распределительный коллектор', 'Distribution manifold'], std: 'DIN 1988-200' },
  zrv: { code: 'ZRV', n: ['Zirkulations-Regulierventil, thermostatisch', 'Терморегулирующий циркуляционный клапан', 'Thermostatic circulation balancing valve'], std: 'DVGW W 553' },
  drn: { code: 'KFE', n: ['Entleerungshahn (KFE)', 'Дренажный кран (KFE)', 'Drain cock (KFE)'], std: 'DIN EN 13828' },
  ab: { code: 'AB', n: ['Abgangs-Kugelhahn ¾″ Euro-Konus', 'Шаровой кран отвода ¾″ (евроконус)', 'Branch ball valve ¾″ Euro-cone'], std: 'DIN EN 13828' },
  abp: { code: 'AR', n: ['Anschlussrohr Mehrschichtverbund', 'Подводящая труба (металлополимер)', 'Branch pipe, multilayer composite'], std: 'DVGW W 542' },
  plug: { code: 'BS', n: ['Blindstopfen ¾″ (Reserveabgang)', 'Заглушка ¾″ (резервный отвод)', 'Blanking plug ¾″ (spare port)'], std: '' },
  ctl: { code: 'LS', n: ['Leckageschutz-Steuergerät', 'Блок управления защитой от протечек', 'Leak-protection control unit'], std: '' },
  sen: { code: 'LK', n: ['Leckagesensor (Wassermelder)', 'Датчик протечки', 'Leak sensor'], std: '' },
  plt: { code: 'MP', n: ['Montageplatte', 'Монтажная плита', 'Mounting board'], std: '' },
  pipe: { code: 'RO', n: ['Verbindungsrohr Mehrschichtverbund', 'Соединительная труба (металлополимер)', 'Connecting pipe, multilayer composite'], std: 'DVGW W 542' },
  fit: { code: 'FT', n: ['Pressfitting / Anschlussverschraubung', 'Пресс-фитинг / резьбовое соединение', 'Press fitting / union'], std: 'DVGW W 534' },
  clp: { code: 'RS', n: ['Rohrschelle mit Schalldämmeinlage', 'Хомут с звукоизоляцией', 'Pipe clip with sound insulation'], std: 'DIN 4109' },
  lbl: { code: 'SCH', n: ['Beschriftungsschild', 'Маркировочная табличка', 'Label plate'], std: '' },
};

// ---------------------------------------------------------------- configuration
function stationDefault() {
  return { dn: 25, pitch: 50, leak: true, meter: true, prvKW: true, prvWW: false, check: true, zirc: true, drain: true, um: 100, sensors: 2, reserve: 2, outlets: [] };
}
const stNum = (v, d) => (Number.isFinite(+v) && v !== null && v !== '' ? +v : d);
function stationSanitize(a) {
  if (!Array.isArray(a)) return [];
  const out = [];
  for (const s of a.slice(0, 20)) {
    if (!s || typeof s.id !== 'string') continue;
    const c = s.cfg && typeof s.cfg === 'object' ? s.cfg : {}, D = stationDefault();
    const cfg = { dn: [20, 25, 32, 40].includes(+c.dn) ? +c.dn : D.dn, pitch: 50, leak: c.leak !== false, meter: c.meter !== false, prvKW: c.prvKW !== false, prvWW: !!c.prvWW,
      check: c.check !== false, zirc: c.zirc !== false, drain: c.drain !== false, um: [50, 100, 200].includes(+c.um) ? +c.um : 100,
      sensors: Math.max(0, Math.min(40, Math.round(stNum(c.sensors, 2)))), reserve: Math.max(0, Math.min(8, Math.round(stNum(c.reserve, 2)))), outlets: [] };
    const ids = new Set();
    for (const o of (Array.isArray(c.outlets) ? c.outlets : []).slice(0, 60)) {
      if (!o || (o.med !== 'kw' && o.med !== 'ww')) continue;
      let id = String(o.id || '').slice(0, 20) || 'o' + (cfg.outlets.length + 1); while (ids.has(id)) id += 'x'; ids.add(id);
      cfg.outlets.push({ id, med: o.med, label: String(o.label ?? '').slice(0, 60), room: String(o.room ?? '').slice(0, 20), fx: String(o.fx ?? '').slice(0, 20), d: +o.d === 20 ? 20 : 16 });
    }
    out.push({ id: s.id.slice(0, 30), name: String(s.name ?? '').slice(0, 80), cfg });
  }
  return out;
}
/** Outlets from the fixtures of the model. ctx: { B, FIXTURES, water, li, name } */
function stationFromModel(ctx) {
  const { B, FIXTURES: FX } = ctx, li = ctx.li || 0, cfg = stationDefault(), outs = [];
  const fl = Object.fromEntries((B.floors || []).map((f, k) => [f.id, f.elev != null ? f.elev : k]));
  const rooms = Object.fromEntries((B.rooms || []).map(r => [r.id, r]));
  const fx = (B.fixtures || []).filter(f => FX[f.type] && rooms[f.room]).slice().sort((a, b) => fl[rooms[a.room].floor] - fl[rooms[b.room].floor] || (rooms[a.room].name || a.room).localeCompare(rooms[b.room].name || b.room) || a.id.localeCompare(b.id));
  const short = s => String(s).replace(/ mit .*$| с .*$| with .*$/i, '').replace(/ \(.*\)$/, '').trim();
  for (const f of fx) {
    const T = FX[f.type], rn = rooms[f.room].name || f.room, lab = short(stL(T.name, li)) + ' ' + rn;
    for (const med of ['kw', 'ww']) if ((med === 'kw' ? T.c : T.h) > 0) outs.push({ id: 'o' + (outs.length + 1), med, label: lab.slice(0, 44), room: f.room, fx: f.id, d: f.type === 'bw' ? 20 : 16 });
  }
  cfg.outlets = outs;
  const vs = ctx.water && ctx.water.vsHouse; cfg.dn = vs > 1.2 ? 32 : vs > 0 && vs <= 0.55 ? 20 : 25;
  cfg.sensors = Math.max(2, new Set(outs.map(o => o.room)).size);
  cfg.zirc = outs.some(o => o.med === 'ww');
  return { id: 'ST' + Date.now().toString(36) + Math.floor(Math.random() * 1e3), name: ctx.name || ['Wasserverteilstation', 'Водораспределительный узел', 'Water distribution station'][li], cfg };
}

// ---------------------------------------------------------------- geometry (mm; x right, y down; origin = upper left corner of the board)
function stationLayout(cfg) {
  const kw = cfg.outlets.filter(o => o.med === 'kw'), ww = cfg.outlets.filter(o => o.med === 'ww');
  const N = Math.max(kw.length, ww.length, 1) + (cfg.reserve || 0), pitch = cfg.pitch || 50;
  const Lcol = N * pitch + 100, side = 150, W = Math.max(820, Lcol + 2 * (side + 120) + 60);
  const xW = side, xK = W - side, cx0 = Math.round((W - Lcol - 25) / 2), yCW = 1190, yCK = 1340, yEnd = yCK + 370, H = yEnd + 40;
  const inst = [], pipes = [], cnt = {};
  const add = (t, med, x, y, extra) => { const k = med + t; cnt[k] = (cnt[k] || 0) + 1; const i = Object.assign({ t, med, x, y, bmk: `${med ? med.toUpperCase() + '-' : ''}${STN_PART[t].code}${cnt[k]}` }, extra || {}); inst.push(i); return i; };
  const pipe = (x0, y0, x1, y1, med, d) => pipes.push({ x0, y0, x1, y1, med, d: d || cfg.dn });
  for (const [med, x] of [['ww', xW], ['kw', xK]]) {
    const yC = med === 'ww' ? yCW : yCK;
    if (cfg.leak) add('mkh', med, x, 170);
    add('kh', med, x, 280);
    add('flt', med, x, 385);
    add('gau', med, x + (med === 'ww' ? 95 : -95), 380, { on: 'flt' });
    if (med === 'kw' ? cfg.prvKW : cfg.prvWW) { add('prv', med, x, 860); add('gau', med, x + (med === 'ww' ? 95 : -95), 870, { on: 'prv' }); }
    if (cfg.meter) add('wzh', med, x, 975);
    if (cfg.check) add('rv', med, x, 1075);
    const cEnd = med === 'ww' ? cx0 : cx0 + 25 + Lcol;
    pipe(x, 150, x, yC, med); pipe(x, yC, cEnd, yC, med);
  }
  // manifolds: same number of ports on both, the cold ports sit half a pitch to the side so the hot branches pass between them
  const colW = { med: 'ww', x0: cx0, x1: cx0 + Lcol, y: yCW }, colK = { med: 'kw', x0: cx0 + 25, x1: cx0 + 25 + Lcol, y: yCK };
  const ports = { ww: [], kw: [] };
  for (let k = 0; k < N; k++) { ports.ww.push(colW.x0 + 50 + k * pitch); ports.kw.push(colK.x0 + 50 + k * pitch); }
  add('col', 'ww', (colW.x0 + colW.x1) / 2, yCW, { x0: colW.x0, x1: colW.x1, n: N });
  add('col', 'kw', (colK.x0 + colK.x1) / 2, yCK, { x0: colK.x0, x1: colK.x1, n: N });
  const outs = [];
  for (const [med, list] of [['ww', ww], ['kw', kw]]) {
    const yC = med === 'ww' ? yCW : yCK;
    for (let k = 0; k < N; k++) {
      const x = ports[med][k], o = list[k];
      if (!o) { add('plug', med, x, yC + 22); continue; }
      const nth = list.indexOf(o) + 1, a = add('ab', med, x, yC + 46, { o, nth });
      a.bmk = `${med.toUpperCase()}-AB${String(nth).padStart(2, '0')}`;
      const len = yEnd - (yC + 66); pipe(x, yC + 66, x, yEnd - 26, med, o.d);
      outs.push({ bmk: a.bmk, med, label: o.label, d: o.d, len, x, room: o.room, fx: o.fx });
    }
  }
  if (cfg.zirc && ww.length) add('zrv', 'ww', colW.x1 + 55, yCW);
  if (cfg.drain) add('drn', 'kw', colK.x0 - 30, yCK);
  const ctl = cfg.leak ? add('ctl', '', W / 2, 190) : null;
  return { W, H, N, pitch, Lcol, xW, xK, yCW, yCK, yEnd, ports, inst, pipes, outs, ctl, colW, colK, kw, ww };
}

// ---------------------------------------------------------------- parts list
function stSpec(t, cfg, L, n) {
  const dn = cfg.dn, sp = {
    mkh: [`DN ${dn}, PN 16, 12-V-Stellantrieb, Schließzeit ≈ 20 s, Handnotbetätigung`, `DN ${dn}, PN 16, привод 12 В, время закрытия ≈ 20 с, ручное аварийное управление`, `DN ${dn}, PN 16, 12 V actuator, closing time ≈ 20 s, manual override`],
    kh: [`DN ${dn}, PN 16, Messing, Innengewinde, Hebel farbig (kalt blau, warm rot)`, `DN ${dn}, PN 16, латунь, внутренняя резьба, ручка цветная (холодная синяя, горячая красная)`, `DN ${dn}, PN 16, brass, female thread, coloured lever (cold blue, hot red)`],
    flt: [`DN ${dn}, PN 16, Filtereinsatz ${cfg.um} µm Edelstahl, Rückspülung, Manometeranschluss`, `DN ${dn}, PN 16, фильтрующий элемент ${cfg.um} мкм (нерж. сталь), обратная промывка, штуцер манометра`, `DN ${dn}, PN 16, ${cfg.um} µm stainless-steel element, back-flush, gauge port`],
    gau: ['Ø 63, Anschluss G ¼ radial, Messbereich 0–10 bar', 'Ø 63, штуцер G ¼ радиальный, диапазон 0–10 бар', 'Ø 63, G ¼ radial, range 0–10 bar'],
    prv: [`DN ${dn}, Einstellbereich 1,5–6 bar, Hinterdruck 4 bar, Manometeranschluss`, `DN ${dn}, диапазон 1,5–6 бар, давление после редуктора 4 бар, штуцер манометра`, `DN ${dn}, adjustable 1.5–6 bar, outlet 4 bar, gauge port`],
    wzh: [`Qn 2,5 m³/h, Baulänge 110 mm, Anschluss G 1″, Kaltwasser bis 30 °C, Warmwasser bis 90 °C`, `Qn 2,5 м³/ч, строительная длина 110 мм, G 1″, холодная до 30 °C, горячая до 90 °C`, `Qn 2.5 m³/h, length 110 mm, G 1″, cold up to 30 °C, hot up to 90 °C`],
    rv: [`DN ${dn}, PN 16, kontrollierbar, mit Prüfanschluss`, `DN ${dn}, PN 16, контролируемый, с контрольным штуцером`, `DN ${dn}, PN 16, testable, with test port`],
    col: [`Edelstahl, Querschnitt DN ${dn}, ${L.N} Abgänge ¾″ Euro-Konus, Teilung ${cfg.pitch} mm, Länge ${L.Lcol} mm, Endkappen`, `нерж. сталь, сечение DN ${dn}, ${L.N} отводов ¾″ евроконус, шаг ${cfg.pitch} мм, длина ${L.Lcol} мм, торцевые заглушки`, `stainless steel, DN ${dn} section, ${L.N} branches ¾″ Euro-cone, pitch ${cfg.pitch} mm, length ${L.Lcol} mm, end caps`],
    zrv: ['DN 15, Regelbereich 35–65 °C, Messing', 'DN 15, диапазон регулирования 35–65 °C, латунь', 'DN 15, range 35–65 °C, brass'],
    drn: ['½″ mit Schlauchverschraubung und Kappe', '½″ со шланговым соединением и заглушкой', '½″ with hose union and cap'],
    ab: ['¾″ Euro-Konus, Messing, Hebel farbig', '¾″ евроконус, латунь, цветная ручка', '¾″ Euro-cone, brass, coloured lever'],
    abp: ['Ø 16 × 2,0 (Badewanne Ø 20 × 2,25), mit Pressverbinder und Euro-Konus-Anschluss', 'Ø 16 × 2,0 (ванна Ø 20 × 2,25), пресс-соединитель с евроконусом', 'Ø 16 × 2.0 (bathtub Ø 20 × 2.25), press connector with Euro-cone nut'],
    plug: ['¾″ Euro-Konus, Messing', '¾″ евроконус, латунь', '¾″ Euro-cone, brass'],
    ctl: ['230 V AC, 2 Stellantriebe 12 V, Sensoreingänge, potentialfreier Meldekontakt', '230 В AC, 2 привода 12 В, входы датчиков, сухой контакт сигнализации', '230 V AC, 2 actuators 12 V, sensor inputs, potential-free alarm contact'],
    sen: ['Kabelsensor oder Funksensor, Montage am tiefsten Punkt', 'проводной или радиодатчик, установка в нижней точке', 'wired or radio sensor, mounted at the lowest point'],
    plt: [`${L.W} × ${L.H} mm, Multiplex 18 mm oder pulverbeschichteter Stahl, wandbefestigt`, `${L.W} × ${L.H} мм, фанера 18 мм или окрашенная сталь, крепление к стене`, `${L.W} × ${L.H} mm, 18 mm plywood or powder-coated steel, wall-mounted`],
    pipe: [`Ø ${dn === 20 ? '26 × 3,0' : dn === 25 ? '32 × 3,0' : dn === 32 ? '40 × 3,5' : '50 × 4,0'} (DN ${dn})`, `Ø ${dn === 20 ? '26 × 3,0' : dn === 25 ? '32 × 3,0' : dn === 32 ? '40 × 3,5' : '50 × 4,0'} (DN ${dn})`, `Ø ${dn === 20 ? '26 × 3.0' : dn === 25 ? '32 × 3.0' : dn === 32 ? '40 × 3.5' : '50 × 4.0'} (DN ${dn})`],
    fit: ['Schätzung: 2 je Einbauteil, Bögen an den Zuleitungen', 'оценка: 2 на каждый элемент, отводы на подводках', 'estimate: 2 per inline part, elbows on the feed lines'],
    clp: ['je ≈ 400 mm Rohrlänge', 'на каждые ≈ 400 мм трубы', 'one per ≈ 400 mm of pipe'],
    lbl: ['Kennzeichnung Abgang, Medium und Strömungsrichtung', 'маркировка отвода, среды и направления потока', 'marking of branch, medium and flow direction'],
  };
  return sp[t];
}
function stationBom(st, li) {
  li = li || 0; const cfg = st.cfg, L = stationLayout(cfg), by = {};
  for (const i of L.inst) (by[i.t] = by[i.t] || []).push(i);
  const pipeLen = (pred) => L.pipes.filter(pred).reduce((s, p) => s + Math.abs(p.x1 - p.x0) + Math.abs(p.y1 - p.y0), 0) / 1000;
  const feedM = pipeLen(p => p.d === cfg.dn), branchM = pipeLen(p => p.d !== cfg.dn);
  const branch16 = pipeLen(p => p.d === 16), branch20 = pipeLen(p => p.d === 20);
  const inline = ['mkh', 'kh', 'flt', 'prv', 'wzh', 'rv'].reduce((s, t) => s + (by[t] || []).length, 0);
  const extra = {
    ctl: cfg.leak ? [{ bmk: 'LS-1', med: '', qty: 1 }] : [], sen: cfg.leak ? [{ bmk: 'LK-1…' + cfg.sensors, med: '', qty: cfg.sensors }] : [], plt: [{ bmk: 'MP-1', med: '', qty: 1 }],
    pipe: [{ bmk: 'RO-1…', med: '', qty: +feedM.toFixed(1), unit: 'm' }], fit: [{ bmk: 'FT-1…', med: '', qty: inline * 2 + 2 }],
    clp: [{ bmk: 'RS-1…', med: '', qty: Math.ceil((feedM + branchM) * 1000 / 400) }], lbl: [{ bmk: 'SCH-1…', med: '', qty: L.outs.length + 4 }],
  };
  const rows = []; let pos = 0;
  for (const t of STN_ORDER) {
    let list = (by[t] || []).map(i => ({ bmk: i.bmk, med: i.med, qty: 1 }));
    if (t === 'abp') list = L.outs.map(o => ({ bmk: o.bmk.replace('AB', 'AR'), med: o.med, qty: 1, d: o.d }));
    if (extra[t]) list = extra[t];
    if (t === 'gau') { /* gauges of all lines */ }
    if (!list.length) continue;
    pos++; const P = STN_PART[t];
    let qty = list.reduce((s, q) => s + q.qty, 0), unit = list[0].unit || (t === 'abp' ? 'Stk' : 'Stk');
    let name = stL(P.n, li), spec = stL(stSpec(t, cfg, L), li), med = [...new Set(list.map(q => q.med).filter(Boolean))].map(m => m.toUpperCase()).join(' / ');
    let bmk = list.map(q => q.bmk).join(', ');
    if (t === 'abp') { spec += ` · Ø16: ${branch16.toFixed(1)} m, Ø20: ${branch20.toFixed(1)} m`; if (bmk.length > 60) bmk = list[0].bmk + ' … ' + list[list.length - 1].bmk; }
    if (t === 'ab' && bmk.length > 60) bmk = list[0].bmk + ' … ' + list[list.length - 1].bmk;
    if (t === 'plug' && bmk.length > 60) bmk = list[0].bmk + ' … ' + list[list.length - 1].bmk;
    rows.push({ pos, t, bmk, name, spec, std: P.std, dn: ['mkh', 'kh', 'flt', 'prv', 'rv', 'pipe', 'col'].includes(t) ? 'DN ' + cfg.dn : t === 'zrv' ? 'DN 15' : t === 'wzh' ? 'G 1″' : t === 'ab' || t === 'plug' ? '¾″' : t === 'abp' ? '16/20' : '', qty: unit === 'm' ? qty : Math.round(qty), unit, med });
    for (const i of by[t] || []) i.pos = pos;
  }
  const posOf = {}; for (const r of rows) posOf[r.t] = r.pos;
  return { rows, posOf, outlets: L.outs.map((o, k) => ({ no: k + 1, bmk: o.bmk, med: o.med, label: o.label, d: o.d, len: Math.round(o.len) })), L, W: L.W, H: L.H };
}
function stationCsv(st, li) {
  const B = stationBom(st, li), q = s => '"' + String(s == null ? '' : s).replace(/"/g, '""') + '"';
  const head = [['Pos.', 'Kennzeichen', 'Benennung', 'Typ / Ausführung', 'Norm', 'DN / Anschluss', 'Menge', 'Einheit', 'Medium'], ['Поз.', 'Обозначение', 'Наименование', 'Тип / исполнение', 'Норма', 'DN / присоединение', 'Кол-во', 'Ед.', 'Среда'], ['Pos.', 'Designation', 'Name', 'Type / version', 'Standard', 'DN / connection', 'Qty', 'Unit', 'Medium']][li || 0];
  let s = '﻿' + head.join(';') + '\n';
  for (const r of B.rows) s += [r.pos, r.bmk, r.name, r.spec, r.std, r.dn, String(r.qty).replace('.', ','), r.unit, r.med].map(q).join(';') + '\n';
  s += '\n' + [['Abgang', 'Medium', 'Entnahmestelle', 'Rohr Ø', 'Länge mm'], ['Отвод', 'Среда', 'Точка водоразбора', 'Труба Ø', 'Длина мм'], ['Branch', 'Medium', 'Fixture', 'Pipe Ø', 'Length mm']][li || 0].join(';') + '\n';
  for (const o of B.outlets) s += [o.bmk, o.med.toUpperCase(), o.label, o.d, o.len].map(q).join(';') + '\n';
  return s;
}

// ---------------------------------------------------------------- drawing
const STN_DEFS = `<defs>
<linearGradient id="stMetal" x1="0" x2="1"><stop offset="0" stop-color="#8d939b"/><stop offset=".35" stop-color="#f3f5f7"/><stop offset=".7" stop-color="#c3c8cf"/><stop offset="1" stop-color="#7f858d"/></linearGradient>
<linearGradient id="stBrass" x1="0" x2="1"><stop offset="0" stop-color="#8f6f26"/><stop offset=".4" stop-color="#ecd48c"/><stop offset=".75" stop-color="#c29a3c"/><stop offset="1" stop-color="#6f541b"/></linearGradient>
<linearGradient id="stBowl" x1="0" x2="1"><stop offset="0" stop-color="#b3afa0"/><stop offset=".3" stop-color="#fcfbf4"/><stop offset=".75" stop-color="#dcd9ca"/><stop offset="1" stop-color="#a09c8c"/></linearGradient>
<linearGradient id="stYellow" x1="0" x2="1"><stop offset="0" stop-color="#c79a00"/><stop offset=".4" stop-color="#ffe45c"/><stop offset="1" stop-color="#b58a00"/></linearGradient>
<linearGradient id="stWhite" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d7d9d2"/></linearGradient>
<linearGradient id="stPipeV" x1="0" x2="1"><stop offset="0" stop-color="#a9afb7"/><stop offset=".3" stop-color="#f4f6f8"/><stop offset=".65" stop-color="#cfd4da"/><stop offset="1" stop-color="#9097a0"/></linearGradient>
<linearGradient id="stPipeH" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a9afb7"/><stop offset=".3" stop-color="#f4f6f8"/><stop offset=".65" stop-color="#cfd4da"/><stop offset="1" stop-color="#9097a0"/></linearGradient>
<filter id="stShadow" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="6" dy="8" stdDeviation="7" flood-color="#000" flood-opacity=".35"/></filter>
</defs>`;
const stR = (x, y, w, h, f, rx, ex) => `<rect x="${+x.toFixed(1)}" y="${+y.toFixed(1)}" width="${w}" height="${h}" fill="${f}"${rx ? ` rx="${rx}"` : ''} stroke="#2a2d31" stroke-width="2"${ex ? ' ' + ex : ''}/>`;
const stC = (x, y, r, f, sw) => `<circle cx="${+x.toFixed(1)}" cy="${+y.toFixed(1)}" r="${r}" fill="${f}" stroke="#2a2d31" stroke-width="${sw == null ? 2 : sw}"/>`;
function stnPart(i, cfg, L) {
  const { x, y } = i, mc = STN_MEDC[i.med] || '#666';
  switch (i.t) {
    case 'mkh': return stR(x - 12, y - 40, 24, 14, 'url(#stMetal)') + stR(x - 34, y - 130, 68, 92, 'url(#stYellow)', 12) + stC(x, y - 84, 22, '#eceef0') + `<path d="M${x} ${y - 84}l12-10" stroke="#2a2d31" stroke-width="4"/>` + stR(x - 25, y - 30, 50, 60, 'url(#stBrass)', 6);
    case 'kh': return stR(x - 23, y - 30, 46, 60, 'url(#stBrass)', 6) + stR(x - 6, y - 52, 12, 24, 'url(#stMetal)') + stR(x + 4, y - 66, 76, 15, mc, 7) + stC(x + 80, y - 58, 10, mc);
    case 'flt': return stR(x - 70, y - 96, 140, 18, '#4a4d52', 3) + stR(x - 42, y - 30, 84, 60, 'url(#stBrass)', 8) + stC(x - 30, y - 30, 10, 'url(#stMetal)') + stC(x + 30, y - 30, 10, 'url(#stMetal)')
      + stR(x - 56, y + 30, 112, 22, 'url(#stMetal)', 4) + `<path d="M${x - 52} ${y + 52}h104v200q0 14-14 24l-24 22h-28l-24-22q-14-10-14-24z" fill="url(#stBowl)" stroke="#2a2d31" stroke-width="2"/>` + stC(x, y + 312, 12, 'url(#stBrass)');
    case 'gau': { const on = i.on === 'flt' ? 1 : 1; return `<path d="M${x} ${y + 30}v42h${i.med === 'ww' ? -95 : 95}" fill="none" stroke="#b58a2a" stroke-width="8"/>` + stC(x, y, 31, '#2f3338') + stC(x, y, 26, '#fff', 1) + `<path d="M${x} ${y}l14-13" stroke="#c1121f" stroke-width="3.5" stroke-linecap="round"/>` + stC(x, y, 3.5, '#2a2d31', 0); }
    case 'prv': return stR(x - 28, y - 34, 56, 68, 'url(#stBrass)', 6) + stR(x - 33, y - 100, 66, 66, 'url(#stMetal)', 10) + stC(x, y - 68, 14, '#e9ebee');
    case 'wzh': return stR(x - 32, y - 52, 64, 104, 'url(#stBrass)', 8) + stC(x, y, 38, '#fbfbf7') + `<path d="M${x - 24} ${y + 14}h48M${x} ${y}l16-18" stroke="#2a2d31" stroke-width="3" fill="none"/>`;
    case 'rv': return stR(x - 25, y - 36, 50, 72, 'url(#stBrass)', 8) + `<path d="M${x - 12} ${y - 14}h24l-12 28z" fill="#fff" stroke="#2a2d31" stroke-width="2"/>`;
    case 'col': {
      let g = stR(i.x0 - 14, i.y - 15, i.x1 - i.x0 + 28, 30, 'url(#stPipeH)', 8) + stR(i.x0 - 22, i.y - 20, 16, 40, 'url(#stMetal)', 4) + stR(i.x1 + 6, i.y - 20, 16, 40, 'url(#stMetal)', 4);
      return g + `<rect x="${i.x0 + 8}" y="${i.y - 15}" width="30" height="30" fill="${mc}" opacity=".85"/>`;
    }
    case 'zrv': return stR(x - 24, y - 20, 48, 40, 'url(#stBrass)', 6) + stR(x - 16, y - 70, 32, 50, 'url(#stMetal)', 8) + stC(x, y - 50, 7, '#c1121f', 1);
    case 'drn': return stR(x - 16, y + 14, 32, 36, 'url(#stBrass)', 5) + stR(x - 8, y + 50, 16, 22, 'url(#stMetal)', 3);
    case 'ab': return stR(x - 14, y - 20, 28, 40, 'url(#stBrass)', 5) + stR(x + 6, y - 6, 36, 12, mc, 5) + stC(x + 42, y, 9, mc) + stR(x - 11, y + 18, 22, 8, 'url(#stMetal)', 2);
    case 'plug': return stR(x - 10, y - 8, 20, 22, 'url(#stMetal)', 3);
    case 'ctl': return stR(x - 95, y - 85, 190, 170, 'url(#stWhite)', 24) + stC(x + 18, y, 54, 'url(#stWhite)', 3) + stC(x + 18, y, 40, '#eceee9', 2) + [-34, 0, 34].map((d, k) => stC(x - 68, y + d, 7, k === 2 ? '#e2a400' : '#2e9e4f', 1.5)).join('');
    default: return '';
  }
}
function stBadge(x, y, no, on) { return `<g class="stbadge${on ? ' on' : ''}"><circle cx="${x}" cy="${y}" r="24" fill="${on ? '#ffd23f' : '#fff'}" stroke="#16181d" stroke-width="3"/><text x="${x}" y="${y + 9.5}" font-size="27" font-weight="700" text-anchor="middle" fill="#16181d" stroke="none">${no}</text></g>`; }
function stationBBox(st) { const L = stationLayout(st.cfg); return { x: -70, y: -110, w: L.W + 140, h: L.H + 110 + 330 }; }
/** inner SVG content. o: { li, hi: highlighted position, labels } */
function stationSvg(st, o) {
  o = o || {}; const li = o.li || 0, cfg = st.cfg, B = stationBom(st, li), L = B.L, hi = o.hi || 0;
  let g = `<g filter="url(#stShadow)">${stR(0, 0, L.W, L.H, '#454a51', 10)}</g>` + [[34, 34], [L.W - 34, 34], [34, L.H - 34], [L.W - 34, L.H - 34]].map(p => stC(p[0], p[1], 9, '#9aa0a8', 2)).join('');
  // pipes: shaded tubes, joints and medium bands
  for (const p of L.pipes) {
    const w = p.d >= 20 && p.d !== 20 ? 28 : p.d === 20 ? 20 : 16, vert = p.x0 === p.x1, a = Math.min(p.x0, p.x1), b = Math.min(p.y0, p.y1), len = Math.abs(p.x1 - p.x0) + Math.abs(p.y1 - p.y0);
    g += vert ? `<rect x="${p.x0 - w / 2}" y="${b}" width="${w}" height="${len}" fill="url(#stPipeV)" stroke="#2a2d31" stroke-width="1.5"/>` : `<rect x="${a}" y="${p.y0 - w / 2}" width="${len}" height="${w}" fill="url(#stPipeH)" stroke="#2a2d31" stroke-width="1.5"/>`;
    if (p.d === cfg.dn && len > 150) g += vert ? `<rect x="${p.x0 - w / 2}" y="${b + len * 0.5 - 8}" width="${w}" height="16" fill="${STN_MEDC[p.med]}" opacity=".9"/>` : '';
    if (p.d === cfg.dn) g += stC(p.x1, p.y1, w / 2 + 1, 'url(#stMetal)', 1.5);
  }
  // clips on the feed lines
  for (const p of L.pipes) if (p.d === cfg.dn && p.x0 === p.x1) for (let y = p.y0 + 90; y < p.y1 - 40; y += 400) if (!L.inst.some(i => i.x === p.x0 && Math.abs(i.y - y) < 130)) g += stR(p.x0 - 22, y - 7, 44, 14, '#25282c', 4);
  const mk = (i, inner) => `<g data-pos="${i.pos || ''}" data-bmk="${stEsc(i.bmk)}" class="stpart${hi && i.pos === hi ? ' hi' : ''}">${inner}</g>`;
  for (const i of L.inst) if (i.t !== 'ab' && i.t !== 'plug') g += mk(i, stnPart(i, cfg, L));
  for (const i of L.inst) if (i.t === 'ab' || i.t === 'plug') g += mk(i, stnPart(i, cfg, L));
  // end connectors of the branch pipes
  for (const ou of L.outs) g += stR(ou.x - 11, L.yEnd - 26, 22, 26, 'url(#stBrass)', 3);
  // cables of the leak protection
  if (L.ctl) { const c = L.ctl, y0 = 20; g += `<path d="M${c.x} ${c.y - 85}V${y0}H${L.xW}V40M${c.x} ${y0}H${L.xK}V40" fill="none" stroke="#111" stroke-width="5" stroke-dasharray="14 7"/>`; }
  // numbers: one per position, on the first part of the position
  const seen = new Set();
  for (const i of L.inst) { if (!i.pos || seen.has(i.pos)) continue; seen.add(i.pos); const dx = i.t === 'col' ? i.x0 - 40 : i.t === 'ctl' ? -118 : i.t === 'zrv' ? 40 : i.t === 'drn' ? -40 : -62, dy = i.t === 'ab' || i.t === 'plug' ? 70 : i.t === 'flt' ? -40 : i.t === 'col' ? -42 : i.t === 'mkh' ? -86 : -4; g += stBadge(i.t === 'col' ? dx : i.x + dx, i.y + dy, i.pos, hi === i.pos); }
  for (const t of ['plt', 'sen', 'pipe', 'fit', 'clp', 'lbl']) if (B.posOf[t]) { const k = B.posOf[t]; /* positions without a single place: listed below the board */ }
  // outlet labels under the board
  for (const ou of L.outs) g += `<text transform="translate(${ou.x + 6} ${L.H + 20}) rotate(90)" font-size="19" fill="currentColor" stroke="none"><tspan fill="${STN_MEDC[ou.med]}" font-weight="700">${ou.med === 'kw' ? 'KW' : 'WW'}</tspan> ${stEsc(ou.label.slice(0, 30))}</text>`;
  const sub = [B.posOf.plt, B.posOf.pipe, B.posOf.fit, B.posOf.clp, B.posOf.lbl, B.posOf.sen].filter(Boolean);
  g += `<text x="0" y="-60" font-size="30" font-weight="700" fill="currentColor" stroke="none">${stEsc(st.name)}</text>` +
    `<text x="0" y="-26" font-size="22" fill="currentColor" stroke="none" opacity=".7">${L.W} × ${L.H} mm · DN ${cfg.dn} · ${L.N} ${['Abgänge je Verteiler', 'отводов на коллектор', 'branches per manifold'][li]}${sub.length ? ' · ' + ['weiter:', 'также:', 'also:'][li] + ' ' + sub.sort((a, b) => a - b).join(', ') : ''}</text>`;
  g += `<g font-size="24" stroke="none"><rect x="${L.W - 250}" y="-72" width="22" height="22" fill="${STN_MEDC.kw}"/><text x="${L.W - 222}" y="-54" fill="currentColor">${stL(STN_MEDN.kw, li)}</text><rect x="${L.W - 250}" y="-42" width="22" height="22" fill="${STN_MEDC.ww}"/><text x="${L.W - 222}" y="-24" fill="currentColor">${stL(STN_MEDN.ww, li)}</text></g>`;
  return g;
}
function stationSvgFile(st, li) {
  const bb = stationBBox(st);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bb.x} ${bb.y} ${bb.w} ${bb.h}" width="${Math.round(bb.w / 2)}" height="${Math.round(bb.h / 2)}" font-family="IBM Plex Sans,Arial,sans-serif" style="color:#16181d"><rect x="${bb.x}" y="${bb.y}" width="${bb.w}" height="${bb.h}" fill="#fff"/>` + STN_DEFS + stationSvg(st, { li }) + '</svg>\n';
}

if (typeof module !== 'undefined') {
  module.exports = { STN_PART, STN_ORDER, stationDefault, stationSanitize, stationFromModel, stationLayout, stationBom, stationCsv, stationSvg, stationSvgFile, stationBBox, STN_DEFS };
}
