// ===================== design heat load of the rooms of an imported model (after DIN EN 12831-1, standard case) =====================
// Room by room: outside walls, windows, doors, roof, ground, neighbours of another temperature, thermal bridges, air.
// Geometry and U-values come from the architect's model; what the file does not hold is taken from the project and shown as such.
const HEAT_DOOR_U = 1.3, HEAT_G1 = 1.45, HEAT_AIR = 0.34; // W/(m²K); correction for the yearly swing of the ground; Wh/(m³K)

/** what lies behind every wall of a room: { roomId: [{ to: 'out' | roomId | 'void', el, len, runs }] }, lengths in m, inside dimensions */
function heatEdges(a) {
  const inside = (p, x, y) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > y) !== (p[j + 1] > y) && x < (p[j] - p[i]) * (y - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
  const box = p => { const b = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < p.length; i += 2) { b[0] = Math.min(b[0], p[i]); b[1] = Math.min(b[1], p[i + 1]); b[2] = Math.max(b[2], p[i]); b[3] = Math.max(b[3], p[i + 1]); } return b; }, out = {};
  a.levels.forEach((l, k) => {
    const R = a.rooms.filter(r => r.lv === k).map(r => ({ r, p: r.poly, b: box(r.poly) })), W = l.wall.map((p, i) => ({ el: (l.wallE || [])[i], p, b: box(p) })), at = (L, x, y) => { for (const q of L) if (x >= q.b[0] && x <= q.b[2] && y >= q.b[1] && y <= q.b[3] && inside(q.p, x, y)) return q; return null; };
    for (const { r, p } of R) {
      let s2 = 0; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; s2 += p[i] * p[j + 1] - p[j] * p[i + 1]; } const sg = s2 > 0 ? 1 : -1, acc = new Map(); let prev = null;
      for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length, dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], L = Math.hypot(dx, dy); if (L < 60) continue; prev = null; const ux = dx / L, uy = dy / L, nx = uy * sg, ny = -ux * sg, n = Math.max(1, Math.round(L / 150));
        for (let s = 0; s < n; s++) { const x = p[i] + ux * L * (s + 0.5) / n, y = p[i + 1] + uy * L * (s + 0.5) / n; let to = 'out', el = -1; for (let d = 40; d <= 1500; d += 40) { const X = x + nx * d, Y = y + ny * d; if (el < 0) { const w = at(W, X, Y); if (w && w.el != null) el = w.el; } const q = at(R, X, Y); if (q && q.r !== r) { to = d <= 760 ? q.r.id : 'void'; break; } if (q && q.r === r && d > 80) { to = 'void'; break; } }
          const key = to + '|' + el; let g = acc.get(key); if (!g) acc.set(key, g = { to, el, len: 0, runs: 0 }); g.len += L / n / 1000; if (to === 'out' && prev !== 'out') g.runs++; prev = to; } }
      out[r.id] = [...acc.values()]; }
  });
  return out;
}
/** U-values of the model: walls by element, floor and roof from the best layer the file gives a value for */
function heatModelU(a) {
  const u = e => { const v = e && e.p && e.p.ThermalTransmittance; return typeof v === 'number' && v > 0.04 && v < 3.5 ? v : null; }, best = L => L.reduce((m, e) => { const v = u(e); return v != null && (m == null || v < m) ? v : m; }, null), els = a.els || [], T = a.levels[a.levels.length - 1];
  return { of: i => u(els[i]), floor: best(els.filter(e => e.k === 'slab' && e.z[1] <= a.levels[0].elev + 60 && e.z[1] > a.levels[0].elev - 900 && e.s[0] > 5000)), roof: best(els.filter(e => (e.k === 'roof' || e.k === 'slab') && e.z[0] > T.elev + 2000 && e.s[0] > 5000)) };
}
/** rooms: [{ id, lv, A, V, ti, q, wet, mech }]; c: { te, tm, uWall, uWin, uDoor, uFloor, uRoof, uInner, dU, nInf, hr, reheat } */
function heatRooms(a, edges, rooms, c) {
  const M = c.model ? heatModelU(a) : { of: () => null, floor: null, roof: null }, by = Object.fromEntries(rooms.map(r => [r.id, r])), top = a.levels.length - 1, out = {};
  for (const r of rooms) {
    const L = [], H = a.levels[r.lv].height / 1000, dT = r.ti - c.te, add = (k, A, U, dt, o = {}) => { if (A > 0.005 && Math.abs(dt) > 0.05) L.push({ k, A, U, dT: dt, W: A * U * dt, ...o }); }, ops = a.openings.map((o, i) => ({ ...o, i })).filter(o => o.ext && o.r.includes(r.id));
    const oA = ops.map(o => ({ o, A: o.w * (o.head - o.sill) / 1e6 })), open = oA.reduce((s, q) => s + q.A, 0), E = edges[r.id] || [], ext = E.filter(e => e.to === 'out'), gross = ext.reduce((s, e) => s + (e.len + e.runs * 0.26) * H, 0), net = Math.max(0, gross - open), g = new Map();
    // the wall without its openings, by wall type; outside dimensions: half an inner wall is added at both ends of a stretch
    const known = ext.filter(e => e.el >= 0), kl = known.reduce((s, e) => s + e.len, 0), tl = ext.reduce((s, e) => s + e.len, 0), gA = gross ? net / gross : 0;
    for (const e of kl > 0 ? known.map(e => ({ ...e, A: gross * e.len / kl })) : ext.map(e => ({ ...e, A: gross * e.len / tl }))) { const m = M.of(e.el), U = m ?? c.uWall, n = e.el >= 0 && a.els && a.els[e.el] ? a.els[e.el].n : '', key = n + U; let q = g.get(key); if (!q) g.set(key, q = { A: 0, U, n, src: m != null }); q.A += e.A * gA; }
    for (const q of g.values()) add('wall', q.A, q.U, dT, { n: q.n, src: q.src });
    const w = oA.filter(q => q.o.k !== 'door').reduce((s, q) => s + q.A, 0), d = open - w; add('win', w, c.uWin, dT); add('door', d, c.uDoor, dT);
    if (r.lv === top) add('roof', r.A, M.roof ?? c.uRoof, dT, { src: M.roof != null });
    if (r.lv === 0) { const dt = Math.max(0, r.ti - c.tm); if (dt) L.push({ k: 'ground', A: r.A, U: M.floor ?? c.uFloor, dT: dt, f: HEAT_G1, W: r.A * (M.floor ?? c.uFloor) * dt * HEAT_G1, src: M.floor != null }); }
    add('tb', Math.max(gross, open) + (r.lv === top ? r.A : 0), c.dU, dT);
    // neighbours: only temperature differences of 4 K and more
    const nb = new Map(); for (const e of E) { const q = by[e.to]; if (!q || Math.abs(r.ti - q.ti) < 4) continue; nb.set(e.to, (nb.get(e.to) || 0) + e.len); } for (const [id, len] of nb) add('adj', len * Math.min(H, 3), c.uInner, r.ti - by[id].ti, { room: id });
    const air = (k, q, dt) => { if (q > 0 && dt > 0.05) L.push({ k, q, dT: dt, W: HEAT_AIR * q * dt }); };
    air('inf', c.nInf * r.V, dT);
    if (r.wet) air('over', r.q, Math.max(0, r.ti - Math.min(20, r.ti))); else if (r.mech) { const ts = c.te + c.hr * ((r.own ? r.ti : Math.min(20, r.ti)) - c.te); // own unit: the air of the room itself gives its heat back
      air('mech', r.q, r.ti - ts); } else air('free', Math.max(r.q, 0.5 * r.V), dT);
    if (c.reheat > 0 && !['store', 'tech'].includes(r.use)) L.push({ k: 'reheat', A: r.A, U: c.reheat, dT: null, W: r.A * c.reheat });
    const S = ks => L.filter(q => ks.includes(q.k)).reduce((s, q) => s + q.W, 0); out[r.id] = { lines: L, T: S(['wall', 'win', 'door', 'roof', 'ground', 'tb', 'adj']), V: S(['inf', 'over', 'mech', 'free']), RH: S(['reheat']), total: Math.max(0, L.reduce((s, q) => s + q.W, 0)) };
  }
  return out;
}
if (typeof module !== 'undefined') module.exports = { heatEdges, heatModelU, heatRooms, HEAT_DOOR_U };
