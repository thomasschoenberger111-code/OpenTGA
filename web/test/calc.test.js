// Unit tests for the web app's calculation core:  node --test web/test/calc.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/calc.js');

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} != ${b} ± ${tol}`);

test('water properties match reference values', () => {
  near(C.waterAt(20).rho, 998.21, 0.1, 'rho 20');
  near(C.waterAt(60).rho, 983.2, 0.2, 'rho 60');
  near(C.waterAt(20).mu, 1.002e-3, 1e-5, 'mu 20');
});

test('friction factor: laminar and Moody reference', () => {
  near(C.frictionFactor(1000, 0.02, 1e-5), 0.064, 1e-12, 'laminar');
  near(C.frictionFactor(1e5, 0.1, 0.0001), 0.0222, 0.0003, 'Re 1e5, eps/d 1e-3');
});

test('catalog sizes are sorted by inner diameter', () => {
  for (const m of Object.keys(C.CATALOG)) {
    const s = C.catalogSizes(m);
    for (let i = 1; i < s.length; i++) assert.ok(s[i].d_inner > s[i - 1].d_inner, m);
  }
});

function net(nodes, segs) {
  const P = { supply_temp_c: 70, return_temp_c: 55, criteria: C.DEFAULT_CRITERIA(), nodes: {}, segs: {} };
  for (const [id, x, y, kind, q] of nodes) P.nodes[id] = { id, x, y, z: 0, kind: kind || 'junction', name: id, demand_w: q || 0, dp_fixed_pa: q ? 3000 : 0, source_dp_pa: 0 };
  segs.forEach(([a, b], i) => { P.segs['S' + i] = { id: 'S' + i, a, b, material: 'copper', size: null, zeta_extra: 0 }; });
  return P;
}
const tee = () => net([['K', 0, 0, 'source'], ['J', 3000, 0], ['A', 6000, 0, 'terminal', 1500], ['B', 3000, 2000, 'terminal', 800]],
  [['K', 'J'], ['J', 'A'], ['J', 'B']]);

test('flow conservation and balancing', () => {
  const P = tee(), R = C.solveNetwork(P);
  assert.equal(R.ok, true);
  const w = C.waterAt(62.5);
  near(R.flowKgS, 2300 / (w.cp * 15), 1e-12, 'total flow');
  near(R.segs.S0.m, R.segs.S1.m + R.segs.S2.m, 1e-12, 'tee');
  assert.equal(R.terms[R.index].excess, 0);
  for (const t of Object.values(R.terms)) assert.ok(t.excess >= 0);
  near(R.segs.S1.zeta, 0.4, 1e-12, 'tee straight');
  near(R.segs.S2.zeta, 1.3, 1e-12, 'tee branch');
});

test('sizing respects the criteria', () => {
  const R = C.solveNetwork(tee());
  for (const r of Object.values(R.segs)) { assert.ok(r.v <= 0.7); assert.ok(r.r <= 150); assert.ok(r.d_inner >= 12); }
});

test('modelling problems are reported, not thrown', () => {
  const noSrc = tee(); noSrc.nodes.K.kind = 'junction';
  assert.deepEqual(C.solveNetwork(noSrc).issues.map(i => i.k), ['iss_nosource']);
  const loop = tee(); loop.segs.X = { id: 'X', a: 'A', b: 'B', material: 'copper', size: null, zeta_extra: 0 };
  assert.equal(C.solveNetwork(loop).issues[0].k, 'iss_loop');
  const orphan = tee(); orphan.nodes.O = { id: 'O', x: 9e3, y: 9e3, z: 0, kind: 'junction', demand_w: 0 };
  const R = C.solveNetwork(orphan);
  assert.equal(R.ok, true);
  assert.ok(R.issues.some(i => i.k === 'iss_unreach'));
});

test('fittings are counted from topology', () => {
  const P = net([['K', 0, 0, 'source'], ['E', 0, 3000], ['T', 4000, 3000, 'terminal', 900]], [['K', 'E'], ['E', 'T']]);
  const f = C.countFittings(P, () => '15x1');
  assert.deepEqual(f, { elbow_90: 1, elbow_45: 0, tee: 0, cross: 0, reducer: 0 });
});

test('simplified heat load: hand calculation', () => {
  const r = C.heatLoadSimple({ area: 20, height: 2.5, ti: 20, te: -12, n: 0.5, dU: 0.05,
    comps: [{ a: 10, u: 0.3, f: 1 }, { a: 2, u: 1.3, f: 1 }] });
  near(r.phiT, 198.4, 1e-9, 'transmission');
  near(r.phiV, 272, 1e-9, 'ventilation');
});

test('insulation thickness per GEG Anlage 8, lines 1-4', () => {
  assert.equal(C.insulationGEG(13), 20);
  assert.equal(C.insulationGEG(22), 20);
  assert.equal(C.insulationGEG(26), 30);
  assert.equal(C.insulationGEG(50), 50);
  assert.equal(C.insulationGEG(150), 100);
});

test('segment distance: parallel, crossing, skew', () => {
  near(C.segSegClosest([0, 0, 0], [1000, 0, 0], [0, 100, 0], [1000, 100, 0]).d, 100, 1e-9, 'parallel');
  near(C.segSegClosest([0, 0, 0], [1000, 0, 0], [500, -500, 80], [500, 500, 80]).d, 80, 1e-9, 'crossing above');
  near(C.segSegClosest([0, 0, 0], [100, 0, 0], [300, 0, 0], [400, 0, 0]).d, 200, 1e-9, 'collinear gap');
});

test('clearance check finds pipes that are too close', () => {
  const P = net([['K', 0, 0, 'source'], ['J', 0, 3000], ['A', 5000, 3000, 'terminal', 1000], ['B', 5000, 3060, 'terminal', 800], ['J2', 200, 3060]],
    [['K', 'J'], ['J', 'A'], ['J', 'J2'], ['J2', 'B']]);
  P.criteria.clear_mm = 20;
  const R = C.solveNetwork(P);
  const hits = C.clearanceCheck(P, R);
  // 15x1 pipes with 20 mm insulation: outer radius 27.5 mm each, axes 60 mm apart -> clearance 5 mm
  assert.ok(hits.some(h => [h.a, h.b].sort().join() === ['S1', 'S3'].join() && Math.abs(h.clear - 5) < 1e-6), JSON.stringify(hits));
  P.criteria.insulation = 'none';
  assert.ok(!C.clearanceCheck(P, R).some(h => [h.a, h.b].sort().join() === 'S1,S3'));
});

// ---------------- building model and simulation ----------------
const Bm = require('../src/building.js');
const NAMES = { eg: 'EG', og: 'OG', living: 'Wohnen', kitchen: 'Küche', office: 'Arbeiten', hall: 'Flur', wc: 'WC', tech: 'Technik', sleep: 'Schlafen', kid1: 'Kind 1', kid2: 'Kind 2', bath: 'Bad' };

test('U-value from layers (DIN EN ISO 6946), hand calculation', () => {
  const u = Bm.consU('ext_wall', { layers: [['plaster_gypsum', 15], ['sand_lime', 175], ['eps', 160], ['plaster_lime', 10]] });
  const R = 0.13 + 0.015 / 0.51 + 0.175 / 0.99 + 0.16 / 0.035 + 0.01 / 1.0 + 0.04;
  near(u.R, R, 1e-12, 'R_T'); near(u.U, 1 / R, 1e-12, 'U');
});

test('room geometry: exterior walls, neighbours, ground and roof', () => {
  const B = Bm.demoBuilding(NAMES), G = Bm.buildingGeometry(B);
  const living = G.R1, bath = G.R11;
  near(living.ext.S, 6.8, 1e-9, 'living south'); near(living.ext.W, 3.9, 1e-9, 'living west');
  near(living.ext.N, 0, 1e-9, 'living north is interior (junction gap ignored)');
  near(living.ground, living.A, 1e-9, 'ground floor on soil'); near(living.roof, 0, 1e-9, 'covered by upper floor');
  near(bath.roof, bath.A, 1e-9, 'top floor under roof');
  assert.ok(living.nb.some(n => n.id === 'R2' && n.kind === 'wall'));
});

test('air flows are balanced: what enters every room also leaves it', () => {
  const B = Bm.demoBuilding(NAMES), G = Bm.buildingGeometry(B), A = Bm.airflowNetwork(B, G);
  for (const r of B.rooms) {
    const inn = (r.sup || 0) + A.flows.filter(f => f.to === r.id).reduce((s, f) => s + f.q, 0);
    const out = (r.ext || 0) + A.flows.filter(f => f.from === r.id).reduce((s, f) => s + f.q, 0) + Math.max(0, A.out.find(o => o.id === r.id).q);
    near(inn + Math.max(0, -A.out.find(o => o.id === r.id).q), out, 0.5, r.name);
  }
});

test('simulation on the design day holds the set temperatures with radiators sized to the heat load', () => {
  const B = Bm.demoBuilding(NAMES), G = Bm.buildingGeometry(B), HL = Bm.roomHeatLoads(B, G, Bm.airflowNetwork(B, G));
  const P = { supply_temp_c: 55, return_temp_c: 45, nodes: {}, segs: {} };
  for (const r of B.rooms) { if (r.role === 'none') continue; const f = B.floors.find(q => q.id === r.floor); P.nodes['T' + r.id] = { id: 'T' + r.id, kind: 'terminal', x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2, z: f.elev + 150, demand_w: HL.rooms[r.id].total }; }
  const S = Bm.simulate(P, B, { scenario: 'design', days: 1 }), last = S.frames[S.frames.length - 1];
  B.rooms.forEach((r, i) => { if (r.role !== 'none') assert.ok(Math.abs(last.Ta[i] - r.ti) < 1.0, `${r.name}: ${last.Ta[i]} vs ${r.ti}`); });
  // without heating the house cools down
  for (const n of Object.values(P.nodes)) n.demand_w = 0;
  const cold = Bm.simulate(P, B, { scenario: 'warmup', days: 1 });
  assert.ok(cold.frames[cold.frames.length - 1].Ta.every(v => v < 12));
});

test('walls are derived from rooms: thickness and layers from the construction', () => {
  const B = Bm.demoBuilding(NAMES), G = Bm.buildingGeometry(B), WL = Bm.wallLayout(B, G), L = WL.F0;
  assert.equal(L.T, 360);
  near(Bm.rectsArea(L.F), 12 * 9, 1e-9, 'footprint = rooms + interior walls');
  near(Bm.rectsArea(L.outer), 12.72 * 9.72, 1e-9, 'outer faces');
  const eps = L.ext.find(l => l.mat === 'eps');
  near(Bm.rectsArea(eps.rects), 12.7 * 9.7 - 12.38 * 9.38, 1e-9, 'insulation band');
  // thicker insulation makes the wall thicker
  B.cons.ext_wall.layers[2][1] = 200;
  assert.equal(Bm.wallLayout(B, G).F0.T, 400);
});

test('air flows through the doors', () => {
  const B = Bm.demoBuilding(NAMES), G = Bm.buildingGeometry(B), A = Bm.airflowNetwork(B, G);
  const living = B.rooms.find(r => r.id === 'R1');
  assert.ok(A.flows.some(f => f.from === 'R1' && f.to === 'R4'), 'living -> hall through its door');
  assert.ok(!A.flows.some(f => (f.from === 'R1' && f.to === 'R2') || (f.from === 'R2' && f.to === 'R1')), 'no door between living and kitchen');
  const o = Bm.openingsOf(B, G, living).find(q => q.kind === 'door');
  assert.equal(o.to.id, 'R4');
});

test('quantities: concrete and reinforcement are plausible', () => {
  const B = Bm.demoBuilding(NAMES), G = Bm.buildingGeometry(B), Q = Bm.buildingQuantities(B, G, Bm.wallLayout(B, G));
  assert.ok(Q.concrete > 60 && Q.concrete < 100, String(Q.concrete));
  assert.ok(Q.rebar / Q.concrete > 20 && Q.rebar / Q.concrete < 60, 'kg/m3');
});

// ---------------- building services ----------------
Object.assign(global, C, Bm);
const S = require('../src/systems.js');
function demoSystems(withHeating) {
  const B = Bm.demoBuilding(NAMES), G = Bm.buildingGeometry(B), WL = Bm.wallLayout(B, G);
  const P = { nodes: { N1: { id: 'N1', kind: 'source', x: 10000, y: 7800, z: 150, source_dp_pa: 5000, dp_fixed_pa: 0, demand_w: 0 } }, segs: {}, supply_temp_c: 55, return_temp_c: 45, criteria: C.DEFAULT_CRITERIA() };
  let R = null;
  if (withHeating) {
    P.nodes.N2 = { id: 'N2', kind: 'terminal', x: 11750, y: 5200, z: 150, demand_w: 1500, dp_fixed_pa: 3000, source_dp_pa: 0 };
    P.nodes.N3 = { id: 'N3', kind: 'junction', x: 11750, y: 7800, z: 150, demand_w: 0, dp_fixed_pa: 0, source_dp_pa: 0 };
    P.segs.L1 = { id: 'L1', a: 'N1', b: 'N3', material: 'copper', size: null, zeta_extra: 0 };
    P.segs.L2 = { id: 'L2', a: 'N3', b: 'N2', material: 'copper', size: null, zeta_extra: 0 };
    R = C.solveNetwork(P);
  }
  return { B, P, R, out: S.buildSystems(P, B, G, WL, R) };
}

test('drinking water peak flow (DIN 1988-300, residential)', () => {
  near(S.peakFlow(1.0, 0.15), 0.54, 1e-9, 'a*1^b - c');
  assert.equal(S.peakFlow(0.07, 0.07), 0.07, 'single fixture: its own flow');
  assert.ok(S.peakFlow(3, 0.15) < 3 && S.peakFlow(3, 0.15) > 0.8);
  near(S.wasteFlow(8.8, 2.0), 2.0, 1e-12, 'largest DU governs');
  near(S.wasteFlow(36, 2.0), 3.0, 1e-12, 'K sqrt(sum DU)');
});

test('orthogonal router connects every target with axis-parallel legs', () => {
  const T = [[5000, 2000], [1000, 4000], [3000, -2500], [4000, 4000]].map(([x, y], i) => ({ x, y, ref: { i } }));
  const pts = S.routeOrtho({ x: 0, y: 0 }, T);
  for (const p of pts) if (p.parent >= 0) { const q = pts[p.parent]; assert.ok(Math.abs(p.x - q.x) < 0.5 || Math.abs(p.y - q.y) < 0.5, 'orthogonal'); }
  for (let i = 0; i < T.length; i++) {
    let j = pts.findIndex(p => p.ref && p.ref.i === i), n = 0;
    assert.ok(j > 0, 'target in the tree');
    while (pts[j].parent >= 0 && n++ < 100) j = pts[j].parent;
    assert.equal(j, 0, 'reaches the root');
  }
  const acc = S.accumulate(pts, ref => ({ n: 1 }));
  const rootEdges = pts.map((p, i) => i).filter(i => pts[i].parent === 0);
  assert.equal(rootEdges.reduce((s, i) => s + (acc[i] ? acc[i].n : 0), 0), 4, 'loads summed to the root');
});

test('demo house: water, drainage with exit, ventilation and plant are generated', () => {
  const { B, out } = demoSystems(true);
  const fx = B.fixtures;
  assert.ok(fx.length >= 8);
  // every fixture has a waste connection and its cold/hot water connections
  for (const f of fx) {
    const F = S.FIXTURES[f.type];
    const near2 = (sys) => out.segs.some(s => s.sys === sys && Math.hypot(s.a[0] - f.x, s.a[1] - f.y) < F.d && Math.abs(s.a[0] - s.b[0]) < 1 && Math.abs(s.a[1] - s.b[1]) < 1);
    assert.ok(near2('ww'), 'waste ' + f.id);
    assert.ok(near2('pwc'), 'cold ' + f.id);
    if (F.h > 0) assert.ok(near2('pwh'), 'hot ' + f.id);
  }
  // drainage falls towards the outlet and leaves the building to the sewer
  for (const s of out.segs.filter(q => q.sys === 'ww' && Math.hypot(q.a[0] - q.b[0], q.a[1] - q.b[1]) > 1)) assert.ok(s.a[2] >= s.b[2] - 0.01, 'slope');
  const conn = out.segs.filter(q => q.sys === 'ww' && q.conn);
  assert.ok(conn.length >= 2 && Math.max(...conn.map(q => q.b[1])) > 11000, 'outlet runs outside');
  assert.ok(out.segs.some(q => q.stack && Math.max(q.a[2], q.b[2]) > 5500), 'stack vented above the roof');
  assert.ok(out.drain.q >= 2.0 && out.drain.depth < -600);
  // water: connection enters from outside, pressure is sufficient
  assert.ok(out.segs.some(q => q.sys === 'pwc' && q.conn && Math.max(q.a[1], q.b[1]) > 10000));
  assert.ok(out.water.reserve > 0.5 && out.water.reserve < 4, String(out.water.reserve));
  assert.ok(out.water.circ && out.water.circ.L > 0);
  // ventilation: balanced flows equal the extract air of the demo (kitchen 45, WC 25, bath 45)
  near(out.vent.zul.q, 115, 1e-9); near(out.vent.abl.q, 115, 1e-9);
  assert.equal(out.vent.nA, 3);
  assert.ok(out.equip.some(e => e.kind === 'unit') && out.segs.some(q => q.sys === 'aul') && out.segs.some(q => q.sys === 'fol'));
  // heating plant: expansion vessel covers the required nominal volume
  assert.ok(out.heat.mag >= out.heat.Vn && out.heat.Vn > 3);
  assert.equal(out.issues.length, 0);
});

test('building services stay valid without fixtures or ventilation', () => {
  const { B, P } = demoSystems(false);
  B.fixtures = []; B.vent.system = 'none';
  const G = Bm.buildingGeometry(B), out = S.buildSystems(P, B, G, Bm.wallLayout(B, G), null);
  assert.equal(out.segs.length, 0);
  assert.equal(out.vent, null); assert.equal(out.drain, null);
});
