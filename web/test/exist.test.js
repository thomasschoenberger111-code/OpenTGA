// existing building: wall pieces between openings, even-odd filling, checked import of the data
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '../src/existui.js'), 'utf8');
const X = new Function('num', 'clamp', 'arch', src.split('// ---------- plan')[0].replace(/^function setPhase[\s\S]*?\n/m, '') + src.slice(src.indexOf('/** even-odd filling of rings'), src.indexOf('/** which list of exMesh')) + ';return { sanitizeEx, exWallRuns, exFill };')((v, d = 0) => (Number.isFinite(+v) ? +v : d), (v, a, b) => Math.min(b, Math.max(a, v)), () => null);
test('a wall is cut at its doors', () => {
  const { L, r } = X.exWallRuns({ p: [0, 0, 6000, 0], o: [[1000, 1900, 'd', 1, 1], [5000, 6000, 'p', 0, 0]] });
  assert.equal(L, 6000); assert.deepEqual(r, [[0, 1000], [1900, 5000]]);
});
test('the filled area of a ring with a hole is right', () => {
  let A = 0; X.exFill([[0, 0, 4000, 0, 4000, 3000, 0, 3000], [1000, 1000, 2000, 1000, 2000, 2000, 1000, 2000]], (p, q, r, s) => { const P = [p, q, r, s]; A += Math.abs(P.reduce((x, a, i) => { const b = P[(i + 1) % 4]; return x + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2; });
  assert.ok(Math.abs(A - 11e6) < 1);
});
test('broken entries of a file are dropped', () => {
  const x = X.sanitizeEx({ it: [{ y: 'hv', k: 'p', lv: 0, p: [0, 0, 0, 1, 1, 1], d: 15 }, { y: 'zz', k: 'p' }, { y: 'hr', k: 'p', p: [0, 0] }, { y: 'ab', k: 'd', p: [[0, 0, 1]] }, null], wall: [{ p: [0, 0] }], um: [{ lv: 0, neu: [[1, 2, 3]], ab: [[1, 2, 3, 4]] }] });
  assert.equal(x.it.length, 1); assert.equal(x.wall.length, 0); assert.equal(x.um[0].neu.length, 0); assert.equal(x.um[0].ab.length, 1); assert.equal(X.sanitizeEx(null), null);
});
