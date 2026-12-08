// ===================================================================
// Co-Planer site plan and fire safety (pure functions, no DOM)
//   * plot, street, public sewers and supply lines (positions are schematic: the real
//     positions and depths come from the network operators' plans)
//   * house drain from the foundation to the inspection chamber at the property line and
//     the connection to the public sewer, with invert levels, slopes, frost cover and the
//     backflow level (DIN 1986-100, DIN EN 752)
//   * rainwater: downpipes, ground pipes, chamber and connection
//   * grease separator check (DIN EN 1825 / DIN 4040-100: required for commercial kitchens)
//   * fire safety: building class (MBO § 2), first and second escape routes, rescue windows
//     (MBO § 37), smoke alarms (state building codes, DIN 14676-1), fire brigade access (MBO § 5)
// Levels are in mm relative to the finished ground floor (FFB EG = ±0.00).
// ===================================================================

const SITE_LIM = {
  frost: 800,          // cover over ground pipes outside the building (frost-free depth)
  shaftMax: 15000,     // inspection chamber at most 15 m from the public sewer, right behind the property line
  shaftDN: 1000,       // walk-in chamber DN 1000
  slopeMax: 0.05,      // connection pipe between 1:DN and 1:20
  ladderMax: 8000,     // sill of windows reached with portable ladders at most 8 m above ground
  access: 1250,        // straight access path for the fire brigade, at least 1.25 m wide
  rwmWall: 500,        // smoke alarm at least 0.5 m from walls and lamps
};

function siteOf(B) { const D = typeof DEFAULT_SITE === 'function' ? DEFAULT_SITE() : {}; const s = Object.assign({}, D, B.site || {}); s.street = Object.assign({}, D.street, (B.site || {}).street || {}); s.sewer = Object.assign({}, D.sewer, (B.site || {}).sewer || {}); return s; }
function houseBox(B, WL) {
  let b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const f of B.floors) { const L = WL && WL[f.id]; const R = L ? L.outer : B.rooms.filter(r => r.floor === f.id).map(r => [r.x0, r.y0, r.x1, r.y1]); for (const r of R) b = [Math.min(b[0], r[0]), Math.min(b[1], r[1]), Math.max(b[2], r[2]), Math.max(b[3], r[3])]; }
  return Number.isFinite(b[0]) ? b : [0, 0, 10000, 8000];
}
// frame of the street side: n = outward normal towards the street, t = along the street
const SIDE_N = { N: [0, 1], S: [0, -1], E: [1, 0], W: [-1, 0] };
function siteLayout(B, WL) {
  const S = siteOf(B), hb = houseBox(B, WL), side = SIDE_N[S.street.side] ? S.street.side : 'N', n = SIDE_N[side];
  const fr = S.front, bk = S.back, la = S.lateral;
  const plot = side === 'N' ? [hb[0] - la, hb[1] - bk, hb[2] + la, hb[3] + fr] : side === 'S' ? [hb[0] - la, hb[1] - fr, hb[2] + la, hb[3] + bk]
    : side === 'E' ? [hb[0] - bk, hb[1] - la, hb[2] + fr, hb[3] + la] : [hb[0] - fr, hb[1] - la, hb[2] + bk, hb[3] + la];
  const bnd = side === 'N' ? plot[3] : side === 'S' ? plot[1] : side === 'E' ? plot[2] : plot[0];       // property line on the street side
  const ns = side === 'N' || side === 'S', t0 = (ns ? plot[0] : plot[1]) - 8000, t1 = (ns ? plot[2] : plot[3]) + 8000;
  const at = (d, t) => (ns ? [t, bnd + n[1] * d] : [bnd + n[0] * d, t]);           // point d mm beyond the property line
  const band = (d0, d1) => { const a = at(d0, t0), b = at(d1, t1); return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]; };
  const walk = band(0, S.street.walk), road = band(S.street.walk, S.street.walk + S.street.road);
  const lvl = S.street.level;
  const sewers = [{ k: 'sw', dn: S.sewer.swDN, d: S.street.walk + S.street.road * 0.4, inv: lvl - S.sewer.swDepth }];
  if (S.sewer.sys === 'trenn') sewers.push({ k: 'rw', dn: S.sewer.rwDN, d: S.street.walk + S.street.road * 0.62, inv: lvl - S.sewer.rwDepth });
  for (const sw of sewers) sw.line = [at(sw.d, t0), at(sw.d, t1)];
  // supply lines in the footway (typical order from the property line; check with the operators)
  const utils = [{ k: 'tel', d: 350 }, { k: 'el', d: 650 }, { k: 'pw', d: 1250 }].map(u => Object.assign(u, { line: [at(u.d, t0), at(u.d, t1)] }));
  return { S, hb, side, n, plot, bnd, at, ns, walk, road, sewers, utils, ground: S.ground, street: lvl, backflow: lvl, name: S.street.name };
}
const proj = (L, p) => (L.ns ? (p[1] - L.bnd) * L.n[1] : (p[0] - L.bnd) * L.n[0]); // signed distance beyond the property line
const tOf = (L, p) => (L.ns ? p[0] : p[1]);

// House drain outside the building. exit: point on the outer wall line where the pipe leaves (centre line z0),
// out: outward direction of that wall. Returns lines (centre lines, mm), chamber, connection, levels and checks.
function siteDrain(B, WL, exit, z0, out, opt) {
  const L = siteLayout(B, WL), od = opt.od || 160, dn = opt.dn || 150, sIn = opt.slope || 0.02, sOut = Math.max(1 / dn, 0.01);
  const lines = [], fits = [], checks = [], notes = [];
  const zFrost = L.ground - SITE_LIM.frost - od / 2; // highest centre line with the required cover
  const p = [exit.x, exit.y], T = opt.wall || 360;
  let z = z0;
  const step = (a, b, zz) => { lines.push({ a: [a[0], a[1], z], b: [b[0], b[1], zz] }); z = zz; };
  // through the foundation (sleeve) and 300 mm beyond
  const p1 = [p[0] + out[0] * 300, p[1] + out[1] * 300];
  step(p, p1, z - sIn * 300);
  fits.push({ kind: 'sleeve', at: [p[0] - out[0] * T / 2, p[1] - out[1] * T / 2, z0], d: od });
  // down to the frost-free depth with two 45° bends
  let q = p1;
  if (z > zFrost) { const dz = z - zFrost, q2 = [q[0] + out[0] * dz, q[1] + out[1] * dz]; fits.push({ kind: 'bend45', at: [q[0], q[1], z], d: od, n: 2 }); step(q, q2, zFrost); q = q2; }
  // towards the property line on the street side; the chamber sits right behind the line
  const dShaft = -700, tq = tOf(L, q);
  const corner = L.ns ? [q[0], L.bnd + L.n[1] * dShaft] : [L.bnd + L.n[0] * dShaft, q[1]];
  const sameSide = Math.abs(out[0] - L.n[0]) < 0.1 && Math.abs(out[1] - L.n[1]) < 0.1;
  if (!sameSide) { // leave sideways and run along the house to the street side, 1 m off the façade
    const off = 1000, q2 = [q[0] + out[0] * off, q[1] + out[1] * off];
    step(q, q2, z - sOut * off); q = q2; fits.push({ kind: 'bend45', at: [q[0], q[1], z], d: od, n: 2 });
  }
  const shaft = L.ns ? [q[0], corner[1]] : [corner[0], q[1]];
  const run = Math.hypot(shaft[0] - q[0], shaft[1] - q[1]);
  step(q, shaft, z - sOut * run);
  const lid = L.ground, invIn = z - od / 2;
  void tq;
  // connection pipe to the public sewer (connected above the springline of the sewer)
  const sw = L.sewers[0], dSew = sw.d, conn = L.ns ? [shaft[0], L.bnd + L.n[1] * dSew] : [L.bnd + L.n[0] * dSew, shaft[1]];
  const Lc = Math.hypot(conn[0] - shaft[0], conn[1] - shaft[1]), zConn = sw.inv + sw.dn / 2;
  const invOut0 = invIn - 20; // fall through the channel of the chamber
  let invOut = invOut0, drop = 0, slopeC = (invOut0 - zConn) / Math.max(1, Lc);
  if (slopeC > SITE_LIM.slopeMax) { invOut = zConn + SITE_LIM.slopeMax * Lc; drop = invOut0 - invOut; slopeC = SITE_LIM.slopeMax; notes.push('drop'); }
  if (slopeC < 1 / dn) { checks.push({ k: 'ss_shallow', ok: false, a: [(slopeC * 100).toFixed(2)] }); }
  const shaftObj = { x: shaft[0], y: shaft[1], dn: SITE_LIM.shaftDN, lid, invIn, invOut, depth: lid - invOut, drop };
  if (drop > 0) lines.push({ a: [shaft[0], shaft[1], invOut0 + od / 2], b: [shaft[0], shaft[1], invOut + od / 2], vert: true });
  lines.push({ a: [shaft[0], shaft[1], invOut + od / 2], b: [conn[0], conn[1], zConn + od / 2], conn: true });
  // checks: chamber distance and position, cover, slope
  const dist = Math.abs(dSew - dShaft);
  checks.push({ k: 'ss_dist', ok: dist <= SITE_LIM.shaftMax, a: [(dist / 1000).toFixed(1)] });
  // cover from the end of the frost apron (1 m off the façade) to the chamber
  let minCover = Infinity;
  const near = pt => pt[0] > L.hb[0] - 1000 && pt[0] < L.hb[2] + 1000 && pt[1] > L.hb[1] - 1000 && pt[1] < L.hb[3] + 1000;
  for (const l of lines) { if (l.conn || l.vert) continue; for (const pt of [l.a, l.b]) { if (near(pt)) continue; minCover = Math.min(minCover, L.ground - (pt[2] + od / 2)); } }
  if (!Number.isFinite(minCover)) minCover = L.ground - (zFrost + od / 2);
  checks.push({ k: 'ss_cover', ok: minCover >= SITE_LIM.frost - 1, a: [Math.round(minCover)] });
  checks.push({ k: 'ss_slope', ok: true, a: [(sIn * 100).toFixed(1), (sOut * 100).toFixed(1), (slopeC * 100).toFixed(1)] });
  return { L, lines, fits, shaft: shaftObj, conn: { x: conn[0], y: conn[1], z: zConn, L: Lc, slope: slopeC }, checks, notes, od, dn };
}
function insideHouse(hb, p) { return p[0] > hb[0] + 1 && p[0] < hb[2] - 1 && p[1] > hb[1] + 1 && p[1] < hb[3] - 1; }

// Rainwater of the flat roof: two downpipes on the façade facing the side of the plot that is kept free
// of other services, ground pipe DN 100 1 m off the façade, chamber at the property line, connection.
function siteRain(B, WL, avoidT) {
  const L = siteLayout(B, WL), S = L.S, hb = L.hb, od = 110, dn = 100, s = 0.01, out = { lines: [], pipes: [], fits: [], checks: [] };
  const A = (hb[2] - hb[0]) * (hb[3] - hb[1]) / 1e6, Q = (S.rain || 300) * 1.0 * A / 10000; // r(5,2) [l/(s·ha)] x C 1.0 x A
  out.A = A; out.Q = Q;
  if (!(S.sewer.sys === 'trenn' || S.sewer.sys === 'misch')) return out;
  // downpipes on the side façade away from the house drain and the supply lines
  const ns = L.ns, mid = ns ? (hb[0] + hb[2]) / 2 : (hb[1] + hb[3]) / 2, west = avoidT == null ? true : avoidT > mid;
  const fac = ns ? (west ? hb[0] : hb[2]) : (west ? hb[1] : hb[3]), o = west ? -1 : 1;
  const zF = L.ground - SITE_LIM.frost - od / 2;
  const dps = ns ? [[fac + o * 80, hb[1] + 400], [fac + o * 80, hb[3] - 400]] : [[hb[0] + 400, fac + o * 80], [hb[2] - 400, fac + o * 80]];
  out.downpipes = dps.map(p => ({ x: p[0], y: p[1], top: B.floors.reduce((m, f) => Math.max(m, f.elev + f.height), 0) + 300 }));
  const lineC = ns ? fac + o * 1000 : fac + o * 1000;
  // order from the far end towards the street
  const far = L.ns ? (L.n[1] > 0 ? 0 : 1) : (L.n[0] > 0 ? 0 : 1);
  const ord = far === 0 ? dps : dps.slice().reverse();
  const shaft = ns ? [lineC, L.bnd - L.n[1] * 700] : [L.bnd - L.n[0] * 700, lineC];
  const pts = ord.map(p => (ns ? [lineC, p[1]] : [p[0], lineC]));
  let z = zF - s * Math.hypot(shaft[0] - pts[0][0], shaft[1] - pts[0][1]) * 0; // start at frost depth at the far downpipe
  z = zF;
  for (let i = 0; i < ord.length; i++) {
    const dp = ord[i], c = pts[i];
    out.lines.push({ a: [dp[0], dp[1], z], b: [c[0], c[1], z], branch: true }); // from the downpipe foot to the collector
    out.fits.push({ kind: 'clean', at: [dp[0], dp[1], L.ground + 300], d: od });
    const nx = i + 1 < pts.length ? pts[i + 1] : shaft, len = Math.hypot(nx[0] - c[0], nx[1] - c[1]);
    out.lines.push({ a: [c[0], c[1], z], b: [nx[0], nx[1], z - s * len] }); z -= s * len;
  }
  const rw = L.sewers.find(q => q.k === (S.sewer.sys === 'trenn' ? 'rw' : 'sw'));
  const conn = ns ? [shaft[0], L.bnd + L.n[1] * rw.d] : [L.bnd + L.n[0] * rw.d, shaft[1]], Lc = Math.hypot(conn[0] - shaft[0], conn[1] - shaft[1]);
  const zConn = rw.inv + rw.dn / 2, invIn = z - od / 2;
  let invOut = invIn - 20, drop = 0;
  if ((invOut - zConn) / Lc > SITE_LIM.slopeMax) { const io = zConn + SITE_LIM.slopeMax * Lc; drop = invOut - io; invOut = io; out.lines.push({ a: [shaft[0], shaft[1], invIn - 20 + od / 2], b: [shaft[0], shaft[1], invOut + od / 2], vert: true }); }
  out.lines.push({ a: [shaft[0], shaft[1], invOut + od / 2], b: [conn[0], conn[1], zConn + od / 2], conn: true });
  out.shaft = { x: shaft[0], y: shaft[1], dn: 1000, lid: L.ground, invIn, invOut, depth: L.ground - invOut, drop };
  out.conn = { x: conn[0], y: conn[1], z: zConn, L: Lc, slope: (invOut - zConn) / Lc };
  out.od = od; out.dn = dn;
  return out;
}

// supply lines from the footway to the multi-utility house entry (one trench)
function siteUtils(B, WL, entry) {
  const L = siteLayout(B, WL);
  if (!entry) return [];
  const p = [entry.x, entry.y], res = [];
  L.utils.forEach((u, i) => {
    const o = (i - 1) * 150, a = L.ns ? [p[0] + o, p[1]] : [p[0], p[1] + o], b = L.ns ? [a[0], L.bnd + L.n[1] * u.d] : [L.bnd + L.n[0] * u.d, a[1]];
    res.push({ k: u.k, a, b, z: L.ground - (u.k === 'pw' ? 1300 : 700) });
  });
  return res;
}

// Grease separator: required for commercial kitchens (DIN EN 1825-2 / DIN 4040-100, no minimum size);
// nominal size NS = Qs x ft x fd x fr, next preferred size 1, 2, 4, 7, 10, 15, 20, 25
function greaseCheck(B, qs) {
  const S = siteOf(B), use = S.use || 'wohnen';
  if (use !== 'gastro') return { required: false, use };
  const ft = 1.0, fd = 1.0, fr = 1.3, ns = qs * ft * fd * fr, sizes = [1, 2, 4, 7, 10, 15, 20, 25];
  return { required: true, use, qs, ft, fd, fr, ns, size: sizes.find(v => v >= ns) || 25 };
}

// ---------------- fire safety ----------------
const SLEEP_USES = ['sleep', 'kid'];
function fireSafety(B, G, WL, SYS) {
  const fl = [...B.floors].sort((a, b) => a.elev - b.elev), f0 = fl[0], bc = buildingClass(B, WL), L = siteLayout(B, WL);
  const rooms = B.rooms, rid = {}; rooms.forEach(r => { rid[r.id] = r; });
  const cen = r => [(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2];
  const zOfR = r => (fl.find(f => f.id === r.floor) || f0).elev;
  // graph: rooms, doors between rooms, stairs between floors, exits to the outside
  const adj = {}, exits = [];
  const link = (a, b, pa, pb, len, path) => { (adj[a] = adj[a] || []).push({ to: b, len, path }); (adj[b] = adj[b] || []).push({ to: a, len, path: path.slice().reverse() }); void pa; void pb; };
  for (const r of rooms) for (const o of openingsOf(B, G, r)) {
    const z = zOfR(r), dp = o.side === 'S' || o.side === 'N' ? [o.c, o.side === 'S' ? r.y0 : r.y1, z] : [o.side === 'W' ? r.x0 : r.x1, o.c, z];
    if (o.kind === 'door' && o.to) { // at right angles through the door
      const q = o.to, cq = cen(q), cr = cen(r), ns = o.side === 'S' || o.side === 'N';
      const k1 = ns ? [dp[0], cr[1], z] : [cr[0], dp[1], z], k2 = ns ? [dp[0], cq[1], z] : [cq[0], dp[1], z];
      link(r.id, q.id, null, null, Math.abs(dp[0] - cr[0]) + Math.abs(dp[1] - cr[1]) + Math.abs(dp[0] - cq[0]) + Math.abs(dp[1] - cq[1]), [[...cr, z], k1, dp, k2, [...cq, z]]);
    }
    if (r.floor === f0.id && (o.kind === 'front' || (o.kind === 'window' && o.sill === 0))) {
      const nrm = { S: [0, -1], N: [0, 1], W: [-1, 0], E: [1, 0] }[o.side], T = WL && WL[f0.id] ? WL[f0.id].T : 360, outP = [dp[0] + nrm[0] * (T + 1500), dp[1] + nrm[1] * (T + 1500), z];
      exits.push({ room: r.id, kind: o.kind, at: dp, out: outP, el: o.el });
    }
  }
  const stairs = (B.stairs || []).map(s => stairGeom(B, s));
  for (const g of stairs) {
    if (!g.up) continue;
    const w0 = g.walk[0], w1 = g.walk[g.walk.length - 1];
    const lo = rooms.find(r => r.floor === g.f.id && w0[0] >= r.x0 && w0[0] <= r.x1 && w0[1] >= r.y0 && w0[1] <= r.y1);
    const hi = rooms.find(r => r.floor === g.up.id && w1[0] >= r.x0 - 1 && w1[0] <= r.x1 + 1 && w1[1] >= r.y0 - 1 && w1[1] <= r.y1 + 1);
    if (!lo || !hi) continue;
    let len = 0; for (let i = 1; i < g.walk.length; i++) len += Math.hypot(g.walk[i][0] - g.walk[i - 1][0], g.walk[i][1] - g.walk[i - 1][1], g.walk[i][2] - g.walk[i - 1][2]);
    const cl = cen(lo), ch = cen(hi), n = g.walk.length;
    // step off the stair 600 mm in the walking direction, then at right angles to the middle of the room
    const dirOf = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
    const dU = dirOf(g.walk[n - 2], w1), dL = dirOf(w0, g.walk[1]);
    const preH = [w1[0] + dU[0] * 600, w1[1] + dU[1] * 600], preL = [w0[0] - dL[0] * 600, w0[1] - dL[1] * 600];
    const kH = Math.abs(dU[1]) > 0.5 ? [ch[0], preH[1]] : [preH[0], ch[1]], kL = Math.abs(dL[1]) > 0.5 ? [cl[0], preL[1]] : [preL[0], cl[1]];
    const zH = zOfR(hi), zL = zOfR(lo);
    link(hi.id, lo.id, null, null, len + 1200 + Math.abs(ch[0] - preH[0]) + Math.abs(ch[1] - preH[1]) + Math.abs(cl[0] - preL[0]) + Math.abs(cl[1] - preL[1]),
      [[...ch, zH], [...kH, zH], [...preH, zH], [w1[0], w1[1], zH], ...g.walk.slice().reverse().map(p => [p[0], p[1], p[2]]), [...preL, zL], [...kL, zL], [...cl, zL]]);
  }
  // shortest first escape route of every room to an exit (Dijkstra; ties go to the front door)
  const routeOf = start => {
    const dist = { [start]: 0 }, prev = {}, done = new Set(), Q = [start];
    while (Q.length) {
      Q.sort((a, b) => dist[a] - dist[b]); const u = Q.shift(); if (done.has(u)) continue; done.add(u);
      for (const e of adj[u] || []) { const d = dist[u] + e.len; if (d < (dist[e.to] ?? Infinity)) { dist[e.to] = d; prev[e.to] = { u, e }; Q.push(e.to); } }
    }
    let best = null;
    for (const x of exits) { const r = rid[x.room]; if (dist[x.room] == null) continue; const c = cen(r), d = dist[x.room] + Math.hypot(x.at[0] - c[0], x.at[1] - c[1]) + 1500 + (x.kind === 'front' ? 0 : 400); if (!best || d < best.d) best = { d, x }; }
    if (!best) return null;
    const chain = []; let v = best.x.room; while (v !== start && prev[v]) { chain.unshift(prev[v].e.path); v = prev[v].u; }
    const r0 = rid[best.x.room], pts = [];
    for (const seg of chain) for (const p of seg) if (!pts.length || Math.hypot(p[0] - pts[pts.length - 1][0], p[1] - pts[pts.length - 1][1], p[2] - pts[pts.length - 1][2]) > 1) pts.push(p);
    if (!pts.length) pts.push([...cen(rid[start]), zOfR(rid[start])]);
    const lastP = pts[pts.length - 1], xa = best.x.at, xns = Math.abs(best.x.out[1] - xa[1]) > Math.abs(best.x.out[0] - xa[0]);
    pts.push(xns ? [xa[0], lastP[1], lastP[2]] : [lastP[0], xa[1], lastP[2]], xa, best.x.out); void r0;
    let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
    return { pts, len, exit: best.x, rooms: [start, ...chainRooms(prev, best.x.room, start)] };
  };
  function chainRooms(prev, end, start) { const out = []; let v = end; while (v && v !== start) { out.unshift(v); v = prev[v] && prev[v].u; } return out; }
  const living = rooms.filter(r => LIVING_USES.includes(r.use || 'other'));
  const routes = living.map(r => ({ room: r.id, floor: r.floor, ...(routeOf(r.id) || { pts: [], len: 0, missing: true }) }));
  // rescue windows (second escape route of the upper floors) and the ladders of the fire brigade
  const T = WL && WL[f0.id] ? WL[f0.id].T : 360, ground = L.ground, win = [], ladders = [];
  for (const r of rooms) {
    const f = fl.find(q => q.id === r.floor) || f0; if (f === f0) continue;
    for (const o of openingsOf(B, G, r)) {
      if (o.kind !== 'window') continue;
      const c = windowClear(o.el), ok = isRescueWindow(o.el), nrm = { S: [0, -1], N: [0, 1], W: [-1, 0], E: [1, 0] }[o.side];
      const at = o.side === 'S' || o.side === 'N' ? [o.c, o.side === 'S' ? r.y0 : r.y1] : [o.side === 'W' ? r.x0 : r.x1, o.c];
      const sillAbove = f.elev + o.sill - ground;
      win.push({ room: r.id, floor: f.id, side: o.side, at, clear: c, ok, sill: o.sill, sillAbove, id: o.el.id });
      if (ok && LIVING_USES.includes(r.use || 'other')) ladders.push({ room: r.id, win: o.el.id, side: o.side, x: at[0] + nrm[0] * (T + 1600), y: at[1] + nrm[1] * (T + 1600), top: [at[0] + nrm[0] * T, at[1] + nrm[1] * T, f.elev + o.sill], sillAbove, ok: sillAbove <= SITE_LIM.ladderMax });
    }
  }
  // per floor: two independent escape routes
  const floorsChk = fl.map((f, i) => {
    const rs = living.filter(r => r.floor === f.id); if (!rs.length) return null;
    if (i === 0) { const n = exits.length; return { floor: f.id, ok: n >= 2 || win.some(w => w.floor === f.id && w.ok), n, kind: 'ground' }; }
    const noWin = rs.filter(r => !win.some(w => w.room === r.id && w.ok)).map(r => r.id);
    const anyWin = win.some(w => w.floor === f.id && w.ok);
    const stair = stairs.some(g => g.up && g.up.id === f.id);
    return { floor: f.id, ok: anyWin && stair, stair, anyWin, noWin, kind: 'upper' };
  }).filter(Boolean);
  // smoke alarms: bedrooms, children's rooms and halls on escape routes from them (required); other rooms (recommended)
  const needHall = new Set();
  for (const rt of routes) if (SLEEP_USES.includes(rid[rt.room].use)) for (const id of rt.rooms || []) if (rid[id] && rid[id].use === 'hall') needHall.add(id);
  const lights = SYS && SYS.el ? SYS.el.points.filter(p => p.kind === 'light') : [];
  // detectors per room: number and grid from the monitored area and distance (detectorLayout), each one
  // moved within its own cell away from lamps and the stair opening, always >= 0.5 m from the walls
  const fd = B.fire || { det: 'rwm' }, bma = fd.det === 'bma';
  const rule = typeof detectorLayout === 'function' ? (bma ? Object.assign({}, DETECTOR_RULES.bma, { amax: (fd.amax || 80) * 1e6, dh: (fd.dh || 6.7) * 1000 }) : DETECTOR_RULES.rwm) : null;
  const smoke = [], detRooms = [];
  for (const r of rooms) {
    const req = bma || SLEEP_USES.includes(r.use) || needHall.has(r.id), rec = !req && ['living', 'office', 'kitchen'].includes(r.use);
    if (!req && !rec) continue;
    const st = fl.find(f => f.id === r.floor) || f0, next = fl[fl.indexOf(st) + 1];
    const zC = (next ? next.elev - consThickness(B.cons.ceiling) : st.elev + st.height - 300);
    const ls = lights.filter(p => p.room === r.id), m = SITE_LIM.rwmWall;
    const lay = rule ? detectorLayout(r, rule) : { pts: [{ x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 }], nx: 1, ny: 1, dx: r.x1 - r.x0, dy: r.y1 - r.y0, corridor: false, A: (r.x1 - r.x0) * (r.y1 - r.y0), ok: true, reach: 0 };
    lay.pts.forEach((c, k) => {
      const cx0 = Math.max(r.x0 + m, c.x - lay.dx / 2), cx1 = Math.min(r.x1 - m, c.x + lay.dx / 2), cy0 = Math.max(r.y0 + m, c.y - lay.dy / 2), cy1 = Math.min(r.y1 - m, c.y + lay.dy / 2);
      let best = null;
      for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) {
        const x = cx0 + (cx1 - cx0) * i / 8, y = cy0 + (cy1 - cy0) * j / 8;
        const voidHit = stairs.some(g => g.up && g.up.id === r.floor && x > g.voidR[0] - m && x < g.voidR[2] + m && y > g.voidR[1] - m && y < g.voidR[3] + m);
        if (voidHit) continue;
        const dl = ls.length ? Math.min(...ls.map(p => Math.hypot(p.x - x, p.y - y))) : Infinity;
        const score = (dl >= m + 100 ? 0 : 10000) + Math.hypot(x - c.x, y - c.y);
        if (!best || score < best.s) best = { s: score, x, y, dl };
      }
      if (best) smoke.push({ room: r.id, floor: r.floor, x: best.x, y: best.y, z: zC, req, lampDist: best.dl, k: k + 1, n: lay.pts.length, cover: lay.corridor ? (rule ? rule.corridorStep / 2 : 7500) : (rule ? rule.dh : 7500) });
    });
    detRooms.push({ room: r.id, floor: r.floor, req, A: lay.A / 1e6, n: lay.pts.length, nx: lay.nx, ny: lay.ny, dx: lay.dx, dy: lay.dy, corridor: lay.corridor, ok: lay.ok, reach: lay.reach });
  }
  // fire brigade: straight access from the street to the ladder positions (on the side away from the services)
  const access = [];
  if (ladders.length) {
    const hb = L.hb, nS = L.n, sideT = SYS && SYS.E && SYS.E.exit ? (L.ns ? SYS.E.exit.x : SYS.E.exit.y) : null;
    const mid = L.ns ? (hb[0] + hb[2]) / 2 : (hb[1] + hb[3]) / 2, west = sideT == null || sideT > mid;
    const off = L.S.lateral / 2, c = L.ns ? (west ? hb[0] - off : hb[2] + off) : (west ? hb[1] - off : hb[3] + off);
    const start = L.ns ? [c, L.bnd] : [L.bnd, c];
    const farLadders = ladders.filter(l => (L.ns ? (l.y - L.bnd) * nS[1] : (l.x - L.bnd) * nS[0]) < -((L.ns ? hb[3] - hb[1] : hb[2] - hb[0]) / 2));
    const far = farLadders.length ? farLadders : ladders;
    const deepest = far.reduce((a, l) => (L.ns ? ((l.y - L.bnd) * nS[1] < (a.y - L.bnd) * nS[1] ? l : a) : ((l.x - L.bnd) * nS[0] < (a.x - L.bnd) * nS[0] ? l : a)), far[0]);
    const turn = L.ns ? [c, deepest.y] : [deepest.x, c];
    access.push({ pts: [start, turn], w: SITE_LIM.access });
    const span = far.map(l => (L.ns ? l.x : l.y)).concat([c]);
    access.push({ pts: L.ns ? [[Math.min(...span), deepest.y], [Math.max(...span), deepest.y]] : [[deepest.x, Math.min(...span)], [deepest.x, Math.max(...span)]], w: SITE_LIM.access });
  }
  const front = exits.find(x => x.kind === 'front');
  const checks = [];
  checks.push({ k: 'fs_gk', ok: true, a: [bc.gk, (bc.h / 1000).toFixed(2), bc.ne, Math.round(bc.area)] });
  for (const fc of floorsChk) checks.push({ k: fc.kind === 'ground' ? 'fs_floor0' : 'fs_floorN', ok: fc.ok, a: [fc.floor, fc.n ?? '', (fc.noWin || []).join(', ')] });
  for (const g of stairs) checks.push({ k: 'fs_stair', ok: g.ok, a: [g.n, g.rise.toFixed(1), g.a, g.sm.toFixed(0), g.w] });
  for (const w of win.filter(q => LIVING_USES.includes((rid[q.room] || {}).use || 'other'))) checks.push({ k: 'fs_win', ok: w.ok, a: [w.room, Math.round(w.clear.w), Math.round(w.clear.h), w.sill], room: w.room });
  for (const l of ladders) checks.push({ k: 'fs_ladder', ok: l.ok, a: [l.room, (l.sillAbove / 1000).toFixed(2)] });
  checks.push({ k: 'fs_rwm', ok: smoke.filter(s => s.req).every(s => s.lampDist >= SITE_LIM.rwmWall) && detRooms.every(d => d.ok), a: [smoke.filter(s => s.req).length, smoke.filter(s => !s.req).length] });
  return { bc, routes, exits, front, win, ladders, smoke, detRooms, detRule: rule, access, stairs, floors: floorsChk, checks, L };
}

if (typeof module !== 'undefined') {
  module.exports = { SITE_LIM, siteOf, houseBox, siteLayout, siteDrain, siteRain, siteUtils, greaseCheck, fireSafety };
}
