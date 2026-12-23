// A building on a raster: every storey is a field of square cells. Rooms are painted onto cells, walls and doors stand on the edges between
// cells. The simulation, the 3D picture and the import of foreign models all use this same form.
import { USE, CONS, SLAB, SLAB_KEYS, clamp } from './base.js';

export function newBuilding({ name, c, nx, ny, M, st, ox = 0, oy = 0 }) {
  const ns = st.length, A = nx * ny, N = A * ns;
  st.forEach((q, i) => { q.i = i; q.H ??= q.h - .28; });
  return { name, c, nx, ny, ns, M, ox, oy, A, N, st, room: new Int32Array(N), rooms: [{ i: 0, use: 'none', out: 1, n: { de: 'außen', ru: 'снаружи', en: 'outside' } }],
    up: new Uint8Array(N), slab: new Uint8Array(A * (ns + 1)), fuel: new Float32Array(N), ex: new Int32Array(N), ey: new Int32Array(N),
    tx: new Uint8Array(N), ty: new Uint8Array(N), gx: new Int32Array(N), gy: new Int32Array(N), doorSpec: [null],
    panels: [null], cols: [], stairs: [], lifts: [], furn: [], tga: [], heads: [], dets: [], ground: 0 };
}
export const wx = (B, x) => B.ox + (x - B.M) * B.c, wy = (B, y) => B.oy + (y - B.M) * B.c;
export const cellAt = (B, X, Y) => [Math.floor((X - B.ox) / B.c + B.M), Math.floor((Y - B.oy) / B.c + B.M)];

/** paint a room onto cells x0..x1, y0..y1 (without margin) of storey s */
export function paint(B, s, use, x0, y0, x1, y1, o = {}) {
  const r = o.into || { i: B.rooms.length, s, use, x0, y0, x1, y1, n: o.n || USE[use].n, door: o.door ?? 'auto', nd: o.nd, unit: o.unit, tag: o.tag, wall: o.wall, q: o.q, fur: o.fur };
  if (!o.into) B.rooms.push(r);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const X = x + B.M, Y = y + B.M; if (X > 0 && Y > 0 && X < B.nx - 1 && Y < B.ny - 1) B.room[s * B.A + Y * B.nx + X] = r.i; }
  return r;
}
const OPENINGS = { void: 1, stair: 1, lift: 1, shaft: 1 };

/** walls from the rule, doors, then panels of at most `len` cells */
export function buildWalls(B, rule, doorRule, len = 3) {
  const { nx, ny, A, ns, M, room, rooms, tx, ty } = B, tid = t => t ? CONS[t].i + 1 : 0;
  B.lbx ??= new Uint8Array(B.N); B.lby ??= new Uint8Array(B.N);
  for (let s = 0; s < ns; s++) for (let y = 1; y < ny; y++) for (let x = 1; x < nx; x++) {
    const i = s * A + y * nx + x, r = room[i];
    for (const [q, T, L, d] of [[room[i - 1], tx, B.lbx, 0], [room[i - nx], ty, B.lby, 1]]) if (q !== r) {
      const w = rule(rooms[q], rooms[r], s, d, x - M, y - M);
      if (w) { T[i] = tid(w.t); L[i] = w.lb ? 1 : 0; }
    }
  }
  // edges of every room, grouped to straight runs with one neighbour
  const runs = B.runs = new Map();
  const add = (r, q, s, d, l, a) => { const k = r; let v = runs.get(k); if (!v) runs.set(k, v = []); const e = v[v.length - 1]; if (e && e.q === q && e.d === d && e.l === l && e.b === a) e.b++; else v.push({ r, q, s, d, l, a, b: a + 1 }); };
  for (let s = 0; s < ns; s++) {
    for (let x = 1; x < nx; x++) for (let y = 1; y < ny; y++) { const i = s * A + y * nx + x, a = room[i - 1], b = room[i]; if (a !== b) { if (a) add(a, b, s, 0, x, y); if (b) add(b, a, s, 0, x, y); } }
    for (let y = 1; y < ny; y++) for (let x = 1; x < nx; x++) { const i = s * A + y * nx + x, a = room[i - nx], b = room[i]; if (a !== b) { if (a) add(a, b, s, 1, y, x); if (b) add(b, a, s, 1, y, x); } }
  }
  for (const r of rooms) if (r.i) { r.area = 0; r.cells = 0; }
  for (let i = 0; i < B.N; i++) if (room[i]) { const r = rooms[room[i]]; r.cells++; r.area += B.c * B.c; }
  // doors
  for (const r of rooms) {
    if (!r.i || !r.cells || r.door === 'none' || OPENINGS[r.use] && r.door === 'auto') continue;
    const cand = (runs.get(r.i) || []).map(e => ({ ...e, o: doorRule(r, rooms[e.q], e) })).filter(e => e.o && e.o.t).map(e => ({ ...e, L: e.b - e.a, sc: (e.o.rank ?? 1) * 100 + Math.min(20, e.b - e.a) })).sort((p, q) => q.sc - p.sc);
    if (!cand.length) { if (!r.linked) r.nodoor = 1; continue; }
    const want = r.nd ?? (r.area > 160 ? 2 : 1), top = cand[0], put = (e, f) => { const w = Math.min(e.o.w || 1, e.L); placeDoor(B, e.s, e.d, e.l, clamp(Math.round(e.a + e.L * f - w / 2), e.a, e.b - w), w, e.o, e.a, e.b); };
    if (want > 1 && top.L > 9) for (let k = 0; k < want; k++) put(top, (k + .5) / want);
    else for (const e of cand.slice(0, want)) if (e === top || (e.o.rank ?? 1) >= (top.o.rank ?? 1) - 1) put(e, .5);
  }
  return B;
}
/** put a door of w cells onto an edge; moved sideways when a column stands in the way */
export function placeDoor(B, s, d, l, a, w, o, lo = a, hi = a + w) {
  const { nx, A, M } = B, G = B.colGrid, near = v => G && (((v - M) % G) + G) % G === 0 && (((l - M) % G) + G) % G === 0;
  if (G && w < 3) for (const k of [0, 1, -1, 2, -2]) { const v = a + k; if (v < lo || v + w > hi) continue; let bad = 0; for (let e = v; e <= v + w; e++) if (near(e)) bad = 1; if (!bad) { a = v; break; } }
  const id = B.doorSpec.push({ ...o, s }) - 1;
  for (let k = a; k < a + w; k++) { const i = s * A + (d ? l * nx + k : k * nx + l); (d ? B.ty : B.tx)[i] = CONS[o.t].i + 1; (d ? B.gy : B.gx)[i] = id; }
  return id;
}
/** panels: straight pieces of wall with one construction and one pair of rooms */
export function buildPanels(B, len = 3) {
  const { nx, ny, A, ns, M, room } = B, keys = Object.keys(CONS);
  for (let s = 0; s < ns; s++) for (const d of [0, 1]) {
    const T = d ? B.ty : B.tx, G = d ? B.gy : B.gx, E = d ? B.ey : B.ex, L = d ? B.lby : B.lbx, n1 = d ? ny : nx, n2 = d ? nx : ny;
    for (let l = 1; l < n1; l++) { let p = null;
      for (let k = 0; k < n2; k++) {
        const i = s * A + (d ? l * nx + k : k * nx + l), t = T[i]; if (!t) { p = null; continue; }
        const ra = room[i - (d ? nx : 1)], rb = room[i], g = G[i];
        if (!p || p._t !== t || p.ra !== ra || p.rb !== rb || p.g !== g || (!g && (k - M) % len === 0)) {
          const c = CONS[keys[t - 1]], q = g ? B.doorSpec[g] : null;
          p = { i: B.panels.length, _t: t, t: c.id, k: c.k, s, d, l, a: k, b: k, ra, rb, g, lb: c.lb && L ? L[i] : 0, open: q?.open ?? 0, hold: q?.hold ? 1 : 0, ext: !ra || !rb ? 1 : 0 };
          B.panels.push(p);
        }
        p.b = k + 1; E[i] = p.i;
      }
    }
  }
  return B;
}
/** floors: which cells have a floor below, where storeys are open to each other, what the roof is */
export function buildSlabs(B, type = () => 'rc28') {
  const { A, ns, room, rooms } = B, id = k => SLAB[k].i + 1;
  for (let s = 0; s <= ns; s++) for (let j = 0; j < A; j++) {
    const a = s < ns ? rooms[room[s * A + j]] : rooms[0], b = s ? rooms[room[(s - 1) * A + j]] : rooms[0];
    if (!a.i && !b.i) continue;
    if (s && a.i && b.i && OPENINGS[a.use] && !a.floor) { B.up[(s - 1) * A + j] = 1; continue; }
    B.slab[s * A + j] = id(type(s, a, b, j));
  }
  return B;
}
/** the used rectangle of every storey with a rim of outside cells */
export function buildRects(B, rim = 2) {
  for (const q of B.st) { let a = 1e9, b = 1e9, c = -1, d = -1; for (let y = 0; y < B.ny; y++) for (let x = 0; x < B.nx; x++) if (B.room[q.i * B.A + y * B.nx + x]) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; }
    if (c < 0) { q.x0 = q.y0 = 1; q.x1 = q.y1 = 2; } else { q.x0 = Math.max(1, a - rim); q.y0 = Math.max(1, b - rim); q.x1 = Math.min(B.nx - 1, c + 1 + rim); q.y1 = Math.min(B.ny - 1, d + 1 + rim); } }
  return B;
}
export function setFuel(B) { for (let i = 0; i < B.N; i++) { const r = B.rooms[B.room[i]]; if (r.i) B.fuel[i] = r.q ?? USE[r.use].q; } return B; }
