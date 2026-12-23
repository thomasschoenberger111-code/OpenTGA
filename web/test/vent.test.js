'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const C = require('../src/calc.js'), Bm = require('../src/building.js'), Si = require('../src/site.js'), Pl = require('../src/planning.js'), V = require('../src/vent.js');
Object.assign(global, C, Bm, Si, Pl, V);
const S = require('../src/systems.js');
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m || ''}: ${a} vs ${b} ±${tol}`);
const build = B => { const P = { nodes: {}, segs: {}, supply_temp_c: 55, return_temp_c: 45, criteria: C.DEFAULT_CRITERIA(), building: B }, G = Bm.buildingGeometry(B), WL = Bm.wallLayout(B, G); return S.buildSystems(P, B, G, WL, C.solveNetwork(P)); };
const demo = () => { const B = Bm.demoBuilding(new Proxy({}, { get: (_, k) => k })); V.ventApply(B); return B; };

test('duct friction: within 13 % above the values of a published duct calculation (smoother duct there)', () => {
  for (const [q, a, b, v, R] of [[8800, 700, 700, 5.0, 0.32], [8800, 500, 1000, 4.9, 0.33], [4400, 500, 500, 4.9, 0.47]]) { const f = V.ventR(q, a, b); near(f.v, v, 0.05, 'v'); assert.ok(f.R >= R && f.R <= R * 1.13, `${f.R} ${R}`); }
});
test('friction by hand: DN 200, 400 m³/h', () => { // v = 3.537 m/s, Re = 46 843, lam = 0.0238 (Swamee-Jain by hand)
  const f = V.ventR(400, 200); near(f.v, 3.537, 0.001, 'v'); near(f.R, 0.0238 / 0.2 * 0.6 * 3.537 ** 2, 0.03, 'R');
});
test('DIN 1946-6: 100 m² gives 106 m³/h, supply equals extract', () => {
  const B = Bm.DEFAULT_BUILDING(); B.equip = { persons: 3 }; B.vent = { system: 'mech', hr: 0.8, n_inf: 0.1 }; const f = B.floors[0].id;
  B.rooms = [{ id: 'a', floor: f, x0: 0, y0: 0, x1: 9000, y1: 10000, role: 'supply', use: 'living' }, { id: 'b', floor: f, x0: 9000, y0: 0, x1: 10000, y1: 10000, role: 'extract', use: 'bath' }];
  const D = V.ventDesign(B); near(D.steps.qA, -0.002 * 1e4 + 115 + 11, 1e-9); assert.equal(D.q, 106); assert.equal(D.rooms.a.sup, 106); assert.equal(D.rooms.b.ext, 106);
});
test('DIN EN 16798-1 category II: office 20 m², 2 persons', () => {
  const B = Bm.DEFAULT_BUILDING(); B.vent = { system: 'mech', hr: 0.8, n_inf: 0.1, kind: 'use' }; const f = B.floors[0].id;
  B.rooms = [{ id: 'a', floor: f, x0: 0, y0: 0, x1: 4000, y1: 5000, role: 'supply', use: 'office' }, { id: 'h', floor: f, x0: 0, y0: 5000, x1: 4000, y1: 7000, role: 'hall', use: 'hall' }];
  const D = V.ventDesign(B); assert.equal(D.rooms.a.sup, 105); assert.equal(D.rooms.h.ext, 105); // 2·25.2 + 20·2.52 = 100.8 -> 105
});
test('network: flow and pressure add up, every path is balanced to the critical one', () => {
  const v = build(demo()).vent.calc;
  for (const k of ['zul', 'abl']) {
    const N = v.S[k]; near(N.paths.reduce((s, p) => s + p.q, 0), N.qTot, 1e-6, 'flow'); assert.ok(N.paths.some(p => p.crit));
    for (const p of N.paths) { near(p.dp + p.thr, N.dp, 1e-9, 'balance'); near(p.secs.reduce((s, i) => s + N.sections[i].dp, 0) + p.T, p.dp, 1e-6, 'sections'); assert.ok(p.thr >= 0); }
    for (const s of N.sections) assert.ok(s.v <= V.ventVmax(s.q, true) + 1e-9, `v ${s.v}`);
  }
});
test('demo house: designed by calculation, no clash, unit and noise within the limits', () => {
  const B = demo(), o = build(B); assert.equal(o.vent.q, o.vent.design.q); assert.equal(o.clashes.length, 0); assert.equal(o.failed.length, 0);
  assert.ok(o.vent.calc.okPressure && o.vent.calc.okNoise); assert.equal(o.issues.filter(i => i.k.startsWith('iss_v')).length, 0);
});
test('office floor with 2000 m³/h: large ducts without a clash', () => {
  const B = Bm.DEFAULT_BUILDING(); Object.assign(B, { floors: [{ id: 'F', name: 'F', elev: 0, height: 3700 }], rooms: [], windows: [], doors: [], fixtures: [], stairs: [], equip: { persons: 0, gen: 'hp' }, vent: { system: 'mech', hr: 0.8, n_inf: 0.1, kind: 'use' } });
  const R = (id, x0, y0, x1, y1, role, use) => { B.rooms.push({ id, name: id, floor: 'F', x0, y0, x1, y1, ti: 20, role, sup: 0, ext: 0, use }); if (role !== 'hall') B.doors.push({ id: 'D' + id, room: id, side: y0 > 6000 ? 'S' : 'N', pos: 600, w: 1010, h: 2135, kind: 'door' }); };
  R('C', 0, 6135, 30000, 8535, 'hall', 'hall'); for (let i = 0; i < 5; i++) R('S' + i, i * 6000 + (i ? 135 : 0), 0, (i + 1) * 6000, 6000, 'supply', i === 4 ? 'meeting' : 'office');
  R('N0', 0, 8670, 6000, 14000, 'supply', 'office'); R('N1', 6135, 8670, 12000, 14000, 'supply', 'office'); R('W1', 12135, 8670, 15000, 14000, 'extract', 'wc'); R('W2', 15135, 8670, 18000, 14000, 'extract', 'wc'); R('N4', 18135, 8670, 23000, 14000, 'supply', 'class'); R('T', 23135, 8670, 30000, 14000, 'none', 'tech');
  V.ventApply(B); const o = build(B); assert.ok(o.vent.q > 1900); assert.equal(o.clashes.length, 0); assert.equal(o.failed.length, 0); assert.ok(o.vent.calc.okPressure && o.vent.calc.okNoise);
});
