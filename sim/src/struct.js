// The supporting structure: floors as a lattice, columns and bearing walls as springs down to the raft on the ground.
// Every node has one unknown, its settlement. Loads are carried to the ground by a conjugate gradient solver; hot members lose strength,
// overloaded ones fail, the load looks for another way – or that part of the building falls, floor onto floor.
import { USE, CONS, SLAB, SLAB_KEYS, COL, isoMinutes, isoEnergy, SIGMA, iso834, clamp } from './base.js';
import { heatSteel, tConcrete, a500, kySteel, kERebar } from './thermo.js';

const FCK = 50, FYK = 500, EC = 33e6, LINK = { rc28: 6500, rc22: 3600, raft: 3e6, comp: 5500, wood: 1500, glassroof: 2600 };
/** capacity of a column in case of fire (kN); te = minutes of standard fire so far, Ts = steel temperature */
export function colCap(q, te = 0, Ts = 20) {
  const k = COL[q.t].k, b = q.b * 1000; if (k === 'rc') { const a = a500(te), bi = Math.max(0, b - 2 * a), core = COL[q.t].core ? .06 : 0, ks = kERebar(tConcrete(45, te)); return .9 * (1 - .9 * Math.min(1, 2 * a / Math.max(b, 1))) * (bi * bi * .85 * (q.fck || FCK) + b * b * .02 * FYK * ks + core * b * b * 355 * kySteel(tConcrete(b * .28, te))) / 1000; }
  if (k === 'steel') return .8 * q.As * 355 * kySteel(Ts) / 1000; const c = Math.max(0, b - 2 * (te > 0 ? .7 * te + 7 : 0)); return .7 * c * c * 26 / 1000;
}
/** minutes a column carries load N under the standard fire */
export function colLife(q, N) { if (COL[q.t].k !== 'steel') { for (let t = 0; t < 400; t += 2) if (colCap(q, t) < N) return t; return 400; } let T = 20; const c = COL[q.t]; for (let t = 0; t < 400; t += 1 / 6) { T = heatSteel(T, iso834(t), 10, c.hp, c.prot); if (colCap(q, 0, T) < N) return Math.round(t); } return 400; }

export function createStruct(B, f, opt = {}) {
  const { nx, ny, ns, A, M, c, st, rooms, room, panels } = B, gs = opt.gs || B.gs || 2, off = M % gs, NX = Math.floor((nx - off) / gs) + 1, NY = Math.floor((ny - off) / gs) + 1, NL = ns + 1, P = NX * NY, NN = P * NL;
  const F64 = n => new Float64Array(n), id = (L, a, b) => (b * NX + a) * NL + L, a2 = (gs * c) ** 2, z = L => L < ns ? st[L].z : st[ns - 1].z + st[ns - 1].h;
  const load = F64(NN), extra = F64(NN), w = F64(NN), kv = F64(NN), kx = F64(NN), ky = F64(NN), soil = F64(NN), valid = new Uint8Array(NN), state = new Uint8Array(NN), drop = new Float32Array(NN), vel = new Float32Array(NN);
  const cap = F64(NN), cap0 = F64(NN), aw = F64(NN), Nv = F64(NN), N0 = F64(NN), Vx = F64(NN), Vy = F64(NN), cx = F64(NN), cy = F64(NN), tx = new Float32Array(NN).fill(1), sx = F64(NN).fill(1), sy = F64(NN).fill(1), ke = F64(NN), colAt = new Int32Array(NN).fill(-1), hot = new Float32Array(NN), wt = F64(NN), slabQ = F64(NN), dead = new Uint8Array(NN);
  const pan = new Uint8Array(NN), pt = new Uint8Array(NN);          // floor panel (a,b) at level L: share of cells 0..gs², type+1
  const ev = f.log;
  // ---- floors
  for (let L = 0; L <= ns; L++) for (let b = 0; b < NY - 1; b++) for (let a = 0; a < NX - 1; a++) { let n = 0, t = 0, q = 0; const I = id(L, a, b);
    for (let y = 0; y < gs; y++) for (let x = 0; x < gs; x++) { const j = (off + b * gs + y) * nx + off + a * gs + x, v = B.slab[L * A + j]; if (v) { n++; t = v; const s = SLAB[SLAB_KEYS[v - 1]], u = L < ns ? USE[rooms[room[L * A + j]].use] : null, inside = L < ns && room[L * A + j]; q += (L ? s.w : 0) + (inside ? 1.6 + u.g * u.psi : s.glass ? .4 : 1.5); } }
    if (n * 2 >= gs * gs) { pan[I] = n; pt[I] = t; slabQ[I] = q * c * c; for (const J of [I, id(L, a + 1, b), id(L, a, b + 1), id(L, a + 1, b + 1)]) { valid[J] = 1; load[J] += q * c * c / 4; } } }
  const kind = (L, a, b) => { const v = pt[id(L, a, b)]; return v ? SLAB_KEYS[v - 1] : null; };
  const isP = (L, a, b) => a >= 0 && b >= 0 && a < NX - 1 && b < NY - 1 && pan[id(L, a, b)] > 0;
  for (let L = 0; L <= ns; L++) for (let b = 0; b < NY; b++) for (let a = 0; a < NX; a++) { const I = id(L, a, b); if (!valid[I]) continue;
    // parts without a cellar stand on the ground
    if (L && L <= (B.ground ?? 0) && !soil[I]) { let k = 0; for (const [u, v] of [[a - 1, b - 1], [a, b - 1], [a - 1, b], [a, b]]) if (isP(L, u, v)) { const j = (L - 1) * A + (off + v * gs + (gs >> 1)) * nx + off + u * gs + (gs >> 1); if (!room[j]) k++; } if (k) soil[I] = 45000 * a2 * k / 4; }
    for (const [K, p, q, da] of [[kx, [a, b - 1], [a, b], 1], [ky, [a - 1, b], [a, b], 0]]) { let k = 0; for (const e of [p, q]) if (isP(L, ...e)) k += LINK[kind(L, ...e)] / 2; K[I] = k; } if (!L) soil[I] = 45000 * a2 * (isP(0, a - 1, b - 1) + isP(0, a, b - 1) + isP(0, a - 1, b) + isP(0, a, b)) / 4; }
  // ---- columns and bearing walls stand on the nearest node that has a floor above
  const near = (s, x, y) => { let best = -1, bd = 1e9; const a0 = Math.round((x - off) / gs), b0 = Math.round((y - off) / gs); for (let r = 0; r <= 2 && best < 0; r++) for (let b = b0 - r; b <= b0 + r; b++) for (let a = a0 - r; a <= a0 + r; a++) if (a >= 0 && b >= 0 && a < NX && b < NY && valid[id(s, a, b)] && (valid[id(s + 1, a, b)])) { const d = (off + a * gs - x) ** 2 + (off + b * gs - y) ** 2; if (d < bd) { bd = d; best = id(s, a, b); } } return best; };
  for (const q of B.cols) { const n = near(q.s, q.x, q.y); q.n = n; if (n < 0) continue; colAt[n] = q.i; }
  const wallN = new Map(), panN = new Map(); for (const p of panels) if (p) { const con = CONS[p.t], H = con.low || st[p.s].H; for (let k = p.a; k < p.b; k++) { const x = p.d ? k + .5 : p.l, y = p.d ? p.l : k + .5, n = near(p.s, x, y), wgt = con.w * H * c; if (p.lb && n >= 0) { aw[n] += con.mm / 1000 * c * (con.id.startsWith('rc') ? 1 : con.id.startsWith('wood') || con.id === 'stud' ? .25 : .35); if (!wallN.has(n)) wallN.set(n, new Set()); wallN.get(n).add(p.i); if (!panN.has(p.i)) panN.set(p.i, new Set()); panN.get(p.i).add(n); } const a = clamp(Math.round((x - off) / gs), 0, NX - 1), b = clamp(Math.round((y - off) / gs), 0, NY - 1), J = id(p.s, a, b); if (valid[J]) { load[J] += wgt; wt[J] += wgt; } else if (n >= 0) load[n] += wgt; } }
  const stacks = []; for (let q = 0; q < P; q++) { let lo = -1, hi = -1; for (let L = 0; L < NL; L++) if (valid[q * NL + L]) { if (lo < 0) lo = L; hi = L; } if (lo >= 0) stacks.push([q, lo, hi]); }
  // ---- solver
  const r = F64(NN), z_ = F64(NN), p_ = F64(NN), Ap = F64(NN), dg = F64(NN), cp = F64(NN), dn = F64(NN); let iters = 0;
  const on = I => valid[I] && state[I] === 0;
  function assemble() {
    for (const [q, lo, hi] of stacks) for (let L = lo, I = q * NL + lo; L <= hi; L++, I++) { if (!on(I)) { dg[I] = 1; continue; } let d = soil[I] + 1e-3 + ke[I]; if (L > lo && on(I - 1)) d += kv[I - 1]; if (L < hi && on(I + 1)) d += kv[I]; const R = I + NL, U = I + NL * NX, Lf = I - NL, D_ = I - NL * NX; if (kx[I] && on(R)) d += kx[I] * sx[I]; if (Lf >= 0 && kx[Lf] && on(Lf)) d += kx[Lf] * sx[Lf]; if (ky[I] && on(U)) d += ky[I] * sy[I]; if (D_ >= 0 && ky[D_] && on(D_)) d += ky[D_] * sy[D_]; dg[I] = d; }
    for (const [q, lo, hi] of stacks) { let m = dg[q * NL + lo]; dn[q * NL + lo] = m; for (let I = q * NL + lo + 1; I <= q * NL + hi; I++) { const k = on(I) && on(I - 1) ? kv[I - 1] : 0; cp[I - 1] = k / m; m = dg[I] - k * k / m; dn[I] = m; } }
  }
  function mul(x, y) { for (let t = 0; t < stacks.length; t++) { const s = stacks[t], q = s[0] * NL; for (let I = q + s[1], e = q + s[2]; I <= e; I++) { if (state[I] || !valid[I]) { y[I] = x[I]; continue; } let v = dg[I] * x[I]; if (I > q + s[1] && !state[I - 1] && valid[I - 1]) v -= kv[I - 1] * x[I - 1]; if (I < e && !state[I + 1] && valid[I + 1]) v -= kv[I] * x[I + 1]; const R = I + NL, U = I + NL * NX, Lf = I - NL, D_ = I - NL * NX; if (kx[I] && !state[R] && valid[R]) v -= kx[I] * sx[I] * x[R]; if (Lf >= 0 && kx[Lf] && !state[Lf] && valid[Lf]) v -= kx[Lf] * sx[Lf] * x[Lf]; if (ky[I] && !state[U] && valid[U]) v -= ky[I] * sy[I] * x[U]; if (D_ >= 0 && ky[D_] && !state[D_] && valid[D_]) v -= ky[D_] * sy[D_] * x[D_]; y[I] = v; } } }
  function prec(x, y) { for (let t = 0; t < stacks.length; t++) { const s = stacks[t], q = s[0] * NL, lo = q + s[1], hi = q + s[2]; y[lo] = x[lo] / dn[lo]; for (let I = lo + 1; I <= hi; I++) y[I] = (x[I] + cp[I - 1] * dn[I - 1] * y[I - 1]) / dn[I]; for (let I = hi - 1; I >= lo; I--) y[I] += cp[I] * y[I + 1]; } }
  function solve(tol = 1e-5, max = 400) {
    assemble(); mul(w, Ap); let rz = 0, bb = 0; for (const [q, lo, hi] of stacks) for (let I = q * NL + lo; I <= q * NL + hi; I++) { const b = on(I) ? load[I] + extra[I] : 0; if (!on(I)) { w[I] = 0; r[I] = 0; continue; } r[I] = b - Ap[I]; bb += b * b; } prec(r, z_); for (let I = 0; I < NN; I++) { p_[I] = z_[I]; rz += r[I] * z_[I]; }
    let k = 0; for (; k < max; k++) { mul(p_, Ap); let pa = 0; for (let I = 0; I < NN; I++) pa += p_[I] * Ap[I]; if (!(pa > 0)) break; const al = rz / pa; let rr = 0; for (let I = 0; I < NN; I++) { w[I] += al * p_[I]; r[I] -= al * Ap[I]; rr += r[I] * r[I]; } if (rr < tol * tol * bb) break; prec(r, z_); let rn = 0; for (let I = 0; I < NN; I++) rn += r[I] * z_[I]; const be = rn / rz; rz = rn; for (let I = 0; I < NN; I++) p_[I] = z_[I] + be * p_[I]; }
    iters = k; forces(); return k;
  }
  function forces() { for (const [q, lo, hi] of stacks) for (let I = q * NL + lo; I <= q * NL + hi; I++) { Nv[I] = I < q * NL + hi && on(I) && on(I + 1) ? kv[I] * (w[I + 1] - w[I]) : 0; Vx[I] = kx[I] && on(I) && on(I + NL) ? kx[I] * sx[I] * (w[I] - w[I + NL]) : 0; Vy[I] = ky[I] && on(I) && on(I + NL * NX) ? ky[I] * sy[I] * (w[I] - w[I + NL * NX]) : 0; } }
  const stiff = n => { const L = n % NL, h = st[L].h, q = colAt[n] >= 0 ? B.cols[colAt[n]] : null; let k = aw[n] * EC / h; if (q && !q.gone) k += COL[q.t].k === 'steel' ? q.As * 1e-6 * 210e6 / h : q.b * q.b * EC * (COL[q.t].k === 'wood' ? .33 : 1) / h; return k; };
  // ---- sizes: first with equal members, then after the load
  for (const q of B.cols) { q.b = q.b || .6; q.As = 40000; q.gone = 0; q.te = 0; q.Ec = 0; q.T = 20; q.util = 0; }
  const setKv = () => { for (let n = 0; n < NN; n++) kv[n] = n % NL < ns && (aw[n] || colAt[n] >= 0) ? stiff(n) : 0; }; setKv();
  // parts without any support get one, so that foreign models stand at the beginning
  { const seen = flood(); let n = 0; for (let I = 0; I < NN; I++) if (valid[I] && !seen[I]) { ke[I] = 2e5; n++; } if (n) autoN = n; }
  var autoN = autoN || 0;
  solve(1e-5, 800);
  for (const q of B.cols) if (q.n >= 0) { const N = Math.max(150, Nv[q.n]), k = COL[q.t].k, nd = 1.45 * N * 1.05; if (!q.fix) { if (k === 'rc') { q.fck = st[q.s].z < 60 ? 50 : 35; q.b = clamp(Math.ceil(Math.sqrt(nd * 1000 / (.8 * (.85 * q.fck / 1.5 + .02 * 435 + (COL[q.t].core ? .06 * 323 : 0)))) / 50) * .05, .4, 2.2); } else if (k === 'steel') { q.As = Math.max(6000, nd * 1000 / (.8 * 355)); q.b = clamp(Math.ceil(Math.sqrt(q.As * 4.2) / 20) * .02, .2, 1); } else q.b = clamp(Math.ceil(Math.sqrt(nd * 1000 / (.6 * 15)) / 20) * .02, .16, 1); } }
  setKv(); solve(1e-6, 800);
  // parts of a foreign model that hang on almost nothing get a support as well; the sag at the beginning is not counted later
  for (let k = 0; k < 8; k++) { let n = 0; for (let I = 0; I < NN; I++) if (valid[I] && !soil[I] && !ke[I] && w[I] > .3) { ke[I] = 1e5; n++; } if (!n) break; autoN += n; solve(1e-6, 800); }
  const w0 = F64(NN); for (let I = 0; I < NN; I++) w0[I] = w[I];
  let total = 0; for (let I = 0; I < NN; I++) if (valid[I]) total += load[I];
  for (const q of B.cols) if (q.n >= 0) { q.N0 = q.N = Nv[q.n] * colShare(q.n); q.cap0 = Math.max(colCap(q), q.N0 * 1.9); q.scale = q.cap0 / colCap(q); q.R = colLife(q, q.N0 / q.scale); q.util = q.N0 / q.cap0; }
  function colShare(n) { const q = B.cols[colAt[n]]; if (!q || !aw[n]) return 1; const kc = COL[q.t].k === 'steel' ? q.As * 1e-6 * 210e6 : q.b * q.b * EC; return kc / (kc + aw[n] * EC); }
  for (let n = 0; n < NN; n++) { N0[n] = Nv[n]; cap0[n] = cap[n] = capOf(n, 1); if (N0[n] * 1.9 > cap0[n] && kv[n]) { aw[n] && (dead[n] = 0); cap0[n] = cap[n] = N0[n] * 2; } }
  function capOf(n) { let v = 0; if (aw[n]) v += aw[n] * FCK * .55 * 1000 * (wallLoss(n)); const q = colAt[n] >= 0 ? B.cols[colAt[n]] : null; if (q && !q.gone) v += colCap(q, q.te, q.T) * (q.scale || 1); return v; }
  function wallLoss(n) { const S = wallN.get(n); if (!S) return 1; let e = 0, k = 0, bad = 0, all = 0; for (const i of S) { all++; if (f.pst[i] === 3 && !/^rc/.test(panels[i].t)) bad++; const t = CONS[panels[i].t].mm, a = a500(isoMinutes(f.pE0[i])) + a500(isoMinutes(f.pE1[i])); e += CONS[panels[i].t].id.startsWith('wood') || panels[i].t === 'stud' ? Math.max(0, 1 - f.used(i) / Math.max(20, CONS[panels[i].t].fr)) : Math.max(0, t - a) / t; k++; } return e / k * (1 - bad / all); }
  // strength of the floors: 2.8 times the largest normal force nearby
  { const m = F64(NN), R = Math.max(1, Math.round(7.2 / (gs * c))); for (const [q, lo, hi] of stacks) { const a = q % NX, b = (q / NX) | 0; for (let L = lo; L <= hi; L++) { let v = 0; for (let y = Math.max(0, b - R); y <= Math.min(NY - 1, b + R); y++) for (let x = Math.max(0, a - R); x <= Math.min(NX - 1, a + R); x++) { const J = id(L, x, y); v = Math.max(v, Math.abs(Vx[J]), Math.abs(Vy[J])); } m[q * NL + L] = v; } } for (let I = 0; I < NN; I++) { cx[I] = kx[I] ? 2.8 * Math.max(m[I], 30) * (I % NL ? 1 : 50) : 0; cy[I] = ky[I] ? 2.8 * Math.max(m[I], 30) * (I % NL ? 1 : 50) : 0; } }
  function flood() { const seen = new Uint8Array(NN), q = []; for (let I = 0; I < NN; I++) if (on(I) && (soil[I] || ke[I])) { seen[I] = 1; q.push(I); } while (q.length) { const I = q.pop(), L = I % NL; const go = J => { if (J >= 0 && J < NN && on(J) && !seen[J]) { seen[J] = 1; q.push(J); } }; if (L < ns && kv[I]) go(I + 1); if (L > 0 && kv[I - 1]) go(I - 1); if (kx[I]) go(I + NL); if (I >= NL && kx[I - NL]) go(I - NL); if (ky[I]) go(I + NL * NX); if (I >= NL * NX && ky[I - NL * NX]) go(I - NL * NX); } return seen; }

  // ---------------------------------------------------------------- course of the fire
  let since = 0, busy = 0, falling = [], nFallen = 0, nCol = 0, changed = 0, hits = {}, tNow = 0, gone = 0, area = 0, firstFall = 0; const nodeCells = (I, fn) => { const L = I % NL, q = (I / NL) | 0, a = q % NX, b = (q / NX) | 0, x0 = off + a * gs, y0 = off + b * gs, h = gs / 2; for (let y = Math.max(1, Math.floor(y0 - h)); y < Math.min(ny - 1, y0 + h); y++) for (let x = Math.max(1, Math.floor(x0 - h)); x < Math.min(nx - 1, x0 + h); x++) fn(L * A + y * nx + x, x, y, L); };
  /** heating of columns and floors in the storeys with fire */
  function heat(h) {
    for (const q of B.cols) { if (q.gone || q.n < 0 || !f.act[q.s] && q.T < 30) continue; let T = 20, fl = 0; const j = q.s * A + Math.round(q.y) * nx + Math.round(q.x); for (const i of [j, j - 1, j - nx, j - nx - 1]) if (room[i]) { if (f.D[i] > .4) T = Math.max(T, f.temp(i)); if (f.Q[i] > 60) fl = Math.max(fl, 850); } T = Math.max(T, fl); if (T < 60 && q.T < 30 && !q.Ec) continue; q.Tg = T; const c_ = COL[q.t]; if (c_.k === 'steel') q.T = heatSteel(q.T, T, h, c_.hp, c_.prot); else { q.Ec += T > 80 ? SIGMA * (T + 273.15) ** 4 * h / 1000 : 0; const te = isoMinutes(q.Ec); q.rate = (te - q.te) / h * 60; q.te = te; q.T = tConcrete(45, te); } }
    for (const [q, lo, hi] of stacks) for (let L = Math.max(1, lo), I = q * NL + L; L <= hi; L++, I++) { if (!f.act[L - 1] || !pan[I] || !on(I)) continue; const a = q % NX, b = (q / NX) | 0; let e = 0, n = 0, T = 0; for (let y = 0; y < gs; y++) for (let x = 0; x < gs; x++) { const i = (L - 1) * A + (off + b * gs + y) * nx + off + a * gs + x; e += f.Ec[i]; n++; if (f.D[i] > .3) T = Math.max(T, f.temp(i)); } e /= n; if (e < 100 && hot[I] < 30) continue; const s = SLAB[SLAB_KEYS[pt[I] - 1]], te = isoMinutes(e); if (s.k === 'rc') { tx[I] = Math.max(.02, kERebar(tConcrete(s.cover, te))); hot[I] = tConcrete(s.cover, te); } else if (s.k === 'steel') { hot[I] = heatSteel(hot[I] || 20, T, h, s.hp, s.id === 'comp' ? 0 : 0); tx[I] = Math.max(.02, kySteel(hot[I])); } else { hot[I] = T; tx[I] = Math.max(.02, 1 - te / 34); } }
  }
  const linkT = (I, dir) => { const L = I % NL; if (!L) return 1; const J = dir ? I - NL : I - NL * NX, u = pan[I] ? tx[I] : 1, v = J >= 0 && pan[J] ? tx[J] : u; return Math.min(1, (u + v) / 2); };
  function failCol(n, why) { const q = colAt[n] >= 0 ? B.cols[colAt[n]] : null; if (q && !q.gone) { q.gone = 1; q.tFail = tNow; nCol++; ev('col', { s: q.s, c: q.i, why, T: q.T, te: q.te, N: q.N }); } if (why !== 'cut' || !aw[n]) { if (aw[n]) { dead[n] = 1; ev('wallcol', { s: n % NL }); } kv[n] = 0; aw[n] = 0; } else kv[n] = stiff(n); changed = 1; }
  /** one look at the structure: solve, compare with the strength, let the most overloaded parts fail */
  function analyse() {
    for (let n = 0; n < NN; n++) if (kv[n]) { cap[n] = capOf(n) || cap0[n]; if (cap0[n] > 0 && cap[n] > cap0[n]) cap[n] = cap0[n]; }
    solve(1e-4, 300); const dyn = busy ? 1.15 : 1; let um = 0; const over = [];
    for (const [q, lo, hi] of stacks) for (let I = q * NL + lo; I < q * NL + hi; I++) if (kv[I] && on(I)) { const u = Nv[I] * dyn / Math.max(cap[I], 1); if (colAt[I] >= 0) { const k = B.cols[colAt[I]]; k.N = Nv[I] * colShare(I); k.cap = cap[I] * colShare(I); k.util = u; } if (u > 1) { over.push([u, I]); if (u > um) um = u; } }
    let n = 0; for (const [u, I] of over) if (u > .85 * um) { failCol(I, 'load'); n++; }
    // floors: plastic reserve, then tearing
    for (const [K, V, C, S, step] of [[kx, Vx, cx, sx, NL], [ky, Vy, cy, sy, NL * NX]]) for (let I = 0; I < NN; I++) if (K[I] && V[I]) { const c_ = C[I] * linkT(I, K === ky), v = Math.abs(V[I]) * dyn; if (v > c_) { const dw = Math.abs(w[I] - w[I + step]); S[I] *= Math.max(.15, c_ / v); if (dw > .28 * gs * c / 2.4 || S[I] < .02) { K[I] = 0; n++; } else if (v > c_ * 1.03) n++; } else if (S[I] < 1 && v < c_ * .6 && !busy) S[I] = Math.min(1, S[I] * 1.05); }
    const seen = flood(); let lost = 0; for (const [q, lo, hi] of stacks) for (let I = q * NL + lo; I <= q * NL + hi; I++) if (on(I) && (!seen[I] || w[I] - w0[I] > 1.2)) { loosen(I, 0); lost++; }
    if (lost && !firstFall) { firstFall = tNow; ev('collapse', { s: 0, n: lost }); }
    if (n || lost) { busy = Math.max(busy, 12); changed = 1; } return n + lost;
  }
  function loosen(I, v) { if (state[I] === 1) return; if (state[I] === 0) nFallen++; state[I] = 1; vel[I] = v; falling.push(I); w[I] = 0; extra[I] = 0; const base = I - I % NL; for (let l = I % NL + 1; l < NL; l++) { const J = base + l; if (!valid[J]) continue; if (state[J] === 0) break; if (state[J] === 2) { state[J] = 1; vel[J] = v; falling.push(J); } } }
  const debris = I => { const L = I % NL; return L ? .45 : .2; }, wgt = I => load[I] + extra[I];
  /** the fall: parts drop, hit the floor below and take it with them when its strength is not enough */
  function fall(h) {
    if (!falling.length) return; const keep = []; falling.sort((p, q) => (p % NL) - (q % NL));
    for (const I of falling) { if (state[I] !== 1) continue; vel[I] += 9.81 * .9 * h; drop[I] += vel[I] * h; const L = I % NL, base = I - L; let J = -1; for (let l = L - 1; l >= 0; l--) if (valid[base + l] && pan[base + l] || valid[base + l] && l < L) { J = base + l; break; }
      const zI = z(L) - drop[I], g0 = st[B.ground]?.z ?? 0, floorZ = J >= 0 ? z(J % NL) - drop[J] + debris(I) : g0 + .3; if (zI > floorZ) { keep.push(I); continue; }
      const m1 = load[I]; let K = J; while (K >= 0 && state[K] === 2) { K--; while (K >= base && !valid[K]) K--; if (K < base) K = -1; }
      if (J >= 0 && state[J] === 1) { const v = (vel[I] * m1 + vel[J] * load[J]) / (m1 + load[J]); vel[I] = vel[J] = v; drop[I] = z(L) - floorZ; keep.push(I); continue; }
      if (K >= 0 && K % NL > 0 && state[K] === 0) { const P = m1 * (1 + vel[I] * vel[I] / (2 * 9.81 * (K === J ? .35 : 1.2))) + extra[K] * 1.1, hold = (kv[K - 1] ? cap[K - 1] * 1.1 : 0) + cx[K] * linkT(K, 0) * (kx[K] ? 1 : 0) + (K >= NL && kx[K - NL] ? cx[K - NL] : 0) + cy[K] * linkT(K, 1) * (ky[K] ? 1 : 0) + (K >= NL * NX && ky[K - NL * NX] ? cy[K - NL * NX] : 0); if (P > hold) { const v = vel[I] * (m1 + extra[K]) / (m1 + extra[K] + load[K]); if (kv[K - 1]) failCol(K - 1, 'hit'); drop[I] = z(L) - floorZ; vel[I] = v; loosen(K, v); keep.push(I); busy = 12; changed = 1; hits[K % NL] = (hits[K % NL] || 0) + 1; if (hits[K % NL] === 1) ev('hit', { s: K % NL }); continue; } extra[K] += m1; }
      drop[I] = Math.max(0, z(L) - floorZ); vel[I] = 0; state[I] = 2; busy = Math.max(busy, 6); changed = 1; }
    falling = [...new Set(keep.concat(falling.filter(I => state[I] === 1)))];
  }
  const api = { NX, NY, NL, P, NN, gs, off, id, z, load, extra, w, kv, kx, ky, Nv, cap, cap0, cx, cy, Vx, Vy, tx, hot, state, drop, vel, valid, pan, pt, soil, stacks, colAt, wallN, stands(i) { const m = panN.get(i); if (!m) return false; let k = 0; for (const n of m) if (!state[n] && !dead[n] && !(valid[n + 1] && state[n + 1])) k++; return k * 2 > m.size; }, a2, total, nodeCells, solve, analyse, failCol, flood, autoN, aw,
    get busy() { return busy; }, get falling() { return falling; }, get fallen() { return nFallen; }, get colsFailed() { return nCol; }, get iters() { return iters; }, get tCollapse() { return firstFall; },
    /** advance by h seconds of simulation; returns true when something moved */
    step(h, t) { tNow = t; since += h; if (since >= (busy ? .25 : 5)) { if (!busy) heat(since); since = 0; if (busy || changed || hotSomething()) { changed = 0; if (!analyse() && busy) busy--; } } else if (!busy && since === 0) heat(h); if (falling.length) { const n = Math.ceil(h / .05); for (let k = 0; k < n; k++) fall(h / n); } return busy > 0 || falling.length > 0; },
    cut(i) { const q = B.cols[i]; if (!q || q.gone || q.n < 0) return; failCol(q.n, 'cut'); busy = 8; },
    /** settlement and ground pressure of the raft */
    ground() { let mx = 0, mw = 0, s = 0, n = 0; for (let I = 0; I < NN; I += NL) if (soil[I]) { const p = soil[I] * w[I] / (a2 * soil[I] / (45000 * a2)); if (p > mx) mx = p; if (w[I] > mw) mw = w[I]; s += p; n++; } return { max: mx, mean: s / Math.max(1, n), settle: mw }; },
  };
  let hotT = 0; function hotSomething() { for (let s = 0; s < ns; s++) if (f.act[s]) return ++hotT % 3 === 0; return 0; }
  return api;
}
