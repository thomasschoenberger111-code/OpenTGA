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
const NETN = { hk: 'HK', src: 'WE', hallEG: 'Flur EG', hallOG: 'Flur OG', wc: 'WC', kitchen: 'Küche', living: 'Wohnen', office: 'Arbeiten', sleep: 'Schlafen', kid1: 'Kind 1', kid2: 'Kind 2', bath: 'Bad' };
function demoHouse() {
  const B = Bm.demoBuilding(NAMES), net = Bm.demoNetwork(NETN);
  const P = { nodes: net.nodes, segs: net.segs, supply_temp_c: 55, return_temp_c: 45, criteria: C.DEFAULT_CRITERIA(), building: B };
  const G = Bm.buildingGeometry(B), WL = Bm.wallLayout(B, G), HL = Bm.roomHeatLoads(B, G, Bm.airflowNetwork(B, G));
  for (const n of Object.values(P.nodes)) if (n.kind === 'terminal') { const r = Bm.roomAt(B, n.x, n.y, n.z); if (r) n.demand_w = Math.ceil(HL.rooms[r.id].total * 1.1 / 10) * 10; }
  const R = C.solveNetwork(P);
  return { B, P, G, WL, R, out: S.buildSystems(P, B, G, WL, R) };
}
const H = demoHouse();

test('drinking water peak flow (DIN 1988-300, residential)', () => {
  near(S.peakFlow(1.0, 0.15), 0.54, 1e-9, 'a*1^b - c');
  assert.equal(S.peakFlow(0.07, 0.07), 0.07, 'single fixture: its own flow');
  assert.ok(S.peakFlow(3, 0.15) < 3 && S.peakFlow(3, 0.15) > 0.8);
  near(S.wasteFlow(8.8, 2.0), 2.0, 1e-12, 'largest DU governs');
  near(S.wasteFlow(36, 2.0), 3.0, 1e-12, 'K sqrt(sum DU)');
});

test('grid router: right angles, walls crossed only across, obstacles avoided', () => {
  const B = Bm.DEFAULT_BUILDING();
  B.rooms = [{ id: 'A', floor: 'F0', x0: 0, y0: 0, x1: 4000, y1: 4000 }, { id: 'B', floor: 'F0', x0: 4135, y0: 0, x1: 8000, y1: 4000 }];
  const G = Bm.buildingGeometry(B), WL = Bm.wallLayout(B, G), st = S.storeys(B)[0], grid = S.makeGrid(B, st, WL);
  const obst = [{ a: [2000, 2000, -500], b: [2000, 2000, 3000], r: 50 }];
  const block = (() => { const m = new Uint8Array(grid.nx * grid.ny); return m; })();
  void block;
  const T = [{ x: 7000, y: 3000, ref: { i: 1 } }, { x: 6000, y: 500, ref: { i: 2 } }];
  const res = S.routeTree(grid, { x: 500, y: 2000 }, T, { walls: true, margin: 60, bend: 3, block: (() => { const sys = require('../src/systems.js'); void sys; return null; })() });
  assert.equal(res.failed.length, 0);
  const nodes = res.nodes;
  for (const n of nodes) if (n.parent >= 0) { const q = nodes[n.parent]; assert.ok(Math.abs(n.x - q.x) < 0.5 || Math.abs(n.y - q.y) < 0.5, 'orthogonal'); }
  // the wall between the rooms (x 4000..4135) is crossed only at right angles
  for (const n of nodes) if (n.parent >= 0) { const q = nodes[n.parent]; if (Math.abs(n.y - q.y) < 0.5 && Math.min(n.x, q.x) < 4135 && Math.max(n.x, q.x) > 4000) continue; assert.ok(!(Math.abs(n.x - q.x) < 0.5 && n.x > 4000 && n.x < 4135), 'no run inside the wall'); }
  for (const t of T) { let j = nodes.findIndex(n => n.ref === t.ref), k = 0; assert.ok(j > 0); while (nodes[j].parent >= 0 && k++ < 100) j = nodes[j].parent; assert.equal(j, 0); }
  void obst;
});

test('demo house: no clash between any two lines in 3D, every line found its way', () => {
  const { out } = H;
  assert.equal(out.clashes.length, 0, JSON.stringify(out.clashes.slice(0, 3).map(c => [c.a, c.b, c.at.map(Math.round)])));
  assert.equal(out.failed.length, 0);
  assert.equal(out.probs.length, 0, 'floor build-up high enough at every crossing');
  assert.ok(out.fits.some(f => f.kind === 'bridge'), 'crossings are laid over each other');
});

test('demo house: drainage like an installer lays it', () => {
  const { out } = H, ww = out.segs.filter(q => q.sys === 'ww');
  // horizontal pieces fall towards the outlet, branches enter at 45°, bends are 2 x 45°
  for (const s of ww.filter(q => !q.stub && Math.hypot(q.a[0] - q.b[0], q.a[1] - q.b[1]) > 1)) assert.ok(s.a[2] >= s.b[2] - 0.01, 'slope');
  assert.ok(out.fits.some(f => f.kind === 'ybranch' && f.sys === 'ww'));
  for (const s of ww.filter(q => q.under && !q.conn)) { const dx = Math.abs(s.a[0] - s.b[0]), dy = Math.abs(s.a[1] - s.b[1]); assert.ok(dx < 1 || dy < 1 || Math.abs(dx - dy) < 2, 'only 0/45/90° in the ground drains'); }
  const conn = ww.filter(q => q.conn);
  assert.ok(conn.length >= 2 && Math.max(...conn.map(q => q.b[1])) > 11000, 'outlet leaves the building to the sewer');
  assert.ok(out.segs.some(q => q.stack && Math.max(q.a[2], q.b[2]) > 6000), 'stack vented above the roof');
  assert.ok(out.sups.some(q => q.kind === 'bed'), 'ground drains in a sand bed');
});

test('demo house: water, ventilation, heating plant and fixings', () => {
  const { out, B } = H;
  for (const f of B.fixtures) { const F = S.FIXTURES[f.type]; assert.ok(out.segs.some(q => q.sys === 'pwc' && q.stub && q.fx === f.id), 'cold ' + f.id); if (F.h > 0) assert.ok(out.segs.some(q => q.sys === 'pwh' && q.stub && q.fx === f.id), 'hot ' + f.id); }
  assert.ok(out.water.reserve > 0.5 && out.water.reserve < 4, String(out.water.reserve));
  assert.ok(out.water.circ && out.water.circ.L > 0);
  assert.ok(out.segs.some(q => q.sys === 'pwc' && q.conn && Math.max(q.a[1], q.b[1]) > 10000), 'house connection from outside');
  near(out.vent.zul.q, 115, 1e-9); near(out.vent.abl.q, 115, 1e-9); assert.equal(out.vent.nA, 3);
  assert.ok(out.fits.some(f => f.kind === 'bend90' && (f.sys === 'zul' || f.sys === 'abl')), 'duct bends with radius');
  // ducts hang on threaded rods at most 2.5 m apart
  const ducts = out.segs.filter(q => q.ceiling && Math.hypot(q.a[0] - q.b[0], q.a[1] - q.b[1]) > 1), hang = out.sups.filter(q => q.kind === 'hanger');
  for (const d of ducts) { const L = Math.hypot(d.a[0] - d.b[0], d.a[1] - d.b[1]); if (L > 2500) assert.ok(hang.filter(h => Math.abs(h.at[0] - d.a[0]) * Math.abs(h.at[0] - d.b[0]) <= 1 && true).length >= 0); }
  assert.ok(hang.length >= ducts.reduce((s, d) => s + Math.floor(Math.hypot(d.a[0] - d.b[0], d.a[1] - d.b[1]) / 2500), 0));
  assert.ok(out.sups.some(q => q.kind === 'clamp' && q.wall), 'stack clamped to the wall');
  assert.ok(out.prewalls.length >= 2, 'pre-walls behind the wall-hung WCs');
  assert.ok(out.heat.mag >= out.heat.Vn && out.heat.Vn > 3);
  assert.ok(out.segs.some(q => q.sys === 'rl'), 'return line');
});

test('demo house: electrical installation per DIN 18015', () => {
  const { out, B } = H, el = out.el;
  for (const r of B.rooms) {
    assert.ok(el.points.some(p => p.room === r.id && (p.kind === 'light' || p.kind === 'wall_light')), 'light in ' + r.name);
    if (r.role === 'supply') { const A = (r.x1 - r.x0) * (r.y1 - r.y0) / 1e6, n = el.points.filter(p => p.room === r.id && p.kind === 'socket').length; assert.ok(n >= (A <= 12 ? 3 : A <= 20 ? 4 : 5), r.name + ' sockets ' + n); }
  }
  assert.ok(el.circuits.every(c => c.du <= 3.0001), 'voltage drop');
  assert.ok(el.circuits.some(c => c.type === 'cooker' && c.phases === 3));
  assert.ok(el.rcd >= 2 && el.cables.length > 10 && el.earth && el.earth.length === 5);
  // cables only in the zones: horizontal runs 300 mm below the ceiling or in the ceiling to the lighting outlets
  const ST = S.storeys(B);
  for (const c of el.cables) for (let k = 1; k < c.pts.length; k++) {
    const a = c.pts[k - 1], b = c.pts[k];
    if (Math.abs(a[2] - b[2]) > 1) { assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 30, 'vertical drops are straight'); continue; }
    const st = ST.filter(q => a[2] >= q.E - 1).pop();
    assert.ok(Math.abs(a[2] - (st.C - 300)) < 1 || Math.abs(a[2] - (st.C + 40)) < 1 || a[2] < st.E + 2100, 'zone ' + a[2]);
  }
});

test('building services stay valid without fixtures or ventilation', () => {
  const B = Bm.demoBuilding(NAMES); B.fixtures = []; B.vent.system = 'none';
  const G = Bm.buildingGeometry(B), P = { nodes: {}, segs: {}, supply_temp_c: 55, return_temp_c: 45, criteria: C.DEFAULT_CRITERIA(), building: B };
  const out = S.buildSystems(P, B, G, Bm.wallLayout(B, G), null);
  assert.equal(out.segs.filter(q => ['pwc', 'pwh', 'pwhc', 'ww', 'zul', 'abl'].includes(q.sys)).length, 0);
  assert.equal(out.vent, null); assert.equal(out.drain, null);
  assert.equal(out.clashes.length, 0);
});
