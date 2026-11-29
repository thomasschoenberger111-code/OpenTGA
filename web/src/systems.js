// ===================================================================
// OpenTGA building services generated from the building model
//   * sanitary fixtures (catalogue)
//   * orthogonal auto-routing per floor with shafts/risers
//   * drinking water PWC / PWH / PWH-C, peak flow DIN 1988-300
//   * drainage, DU method DIN EN 12056-2 / DIN 1986-100
//   * ventilation unit with supply/extract duct networks
//   * heating plant components derived from the network calculation
// Values are typical and simplified; they are not a substitute for a
// design check by a qualified engineer.
// ===================================================================

// c, h: design flow cold/hot V_R [l/s]; du: discharge unit [l/s]; dn: connection DN; w, d, ht: size [mm]; p: min. flow pressure [bar]
const FIXTURES = {
  wc: { name: ['WC (Spülkasten 6 l)', 'Унитаз (бачок 6 л)', 'WC (6 l cistern)'], c: 0.13, h: 0, du: 2.0, dn: 100, w: 380, d: 650, ht: 400, p: 0.5 },
  wt: { name: ['Waschtisch', 'Умывальник', 'Washbasin'], c: 0.07, h: 0.07, du: 0.5, dn: 40, w: 600, d: 450, ht: 850, p: 1.0 },
  hwb: { name: ['Handwaschbecken', 'Раковина для рук', 'Hand basin'], c: 0.07, h: 0.07, du: 0.5, dn: 40, w: 450, d: 350, ht: 850, p: 1.0 },
  du: { name: ['Dusche', 'Душ', 'Shower'], c: 0.15, h: 0.15, du: 0.6, dn: 50, w: 900, d: 900, ht: 60, p: 1.0 },
  bw: { name: ['Badewanne', 'Ванна', 'Bathtub'], c: 0.15, h: 0.15, du: 0.8, dn: 50, w: 1700, d: 750, ht: 600, p: 1.0 },
  sp: { name: ['Spüle', 'Мойка', 'Kitchen sink'], c: 0.07, h: 0.07, du: 0.8, dn: 50, w: 800, d: 600, ht: 900, p: 1.0 },
  gs: { name: ['Geschirrspüler', 'Посудомоечная машина', 'Dishwasher'], c: 0.07, h: 0, du: 0.8, dn: 50, w: 600, d: 600, ht: 850, p: 1.0 },
  wm: { name: ['Waschmaschine', 'Стиральная машина', 'Washing machine'], c: 0.15, h: 0, du: 0.8, dn: 50, w: 600, d: 600, ht: 850, p: 1.0 },
};
// system colours (common practice in German TGA plans)
const SYSCOL = { vl: '#d42a3c', rl: '#2f6fd6', pwc: '#2e9e4f', pwh: '#e0482a', pwhc: '#9b4dca', ww: '#8a6a3f', zul: '#3fa0e8', abl: '#e3a21a', aul: '#55b04a', fol: '#9c7b55' };
const SYS_GROUPS = { hzg: ['vl', 'rl'], tw: ['pwc', 'pwh', 'pwhc'], aw: ['ww'], lu: ['zul', 'abl', 'aul', 'fol'] };

// DIN 1988-300, residential buildings: V_S = a * (sum V_R)^b - c
function peakFlow(sumVR, maxVR) {
  if (sumVR <= 0) return 0;
  const vs = 1.48 * Math.pow(sumVR, 0.19) - 0.94;
  return Math.min(sumVR, Math.max(maxVR, vs));
}
// DIN EN 12056-2 system I, dwellings: Q_ww = K * sqrt(sum DU), K = 0.5
const wasteFlow = (sumDU, maxDU) => Math.max(maxDU, 0.5 * Math.sqrt(Math.max(0, sumDU)));
// horizontal pipes 2 % slope, half full (typical values); stack DN 100 with main venting 4.0 l/s
const DRAIN_DN = [[50, 0.9], [70, 1.9], [90, 3.3], [100, 4.4], [125, 7.9], [150, 12.8]];
const DUCT_DN = [80, 100, 125, 160, 200, 250];

// connection point of a fixture: 'back' mm from the centre towards its back side, 'side' mm to the left
function fxPt(f, back, side) {
  const r = (f.rot || 0) * Math.PI / 180, bx = Math.sin(r), by = -Math.cos(r);
  return { x: Math.round(f.x + bx * back - by * side), y: Math.round(f.y + by * back + bx * side) };
}
// ---------------- orthogonal router ----------------
// Builds a tree from root to all targets with L-shaped legs that attach to the nearest point of the tree.
function routeOrtho(root, targets) {
  const pts = [{ x: root.x, y: root.y, parent: -1, ref: null }];
  const eq = (a, b) => Math.abs(a - b) < 0.5;
  const order = targets.map((_, i) => i).sort((i, j) => (Math.abs(targets[j].x - root.x) + Math.abs(targets[j].y - root.y)) - (Math.abs(targets[i].x - root.x) + Math.abs(targets[i].y - root.y)));
  for (const k of order) {
    const T = targets[k];
    let best = { d: Infinity, node: 0, x: root.x, y: root.y, dir: null };
    pts.forEach((p, i) => {
      const d = Math.abs(p.x - T.x) + Math.abs(p.y - T.y);
      if (d < best.d - 0.5) best = { d, node: i, x: p.x, y: p.y, dir: null };
      if (p.parent < 0) return;
      const q = pts[p.parent];
      if (eq(p.y, q.y) && !eq(p.x, q.x)) {
        const x = Math.max(Math.min(p.x, q.x), Math.min(Math.max(p.x, q.x), T.x)), d2 = Math.abs(x - T.x) + Math.abs(p.y - T.y);
        if (d2 < best.d - 0.5) best = { d: d2, node: i, x, y: p.y, dir: 'h', split: true };
      } else if (eq(p.x, q.x) && !eq(p.y, q.y)) {
        const y = Math.max(Math.min(p.y, q.y), Math.min(Math.max(p.y, q.y), T.y)), d2 = Math.abs(p.x - T.x) + Math.abs(y - T.y);
        if (d2 < best.d - 0.5) best = { d: d2, node: i, x: p.x, y, dir: 'v', split: true };
      }
    });
    let attach = best.node;
    if (best.split) {
      const p = pts[best.node], q = pts[p.parent];
      if (eq(best.x, p.x) && eq(best.y, p.y)) attach = best.node;
      else if (eq(best.x, q.x) && eq(best.y, q.y)) attach = p.parent;
      else { pts.push({ x: best.x, y: best.y, parent: p.parent, ref: null }); p.parent = pts.length - 1; attach = pts.length - 1; }
    }
    const A = pts[attach];
    const corner = best.dir === 'h' ? [A.x, T.y] : best.dir === 'v' ? [T.x, A.y] : (Math.abs(T.x - A.x) >= Math.abs(T.y - A.y) ? [T.x, A.y] : [A.x, T.y]);
    let par = attach;
    if (!(eq(corner[0], A.x) && eq(corner[1], A.y)) && !(eq(corner[0], T.x) && eq(corner[1], T.y))) { pts.push({ x: corner[0], y: corner[1], parent: par, ref: null }); par = pts.length - 1; }
    pts.push({ x: T.x, y: T.y, parent: par, ref: T.ref });
  }
  return pts;
}
// accumulate loads (objects with numeric fields; keys starting with "max" take the maximum) from targets to the root
function accumulate(pts, loadOf) {
  const acc = pts.map(() => null);
  const add = (a, b) => { if (!a) return { ...b }; const o = { ...a }; for (const k in b) o[k] = k.startsWith('max') ? Math.max(o[k] || 0, b[k]) : (o[k] || 0) + b[k]; return o; };
  pts.forEach((p, i) => {
    if (!p.ref) return;
    const l = loadOf(p.ref); if (!l) return;
    for (let j = i; j >= 0 && pts[j].parent >= 0; j = pts[j].parent) acc[j] = add(acc[j], l);
  });
  return acc; // acc[i] = load on the edge i -> parent(i)
}

// ---------------- equipment and shafts ----------------
function equipOf(P, B) {
  const e = B.equip || {};
  const src = Object.values(P.nodes).find(n => n.kind === 'source');
  const fl = [...B.floors].sort((a, b) => a.elev - b.elev), f0 = fl[0];
  const bx = B.rooms.length ? B.rooms.reduce((q, r) => [Math.min(q[0], r.x0), Math.min(q[1], r.y0), Math.max(q[2], r.x1), Math.max(q[3], r.y1)], [Infinity, Infinity, -Infinity, -Infinity]) : [0, 0, 10000, 8000];
  const base = src ? { x: src.x, y: src.y } : { x: bx[0] + 1000, y: bx[3] - 1000 };
  const fx = B.fixtures || [], cnt = r => fx.filter(f => f.room === r.id).length + (fx.some(f => f.room === r.id && f.type === 'wc') ? 10 : 0);
  const wet = B.rooms.filter(r => cnt(r) > 0).sort((a, b) => cnt(b) - cnt(a))[0];
  const d = (k, x, y) => (e[k] && Number.isFinite(e[k].x) ? e[k] : { x, y });
  return {
    floor: f0.id,
    meter: d('meter', base.x + 1500, base.y + 800), store: d('store', base.x + 1300, base.y - 400), buffer: d('buffer', base.x + 800, base.y - 900),
    mag: d('mag', base.x - 500, base.y - 900), unit: d('unit', base.x - 1300, base.y + 600),
    shaft: d('shaft', wet ? wet.x0 + 300 : base.x - 1500, wet ? wet.y0 + 350 : base.y - 1500), vshaft: d('vshaft', base.x - 2300, base.y + 900),
    exit: d('exit', base.x + 500, bx[3]), outdoor: d('outdoor', bx[2] + 1100, base.y),
    persons: Number.isFinite(e.persons) ? e.persons : 4, gen: e.gen === 'gas' ? 'gas' : 'hp',
  };
}

// ---------------- main: all systems ----------------
function buildSystems(P, B, G, WL, R) {
  const out = { segs: [], equip: [], labels: [], issues: [], marks: [], water: null, drain: null, vent: null, heat: null };
  if (!B.rooms.length) return out;
  const fl = [...B.floors].sort((a, b) => a.elev - b.elev), f0 = fl[0], E = equipOf(P, B), fixtures = (B.fixtures || []).filter(f => FIXTURES[f.type]);
  out.E = E;
  const floorOf = id => B.floors.find(f => f.id === id) || f0;
  const roomOf = id => B.rooms.find(r => r.id === id);
  const fxFloor = f => { const r = roomOf(f.room); return r ? floorOf(r.floor) : f0; };
  const outerTop = fl[fl.length - 1].elev + fl[fl.length - 1].height;
  const L0 = WL && WL[f0.id], T = L0 ? L0.T : 360;
  const seg = (sys, a, b, d, label, extra = {}) => { if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 1) out.segs.push({ sys, a, b, d, label, ...extra }); };
  const cpw = 4190;

  // ---- drinking water ----
  const wLoad = (key) => fx => { const F = FIXTURES[fx.type], v = F[key]; return v > 0 ? { sum: v, max: v, n: 1, maxP: F.p } : null; };
  const mlcp = catalogSizes('mlcp');
  const sizeW = q => { for (const z of mlcp) { if (z.d_inner < 12) continue; if (q / 1000 / (Math.PI * (z.d_inner / 1000) ** 2 / 4) <= 2.0) return z; } return mlcp[mlcp.length - 1]; };
  const water = { pwc: { L: 0, vs: 0 }, pwh: { L: 0, vs: 0 }, circ: null, reserve: Infinity, worst: null, store: Math.max(120, E.persons * 50) };
  const pipeNet = (key, sys, root, shaft, off, zRel) => {
    const users = fixtures.filter(f => FIXTURES[f.type][key] > 0);
    if (!users.length) return null;
    const byFloor = {}; for (const f of users) (byFloor[fxFloor(f).id] = byFloor[fxFloor(f).id] || []).push(f);
    const upper = fl.filter(f => f !== f0 && byFloor[f.id]);
    const loadF = wLoad(key), trees = [];
    const sumLoads = list => list.map(loadF).reduce((a, b) => (a ? { sum: a.sum + b.sum, max: Math.max(a.max, b.max), n: a.n + b.n, maxP: Math.max(a.maxP, b.maxP) } : { ...b }), null);
    const pt = f => { const c = fxPt(f, FIXTURES[f.type].d / 2 - 60, key === 'c' ? 60 : -60); return { x: c.x, y: c.y, ref: f }; };
    // upper floors first (fed from the shaft)
    const shaftLoad = upper.length ? sumLoads(upper.flatMap(f => byFloor[f.id])) : null;
    for (const f of [f0, ...upper]) {
      const list = byFloor[f.id] || [];
      const targets = list.map(pt);
      if (f === f0 && shaftLoad) targets.push({ x: shaft.x + off, y: shaft.y + off, ref: { shaft: true } });
      if (!targets.length) continue;
      const rootPt = f === f0 ? { x: root.x + off, y: root.y + off } : { x: shaft.x + off, y: shaft.y + off };
      const pts = routeOrtho(rootPt, targets), acc = accumulate(pts, ref => (ref.shaft ? (f === f0 ? sumLoadsAbove(f) : null) : loadF(ref)));
      trees.push({ f, pts, acc });
    }
    function sumLoadsAbove(f) { return sumLoads(upper.filter(u => u.elev > f.elev).flatMap(u => byFloor[u.id])); }
    const w = waterAt(key === 'c' ? 10 : 60), k = 0.007 / 1000;
    let Ltot = 0, vsMax = 0;
    const paths = [];
    for (const tr of trees) {
      const z = tr.f.elev + zRel;
      tr.pts.forEach((p, i) => {
        if (p.parent < 0 || !tr.acc[i]) return;
        const q = tr.pts[p.parent], l = tr.acc[i], vs = peakFlow(l.sum, l.max), z2 = sizeW(vs), L = Math.hypot(p.x - q.x, p.y - q.y) / 1000;
        const pf = pipeDp(vs * w.rho / 1000, z2.d_inner / 1000, L, k, w, 0);
        p.dp = pf.dp * 1.3; p.vs = vs; Ltot += L; vsMax = Math.max(vsMax, vs);
        seg(sys, [p.x, p.y, z], [q.x, q.y, z], z2.d_outer, z2.label, { q: vs, v: pf.v });
      });
      // risers to the fixtures (from the floor line to the outlet height)
      tr.pts.forEach(p => { if (p.ref && !p.ref.shaft) { const F = FIXTURES[p.ref.type]; seg(sys, [p.x, p.y, z], [p.x, p.y, tr.f.elev + Math.max(150, Math.min(F.ht, 900))], 16, '16x2'); } });
    }
    // shaft riser between the floors
    if (shaftLoad) {
      const vs = peakFlow(shaftLoad.sum, shaftLoad.max), z2 = sizeW(vs);
      const top = upper[upper.length - 1];
      seg(sys, [shaft.x + off, shaft.y + off, f0.elev + zRel], [shaft.x + off, shaft.y + off, top.elev + zRel], z2.d_outer, z2.label, { q: vs, riser: true });
      Ltot += (top.elev - f0.elev) / 1000;
    }
    // flow pressure check to every fixture: 4.0 bar after the pressure reducer
    for (const tr of trees) tr.pts.forEach((p, i) => {
      if (!p.ref || p.ref.shaft) return;
      let dp = 0; for (let j = i; j >= 0 && tr.pts[j].parent >= 0; j = tr.pts[j].parent) dp += tr.pts[j].dp || 0;
      if (tr.f !== f0) { const tr0 = trees[0]; const si = tr0.pts.findIndex(q => q.ref && q.ref.shaft); for (let j = si; j >= 0 && tr0.pts[j].parent >= 0; j = tr0.pts[j].parent) dp += tr0.pts[j].dp || 0; }
      const F = FIXTURES[p.ref.type], geo = (tr.f.elev + F.ht - (f0.elev + 300)) / 1000 * 0.0981;
      const need = dp / 1e5 + geo + F.p + 0.2; // + fittings/angle valve 0.2 bar
      paths.push({ fx: p.ref, need });
    });
    return { L: Ltot, vs: vsMax, paths, trees };
  };
  const pwc = pipeNet('c', 'pwc', E.meter, E.shaft, 0, 300);
  const pwh = pipeNet('h', 'pwh', E.store, E.shaft, 90, 300);
  if (pwc) { for (const p of pwc.paths) { const r = 4.0 - p.need; if (r < water.reserve) { water.reserve = r; water.worst = p.fx; } } }
  if (pwh) {
    for (const p of pwh.paths) { const r = 4.0 - p.need - 0.1; if (r < water.reserve) { water.reserve = r; water.worst = p.fx; } }
    // circulation PWH-C along the path to the farthest hot fixture on every floor, back to the storage
    let Lc = 0;
    for (const tr of pwh.trees) {
      let far = -1, fd = -1;
      tr.pts.forEach((p, i) => { if (!p.ref || p.ref.shaft) return; let d = 0; for (let j = i; j >= 0 && tr.pts[j].parent >= 0; j = tr.pts[j].parent) d += Math.abs(tr.pts[j].x - tr.pts[tr.pts[j].parent].x) + Math.abs(tr.pts[j].y - tr.pts[tr.pts[j].parent].y); if (d > fd) { fd = d; far = i; } });
      if (far < 0) continue;
      const z = tr.f.elev + 300, o = 90;
      for (let j = tr.pts[far].parent, prev = far; j >= 0; prev = j, j = tr.pts[j].parent) {
        const a = tr.pts[prev], b = tr.pts[j];
        if (prev !== far) { seg('pwhc', [a.x + o, a.y + o, z], [b.x + o, b.y + o, z], 16, '16x2'); Lc += Math.hypot(a.x - b.x, a.y - b.y) / 1000; }
      }
    }
    if (fl.length > 1 && pwh.trees.length > 1) seg('pwhc', [E.shaft.x + 180, E.shaft.y + 180, f0.elev + 300], [E.shaft.x + 180, E.shaft.y + 180, fl[fl.length - 1].elev + 300], 16, '16x2', { riser: true });
    const qLoss = (pwh.L + Lc) * 7; // W, insulated pipes approx. 7 W/m
    water.circ = { L: Lc, qLoss, flow: qLoss / (1.163 * 5) }; // l/h at 5 K temperature drop
  }
  if (Number.isFinite(water.reserve) && water.reserve < 0) out.issues.push({ lvl: 'warn', k: 'iss_wpress', a: [fmtSafe(water.reserve)] });
  water.ok = water.reserve >= 0;
  const strip = n => (n ? { L: n.L, vs: n.vs } : { L: 0, vs: 0 });
  water.pwc = strip(pwc); water.pwh = strip(pwh);
  water.sumC = fixtures.reduce((a, f) => a + FIXTURES[f.type].c, 0); water.sumH = fixtures.reduce((a, f) => a + FIXTURES[f.type].h, 0);
  water.vsHouse = peakFlow(water.sumC + water.sumH, Math.max(0, ...fixtures.map(f => FIXTURES[f.type].c + FIXTURES[f.type].h)));
  water.n = fixtures.length;
  out.water = water;
  if (fixtures.length) { out.marks.push({ k: 'shaft', x: E.shaft.x, y: E.shaft.y, all: true }); out.marks.push({ k: 'exit', x: E.exit.x, y: E.exit.y, floor: f0.id }); }
  // house connection: from the public main through the wall to the meter
  if (fixtures.length) {
  const wallY = (() => { const r = B.rooms.find(q => E.meter.x >= q.x0 && E.meter.x <= q.x1 && E.meter.y >= q.y0 && E.meter.y <= q.y1 && q.floor === f0.id); return r ? r.y1 + T : E.meter.y + 600; })();
  seg('pwc', [E.meter.x, wallY + 2500, -1200], [E.meter.x, wallY, -1200], 40, 'PE 32', { conn: true });
  seg('pwc', [E.meter.x, wallY, -1200], [E.meter.x, E.meter.y, -1200], 40, 'PE 32', { conn: true });
  seg('pwc', [E.meter.x, E.meter.y, -1200], [E.meter.x, E.meter.y, f0.elev + 300], 32, '32x3', { conn: true });
  out.labels.push({ key: 'lbl_conn_in', x: E.meter.x, y: wallY + 2600, floor: f0.id, col: SYSCOL.pwc });
  out.equip.push({ kind: 'meter', x: E.meter.x, y: E.meter.y, z: f0.elev + 600, floor: f0.id, w: 600, d: 200, h: 300, shape: 'box', label: 'WZ · F · DMV', col: SYSCOL.pwc });
  if (pwh) out.equip.push({ kind: 'store', x: E.store.x, y: E.store.y, z: f0.elev, floor: f0.id, w: 650, d: 650, h: 1500, shape: 'cyl', label: `TWW ${water.store} l`, col: '#f2a65a' });
  }

  // ---- drainage ----
  const dLoad = fx => { const F = FIXTURES[fx.type]; return { sum: F.du, max: F.du, maxDN: F.dn, n: 1 }; };
  if (fixtures.length) {
    const byFloor = {}; for (const f of fixtures) (byFloor[fxFloor(f).id] = byFloor[fxFloor(f).id] || []).push(f);
    const upper = fl.filter(f => f !== f0 && byFloor[f.id]);
    const sumD = list => list.map(dLoad).reduce((a, b) => (a ? { sum: a.sum + b.sum, max: Math.max(a.max, b.max), maxDN: Math.max(a.maxDN, b.maxDN), n: a.n + b.n } : { ...b }), null);
    const stackLoad = upper.length ? sumD(upper.flatMap(f => byFloor[f.id])) : null;
    const dnFor = (q, minDN) => { for (const [dn, cap] of DRAIN_DN) if (dn >= minDN && q <= cap) return dn; return 150; };
    const sx = E.shaft.x - 140, sy = E.shaft.y - 140, exitY = E.exit.y + T, slope = 0.02;
    const pt = f => { const F = FIXTURES[f.type], c = fxPt(f, f.type === 'wc' ? F.d / 2 - 150 : F.d / 2 - 120, f.type === 'wc' ? 0 : 160); return { x: c.x, y: c.y, ref: f }; };
    let maxQ = 0;
    const trees = [];
    for (const f of upper) {
      const pts = routeOrtho({ x: sx, y: sy }, (byFloor[f.id] || []).map(pt)), acc = accumulate(pts, dLoad);
      trees.push({ f, pts, acc, z: () => f.elev - 180 });
    }
    { // ground floor: collector pipe below the slab, slope towards the exit
      const targets = (byFloor[f0.id] || []).map(pt);
      if (stackLoad) targets.push({ x: sx, y: sy, ref: { stack: true } });
      const pts = routeOrtho({ x: E.exit.x, y: E.exit.y }, targets), acc = accumulate(pts, ref => (ref.stack ? stackLoad : dLoad(ref)));
      trees.push({ f: f0, pts, acc, ground: true });
    }
    const zSlab = -(consThickness(B.cons.floor_ground)) - 150;
    for (const tr of trees) {
      // distance along the tree to the root for slope
      const dist = tr.pts.map(() => 0);
      tr.pts.forEach((p, i) => { let d = 0; for (let j = i; tr.pts[j].parent >= 0; j = tr.pts[j].parent) d += Math.abs(tr.pts[j].x - tr.pts[tr.pts[j].parent].x) + Math.abs(tr.pts[j].y - tr.pts[tr.pts[j].parent].y); dist[i] = d; });
      const maxD = Math.max(...dist);
      // ground floor: collector below the slab; upper floors: connection pipes in the floor build-up, 1 % towards the stack
      const zOf = i => (tr.ground ? zSlab - slope * (maxD - dist[i]) : tr.f.elev - 120 - 0.01 * (maxD - dist[i]));
      tr.pts.forEach((p, i) => {
        if (p.parent < 0 || !tr.acc[i]) return;
        const l = tr.acc[i], q = wasteFlow(l.sum, l.max), dn = dnFor(q, tr.ground ? Math.max(100, l.maxDN) : l.maxDN);
        maxQ = Math.max(maxQ, q);
        seg('ww', [p.x, p.y, zOf(i)], [tr.pts[p.parent].x, tr.pts[p.parent].y, zOf(p.parent)], dn + 10, `DN ${dn}`, { q });
      });
      tr.pts.forEach((p, i) => { if (p.ref && !p.ref.stack) seg('ww', [p.x, p.y, zOf(i)], [p.x, p.y, tr.f.elev + 50], FIXTURES[p.ref.type].dn + 10, `DN ${FIXTURES[p.ref.type].dn}`); });
      tr.zRoot = zOf(0); tr.zStack = (() => { const i = tr.pts.findIndex(q => q.ref && q.ref.stack); return i >= 0 ? zOf(i) : null; })();
    }
    const gt = trees[trees.length - 1];
    let qStack = 0;
    if (stackLoad) {
      qStack = wasteFlow(stackLoad.sum, stackLoad.max);
      const topF = upper[upper.length - 1];
      seg('ww', [sx, sy, gt.zStack ?? zSlab], [sx, sy, outerTop + 500], 110, `DN 100`, { q: qStack, riser: true, stack: true });
      if (qStack > 4.0) out.issues.push({ lvl: 'warn', k: 'iss_stack', a: [fmtSafe(qStack)] });
      void topF;
    }
    // exit through the foundation to the inspection chamber and the public sewer
    const qOut = wasteFlow(fixtures.reduce((a, f) => a + FIXTURES[f.type].du, 0), Math.max(...fixtures.map(f => FIXTURES[f.type].du)));
    const zx = gt.zRoot, pit = { x: E.exit.x, y: exitY + 2000 };
    seg('ww', [E.exit.x, E.exit.y, zx], [E.exit.x, exitY, zx - slope * (exitY - E.exit.y)], 160, 'DN 150', { q: qOut, conn: true });
    seg('ww', [E.exit.x, exitY, zx - slope * (exitY - E.exit.y)], [pit.x, pit.y, zx - slope * (pit.y - E.exit.y)], 160, 'DN 150', { q: qOut, conn: true });
    seg('ww', [pit.x, pit.y, zx - slope * (pit.y - E.exit.y)], [pit.x, pit.y + 2500, zx - slope * (pit.y + 2500 - E.exit.y)], 160, 'DN 150', { q: qOut, conn: true });
    out.equip.push({ kind: 'pit', x: pit.x, y: pit.y, z: zx - 600, floor: f0.id, w: 1000, d: 1000, h: Math.abs(zx) + 450, shape: 'cyl', label: 'RS DN 1000', col: '#8a6a3f' });
    out.labels.push({ key: 'lbl_conn_out', x: pit.x, y: pit.y + 2700, floor: f0.id, col: SYSCOL.ww });
    out.drain = { sumDU: fixtures.reduce((s, f) => s + FIXTURES[f.type].du, 0), q: qOut, qStack, maxQ, depth: zx - slope * (pit.y - E.exit.y) };
  }

  // ---- ventilation (supply and extract duct networks) ----
  const mech = B.vent.system === 'mech';
  if (mech) {
    // terminals in the ceiling, kept clear of the room label in the middle of the room
    const terminal = (r, kind) => ({ x: Math.round((r.x0 + r.x1) / 2 + (kind === 'abl' ? 300 : -300)), y: Math.round((r.y0 + r.y1) / 2 + Math.min(1200, (r.y1 - r.y0) * 0.27)), ref: { room: r, q: kind === 'zul' ? r.sup : r.ext } });
    const rho = 1.2, air = { rho, mu: 1.8e-5, nu: 1.5e-5, cp: 1005 };
    const sizeD = q => { const vmax = q > 100 ? 3.0 : 2.5; for (const dn of DUCT_DN) if (q / 3600 / (Math.PI * (dn / 1000) ** 2 / 4) <= vmax) return dn; return 250; };
    const res = {};
    for (const [kind, off] of [['zul', -150], ['abl', 150]]) {
      const rooms = B.rooms.filter(r => (kind === 'zul' ? r.sup : r.ext) > 0);
      if (!rooms.length) continue;
      const byF = {}; for (const r of rooms) (byF[r.floor] = byF[r.floor] || []).push(r);
      const upper = fl.filter(f => f !== f0 && byF[f.id]);
      const upQ = upper.reduce((s, f) => s + byF[f.id].reduce((a, r) => a + (kind === 'zul' ? r.sup : r.ext), 0), 0);
      let maxPath = 0, total = 0;
      const trees = [];
      for (const f of [f0, ...upper]) {
        const targets = (byF[f.id] || []).map(r => terminal(r, kind));
        if (f === f0 && upQ > 0) targets.push({ x: E.vshaft.x + off, y: E.vshaft.y, ref: { shaft: true, q: upQ } });
        if (!targets.length) continue;
        const root = f === f0 ? { x: E.unit.x + off, y: E.unit.y } : { x: E.vshaft.x + off, y: E.vshaft.y };
        const pts = routeOrtho(root, targets), acc = accumulate(pts, ref => ({ q: ref.q || 0 }));
        trees.push({ f, pts, acc });
      }
      const dpEdge = (q, dn, L) => { const pf = pipeDp(q / 3600 * rho, dn / 1000, L, 0.15e-3, air, 0); return pf.dp; };
      for (const tr of trees) {
        const z = tr.f.elev + tr.f.height - 420;
        tr.pts.forEach((p, i) => {
          if (p.parent < 0 || !tr.acc[i]) return;
          const q = tr.acc[i].q, dn = sizeD(q), L = Math.hypot(p.x - tr.pts[p.parent].x, p.y - tr.pts[p.parent].y) / 1000;
          p.dp = dpEdge(q, dn, L) * 1.5 + 2; // bends and branches
          seg(kind, [p.x, p.y, z], [tr.pts[p.parent].x, tr.pts[p.parent].y, z], dn, `DN ${dn}`, { q });
        });
        tr.pts.forEach((p, i) => {
          if (!p.ref || p.ref.shaft) return;
          let dp = 20; for (let j = i; j >= 0 && tr.pts[j].parent >= 0; j = tr.pts[j].parent) dp += tr.pts[j].dp || 0;
          maxPath = Math.max(maxPath, dp + (tr.f === f0 ? 0 : 15)); total += p.ref.q;
          out.equip.push({ kind: kind === 'zul' ? 'zul' : 'abl', x: p.x, y: p.y, z: z - 120, floor: tr.f.id, w: 200, d: 200, h: 60, shape: 'cyl', label: `${Math.round(p.ref.q)} m³/h`, col: SYSCOL[kind] });
        });
      }
      if (upQ > 0) { const top = upper[upper.length - 1], dn = sizeD(upQ); seg(kind, [E.vshaft.x + off, E.vshaft.y, f0.elev + f0.height - 420], [E.vshaft.x + off, E.vshaft.y, top.elev + top.height - 420], dn, `DN ${dn}`, { q: upQ, riser: true }); }
      res[kind] = { q: total, dp: maxPath };
    }
    // outdoor air and exhaust air through the exterior wall next to the unit
    const qN = Math.max(res.zul ? res.zul.q : 0, res.abl ? res.abl.q : 0), dnN = sizeD(qN);
    const ru = B.rooms.find(q => E.unit.x >= q.x0 && E.unit.x <= q.x1 && E.unit.y >= q.y0 && E.unit.y <= q.y1 && q.floor === f0.id);
    const yW = ru ? ru.y1 + T + 150 : E.unit.y + 1200, zA = f0.elev + f0.height - 420;
    seg('aul', [E.unit.x - 450, E.unit.y, zA], [E.unit.x - 450, yW, zA], dnN, `DN ${dnN}`, { q: qN });
    seg('fol', [E.unit.x + 450, E.unit.y, zA], [E.unit.x + 450, yW, zA], dnN, `DN ${dnN}`, { q: qN });
    out.equip.push({ kind: 'grille', x: E.unit.x - 450, y: yW, z: zA - 200, floor: f0.id, w: 400, d: 80, h: 400, shape: 'box', label: 'AUL', col: SYSCOL.aul });
    out.equip.push({ kind: 'grille', x: E.unit.x + 450, y: yW, z: zA - 200, floor: f0.id, w: 400, d: 80, h: 400, shape: 'box', label: 'FOL', col: SYSCOL.fol });
    out.equip.push({ kind: 'unit', x: E.unit.x, y: E.unit.y, z: f0.elev + f0.height - 900, floor: f0.id, w: 1100, d: 600, h: 650, shape: 'box', label: 'KWL', col: '#cfd8e3' });
    const dpExt = Math.max(res.zul ? res.zul.dp : 0, 0) + Math.max(res.abl ? res.abl.dp : 0, 0) + 40;
    out.vent = { q: qN, dpExt, hr: B.vent.hr, zul: res.zul || null, abl: res.abl || null, dn: dnN, nZ: out.equip.filter(e => e.kind === 'zul').length, nA: out.equip.filter(e => e.kind === 'abl').length };
    if (fl.length > 1) out.marks.push({ k: 'vshaft', x: E.vshaft.x, y: E.vshaft.y, all: true });
  }

  // ---- heating plant: return lines, components and their sizing ----
  if (R && R.ok) {
    const src = Object.values(P.nodes).find(n => n.kind === 'source');
    let vPipes = 0;
    for (const s of Object.values(R.segs)) vPipes += 2 * Math.PI * (s.d_inner / 1000) ** 2 / 4 * s.L * 1000; // litres, supply + return
    const qKW = R.qTotal / 1000, vRad = 10 * qKW, vGen = E.gen === 'hp' ? 5 : 3, vBuf = E.gen === 'hp' ? 50 : 0;
    const Va = vPipes + vRad + vGen + vBuf;
    const n = waterAt(10).rho / waterAt(Math.min(95, P.supply_temp_c + 5)).rho - 1;
    const zTop = Math.max(...Object.values(P.nodes).map(q => q.z || 0)) + 700, H = Math.max(0, (zTop - (src ? src.z : 0)) / 1000);
    const p0 = Math.max(1.0, H / 10 + 0.3), pe = 2.5, Ve = n * Va, Vv = Math.max(0.005 * Va, 3);
    const Vn = (Ve + Vv) * (pe + 1) / (pe - p0);
    const mag = [8, 12, 18, 25, 35, 50, 80].find(v => v >= Vn) || 100;
    out.heat = { Va, n, p0, Vn, mag, sv: 3.0, pumpQ: R.volLH / 1000, pumpH: R.headM, gen: E.gen, buffer: vBuf, qKW, store: water.store };
    if (src) {
      const z = src.z || 0;
      out.equip.push({ kind: 'gen', x: src.x, y: src.y, z: f0.elev, floor: f0.id, w: 600, d: 600, h: E.gen === 'hp' ? 1800 : 850, shape: 'box', label: E.gen === 'hp' ? 'WP' : 'BW-Kessel', col: '#d9534f' });
      if (E.gen === 'hp') {
        out.equip.push({ kind: 'outdoor', x: E.outdoor.x, y: E.outdoor.y, z: -150, floor: f0.id, w: 1100, d: 450, h: 900, shape: 'box', label: 'WP-AE', col: '#9aa5b1' });
        out.equip.push({ kind: 'buffer', x: E.buffer.x, y: E.buffer.y, z: f0.elev, floor: f0.id, w: 500, d: 500, h: 900, shape: 'cyl', label: `PS ${vBuf} l`, col: '#e07a5f' });
      }
      out.equip.push({ kind: 'mag', x: E.mag.x, y: E.mag.y, z: f0.elev + 300, floor: f0.id, w: 380, d: 380, h: 500, shape: 'cyl', label: `MAG ${mag} l`, col: '#d64545' });
      void z;
    }
  }
  return out;
}
const fmtSafe = v => (Math.round(v * 100) / 100).toString();

if (typeof module !== 'undefined') {
  module.exports = { FIXTURES, SYSCOL, SYS_GROUPS, peakFlow, wasteFlow, routeOrtho, accumulate, buildSystems, equipOf, DRAIN_DN, DUCT_DN };
}
