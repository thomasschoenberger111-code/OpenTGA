// Geometry of the services in 3D:  node --test web/test/geometry.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/calc.js'), Bm = require('../src/building.js');
const Site = require('../src/site.js'), Pl = require('../src/planning.js');
Object.assign(global, C, Bm, Site, Pl);
const S = require('../src/systems.js');
const NAMES = { eg: 'EG', og: 'OG', living: 'Wohnen', kitchen: 'Küche', office: 'Arbeiten', hall: 'Flur', wc: 'WC', tech: 'HWR', sleep: 'Schlafen', kid1: 'Kind 1', kid2: 'Kind 2', bath: 'Bad' };
const NETN = { hk: 'HK', src: 'WE', hallEG: 'Flur EG', hallOG: 'Flur OG', wc: 'WC', kitchen: 'Küche', living: 'Wohnen', office: 'Arbeiten', sleep: 'Schlafen', kid1: 'Kind 1', kid2: 'Kind 2', bath: 'Bad' };
const B = Bm.demoBuilding(NAMES), net = Bm.demoNetwork(NETN);
const P = { nodes: net.nodes, segs: net.segs, supply_temp_c: 55, return_temp_c: 45, criteria: C.DEFAULT_CRITERIA(), building: B };
const G = Bm.buildingGeometry(B), WL = Bm.wallLayout(B, G), HL = Bm.roomHeatLoads(B, G, Bm.airflowNetwork(B, G));
for (const n of Object.values(P.nodes)) if (n.kind === 'terminal') { const r = Bm.roomAt(B, n.x, n.y, n.z); if (r) n.demand_w = Math.ceil(HL.rooms[r.id].total * 1.1 / 10) * 10; }
const SY = S.buildSystems(P, B, G, WL, C.solveNetwork(P));
const len = s => Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1], s.b[2] - s.a[2]);

test('the spigots of the ventilation unit sit where the 3D view draws its collars', () => {
  const u = SY.equip.find(e => e.kind === 'unit'), stubs = SY.segs.filter(s => s.tree && s.tree.startsWith('unit_'));
  assert.ok(u && stubs.length === 4);
  assert.deepEqual(stubs.map(s => Math.round(s.a[0] - u.x)).sort((a, b) => a - b), S.UNIT_SPIGOT_X);
  for (const s of stubs) assert.ok(Math.abs(s.a[0] - s.b[0]) < 1 && Math.abs(s.a[1] - s.b[1]) < 1, 'stubs are vertical');
});

test('hangers sit on the line they carry, never on the short chord pieces of a bend', () => {
  const hs = SY.sups.filter(s => s.kind === 'hanger');
  assert.ok(hs.length > 5);
  for (const h of hs) {
    const seg = SY.segs.find(s => s.sys === h.sys && len(s) >= 350 && (() => { const d = [s.b[0] - s.a[0], s.b[1] - s.a[1], s.b[2] - s.a[2]], L = len(s), t = ((h.at[0] - s.a[0]) * d[0] + (h.at[1] - s.a[1]) * d[1] + (h.at[2] - s.a[2]) * d[2]) / (L * L); if (t < -1e-6 || t > 1 + 1e-6) return false; return Math.hypot(h.at[0] - (s.a[0] + d[0] * t), h.at[1] - (s.a[1] + d[1] * t), h.at[2] - (s.a[2] + d[2] * t)) < 1; })());
    assert.ok(seg, `hanger at ${h.at.map(Math.round)} has no carrying line`);
  }
});

test('duct bends are closed polylines: neighbouring pieces share their end point exactly', () => {
  const ducts = SY.segs.filter(s => s.sys === 'zul' || s.sys === 'abl'), key = q => q.map(v => Math.round(v * 10)).join(',');
  const cnt = new Map(); for (const s of ducts) for (const q of [s.a, s.b]) cnt.set(key(q), (cnt.get(key(q)) || 0) + 1);
  const short = ducts.filter(s => len(s) < 350 && len(s) > 20);
  assert.ok(short.length > 0, 'the sample house has bends');
  for (const s of short) assert.ok(cnt.get(key(s.a)) >= 2 || cnt.get(key(s.b)) >= 2, 'a bend piece hangs in the air');
});
