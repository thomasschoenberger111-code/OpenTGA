// Tests of the water distribution station:  node --test web/test/station.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/calc.js'), Bm = require('../src/building.js');
Object.assign(global, C, Bm);
const S = require('../src/systems.js'), ST = require('../src/station.js');
const NAMES = { eg: 'EG', og: 'OG', living: 'Wohnen', kitchen: 'Küche', office: 'Arbeiten', hall: 'Flur', wc: 'WC', tech: 'HWR', sleep: 'Schlafen', kid1: 'Kind 1', kid2: 'Kind 2', bath: 'Bad' };
const B = Bm.demoBuilding(NAMES);
const ctx = { B, FIXTURES: S.FIXTURES, water: { vsHouse: 0.8 }, li: 0 };

test('outlets come from the fixtures of the model, hot water only where the fixture has it', () => {
  const st = ST.stationFromModel(ctx), o = st.cfg.outlets;
  const cold = B.fixtures.filter(f => S.FIXTURES[f.type].c > 0).length, hot = B.fixtures.filter(f => S.FIXTURES[f.type].h > 0).length;
  assert.equal(o.filter(x => x.med === 'kw').length, cold);
  assert.equal(o.filter(x => x.med === 'ww').length, hot);
  assert.ok(hot < cold, 'WC and machines have no hot water');
  assert.ok(o.every(x => x.label && x.room));
});

test('parts list: unique positions, every outlet appears once, quantities add up', () => {
  const st = ST.stationFromModel(ctx), b = ST.stationBom(st, 0), L = b.L;
  assert.equal(new Set(b.rows.map(r => r.pos)).size, b.rows.length);
  assert.deepEqual(b.rows.map(r => r.pos), b.rows.map((r, i) => i + 1));
  const row = t => b.rows.find(r => r.t === t);
  assert.equal(row('ab').qty, st.cfg.outlets.length);
  assert.equal(row('abp').qty, st.cfg.outlets.length);
  assert.equal(row('ab').qty + row('plug').qty, 2 * L.N, 'every port has a valve or a plug');
  assert.equal(row('mkh').qty, 2); assert.equal(row('flt').qty, 2); assert.equal(row('col').qty, 2);
  assert.equal(row('prv').qty, 1, 'pressure reducer on the cold line only');
  assert.equal(row('gau').qty, 3, 'a gauge on both filters and on the reducer');
  assert.equal(b.outlets.length, st.cfg.outlets.length);
  for (const r of b.rows) { assert.ok(r.name && r.spec !== undefined && r.qty > 0, r.t); }
  assert.ok(row('pipe').qty > 1, 'feed pipes in metres');
});

test('switching options changes the parts list', () => {
  const st = ST.stationFromModel(ctx); Object.assign(st.cfg, { leak: false, meter: false, check: false, prvKW: false, drain: false, zirc: false });
  const b = ST.stationBom(st, 0), has = t => b.rows.some(r => r.t === t);
  assert.ok(!has('mkh') && !has('wzh') && !has('rv') && !has('prv') && !has('ctl') && !has('sen') && !has('drn') && !has('zrv'));
  assert.ok(has('kh') && has('flt') && has('col'));
});

test('geometry: parts inside the board, no overlap of the two manifolds, ports on the pitch', () => {
  const st = ST.stationFromModel(ctx), L = ST.stationLayout(st.cfg);
  for (const i of L.inst) { assert.ok(i.x > 0 && i.x < L.W && i.y > 0 && i.y < L.H, `${i.bmk} inside`); }
  assert.ok(L.yCK - L.yCW >= 120);
  for (let k = 1; k < L.N; k++) { assert.equal(L.ports.ww[k] - L.ports.ww[k - 1], 50); assert.equal(L.ports.kw[k] - L.ports.kw[k - 1], 50); }
  assert.ok(L.ports.kw[0] - L.ports.ww[0] === 25, 'cold ports are staggered');
  const bmk = L.inst.map(i => i.bmk); assert.equal(new Set(bmk).size, bmk.length, 'designations unique');
});

test('SVG and CSV: well-formed, every position drawn, designations in the list', () => {
  const st = ST.stationFromModel(ctx), svg = ST.stationSvgFile(st, 0), b = ST.stationBom(st, 0);
  assert.ok(svg.startsWith('<?xml') && svg.trim().endsWith('</svg>'));
  for (const m of svg.matchAll(/<(\w+)((?:\s+[\w:-]+="[^"]*")+)\s*\/?>/g)) { const n = [...m[2].matchAll(/\s([\w:-]+)=/g)].map(x => x[1]); assert.equal(new Set(n).size, n.length, m[0].slice(0, 90)); }
  for (const r of b.rows.filter(r => ['mkh', 'flt', 'col', 'ab', 'ctl'].includes(r.t))) assert.ok(svg.includes(`data-pos="${r.pos}"`), 'position ' + r.pos);
  for (const li of [0, 1, 2]) { const csv = ST.stationCsv(st, li); assert.equal(csv.trim().split('\n').filter(l => /^"\d+"/.test(l)).length, b.rows.length); }
  assert.ok(/KW-MKH1/.test(ST.stationCsv(st, 2)) && /WW-AB01/.test(ST.stationCsv(st, 2)));
});

test('sanitize drops foreign data and keeps the configuration', () => {
  const st = ST.stationFromModel(ctx), back = ST.stationSanitize(JSON.parse(JSON.stringify([st])));
  assert.deepEqual(back[0].cfg, st.cfg);
  const bad = ST.stationSanitize([{ id: 'x', cfg: { dn: 99, outlets: [{ med: 'gas' }, { med: 'kw', label: '<b>', d: 50 }], reserve: 1e6 } }, null, 5]);
  assert.equal(bad.length, 1); assert.equal(bad[0].cfg.dn, 25); assert.equal(bad[0].cfg.outlets.length, 1); assert.equal(bad[0].cfg.outlets[0].d, 16); assert.equal(bad[0].cfg.reserve, 8);
});
