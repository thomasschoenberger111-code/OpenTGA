// Fire protection: detectors, alarm, control matrix, sprinklers with pump and tank, fire doors, dampers, smoke extraction, roof vents,
// stair pressurisation, fire brigade. Everything can be switched off to see what then happens.
import { USE, CONS, SLAB, SLAB_KEYS, clamp, rng } from './base.js';
import { SOOT_K } from './fire.js';

export const DEFAULTS = { detect: 1, alarm: 'voice', phased: 0, sprinkler: 1, pump: 1, doorsClose: 1, hvacStop: 1, dampers: 1, mra: 1, rwa: 1, rda: 1, light: 1, brigade: 1, brigadeMin: 10, wedge: 0 };
export function createSystems(B, f, P, S, set) {
  const { nx, ny, ns, A, N, c: dx, room, rooms, ex, ey, panels, st, M } = B, R = rng(77), log = f.log, V = B.V || (B.V = {});
  const heads = B.heads.map((h, i) => ({ ...h, T: 20, on: 0, dead: 0, d: ['store', 'archive', 'market'].includes(rooms[room[h.i]]?.use) ? 12.5 : 5, act: rooms[room[h.i]]?.use === 'kitchen' ? 93 : 68 })), hs = st.map(() => []); heads.forEach(h => hs[h.s].push(h));
  const dets = B.dets.map(d => ({ ...d, on: 0 })), ds = st.map(() => []); dets.forEach(d => ds[d.s].push(d));
  const vents = {}; for (const t of B.tga) if (t.k === 'vent') ((vents[t.y] ??= st.map(() => []))[t.s] || []).push(Math.floor(t.p[1] / dx + M - 0) * nx + Math.floor(t.p[0] / dx + M) + t.s * A);
  const roof = []; for (let s = 0; s < ns; s++) for (let j = 0; j < A; j++) { const v = B.slab[(s + 1) * A + j]; if (v && SLAB[SLAB_KEYS[v - 1]].glass && room[s * A + j]) roof.push(s * A + j); }
  const safe = u => u === 'stair' || u === 'vor'; const rdaP = []; for (const i of f.doors) { const p = panels[i], a = rooms[p.ra].use, b = rooms[p.rb].use, sa = a === 'stair' ? 2 : a === 'vor' ? 1 : 0, sb = b === 'stair' ? 2 : b === 'vor' ? 1 : 0; if (sa !== sb && (sa || sb) && isSafe(p)) rdaP.push([i, sb > sa ? 1 : -1]); }
  function isSafe(p) { return B.stairs.some(q => q.safe && [p.ra, p.rb].some(r => { const v = rooms[r]; return v.use === 'vor' && Math.abs((v.x0 + v.x1) / 2 - (q.x0 + q.x1) / 2) < 8 && Math.abs((v.y0 + v.y1) / 2 - (q.y0 + q.y1) / 2) < 5 || v.use === 'stair' && v.tag === q.tag; })); }
  const wedged = new Set(); for (const i of f.doors) if (CONS[panels[i].t].self && R() < 1) wedged.add([i, R()]); const wedgeOf = new Map([...wedged].map(([i, r]) => [i, r]));
  const y = { detected: 0, tDet: 0, alarm: 0, tAlarm: 0, sAlarm: new Uint8Array(ns), hvac: 1, mraOn: new Uint8Array(ns), rwaOn: 0, rdaOn: 0, lifts: 1, called: 0, tCall: 0, arrive: 0, attack: 0, lines: 0, pumpOn: 0, tank: B.tgaInfo?.tank ?? 200, flow: 0, nHeads: 0, factor: 1, water: 0, doorsShut: new Uint8Array(ns), tFirst: 0, out: 0, retreat: 0 };
  let acc5 = 0, headN = -1, sFire = -1; const wetList = [];
  const near = (i, fn) => { const s = (i / A) | 0, x = i % nx, yy = ((i % A) / nx) | 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const j = s * A + (yy + b) * nx + x + a; if (room[j] === room[i]) fn(j); } };
  const extract = (i, m3s, h) => { let v = 0; near(i, j => { v += Math.max(f.D[j], .05) * f.area; }); const k = clamp(m3s * h / v, 0, .6); near(i, j => { if (f.M[j] > 1e-4) { f.M[j] *= 1 - k; f.E[j] *= 1 - k; f.S[j] *= 1 - k; f.C[j] *= 1 - k; f.Y[j] += k * .5 * (.232 - f.Y[j]); y.out += k; } f.Sl[j] *= 1 - k * .3; }); };

  function step(h, t) {
    if (sFire < 0 && f.burn.length) { sFire = (f.burn[0] / A) | 0; y.tFirst = t; }
    // ---- detection and alarm
    if (set.detect && !y.alarm) { let k = 0; for (let s = 0; s < ns; s++) if (f.act[s]) for (const d of ds[s]) { if (!d.on) { const K = f.D[d.i] > .02 ? SOOT_K * f.S[d.i] / f.D[d.i] : 0; if (K > .22 || f.temp(d.i) > 58) d.k = (d.k || 0) + h; if (d.k > 14) { d.on = 1; d.t = t; if (!y.detected) { y.detected = 1; y.tDet = t; y.detS = s; log('detect', { s, ra: room[d.i] }); } } } if (d.on) k++; } if (y.detected && (k > 1 || t - y.tDet > 60)) doAlarm(y.detS, t, 'auto'); }
    if (!y.alarm && f.hrr > 2500 && t - y.tFirst > 240) doAlarm(sFire, t, 'person');
    if (y.alarm) { for (let s = 0; s < ns; s++) if (f.act[s]) { let hot = 0; for (const d of ds[s]) { if (!d.on) { const K = f.D[d.i] > .02 ? SOOT_K * f.S[d.i] / f.D[d.i] : 0; if (K > .22) { d.on = 1; d.t = t; } } if (d.on) hot = 1; } if (hot) { if (!y.sAlarm[s]) storeyAlarm(s, t); smokeIn(s, t); } }
      if (set.phased && set.alarm !== 'none') { const w = Math.floor((t - y.tAlarm) / 180); for (let s = 0; s < ns; s++) if (Math.abs(s - y.s0) <= 2 + w * 3 && !y.sAlarm[s]) storeyAlarm(s, t); } }
    // ---- doors
    for (const i of f.doors) { const p = panels[i]; if (f.pst[i] || f.plock[i] === 2) continue; const c = CONS[p.t]; let o = p.open ? 1 : 0; if (o && c.self) { const w = set.wedge > 0 && wedgeOf.get(i) < set.wedge; if (y.alarm && set.doorsClose && !w && (y.sAlarm[p.s] || y.alarm && p.s <= B.ground + 1)) { p.open = 0; o = 0; if (!y.doorsShut[p.s]) { y.doorsShut[p.s] = 1; log('doors', { s: p.s }); } } } else if (!o && c.self && set.wedge > 0 && wedgeOf.get(i) < set.wedge) o = 1;
      const u = f.puse[i]; if (u > 0) { if (!c.self && !p.open && u > .4 && R() < .02) p.open = 1; o = Math.max(o, Math.min(1, u * .6)); f.puse[i] = u * (h < .6 ? .75 : .55); if (f.puse[i] < .02) f.puse[i] = 0; } const w = Math.max(c.leak || 0, o * f.dW(p)); if (f.pw[i] !== w) f.pw[i] = w; }
    // ---- sprinklers
    if (set.sprinkler) { let n = 0; for (let s = 0; s < ns; s++) { if (!f.act[s] && !hs[s].some(q => q.on)) continue; let Q = 0, qx = 0, qy = 0, rq = 0; for (const i of f.burn) if (((i / A) | 0) === s) { Q += f.Q[i]; qx += f.Q[i] * (i % nx + .5); qy += f.Q[i] * (((i % A) / nx | 0) + .5); } if (Q > 0) { qx /= Q; qy /= Q; rq = room[s * A + Math.floor(qy) * nx + Math.floor(qx)]; } const H = st[s].H;
        for (const q of hs[s]) { if (q.dead) continue; if (q.on) { n++; continue; } let Tg = f.D[q.i] > .04 ? f.temp(q.i) : 20, u = .5; if (Q > 20 && room[q.i] === rq) { const r = Math.max(.3, Math.hypot((q.x / dx + M) - qx, (q.y / dx + M) - qy) * dx); if (r < 14) { const T = 20 + (r < .18 * H ? 16.9 * Q ** (2 / 3) / H ** (5 / 3) : 5.38 * (Q / r) ** (2 / 3) / H); if (T > Tg) Tg = T; u = Math.max(u, .195 * Math.cbrt(Q) * Math.sqrt(H) / r ** (5 / 6)); } } if (Tg > q.T + .5) q.T += (Tg - q.T) * (1 - Math.exp(-Math.sqrt(u) / 80 * h)); if (q.T > q.act) { q.on = 1; q.t = t; n++; if (!y.nHeads) log('sprk1', { s, ra: room[q.i] }); y.nHeads++; if (!y.alarm) doAlarm(s, t, 'sprinkler'); } } }
      y.pumpOn = n > 0 && set.pump ? 1 : 0; const need = n * 65, cap = set.pump ? B.tgaInfo?.pump || 5000 : 350, had = y.tank > 0; y.flow = had ? Math.min(need, cap) : 0; y.factor = need ? y.flow / need : 1; y.tank = Math.max(0, y.tank - y.flow * h / 60 / 1000); y.water += y.flow * h / 60; if (had && y.tank <= 0) log('tank', { s: 1 });
      if (n !== headN || Math.abs((y.f0 ?? 1) - y.factor) > .05 || !had !== !y.h0) { headN = n; y.f0 = y.factor; y.h0 = had; for (const i of wetList) { f.wet[i] = 0; f.cool[i] = 0; } wetList.length = 0; if (y.factor > .05) for (const q of heads) if (q.on && !q.dead) { const x = q.x / dx + M, yy = q.y / dx + M, r = 2.15 / dx, o = q.s * A; for (let b = Math.floor(yy - r); b <= yy + r; b++) for (let a = Math.floor(x - r); a <= x + r; a++) if ((a + .5 - x) ** 2 + (b + .5 - yy) ** 2 <= r * r) { const i = o + b * nx + a; if (room[i] !== room[q.i]) continue; if (!f.wet[i]) wetList.push(i); f.wet[i] = Math.min(25, f.wet[i] + q.d * y.factor); f.cool[i] = .05 * y.factor; } } } }
    else if (wetList.length) { for (const i of wetList) { f.wet[i] = 0; f.cool[i] = 0; } wetList.length = 0; headN = -1; y.flow = 0; y.pumpOn = 0; }
    // ---- smoke control
    if (y.rwaOn && roof.length) for (const i of roof) f.roofW[i] = .06; if (y.alarm && set.mra && vents.mra) for (let s = 0; s < ns; s++) if (y.mraOn[s] && t - y.mraOn[s] > 30 && f.act[s]) { const v = vents.mra[s], V_ = (s < (B.nPod ?? 6) ? 40 : 4) / Math.max(1, v.length); for (const i of v) if (room[i]) extract(i, V_, h); }
    for (const [i, d] of rdaP) f.prda[i] = y.rdaOn && set.rda ? d : 0;
    acc5 += h; if (acc5 >= 5) { hvac(acc5); acc5 = 0; }
    brigade(h, t);
  }
  /** ventilation that keeps running, or ducts without dampers, carry smoke to other storeys */
  function hvac(h) {
    const run = y.hvac && !(y.alarm && set.hvacStop); if (y.hvac && !run) { y.hvac = 0; if (vents.abl) { log('hvac', { s: y.s0 }); if (set.dampers) log('dampers', { s: y.s0 }); } } if (!vents.abl || !run && set.dampers) return; const zone = s => s < (B.nPod ?? 6) ? 0 : 1, sm = [0, 0];
    for (let s = 0; s < ns; s++) if (f.act[s]) for (const i of vents.abl[s]) if (f.M[i] > 1e-3 && !(set.dampers && f.temp(i) > 72 && !run)) { const k = clamp((run ? .25 : .03) * h / Math.max(.2, f.D[i]) / 9, 0, .3); near(i, j => { const d = f.S[j] * k; f.S[j] -= d; f.M[j] *= 1 - k; f.E[j] *= 1 - k; sm[zone(s)] += d * f.area * (run ? .35 : 1); }); }
    for (const z of [0, 1]) if (sm[z] > 1e-9) { let vol = 0; for (let s = 2; s < ns; s++) if (zone(s) === z) vol += rooms.area?.[s] || 1900 * 3; vol = 0; const L = []; for (let s = 2; s < ns; s++) if (zone(s) === z) for (const i of vents.zul?.[s] || []) if (room[i]) { L.push(i); vol += 9 * f.area * st[s].H; } if (vol) { const d = sm[z] / vol * 3; for (const i of L) near(i, j => { f.Sl[j] += d; }); } }
  }
  function storeyAlarm(s, t) { y.sAlarm[s] = 1; if (set.alarm !== 'none') P.alarm(s, t, set.alarm === 'bell' ? 2.2 : 1); }
  /** smoke is really in this storey: extraction and roof vents */
  function smokeIn(s, t) { if (set.mra && vents.mra?.[s]?.length && !y.mraOn[s]) { y.mraOn[s] = t || 1; log('mra', { s }); } if (s < (B.nPod ?? 6) && s >= B.ground && set.rwa && roof.length && !y.rwaOn) { y.rwaOn = 1; log('rwa', { s: (roof[0] / A) | 0 }); } }
  function doAlarm(s, t, why) { if (y.alarm) return; y.alarm = 1; y.tAlarm = t; y.s0 = s; log('alarm', { s, why, mode: set.alarm }); if (y.lifts) { y.lifts = 0; if (B.lifts.length) log('lifts', { s: B.ground }); } if (set.rda && rdaP.length) { y.rdaOn = 1; log('rda', { s }); } const pod = s < (B.nPod ?? 6); for (let q = 0; q < ns; q++) if (!set.phased || Math.abs(q - s) <= 2 || pod && q < (B.nPod ?? 6)) storeyAlarm(q, t); y.called = 1; y.tCall = t + (why === 'auto' || why === 'sprinkler' ? 30 : 120); }
  function brigade(h, t) {
    if (!set.brigade || !y.called) return; const ta = y.tCall + set.brigadeMin * 60; if (!y.arrive && t >= ta) { y.arrive = t; log('brig', { s: B.ground }); } if (!y.arrive) return;
    const lvl = Math.abs(st[y.s0].z - st[B.ground].z), tt = y.arrive + 240 + lvl * 3.2; if (!y.attack && t >= tt) { y.attack = t; log('attack', { s: y.s0 }); } if (!y.attack) return; if (S.fallen > 20 && !y.retreat) { y.retreat = 1; log('retreat', { s: B.ground }); } if (y.retreat) return;
    y.lines = Math.min(8, 1 + Math.floor((t - y.attack) / 150)); f.fx.sup ??= new Float32Array(N).fill(1); f.fx.hose ??= new Uint8Array(N); if (!f.burn.length) return;
    let left = y.lines * 9; const by = {}; for (const i of f.burn) (by[(i / A) | 0] ??= []).push(i);
    for (const s of Object.keys(by).map(Number).sort((a, b) => Math.abs(a - y.s0) - Math.abs(b - y.s0) || a - b)) { if (left <= 0) break; let q = 0; for (const i of by[s]) q += f.Q[i]; const slow = q > 60000 ? .15 : q > 25000 ? .45 : 1, L = B.stairs.length ? P.SA.map(z => P.land[z.i][s]).filter(i => i >= 0) : P.exits.flatMap(e => e.cells); const d = i => { let m = 1e9; const x = i % nx, yy = ((i % A) / nx) | 0; for (const j of L) m = Math.min(m, Math.hypot(j % nx - x, (((j % A) / nx) | 0) - yy)); return m; }; const v = by[s].map(i => [d(i), i]).sort((a, b) => a[0] - b[0]); for (const [q_, i] of v) { if (left-- <= 0) break; if (q_ * dx > 45) break; f.fx.hose[i] = 1; f.fx.sup[i] *= Math.exp(-h / 45 * slow); near(i, j => { f.E[j] *= 1 - .02 * slow; }); } y.water += y.lines * 200 * h / 60; }
    if (Math.floor(t) % 20 === 0 && P.trapped) P.rescue(Math.ceil(y.lines / 2));
  }
  return { ...{ step, y, heads, dets, set, vents, roof }, destroy(I) { S.nodeCells(I, (i, x, yy, L) => { if (L > 0) for (const q of hs[L - 1]) if (!q.dead && Math.abs(q.x / dx + M - x - .5) < 1 && Math.abs(q.y / dx + M - yy - .5) < 1) { q.dead = 1; if (q.on) headN = -1; } }); } };
}
