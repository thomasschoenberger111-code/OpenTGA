// Distances and intersections: a pipe is an axis with a radius, a building element one or more prisms (outline in plan, from z0 to z1). All in mm.
'use strict';
const V = { add: (a, b, f = 1) => a.map((x, i) => x + b[i] * f), sub: (a, b) => a.map((x, i) => x - b[i]), dot: (a, b) => a.reduce((s, x, i) => s + x * b[i], 0), len: a => Math.hypot(...a) }, kl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), EPS = 1e-7;
const lerp = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);

/** shortest connection of two segments: { d, p, q } */
function segSeg(a, b, c, e) {
  const u = V.sub(b, a), v = V.sub(e, c), w = V.sub(a, c), A = V.dot(u, u), B = V.dot(u, v), C = V.dot(v, v), D = V.dot(u, w), E = V.dot(v, w), N = A * C - B * B; let s, t;
  if (A < EPS && C < EPS) { s = t = 0; } else if (A < EPS) { s = 0; t = kl(E / C); } else if (C < EPS) { t = 0; s = kl(-D / A); } else { s = N > EPS * A * C ? kl((B * E - C * D) / N) : 0; t = (B * s + E) / C; if (t < 0) { t = 0; s = kl(-D / A); } else if (t > 1) { t = 1; s = kl((B - D) / A); } }
  const p = lerp(a, b, s), q = lerp(c, e, t); return { d: V.len(V.sub(p, q)), p, q };
}
/** point in outline (any winding, no holes) */
function innen(P, x, y) { let r = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) r = !r; } return r; }
const imPrisma = (K, p) => p[2] > K.z[0] && p[2] < K.z[1] && innen(K.polygon, p[0], p[1]);
/** parts of the segment a–b inside a prism, as parameters [[t0, t1] …] */
function imKoerper(K, a, b) {
  const T = [0, 1], d = V.sub(b, a), P = K.polygon; for (const z of K.z) if (Math.abs(d[2]) > EPS) T.push((z - a[2]) / d[2]);
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const ex = P[i][0] - P[j][0], ey = P[i][1] - P[j][1], N = d[0] * ey - d[1] * ex; if (Math.abs(N) < EPS) continue; const wx = P[j][0] - a[0], wy = P[j][1] - a[1], t = (wx * ey - wy * ex) / N, s = (wx * d[1] - wy * d[0]) / N; if (s >= -EPS && s <= 1 + EPS) T.push(t); }
  const S = T.filter(t => t >= 0 && t <= 1).sort((x, y) => x - y), R = []; for (let i = 1; i < S.length; i++) { if (S[i] - S[i - 1] < 1e-9) continue; if (!imPrisma(K, lerp(a, b, (S[i] + S[i - 1]) / 2))) continue; const l = R[R.length - 1]; if (l && Math.abs(l[1] - S[i - 1]) < 1e-9) l[1] = S[i]; else R.push([S[i - 1], S[i]]); } return R;
}
const vereint = R => { const S = R.map(r => [...r]).sort((a, b) => a[0] - b[0]), O = []; for (const r of S) { const l = O[O.length - 1]; if (l && r[0] <= l[1] + 1e-6) l[1] = Math.max(l[1], r[1]); else O.push(r); } return O; };
/** distance of the segment a–b to a prism (0 inside), with the point on the axis */
function abstand(K, a, b) {
  if (imKoerper(K, a, b).length) return { d: 0, p: a }; let best = { d: Infinity, p: a }; const nimm = (d, p) => { if (d < best.d) best = { d, p }; }, P = K.polygon, [z0, z1] = K.z;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const A = P[j], B = P[i]; for (const [u, v] of [[[...A, z0], [...B, z0]], [[...A, z1], [...B, z1]], [[...A, z0], [...A, z1]]]) { const r = segSeg(a, b, u, v); nimm(r.d, r.p); }
    const ex = B[0] - A[0], ey = B[1] - A[1], L = Math.hypot(ex, ey); if (L < EPS) continue; for (const p of [a, b]) { const s = ((p[0] - A[0]) * ex + (p[1] - A[1]) * ey) / L; if (s >= 0 && s <= L && p[2] >= z0 && p[2] <= z1) nimm(Math.abs((p[0] - A[0]) * ey - (p[1] - A[1]) * ex) / L, p); }
  }
  for (const p of [a, b]) if (innen(P, p[0], p[1])) nimm(p[2] > z1 ? p[2] - z1 : z0 - p[2], p); return best;
}
/** smallest rectangle around an outline: { dicke, laenge, normale } (normale = direction across) */
function rechteck(P) {
  let best = null; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const ex = P[i][0] - P[j][0], ey = P[i][1] - P[j][1], L = Math.hypot(ex, ey); if (L < 1) continue; const u = [ex / L, ey / L], n = [-u[1], u[0]], su = P.map(p => V.dot(p, u)), sn = P.map(p => V.dot(p, n)), a = Math.max(...su) - Math.min(...su), b = Math.max(...sn) - Math.min(...sn); if (!best || a * b < best.f) best = a >= b ? { f: a * b, dicke: b, laenge: a, normale: n, laengs: u } : { f: a * b, dicke: a, laenge: b, normale: u, laengs: n }; } return best;
}
/** two unit vectors across an axis direction */
function quer(e) { const h = Math.abs(e[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], k = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], u = k(e, h), l = V.len(u), U = u.map(x => x / l); return [U, k(e, U)]; }
const huelle = (pts, r = 0) => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const p of pts) for (let i = 0; i < 3; i++) { if (p[i] - r < lo[i]) lo[i] = p[i] - r; if (p[i] + r > hi[i]) hi[i] = p[i] + r; } return [lo, hi]; }, trifft = (A, B, f = 0) => [0, 1, 2].every(i => A[0][i] <= B[1][i] + f && B[0][i] <= A[1][i] + f);
module.exports = { V, lerp, segSeg, innen, imPrisma, imKoerper, vereint, abstand, rechteck, quer, huelle, trifft };
