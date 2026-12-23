// Building services of the sample tower: ventilation, heating, cooling, water, sprinklers, hydrants, power, smoke extraction – with routes and sizes.
import { USE } from './base.js';
export const SYS = {
  zul: { n: { de: 'Zuluft', ru: 'Приточный воздух', en: 'Supply air' }, c: '#4aa3df', g: 'air' }, abl: { n: { de: 'Abluft', ru: 'Вытяжной воздух', en: 'Exhaust air' }, c: '#e0b13e', g: 'air' },
  mra: { n: { de: 'Entrauchung', ru: 'Дымоудаление', en: 'Smoke extraction' }, c: '#8e5bb5', g: 'smoke' }, rda: { n: { de: 'Druckbelüftung Treppen', ru: 'Подпор воздуха в лестницы', en: 'Stair pressurisation' }, c: '#5ec4b6', g: 'smoke' },
  hvl: { n: { de: 'Heizung Vorlauf', ru: 'Отопление, подача', en: 'Heating flow' }, c: '#d8432f', g: 'heat' }, hrl: { n: { de: 'Heizung Rücklauf', ru: 'Отопление, обратка', en: 'Heating return' }, c: '#3b62b5', g: 'heat' },
  klt: { n: { de: 'Kälte', ru: 'Холодоснабжение', en: 'Chilled water' }, c: '#35b6d6', g: 'cool' },
  spr: { n: { de: 'Sprinkler', ru: 'Спринклеры', en: 'Sprinklers' }, c: '#b5121b', g: 'spr' }, hyd: { n: { de: 'Wandhydranten', ru: 'Пожарные краны', en: 'Wall hydrants' }, c: '#e2231a', g: 'spr' },
  kw: { n: { de: 'Trinkwasser kalt', ru: 'Холодная вода', en: 'Cold water' }, c: '#2f8f5b', g: 'water' }, ww: { n: { de: 'Trinkwasser warm', ru: 'Горячая вода', en: 'Hot water' }, c: '#e07a5f', g: 'water' }, aw: { n: { de: 'Abwasser', ru: 'Канализация', en: 'Waste water' }, c: '#7a5a3a', g: 'water' },
  el: { n: { de: 'Elektrotrassen', ru: 'Электротрассы', en: 'Cable trays' }, c: '#c9ccd0', g: 'el' }, bma: { n: { de: 'Brandmeldeanlage', ru: 'Пожарная сигнализация', en: 'Fire detection' }, c: '#f0f0ee', g: 'bma' },
};
const T0 = 12, TW = 36, C0 = 24;
export function demoTga(B) {
  const c = B.c, L = B.tga, st = B.st, nPod = 6, top = st.length - 1;
  // run of a duct or pipe through points in cells; z above the floor; d = diameter mm, or [w, h] mm
  const run = (y, s, pts, z, d, o = {}) => { for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i], len = Math.hypot(bx - ax, by - ay), k = Math.max(1, Math.round(len / 3)); for (let j = 0; j < k; j++) { const f = j / k, g = (j + 1) / k; L.push({ y, s, k: Array.isArray(d) ? 'duct' : 'pipe', p: [(ax + (bx - ax) * f) * c, (ay + (by - ay) * f) * c, st[s].z + z], q: [(ax + (bx - ax) * g) * c, (ay + (by - ay) * g) * c, st[s].z + z], d, ...o }); } } };
  const riser = (y, x, yy, s0, s1, d, o = {}) => { for (let s = s0; s <= s1; s++) L.push({ y, s, k: Array.isArray(d) ? 'duct' : 'pipe', p: [x * c, yy * c, st[s].z], q: [x * c, yy * c, st[s].z + st[s].h], d: typeof d === 'function' ? d(s) : d, up: 1, ...o }); };
  const box = (y, s, x, yy, z, w, d, h, n, col) => L.push({ y, s, k: 'box', p: [x * c, yy * c, st[s].z + z], w, d, h, n, col });
  const vent = (y, s, x, yy, z) => L.push({ y, s, k: 'vent', p: [x * c, yy * c, st[s].z + z] });
  const dW = (m3h, v = 5.5) => { const A = m3h / 3600 / v; const w = Math.max(200, Math.round(Math.sqrt(A * 1.7) * 20) * 50), h = Math.max(150, Math.round(A / (w / 1000) * 20) * 50); return [w, Math.min(600, h)]; };
  const dP = l_s => { const v = 1.2, d = Math.sqrt(4 * l_s / 1000 / Math.PI / v) * 1000; return [15, 20, 25, 32, 40, 50, 65, 80, 100, 125, 150, 200, 250, 300].find(q => q >= d) || 300; };
  // demand per storey
  const need = st.map(q => ({ air: 0, heat: 0, cool: 0, pers: 0, area: 0 }));
  for (const r of B.rooms) if (r.i && r.cells) { const u = USE[r.use], q = need[r.s]; q.air += r.area * u.air; if (r.s >= 2) { q.heat += r.area * .042; q.cool += r.area * (u.occ && u.air > 3 ? .07 : .02); } q.pers += u.occ ? r.area / u.occ : 0; q.area += r.area; }
  B.need = need; const sum = (a, b, k) => need.slice(a, b + 1).reduce((t, q) => t + q[k], 0);
  // ---- risers in the core (cells): each system has its own shaft
  const X = { zul: [C0 + 1.5, C0 + 9.5], abl: [C0 + 10.5, C0 + 9.5], hzg: [C0 + 7, C0 + 9.5], mra: [C0 + 1, C0 + 8], spr: [C0 + .7, C0 + 2.5], hyd: [C0 + 1.4, C0 + 2.5], klt: [C0 + 3.5, C0 + 2.5], el: [C0 + 11, C0 + 2.5], rdaA: [C0 + 4.5, C0 + 9.5], rdaB: [C0 + 8, C0 + 2.5] };
  riser('zul', ...X.zul, nPod, top, [1400, 700]); riser('abl', ...X.abl, nPod, top, [1400, 700]); riser('mra', ...X.mra, 0, top, [900, 900]); riser('rda', ...X.rdaA, 0, top, [700, 700]); riser('rda', ...X.rdaB, 0, top, [700, 700]);
  const heatD = s => dP(sum(Math.max(2, s), top, 'heat') / 4.19 / 15);
  riser('hvl', X.hzg[0] - .25, X.hzg[1], 1, top, heatD); riser('hrl', X.hzg[0] + .25, X.hzg[1], 1, top, heatD); riser('kw', X.hzg[0] + .8, X.hzg[1], 1, top, 80); riser('ww', X.hzg[0] + 1.1, X.hzg[1], 1, top, 65); riser('aw', X.hzg[0] + 1.5, X.hzg[1], 0, top, 150);
  riser('klt', X.klt[0], X.klt[1], 1, top, s => dP(sum(Math.max(2, s), top, 'cool') / 4.19 / 6)); riser('klt', X.klt[0] + .5, X.klt[1], 1, top, s => dP(sum(Math.max(2, s), top, 'cool') / 4.19 / 6));
  riser('spr', ...X.spr, 1, top, 150); riser('hyd', ...X.hyd, 0, top, 100); riser('el', ...X.el, 0, top, [600, 100]);
  // ---- storeys of the tower
  for (let s = nPod; s <= top; s++) {
    const q = st[s], H = q.H, k = q.kind, R = d => [[T0 + d, T0 + d], [T0 + TW - d, T0 + d], [T0 + TW - d, T0 + TW - d], [T0 + d, T0 + TW - d], [T0 + d, T0 + d]], dm = ['cell', 'mix'].includes(k) ? 6 : ['hotel', 'flat'].includes(k) ? 9 : 8, zD = H - .28, zS = H - .12;
    const v = dW(need[s].air / 2), main = 11;
    run('zul', s, [[X.zul[0], X.zul[1]], [C0 - .8, X.zul[1]], [T0 + dm, X.zul[1]]], zD, dW(need[s].air)); run('abl', s, [[X.abl[0], X.abl[1]], [C0 + 12.8, X.abl[1]], [T0 + TW - dm - .8, X.abl[1]]], zD - .02, dW(need[s].air));
    run('zul', s, R(dm), zD, v); run('abl', s, R(dm + .75), zD - .02, v);
    const reach = dm - (k === 'cell' || k === 'mix' ? 2.5 : 3), br = 4.5;
    for (let a = 2.2; a < TW - 1; a += br) for (let f = 0; f < 4; f++) { const at = (u, w) => f === 0 ? [T0 + u, T0 + w] : f === 1 ? [T0 + TW - w, T0 + u] : f === 2 ? [T0 + u, T0 + TW - w] : [T0 + w, T0 + u]; if (a < dm - 2 || a > TW - dm + 2) { if (f % 2) continue; }
      run('zul', s, [at(a, dm), at(a, dm - reach)], zD, [200, 200]); vent('zul', s, ...at(a, dm - reach), H - .1); if (f % 2 === 0 || a > dm) { run('abl', s, [at(a + 1.4, dm + .75), at(a + 1.4, dm - 1.4)], zD - .02, [200, 200]); vent('abl', s, ...at(a + 1.4, dm - 1.4), H - .1); } }
    // smoke extraction of the corridor
    run('mra', s, [[X.mra[0], X.mra[1]], [C0 - 1, X.mra[1]], [C0 - 1, C0 + 3], [C0 - 1, C0 + 12.6], [C0 + 4, C0 + 13]], zD + .02, [600, 300]); vent('mra', s, C0 - 1, C0 + 3, H - .1); vent('mra', s, C0 + 4, C0 + 13, H - .1);
    // heating: ring at the facade with floor convectors
    if (k !== 'top') { run('hvl', s, [[X.hzg[0] - .25, X.hzg[1]], [X.hzg[0] - .25 + 1.2, C0 + 12.5], [X.hzg[0] + .95, T0 + TW - .7]], .1, 40); run('hrl', s, [[X.hzg[0] + .25, X.hzg[1]], [X.hzg[0] + 1.45, C0 + 12.5], [X.hzg[0] + 1.45, T0 + TW - .95]], .1, 40); run('hvl', s, R(.7), .1, 32); run('hrl', s, R(.95), .1, 32); for (let a = 1.5; a < TW - 1; a += 3) for (const [x, y, w, d] of [[T0 + a, T0 + .4, 2.4, .3], [T0 + a, T0 + TW - .4, 2.4, .3], [T0 + .4, T0 + a, .3, 2.4], [T0 + TW - .4, T0 + a, .3, 2.4]]) box('hvl', s, x, y, 0, w, d, .14, null, '#d9d4c8'); run('klt', s, [[X.klt[0], X.klt[1]], [C0 + 3.5, C0 - .8], [C0 + 3.5, T0 + dm + 1.4]], H - .2, 65); run('klt', s, R(dm + 1.4), H - .2, 50); }
    // sprinklers: alarm valve, ring, branches, heads
    run('spr', s, [[X.spr[0], X.spr[1]], [C0 - .6, X.spr[1]], [T0 + dm + .35, X.spr[1]]], zS, 100); run('spr', s, R(dm + .35), zS, 80);
    sprinkle(B, s, T0, T0, T0 + TW, T0 + TW, zS, run, [C0, C0, C0 + 12, C0 + 12]);
    run('hyd', s, [[X.hyd[0], X.hyd[1]], [C0 - .4, X.hyd[1]]], 1.4, 50); box('hyd', s, C0 - .35, C0 + 2.5, 1, .25, .7, .8, { de: 'Wandhydrant', ru: 'Пожарный кран', en: 'Wall hydrant' }, '#e2231a'); box('hyd', s, C0 + 12.35, C0 + 9.5, 1, .25, .7, .8, { de: 'Wandhydrant', ru: 'Пожарный кран', en: 'Wall hydrant' }, '#e2231a');
    run('el', s, [[X.el[0], X.el[1]], [C0 + 13.1, X.el[1]], ...R(11.4).slice(1, 5).reverse()], H - .4, [300, 60]);
    if (['cell', 'mix', 'open', 'conf', 'sky'].includes(k)) for (const [y, o, d] of [['kw', 0, 32], ['ww', .3, 25], ['aw', .7, 100]]) run(y, s, [[X.hzg[0] + .8 + o, X.hzg[1]], [X.hzg[0] + .8 + o, C0 + 11.4]], y === 'aw' ? .15 : 2.6, d);
  }
  // ---- podium
  for (let s = 0; s < nPod; s++) {
    const q = st[s], H = q.H, zD = H - .5, zS = H - .14, ug = s < 2, ring = [[12.5, 12.5], [71.5, 12.5], [71.5, 47.5], [12.5, 47.5], [12.5, 12.5]], v = dW(need[s].air / 2);
    if (!ug) {
      run('zul', s, [[X.zul[0], X.zul[1]], [12.5, X.zul[1]]], zD, dW(need[s].air)); run('abl', s, [[X.abl[0], X.abl[1]], [47, X.abl[1]], [47, 13.6]], zD - .05, dW(need[s].air)); riser('zul', ...X.zul, s, s, [1600, 900]); riser('abl', ...X.abl, s, s, [1600, 900]);
      run('zul', s, ring, zD, v); run('abl', s, ring.map(([x, y]) => [x + (x < 40 ? 1.2 : -1.2), y + (y < 30 ? 1.2 : -1.2)]), zD - .05, v);
      for (const r of B.rooms) if (r.s === s && r.cells && ['shop', 'market', 'food', 'cinema', 'fitness', 'kitchen'].includes(r.use)) { const x = (r.x0 + r.x1) / 2, y = (r.y0 + r.y1) / 2, a = dW(r.area * USE[r.use].air, 4);
          // shortest way to the ring
          const o = [[12.5, y], [71.5, y], [x, 12.5], [x, 47.5]].filter(([X_, Y_]) => X_ >= 12.5 && X_ <= 71.5 && Y_ >= 12.5 && Y_ <= 47.5 || X_ === x).sort((p, q) => Math.hypot(p[0] - x, p[1] - y) - Math.hypot(q[0] - x, q[1] - y))[0];
          run('zul', s, [o, [x, y]], zD, a); vent('zul', s, x, y, H - .1); const dx = o[1] === y ? 0 : .9, dy = o[1] === y ? .9 : 0; run('abl', s, [[o[0] + dx, o[1] + dy], [x + dx, y + dy]], zD - .05, a); vent('abl', s, x + dx, y + dy, H - .1); if (r.x1 - r.x0 > 8 && r.y1 - r.y0 > 6) { run('zul', s, [[r.x0 + 1.5, y], [r.x1 - 1.5, y]], zD, [300, 250]); vent('zul', s, r.x0 + 1.5, y, H - .1); vent('zul', s, r.x1 - 1.5, y, H - .1); } if (r.use === 'kitchen') vent('abl', s, x, y, 2.4); }
      run('mra', s, [[X.mra[0], X.mra[1]], [13.8, X.mra[1]], [13.8, 14], [48, 14], [48, 46], [14, 46]], H - .75, [900, 500]); for (const [x, y] of [[13.8, 20], [24, 14], [36, 14], [48, 22], [48, 38], [30, 46]]) vent('mra', s, x, y, H - 1.05);
      run('hvl', s, [[X.hzg[0] - .25, X.hzg[1]], [X.hzg[0] - .25, 47.9]], H - .3, 80); run('hrl', s, [[X.hzg[0] + .25, X.hzg[1]], [X.hzg[0] + .25, 48.2]], H - .3, 80); run('hvl', s, [[.7, .7], [83.3, .7], [83.3, 59.3], [.7, 59.3], [.7, .7]], .1, 50); run('hrl', s, [[.95, .95], [83.05, .95], [83.05, 59.05], [.95, 59.05], [.95, .95]], .1, 50); run('hvl', s, [[X.hzg[0] - .25, 47.9], [X.hzg[0] - .25, 59.3]], H - .3, 65); run('hrl', s, [[X.hzg[0] + .25, 48.2], [X.hzg[0] + .25, 59.05]], H - .3, 65);
      run('klt', s, ring.map(([x, y]) => [x + (x < 40 ? 2 : -2), y + (y < 30 ? 2 : -2)]), H - .3, 80); run('klt', s, [[X.klt[0], X.klt[1]], [C0 + 3.5, 14.5]], H - .3, 100);
    } else {
      run('abl', s, [[8, 30], [72, 30]], H - .45, [900, 400]); run('abl', s, [[20, 8], [20, 44]], H - .45, [600, 350]); run('abl', s, [[62, 8], [62, 32]], H - .45, [600, 350]); for (let x = 12; x < 74; x += 10) vent('abl', s, x, 30, H - .7); run('zul', s, [[8, 16], [74, 16]], H - .45, [900, 400]); for (let x = 12; x < 74; x += 10) vent('zul', s, x, 16, H - .7);
    }
    run('spr', s, [[X.spr[0], X.spr[1]], [22.6, X.spr[1]], [13.2, X.spr[1]]], zS, 150); run('spr', s, [[13.2, 13.2], [70.8, 13.2], [70.8, 46.8], [13.2, 46.8], [13.2, 13.2]], zS, 125);
    sprinkle(B, s, 0, 0, 84, 60, zS, run, [C0, C0, C0 + 12, C0 + 12]);
    run('el', s, ring.map(([x, y]) => [x + (x < 40 ? -1.4 : 1.4), y + (y < 30 ? -1.4 : 1.4)]), H - .45, [400, 60]); run('hyd', s, [[X.hyd[0], X.hyd[1]], [10.6, X.hyd[1]], [10.6, 13.5]], H - .3, 80); for (const [x, y] of [[10.4, 14], [73.6, 14], [10.4, 46], [73.6, 46], [53, 10.4], [53, 49.6]]) box('hyd', s, x, y, 1, .7, .3, .8, { de: 'Wandhydrant', ru: 'Пожарный кран', en: 'Wall hydrant' }, '#e2231a');
  }
  plants(B, box, run);
  detectors(B);
  B.tgaInfo = info(B, need, nPod);
  return B;
}
/** one head per 10.8 m² (3.6 × 3.0 m), with branch pipes along x */
function sprinkle(B, s, x0, y0, x1, y1, z, run, hole) {
  const c = B.c, dx = 3, dy = 2.5, H = B.st[s].H;
  for (let y = y0 + dy / 2; y < y1; y += dy) { let a = null;
    const flush = b => { if (a !== null && b - a > 1) run('spr', s, [[a, y], [b, y]], z, 40); a = null; };
    for (let x = x0 + dx / 2; x < x1 + dx; x += dx) {
      const ok = x < x1 && !(x > hole[0] && x < hole[2] && y > hole[1] && y < hole[3]), i = ok ? s * B.A + Math.floor(y + B.M) * B.nx + Math.floor(x + B.M) : 0, r = ok ? B.rooms[B.room[i]] : null;
      if (!ok || !r.i || ['void', 'stair', 'lift', 'shaft'].includes(r.use)) { flush(x - dx); continue; }
      if (a === null) a = x; B.heads.push({ s, x: x * c, y: y * c, z: B.st[s].z + H - .16, i });
    } }
  for (const r of B.rooms) if (r.s === s && r.x0 >= hole[0] && r.x1 <= hole[2] && r.y0 >= hole[1] && r.y1 <= hole[3] && ['wc', 'service', 'tech', 'flur'].includes(r.use)) for (let k = 0, m = Math.max(1, Math.round(r.area / 12)); k < m; k++) { const x = r.x0 + (r.x1 - r.x0) * (k + .5) / m, y = (r.y0 + r.y1) / 2; B.heads.push({ s, x: x * c, y: y * c, z: B.st[s].z + H - .16, i: s * B.A + Math.floor(y + B.M) * B.nx + Math.floor(x + B.M) }); }
}
/** smoke detectors: one per room and one per 60 m² */
function detectors(B) {
  const c = B.c; for (const r of B.rooms) { if (!r.i || !r.cells || ['void', 'lift'].includes(r.use)) continue; const w = r.x1 - r.x0, d = r.y1 - r.y0, nx = Math.max(1, Math.round(w * c / 7.5)), ny = Math.max(1, Math.round(d * c / 7.5));
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = r.x0 + w * (i + .5) / nx, y = r.y0 + d * (j + .5) / ny, k = r.s * B.A + Math.floor(y + B.M) * B.nx + Math.floor(x + B.M); if (B.room[k] === r.i) B.dets.push({ s: r.s, x: x * c, y: y * c, z: B.st[r.s].z + B.st[r.s].H - .03, i: k }); } }
}
function plants(B, box, run) {
  const nm = (de, ru, en) => ({ de, ru, en }), g = '#a9b2b7';
  // basement: heating, cooling, sprinkler tank, power
  for (const [x, i] of [[56.5, 1], [60, 2], [63.5, 3]]) box('hvl', 1, x, 43.5, .1, 2.2, 3, 2.2, nm(`Wärmepumpe/Kessel ${i}, 900 kW`, `Котёл/тепловой насос ${i}, 900 кВт`, `Boiler/heat pump ${i}, 900 kW`), '#b8472f');
  for (const x of [56, 58.5]) box('hvl', 1, x, 37, .1, 1.8, 1.8, 3, nm('Pufferspeicher 5000 l', 'Буферная ёмкость 5000 л', 'Buffer tank 5000 l'), '#c98a6b'); for (let k = 0; k < 4; k++) box('hvl', 1, 61 + k, 36, .1, .5, .8, 1.1, nm('Umwälzpumpe', 'Циркуляционный насос', 'Circulation pump'), '#3f6fb0');
  for (const [x, i] of [[68.5, 1], [71.5, 2]]) box('klt', 1, x, 41, .1, 2.2, 5, 2.4, nm(`Kältemaschine ${i}, 1200 kW`, `Холодильная машина ${i}, 1200 кВт`, `Chiller ${i}, 1200 kW`), '#5f9fb5');
  box('spr', 1, 58, 56, .1, 7, 7, 3.2, nm('Sprinkler-Vorratsbehälter 220 m³', 'Резервуар спринклеров 220 м³', 'Sprinkler tank 220 m³'), '#9d3a35'); box('spr', 1, 56, 50.7, .1, 1.6, 1, 1.4, nm('Sprinklerpumpe Diesel', 'Насос спринклеров, дизель', 'Sprinkler pump, diesel'), '#c2261c'); box('spr', 1, 59.5, 50.7, .1, 1.6, 1, 1.4, nm('Sprinklerpumpe elektrisch', 'Насос спринклеров, электро', 'Sprinkler pump, electric'), '#c2261c');
  for (const x of [64, 67, 70]) box('el', 1, x, 57, .1, 2, 2.4, 2.3, nm('Transformator 1000 kVA', 'Трансформатор 1000 кВА', 'Transformer 1000 kVA'), g); box('el', 1, 68, 51, .1, 9, .8, 2.1, nm('Niederspannungs-Hauptverteilung', 'Главный распределительный щит', 'Main low-voltage switchboard'), '#d0d3d5'); box('el', 1, 42, 56, .1, 5.5, 2.2, 2.4, nm('Notstromaggregat 1250 kVA', 'Дизель-генератор 1250 кВА', 'Emergency generator 1250 kVA'), '#7f8c58');
  const s = 1, z = B.st[1].H - .35;
  run('hvl', s, [[60, 42], [60, 35], [44, 35], [31, 35], [30.75, 33.5]], z, 200); run('hrl', s, [[61, 42], [61, 34.6], [44, 34.6], [31.5, 34.6], [31.25, 33.5]], z, 200); run('klt', s, [[70, 40], [70, 33], [46, 33], [46, 21], [28, 21], [27.5, 26.5]], z - .3, 250); run('spr', s, [[58, 52], [58, 48], [40, 48], [23, 48], [23, 26.5], [24.7, 26.5]], z, 200); run('el', s, [[68, 51], [68, 48], [40, 47.4], [40, 26.5], [35, 26.5]], z - .15, [600, 100]);
  // air handling in the technical storeys
  const ahu = (s, x, y, n) => { box('zul', s, x, y, .2, 7.2, 2.6, 2.6, n, '#9db7c6'); box('abl', s, x, y + 2.6, .2, 7.2, 2.2, 2.4, null, '#cdbd8c'); };
  const t = 6, u = B.st.length - 1;
  for (let k = 0; k < 4; k++) { ahu(t, T0 + 4.6 + k * 9, T0 + 2.4, nm(`Lüftungsgerät Einkauf ${k + 1}, 45 000 m³/h`, `Приточно-вытяжная установка ТЦ ${k + 1}, 45 000 м³/ч`, `AHU mall ${k + 1}, 45,000 m³/h`)); ahu(t, T0 + 4.6 + k * 9, T0 + 28.4, nm(`Lüftungsgerät Büro ${k + 1}, 30 000 m³/h`, `Приточно-вытяжная установка офисов ${k + 1}, 30 000 м³/ч`, `AHU offices ${k + 1}, 30,000 m³/h`)); ahu(u, T0 + 4.6 + k * 9, T0 + 2.4, nm(`Lüftungsgerät Hotel ${k + 1}, 18 000 m³/h`, `Приточно-вытяжная установка гостиницы ${k + 1}, 18 000 м³/ч`, `AHU hotel ${k + 1}, 18,000 m³/h`)); box('klt', u, T0 + 5 + k * 8.5, T0 + 31, .2, 5, 5, 3.2, nm('Rückkühler', 'Градирня', 'Cooling tower'), '#8fb0ba'); }
  for (const [x, y] of [[T0 + 3, T0 + 13], [T0 + 6, T0 + 13]]) box('hvl', t, x, y, .1, 1.4, .8, 1.8, nm('Wärmetauscher Druckstufe 2', 'Теплообменник 2-й зоны', 'Heat exchanger zone 2'), '#c9563c'); box('spr', t, T0 + 31, T0 + 18, .1, 6, 8, 2.6, nm('Zwischenbehälter Sprinkler 50 m³', 'Промежуточный бак спринклеров 50 м³', 'Sprinkler break tank 50 m³'), '#9d3a35');
  for (const y of [T0 + 13, T0 + 17]) box('mra', u, T0 + 31, y, .2, 3, 2.4, 2.4, nm('Entrauchungsventilator 60 000 m³/h', 'Вентилятор дымоудаления 60 000 м³/ч', 'Smoke extract fan 60,000 m³/h'), '#7d4fa3'); for (const y of [T0 + 21, T0 + 24]) box('rda', u, T0 + 31, y, .2, 2.4, 2, 2, nm('Ventilator Druckbelüftung', 'Вентилятор подпора', 'Pressurisation fan'), '#4fa99c');
}
function info(B, need, nPod) {
  const S = (k, a = 0, b = need.length) => need.slice(a, b).reduce((t, q) => t + q[k], 0), heat = S('heat'), cool = S('cool'), air = S('air');
  return { heat, cool, air, persons: S('pers'), area: S('area'), heads: B.heads.length, dets: B.dets.length, tank: 220, pump: 7500, dens: 5, areaOp: 216, sprH: 3.0, vl: 55, rl: 40, flow: heat / 4.19 / 15 * 3.6, pipe: B.tga.filter(t => t.k === 'pipe').reduce((t, q) => t + Math.hypot(q.p[0] - q.q[0], q.p[1] - q.q[1], q.p[2] - q.q[2]), 0), duct: B.tga.filter(t => t.k === 'duct').reduce((t, q) => t + Math.hypot(q.p[0] - q.q[0], q.p[1] - q.q[1], q.p[2] - q.q[2]), 0) };
}
