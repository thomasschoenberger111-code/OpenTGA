// Runs the simulation in slices and packs what the picture and the panels need. Used inside a worker, or directly on the page if workers are forbidden.
import { createSim } from './sim.js';
import { clamp } from './base.js';

export function createEngine(post) {
  let Z = null, B = null, running = false, speed = 10, last = 0, target = 0, lastSnap = 0, evN = 0, histN = 0, timer = 0, want = {}, chr, coarse, low, prev = new Set(), nodeDrop, slow = 1, stopAt = Infinity, tick_ = 0, pending = 0;
  function init(b, set) {
    B = b; Z = createSim(B, set); chr = new Float32Array(B.N); coarse = new Uint8Array(B.N * 4); low = new Uint8Array(B.N); prev = new Set(); evN = histN = 0; target = 0; pending = 0; const S = Z.S; nodeDrop = new Float32Array(S.NX * S.NY * S.NL);
    post({ type: 'ready', cols: B.cols.map(q => [q.b, q.R, Math.round(q.N0), Math.round(q.cap0 || 0), q.n >= 0 ? 1 : 0]), n: Z.P.n, exits: Z.P.exits.map(e => ({ i: e.i, s: e.s, x: e.x, y: e.y, name: e.name, n: 0 })), stairs: Z.P.SA.length, auto: S.autoN, total: S.total, ground: S.ground(), nodes: S.valid.reduce((a, c) => a + c, 0), graph: { NX: S.NX, NY: S.NY, NL: S.NL, gs: S.gs, off: S.off } }); snap(true);
  }
  /** fine smoke texture: twice the raster, never blurred across a wall */
  function fine(s, out, o0) {
    const { nx, ny, A, ex, ey } = B, W = nx * 2, C = coarse, o = s * A; for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) { const i = o + y * nx + x, k = i * 4; const w = ex[i] ? k : k - 4, e = ex[i + 1] ? k : k + 4, d = ey[i] ? k : k - nx * 4, u = ey[i + nx] ? k : k + nx * 4, p = o0 + ((y * 2) * W + x * 2) * 4, q = p + W * 4;
      if (!(C[k] | C[k + 3] | C[w] | C[e] | C[d] | C[u] | C[k + 1])) { for (let c = 0; c < 8; c++) out[p + c] = out[q + c] = 0; continue; }
      for (let c = 0; c < 4; c++) { const m = C[k + c] * 10; out[p + c] = (m + C[w + c] * 3 + C[d + c] * 3) >> 4; out[p + 4 + c] = (m + C[e + c] * 3 + C[d + c] * 3) >> 4; out[q + c] = (m + C[w + c] * 3 + C[u + c] * 3) >> 4; out[q + 4 + c] = (m + C[e + c] * 3 + C[u + c] * 3) >> 4; } }
  }
  function snap(full = false, dt = .12) {
    const { N, A, ns, nx, ny } = B, f = Z.f, m = { type: 'snap', dt, run: running }; Z.volume(coarse, low); const act = [], send = []; for (let s = 0; s < ns; s++) { let a = f.act[s]; if (!a) for (let i = s * A; i < (s + 1) * A; i++) if (coarse[i * 4 + 3] | low[i] | (B.room[i] ? 0 : coarse[i * 4])) { a = 1; break; } if (a) act.push(s); if (a || prev.has(s)) send.push(s); } prev = new Set(act);
    const K = nx * 2 * ny * 2 * 4; m.layers = send; m.active = act; m.vol = new Uint8Array(send.length * K); m.aux = new Uint8Array(send.length * A * 4); send.forEach((s, n) => { fine(s, m.vol, n * K); for (let j = 0; j < A; j++) { const i = s * A + j, k = (n * A + j) * 4; if (f.D[i] > .5) { const c = (f.temp(i) - 160) / 520; if (c > chr[i]) chr[i] = Math.min(1, c); } m.aux[k] = low[i]; m.aux[k + 1] = chr[i] * 255; m.aux[k + 2] = f.F0[i] > 0 ? 255 * (1 - f.F[i] / f.F0[i]) : 0; m.aux[k + 3] = B.room[i] ? Math.min(100, f.wet[i] * 6) : 255; } });
    m.pan = new Uint8Array(256 * Math.ceil(B.panels.length / 256 || 1) * 4); Z.panelData(m.pan); m.col = new Float32Array(256 * Math.max(1, Math.ceil(B.cols.length / 256)) * 4); Z.colData(m.col);
    const S = Z.S; if (full || Z.takeStruct()) { const { NX, NY, NL } = S; for (let b = 0; b < NY; b++) for (let a = 0; a < NX; a++) for (let L = 0; L < NL; L++) { const I = (b * NX + a) * NL + L; nodeDrop[(L * NY + b) * NX + a] = S.drop[I] + (S.state[I] ? 0 : Math.max(0, Math.min(.8, S.w[I] - .02))); } for (let L = 0; L < NL; L++) for (let b = 0; b < NY; b++) for (let a = 0; a < NX; a++) { if (S.valid[(b * NX + a) * NL + L]) continue; let v = 0, h = 0; for (let y = Math.max(0, b - 1); y <= Math.min(NY - 1, b + 1); y++) for (let x = Math.max(0, a - 1); x <= Math.min(NX - 1, a + 1); x++) if (S.valid[(y * NX + x) * NL + L]) { h++; v = Math.max(v, nodeDrop[(L * NY + y) * NX + x]); } if (h) nodeDrop[(L * NY + b) * NX + a] = v; } m.drop = nodeDrop.slice(); m.dropI = { NX, NY, NL, gs: S.gs, off: S.off }; }
    m.pos = new Float32Array(Z.P.n * 3); m.sta = new Uint8Array(Z.P.n); Z.agents(m.pos, m.sta); m.stats = Z.stats(); const ev = Z.events; if (ev.length > evN) { m.ev = ev.slice(evN); evN = ev.length; } if (Z.hist.length > histN) { m.hist = Z.hist.slice(histN); histN = Z.hist.length; }
    // smoke coming out of windows and roof, dust of a collapse
    const src = [], c = B.c, X = i => (i % nx + .5 - B.M) * c + B.ox, Yy = i => (((i % A) / nx | 0) + .5 - B.M) * c + B.oy; for (const s of act) { let best = []; for (let i = s * A; i < (s + 1) * A; i++) if (!B.room[i] && coarse[i * 4 + 1] > 70 && coarse[i * 4] < 200) best.push([coarse[i * 4 + 1] / 255, i]); best.sort((p, q) => q[0] - p[0]); for (const [v, i] of best.slice(0, 5)) src.push([X(i), Yy(i), B.st[s].z + B.st[s].H, v, 0]); } let roof = 0, rx = 0, ry = 0; for (const i of Z.Y.roof) if (f.roofW[i] > 0 && f.D[i] > .1) { const v = f.S[i] / f.D[i] * 8700; if (v > .05) { roof += v; rx += v * X(i); ry += v * Yy(i); } } if (roof > 1) src.push([rx / roof, ry / roof, B.st[(Z.Y.roof[0] / A) | 0].z + B.st[(Z.Y.roof[0] / A) | 0].h, Math.min(3, roof / 40), 0]);
    if (S.falling.length) { let n = 0; for (let k = 0; k < S.falling.length && n < 24; k += Math.max(1, Math.floor(S.falling.length / 24)), n++) { const I = S.falling[k], q = (I / S.NL) | 0, a = q % S.NX, b = (q / S.NX) | 0, gx = (S.off + a * S.gs - B.M) * c + B.ox, gy = (S.off + b * S.gs - B.M) * c + B.oy, cx = ((nx / 2) - B.M) * c + B.ox, cy = ((ny / 2) - B.M) * c + B.oy, l = Math.hypot(gx - cx, gy - cy) || 1; src.push([gx, gy, Math.max(1, S.z(I % S.NL) - S.drop[I]), 2.2, 1, (gx - cx) / l * 9, (gy - cy) / l * 9]); } } m.src = src;
    m.spray = Z.set.sprinkler && Z.Y.y.flow > 0 ? Z.Y.heads.filter(h => h.on && !h.dead).slice(0, 400).map(h => [h.x, h.y, h.z - .1, B.st[h.s].H - .3]) : []; m.trucks = !!Z.Y.y.arrive;
    if (want.ranking) m.ranking = Z.ranking(want.ranking); if (want.map) { m.map = { s: want.map.s, kind: want.map.kind, a: Z.maps(want.map.s, want.map.kind) }; } if (want.info) m.info = info(want.info); if (want.cols) m.colInfo = colTop(want.cols); if (want.exits) m.exits = Z.P.exits.map(e => [e.n, e.ok]); if (want.stairs) m.stairOcc = Z.P.SA.map(q => { let n = 0; for (const v of q.occ) n += v; return n; }); if (want.heads) m.headsOn = 0;
    const tr = [m.vol.buffer, m.aux.buffer, m.pan.buffer, m.col.buffer, m.pos.buffer, m.sta.buffer]; if (m.drop) tr.push(m.drop.buffer); if (m.map) tr.push(m.map.a.buffer); post(m, tr); lastSnap = performance.now();
  }
  function colTop(n) { const a = B.cols.filter(q => q.n >= 0 && (q.gone || q.T > 40 || q.util > .62)).sort((p, q) => (q.gone ? 9 : q.util || 0) - (p.gone ? 9 : p.util || 0)).slice(0, n); return a.map(q => Z.colInfo(q.i)); }
  function info(o) { if (o.t === 'panel') return { t: 'panel', ...Z.panelInfo(o.i) }; if (o.t === 'col') return { t: 'col', ...Z.colInfo(o.i) }; if (o.t === 'cell') return { t: 'cell', ...Z.cellInfo(o.i) }; return null; }
  function path(i) { const T = Z.P.T, n = Z.P.nxt, out = [], c = B.c, { nx, A } = B; if (!B.room[i] || !(T[i] < 1e8)) return post({ type: 'path', pts: [], i, t: null }); let j = i, k = 0, len = 0, px = null; while (j >= 0 && k++ < 4000) { const s = (j / A) | 0, x = (j % nx + .5 - B.M) * c + B.ox, y = (((j % A) / nx | 0) + .5 - B.M) * c + B.oy, p = [x, y, B.st[s].z]; if (px) len += Math.hypot(p[0] - px[0], p[1] - px[1], (p[2] - px[2]) * 2); out.push(p); px = p; j = n[j]; } post({ type: 'path', pts: out, i, t: T[i], t0: Z.P.T0[i], len }); }
  function loop() {
    if (!running) return; const now = performance.now(); let sp = speed; if (slow && (Z.S.falling.length || Z.S.busy > 4 && Z.S.colsFailed)) sp = Math.min(speed, 1.5); target += Math.min(.25, (now - last) / 1000) * sp; last = now; if (target > stopAt) target = stopAt; const t0 = now; let k = 0; while (Z.t < target && performance.now() - t0 < 45) { Z.tick(); k++; } if (target - Z.t > sp * .3) target = Z.t + sp * .3; tick_ += k;
    if (Z.t >= stopAt) { running = false; stopAt = Infinity; snap(); post({ type: 'stopped' }); return; } if (now - lastSnap > (B.N > 4e5 ? 180 : 105) && pending < 3) { pending++; snap(false, Math.min(.4, (now - lastSnap) / 1000)); } timer = setTimeout(loop, k ? 0 : 6);
  }
  return function handle(m) {
    switch (m.type) {
      case 'init': clearTimeout(timer); running = false; init(m.B, m.set); break;
      case 'ack': pending = Math.max(0, pending - 1); break;
      case 'run': if (!Z || running) break; running = true; pending = 0; last = performance.now(); target = Z.t; loop(); break;
      case 'pause': running = false; clearTimeout(timer); if (Z) snap(); break;
      case 'speed': speed = m.v; break; case 'slow': slow = m.v; break;
      case 'skip': stopAt = Z.t + m.v; break;
      case 'jump': { const end = Z.t + m.v, t0 = performance.now(); running = false; while (Z.t < end && performance.now() - t0 < 120000) Z.tick(); target = Z.t; snap(); post({ type: 'stopped' }); break; }
      case 'want': want = { ...want, ...m.v }; if (Z && !running) snap(); break;
      case 'cmd': if (Z) { const r = Z.cmd[m.k]?.(m.v); if (m.k === 'ignite') post({ type: 'ignited', ok: r, i: m.v.i }); if (m.k === 'door' && r != null) post({ type: 'door', i: m.v.i, open: r }); if (!running) snap(); } break;
      case 'path': if (Z) path(m.i); break;
    }
  };
}
