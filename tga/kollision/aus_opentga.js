// Building elements and existing lines from a project of the program (field archData, made by the IFC import). Reads only; the import itself is not touched.
'use strict';
const K = require('./koerper.js');
const dec = s => { if (typeof Buffer === 'undefined') { const q = atob(s), u = new Uint8Array(q.length); for (let i = 0; i < q.length; i++) u[i] = q.charCodeAt(i); return new Uint16Array(u.buffer, 0, u.length >> 1); } const b = Buffer.from(s, 'base64'); return new Uint16Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.byteLength & ~1))); };
const IFC = { wall: 'IfcWall', slab: 'IfcSlab', roof: 'IfcSlab', beam: 'IfcBeam', column: 'IfcColumn' };
/** outline of every wall, slab, beam and column from its triangles: all faces that look up, from the lowest to the highest point of the element */
function bauteile(a, { entpacken = dec } = {}) {
  const [q, ox, oy, oz] = a.q, tri = new Map(); for (const m of a.mesh) { if (!IFC[m.k]) continue; const v = entpacken(m.v), I = entpacken(m.i), p = i => [ox + v[i * 3] * q, oy + v[i * 3 + 1] * q, oz + v[i * 3 + 2] * q]; const n = Math.floor(I.length / 3); for (let k = 0; k < m.e.length; k += 2) { const el = m.e[k], von = m.e[k + 1], bis = k + 3 < m.e.length ? m.e[k + 3] : n, L = tri.get(el) || []; for (let t = von; t < bis; t++) L.push([p(I[t * 3]), p(I[t * 3 + 1]), p(I[t * 3 + 2])]); tri.set(el, L); } }
  const out = [], ohne = []; for (const [i, T] of tri) {
    const e = a.els[i]; if (!e || !IFC[e.k]) continue; const zs = T.flatMap(t => t.map(p => p[2])), z0 = Math.min(...zs), z1 = Math.max(...zs), auf = [], F = ([A, B, C]) => (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); let schraeg = false;
    for (const t of T) { const u = K.V.sub(t[1], t[0]), v = K.V.sub(t[2], t[0]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n); if (l < 1) continue; const nz = n[2] / l; if (Math.abs(nz) > 0.02 && Math.abs(nz) < 0.98 && l > 2e4) schraeg = true; if (nz > 0.7 && Math.abs(F(t)) > 10) auf.push(t.map(p => [p[0], p[1]])); }
    if (!auf.length) { ohne.push(e.g); continue; } const name = [e.f, e.n].filter(Boolean).join(' '), pr = auf.map(polygon => ({ polygon, z: [z0, z1] })); out.push({ id: e.g || `el${i}`, name, ifc: IFC[e.k], prismen: pr, feuerwiderstand: e.p?.FireRating, schraeg, geschoss: e.lv });
  }
  return { bauteile: out, ohne };
}
/** doors and windows are openings a line may use; the outline is deeper than the wall so that only width and height count */
const oeffnungen = a => (a.openings || []).map((o, i) => { const z = (a.levels[o.lv]?.elev || 0), c = Math.cos(o.a), s = Math.sin(o.a), w = o.w / 2, d = o.d; return { id: `${o.k}-${i}`, bauteil: null, polygon: [[-w, -d], [w, -d], [w, d], [-w, d]].map(([x, y]) => [o.x + x * c - y * s, o.y + x * s + y * c]), z: [z + o.sill, z + o.head] }; });
const SYS = { hv: 'HZ-VL', hr: 'HZ-RL', kw: 'TW-K', ww: 'TW-W', wz: 'TW-Z', sw: 'SW', rw: 'RW', gas: 'GAS' };
/** pipes of the recorded existing services: measured on the plan, without a library part, without insulation, material unknown */
const linien = a => (a.ex?.it || []).filter(i => i.k === 'p' && SYS[i.y]).map((i, n) => ({ id: `${i.y}-${n}`, system: SYS[i.y], achse: [i.p.slice(0, 3), i.p.slice(3, 6)], da: i.d, r: i.d / 2, art: 'rohr', brennbar: undefined, daemmung: null, detail: null, sicher: i.ok }));
/** recorded lines have no list of joints: same system and an end at the other line counts as joined */
function stoss(a, b) { if (a.system !== b.system) return false; const nah = (p, L, r) => K.segSeg(p, p, L.achse[0], L.achse[L.achse.length - 1]).d <= r; const r = a.r + b.r; return [a.achse[0], a.achse[a.achse.length - 1]].some(p => nah(p, b, r)) || [b.achse[0], b.achse[b.achse.length - 1]].some(p => nah(p, a, r)); }
module.exports = { bauteile, oeffnungen, linien, stoss, SYS };
