// Real parts, laying lines so that they fit, radiators, collision check:  node --test web/test/parts.test.js
const test = require('node:test'), assert = require('node:assert/strict');
const C = require('../src/calc.js'), Bm = require('../src/building.js'), Site = require('../src/site.js'), Pl = require('../src/planning.js');
Object.assign(global, C, Bm, Site, Pl);
const S = require('../src/systems.js'), T = require('../src/parts.js');
const demo = () => {
  const N = { eg: 'EG', og: 'OG', living: 'Wohnen', kitchen: 'Küche', office: 'Arbeiten', hall: 'Flur', wc: 'WC', tech: 'HWR', sleep: 'Schlafen', kid1: 'Kind 1', kid2: 'Kind 2', bath: 'Bad' };
  const B = Bm.demoBuilding(N), net = Bm.demoNetwork({ hk: 'HK', src: 'WE', hallEG: 'a', hallOG: 'b', wc: 'c', kitchen: 'd', living: 'e', office: 'f', sleep: 'g', kid1: 'h', kid2: 'i', bath: 'j' });
  const P = { nodes: net.nodes, segs: net.segs, supply_temp_c: 55, return_temp_c: 45, criteria: C.DEFAULT_CRITERIA(), building: B }, G = Bm.buildingGeometry(B), HL = Bm.roomHeatLoads(B, G, Bm.airflowNetwork(B, G));
  for (const n of Object.values(P.nodes)) if (n.kind === 'terminal') { const r = Bm.roomAt(B, n.x, n.y, n.z); if (r) n.demand_w = Math.ceil(HL.rooms[r.id].total * 1.1 / 10) * 10; }
  return { B, SY: S.buildSystems(P, B, G, Bm.wallLayout(B, G), C.solveNetwork(P)) };
};
const { B, SY } = demo(), leg = (dir, d, inn) => ({ dir, d, in: inn });

test('a corner in copper gets the press bend with its own dimensions, an unknown size stays open', () => {
  const r = T.jointParts([leg([-1, 0, 0], 22, true), leg([0, 1, 0], 22)], 'copper'); assert.equal(r.status, 'teil'); assert.ok(r.l[0] >= r.z[0] && r.z[0] > 0); assert.ok(T.partSource(r.parts[0])[0].url);
  assert.equal(T.jointParts([leg([-1, 0, 0], 23.7, true), leg([0, 1, 0], 23.7)], 'copper').status, 'fehlt');
  assert.equal(T.jointParts([leg([-1, 0, 0], 22, true), leg([1, 0, 0], 22)], 'copper').status, 'gerade');
});

test('sample house: at least nine joints of ten have a real part and every part names its source', () => {
  const r = T.partsReport(SY.lines, SY.fits, 'copper'), z = r.zaehl; assert.ok(z.teil / (z.teil + z.fehlt) > 0.9, JSON.stringify(z));
  for (const q of r.teile) assert.ok(T.partSource(q.part).length && T.partSource(q.part)[0].name, q.part.id); assert.ok(r.eng.length <= 15, 'too tight: ' + r.eng.length);
});

test('radiators: output by the logarithmic excess temperature, enough for the room, not longer than allowed', () => {
  const p = T.RADS[0]; assert.ok(Math.abs(T.radOutput(p, 1000, 75, 65, 20) - p.q_n_w_m) < p.q_n_w_m * 0.001, 'standard point 75/65/20'); assert.equal(T.radOutput(p, 1000, 45, 55, 20), 0);
  assert.ok(SY.rads.length === 10); for (const r of SY.rads) { assert.ok(r.part && r.ok, r.id); assert.ok(r.q >= r.need); assert.ok(Math.abs(r.q - T.radOutput(r.part, r.len, 55, 45, r.tI)) < 1); }
});

test('floor pipes lie on the raw slab, not in it, and stay inside the insulation layer', () => {
  const cg = B.cons.floor_ground.layers.map(l => l[1]), top = -(cg[0] + cg[1] + cg[2]);
  for (const l of SY.lines) if (['pwc', 'pwh', 'pwhc'].includes(l.sys) && Math.abs(l.a[2] - l.b[2]) < 1 && l.a[2] < 0 && l.a[2] > top - 30) { assert.ok(l.a[2] - l.r >= top - 0.01, `${l.sys} ${l.d} at ${l.a[2]}`); assert.ok(l.a[2] + l.r <= -cg[0]); }
});

test('trimBack takes out a piece that runs back over its own line', () => {
  const L = [{ sys: 'pwc', a: [0, 0, 0], b: [1000, 0, 0] }, { sys: 'pwc', a: [1000, 0, 0], b: [700, 0, 0] }]; S.trimBack(L); assert.equal(L.length, 1); assert.deepEqual(L[0].b, [700, 0, 0]);
});
