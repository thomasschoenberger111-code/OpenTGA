// ===================================================================
// Co-Planer planning helpers (pure functions, no DOM, node-testable)
//   * detectorLayout  - smoke detectors per room by monitored area and distance
//                       (DIN 14676-1 for homes; area/distance editable for fire alarm
//                       systems), corridor rule 15 m / 7.5 m
//   * captureRegion   - room from an imported DXF plan: the closed area around a click,
//                       door openings bridged up to a given width
//   * phasePlan       - distribution board: RCD groups, phase L1/L2/L3 per circuit,
//                       design current and phase balance
//   * alignSnap       - tracking lines: align a point with distant reference points
//   * gaebX83         - bill of quantities as GAEB DA XML 3.3, phase 83 (invitation to tender)
// ===================================================================

// ---------------- smoke detectors ----------------
const DETECTOR_RULES = {
  // homes: one alarm watches up to 60 m² (DIN 14676-1), a corridor alarm covers 7.5 m to each side
  rwm: { amax: 60e6, dh: 7500, corridorW: 3000, corridorStep: 15000, wall: 500 },
  // fire alarm system: values of the project (default = common table values, check against DIN VDE 0833-2)
  bma: { amax: 80e6, dh: 6700, corridorW: 3000, corridorStep: 15000, wall: 500 },
};

/** Detector positions for a rectangular room r = {x0,y0,x1,y1} (mm).
 *  Corridors (width <= corridorW and long) get detectors on the axis at most corridorStep
 *  apart and corridorStep/2 from the ends; rooms a grid with n >= A/amax and every point
 *  of the ceiling within dh of a detector (cell half-diagonal <= dh). */
function detectorLayout(r, rule) {
  const R = Object.assign({}, DETECTOR_RULES.rwm, rule || {});
  const Lx = r.x1 - r.x0, Ly = r.y1 - r.y0, A = Lx * Ly, W = Math.min(Lx, Ly), L = Math.max(Lx, Ly);
  const corridor = W <= R.corridorW && L > 2 * W && L > R.corridorStep / 2;
  let nx, ny;
  if (corridor) {
    const n = Math.max(1, Math.ceil(L / R.corridorStep));
    nx = Lx >= Ly ? n : 1; ny = Lx >= Ly ? 1 : n;
  } else {
    const s = R.dh * Math.SQRT2;              // square cell inscribed in the circle of radius dh
    nx = Math.max(1, Math.ceil(Lx / s)); ny = Math.max(1, Math.ceil(Ly / s));
    const need = Math.max(1, Math.ceil(A / R.amax - 1e-9));
    while (nx * ny < need) { if (Lx / nx >= Ly / ny) nx++; else ny++; }
  }
  const dx = Lx / nx, dy = Ly / ny, pts = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) pts.push({ x: r.x0 + dx * (i + 0.5), y: r.y0 + dy * (j + 0.5) });
  // farthest ceiling point from its detector (corner of a cell); corridors are checked along the axis
  const reach = corridor ? Math.max(dx, dy) / 2 : Math.hypot(dx / 2, dy / 2);
  const ok = corridor ? reach <= R.corridorStep / 2 + 1 && W <= R.corridorW : reach <= R.dh + 1 && A / (nx * ny) <= R.amax + 1;
  return { pts, nx, ny, dx, dy, corridor, A, area_each: A / (nx * ny), reach, ok, rule: R };
}

// ---------------- room capture from a DXF plan ----------------
/** polys: underlay polylines [[x,y,x,y,...],...] in mm. Returns the axis-parallel rectangle of the
 *  closed area around (px,py). Gaps (door openings) up to 2*gap mm are bridged: the area is filled
 *  only where the distance to the nearest line is > gap, then grown back by gap. */
function captureRegion(polys, px, py, opts) {
  const o = Object.assign({ cell: 50, gap: 550, win: 24000, maxWin: 60000 }, opts || {});
  for (let win = o.win; win <= o.maxWin; win *= 2) {
    const res = fillWindow(polys, px, py, win, o);
    if (res.reason !== 'open') return res;
  }
  return { ok: false, reason: 'open' };
}
function fillWindow(polys, px, py, win, o) {
  const c = o.cell, n = Math.ceil(win / c), x0 = px - (n * c) / 2, y0 = py - (n * c) / 2, N = n * n;
  const wall = new Uint8Array(N);
  const cellOf = (x, y) => [Math.floor((x - x0) / c), Math.floor((y - y0) / c)];
  // rasterise every line piece that touches the window (sampled at a quarter cell: no gaps)
  for (const a of polys) for (let k = 2; k < a.length; k += 2) {
    const ax = a[k - 2], ay = a[k - 1], bx = a[k], by = a[k + 1];
    if (Math.max(ax, bx) < x0 || Math.min(ax, bx) > x0 + n * c || Math.max(ay, by) < y0 || Math.min(ay, by) > y0 + n * c) continue;
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (c / 4)));
    for (let s = 0; s <= steps; s++) {
      const [i, j] = cellOf(ax + (bx - ax) * s / steps, ay + (by - ay) * s / steps);
      if (i >= 0 && j >= 0 && i < n && j < n) wall[j * n + i] = 1;
    }
  }
  const [ci, cj] = cellOf(px, py);
  if (wall[cj * n + ci]) return { ok: false, reason: 'onwall' };
  // chamfer distance to the nearest line (3-4 metric, in cells * 3)
  const INF = 1e9, d = new Float64Array(N).fill(INF);
  for (let k = 0; k < N; k++) if (wall[k]) d[k] = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i; let v = d[k];
    if (i > 0) v = Math.min(v, d[k - 1] + 3);
    if (j > 0) { v = Math.min(v, d[k - n] + 3); if (i > 0) v = Math.min(v, d[k - n - 1] + 4); if (i < n - 1) v = Math.min(v, d[k - n + 1] + 4); }
    d[k] = v;
  }
  for (let j = n - 1; j >= 0; j--) for (let i = n - 1; i >= 0; i--) {
    const k = j * n + i; let v = d[k];
    if (i < n - 1) v = Math.min(v, d[k + 1] + 3);
    if (j < n - 1) { v = Math.min(v, d[k + n] + 3); if (i < n - 1) v = Math.min(v, d[k + n + 1] + 4); if (i > 0) v = Math.min(v, d[k + n - 1] + 4); }
    d[k] = v;
  }
  const g = (o.gap / c) * 3;                  // gap in chamfer units
  if (d[cj * n + ci] <= g) return { ok: false, reason: 'narrow' };
  // flood fill of the core (farther than gap from every line)
  const core = new Uint8Array(N), st = [cj * n + ci]; core[st[0]] = 1;
  let touches = false;
  while (st.length) {
    const k = st.pop(), i = k % n, j = (k - i) / n;
    if (i === 0 || j === 0 || i === n - 1 || j === n - 1) { touches = true; break; }
    for (const q of [k - 1, k + 1, k - n, k + n]) if (!core[q] && d[q] > g) { core[q] = 1; st.push(q); }
  }
  if (touches) return { ok: false, reason: 'open' };
  // grow back by gap inside the lines: cells within gap of the core that are not lines
  const dc = new Float64Array(N).fill(INF);
  for (let k = 0; k < N; k++) if (core[k]) dc[k] = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i; if (wall[k]) continue; let v = dc[k];
    if (i > 0 && !wall[k - 1]) v = Math.min(v, dc[k - 1] + 3);
    if (j > 0 && !wall[k - n]) v = Math.min(v, dc[k - n] + 3);
    dc[k] = v;
  }
  for (let j = n - 1; j >= 0; j--) for (let i = n - 1; i >= 0; i--) {
    const k = j * n + i; if (wall[k]) continue; let v = dc[k];
    if (i < n - 1 && !wall[k + 1]) v = Math.min(v, dc[k + 1] + 3);
    if (j < n - 1 && !wall[k + n]) v = Math.min(v, dc[k + n] + 3);
    dc[k] = v;
  }
  const inR = new Uint8Array(N), colN = new Int32Array(n), rowN = new Int32Array(n);
  for (let k = 0; k < N; k++) if (!wall[k] && dc[k] <= g + 3) { inR[k] = 1; colN[k % n]++; rowN[(k - (k % n)) / n]++; }
  // columns/rows that hold less than half of the fullest one are door openings or niches: cut them off
  const cmax = Math.max(...colN), rmax = Math.max(...rowN);
  let bi0 = 0, bi1 = n - 1, bj0 = 0, bj1 = n - 1;
  while (bi0 < n && colN[bi0] < cmax / 2) bi0++;
  while (bi1 > 0 && colN[bi1] < cmax / 2) bi1--;
  while (bj0 < n && rowN[bj0] < rmax / 2) bj0++;
  while (bj1 > 0 && rowN[bj1] < rmax / 2) bj1--;
  if (bi1 < bi0 || bj1 < bj0) return { ok: false, reason: 'narrow' };
  let cnt = 0;
  for (let j = bj0; j <= bj1; j++) for (let i = bi0; i <= bi1; i++) cnt += inR[j * n + i];
  const rect = { x0: x0 + bi0 * c, y0: y0 + bj0 * c, x1: x0 + (bi1 + 1) * c, y1: y0 + (bj1 + 1) * c };
  // move every edge onto the plan line next to it (the raster is only 50 mm fine)
  const near = (vert, v, lo, hi, out) => {
    let best = null;
    for (const a of polys) for (let k = 2; k < a.length; k += 2) {
      const ax = a[k - 2], ay = a[k - 1], bx = a[k], by = a[k + 1];
      if (vert ? Math.abs(ax - bx) > 1 : Math.abs(ay - by) > 1) continue;
      const pos = vert ? ax : ay, s0 = Math.min(vert ? ay : ax, vert ? by : bx), s1 = Math.max(vert ? ay : ax, vert ? by : bx);
      if (s1 < lo || s0 > hi) continue;
      const dd = (pos - v) * out;              // >= -c: the line lies at or just beyond the raster edge
      if (dd >= -c * 0.6 && dd <= c * 1.6 && (best == null || Math.abs(pos - v) < Math.abs(best - v))) best = pos;
    }
    return best == null ? v : best;
  };
  const r0 = { ...rect };
  rect.x0 = near(true, r0.x0, r0.y0, r0.y1, -1); rect.x1 = near(true, r0.x1, r0.y0, r0.y1, 1);
  rect.y0 = near(false, r0.y0, r0.x0, r0.x1, -1); rect.y1 = near(false, r0.y1, r0.x0, r0.x1, 1);
  const snap = v => Math.round(v / 5) * 5;
  for (const k of ['x0', 'y0', 'x1', 'y1']) rect[k] = snap(rect[k]);
  const fill = cnt / ((bi1 - bi0 + 1) * (bj1 - bj0 + 1));
  return { ok: true, ...rect, fill, rect: fill >= 0.85, reason: fill >= 0.85 ? '' : 'notrect' };
}

/** Name and use of a captured room from the plan texts inside it ("Bad", "Schlafen 1.04", "NGF 12,3 m²"). */
const USE_WORDS = [
  ['sleep', /schlaf|sleep|bedroom|спальн/i], ['kid', /kind|child|kids|детск/i], ['bath', /bad\b|bath|dusch|ванн/i],
  ['wc', /\bwc\b|toilet|gäste|туалет/i], ['kitchen', /küche|kueche|kitchen|кухн/i], ['hall', /flur|diele|corridor|hall|treppe|коридор|прихож/i],
  ['living', /wohn|living|гостин/i], ['office', /büro|buero|arbeit|office|кабинет/i], ['tech', /technik|hwr|heiz|hausanschl|tech|котельн/i],
  ['store', /abstell|lager|vorrat|store|кладов/i],
];
function roomFromTexts(texts, r) {
  const inside = (texts || []).filter(q => q[0] > r.x0 && q[0] < r.x1 && q[1] > r.y0 && q[1] < r.y1).map(q => String(q[3]).trim());
  const words = inside.filter(s => /[A-Za-zÄÖÜäöüА-Яа-я]{2}/.test(s) && !/^(ngf|bgf|nrf|bf|u|lh|f|h)\b|m²|m2\b|^\d/i.test(s));
  const name = words[0] || '';
  const use = (USE_WORDS.find(([, rx]) => rx.test(name)) || [null])[0];
  return { name, use };
}

// ---------------- distribution board: RCD groups and phases ----------------
// design load per circuit type: sockets 200 VA per outlet, lighting 60 W per outlet, fixed appliances
const CIRCUIT_LOAD = { socket: 200, light: 60, outdoor: 200, appliance: 2300, boiler: 150, cooker: 8000, heatpump: 4500 };
/** circuits: [{id,type,mcb,phases,points,L,A,du}] -> { groups, rows, phases, imax } */
function phasePlan(circuits) {
  const rows = circuits.map(c => {
    const n = (c.points || []).length;
    const per = CIRCUIT_LOAD[c.type] ?? 200;
    const kva = ['socket', 'light', 'outdoor'].includes(c.type) ? per * Math.max(1, n) : c.type === 'appliance' && /KWL/.test(c.id) ? 150 : per;
    const In = parseInt(String(c.mcb).replace(/^\d+x/, '').replace(/\D/g, ''), 10) || 16;
    const ib = c.phases === 3 ? kva / (Math.sqrt(3) * 400) : kva / 230;
    return { id: c.id, type: c.type, mcb: c.mcb, In, phases: c.phases, p_va: kva, ib: Math.min(ib, In), n, L: c.L || 0, A: c.A, du: c.du, cable: c.cable, room: c.room, floor: c.floor };
  });
  // RCDs: the heat pump on its own, all other circuits in groups of at most six (DIN 18015-1, VDE 0100-410)
  const groups = [], one = rows.filter(r => r.type !== 'heatpump'), hp = rows.filter(r => r.type === 'heatpump');
  for (let i = 0; i < one.length; i += 6) groups.push({ id: 'FI' + (groups.length + 1), kind: '40 A / 30 mA, Typ A', rows: one.slice(i, i + 6) });
  for (const r of hp) groups.push({ id: 'FI' + (groups.length + 1), kind: '40 A / 30 mA, Typ B', rows: [r] });
  // phases: three-phase circuits on L1-L3, single-phase ones on the least loaded phase (largest first)
  const ph = { L1: 0, L2: 0, L3: 0 };
  for (const r of rows.filter(q => q.phases === 3)) { r.phase = 'L1-L3'; ph.L1 += r.ib; ph.L2 += r.ib; ph.L3 += r.ib; }
  for (const r of rows.filter(q => q.phases !== 3).sort((a, b) => b.ib - a.ib || a.id.localeCompare(b.id))) {
    const k = Object.keys(ph).sort((a, b) => ph[a] - ph[b] || a.localeCompare(b))[0]; r.phase = k; ph[k] += r.ib;
  }
  const vals = Object.values(ph), imax = Math.max(...vals), imin = Math.min(...vals);
  return { groups, rows, phases: ph, imax, unbalance: imax > 0 ? (imax - imin) / imax : 0 };
}

// ---------------- tracking lines ----------------
/** Snap (x,y) to the x of a reference point vertically above/below it and/or the y of one
 *  beside it, if within tol (mm). refs: [{x,y}]. Returns {x,y,gx,gy} with the guide sources. */
function alignSnap(x, y, refs, tol) {
  let bx = null, by = null, dxb = tol, dyb = tol;
  for (const p of refs) {
    const dx = Math.abs(p.x - x), dy = Math.abs(p.y - y);
    if (dx < dxb && dy > tol) { dxb = dx; bx = p; }
    if (dy < dyb && dx > tol) { dyb = dy; by = p; }
  }
  return { x: bx ? bx.x : x, y: by ? by.y : y, gx: bx, gy: by };
}

// ---------------- GAEB DA XML 3.3, X83 ----------------
const xmlEsc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const gaebTxt = s => `<p><span>${xmlEsc(s)}</span></p>`;
/** lots: [{title, items:[{short, long, qty, unit}]}]; info: {name, label, date, time, prog} */
function gaebX83(info, lots) {
  const ns = 'http://www.gaeb.de/GAEB_DA_XML/DA83/3.3';
  let id = 0; const nid = p => `${p}${++id}`;
  const q3 = v => (Math.round(v * 1000) / 1000).toFixed(3);
  const out = [];
  out.push('<?xml version="1.0" encoding="UTF-8"?>');
  out.push(`<GAEB xmlns="${ns}">`);
  out.push(`<GAEBInfo><Version>3.3</Version><VersDate>2021-05</VersDate><Date>${xmlEsc(info.date)}</Date><Time>${xmlEsc(info.time || '00:00:00')}</Time><ProgSystem>Co-Planer</ProgSystem><ProgName>${xmlEsc(info.prog || 'Co-Planer')}</ProgName></GAEBInfo>`);
  out.push(`<PrjInfo><NamePrj>${xmlEsc(info.name)}</NamePrj><LblPrj>${xmlEsc(info.label || info.name)}</LblPrj><Cur>EUR</Cur><CurLbl>Euro</CurLbl></PrjInfo>`);
  out.push('<Award><DP>83</DP><AwardInfo><Cur>EUR</Cur><CurLbl>Euro</CurLbl></AwardInfo>');
  out.push(`<BoQ ID="${nid('BOQ')}"><BoQInfo><Name>${xmlEsc((info.label || info.name).slice(0, 20))}</Name><LblTx>${gaebTxt(info.label || info.name)}</LblTx>`
    + '<BoQBkdn><Type>BoQLevel</Type><Length>2</Length><Num>Yes</Num></BoQBkdn><BoQBkdn><Type>Item</Type><Length>4</Length><Num>Yes</Num></BoQBkdn></BoQInfo><BoQBody>');
  lots.filter(l => l.items.length).forEach((l, li) => {
    out.push(`<BoQCtgy ID="${nid('C')}" RNoPart="${String(li + 1).padStart(2, '0')}"><LblTx>${gaebTxt(l.title)}</LblTx><BoQBody><Itemlist>`);
    l.items.forEach((it, ii) => {
      out.push(`<Item ID="${nid('I')}" RNoPart="${String((ii + 1) * 10).padStart(4, '0')}"><Qty>${q3(it.qty)}</Qty><QU>${xmlEsc(it.unit)}</QU>`
        + `<Description><CompleteText><DetailTxt><Text>${(it.long || it.short).split('\n').map(gaebTxt).join('')}</Text></DetailTxt>`
        + `<OutlineText><OutlTxt><TextOutlTxt>${gaebTxt(it.short.slice(0, 70))}</TextOutlTxt></OutlTxt></OutlineText></CompleteText></Description></Item>`);
    });
    out.push('</Itemlist></BoQBody></BoQCtgy>');
  });
  out.push('</BoQBody></BoQ></Award></GAEB>');
  return out.join('\n') + '\n';
}

if (typeof module !== 'undefined') {
  module.exports = { DETECTOR_RULES, detectorLayout, captureRegion, roomFromTexts, CIRCUIT_LOAD, phasePlan, alignSnap, gaebX83 };
}
