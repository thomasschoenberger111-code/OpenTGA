import test from 'node:test'; import assert from 'node:assert/strict'; import { toArch, polyArea } from '../ifc/arch.js';
// a small house 6 x 4 m from boxes, turned by 10° and standing 50 m above zero: two rooms, one door, one window
const R = 10 * Math.PI / 180, turn = (x, y) => [x * Math.cos(R) - y * Math.sin(R), x * Math.sin(R) + y * Math.cos(R)];
function box(x0, y0, z0, x1, y1, z1) { const pos = [], idx = []; for (const z of [z0, z1]) for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) pos.push(...turn(x, y), z + 50); const q = (a, b, c, d) => idx.push(a, b, c, a, c, d); q(3, 2, 1, 0); q(4, 5, 6, 7); q(0, 1, 5, 4); q(1, 2, 6, 5); q(2, 3, 7, 6); q(3, 0, 4, 7); return { col: [1, 1, 1, 1], pos: new Float32Array(pos), idx: new Uint32Array(idx) }; }
const it = (kind, name, ...b) => ({ kind, name, type: '', parts: b.map(q => box(...q)), props: {} }), T = 0.3;
const raw = () => ({ name: 'Haus', storeys: [{ name: 'EG', z: 0, za: 50 }], items: [
  it('slab', 'Boden', [-0.1, -0.1, -0.3, 6.1, 4.1, 0]),
  it('wall', 'S', [0, 0, 0, 1, T, 2.8], [1, 0, 0, 2.5, T, 0.9], [1, 0, 2.2, 2.5, T, 2.8], [2.5, 0, 0, 6, T, 2.8]), it('wall', 'N', [0, 4 - T, 0, 6, 4, 2.8]), it('wall', 'W', [0, T, 0, T, 4 - T, 2.8]), it('wall', 'O', [6 - T, T, 0, 6, 4 - T, 2.8]),
  it('wall', 'innen', [3, T, 0, 3.1, 1, 2.8], [3, 1, 2.1, 3.1, 1.9, 2.8], [3, 1.9, 0, 3.1, 4 - T, 2.8]),
  it('proxy', 'Heizkörper 1', [1.2, T + 0.02, 0.15, 2.2, T + 0.12, 0.65]), it('proxy', 'Heizkörper 1', [1.2, T + 0.02, 0.15, 2.2, T + 0.12, 0.65])] });
test('IFC model: rooms, openings, devices and level come out as built', () => {
  const a = toArch(raw(), {}); assert.equal(a.levels.length, 1); assert.ok(Math.abs(a.T.rot + 10) < 0.05, String(a.T.rot)); assert.equal(a.T.z0, 50);
  assert.equal(a.rooms.length, 2); const [l, r] = [...a.rooms].sort((p, q) => p.x - q.x); assert.ok(Math.abs(l.A - 2.7 * 3.4) < 0.25, String(l.A)); assert.ok(Math.abs(r.A - 2.6 * 3.4) < 0.25, String(r.A));
  assert.ok(Math.abs(Math.abs(polyArea(l.poly.reduce((s, v, i) => (i % 2 ? s[s.length - 1].push(v) : s.push([v]), s), []))) / 1e6 - l.A) < 0.25);
  const w = a.openings.find(o => o.ext), d = a.openings.find(o => !o.ext); assert.equal(a.openings.length, 2); assert.equal(w.k, 'window'); assert.ok(Math.abs(w.w - 1500) <= 40 && Math.abs(w.sill - 900) < 2 && Math.abs(w.head - 2200) < 2); assert.equal(d.k, 'door'); assert.ok(Math.abs(d.w - 900) <= 40 && Math.abs(d.head - 2100) < 2);
  assert.ok(Math.abs(l.win - 1.5 * 1.3) < 0.08); assert.equal(a.devs.length, 1); assert.equal(a.dup, 1); assert.equal(a.devs[0].room, l.id); assert.ok(Math.abs(a.devs[0].w - 1000) < 5);
});
test('a file without walls is refused', () => { assert.throws(() => toArch({ name: '', storeys: [], items: [it('slab', 'x', [0, 0, 0, 1, 1, 1])] }), /nowall/); });
