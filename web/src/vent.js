// ===================== ventilation: air volumes, duct sizing, pressure loss, balancing, acoustics =====================
// Air volumes: dwellings DIN 1946-6 (nominal ventilation), other buildings DIN EN 16798-1 (persons + area).
// Ducts: Darcy-Weisbach / Colebrook-White, fittings after Idelchik (total pressure), sizes DIN EN 1506 / 1505.
// Acoustics: octave bands 63 Hz ... 8 kHz, simplified after VDI 2081. Air terminals and silencers are typical values:
// they stand in until the planner enters the data of the chosen manufacturer.
if (typeof module !== 'undefined' && typeof frictionFactor === 'undefined') globalThis.frictionFactor = require('./calc.js').frictionFactor;

const AIR = { rho: 1.2, nu: 1.51e-5, k: 0.15e-3, cp: 0.34 }; // 20 °C; spiral duct k = 0.15 mm; 0.34 Wh/(m³K)
const VENT_DN = [100, 125, 160, 200, 250, 315, 400, 500, 630, 800];
const RECT = [100, 150, 200, 250, 300, 400, 500, 600, 800, 1000, 1200];
// flow per person and per m² of a low-polluting building [m³/h] by category of DIN EN 16798-1
const VENT_CAT = { I: [36, 3.6], II: [25.2, 2.52], III: [14.4, 1.44] };
// m² per person (null: no permanent occupancy), limit of the plant noise in the room dB(A)
const VENT_USE = { living: [15, 30], sleep: [10, 30], kid: [10, 30], office: [10, 35], meeting: [2, 35], kita: [2.5, 35], class: [2, 35], shop: [7, 45], resto: [1.5, 45], work: [15, 50], kitchen: [null, 40], wc: [null, 45], bath: [null, 45], hall: [null, 45], tech: [null, 60], store: [null, 50], other: [10, 40] };
const EXT_DWELL = { kitchen: 40, bath: 40, wc: 20, store: 20, tech: 20 };        // DIN 1946-6, nominal ventilation [m³/h]
const SUP_DWELL = { living: 3, sleep: 2, kid: 2, office: 1.5, other: 1.5 };       // share of the supply air

const ventIsDwell = B => (B.vent.kind || 'dwell') !== 'use';
const ventArea = r => (r.x1 - r.x0) * (r.y1 - r.y0) / 1e6;

/** required air volumes per room with the way they were found */
function ventDesign(B) {
  const V = B.vent, dwell = ventIsDwell(B), cat = VENT_CAT[V.cat] ? V.cat : 'II', [qp, qa] = VENT_CAT[cat];
  const rooms = {}, h = r => { const f = B.floors.find(q => q.id === r.floor); return f ? Math.max(2000, f.height - 300) / 1000 : 2.5; };
  const use = r => (VENT_USE[r.use] ? r.use : 'other');
  for (const r of B.rooms) {
    const A = ventArea(r), u = use(r), sup = r.role === 'supply', dens = VENT_USE[u][0];
    const def = !sup ? 0 : dwell ? (u === 'sleep' ? 2 : u === 'kid' ? 1 : 0) : dens ? Math.max(1, Math.ceil(A / dens)) : 0;
    rooms[r.id] = { A, V: A * h(r), use: u, pers: r.pers != null ? r.pers : def, sup: 0, ext: 0, lim: V.dbLim > 0 ? Math.min(V.dbLim, VENT_USE[u][1]) : VENT_USE[u][1] };
  }
  const sR = B.rooms.filter(r => r.role === 'supply'), eR = B.rooms.filter(r => r.role === 'extract'), out = { dwell, cat, rooms, steps: {} };
  const wcs = r => Math.max(1, (B.fixtures || []).filter(f => f.room === r.id && f.type === 'wc').length);
  let q = 0;
  if (dwell) {
    const A = B.rooms.filter(r => !(r.role === 'none' && ['tech', 'store'].includes(use(r)))).reduce((s, r) => s + ventArea(r), 0), Ac = Math.min(A, 210);
    const qA = -0.002 * Ac * Ac + 1.15 * Ac + 11, qP = 30 * ((B.equip && B.equip.persons) || 0);
    const base = r => EXT_DWELL[use(r)] || 20, qE = eR.reduce((s, r) => s + base(r), 0), qEc = Math.min(qE, 1.2 * qA);
    q = Math.max(qA, qP, qEc);
    out.steps = { A, qA, qP, qE, qEc, over: A > 210 };
    const wE = eR.map(base), wS = sR.map(r => SUP_DWELL[use(r)] || 1.5);
    share(eR, wE, q, 'ext');
    // bedrooms: at least 20 m³/h per person, the rest by the shares
    const low = sR.map((r, i) => { const m = ['sleep', 'kid'].includes(use(r)) ? 20 * rooms[r.id].pers : 0; return m > q * wS[i] / wS.reduce((x, y) => x + y, 0) ? m : 0; }), sumL = low.reduce((x, y) => x + y, 0);
    if (sumL > 0 && sumL < 0.8 * q && low.some(m => !m)) { sR.forEach((r, i) => { if (low[i]) rooms[r.id].sup = low[i]; }); const rest = sR.filter((r, i) => !low[i]); share(rest, wS.filter((w, i) => !low[i]), Math.round(q) - sumL, 'sup'); }
    else share(sR, wS, q, 'sup');
  } else {
    for (const r of sR) { const o = rooms[r.id]; o.qP = o.pers * qp; o.qA = o.A * qa; o.sup = Math.ceil((o.qP + o.qA) / 5) * 5; }
    for (const r of eR) rooms[r.id].ext = use(r) === 'wc' ? 60 * wcs(r) : ['kitchen', 'bath'].includes(use(r)) ? 60 : Math.max(20, Math.ceil(ventArea(r) * qa / 5) * 5);
    const S = sR.reduce((s, r) => s + rooms[r.id].sup, 0), X = eR.reduce((s, r) => s + rooms[r.id].ext, 0), hl = B.rooms.filter(r => r.role === 'hall');
    q = Math.max(S, X); out.steps = { S, X };
    if (S > X) { if (hl.length) share(hl, hl.map(ventArea), S - X, 'ext'); else share(eR, eR.map(r => rooms[r.id].ext), S, 'ext'); }
    if (X > S) share(sR, sR.map(r => rooms[r.id].sup), X, 'sup');
  }
  function share(list, w, total, key) { // whole m³/h, the sum stays exact
    const W = w.reduce((a, b) => a + b, 0); if (!W) return; let left = Math.round(total);
    list.forEach((r, i) => { const v = i === list.length - 1 ? left : Math.round(total * w[i] / W); rooms[r.id][key] = v; left -= v; });
  }
  if (!sR.length || !eR.length && !B.rooms.some(r => rooms[r.id].ext > 0)) out.incomplete = true;
  for (const r of B.rooms) { const o = rooms[r.id], f = o.sup || o.ext; o.n = f / o.V; o.co2 = o.pers && o.sup ? 420 + o.pers * 20e3 / o.sup : null; }
  out.q = Math.round(q);
  return out;
}
/** write the required volumes into the rooms */
function ventApply(B) {
  const D = ventDesign(B); if (D.incomplete) return D;
  for (const r of B.rooms) { r.sup = D.rooms[r.id].sup; r.ext = D.rooms[r.id].ext; }
  return D;
}

// ---------------- one duct ----------------
const ventV = (q, d) => q / 3600 / (Math.PI * (d / 1000) ** 2 / 4);
/** friction R [Pa/m]; b given: rectangular a x b with the hydraulic diameter */
function ventR(q, a, b, k = AIR.k) {
  const d = (b ? 2 * a * b / (a + b) : a) / 1000, F = b ? a * b / 1e6 : Math.PI * d * d / 4, v = q / 3600 / F, re = v * d / AIR.nu;
  if (!(q > 0)) return { v: 0, R: 0, d, lam: 0 };
  const lam = frictionFactor(re, d, k); return { v, R: lam / d * AIR.rho / 2 * v * v, d, lam, re };
}
const ventVmax = (q, dwell) => (dwell ? (q > 100 ? 3 : 2.5) : q <= 250 ? 3 : q <= 1000 ? 4 : q <= 4000 ? 5 : 6);
/** smallest standard size that keeps the velocity limit and R <= 1 Pa/m; scale < 1 makes the ducts larger */
function ventSize(q, dwell = true, scale = 1) {
  const vm = ventVmax(q, dwell) * scale;
  for (const d of VENT_DN) if (ventV(q, d) <= vm && (dwell || ventR(q, d).R <= 1.0)) return d;
  return VENT_DN[VENT_DN.length - 1];
}
/** rectangular duct of the same friction, height at most 80 % of the round duct */
function ventRect(q, dn) {
  const R0 = ventR(q, dn).R; let best = null;
  for (const h of RECT) { if (h > Math.max(100, dn * 0.8)) break; for (const w of RECT) { if (w < h || w > 4 * h) continue; if (ventR(q, w, h).R <= R0 * 1.05 && (!best || w + h < best.w + best.h)) best = { w, h }; } }
  return best;
}

// ---------------- air terminals (typical data, neutral) ----------------
const SWIRL = [[300, 160, 150], [400, 200, 300], [500, 250, 450], [600, 250, 600], [625, 315, 800]]; // face, connection, nominal m³/h
const GRILLES = [[225, 125], [325, 125], [425, 125], [525, 125], [625, 125], [425, 225], [525, 225], [625, 225], [825, 225], [1025, 225], [1025, 325]];
function ventTerm(q, ceiling, dwell) {
  if (q <= 65) return { type: 'valve', size: 'DN 125', w: 160, h: 160, dn: 125, dp: Math.max(5, 25 * (q / 50) ** 2), lw: 24 + 50 * Math.log10(Math.max(q, 20) / 50) };
  if (ceiling) {
    const s = SWIRL.find(z => q <= z[2]) || SWIRL[SWIRL.length - 1], f = q / s[2];
    return { type: 'swirl', size: `${s[0]} / DN ${s[1]}`, w: s[0], h: s[0], dn: s[1], dp: 25 * f * f, lw: 38 + 50 * Math.log10(f), over: f > 1 };
  }
  const vm = dwell ? 1.6 : 2.2, eff = g => q / 3600 / (0.6 * g[0] * g[1] / 1e6), g = GRILLES.find(z => eff(z) <= vm) || GRILLES[GRILLES.length - 1], v = eff(g);
  return { type: 'grille', size: `${g[0]} × ${g[1]}`, w: g[0], h: g[1], dn: 0, dp: 2.5 * AIR.rho / 2 * v * v, lw: 22 + 50 * Math.log10(Math.max(0.5, v)) + 10 * Math.log10(g[0] * g[1] / 1e6), v, over: v > vm * 1.02 };
}
/** number of outlets of a room */
const ventCount = (q, ceiling, dwell) => Math.max(1, Math.ceil(q / (ceiling && dwell ? 100 : 400)));

// ---------------- units ----------------
const VENT_UNITS = [['kwl', 350, 200], ['kwl450', 450, 200], ['kwl600', 600, 200], ['rlt1000', 1000, 300], ['rlt2000', 2000, 350], ['rlt4000', 4000, 400], ['rlt8000', 8000, 450]];
const ventUnit = q => { const u = VENT_UNITS.find(z => q <= z[1]) || VENT_UNITS[VENT_UNITS.length - 1]; return { key: u[0], qMax: u[1], dpMax: u[2], over: q > u[1] }; };

// ---------------- the network ----------------
const OCT = [63, 125, 250, 500, 1000, 2000, 4000, 8000], AW = [-26.2, -16.1, -8.6, -3.2, 0, 1.2, 1, -1.1];
const FANSPEC = [-6, -6, -7, -11, -16, -21, -26, -32];
const SILENCERS = [null, { L: 600, dp: 4, d: [1, 3, 7, 14, 21, 22, 14, 9] }, { L: 900, dp: 6, d: [2, 4, 10, 20, 30, 30, 19, 12] }, { L: 1200, dp: 8, d: [3, 6, 13, 26, 38, 36, 23, 14] }];
const SPLITTERS = [null, { L: 1000, dp: 15, split: 1, d: [4, 9, 18, 32, 38, 30, 20, 14] }, { L: 1500, dp: 20, split: 1, d: [5, 13, 26, 45, 50, 42, 28, 19] }, { L: 2000, dp: 25, split: 1, d: [7, 17, 34, 50, 50, 50, 36, 24] }, { L: 2500, dp: 30, split: 1, d: [9, 21, 42, 50, 50, 50, 44, 28] }]; // baffle type, from DN 315
const lsum = a => 10 * Math.log10(a.reduce((s, x) => s + 10 ** (x / 10), 0) || 1e-9), dbA = L => lsum(L.map((x, i) => x + AW[i]));
const ductAtt = d => (d <= 200 ? [0.1, 0.1, 0.15, 0.15, 0.3, 0.3, 0.3, 0.3] : d <= 400 ? [0.05, 0.1, 0.1, 0.15, 0.2, 0.2, 0.2, 0.2] : [0, 0.05, 0.05, 0.1, 0.15, 0.15, 0.15, 0.15]);
const bendAtt = d => (d <= 250 ? [0, 0, 0, 0, 1, 2, 3, 3] : d <= 500 ? [0, 0, 0, 1, 2, 3, 3, 3] : [0, 0, 1, 2, 3, 3, 3, 3]);

/** tees after Idelchik, 90°, related to the velocity in the common leg: q ratio, area ratio branch/common */
function teeZeta(dir, part, rq, rf) {
  if (dir === 'sup') {
    if (part === 'run') { const w = rq / rf; return w < 1 ? 0.4 * (1 - w) ** 2 : 0; }
    const w = rq / rf; return rf <= 0.44 ? 1 + w * w : (w <= 0.8 ? 1 : 0.9) * (1 + 0.3 * w * w);
  }
  if (part === 'run') { const r = 1 - rq; return 1.55 * r - r * r; } // r: share of the branch
  const A = rf <= 0.35 ? 1 : rq <= 0.4 ? 0.9 * (1 - rq) : 0.55;
  return A * (1 + (rq / rf) ** 2 - 2 * (1 - rq) ** 2);
}

/** net: { dir: 'sup' | 'ext', nodes: [{ parent, x, y, z, d, n45, comp: [{ k, dp }], term: { q, dp, lw, room, ... } }] }; node 0 is the unit */
function ventSolve(net) {
  const N = net.nodes, n = N.length, kids = N.map(() => []), q = new Float64Array(n), E = N.map(() => null);
  N.forEach((p, i) => { if (p.parent >= 0) kids[p.parent].push(i); });
  N.forEach((p, i) => { if (p.term) for (let j = i, g = 0; j >= 0 && g < n + 1; j = N[j].parent, g++) q[j] += p.term.q; });
  const dir = i => { const a = N[N[i].parent], b = N[i], v = [b.x - a.x, b.y - a.y, b.z - a.z], L = Math.hypot(...v) || 1; return v.map(c => c / L); };
  for (let i = 0; i < n; i++) {
    const p = N[i].parent; if (p < 0) continue;
    const a = N[p], b = N[i], L = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / 1000, f = ventR(q[i], b.d), pd = AIR.rho / 2 * f.v * f.v, parts = [];
    if (N[p].parent >= 0 && q[i] > 0) {
      const u = dir(p), w = dir(i), c = Math.max(-1, Math.min(1, u[0] * w[0] + u[1] * w[1] + u[2] * w[2])), ang = Math.acos(c) * 180 / Math.PI, alive = kids[p].filter(k => q[k] > 0), vc = ventV(q[p], a.d);
      if (alive.length === 1 && !a.term) {
        if (ang > 10) parts.push({ k: 'bend', n: 1, ang, dp: 0.25 * Math.min(1, ang / 90) * pd });
        if (a.d !== b.d) parts.push({ k: 'reducer', n: 1, dp: (b.d < a.d ? 0.05 : (1 - (a.d / b.d) ** 2) ** 2 * (vc / f.v) ** 2) * pd });
      } else {
        const part = ang < 10 ? 'run' : 'branch', z = teeZeta(net.dir, part, q[i] / q[p], (b.d / a.d) ** 2);
        parts.push({ k: part === 'run' ? 'teeRun' : 'teeBranch', n: 1, dp: z * AIR.rho / 2 * vc * vc });
      }
    }
    if (b.n45) parts.push({ k: 'bend45', n: b.n45, dp: b.n45 * 0.12 * pd });
    const Z = parts.reduce((s, x) => s + x.dp, 0), C = (b.comp || []).reduce((s, x) => s + x.dp, 0);
    E[i] = { i, q: q[i], L, d: b.d, v: f.v, R: f.R, RL: f.R * L, Z, C, pd, parts, comp: b.comp || [], dp: f.R * L + Z + C };
  }
  // sections: edges in a row with the same flow and size
  const sec = [], sOf = new Array(n).fill(-1);
  const order = []; const st = [0]; while (st.length) { const i = st.pop(); order.push(i); for (const k of kids[i].slice().reverse()) st.push(k); }
  for (const i of order) {
    const e = E[i]; if (!e || !(e.q > 0)) continue; const p = N[i].parent, ep = E[p];
    if (ep && kids[p].filter(k => q[k] > 0).length === 1 && !N[p].term && ep.d === e.d) sOf[i] = sOf[p];
    else { sOf[i] = sec.length; sec.push({ no: sec.length + 1, q: e.q, d: e.d, v: e.v, R: e.R, L: 0, RL: 0, Z: 0, C: 0, dp: 0, parts: [], comp: [], edges: [] }); }
    const s = sec[sOf[i]]; s.edges.push(i); s.L += e.L; s.RL += e.RL; s.Z += e.Z; s.C += e.C; s.dp += e.dp; s.parts.push(...e.parts); s.comp.push(...e.comp);
  }
  for (const s of sec) { s.zeta = s.Z / (AIR.rho / 2 * s.v * s.v); s.rect = s.d >= 200 ? ventRect(s.q, s.d) : null; }
  // flow paths
  const paths = [];
  N.forEach((p, i) => {
    if (!p.term) return; const o = { node: i, term: p.term, q: p.term.q, RL: 0, Z: 0, C: 0, T: p.term.dp, L: 0, secs: [] };
    for (let j = i; j > 0 && E[j]; j = N[j].parent) { o.RL += E[j].RL; o.Z += E[j].Z; o.C += E[j].C; o.L += E[j].L; if (o.secs[0] !== sOf[j]) o.secs.unshift(sOf[j]); }
    o.dp = o.RL + o.Z + o.C + o.T; paths.push(o);
  });
  const dp = paths.reduce((m, p) => Math.max(m, p.dp), 0);
  for (const p of paths) { p.thr = dp - p.dp; p.crit = p.thr < 0.05; }
  return { dir: net.dir, nodes: N, q, edges: E, sections: sec, paths, dp, qTot: q[0], kids };
}

/** sound power of the fan at the terminals and level in the rooms */
function ventNoise(res, dpFan, sil, rooms, dwell) {
  const Lw0 = 1 + 10 * Math.log10(Math.max(1, res.qTot)) + 20 * Math.log10(Math.max(10, dpFan)), at = res.nodes.map(() => null);
  at[0] = FANSPEC.map((x, k) => Lw0 + x - (sil ? sil.d[k] : 0));
  const st = [0];
  while (st.length) { const p = st.pop(); for (const i of res.kids[p]) { const e = res.edges[i]; if (!e || !(e.q > 0)) continue;
    const a = ductAtt(e.d), bend = e.parts.filter(x => x.k === 'bend' && x.ang > 60).length + (e.parts.some(x => x.k === 'teeBranch') ? 1 : 0), b = bendAtt(e.d), split = p > 0 ? 10 * Math.log10(res.q[p] / e.q) : 0;
    const flow = 7 + 50 * Math.log10(Math.max(0.5, e.v)) + 10 * Math.log10(Math.PI * (e.d / 1000) ** 2 / 4); // regenerated noise
    at[i] = at[p].map((x, k) => lsum([x - a[k] * e.L - b[k] * bend - split, flow - 4 - 3 * k])); st.push(i); } }
  const byRoom = {};
  for (const p of res.paths) {
    const d = res.nodes[p.node].d / 1000, S = Math.PI * d * d / 4;
    const Lw = at[p.node].map((x, k) => x - 10 * Math.log10(1 + (340 / (4 * Math.PI * OCT[k])) ** 2 * 2 * Math.PI / S)), fanA = dbA(Lw);
    const own = p.term.lw + 16.5 * Math.log10((p.T + p.thr) / Math.max(1, p.T)); // throttled terminal is louder
    p.lwFan = fanA; p.lwOwn = own; p.lw = lsum([fanA, own]); (byRoom[p.term.room] = byRoom[p.term.room] || []).push(p.lw);
  }
  const out = {};
  for (const id in byRoom) { const o = rooms[id]; if (!o) continue; const A = 0.163 * o.V / (dwell ? 0.5 : 0.6), LW = lsum(byRoom[id]); out[id] = { LW, L: LW + 10 * Math.log10(2 / (4 * Math.PI * 1.5 * 1.5) + 4 / A), lim: o.lim }; }
  return { Lw0, rooms: out, sil };
}

/** complete result: nets = { zul, abl, aul, fol }; design = ventDesign(B) */
function ventAnalyse(B, nets, design, unit) {
  const dwell = design.dwell, S = {}; for (const k of ['zul', 'abl', 'aul', 'fol']) S[k] = nets[k] && nets[k].nodes.some(p => p.term) ? ventSolve({ dir: k === 'zul' || k === 'fol' ? 'sup' : 'ext', nodes: nets[k].nodes }) : null;
  const inner = dwell ? 120 : 350, eta = dwell ? 0.5 : 0.6, out = { S, unit, dwell, fans: {}, noise: {}, rooms: {} };
  for (const [k, o] of [['zul', 'aul'], ['abl', 'fol']]) {
    if (!S[k]) continue; const side = S[o] ? S[o].dp : 0; let sil = null, N = null;
    for (const s of (S[k].nodes[1].d >= 315 ? SPLITTERS : SILENCERS)) { sil = s; N = ventNoise(S[k], S[k].dp + side + inner + (s ? s.dp : 0), s, design.rooms, dwell); if (Object.values(N.rooms).every(r => r.L <= r.lim - 3)) break; } // 3 dB kept for the other air side
    const ext = S[k].dp + side + (sil ? sil.dp : 0), P = S[k].qTot / 3600 * (ext + inner) / eta;
    out.fans[k] = { q: S[k].qTot, net: S[k].dp, side, sil, ext, inner, eta, P, sfp: P / (S[k].qTot / 3600) }; out.noise[k] = N;
    for (const id in N.rooms) (out.rooms[id] = out.rooms[id] || { lim: N.rooms[id].lim, l: [] }).l.push(N.rooms[id].L);
  }
  for (const id in out.rooms) out.rooms[id].L = lsum(out.rooms[id].l);
  const F = Object.values(out.fans); out.q = Math.max(0, ...F.map(f => f.q)); out.dpExt = Math.max(0, ...F.map(f => f.ext)); out.P = F.reduce((s, f) => s + f.P, 0); out.spec = out.q ? out.P / out.q : 0;
  out.sfpClass = f => [300, 500, 750, 1250, 2000, 3000, 4500].findIndex(l => f.sfp <= l);
  const te = B.site.te, ti = 20, hr = B.vent.hr || 0; out.heat = { te, tSup: te + hr * (ti - te), rec: AIR.cp * out.q * hr * (ti - te), re: AIR.cp * out.q * (1 - hr) * (ti - te) };
  const crit = out.fans; out.okPressure = Object.values(crit).every(f => f.ext <= unit.dpMax);
  out.okNoise = Object.values(out.rooms).every(r => r.L <= r.lim + 0.5);
  return out;
}

if (typeof module !== 'undefined') module.exports = { AIR, VENT_DN, VENT_USE, VENT_CAT, VENT_UNITS, ventIsDwell, ventDesign, ventApply, ventV, ventR, ventVmax, ventSize, ventRect, ventTerm, ventCount, ventUnit, teeZeta, ventSolve, ventNoise, ventAnalyse };
