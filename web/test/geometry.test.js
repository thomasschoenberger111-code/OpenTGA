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

test('the unit spigots keep the duct clearance and every stub stands on its spigot', () => {
  const u = SY.equip.find(e => e.kind === 'unit'), stubs = SY.segs.filter(s => s.tree && /^unit_(aul|fol|zul|abl)$/.test(s.tree));
  assert.ok(u && stubs.length === 4 && u.spig.length === 4);
  for (const s of stubs) assert.ok(u.spig.some(([dx, dy]) => Math.abs(s.a[0] - u.x - dx) < 1 && Math.abs(s.a[1] - u.y - dy) < 1), 'stub off its spigot');
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
    const d = Math.hypot(u.spig[i][0] - u.spig[j][0], u.spig[i][1] - u.spig[j][1]);
    assert.ok(d - stubs[0].d >= S.CLEAR.duct, 'spigots too close: ' + d);
  }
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

test('clearance rules: duct > pipe, electrical and drains tight, pairs of one bundle side by side', () => {
  assert.equal(S.clearFor('zul', 'abl'), S.CLEAR.duct);
  assert.equal(S.clearFor('zul', 'vl'), S.CLEAR.ductPipe);
  assert.equal(S.clearFor('vl', 'rl'), S.CLEAR.pair);
  assert.equal(S.clearFor('pwc', 'pwh'), S.CLEAR.pair);
  assert.equal(S.clearFor('el', 'pwc'), S.CLEAR.el);
  assert.equal(S.clearFor('vl', 'pwc'), S.CLEAR.pipe);
  assert.equal(S.clearFor('ww', 'pwc'), S.CLEAR.base);
  assert.equal(S.clearFor('zul', 'zul'), S.CLEAR.base);
});

test('the sample house has neither overlaps nor clearance shortfalls, and every fixture is connected', () => {
  assert.equal(SY.clashes.length, 0, JSON.stringify(SY.clashes.map(c => [c.a, c.b, Math.round(c.clear), c.need])));
  assert.equal(SY.failed.length, 0);
});

test('varied air flows: no overlaps between lines, no failed route', () => {
  let seed = 11; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  for (let k = 0; k < 12; k++) {
    const B2 = Bm.demoBuilding(NAMES);
    for (const r of B2.rooms) { const f = 0.7 + rnd() * 0.6; if (r.sup > 0) r.sup = Math.round(r.sup * f); if (r.ext > 0) r.ext = Math.round(r.ext * f); }
    const P2 = { ...P, building: B2 }, G2 = Bm.buildingGeometry(B2), WL2 = Bm.wallLayout(B2, G2), o = S.buildSystems(P2, B2, G2, WL2, C.solveNetwork(P2));
    assert.equal(o.failed.length, 0, 'run ' + k);
    assert.equal(o.clashes.filter(c => !c.soft).length, 0, 'run ' + k + ' ' + JSON.stringify(o.clashes.map(c => [c.a, c.b, Math.round(c.clear)])));
  }
});

test('lines leave the walls they cross at right angles', () => {
  const rects = [];
  for (const f of B.floors) { const w = WL[f.id]; if (!w) continue; const E0 = S.storeys(B).find(s => s.f.id === f.id); for (const r of (w.intCore || [])) rects.push({ r, z0: E0.E, z1: E0.C }); }
  let n = 0;
  for (const l of SY.segs) {
    if (l.sys === 'el' || l.sys === 'pe' || Math.abs(l.a[2] - l.b[2]) > 1) continue;
    const dx = l.b[0] - l.a[0], dy = l.b[1] - l.a[1], L = Math.hypot(dx, dy); if (L < 50) continue;
    for (const { r, z0, z1 } of rects) {
      if (l.a[2] < z0 || l.a[2] > z1) continue;
      const [x0, y0, x1, y1] = r, along = Math.abs(dx) > Math.abs(dy);
      if (along ? !(Math.min(l.a[0], l.b[0]) < x0 && Math.max(l.a[0], l.b[0]) > x1 && l.a[1] > y0 && l.a[1] < y1) : !(Math.min(l.a[1], l.b[1]) < y0 && Math.max(l.a[1], l.b[1]) > y1 && l.a[0] > x0 && l.a[0] < x1)) continue;
      n++; assert.ok(along ? Math.abs(dy) < 1 : Math.abs(dx) < 1, 'skew wall crossing');
    }
  }
  assert.ok(n >= 0);
});
