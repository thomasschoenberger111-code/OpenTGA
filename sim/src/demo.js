// The big sample building: "Stadtkrone" – shopping centre with cinema and car park below, office, hotel and flats in the tower above.
// Freely invented; dimensions, loads and services follow usual German practice.
import { USE, CONS, rng, clamp } from './base.js';
import { newBuilding, paint, buildWalls, buildPanels, buildSlabs, buildRects, setFuel, placeDoor, wx, wy } from './raster.js';
import { demoTga } from './demotga.js';
import { furnish } from './furnish.js';

const n = (de, ru, en) => ({ de, ru, en });
export const PW = 84, PD = 60, T0 = 12, TW = 36, C0 = 24, CW = 12;   // podium, tower, core in cells of 1.2 m

export function buildDemo(opt = {}) {
  const col = opt.columns || 'rc', offices = opt.offices ?? 13, hotel = opt.hotel ?? 6, flats = opt.flats ?? 5, reg = offices + hotel + flats;
  const st = []; let z = -7.8;
  const S = (nm, h, kind, use) => { st.push({ n: nm, z, h, kind, use }); z = Math.round((z + h) * 1000) / 1000; };
  S(n('2. UG', '−2 этаж', 'B2'), 3.6, 'ug2', 'garage'); S(n('1. UG', '−1 этаж', 'B1'), 4.2, 'ug1', 'garage');
  S(n('EG', '1 этаж (вход)', 'Ground floor'), 5.4, 'eg', 'mall');
  S(n('1. OG', '2 этаж', 'Level 1'), 5.4, 'mall', 'mall'); S(n('2. OG', '3 этаж', 'Level 2'), 5.4, 'mall', 'mall'); S(n('3. OG', '4 этаж', 'Level 3'), 6, 'food', 'food');
  S(n('4. OG', '5 этаж', 'Level 4'), 4.8, 'tech', 'tech');
  for (let i = 0; i < reg; i++) S(n(`${5 + i}. OG`, `${6 + i} этаж`, `Level ${5 + i}`), 3.75, i < offices ? (i === offices - 1 ? 'conf' : i % 3 === 1 ? 'open' : i % 3 === 2 ? 'mix' : 'cell') : i < offices + hotel ? 'hotel' : 'flat', i < offices ? 'office' : i < offices + hotel ? 'hotel' : 'living');
  S(n(`${5 + reg}. OG`, `${6 + reg} этаж`, `Level ${5 + reg}`), 5.4, 'sky', 'food'); S(n(`${6 + reg}. OG`, `${7 + reg} этаж`, `Level ${6 + reg}`), 4.8, 'top', 'tech');
  const M = 4, B = newBuilding({ name: n('Stadtkrone – Hochhaus mit Einkaufszentrum', '«Штадткроне» – небоскрёб с торговым центром', 'Stadtkrone – skyscraper with shopping centre'), c: 1.2, nx: PW + 2 * M, ny: PD + 2 * M, M, st });
  B.id = 'demo'; B.colGrid = 6; B.ground = 2; B.opt = { ...opt, columns: col }; B.seed = 7;
  B.units = n('1.2 m', '1.2 м', '1.2 m');
  const R = rng(11);
  for (const q of st) storey(B, q, R);
  buildWalls(B, wallRule, doorRule);
  extraDoors(B);
  buildPanels(B);
  buildSlabs(B, (s, a, b) => s === 0 ? 'raft' : (b.use === 'void' && !a.i) ? 'glassroof' : opt.slab || 'rc28');
  buildRects(B, 3);
  setFuel(B);
  columns(B, col);
  furnish(B, rng(5));
  demoTga(B);
  return B;
}

// ------------------------------------------------------------------ rooms
function core(B, q) {
  const s = q.i, P = (use, u0, v0, u1, v1, o) => paint(B, s, use, C0 + u0, C0 + v0, C0 + u1, C0 + v1, o), top = q.kind === 'top';
  P('stair', 0, 10, 5, 12, { n: n('Treppenraum A', 'Лестница A', 'Stair A'), tag: 'A', door: 'none' }); P('vor', 5, 10, 7, 12, { n: n('Schleuse A', 'Тамбур A', 'Lobby A'), door: 'none' });
  P(['hotel', 'flat', 'tech', 'top'].includes(q.kind) || s < 2 ? 'service' : 'wc', 7, 10, 12, 12, { n: s < 2 || q.kind !== 'cell' && !['open', 'mix', 'conf', 'mall', 'eg', 'food', 'sky'].includes(q.kind) ? n('Nebenraum', 'Подсобка', 'Service room') : n('WC Nord', 'Санузел север', 'Toilets north') });
  P('stair', 7, 0, 12, 2, { n: n('Treppenraum B', 'Лестница B', 'Stair B'), tag: 'B', door: 'none' }); P('vor', 5, 0, 7, 2, { n: n('Schleuse B', 'Тамбур B', 'Lobby B'), door: 'none' });
  P(['hotel', 'flat', 'tech', 'top'].includes(q.kind) || s < 2 ? 'service' : 'wc', 0, 0, 5, 2, { n: s < 2 ? n('Nebenraum', 'Подсобка', 'Service room') : n('WC Süd', 'Санузел юг', 'Toilets south') });
  const sh = (t, a, u0, v0, u1, v1) => P('shaft', u0, v0, u1, v1, { n: a, tag: t, door: 'none' });
  sh('zul', n('Schacht Zuluft', 'Шахта приточного воздуха', 'Supply air shaft'), 0, 9, 3, 10); sh('rdaA', n('Schacht Druckbelüftung A', 'Шахта подпора лестницы A', 'Pressurisation shaft A'), 3, 9, 6, 10);
  sh('hzg', n('Schacht Heizung/Sanitär', 'Шахта отопления и воды', 'Heating and water shaft'), 6, 9, 9, 10); sh('abl', n('Schacht Abluft', 'Шахта вытяжки', 'Exhaust shaft'), 9, 9, 12, 10);
  sh('mra', n('Schacht Entrauchung', 'Шахта дымоудаления', 'Smoke extract shaft'), 0, 7, 2, 9); sh('spr', n('Schacht Sprinkler/Hydranten', 'Шахта спринклеров и гидрантов', 'Sprinkler and hydrant shaft'), 0, 2, 2, 3);
  sh('klt', n('Schacht Kälte', 'Шахта холода', 'Cooling shaft'), 2, 2, 6, 3); sh('rdaB', n('Schacht Druckbelüftung B', 'Шахта подпора лестницы B', 'Pressurisation shaft B'), 6, 2, 10, 3); sh('el', n('Schacht Elektro', 'Электрошахта', 'Electrical shaft'), 10, 2, 12, 3);
  P('service', 0, 3, 2, 5, { n: n('IT-Verteiler', 'Сетевой узел', 'IT room'), q: 250 }); P('tech', 10, 7, 12, 9, { n: n('Elektro-Unterverteilung', 'Электрощитовая', 'Electrical room'), q: 250 });
  for (let k = 0; k < 4; k++) { P('lift', 2 + 2 * k, 7, 4 + 2 * k, 9, { n: n(`Aufzug ${k + 1}`, `Лифт ${k + 1}`, `Lift ${k + 1}`), tag: 'L' + (k + 1), door: 'none' }); P('lift', 2 + 2 * k, 3, 4 + 2 * k, 5, { n: n(`Aufzug ${k + 5}`, `Лифт ${k + 5}`, `Lift ${k + 5}`), tag: 'L' + (k + 5), door: 'none' }); }
  P('lift', 10, 3, 12, 5, { n: n('Feuerwehraufzug', 'Пожарный лифт', 'Firefighting lift'), tag: 'FW', door: 'none' });
  P('flur', 0, 5, 12, 7, { n: n('Aufzugsvorraum', 'Лифтовой холл', 'Lift lobby'), door: 'none' });
}
const ring = (B, s, use, d0, d1, o) => { const a = T0 + d0, b = T0 + d1, e = T0 + TW - d1, f = T0 + TW - d0, r = paint(B, s, use, a, a, f, b, o); paint(B, s, use, a, e, f, f, { into: r }); paint(B, s, use, a, b, b, e, { into: r }); paint(B, s, use, e, b, f, e, { into: r }); return r; };

/** pinwheel of rooms along the four facades of the tower; w = widths along one side, depth D */
function pinwheel(B, s, D, sides) {
  const L = TW;
  sides.forEach((list, k) => { let p = 0;
    for (const [w, use, nm, o = {}, sub] of list) {
      const rect = (a0, d0, a1, d1) => k === 0 ? [T0 + a0, T0 + d0, T0 + a1, T0 + d1] : k === 1 ? [T0 + L - d1, T0 + a0, T0 + L - d0, T0 + a1] : k === 2 ? [T0 + L - a1, T0 + L - d1, T0 + L - a0, T0 + L - d0] : [T0 + d0, T0 + L - a1, T0 + d1, T0 + L - a0];
      if (use) paint(B, s, use, ...rect(p, 0, p + w, D), { n: nm, ...o });
      if (sub) sub(rect, p, w);
      p += w;
    } });
}
const pass = (B, s, d0, d1, use, nm) => { const a = T0 + 17, b = T0 + 19, L = T0 + TW, r = paint(B, s, use, a, T0 + d0, b, T0 + d1, { n: nm, door: 'none' }); paint(B, s, use, a, L - d1, b, L - d0, { n: nm, door: 'none' }); paint(B, s, use, T0 + d0, a, T0 + d1, b, { n: nm, door: 'none' }); paint(B, s, use, L - d1, a, L - d0, b, { n: nm, door: 'none' }); return r; };

function tower(B, q, R) {
  const s = q.i, k = q.kind, nn = (a, b, c) => n(a, b, c), fl = n('notwendiger Flur', 'Эвакуационный коридор', 'Escape corridor');
  if (k === 'cell' || k === 'mix') {
    ring(B, s, 'flur', 10, 12, { n: fl }); ring(B, s, 'gang', 5, 7, { n: n('Büroflur', 'Коридор офиса', 'Office corridor') });
    let c = 0; const off = w => [w, 'office', n('Büro ' + (++c), 'Офис ' + c, 'Office ' + c)], meet = w => [w, 'meeting', n('Besprechung', 'Переговорная', 'Meeting room')];
    if (k === 'cell') pinwheel(B, s, 5, [0, 1, 2, 3].map(i => [i % 2 ? off(7) : meet(7), off(3), off(3), off(4), off(4), off(3), off(3), off(4)]));
    else pinwheel(B, s, 5, [[off(7), off(3), off(3), off(4), off(4), off(3), off(3), off(4)], [[31, 'open', n('Großraum Ost', 'Открытый офис восток', 'Open office east')]], [meet(7), off(3), off(3), off(4), off(4), off(3), off(3), off(4)], [[31, 'open', n('Großraum West', 'Открытый офис запад', 'Open office west')]]]);
    // inner rooms between the two corridors
    const inner = (x0, y0, x1, y1, i) => { const v = [['archive', n('Archiv', 'Архив', 'Archive')], ['service', n('Teeküche', 'Мини-кухня', 'Tea kitchen')], ['meeting', n('Besprechung', 'Переговорная', 'Meeting room')], ['service', n('Kopierer/Post', 'Копировальная', 'Copy room')], ['server', n('Serverraum', 'Серверная', 'Server room')], ['meeting', n('Besprechung', 'Переговорная', 'Meeting room')], ['store', n('Lager', 'Кладовая', 'Storage')], ['meeting', n('Projektraum', 'Проектная', 'Project room')]][(i + s) % 8]; paint(B, s, v[0], T0 + x0, T0 + y0, T0 + x1, T0 + y1, { n: v[1] }); };
    let i = 0; for (const [a, b] of [[7, 12], [12, 17], [19, 24], [24, 29]]) { inner(a, 7, b, 10, i++); inner(a, 26, b, 29, i++); }
    for (const [a, b] of [[10, 17], [19, 26]]) { inner(7, a, 10, b, i++); inner(26, a, 29, b, i++); }
    pass(B, s, 7, 10, 'gang', n('Büroflur', 'Коридор офиса', 'Office corridor'));
  } else if (k === 'open' || k === 'conf') {
    ring(B, s, 'flur', 10, 12, { n: fl });
    if (k === 'open') {
      const r = ring(B, s, 'open', 0, 10, { n: n('Großraumbüro', 'Открытый офис', 'Open-plan office'), nd: 4 });
      for (const [x, y] of [[0, 0], [31, 0], [0, 31], [31, 31]]) paint(B, s, 'meeting', T0 + x, T0 + y, T0 + x + 5, T0 + y + 5, { n: n('Besprechung', 'Переговорная', 'Meeting room') });
      for (const [x, y, w, d, u, m] of [[10, 7, 5, 3, 'server', n('Serverraum', 'Серверная', 'Server room')], [21, 7, 5, 3, 'service', n('Teeküche', 'Мини-кухня', 'Tea kitchen')], [10, 26, 5, 3, 'archive', n('Archiv', 'Архив', 'Archive')], [21, 26, 5, 3, 'meeting', n('Besprechung', 'Переговорная', 'Meeting room')]]) paint(B, s, u, T0 + x, T0 + y, T0 + x + w, T0 + y + d, { n: m });
      B.openDoors ??= []; B.openDoors.push([s, r.i]);
    } else {
      const f = ring(B, s, 'hall', 6, 10, { n: n('Foyer Konferenz', 'Фойе конференц-зала', 'Conference foyer'), nd: 4 });
      const big = (w, de, ru, en) => [w, 'school', n(de, ru, en), { nd: 2 }];
      pinwheel(B, s, 6, [[big(15, 'Konferenzsaal A', 'Конференц-зал A', 'Conference hall A'), big(15, 'Konferenzsaal B', 'Конференц-зал B', 'Conference hall B')], [[15, 'food', n('Kantine', 'Столовая', 'Canteen'), { nd: 2 }], [7, 'kitchen', n('Küche', 'Кухня', 'Kitchen')], [8, 'food', n('Café', 'Кафе', 'Café')]], [big(10, 'Seminar 1', 'Семинар 1', 'Seminar 1'), big(10, 'Seminar 2', 'Семинар 2', 'Seminar 2'), big(10, 'Seminar 3', 'Семинар 3', 'Seminar 3')], [[10, 'meeting', n('Besprechung', 'Переговорная', 'Meeting room')], [10, 'meeting', n('Besprechung', 'Переговорная', 'Meeting room')], [10, 'store', n('Stuhllager', 'Склад мебели', 'Chair store')]]]);
      B.openDoors ??= []; B.openDoors.push([s, f.i]);
    }
  } else if (k === 'hotel') {
    ring(B, s, 'service', 10, 12, { n: n('Hauswirtschaft', 'Служебная', 'Housekeeping'), nd: 4 }); ring(B, s, 'flur', 8, 10, { n: n('Hotelflur', 'Коридор гостиницы', 'Hotel corridor') });
    let c = s * 100; const bath = (rect, p, w) => { paint(B, s, 'wc', ...rect(p + w - 2, 6, p + w, 8), { n: n('Bad', 'Ванная', 'Bath') }); }, rm = w => [w, 'hotel', n('Zimmer ' + (++c), 'Номер ' + c, 'Room ' + c), {}, bath];
    pinwheel(B, s, 8, [0, 1, 2, 3].map(() => [[10, 'hotel', n('Suite ' + (++c), 'Люкс ' + c, 'Suite ' + c), {}, (rect, p) => paint(B, s, 'wc', ...rect(p + 4, 5, p + 7, 8), { n: n('Bad', 'Ванная', 'Bath') })], rm(3), rm(3), rm(3), rm(3), rm(3), rm(3)]));
    pass(B, s, 10, 12, 'flur', n('Hotelflur', 'Коридор гостиницы', 'Hotel corridor'));
  } else if (k === 'flat') {
    ring(B, s, 'service', 10, 12, { n: n('Abstellräume', 'Кладовые', 'Storage units'), nd: 4 }); ring(B, s, 'flur', 8, 10, { n: fl });
    let c = 0; const flat = w => { const u = s * 100 + (++c); return [w, 'living', n('Wohnung ' + c, 'Квартира ' + c, 'Flat ' + c), { unit: u }, (rect, p) => { const a = p ? p + w - 4 : 0, b = p ? p + w - 2 : 0; paint(B, s, 'living', ...rect(a, 0, a + 4, 5), { n: n('Schlafzimmer', 'Спальня', 'Bedroom'), unit: u, bed: 1 }); paint(B, s, 'wc', ...rect(b, 5, b + 2, 8), { n: n('Bad', 'Ванная', 'Bath'), unit: u }); }]; };
    pinwheel(B, s, 8, [0, 1, 2, 3].map(() => [flat(10), flat(9), flat(9)]));
    pass(B, s, 10, 12, 'flur', fl);
  } else if (k === 'sky') {
    ring(B, s, 'food', 0, 10, { n: n('Panorama-Restaurant', 'Панорамный ресторан', 'Sky restaurant'), nd: 4 }); ring(B, s, 'flur', 10, 12, { n: fl });
    paint(B, s, 'kitchen', T0 + 21, T0 + 26, T0 + 29, T0 + 32, { n: n('Küche', 'Кухня', 'Kitchen') }); paint(B, s, 'store', T0 + 10, T0 + 26, T0 + 15, T0 + 30, { n: n('Lager', 'Склад', 'Storage') });
    B.openDoors ??= []; B.openDoors.push([s, B.rooms.findIndex(r => r.s === s && r.use === 'food')]);
  } else {
    ring(B, s, 'flur', 10, 12, { n: fl }); const m = T0 + TW, T = (x0, y0, x1, y1, nm, q) => paint(B, s, 'tech', x0, y0, x1, y1, { n: nm, q, nd: 1 });
    if (k === 'tech') { T(T0, T0, m, T0 + 10, n('Lüftungszentrale Einkauf', 'Венткамера торгового центра', 'Air handling, mall')); T(T0, m - 10, m, m, n('Lüftungszentrale Büro', 'Венткамера офисов', 'Air handling, offices')); T(T0, T0 + 10, T0 + 10, m - 10, n('Heizungs-Übergabe', 'Тепловой пункт', 'Heating substation')); T(m - 10, T0 + 10, m, m - 10, n('Zwischenbehälter Sprinkler', 'Промежуточный бак спринклеров', 'Sprinkler break tank'), 60); }
    else { T(T0, T0, m, T0 + 10, n('Lüftungszentrale Hotel', 'Венткамера гостиницы', 'Air handling, hotel')); T(T0, m - 10, m, m, n('Rückkühler', 'Градирни', 'Cooling towers'), 80); T(T0, T0 + 10, T0 + 10, m - 10, n('Aufzugsmaschinen', 'Машинное отделение лифтов', 'Lift machinery')); T(m - 10, T0 + 10, m, m - 10, n('Entrauchung/Druckbelüftung', 'Дымоудаление и подпор', 'Smoke fans')); }
  }
  core(B, q);
}

function podium(B, q, R) {
  const s = q.i, k = q.kind, P = (use, x0, y0, x1, y1, nm, o) => paint(B, s, use, x0, y0, x1, y1, { n: nm, ...o });
  const names = [['Mode', 'Одежда', 'Fashion'], ['Schuhe', 'Обувь', 'Shoes'], ['Sport', 'Спорттовары', 'Sports'], ['Bücher', 'Книги', 'Books'], ['Parfümerie', 'Парфюмерия', 'Perfumery'], ['Spielwaren', 'Игрушки', 'Toys'], ['Schmuck', 'Ювелирный', 'Jewellery'], ['Optiker', 'Оптика', 'Optician'], ['Haushalt', 'Товары для дома', 'Household'], ['Drogerie', 'Бытовая химия', 'Drugstore'], ['Telefon', 'Телефоны', 'Phones'], ['Apotheke', 'Аптека', 'Pharmacy'], ['Bäcker', 'Пекарня', 'Bakery'], ['Friseur', 'Парикмахерская', 'Hairdresser'], ['Reisebüro', 'Турагентство', 'Travel agency'], ['Taschen', 'Сумки', 'Bags'], ['Wäsche', 'Бельё', 'Lingerie'], ['Kindermode', 'Детская одежда', 'Kids fashion'], ['Deko', 'Декор', 'Decoration'], ['Tierbedarf', 'Зоотовары', 'Pet supplies']];
  let c = s * 5; const shop = (x0, y0, x1, y1, o) => P('shop', x0, y0, x1, y1, n(...names[c++ % names.length]), o);
  const ug = s < 2;
  const base = P(ug ? 'garage' : k === 'food' ? 'mall' : 'mall', 0, 0, PW, PD, ug ? n('Garage', 'Паркинг', 'Car park') : k === 'food' ? n('Food-Court', 'Фуд-корт', 'Food court') : n('Ladenstraße', 'Галерея магазинов', 'Mall'), { nd: 0, door: 'none', q: k === 'food' ? 180 : undefined });
  if (!ug) {
    const e = k === 'eg', food = k === 'food';
    // blocks around the core
    for (const y of [15, 25, 35]) food ? P('food', 15, y, 22, y + 10, n('Imbiss', 'Кафе быстрого питания', 'Snack bar')) : shop(15, y, 22, y + 10);
    food ? P('kitchen', 22, 38, 29, 45, n('Küche', 'Кухня', 'Kitchen')) : shop(22, 38, 29, 45); shop(31, 38, 38, 45); P('flur', 29, 38, 31, 45, n('notwendiger Flur', 'Эвакуационный коридор', 'Escape corridor'));
    for (const y of [15, 25, 35]) shop(38, y, 45, y + 10);
    if (e) P('hall', 22, 15, 38, 22, n('Lobby Hochhaus', 'Лобби небоскрёба', 'Tower lobby'), { door: 'none' }); else { shop(22, 15, 29, 22); shop(31, 15, 38, 22); P('flur', 29, 15, 31, 22, n('notwendiger Flur', 'Эвакуационный коридор', 'Escape corridor')); }
    P('flur', 22, 22, 38, 38, n('notwendiger Flur', 'Эвакуационный коридор', 'Escape corridor'), { door: 'none' });
    // south and north bands
    const S = (x0, x1, o) => food ? P('food', x0, 0, x1, 10, n('Restaurant', 'Ресторан', 'Restaurant'), { nd: 2 }) : shop(x0, 0, x1, 10, o);
    S(10, 18); S(18, 27); if (e) P('hall', 27, 0, 33, 15, n('Eingang Süd', 'Южный вход', 'South entrance'), { door: 'none' }); else S(27, 33); S(33, 46); S(54, 64); S(64, 74);
    if (food) { P('kitchen', 40, 0, 46, 5, n('Küche', 'Кухня', 'Kitchen')); P('kitchen', 64, 0, 69, 5, n('Küche', 'Кухня', 'Kitchen')); }
    if (food) { let h = 0; for (const [a, b] of [[10, 20], [20, 33], [33, 46], [54, 74]]) P('cinema', a, 50, b, 60, n('Kinosaal ' + (++h), 'Кинозал ' + h, 'Cinema ' + h), { nd: 2 }); }
    else { shop(10, 50, 20, 60); shop(20, 50, 28, 60); e ? P('hall', 28, 50, 32, 60, n('Eingang Nord', 'Северный вход', 'North entrance'), { door: 'none' }) : shop(28, 50, 32, 60); shop(32, 50, 46, 60, { nd: 2 }); shop(54, 50, 64, 60); shop(64, 50, 74, 60); }
    // west and east bands
    if (food) P('fitness', 0, 13, 10, 47, n('Fitness-Studio', 'Фитнес-клуб', 'Fitness club'), { nd: 2 }); else { shop(0, 13, 10, 20); shop(0, 20, 10, 28); e ? P('hall', 0, 28, 10, 32, n('Eingang West', 'Западный вход', 'West entrance'), { door: 'none' }) : shop(0, 28, 10, 32); shop(0, 32, 10, 40); shop(0, 40, 10, 47); }
    if (food) { P('food', 74, 13, 84, 40, n('Großes Restaurant', 'Большой ресторан', 'Large restaurant'), { nd: 2 }); P('kitchen', 74, 40, 84, 47, n('Küche', 'Кухня', 'Kitchen')); }
    else { P('market', 74, 13, 84, 28, e ? n('Supermarkt', 'Супермаркет', 'Supermarket') : n('Warenhaus', 'Универмаг', 'Department store'), { nd: 2 }); e ? P('hall', 74, 28, 84, 32, n('Eingang Ost', 'Восточный вход', 'East entrance'), { door: 'none' }) : shop(74, 28, 84, 32); P('market', 74, 32, 84, 47, n('Elektronikmarkt', 'Электроника', 'Electronics store'), { nd: 2 }); }
    if (!e) P('void', 50, 20, 66, 40, n('Luftraum Atrium', 'Пространство атриума', 'Atrium void'), { door: 'none' }); else P('mall', 50, 20, 66, 40, n('Atrium', 'Атриум', 'Atrium'), { door: 'none', q: 60 });
  } else if (k === 'ug1') {
    const t = (x0, y0, x1, y1, nm, o) => P('tech', x0, y0, x1, y1, nm, o);
    t(54, 34, 66, 47, n('Heizzentrale', 'Тепловой центр', 'Heating plant')); t(66, 34, 74, 47, n('Kältezentrale', 'Холодильный центр', 'Chiller plant')); t(54, 49, 62, 60, n('Sprinklerzentrale', 'Спринклерная станция', 'Sprinkler room'), { q: 40 }); t(62, 49, 74, 60, n('Trafo und Niederspannung', 'Трансформаторная', 'Transformers and switchgear')); P('flur', 54, 47, 74, 49, n('Technikflur', 'Технический коридор', 'Plant corridor'));
    P('store', 10, 47, 24, 60, n('Lager Einkauf', 'Склад магазинов', 'Mall storage'), { nd: 1 }); P('store', 24, 47, 38, 60, n('Lager Einkauf', 'Склад магазинов', 'Mall storage'), { nd: 1 }); t(38, 50, 46, 60, n('Notstrom', 'Аварийный дизель', 'Emergency power'));
  } else { P('archive', 10, 47, 24, 60, n('Archiv', 'Архив', 'Archive'), { nd: 1 }); P('store', 54, 47, 74, 60, n('Mieterlager', 'Кладовые арендаторов', 'Tenant storage'), { nd: 2 }); }
  if (ug) P('vor', 22, 22, 38, 38, n('Schleuse Garage', 'Тамбур паркинга', 'Garage lobby'), { door: 'none' });
  // four corner blocks and two in the middle: stair, escape corridor, side rooms
  const corridor = ug ? 'vor' : 'flur', cn = ug ? n('Schleuse', 'Тамбур', 'Lobby') : n('notwendiger Flur', 'Эвакуационный коридор', 'Escape corridor');
  [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([mx, my], i) => { const X = (a, b) => mx ? [PW - b, PW - a] : [a, b], Y = (a, b) => my ? [PD - b, PD - a] : [a, b], Q = (use, a, b, c, d, nm, o) => { const [x0, x1] = X(a, c), [y0, y1] = Y(b, d); return P(use, x0, y0, x1, y1, nm, o); }, t = i + 1;
    Q(ug ? 'store' : k === 'food' ? 'service' : 'store', 0, 0, 10, 9, ug ? n('Keller', 'Подвал', 'Cellar') : n('Lager', 'Склад', 'Storage'), { nd: 1 }); Q('stair', 0, 9, 5, 11, n('Treppe ' + t, 'Лестница ' + t, 'Stair ' + t), { tag: 'P' + t, door: 'none' }); Q(ug ? 'service' : 'wc', 5, 9, 8, 11, ug ? n('Nebenraum', 'Подсобка', 'Service room') : n('WC', 'Санузел', 'Toilets')); const cr = Q(corridor, 0, 11, 10, 13, cn, { door: 'none' }); Q(corridor, 8, 9, 10, 11, cn, { into: cr }); });
  [[0], [1]].forEach(([my], i) => { const Y = (a, b) => my ? [PD - b, PD - a] : [a, b], Q = (use, x0, b, x1, d, nm, o) => { const [y0, y1] = Y(b, d); return P(use, x0, y0, x1, y1, nm, o); }, t = i + 5;
    Q(ug ? 'tech' : 'service', 46, 0, 52, 6, ug ? n('Technik', 'Техника', 'Plant room') : n('Personal', 'Персонал', 'Staff room')); Q('stair', 47, 6, 52, 8, n('Treppe ' + t, 'Лестница ' + t, 'Stair ' + t), { tag: 'P' + t, door: 'none' }); Q('service', 46, 6, 47, 8, n('Schacht', 'Шахта', 'Shaft'), { door: 'none' }); Q(ug ? 'service' : 'wc', 46, 8, 52, 10, ug ? n('Nebenraum', 'Подсобка', 'Service room') : n('WC', 'Санузел', 'Toilets')); Q(corridor, 52, 0, 54, 10, cn, { door: 'none' }); });
}
function storey(B, q, R) { if (['ug2', 'ug1', 'eg', 'mall', 'food'].includes(q.kind)) { podium(B, q, R); core(B, q); } else tower(B, q, R); }

// ------------------------------------------------------------------ constructions between two rooms
const is = (a, b, ...u) => u.includes(a.use) || u.includes(b.use), both = (a, b, ...u) => u.includes(a.use) && u.includes(b.use);
const OPEN = ['mall', 'hall'], SAFE = ['stair', 'vor', 'lift', 'shaft'];
function wallRule(a, b, s, d, x, y) {
  const inCore = d === 0 ? (x === C0 || x === C0 + CW) && y >= C0 && y < C0 + CW : (y === C0 || y === C0 + CW) && x >= C0 && x < C0 + CW;
  if (inCore) return { t: 'rc30', lb: 1 };
  if (a.out || b.out) { const r = a.out ? b : a; if (s < 2) return { t: 'rc30', lb: 1 }; if (is(a, b, 'stair', 'store', 'service') && s < 6) return { t: 'rc25', lb: 1 }; if (r.use === 'void') return null; return { t: 'cwall' }; }
  const coreIn = x > C0 && x < C0 + CW && y > C0 && y < C0 + CW || (d === 0 ? x > C0 && x < C0 + CW && y >= C0 && y < C0 + CW : y > C0 && y < C0 + CW && x >= C0 && x < C0 + CW);
  if (coreIn) return is(a, b, 'stair', 'lift') || both(a, b, 'flur', 'shaft') ? { t: 'rc25', lb: 1 } : is(a, b, 'shaft', 'vor') ? { t: 'rc20', lb: 1 } : { t: 'ks17' };
  if (is(a, b, 'void')) return both(a, b, 'void', 'mall') || is(a, b, 'mall', 'hall', 'food') ? { t: 'rail' } : { t: 'gk90' };
  if (OPEN.includes(a.use) && OPEN.includes(b.use)) return null;
  if (is(a, b, 'stair')) return { t: 'rc25', lb: 1 };
  if (is(a, b, 'vor', 'garage')) return { t: 'ks24', lb: 0 };
  if (is(a, b, 'cinema')) return { t: 'ks24' };
  if (is(a, b, 'store', 'archive', 'tech', 'server', 'kitchen')) return { t: 'ks17' };
  if (is(a, b, 'flur')) return both(a, b, 'flur') ? null : is(a, b, 'gang', 'hall', 'mall') ? { t: 'gk90' } : { t: 'gk90' };
  if (is(a, b, 'shop', 'market')) return is(a, b, 'mall', 'hall') ? { t: 'shopf' } : { t: 'gk90' };
  if (is(a, b, 'food', 'fitness')) return is(a, b, 'mall', 'hall') ? { t: 'shopf' } : { t: 'gk30' };
  if (is(a, b, 'wc')) return { t: a.unit && a.unit === b.unit ? 'gk0' : 'ks11' };
  if (is(a, b, 'living')) return a.unit && a.unit === b.unit ? { t: 'gk0' } : { t: 'ks24' };
  if (is(a, b, 'hotel')) return { t: 'gk90' };
  if (is(a, b, 'meeting')) return { t: both(a, b, 'meeting', 'office') ? 'gk0' : 'glassw' };
  if (is(a, b, 'gang')) return both(a, b, 'gang') ? null : is(a, b, 'open') ? { t: 'glassw' } : { t: 'gk30' };
  if (both(a, b, 'office', 'open')) return { t: 'gk0' };
  if (is(a, b, 'service')) return both(a, b, 'service') ? null : { t: 'ks11' };
  return { t: 'gk0' };
}
/** which neighbour a room opens to, and with which door */
function doorRule(r, q, e) {
  const u = r.use, v = q.use, T = (t, rank, w = 1, o = {}) => ({ t, rank, w, ...o }); if (q.out) return null; if (v === 'vor' && u === 'service') return T('t30', 2); if (SAFE.includes(v)) return null;
  const heavy = ['store', 'archive', 'tech', 'server', 'garage'].includes(u);
  if (u === 'wc' && r.unit && r.unit === q.unit) return T('dwood', 9); if (u === 'wc' && v === 'hotel') return T('dwood', 9);
  if (u === 'living' && r.unit === q.unit && v === 'living') return r.x1 - r.x0 < 6 && r.y1 - r.y0 < 6 ? T('dwood', 8) : null;
  if (r.unit && q.unit && r.unit !== q.unit) return null;
  if (v === 'flur') return ['mall', 'hall'].includes(u) ? null : T('t30', heavy || ['wc', 'service', 'hotel', 'living', 'kitchen'].includes(u) ? 9 : 6, ['open', 'food', 'cinema', 'fitness', 'hall'].includes(u) ? 2 : 1);
  if (v === 'gang') return u === 'flur' ? null : T(heavy ? 't30' : u === 'meeting' || u === 'open' ? 'dglass' : 'dwood', 8, u === 'open' ? 2 : 1);
  if (v === 'mall' || v === 'hall') { if (u === 'flur') return T('t30', 9, 2); if (['shop', 'market', 'food', 'fitness'].includes(u)) return T('dglass', 8, u === 'market' || r.area > 130 ? 4 : 2, { open: 1 }); if (u === 'cinema') return T('t30', 8, 2, { hold: 1 }); return T(heavy ? 't30' : 'dwood', 7, heavy ? 2 : 1); }
  if (v === 'open' || v === 'food') return u === 'flur' ? null : T(u === 'kitchen' || heavy ? 't30' : u === 'meeting' ? 'dglass' : 'dwood', 6, u === 'kitchen' ? 2 : 1);
  if (v === 'garage') return T('t90', 7, 2); if (v === 'service' && u !== 'service') return T('dwood', 3); if (v === 'vor') return null;
  return null;
}
/** doors of the stairs, lifts and exits, which stand at fixed places */
function extraDoors(B) {
  const M = B.M, D = (s, d, l, a, w, o) => placeDoor(B, s, d, l + M, a + M, w, o);
  for (const q of B.st) { const s = q.i, pod = s < 6;
    // safety stairs of the core
    D(s, 0, C0 + 5, C0 + 11, 1, { t: 't30', esc: 1 }); D(s, 1, C0 + 12, C0 + 5, 1, { t: 't30', esc: 1 }); D(s, 0, C0 + 7, C0, 1, { t: 't30', esc: 1 }); D(s, 1, C0, C0 + 6, 1, { t: 't30', esc: 1 });
    // lifts and lift lobby
    for (let k = 0; k < 4; k++) { D(s, 1, C0 + 7, C0 + 2 + 2 * k, 1, { t: 'dlift' }); D(s, 1, C0 + 5, C0 + 2 + 2 * k, 1, { t: 'dlift' }); } D(s, 1, C0 + 5, C0 + 10, 1, { t: 'dlift' });
    D(s, 0, C0, C0 + 5, 2, { t: 't30', hold: 1, open: 1 }); D(s, 0, C0 + 12, C0 + 5, 2, { t: 't30', hold: 1, open: 1 });
    if (pod) {
      const ug = s < 2, dv = ug ? 't90' : 't30';
      for (const mx of [0, 1]) for (const my of [0, 1]) { const xs = mx ? PW - 4 : 3, yl = my ? PD - 11 : 11; D(s, 1, yl, mx ? PW - 4 : 3, 1, { t: 't30', esc: 1 }); D(s, 0, mx ? PW - 10 : 10, my ? PD - 13 : 11, 2, { t: dv, hold: ug ? 0 : 1, open: ug ? 0 : 1, esc: 1 }); if (s === 2) D(s, 0, mx ? PW : 0, my ? PD - 13 : 11, 2, { t: 'dout', esc: 1 }); void xs; }
      for (const my of [0, 1]) { D(s, 0, 52, my ? PD - 8 : 7, 1, { t: 't30', esc: 1 }); D(s, 1, my ? PD - 10 : 10, 52, 2, { t: dv, hold: ug ? 0 : 1, open: ug ? 0 : 1, esc: 1 }); if (s === 2) D(s, 1, my ? PD : 0, 52, 2, { t: 'dout', esc: 1 }); }
      if (ug) { D(s, 0, 22, 29, 2, { t: 't90', esc: 1 }); D(s, 0, 38, 29, 2, { t: 't90', esc: 1 }); D(s, 1, 22, 29, 2, { t: 't90', esc: 1 }); D(s, 1, 38, 29, 2, { t: 't90', esc: 1 }); if (s === 1) D(s, 0, 54, 47, 2, { t: 't90' }); }
      else { D(s, 1, 38, 29, 2, { t: 't30', esc: 1 }); D(s, 1, 45, 29, 2, { t: 't30', esc: 1 }); D(s, 1, 22, 29, 2, { t: 't30', esc: 1 }); if (s !== 2) D(s, 1, 15, 29, 2, { t: 't30', esc: 1 }); }
      if (s === 2) { D(s, 1, 0, 28, 4, { t: 'dout', esc: 1 }); D(s, 1, PD, 28, 4, { t: 'dout', esc: 1 }); D(s, 0, 0, 28, 4, { t: 'dout', esc: 1 }); D(s, 0, PW, 28, 4, { t: 'dout', esc: 1 }); }
    } else if (['hotel', 'flat'].includes(q.kind)) { D(s, 1, C0, C0 + 2, 1, { t: 't30' }); D(s, 1, C0 + 12, C0 + 9, 1, { t: 't30' }); }
    else if (['cell', 'mix'].includes(q.kind)) for (const [d, l, a] of [[1, T0 + 10, T0 + 17], [1, T0 + 26, T0 + 17], [0, T0 + 10, T0 + 17], [0, T0 + 26, T0 + 17]]) D(s, d, l, a, 2, { t: 't30', hold: 1, open: 1, esc: 1 });
    else if (['open', 'sky', 'conf'].includes(q.kind)) for (const [d, l, a] of [[1, T0 + 10, T0 + 17], [1, T0 + 26, T0 + 17], [0, T0 + 10, T0 + 17], [0, T0 + 26, T0 + 17]]) D(s, d, l, a, 2, { t: 't30', esc: 1 });
  }
  // stairs and lifts as list
  for (const r of B.rooms) if (r.use === 'stair') { let q = B.stairs.find(v => v.tag === r.tag && v.x0 === r.x0 && v.y0 === r.y0); if (!q) B.stairs.push(q = { tag: r.tag, n: r.n, x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1, s0: r.s, s1: r.s, w: 1.2, safe: /[AB]/.test(r.tag) ? 1 : 0 }); q.s1 = Math.max(q.s1, r.s); q.s0 = Math.min(q.s0, r.s); }
    else if (r.use === 'lift') { let q = B.lifts.find(v => v.tag === r.tag); if (!q) B.lifts.push(q = { tag: r.tag, n: r.n, x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1, s0: r.s, s1: r.s }); q.s1 = r.s; }
}
// ------------------------------------------------------------------ columns
function columns(B, type) {
  const G = 6;
  for (const q of B.st) { const pod = q.i < 6, x0 = pod ? 0 : T0, x1 = pod ? PW : T0 + TW, y0 = pod ? 0 : T0, y1 = pod ? PD : T0 + TW;
    for (let y = y0; y <= y1; y += G) for (let x = x0; x <= x1; x += G) {
      if (x >= C0 && x <= C0 + CW && y >= C0 && y <= C0 + CW) continue;            // inside the core: walls carry
      if (x > 50 && x < 66 && y > 20 && y < 40 && q.i >= 2) continue;              // atrium without columns
      B.cols.push({ i: B.cols.length, s: q.i, x: x + B.M, y: y + B.M, t: type, b: 0 });
    } }
}
