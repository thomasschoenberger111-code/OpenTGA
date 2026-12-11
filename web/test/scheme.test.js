// Tests of the schematics module:  node --test web/test/scheme.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/calc.js'), Bm = require('../src/building.js'), Site = require('../src/site.js'), Pl = require('../src/planning.js');
Object.assign(global, C, Bm, Site, Pl);
const S = require('../src/systems.js'), SC = require('../src/scheme.js');

const NAMES = { eg: 'EG', og: 'OG', living: 'Wohnen', kitchen: 'Küche', office: 'Arbeiten', hall: 'Flur', wc: 'WC', tech: 'HWR', sleep: 'Schlafen', kid1: 'Kind 1', kid2: 'Kind 2', bath: 'Bad' };
const NETN = { hk: 'HK', src: 'WE', hallEG: 'Flur EG', hallOG: 'Flur OG', wc: 'WC', kitchen: 'Küche', living: 'Wohnen', office: 'Arbeiten', sleep: 'Schlafen', kid1: 'Kind 1', kid2: 'Kind 2', bath: 'Bad' };
function house() {
  const B = Bm.demoBuilding(NAMES), net = Bm.demoNetwork(NETN);
  const P = { nodes: net.nodes, segs: net.segs, supply_temp_c: 55, return_temp_c: 45, criteria: C.DEFAULT_CRITERIA(), building: B };
  const G = Bm.buildingGeometry(B), WL = Bm.wallLayout(B, G), HL = Bm.roomHeatLoads(B, G, Bm.airflowNetwork(B, G));
  for (const n of Object.values(P.nodes)) if (n.kind === 'terminal') { const r = Bm.roomAt(B, n.x, n.y, n.z); n.room = r ? r.id : null; if (r) n.demand_w = Math.ceil(HL.rooms[r.id].total * 1.1 / 10) * 10; }
  const R = C.solveNetwork(P), out = S.buildSystems(P, B, G, WL, R);
  return { P, B, SYS: out, EP: Pl.phasePlan(out.el.circuits), li: 0 };
}
const H = house();
const errs = s => SC.scCheck(s).filter(m => m.lvl === 'err').map(m => m.k);
const kinds = s => SC.scCheck(s).map(m => m.k);

test('every symbol has drawing, ports inside a sensible box and valid media', () => {
  for (const S0 of Object.values(SC.SC_SYM)) {
    assert.equal(typeof S0.draw({ p: {}, label: '' }), 'string', S0.id);
    for (const [pn, q] of Object.entries(Object.assign({}, S0.ports, S0.extra || {}))) {
      assert.ok(['up', 'right', 'down', 'left'].includes(q[2]), `${S0.id}.${pn} direction`);
      assert.ok(SC.SC_MED[q[3]], `${S0.id}.${pn} medium ${q[3]}`);
      assert.ok(Math.abs(q[0]) <= S0.w / 2 + 1 && Math.abs(q[1]) <= S0.h / 2 + 90, `${S0.id}.${pn} position`);
    }
    for (const [a, b] of S0.thru) assert.ok(S0.ports[a] && S0.ports[b], `${S0.id} thru ${a}-${b}`);
    assert.equal(S0.n.length, 3, S0.id + ' names in 3 languages');
  }
});

test('router: pipes are orthogonal and end at the ports', () => {
  const all = [SC.schemeHeat(H), SC.schemeVent(H), SC.schemeEl(H), SC.schemeWater(H), SC.schemeRltFull({ li: 0 })];
  for (const s of all) for (const l of s.links) {
    const P = SC.scLinkPts(s, l); assert.ok(P && P.length >= 2, s.name + ' ' + l.id);
    for (let k = 1; k < P.length; k++) assert.ok(P[k].x === P[k - 1].x || P[k].y === P[k - 1].y, `${s.name} ${l.id} is not orthogonal`);
    const A = SC.scEnd(s, l.a), B = SC.scEnd(s, l.b);
    assert.deepEqual([P[0].x, P[0].y, P[P.length - 1].x, P[P.length - 1].y], [A.x, A.y, B.x, B.y]);
  }
});

test('heating scheme from the model: all radiators, passes the check', () => {
  const s = SC.schemeHeat(H), pl = SC.scHeatPlan(s), terms = Object.values(H.P.nodes).filter(n => n.kind === 'terminal');
  assert.deepEqual(errs(s), []);
  assert.equal(pl.consumers.length, terms.length);
  assert.equal(pl.consumers.reduce((q, c) => q + c.w, 0), terms.reduce((q, n) => q + n.demand_w, 0), 'the load adds up');
  assert.ok(pl.consumers.every(c => c.room), 'every radiator knows its room');
  assert.ok(pl.gen && ['gas', 'hp'].includes(pl.gen.type) && pl.mag && pl.sv && pl.pump);
  assert.ok(SC.scNets(s).nets && kinds(s).includes('sck_ok'));
});

test('heating check finds missing safety valve, wrong connections and mixed media', () => {
  let s = SC.schemeHeat(H);
  s.items = s.items.filter(i => i.type !== 'sv'); s.links = s.links.filter(l => !/^i\d+:in$/.test(l.b) || true);
  assert.ok(errs(s).includes('sck_h_sv'));
  s = SC.schemeHeat(H);                              // a radiator hangs on the return pipe only
  const rad = s.items.find(i => i.type === 'rad'), top = s.links.find(l => l.b === rad.id + ':top');
  s.links = s.links.filter(l => l !== top);
  const k = errs(s); assert.ok(k.includes('sck_h_cons'), k.join());
  s = SC.schemeHeat(H);                              // flow connected to return: short circuit
  const gen = s.items.find(i => SC.SC_SYM[i.type].gen), jn = s.items.find(i => i.type === 'jn' && i.y === gen.y + 70 && i.x === gen.x);
  SC.scLink(s, gen.id + ':vl', jn.id + ':e');
  assert.ok(errs(s).some(k => k === 'sck_mix' || k === 'sck_h_short'), errs(s).join());
});

test('ventilation scheme: balanced air quantities and model data', () => {
  const s = SC.schemeVent(H), pl = SC.scVentPlan(s), sup = pl.rooms.filter(r => r.kind === 'sup'), ext = pl.rooms.filter(r => r.kind === 'ext');
  assert.deepEqual(errs(s), []);
  assert.ok(sup.length > 0 && ext.length > 0);
  const q = a => a.reduce((x, r) => x + r.q, 0);
  assert.ok(Math.abs(q(sup) - q(ext)) <= 0.1 * Math.max(q(sup), q(ext)), `${q(sup)} / ${q(ext)}`);
  assert.ok(Math.abs(pl.eta - H.B.vent.hr) < 0.011);
  const nofan = SC.schemeVent(H); nofan.items = nofan.items.filter(i => i.type !== 'fan'); nofan.links = [];
  assert.ok(errs(nofan).includes('sck_v_fan'));
});

test('single-line diagram: circuits sit behind RCDs, six per group at most', () => {
  const s = SC.schemeEl(H);
  assert.deepEqual(errs(s), []);
  assert.equal(s.items.filter(i => i.type === 'mcb').length, H.EP.rows.length);
  for (const r of s.items.filter(i => i.type === 'rcd')) assert.ok(s.links.filter(l => l.a.startsWith(r.id + ':') || l.b.startsWith(r.id + ':')).length <= 2);
  const bad = SC.schemeEl(H), rcd = bad.items.find(i => i.type === 'rcd');
  bad.links = bad.links.filter(l => !l.a.startsWith(rcd.id + ':') && !l.b.startsWith(rcd.id + ':'));
  assert.ok(errs(bad).some(k => k === 'sck_e_dead' || k === 'sck_e_rcd'));
});

test('water scheme: every fixture of the model, WC without hot water', () => {
  const s = SC.schemeWater(H), plan = SC.scWaterPlan(s);
  assert.deepEqual(errs(s), []);
  assert.equal(plan.length, H.B.fixtures.length);
  const wc = s.items.find(i => i.type === 'fx_wc'), links = s.links.filter(l => l.a.startsWith(wc.id + ':') || l.b.startsWith(wc.id + ':'));
  assert.equal(links.length, 1, 'WC: cold water only');
  const lost = SC.schemeWater(H); const f = lost.items.find(i => i.type === 'fx_wt'); lost.links = lost.links.filter(l => !l.b.startsWith(f.id + ':kw'));
  assert.ok(errs(lost).includes('sck_w_kw'));
});

test('textbook air handling unit: 37 numbered parts, colours follow the air', () => {
  const s = SC.schemeRltFull({ li: 0 }), NT = SC.scNets(s);
  assert.equal(SC.scLegend(s, 0).length, 37);
  assert.deepEqual(errs(s), []);
  const medOf = no => { const it = s.items.find(i => i.no === no); return NT.nets[NT.of[it.id + ':in']].medium; };
  assert.equal(medOf(2), 'aul'); assert.equal(medOf(6), 'zul'); assert.equal(medOf(19), 'abl'); assert.equal(medOf(24), 'fol');
  const svg = SC.scSvgFile(s, 0);
  assert.ok(svg.startsWith('<?xml') && svg.includes('</svg>'));
  for (const m of svg.matchAll(/<(\w+)((?:\s+[\w:-]+="[^"]*")+)\s*\/?>/g)) { const names = [...m[2].matchAll(/\s([\w:-]+)=/g)].map(x => x[1]); assert.equal(new Set(names).size, names.length, 'duplicate attribute in ' + m[0].slice(0, 80)); }
});
