// Solve a project file with the web app's calculation core and print the results as JSON.
// Used by tests/test_web_parity.py to check that JS and Python give the same answers.
//   node web/test/solve_cli.js project.json
const fs = require('fs');
const C = require('../src/calc.js');

const d = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const crit = Object.assign(C.DEFAULT_CRITERIA(), d.criteria || {});
crit.zeta = Object.assign(C.DEFAULT_CRITERIA().zeta, (d.criteria || {}).zeta || {});
const P = { name: d.name, supply_temp_c: d.supply_temp_c, return_temp_c: d.return_temp_c, criteria: crit, nodes: {}, segs: {} };
for (const n of d.network.nodes) P.nodes[n.id] = n;
for (const s of d.network.segments) P.segs[s.id] = s;
const R = C.solveNetwork(P);
const out = { ok: R.ok, issues: R.issues.map(i => i.k), index: R.index, pump_pa: R.pumpPa, flow_kg_s: R.flowKgS, segments: {}, terminals: {} };
for (const [id, r] of Object.entries(R.segs)) out.segments[id] = { size: r.size, v: r.v, r: r.r, zeta: r.zeta, dp: r.dp };
for (const [id, t] of Object.entries(R.terms)) out.terminals[id] = { path_pa: t.pathPa, excess_pa: t.excess };
process.stdout.write(JSON.stringify(out));
