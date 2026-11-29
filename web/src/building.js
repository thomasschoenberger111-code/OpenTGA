// ===================================================================
// OpenTGA building model and physics (pure functions, no DOM)
//   * materials and layered constructions -> U-value (DIN EN ISO 6946)
//   * rooms on floors -> exterior/interior wall lengths, floors, roofs
//   * room heat load from geometry (structure of DIN EN 12831-1, simplified)
//   * ventilation air flow network between rooms
//   * dynamic thermal simulation (2 nodes per room) with radiators,
//     thermostatic valves, heating curve, weather, sun and night setback
// All material values are typical design values and must be checked.
// ===================================================================

// lambda [W/(m K)], rho [kg/m3], c [J/(kg K)]; typical values (DIN 4108-4 / DIN EN ISO 10456)
const MATERIALS = {
  plaster_gypsum: { name: ['Gipsputz', 'Гипсовая штукатурка', 'Gypsum plaster'], l: 0.51, rho: 1200, c: 1000 },
  plaster_lime: { name: ['Kalkzementputz', 'Известково-цементная штукатурка', 'Lime-cement plaster'], l: 1.0, rho: 1800, c: 1000 },
  sand_lime: { name: ['Kalksandstein 1800', 'Силикатный кирпич 1800', 'Sand-lime brick 1800'], l: 0.99, rho: 1800, c: 1000 },
  brick_hlz: { name: ['Hochlochziegel gefüllt', 'Поризованный кирпич с наполнением', 'Filled clay block'], l: 0.08, rho: 650, c: 1000 },
  brick_solid: { name: ['Vollziegel', 'Полнотелый кирпич', 'Solid brick'], l: 0.68, rho: 1600, c: 1000 },
  aac: { name: ['Porenbeton PP2', 'Газобетон D400', 'Aerated concrete'], l: 0.11, rho: 400, c: 1000 },
  concrete: { name: ['Stahlbeton', 'Железобетон', 'Reinforced concrete'], l: 2.3, rho: 2400, c: 1000 },
  screed: { name: ['Zementestrich', 'Цементная стяжка', 'Cement screed'], l: 1.4, rho: 2000, c: 1000 },
  eps: { name: ['EPS WLS 035', 'Пенополистирол 035', 'EPS 035'], l: 0.035, rho: 20, c: 1450 },
  xps: { name: ['XPS WLS 035', 'Экструдированный ППС 035', 'XPS 035'], l: 0.035, rho: 30, c: 1450 },
  mineral_wool: { name: ['Mineralwolle WLS 035', 'Минеральная вата 035', 'Mineral wool 035'], l: 0.035, rho: 30, c: 1030 },
  wood_fibre: { name: ['Holzfaser WLS 040', 'Древесное волокно 040', 'Wood fibre 040'], l: 0.04, rho: 140, c: 2100 },
  timber: { name: ['Nadelholz', 'Хвойная древесина', 'Softwood'], l: 0.13, rho: 500, c: 1600 },
  gypsum_board: { name: ['Gipskarton', 'Гипсокартон', 'Plasterboard'], l: 0.25, rho: 900, c: 1000 },
};

// kind decides the surface resistances (DIN EN ISO 6946): wall horizontal flow, roof upward, ground downward
const CONS_KINDS = {
  ext_wall: { rsi: 0.13, rse: 0.04 }, int_wall: { rsi: 0.13, rse: 0.13 }, roof: { rsi: 0.10, rse: 0.04 },
  floor_ground: { rsi: 0.17, rse: 0 }, ceiling: { rsi: 0.10, rse: 0.10 },
};
const DEFAULT_CONSTRUCTIONS = () => ({
  ext_wall: { layers: [['plaster_gypsum', 15], ['sand_lime', 175], ['eps', 160], ['plaster_lime', 10]] },
  int_wall: { layers: [['plaster_gypsum', 10], ['sand_lime', 115], ['plaster_gypsum', 10]] },
  roof: { layers: [['plaster_gypsum', 10], ['concrete', 200], ['mineral_wool', 240]] },
  floor_ground: { layers: [['screed', 50], ['eps', 40], ['concrete', 200], ['xps', 120]] },
  ceiling: { layers: [['screed', 50], ['eps', 30], ['concrete', 200], ['plaster_gypsum', 10]] },
  window: { u: 0.95, g: 0.5 },
});

function consU(kind, cons) {
  const k = CONS_KINDS[kind] || CONS_KINDS.ext_wall;
  let R = k.rsi + k.rse;
  for (const [m, d] of cons.layers) { const mat = MATERIALS[m]; if (mat && d > 0) R += d / 1000 / mat.l; }
  return { R, U: 1 / R };
}
// effective areal heat capacity [J/(m2 K)] seen from the room: layers up to 100 mm deep, stopping at insulation
function consKappa(cons) {
  let depth = 0, k = 0;
  for (const [m, d] of cons.layers) {
    const mat = MATERIALS[m]; if (!mat) continue;
    if (mat.l < 0.06) break;
    const use = Math.min(d, 100 - depth); if (use <= 0) break;
    k += mat.rho * mat.c * use / 1000; depth += use;
  }
  return k;
}

// Typical design outdoor temperatures and annual means (orientation values, verify with DIN/TS 12831-1)
const SITES = {
  berlin: ['Berlin', -14, 9.5], hamburg: ['Hamburg', -12, 9.3], muenchen: ['München', -16, 8.7], koeln: ['Köln', -10, 10.5],
  frankfurt: ['Frankfurt am Main', -12, 10.0], stuttgart: ['Stuttgart', -12, 9.4], dresden: ['Dresden', -14, 9.3],
  hannover: ['Hannover', -14, 9.4], nuernberg: ['Nürnberg', -16, 9.0], bremen: ['Bremen', -12, 9.5], duesseldorf: ['Düsseldorf', -10, 10.6],
};

const DEFAULT_BUILDING = () => ({
  site: { key: 'berlin', te: -14, tm: 9.5, altitude: 35, level0: 0 },
  floors: [{ id: 'F0', name: 'EG', elev: 0, height: 2750 }],
  cons: DEFAULT_CONSTRUCTIONS(),
  rooms: [], windows: [],
  vent: { system: 'mech', hr: 0.8, n_inf: 0.1 },
});

const WALL_GAP = 400; // rooms closer than this (mm) are neighbours through a wall
const SIDES = ['S', 'E', 'N', 'W'];
function sideLen(r, s) { return (s === 'S' || s === 'N') ? r.x1 - r.x0 : r.y1 - r.y0; }
function overlap(a0, a1, b0, b1) { return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0)); }

// Geometry of all rooms: exterior lengths per side, shared walls, floors and ceilings.
function buildingGeometry(B) {
  const floors = [...B.floors].sort((a, b) => a.elev - b.elev);
  const fIdx = {}; floors.forEach((f, i) => { fIdx[f.id] = i; });
  const G = {};
  for (const r of B.rooms) {
    const f = floors[fIdx[r.floor]] || floors[0];
    G[r.id] = { room: r, floor: f, h: f.height, A: (r.x1 - r.x0) * (r.y1 - r.y0) / 1e6, ext: { S: 0, E: 0, N: 0, W: 0 }, extInt: { S: [], E: [], N: [], W: [] }, nb: [], below: [], above: [], ground: 0, roof: 0 };
    G[r.id].V = G[r.id].A * f.height / 1000;
  }
  for (const r of B.rooms) {
    const g = G[r.id];
    for (const s of SIDES) {
      const horiz = s === 'S' || s === 'N', a0 = horiz ? r.x0 : r.y0, a1 = horiz ? r.x1 : r.y1, cover = [];
      for (const q of B.rooms) {
        if (q === r || q.floor !== r.floor) continue;
        let gap = -1, b0, b1;
        if (s === 'E') { gap = q.x0 - r.x1; b0 = q.y0; b1 = q.y1; }
        if (s === 'W') { gap = r.x0 - q.x1; b0 = q.y0; b1 = q.y1; }
        if (s === 'N') { gap = q.y0 - r.y1; b0 = q.x0; b1 = q.x1; }
        if (s === 'S') { gap = r.y0 - q.y1; b0 = q.x0; b1 = q.x1; }
        const ov = overlap(a0, a1, b0, b1);
        if (gap >= -1 && gap <= WALL_GAP && ov > 1) { cover.push([Math.max(a0, b0), Math.min(a1, b1)]); g.nb.push({ id: q.id, side: s, len: ov / 1000, kind: 'wall' }); }
      }
      // uncovered parts of the side are exterior wall; short gaps between two neighbours are wall junctions
      cover.sort((p, q) => p[0] - q[0]);
      let ext = 0, pos = a0;
      cover.forEach((c, k) => {
        const gapLen = c[0] - pos;
        if (gapLen > 0 && !(k > 0 && gapLen <= WALL_GAP)) { ext += gapLen; g.extInt[s].push([pos, c[0]]); }
        pos = Math.max(pos, c[1]);
      });
      if (a1 - pos > 0) { ext += a1 - pos; g.extInt[s].push([pos, a1]); }
      g.ext[s] = ext / 1000;
    }
    const i = fIdx[r.floor] ?? 0;
    let covBelow = 0, covAbove = 0;
    for (const q of B.rooms) {
      const j = fIdx[q.floor];
      const a = overlap(r.x0, r.x1, q.x0, q.x1) * overlap(r.y0, r.y1, q.y0, q.y1) / 1e6;
      if (a <= 0.01) continue;
      if (j === i - 1) { covBelow += a; g.below.push({ id: q.id, area: a }); g.nb.push({ id: q.id, side: 'D', area: a, kind: 'ceiling' }); }
      if (j === i + 1) { covAbove += a; g.above.push({ id: q.id, area: a }); g.nb.push({ id: q.id, side: 'U', area: a, kind: 'ceiling' }); }
    }
    // lowest floor on the ground; overhangs treated like ground slabs; residues below 1 m2 are wall strips between rooms
    const resid = a => (a < 1.0 ? 0 : a);
    g.ground = i === 0 ? g.A : (covBelow > 0 ? resid(Math.max(0, g.A - covBelow)) : g.A);
    g.roof = covAbove > 0 ? resid(Math.max(0, g.A - covAbove)) : g.A;
  }
  return G;
}

function windowArea(B, roomId, side) {
  return B.windows.filter(w => w.room === roomId && (!side || w.side === side)).reduce((s, w) => s + w.w * w.h / 1e6, 0);
}

// Air flows (m3/h): mechanical supply/extract per room, overflow between neighbours (doors),
// connection between hall rooms of neighbouring floors (stairs), infiltration from outside.
function airflowNetwork(B, G) {
  const rooms = B.rooms, n = rooms.length, idx = {};
  rooms.forEach((r, i) => { idx[r.id] = i; });
  const mech = B.vent.system === 'mech';
  const q = rooms.map(r => (mech ? (r.sup || 0) - (r.ext || 0) : 0));
  const links = [];
  for (const r of rooms) for (const nb of G[r.id].nb) {
    const j = idx[nb.id], i = idx[r.id];
    if (j <= i) continue;
    if (nb.kind === 'wall' && nb.len >= 0.8) links.push([i, j, 1]);
    if (nb.kind === 'ceiling' && r.role === 'hall' && rooms[j].role === 'hall') links.push([i, j, 1]);
  }
  // Laplacian with a weak link to outside for every room with exterior surface (keeps the system solvable)
  const A = Array.from({ length: n }, () => new Float64Array(n)), gOut = rooms.map(r => (Object.values(G[r.id].ext).some(v => v > 0) || G[r.id].roof > 0 ? 0.002 : 0));
  for (const [i, j, g] of links) { A[i][i] += g; A[j][j] += g; A[i][j] -= g; A[j][i] -= g; }
  for (let i = 0; i < n; i++) A[i][i] += gOut[i] || 1e-6;
  // Gaussian elimination
  const M = A.map((row, i) => [...row, q[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    if (Math.abs(M[c][c]) < 1e-12) continue;
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  const p = M.map((row, i) => (Math.abs(row[i]) > 1e-12 ? row[n] / row[i] : 0));
  const flows = links.map(([i, j, g]) => ({ from: rooms[i].id, to: rooms[j].id, q: g * (p[i] - p[j]) })).filter(f => Math.abs(f.q) > 0.5)
    .map(f => (f.q < 0 ? { from: f.to, to: f.from, q: -f.q } : f));
  const out = rooms.map((r, i) => ({ id: r.id, q: gOut[i] * p[i] })); // >0: leaves to outside, <0: enters from outside
  const inf = rooms.map(r => (B.vent.n_inf || 0) * G[r.id].V);
  return { flows, out, inf, mech };
}

// Static heat load per room (W) with a breakdown. tempOf(roomId) gives the neighbour design temperature.
function roomHeatLoads(B, G, air) {
  const te = B.site.te, tm = B.site.tm;
  const U = {}; for (const k of ['ext_wall', 'int_wall', 'roof', 'floor_ground', 'ceiling']) U[k] = consU(k, B.cons[k]).U;
  const uWin = B.cons.window.u, dUtb = 0.05;
  const ti = {}; for (const r of B.rooms) ti[r.id] = r.ti;
  const tSup = te + (B.vent.hr || 0) * (20 - te);
  const res = {};
  for (const r of B.rooms) {
    const g = G[r.id], dt = r.ti - te, h = g.h / 1000;
    let wall = 0, win = 0, tb = 0;
    for (const s of SIDES) {
      const aW = windowArea(B, r.id, s), aWall = Math.max(0, g.ext[s] * h - aW);
      wall += aWall * U.ext_wall * dt; win += aW * uWin * dt; tb += (aWall + aW) * dUtb * dt;
    }
    const fg = 1.45 * Math.max(0, r.ti - tm) / Math.max(1, dt);
    const ground = g.ground * U.floor_ground * fg * dt;
    const roof = g.roof * U.roof * dt; tb += g.roof * dUtb * dt;
    let adj = 0;
    for (const nb of g.nb) {
      const dT = r.ti - ti[nb.id];
      if (dT <= 0) continue;
      adj += (nb.kind === 'wall' ? nb.len * h * U.int_wall : nb.area * U.ceiling) * dT;
    }
    let vent;
    const inf = (B.vent.n_inf || 0) * g.V * 0.34 * dt;
    if (air && air.mech) {
      const fromNb = air.flows.filter(f => f.to === r.id).reduce((s, f) => s + f.q * 0.34 * Math.max(0, r.ti - ti[f.from]), 0);
      vent = (r.sup || 0) * 0.34 * Math.max(0, r.ti - tSup) + fromNb + inf;
    } else vent = Math.max(0.5 * g.V, (B.vent.n_inf || 0) * g.V) * 0.34 * dt;
    const total = wall + win + tb + ground + roof + adj + vent;
    res[r.id] = { wall, win, tb, ground, roof, adj, vent, total, A: g.A, V: g.V };
  }
  return { rooms: res, U, uWin };
}

// Which room contains a point (x, y, z)?
function roomAt(B, x, y, z) {
  const fl = B.floors.find(f => z >= f.elev - 1 && z < f.elev + f.height - 1) || null;
  if (!fl) return null;
  return B.rooms.find(r => r.floor === fl.id && x >= r.x0 - 1 && x <= r.x1 + 1 && y >= r.y0 - 1 && y <= r.y1 + 1) || null;
}

// ---------------- dynamic simulation ----------------
const SOLAR = { S: 420, E: 180, W: 180, N: 45 }; // clear winter day peak irradiance on vertical windows [W/m2]
function solarProfile(side, h) { // h = hour of day
  if (h < 8 || h > 16) return 0;
  const x = (h - 8) / 8; // 0..1
  const base = Math.sin(Math.PI * x);
  if (side === 'E') return SOLAR.E * Math.max(0, Math.sin(Math.PI * Math.min(1, x * 1.6)));
  if (side === 'W') return SOLAR.W * Math.max(0, Math.sin(Math.PI * Math.max(0, x * 1.6 - 0.6)));
  return SOLAR[side] * base;
}

function simulate(P, B, opt) {
  const days = opt.days || 1, scenario = opt.scenario || 'winter', dt = 60, store = 300;
  const G = buildingGeometry(B), air = airflowNetwork(B, G), HL = roomHeatLoads(B, G, air);
  const te = B.site.te, tm = B.site.tm, cpw = 4190;
  const rooms = B.rooms, n = rooms.length, idx = {};
  rooms.forEach((r, i) => { idx[r.id] = i; });
  const U = HL.U;
  // per room conductances and capacities
  const Rm = rooms.map(r => {
    const g = G[r.id], h = g.h / 1000;
    let hWin = 0, hOpq = 0, solA = { S: 0, E: 0, N: 0, W: 0 };
    for (const s of SIDES) { const aW = windowArea(B, r.id, s); hWin += aW * HL.uWin; solA[s] = aW; hOpq += Math.max(0, g.ext[s] * h - aW) * U.ext_wall + (g.ext[s] * h) * 0.05; }
    hOpq += g.roof * (U.roof + 0.05);
    // ground: link to the annual mean temperature; equals the static term A*U*f_g*(ti-te) with f_g = 1.45*(ti-tm)/(ti-te)
    const hG = g.ground * U.floor_ground * 1.45;
    const Am = 2.5 * g.A;
    const kappa = Math.max(40000, (consKappa(B.cons.int_wall) + consKappa(B.cons.ceiling)) / 2);
    return { g, hWin, hOpq, hG, solA, Ca: g.V * 1.2 * 1005 * 5, Cm: kappa * Am, Hms: 9.1 * Am,
      nb: g.nb.map(nb => ({ j: idx[nb.id], H: nb.kind === 'wall' ? nb.len * h * U.int_wall : nb.area * U.ceiling })) };
  });
  const infl = rooms.map(() => []); // [{from: j|-1, q}]
  const tSupOf = (tExt, tInAvg) => tExt + (B.vent.hr || 0) * (tInAvg - tExt);
  rooms.forEach((r, i) => {
    if (air.mech && r.sup > 0) infl[i].push({ from: -2, q: r.sup });
    infl[i].push({ from: -1, q: air.inf[i] });
  });
  for (const f of air.flows) infl[idx[f.to]].push({ from: idx[f.from], q: f.q });
  for (let i = 0; i < n; i++) { const o = air.out[i]; if (o.q < 0) infl[i].push({ from: -1, q: -o.q }); }
  // radiators
  const ts_d = P.supply_temp_c, tr_d = P.return_temp_c, nExp = 1.3;
  const rads = Object.values(P.nodes).filter(nd => nd.kind === 'terminal').map(nd => {
    const r = roomAt(B, nd.x, nd.y, nd.z || 0), i = r ? idx[r.id] : -1, tiD = r ? r.ti : 20;
    const dT = Math.max(1, (ts_d + tr_d) / 2 - tiD), Q = Math.max(0, nd.demand_w || 0);
    return { id: nd.id, i, Qd: Q, K: Q / Math.pow(dT, nExp), md: Q / (cpw * Math.max(1, ts_d - tr_d)) };
  });
  const capacity = 1.15 * rads.reduce((s, q) => s + q.Qd, 0);
  const sp0 = rooms.map(r => r.ti);
  const setback = scenario === 'winter';
  const tOut = t => { const hr = (t / 3600) % 24; return scenario === 'winter' ? te + 5 + 4 * Math.sin(2 * Math.PI * (hr - 9) / 24) : te; };
  const sunOn = scenario === 'winter';
  const curve = tO => { const spRef = 20; if (tO >= 15) return null; const x = Math.max(0, Math.min(1, (spRef - tO) / (spRef - te))); return spRef + (ts_d - spRef) * Math.pow(x, 1 / nExp); };
  const Ta = new Float64Array(n), Tm = new Float64Array(n);
  const start = scenario === 'warmup' ? 12 : null;
  for (let i = 0; i < n; i++) { Ta[i] = start ?? sp0[i]; Tm[i] = start ?? sp0[i] - 0.5; }
  const frames = [];
  const radOut = (rd, Ts, Ti, valve) => { // returns [Q, Tr]
    if (Ts == null || rd.Qd <= 0 || valve <= 0 || Ts <= Ti + 0.1) return [0, Ti];
    const m = rd.md * valve;
    let lo = Ti, hi = Ts;
    for (let it = 0; it < 30; it++) { const Tr = (lo + hi) / 2, f = m * cpw * (Ts - Tr) - rd.K * Math.pow(Math.max(0, (Ts + Tr) / 2 - Ti), nExp); if (f > 0) lo = Tr; else hi = Tr; }
    const Tr = (lo + hi) / 2; return [m * cpw * (Ts - Tr), Tr];
  };
  const preroll = scenario === 'warmup' ? 0 : 86400;
  const total = preroll + days * 86400;
  const radQ = new Float64Array(rads.length), radTr = new Float64Array(rads.length), valves = new Float64Array(n);
  for (let t = 0; t <= total; t += dt) {
    const hr = (t / 3600) % 24, tO = tOut(t);
    const sp = sp0.map(s => (setback && (hr < 6 || hr >= 22) ? s - 3 : s));
    const TsRaw = curve(tO);
    let tInAvg = 0; for (let i = 0; i < n; i++) tInAvg += Ta[i]; tInAvg /= Math.max(1, n);
    const tSup = tSupOf(tO, tInAvg);
    // thermostatic valve, proportional band 1 K: fully open 0.2 K below the setpoint, closed 0.8 K above
    for (let i = 0; i < n; i++) valves[i] = Math.max(0, Math.min(1, (sp[i] + 0.8 - Ta[i]) / 1.0));
    let qSum = 0;
    rads.forEach((rd, k) => { const [Q, Tr] = rd.i >= 0 ? radOut(rd, TsRaw, Ta[rd.i], valves[rd.i]) : [0, 20]; radQ[k] = Q; radTr[k] = Tr; qSum += Q; });
    const scale = qSum > capacity && capacity > 0 ? capacity / qSum : 1;
    const qRoom = new Float64Array(n);
    rads.forEach((rd, k) => { radQ[k] *= scale; if (rd.i >= 0) qRoom[rd.i] += radQ[k]; });
    const qSol = rooms.map((r, i) => (sunOn ? SIDES.reduce((s, sd) => s + Rm[i].solA[sd] * B.cons.window.g * 0.7 * 0.9 * solarProfile(sd, hr), 0) : 0));
    if (t >= preroll && (t - preroll) % store === 0) {
      let mTot = 0, mTr = 0;
      rads.forEach((rd, k) => { if (radQ[k] > 0 && TsRaw != null) { const m = radQ[k] / (cpw * Math.max(0.1, TsRaw - radTr[k])); mTot += m; mTr += m * radTr[k]; } });
      frames.push({ t: t - preroll, tO, Ts: TsRaw, Tr: mTot > 0 ? mTr / mTot : null, Q: qSum * scale, Ta: Array.from(Ta), sp, valve: Array.from(valves),
        qRoom: Array.from(qRoom), qSol, rad: rads.map((rd, k) => ({ id: rd.id, Q: radQ[k], Tr: radTr[k] })) });
    }
    const dTa = new Float64Array(n), dTm = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const R = Rm[i];
      let qa = 0.7 * qRoom[i] + 0.4 * qSol[i] + R.hWin * (tO - Ta[i]) + R.Hms * (Tm[i] - Ta[i]);
      for (const nb of R.nb) qa += nb.H * (Ta[nb.j] - Ta[i]);
      for (const f of infl[i]) { const tin = f.from === -1 ? tO : f.from === -2 ? tSup : Ta[f.from]; qa += 0.34 * f.q * (tin - Ta[i]); }
      dTa[i] = qa / R.Ca;
      dTm[i] = (0.3 * qRoom[i] + 0.6 * qSol[i] + R.hOpq * (tO - Tm[i]) + R.hG * (tm - Tm[i]) + R.Hms * (Ta[i] - Tm[i])) / R.Cm;
    }
    for (let i = 0; i < n; i++) { Ta[i] += dTa[i] * dt; Tm[i] += dTm[i] * dt; }
  }
  // energy over the simulated period
  let kWh = 0; for (let k = 1; k < frames.length; k++) kWh += frames[k].Q * store / 3.6e6;
  return { frames, rooms: rooms.map(r => r.id), air, HL, G, kWh, days, scenario, capacity };
}

// Sample two-storey house (12 x 9 m inner dimensions), rooms as rectangles of their inner faces
function demoBuilding(names) {
  const B = DEFAULT_BUILDING();
  B.floors = [{ id: 'F0', name: names.eg, elev: 0, height: 2750 }, { id: 'F1', name: names.og, elev: 2750, height: 2750 }];
  const R = (id, floor, name, x0, y0, x1, y1, ti, role, sup, ext) => B.rooms.push({ id, floor, name, x0, y0, x1, y1, ti, role, sup, ext });
  R('R1', 'F0', names.living, 0, 0, 6800, 3900, 20, 'supply', 0, 0);
  R('R2', 'F0', names.kitchen, 6915, 0, 12000, 3900, 20, 'extract', 0, 45);
  R('R3', 'F0', names.office, 0, 4015, 3885, 9000, 20, 'supply', 0, 0);
  R('R4', 'F0', names.hall, 4000, 4015, 8000, 9000, 18, 'hall', 0, 0);
  R('R5', 'F0', names.wc, 8115, 4015, 12000, 6485, 20, 'extract', 0, 25);
  R('R6', 'F0', names.tech, 8115, 6600, 12000, 9000, 15, 'none', 0, 0);
  R('R7', 'F1', names.sleep, 0, 0, 5885, 3900, 20, 'supply', 0, 0);
  R('R8', 'F1', names.kid1, 6000, 0, 12000, 3900, 20, 'supply', 0, 0);
  R('R9', 'F1', names.kid2, 0, 4015, 3885, 9000, 20, 'supply', 0, 0);
  R('R10', 'F1', names.hall, 4000, 4015, 8000, 9000, 18, 'hall', 0, 0);
  R('R11', 'F1', names.bath, 8115, 4015, 12000, 9000, 24, 'extract', 0, 45);
  balanceSupply(B);
  const W = (room, side, w, h) => B.windows.push({ id: 'W' + (B.windows.length + 1), room, side, w, h });
  W('R1', 'S', 2010, 2135); W('R1', 'S', 2010, 2135); W('R1', 'W', 1260, 1385); W('R2', 'S', 1260, 1385); W('R2', 'E', 885, 1135);
  W('R3', 'W', 1260, 1385); W('R3', 'N', 885, 1135); W('R4', 'N', 1135, 2135); W('R5', 'E', 635, 885); W('R6', 'N', 635, 635);
  W('R7', 'S', 1510, 1385); W('R7', 'W', 885, 1135); W('R8', 'S', 1510, 1385); W('R8', 'E', 885, 1135);
  W('R9', 'W', 1260, 1385); W('R9', 'N', 885, 1135); W('R10', 'N', 885, 1135); W('R11', 'E', 885, 1135);
  return B;
}
// Distribute the total extract air over the supply rooms by floor area (balanced system)
function balanceSupply(B) {
  const ext = B.rooms.reduce((s, r) => s + (r.role === 'extract' ? r.ext || 0 : 0), 0);
  const sup = B.rooms.filter(r => r.role === 'supply'), A = sup.reduce((s, r) => s + (r.x1 - r.x0) * (r.y1 - r.y0), 0);
  for (const r of B.rooms) { if (r.role !== 'supply') r.sup = 0; if (r.role !== 'extract') r.ext = 0; }
  for (const r of sup) r.sup = Math.round(ext * (r.x1 - r.x0) * (r.y1 - r.y0) / A);
}

if (typeof module !== 'undefined') {
  module.exports = { MATERIALS, CONS_KINDS, DEFAULT_CONSTRUCTIONS, DEFAULT_BUILDING, SITES, consU, consKappa, buildingGeometry,
    windowArea, airflowNetwork, roomHeatLoads, roomAt, simulate, solarProfile, demoBuilding, balanceSupply };
}
