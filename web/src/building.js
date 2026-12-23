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
  eps_t: { name: ['Trittschalldämmung EPS-T', 'Звукоизоляция EPS-T', 'Impact sound insulation EPS-T'], l: 0.04, rho: 15, c: 1450 },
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
  // floors from the top: screed, impact sound layer, levelling layer for the pipes on the raw slab (installation layer), slab
  floor_ground: { layers: [['screed', 65], ['eps_t', 20], ['eps', 90], ['concrete', 200], ['xps', 120]] },
  ceiling: { layers: [['screed', 65], ['eps_t', 20], ['eps', 120], ['concrete', 200], ['plaster_gypsum', 10]] },
  window: { u: 0.95, g: 0.5 },
  door: { u: 1.3 },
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

// Site: north = angle of north from the drawing's +y axis (degrees, clockwise); levels in mm relative to the
// finished ground floor (FFB EG = ±0); street side, public sewers and their depths below the street
const DEFAULT_SITE = () => ({ key: 'berlin', te: -14, tm: 9.5, altitude: 35, level0: 0, north: 0, ground: -250,
  street: { side: 'N', name: '', level: -350, walk: 2000, road: 6500 }, front: 6000, back: 9000, lateral: 4000,
  sewer: { sys: 'trenn', swDN: 300, swDepth: 2600, rwDN: 400, rwDepth: 2000 }, rain: 300, use: 'wohnen', units: 1, detached: true });
const DEFAULT_BUILDING = () => ({
  site: DEFAULT_SITE(),
  floors: [{ id: 'F0', name: 'EG', elev: 0, height: 2875 }],
  cons: DEFAULT_CONSTRUCTIONS(),
  rooms: [], windows: [],
  vent: { system: 'mech', hr: 0.8, n_inf: 0.1 },
  doors: [],
  found: { frost: 800, mesh: 'Q188A' },
  fixtures: [], // sanitary fixtures {id, type, room, x, y, rot}
  stairs: [], // {id, floor, x0, y0, x1, y1, type 'U'|'I', open side, first 'L'|'R', w usable width, going, n risers}
  equip: { persons: 4, gen: 'hp' }, // plant positions (meter, store, buffer, mag, unit, shaft, vshaft, exit, outdoor) and options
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
// exterior (front) doors of a room side
function extDoorArea(B, roomId, side) {
  return (B.doors || []).filter(d => d.room === roomId && d.side === side && d.kind === 'front').reduce((s, d) => s + d.w * d.h / 1e6, 0);
}
const sideStart = (r, s) => (s === 'S' || s === 'N' ? r.x0 : r.y0);
// the room on the other side of a wall at coordinate c along side s (null = outside)
function neighbourAt(B, G, r, s, c) {
  for (const nb of G[r.id].nb) {
    if (nb.kind !== 'wall' || nb.side !== s) continue;
    const q = B.rooms.find(z => z.id === nb.id);
    const a = s === 'S' || s === 'N' ? Math.max(r.x0, q.x0) : Math.max(r.y0, q.y0), b = s === 'S' || s === 'N' ? Math.min(r.x1, q.x1) : Math.min(r.y1, q.y1);
    if (c >= a && c <= b) return q;
  }
  return null;
}
// All openings (windows and doors) of a room with their position along the side.
// Elements without `pos` are spread evenly over the longest exterior interval of their side.
function openingsOf(B, G, r) {
  const out = [], g = G[r.id];
  for (const s of SIDES) {
    const ws = B.windows.filter(w => w.room === r.id && w.side === s);
    const free = ws.filter(w => w.pos == null);
    const iv = g.extInt[s].slice().sort((p, q) => (q[1] - q[0]) - (p[1] - p[0]))[0];
    ws.forEach(w => {
      let c;
      if (w.pos != null) c = sideStart(r, s) + w.pos;
      else if (iv) { const k = free.indexOf(w); c = iv[0] + (iv[1] - iv[0]) * (k + 1) / (free.length + 1); }
      else return;
      const tall = w.h > 1900;
      out.push({ el: w, kind: 'window', side: s, c, w: w.w, sill: tall ? 0 : 900, head: (tall ? 0 : 900) + w.h, ext: true });
    });
    for (const d of (B.doors || []).filter(q => q.room === r.id && q.side === s)) {
      const c = sideStart(r, s) + d.pos;
      out.push({ el: d, kind: d.kind === 'front' ? 'front' : 'door', side: s, c, w: d.w, sill: 0, head: d.h, ext: d.kind === 'front', to: neighbourAt(B, G, r, s, c) });
    }
  }
  return out;
}

// ---------------- walls as solids (derived from the rooms and the constructions) ----------------
const consThickness = c => c.layers.reduce((s, l) => s + l[1], 0);
const grow = (R, d) => R.map(r => [r[0] - d, r[1] - d, r[2] + d, r[3] + d]);
function inAny(R, x, y) { for (const r of R) if (x > r[0] && x < r[2] && y > r[1] && y < r[3]) return true; return false; }
function axes(sets) {
  const xs = new Set(), ys = new Set();
  for (const R of sets) for (const r of R) { xs.add(Math.round(r[0] * 10) / 10); xs.add(Math.round(r[2] * 10) / 10); ys.add(Math.round(r[1] * 10) / 10); ys.add(Math.round(r[3] * 10) / 10); }
  return [[...xs].sort((a, b) => a - b), [...ys].sort((a, b) => a - b)];
}
// cells of a compressed grid that satisfy pred, merged into rectangles [x0, y0, x1, y1]
function cellsToRects(xs, ys, pred) {
  const rows = [];
  for (let j = 0; j + 1 < ys.length; j++) {
    const cy = (ys[j] + ys[j + 1]) / 2; let run = null;
    for (let i = 0; i + 1 < xs.length; i++) {
      if (pred((xs[i] + xs[i + 1]) / 2, cy)) { if (run) run[2] = xs[i + 1]; else run = [xs[i], ys[j], xs[i + 1], ys[j + 1]]; }
      else if (run) { rows.push(run); run = null; }
    }
    if (run) rows.push(run);
  }
  const out = [];
  for (const r of rows) { const m = out.find(o => o[0] === r[0] && o[2] === r[2] && o[3] === r[1]); if (m) m[3] = r[3]; else out.push(r.slice()); }
  return out;
}
// Footprint of a floor: rooms plus the interior walls between them (gaps up to WALL_GAP), junctions filled.
function floorFootprint(B, G, fid) {
  const rooms = B.rooms.filter(r => r.floor === fid);
  const base = rooms.map(r => [r.x0, r.y0, r.x1, r.y1]);
  for (const r of rooms) for (const nb of G[r.id].nb) {
    if (nb.kind !== 'wall') continue;
    const q = B.rooms.find(z => z.id === nb.id);
    if (nb.side === 'E' && q.x0 > r.x1) base.push([r.x1, Math.max(r.y0, q.y0), q.x0, Math.min(r.y1, q.y1)]);
    if (nb.side === 'N' && q.y0 > r.y1) base.push([Math.max(r.x0, q.x0), r.y1, Math.min(r.x1, q.x1), q.y0]);
  }
  const [xs, ys] = axes([base]), nx = xs.length - 1, ny = ys.length - 1;
  const cov = Array.from({ length: ny }, (_, j) => Array.from({ length: nx }, (_, i) => inAny(base, (xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2)));
  for (let it = 0; it < 3; it++) {
    let changed = false;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      if (cov[j][i]) continue;
      const w = xs[i + 1] - xs[i], h = ys[j + 1] - ys[j];
      const lr = i > 0 && i < nx - 1 && cov[j][i - 1] && cov[j][i + 1] && w <= WALL_GAP;
      const ud = j > 0 && j < ny - 1 && cov[j - 1][i] && cov[j + 1][i] && h <= WALL_GAP;
      if (lr || ud) { cov[j][i] = true; changed = true; }
    }
    if (!changed) break;
  }
  return cellsToRects(xs, ys, (x, y) => { const i = xs.findIndex((v, k) => k < nx && x > v && x < xs[k + 1]), j = ys.findIndex((v, k) => k < ny && y > v && y < ys[k + 1]); return i >= 0 && j >= 0 && cov[j][i]; });
}
const rectsArea = R => R.reduce((s, r) => s + (r[2] - r[0]) * (r[3] - r[1]), 0) / 1e6;
// Per floor: footprint, exterior wall layers (inside -> outside), interior wall core and finish
function wallLayout(B, G) {
  const out = {}, extL = B.cons.ext_wall.layers, T = consThickness(B.cons.ext_wall);
  const intL = B.cons.int_wall.layers, fin = intL.length > 1 ? intL[0][1] : 0;
  const core = intL.reduce((a, l) => (l[1] > a[1] ? l : a), intL[0] || ['sand_lime', 115]);
  let D = 0; const cum = extL.map(([m, d]) => { D += d; return [m, d, D - d, D]; });
  // structural depth: up to and including the thickest layer that is not insulation
  const structIdx = extL.reduce((bi, l, i) => (MATERIALS[l[0]] && MATERIALS[l[0]].l >= 0.06 && l[1] > (extL[bi] ? extL[bi][1] : 0) ? i : bi), 0);
  const Ds = cum[structIdx] ? cum[structIdx][3] : T;
  for (const f of B.floors) {
    const rooms = B.rooms.filter(r => r.floor === f.id).map(r => [r.x0, r.y0, r.x1, r.y1]);
    if (!rooms.length) { out[f.id] = null; continue; }
    const F = floorFootprint(B, G, f.id);
    const grown = cum.map(c => grow(F, c[3]));
    const [xs, ys] = axes([F, ...grown]);
    const ext = cum.map(([m, d, d0, d1], k) => ({ mat: m, d, d0, d1, rects: cellsToRects(xs, ys, (x, y) => inAny(grown[k], x, y) && !(k ? inAny(grown[k - 1], x, y) : inAny(F, x, y))) }));
    const rg = grow(rooms, fin), [ix, iy] = axes([F, rooms, rg]);
    const intCore = cellsToRects(ix, iy, (x, y) => inAny(F, x, y) && !inAny(rooms, x, y) && !inAny(rg, x, y));
    const intFin = fin > 0 ? cellsToRects(ix, iy, (x, y) => inAny(F, x, y) && !inAny(rooms, x, y) && inAny(rg, x, y)) : [];
    out[f.id] = { F, T, Ds, ext, intCore, intFin, coreMat: core[0], finMat: fin > 0 ? intL[0][0] : core[0], outer: grow(F, T) };
  }
  return out;
}

// ---------------- stairs (terms and limits of DIN 18065) ----------------
// Limits for buildings with up to two dwellings, stairs required by building law (DIN 18065, table 1):
// usable width >= 800 mm, rise 140..200 mm, going 230..370 mm; step rule 2s + a = 590..650 mm
const STAIR_LIM = { w: 800, s: [140, 200], a: [230, 370], sm: [590, 650], head: 2000 };
function stairFrame(s) { // local frame: u from the open end to the far end, v across (to the right when walking up)
  const o = s.open || 'S', ns = o === 'S' || o === 'N';
  const L = ns ? s.y1 - s.y0 : s.x1 - s.x0, Wd = ns ? s.x1 - s.x0 : s.y1 - s.y0;
  const P = o === 'S' ? (u, v) => [s.x0 + v, s.y0 + u] : o === 'N' ? (u, v) => [s.x1 - v, s.y1 - u] : o === 'W' ? (u, v) => [s.x0 + u, s.y1 - v] : (u, v) => [s.x1 - u, s.y0 + v];
  const rect = (u0, v0, u1, v1) => { const a = P(u0, v0), b = P(u1, v1); return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]; };
  return { L, Wd, P, rect };
}
function stairGeom(B, s) {
  const fl = [...B.floors].sort((a, b) => a.elev - b.elev), f = fl.find(q => q.id === s.floor) || fl[0], up = fl[fl.indexOf(f) + 1];
  const H = up ? up.elev - f.elev : f.height, n = Math.max(3, Math.round(s.n || H / 180)), rise = H / n, a = s.going || 260;
  const F = stairFrame(s), w = Math.min(s.w || 900, F.Wd), type = s.type === 'I' ? 'I' : 'U';
  const vA = (s.first || 'L') === 'L' ? [0, w] : [F.Wd - w, F.Wd], vB = (s.first || 'L') === 'L' ? [F.Wd - w, F.Wd] : [0, w];
  const steps = [], walk = [];
  let landing = null, n1 = n, uEnd = 0, D = 0;
  if (type === 'U') {
    n1 = Math.ceil(n / 2); const n2 = n - n1;
    const uL = (n1 - 1) * a; D = F.L - uL;
    for (let k = 1; k < n1; k++) steps.push({ r: F.rect((k - 1) * a, vA[0], k * a, vA[1]), z: f.elev + k * rise, fl: 1, k });
    landing = { r: F.rect(uL, 0, F.L, F.Wd), z: f.elev + n1 * rise };
    for (let j = 1; j < n2; j++) steps.push({ r: F.rect(uL - j * a, vB[0], uL - (j - 1) * a, vB[1]), z: f.elev + (n1 + j) * rise, fl: 2, k: n1 + j });
    uEnd = uL - (n2 - 1) * a;
    const cA = (vA[0] + vA[1]) / 2, cB = (vB[0] + vB[1]) / 2, uM = uL + Math.min(D, w) / 2;
    walk.push([...F.P(0, cA), f.elev], [...F.P(uL, cA), f.elev + (n1 - 0.5) * rise], [...F.P(uM, cA), f.elev + n1 * rise], [...F.P(uM, cB), f.elev + n1 * rise], [...F.P(uL, cB), f.elev + (n1 + 0.5) * rise], [...F.P(uEnd, cB), f.elev + H]);
  } else {
    for (let k = 1; k < n; k++) steps.push({ r: F.rect((k - 1) * a, vA[0], k * a, vA[1]), z: f.elev + k * rise, fl: 1, k });
    uEnd = (n - 1) * a; const c = (vA[0] + vA[1]) / 2;
    walk.push([...F.P(0, c), f.elev], [...F.P(uEnd, c), f.elev + H]);
  }
  // opening in the upper slab: wherever the headroom above the treads would be below 2.0 m
  const under = up ? (B.cons.ceiling.layers || []).reduce((q, l) => q + l[1], 0) : 0;
  const ceil = H - under, kHead = Math.max(0, Math.floor((ceil - STAIR_LIM.head) / rise));
  const voidR = type === 'U' ? F.rect(Math.min(uEnd, kHead * a), 0, F.L, F.Wd) : F.rect(Math.min(kHead, n - 1) * a, vA[0], uEnd, vA[1]);
  const sm = 2 * rise + a;
  const chk = { w: w >= STAIR_LIM.w, s: rise >= STAIR_LIM.s[0] && rise <= STAIR_LIM.s[1], a: a >= STAIR_LIM.a[0] && a <= STAIR_LIM.a[1], sm: sm >= STAIR_LIM.sm[0] && sm <= STAIR_LIM.sm[1],
    fit: type === 'U' ? D >= Math.min(w, 800) && uEnd >= -1 : uEnd <= F.L + 1, land: type === 'U' ? D >= w : true };
  // railings: free edges of the opening on the upper floor (not along walls, not the arrival)
  const rails = [];
  const onWall = (x, y) => B.rooms.some(r => r.floor === up.id && (((Math.abs(x - r.x0) < 3 || Math.abs(x - r.x1) < 3) && y >= r.y0 - 3 && y <= r.y1 + 3) || ((Math.abs(y - r.y0) < 3 || Math.abs(y - r.y1) < 3) && x >= r.x0 - 3 && x <= r.x1 + 3)));
  if (up) {
    const free = (x, y) => !onWall(x, y);
    const [x0, y0, x1, y1] = voidR, arr = type === 'U' ? F.rect(uEnd - 1, vB[0], uEnd + 1, vB[1]) : F.rect(uEnd - 1, vA[0], uEnd + 1, vA[1]);
    const edges = [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]];
    for (const [ax, ay, bx, by] of edges) {
      const N = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 10)); let run = null;
      for (let i = 0; i <= N; i++) {
        const x = ax + (bx - ax) * i / N, y = ay + (by - ay) * i / N;
        const onArr = x >= arr[0] - 1 && x <= arr[2] + 1 && y >= arr[1] - 1 && y <= arr[3] + 1;
        const ok = free(x, y) && !onArr;
        if (ok) { if (!run) run = [x, y, x, y]; else { run[2] = x; run[3] = y; } } else if (run) { if (Math.hypot(run[2] - run[0], run[3] - run[1]) > 60) rails.push(run); run = null; }
      }
      if (run && Math.hypot(run[2] - run[0], run[3] - run[1]) > 60) rails.push(run);
    }
  }
  return { s, f, up, H, n, n1, rise, a, w, sm, type, steps, landing, D, walk, voidR, rails, chk, ok: Object.values(chk).every(Boolean), frame: F, vA, vB, uEnd };
}
// openings of the slabs above each floor (stairs from the floor below)
function slabVoids(B) {
  const out = {};
  for (const s of B.stairs || []) { const g = stairGeom(B, s); if (g.up) (out[g.up.id] = out[g.up.id] || []).push(g.voidR); }
  return out;
}

// ---------------- windows as rescue routes, building class ----------------
// Clear opening of a window from its structural opening size; frame and sash take about 115 mm per side
// (typical turn-tilt window, approximate value: check with the window manufacturer).
const FRAME_DED = 230;
const windowClear = w => ({ w: Math.max(0, w.w - FRAME_DED), h: Math.max(0, w.h - FRAME_DED) });
const windowSill = w => (w.h > 1900 ? 0 : 900);
// MBO § 37 (5): windows serving as rescue routes: clear opening >= 0.90 m x 1.20 m, sill <= 1.20 m above the floor
const RESCUE = { w: 900, h: 1200, sill: 1200 };
function isRescueWindow(w) { const c = windowClear(w); return c.w >= RESCUE.w && c.h >= RESCUE.h && windowSill(w) <= RESCUE.sill; }
// MBO § 2 (3): building class from the height of the highest floor with rooms for living (above the mean ground level),
// the number of units and their total floor area (gross floor area of the floors is used here)
const LIVING_USES = ['living', 'kitchen', 'office', 'sleep', 'kid', 'other'];
function buildingClass(B, WL) {
  const fl = [...B.floors].sort((a, b) => a.elev - b.elev), ground = (B.site && Number.isFinite(B.site.ground)) ? B.site.ground : -250;
  const withLiving = fl.filter(f => B.rooms.some(r => r.floor === f.id && LIVING_USES.includes(r.use || 'other')));
  const top = withLiving[withLiving.length - 1] || fl[0];
  const h = top ? top.elev - ground : 0;
  const area = fl.reduce((s, f) => s + (WL && WL[f.id] ? rectsArea(WL[f.id].outer) : 0), 0);
  const ne = (B.site && B.site.units) || 1, free = !(B.site && B.site.detached === false);
  const gk = h <= 7000 && ne <= 2 && area <= 400 ? (free ? 1 : 2) : h <= 7000 ? 3 : h <= 13000 ? 4 : 5;
  return { gk, h, area, ne, free, top };
}

// ---------------- foundation, slabs and quantities ----------------
const MESHES = { Q188A: 3.02, Q257A: 4.11, Q335A: 5.24 }; // kg/m2, typical values of standard meshes
function buildingQuantities(B, G, WL) {
  const fl = [...B.floors].sort((a, b) => a.elev - b.elev), q = { mat: {}, walls: {}, concrete: 0, rebar: 0, slab: 0, strip: 0 };
  const addMat = (m, v) => { q.mat[m] = (q.mat[m] || 0) + v; };
  const meshKg = MESHES[B.found.mesh] || MESHES.Q188A;
  fl.forEach((f, idx) => {
    const L = WL[f.id]; if (!L) return;
    const h = f.height / 1000, rooms = B.rooms.filter(r => r.floor === f.id);
    let openExt = 0, openInt = 0;
    for (const r of rooms) for (const o of openingsOf(B, G, r)) { const a = o.w * (o.head - o.sill) / 1e6; if (o.ext) openExt += a; else openInt += a / 2; }
    const bandArea = L.ext.reduce((s, l) => s + rectsArea(l.rects), 0), extLen = bandArea / Math.max(0.01, L.T / 1000);
    const extArea = Math.max(0, extLen * h - openExt);
    q.walls.ext_wall = (q.walls.ext_wall || 0) + extArea;
    for (const l of L.ext) addMat(l.mat, rectsArea(l.rects) * h * (extArea / Math.max(0.01, extLen * h)));
    const coreA = rectsArea(L.intCore), coreT = (B.cons.int_wall.layers.reduce((a, l) => (l[1] > a ? l[1] : a), 0)) / 1000;
    const intArea = Math.max(0, coreA / Math.max(0.01, coreT) * h - openInt);
    q.walls.int_wall = (q.walls.int_wall || 0) + intArea;
    for (const [m, d] of B.cons.int_wall.layers) addMat(m, intArea * d / 1000);
    const slabA = rectsArea(grow(L.F, L.Ds));
    const cons = idx === 0 ? B.cons.floor_ground : B.cons.ceiling;
    const A = idx === 0 ? rectsArea(L.outer) : slabA;
    for (const [m, d] of cons.layers) { addMat(m, A * d / 1000); if (m === 'concrete') { q.concrete += A * d / 1000; q.rebar += 2 * A * meshKg; } }
    if (idx === 0) {
      q.slab = A;
      const stripDepth = Math.max(0, B.found.frost - consThickness(B.cons.floor_ground)) / 1000;
      const stripV = bandArea * stripDepth; q.strip = extLen; q.concrete += stripV; addMat('concrete', stripV);
      q.rebar += extLen * (4 * 0.888 + 0.395 * 1.6 * 4); // 4 bars d12 + stirrups d8 every 250 mm
    }
    if (idx === fl.length - 1) for (const [m, d] of B.cons.roof.layers) { addMat(m, slabA * d / 1000); if (m === 'concrete') { q.concrete += slabA * d / 1000; q.rebar += 2 * slabA * meshKg; } }
  });
  return q;
}


// Air flows (m3/h): mechanical supply/extract per room, overflow between neighbours (doors),
// connection between hall rooms of neighbouring floors (stairs), infiltration from outside.
function airflowNetwork(B, G) {
  const rooms = B.rooms, n = rooms.length, idx = {};
  rooms.forEach((r, i) => { idx[r.id] = i; });
  const mech = B.vent.system === 'mech';
  const q = rooms.map(r => (mech ? (r.sup || 0) - (r.ext || 0) : 0));
  const links = [];
  const viaDoors = (B.doors || []).length > 0;
  if (viaDoors) for (const r of rooms) for (const o of openingsOf(B, G, r)) if (o.kind === 'door' && o.to) links.push([idx[r.id], idx[o.to.id], 1]);
  for (const r of rooms) for (const nb of G[r.id].nb) {
    const j = idx[nb.id], i = idx[r.id];
    if (j <= i) continue;
    if (!viaDoors && nb.kind === 'wall' && nb.len >= 0.8) links.push([i, j, 1]);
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
      const aW = windowArea(B, r.id, s), aD = extDoorArea(B, r.id, s), aWall = Math.max(0, g.ext[s] * h - aW - aD);
      wall += aWall * U.ext_wall * dt; win += aW * uWin * dt + aD * (B.cons.door ? B.cons.door.u : 1.3) * dt; tb += (aWall + aW + aD) * dUtb * dt;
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
  // pipes in the floor build-up (up to 500 mm below the finished floor) belong to the storey above
  const fl = [...B.floors].sort((a, b) => a.elev - b.elev).find(f => z >= f.elev - 500 && z < f.elev + f.height - 500) || null;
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
    for (const s of SIDES) { const aW = windowArea(B, r.id, s), aD = extDoorArea(B, r.id, s); hWin += aW * HL.uWin + aD * (B.cons.door ? B.cons.door.u : 1.3); solA[s] = aW; hOpq += Math.max(0, g.ext[s] * h - aW - aD) * U.ext_wall + (g.ext[s] * h) * 0.05; }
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
  B.floors = [{ id: 'F0', name: names.eg, elev: 0, height: 2875 }, { id: 'F1', name: names.og, elev: 2875, height: 2875 }];
  const R = (id, floor, name, x0, y0, x1, y1, ti, role, sup, ext) => B.rooms.push({ id, floor, name, x0, y0, x1, y1, ti, role, sup, ext });
  R('R1', 'F0', names.living, 0, 0, 6800, 3900, 20, 'supply', 0, 0);
  R('R2', 'F0', names.kitchen, 6935, 0, 12000, 3900, 20, 'extract', 0, 45);
  R('R3', 'F0', names.office, 0, 4035, 3865, 9000, 20, 'supply', 0, 0);
  R('R4', 'F0', names.hall, 4000, 4035, 8000, 9000, 18, 'hall', 0, 0);
  R('R5', 'F0', names.wc, 8135, 4035, 12000, 6465, 20, 'extract', 0, 25);
  R('R6', 'F0', names.tech, 8135, 6600, 12000, 9000, 15, 'none', 0, 0);
  R('R7', 'F1', names.sleep, 0, 0, 5865, 3900, 20, 'supply', 0, 0);
  R('R8', 'F1', names.kid1, 6000, 0, 12000, 3900, 20, 'supply', 0, 0);
  R('R9', 'F1', names.kid2, 0, 4035, 3865, 9000, 20, 'supply', 0, 0);
  R('R10', 'F1', names.hall, 4000, 4035, 8000, 9000, 18, 'hall', 0, 0);
  R('R11', 'F1', names.bath, 8135, 4035, 12000, 9000, 24, 'extract', 0, 45);
  balanceSupply(B);
  // use of the rooms (room stamps, smoke alarms, rescue routes) and floor finish
  const USE = { R1: ['living', 'parkett'], R2: ['kitchen', 'fliesen'], R3: ['office', 'parkett'], R4: ['hall', 'fliesen'], R5: ['wc', 'fliesen'], R6: ['tech', 'fliesen'],
    R7: ['sleep', 'parkett'], R8: ['kid', 'parkett'], R9: ['kid', 'parkett'], R10: ['hall', 'parkett'], R11: ['bath', 'fliesen'] };
  for (const r of B.rooms) [r.use, r.finish] = USE[r.id];
  const W = (room, side, w, h, pos) => B.windows.push(Object.assign({ id: 'W' + (B.windows.length + 1), room, side, w, h }, pos != null ? { pos } : {}));
  // upper floor bedrooms: 1.51 m high windows give the clear opening of a rescue window (>= 0.90 x 1.20 m)
  W('R1', 'S', 2010, 2135); W('R1', 'S', 2010, 2135); W('R1', 'W', 1260, 1385); W('R2', 'S', 1260, 1385); W('R2', 'E', 885, 1135);
  W('R3', 'W', 1260, 1385); W('R3', 'N', 885, 1135); W('R5', 'E', 635, 885); W('R6', 'N', 635, 635);
  W('R7', 'S', 1510, 1510); W('R7', 'W', 885, 1135); W('R8', 'S', 1510, 1510); W('R8', 'E', 885, 1135);
  W('R9', 'W', 1260, 1510); W('R9', 'N', 885, 1135); W('R10', 'N', 885, 1135, 2600); W('R11', 'E', 885, 1135);
  const D = (room, side, pos, w, h, kind = 'door') => B.doors.push({ id: 'D' + (B.doors.length + 1), room, side, pos, w, h, kind });
  D('R1', 'N', 5000, 885, 2135); D('R2', 'N', 600, 885, 2135); D('R3', 'E', 1500, 885, 2135); D('R5', 'W', 1200, 760, 2135);
  D('R6', 'W', 1200, 885, 2135); D('R4', 'N', 2600, 1135, 2135, 'front');
  // half-turn stair with an intermediate landing in the hall (16 risers 179.7 mm, going 260 mm, width 870 mm)
  B.stairs = [{ id: 'T1', floor: 'F0', type: 'U', x0: 4000, y0: 6280, x1: 5800, y1: 9000, open: 'S', first: 'L', w: 870, going: 260, n: 16 }];
  D('R7', 'N', 4800, 885, 2135); D('R8', 'N', 1200, 885, 2135); D('R9', 'E', 1500, 885, 2135); D('R11', 'W', 1500, 885, 2135);
  // sanitary fixtures; rot = direction of the back side: 0 south (wall at lower y), 90 east, 180 north, 270 west
  const X = (room, type, x, y, rot = 0) => B.fixtures.push({ id: 'S' + (B.fixtures.length + 1), type, room, x, y, rot });
  // wall-hung WC and basins sit in front of a pre-wall installation (Vorwand), the others against the wall
  X('R5', 'wc', 9100, 4515); X('R5', 'hwb', 10300, 4395);
  X('R2', 'sp', 9000, 3590, 180); X('R2', 'gs', 9800, 3590, 180);
  X('R6', 'wm', 8750, 6910);
  X('R11', 'wc', 9100, 4515); X('R11', 'wt', 10100, 4470); X('R11', 'du', 11540, 4495); X('R11', 'bw', 8520, 7850, 270);
  B.equip = { persons: 4, gen: 'hp', meter: { x: 11650, y: 8880 }, store: { x: 11380, y: 7250 }, buffer: { x: 10700, y: 6950 }, mag: { x: 9700, y: 6780 },
    unit: { x: 10000, y: 8680 }, shaft: { x: 8400, y: 4170 }, vshaft: { x: 7700, y: 8550 }, exit: { x: 10500, y: 9000 }, outdoor: { x: 13250, y: 7600 },
    entry: { x: 11150, y: 9000 }, board: { x: 8215, y: 8600 } };
  return B;
}
// Heating network of the sample house: pipes in the floor build-up, radiators, a riser to the upper floor
function demoNetwork(n) {
  const nodes = {}, segs = {};
  const N = (id, x, y, z, kind = 'junction', extra = {}) => { nodes[id] = Object.assign({ id, x, y, z, kind, name: '', demand_w: 0, dp_fixed_pa: 0, source_dp_pa: 0, auto: true }, extra); };
  const T = (id, x, y, z, room) => N(id, x, y, z, 'terminal', { name: n.hk + ' ' + room, demand_w: 1000, dp_fixed_pa: 3000 });
  // pipes lie on the raw slab in the levelling layer of the floor build-up (Fußbodenaufbau), 20 mm above the slab;
  // they keep out of the stair and of the opening in the upper slab; radiators are connected from the wall behind them
  const EG = -155, OG = 2690;
  N('N1', 10000, 7800, EG, 'source', { name: n.src, source_dp_pa: 5000 });
  [['N2', 7400, 7800], ['N10', 7400, 6480], ['N3', 7400, 5200], ['N4', 7400, 4300], ['N5', 4200, 4300], ['N6', 4200, 5300], ['N30', 600, 5300], ['N7', 7400, 2000], ['N8', 9400, 2000], ['N9', 2500, 2000]]
    .forEach(([id, x, y]) => N(id, x, y, EG));
  T('N11', 7700, 6480, EG, n.hallEG); T('N12', 11750, 5200, EG, n.wc); T('N13', 9400, 250, EG, n.kitchen);
  T('N14', 2500, 250, EG, n.living); T('N15', 600, 6500, EG, n.office);
  [['N16', 4200, 4300], ['N17', 4200, 2000], ['N18', 4200, 5200], ['N31', 600, 5200], ['N19', 6600, 5200], ['N20', 3000, 2000], ['N21', 9000, 2000], ['N27', 7200, 5200], ['N28', 7200, 8800], ['N29', 11750, 8800]]
    .forEach(([id, x, y]) => N(id, x, y, OG));
  T('N22', 3000, 250, OG, n.sleep); T('N23', 9000, 250, OG, n.kid1); T('N24', 600, 6500, OG, n.kid2);
  T('N25', 11750, 6500, OG, n.bath); T('N26', 6600, 8700, OG, n.hallOG);
  // the bath radiator is fed along the north side so that the bath drains in the floor build-up stay free of crossings
  [['N1', 'N2'], ['N2', 'N10'], ['N10', 'N11'], ['N10', 'N3'], ['N3', 'N12'], ['N3', 'N4'], ['N4', 'N7'], ['N7', 'N8'], ['N8', 'N13'], ['N7', 'N9'], ['N9', 'N14'],
    ['N4', 'N5'], ['N5', 'N6'], ['N6', 'N30'], ['N30', 'N15'], ['N5', 'N16'], ['N16', 'N17'], ['N17', 'N20'], ['N20', 'N22'], ['N17', 'N21'], ['N21', 'N23'],
    ['N16', 'N18'], ['N18', 'N31'], ['N31', 'N24'], ['N18', 'N19'], ['N19', 'N26'], ['N19', 'N27'], ['N27', 'N28'], ['N28', 'N29'], ['N29', 'N25']].forEach(([a, b], i) => {
    const id = 'L' + (i + 1); segs[id] = { id, a, b, material: 'copper', size: null, zeta_extra: 0, system: 'HEATING' };
  });
  return { nodes, segs };
}
// Distribute the total extract air over the supply rooms by floor area (balanced system)
function balanceSupply(B) {
  if (B.vent.kind === 'use') { ventApply(B); return; } // other buildings: every room by persons and area
  const ext = B.rooms.reduce((s, r) => s + (r.role === 'extract' ? r.ext || 0 : 0), 0);
  const sup = B.rooms.filter(r => r.role === 'supply'), A = sup.reduce((s, r) => s + (r.x1 - r.x0) * (r.y1 - r.y0), 0);
  for (const r of B.rooms) { if (r.role !== 'supply') r.sup = 0; if (r.role !== 'extract') r.ext = 0; }
  for (const r of sup) r.sup = Math.round(ext * (r.x1 - r.x0) * (r.y1 - r.y0) / A);
}

if (typeof module !== 'undefined') {
  module.exports = { MATERIALS, CONS_KINDS, DEFAULT_CONSTRUCTIONS, DEFAULT_BUILDING, SITES, consU, consKappa, buildingGeometry,
    windowArea, airflowNetwork, roomHeatLoads, roomAt, simulate, solarProfile, demoBuilding, demoNetwork, balanceSupply,
    openingsOf, neighbourAt, floorFootprint, wallLayout, buildingQuantities, consThickness, rectsArea, grow, MESHES,
    DEFAULT_SITE, STAIR_LIM, stairFrame, stairGeom, slabVoids, FRAME_DED, windowClear, windowSill, RESCUE, isRescueWindow, LIVING_USES, buildingClass };
}
