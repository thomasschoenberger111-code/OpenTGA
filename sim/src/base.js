// Shared tables: languages, materials, wall and column types with fire ratings, room uses with fire loads.
// Sources: fire loads and growth EN 1991-1-2 Annex E; minimum thickness of concrete and masonry walls EN 1992-1-2 table 5.3/5.4,
// EN 1996-1-2 and DIN 4102-4; steel EN 1993-1-2. Values are typical, not a proof for a real building.

export const LANGS = ['de', 'ru', 'en'];
export const tr = (o, l) => (o == null ? '' : typeof o === 'string' ? o : o[l] ?? o.de ?? Object.values(o)[0]);
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
/** repeatable random numbers */
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------- rooms
// q fire load MJ/m² (80 % fractile), ta growth time to 1 MW s, rhr kW/m², occ m² per person, g live load kN/m², psi its share in case of fire,
// air m³/h per m², c floor colour
export const USE = {
  none:    { n: { de: 'ohne', ru: 'нет', en: 'none' }, q: 0, ta: 600, rhr: 100, occ: 0, g: 2, psi: .3, air: 0, c: '#b9bbb8' },
  office:  { n: { de: 'Büro', ru: 'Офис', en: 'Office' }, q: 511, ta: 300, rhr: 250, occ: 12, g: 2, psi: .3, air: 6, c: '#c9bfa9' },
  open:    { n: { de: 'Großraumbüro', ru: 'Открытый офис', en: 'Open-plan office' }, q: 511, ta: 300, rhr: 250, occ: 10, g: 3, psi: .3, air: 7, c: '#a9b4bd' },
  meeting: { n: { de: 'Besprechung', ru: 'Переговорная', en: 'Meeting room' }, q: 300, ta: 300, rhr: 250, occ: 4, g: 3, psi: .3, air: 15, c: '#b8a58f' },
  shop:    { n: { de: 'Laden', ru: 'Магазин', en: 'Shop' }, q: 730, ta: 150, rhr: 250, occ: 9, g: 5, psi: .6, air: 8, c: '#d5cdbf' },
  market:  { n: { de: 'Supermarkt', ru: 'Супермаркет', en: 'Supermarket' }, q: 730, ta: 150, rhr: 250, occ: 9, g: 5, psi: .6, air: 8, c: '#dcd9cf' },
  mall:    { n: { de: 'Ladenstraße', ru: 'Галерея', en: 'Mall' }, q: 90, ta: 300, rhr: 250, occ: 9, g: 5, psi: .6, air: 8, c: '#e2ddd2' },
  food:    { n: { de: 'Restaurant', ru: 'Ресторан', en: 'Restaurant' }, q: 365, ta: 300, rhr: 250, occ: 3.2, g: 3, psi: .6, air: 25, c: '#a88465' },
  kitchen: { n: { de: 'Küche', ru: 'Кухня', en: 'Kitchen' }, q: 550, ta: 150, rhr: 400, occ: 9, g: 3, psi: .6, air: 60, c: '#c4ccd0' },
  cinema:  { n: { de: 'Kino', ru: 'Кинозал', en: 'Cinema' }, q: 365, ta: 150, rhr: 500, occ: 1.7, g: 4, psi: .6, air: 20, c: '#5b3a40' },
  fitness: { n: { de: 'Fitness', ru: 'Фитнес', en: 'Fitness' }, q: 250, ta: 300, rhr: 250, occ: 8, g: 5, psi: .6, air: 20, c: '#6f7f78' },
  garage:  { n: { de: 'Garage', ru: 'Паркинг', en: 'Car park' }, q: 200, ta: 300, rhr: 300, occ: 220, g: 2.5, psi: .6, air: 6, c: '#84878a' },
  hall:    { n: { de: 'Foyer', ru: 'Вестибюль', en: 'Lobby' }, q: 80, ta: 300, rhr: 200, occ: 25, g: 5, psi: .6, air: 6, c: '#cfc8ba' },
  flur:    { n: { de: 'notwendiger Flur', ru: 'Эвакуационный коридор', en: 'Escape corridor' }, q: 12, ta: 600, rhr: 100, occ: 0, g: 5, psi: .3, air: 2, c: '#cfd8c9' },
  gang:    { n: { de: 'Büroflur', ru: 'Коридор офиса', en: 'Office corridor' }, q: 40, ta: 600, rhr: 100, occ: 0, g: 3, psi: .3, air: 3, c: '#c5c2b4' },
  vor:     { n: { de: 'Schleuse', ru: 'Тамбур-шлюз', en: 'Safety lobby' }, q: 0, ta: 600, rhr: 100, occ: 0, g: 5, psi: .3, air: 0, c: '#b9cfb5' },
  stair:   { n: { de: 'Treppenraum', ru: 'Лестница', en: 'Stairwell' }, q: 0, ta: 600, rhr: 100, occ: 0, g: 5, psi: .3, air: 0, c: '#9cc29a' },
  lift:    { n: { de: 'Aufzug', ru: 'Лифт', en: 'Lift' }, q: 0, ta: 600, rhr: 100, occ: 0, g: 0, psi: 0, air: 0, c: '#8f9499' },
  shaft:   { n: { de: 'Schacht', ru: 'Шахта', en: 'Shaft' }, q: 40, ta: 300, rhr: 150, occ: 0, g: 0, psi: 0, air: 0, c: '#8f9499' },
  wc:      { n: { de: 'WC', ru: 'Санузел', en: 'Toilets' }, q: 60, ta: 600, rhr: 150, occ: 40, g: 2, psi: .3, air: 20, c: '#c7d3d8' },
  tech:    { n: { de: 'Technik', ru: 'Техническое помещение', en: 'Plant room' }, q: 200, ta: 300, rhr: 250, occ: 0, g: 7.5, psi: .8, air: 4, c: '#9da3a6' },
  service: { n: { de: 'Nebenraum', ru: 'Подсобка', en: 'Service room' }, q: 300, ta: 300, rhr: 250, occ: 0, g: 3, psi: .3, air: 6, c: '#b7b0a2' },
  store:   { n: { de: 'Lager', ru: 'Склад', en: 'Storage' }, q: 1180, ta: 150, rhr: 400, occ: 60, g: 6, psi: .8, air: 3, c: '#b3aa9a' },
  archive: { n: { de: 'Archiv', ru: 'Архив', en: 'Archive' }, q: 1824, ta: 150, rhr: 500, occ: 60, g: 7.5, psi: .8, air: 3, c: '#a39a87' },
  server:  { n: { de: 'Serverraum', ru: 'Серверная', en: 'Server room' }, q: 400, ta: 300, rhr: 250, occ: 0, g: 7.5, psi: .8, air: 20, c: '#8b97a4' },
  living:  { n: { de: 'Wohnen', ru: 'Жильё', en: 'Dwelling' }, q: 948, ta: 300, rhr: 250, occ: 25, g: 1.5, psi: .3, air: 1.5, c: '#c7a884' },
  hotel:   { n: { de: 'Hotelzimmer', ru: 'Гостиница', en: 'Hotel room' }, q: 377, ta: 300, rhr: 250, occ: 14, g: 1.5, psi: .3, air: 4, c: '#b59b80' },
  school:  { n: { de: 'Klassenraum', ru: 'Класс', en: 'Classroom' }, q: 347, ta: 300, rhr: 250, occ: 2.5, g: 3, psi: .3, air: 20, c: '#c9b88f' },
  care:    { n: { de: 'Krankenzimmer', ru: 'Палата', en: 'Hospital room' }, q: 280, ta: 300, rhr: 250, occ: 10, g: 1.5, psi: .3, air: 10, c: '#c5d2d4' },
  void:    { n: { de: 'Luftraum', ru: 'Атриум', en: 'Void' }, q: 0, ta: 600, rhr: 100, occ: 0, g: 0, psi: 0, air: 0, c: '#ffffff' },
};
export const USE_KEYS = Object.keys(USE);

// ---------------------------------------------------------------- walls, doors, glass
// fr = minutes the element keeps fire back under the standard fire (0 = no rating, bt = minutes it really lasts then), mm thickness, w kN/m² own weight
const W = (n, mm, fr, w, lay, c, x = {}) => ({ n, mm, fr, w, lay, c, k: 'wall', ...x });
export const CONS = {
  rc30:   W({ de: 'Stahlbeton 30 cm', ru: 'Железобетон 30 см', en: 'Reinforced concrete 30 cm' }, 300, 240, 7.5, [['concrete', 300]], '#b4b3ae', { lb: 1 }),
  rc25:   W({ de: 'Stahlbeton 25 cm', ru: 'Железобетон 25 см', en: 'Reinforced concrete 25 cm' }, 250, 240, 6.25, [['concrete', 250]], '#b9b8b3', { lb: 1 }),
  rc20:   W({ de: 'Stahlbeton 20 cm', ru: 'Железобетон 20 см', en: 'Reinforced concrete 20 cm' }, 200, 180, 5, [['concrete', 200]], '#bdbcb7', { lb: 1 }),
  rc15:   W({ de: 'Stahlbeton 15 cm', ru: 'Железобетон 15 см', en: 'Reinforced concrete 15 cm' }, 150, 120, 3.75, [['concrete', 150]], '#c2c1bc', { lb: 1 }),
  ks24:   W({ de: 'Kalksandstein 24 cm', ru: 'Силикатный кирпич 24 см', en: 'Sand-lime brick 24 cm' }, 240, 180, 4.8, [['sandlime', 240]], '#cfcabd', { lb: 1 }),
  ks17:   W({ de: 'Kalksandstein 17,5 cm', ru: 'Силикатный кирпич 17,5 см', en: 'Sand-lime brick 17.5 cm' }, 175, 120, 3.5, [['sandlime', 175]], '#d2cdc1', { lb: 1 }),
  ks11:   W({ de: 'Kalksandstein 11,5 cm', ru: 'Силикатный кирпич 11,5 см', en: 'Sand-lime brick 11.5 cm' }, 115, 90, 2.4, [['sandlime', 115]], '#d6d1c5'),
  brick24:W({ de: 'Ziegel 24 cm', ru: 'Кирпич 24 см', en: 'Brick 24 cm' }, 240, 180, 3.6, [['brick', 240]], '#b98a72', { lb: 1 }),
  brick17:W({ de: 'Ziegel 17,5 cm', ru: 'Кирпич 17,5 см', en: 'Brick 17.5 cm' }, 175, 90, 2.7, [['brick', 175]], '#bd907a', { lb: 1 }),
  brick11:W({ de: 'Ziegel 11,5 cm', ru: 'Кирпич 11,5 см', en: 'Brick 11.5 cm' }, 115, 60, 1.8, [['brick', 115]], '#c29883'),
  aac17:  W({ de: 'Porenbeton 17,5 cm', ru: 'Газобетон 17,5 см', en: 'Aerated concrete 17.5 cm' }, 175, 180, 1.1, [['aac', 175]], '#dcdad2', { lb: 1 }),
  aac11:  W({ de: 'Porenbeton 11,5 cm', ru: 'Газобетон 11,5 см', en: 'Aerated concrete 11.5 cm' }, 115, 90, .8, [['aac', 115]], '#dfddd6'),
  gk90:   W({ de: 'Trockenbau 2×12,5 GKF, F90', ru: 'Гипсокартон 2×12,5 GKF, F90', en: 'Drywall 2×12.5 fire board, F90' }, 125, 90, .5, [['gypsumF', 25], ['wool', 75], ['gypsumF', 25]], '#dadcd8'),
  gk30:   W({ de: 'Trockenbau 12,5 GKF, F30', ru: 'Гипсокартон 12,5 GKF, F30', en: 'Drywall 12.5 fire board, F30' }, 100, 30, .3, [['gypsumF', 12.5], ['wool', 75], ['gypsumF', 12.5]], '#e2e3df'),
  gk0:    W({ de: 'Trockenbau einfach, ohne Klasse', ru: 'Гипсокартон простой, без класса', en: 'Plain drywall, no rating' }, 100, 0, .3, [['gypsum', 12.5], ['air', 75], ['gypsum', 12.5]], '#e8e8e4', { bt: 18 }),
  wood20: W({ de: 'Massivholz 20 cm', ru: 'Массив дерева 20 см', en: 'Solid timber 20 cm' }, 200, 90, 1, [['timber', 200]], '#c79a63', { lb: 1, q: 1800 }),
  wood10: W({ de: 'Holzwand 10 cm', ru: 'Деревянная стена 10 см', en: 'Timber wall 10 cm' }, 100, 45, .5, [['timber', 100]], '#cda46f', { q: 900 }),
  stud:   W({ de: 'Holzständerwand', ru: 'Каркасная деревянная стена', en: 'Timber stud wall' }, 150, 30, .5, [['gypsum', 12.5], ['timber', 120], ['gypsum', 12.5]], '#d8c3a0', { lb: 1, q: 350 }),
  pur:    W({ de: 'Sandwich PUR', ru: 'Сэндвич-панель PUR', en: 'PUR sandwich panel' }, 100, 0, .15, [['steel', .6], ['pur', 100], ['steel', .6]], '#c3c9cc', { bt: 9, q: 100 }),
  glassw: W({ de: 'Glaswand, ohne Klasse', ru: 'Стеклянная стена, без класса', en: 'Glass wall, no rating' }, 12, 0, .3, [['glass', 12]], '#bfe0e6', { bt: 5, glass: 1 }),
  glass30:W({ de: 'Brandschutzglas EI 30', ru: 'Противопожарное стекло EI 30', en: 'Fire glass EI 30' }, 24, 30, .6, [['glass', 24]], '#a9d6cf', { glass: 1 }),
  shopf:  W({ de: 'Schaufenster', ru: 'Витрина', en: 'Shop front' }, 12, 0, .3, [['glass', 12]], '#c5e4ea', { bt: 5, glass: 1 }),
  rail:   W({ de: 'Glasbrüstung', ru: 'Стеклянное ограждение', en: 'Glass balustrade' }, 16, 0, .3, [['glass', 16]], '#c9e6ea', { bt: 5, glass: 1, low: 1.05 }),
  // facade
  cwall:  { n: { de: 'Glasfassade', ru: 'Стеклянный фасад', en: 'Curtain wall' }, mm: 200, fr: 0, bt: 7, w: .6, lay: [['glass', 28]], c: '#8fb7c9', k: 'win', glass: 1, brk: 420 },
  win:    { n: { de: 'Fenster', ru: 'Окно', en: 'Window' }, mm: 80, fr: 0, bt: 6, w: .4, lay: [['glass', 24]], c: '#9cc3d3', k: 'win', glass: 1, brk: 380 },
  // doors: self = closes by itself
  dwood:  { n: { de: 'Holztür', ru: 'Деревянная дверь', en: 'Timber door' }, mm: 40, fr: 0, bt: 10, w: .25, lay: [['timber', 40]], c: '#a9825a', k: 'door', q: 300, leak: .03 },
  dglass: { n: { de: 'Glastür', ru: 'Стеклянная дверь', en: 'Glass door' }, mm: 10, fr: 0, bt: 5, w: .25, lay: [['glass', 10]], c: '#b5dce3', k: 'door', glass: 1, leak: .05 },
  t30:    { n: { de: 'Tür T30-RS', ru: 'Дверь T30-RS (30 мин)', en: 'Door T30-RS (30 min)' }, mm: 60, fr: 30, w: .4, lay: [['steel', 1.5], ['wool', 57], ['steel', 1.5]], c: '#7d8f83', k: 'door', self: 1, leak: .012 },
  t90:    { n: { de: 'Tür T90', ru: 'Дверь T90 (90 мин)', en: 'Door T90 (90 min)' }, mm: 65, fr: 90, w: .5, lay: [['steel', 1.5], ['wool', 62], ['steel', 1.5]], c: '#6f7f86', k: 'door', self: 1, leak: .012 },
  tor90:  { n: { de: 'Brandschutztor T90', ru: 'Противопожарные ворота T90', en: 'Fire gate T90' }, mm: 80, fr: 90, w: .5, lay: [['steel', 1.5], ['wool', 77], ['steel', 1.5]], c: '#8a4b43', k: 'door', self: 1, leak: .02, hold: 1 },
  dlift:  { n: { de: 'Aufzugstür', ru: 'Дверь лифта', en: 'Lift door' }, mm: 50, fr: 60, w: .4, lay: [['steel', 1.5], ['air', 47], ['steel', 1.5]], c: '#a8adb0', k: 'door', leak: .05, lift: 1 },
  dout:   { n: { de: 'Ausgangstür', ru: 'Выход наружу', en: 'Exit door' }, mm: 60, fr: 0, bt: 8, w: .35, lay: [['glass', 24]], c: '#4f9d63', k: 'door', leak: .05, exit: 1 },
};
export const CONS_KEYS = Object.keys(CONS);
CONS_KEYS.forEach((k, i) => { CONS[k].id = k; CONS[k].i = i; });
/** minutes an element holds the fire back under the standard fire, also for unrated ones */
export const holds = c => c.fr || c.bt || 5;

// floors and roofs
export const SLAB = {
  rc28: { n: { de: 'Stahlbetondecke 28 cm', ru: 'Железобетонное перекрытие 28 см', en: 'Concrete slab 28 cm' }, mm: 280, fr: 120, w: 7, cover: 35, k: 'rc' },
  rc22: { n: { de: 'Stahlbetondecke 22 cm', ru: 'Железобетонное перекрытие 22 см', en: 'Concrete slab 22 cm' }, mm: 220, fr: 90, w: 5.5, cover: 30, k: 'rc' },
  raft: { n: { de: 'Bodenplatte 180 cm', ru: 'Фундаментная плита 180 см', en: 'Raft foundation 180 cm' }, mm: 1800, fr: 360, w: 45, cover: 50, k: 'rc' },
  comp: { n: { de: 'Verbunddecke 16 cm auf Stahlträgern', ru: 'Сталебетонное перекрытие 16 см на стальных балках', en: 'Composite slab 16 cm on steel beams' }, mm: 160, fr: 60, w: 3.4, cover: 25, k: 'steel', hp: 130 },
  wood: { n: { de: 'Holzbalkendecke', ru: 'Деревянное перекрытие', en: 'Timber floor' }, mm: 240, fr: 30, w: 1.6, cover: 20, k: 'wood', q: 400 },
  glassroof: { n: { de: 'Glasdach auf Stahlfachwerk', ru: 'Стеклянная крыша на стальных фермах', en: 'Glass roof on steel trusses' }, mm: 120, fr: 0, bt: 12, w: .9, cover: 0, k: 'steel', hp: 180, glass: 1 },
};
Object.keys(SLAB).forEach((k, i) => { SLAB[k].id = k; SLAB[k].i = i; });
export const SLAB_KEYS = Object.keys(SLAB);

// columns: kind rc / steel (hp = heated perimeter over steel area 1/m, prot mm of board) / wood
export const COL = {
  rc:     { n: { de: 'Stahlbetonstütze', ru: 'Железобетонная колонна', en: 'Concrete column' }, k: 'rc', c: '#aaa9a4' },
  verb:   { n: { de: 'Verbundstütze (Stahlkern im Beton)', ru: 'Сталебетонная колонна', en: 'Composite column' }, k: 'rc', c: '#a2a6a8', core: 1 },
  st0:    { n: { de: 'Stahlstütze, ungeschützt', ru: 'Стальная колонна без защиты', en: 'Steel column, unprotected' }, k: 'steel', hp: 75, prot: 0, c: '#7f8b93' },
  st60:   { n: { de: 'Stahlstütze, bekleidet F60', ru: 'Стальная колонна, облицовка F60', en: 'Steel column, boarded F60' }, k: 'steel', hp: 70, prot: 15, c: '#c8c6be' },
  st90:   { n: { de: 'Stahlstütze, bekleidet F90', ru: 'Стальная колонна, облицовка F90', en: 'Steel column, boarded F90' }, k: 'steel', hp: 70, prot: 25, c: '#cfcdc5' },
  wood:   { n: { de: 'Holzstütze', ru: 'Деревянная колонна', en: 'Timber column' }, k: 'wood', c: '#c1935b' },
};
Object.keys(COL).forEach((k, i) => { COL[k].id = k; COL[k].i = i; });
export const COL_KEYS = Object.keys(COL);

// ---------------------------------------------------------------- fire curves
export const SIGMA = 5.67e-8, TA = 293.15;
/** gas temperature of the standard fire ISO 834 in °C after t minutes */
export const iso834 = t => 20 + 345 * Math.log10(8 * Math.max(0, t) + 1);
/** radiant heat a standard fire has given off after t minutes, kJ/m² (table, 1 min steps); used to compare a real fire with the standard one */
export const ISO_E = (() => { const a = new Float64Array(601); for (let m = 1; m <= 600; m++) { let s = 0; for (let i = 0; i < 6; i++) { const T = iso834(m - 1 + (i + .5) / 6) + 273.15; s += SIGMA * T ** 4 * 10 / 1000; } a[m] = a[m - 1] + s; } return a; })();
export const isoEnergy = min => { const m = clamp(min, 0, 599.9), i = Math.floor(m); return ISO_E[i] + (ISO_E[i + 1] - ISO_E[i]) * (m - i); };
/** minutes of standard fire that give the same heat */
export const isoMinutes = e => { let a = 0, b = 600; if (e <= 0) return 0; if (e >= ISO_E[600]) return 600; while (b - a > 1) { const m = (a + b) >> 1; if (ISO_E[m] <= e) a = m; else b = m; } return a + (e - ISO_E[a]) / (ISO_E[b] - ISO_E[a]); };
