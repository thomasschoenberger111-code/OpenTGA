// Hot gas and fire. Every storey is a field of cells with a hot smoke layer under the ceiling and air below (two-layer model on a grid).
// The hot layer flows like shallow water turned upside down: under door heads, through broken windows, up through atrium, stairs and shafts.
// Fire: spread over the fuel with t² growth, ignition by radiation of the hot layer (flashover), limited by oxygen.
import { memory } from './mem.js';
import { USE, CONS, CONS_KEYS, SLAB, SLAB_KEYS, SIGMA, TA, isoEnergy, isoMinutes, holds, clamp, rng } from './base.js';

const RHO = 1.2, CP = 1.005, G = 9.81, O2 = .232, CF = .012, KD = 2.3, HO2 = 13100;
export const SOOT_K = 8700, SOOT = 2.0e-6, CO0 = .4e-6;            // extinction m²/kg, soot and CO in kg per kJ

export function createFire(B, opt = {}) {
  const { nx, ny, ns, A, N, c: dx, rooms, panels, st } = B, area = dx * dx, np = panels.length, R = rng(opt.seed || 3);
  const mem = memory(N * 184 + np * 96 + ns * ny + ns * 64 + 16384, opt.plain), K = mem.k, make = (T, n, from) => { const a = mem.make(T, n); if (from) a.set(from); return a; }, f32 = (v = 0, n = N) => { const a = mem.make(Float32Array, n); if (v) a.fill(v); return a; }, u8 = (n = N) => mem.make(Uint8Array, n);
  const room = make(Int32Array, N, B.room), ex = make(Int32Array, N, B.ex), ey = make(Int32Array, N, B.ey), up = make(Uint8Array, N, B.up), isR = u8(), vd = u8();
  const M = f32(), E = f32(), S = f32(), C = f32(), D = f32(), GP = f32(), Y = f32(O2), Sl = f32(), qx = f32(), qy = f32(), HL = f32(), qd = f32(), FR = f32();
  const F = make(Float32Array, N, B.fuel), F0 = make(Float32Array, N, B.fuel), RHR = f32(), V0 = f32(), g = f32(), on = u8(), Iq = f32(), wet = f32(), Q = f32(), mp = f32(), nb = u8(), seed = u8();
  const T1 = f32(20), T2 = f32(20), T3 = f32(20), T4 = f32(20), Ec = f32(), roofW = f32(), outE = f32(), outS = f32(), cool = f32(), gap = u8();
  const Hs = make(Float64Array, ns, st.map(q => q.H)), act = u8(ns), rowA = u8(ns * ny);
  for (let i = 0; i < N; i++) { const r = rooms[room[i]]; if (!r.i) continue; isR[i] = 1; vd[i] = r.use === 'void' ? 1 : 0; const u = USE[r.use]; RHR[i] = u.rhr; V0[i] = .92 * Math.sqrt(1000 / (Math.PI * u.rhr)) / u.ta; }
  // panels: opening width share, depth of the head below the ceiling, opening height, loss factor
  const pw = f32(0, np), pL = f32(0, np), ph = f32(99, np), pk = f32(KD, np), pE0 = f32(0, np), pE1 = f32(0, np), pq = f32(0, np), pfail = f32(0, np), pst = u8(np), pcap = f32(0, np), pglass = f32(0, np), puse = f32(0, np), pclosed = u8(np), plock = u8(np), prda = mem.make(Int8Array, np), pjam = f32(0, np);
  const doors = [], wins = [], dW = p => p.b - p.a > 1 ? .92 : .78;
  for (let i = 1; i < np; i++) { const p = panels[i], q = CONS[p.t], H = Hs[p.s]; pcap[i] = isoEnergy(p.fr || holds(q));
    if (q.low) { pw[i] = 1; pk[i] = 0; } else if (p.k === 'door') { const h = Math.min(H - .05, p.b - p.a > 1 ? 2.4 : 2.13); pL[i] = H - h; ph[i] = h; pw[i] = p.open || (p.t === 'dwood' || p.t === 'dglass') && R() < (opt.doorsOpen ?? .35) && (p.open = 1) ? dW(p) : q.leak; doors.push(i); }
    else { pL[i] = 0; ph[i] = H; pw[i] = q.k === 'win' ? .002 : 0; }
    if (q.glass && !q.low) { wins.push(i); pglass[i] = (q.brk || 400) * (.75 + R() * .4) * (q.fr ? 3 : 1); }
  }
  for (let i = 1 + nx; i < N; i++) if (room[i]) nb[i] = (solid(ex[i]) ? 1 : 0) + (solid(ex[i + 1]) ? 1 : 0) + (solid(ey[i]) ? 1 : 0) + (solid(ey[i + nx]) ? 1 : 0);
  function solid(p) { return p && !CONS[panels[p].t].low; }
  // hot gas may cross a fifth of a cell per gas step, so small cells need short steps
  const dt = 1 / Math.max(5, Math.round(6 / dx)); let t = 0, burn = [], total = 0, released = 0; const ev = [];
  // share of the height that stays air, extra stirring at an opening, eddies in the layer: fitted to the parametric fires of EN 1991-1-2 annex A
  const AIR = .45, OUT = 1.4, MIX = .12, kY = Math.min(.2, .42 * dt / (dx * dx)), kS = Math.min(.1, .12 * dt / (dx * dx)), DX = dt / dx, DI = 1 / (2 * dx), AR = 1.25 / RHO, KM = MIX * dt / (dx * dx), VE = 1 / (CP * TA), VR = 1 / RHO, CT = CP * TA, DC = dt / CP;
  const box = make(Int32Array, ns * 4, st.flatMap(q => [q.x0, q.x1, q.y0, q.y1])), list_ = mem.make(Int32Array, N); if (K) { const p = make(Int32Array, 36, [...[M, E, S, C, D, GP, Y, Sl, qx, qy, HL, roofW, outE, outS, Q, mp, pw, pL, ph, pk, isR, vd, up, act, rowA, prda, ex, ey, box, list_, Hs].map(a => a.byteOffset), N, A, nx, ny, ns]), v = make(Float64Array, 21, [dx, dt, area, kY, kS, AIR, OUT, KM, DX, CP, G, O2, CF, SOOT, CO0, DI, AR, VE, VR, CT, DC]); K.init(p.byteOffset, v.byteOffset); }
  const log = (k, o = {}) => { ev.push({ t, k, ...o }); };
  const fx = { t: 0 };

  // ---------------------------------------------------------------- one gas step
  function move(u, v, qw, H) {
    const Du = D[u]; if (Du < .004) return; let f = qw * DX / Du; if (f > .2) f = .2; if (f < 1e-6) return;
    const m = f * M[u], e = f * E[u], s = f * S[u], c = f * C[u]; M[u] -= m; E[u] -= e; S[u] -= s; C[u] -= c;
    const hl = H - Du, k0 = m * AR / (hl > H * AIR ? hl : H * AIR), k = k0 > .45 ? .45 : k0;
    if (room[v]) { M[v] += m; E[v] += e; S[v] += s; C[v] += c; Y[u] += k * (Y[v] - Y[u]); Sl[u] += k * (Sl[v] - Sl[u]); }
    else { outE[v] += e; outS[v] += s; Y[u] += Math.min(.6, k * OUT) * (O2 - Y[u]); Sl[u] -= k * Sl[u]; }
  }
  function edge(a, b, p, q, H) {
    let w = 1, L = 0, ho = 99, K = 0; if (p) { w = pw[p]; if (w <= 0) return 0; L = pL[p]; ho = ph[p]; K = pk[p]; }
    const ha = D[a] - L, hb = D[b] - L, hm = ha > hb ? ha : hb; if (hm < .015) return 0;
    const hf = hm < ho ? hm : ho, Pa = ha > 0 ? .5 * GP[a] * ha * ha : 0, Pb = hb > 0 ? .5 * GP[b] * hb * hb : 0;
    const h2 = hf * hf, gm = Pa > Pb ? GP[a] : GP[b]; q = (q + DX * (Pa - Pb)) * h2 / (h2 + dt * Math.abs(q) * (CF + K * hf * DI));
    if (q * q > gm * h2 * hf) q = q > 0 ? hf * Math.sqrt(gm * hf) : -hf * Math.sqrt(gm * hf);
    if (p && prda[p] && (prda[p] > 0 ? q > 0 : q < 0)) w *= .02;                    // pressurised stair keeps smoke out
    if (q > 1e-5) move(a, b, q * w, H); else if (q < -1e-5) move(b, a, -q * w, H);
    if (w > .3) { const ya = Y[a], yb = Y[b], dy = ya - yb; if (dy > .003 || dy < -.003) { const k = kY * w; if (room[a]) Y[a] = ya - k * dy; if (room[b]) Y[b] = yb + k * dy; } const ds = Sl[a] - Sl[b]; if (ds > 1e-8 || ds < -1e-8) { const k = kS * w; Sl[a] -= k * ds; Sl[b] += k * ds; } }
    // eddies in the hot layer even out heat and thickness inside a room
    if (!p) { const h = Math.min(D[a], D[b]); if (h > .03) { let k = KM * Math.sqrt(gm * h) * h; if (k > .16) k = .16; let d = k * (M[a] - M[b]); M[a] -= d; M[b] += d; d = k * (E[a] - E[b]); E[a] -= d; E[b] += d; d = k * (S[a] - S[b]); S[a] -= d; S[b] += d; d = k * (C[a] - C[b]); C[a] -= d; C[b] += d; } }
    return q;
  }
  function gasStep() {
    // sources of the burning cells
    for (let n = 0; n < burn.length; n++) { const i = burn[n]; if (Q[i] <= 0) continue; const k = dt / area; M[i] += mp[i] * k; E[i] += .78 * Q[i] * k; S[i] += SOOT * Q[i] * k * (Y[i] < .16 ? 2 : 1); C[i] += CO0 * Q[i] * k * (Y[i] < .18 ? 1 + (.18 - Y[i]) * 220 : 1); act[(i / A) | 0] = 1; rowA[((i / A) | 0) * ny + ((i % A) / nx | 0)] = 1; }
    for (let s = 0; s < ns; s++) { if (!act[s]) continue; const q = st[s], x0 = q.x0, x1 = q.x1, H = Hs[s], o = s * A; let any = 0;
      for (let y = q.y0; y < q.y1; y++) { let r = 0; for (let i = o + y * nx + x0, e = o + y * nx + x1; i < e; i++) { const m = M[i]; if (m > 1e-5) { r = 1; const v = E[i]; D[i] = (m + v * VE) * VR; GP[i] = G * v / (m * CT + v); } else if (D[i] !== 0) { D[i] = 0; GP[i] = 0; M[i] = 0; E[i] = 0; } } rowA[s * ny + y] = r; any |= r; }
      if (!any) { act[s] = 0; for (let i = o + q.y0 * nx; i < o + q.y1 * nx; i++) qx[i] = qy[i] = 0; continue; }
      for (let y = q.y0; y < q.y1; y++) { const ra = rowA[s * ny + y], rb = rowA[s * ny + y - 1]; if (!ra && !rb) continue;
        for (let i = o + y * nx + x0, e = o + y * nx + x1; i < e; i++) {
          if (ra && (D[i] > 0 || D[i - 1] > 0)) qx[i] = room[i] || room[i - 1] ? edge(i - 1, i, ex[i], qx[i], H) : 0;
          if (D[i] > 0 || D[i - nx] > 0) qy[i] = room[i] || room[i - nx] ? edge(i - nx, i, ey[i], qy[i], H) : 0;
        } }
      // up through openings, out through roof vents, heat loss
      for (let y = q.y0; y < q.y1; y++) { if (!rowA[s * ny + y]) continue;
        for (let i = o + y * nx + x0, e = o + y * nx + x1; i < e; i++) { const m = M[i]; if (m <= 1e-5 || !room[i]) continue;
          if (up[i] && s < ns - 1) { const th = E[i] / (m * CP), j = i + A, cap = Hs[s + 1] - D[j]; if (cap > 0) { let f = dt * 1.4 * clamp(th / 25, .03, 1.4) * Math.min(1, cap * 2); if (f > .4) f = .4; const wide = up[i] === 1 && vd[j], a = f * m; M[i] -= a; M[j] += a * (wide ? 1.22 : 1.06); const b = f * E[i]; E[i] -= b; E[j] += b; const c = f * S[i]; S[i] -= c; S[j] += c; const d = f * C[i]; C[i] -= d; C[j] += d; act[s + 1] = 1; } }
          if (roofW[i] > 0 && D[i] > .004) { const f = Math.min(.4, .6 * roofW[i] * Math.sqrt(2 * GP[i] * D[i]) * dt / D[i]); outE[i] += f * E[i]; outS[i] += f * S[i]; M[i] *= 1 - f; E[i] *= 1 - f; S[i] *= 1 - f; C[i] *= 1 - f; Y[i] += f * (O2 - Y[i]); }
          const l = HL[i] * DC / M[i]; E[i] *= l < .4 ? 1 - l : .6;
          const lim = 1.25 * H; if (D[i] > lim) { const f = lim / D[i]; M[i] *= f; E[i] *= f; S[i] *= f; C[i] *= f; }
        } }
    }
  }
  // ---------------------------------------------------------------- slow part, once a second
  const kc = 1.25, rc = 2.35e3;          // concrete kW… λ W/mK, ρc kJ/m³K
  function heatStep(h) {
    for (let s = 0; s < ns; s++) { if (!act[s]) continue; const q = st[s], H = Hs[s], o = s * A;
      for (let y = q.y0; y < q.y1; y++) { if (!rowA[s * ny + y]) continue;
        for (let i = o + y * nx + q.x0, e = o + y * nx + q.x1; i < e; i++) { const m = M[i]; if (!room[i]) continue; if (m < 1e-4) { HL[i] = .01; qd[i] = 0; continue; }
          const th = E[i] / (m * CP), T = TA + th, d = D[i], rs = S[i] / Math.max(d, .05), em = clamp(1 - Math.exp(-d * (.12 + 900 * rs)), .08, .95), Ts = T1[i] + 273.15, hc = th > 200 ? .025 : th > 40 ? .012 : .007;
          const fl = hc * (T - Ts) + em * SIGMA * (T * T * T * T - Ts * Ts * Ts * Ts) / 1000, cov = Math.min(d, H);
          HL[i] = th > .5 ? Math.max(.002, fl * (1 + .8 * nb[i] * cov / dx) / th + em * SIGMA * (T * T * T * T - TA * TA * TA * TA) / 1000 / th * .45 + (cool[i] || 0)) : .02;
          qd[i] = em * SIGMA * (T * T * T * T - TA * TA * TA * TA) / 1000 * (d > H * .9 ? 1 : .85);
          // ceiling: four nodes of 1, 2, 4, 8 cm
          const a = T1[i], b = T2[i], c = T3[i], w = T4[i], f1 = kc * (a - b) / 15, f2 = kc * (b - c) / 30, f3 = kc * (c - w) / 60;
          T1[i] = a + (fl - f1) * h / (.01 * rc); T2[i] = b + (f1 - f2) * h / (.02 * rc); T3[i] = c + (f2 - f3) * h / (.04 * rc); T4[i] = w + f3 * h / (.08 * rc); Ec[i] += SIGMA * T * T * T * T * em * h / 1000;
          // cool smoke sinks and mixes with the air below
          if (th < 14) { const k = clamp(h * .012 * (1 - th / 14), 0, .5), hl = Math.max(H - d, .3), ds = S[i] * k; S[i] -= ds; Sl[i] += ds / hl; M[i] *= 1 - k; E[i] *= 1 - k; C[i] *= 1 - k; }
          const sl = Sl[i]; if (sl > 0) Sl[i] = sl * (1 - .0002 * h);
        } } }
  }
  const nbs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  /** can fire and radiation pass between neighbour cells */
  const pass = (p, open = .25) => !p || pw[p] >= open;
  function fireStep(h) {
    total = 0; const list = burn, more = [];
    // radiation of flames through open edges, three cells far
    for (const i of fx.fr || []) { FR[i] = 0; gap[i] = 0; } const fr = fx.fr = []; let wave = [];
    for (const i of list) if (Q[i] > 20) { FR[i] = Math.max(FR[i], 62 * Math.min(1, Q[i] / (RHR[i] * area))); wave.push(i); fr.push(i); }
    for (let k = 0; k < 4; k++) { const nx_ = []; for (const i of wave) { const v = FR[i] * .56; if (v < 4) continue; for (const [j, p] of [[i - 1, ex[i]], [i + 1, ex[i + 1]], [i - nx, ey[i]], [i + nx, ey[i + nx]]]) if (room[j] && pass(p) && FR[j] < v) { if (!FR[j]) fr.push(j); FR[j] = v; gap[j] = gap[i] || p || F0[j] <= 0 ? 1 : 0; nx_.push(j); } } wave = nx_; }
    for (const i of fr) if (!on[i] && F[i] > 0 && (gap[i] || qd[i] > 11)) heatUp(i, (gap[i] ? FR[i] : 0) + qd[i], h, more);
    // ignition by the hot layer (flashover)
    for (let s = 0; s < ns; s++) { if (!act[s]) continue; const q = st[s], o = s * A; for (let y = q.y0; y < q.y1; y++) { if (!rowA[s * ny + y]) continue; for (let i = o + y * nx + q.x0, e = o + y * nx + q.x1; i < e; i++) if (qd[i] > 11 && !on[i] && F[i] > 0 && !FR[i]) heatUp(i, qd[i], h, more); } }
    for (const i of list) {
      const s = (i / A) | 0, H = Hs[s], boost = 1 + Math.min(14, (qd[i] / 4) ** 1.6), dry = wet[i] > 0 ? 0 : 1, Yl = .13 - .11 * clamp(qd[i] / 25, 0, 1), yo = clamp((Y[i] - Yl) / .05, 0, 1);
      g[i] += V0[i] * boost * h * dry * yo;
      const left = F[i] / F0[i], a = Math.min(1, seed[i] ? Math.PI * (g[i] / dx) ** 2 : g[i] / dx), dec = left < .3 ? left / .3 : 1;
      let q = RHR[i] * area * a * dec * yo; if (seed[i] && q > 0 && q < 25 && left > .2) q = Math.min(25, RHR[i] * area);
      if (wet[i] > 0) { cool[i] = .02; const tau = 3 * (wet[i] / 60) ** -1.85; fx.sup ??= new Float32Array(N).fill(1); fx.sup[i] *= Math.exp(-h / clamp(tau, 25, 1200)); }
      if (fx.sup) { if (!wet[i] && !fx.hose?.[i]) fx.sup[i] = Math.min(1, fx.sup[i] * (1 + .002 * h) + .0002 * h); q *= fx.sup[i]; if (fx.sup[i] < .03) { on[i] = 3; Q[i] = 0; mp[i] = 0; continue; } }
      Q[i] = q; total += q; F[i] = Math.max(0, F[i] - q * h / 1000 / area); if (F[i] <= F0[i] * .01) { on[i] = 2; Q[i] = 0; mp[i] = 0; continue; }
      Y[i] = Math.max(0, Y[i] - q * h / HO2 / (area * RHO * Math.max(H - D[i], H * AIR)) * .8);
      // plume: Thomas with the free edges of the burning area
      let P = 0; for (const [j, p] of [[i - 1, ex[i]], [i + 1, ex[i + 1]], [i - nx, ey[i]], [i + nx, ey[i + nx]]]) if (!p && !on[j]) P += dx; P = a < 1 && !P ? 0 : Math.max(P * a, a < 1 ? 2.6 * dx * Math.sqrt(a) * (P / (4 * dx)) : 0);
      const yl = clamp(H - D[i], .25, 12), m1 = .188 * P * yl ** 1.5, m2 = .071 * Math.cbrt(.7 * q) * yl ** (5 / 3) + .00126 * q; mp[i] = Math.max(q / 3000 * 1.25, Math.min(m1, m2));
      // spread to the neighbours
      const reach = seed[i] ? dx * .5 : dx; if (g[i] >= reach && q > 5) for (const [j, p, d] of [[i - 1, ex[i], 1], [i + 1, ex[i + 1], 1], [i - nx, ey[i], 1], [i + nx, ey[i + nx], 1], [i - nx - 1, 0, 0], [i - nx + 1, 0, 0], [i + nx - 1, 0, 0], [i + nx + 1, 0, 0]]) if (!on[j] && F[j] > 0 && room[j] && wet[j] < 2.5) { if (d ? pass(p) : g[i] >= reach * 1.41 && room[j] === room[i]) if (Y[j] > .1) { on[j] = 1; more.push(j); } }
      if (up[i] && !on[i + A] && F[i + A] > 0 && q > 200) { on[i + A] = 1; more.push(i + A); }
    }
    if (more.length || list.some(i => on[i] > 1)) burn = list.filter(i => on[i] === 1).concat(more);
    released += total * h / 1000;
  }
  function heatUp(i, q, h, more) { if (q > 10.5 && wet[i] < 1) { Iq[i] += (q - 10) * h; if (Iq[i] > 420 && Y[i] > .115) { on[i] = 1; g[i] = Math.max(g[i], q > 18 ? dx * .5 : 0); more.push(i); } } else if (Iq[i] > 0) Iq[i] = Math.max(0, Iq[i] - h); }
  /** heat on walls, doors and glass; when the resistance is used up the wall opens */
  function panelStep(h) {
    for (let i = 1; i < np; i++) { const p = panels[i]; if (!act[p.s] && !pq[i]) continue; const st_ = p.d ? nx : 1, o = p.s * A, H = Hs[p.s]; let q0 = 0, q1 = 0, T0 = 20, T1_ = 20; if (pst[i] === 3) continue;
      for (let k = p.a; k < p.b; k++) { const j = o + (p.d ? p.l * nx + k : k * nx + p.l), a = j - st_; if (M[a] > 1e-3) { const T = TA + E[a] / (M[a] * CP), v = SIGMA * T ** 4 / 1000 * Math.min(1, D[a] / H * 1.15) + FR[a] * .9; if (v > q0) q0 = v; if (T - 273 > T0) T0 = T - 273; } if (M[j] > 1e-3) { const T = TA + E[j] / (M[j] * CP), v = SIGMA * T ** 4 / 1000 * Math.min(1, D[j] / H * 1.15) + FR[j] * .9; if (v > q1) q1 = v; if (T - 273 > T1_) T1_ = T - 273; } }
      const c = CONS[p.t], qm = Math.max(q0, q1); pq[i] = qm > .6 ? qm : 0; if (qm < .6) continue; pE0[i] += q0 * h; pE1[i] += q1 * h;
      if (pst[i]) { pfail[i] += h; const mass = c.lay && !c.glass && ['concrete', 'sandlime', 'brick', 'aac'].includes(c.lay[0][0]), W = p.k === 'door' ? .85 : c.glass ? .85 : mass ? .08 : .75, sp = c.glass ? 20 : mass ? 900 : 180, w = Math.min(W, W * pfail[i] / sp); if (w > pw[i]) { pw[i] = w; if (p.k !== 'door') { pL[i] = p.head ? Math.max(.05, H - p.head) : c.glass ? Math.min(.2, H - 2) : .1; ph[i] = p.head ? p.head - p.sill : H; } } if (pfail[i] > sp) pst[i] = 3; continue; }
      if (pglass[i] && !c.low) { const T = Math.max(T0, T1_), hot = Math.max(q0, q1) > 24; if (T > pglass[i] || hot) { pjam[i] += h * (T > pglass[i] * 1.4 ? 4 : 1); if (pjam[i] > (c.fr ? 1e9 : 25)) { fail(i, 'glass'); continue; } } }
      if (Math.max(pE0[i], pE1[i]) >= pcap[i]) fail(i, c.k === 'door' ? 'door' : 'wall');
    }
  }
  function fail(i, why) { if (pst[i]) return; const p = panels[i]; pst[i] = 1; pfail[i] = 0; fx.nfail = (fx.nfail || 0) + 1; log('fail', { p: i, why, s: p.s, ra: p.ra, rb: p.rb, t0: t, cons: p.t }); }
  /** flames from broken windows heat the glass and rooms above */
  function facadeStep(h) {
    for (const i of wins) { const p = panels[i]; if (!p.ext || !pst[i] || p.s >= ns - 1) continue; const o = p.s * A; let e = 0;
      for (let k = p.a; k < p.b; k++) { const j = o + (p.d ? p.l * nx + k : k * nx + p.l), a = room[j] ? j : j - (p.d ? nx : 1); const T = M[a] > 1e-3 ? TA + E[a] / (M[a] * CP) - 273 : 20; if (T > 450) e = Math.max(e, T); if (Q[a] > 100) e = Math.max(e, 600); }
      if (!e) continue; for (let u = 1; u <= 2 && p.s + u < ns; u++) { const T = 20 + (e - 20) * (u === 1 ? .72 : .38), q = SIGMA * (T + 273) ** 4 / 1000; for (let k = p.a; k < p.b; k++) { const j = o + u * A + (p.d ? p.l * nx + k : k * nx + p.l), pi = p.d ? ey[j] : ex[j]; if (!pi) continue; pE0[pi] += q * h; if (!pst[pi] && pglass[pi] && T > pglass[pi] * .8) { pjam[pi] += h * .6; if (pjam[pi] > 330) { fail(pi, 'glass'); log('leap', { s: p.s + u, p: pi }); } } if (pst[pi]) { const a = room[j] ? j : j - (p.d ? nx : 1); if (room[a] && !on[a] && F[a] > 0) { Iq[a] += Math.max(0, q - 10) * h; if (Iq[a] > 2600 && wet[a] < 1) { on[a] = 1; burn.push(a); } } } } } }
  }
  const api = {
    B, M, E, S, C, D, GP, Y, Sl, qd, FR, F, F0, on, g, Q, wet, cool, T1, T2, T3, T4, Ec, HL, roofW, outE, outS, pw, pL, ph, pk, pE0, pE1, pq, pst, pcap, pfail, puse, pclosed, plock, prda, pjam, pglass, act, rowA, doors, wins, log, ev, fail, fx, up, qx, qy, Iq,
    get t() { return t; }, get burn() { return burn; }, get hrr() { return total; }, get released() { return released; },
    dW, open(i, v) { const p = panels[i]; if (pst[i]) return; pw[i] = v ? Math.max(v === true ? dW(p) : v, CONS[p.t].leak || 0) : CONS[p.t].leak || 0; },
    temp: i => M[i] > 1e-4 ? E[i] / (M[i] * CP) + 20 : 20,
    /** extinction coefficient 1/m at height z above the floor */
    ext(i, z) { const H = Hs[(i / A) | 0], d = D[i], k = d > .05 ? S[i] / d : 0; const f = clamp((d - (H - z)) / .3 + .5, 0, 1); return SOOT_K * (Sl[i] + (k - Sl[i] > 0 ? (k - Sl[i]) * f : 0)); },
    coppm(i, z) { const H = Hs[(i / A) | 0], d = D[i]; if (d < H - z) return 0; return C[i] / Math.max(M[i], 1e-4) * 1.03e6; },
    ignite(i, kw = 0) { if (!room[i]) return false; if (F[i] <= 0) { F[i] = F0[i] = 60; } if (on[i] !== 1) { on[i] = 1; seed[i] = 1; burn.push(i); } g[i] = Math.max(g[i], kw ? clamp(Math.sqrt(kw / (RHR[i] * area * Math.PI)), .1, 1) * dx : .02); if (fx.i0 == null) fx.i0 = i; act[(i / A) | 0] = 1; return true; },
    step(h = 1) { const n = Math.max(1, Math.round(h / dt)); fireStep(h); if (K) { for (let k = 0; k < burn.length; k++) list_[k] = burn[k]; K.gas(n, burn.length); } else for (let k = 0; k < n; k++) gasStep(); t += h; heatStep(h); panelStep(h); if (Math.round(t) % 5 === 0) facadeStep(5); },
    dt, kernel: K ? 'C' : 'JS', room, isR, pass, area, dx, HO2, holdsMin: i => panels[i].fr || holds(CONS[panels[i].t]),
    /** minutes of standard fire a panel has had, and minutes left at the present heat */
    used: i => isoMinutes(Math.max(pE0[i], pE1[i])), left(i) { if (pst[i]) return 0; const e = pcap[i] - Math.max(pE0[i], pE1[i]); return pq[i] > .6 ? e / pq[i] / 60 : Infinity; },
  };
  return api;
}
