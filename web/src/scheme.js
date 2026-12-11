// ===================================================================
// OpenTGA schematics (Fließ- und Strangschemata): pure functions, no DOM, node-testable.
//
//   scheme  = { id, name, dom: 'heat'|'vent'|'el'|'water', gen: bool, seq: {i, l}, items: [], links: [] }
//   item    = { id, type, x, y, rot (0/90/180/270), label, no, p: {…values}, ref: {…link to the model} }
//   link    = { id, a: 'item:port', b: 'item:port', col?, mid? }        (drawn a -> b = flow direction)
//
//   scNew / scAdd / scLink       build a scheme
//   scRoute / scPort             geometry of pipes (orthogonal)
//   scNets / scCheck             nets, media and the rule check ("Prüfen")
//   schemeHeat / schemeVent / schemeEl / schemeWater / schemeRltFull    model -> scheme
//   scHeatPlan / scVentPlan / scWaterPlan                               scheme -> model data
//   scSvg                        drawing (static SVG, also used for the export)
// Symbols follow the style of ISO 14617 / DIN 28000-4 (simplified).
// ===================================================================

const SC_DIRS = ['up', 'right', 'down', 'left'];
const SC_DV = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };

// media: colour, dash, name [de, ru, en]
const SC_MED = {
  vl: { c: '#d42a3c', n: ['Vorlauf', 'Подача', 'Flow'] },
  rl: { c: '#2f6fd6', d: '9 6', n: ['Rücklauf', 'Обратка', 'Return'] },
  kw: { c: '#2e9e4f', n: ['Kaltwasser', 'Холодная вода', 'Cold water'] },
  ww: { c: '#e0482a', n: ['Warmwasser', 'Горячая вода', 'Hot water'] },
  zirk: { c: '#9b4dca', d: '9 6', n: ['Zirkulation', 'Циркуляция', 'Circulation'] },
  zul: { c: '#e8890c', n: ['Zuluft', 'Приточный воздух', 'Supply air'] },
  abl: { c: '#2563d6', n: ['Abluft', 'Вытяжной воздух', 'Extract air'] },
  aul: { c: '#2e9e4f', n: ['Außenluft', 'Наружный воздух', 'Outdoor air'] },
  fol: { c: '#7a7f87', n: ['Fortluft', 'Удаляемый воздух', 'Exhaust air'] },
  uml: { c: '#8e44c9', n: ['Umluft', 'Рециркуляция', 'Recirculated air'] },
  wrg: { c: '#0e9aa7', n: ['Wärmerückgewinnung', 'Рекуперация', 'Heat recovery'] },
  el: { c: '#b8860b', n: ['Strom', 'Электричество', 'Power'] },
  ctrl: { c: '#c026d3', d: '4 4', w: 1.5, n: ['Regelung', 'Регулирование', 'Control'] },
  x: { c: '#3a3f47', n: ['neutral', 'нейтрально', 'neutral'] },
};

const scEsc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const scTx = (x, y, s, sz = 11, anchor = 'middle', ex = '') => `<text x="${x}" y="${y}" font-size="${sz}" text-anchor="${anchor}" stroke="none" fill="currentColor" ${ex}>${scEsc(s)}</text>`;

// ---------------------------------------------------------------- symbols
const SC_SYM = {};
// ports: name -> [x, y, direction, medium, optional]; thru: pairs of ports that belong to the same net
function scDef(id, dom, grp, n, w, h, ports, draw, o) { SC_SYM[id] = Object.assign({ id, dom, grp, n, w, h, ports, draw, thru: [] }, o || {}); }
const BOW = '<path d="M-14-9L0 0L-14 9ZM14-9L0 0L14 9Z"/>';
const MOT = '<path d="M0 0V-13"/><circle cy="-21" r="8"/>' + scTx(0, -17.5, 'M', 10);
const AIRL = (id, dom, grp, n, w, h, draw, o) => scDef(id, dom, grp, n, w, h, { in: [-w / 2, 0, 'left', 'x'], out: [w / 2, 0, 'right', 'x'] }, draw, Object.assign({ thru: [['in', 'out']] }, o || {}));

// ---- common
scDef('jn', 'all', 'c', ['Verbindung', 'Узел', 'Junction'], 6, 6, { n: [0, 0, 'up', 'x'], e: [0, 0, 'right', 'x'], s: [0, 0, 'down', 'x'], w: [0, 0, 'left', 'x'] },
  () => '<circle r="3.2" fill="currentColor"/>', { thru: [['n', 'e'], ['e', 's'], ['s', 'w']], hidden: true });
scDef('txt', 'all', 'c', ['Text', 'Текст', 'Text'], 40, 16, {}, it => scTx(0, 4, (it.p && it.p.text) || it.label || 'Text', (it.p && it.p.size) || 13, 'middle', 'font-weight="600"'), { plain: true });
scDef('frame', 'all', 'c', ['Rahmen', 'Рамка', 'Frame'], 200, 120, {}, it => `<rect x="${-(it.p.w || 200) / 2}" y="${-(it.p.h || 120) / 2}" width="${it.p.w || 200}" height="${it.p.h || 120}" rx="6" stroke-dasharray="10 6" fill="none"/>` + scTx(-(it.p.w || 200) / 2 + 8, -(it.p.h || 120) / 2 + 15, it.label || '', 11, 'start'), { plain: true, noLabel: true });

// ---- heating
const HP = (x, y, d, m) => [x, y, d, m];
scDef('boiler', 'heat', 'h_gen', ['Wärmeerzeuger (Kessel)', 'Теплогенератор (котёл)', 'Heat generator (boiler)'], 60, 90,
  { vl: HP(0, -45, 'up', 'vl'), rl: HP(0, 45, 'down', 'rl') },
  () => '<rect x="-30" y="-45" width="60" height="90" rx="3"/><path d="M-12-18H12L-12 18H12"/>', { code: 'WE', gen: 'gas', lab: [-38, 0, 'end'] });
scDef('hp', 'heat', 'h_gen', ['Wärmepumpe', 'Тепловой насос', 'Heat pump'], 60, 90,
  { vl: HP(0, -45, 'up', 'vl'), rl: HP(0, 45, 'down', 'rl') },
  () => '<rect x="-30" y="-45" width="60" height="90" rx="3"/><circle cy="-6" r="14"/><path d="M-9-6H9M3-12L9-6L3 0"/>' + scTx(0, 34, 'WP', 12), { code: 'WP', gen: 'hp', lab: [-38, 0, 'end'] });
scDef('pump', 'heat', 'h_arm', ['Umwälzpumpe', 'Циркуляционный насос', 'Circulation pump'], 36, 36,
  { in: HP(-18, 0, 'left', 'x'), out: HP(18, 0, 'right', 'x') },
  () => '<circle r="17"/><path d="M-9-10L16 0L-9 10Z" fill="currentColor"/>', { thru: [['in', 'out']], code: 'P', spin: true });
scDef('sv', 'heat', 'h_arm', ['Sicherheitsventil', 'Предохранительный клапан', 'Safety valve'], 30, 52,
  { in: HP(0, 26, 'down', 'x') },
  () => '<path d="M0 26V10"/><path d="M-10-4H10L0 10Z"/><path d="M0-4V-8L-6-12L6-17L-6-22L6-26L0-29"/>', { code: 'SV', lab: [18, 4, 'start'] });
scDef('mag', 'heat', 'h_arm', ['Ausdehnungsgefäß', 'Расширительный бак', 'Expansion vessel'], 44, 62,
  { in: HP(0, -31, 'up', 'x') },
  () => '<path d="M0-31V-14"/><circle cy="8" r="22"/><path d="M-22 8H22"/>', { code: 'MAG', lab: [28, 8, 'start'] });
scDef('v2', 'heat', 'h_arm', ['Durchgangsventil (Stellventil)', 'Проходной клапан', 'Two-way valve'], 32, 44,
  { a: HP(-16, 0, 'left', 'x'), b: HP(16, 0, 'right', 'x') }, it => BOW + (it.p.motor === false ? '' : MOT), { thru: [['a', 'b']], code: '2WV' });
scDef('v3', 'heat', 'h_arm', ['Dreiwegeventil (Mischer)', 'Трёхходовой клапан (смеситель)', 'Three-way valve (mixer)'], 32, 54,
  { a: HP(-16, 0, 'left', 'x'), b: HP(16, 0, 'right', 'x'), ab: HP(0, 16, 'down', 'x') },
  it => '<path d="M-16-9L0 0L-16 9ZM16-9L0 0L16 9ZM-9 16L0 0L9 16Z"/>' + (it.p.motor === false ? '' : MOT), { thru: [['a', 'ab']], code: '3WV' });
scDef('srv', 'heat', 'h_arm', ['Strangregulierventil', 'Балансировочный клапан', 'Balancing valve'], 32, 36,
  { a: HP(-16, 0, 'left', 'x'), b: HP(16, 0, 'right', 'x') }, () => BOW + '<path d="M-6-17H6L-6-7H6Z" fill="currentColor"/>', { thru: [['a', 'b']], code: 'SRV' });
scDef('cap', 'heat', 'h_arm', ['Absperrventil (Kappenventil)', 'Запорный клапан', 'Shut-off valve'], 32, 32,
  { a: HP(-16, 0, 'left', 'x'), b: HP(16, 0, 'right', 'x') }, () => BOW + '<path d="M0 0V-12M-5-12H5"/>', { thru: [['a', 'b']], code: 'AV' });
scDef('strainer', 'heat', 'h_arm', ['Schmutzfänger', 'Грязевик', 'Strainer'], 28, 28,
  { a: HP(-14, 0, 'left', 'x'), b: HP(14, 0, 'right', 'x') }, () => '<rect x="-14" y="-14" width="28" height="28"/><path d="M-14 14L14-14"/>', { thru: [['a', 'b']], code: 'SF' });
scDef('check', 'heat', 'h_arm', ['Rückschlagventil', 'Обратный клапан', 'Check valve'], 30, 30,
  { a: HP(-15, 0, 'left', 'x'), b: HP(15, 0, 'right', 'x') }, () => '<circle r="10"/><path d="M-15 0H-10M10 0H15M-4-6L-4 6"/>', { thru: [['a', 'b']], code: 'RV' });
scDef('hw', 'heat', 'h_arm', ['Hydraulische Weiche', 'Гидравлическая стрелка', 'Hydraulic separator'], 30, 170,
  { vli: HP(-15, -70, 'left', 'vl'), vlo: HP(15, -70, 'right', 'vl'), rli: HP(15, 70, 'right', 'rl'), rlo: HP(-15, 70, 'left', 'rl') },
  () => '<rect x="-15" y="-85" width="30" height="170" rx="8"/>', { thru: [['vli', 'vlo'], ['rli', 'rlo']], code: 'HW', lab: [20, 0, 'start'] });
scDef('buf', 'heat', 'h_arm', ['Pufferspeicher', 'Буферная ёмкость', 'Buffer tank'], 44, 170,
  { vli: HP(-22, -70, 'left', 'vl'), vlo: HP(22, -70, 'right', 'vl'), rli: HP(22, 70, 'right', 'rl'), rlo: HP(-22, 70, 'left', 'rl') },
  () => '<rect x="-22" y="-85" width="44" height="170" rx="14"/><path d="M-22-50H22M-22 50H22" stroke-dasharray="3 4"/>', { thru: [['vli', 'vlo'], ['rli', 'rlo']], code: 'PS', lab: [28, 0, 'start'] });
scDef('dhw', 'heat', 'h_arm', ['Trinkwarmwasserspeicher', 'Бойлер ГВС', 'DHW cylinder'], 54, 92,
  { vl: HP(-27, -22, 'left', 'vl'), rl: HP(-27, 22, 'left', 'rl'), kw: HP(0, 46, 'down', 'kw'), ww: HP(0, -46, 'up', 'ww') },
  () => '<rect x="-27" y="-46" width="54" height="92" rx="14"/><path d="M-27-22H-8L-16-12L-8-2L-16 8L-8 18H-27" /> ' + scTx(10, 4, 'TWW', 11), { code: 'SP' });
scDef('wmz', 'heat', 'h_arm', ['Wärmemengenzähler', 'Теплосчётчик', 'Heat meter'], 30, 30,
  { a: HP(-15, 0, 'left', 'x'), b: HP(15, 0, 'right', 'x') }, () => '<rect x="-15" y="-15" width="30" height="30"/>' + scTx(0, 5, 'Q', 14), { thru: [['a', 'b']], code: 'WMZ' });
const RADP = { top: HP(0, -28, 'up', 'vl'), bot: HP(0, 28, 'down', 'rl') };
scDef('rad', 'heat', 'h_con', ['Heizkörper', 'Радиатор', 'Radiator'], 38, 56, RADP,
  () => '<rect x="-19" y="-28" width="38" height="56"/><path d="M-10-21V21M0-21V21M10-21V21"/>', { code: 'HK', cons: true, lab: [26, 0, 'start'] });
scDef('konv', 'heat', 'h_con', ['Konvektor', 'Конвектор', 'Convector'], 38, 56, RADP,
  () => '<rect x="-19" y="-28" width="38" height="56"/><path d="M-12-14H12M-12 0H12M-12 14H12" stroke-dasharray="3 3"/>', { code: 'KV', cons: true, lab: [26, 0, 'start'] });
scDef('fbh', 'heat', 'h_con', ['Fußbodenheizung', 'Тёплый пол', 'Underfloor heating'], 38, 56, RADP,
  () => '<rect x="-19" y="-28" width="38" height="56"/><path d="M-11-19H11V-9H-11V1H11V11H-11V21"/>', { code: 'FBH', cons: true, lab: [26, 0, 'start'] });
scDef('ahx', 'heat', 'h_con', ['Lufterhitzer', 'Калорифер', 'Air heater'], 38, 56, RADP,
  () => '<rect x="-19" y="-28" width="38" height="56"/><path d="M-11-18L11-9L-11 0L11 9L-11 18"/>', { code: 'LE', cons: true, lab: [26, 0, 'start'] });

// ---- ventilation (air flows from left to right; rotate 180° for the other direction)
const ZIG = '<path d="M-14-14L14-7L-14 0L14 7L-14 14"/>';
AIRL('damper', 'vent', 'v_air', ['Jalousieklappe', 'Воздушный клапан', 'Damper'], 30, 60, () => '<rect x="-15" y="-30" width="30" height="60"/><path d="M-9 20L9 8M-9 4L9-8M-9-12L9-24"/>', { code: 'K' });
AIRL('vfilter', 'vent', 'v_air', ['Luftfilter', 'Воздушный фильтр', 'Air filter'], 30, 60, () => '<rect x="-15" y="-30" width="30" height="60"/><path d="M-15 30L15-30M-15 6L3-30M-3 30L15-6"/>', { code: 'F' });
AIRL('silencer', 'vent', 'v_air', ['Schalldämpfer', 'Шумоглушитель', 'Silencer'], 44, 60, () => '<rect x="-22" y="-30" width="44" height="60"/><path d="M-11-30V30M0-30V30M11-30V30"/>', { code: 'SD' });
AIRL('heater', 'vent', 'v_air', ['Lufterhitzer (Vor-/Nacherhitzer)', 'Воздухонагреватель', 'Air heating coil'], 34, 60, () => '<rect x="-17" y="-30" width="34" height="60"/><path d="M-11-22L11-11L-11 0L11 11L-11 22"/>', { code: 'LE', coil: true, lab: [0, -46, 'middle'], extra: { c1: [-8, 30, 'down', 'vl', true], c2: [8, 30, 'down', 'rl', true] } });
AIRL('cooler', 'vent', 'v_air', ['Luftkühler', 'Воздухоохладитель', 'Air cooler'], 34, 60, () => '<rect x="-17" y="-30" width="34" height="60"/><path d="M-11-22L11-11L-11 0L11 11L-11 22"/>', { code: 'LK', coil: true, lab: [0, -46, 'middle'], extra: { c1: [-8, 30, 'down', 'rl', true], c2: [8, 30, 'down', 'rl', true] } });
AIRL('humid', 'vent', 'v_air', ['Befeuchter', 'Увлажнитель', 'Humidifier'], 40, 60, () => '<rect x="-20" y="-30" width="40" height="60"/><path d="M0-16Q8-4 0 6Q-8-4 0-16Z"/><path d="M-12 18H12" stroke-dasharray="3 3"/>', { code: 'BF', extra: { act: [0, -30, 'up', 'ctrl', true], w: [0, 30, 'down', 'x', true] } });
AIRL('dropsep', 'vent', 'v_air', ['Tropfenabscheider', 'Каплеуловитель', 'Droplet separator'], 26, 60, () => '<rect x="-13" y="-30" width="26" height="60"/><path d="M-13-18L0-9L-13 0L0 9L-13 18" />', { code: 'TA' });
AIRL('fan', 'vent', 'v_air', ['Ventilator', 'Вентилятор', 'Fan'], 52, 52, () => '<circle r="24"/><path d="M-6-24L24 0M-6 24L24 0"/>', { code: 'V', spin: true });
scDef('mix', 'vent', 'v_air', ['Mischkammer', 'Смесительная камера', 'Mixing chamber'], 64, 60,
  { in: [-32, 0, 'left', 'aul'], out: [32, 0, 'right', 'zul'], uml: [0, 30, 'down', 'uml', true] },
  () => '<rect x="-32" y="-30" width="64" height="60"/><path d="M-32-30L32 30M-32 30L32-30"/>', { code: 'MK' });
scDef('wrg', 'vent', 'v_air', ['Wärmeübertrager (Kreuzgegenstrom)', 'Рекуператор', 'Heat exchanger (recuperator)'], 80, 170,
  { ai: [-40, -70, 'left', 'aul'], zo: [40, -70, 'right', 'zul'], abi: [40, 70, 'right', 'abl'], fo: [-40, 70, 'left', 'fol'] },
  () => '<rect x="-40" y="-85" width="80" height="170"/><path d="M-40-85L40 85M-40 85L40-85"/><path d="M-28-70H28M-28 70H28" stroke-dasharray="2 4"/>', { code: 'WRG', lab: [46, 0, 'start'] });
scDef('coil', 'vent', 'v_air', ['Wärmetauscher (Kreislaufverbund)', 'Теплообменник (контур)', 'Run-around coil'], 40, 60,
  { in: [-20, 0, 'left', 'x'], out: [20, 0, 'right', 'x'], c1: [-10, 30, 'down', 'wrg', true], c2: [10, 30, 'down', 'wrg', true] },
  () => '<rect x="-20" y="-30" width="40" height="60"/><path d="M-12-22L12-11L-12 0L12 11L-12 22"/>', { thru: [['in', 'out']], code: 'WT' });
scDef('dist', 'vent', 'v_air', ['Verteilkammer', 'Распределительная камера', 'Distribution chamber'], 56, 60,
  { in: [28, 0, 'right', 'abl'], out: [-28, 0, 'left', 'fol'], up: [0, -30, 'up', 'uml', true] },
  () => '<rect x="-28" y="-30" width="56" height="60"/>', { code: 'VK' });
scDef('outlet', 'vent', 'v_air', ['Luftdurchlass', 'Воздухораспределитель', 'Air terminal'], 40, 40,
  { in: [-20, 0, 'left', 'x'] }, () => '<circle r="19"/><path d="M-13-13L13 13M-13 13L13-13"/>', { code: 'LD', terminal: true, lab: [26, 0, 'start'] });
scDef('air_in', 'vent', 'v_air', ['Luft ein/aus (Pfeil)', 'Вход/выход воздуха', 'Air in/out'], 56, 26,
  { out: [28, 0, 'right', 'aul'], in: [-28, 0, 'left', 'x', true] }, () => '<path d="M-28-12H12L28 0L12 12H-28Z"/>', { code: 'LA', lab: [0, 26, 'middle'] });
scDef('air_out', 'vent', 'v_air', ['Luft aus (Pfeil)', 'Выход воздуха', 'Air out'], 56, 26,
  { in: [28, 0, 'right', 'fol'] }, () => '<path d="M28-12H-12L-28 0L-12 12H28Z"/>', { code: 'LA', lab: [0, 26, 'middle'] });
scDef('sensor', 'vent', 'v_ctrl', ['Fühler (Temperatur/Feuchte)', 'Датчик (T/влажность)', 'Sensor (temp./humidity)'], 28, 28,
  { s: [0, 14, 'down', 'ctrl'] }, it => '<circle r="14"/>' + scTx(0, 4, (it.p && it.p.code) || 'T', 13), { code: 'T' });
scDef('ctrl', 'vent', 'v_ctrl', ['Regler', 'Регулятор', 'Controller'], 36, 36,
  { in1: [-18, -10, 'left', 'ctrl', true], in2: [-18, 0, 'left', 'ctrl', true], in3: [-18, 10, 'left', 'ctrl', true], out: [18, 0, 'right', 'ctrl', true] },
  () => '<rect x="-18" y="-18" width="36" height="36"/><path d="M-18-18L18 18M-18 18L18-18"/>', { code: 'R' });
scDef('actuator', 'vent', 'v_ctrl', ['Stellventil mit Antrieb', 'Регулирующий клапан', 'Control valve'], 32, 44,
  { a: [-16, 0, 'left', 'x', true], b: [16, 0, 'right', 'x', true], act: [0, -29, 'up', 'ctrl', true] }, () => BOW + MOT, { thru: [['a', 'b']], code: 'SV' });

// ---- electrical (single-line diagram, top to bottom)
scDef('feed', 'el', 'e_main', ['Netzanschluss', 'Ввод питания', 'Mains connection'], 56, 40,
  { out: [0, 20, 'down', 'el'] }, () => '<rect x="-28" y="-20" width="56" height="40" rx="4"/>' + scTx(0, 5, '3~ 400 V', 11), { code: 'NA' });
scDef('meter', 'el', 'e_main', ['Zähler', 'Счётчик', 'Meter'], 44, 44,
  { in: [0, -22, 'up', 'el'], out: [0, 22, 'down', 'el'] }, () => '<rect x="-22" y="-22" width="44" height="44"/>' + scTx(0, 5, 'kWh', 11), { thru: [['in', 'out']], code: 'Z' });
scDef('mainsw', 'el', 'e_main', ['Hauptschalter', 'Главный выключатель', 'Main switch'], 30, 56,
  { in: [0, -28, 'up', 'el'], out: [0, 28, 'down', 'el'] }, () => '<path d="M0-28V-12M0-12L10 10M0 28V10"/><path d="M-5-4H5M-5 2H5" />', { thru: [['in', 'out']], code: 'HS' });
scDef('rcd', 'el', 'e_prot', ['Fehlerstromschutz (RCD)', 'УЗО', 'RCD'], 48, 56,
  { in: [0, -28, 'up', 'el'], out: [0, 28, 'down', 'el'] }, () => '<rect x="-24" y="-28" width="48" height="56" rx="3"/>' + scTx(0, -4, 'RCD', 12) + scTx(0, 14, '30 mA', 10), { thru: [['in', 'out']], code: 'FI', lab: [30, 0, 'start'] });
scDef('mcb', 'el', 'e_prot', ['Leitungsschutzschalter', 'Автоматический выключатель', 'Circuit breaker'], 26, 44,
  { in: [0, -22, 'up', 'el'], out: [0, 22, 'down', 'el'] }, () => '<path d="M0-22V-9M0-9L8 9M0 22V9"/><path d="M-5-2H5" />', { thru: [['in', 'out']], code: 'LS', lab: [14, -2, 'start'] });
scDef('load', 'el', 'e_load', ['Verbraucher / Stromkreis', 'Потребитель / цепь', 'Load / circuit'], 62, 50,
  { in: [0, -25, 'up', 'el'] }, it => '<rect x="-31" y="-25" width="62" height="50" rx="8"/>' + scTx(0, 4, (it.p && it.p.code) || 'SD', 12), { code: 'V' });

// ---- drinking water (fixtures: top = cold, bottom = hot)
scDef('conn', 'water', 'w_arm', ['Hausanschluss', 'Ввод воды', 'Service connection'], 40, 30,
  { out: [20, 0, 'right', 'kw'] }, () => '<rect x="-20" y="-15" width="40" height="30"/>' + scTx(0, 5, 'HA', 11), { code: 'HA' });
scDef('wmeter', 'water', 'w_arm', ['Wasserzähler', 'Счётчик воды', 'Water meter'], 32, 32,
  { a: [-16, 0, 'left', 'x'], b: [16, 0, 'right', 'x'] }, () => '<circle r="16"/>' + scTx(0, 4, 'WZ', 11), { thru: [['a', 'b']], code: 'WZ' });
scDef('wfilter', 'water', 'w_arm', ['Trinkwasserfilter', 'Фильтр', 'Water filter'], 28, 28,
  { a: [-14, 0, 'left', 'x'], b: [14, 0, 'right', 'x'] }, () => '<rect x="-14" y="-14" width="28" height="28"/><path d="M-14 14L14-14M-14 2L2-14M-2 14L14-2"/>', { thru: [['a', 'b']], code: 'WF' });
scDef('prv', 'water', 'w_arm', ['Druckminderer', 'Редуктор давления', 'Pressure reducer'], 32, 40,
  { a: [-16, 0, 'left', 'x'], b: [16, 0, 'right', 'x'] }, () => BOW + '<path d="M0 0V-14M-6-14H6M0-14L-5-19M0-14L5-19"/>', { thru: [['a', 'b']], code: 'DM' });
scDef('wcheck', 'water', 'w_arm', ['Rückflussverhinderer', 'Обратный клапан', 'Backflow preventer'], 30, 30,
  { a: [-15, 0, 'left', 'x'], b: [15, 0, 'right', 'x'] }, () => '<circle r="10"/><path d="M-15 0H-10M10 0H15M-4-6L-4 6"/>', { thru: [['a', 'b']], code: 'RV' });
scDef('wcap', 'water', 'w_arm', ['Absperrarmatur', 'Запорная арматура', 'Isolating valve'], 32, 32,
  { a: [-16, 0, 'left', 'x'], b: [16, 0, 'right', 'x'] }, () => BOW + '<path d="M0 0V-12M-5-12H5"/>', { thru: [['a', 'b']], code: 'AV' });
scDef('wdhw', 'water', 'w_arm', ['Warmwasserspeicher', 'Водонагреватель', 'Hot water cylinder'], 54, 80,
  { kw: [0, -40, 'up', 'kw'], ww: [0, 40, 'down', 'ww'] }, () => '<rect x="-27" y="-40" width="54" height="80" rx="14"/>' + scTx(0, 4, 'TWW', 12), { code: 'SP' });
scDef('wpump', 'water', 'w_arm', ['Zirkulationspumpe', 'Циркуляционный насос ГВС', 'Circulation pump'], 36, 36,
  { in: [-18, 0, 'left', 'zirk'], out: [18, 0, 'right', 'zirk'] }, () => '<circle r="17"/><path d="M-9-10L16 0L-9 10Z" fill="currentColor"/>', { thru: [['in', 'out']], code: 'ZP', spin: true });
const FXP = { kw: [0, -26, 'up', 'kw'], ww: [0, 26, 'down', 'ww', true] };
for (const [id, n, code, hot] of [['fx_wc', ['WC', 'Унитаз', 'WC'], 'WC', 0], ['fx_wt', ['Waschtisch', 'Умывальник', 'Washbasin'], 'WT', 1], ['fx_hwb', ['Handwaschbecken', 'Раковина для рук', 'Hand basin'], 'HB', 1],
  ['fx_du', ['Dusche', 'Душ', 'Shower'], 'DU', 1], ['fx_bw', ['Badewanne', 'Ванна', 'Bathtub'], 'BW', 1], ['fx_sp', ['Küchenspüle', 'Кухонная мойка', 'Kitchen sink'], 'SP', 1],
  ['fx_gs', ['Geschirrspüler', 'Посудомоечная машина', 'Dishwasher'], 'GS', 0], ['fx_wm', ['Waschmaschine', 'Стиральная машина', 'Washing machine'], 'WM', 0]]) {
  scDef(id, 'water', 'w_fx', n, 50, 52, hot ? FXP : { kw: FXP.kw }, () => `<rect x="-25" y="-26" width="50" height="52" rx="6"/>` + scTx(0, 5, code, 13), { code, cons: true, fx: id.slice(3), hot: !!hot, lab: [32, 0, 'start'] });
}
const SC_GROUPS = {
  c: ['Allgemein', 'Общее', 'General'], h_gen: ['Wärmeerzeuger', 'Теплогенераторы', 'Generators'], h_arm: ['Armaturen und Speicher', 'Арматура и ёмкости', 'Fittings and tanks'],
  h_con: ['Verbraucher', 'Потребители', 'Consumers'], v_air: ['Luftführung', 'Воздушный тракт', 'Air path'], v_ctrl: ['Regelung', 'Регулирование', 'Control'],
  e_main: ['Einspeisung', 'Ввод', 'Incomer'], e_prot: ['Schutzorgane', 'Защита', 'Protection'], e_load: ['Verbraucher', 'Потребители', 'Loads'],
  w_arm: ['Armaturen', 'Арматура', 'Fittings'], w_fx: ['Entnahmestellen', 'Водоразбор', 'Fixtures'],
};
const SC_DOMS = { heat: ['Heizung', 'Отопление', 'Heating'], vent: ['Lüftung', 'Вентиляция', 'Ventilation'], el: ['Elektro', 'Электрика', 'Electrical'], water: ['Trinkwasser', 'Водоснабжение', 'Drinking water'] };
const scLabel = (a, li) => (a && (a[li] != null ? a[li] : a[2])) || '';

// ---------------------------------------------------------------- document
function scNew(dom, name) { return { id: 'SC' + Date.now().toString(36) + Math.floor(Math.random() * 1e3), name: name || SC_DOMS[dom][0], dom, gen: false, seq: { i: 0, l: 0 }, items: [], links: [] }; }
function scAdd(s, type, x, y, o) {
  const id = 'i' + (++s.seq.i);
  const it = Object.assign({ id, type, x: Math.round(x / 10) * 10, y: Math.round(y / 10) * 10, rot: 0, label: '', no: null, p: {}, ref: null }, o || {});
  s.items.push(it); return it;
}
function scLink(s, a, b, o) { const l = Object.assign({ id: 'l' + (++s.seq.l), a, b }, o || {}); s.links.push(l); return l; }
const scItem = (s, id) => s.items.find(i => i.id === id);
function scPort(it, name) {
  const S = SC_SYM[it.type]; if (!S) return null;
  const q = S.ports[name] || (S.extra && S.extra[name]); if (!q) return null;
  let [x, y, d] = q; const r = (((it.rot || 0) / 90) | 0) % 4;
  for (let k = 0; k < ((r + 4) % 4); k++) { [x, y] = [-y, x]; d = SC_DIRS[(SC_DIRS.indexOf(d) + 1) % 4]; }
  return { x: it.x + x, y: it.y + y, dir: d, m: (it.p && it.p.pm && it.p.pm[name]) || q[3] || 'x', opt: !!q[4], stub: it.type === 'jn' ? 0 : 20 };
}
const scEnd = (s, key) => { const [i, p] = String(key).split(':'); const it = scItem(s, i); return it ? scPort(it, p) : null; };
function scPorts(it) { const S = SC_SYM[it.type]; return S ? Object.keys(S.ports).concat(Object.keys(S.extra || {})) : []; }

/** Orthogonal route between two ports: [{x,y}, …]. mid = fixed x or y of the middle segment. */
function scRoute(A, B, mid) {
  if (A.x === B.x || A.y === B.y) return [{ x: A.x, y: A.y }, { x: B.x, y: B.y }];
  const dA = SC_DV[A.dir], dB = SC_DV[B.dir];
  const A1 = { x: A.x + dA[0] * (A.stub ?? 20), y: A.y + dA[1] * (A.stub ?? 20) }, B1 = { x: B.x + dB[0] * (B.stub ?? 20), y: B.y + dB[1] * (B.stub ?? 20) };
  const hA = dA[0] !== 0, hB = dB[0] !== 0, pts = [{ x: A.x, y: A.y }, A1];
  if (hA && hB) { const mx = mid != null ? mid : (A1.x + B1.x) / 2; pts.push({ x: mx, y: A1.y }, { x: mx, y: B1.y }); }
  else if (!hA && !hB) { const my = mid != null ? mid : (A1.y + B1.y) / 2; pts.push({ x: A1.x, y: my }, { x: B1.x, y: my }); }
  else if (hA) pts.push({ x: B1.x, y: A1.y }); else pts.push({ x: A1.x, y: B1.y });
  pts.push(B1, { x: B.x, y: B.y });
  const out = [];
  for (const p of pts) { const n = out.length; if (n && out[n - 1].x === p.x && out[n - 1].y === p.y) continue; if (n > 1 && ((out[n - 2].x === out[n - 1].x && out[n - 1].x === p.x) || (out[n - 2].y === out[n - 1].y && out[n - 1].y === p.y))) out.pop(); out.push(p); }
  return out;
}
const scLinkPts = (s, l) => { const A = scEnd(s, l.a), B = scEnd(s, l.b); return A && B ? scRoute(A, B, l.mid) : null; };

// ---------------------------------------------------------------- nets, media
function scNets(s) {
  const par = {}, f = k => { if (par[k] == null) par[k] = k; return par[k] === k ? k : (par[k] = f(par[k])); }, u = (a, b) => { par[f(a)] = f(b); };
  for (const it of s.items) {
    const S = SC_SYM[it.type]; if (!S) continue;
    for (const pn of scPorts(it)) f(it.id + ':' + pn);
    for (const [a, b] of S.thru || []) u(it.id + ':' + a, it.id + ':' + b);
  }
  for (const l of s.links) if (par[l.a] != null && par[l.b] != null) u(l.a, l.b);
  const nets = {}, of = {};
  for (const k of Object.keys(par)) {
    const r = f(k), [i, pn] = k.split(':'), it = scItem(s, i), p = it && scPort(it, pn);
    const N = nets[r] || (nets[r] = { id: r, ports: [], media: new Set(), items: new Set() });
    N.ports.push(k); N.items.add(i); of[k] = r;
    if (p && p.m !== 'x') N.media.add(p.m);
  }
  for (const N of Object.values(nets)) { const m = [...N.media]; N.medium = m.length === 1 ? m[0] : m.length ? 'conflict' : 'x'; }
  return { nets, of };
}
const scMedOf = (NT, key) => { const n = NT.nets[NT.of[key]]; return n ? n.medium : 'x'; };

// ---------------------------------------------------------------- rule check ("Prüfen")
// every message is { lvl: 'err'|'warn'|'ok', k: i18n key (sck_*), a: [args], item?: id }
function scCheck(s) {
  const out = [], NT = scNets(s), nm = it => it.label ? String(it.label).split('\n')[0] : SC_SYM[it.type].code || it.type;
  const msg = (lvl, k, a, item) => out.push({ lvl, k, a: a || [], item });
  const linked = {}; for (const l of s.links) { linked[l.a] = (linked[l.a] || 0) + 1; linked[l.b] = (linked[l.b] || 0) + 1; }
  const items = s.items.filter(i => SC_SYM[i.type] && !SC_SYM[i.type].plain);
  // open ports and double connections
  for (const it of items) {
    const S = SC_SYM[it.type];
    if (it.type === 'jn') { const n = ['n', 'e', 's', 'w'].reduce((q, p) => q + (linked[it.id + ':' + p] || 0), 0); if (n < 2) msg('warn', 'sck_jn', [], it.id); continue; }
    for (const pn of scPorts(it)) {
      const p = scPort(it, pn), c = linked[it.id + ':' + pn] || 0;
      if (!c && !p.opt && !(it.p && it.p.free)) msg('warn', 'sck_open', [nm(it), pn], it.id);
      if (c > 1 && p.m !== 'ctrl') msg('warn', 'sck_multi', [nm(it), pn], it.id);
    }
  }
  // media must not mix
  for (const N of Object.values(NT.nets)) if (N.medium === 'conflict') {
    const names = [...N.media].map(m => scLabel(SC_MED[m].n, 2)).join(' / ');
    msg('err', 'sck_mix', [names], [...N.items][0]);
  }
  const ofP = (it, pn) => NT.of[it.id + ':' + pn];
  const byType = t => items.filter(i => i.type === t);
  const inNet = (n, types, ports) => items.some(i => types.includes(i.type) && scPorts(i).some(pn => (!ports || ports.includes(pn)) && ofP(i, pn) === n));
  const cnt = {};
  if (s.dom === 'heat') {
    const gens = items.filter(i => SC_SYM[i.type].gen);
    if (!gens.length) msg('err', 'sck_h_gen');
    for (const g of gens) {
      const nv = ofP(g, 'vl'), nr = ofP(g, 'rl');
      if (nv === nr) msg('err', 'sck_h_short', [nm(g)], g.id);
      if (!byType('pump').some(p => ofP(p, 'in') === nv || ofP(p, 'in') === nr)) msg('err', 'sck_h_pump', [nm(g)], g.id);
      if (!byType('sv').some(p => ofP(p, 'in') === nv || ofP(p, 'in') === nr)) msg('err', 'sck_h_sv', [nm(g)], g.id);
      if (!byType('mag').some(p => ofP(p, 'in') === nv || ofP(p, 'in') === nr)) msg('err', 'sck_h_mag', [nm(g)], g.id);
    }
    const g0 = gens[0];
    for (const c of items.filter(i => SC_SYM[i.type].cons)) {
      cnt.cons = (cnt.cons || 0) + 1;
      if (g0 && (ofP(c, 'top') !== ofP(g0, 'vl') || ofP(c, 'bot') !== ofP(g0, 'rl'))) msg('err', 'sck_h_cons', [nm(c)], c.id);
      if (!c.p.room) msg('warn', 'sck_noroom', [nm(c)], c.id);
      if (!(c.p.w > 0)) msg('warn', 'sck_h_w', [nm(c)], c.id);
    }
    if (!cnt.cons) msg('err', 'sck_h_nocons');
  } else if (s.dom === 'vent') {
    const fans = byType('fan'); if (!fans.length) msg('err', 'sck_v_fan'); else if (fans.length < 2) msg('warn', 'sck_v_fan1');
    if (!byType('vfilter').length) msg('warn', 'sck_v_filter');
    let qz = 0, qa = 0;
    for (const o of byType('outlet')) {
      const med = scMedOf(NT, o.id + ':in'), q = +o.p.q || 0;
      if (!(q > 0) && !o.p.tpl) msg('warn', 'sck_v_q', [nm(o)], o.id);
      if (med === 'zul') qz += q; else if (med === 'abl') qa += q; else if (med !== 'conflict') msg('warn', 'sck_v_med', [nm(o)], o.id);
      if (!o.p.room && !o.p.tpl) msg('warn', 'sck_noroom', [nm(o)], o.id);
    }
    if (qz + qa > 0 && Math.abs(qz - qa) > 0.1 * Math.max(qz, qa)) msg('warn', 'sck_v_bal', [Math.round(qz), Math.round(qa)]);
  } else if (s.dom === 'el') {
    const feeds = byType('feed'); if (!feeds.length) msg('err', 'sck_e_feed');
    // breadth-first search from the incomer; a circuit breaker is protected when an RCD lies on the way
    const adj = {}; for (const l of s.links) { const a = l.a.split(':')[0], b = l.b.split(':')[0]; (adj[a] = adj[a] || []).push(b); (adj[b] = adj[b] || []).push(a); }
    const seen = new Map(); const q = feeds.map(f => [f.id, false]); feeds.forEach(f => seen.set(f.id + '0', 1));
    const prot = new Set(), reach = new Set();
    while (q.length) { const [id, r] = q.shift(); reach.add(id); const it = scItem(s, id), r2 = r || (it && it.type === 'rcd'); if (r2 && it && it.type === 'mcb') prot.add(id);
      for (const n of adj[id] || []) { const key = n + (r2 ? '1' : '0'); if (seen.has(key)) continue; seen.set(key, 1); q.push([n, r2]); } }
    for (const m of byType('mcb')) { if (!reach.has(m.id)) msg('err', 'sck_e_dead', [nm(m)], m.id); else if (!prot.has(m.id)) msg('err', 'sck_e_rcd', [nm(m)], m.id); }
    for (const l of byType('load')) if (!reach.has(l.id)) msg('err', 'sck_e_dead', [nm(l)], l.id); else if (!(adj[l.id] || []).some(n => (scItem(s, n) || {}).type === 'mcb' || (scItem(s, n) || {}).type === 'jn')) msg('warn', 'sck_e_mcb', [nm(l)], l.id);
    for (const r of byType('rcd')) { const n = (adj[r.id] || []).length; if (n > 7) msg('warn', 'sck_e_six', [nm(r), n - 1], r.id); }
  } else if (s.dom === 'water') {
    const cn = byType('conn')[0]; if (!cn) msg('err', 'sck_w_conn');
    if (!byType('wmeter').length) msg('warn', 'sck_w_meter'); if (!byType('prv').length) msg('warn', 'sck_w_prv'); if (!byType('wcheck').length) msg('warn', 'sck_w_chk');
    const dh = byType('wdhw')[0];
    for (const f of items.filter(i => SC_SYM[i.type].fx)) {
      if (cn && ofP(f, 'kw') !== ofP(cn, 'out')) msg('err', 'sck_w_kw', [nm(f)], f.id);
      if (SC_SYM[f.type].hot && linked[f.id + ':ww'] && (!dh || ofP(f, 'ww') !== ofP(dh, 'ww'))) msg('err', 'sck_w_ww', [nm(f)], f.id);
      if (!f.p.room) msg('warn', 'sck_noroom', [nm(f)], f.id);
    }
  }
  if (!out.some(m => m.lvl === 'err' || m.lvl === 'warn')) msg('ok', 'sck_ok', [s.items.filter(i => !SC_SYM[i.type].plain && i.type !== 'jn').length, s.links.length]);
  return out;
}

// ---------------------------------------------------------------- drawing
const scUsedMedia = s => { const NT = scNets(s), u = new Set(); for (const l of s.links) { const m = l.med || scMedOf(NT, l.a); if (SC_MED[m] && m !== 'x' && m !== 'conflict') u.add(m); } return [...u]; };
function scBBox(s, pad = 40, legend = true) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const it of s.items) { const S = SC_SYM[it.type]; if (!S) continue; const w = (it.p && it.p.w && S.id === 'frame' ? it.p.w : S.w) / 2 + 40, h = (S.id === 'frame' && it.p.h ? it.p.h : S.h) / 2 + 24; x0 = Math.min(x0, it.x - w); x1 = Math.max(x1, it.x + w); y0 = Math.min(y0, it.y - h); y1 = Math.max(y1, it.y + h); }
  for (const l of s.links) { const P = scLinkPts(s, l); if (P) for (const p of P) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); } }
  if (!isFinite(x0)) return { x: 0, y: 0, w: 600, h: 400 };
  const lg = legend ? scUsedMedia(s).length * 18 + 10 : 0;
  return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad + lg };
}
const scPath = P => 'M' + P.map(p => `${p.x} ${p.y}`).join('L');
/** SVG markup of the scheme (inner content, no <svg> tag). o: {li, sel:Set, bad:Set, sim, ports, legend} */
function scSvg(s, o = {}) {
  const li = o.li == null ? 2 : o.li, NT = scNets(s), sel = o.sel || new Set(), bad = o.bad || {};
  let g = '';
  const used = new Set();
  for (const l of s.links) {
    const P = scLinkPts(s, l); if (!P) continue;
    const med = l.med || scMedOf(NT, l.a), M = SC_MED[med === 'conflict' ? 'x' : med] || SC_MED.x; used.add(med);
    const col = l.col || (med === 'conflict' ? '#ff00aa' : M.c), d = scPath(P), on = sel.has(l.id);
    g += `<g data-l="${l.id}"><path d="${d}" fill="none" stroke="transparent" stroke-width="14"/>` +
      `<path d="${d}" fill="none" stroke="${col}" stroke-width="${(M.w || 2.6) + (on ? 1.6 : 0)}"${M.d ? ` stroke-dasharray="${M.d}"` : ''} stroke-linejoin="round"${on ? ' filter="url(#scGlow)"' : ''}/>` +
      (o.sim && med !== 'ctrl' && med !== 'x' ? `<path class="scflow" d="${d}" fill="none" stroke="#fff" stroke-opacity=".9" stroke-width="3.2" stroke-linecap="round" stroke-dasharray="0.1 16"/>` : '') + '</g>';
  }
  for (const it of s.items) {
    const S = SC_SYM[it.type]; if (!S) continue;
    const on = sel.has(it.id), err = bad[it.id], strokeC = err === 'err' ? '#d4202f' : err === 'warn' ? '#d98a00' : 'currentColor';
    const body = S.draw(it);   // pumps and fans turn while the simulation runs
    g += `<g data-i="${it.id}" transform="translate(${it.x} ${it.y})${it.rot ? ` rotate(${it.rot})` : ''}" fill="var(--scfill,#fff)" stroke="${strokeC}" stroke-width="${on || err ? 2.6 : 2}" stroke-linecap="round" stroke-linejoin="round" style="color:${strokeC}">`;
    g += (on ? `<rect x="${-S.w / 2 - 6}" y="${-S.h / 2 - 6}" width="${S.w + 12}" height="${S.h + 12}" rx="6" fill="none" stroke="#06afce" stroke-width="1.4" stroke-dasharray="4 3"/>` : '') + (S.spin && o.sim ? spinWrap(S, it) : body) + '</g>';
    if (!S.plain || S.id === 'txt') {
      const lab = String(it.label || '').split('\n'), L = S.lab || [0, S.h / 2 + 16, 'middle'];
      if (it.type !== 'jn' && it.label && S.id !== 'txt' && !S.noLabel) g += lab.map((tx, k) => scTx(it.x + L[0], it.y + L[1] + (k - (L[2] === 'start' ? (lab.length - 1) / 2 : 0)) * 12.5 + (L[2] === 'start' ? 4 : 0), tx, 11, L[2], 'style="paint-order:stroke;stroke:var(--scbg,#fff);stroke-width:3px"')).join('');
    }
    if (it.no != null && it.no !== '') g += `<g transform="translate(${it.x - S.w / 2 - 2} ${it.y - S.h / 2 - 2})" fill="var(--scfill,#fff)" stroke="#555" stroke-width="1.3"><circle r="9"/>${scTx(0, 3.6, it.no, 10.5, 'middle', 'font-weight="600"')}</g>`;
  }
  if (o.legend !== false) {
    const meds = scUsedMedia(s);
    if (meds.length) {
      const bb = o.bbox || scBBox(s), lx = bb.x + 12, ly = bb.y + bb.h - 8 - meds.length * 18;
      g += `<g stroke="none">` + meds.map((m, k) => `<g transform="translate(${lx} ${ly + k * 18})"><path d="M0 0H34" stroke="${SC_MED[m].c}" stroke-width="${SC_MED[m].w || 2.6}"${SC_MED[m].d ? ` stroke-dasharray="${SC_MED[m].d}"` : ''} fill="none"/>${scTx(42, 4, scLabel(SC_MED[m].n, li), 11, 'start')}</g>`).join('') + '</g>';
    }
  }
  return g;
}
const spinWrap = (S, it) => `<g>${S.draw(it)}<animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="2.4s" repeatCount="indefinite"/></g>`;
const scDefs = '<defs><filter id="scGlow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>';
/** complete SVG file (export): white paper, black ink */
function scSvgFile(s, li) {
  const bb = scBBox(s), W = Math.round(bb.w), H = Math.round(bb.h);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bb.x} ${bb.y} ${bb.w} ${bb.h}" width="${W}" height="${H}" font-family="IBM Plex Sans,Arial,sans-serif" style="color:#16181d;--scfill:#fff;--scbg:#fff">${scDefs}<rect x="${bb.x}" y="${bb.y}" width="${bb.w}" height="${bb.h}" fill="#fff"/>` +
    scTx(bb.x + 14, bb.y + 20, s.name, 14, 'start', 'font-weight="700"') + scSvg(s, { li, bbox: bb }) + '</svg>\n';
}

// ---------------------------------------------------------------- generators: model -> scheme
// Words used in generated schemes [de, ru, en]
const SC_WORDS = {
  boiler: ['Kessel', 'Котёл', 'Boiler'], hp: ['Wärmepumpe', 'Тепловой насос', 'Heat pump'], buf: ['Puffer', 'Буфер', 'Buffer'],
  oa: ['Außenluft', 'Наружный воздух', 'Outdoor air'], ea: ['Fortluft', 'Удаляемый воздух', 'Exhaust air'], unit: ['Lüftungsgerät', 'Вентустановка', 'Ventilation unit'],
  sup: ['Zuluft', 'Приток', 'Supply'], ext: ['Abluft', 'Вытяжка', 'Extract'], sub: ['Verteiler', 'Щит', 'Distribution board'], in: ['Netz', 'Сеть', 'Mains'],
};
const scW = (ctx, k) => scLabel(SC_WORDS[k], ctx.li == null ? 0 : ctx.li);

// A "ladder" is a distribution with the consumers between two bus lines
// (top: flow / cold water, bottom: return / hot water), one row per floor.
const SC_ROWH = 300, SC_BUSH = 140;
function scLadder(s, rows, cfg) {
  const { xr1, xr2, xc } = cfg, res = { jt: [], jb: [] };
  const lk = (a, b) => scLink(s, a, b);
  rows.forEach((row, r) => {
    const y0 = r * SC_ROWH, yT = y0, yB = y0 + SC_BUSH;
    const jt = scAdd(s, 'jn', xr1, yT), jb = scAdd(s, 'jn', xr2, yB);
    res.jt.push(jt); res.jb.push(jb);
    if (r > 0) { lk(res.jt[r - 1].id + ':s', jt.id + ':n'); lk(jb.id + ':n', res.jb[r - 1].id + ':s'); }
    scAdd(s, 'txt', xc - 70, y0 + SC_BUSH / 2, { label: row.name, p: { text: row.name, size: 14 } });
    // chains from the riser outwards (west -> east); the top bus flows east, the bottom bus flows west
    const top = [{ i: jt.id, a: 'w', b: 'e' }], bot = [{ i: jb.id, a: 'w', b: 'e' }];
    for (const [typ, dx, onTop] of cfg.valves || []) {
      const mk = yy => { const v = scAdd(s, typ, xr2 + dx, yy); if (typ === 'v2') v.p = { motor: false }; return { i: v.id, a: 'a', b: 'b' }; };
      if (onTop) top.push(mk(yT)); bot.push(mk(yB));
    }
    row.items.forEach((c, k) => {
      const x = xc + k * 120, S = SC_SYM[c.type], t = scAdd(s, 'jn', x, yT);
      top.push({ i: t.id, a: 'w', b: 'e' });
      const it = scAdd(s, c.type, x, y0 + SC_BUSH / 2, { label: c.label, ref: c.ref, p: Object.assign({}, c.p) });
      lk(t.id + ':s', it.id + ':' + (S.ports.top ? 'top' : 'kw'));
      const bp = S.ports.bot ? 'bot' : S.ports.ww && !c.noWW ? 'ww' : null;
      if (bp) { const b = scAdd(s, 'jn', x, yB); lk(it.id + ':' + bp, b.id + ':n'); bot.push({ i: b.id, a: 'w', b: 'e' }); }
    });
    for (let k = 1; k < top.length; k++) lk(top[k - 1].i + ':' + top[k - 1].b, top[k].i + ':' + top[k].a);
    for (let k = bot.length - 1; k >= 1; k--) lk(bot[k].i + ':' + bot[k].a, bot[k - 1].i + ':' + bot[k - 1].b);
  });
  return res;
}
const scFloorsOf = B => (B.floors || []).slice().sort((a, b) => a.elev - b.elev);
function scNodeFloor(B, n) {
  const room = n.room && (B.rooms || []).find(r => r.id === n.room);
  if (room) return room.floor;
  const fl = scFloorsOf(B); let best = fl[0];
  for (const f of fl) if ((n.z || 0) >= f.elev - 400) best = f;
  return best && best.id;
}
const scWatt = w => w >= 1000 ? (w / 1000).toFixed(2).replace(/\.?0+$/, '') + ' kW' : Math.round(w) + ' W';
const scCut = (t, n = 16) => { t = String(t == null ? '' : t); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

/** Heating scheme from the model. ctx: { P, B, SYS, name, li } */
function schemeHeat(ctx) {
  const { P, B, SYS } = ctx, s = scNew('heat', ctx.name || scLabel(SC_DOMS.heat, ctx.li || 0)); s.gen = true;
  const fl = scFloorsOf(B), terms = Object.values(P.nodes).filter(n => n.kind === 'terminal'), byFloor = new Map();
  for (const n of terms) { const f = scNodeFloor(B, n); if (!byFloor.has(f)) byFloor.set(f, []); byFloor.get(f).push(n); }
  const typeOf = n => /fu(ß|ss)boden|fbh|тёпл|underfloor/i.test(n.name) ? 'fbh' : /konvektor|конвектор|convector/i.test(n.name) ? 'konv' : /lufterhitzer|калорифер/i.test(n.name) ? 'ahx' : 'rad';
  let rows = fl.filter(f => byFloor.has(f.id)).reverse().map(f => ({ name: f.name || f.id, items: byFloor.get(f.id).sort((a, b) => a.x - b.x || a.y - b.y).map(n =>
    ({ type: typeOf(n), label: scCut(n.name || n.id, 22) + '\n' + scWatt(n.demand_w), ref: { node: n.id }, p: { w: n.demand_w, room: n.room || '' } })) }));
  if (!rows.length) rows = [{ name: fl[0] ? fl[0].name : 'EG', items: [] }];
  const H = SYS && SYS.heat, hp = H ? H.gen === 'hp' : !(B.equip && B.equip.gen === 'gas'), buf = !!(hp && H && H.buffer > 0);
  const xg = 100, xr1 = xg + (buf ? 290 : 190), xr2 = xr1 + 40, xc = xr2 + 190;
  const L = scLadder(s, rows, { xr1, xr2, xc, valves: [['cap', 60, true], ['srv', 110, false]] });
  const r = rows.length - 1, yT = r * SC_ROWH, yB = yT + SC_BUSH, lk = (a, b) => scLink(s, a, b);
  const gen = scAdd(s, hp ? 'hp' : 'boiler', xg, yT + 70, { label: scW(ctx, hp ? 'hp' : 'boiler') + (H ? '\n' + H.qKW.toFixed(1) + ' kW' : ''), p: { kw: H ? +H.qKW.toFixed(1) : 0 }, ref: { src: true } });
  const jg = scAdd(s, 'jn', xg, yT), jr = scAdd(s, 'jn', xg, yB);
  const sv = scAdd(s, 'sv', xg, yT - 55, { label: 'SV ' + (H ? H.sv : 3) + ' bar' }), mag = scAdd(s, 'mag', xg, yB + 62, { label: 'MAG ' + (H ? H.mag : 18) + ' l' });
  lk(gen.id + ':vl', jg.id + ':s'); lk(jr.id + ':n', gen.id + ':rl'); lk(jg.id + ':n', sv.id + ':in'); lk(jr.id + ':s', mag.id + ':in');
  const pump = scAdd(s, 'pump', xg + 90, yT, { label: H ? `${(H.pumpQ || 0).toFixed(2)} m³/h\n${(H.pumpH || 0).toFixed(1)} m` : '', p: { q: H ? H.pumpQ : 0, h: H ? H.pumpH : 0 } });
  const st = scAdd(s, 'strainer', xg + 90, yB);
  lk(jg.id + ':e', pump.id + ':in');
  if (buf) {
    const bt = scAdd(s, 'buf', xg + 200, yT + 70, { label: scW(ctx, 'buf') + '\n' + H.buffer + ' l' });
    lk(pump.id + ':out', bt.id + ':vli'); lk(bt.id + ':vlo', L.jt[r].id + ':w'); lk(L.jb[r].id + ':w', bt.id + ':rli'); lk(bt.id + ':rlo', st.id + ':b');
  } else { lk(pump.id + ':out', L.jt[r].id + ':w'); lk(L.jb[r].id + ':w', st.id + ':b'); }
  lk(st.id + ':a', jr.id + ':e');
  scAdd(s, 'txt', xg, yT - 110, { p: { text: `${P.supply_temp_c} / ${P.return_temp_c} °C`, size: 12 }, label: `${P.supply_temp_c} / ${P.return_temp_c} °C` });
  return s;
}

/** Ventilation scheme (balanced unit with heat recovery) from the model. ctx: { B, SYS, name, li, heater } */
function schemeVent(ctx) {
  const { B, SYS } = ctx, s = scNew('vent', ctx.name || scLabel(SC_DOMS.vent, ctx.li || 0)); s.gen = true;
  const sup = (B.rooms || []).filter(r => r.role === 'supply' && r.sup > 0), ext = (B.rooms || []).filter(r => r.role === 'extract' && r.ext > 0);
  const lk = (a, b, o) => scLink(s, a, b, o);
  let no = 0; const N = it => { it.no = ++no; return it; };
  const eta = Math.round(((B.vent && B.vent.hr) != null ? B.vent.hr : 0.8) * 100);
  const Y1 = 0, Y2 = 140;
  const ain = scAdd(s, 'air_in', 40, Y1, { label: scW(ctx, 'oa') }), dm = N(scAdd(s, 'damper', 120, Y1)), fz = N(scAdd(s, 'vfilter', 190, Y1, { label: 'F7' }));
  const wr = N(scAdd(s, 'wrg', 300, 70, { label: `WRG\nη ${eta} %`, p: { eta } }));
  lk(ain.id + ':out', dm.id + ':in'); lk(dm.id + ':out', fz.id + ':in'); lk(fz.id + ':out', wr.id + ':ai');
  let last = wr.id + ':zo', x = 400;
  if (ctx.heater) { const h = N(scAdd(s, 'heater', x, Y1, { label: 'NE' })); lk(last, h.id + ':in'); last = h.id + ':out'; x += 80; }
  const fan = N(scAdd(s, 'fan', x + 20, Y1, { label: 'ZUL', p: { q: SYS && SYS.vent ? Math.round(SYS.vent.q) : 0 } })), si = N(scAdd(s, 'silencer', x + 110, Y1));
  lk(last, fan.id + ':in'); lk(fan.id + ':out', si.id + ':in');
  const xj = x + 220, jz = [];
  sup.forEach((r, k) => {
    const j = scAdd(s, 'jn', xj, Y1 - 70 * k), o = scAdd(s, 'outlet', xj + 100, Y1 - 70 * k, { label: scCut(r.name || r.id, 18) + '\n' + r.sup + ' m³/h', p: { q: r.sup, room: r.id }, ref: { room: r.id } });
    if (k === 0) lk(si.id + ':out', j.id + ':w'); else lk(jz[k - 1].id + ':n', j.id + ':s');
    lk(j.id + ':e', o.id + ':in'); jz.push(j);
  });
  if (!sup.length) { const o = scAdd(s, 'outlet', xj + 100, Y1, { label: scW(ctx, 'sup'), p: { q: 0 } }), j = scAdd(s, 'jn', xj, Y1); lk(si.id + ':out', j.id + ':w'); lk(j.id + ':e', o.id + ':in'); }
  // extract air: flows from the right to the left (symbols turned by 180°)
  const fa = N(scAdd(s, 'vfilter', xj - 80, Y2, { rot: 180, label: 'F7' })), jA = [];
  ext.forEach((r, k) => {
    const j = scAdd(s, 'jn', xj, Y2 + 70 * k), o = scAdd(s, 'outlet', xj + 100, Y2 + 70 * k, { label: scCut(r.name || r.id, 18) + '\n' + r.ext + ' m³/h', p: { q: r.ext, room: r.id }, ref: { room: r.id } });
    lk(o.id + ':in', j.id + ':e'); if (k > 0) lk(j.id + ':n', jA[k - 1].id + ':s'); jA.push(j);
  });
  if (!ext.length) { const o = scAdd(s, 'outlet', xj + 100, Y2, { label: scW(ctx, 'ext'), p: { q: 0 } }), j = scAdd(s, 'jn', xj, Y2); lk(o.id + ':in', j.id + ':e'); jA.push(j); }
  lk(jA[0].id + ':w', fa.id + ':in'); lk(fa.id + ':out', wr.id + ':abi');
  const fb = N(scAdd(s, 'fan', 200, Y2, { rot: 180, label: 'ABL' })), d2 = N(scAdd(s, 'damper', 120, Y2, { rot: 180 })), aout = scAdd(s, 'air_out', 40, Y2, { label: scW(ctx, 'ea') });
  lk(wr.id + ':fo', fb.id + ':in'); lk(fb.id + ':out', d2.id + ':in'); lk(d2.id + ':out', aout.id + ':in');
  scAdd(s, 'frame', 300 + (xj - 300) / 2 - 40, 70, { label: scW(ctx, 'unit'), p: { w: xj - 160, h: 250 }, noLabel: false });
  return s;
}

/** Single-line diagram from the circuit plan (phasePlan result). ctx: { EP, name, li } */
function schemeEl(ctx) {
  const { EP } = ctx, s = scNew('el', ctx.name || scLabel(SC_DOMS.el, ctx.li || 0)); s.gen = true;
  const lk = (a, b) => scLink(s, a, b);
  const feed = scAdd(s, 'feed', 0, 0, { label: scW(ctx, 'in') }), me = scAdd(s, 'meter', 0, 70), sw = scAdd(s, 'mainsw', 0, 140), jm = scAdd(s, 'jn', 0, 210);
  lk(feed.id + ':out', me.id + ':in'); lk(me.id + ':out', sw.id + ':in'); lk(sw.id + ':out', jm.id + ':n');
  scAdd(s, 'txt', 0, 250, { p: { text: scW(ctx, 'sub'), size: 12 }, label: scW(ctx, 'sub') });
  const code = { socket: 'SD', light: 'Li', heatpump: 'WP', appliance: 'G', outdoor: 'AS', cooker: 'HE', ev: 'EV' }, CW = 90;
  let x = 150, prev = jm.id + ':e';
  for (const g of EP.groups) {
    const n = g.rows.length, jb = scAdd(s, 'jn', x, 210), rcd = scAdd(s, 'rcd', x, 280, { label: g.id + '\n' + g.kind.replace(/, Typ/, ' Typ') });
    lk(prev, jb.id + ':w'); lk(jb.id + ':s', rcd.id + ':in'); prev = jb.id + ':e';
    let pj = null;
    g.rows.forEach((r, k) => {
      const cx = x + k * CW, j = scAdd(s, 'jn', cx, 345), m = scAdd(s, 'mcb', cx, 394, { label: `${r.mcb}\n${r.phase}`, p: { in: r.In } }), ld = scAdd(s, 'load', cx, 480, { label: scCut(r.id, 13) + '\n' + scCut(r.room || '', 13) + '\n' + scCut(r.cable || '', 13), p: { code: code[r.type] || 'V', va: r.p_va, circ: r.id } });
      if (k === 0) lk(rcd.id + ':out', j.id + ':n'); else lk(pj.id + ':e', j.id + ':w');
      lk(j.id + ':s', m.id + ':in'); lk(m.id + ':out', ld.id + ':in'); pj = j;
    });
    x += Math.max(1, n) * CW + 50;
  }
  return s;
}

/** Drinking-water scheme from the fixtures. ctx: { B, FIX (fixture table: type -> {h}), name, li } */
function schemeWater(ctx) {
  const { B } = ctx, s = scNew('water', ctx.name || scLabel(SC_DOMS.water, ctx.li || 0)); s.gen = true;
  const fl = scFloorsOf(B), fxs = (B.fixtures || []).filter(f => SC_SYM['fx_' + f.type]), roomOf = id => (B.rooms || []).find(r => r.id === id);
  const byF = new Map(); for (const f of fxs) { const r = roomOf(f.room); if (!r) continue; if (!byF.has(r.floor)) byF.set(r.floor, []); byF.get(r.floor).push(f); }
  let rows = fl.filter(f => byF.has(f.id)).reverse().map(f => ({ name: f.name || f.id, items: byF.get(f.id).sort((a, b) => a.room.localeCompare(b.room) || a.x - b.x).map(x => ({
    type: 'fx_' + x.type, label: scCut((roomOf(x.room) || {}).name || x.room, 16), ref: { fx: x.id }, p: { room: x.room } })) }));
  if (!rows.length) rows = [{ name: fl[0] ? fl[0].name : 'EG', items: [] }];
  const xr1 = 520, L = scLadder(s, rows, { xr1, xr2: xr1 + 40, xc: xr1 + 190, valves: [] });
  const r = rows.length - 1, yT = r * SC_ROWH, yB = yT + SC_BUSH, lk = (a, b) => scLink(s, a, b);
  const chain = [['conn', 40], ['wmeter', 130], ['wcap', 190], ['wfilter', 250], ['prv', 310], ['wcheck', 370]].map(([t, x]) => scAdd(s, t, x, yT));
  for (let k = 1; k < chain.length; k++) lk(chain[k - 1].id + ':' + (k === 1 ? 'out' : 'b'), chain[k].id + ':' + (k === 1 ? 'a' : 'a'));
  const jx = scAdd(s, 'jn', 440, yT), tk = scAdd(s, 'wdhw', 440, yT + 80), jw = scAdd(s, 'jn', 440, yB);
  lk(chain[chain.length - 1].id + ':b', jx.id + ':w'); lk(jx.id + ':e', L.jt[r].id + ':w'); lk(jx.id + ':s', tk.id + ':kw'); lk(tk.id + ':ww', jw.id + ':n'); lk(jw.id + ':e', L.jb[r].id + ':w');
  return s;
}

/** Plant-room scheme from a textbook: air handling unit with full air treatment and its control loops. ctx: { li } */
function schemeRltFull(ctx) {
  const li = ctx.li || 0, T = (de, ru, en) => [de, ru, en][li], s = scNew('vent', ctx.name || T('RLT-Vollklimaanlage (Vorlage)', 'Центральный кондиционер (шаблон)', 'Full air-conditioning unit (template)'));
  const m = {}, P = (n, type, x, y, o) => { const it = scAdd(s, type, x, y, o); m[n] = it; return it; }, L = (a, b, o) => { const [i, p] = a.split(':'), [j, q] = b.split(':'); return scLink(s, m[i].id + ':' + p, m[j].id + ':' + q, o); };
  const ZY = 300, AY = 460;
  P(1, 'air_in', 60, ZY, { no: 1, label: T('Außenluft', 'Наружный воздух', 'Outdoor air') });
  P(2, 'silencer', 140, ZY, { no: 2 }); P(3, 'coil', 230, ZY, { no: 3 }); P(4, 'damper', 310, ZY, { no: 4 }); P(5, 'mix', 400, ZY, { no: 5 });
  P(6, 'vfilter', 500, ZY, { no: 6 }); P(7, 'heater', 570, ZY, { no: 7, label: T('Vorerhitzer', 'Подогрев', 'Preheater') }); P(8, 'cooler', 640, ZY, { no: 8 });
  P(9, 'dropsep', 705, ZY, { no: 9 }); P(10, 'humid', 770, ZY, { no: 10 }); P(11, 'dropsep', 840, ZY, { no: 11 });
  P(12, 'heater', 905, ZY, { no: 12, label: T('Nacherhitzer', 'Догрев', 'Reheater') }); P(13, 'fan', 995, ZY, { no: 13 }); P(14, 'silencer', 1085, ZY, { no: 14 });
  P(15, 'damper', 1165, ZY, { no: 15 }); P(16, 'outlet', 1245, ZY, { no: 16, p: { q: 4000, tpl: true } });
  const chainZ = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];
  for (let k = 1; k < chainZ.length; k++) L(`${chainZ[k - 1]}:out`, `${chainZ[k]}:in`);
  P(17, 'outlet', 1245, AY, { no: 17, p: { q: 4000, tpl: true } }); P(18, 'damper', 1165, AY, { no: 18, rot: 180 }); P(19, 'silencer', 1085, AY, { no: 19, rot: 180 }); P(20, 'fan', 995, AY, { no: 20, rot: 180 });
  P(21, 'dist', 400, AY, { no: 21 }); P(22, 'damper', 320, AY, { no: 22, rot: 180 }); P(23, 'coil', 230, AY, { no: 23, rot: 180 }); P(24, 'silencer', 140, AY, { no: 24, rot: 180 });
  P(25, 'air_out', 60, AY, { no: 25, label: T('Fortluft', 'Удаляемый воздух', 'Exhaust air') }); P(26, 'damper', 400, 380, { no: 26, rot: 270 });
  L('17:in', '18:in'); L('18:out', '19:in'); L('19:out', '20:in'); L('20:out', '21:in'); L('21:out', '22:in'); L('22:out', '23:in'); L('23:out', '24:in'); L('24:out', '25:in');
  L('21:up', '26:in'); L('26:out', '5:uml');
  // run-around coil: coil 3 <-> pump <-> coil 23
  P('wp', 'pump', 220, 380, { rot: 90, label: T('Pumpe', 'Насос', 'Pump'), p: { free: true } });
  L('3:c1', 'wp:in'); L('wp:out', '23:c2'); L('3:c2', '23:c1');
  // water side of the heating/cooling coils and humidifier pump
  P(35, 'actuator', 562, 375, { no: 35, rot: 90, p: { free: true } }); P(37, 'actuator', 632, 375, { no: 37, rot: 90, p: { free: true } }); P(31, 'actuator', 897, 375, { no: 31, rot: 90, p: { free: true } });
  L('7:c1', '35:a'); L('8:c1', '37:a'); L('12:c1', '31:a');
  P(34, 'pump', 770, 380, { no: 34, rot: 90, label: T('Pumpe', 'Насос', 'Pump'), p: { free: true } }); L('10:w', '34:in');
  // sensors and controllers (dashed control lines)
  P(29, 'sensor', 60, 230, { no: 29, p: { code: 'T' }, label: T('Außen', 'Улица', 'Outdoor') }); P(28, 'sensor', 1100, 230, { no: 28, p: { code: 'T' }, label: T('Zuluft', 'Приток', 'Supply') });
  P(30, 'sensor', 1100, 540, { no: 30, p: { code: 'T' }, label: T('Abluft', 'Вытяжка', 'Extract') }); P(33, 'sensor', 1000, 540, { no: 33, p: { code: 'H' }, label: T('Feuchte', 'Влажность', 'Humidity') });
  P(27, 'ctrl', 700, 150, { no: 27 }); P(32, 'ctrl', 860, 100, { no: 32 }); P(36, 'ctrl', 640, 200, { no: 36 });
  const red = { col: '#d42a3c' }, mag = { col: '#c026d3' }, blu = { col: '#2563d6' };
  L('29:s', '27:in1', red); L('28:s', '27:in2', red); L('30:s', '27:in3', red); L('27:out', '31:act', red);
  L('33:s', '32:in1', mag); L('32:out', '10:act', mag); L('32:out', '35:act', mag);
  L('36:out', '37:act', blu);
  const pos = { 1: 0 }; void pos;
  s.items.forEach(i => { if (i.type === 'ctrl') i.label = ''; });
  return s;
}

// ---------------------------------------------------------------- scheme -> model data
/** consumers, generator and armatures of a heating scheme */
function scHeatPlan(s) {
  const it = s.items, gen = it.find(i => SC_SYM[i.type] && SC_SYM[i.type].gen);
  const pump = it.find(i => i.type === 'pump'), mag = it.find(i => i.type === 'mag'), sv = it.find(i => i.type === 'sv');
  return {
    gen: gen ? { type: SC_SYM[gen.type].gen, kw: +(gen.p && gen.p.kw) || 0, ref: gen.ref } : null,
    buffer: it.some(i => i.type === 'buf'), pump: pump ? { q: +pump.p.q || 0, h: +pump.p.h || 0 } : null, mag: !!mag, sv: !!sv,
    consumers: it.filter(i => SC_SYM[i.type] && SC_SYM[i.type].cons).map(i => ({ id: i.id, type: i.type, name: String(i.label || '').split('\n')[0] || SC_SYM[i.type].code, w: +(i.p && i.p.w) || 0, room: (i.p && i.p.room) || '', ref: i.ref, x: i.x, y: i.y })),
  };
}
function scVentPlan(s) {
  const wr = s.items.find(i => i.type === 'wrg'), rooms = [];
  const NT = scNets(s);
  for (const o of s.items.filter(i => i.type === 'outlet')) {
    const med = scMedOf(NT, o.id + ':in'), q = +o.p.q || 0; if (!o.p.room) continue;
    rooms.push({ room: o.p.room, kind: med === 'abl' ? 'ext' : 'sup', q });
  }
  const coil = s.items.some(i => i.type === 'coil');
  return { eta: wr ? Math.max(0, Math.min(0.95, (+wr.p.eta || 80) / 100)) : coil ? 0.55 : 0, rooms, heater: s.items.some(i => i.type === 'heater' && i.no == null) };
}
function scWaterPlan(s) { return s.items.filter(i => SC_SYM[i.type] && SC_SYM[i.type].fx && i.p.room).map(i => ({ type: SC_SYM[i.type].fx, room: i.p.room })); }
/** numbered components for the legend */
function scLegend(s, li) { return s.items.filter(i => i.no != null && i.no !== '').sort((a, b) => a.no - b.no).map(i => ({ no: i.no, name: (i.label ? String(i.label).replace(/\n/g, '') + ' – ' : '') + scLabel(SC_SYM[i.type].n, li) })); }

if (typeof module !== 'undefined') {
  module.exports = { SC_SYM, SC_MED, SC_GROUPS, SC_DOMS, scNew, scAdd, scLink, scItem, scPort, scPorts, scEnd, scRoute, scLinkPts, scNets, scCheck, scBBox, scSvg, scSvgFile, scDefs, schemeHeat, schemeVent, schemeEl, schemeWater,
    schemeRltFull, scHeatPlan, scVentPlan, scWaterPlan, scLegend, scLabel };
}
