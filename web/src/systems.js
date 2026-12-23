if (typeof module !== 'undefined' && typeof chooseRad === 'undefined') Object.assign(globalThis, require('./parts.js'));
// ===================================================================
// OpenTGA building services generated from the building model
//
// Installation concept (single-family house without basement, typical German practice):
//   * floor build-up: heating flow/return and drinking water lie on the raw slab in the
//     levelling layer; crossings are laid over each other (build-up height is checked)
//   * ground floor drainage: collector pipes under the slab in a sand bed, 2 % slope,
//     45° branches and bends, outlet through the foundation to the inspection chamber
//   * upper floors: DN 50 connection pipes in the floor build-up, WC DN 100 in the pre-wall,
//     stack DN 100 in a service shaft with main ventilation above the roof
//   * pre-wall installation (200 mm) behind wall-hung WCs and basins
//   * ventilation ducts in the ceiling zone of service rooms (hall, WC, bath, plant room) under a
//     suspended ceiling; living rooms get wall valves above their doors
//   * electrical cables only in the installation zones of DIN 18015-3
// Every line is routed on a grid that knows the walls (crossed only at right angles), the other
// trades and all vertical pipes, then checked for clashes in 3D. Values are simplified design
// values; a qualified engineer has to check the design.
// ===================================================================

// c, h: design flow V_R cold/hot [l/s]; du: discharge unit [l/s]; dn: waste connection; w, d, ht: body [mm];
// p: min. flow pressure [bar]; pw: pre-wall depth; zc/zh: height of the cold/hot connection; zw: waste outlet height
const FIXTURES = {
  wc: { name: ['WC wandhängend mit Vorwandelement', 'Подвесной унитаз с инсталляцией', 'Wall-hung WC with frame'], c: 0.13, h: 0, du: 2.0, dn: 100, w: 360, d: 540, ht: 400, p: 0.5, pw: 200, zc: 1000, zh: 0, zw: 230 },
  wt: { name: ['Waschtisch', 'Умывальник', 'Washbasin'], c: 0.07, h: 0.07, du: 0.5, dn: 40, w: 600, d: 450, ht: 850, p: 1.0, pw: 200, zc: 550, zh: 550, zw: 550 },
  hwb: { name: ['Handwaschbecken', 'Раковина для рук', 'Hand basin'], c: 0.07, h: 0.07, du: 0.5, dn: 40, w: 450, d: 300, ht: 850, p: 1.0, pw: 200, zc: 550, zh: 550, zw: 550 },
  du: { name: ['Dusche (Duschwanne)', 'Душ (поддон)', 'Shower (tray)'], c: 0.15, h: 0.15, du: 0.6, dn: 50, w: 900, d: 900, ht: 60, p: 1.0, pw: 0, zc: 1100, zh: 1100, zw: 0, drain: 'center' },
  bw: { name: ['Badewanne', 'Ванна', 'Bathtub'], c: 0.15, h: 0.15, du: 0.8, dn: 50, w: 1700, d: 750, ht: 580, p: 1.0, pw: 0, zc: 700, zh: 700, zw: 120, drain: 'end' },
  sp: { name: ['Küchenspüle mit Unterschrank', 'Кухонная мойка с тумбой', 'Kitchen sink with cabinet'], c: 0.07, h: 0.07, du: 0.8, dn: 50, w: 800, d: 600, ht: 900, p: 1.0, pw: 0, zc: 500, zh: 500, zw: 450 },
  gs: { name: ['Geschirrspüler', 'Посудомоечная машина', 'Dishwasher'], c: 0.07, h: 0, du: 0.8, dn: 50, w: 600, d: 600, ht: 850, p: 1.0, pw: 0, zc: 400, zh: 0, zw: 450 },
  wm: { name: ['Waschmaschine', 'Стиральная машина', 'Washing machine'], c: 0.15, h: 0, du: 0.8, dn: 50, w: 600, d: 600, ht: 850, p: 1.0, pw: 0, zc: 1000, zh: 0, zw: 900 },
};
// system colours (common practice in German TGA plans)
const SYSCOL = { vl: '#d42a3c', rl: '#2f6fd6', pwc: '#2e9e4f', pwh: '#e0482a', pwhc: '#9b4dca', ww: '#8a6a3f', rw: '#3d6fa8', zul: '#3fa0e8', abl: '#e3a21a', aul: '#55b04a', fol: '#9c7b55', el: '#d4a017', pe: '#6b8e23' };
const SYS_GROUPS = { hzg: ['vl', 'rl'], tw: ['pwc', 'pwh', 'pwhc'], aw: ['ww', 'rw'], lu: ['zul', 'abl', 'aul', 'fol'], el: ['el'] };
// Real products used as reference (dimensions from the manufacturers' data sheets; the planner chooses the product)
const PRODUCTS = {
  wcframe: { name: 'Geberit Duofix Element für Wand-WC, 112 cm, Sigma UP-Spülkasten 12 cm (111.300.00.5)', dims: '500 × 1120 × 120', note: 'Anschlussbogen PE-HD Ø 90 mm, Übergang Ø 90/110' },
  kwl: { name: 'Zehnder ComfoAir Q350 TR', w: 725, d: 570, h: 850, dims: '725 × 570 × 850', note: 'max. 350 m³/h bei 200 Pa' },
  kwl450: { name: 'Zehnder ComfoAir Q450 TR', w: 725, d: 570, h: 850, dims: '725 × 570 × 850', note: 'max. 450 m³/h bei 200 Pa' },
  kwl600: { name: 'Zehnder ComfoAir Q600 TR', w: 725, d: 570, h: 850, dims: '725 × 570 × 850', note: 'max. 600 m³/h bei 200 Pa' },
  rlt1000: { name: 'RLT-Kompaktgerät bis 1000 m³/h (neutral)', w: 1100, d: 750, h: 1500, dims: '1100 × 750 × 1500', note: 'extern 300 Pa; Maße sind Platzhalter bis zur Geräteauswahl' },
  rlt2000: { name: 'RLT-Kompaktgerät bis 2000 m³/h (neutral)', w: 1500, d: 900, h: 1700, dims: '1500 × 900 × 1700', note: 'extern 350 Pa; Maße sind Platzhalter bis zur Geräteauswahl' },
  rlt4000: { name: 'RLT-Kompaktgerät bis 4000 m³/h (neutral)', w: 2000, d: 1200, h: 1850, dims: '2000 × 1200 × 1850', note: 'extern 400 Pa; Maße sind Platzhalter bis zur Geräteauswahl' },
  rlt8000: { name: 'RLT-Kompaktgerät bis 8000 m³/h (neutral)', w: 2600, d: 1500, h: 1950, dims: '2600 × 1500 × 1950', note: 'extern 450 Pa; Maße sind Platzhalter bis zur Geräteauswahl' },
  hpOut: { name: 'Vaillant aroTHERM plus VWL 75/6 A (Monoblock, R290)', w: 1100, d: 450, h: 965, dims: '1100 × 450 × 965', note: '7 kW, 128 kg; Ausblasseite ≥ 3 m zum Gehweg' },
  dhw: { name: 'Vaillant uniSTOR plus VIH RW 200/2 B', w: 590, d: 590, h: 1280, V: 200, dims: '590 × 590 × 1280' },
  mag: { name: 'Reflex N 25 (4 bar, Vordruck 1,5 bar)', V: 25, w: 308, h: 477, dims: 'Ø 308 × 477' },
  board: { name: 'Zählerschrank 1 Zählerplatz + Verteilerfeld mit APZ (z. B. ABN RS207Z0011)', w: 550, d: 210, h: 1100, dims: '550 × 210 × 1100' },
  msh: { name: 'Mehrsparten-Hauseinführung für Bodenplatte (Strom, Wasser, Telekom)', note: 'gas- und wasserdicht (DIN 18012); an einer Innenwand max. 3,0 m von der Außenwand' },
};
const CLR = 10; // minimum clear distance between the outer surfaces of two lines [mm]
// Minimum clear distance between the outer surfaces of two lines of different systems [mm] (outer surface = pipe or duct
// incl. insulation). The router keeps this distance when it lays a run, the clash check reports every shortfall.
// Defaults of good practice: room for insulation work, hangers and later access (not a code value; the planner can change them).
const CLEAR = { base: CLR, pair: 20, pipe: 25, ductPipe: 30, duct: 35, drain: CLR, el: 30 };
const SYS_CLASS = { vl: 'pipe', rl: 'pipe', pwc: 'pipe', pwh: 'pipe', pwhc: 'pipe', ww: 'drain', rw: 'drain', zul: 'duct', abl: 'duct', aul: 'duct', fol: 'duct', el: 'el', pe: 'el' };
function clearFor(sa, sb) {
  if (!sa || !sb || sa === sb) return CLEAR.base;
  const grp = k => Object.keys(SYS_GROUPS).find(g => SYS_GROUPS[g].includes(k));
  if (grp(sa) === grp(sb) && grp(sa) !== 'lu') return CLEAR.pair; // flow/return and the water lines of one bundle run side by side
  const ca = SYS_CLASS[sa] || 'pipe', cb = SYS_CLASS[sb] || 'pipe', has = c => ca === c || cb === c;
  if (ca === 'duct' && cb === 'duct') return CLEAR.duct;
  if (has('el')) return CLEAR.el;
  if (has('duct')) return CLEAR.ductPipe;
  if (has('drain')) return CLEAR.drain; // drain and water lines share the pre-wall and the fixture connection: tight fit
  return CLEAR.pipe;
}

// DIN 1988-300, residential buildings: V_S = a * (sum V_R)^b - c
function peakFlow(sumVR, maxVR) {
  if (sumVR <= 0) return 0;
  const vs = 1.48 * Math.pow(sumVR, 0.19) - 0.94;
  return Math.min(sumVR, Math.max(maxVR, vs));
}
// DIN EN 12056-2 system I, dwellings: Q_ww = K * sqrt(sum DU), K = 0.5
const wasteFlow = (sumDU, maxDU) => Math.max(maxDU, 0.5 * Math.sqrt(Math.max(0, sumDU)));
// horizontal pipes, half full, typical capacities [l/s]; DN -> outer diameter of PP/HT pipes
const DRAIN_DN = [[40, 0.5], [50, 0.9], [70, 1.9], [90, 3.3], [100, 4.4], [125, 7.9], [150, 12.8]];
const DRAIN_OD = { 40: 40, 50: 50, 70: 75, 90: 90, 100: 110, 125: 125, 150: 160 };
if (typeof module !== 'undefined' && typeof ventSolve === 'undefined') Object.assign(globalThis, require('./vent.js'));
const DUCT_DN = VENT_DN;
// maximum support spacing [mm] (typical manufacturer values)
// The four spigots on top of the ventilation unit sit on a 2 x 2 grid whose pitch grows with the duct size, so neighbouring
// stubs keep the duct-to-duct clearance (a single row of four would overlap from DN 160 on). Order: aul, fol, zul, abl.
function unitSpigots(dn, n) { // n: outward normal of the unit (axis aligned); outdoor and exhaust air take the row at the wall
  const p = Math.max(180, dn + CLEAR.duct + 30), h = p / 2, t = [-n[1], n[0]], at = (lt, ln) => [lt * t[0] + ln * n[0], lt * t[1] + ln * n[1]];
  return [at(-h, h), at(h, h), at(-h, -h), at(h, -h)];
}
const SUPPORT = { floor: 800, duct: 2500, drainPerDN: 10, riser: 1500 };

// ---------------- small helpers ----------------
const isVert = s => Math.hypot(s.a[0] - s.b[0], s.a[1] - s.b[1]) < 1;
const segLen3 = s => Math.hypot(s.a[0] - s.b[0], s.a[1] - s.b[1], s.a[2] - s.b[2]);
const fmtSafe = v => (Math.round(v * 100) / 100).toString();

// fixture frame: u across (to the right when looking at the front), v from the centre towards the front
function fxWorld(f, u, v) {
  const r = (f.rot || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
  return { x: f.x + c * u - s * v, y: f.y + s * u + c * v };
}
// connection points: cold/hot valves in the front part of the pre-wall, waste at its back
const fxDir = f => ({ 0: 3, 90: 0, 180: 2, 270: 1 }[f.rot || 0]);
function fxConn(f) {
  const T = FIXTURES[f.type], back = -T.d / 2, pw = T.pw;
  const vW = pw > 0 ? back - 45 : back - 30, vD = pw > 0 ? back - pw + 75 : back - 40;
  const c = fxWorld(f, f.type === 'wc' ? 110 : 60, vW), h = fxWorld(f, -60, vW);
  let d;
  if (T.drain === 'center') d = fxWorld(f, 0, 0);
  else if (T.drain === 'end') d = fxWorld(f, -T.w / 2 + 230, 0);
  else d = fxWorld(f, 0, vD);
  return { c, h, d, outlet: fxWorld(f, 0, back + 40) };
}

// ---------------- storeys and installation levels ----------------
function storeys(B) {
  const fl = [...B.floors].sort((a, b) => a.elev - b.elev), bu = floorBuildUps(B);
  const roofBelow = (B.cons.roof.layers || []).filter(l => MATERIALS[l[0]] && MATERIALS[l[0]].l >= 0.06).reduce((s, l) => s + l[1], 0);
  return fl.map((f, i) => {
    const u = bu[i], next = fl[i + 1];
    const C = next ? next.elev - consThickness(B.cons.ceiling) : f.elev + f.height - roofBelow;
    return { f, i, E: f.elev, H: f.height, slab: u.slabTop, layer: u.layer, buildUp: u.buildUp, C, top: next ? next.elev : f.elev + f.height };
  });
}

// ---------------- binary heap (min) ----------------
function Heap() { this.k = []; this.p = []; }
Heap.prototype.push = function (k, p) {
  const K = this.k, Q = this.p; let i = K.length; K.push(k); Q.push(p);
  while (i > 0) { const j = (i - 1) >> 1; if (Q[j] <= p) break; K[i] = K[j]; Q[i] = Q[j]; i = j; }
  K[i] = k; Q[i] = p;
};
Heap.prototype.pop = function () {
  const K = this.k, Q = this.p, top = K[0], lk = K.pop(), lp = Q.pop(), n = K.length;
  if (n) {
    let i = 0;
    for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && Q[c + 1] < Q[c]) c++; if (Q[c] >= lp) break; K[i] = K[c]; Q[i] = Q[c]; i = c; }
    K[i] = lk; Q[i] = lp;
  }
  return top;
};

// ---------------- routing grid of one storey ----------------
// cell type: >= 0 room index, -1 wall (inside the footprint, between rooms), -2 outside
function makeGrid(B, st, WL, step = 100) {
  const rooms = B.rooms.filter(r => r.floor === st.f.id);
  const L = WL && WL[st.f.id];
  const F = L && L.F && L.F.length ? L.F : rooms.map(r => [r.x0, r.y0, r.x1, r.y1]);
  let X0 = Infinity, Y0 = Infinity, X1 = -Infinity, Y1 = -Infinity;
  for (const q of F) { X0 = Math.min(X0, q[0]); Y0 = Math.min(Y0, q[1]); X1 = Math.max(X1, q[2]); Y1 = Math.max(Y1, q[3]); }
  const x0 = Math.floor(X0 / step) * step, y0 = Math.floor(Y0 / step) * step;
  const nx = Math.max(1, Math.ceil((X1 - x0) / step)), ny = Math.max(1, Math.ceil((Y1 - y0) / step)), N = nx * ny;
  const type = new Int16Array(N).fill(-2), cross = new Uint8Array(N), dX = new Float32Array(N), dY = new Float32Array(N);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const cx = x0 + (i + 0.5) * step, cy = y0 + (j + 0.5) * step, c = j * nx + i;
    const k = rooms.findIndex(r => cx > r.x0 && cx < r.x1 && cy > r.y0 && cy < r.y1);
    if (k >= 0) { type[c] = k; const r = rooms[k]; dX[c] = Math.min(cx - r.x0, r.x1 - cx); dY[c] = Math.min(cy - r.y0, r.y1 - cy); }
    else if (F.some(q => cx > q[0] && cx < q[2] && cy > q[1] && cy < q[3])) type[c] = -1;
  }
  // walls: crossable at right angles where rooms lie on both sides within 600 mm
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const c = j * nx + i; if (type[c] !== -1) continue;
    const scan = (di, dj) => { for (let s = 1; s <= 6; s++) { const a = i + di * s, b = j + dj * s; if (a < 0 || b < 0 || a >= nx || b >= ny) return false; const t = type[b * nx + a]; if (t >= 0) return true; if (t === -2) return false; } return false; };
    if (scan(1, 0) && scan(-1, 0)) cross[c] |= 1;
    if (scan(0, 1) && scan(0, -1)) cross[c] |= 2;
  }
  const G = { x0, y0, nx, ny, step, type, cross, dX, dY, rooms, st };
  G.ci = x => Math.max(0, Math.min(nx - 1, Math.floor((x - x0) / step)));
  G.cj = y => Math.max(0, Math.min(ny - 1, Math.floor((y - y0) / step)));
  G.cell = (x, y) => G.cj(y) * nx + G.ci(x);
  G.cx = c => x0 + ((c % nx) + 0.5) * step;
  G.cy = c => y0 + (Math.floor(c / nx) + 0.5) * step;
  G.roomAt = (x, y) => rooms.find(r => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) || null;
  return G;
}

// obstacle mask for one route, exact for paths that run along the cell centre lines:
// bit 1 blocked, 2 no moves along x, 4 no moves along y, 8/16 crossing an x/y line (laid over it)
function blockMask(G, obst, me) {
  const m = new Uint8Array(G.nx * G.ny), s = G.step, h2 = s / 2;
  const d2 = (ax, ay, bx, by, px, py, qx, qy) => segSegClosest([ax, ay, 0], [bx, by, 0], [px, py, 0], [qx, qy, 0]).d;
  for (const o of obst) {
    const cl = o.clr != null ? o.clr : clearFor(me.sys, o.sys), halo = o.r + me.r + cl;
    const zl = Math.min(o.a[2], o.b[2]) - o.r - me.r - cl, zh = Math.max(o.a[2], o.b[2]) + o.r + me.r + cl;
    if (me.z < zl || me.z > zh) continue;
    const vert = isVert(o), alongX = !vert && Math.abs(o.a[1] - o.b[1]) < 1, alongY = !vert && Math.abs(o.a[0] - o.b[0]) < 1;
    const cross = !vert && !o.hard && !me.noCross && (alongX || alongY);
    const lo = [Math.min(o.a[0], o.b[0]) - halo - s, Math.min(o.a[1], o.b[1]) - halo - s], hi = [Math.max(o.a[0], o.b[0]) + halo + s, Math.max(o.a[1], o.b[1]) + halo + s];
    for (let j = G.cj(lo[1]); j <= G.cj(hi[1]); j++) for (let i = G.ci(lo[0]); i <= G.ci(hi[0]); i++) {
      const cx = G.x0 + (i + 0.5) * s, cy = G.y0 + (j + 0.5) * s, c = j * G.nx + i;
      const dxm = d2(o.a[0], o.a[1], o.b[0], o.b[1], cx - h2, cy, cx + h2, cy); // a run along x through this cell
      const dym = d2(o.a[0], o.a[1], o.b[0], o.b[1], cx, cy - h2, cx, cy + h2); // a run along y
      if (!cross) { if (dxm < halo) m[c] |= 2; if (dym < halo) m[c] |= 4; if (dxm < halo && dym < halo) m[c] |= 1; continue; }
      // a line that may be crossed at right angles: no parallel runs close to it, no passing near its ends
      const ends = Math.min(Math.hypot(cx - o.a[0], cy - o.a[1]), Math.hypot(cx - o.b[0], cy - o.b[1]));
      if (alongX) { if (dxm < halo) m[c] |= 2; if (dym < halo && ends < halo + h2) m[c] |= 4; if (dym < halo + h2) m[c] |= 8; }
      else { if (dym < halo) m[c] |= 4; if (dxm < halo && ends < halo + h2) m[c] |= 2; if (dxm < halo + h2) m[c] |= 16; }
    }
  }
  return m;
}

// A* from a set of source cells to one target cell; the state carries the direction for bend costs
function gridPath(G, srcs, tgt, opt) {
  const { nx, ny, type, cross, dX, dY } = G, N = nx * ny;
  const gC = new Float64Array(N * 4).fill(Infinity), prev = new Int32Array(N * 4).fill(-1), closed = new Uint8Array(N * 4);
  const ti = tgt % nx, tj = (tgt - ti) / nx, h = c => { const i = c % nx; return Math.abs(i - ti) + Math.abs((c - i) / nx - tj); };
  const H = new Heap(), isSrc = new Uint8Array(N);
  for (const c of srcs) { isSrc[c] = 1; for (let d = 0; d < 4; d++) { const k = c * 4 + d; gC[k] = 0; prev[k] = -2; H.push(k, h(c)); } }
  const DX = [1, -1, 0, 0], DY = [0, 0, 1, -1], blk = opt.block, reg = opt.regions, mg = opt.margin || 0;
  const bend = opt.bend ?? 4, wallPen = opt.wallPen ?? 6, crossPen = opt.crossPen ?? 6, free = opt.walls === 'free';
  let it = 0;
  while (H.k.length && it++ < 600000) {
    const k = H.pop(); if (closed[k]) continue; closed[k] = 1;
    const c = k >> 2, d = k & 3;
    if (c === tgt) { const out = []; for (let q = k; q >= 0; q = prev[q]) out.push(q >> 2); return out.reverse(); }
    const ci = c % nx, cj = (c - ci) / nx, inWall = type[c] === -1 && !free, start = prev[k] === -2;
    for (let nd = 0; nd < 4; nd++) {
      if (!start && nd === (d ^ 1)) continue;
      if (inWall && !start && nd !== d) continue;
      const ni = ci + DX[nd], nj = cj + DY[nd];
      if (ni < 0 || nj < 0 || ni >= nx || nj >= ny) continue;
      const n = nj * nx + ni, ax = nd < 2, tn = type[n], end = n === tgt;
      if (end && opt.tgtDir != null && nd !== opt.tgtDir) continue;
      let cost = 1;
      if (tn === -2 && !end) continue;
      if (tn === -1 && !free && !end) { if (opt.walls === false || !(cross[n] & (ax ? 1 : 2))) continue; if (type[c] !== -1) cost += wallPen; }
      if (tn >= 0 && !end && !isSrc[n]) {
        if (reg && !reg.has(tn)) continue;
        if (mg > 0 && ((ax && dY[n] < mg) || (!ax && dX[n] < mg))) continue;
      }
      if (blk && !end) {
        const b = blk[n];
        if (b & 1 || (ax && b & 2) || (!ax && b & 4)) continue;
        if ((!ax && b & 8 && !(blk[c] & 8)) || (ax && b & 16 && !(blk[c] & 16))) cost += crossPen;
      }
      if (!start && nd !== d) cost += bend;
      if (opt.cost) cost += opt.cost[n];
      const nk = n * 4 + nd, ng = gC[k] + cost;
      if (ng < gC[nk]) { gC[nk] = ng; prev[nk] = k; H.push(nk, ng + h(n)); }
    }
  }
  return null;
}

// corner points of a cell path (runs stay on the cell centre lines); short jogs to the exact end points
function pathCorners(G, cells, S, T) {
  const pts = [];
  for (let i = 0; i < cells.length; i++) {
    if (i > 0 && i < cells.length - 1) {
      const a = cells[i - 1], b = cells[i + 1], sameCol = q => q % G.nx === cells[i] % G.nx;
      if (sameCol(a) === sameCol(b)) continue; // straight through
    }
    pts.push({ x: G.cx(cells[i]), y: G.cy(cells[i]) });
  }
  const near = (a, b) => Math.abs(a - b) < 0.5, out = [];
  if (pts.length === 1) { // start and end in the same cell
    const c = pts[0];
    out.push(S); if (!near(S.x, T.x) && !near(S.y, T.y)) out.push({ x: T.x, y: S.y }); out.push(T);
  } else {
    const firstX = near(pts[0].y, pts[1].y), n = pts.length - 1, lastX = near(pts[n - 1].y, pts[n].y);
    out.push(S);
    // onto the first run: along it from S (jog across it if S is beside it)
    if (firstX) { if (!near(S.y, pts[0].y)) out.push({ x: S.x, y: pts[0].y }); } else if (!near(S.x, pts[0].x)) out.push({ x: pts[0].x, y: S.y });
    for (let i = 1; i < n; i++) out.push(pts[i]);
    if (lastX) { if (!near(T.y, pts[n].y)) out.push({ x: T.x, y: pts[n].y }); } else if (!near(T.x, pts[n].x)) out.push({ x: pts[n].x, y: T.y });
    out.push(T);
  }
  // drop zero-length pieces and points in the middle of straight runs
  const o2 = out.filter((p, i) => i === 0 || Math.hypot(p.x - out[i - 1].x, p.y - out[i - 1].y) > 1);
  return o2.filter((p, i) => { if (i === 0 || i === o2.length - 1) return true; const a = o2[i - 1], b = o2[i + 1]; return !((near(a.x, p.x) && near(p.x, b.x)) || (near(a.y, p.y) && near(p.y, b.y))); });
}

// Steiner tree on the grid: farthest target first, every further target joins the tree where it is cheapest
function routeTree(G, root, targets, opt) {
  const nodes = [{ x: root.x, y: root.y, parent: -1, ref: null }], failed = [];
  const order = targets.map((t, i) => i).sort((i, j) => (Math.abs(targets[j].x - root.x) + Math.abs(targets[j].y - root.y)) - (Math.abs(targets[i].x - root.x) + Math.abs(targets[i].y - root.y)));
  for (const k of order) {
    const T = targets[k], src = new Map();
    src.set(G.cell(root.x, root.y), -1);
    nodes.forEach((n, i) => {
      if (n.parent < 0) return;
      const p = nodes[n.parent], leaf = !!n.ref;
      const len = Math.hypot(n.x - p.x, n.y - p.y), steps = Math.max(1, Math.ceil(len / (G.step / 2)));
      for (let s = 0; s <= steps; s++) {
        const x = n.x + (p.x - n.x) * s / steps, y = n.y + (p.y - n.y) * s / steps;
        if (leaf && Math.hypot(x - n.x, y - n.y) < G.step * 1.5) continue;
        const c = G.cell(x, y); if (!src.has(c)) src.set(c, i);
      }
    });
    const tc = G.cell(T.x, T.y), saved = [];
    if (opt.block && opt.clearAround) { const rad = opt.clearAround; for (let j = G.cj(T.y - rad); j <= G.cj(T.y + rad); j++) for (let i = G.ci(T.x - rad); i <= G.ci(T.x + rad); i++) { const c = j * G.nx + i; if (Math.hypot(G.cx(c) - T.x, G.cy(c) - T.y) <= rad) { saved.push([c, opt.block[c]]); opt.block[c] = 0; } } }
    opt.tgtDir = T.dir; // last step into the target: from the front of the fixture
    let cells = src.has(tc) ? [tc] : gridPath(G, [...src.keys()], tc, opt);
    if (!cells && T.dir != null) { opt.tgtDir = undefined; cells = gridPath(G, [...src.keys()], tc, opt); }
    opt.tgtDir = undefined;
    for (const [c, v] of saved) opt.block[c] = v;
    if (!cells) { // no free way: straight L from the nearest tree point, reported as a problem
      failed.push(T.ref);
      if (typeof globalThis.__SYSDBG !== 'undefined') globalThis.__SYSDBG.push({ G, block: opt.block && opt.block.slice(), T, src: [...src.keys()], opt });
      let bi = 0, bd = Infinity; nodes.forEach((n, i) => { const d = Math.abs(n.x - T.x) + Math.abs(n.y - T.y); if (d < bd && !n.ref) { bd = d; bi = i; } });
      const S = { x: nodes[bi].x, y: nodes[bi].y }, pts = Math.abs(S.x - T.x) < 1 || Math.abs(S.y - T.y) < 1 ? [S, T] : [S, { x: T.x, y: S.y }, T];
      let par = bi;
      for (let i = 1; i < pts.length; i++) { nodes.push({ x: pts[i].x, y: pts[i].y, parent: par, ref: i === pts.length - 1 ? T.ref : null, bad: true }); par = nodes.length - 1; }
      continue;
    }
    const e = src.get(cells[0]);
    let S;
    if (e === -1 || e === undefined) S = { x: root.x, y: root.y };
    else {
      const a = nodes[e], b = nodes[a.parent], cx = G.cx(cells[0]), cy = G.cy(cells[0]);
      S = Math.abs(a.y - b.y) < 0.5 ? { x: Math.max(Math.min(a.x, b.x), Math.min(Math.max(a.x, b.x), cx)), y: a.y } : { x: a.x, y: Math.max(Math.min(a.y, b.y), Math.min(Math.max(a.y, b.y), cy)) };
    }
    const pts = pathCorners(G, cells, S, { x: T.x, y: T.y });
    let attach = 0;
    if (e >= 0) {
      const a = nodes[e], b = nodes[a.parent];
      if (Math.hypot(S.x - a.x, S.y - a.y) < 1) attach = e;
      else if (Math.hypot(S.x - b.x, S.y - b.y) < 1) attach = a.parent;
      else { nodes.push({ x: S.x, y: S.y, parent: a.parent, ref: null }); a.parent = nodes.length - 1; attach = nodes.length - 1; }
    }
    let par = attach;
    for (let i = 1; i < pts.length; i++) { nodes.push({ x: pts[i].x, y: pts[i].y, parent: par, ref: i === pts.length - 1 ? T.ref : null }); par = nodes.length - 1; }
  }
  return { nodes, failed };
}
// a single path from A to B
// Short jogs of the grid (a fixture stands 10 mm beside the grid line): two elbows cannot be fitted into 10 mm. The run beyond the jog is
// shifted until it lines up. ok(a, b) says whether a shifted piece may lie there. Nodes with a reference and the root stay where they are.
function straighten(nodes, J, ok) {
  const dead = new Set(), par = i => nodes[i].parent, eAxis = (i, j) => (Math.abs(nodes[i].y - nodes[j].y) < 0.5 ? 'x' : Math.abs(nodes[i].x - nodes[j].x) < 0.5 ? 'y' : null), fixed = i => i === 0 || !!nodes[i].ref;
  for (let pass = 0, again = true; again && pass < 200; pass++) {
    again = false; const nb = nodes.map(() => []); nodes.forEach((q, i) => { if (!dead.has(i) && q.parent >= 0) { nb[i].push(q.parent); nb[q.parent].push(i); } });
    for (let i = 1; i < nodes.length && !again; i++) {
      if (dead.has(i)) continue; const p = par(i), ax = eAxis(i, p), e = Math.hypot(nodes[i].x - nodes[p].x, nodes[i].y - nodes[p].y); if (!ax || e > J || e < 0.5) continue; const run = ax === 'x' ? 'y' : 'x';
      if (![i, p].every(k => nb[k].some(q => (q !== i && q !== p) && eAxis(k, q) === run) || fixed(k))) continue; // the line goes on in the same direction: no jog
      for (const [mv, to] of [[p, i], [i, p]]) { // move the run at `mv` so that it meets `to`
        const set = new Set([mv]), st = [mv]; while (st.length) { const k = st.pop(); for (const q of nb[k]) if (!set.has(q) && q !== to && eAxis(k, q) === run) { set.add(q); st.push(q); } } if ([...set].some(fixed)) continue;
        const d = nodes[to][ax] - nodes[mv][ax], old = [...set].map(k => nodes[k][ax]), E = [], join = []; let good = true;
        for (const k of set) for (const q of nb[k]) if (!set.has(q) && !(k === mv && q === to)) { const L0 = nodes[q][ax] - nodes[k][ax], L1 = L0 - d; if (Math.abs(L1) < 0.5) { if (eAxis(k, q) !== ax || fixed(k)) good = false; else join.push([k, q]); } else if (L0 * L1 <= 0 || (Math.abs(L1) < J && Math.abs(L1) < Math.abs(L0))) good = false; }
        if (!good) continue; for (const k of set) { nodes[k][ax] += d; } for (const k of set) for (const q of nb[k]) if (!(k === mv && q === to) && !join.some(([a, b]) => a === k && b === q)) E.push([k, q]);
        const was = k => (set.has(k) ? { ...nodes[k], [ax]: nodes[k][ax] - d } : nodes[k]); if (!E.every(([a, b]) => ok(nodes[a], nodes[b], was(a), was(b)))) { [...set].forEach((k, n) => { nodes[k][ax] = old[n]; }); continue; }
        for (const [k, q] of [[mv, to], ...join]) { // k now lies on q: one node, the fixed one stays
          if (dead.has(k) || dead.has(q)) continue; if (par(k) === q) { nodes.forEach((w, v) => { if (!dead.has(v) && v !== k && w.parent === k) w.parent = q; }); dead.add(k); }
          else if (par(q) === k) { const up = par(k); nodes.forEach((w, v) => { if (!dead.has(v) && v !== q && w.parent === k) w.parent = q; }); nodes[q].parent = up; dead.add(k); }
        }
        again = true; break;
      }
    }
  }
  if (!dead.size) return nodes; const map = [], out = []; nodes.forEach((q, i) => { if (!dead.has(i)) { map[i] = out.length; out.push(q); } }); out.forEach(q => { if (q.parent >= 0) q.parent = map[q.parent]; }); return out;
}
// A node that lies on another edge of its own neighbour (the line would run back over itself) is put into that edge.
function untangle(nodes) {
  for (let n = 0, again = true; again && n < 100; n++) { again = false;
    for (let i = 1; i < nodes.length && !again; i++) { const p = nodes[i].parent, L = nodes[i], P = nodes[p], a = [L.x - P.x, L.y - P.y], la = Math.hypot(...a); if (la < 0.5) continue;
      for (let q = 0; q < nodes.length; q++) { if (q === i || q === p || !(nodes[q].parent === p || P.parent === q)) continue; const b = [nodes[q].x - P.x, nodes[q].y - P.y], lb = Math.hypot(...b); if (lb < 0.5 || (a[0] * b[0] + a[1] * b[1]) / la / lb < 0.99999 || la > lb + 0.5) continue;
        if (la > lb - 0.5) continue; if (nodes[q].parent === p) nodes[q].parent = i; else { L.parent = q; P.parent = i; } again = true; break; } } }
  return nodes;
}
function routePath(G, A, Bp, opt) {
  const saved = [];
  if (opt.block && opt.clearAround) for (const T of [A, Bp]) { const rad = opt.clearAround; for (let j = G.cj(T.y - rad); j <= G.cj(T.y + rad); j++) for (let i = G.ci(T.x - rad); i <= G.ci(T.x + rad); i++) { const c = j * G.nx + i; if (Math.hypot(G.cx(c) - T.x, G.cy(c) - T.y) <= rad) { saved.push([c, opt.block[c]]); opt.block[c] = 0; } } }
  const cells = gridPath(G, [G.cell(A.x, A.y)], G.cell(Bp.x, Bp.y), opt);
  for (const [c, v] of saved.reverse()) opt.block[c] = v;
  if (!cells) return { pts: Math.abs(A.x - Bp.x) < 1 || Math.abs(A.y - Bp.y) < 1 ? [A, Bp] : [A, { x: Bp.x, y: A.y }, Bp], failed: true };
  return { pts: pathCorners(G, cells, A, Bp), failed: false };
}
// accumulate loads from the targets to the root; acc[i] = load on the edge i -> parent(i)
function accumulate(nodes, loadOf) {
  const acc = nodes.map(() => null);
  const add = (a, b) => { if (!a) return { ...b }; const o = { ...a }; for (const k in b) o[k] = k.startsWith('max') ? Math.max(o[k] || 0, b[k]) : (o[k] || 0) + b[k]; return o; };
  nodes.forEach((p, i) => {
    if (!p.ref) return;
    const l = loadOf(p.ref); if (!l) return;
    for (let j = i, n = 0; j >= 0 && nodes[j].parent >= 0 && n < 100000; j = nodes[j].parent, n++) acc[j] = add(acc[j], l);
  });
  return acc;
}

// ---------------- trees -> 3D pieces with the fittings an installer would use ----------------
// mode 'duct': bends with centre-line radius R = D; 'drain': 2 x 45° bends and 45° Y-branches; 'pipe': elbows/tees
function emitTree(nodes, zOf, mode, sizeOf, keepOut) {
  const n = nodes.length, kids = nodes.map(() => []);
  nodes.forEach((p, i) => { if (p.parent >= 0) kids[p.parent].push(i); });
  const XY = i => [nodes[i].x, nodes[i].y];
  const dir = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; return [dx / L, dy / L, L]; };
  const corner = new Map(), yb = new Map(), fits = [];
  const zOn = (pt, i) => { // z of a point on the edge i -> parent(i)
    const p = nodes[i].parent; if (p < 0) return zOf(i);
    const L = Math.hypot(nodes[p].x - nodes[i].x, nodes[p].y - nodes[i].y) || 1, t = Math.hypot(pt[0] - nodes[i].x, pt[1] - nodes[i].y) / L;
    return zOf(i) + (zOf(p) - zOf(i)) * Math.min(1, t);
  };
  for (let i = 0; i < n; i++) {
    const p = nodes[i].parent; if (p < 0) continue;
    const at = XY(i), sz = sizeOf(i), [vx, vy, L2] = dir(at, XY(p));
    if (kids[i].length === 1 && !nodes[i].ref) {
      const c = kids[i][0], [ux, uy, L1] = dir(XY(c), at);
      if (ux * vx + uy * vy > 0.999) { if (sizeOf(c).label !== sz.label) fits.push({ kind: 'reducer', at: [at[0], at[1], zOf(i)], d: sz.d }); continue; }
      if (mode === 'duct') {
        // pressed bend with r = d: the arc touches both lines at the distance T from the corner
        const w = Math.acos(Math.max(-1, Math.min(1, ux * vx + uy * vy))), T = Math.min(Math.max(sz.d, 100) * Math.tan(w / 2), 0.45 * L1, 0.45 * L2), R = T / Math.tan(w / 2), tin = [at[0] - ux * T, at[1] - uy * T], tout = [at[0] + vx * T, at[1] + vy * T], pts = [];
        const sg = ux * vy - uy * vx > 0 ? 1 : -1, cx = tin[0] - sg * uy * R, cy = tin[1] + sg * ux * R, a0 = Math.atan2(tin[1] - cy, tin[0] - cx), NB = Math.max(4, Math.round(w / Math.PI * 16)); for (let k2 = 1; k2 < NB; k2++) { const a2 = a0 + sg * w * k2 / NB; pts.push([cx + R * Math.cos(a2), cy + R * Math.sin(a2)]); }
        corner.set(i, { tin, tout, pts, child: c }); fits.push({ kind: 'bend90', at: [at[0], at[1], zOf(i)], d: sz.d, R, w: w * 180 / Math.PI });
      } else if (mode === 'drain') {
        const ch = Math.min(Math.max(150, sz.d * 1.6), 0.45 * L1, 0.45 * L2);
        corner.set(i, { tin: [at[0] - ux * ch, at[1] - uy * ch], tout: [at[0] + vx * ch, at[1] + vy * ch], pts: [], child: c });
        fits.push({ kind: 'bend45', at: [at[0], at[1], zOf(i)], d: sz.d, n: 2 });
      } else fits.push({ kind: 'elbow', at: [at[0], at[1], zOf(i)], d: sz.d });
    } else if (kids[i].length >= 2 || (kids[i].length === 1 && nodes[i].ref)) {
      for (const c of kids[i]) {
        const [bx, by, Lb] = dir(at, XY(c)); // from the junction towards the branch
        if (bx * vx + by * vy < -0.999) continue; // the continuing main line
        if (mode === 'drain') {
          const a = Math.min(Math.max(120, sizeOf(c).d), 0.45 * Lb, 0.45 * L2), K = [at[0] + bx * a, at[1] + by * a], J = [at[0] + vx * a, at[1] + vy * a];
          const cut = (keepOut || []).some(o => segSegClosest([K[0], K[1], 0], [J[0], J[1], 0], [o.a[0], o.a[1], 0], [o.b[0], o.b[1], 0]).d < o.r + sz.d / 2 + CLR);
          if (!cut) { yb.set(c, { K, J, i }); fits.push({ kind: 'ybranch', at: [J[0], J[1], zOf(i)], d: sz.d }); }
          else fits.push({ kind: 'tee87', at: [at[0], at[1], zOf(i)], d: sz.d });
        } else fits.push({ kind: mode === 'duct' ? 'tee_duct' : 'tee', at: [at[0], at[1], zOf(i)], d: sz.d });
      }
    }
  }
  const segs = [];
  const push = (a, b, i, bend) => { if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 0.5) segs.push(bend == null ? { a, b, edge: i } : { a, b, edge: i, bend }); };
  for (let i = 0; i < n; i++) {
    const p = nodes[i].parent; if (p < 0) continue;
    const s2 = corner.has(i) ? corner.get(i).tout : XY(i);
    const sA = [s2[0], s2[1], zOn(s2, i)];
    if (yb.has(i)) {
      const { K, J } = yb.get(i), zJ = zOn(J, p);
      const kA = [K[0], K[1], zOn(K, i)];
      push(sA, kA, i); push(kA, [J[0], J[1], zJ], i);
    } else {
      const e2 = corner.has(p) && corner.get(p).child === i ? corner.get(p).tin : XY(p);
      push(sA, [e2[0], e2[1], zOn(e2, i)], i);
    }
    if (corner.has(i)) { // the bend itself
      const cn = corner.get(i), pts = [cn.tin, ...cn.pts, cn.tout];
      const c = cn.child;
      for (let k = 1; k < pts.length; k++) {
        const za = k === 1 ? zOn(pts[0], c) : zOf(i), zb = k === pts.length - 1 ? zOn(pts[k], i) : zOf(i);
        push([pts[k - 1][0], pts[k - 1][1], za], [pts[k][0], pts[k][1], zb], i, mode === 'duct' ? i : undefined);
      }
    }
  }
  return { segs, fits };
}

// ---------------- crossings: one line is laid over (or under) the other with 45° offsets ----------------
function bridgeSegs(segs, obst, sign, maxTop, clr = CLR) {
  const out = [], fits = [], probs = [];
  for (const s of segs) {
    if (isVert(s) || Math.abs(s.a[2] - s.b[2]) > 1) { out.push(s); continue; }
    const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], L = Math.hypot(dx, dy), z = s.a[2], iv = [];
    for (const o of obst) {
      if (o === s || isVert(o) || (o.sys === s.sys && o.tree === s.tree)) continue;
      const ex = o.b[0] - o.a[0], ey = o.b[1] - o.a[1], den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-6 * L * Math.hypot(ex, ey)) continue;
      const t = ((o.a[0] - s.a[0]) * ey - (o.a[1] - s.a[1]) * ex) / den, u = ((o.a[0] - s.a[0]) * dy - (o.a[1] - s.a[1]) * dx) / den;
      if (t < -0.001 || t > 1.001 || u < -0.001 || u > 1.001) continue;
      const zO = o.a[2] + (o.b[2] - o.a[2]) * Math.max(0, Math.min(1, u)), sep = o.r + s.r + clr;
      if (Math.abs(zO - z) >= sep) continue;
      const sin = Math.abs(den) / (L * Math.hypot(ex, ey));
      iv.push({ t: t * L, z: zO + sign * sep, half: (o.r + s.r + clr + 10) / Math.max(0.3, sin) });
    }
    if (!iv.length) { out.push(s); continue; }
    iv.sort((a, b) => a.t - b.t);
    const merged = [];
    for (const q of iv) {
      const ramp = Math.abs(q.z - z), lo = q.t - q.half - ramp, hi = q.t + q.half + ramp, m = merged[merged.length - 1];
      if (m && lo <= m.hi) { m.hi = Math.max(m.hi, hi); m.z = sign > 0 ? Math.max(m.z, q.z) : Math.min(m.z, q.z); m.p1 = Math.max(m.p1, q.t + q.half); }
      else merged.push({ lo, hi, z: q.z, p0: q.t - q.half, p1: q.t + q.half });
    }
    const at = (d, zz) => [s.a[0] + dx * d / L, s.a[1] + dy * d / L, zz];
    let cur = 0, prev = s.a;
    const piece = (a, b, hop) => { if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 0.5) out.push({ ...s, a, b, hop }); };
    for (const m of merged) {
      const ramp = Math.abs(m.z - z), r0 = Math.max(cur, m.p0 - ramp), r1 = Math.min(L, m.p1 + ramp);
      const d0 = Math.max(r0, cur), up0 = at(d0, z), dn = at(r1, r1 >= L - 0.5 ? s.b[2] : z);
      // the ramps are 45 degrees where there is room; next to a bend they get steeper, but the line is always at its new level over the whole crossing
      const top0 = at(Math.min(Math.max(d0, m.p0), Math.max(d0, Math.min(L, d0 + ramp))), m.z), top1 = at(Math.max(Math.min(r1, m.p1), Math.min(r1, Math.max(r1 - ramp, top0 ? Math.hypot(top0[0] - s.a[0], top0[1] - s.a[1]) : 0))), m.z);
      piece(prev, up0, false); piece(up0, top0, true); piece(top0, top1, true); piece(top1, dn, true);
      prev = dn; cur = r1;
      fits.push({ kind: 'bridge', at: at((m.p0 + m.p1) / 2, m.z), d: s.r * 2, sys: s.sys });
      if (maxTop != null && m.z + s.r > maxTop + 0.5) probs.push({ at: at((m.p0 + m.p1) / 2, m.z), need: m.z + s.r, top: maxTop, sys: s.sys });
    }
    piece(prev, s.b, false);
  }
  return { segs: out, fits, probs };
}

// ---------------- clash check in 3D (lines with outer radius incl. insulation, and equipment boxes) ----------------
function clashCheck(lines, boxes) {
  const out = [], key = p => p.map(v => Math.round(v)).join(',');
  const ends = lines.map(l => [key(l.a), key(l.b)]);
  const cellSz = 1500, grid = new Map();
  lines.forEach((l, i) => {
    const lo = [Math.min(l.a[0], l.b[0]) - l.r, Math.min(l.a[1], l.b[1]) - l.r], hi = [Math.max(l.a[0], l.b[0]) + l.r, Math.max(l.a[1], l.b[1]) + l.r];
    for (let x = Math.floor(lo[0] / cellSz); x <= Math.floor(hi[0] / cellSz); x++) for (let y = Math.floor(lo[1] / cellSz); y <= Math.floor(hi[1] / cellSz); y++) {
      const k = x + ',' + y; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i);
    }
  });
  const seen = new Set(), touch = (i, j) => {
    const a = lines[i], b = lines[j];
    if (ends[i][0] === ends[j][0] || ends[i][0] === ends[j][1] || ends[i][1] === ends[j][0] || ends[i][1] === ends[j][1]) return true;
    if (a.grp != null && a.grp === b.grp) return true;
    if (a.cable && b.cable) return true; // cables of several circuits are laid side by side
    if (a.sys === b.sys) { // pieces of one fitting (bend, tee, riser connection, crossing) of the same system
      const m = 3 * Math.max(a.r, b.r);
      if ([[a.a, b.a], [a.a, b.b], [a.b, b.a], [a.b, b.b]].some(([p, q]) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < m)) return true;
    }
    // a line that ends on the other (tee, branch into a stack) is connected
    const onLine = (p, l) => segSegClosest(p, p, l.a, l.b).d <= l.r + 1;
    if (a.sys === b.sys && (onLine(a.a, b) || onLine(a.b, b) || onLine(b.a, a) || onLine(b.b, a))) return true;
    if ((a.joinAny && (onLine(a.a, b) || onLine(a.b, b))) || (b.joinAny && (onLine(b.a, a) || onLine(b.b, a)))) return true;
    return false;
  };
  for (const ids of grid.values()) for (let x = 0; x < ids.length; x++) for (let y = x + 1; y < ids.length; y++) {
    const i = Math.min(ids[x], ids[y]), j = Math.max(ids[x], ids[y]), k = i * 100000 + j;
    if (seen.has(k)) continue; seen.add(k);
    const a = lines[i], b = lines[j];
    if (Math.min(a.a[2], a.b[2]) - a.r > Math.max(b.a[2], b.b[2]) + b.r + CLR || Math.min(b.a[2], b.b[2]) - b.r > Math.max(a.a[2], a.b[2]) + a.r + CLR) continue;
    const c = segSegClosest(a.a, a.b, b.a, b.b), clear = c.d - a.r - b.r;
    // hard clash: the outer surfaces overlap; soft clash: closer than the rule for the two systems (long runs only, short pieces are fittings)
    const need = clearFor(a.sys, b.sys), long = segLen3(a) >= 300 && segLen3(b) >= 300;
    if (clear >= 0 && (clear >= need || !long || a.user || b.user || a.stub || b.stub || a.riser || b.riser || a.cable || b.cable)) continue;
    if (touch(i, j)) continue;
    out.push({ a: a.sys, b: b.sys, clear, soft: clear >= 0, need, at: [(c.c1[0] + c.c2[0]) / 2, (c.c1[1] + c.c2[1]) / 2, (c.c1[2] + c.c2[2]) / 2], la: a, lb: b });
  }
  for (const bx of boxes) {
    const [x0, y0, z0, x1, y1, z1] = bx.box;
    const inside = (p, m) => p[0] >= x0 - m && p[0] <= x1 + m && p[1] >= y0 - m && p[1] <= y1 + m && p[2] >= z0 - m && p[2] <= z1 + m;
    for (const l of lines) {
      if (inside(l.a, l.r + 5) || inside(l.b, l.r + 5)) continue; // connected to the equipment
      const L = segLen3(l), n = Math.max(1, Math.ceil(L / 40));
      for (let s = 0; s <= n; s++) {
        const p = [l.a[0] + (l.b[0] - l.a[0]) * s / n, l.a[1] + (l.b[1] - l.a[1]) * s / n, l.a[2] + (l.b[2] - l.a[2]) * s / n];
        if (inside(p, l.r - 1)) { out.push({ a: l.sys, b: bx.kind, clear: -1, at: p, la: l }); break; }
      }
    }
  }
  return out;
}

// ---------------- plant positions (user positions or defaults in the plant room) ----------------
function equipOf(P, B, ST) {
  const e = B.equip || {}, s0 = ST[0];
  const src = Object.values(P.nodes).find(n => n.kind === 'source');
  const bx = B.rooms.reduce((q, r) => [Math.min(q[0], r.x0), Math.min(q[1], r.y0), Math.max(q[2], r.x1), Math.max(q[3], r.y1)], [Infinity, Infinity, -Infinity, -Infinity]);
  const tech = B.rooms.find(r => r.floor === s0.f.id && r.role === 'none') || B.rooms.find(r => r.floor === s0.f.id) || B.rooms[0];
  const base = src ? { x: src.x, y: src.y } : { x: (tech.x0 + tech.x1) / 2, y: (tech.y0 + tech.y1) / 2 };
  const fx = B.fixtures || [], cnt = r => fx.filter(f => f.room === r.id).length + (fx.some(f => f.room === r.id && f.type === 'wc') ? 10 : 0);
  const wet = B.rooms.filter(r => cnt(r) > 0).sort((a, b) => cnt(b) - cnt(a))[0];
  const d = (k, x, y) => (e[k] && Number.isFinite(e[k].x) ? { x: e[k].x, y: e[k].y } : { x, y });
  return {
    meter: d('meter', tech.x1 - 350, tech.y1 - 120), entry: d('entry', tech.x1 - 850, tech.y1), store: d('store', tech.x1 - 620, tech.y1 - 1700),
    buffer: d('buffer', base.x + 700, base.y - 850), mag: d('mag', base.x - 300, tech.y0 + 180), unit: d('unit', tech.x0 + 820, tech.y1 - 320),
    shaft: d('shaft', wet ? wet.x0 + 265 : base.x - 1500, wet ? wet.y0 + 135 : base.y - 1500), vshaft: d('vshaft', tech.x0 - 485, tech.y1 - 400),
    exit: d('exit', base.x + 500, bx[3]), outdoor: d('outdoor', bx[2] + 1250, base.y), board: d('board', tech.x0 + 80, tech.y1 - 400),
    persons: Number.isFinite(e.persons) ? e.persons : 4, gen: e.gen === 'gas' ? 'gas' : 'hp', src: src ? { x: src.x, y: src.y } : null,
  };
}
// riser positions in the service shaft (relative to its anchor point)
const SHAFT_POS = { ww: [-130, -50], pwc: [-130, 90], pwh: [-50, 90], pwhc: [30, 90] };
const shaftPt = (E, k) => ({ x: E.shaft.x + SHAFT_POS[k][0], y: E.shaft.y + SHAFT_POS[k][1] });
// service rooms may get a suspended ceiling with ducts: halls, plant room, rooms with WC or bath fixtures
const isServiceRoom = (B, r) => r.role === 'hall' || r.role === 'none' || (B.fixtures || []).some(f => f.room === r.id && ['wc', 'wt', 'hwb', 'du', 'bw'].includes(f.type));

// ===================================================================
// main: all building services of the house
// ===================================================================
function buildSystems(P, B, G0, WL, R, vScale = 1) { // vScale < 1: larger ducts, second pass when the fan pressure is not enough
  const out = { segs: [], fits: [], sups: [], equip: [], prewalls: [], shafts: [], labels: [], marks: [], issues: [], clashes: [], probs: [], el: null, water: null, drain: null, vent: null, heat: null, E: null, ST: null };
  if (!B.rooms.length) return out;
  const ST = storeys(B), s0 = ST[0], sTop = ST[ST.length - 1]; out.ST = ST;
  const VOIDS = slabVoids(B); out.site = {};
  const stOf = id => ST.find(s => s.f.id === id) || s0;
  const roomOf = id => B.rooms.find(r => r.id === id);
  const fixtures = (B.fixtures || []).filter(f => FIXTURES[f.type] && roomOf(f.room));
  const fxSt = f => stOf(roomOf(f.room).floor);
  const E = equipOf(P, B, ST); out.E = E;
  const L0 = WL && WL[s0.f.id], T = L0 ? L0.T : 360;
  const grids = new Map(), gridOf = st => { if (!grids.has(st.f.id)) grids.set(st.f.id, makeGrid(B, st, WL)); return grids.get(st.f.id); };
  const lines = [], boxes = [];
  let treeSeq = 0;
  const add = (sys, a, b, d, ins, extra) => {
    if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) <= 0.5) return null;
    const l = Object.assign({ sys, a, b, d, ins: ins || 0, r: d / 2 + (ins || 0), label: '' }, extra || {}); lines.push(l); return l;
  };
  const zFloor = st => st.slab + 25;                   // centre of pipes on the raw slab: 32 mm pipe with 9 mm insulation lies on it
  const zTopLayer = st => st.slab + st.layer;          // top of the levelling layer
  const zUnder = s0.slab - B.cons.floor_ground.layers.reduce((s, l, i, a) => s + (a.findIndex(q => q[0] === 'concrete') <= i ? l[1] : 0), 0);
  const issue = (k, a, at) => out.issues.push({ lvl: 'warn', k, a: a || [], at });
  const bb = B.rooms.reduce((q, r) => [Math.min(q[0], r.x0), Math.min(q[1], r.y0), Math.max(q[2], r.x1), Math.max(q[3], r.y1)], [Infinity, Infinity, -Infinity, -Infinity]);
  const outward = p => { const d = [[p.y - bb[1], [0, -1]], [bb[3] - p.y, [0, 1]], [p.x - bb[0], [-1, 0]], [bb[2] - p.x, [1, 0]]].sort((a, b) => a[0] - b[0]); return d[0][1]; };
  const box = (kind, x0, y0, z0, x1, y1, z1, extra) => { const b = Object.assign({ kind, box: [x0, y0, z0, x1, y1, z1] }, extra || {}); boxes.push(b); return b; };
  const mlcp = catalogSizes('mepla'); // drinking water: Geberit Mepla, dimensions of the manufacturer
  const sizeW = q => { for (const z of mlcp) { if (z.d_inner < 12) continue; if (q / 1000 / (Math.PI * (z.d_inner / 1000) ** 2 / 4) <= 2.0) return z; } return mlcp[mlcp.length - 1]; };
  const fxW = fixtures.filter(f => FIXTURES[f.type].c > 0 || FIXTURES[f.type].h > 0);
  const upperFx = fixtures.filter(f => fxSt(f) !== s0), anyHot = fixtures.some(f => FIXTURES[f.type].h > 0);

  // ---------- 1. heating flow lines as drawn (fixed), radiators and their connections ----------
  const vlTree = 'vl';
  for (const s of Object.values(P.segs)) {
    const A = P.nodes[s.a], Bn = P.nodes[s.b]; if (!A || !Bn) continue;
    const r = pipeOuterRadius(P, R, s.id), z2 = catalogSizes(s.material).find(q => q.label === ((R && R.segs[s.id] && R.segs[s.id].size) || s.size)) || catalogSizes(s.material)[0];
    add('vl', [A.x, A.y, A.z || 0], [Bn.x, Bn.y, Bn.z || 0], z2 ? z2.d_outer : 2 * r, r - (z2 ? z2.d_outer / 2 : r), { user: s.id, tree: vlTree });
  }
  const RLO = [100, -100];
  const nodeSt = z => { let s = s0; for (const q of ST) if (z >= q.slab - 1) s = q; return s; };
  // Radiators (panel type 22, 600 mm high, 150 mm above the finished floor, 40 mm off the wall) hang on the wall of the
  // room nearest to their node. Flow and return come out of the floor build-up into a slot in the wall behind the
  // radiator, rise in the wall and leave it 70 mm above the floor into the valve block (Hahnblock) under the
  // radiator: nothing runs across the floor in front of it.
  out.rads = [];
  for (const n of Object.values(P.nodes)) {
    if (n.kind !== 'terminal') continue;
    const st = nodeSt(n.z || 0), r = B.rooms.find(q => q.floor === st.f.id && n.x >= q.x0 - 1 && n.x <= q.x1 + 1 && n.y >= q.y0 - 1 && n.y <= q.y1 + 1);
    const lenOld = Math.round(Math.max(400, Math.min(1800, (n.demand_w || 1000) / 1600 * 1000)) / 100) * 100;
    let side = 'S';
    if (r) side = [['S', n.y - r.y0], ['N', r.y1 - n.y], ['W', n.x - r.x0], ['E', r.x1 - n.x]].sort((a, b) => a[1] - b[1])[0][0];
    const horiz = side === 'S' || side === 'N', inw = side === 'S' || side === 'W' ? 1 : -1;
    const wall = r ? (side === 'S' ? r.y0 : side === 'N' ? r.y1 : side === 'W' ? r.x0 : r.x1) : (horiz ? n.y : n.x);
    const nA = horiz ? n.x : n.y, nN = horiz ? n.y : n.x;
    // radiator from the manufacturer's table: type and length cover the demand at the temperatures of the system
    const tI = r && Number.isFinite(r.ti) ? r.ti : 20, room_ = r ? (horiz ? r.x1 - r.x0 : r.y1 - r.y0) - 300 : 1800, radOpt = { tV: P.supply_temp_c, tR: P.return_temp_c, tI, hMax: n.rad_h || 600, typ: n.rad_typ || null }, big = Math.max(400, Math.min(room_, 2600));
    // as long as the window above it (1200 mm without a window), a deeper type before a longer one; longer only when no type is enough
    const win = r && G0 && typeof openingsOf === 'function' ? openingsOf(B, G0, r).find(o => o.kind === 'window' && o.side === side && Math.abs(o.c - (horiz ? n.x : n.y)) < o.w / 2 + 400) : null, fit = Math.max(600, Math.min(big, win ? win.w : 1200));
    let RC = typeof chooseRad === 'function' ? chooseRad(n.demand_w || 0, { ...radOpt, lMax: Math.min(big, fit) }) : null; if (RC && !RC.ok) RC = chooseRad(n.demand_w || 0, { ...radOpt, lMax: big });
    const len = RC ? RC.len : lenOld, dep = RC ? RC.part.tiefe : 100, hgt = RC ? RC.part.hoehe : 600;
    const z0 = st.E + 150, back = wall + inw * 40, front = back + inw * dep, zIn = (n.z || 0) < st.E ? n.z : st.slab + 20;
    const P2 = (a, q, z) => (horiz ? [a, q, z] : [q, a, z]), nRA = nA + (horiz ? RLO[0] : RLO[1]), lo = r ? (horiz ? r.x0 : r.y0) + len / 2 + 150 : -Infinity, hi = r ? (horiz ? r.x1 : r.y1) - len / 2 - 150 : Infinity;
    let c = nA; if (r) c = lo > hi ? ((horiz ? r.x0 + r.x1 : r.y0 + r.y1) / 2) : Math.max(lo, Math.min(hi, c));
    const slot = wall - inw * 25, mid = back + inw * dep / 2, dV = Math.abs(nN - wall), dR = Math.abs((horiz ? n.y + RLO[1] : n.x + RLO[0]) - wall);
    // the line that arrives farther from the wall takes the outer valve connection, so the two never cross
    let end = nA >= c ? 1 : -1; const valve = (c2, e2) => { const outer = c2 + e2 * (len / 2 - 40), inner = outer - e2 * 50; return dR > dV ? [inner, outer] : [outer, inner]; };
    { // hang it so that every piece in the floor is either straight or long enough for two elbows
      const J = 80, bad = (c2, e2) => { const [v, w] = valve(c2, e2); return [Math.abs(v - nA), Math.abs(w - nRA)].reduce((q, d) => q + (d > 0.5 && d < J ? 1 : 0), 0); }; let best = [bad(c, end), 0, c, end];
      for (let d = 0; best[0] && d <= 400; d += 5) for (const sg of [1, -1]) for (const e2 of [end, -end]) { const c2 = c + sg * d; if (c2 < Math.min(lo, c) || c2 > Math.max(hi, c)) continue; for (const c3 of [c2, c2 + nA - valve(c2, e2)[0]]) { if (Math.abs(c3 - c) > 400 || c3 < Math.min(lo, c) || c3 > Math.max(hi, c)) continue; const q = bad(c3, e2); if (q < best[0]) best = [q, d, c3, e2]; } }
      c = best[2]; end = best[3];
    }
    const [aV, aR] = valve(c, end), b = horiz ? [c - len / 2, Math.min(back, front), z0, c + len / 2, Math.max(back, front), z0 + hgt] : [Math.min(back, front), c - len / 2, z0, Math.max(back, front), c + len / 2, z0 + hgt];
    const rd = { id: n.id, room: r ? r.id : null, floor: st.f.id, side, horiz, inw, wall, c, len, dep, hgt, z0, b, aV, aR, end, part: RC ? RC.part : null, q: RC ? RC.q : null, cover: RC ? RC.cover : null, ok: RC ? RC.ok : true, need: n.demand_w || 0, tI };
    if (RC && !RC.ok) issue('iss_rad_small', [n.name || n.id, Math.round(RC.q), Math.round(n.demand_w || 0)], [n.x, n.y, z0]);
    out.rads.push(rd);
    box('rad', ...b, { id: n.id });
    out.equip.push({ kind: 'rad', x: (b[0] + b[3]) / 2, y: (b[1] + b[4]) / 2, z: z0, floor: st.f.id, w: b[3] - b[0], d: b[4] - b[1], h: hgt, shape: 'box', label: n.name || n.id, col: '#c9c9c4', noClash: true, node: n.id, room: rd.room });
    if ((n.z || 0) < st.E) {
      // in the floor build-up: from the node at right angles to the slot in the wall
      const legs = (sys, start, a, tag) => {
        const sN = horiz ? start[1] : start[0], sA = horiz ? start[0] : start[1];
        add(sys, P2(sA, sN, zIn), P2(a, sN, zIn), 15, 6, { tree: tag, label: '15x1', radConn: n.id });
        add(sys, P2(a, sN, zIn), P2(a, slot, zIn), 15, 6, { tree: tag, label: '15x1', radConn: n.id });
        add(sys, P2(a, slot, zIn), P2(a, slot, st.E + 70), 15, 6, { tree: tag, stub: true, label: '15x1', radConn: n.id, inWall: true });
        add(sys, P2(a, slot, st.E + 70), P2(a, mid, st.E + 70), 15, 0, { tree: tag, label: '15x1', radConn: n.id });
        add(sys, P2(a, mid, st.E + 70), P2(a, mid, z0), 15, 0, { tree: tag, stub: true, label: '15x1', radConn: n.id });
      };
      legs('vl', [n.x, n.y], aV, vlTree);
      legs('rl', [n.x + RLO[0], n.y + RLO[1]], aR, 'rl');
      void nN;
      out.fits.push({ kind: 'hblock', at: P2((aV + aR) / 2, mid, st.E + 110), d: 15, sys: 'vl', rad: n.id, horiz });
      out.sups.push({ kind: 'bracket', at: [b[0], b[1], z0], b, n: 2 });
    }
  }

  // ---------- 2. fixtures: pre-walls, connection stubs (fixed verticals) ----------
  const stubs = [];
  for (const f of fixtures) {
    const F = FIXTURES[f.type], st = fxSt(f), c = fxConn(f);
    if (F.c > 0) stubs.push(add('pwc', [c.c.x, c.c.y, zFloor(st)], [c.c.x, c.c.y, st.E + F.zc], 16, 4, { tree: 'stub', stub: true, fx: f.id, label: '16x2.25' }));
    if (F.h > 0) stubs.push(add('pwh', [c.h.x, c.h.y, zFloor(st)], [c.h.x, c.h.y, st.E + F.zh], 16, 4, { tree: 'stub', stub: true, fx: f.id, label: '16x2.25' }));
  }
  // pre-walls along the wall behind fixtures that need one; one continuous pre-wall per wall
  const pwGroups = new Map();
  for (const f of fixtures) {
    const F = FIXTURES[f.type]; if (!(F.pw > 0)) continue;
    const k = f.room + '|' + (f.rot || 0); if (!pwGroups.has(k)) pwGroups.set(k, []); pwGroups.get(k).push(f);
  }
  for (const [k, list] of pwGroups) {
    const r = roomOf(list[0].room), rot = list[0].rot || 0, st = fxSt(list[0]);
    const along = rot === 0 || rot === 180, lo = Math.min(...list.map(f => (along ? f.x : f.y) - FIXTURES[f.type].w / 2 - 120)), hi = Math.max(...list.map(f => (along ? f.x : f.y) + FIXTURES[f.type].w / 2 + 120));
    const a0 = Math.max(along ? r.x0 : r.y0, lo), a1 = Math.min(along ? r.x1 : r.y1, hi), dep = 200, h = 1150;
    let bb;
    if (rot === 0) bb = [a0, r.y0, r.y0 + dep]; else if (rot === 180) bb = [a0, r.y1 - dep, r.y1]; else if (rot === 90) bb = [r.x1 - dep, a0, r.x1]; else bb = [r.x0, a0, r.x0 + dep];
    const pwb = along ? [a0, bb[1], st.E, a1, bb[2], st.E + h] : [bb[0], a0, st.E, bb[2], a1, st.E + h];
    out.prewalls.push({ room: r.id, floor: st.f.id, box: pwb, rot });
    void k;
  }

  // ---------- 3. service shaft: stack and water risers; duct risers; plant stubs (fixed verticals) ----------
  const stP = shaftPt(E, 'ww');
  const hasUpperDrain = upperFx.length > 0;
  let stack = null;
  if (fixtures.length) {
    const roofTop = sTop.top + (B.cons.roof.layers || []).reduce((s, l) => s + l[1], 0) - (B.cons.roof.layers || []).filter(l => MATERIALS[l[0]] && MATERIALS[l[0]].l >= 0.06).reduce((s, l) => s + l[1], 0);
    stack = add('ww', [stP.x, stP.y, zUnder - 250], [stP.x, stP.y, roofTop + 500], 110, 0, { tree: 'stack', stack: true, riser: true, label: 'DN 100' });
    out.fits.push({ kind: 'roofvent', at: [stP.x, stP.y, roofTop + 500], d: 110 });
  }
  const riserW = {};
  for (const k of ['pwc', 'pwh', 'pwhc']) {
    if (!upperFx.length || (k !== 'pwc' && !upperFx.some(f => FIXTURES[f.type].h > 0))) continue;
    const p = shaftPt(E, k), topSt = ST.filter(s => upperFx.some(f => fxSt(f) === s)).pop();
    riserW[k] = add(k, [p.x, p.y, zFloor(s0)], [p.x, p.y, zFloor(topSt)], k === 'pwhc' ? 16 : 26, 9, { tree: k + '_riser', riser: true });
  }
  // shaft enclosure on every storey the risers pass
  if (stack || Object.keys(riserW).length) {
    const xs = [stP.x, ...Object.keys(riserW).map(k => shaftPt(E, k).x)], ys = [stP.y, ...Object.keys(riserW).map(k => shaftPt(E, k).y)];
    for (const st of ST) {
      const G = gridOf(st), r = G.roomAt(E.shaft.x, E.shaft.y); if (!r) continue;
      let x0 = Math.min(...xs) - 120, x1 = Math.max(...xs) + 120, y0 = Math.min(...ys) - 120, y1 = Math.max(...ys) + 100;
      if (x0 - r.x0 < 250) x0 = r.x0; if (r.x1 - x1 < 250) x1 = r.x1; if (y0 - r.y0 < 250) y0 = r.y0; if (r.y1 - y1 < 250) y1 = r.y1;
      out.shafts.push({ floor: st.f.id, box: [x0, y0, st.E, x1, y1, st.C], kind: 'shaft' });
    }
  }
  // ventilation unit stubs and duct risers
  const mech = B.vent.system === 'mech';
  const ductLevel = (st, d) => st.C - 40 - d / 2;
  const dwell = ventIsDwell(B), VU = ventUnit(Math.max(B.rooms.reduce((s, r) => s + (r.sup || 0), 0), B.rooms.reduce((s, r) => s + (r.ext || 0), 0))), VP = PRODUCTS[VU.key];
  { // a larger unit is moved so that it stands inside its room
    const u = gridOf(s0).roomAt(E.unit.x, E.unit.y), al = Math.abs(outward(E.unit)[1]), uw = (al ? VP.w : VP.d) / 2 + 40, ud = (al ? VP.d : VP.w) / 2 + 40;
    if (mech && u && !VU.key.startsWith('kwl') && u.x1 - u.x0 > 2 * uw && u.y1 - u.y0 > 2 * ud) E.unit = { ...E.unit, x: Math.max(u.x0 + uw, Math.min(u.x1 - uw, E.unit.x)), y: Math.max(u.y0 + ud, Math.min(u.y1 - ud, E.unit.y)) };
  }
  const unitTop = s0.E + 2050, unitBot = unitTop - VP.h, VN = {}; // VN: networks for the calculation
  const UK = ['aul', 'fol', 'zul', 'abl'];
  const ventRooms = { zul: B.rooms.filter(r => r.sup > 0), abl: B.rooms.filter(r => r.ext > 0) };
  const qTot = { zul: ventRooms.zul.reduce((s, r) => s + r.sup, 0), abl: ventRooms.abl.reduce((s, r) => s + r.ext, 0) };
  const sizeD = q => ventSize(q, dwell, vScale);
  const unitDN = sizeD(Math.max(qTot.zul, qTot.abl, 1));
  const uS = unitSpigots(unitDN, outward(E.unit)); // four spigots on top of the unit
  const ductRiser = {};
  if (mech && (qTot.zul > 0 || qTot.abl > 0)) {
    UK.forEach((k, i) => add(k, [E.unit.x + uS[i][0], E.unit.y + uS[i][1], unitTop], [E.unit.x + uS[i][0], E.unit.y + uS[i][1], ductLevel(s0, unitDN)], unitDN, 0, { tree: 'unit_' + k, stub: true, label: `DN ${unitDN}` }));
    for (const k of ['zul', 'abl']) {
      const up = ST.filter(s => s !== s0 && ventRooms[k].some(r => r.floor === s.f.id));
      if (!up.length) continue;
      const q = ventRooms[k].filter(r => r.floor !== s0.f.id).reduce((s, r) => s + (k === 'zul' ? r.sup : r.ext), 0), dn = sizeD(q), rp = Math.max(130, (sizeD(Math.max(qTot.zul, qTot.abl)) + CLEAR.duct) / 2 + 12), p = { x: E.vshaft.x + (k === 'zul' ? -rp : rp), y: E.vshaft.y };
      ductRiser[k] = { p, dn, q, top: up[up.length - 1] };
      add(k, [p.x, p.y, ductLevel(s0, dn)], [p.x, p.y, ductLevel(up[up.length - 1], dn)], dn, 0, { tree: k + '_riser', riser: true, label: `DN ${dn}`, q });
    }
    if (Object.keys(ductRiser).length) for (const st of ST.slice(0, -1).concat(ST.length > 1 ? [ST[ST.length - 1]] : [])) {
      const xs = Object.values(ductRiser).map(d => d.p.x), w = Math.max(...Object.values(ductRiser).map(d => d.dn));
      if (st !== s0 && !Object.values(ductRiser).some(d => d.top.E >= st.E)) continue;
      out.shafts.push({ floor: st.f.id, box: [Math.min(...xs) - w / 2 - 60, E.vshaft.y - w / 2 - 60, st.E, Math.max(...xs) + w / 2 + 60, E.vshaft.y + w / 2 + 60, st.C], kind: 'vshaft' });
    }
  }
  // house connection: multi-utility entry through the slab, water station on the wall
  const meterRoot = { x: E.meter.x + 250, y: E.meter.y };
  if (fxW.length) {
    const nrm = outward(E.entry), wy = E.meter.y, zSt = s0.E + 1000;
    const UT = siteUtils(B, WL, { x: E.entry.x + nrm[0] * T, y: E.entry.y + nrm[1] * T }); out.site.utils = UT;
    const pw = UT.find(u => u.k === 'pw'), zW = pw ? pw.z : -1200, wStart = pw ? [pw.b[0], pw.b[1]] : [E.entry.x + nrm[0] * (T + 2500), E.entry.y + nrm[1] * (T + 2500)];
    add('pwc', [wStart[0], wStart[1], zW], [wStart[0], wy, zW], 32, 0, { tree: 'conn', conn: true, label: 'PE 32', under: true, site: true });
    if (Math.abs(wStart[0] - E.entry.x) > 1) add('pwc', [wStart[0], wy, zW], [E.entry.x, wy, zW], 32, 0, { tree: 'conn', conn: true, label: 'PE 32', under: true });
    add('pwc', [E.entry.x, wy, zW], [E.entry.x, wy, zSt], 32, 0, { tree: 'conn', conn: true, label: 'PE 32 / 32x3', entryRiser: true });
    add('pwc', [E.entry.x, wy, zSt], [meterRoot.x, wy, zSt], 32, 9, { tree: 'conn', conn: true, label: '32x3' });
    add('pwc', [meterRoot.x, wy, zSt], [meterRoot.x, meterRoot.y, s0.slab + 20], 32, 9, { tree: 'conn', conn: true, label: '32x3', stub: true });
    ['meter', 'filter', 'prv', 'check'].forEach((k, i) => out.fits.push({ kind: 'w_' + k, at: [E.entry.x + (meterRoot.x - E.entry.x) * (0.2 + 0.2 * i), wy, zSt], d: 32, sys: 'pwc' }));
    out.labels.push({ key: 'lbl_conn_in', x: E.entry.x + nrm[0] * (T + 2600), y: E.entry.y + nrm[1] * (T + 2600), floor: s0.f.id, col: SYSCOL.pwc });
    out.equip.push({ kind: 'meter', x: (E.entry.x + meterRoot.x) / 2, y: wy, z: zSt - 150, floor: s0.f.id, w: Math.abs(meterRoot.x - E.entry.x) + 100, d: 160, h: 300, shape: 'box', label: 'WZ · F · DMV', col: SYSCOL.pwc, noClash: true });
    out.fits.push({ kind: 'sleeve', at: [E.entry.x, E.entry.y, zW], d: 32, sys: 'pwc' });
  }

  // routing helper: obstacles at the level z for a line of radius r
  const route = (st, kind, root, targets, rr, z, extraOpt) => {
    const ex = extraOpt && extraOpt.exclude;
    const G = gridOf(st), obst = lines.concat(((extraOpt && extraOpt.extra) || []).map(e => (e.clr == null ? { ...e, clr: CLR } : e))).filter(l => !(ex && ex(l)) && Math.max(l.a[2], l.b[2]) + l.r > z - rr - 300 && Math.min(l.a[2], l.b[2]) - l.r < z + rr + 300);
    const opt = Object.assign({ walls: true, bend: 3, crossPen: 8, margin: rr + 30, clearAround: 0, block: blockMask(G, obst, { r: rr, z, sys: extraOpt && extraOpt.sys, noCross: extraOpt && extraOpt.noCross }) }, extraOpt || {});
    // openings for stairs: no floor build-up on the floor above, no ceiling zone on the floor below
    const nxt = ST[ST.indexOf(st) + 1], vz = (z <= st.E ? VOIDS[st.f.id] || [] : []).concat(nxt && z >= st.E + 1800 ? VOIDS[nxt.f.id] || [] : []);
    for (const v of vz) { const m = rr + 40; for (let j = G.cj(v[1] - m); j <= G.cj(v[3] + m); j++) for (let i = G.ci(v[0] - m); i <= G.ci(v[2] + m); i++) opt.block[j * G.nx + i] |= 1; }
    if (kind === 'path') return routePath(G, root, targets, opt);
    const res = routeTree(G, root, targets, opt), near = obst.filter(o => !o.cable);
    res.nodes = straighten(res.nodes, opt.jog ?? 100, (a, b, a0, b0) => { // a crossing that was there before stays one (it is bridged later); no new conflict may arise
      const P = q => [q.x, q.y, z], p = P(a), q = P(b), p0 = P(a0), q0 = P(b0); return near.every(o => { const need = rr + o.r + (o.sys === opt.sys ? 1 : o.clr ?? CLR), d = segSegClosest(p, q, o.a, o.b).d; return d >= need || (o.sys === opt.sys && d < 1.5) || (rr < 30 && segSegClosest(p0, q0, o.a, o.b).d < need); }); }); untangle(res.nodes); return res;
  };
  const failedAll = [];
  // stair openings in the slab above a storey (its ceiling zone has no room for ducts there)
  const voidsAbove = st => { const nx = ST[ST.indexOf(st) + 1]; return nx ? VOIDS[nx.f.id] || [] : []; };
  const inVoid = (st, p, m) => voidsAbove(st).some(v => p.x > v[0] - m && p.x < v[2] + m && p.y > v[1] - m && p.y < v[3] + m);
  const clearOfVoid = (st, p, m, r) => {
    for (const v of voidsAbove(st)) {
      if (!(p.x > v[0] - m && p.x < v[2] + m && p.y > v[1] - m && p.y < v[3] + m)) continue;
      const cand = [{ x: v[2] + m, y: p.y }, { x: v[0] - m, y: p.y }, { x: p.x, y: v[3] + m }, { x: p.x, y: v[1] - m }].filter(q => !r || (q.x > r.x0 + m && q.x < r.x1 - m && q.y > r.y0 + m && q.y < r.y1 - m));
      cand.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
      if (cand.length) p = { x: Math.round(cand[0].x), y: Math.round(cand[0].y) };
    }
    return p;
  };

  // the way in front of every water connection stays free: the pipe comes in from the front of the fixture
  const corridorsOf = (st, skipKey, len = 260) => fixtures.filter(f => fxSt(f) === st).flatMap(f => {
    const F = FIXTURES[f.type], c = fxConn(f), fr = fxWorld(f, 0, 1), dx = fr.x - f.x, dy = fr.y - f.y, o = [];
    for (const [k2, p2] of [['c', c.c], ['h', c.h]]) if (k2 !== skipKey && F[k2] > 0) o.push({ sys: 'gap', a: [p2.x, p2.y, zFloor(st)], b: [p2.x + dx * len, p2.y + dy * len, zFloor(st)], r: 12, hard: true });
    return o;
  });

  // ---------- 4. drainage (gravity lines are laid first; nothing may cross them) ----------
  const dLoad = f => { const F = FIXTURES[f.type]; return { sum: F.du, max: F.du, maxDN: F.dn }; };
  const sumLoads = list => list.reduce((a, f) => { const l = dLoad(f); return a ? { sum: a.sum + l.sum, max: Math.max(a.max, l.max), maxDN: Math.max(a.maxDN, l.maxDN) } : l; }, null);
  const dnFor = (q, minDN) => { for (const [dn, cap] of DRAIN_DN) if (dn >= minDN && q <= cap) return dn; return 150; };
  const distTo = (nodes) => { const dd = nodes.map(() => 0); nodes.forEach((n, i) => { let d = 0; for (let j = i, c = 0; nodes[j].parent >= 0 && c < 10000; j = nodes[j].parent, c++) d += Math.hypot(nodes[j].x - nodes[nodes[j].parent].x, nodes[j].y - nodes[nodes[j].parent].y); dd[i] = d; }); return dd; };
  const slope = 0.02;
  let drain = null;
  // a point of a line becomes the end of two pieces, so that a branch can sit there
  const splitAt = (sys, p) => { for (const l of lines) { if (l.sys !== sys || l.user) continue; const L = segLen3(l), t = [0, 1, 2].reduce((q, i) => q + (p[i] - l.a[i]) * (l.b[i] - l.a[i]), 0) / L; if (t < 1 || t > L - 1) continue; const c = lerp(l.a, l.b, t / L); if (Math.hypot(c[0] - p[0], c[1] - p[1], c[2] - p[2]) > 3) continue; const n = { ...l, a: c }; l.b = [...c]; lines.push(n); return c; } return null; };
  const stubDrain = (f, zLine, st, down) => { // outlet into the pre-wall, then down to the collector
    const F = FIXTURES[f.type], c = fxConn(f), od = DRAIN_OD[F.dn] || 50, top = st.E + F.zw, tr = 'dstub_' + f.id;
    if (!F.drain) add('ww', [c.outlet.x, c.outlet.y, top], [c.d.x, c.d.y, top], od, 0, { tree: tr, label: `DN ${F.dn}`, fx: f.id });
    let foot = zLine; if (down && typeof PARTS_DATA !== 'undefined') { // line passes below: branch 45° against the flow and bend 45° (no 87° branch in a lying drain)
      const A = PARTS_DATA.find(p => p.typ === 'Abzweig' && p.winkel === 45 && p.da === down.d && p.da2 >= od), B2 = A && PART_BY.get('ht-bogen45-' + A.da2), R2 = A && A.da2 > od ? PARTS_DATA.find(p => p.typ === 'Reduzierung' && p.reihe === 'ht' && p.da === A.da2 && p.da2 === od) : null, h = A && B2 ? Math.ceil((A.z2 + B2.z1) / Math.SQRT2 + 5) : 0;
      if (h && h < down.L - 60 && zLine + h + 150 < top) { const J = splitAt('ww', [c.d.x + down.u[0] * h, c.d.y + down.u[1] * h, zLine - down.s * h]); if (J) { foot = zLine + h; const dA = A.da2; let zv = foot; if (R2) { zv = foot + B2.z1 + PART_BY.get('ht-' + dA).muffe_t + 20; add('ww', [c.d.x, c.d.y, zv], [c.d.x, c.d.y, foot], dA, 0, { tree: tr, stub: true, label: `DN ${dA}`, fx: f.id }); } add('ww', [c.d.x, c.d.y, foot], J, dA, 0, { tree: tr, stub: true, label: `DN ${dA === 110 ? 100 : dA}`, fx: f.id, under: true }); foot = zv; } } }
    add('ww', [c.d.x, c.d.y, top], [c.d.x, c.d.y, foot], od, 0, { tree: tr, stub: true, label: `DN ${F.dn}`, fx: f.id });
    out.fits.push({ kind: 'trap', at: [c.d.x, c.d.y, top], d: od, sys: 'ww' });
  };
  if (fixtures.length) {
    const fx0 = fixtures.filter(f => fxSt(f) === s0), upLoad = upperFx.length ? sumLoads(upperFx) : null;
    const tg = fx0.map(f => { const c = fxConn(f); return { x: c.d.x, y: c.d.y, ref: { f } }; });
    if (upLoad) tg.push({ x: stP.x, y: stP.y, ref: { stack: true } });
    const zR = zUnder - 300, ghost = fx0.map(f => { const c = fxConn(f); return { sys: 'ww', a: [c.d.x, c.d.y, zUnder - 900], b: [c.d.x, c.d.y, s0.E + FIXTURES[f.type].zw], r: (DRAIN_OD[FIXTURES[f.type].dn] || 50) / 2 }; });
    const res = route(s0, 'tree', { x: E.exit.x, y: E.exit.y }, tg, 80, zR, { sys: 'ww', walls: 'free', margin: 0, bend: 8, jog: 120, exclude: l => !(l.sys === 'pwc' && l.conn), extra: ghost, clearAround: 80 + 55 + CLR + 50 });
    const nodes = res.nodes; failedAll.push(...res.failed);
    const dist = distTo(nodes), maxD = Math.max(...dist), zFar = zUnder - 100 - 55;
    const zOf = i => zFar - slope * (maxD - dist[i]);
    const acc = accumulate(nodes, ref => (ref.stack ? upLoad : dLoad(ref.f)));
    const dnE = nodes.map((n, i) => (acc[i] ? dnFor(wasteFlow(acc[i].sum, acc[i].max), Math.max(100, acc[i].maxDN)) : 100));
    const em = emitTree(nodes, zOf, 'drain', i => ({ d: DRAIN_OD[dnE[i]], label: 'DN ' + dnE[i] }));
    const tr = 'ww0';
    for (const s of em.segs) add('ww', s.a, s.b, DRAIN_OD[dnE[s.edge]], 0, { tree: tr, label: 'DN ' + dnE[s.edge], q: acc[s.edge] ? wasteFlow(acc[s.edge].sum, acc[s.edge].max) : 0, under: true });
    out.fits.push(...em.fits.map(f => ({ ...f, sys: 'ww' })));
    // stack foot with two 45° bends (Fallrohrfuß)
    const si = nodes.findIndex(n => n.ref && n.ref.stack);
    if (si >= 0 && stack) {
      const zN = zOf(si), ch = 150, edgeSeg = lines.find(l => l.tree === tr && Math.abs(l.a[0] - nodes[si].x) < 1 && Math.abs(l.a[1] - nodes[si].y) < 1);
      if (edgeSeg && segLen3(edgeSeg) > 2 * ch) {
        const L = segLen3(edgeSeg), p = [edgeSeg.a[0] + (edgeSeg.b[0] - edgeSeg.a[0]) * ch / L, edgeSeg.a[1] + (edgeSeg.b[1] - edgeSeg.a[1]) * ch / L, edgeSeg.a[2] + (edgeSeg.b[2] - edgeSeg.a[2]) * ch / L];
        edgeSeg.a = p; stack.a = [nodes[si].x, nodes[si].y, zN + ch];
        add('ww', stack.a, p, 110, 0, { tree: tr, label: 'DN 100' });
      } else stack.a = [nodes[si].x, nodes[si].y, zN];
      out.fits.push({ kind: 'bend45', at: [nodes[si].x, nodes[si].y, zN], d: 110, n: 2, sys: 'ww' }, { kind: 'clean', at: [nodes[si].x, nodes[si].y, s0.E + 500], d: 110, sys: 'ww' });
    } else if (stack) stack.a = [stP.x, stP.y, zFar];
    nodes.forEach((n, i) => { if (!(n.ref && n.ref.f)) return; const p = nodes[n.parent], L1 = Math.hypot(p.x - n.x, p.y - n.y) || 1, dx = (p.x - n.x) / L1, dy = (p.y - n.y) / L1; let L = L1; for (let k = n.parent; nodes[k].parent >= 0; k = nodes[k].parent) { const q = nodes[nodes[k].parent], l = Math.hypot(q.x - nodes[k].x, q.y - nodes[k].y) || 1; if (((q.x - nodes[k].x) * dx + (q.y - nodes[k].y) * dy) / l < 0.9999) break; L += l; } stubDrain(n.ref.f, zOf(i), s0, nodes.some(q => q.parent === i) ? { u: [dx, dy], L, d: DRAIN_OD[dnE[i]], s: slope } : null); });
    // out through the foundation (sleeve) to the inspection chamber at the property line and the public sewer (site plan)
    const nrm = outward({ x: E.exit.x, y: E.exit.y }), z0 = zOf(0), P0 = [E.exit.x, E.exit.y, z0];
    const qOut = wasteFlow(fixtures.reduce((a, f) => a + FIXTURES[f.type].du, 0), Math.max(...fixtures.map(f => FIXTURES[f.type].du)));
    const wOut = [E.exit.x + nrm[0] * T, E.exit.y + nrm[1] * T, z0 - slope * T];
    add('ww', P0, wOut, 160, 0, { tree: 'exit', conn: true, label: 'DN 150', q: qOut, under: true });
    const SD = siteDrain(B, WL, { x: wOut[0], y: wOut[1] }, wOut[2], nrm, { od: 160, dn: 150, slope, wall: T });
    SD.lines.forEach((l, k) => add('ww', l.a, l.b, 160, 0, { tree: k < 1 ? 'exit' : 'exit2', conn: true, label: l.conn ? 'DN 150' : 'DN 150', q: qOut, under: true, site: true, ak: !!l.conn }));
    out.fits.push(...SD.fits.map(f => ({ ...f, sys: 'ww' })), { kind: 'clean', at: P0, d: 160, sys: 'ww' });
    const sh = SD.shaft;
    out.equip.push({ kind: 'pit', x: sh.x, y: sh.y, z: sh.invOut - 150, floor: s0.f.id, w: 1000, d: 1000, h: sh.lid - (sh.invOut - 150), shape: 'cyl', label: 'SW-KS DN 1000', col: '#8a6a3f', site: true });
    out.site.drain = SD;
    out.labels.push({ key: 'lbl_conn_out', x: SD.conn.x, y: SD.conn.y, floor: s0.f.id, col: SYSCOL.ww });
    out.marks.push({ k: 'exit', x: E.exit.x, y: E.exit.y, floor: s0.f.id });
    // upper floors: DN 50 in the floor build-up, WC DN 100 in the pre-wall
    let maxTopDrain = -Infinity;
    for (const st of ST.slice(1)) {
      const list = fixtures.filter(f => fxSt(f) === st); if (!list.length) continue;
      const small = list.filter(f => f.type !== 'wc'), wcs = list.filter(f => f.type === 'wc');
      if (small.length) {
        const tg2 = small.map(f => { const c = fxConn(f); return { x: c.d.x, y: c.d.y, ref: { f } }; });
        const zr = st.slab + 27;
        const ghost2 = small.map(f => { const c = fxConn(f); return { sys: 'ww', a: [c.d.x, c.d.y, st.slab], b: [c.d.x, c.d.y, st.E + FIXTURES[f.type].zw], r: (DRAIN_OD[FIXTURES[f.type].dn] || 50) / 2 }; });
        const r2 = route(st, 'tree', { x: stP.x, y: stP.y }, tg2, 25, zr + 20, { sys: 'ww', noCross: true, bend: 6, margin: 60, exclude: l => l === stack, extra: ghost2.concat(corridorsOf(st, null, 700)), clearAround: 25 + 25 + CLR + 50 });
        failedAll.push(...r2.failed);
        const nd = r2.nodes, dd = distTo(nd), zOf2 = i => zr + 0.01 * dd[i];
        const ac = accumulate(nd, ref => dLoad(ref.f)), dn2 = nd.map((n, i) => (ac[i] ? dnFor(wasteFlow(ac[i].sum, ac[i].max), Math.max(50, ac[i].maxDN)) : 50));
        const em2 = emitTree(nd, zOf2, 'drain', i => ({ d: DRAIN_OD[dn2[i]], label: 'DN ' + dn2[i] }), corridorsOf(st, null, 700));
        for (const s of em2.segs) { add('ww', s.a, s.b, DRAIN_OD[dn2[s.edge]], 0, { tree: 'ww_' + st.f.id, label: 'DN ' + dn2[s.edge], q: ac[s.edge] ? wasteFlow(ac[s.edge].sum, ac[s.edge].max) : 0, floorLayer: true }); maxTopDrain = Math.max(maxTopDrain, Math.max(s.a[2], s.b[2]) + DRAIN_OD[dn2[s.edge]] / 2 - zTopLayer(st)); }
        out.fits.push(...em2.fits.map(f => ({ ...f, sys: 'ww' })));
        nd.forEach((n, i) => { if (n.ref && n.ref.f) stubDrain(n.ref.f, zOf2(i), st); });
        if (maxTopDrain > 0.5) out.probs.push({ at: [stP.x, stP.y, zr], need: zTopLayer(st) + maxTopDrain, top: zTopLayer(st), sys: 'ww', k: 'drain' });
      }
      for (const f of wcs) { // WC: DN 100 in the pre-wall with 1 % fall to the stack
        const c = fxConn(f), z1 = st.E + FIXTURES.wc.zw, Ls = Math.abs(c.d.x - stP.x) + Math.abs(c.d.y - stP.y);
        add('ww', [c.outlet.x, c.outlet.y, z1], [c.d.x, c.d.y, z1], 110, 0, { tree: 'wc_' + f.id, label: 'DN 100', fx: f.id });
        const pts = Math.abs(c.d.y - stP.y) < 40 || Math.abs(c.d.x - stP.x) < 40 ? [c.d, stP] : [c.d, { x: stP.x, y: c.d.y }, stP];
        let dsum = 0;
        for (let k = 1; k < pts.length; k++) { const L = Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y); add('ww', [pts[k - 1].x, pts[k - 1].y, z1 - 0.01 * dsum], [pts[k].x, pts[k].y, z1 - 0.01 * (dsum + L)], 110, 0, { tree: 'wc_' + f.id, label: 'DN 100', q: 2.0 }); dsum += L; }
        out.fits.push({ kind: 'ybranch', at: [stP.x, stP.y, z1 - 0.01 * Ls], d: 110, sys: 'ww' });
      }
    }
    drain = { sumDU: fixtures.reduce((s, f) => s + FIXTURES[f.type].du, 0), q: qOut, qStack: upLoad ? wasteFlow(upLoad.sum, upLoad.max) : 0, depth: SD.shaft.invIn, shaft: SD.shaft };
    if (drain.qStack > 4.0) issue('iss_stack', [fmtSafe(drain.qStack)]);
  }
  out.drain = drain;

  // ---------- 5. heating return line: parallel to the flow line, laid over it at crossings ----------
  const rlRaw = lines.filter(l => l.sys === 'vl' && l.user).map(l => ({ sys: 'rl', a: [l.a[0] + RLO[0], l.a[1] + RLO[1], l.a[2]], b: [l.b[0] + RLO[0], l.b[1] + RLO[1], l.b[2]], d: l.d, ins: l.ins, r: l.r, tree: 'rl', label: P.segs[l.user] && R && R.segs[l.user] ? R.segs[l.user].size : '' }));
  for (const st of ST) {
    const mine = rlRaw.filter(s => nodeSt(Math.min(s.a[2], s.b[2])) === st && !isVert(s));
    const obst = lines.filter(l => (l.sys === 'vl' || l.sys === 'ww') && !isVert(l));
    const res = bridgeSegs(mine, obst, +1, zTopLayer(st), 2);
    res.segs.forEach(s => add('rl', s.a, s.b, s.d, s.ins, { tree: 'rl', label: s.label, hop: s.hop }));
    out.fits.push(...res.fits); out.probs.push(...res.probs);
  }
  rlRaw.filter(s => isVert(s)).forEach(s => add('rl', s.a, s.b, s.d, s.ins, { tree: 'rl', label: s.label, riser: true }));
  // heat generator: connections from the floor build-up, plant pipes to the buffer and the expansion vessel
  const src = Object.values(P.nodes).find(n => n.kind === 'source');
  if (src) {
    const st = nodeSt(src.z || 0), zl = src.z || 0, gH = E.gen === 'hp' ? 1800 : 900;
    const gb = box('gen', src.x - 250, src.y - 350, st.E, src.x + 350, src.y + 250, st.E + gH);
    if (zl < st.E) {
      add('vl', [src.x, src.y, zl], [src.x, src.y, st.E + 120], 28, 6, { tree: 'vl_src', stub: true, label: '28x1.5' });
      add('rl', [src.x + RLO[0], src.y + RLO[1], zl], [src.x + RLO[0], src.y + RLO[1], st.E + 120], 28, 6, { tree: 'rl_src', stub: true, label: '28x1.5' });
    }
    void gb;
  }

  // ---------- 6. drinking water in the floor build-up ----------
  const water = { pwc: { L: 0, vs: 0 }, pwh: { L: 0, vs: 0 }, circ: null, reserve: Infinity, worst: null, store: Math.max(120, E.persons * 50), n: fxW.length };
  const wTrees = {};
  const loadW = key => f => { const v = FIXTURES[f.type][key]; return v > 0 ? { sum: v, max: v } : null; };
  const sumW = (list, key) => list.reduce((a, f) => { const l = loadW(key)(f); if (!l) return a; return a ? { sum: a.sum + l.sum, max: Math.max(a.max, l.max) } : l; }, null);
  const storeCold = { x: E.store.x - 400, y: E.store.y }, storeHot = { x: E.store.x + 400, y: E.store.y }, storeCirc = { x: E.store.x + 400, y: E.store.y + 100 };
  const waterNet = (key, sys) => {
    const users = fixtures.filter(f => FIXTURES[f.type][key] > 0); if (!users.length) return null;
    const upAll = upperFx.filter(f => FIXTURES[f.type][key] > 0), upLoad = sumW(upAll, key), net = { trees: [], L: 0, vs: 0 };
    const hotAll = sumW(fixtures, 'h');
    for (const st of ST) {
      const list = users.filter(f => fxSt(f) === st);
      const tg = list.map(f => { const c = fxConn(f); const p = key === 'c' ? c.c : c.h; return { x: p.x, y: p.y, ref: { f }, dir: fxDir(f) }; });
      if (st === s0 && upLoad) tg.push({ ...shaftPt(E, sys), ref: { up: true } });
      if (st === s0 && key === 'c' && hotAll) tg.push({ ...storeCold, ref: { store: true } });
      if (!tg.length) continue;
      const root = st === s0 ? (key === 'c' ? meterRoot : storeHot) : shaftPt(E, sys);
      const corridors = corridorsOf(st, key);
      const res = route(st, 'tree', root, tg, 19, zFloor(st), { sys, crossPen: 14, margin: 60, exclude: l => l.sys === sys && (l.stub || l.riser), extra: corridors });
      failedAll.push(...res.failed);
      const nodes = res.nodes, acc = accumulate(nodes, ref => (ref.up ? upLoad : ref.store ? hotAll : loadW(key)(ref.f)));
      const size = nodes.map((n, i) => (acc[i] ? sizeW(peakFlow(acc[i].sum, acc[i].max)) : mlcp[0]));
      const em = emitTree(nodes, () => zFloor(st), 'pipe', i => ({ d: size[i].d_outer, label: size[i].label }));
      const tr = sys + '_' + st.f.id, ins = 6; // GEG Anlage 8 line 7 / DIN 1988-200: reduced insulation in the floor build-up
      const obst = lines.filter(l => !isVert(l) && l.tree !== tr && Math.abs((l.a[2] + l.b[2]) / 2 - zFloor(st)) < 200);
      const br = bridgeSegs(em.segs.map(s => ({ ...s, sys, r: size[s.edge].d_outer / 2 + ins, tree: tr })), obst, +1, zTopLayer(st), 2);
      br.segs.forEach(s => add(sys, s.a, s.b, size[s.edge].d_outer, ins, { tree: tr, label: size[s.edge].label, q: acc[s.edge] ? peakFlow(acc[s.edge].sum, acc[s.edge].max) : 0, hop: s.hop, floorLayer: true }));
      out.fits.push(...em.fits.map(f => ({ ...f, sys })), ...br.fits); out.probs.push(...br.probs);
      // pressure loss per edge (MLCP, k = 0.007 mm), 30 % for fittings
      const w = waterAt(key === 'c' ? 10 : 60), dp = nodes.map((n, i) => {
        if (n.parent < 0 || !acc[i]) return 0;
        const vs = peakFlow(acc[i].sum, acc[i].max), L = Math.hypot(n.x - nodes[n.parent].x, n.y - nodes[n.parent].y) / 1000;
        net.L += L; net.vs = Math.max(net.vs, vs);
        return pipeDp(vs * w.rho / 1000, size[i].d_inner / 1000, L, 0.007e-3, w, 0).dp * 1.3;
      });
      net.trees.push({ st, nodes, dp, size, acc });
      wTrees[sys + '_' + st.f.id] = nodes;
    }
    return net;
  };
  if (fxW.length) {
    const pwc = waterNet('c', 'pwc'), pwh = anyHot ? waterNet('h', 'pwh') : null;
    const pathDp = (net, i, tr) => { let d = 0; for (let j = i; j >= 0 && tr.nodes[j].parent >= 0; j = tr.nodes[j].parent) d += tr.dp[j]; if (tr.st !== s0) { const t0 = net.trees.find(q => q.st === s0); const ui = t0 ? t0.nodes.findIndex(n => n.ref && n.ref.up) : -1; if (ui >= 0) for (let j = ui; j >= 0 && t0.nodes[j].parent >= 0; j = t0.nodes[j].parent) d += t0.dp[j]; } return d; };
    for (const [net, key, extra] of [[pwc, 'c', 0], [pwh, 'h', 0.1]]) {
      if (!net) continue;
      for (const tr of net.trees) tr.nodes.forEach((n, i) => {
        if (!n.ref || !n.ref.f) return;
        const F = FIXTURES[n.ref.f.type], geo = (tr.st.E + (key === 'c' ? F.zc : F.zh) - (s0.E + 1000)) / 1000 * 0.0981;
        const need = pathDp(net, i, tr) / 1e5 + geo + F.p + 0.2 + extra, rsv = 4.0 - need;
        if (rsv < water.reserve) { water.reserve = rsv; water.worst = n.ref.f; }
      });
    }
    water.pwc = pwc ? { L: pwc.L, vs: pwc.vs } : water.pwc; water.pwh = pwh ? { L: pwh.L, vs: pwh.vs } : water.pwh;
    // circulation: from the cylinder to the farthest hot draw-off point and back
    if (pwh) {
      const hotF = fixtures.filter(f => FIXTURES[f.type].h > 0);
      const far = hotF.slice().sort((a, b) => (fxSt(b).E - fxSt(a).E) || ((Math.abs(fxConn(b).h.x - storeHot.x) + Math.abs(fxConn(b).h.y - storeHot.y)) - (Math.abs(fxConn(a).h.x - storeHot.x) + Math.abs(fxConn(a).h.y - storeHot.y))))[0];
      const stF = fxSt(far), hc = fxConn(far).h, legs = [];
      // the circulation joins the hot water line at the last tee/bend before the farthest draw-off point
      const tn = wTrees['pwh_' + stF.f.id] || [], li = tn.findIndex(n => n.ref && n.ref.f === far);
      let pj = li >= 0 ? tn[li].parent : -1;
      while (pj > 0 && Math.hypot(tn[pj].x - hc.x, tn[pj].y - hc.y) < 350 && tn[pj].parent > 0) pj = tn[pj].parent;
      // join in the middle of the hot water pipe there (a tee), not at one of its fittings
      const pp = pj > 0 ? tn[pj].parent : -1, endP = pp >= 0 ? { x: Math.round((tn[pj].x + tn[pp].x) / 2), y: Math.round((tn[pj].y + tn[pp].y) / 2) } : { x: hc.x, y: hc.y };
      if (stF === s0) legs.push([s0, storeCirc, endP]); else { legs.push([s0, storeCirc, shaftPt(E, 'pwhc')]); legs.push([stF, shaftPt(E, 'pwhc'), endP]); }
      let Lc = 0;
      for (const [st, A, Bp] of legs) {
        const res = route(st, 'path', A, Bp, 14, zFloor(st), { sys: 'pwhc', crossPen: 10, margin: 60, exclude: l => (l.sys === 'pwhc' && l.riser) });
        if (res.failed) failedAll.push({ circ: true });
        const tr = 'pwhc_' + st.f.id, segs = [];
        for (let k = 1; k < res.pts.length; k++) segs.push({ a: [res.pts[k - 1].x, res.pts[k - 1].y, zFloor(st)], b: [res.pts[k].x, res.pts[k].y, zFloor(st)], sys: 'pwhc', r: 14, tree: tr });
        const onJoin = l => st === stF && l.sys === 'pwh' && segSegClosest([endP.x, endP.y, zFloor(st)], [endP.x, endP.y, zFloor(st)], l.a, l.b).d < 2;
        const obst = lines.filter(l => !isVert(l) && l.tree !== tr && !onJoin(l) && Math.abs((l.a[2] + l.b[2]) / 2 - zFloor(st)) < 200);
        const br = bridgeSegs(segs, obst, +1, zTopLayer(st), 2);
        br.segs.forEach((s, i) => { add('pwhc', s.a, s.b, 16, 6, { tree: tr, label: '16x2.25', hop: s.hop, floorLayer: true, joinAny: i >= br.segs.length - 2 && st === stF }); Lc += segLen3(s) / 1000; });
        out.fits.push(...br.fits); out.probs.push(...br.probs);
        for (let k = 1; k < res.pts.length - 1; k++) out.fits.push({ kind: 'elbow', at: [res.pts[k].x, res.pts[k].y, zFloor(st)], d: 16, sys: 'pwhc' });
      }
      out.fits.push({ kind: 'tee', at: [endP.x, endP.y, zFloor(stF)], d: 16, sys: 'pwhc' });
      const qLoss = (pwh.L + Lc) * 7;
      water.circ = { L: Lc, qLoss, flow: qLoss / (1.163 * 5) };
    }
    if (Number.isFinite(water.reserve) && water.reserve < 0) issue('iss_wpress', [fmtSafe(water.reserve)]);
    if (anyHot) { // cylinder connections
      add('pwc', [storeCold.x, storeCold.y, zFloor(s0)], [storeCold.x, storeCold.y, s0.E + 250], 26, 9, { tree: 'store_c', stub: true, label: '26x3' });
      add('pwc', [storeCold.x, storeCold.y, s0.E + 250], [E.store.x - 300, storeCold.y, s0.E + 250], 26, 9, { tree: 'store_c', label: '26x3' });
      add('pwh', [storeHot.x, storeHot.y, zFloor(s0)], [storeHot.x, storeHot.y, s0.E + 1350], 26, 20, { tree: 'store_h', stub: true, label: '26x3' });
      add('pwh', [storeHot.x, storeHot.y, s0.E + 1350], [E.store.x + 300, storeHot.y, s0.E + 1350], 26, 20, { tree: 'store_h', label: '26x3' });
      add('pwhc', [storeCirc.x, storeCirc.y, zFloor(s0)], [storeCirc.x, storeCirc.y, s0.E + 800], 16, 20, { tree: 'store_hc', stub: true, label: '16x2.25' });
      add('pwhc', [storeCirc.x, storeCirc.y, s0.E + 800], [E.store.x + 300, storeCirc.y, s0.E + 800], 16, 20, { tree: 'store_hc', label: '16x2.25' });
    }
    out.marks.push({ k: 'shaft', x: E.shaft.x, y: E.shaft.y, all: true });
  }
  water.ok = water.reserve >= 0;
  water.sumC = fixtures.reduce((a, f) => a + FIXTURES[f.type].c, 0); water.sumH = fixtures.reduce((a, f) => a + FIXTURES[f.type].h, 0);
  water.vsHouse = peakFlow(water.sumC + water.sumH, Math.max(0, ...fixtures.map(f => FIXTURES[f.type].c + FIXTURES[f.type].h)));
  out.water = water;

  // ---------- 7. ventilation in the ceiling zone of the service rooms ----------
  let vent = null; const ductBot = out.ductBot = {}; // underside of large ducts per storey
  if (mech && (qTot.zul > 0 || qTot.abl > 0)) {
    const res = {};
    const zD = {}; // centre line per storey and system: the largest duct hangs 40 mm below the slab
    for (const st of ST) for (const k of ['zul', 'abl']) {
      const q = ventRooms[k].filter(r => r.floor === st.f.id).reduce((s, r) => s + (k === 'zul' ? r.sup : r.ext), 0) + (st === s0 && ductRiser[k] ? ductRiser[k].q : 0);
      zD[st.f.id + k] = { dn: st === s0 ? unitDN : sizeD(q || 1), z: st.C - 40 - (st === s0 ? unitDN : sizeD(q || 1)) / 2 };
    }
    // ducts from DN 315 on: supply and extract air in two layers, extract air below
    for (const st of ST) { const Z = zD[st.f.id + 'zul'], A = zD[st.f.id + 'abl']; if (Math.max(Z.dn, A.dn) > 250) { A.z = Z.z - Z.dn / 2 - CLEAR.duct - A.dn / 2; ductBot[st.f.id] = A.z - A.dn / 2; } }
    // the unit stubs and risers end at these levels
    lines.forEach(l => { const k = l.tree && l.tree.startsWith('unit_') ? l.tree.slice(5) : null; if (k === 'zul' || k === 'abl') l.b[2] = zD[s0.f.id + k].z; if (k === 'aul' || k === 'fol') l.b[2] = zD[s0.f.id + 'zul'].z; });
    for (const k of ['zul', 'abl']) if (ductRiser[k]) { const l = lines.find(q => q.tree === k + '_riser'); l.a[2] = zD[s0.f.id + k].z; l.b[2] = zD[ductRiser[k].top.f.id + k].z; }
    // supply and extract air leave the unit on a short straight run away from the wall, side by side: the routes of the trees start
    // behind this run and cannot cross each other's stub (independent of the order in which the trees are laid)
    const nU = outward(E.unit), L0 = Math.round(unitDN / 2 + 285 + 120), starter = {};
    for (const [i, k] of [[2, 'zul'], [3, 'abl']]) {
      if (!ductRiser[k] && !ventRooms[k].length) continue;
      const x = E.unit.x + uS[i][0], y = E.unit.y + uS[i][1], z = zD[s0.f.id + k].z, e = [x - nU[0] * L0, y - nU[1] * L0, z];
      add(k, [x, y, z], e, unitDN, 0, { tree: 'unit_' + k + '_run', label: `DN ${unitDN}`, ceiling: true, q: Math.max(qTot.zul, qTot.abl) });
      starter[k] = { x: Math.round(e[0]), y: Math.round(e[1]) };
    }
    // outdoor and exhaust air straight through the nearest exterior wall
    const uRoom = gridOf(s0).roomAt(E.unit.x, E.unit.y), nrmU = outward(E.unit);
    for (const [i, k] of [[0, 'aul'], [1, 'fol']]) {
      const x = E.unit.x + uS[i][0], yU = E.unit.y + uS[i][1], z = zD[s0.f.id + 'zul'].z, wallIn = nrmU[1] > 0 ? (uRoom ? uRoom.y1 : E.unit.y + 400) : nrmU[1] < 0 ? (uRoom ? uRoom.y0 : E.unit.y - 400) : null;
      const end = nrmU[1] !== 0 ? [x, wallIn + nrmU[1] * (T + 60), z] : [(nrmU[0] > 0 ? (uRoom ? uRoom.x1 : E.unit.x) : (uRoom ? uRoom.x0 : E.unit.x)) + nrmU[0] * (T + 60), yU, z];
      add(k, [x, yU, z], end, unitDN, 0, { tree: 'out_' + k, label: `DN ${unitDN}`, q: Math.max(qTot.zul, qTot.abl), out: true });
      out.fits.push({ kind: 'bend90', at: [x, yU, z], d: unitDN, sys: k }, { kind: 'grille', at: end, d: unitDN, sys: k });
      out.equip.push({ kind: 'grille', x: end[0], y: end[1], z: z - 250, floor: s0.f.id, w: nrmU[1] !== 0 ? 400 : 60, d: nrmU[1] !== 0 ? 60 : 400, h: 400, shape: 'box', label: k.toUpperCase(), col: SYSCOL[k], noClash: true });
    }
    for (const k of ['zul', 'abl']) {
      let total = 0, nT = 0;
      const xU = E.unit.x + uS[UK.indexOf(k)][0], yU0 = E.unit.y + uS[UK.indexOf(k)][1], NN = [{ parent: -1, x: xU, y: yU0, z: unitTop, d: unitDN }, { parent: 0, x: xU, y: yU0, z: zD[s0.f.id + k].z, d: unitDN }], riserAt = {};
      let rootS0 = 1; if (starter[k]) { rootS0 = 2; NN.push({ parent: 1, x: starter[k].x, y: starter[k].y, z: zD[s0.f.id + k].z, d: unitDN }); }
      for (const st of ST) {
        const rooms = ventRooms[k].filter(r => r.floor === st.f.id), G = gridOf(st);
        const svc = new Set(G.rooms.map((r, i) => (isServiceRoom(B, r) ? i : -1)).filter(i => i >= 0));
        const { dn: dnMax, z } = zD[st.f.id + k], rr = dnMax / 2;
        const tg = [], valves = [];
        for (const r of rooms) {
          const q = k === 'zul' ? r.sup : r.ext;
          if (isServiceRoom(B, r)) { // ceiling valve in the suspended ceiling (not over the stair opening)
            const p = clearOfVoid(st, { x: Math.round((r.x0 + r.x1) / 2 + (k === 'abl' ? 250 : -250)), y: Math.round((r.y0 + r.y1) / 2 + Math.min(900, (r.y1 - r.y0) * 0.2)) }, rr + 200, r);
            const nO = ventCount(q, true, dwell), ax = r.x1 - r.x0 >= r.y1 - r.y0;
            for (let c = 0; c < nO; c++) { // several outlets: evenly along the longer side
              const pc = nO === 1 ? p : clearOfVoid(st, ax ? { x: Math.round(r.x0 + (r.x1 - r.x0) * (c + 0.5) / nO), y: p.y } : { x: p.x, y: Math.round(r.y0 + (r.y1 - r.y0) * (c + 0.5) / nO) }, rr + 200, r), v = { r, p: pc, q: q / nO, ceiling: true };
              valves.push(v); tg.push({ ...pc, ref: { room: r, q: q / nO, v } });
            }
          } else { // wall valve above the door, fed from the neighbouring service room
            const svcR = G.rooms.filter(q2 => isServiceRoom(B, q2));
            let best = null;
            for (const s of svcR) for (const [side, sideS] of [['S', 'N'], ['N', 'S'], ['W', 'E'], ['E', 'W']]) {
              const gap = side === 'S' ? r.y0 - s.y1 : side === 'N' ? s.y0 - r.y1 : side === 'W' ? r.x0 - s.x1 : s.x0 - r.x1;
              if (gap < 0 || gap > 450) continue;
              const ax = side === 'S' || side === 'N', lo = Math.max(ax ? r.x0 : r.y0, ax ? s.x0 : s.y0) + rr + 150, hi = Math.min(ax ? r.x1 : r.y1, ax ? s.x1 : s.y1) - rr - 150;
              if (hi < lo) continue;
              const door = (B.doors || []).find(d => d.room === r.id && d.side === side) || (B.doors || []).find(d => d.room === s.id && d.side === sideS);
              let c = (lo + hi) / 2;
              const offS = cc => { const q = side === 'S' ? { x: cc, y: s.y1 - rr - 120 } : side === 'N' ? { x: cc, y: s.y0 + rr + 120 } : side === 'W' ? { x: s.x1 - rr - 120, y: cc } : { x: s.x0 + rr + 120, y: cc }; return inVoid(st, q, rr + 60); };
              if (door) {
                const dc = (ax ? (door.room === r.id ? r.x0 : s.x0) : (door.room === r.id ? r.y0 : s.y0)) + door.pos, cA = dc + door.w / 2 + rr + 250, cB = dc - door.w / 2 - rr - 250;
                c = cA <= hi && !offS(cA) ? cA : cB >= lo && !offS(cB) ? cB : cA <= hi ? cA : cB;
              }
              c = Math.max(lo, Math.min(hi, c));
              if (offS(c)) continue;
              const score = (door ? 0 : 1000) + Math.abs(c - (lo + hi) / 2) * 0.01;
              if (!best || score < best.score) best = { s, side, gap, c, score, ax, lo, hi };
            }
            if (!best) { issue('iss_novalve', [r.name || r.id]); continue; }
            const off = rr + 120, s = best.s;
            const nO = ventCount(q, false, dwell), c0 = best.c;
            for (let c = 0; c < nO; c++) {
            if (nO > 1) best.c = best.lo + (best.hi - best.lo) * (c + 0.5) / nO; else best.c = c0;
            const inS = best.side === 'S' ? { x: best.c, y: s.y1 - off } : best.side === 'N' ? { x: best.c, y: s.y0 + off } : best.side === 'W' ? { x: s.x1 - off, y: best.c } : { x: s.x0 + off, y: best.c };
            const face = best.side === 'S' ? { x: best.c, y: r.y0 + 30 } : best.side === 'N' ? { x: best.c, y: r.y1 - 30 } : best.side === 'W' ? { x: r.x0 + 30, y: best.c } : { x: r.x1 - 30, y: best.c };
            const v = { r, p: inS, face, q: q / nO, side: best.side }; valves.push(v); tg.push({ ...inS, ref: { room: r, q: q / nO, v } });
            }
          }
        }
        if (st === s0 && ductRiser[k]) tg.push({ ...ductRiser[k].p, ref: { up: true, q: ductRiser[k].q } });
        if (!tg.length) continue;
        const root = st === s0 ? (starter[k] || { x: E.unit.x + uS[UK.indexOf(k)][0], y: E.unit.y + uS[UK.indexOf(k)][1] }) : ductRiser[k] && ductRiser[k].p;
        if (!root) continue;
        const rt = route(st, 'tree', root, tg, rr, z, { sys: k, jog: 60, regions: svc, margin: rr + 70, bend: 6, crossPen: 12, exclude: l => (l.sys === k && (l.stub || l.riser)) || (l.tree && l.tree.startsWith('unit_' + k)) });
        failedAll.push(...rt.failed.map(f => ({ ...f, vent: k })));
        const nodes = rt.nodes, acc = accumulate(nodes, ref => ({ q: ref.q || 0 }));
        const dn = nodes.map((n, i) => (acc[i] ? Math.min(dnMax, sizeD(acc[i].q)) : DUCT_DN[0]));
        const em = emitTree(nodes, () => z, 'duct', i => ({ d: dn[i], label: 'DN ' + dn[i] }));
        const tr = k + '_' + st.f.id;
        let segs = em.segs.map(s => ({ ...s, sys: k, r: dn[s.edge] / 2, tree: tr }));
        if (k === 'abl') { // extract ducts pass under the supply ducts at crossings
          const br = bridgeSegs(segs, lines.filter(l => l.sys === 'zul' && !isVert(l)), -1, null, clearFor('abl', 'zul'));
          segs = br.segs; out.fits.push(...br.fits.map(f => ({ ...f, sys: k })));
        }
        segs.forEach(s => add(k, s.a, s.b, dn[s.edge], 0, { tree: tr, label: 'DN ' + dn[s.edge], q: acc[s.edge] ? acc[s.edge].q : 0, hop: s.hop, bend: s.bend, ceiling: true }));
        out.fits.push(...em.fits.map(f => ({ ...f, sys: k })));
        // the same tree for the calculation (vent.js)
        const base = NN.length, n45 = {}; segs.forEach(s => { if (Math.abs(s.a[2] - s.b[2]) > 1) n45[s.edge] = (n45[s.edge] || 0) + 2; });
        nodes.forEach((n, i) => NN.push({ parent: n.parent < 0 ? (st === s0 ? rootS0 : riserAt[st.f.id]) : base + n.parent, x: n.x, y: n.y, z, d: n.parent < 0 ? dnMax : dn[i], n45: n45[i] || 0 }));
        if (st === s0 && ductRiser[k]) { // riser, storey by storey
          let par = base + nodes.findIndex(n => n.ref && n.ref.up); const R0 = ductRiser[k];
          for (const su of ST) if (su !== s0 && su.E <= R0.top.E && ventRooms[k].some(r => r.floor === su.f.id)) { NN.push({ parent: par, x: R0.p.x, y: R0.p.y, z: zD[su.f.id + k].z, d: R0.dn }); par = riserAt[su.f.id] = NN.length - 1; }
        }
        if (st !== s0 && B.vent.bsk) { const f = NN.find((n, i) => i > base && n.parent === base); if (f) f.comp = [{ k: 'bsk', dp: 5 }]; }
        nodes.forEach((n, i) => {
          if (!n.ref || n.ref.up) return;
          total += n.ref.q; nT++;
          const v = n.ref.v, T = ventTerm(n.ref.q, !!(v && v.ceiling), dwell), dT = T.type === 'grille' ? Math.min(dnMax, Math.max(125, sizeD(n.ref.q))) : Math.min(dnMax, T.dn);
          const tm = { q: n.ref.q, room: n.ref.room.id, floor: st.f.id, ...T };
          if (v && v.ceiling) {
            const zp = ductBot[st.f.id] != null ? ductBot[st.f.id] - 90 : st.C - 40 - dnMax - 90;
            NN.push({ parent: base + i, x: n.x, y: n.y, z: zp, d: dT, term: tm });
            add(k, [n.x, n.y, z], [n.x, n.y, zp], dT, 0, { tree: tr + '_v' + i, stub: true, label: 'DN ' + dT, q: n.ref.q });
            out.equip.push({ kind: k, x: n.x, y: n.y, z: zp - 20, floor: st.f.id, w: T.type === 'valve' ? 250 : T.w, d: T.type === 'valve' ? 250 : T.w, h: 20, shape: T.type === 'valve' ? 'cyl' : 'box', label: `${Math.round(n.ref.q)} m³/h`, col: SYSCOL[k], room: v.r.id, noClash: true });
          } else if (v) {
            NN.push({ parent: base + i, x: v.face.x, y: v.face.y, z, d: dT, term: tm });
            add(k, [n.x, n.y, z], [v.face.x, v.face.y, z], dT, 0, { tree: tr + '_v' + i, label: 'DN ' + dT, wallStub: true, q: n.ref.q });
            const horiz = v.side === 'S' || v.side === 'N';
            out.equip.push({ kind: k, x: v.face.x, y: v.face.y, z: z - 110, floor: st.f.id, w: horiz ? Math.max(260, T.w) : 25, d: horiz ? 25 : Math.max(260, T.w), h: Math.max(220, T.h), shape: 'box', label: `${Math.round(n.ref.q)} m³/h`, col: SYSCOL[k], room: v.r.id, wall: true, noClash: true });
          }
        });
      }
      VN[k] = { nodes: NN }; res[k] = { q: total, n: nT };
    }
    const qN = Math.max(res.zul ? res.zul.q : 0, res.abl ? res.abl.q : 0);
    out.equip.push({ kind: 'unit', x: E.unit.x, y: E.unit.y, z: unitBot, floor: s0.f.id, w: Math.abs(nU[1]) ? VP.w : VP.d, d: Math.abs(nU[1]) ? VP.d : VP.w, h: unitTop - unitBot, shape: 'box', label: dwell ? 'KWL' : 'RLT', col: '#cfd8e3', product: VU.key, spig: uS });
    // outdoor and exhaust air: unit, bend, weather louvre in the wall
    for (const k of ['aul', 'fol']) { const l = lines.find(q => q.tree === 'out_' + k); if (l) { const v = ventV(qN, unitDN); VN[k] = { nodes: [{ parent: -1, x: l.a[0], y: l.a[1], z: unitTop, d: unitDN }, { parent: 0, x: l.a[0], y: l.a[1], z: l.a[2], d: unitDN }, { parent: 1, x: l.b[0], y: l.b[1], z: l.b[2], d: unitDN, term: { q: qN, dp: 3 * AIR.rho / 2 * v * v, lw: 0, type: 'louvre', size: 'DN ' + unitDN } }] }; } }
    const VD = ventDesign(B), VC = ventAnalyse(B, VN, VD, VU);
    if (!VC.okPressure && vScale > 0.6 && unitDN < 800) return buildSystems(P, B, G0, WL, R, vScale * 0.8); // larger ducts, once more
    if (VU.over) issue('iss_vunit', [Math.round(qN), VU.qMax]);
    if (!VC.okPressure) issue('iss_vpress', [Math.round(VC.dpExt), VU.dpMax]);
    for (const id in VC.rooms) if (VC.rooms[id].L > VC.rooms[id].lim + 0.5) issue('iss_vnoise', [roomOf(id).name || id, Math.round(VC.rooms[id].L), VC.rooms[id].lim]);
    if (!VD.incomplete && qN < 0.95 * VD.q) issue('iss_vlow', [Math.round(qN), VD.q]);
    if (res.zul && res.abl && Math.abs(res.zul.q - res.abl.q) > 0.1 * qN) issue('iss_vbal', [Math.round(res.zul.q), Math.round(res.abl.q)]);
    for (const st of ST) { const dm = Math.max(...['zul', 'abl'].map(k => zD[st.f.id + k].dn)), hc = (ductBot[st.f.id] ?? st.C - 40 - dm) - 60 - st.E; if (hc < 2200) issue('iss_vheight', [st.f.name || st.f.id, dm, Math.round(hc)]); }
    { const u = gridOf(s0).roomAt(E.unit.x, E.unit.y), uw = Math.abs(nU[1]) ? VP.w : VP.d, ud = Math.abs(nU[1]) ? VP.d : VP.w; if (u && (E.unit.x - uw / 2 < u.x0 || E.unit.x + uw / 2 > u.x1 || E.unit.y - ud / 2 < u.y0 || E.unit.y + ud / 2 > u.y1)) issue('iss_vfit', [VP.name]); }
    vent = { q: qN, dpExt: VC.dpExt, hr: B.vent.hr, zul: res.zul || null, abl: res.abl || null, dn: unitDN, nZ: res.zul ? res.zul.n : 0, nA: res.abl ? res.abl.n : 0, calc: VC, design: VD, vScale };
    if (Object.keys(ductRiser).length) out.marks.push({ k: 'vshaft', x: E.vshaft.x, y: E.vshaft.y, all: true });
  }
  out.vent = vent;

  // ---------- 7b. rainwater of the roof: downpipes, ground pipes, chamber, connection (site plan) ----------
  {
    const RW = siteRain(B, WL, E.exit ? (Math.abs(outward(E.exit)[1]) > 0 ? E.exit.x : E.exit.y) : null);
    out.site.rain = RW;
    if (RW.downpipes) {
      for (const dp of RW.downpipes) {
        const zG = (B.site && Number.isFinite(B.site.ground) ? B.site.ground : -250);
        add('rw', [dp.x, dp.y, dp.top], [dp.x, dp.y, zG + 300], 100, 0, { tree: 'rw_dp', label: 'DN 100', dp: true, site: true });
        add('rw', [dp.x, dp.y, zG + 300], [dp.x, dp.y, RW.lines.find(l => l.branch && Math.abs(l.a[0] - dp.x) < 1 && Math.abs(l.a[1] - dp.y) < 1).a[2]], 110, 0, { tree: 'rw_dp', label: 'DN 100', under: true, site: true });
      }
      RW.lines.forEach(l => add('rw', l.a, l.b, RW.od, 0, { tree: 'rw', label: 'DN ' + RW.dn, under: true, site: true, ak: !!l.conn, q: RW.Q }));
      out.fits.push(...RW.fits.map(f => ({ ...f, sys: 'rw' })));
      const sh = RW.shaft;
      out.equip.push({ kind: 'pit', x: sh.x, y: sh.y, z: sh.invOut - 150, floor: s0.f.id, w: 1000, d: 1000, h: sh.lid - (sh.invOut - 150), shape: 'cyl', label: 'RW-KS DN 1000', col: SYSCOL.rw, site: true, rw: true });
    }
  }

  // ---------- 8. heating plant ----------
  if (R && R.ok && src) {
    let vPipes = 0;
    for (const s of Object.values(R.segs)) vPipes += 2 * Math.PI * (s.d_inner / 1000) ** 2 / 4 * s.L * 1000;
    const qKW = R.qTotal / 1000, vRad = 10 * qKW, vGen = E.gen === 'hp' ? 5 : 3, vBuf = E.gen === 'hp' ? 50 : 0;
    const Va = vPipes + vRad + vGen + vBuf, n = waterAt(10).rho / waterAt(Math.min(95, P.supply_temp_c + 5)).rho - 1;
    const zTopN = Math.max(...Object.values(P.nodes).map(q => q.z || 0)) + 700, H = Math.max(0, (zTopN - (src.z || 0)) / 1000);
    const p0 = Math.max(1.0, H / 10 + 0.3), pe = 2.5, Ve = n * Va, Vv = Math.max(0.005 * Va, 3), Vn = (Ve + Vv) * (pe + 1) / (pe - p0);
    const mag = Vn <= PRODUCTS.mag.V ? PRODUCTS.mag.V : [35, 50, 80, 100, 140, 200].find(v => v >= Vn) || 300;
    out.heat = { Va, n, p0, Vn, mag, sv: 3.0, pumpQ: R.volLH / 1000, pumpH: R.headM, gen: E.gen, buffer: vBuf, qKW, store: water.store };
  }
  if (src) {
    const st = nodeSt(src.z || 0);
    out.equip.push({ kind: 'gen', x: src.x + 50, y: src.y - 50, z: st.E, floor: st.f.id, w: 600, d: 600, h: E.gen === 'hp' ? 1800 : 900, shape: 'box', label: E.gen === 'hp' ? 'WP-IM' : 'BW', col: '#d9534f', noClash: true });
    if (E.gen === 'hp') {
      const o = PRODUCTS.hpOut;
      out.equip.push({ kind: 'outdoor', x: E.outdoor.x, y: E.outdoor.y, z: B.site && Number.isFinite(B.site.ground) ? B.site.ground + 300 : 150, floor: s0.f.id, w: o.w, d: o.d, h: o.h, shape: 'box', label: 'WP-AE', col: '#9aa5b1', product: 'hpOut' });
      out.equip.push({ kind: 'buffer', x: E.buffer.x, y: E.buffer.y, z: st.E + 60, floor: st.f.id, w: 500, d: 500, h: 950, shape: 'cyl', label: `PS ${out.heat ? out.heat.buffer : 50} l`, col: '#e07a5f' });
    }
    const mg = out.heat && out.heat.mag === PRODUCTS.mag.V ? PRODUCTS.mag : null;
    out.equip.push({ kind: 'mag', x: E.mag.x, y: E.mag.y, z: st.E + 500, floor: st.f.id, w: mg ? mg.w : 400, d: mg ? mg.w : 400, h: mg ? mg.h : 560, shape: 'cyl', label: `MAG ${out.heat ? out.heat.mag : ''} l`, col: '#d64545', product: mg ? 'mag' : null });
    // expansion vessel on the wall, connected at 350 mm into the generator return (with cap valve)
    const rlRoot = { x: src.x + RLO[0], y: src.y + RLO[1] }, zM = st.E + 350;
    add('rl', [E.mag.x, E.mag.y, st.E + 500], [E.mag.x, E.mag.y, zM], 22, 0, { tree: 'mag', stub: true, label: '22x1' });
    add('rl', [E.mag.x, E.mag.y, zM], [rlRoot.x, E.mag.y, zM], 22, 0, { tree: 'mag', label: '22x1' });
    add('rl', [rlRoot.x, E.mag.y, zM], [rlRoot.x, rlRoot.y, zM], 22, 0, { tree: 'mag', label: '22x1' });
    add('rl', [rlRoot.x, rlRoot.y, zM], [rlRoot.x, rlRoot.y, st.E + 120], 22, 0, { tree: 'mag', label: '22x1' });
    out.fits.push({ kind: 'capvalve', at: [E.mag.x, E.mag.y, zM + 40], d: 22, sys: 'rl' }, { kind: 'elbow', at: [rlRoot.x, E.mag.y, zM], d: 22, sys: 'rl' });
    out.sups.push({ kind: 'bracket', at: [E.mag.x, E.mag.y, st.E + 500], n: 1 });
  }
  if (fixtures.length && anyHot) { const dh = water.store <= PRODUCTS.dhw.V ? PRODUCTS.dhw : null; out.equip.push({ kind: 'store', x: E.store.x, y: E.store.y, z: s0.E + 60, floor: s0.f.id, w: dh ? dh.w : 650, d: dh ? dh.d : 650, h: dh ? dh.h : 1800, shape: 'cyl', label: `TWW ${water.store} l`, col: '#f2a65a', product: dh ? 'dhw' : null }); }

  // ---------- 9. electrical installation ----------
  out._lines = lines;
  out.el = buildElectrical(B, ST, E, fixtures, WL, out);
  delete out._lines;
  for (const c of out.el.cables) for (let k = 1; k < c.pts.length; k++) add('el', c.pts[k - 1], c.pts[k], c.d || 9, 0, { tree: 'el_' + c.id, cable: true, label: c.type });
  if (out.el.earth) for (let k = 1; k < out.el.earth.length; k++) add('pe', out.el.earth[k - 1], out.el.earth[k], 10, 0, { tree: 'pe', label: '30x3,5' });
  if (out.el.lug) for (let k = 1; k < out.el.lug.length; k++) add('pe', out.el.lug[k - 1], out.el.lug[k], 10, 0, { tree: 'pe', label: 'Anschlussfahne' });

  if (out.el.board) { const b = out.el.board.box; out.equip.push({ kind: 'board', x: (b[0] + b[3]) / 2, y: (b[1] + b[4]) / 2, z: b[2], floor: s0.f.id, w: b[3] - b[0], d: b[4] - b[1], h: b[5] - b[2], shape: 'box', label: 'UV', col: '#7a8691', noClash: true }); }
  if (fxW.length) out.equip.push({ kind: 'entry', x: E.entry.x, y: E.entry.y - 110, z: s0.E, floor: s0.f.id, w: 420, d: 200, h: 300, shape: 'box', label: 'MSH', col: '#6c7a89', noClash: true });

  // ---------- 10. equipment boxes for the clash check ----------
  for (const e of out.equip) {
    if (e.noClash || e.kind === 'pit' || e.kind === 'outdoor') continue;
    const dd = e.d || e.w;
    box(e.kind, e.x - e.w / 2, e.y - dd / 2, e.z, e.x + e.w / 2, e.y + dd / 2, e.z + e.h);
  }
  if (out.el.board) { const b = out.el.board; box('board', ...b.box); }
  for (const f of fixtures) { // fixture bodies (connections end inside the pre-wall, not in the body)
    const F = FIXTURES[f.type], st = fxSt(f), turned = f.rot === 90 || f.rot === 270, hw = (turned ? F.d : F.w) / 2 - 15, hd = (turned ? F.w : F.d) / 2 - 15;
    if (f.type === 'wc') continue; // the WC outlet runs into the bowl
    box('fx', f.x - hw, f.y - hd, st.E + (F.drain ? 5 : 100), f.x + hw, f.y + hd, st.E + Math.max(F.ht, 200), { fx: f.id });
  }

  // ---------- 10b. objects in each other's way: fixtures, plant, radiators, stairs, door swings, operating areas ----------
  out.overlaps = overlapCheck(B, ST, out, fixtures);
  for (const o of out.overlaps) issue('iss_overlap', [o.a.label, o.b.label], o.at);

  // ---------- 11. supports (what the lines are fixed to) ----------
  for (const l of lines) {
    if (l.user || l.cable || l.sys === 'pe') continue;
    const L = segLen3(l), st = nodeSt(Math.min(l.a[2], l.b[2]));
    if (l.under) { out.sups.push({ kind: 'bed', a: l.a, b: l.b, r: l.r, sys: l.sys }); continue; }
    if (isVert(l)) {
      if (l.riser || l.stack) for (const s of ST) {
        const zl = Math.max(Math.min(l.a[2], l.b[2]), s.E + 300), zh = Math.min(Math.max(l.a[2], l.b[2]), s.C - 300);
        if (zh <= zl) continue;
        const G = gridOf(s), rm = G.roomAt(l.a[0], l.a[1]); let wall = null;
        if (rm) { const opts = [[l.a[0] - rm.x0, [rm.x0, l.a[1]]], [rm.x1 - l.a[0], [rm.x1, l.a[1]]], [l.a[1] - rm.y0, [l.a[0], rm.y0]], [rm.y1 - l.a[1], [l.a[0], rm.y1]]].sort((a, b) => a[0] - b[0]); if (opts[0][0] < 600) wall = opts[0][1]; }
        for (const z of [zl + 200, (zl + zh) / 2 + 400].filter((z, i) => i === 0 || zh - zl > 1200)) out.sups.push({ kind: 'clamp', at: [l.a[0], l.a[1], z], r: l.r, wall: wall ? [wall[0], wall[1], z] : null, sys: l.sys, fix: l.stack });
      }
      continue;
    }
    const flat = Math.abs(l.a[2] - l.b[2]) < 1;
    if (l.ceiling || l.out) { // hangers with threaded rods to the slab above
      if (L < 350) continue; // short pieces (chords of a bend) hang on their neighbours
      const n = Math.max(1, Math.ceil(L / SUPPORT.duct));
      for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, p = [l.a[0] + (l.b[0] - l.a[0]) * t, l.a[1] + (l.b[1] - l.a[1]) * t, l.a[2] + (l.b[2] - l.a[2]) * t]; out.sups.push({ kind: 'hanger', at: p, top: st.C, r: l.r, sys: l.sys, dir: [l.b[0] - l.a[0], l.b[1] - l.a[1], l.b[2] - l.a[2]] }); }
    } else if (l.floorLayer || (st && l.a[2] < st.E && l.a[2] > st.slab - 1)) { // pipes on the raw slab: clips with dowel hooks
      if (!flat || L < 200) continue;
      const n = Math.max(1, Math.round(L / SUPPORT.floor));
      for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; out.sups.push({ kind: 'clip', at: [l.a[0] + (l.b[0] - l.a[0]) * t, l.a[1] + (l.b[1] - l.a[1]) * t, l.a[2] - l.r], r: l.r, sys: l.sys, dir: [l.b[0] - l.a[0], l.b[1] - l.a[1]] }); }
    } else if (l.sys === 'ww' && L > 250) { // drain in the pre-wall: pipe clamps on the frame every 10 x DN
      const dn = parseInt(String(l.label).replace(/\D/g, ''), 10) || 100, n = Math.max(1, Math.ceil(L / (SUPPORT.drainPerDN * dn)));
      for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; out.sups.push({ kind: 'clamp', at: lerp(l.a, l.b, t), r: l.r, sys: l.sys, wall: null }); }
    }
  }

  trimBack(lines);
  // ---------- 12. clash check and remaining problems ----------
  out.clashes = clashCheck(lines.filter(l => !(l.sys === 'el' && false)), boxes);
  out.clashes.forEach(c => issue(c.soft ? 'iss_clear' : 'iss_clash', c.soft ? [c.a.toUpperCase(), c.b.toUpperCase(), Math.round(c.clear), c.need] : [c.a.toUpperCase(), c.b.toUpperCase()], c.at));
  for (const pb of out.probs) issue('iss_buildup', [fmtSafe(pb.need - pb.top)], pb.at);
  if (failedAll.length) issue('iss_route', [failedAll.length]);
  out.lines = lines; out.boxes = boxes; out.failed = failedAll;
  out.segs = lines.filter(l => !l.user);
  return out;
}
// A connection that runs back over the line it comes from: the common piece is taken out, the line ends where the connection leaves it.
function trimBack(lines) {
  const key = (p, sys) => p.map(v => Math.round(v)).join(',') + sys, J = new Map(); lines.forEach(l => { if (['el', 'pe'].includes(l.sys)) return; [['a', 'b'], ['b', 'a']].forEach(([e, o]) => { const k = key(l[e], l.sys); if (!J.has(k)) J.set(k, []); J.get(k).push({ l, e, o }); }); });
  for (const v of J.values()) {
    if (v.length !== 2 || v[0].l === v[1].l) continue; const d = v.map(({ l, e, o }) => { const q = [0, 1, 2].map(i => l[o][i] - l[e][i]), L = Math.hypot(...q); return { q, L }; }); if (!(d[0].L > 1 && d[1].L > 1)) continue;
    const c = [0, 1, 2].reduce((s, i) => s + d[0].q[i] * d[1].q[i], 0) / d[0].L / d[1].L; if (c < 0.9999) continue; const [s, g] = d[0].L <= d[1].L ? [0, 1] : [1, 0]; if (d[g].L - d[s].L < 1) continue;
    const to = v[s].l[v[s].o], gone = v[s].l, keep = v[g].l; if (keep.user) { const c2 = { ...keep, [v[g].e]: [...to] }; lines[lines.indexOf(keep)] = c2; } else keep[v[g].e] = [...to]; const i = lines.indexOf(gone); if (i >= 0) lines.splice(i, 1);
  }
}
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// Plan boxes [x0, y0, z0, x1, y1, z1] of everything that needs its own space; two of them must not overlap.
// Operating areas: 1.20 m free in front of the meter cabinet and the house entry (DIN 18012 working area).
function overlapCheck(B, ST, out, fixtures) {
  const items = [], s0 = ST[0], stOf = id => ST.find(s => s.f.id === id) || s0;
  const lab = (t, id, extra) => Object.assign({ t, id }, extra || {});
  for (const f of fixtures) {
    const F = FIXTURES[f.type], st = stOf((B.rooms.find(r => r.id === f.room) || {}).floor), turned = f.rot === 90 || f.rot === 270;
    const hw = (turned ? F.d : F.w) / 2, hd = (turned ? F.w : F.d) / 2;
    items.push({ box: [f.x - hw, f.y - hd, st.E, f.x + hw, f.y + hd, st.E + Math.max(F.ht, 400)], label: lab('fx', f.type, { fx: f.id }), floor: st.f.id, kind: 'fx' });
  }
  for (const e of out.equip) {
    if (['zul', 'abl', 'grille', 'pit', 'meter'].includes(e.kind)) continue;
    const dd = e.d || e.w, z0 = e.z, z1 = e.z + (e.h || 0);
    items.push({ box: [e.x - e.w / 2, e.y - dd / 2, z0, e.x + e.w / 2, e.y + dd / 2, z1], label: lab('eq', e.kind, e.kind === 'rad' ? { name: e.label } : null), floor: e.floor, kind: e.kind });
  }
  const zones = [];
  const front = (e, depth) => { // operating area in front of a wall-mounted box: towards the room
    const rm = B.rooms.find(r => r.floor === e.floor && e.x >= r.x0 - 1 && e.x <= r.x1 + 1 && e.y >= r.y0 - 1 && e.y <= r.y1 + 1); if (!rm) return;
    const d = [['S', e.y - e.d / 2 - rm.y0], ['N', rm.y1 - (e.y + e.d / 2)], ['W', e.x - e.w / 2 - rm.x0], ['E', rm.x1 - (e.x + e.w / 2)]].sort((a, b) => a[1] - b[1])[0][0];
    const st = stOf(e.floor), b = d === 'S' ? [e.x - e.w / 2, e.y + e.d / 2, e.x + e.w / 2, e.y + e.d / 2 + depth] : d === 'N' ? [e.x - e.w / 2, e.y - e.d / 2 - depth, e.x + e.w / 2, e.y - e.d / 2]
      : d === 'W' ? [e.x + e.w / 2, e.y - e.d / 2, e.x + e.w / 2 + depth, e.y + e.d / 2] : [e.x - e.w / 2 - depth, e.y - e.d / 2, e.x - e.w / 2, e.y + e.d / 2];
    zones.push({ box: [b[0], b[1], st.E, b[2], b[3], st.E + 2000], label: lab('zone', e.kind), floor: e.floor, kind: 'zone', owner: e.kind });
  };
  for (const e of out.equip) if (e.kind === 'board' || e.kind === 'entry') front(e, 1200);
  for (const s of B.stairs || []) {
    const g = stairGeom(B, s), st = stOf(g.f.id);
    items.push({ box: [s.x0, s.y0, st.E, s.x1, s.y1, st.E + g.H], label: lab('stair', s.id), floor: st.f.id, kind: 'stair' });
    if (g.up) { const su = stOf(g.up.id); items.push({ box: [g.voidR[0], g.voidR[1], su.E - 600, g.voidR[2], g.voidR[3], su.E + su.H], label: lab('void', s.id), floor: su.f.id, kind: 'void' }); }
  }
  for (const r of B.rooms) for (const d of (B.doors || []).filter(q => q.room === r.id)) {
    const st = stOf(r.floor), c = (d.side === 'S' || d.side === 'N' ? r.x0 : r.y0) + d.pos, w = d.w;
    const b = d.side === 'S' ? [c - w / 2, r.y0, c + w / 2, r.y0 + w] : d.side === 'N' ? [c - w / 2, r.y1 - w, c + w / 2, r.y1] : d.side === 'W' ? [r.x0, c - w / 2, r.x0 + w, c + w / 2] : [r.x1 - w, c - w / 2, r.x1, c + w / 2];
    zones.push({ box: [b[0], b[1], st.E, b[2], b[3], st.E + 2000], label: lab('door', d.id, { room: r.id }), floor: r.floor, kind: 'door' });
  }
  const res = [], all = items.concat(zones), ov = (a, b) => Math.min(a[3], b[3]) - Math.max(a[0], b[0]) > 5 && Math.min(a[4], b[4]) - Math.max(a[1], b[1]) > 5 && Math.min(a[5], b[5]) - Math.max(a[2], b[2]) > 5;
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j];
    if (a.floor !== b.floor && !(a.kind === 'void' || b.kind === 'void')) continue;
    if ((a.kind === 'door' || a.kind === 'zone') && (b.kind === 'door' || b.kind === 'zone')) continue;
    if ((a.kind === 'zone' && a.owner === b.kind) || (b.kind === 'zone' && b.owner === a.kind)) continue;
    if ((a.kind === 'stair' && b.kind === 'void') || (a.kind === 'void' && b.kind === 'stair')) continue;
    if (!ov(a.box, b.box)) continue;
    const at = [(Math.max(a.box[0], b.box[0]) + Math.min(a.box[3], b.box[3])) / 2, (Math.max(a.box[1], b.box[1]) + Math.min(a.box[4], b.box[4])) / 2, Math.max(a.box[2], b.box[2])];
    res.push({ a: a.label, b: b.label, at, floor: a.floor });
  }
  return res;
}

// ===================================================================
// Electrical installation of a dwelling
//   * outlets per room: minimum equipment of DIN 18015-2 (number of sockets and lighting outlets)
//   * cables only in the installation zones of DIN 18015-3: horizontal 300 mm below the ceiling,
//     vertical drops straight down to the outlet; switches 1050 mm beside the door frame
//   * circuits with miniature circuit breakers, all final circuits behind 30 mA RCDs (VDE 0100-410)
//   * voltage drop from the board to the outlet at the rated current of the breaker <= 3 % (DIN 18015-1)
//   * foundation earth electrode in the strip foundation with a connection to the main earthing bar (DIN 18014)
// ===================================================================
function buildElectrical(B, ST, E, fixtures, WL, out) {
  const el = { points: [], cables: [], circuits: [], board: null, earth: null, rcd: 0, issues: [] };
  const s0 = ST[0], hasFx = (r, types) => fixtures.some(f => f.room === r.id && types.includes(f.type));
  const kindOf = r => (hasFx(r, ['sp']) ? 'kitchen' : hasFx(r, ['bw', 'du']) ? 'bath' : hasFx(r, ['wc']) ? 'wc' : r.role === 'hall' ? 'hall' : r.role === 'none' ? 'tech' : 'living');
  const zone = st => (out.ductBot && out.ductBot[st.f.id] != null ? Math.min(st.C - 300, out.ductBot[st.f.id] - 60) : st.C - 300); // upper installation zone, under large ducts
  const doorsOf = r => (B.doors || []).filter(d => d.room === r.id).map(d => ({ side: d.side, c: (d.side === 'S' || d.side === 'N' ? r.x0 : r.y0) + d.pos, w: d.w, d })).concat(
    (B.doors || []).filter(d => d.room !== r.id).map(d => { const o = B.rooms.find(q => q.id === d.room); if (!o || o.floor !== r.floor) return null; const opp = { S: 'N', N: 'S', W: 'E', E: 'W' }[d.side];
      const c = (d.side === 'S' || d.side === 'N' ? o.x0 : o.y0) + d.pos, gap = d.side === 'S' ? o.y0 - r.y1 : d.side === 'N' ? r.y0 - o.y1 : d.side === 'W' ? o.x0 - r.x1 : r.x0 - o.x1;
      const inSpan = d.side === 'S' || d.side === 'N' ? c > r.x0 && c < r.x1 : c > r.y0 && c < r.y1;
      return gap >= 0 && gap < 450 && inSpan ? { side: opp, c, w: d.w, d } : null; }).filter(Boolean));
  // perimeter coordinate s (counter-clockwise from the south-west corner) <-> wall point
  const per = r => { const w = r.x1 - r.x0, h = r.y1 - r.y0; return { L: 2 * (w + h), pt: s => { s = ((s % (2 * (w + h))) + 2 * (w + h)) % (2 * (w + h)); if (s <= w) return [r.x0 + s, r.y0, 'S']; s -= w; if (s <= h) return [r.x1, r.y0 + s, 'E']; s -= h; if (s <= w) return [r.x1 - s, r.y1, 'N']; s -= w; return [r.x0, r.y1 - s, 'W']; },
    s: (side, c) => (side === 'S' ? c - r.x0 : side === 'E' ? w + c - r.y0 : side === 'N' ? w + h + (r.x1 - c) : 2 * w + h + (r.y1 - c)) }; };
  const blocked = (r, side, c, m) => doorsOf(r).some(d => d.side === side && Math.abs(d.c - c) < d.w / 2 + m);
  const inward = side => ({ S: [0, 1], N: [0, -1], W: [1, 0], E: [-1, 0] }[side]);
  const circ = (id, type, mcb, cable, phases, extra) => { const c = Object.assign({ id, type, mcb, cable, phases, points: [], L: 0 }, extra || {}); el.circuits.push(c); return c; };
  const point = (kind, r, side, c, z, cc, extra) => {
    const st = ST.find(s => s.f.id === r.floor) || s0, P = per(r), sp = P.s(side, c), [x, y] = P.pt(sp), n = inward(side);
    const p = Object.assign({ kind, room: r.id, floor: r.floor, x, y, z: st.E + z, side, nx: n[0], ny: n[1], circ: cc.id, s: sp }, extra || {});
    el.points.push(p); cc.points.push(p); return p;
  };
  // spread n sockets along the walls at 300 mm: first next to the door, then far from the ones already set
  const placeSockets = (r, n, cc, z = 300, avoid = []) => {
    const P = per(r), cand = [];
    for (let s = 250; s < P.L; s += 150) { const [x, y, side] = P.pt(s), c = side === 'S' || side === 'N' ? x : y; const lo = side === 'S' || side === 'N' ? r.x0 : r.y0, hi = side === 'S' || side === 'N' ? r.x1 : r.y1; if (c - lo < 250 || hi - c < 250 || blocked(r, side, c, 150) || avoid.some(a => Math.hypot(a.x - x, a.y - y) < a.r)) continue; cand.push({ s, side, c, x, y }); }
    const got = [];
    const sw = el.points.find(p => p.kind === 'switch' && p.room === r.id);
    if (sw) { const c0 = cand.slice().sort((a, b) => Math.hypot(a.x - sw.x, a.y - sw.y) - Math.hypot(b.x - sw.x, b.y - sw.y))[0]; if (c0) got.push(c0); }
    while (got.length < n && cand.length) {
      let best = null, bd = -1;
      for (const q of cand) { const d = got.length ? Math.min(...got.map(g => Math.hypot(g.x - q.x, g.y - q.y))) : Math.hypot(q.x - r.x0, q.y - r.y0); if (d > bd) { bd = d; best = q; } }
      got.push(best);
    }
    return got.map(g => point('socket', r, g.side, g.c, z, cc));
  };
  // ---- outlets and circuits per room
  const lightC = {};
  ST.forEach((st, i) => { lightC[st.f.id] = circ('L' + (i + 1), 'light', 'B10', 'NYM-J 3x1,5', 1, { floor: st.f.id }); });
  let nS = 0;
  for (const r of B.rooms) {
    const st = ST.find(s => s.f.id === r.floor) || s0, kind = kindOf(r), A = (r.x1 - r.x0) * (r.y1 - r.y0) / 1e6, Lmax = Math.max(r.x1 - r.x0, r.y1 - r.y0);
    const lc = lightC[r.floor];
    // switch next to the door (vertical zone 150 mm beside the frame), 1050 mm high
    const dr = doorsOf(r).sort((a, b) => (b.d.kind === 'front') - (a.d.kind === 'front'))[0];
    if (dr) {
      const lo = dr.side === 'S' || dr.side === 'N' ? r.x0 : r.y0, hi = dr.side === 'S' || dr.side === 'N' ? r.x1 : r.y1;
      const c = dr.c + dr.w / 2 + 150 < hi - 100 ? dr.c + dr.w / 2 + 150 : dr.c - dr.w / 2 - 150;
      if (c > lo + 80) point('switch', r, dr.side, c, 1050, lc);
    }
    // lighting outlets in the ceiling
    const nL = kind === 'living' ? (A > 20 ? 2 : 1) : kind === 'kitchen' || kind === 'bath' ? 2 : kind === 'hall' ? Math.max(1, Math.ceil(Lmax / 4000)) : 1;
    for (let i = 0; i < nL; i++) {
      const t = (i + 1) / (nL + 1), alongX = r.x1 - r.x0 >= r.y1 - r.y0;
      const p = { kind: 'light', room: r.id, floor: r.floor, x: alongX ? r.x0 + (r.x1 - r.x0) * t : (r.x0 + r.x1) / 2, y: alongX ? (r.y0 + r.y1) / 2 : r.y0 + (r.y1 - r.y0) * t, z: st.C, circ: lc.id, ceiling: true };
      el.points.push(p); lc.points.push(p);
    }
    // sockets (DIN 18015-2, minimum equipment)
    if (kind === 'living') { const cc = circ('S' + (++nS), 'socket', 'B16', 'NYM-J 3x2,5', 1, { room: r.id }); placeSockets(r, A <= 12 ? 3 : A <= 20 ? 4 : 5, cc); }
    else if (kind === 'hall') { const cc = circ('S' + (++nS), 'socket', 'B16', 'NYM-J 3x2,5', 1, { room: r.id }); placeSockets(r, Math.max(1, Math.ceil(Lmax / 3000)), cc); }
    else if (kind === 'kitchen') {
      const sink = fixtures.find(f => f.room === r.id && f.type === 'sp'), rot = sink.rot || 0, side = { 0: 'S', 90: 'E', 180: 'N', 270: 'W' }[rot], c0 = side === 'S' || side === 'N' ? sink.x : sink.y;
      const lo = side === 'S' || side === 'N' ? r.x0 : r.y0, hi = side === 'S' || side === 'N' ? r.x1 : r.y1;
      const cw = circ('S' + (++nS), 'socket', 'B16', 'NYM-J 3x2,5', 1, { room: r.id, note: 'worktop' });
      for (const dc of [-900, 700, 1300]) { const c = c0 + dc; if (c > lo + 200 && c < hi - 200) point('socket', r, side, c, 1150, cw); }
      const cg = circ('S' + (++nS), 'socket', 'B16', 'NYM-J 3x2,5', 1, { room: r.id });
      placeSockets(r, 2, cg, 300, [{ x: sink.x, y: sink.y, r: 900 }]);
      const ch = circ('H', 'cooker', '3xB16', 'NYM-J 5x2,5', 3, { room: r.id });
      const hc = c0 - 1600 > lo + 350 ? c0 - 1600 : Math.min(hi - 350, c0 + 2000); point('cooker', r, side, hc, 650, ch);
      if (fixtures.some(f => f.room === r.id && f.type === 'gs')) { const g = fixtures.find(f => f.room === r.id && f.type === 'gs'); const cd = circ('GS', 'appliance', 'B16', 'NYM-J 3x2,5', 1, { room: r.id }); point('socket', r, side, (side === 'S' || side === 'N' ? g.x : g.y) + 380, 300, cd, { appliance: 'gs' }); }
    } else if (kind === 'bath' || kind === 'wc') {
      const basin = fixtures.find(f => f.room === r.id && (f.type === 'wt' || f.type === 'hwb'));
      const cc = circ('S' + (++nS), 'socket', 'B16', 'NYM-J 3x2,5', 1, { room: r.id });
      if (basin) {
        const side = { 0: 'S', 90: 'E', 180: 'N', 270: 'W' }[basin.rot || 0], c = (side === 'S' || side === 'N' ? basin.x : basin.y) + FIXTURES[basin.type].w / 2 + 200;
        const tubs = fixtures.filter(f => f.room === r.id && (f.type === 'du' || f.type === 'bw'));
        const pt0 = per(r).pt(per(r).s(side, c)); // keep 600 mm away from shower and tub (VDE 0100-701, zone 2)
        if (!tubs.some(tb => Math.abs(pt0[0] - tb.x) < FIXTURES[tb.type].w / 2 + 600 && Math.abs(pt0[1] - tb.y) < FIXTURES[tb.type].d / 2 + 600)) point('socket', r, side, c, 1100, cc);
        if (kind === 'bath') point('wall_light', r, side, side === 'S' || side === 'N' ? basin.x : basin.y, 2000, lc);
      }
      if (!cc.points.length) placeSockets(r, 1, cc, 1100);
    } else if (kind === 'tech') {
      const cc = circ('S' + (++nS), 'socket', 'B16', 'NYM-J 3x2,5', 1, { room: r.id }); placeSockets(r, 3, cc);
      const wm = fixtures.find(f => f.room === r.id && f.type === 'wm');
      if (wm) { const cw = circ('WM', 'appliance', 'B16', 'NYM-J 3x2,5', 1, { room: r.id }); const side = { 0: 'S', 90: 'E', 180: 'N', 270: 'W' }[wm.rot || 0]; point('socket', r, side, (side === 'S' || side === 'N' ? wm.x : wm.y) + 380, 1250, cw, { appliance: 'wm' }); }
    }
  }
  // fixed connections in the plant room: heat generator, ventilation unit
  const tech = B.rooms.find(r => r.floor === s0.f.id && kindOf(r) === 'tech');
  if (tech) {
    const near = (x, y) => { const d = [['S', y - tech.y0, x], ['N', tech.y1 - y, x], ['W', x - tech.x0, y], ['E', tech.x1 - x, y]].sort((a, b) => a[1] - b[1]); return d[0]; };
    const g = (E.gen === 'hp') ? circ('WP', 'heatpump', '3xB16', 'NYM-J 5x2,5', 3, { room: tech.id }) : circ('KE', 'boiler', 'B16', 'NYM-J 3x1,5', 1, { room: tech.id });
    const genPos = E.src || { x: (tech.x0 + tech.x1) / 2, y: (tech.y0 + tech.y1) / 2 };
    const [sg, , cg] = near(genPos.x, genPos.y); point('box', tech, sg, cg, 1400, g, { label: E.gen === 'hp' ? 'WP 400 V' : 'Kessel' });
    if (B.vent.system === 'mech') { const ck = circ('KWL', 'appliance', 'B16', 'NYM-J 3x1,5', 1, { room: tech.id }); const [sk, , ck2] = near(E.unit.x + 700, E.unit.y); point('socket', tech, sk, ck2, 1800, ck, { appliance: 'kwl' }); }
  }
  // outdoor socket and light at the entrance door
  const front = (B.doors || []).find(d => d.kind === 'front'), fr = front && B.rooms.find(r => r.id === front.room);
  if (fr) {
    const st = ST.find(s => s.f.id === fr.floor) || s0, T = WL && WL[fr.floor] ? WL[fr.floor].T : 360, c = (front.side === 'S' || front.side === 'N' ? fr.x0 : fr.y0) + front.pos + front.w / 2 + 400;
    const out_ = { S: [0, -1], N: [0, 1], W: [-1, 0], E: [1, 0] }[front.side], face = front.side === 'S' ? fr.y0 - T : front.side === 'N' ? fr.y1 + T : front.side === 'W' ? fr.x0 - T : fr.x1 + T;
    const xy = front.side === 'S' || front.side === 'N' ? [c, face] : [face, c];
    const co = circ('A1', 'outdoor', 'B16', 'NYM-J 3x2,5', 1, { room: fr.id });
    const po = { kind: 'socket', room: fr.id, floor: fr.floor, x: xy[0], y: xy[1], z: st.E + 300, side: front.side, nx: out_[0], ny: out_[1], circ: co.id, outdoor: true }; el.points.push(po); co.points.push(po);
    const pl = { kind: 'wall_light', room: fr.id, floor: fr.floor, x: xy[0], y: xy[1], z: st.E + 2000, side: front.side, nx: out_[0], ny: out_[1], circ: lightC[fr.floor].id, outdoor: true }; el.points.push(pl); lightC[fr.floor].points.push(pl);
  }
  // ---- meter cabinet with distribution board
  const bRoom = B.rooms.find(r => r.floor === s0.f.id && E.board.x >= r.x0 - 1 && E.board.x <= r.x1 + 1 && E.board.y >= r.y0 - 1 && E.board.y <= r.y1 + 1) || tech || B.rooms[0];
  const bd = [['W', E.board.x - bRoom.x0], ['E', bRoom.x1 - E.board.x], ['S', E.board.y - bRoom.y0], ['N', bRoom.y1 - E.board.y]].sort((a, b) => a[1] - b[1])[0][0];
  const bc = bd === 'S' || bd === 'N' ? E.board.x : E.board.y, bp = per(bRoom).pt(per(bRoom).s(bd, bc)), bn = inward(bd);
  const bw = PRODUCTS.board.w, bdp = PRODUCTS.board.d, z1b = s0.E + 1800, z0b = z1b - PRODUCTS.board.h;
  const bbx = bd === 'S' || bd === 'N' ? [bp[0] - bw / 2, Math.min(bp[1], bp[1] + bn[1] * bdp), z0b, bp[0] + bw / 2, Math.max(bp[1], bp[1] + bn[1] * bdp), z1b] : [Math.min(bp[0], bp[0] + bn[0] * bdp), bp[1] - bw / 2, z0b, Math.max(bp[0], bp[0] + bn[0] * bdp), bp[1] + bw / 2, z1b];
  el.board = { x: bp[0], y: bp[1], room: bRoom.id, side: bd, nx: bn[0], ny: bn[1], box: bbx };
  // ---- cable routes: graph over the room perimeters at zone height, crossings through the walls near the doors
  const nodes = [], adj = [];
  const node = (r, s, st) => { nodes.push({ r, s, st }); adj.push([]); return nodes.length - 1; };
  const link = (a, b, w, via) => { adj[a].push([b, w, via || null]); adj[b].push([a, w, via ? via.slice().reverse() : null]); };
  const roomNodes = new Map(); B.rooms.forEach(r => roomNodes.set(r.id, []));
  const wallPt = (r, s, z) => { const [x, y, side] = per(r).pt(s), n = inward(side); return [x - n[0] * 10, y - n[1] * 10, z]; };
  for (const st of ST) {
    const rs = B.rooms.filter(r => r.floor === st.f.id);
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i], b = rs[j];
      for (const [side, opp] of [['N', 'S'], ['S', 'N'], ['E', 'W'], ['W', 'E']]) {
        const gap = side === 'N' ? b.y0 - a.y1 : side === 'S' ? a.y0 - b.y1 : side === 'E' ? b.x0 - a.x1 : a.x0 - b.x1;
        if (gap < 0 || gap > 450) continue;
        const ax = side === 'N' || side === 'S', lo = Math.max(ax ? a.x0 : a.y0, ax ? b.x0 : b.y0) + 200, hi = Math.min(ax ? a.x1 : a.y1, ax ? b.x1 : b.y1) - 200;
        if (hi < lo) continue;
        const dr = doorsOf(a).find(d => d.side === side && d.c > lo - 300 && d.c < hi + 300);
        let c = dr ? dr.c + dr.w / 2 + 150 : (lo + hi) / 2; if (dr && c > hi) c = dr.c - dr.w / 2 - 150; c = Math.max(lo, Math.min(hi, c));
        const na = node(a, per(a).s(side, c), st), nb = node(b, per(b).s(opp, c), st);
        link(na, nb, gap); roomNodes.get(a.id).push(na); roomNodes.get(b.id).push(nb);
      }
    }
  }
  // riser conduit to the upper floors inside the duct shaft (between the duct risers)
  const rp = E.vshaft ? { x: E.vshaft.x, y: E.vshaft.y - 90 } : { x: E.shaft.x + 120, y: E.shaft.y };
  let prevN = null;
  for (const st of ST) {
    const r = B.rooms.find(q => q.floor === st.f.id && rp.x >= q.x0 && rp.x <= q.x1 && rp.y >= q.y0 && rp.y <= q.y1); if (!r) { prevN = null; continue; }
    const d = [['S', rp.y - r.y0, rp.x], ['N', r.y1 - rp.y, rp.x], ['W', rp.x - r.x0, rp.y], ['E', r.x1 - rp.x, rp.y]].sort((a, b) => a[1] - b[1])[0];
    const n = node(r, per(r).s(d[0], d[2]), st); roomNodes.get(r.id).push(n); nodes[n].riser = true;
    if (prevN != null) {
      const a = nodes[prevN], za = zone(a.st), zb = zone(st);
      link(prevN, n, st.E - a.st.E + 2 * d[1], [[rp.x, rp.y, za], [rp.x, rp.y, zb]]);
    }
    prevN = n;
  }
  const nb0 = node(bRoom, per(bRoom).s(bd, bc), s0); roomNodes.get(bRoom.id).push(nb0);
  for (const r of B.rooms) { // within a room along the perimeter (shorter way)
    const list = roomNodes.get(r.id), P = per(r);
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const d = Math.abs(nodes[list[i]].s - nodes[list[j]].s); link(list[i], list[j], Math.min(d, P.L - d)); }
  }
  const dijkstra = (srcSet) => {
    const dist = nodes.map(() => Infinity), prev = nodes.map(() => -1), via = nodes.map(() => null), H = new Heap();
    for (const sN of srcSet) { dist[sN] = 0; H.push(sN, 0); }
    while (H.k.length) { const u = H.pop(); for (const [v, w, vi] of adj[u]) if (dist[u] + w < dist[v]) { dist[v] = dist[u] + w; prev[v] = u; via[v] = vi; H.push(v, dist[v]); } }
    return { dist, prev, via };
  };
  const D0 = dijkstra([nb0]);
  const perPath = (r, s1, s2, z) => { // along the perimeter from s1 to s2 the shorter way, corners included
    const P = per(r), w = r.x1 - r.x0, h = r.y1 - r.y0, cs = [0, w, w + h, 2 * w + h];
    let d = s2 - s1; d = ((d % P.L) + P.L) % P.L; const dirn = d <= P.L / 2 ? 1 : -1, len = dirn > 0 ? d : P.L - d, pts = [wallPt(r, s1, z)];
    const ks = cs.map(c => { let q = dirn > 0 ? c - s1 : s1 - c; q = ((q % P.L) + P.L) % P.L; return [q, c]; }).filter(q => q[0] > 1 && q[0] < len - 1).sort((a, b) => a[0] - b[0]);
    for (const [, c] of ks) { const [x, y] = P.pt(c); pts.push([x, y, z]); }
    pts.push(wallPt(r, s2, z));
    return pts;
  };
  const wireCircuit = (cc) => {
    if (!cc.points.length) return;
    const polys = [], wired = new Set([nb0]);
    const bTop = [el.board.x - el.board.nx * 10, el.board.y - el.board.ny * 10, z1b];
    polys.push([bTop, wallPt(bRoom, nodes[nb0].s, zone(s0))]);
    const rooms = [...new Set(cc.points.map(p => p.room))].sort((a, b) => Math.min(...roomNodes.get(a).map(n => D0.dist[n])) - Math.min(...roomNodes.get(b).map(n => D0.dist[n])));
    for (const rid of rooms) {
      const r = B.rooms.find(q => q.id === rid), st = ST.find(s => s.f.id === r.floor) || s0, z = zone(st), list = roomNodes.get(rid);
      const D = dijkstra([...wired]);
      let best = null; for (const n of list) if (best == null || D.dist[n] < D.dist[best]) best = n;
      if (best == null || !Number.isFinite(D.dist[best])) { el.issues.push(rid); continue; }
      const seq = []; for (let v = best; v >= 0; v = D.prev[v]) seq.push(v); seq.reverse();
      const pts = [];
      for (let k = 0; k < seq.length; k++) {
        const a = nodes[seq[k]];
        if (k === 0) { pts.push(wallPt(a.r, a.s, zone(a.st))); continue; }
        const pa = nodes[seq[k - 1]], vi = D.via[seq[k]];
        if (pa.r === a.r) perPath(a.r, pa.s, a.s, zone(a.st)).slice(1).forEach(q => pts.push(q));
        else { if (vi) vi.forEach(q => pts.push(q)); pts.push(wallPt(a.r, a.s, zone(a.st))); }
        wired.add(seq[k]);
      }
      wired.add(best);
      if (pts.length > 1) polys.push(pts);
      // inside the room: from the entry along the perimeter to every outlet (daisy chain), drops straight to the outlet
      const P = per(r), s0e = nodes[best].s, outs = cc.points.filter(p => p.room === rid);
      const sOf = p => (p.ceiling || p.outdoor ? (() => { const d = p.outdoor ? [p.side, 0, p.side === 'S' || p.side === 'N' ? p.x : p.y] : [['S', p.y - r.y0, p.x], ['N', r.y1 - p.y, p.x], ['W', p.x - r.x0, p.y], ['E', r.x1 - p.x, p.y]].sort((a, b) => a[1] - b[1])[0]; return P.s(d[0], d[2]); })() : p.s);
      const rel = outs.map(p => ({ p, d: (((sOf(p) - s0e) % P.L) + P.L) % P.L })).sort((a, b) => a.d - b.d);
      let gap = -1, gi = 0; for (let i = 0; i <= rel.length; i++) { const a = i === 0 ? 0 : rel[i - 1].d, b = i === rel.length ? P.L : rel[i].d; if (b - a > gap) { gap = b - a; gi = i; } }
      for (const branch of [rel.slice(0, gi), rel.slice(gi).reverse()]) {
        if (!branch.length) continue;
        let sPrev = s0e;
        const run = [wallPt(r, s0e, z)];
        for (const { p } of branch) {
          const sp = sOf(p); perPath(r, sPrev, sp, z).slice(1).forEach(q => run.push(q));
          const top = run[run.length - 1];
          if (p.ceiling) { // rise in the wall to the slab, beside ducts and pipes that pass through the wall there
            const free = q => !(out._lines || []).some(l => l.sys !== 'el' && l.sys !== 'pe' && segSegClosest(l.a, l.b, [q[0], q[1], z - 5], [q[0], q[1], st.C + 45]).d < l.r + 4.5 + CLR);
            let rise = top;
            if (!free(top)) for (const ds of [200, -200, 400, -400, 600, -600, 900, -900]) { const q = wallPt(r, ((sp + ds) % P.L + P.L) % P.L, z); if (free(q)) { rise = q; break; } }
            polys.push(rise === top ? [top, [top[0], top[1], st.C + 40], [p.x, p.y, st.C + 40], [p.x, p.y, st.C]] : [top, rise, [rise[0], rise[1], st.C + 40], [p.x, p.y, st.C + 40], [p.x, p.y, st.C]]);
          }
          else if (p.outdoor) polys.push([top, [top[0], top[1], p.z], [p.x, p.y, p.z]]);
          else polys.push([top, [p.x - p.nx * 10, p.y - p.ny * 10, p.z]]);
          sPrev = sp;
        }
        polys.push(run);
      }
    }
    let L = 0;
    for (const pl of polys) {
      const clean = pl.filter((q, i) => i === 0 || Math.hypot(q[0] - pl[i - 1][0], q[1] - pl[i - 1][1], q[2] - pl[i - 1][2]) > 1);
      for (let i = 1; i < clean.length; i++) L += Math.hypot(clean[i][0] - clean[i - 1][0], clean[i][1] - clean[i - 1][1], clean[i][2] - clean[i - 1][2]);
      if (clean.length > 1) el.cables.push({ id: cc.id, type: cc.cable, pts: clean, d: cc.phases === 3 ? 13 : 9 });
    }
    cc.L = L / 1000 + 0.3 * cc.points.length + 1.0;
    cc.Lmax = cc.L; // conservative: the whole cable length for the voltage drop
  };
  for (const cc of el.circuits) wireCircuit(cc);
  // voltage drop at the rated current of the breaker (DIN 18015-1: <= 3 %), larger cross-section if needed
  for (const cc of el.circuits) {
    const In = parseInt(cc.mcb.replace(/\D/g, ''), 10) || 16;
    let A = parseFloat(cc.cable.split('x').pop().replace(',', '.')) || 1.5;
    const du = a => (cc.phases === 3 ? 100 * Math.sqrt(3) * cc.L * In / (56 * a * 400) : 200 * cc.L * In / (56 * a * 230));
    while (du(A) > 3 && A < 10) A = A < 2.5 ? 2.5 : A < 4 ? 4 : A < 6 ? 6 : 10;
    cc.A = A; cc.du = du(A);
    if (A !== (parseFloat(cc.cable.split('x').pop().replace(',', '.')) || 1.5)) cc.cable = cc.cable.replace(/x[\d,]+$/, 'x' + String(A).replace('.', ','));
  }
  el.rcd = Math.ceil(el.circuits.filter(c => c.type !== 'heatpump').length / 6) + (el.circuits.some(c => c.type === 'heatpump') ? 1 : 0); // groups of at most 6 circuits, heat pump on its own (same rule as phasePlan)
  const modules = el.circuits.reduce((s, c) => s + (c.phases === 3 ? 3 : 1), 0) + 4 * el.rcd + 4 + 4;
  el.rows = Math.max(3, Math.ceil(modules / 12) + 1);
  // foundation earth electrode: ring in the strip foundation, connection lug to the main earthing bar at the board
  const L0 = WL && WL[s0.f.id];
  if (L0 && L0.outer && L0.outer.length) {
    const o = L0.outer.reduce((q, r) => [Math.min(q[0], r[0]), Math.min(q[1], r[1]), Math.max(q[2], r[2]), Math.max(q[3], r[3])], [Infinity, Infinity, -Infinity, -Infinity]);
    const m = (L0.T || 360) / 2, z = -(B.found ? B.found.frost : 800) + 150;
    const ring = [[o[0] + m, o[1] + m, z], [o[2] - m, o[1] + m, z], [o[2] - m, o[3] - m, z], [o[0] + m, o[3] - m, z], [o[0] + m, o[1] + m, z]];
    // lug: from the ring at the nearest side straight to the board, up through the slab
    const bx = el.board.x, by = el.board.y;
    const sides = [[Math.abs(by - (o[1] + m)), [bx, o[1] + m]], [Math.abs(by - (o[3] - m)), [bx, o[3] - m]], [Math.abs(bx - (o[0] + m)), [o[0] + m, by]], [Math.abs(bx - (o[2] - m)), [o[2] - m, by]]].sort((a, b) => a[0] - b[0]);
    const tap = sides[0][1];
    el.earth = ring;
    el.lug = [[tap[0], tap[1], z], [tap[0], tap[1], s0.slab - 20], [bx + el.board.nx * 60, by + el.board.ny * 60, s0.slab - 20], [bx + el.board.nx * 60, by + el.board.ny * 60, z0b - 100]];
    el.earthL = (2 * (o[2] - o[0] - 2 * m) + 2 * (o[3] - o[1] - 2 * m)) / 1000;
  }
  return el;
}

if (typeof module !== 'undefined') {
  module.exports = { straighten, trimBack, unitSpigots, clearFor, CLEAR, FIXTURES, SYSCOL, SYS_GROUPS, PRODUCTS, overlapCheck, peakFlow, wasteFlow, routeTree, routePath, makeGrid, gridPath, accumulate, emitTree, bridgeSegs, clashCheck, buildSystems, buildElectrical, equipOf, storeys, fxConn, fxWorld, DRAIN_DN, DUCT_DN, isServiceRoom };
}
