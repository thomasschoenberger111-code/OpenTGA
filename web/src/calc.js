// ===================================================================
// OpenTGA calculation core (JS port of the Python core opentga.calc)
// Pure functions, no DOM. Same project schema as the Python package.
// ===================================================================

// Generic pipe dimensions (no manufacturer data). Verify against the
// current standards before using results for real design.
const CATALOG = {
  copper: { name: ['Kupfer EN 1057', 'Медь EN 1057', 'Copper EN 1057'], k_mm: 0.0015,
    sizes: [['12x1', 12, 1], ['15x1', 15, 1], ['18x1', 18, 1], ['22x1', 22, 1], ['28x1.5', 28, 1.5],
            ['35x1.5', 35, 1.5], ['42x1.5', 42, 1.5], ['54x2', 54, 2], ['64x2', 64, 2],
            ['76.1x2', 76.1, 2], ['88.9x2', 88.9, 2]] },
  steel: { name: ['Stahl EN 10255', 'Сталь EN 10255', 'Steel EN 10255'], k_mm: 0.045,
    sizes: [['DN15', 21.3, 2.6], ['DN20', 26.9, 2.6], ['DN25', 33.7, 3.2], ['DN32', 42.4, 3.2],
            ['DN40', 48.3, 3.2], ['DN50', 60.3, 3.6], ['DN65', 76.1, 3.6], ['DN80', 88.9, 4.0],
            ['DN100', 114.3, 4.5]] },
  mlcp: { name: ['Mehrschichtverbund', 'Металлопласт', 'Multilayer composite'], k_mm: 0.007,
    sizes: [['16x2', 16, 2], ['20x2', 20, 2], ['26x3', 26, 3], ['32x3', 32, 3], ['40x3.5', 40, 3.5],
            ['50x4', 50, 4], ['63x4.5', 63, 4.5]] },
  mepla: {
    name: ['Mehrschichtverbund Geberit Mepla', 'Металлопласт Geberit Mepla', 'Multilayer Geberit Mepla'], k_mm: 0.007,
    sizes: [['16x2.25', 16, 2.25], ['20x2.5', 20, 2.5], ['26x3', 26, 3], ['32x3', 32, 3], ['40x3.5', 40, 3.5], ['50x4', 50, 4], ['63x4.5', 63, 4.5]],
  },
};

function catalogSizes(mat) {
  const c = CATALOG[mat];
  if (!c) return [];
  return c.sizes.map(([label, d, s]) => ({ label, d_outer: d, wall: s, d_inner: d - 2 * s }))
    .sort((a, b) => a.d_inner - b.d_inner);
}

const DEFAULT_CRITERIA = () => ({
  v_max: 0.7, r_max: 150, min_d_inner_mm: 12, default_material: 'copper', snap_mm: 100,
  clear_mm: 20, insulation: 'geg', wall_h_mm: 2600, auto_rad: true, reserve_pct: 10,
  zeta: { elbow_90: 1.0, elbow_45: 0.4, tee_through: 0.4, tee_branch: 1.3 },
});

// ---------------- water properties (0..100 degC) ----------------
const CP_TABLE = [[0, 4217.0], [10, 4195.5], [20, 4181.8], [40, 4179.6], [60, 4184.1], [80, 4196.4], [100, 4216.0]];
function waterAt(t) {
  const rho = (999.83952 + 16.945176 * t - 7.9870401e-3 * t ** 2 - 46.170461e-6 * t ** 3
    + 105.56302e-9 * t ** 4 - 280.54253e-12 * t ** 5) / (1 + 16.879850e-3 * t);
  const mu = 2.414e-5 * Math.pow(10, 247.8 / (t + 273.15 - 140.0));
  let cp = CP_TABLE[CP_TABLE.length - 1][1];
  if (t <= CP_TABLE[0][0]) cp = CP_TABLE[0][1];
  else for (let i = 1; i < CP_TABLE.length; i++) {
    const [t0, c0] = CP_TABLE[i - 1], [t1, c1] = CP_TABLE[i];
    if (t <= t1) { cp = c0 + (c1 - c0) * (t - t0) / (t1 - t0); break; }
  }
  return { t, rho, mu, cp, nu: mu / rho };
}

// ---------------- single pipe ----------------
function frictionFactor(re, d, k) {
  if (re < 2320) return 64 / re;
  const rel = k / d;
  let lam = 0.25 / Math.log10(rel / 3.7 + 5.74 / re ** 0.9) ** 2;
  for (let i = 0; i < 50; i++) {
    const nw = (-2 * Math.log10(rel / 3.7 + 2.51 / (re * Math.sqrt(lam)))) ** -2;
    if (Math.abs(nw - lam) < 1e-12) { lam = nw; break; }
    lam = nw;
  }
  return lam;
}

function pipeDp(m, d, L, k, w, zeta) {
  const area = Math.PI * d * d / 4;
  const v = m / (w.rho * area);
  if (!(v > 0)) return { v: 0, re: 0, lam: 0, r: 0, dpf: 0, dpl: 0, dp: 0 };
  const re = v * d / w.nu;
  const lam = frictionFactor(re, d, k);
  const dyn = w.rho * v * v / 2;
  const r = lam / d * dyn;
  return { v, re, lam, r, dpf: r * L, dpl: zeta * dyn, dp: r * L + zeta * dyn };
}

// ---------------- geometry helpers ----------------
function segLenMM(P, s) {
  const a = P.nodes[s.a], b = P.nodes[s.b];
  return Math.hypot(b.x - a.x, b.y - a.y, (b.z || 0) - (a.z || 0));
}
function dirFrom(P, s, fromId) {
  const a = P.nodes[fromId], b = P.nodes[s.a === fromId ? s.b : s.a];
  const v = [b.x - a.x, b.y - a.y, (b.z || 0) - (a.z || 0)];
  const n = Math.hypot(...v);
  return n < 1e-9 ? [0, 0, 0] : v.map(c => c / n);
}
function deflectionDeg(dIn, dOut) {
  if (!dIn.some(Boolean) || !dOut.some(Boolean)) return 0;
  const dot = Math.max(-1, Math.min(1, dIn[0] * dOut[0] + dIn[1] * dOut[1] + dIn[2] * dOut[2]));
  return Math.acos(dot) * 180 / Math.PI;
}
const otherEnd = (s, id) => (s.a === id ? s.b : s.a);

function adjacency(P) {
  const adj = {};
  for (const id in P.nodes) adj[id] = [];
  for (const sid in P.segs) { const s = P.segs[sid]; adj[s.a].push(sid); adj[s.b].push(sid); }
  return adj;
}

// ---------------- fittings (bill of materials) ----------------
// Counted for every junction, independent of the calculation.
function countFittings(P, sizeOf) {
  const adj = adjacency(P);
  const f = { elbow_90: 0, elbow_45: 0, tee: 0, cross: 0, reducer: 0 };
  for (const id in P.nodes) {
    const n = P.nodes[id];
    if (n.kind !== 'junction') continue;
    const sids = adj[id];
    if (sids.length === 2) {
      const s1 = P.segs[sids[0]], s2 = P.segs[sids[1]];
      const dIn = dirFrom(P, s1, id).map(c => -c);
      const ang = deflectionDeg(dIn, dirFrom(P, s2, id));
      if (ang >= 60) f.elbow_90++; else if (ang >= 10) f.elbow_45++;
      const z1 = sizeOf(sids[0]), z2 = sizeOf(sids[1]);
      if (z1 && z2 && z1 !== z2) f.reducer++;
    } else if (sids.length === 3) f.tee++;
    else if (sids.length >= 4) f.cross++;
  }
  return f;
}

// ---------------- network solver (tree) ----------------
// Returns a result object; never throws for modelling problems.
// issues: [{lvl:'err'|'warn', k:i18nKey, a:[args], seg?, node?}]
function solveNetwork(P) {
  const C = P.criteria;
  const R = { ok: false, issues: [], segs: {}, terms: {}, index: null, pumpPa: 0, flowKgS: 0,
    volLH: 0, qTotal: 0, reach: {}, parent: {}, segOrder: [], loopSeg: null, fluid: null };
  const adj = adjacency(P);
  const srcs = Object.values(P.nodes).filter(n => n.kind === 'source');
  if (srcs.length === 0) { R.issues.push({ lvl: 'err', k: 'iss_nosource' }); return R; }
  if (srcs.length > 1) { R.issues.push({ lvl: 'err', k: 'iss_multisource' }); return R; }
  const dT = P.supply_temp_c - P.return_temp_c;
  const tm = (P.supply_temp_c + P.return_temp_c) / 2;
  if (!(dT > 0)) { R.issues.push({ lvl: 'err', k: 'iss_dt' }); return R; }
  if (!(tm >= 0 && tm <= 100)) { R.issues.push({ lvl: 'err', k: 'iss_temp' }); return R; }
  const w = waterAt(tm); R.fluid = w;
  const root = srcs[0].id;

  // orient tree (BFS)
  const parent = { [root]: null }, children = {}, order = [root];
  for (let qi = 0; qi < order.length; qi++) {
    const nid = order[qi]; children[nid] = [];
    for (const sid of adj[nid]) {
      if (sid === parent[nid]) continue;
      const o = otherEnd(P.segs[sid], nid);
      if (o in parent) { R.issues.push({ lvl: 'err', k: 'iss_loop', a: [sid], seg: sid }); R.loopSeg = sid; return R; }
      parent[o] = sid; children[nid].push(sid); R.segOrder.push(sid); order.push(o);
    }
  }
  R.parent = parent;
  for (const id of order) R.reach[id] = true;
  const unreach = Object.keys(P.nodes).filter(id => !R.reach[id]);
  if (unreach.length) R.issues.push({ lvl: 'warn', k: 'iss_unreach', a: [unreach.length], node: unreach[0] });

  // flows
  const mTerm = {};
  for (const id of order) {
    const n = P.nodes[id];
    if (n.kind !== 'terminal') continue;
    if (!(n.demand_w > 0)) R.issues.push({ lvl: 'warn', k: 'iss_demand', a: [n.name || id], node: id });
    mTerm[id] = Math.max(0, n.demand_w || 0) / (w.cp * dT);
  }
  const nodeFlow = {};
  for (let i = order.length - 1; i >= 0; i--) {
    const id = order[i];
    let f = mTerm[id] || 0;
    for (const sid of children[id]) f += nodeFlow[otherEnd(P.segs[sid], id)];
    nodeFlow[id] = f;
  }
  const segFlow = (sid, pid) => nodeFlow[otherEnd(P.segs[sid], pid)];

  // local resistances from topology
  const zeta = {};
  for (const sid of R.segOrder) zeta[sid] = 0;
  for (const id of order) {
    const kids = children[id];
    if (!kids.length) continue;
    const ps = parent[id];
    if (kids.length === 1 && ps !== null) {
      // dParent = direction of travel from the parent node into this node
      const dParent = dirFrom(P, P.segs[ps], id).map(c => -c);
      const ang = deflectionDeg(dParent, dirFrom(P, P.segs[kids[0]], id));
      if (ang >= 60) zeta[kids[0]] += C.zeta.elbow_90;
      else if (ang >= 10) zeta[kids[0]] += C.zeta.elbow_45;
    } else if (kids.length >= 2) {
      let through;
      if (ps !== null) {
        const dParent = dirFrom(P, P.segs[ps], id).map(c => -c);
        through = kids.reduce((b, sid) => (deflectionDeg(dParent, dirFrom(P, P.segs[sid], id))
          < deflectionDeg(dParent, dirFrom(P, P.segs[b], id)) ? sid : b));
      } else {
        through = kids.reduce((b, sid) => (segFlow(sid, id) > segFlow(b, id) ? sid : b));
      }
      for (const sid of kids) zeta[sid] += sid === through ? C.zeta.tee_through : C.zeta.tee_branch;
    }
  }
  for (const sid of R.segOrder) zeta[sid] += Number(P.segs[sid].zeta_extra) || 0;

  // sizing + pressure drop
  for (const id of order) {
    for (const sid of children[id]) {
      const s = P.segs[sid];
      const m = segFlow(sid, id);
      const sizes = catalogSizes(s.material);
      const warn = [];
      if (!sizes.length) { R.issues.push({ lvl: 'err', k: 'iss_material', a: [sid], seg: sid }); return R; }
      const k = CATALOG[s.material].k_mm / 1000;
      const L = segLenMM(P, s) / 1000;
      if (L < 1e-6) R.issues.push({ lvl: 'warn', k: 'iss_zero', a: [sid], seg: sid });
      let size = s.size ? sizes.find(z => z.label === s.size) : null;
      const auto = !size;
      if (s.size && !size) warn.push(['w_badsize', s.size]);
      if (auto) {
        for (const z of sizes) {
          if (z.d_inner < C.min_d_inner_mm) continue;
          const pf = pipeDp(m, z.d_inner / 1000, L, k, w, 0);
          if (pf.v <= C.v_max && pf.r <= C.r_max) { size = z; break; }
        }
        if (!size) { size = sizes[sizes.length - 1]; warn.push(['w_nosize']); }
      }
      const pf = pipeDp(m, size.d_inner / 1000, L, k, w, zeta[sid]);
      if (pf.v > C.v_max + 1e-9) warn.push(['w_vel', pf.v, C.v_max]);
      if (pf.r > C.r_max + 1e-9) warn.push(['w_r', pf.r, C.r_max]);
      R.segs[sid] = { id: sid, size: size.label, auto, d_inner: size.d_inner, d_outer: size.d_outer, L, m,
        lh: m / w.rho * 3.6e6, v: pf.v, re: pf.re, r: pf.r, zeta: zeta[sid],
        dpf: pf.dpf, dpl: pf.dpl, dp: pf.dp, warn };
      for (const wv of warn) R.issues.push({ lvl: 'warn', k: wv[0], a: [sid, ...wv.slice(1)], seg: sid });
    }
  }

  // paths, index circuit, balancing
  for (const id of order) {
    const n = P.nodes[id];
    if (n.kind !== 'terminal') continue;
    const path = [];
    let c = id;
    while (parent[c] !== null) { path.push(parent[c]); c = otherEnd(P.segs[parent[c]], c); }
    path.reverse();
    const pipes = path.reduce((acc, sid) => acc + R.segs[sid].dp, 0);
    R.terms[id] = { id, q: Math.max(0, n.demand_w || 0), m: mTerm[id], lh: mTerm[id] / w.rho * 3.6e6,
      path, pipesPa: 2 * pipes, pathPa: 2 * pipes + (Number(n.dp_fixed_pa) || 0), excess: 0 };
    R.qTotal += R.terms[id].q;
  }
  const tids = Object.keys(R.terms);
  if (!tids.length) R.issues.push({ lvl: 'warn', k: 'iss_noterm' });
  else {
    R.index = tids.reduce((b, t) => (R.terms[t].pathPa > R.terms[b].pathPa ? t : b));
    const idx = R.terms[R.index].pathPa;
    for (const t of tids) R.terms[t].excess = idx - R.terms[t].pathPa;
    R.pumpPa = idx + (Number(P.nodes[root].source_dp_pa) || 0);
  }
  R.flowKgS = nodeFlow[root];
  R.volLH = R.flowKgS / w.rho * 3.6e6;
  R.headM = R.pumpPa / (w.rho * 9.81);
  R.ok = true;
  return R;
}

// ---------------- insulation and clearance (rules applied to the drawn geometry) ----------------
// Minimum insulation thickness for heating / hot-water pipes, GEG Anlage 8 lines 1-4
// (lambda = 0.035 W/(m K)). Reduced values for wall penetrations etc. are not applied here.
function insulationGEG(dInnerMM) {
  if (dInnerMM <= 22) return 20;
  if (dInnerMM <= 35) return 30;
  if (dInnerMM <= 100) return dInnerMM;
  return 100;
}

// Floor build-up of every storey: top of the raw slab and finished floor level. Pipes between the two lie in
// the levelling layer on the slab; GEG Anlage 8 line 7 then asks for 6 mm insulation only.
function floorBuildUps(B) {
  if (!B || !Array.isArray(B.floors) || !B.cons) return [];
  const fl = [...B.floors].sort((a, b) => a.elev - b.elev);
  return fl.map((f, i) => {
    const cons = i === 0 ? B.cons.floor_ground : B.cons.ceiling;
    let above = 0, pipeLayer = 0;
    for (const [m, d] of (cons && cons.layers) || []) { if (m === 'concrete') break; above += d; pipeLayer = d; }
    return { id: f.id, elev: f.elev, slabTop: f.elev - above, layer: pipeLayer, buildUp: above };
  });
}
const inFloorLayer = (B, z) => floorBuildUps(B).some(u => z > u.slabTop - 1 && z < u.elev - 1);

// Closest points between 3D segments p1-q1 and p2-q2 (Ericson, Real-Time Collision Detection 5.1.9)
function segSegClosest(p1, q1, p2, q2) {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const d1 = sub(q1, p1), d2 = sub(q2, p2), r = sub(p1, p2);
  const a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r);
  const cl = x => Math.max(0, Math.min(1, x));
  let s, t;
  if (a <= 1e-12 && e <= 1e-12) { s = 0; t = 0; }
  else if (a <= 1e-12) { s = 0; t = cl(f / e); }
  else {
    const c = dot(d1, r);
    if (e <= 1e-12) { t = 0; s = cl(-c / a); }
    else {
      const b = dot(d1, d2), den = a * e - b * b;
      s = den > 1e-12 ? cl((b * f - c * e) / den) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = cl(-c / a); } else if (t > 1) { t = 1; s = cl((b - c) / a); }
    }
  }
  const c1 = [p1[0] + d1[0] * s, p1[1] + d1[1] * s, p1[2] + d1[2] * s], c2 = [p2[0] + d2[0] * t, p2[1] + d2[1] * t, p2[2] + d2[2] * t];
  return { d: Math.hypot(...sub(c1, c2)), c1, c2 };
}

// Outer radius of a pipe incl. insulation [mm]; size from the calculation result or the fixed size.
function pipeOuterRadius(P, R, sid) {
  const s = P.segs[sid];
  const label = (R && R.segs[sid] && R.segs[sid].size) || s.size;
  const z = catalogSizes(s.material).find(q => q.label === label) || catalogSizes(s.material)[0];
  if (!z) return 0;
  const A = P.nodes[s.a], Bn = P.nodes[s.b];
  const floor = P.building && inFloorLayer(P.building, A.z || 0) && inFloorLayer(P.building, Bn.z || 0);
  const ins = P.criteria.insulation === 'none' ? 0 : floor ? 6 : insulationGEG(z.d_inner);
  return z.d_outer / 2 + ins;
}

// Pairs of pipes (not connected to each other) whose insulated surfaces are closer than clear_mm.
function clearanceCheck(P, R) {
  const minC = Number(P.criteria.clear_mm);
  if (!(minC >= 0)) return [];
  const ids = Object.keys(P.segs), out = [], geo = {};
  for (const sid of ids) {
    const s = P.segs[sid], A = P.nodes[s.a], B = P.nodes[s.b];
    const p = [A.x, A.y, A.z || 0], q = [B.x, B.y, B.z || 0], r = pipeOuterRadius(P, R, sid);
    geo[sid] = { s, p, q, r, lo: [Math.min(p[0], q[0]) - r, Math.min(p[1], q[1]) - r, Math.min(p[2], q[2]) - r], hi: [Math.max(p[0], q[0]) + r, Math.max(p[1], q[1]) + r, Math.max(p[2], q[2]) + r] };
  }
  for (let i = 0; i < ids.length; i++) {
    const g1 = geo[ids[i]];
    for (let j = i + 1; j < ids.length; j++) {
      const g2 = geo[ids[j]];
      if (g1.s.a === g2.s.a || g1.s.a === g2.s.b || g1.s.b === g2.s.a || g1.s.b === g2.s.b) continue;
      const m = minC;
      if (g1.lo[0] > g2.hi[0] + m || g2.lo[0] > g1.hi[0] + m || g1.lo[1] > g2.hi[1] + m || g2.lo[1] > g1.hi[1] + m || g1.lo[2] > g2.hi[2] + m || g2.lo[2] > g1.hi[2] + m) continue;
      const c = segSegClosest(g1.p, g1.q, g2.p, g2.q), clear = c.d - g1.r - g2.r;
      if (clear < minC) out.push({ a: ids[i], b: ids[j], clear, at: [(c.c1[0] + c.c2[0]) / 2, (c.c1[1] + c.c2[1]) / 2, (c.c1[2] + c.c2[2]) / 2] });
    }
  }
  return out;
}

// ---------------- room heat load (SIMPLIFIED, not DIN EN 12831 compliant yet) ----------------
// Phi_T = sum A*(U+dU_tb)*f*(ti-te) ; Phi_V = 0.34 Wh/(m3K) * n * V * (ti-te)
function heatLoadSimple(r) {
  const dt = r.ti - r.te;
  const vol = r.area * r.height;
  const phiT = r.comps.reduce((s, c) => s + c.a * (c.u + r.dU) * c.f * dt, 0);
  const phiV = 0.34 * r.n * vol * dt;
  return { dt, vol, phiT, phiV, total: phiT + phiV };
}

if (typeof module !== 'undefined') {
  module.exports = { CATALOG, catalogSizes, DEFAULT_CRITERIA, waterAt, frictionFactor, pipeDp,
    solveNetwork, countFittings, segLenMM, adjacency, otherEnd, heatLoadSimple,
    insulationGEG, segSegClosest, clearanceCheck, pipeOuterRadius, floorBuildUps, inFloorLayer };
}
