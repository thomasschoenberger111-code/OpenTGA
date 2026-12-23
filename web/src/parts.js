// Real parts for the drawn network: which fitting sits at a joint, its dimensions, its shape for the 3D view, and whether it fits between its neighbours.
// Dimensions come only from partsdata.js (manufacturers' tables). Where there is no part, the joint is reported, never invented.
if (typeof module !== 'undefined' && typeof PARTS_DATA === 'undefined') Object.assign(globalThis, require('./partsdata.js'));
const PV = { add: (a, b, f = 1) => [a[0] + b[0] * f, a[1] + b[1] * f, a[2] + b[2] * f], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len: a => Math.hypot(a[0], a[1], a[2]), nrm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, neg: a => [-a[0], -a[1], -a[2]] };
const PART_BY = new Map(PARTS_DATA.map(p => [p.id, p]));
// family = what is installed for a system: pipe series, fitting series, colour of the material
const PART_FAM = {
  copper: { rohr: 'kupfer', fit: ['profipress'], col: '#b87345', fcol: '#c98a5c' }, steel: { rohr: 'stahl-nahtlos', fit: ['stahl-schweiss'], col: '#5b5f66', fcol: '#50545a' }, mepla: { rohr: 'mepla', fit: ['mepla'], col: '#e4e6e8', fcol: '#9aa0a8' },
  ht: { rohr: 'ht', fit: ['ht'], col: '#8c8f93', fcol: '#82858a' }, duct: { rohr: 'wickelfalz', fit: ['bogen-gepresst', 'bogen-segment', 'tcpu', 'rcu'], col: '#b9c0c6', fcol: '#aab2b9' }, none: { rohr: null, fit: [], col: '#d8dade', fcol: '#8c9096' },
};
const partFam = (sys, mat) => (['ww', 'rw', 'sw'].includes(sys) ? 'ht' : ['zul', 'abl', 'aul', 'fol'].includes(sys) ? 'duct' : ['pwc', 'pwh', 'pwhc'].includes(sys) ? 'mepla' : ['copper', 'steel', 'mepla'].includes(mat) ? mat : 'none');
const near05 = (a, b) => Math.abs(a - b) < 0.6;
const partSize = (p, k = 'da') => p[k] ?? p[k.replace('da', 'di')];
const partFind = (fam, typ, f) => PARTS_DATA.find(p => p.typ === typ && PART_FAM[fam].fit.includes(p.reihe) && f(p)) || null;
/** wall thickness of the pipe of a family, for drawing sleeves */
const partWall = (fam, d) => { const p = PARTS_DATA.find(q => q.reihe === PART_FAM[fam].rohr && near05(partSize(q), d)); return p ? p.s : Math.max(1, d * 0.03); };

/**
 * parts for one joint. legs: [{ dir: unit vector away from the joint, d, in: true when the flow comes in through this leg }]
 * -> { status: 'teil' | 'gebogen' | 'gerade' | 'fehlt', parts: [part], l: [length from the axis to the end of the fitting, per leg], z: [axis to the stop of the pipe], grund, run }
 */
function jointParts(legs, fam) {
  const n = legs.length, L = legs.map(() => 0), Z = legs.map(() => 0), fehlt = grund => ({ status: 'fehlt', parts: [], l: L, z: Z, grund }), D = legs.map(l => l.d);
  if (n < 2) return { status: 'gerade', parts: [], l: L, z: Z }; const ang = (i, j) => Math.acos(Math.max(-1, Math.min(1, -PV.dot(legs[i].dir, legs[j].dir)))) * 180 / Math.PI; // deflection: 0 = straight on
  const red = (parts, i, from, to) => { const r = partFind(fam, 'Reduzierung', p => near05(partSize(p), from) && near05(partSize(p, 'da2'), to)); if (!r) return false; parts.push(r); Z[i] += r.l; L[i] += r.l; return true; };
  if (n === 2) {
    const w = ang(0, 1), gl = near05(D[0], D[1]);
    if (w < 2) { if (gl || (fam === 'ht' && near05(Math.min(...D), 100) && near05(Math.max(...D), 110))) /* metal downpipe pushed into the stand pipe */ return { status: 'gerade', parts: [], l: L, z: Z }; const parts = [], big = D[0] > D[1] ? 0 : 1; return red(parts, 1 - big, D[big], D[1 - big]) ? { status: 'teil', parts, l: L, z: Z, winkel: 0, red: 1 - big } : fehlt(`Reduzierung ${D[big]} / ${D[1 - big]}`); }
    const big = Math.max(...D), b = PARTS_DATA.filter(p => p.typ === 'Bogen' && PART_FAM[fam].fit.includes(p.reihe) && near05(partSize(p), big) && Math.abs(p.winkel - w) <= (fam === 'ht' ? 4 : 2)).sort((p, q) => Math.abs(p.winkel - w) - Math.abs(q.winkel - w))[0];
    if (!b) { if (gl && ((fam === 'mepla' && big <= 20.5) || (fam === 'copper' && big <= 22.5)) && w < 80) return { status: 'gebogen', parts: [], l: L, z: Z, winkel: w }; return fehlt(`Bogen ${Math.round(w)}° für ${big}`); }
    const parts = [b], zz = i => (b.z1 != null ? (legs[i].in ? b.z1 : b.z2 ?? b.z1) : b.z ?? b.l); for (const i of [0, 1]) { Z[i] = zz(i); L[i] = b.z1 != null ? zz(i) + PART_BY.get('ht-' + big).muffe_t : b.l; }
    if (!gl) { const sm = D[0] < D[1] ? 0 : 1; if (!red(parts, sm, big, D[sm])) return fehlt(`Bogen ${big} mit Reduzierung auf ${D[sm]}`); } return { status: 'teil', parts, l: L, z: Z, winkel: w };
  }
  if (n === 3) {
    let run = null; for (const [i, j, k] of [[0, 1, 2], [0, 2, 1], [1, 2, 0]]) if (ang(i, j) < 4 && (!run || Math.max(D[i], D[j]) > Math.max(D[run[0]], D[run[1]]))) run = [i, j, k]; if (!run) { // no straight run: tee and bend one after the other, so the branch moves along the incoming line
      const m = Math.max(...D), t = partFind(fam, 'T-Stück', p => near05(partSize(p), m) && near05(partSize(p, 'da2'), m)), b = PARTS_DATA.find(p => p.typ === 'Bogen' && p.winkel === 90 && PART_FAM[fam].fit.includes(p.reihe) && near05(partSize(p), m)); return fehlt('Ecke mit Abgang: T-Stück und Bogen nacheinander setzen' + (t && b && t.l3 && b.l ? `, Abgang um ${Math.ceil(t.l3 + b.l)} mm versetzen` : '')); }
    let [i, j, k] = run; if (D[j] > D[i] + 0.6) [i, j] = [j, i]; const parts = [], set = (p, a, b, c) => { [[a, 1], [b, 3], [c, 2]].forEach(([q, m]) => { Z[q] = p['z' + m] ?? p['l' + m]; L[q] = p['l' + m]; }); parts.push(p); };
    const wb = Math.min(ang(i, k), ang(j, k)), haupt = D[i];
    if (fam === 'ht') { // branch: the inclined leg flows with the run
      const p = PARTS_DATA.filter(q => q.typ === 'Abzweig' && near05(q.da, haupt) && near05(q.da2, D[k]) && Math.abs(q.winkel - (wb > 80 ? 87 : wb)) < 8)[0] || null; if (!p) { const g = PARTS_DATA.find(q => q.typ === 'Abzweig' && near05(q.da, haupt) && q.da2 > D[k] && Math.abs(q.winkel - (wb > 80 ? 87 : wb)) < 8 && partFind(fam, 'Reduzierung', r => near05(r.da, q.da2) && near05(r.da2, D[k]))); if (g) { const up0 = legs[i].in ? i : j, dn0 = up0 === i ? j : i; parts.push(g); Z[dn0] = g.z1; Z[up0] = g.z3; Z[k] = g.z2; for (const q of [i, j, k]) L[q] = Z[q] + PART_BY.get('ht-' + (q === k ? g.da2 : g.da)).muffe_t; red(parts, k, g.da2, D[k]); return { status: 'teil', parts, l: L, z: Z, run: [up0, dn0, k], winkel: g.winkel }; } return fehlt(`Abzweig ${haupt} / ${D[k]} ${Math.round(wb)}°`); }
      const up = legs[i].in ? i : j, dn = up === i ? j : i, t = d => PART_BY.get('ht-' + d).muffe_t; parts.push(p); Z[dn] = p.z1; Z[up] = p.z3; Z[k] = p.z2; for (const q of [i, j, k]) L[q] = Z[q] + t(q === k ? p.da2 : p.da); if (!near05(D[i], D[j])) { if (!red(parts, j, D[i], D[j])) return fehlt(`Abzweig ${haupt} mit Reduzierung auf ${D[j]}`); } return { status: 'teil', parts, l: L, z: Z, run: [up, dn, k], winkel: p.winkel };
    }
    if (Math.abs(wb - 90) > 4) return fehlt(`T-Stück mit Abgang unter ${Math.round(wb)}°`);
    const ex = partFind(fam, 'T-Stück', p => near05(partSize(p), D[i]) && near05(partSize(p, 'da2'), D[k]) && near05(partSize(p, 'da3'), D[j])); if (ex) { set(ex, i, j, k); return { status: 'teil', parts, l: L, z: Z, run, winkel: 90 }; }
    // run with one size and reductions behind it; otherwise the full-size tee with reductions on every smaller leg
    const m = Math.max(D[i], D[k]), t = partFind(fam, 'T-Stück', p => near05(partSize(p), D[i]) && near05(partSize(p, 'da3'), D[i]) && near05(partSize(p, 'da2'), D[k])) || partFind(fam, 'T-Stück', p => near05(partSize(p), m) && near05(partSize(p, 'da2'), m) && near05(partSize(p, 'da3'), m)); if (!t) return fehlt(`T-Stück ${D[i]} / ${D[k]} / ${D[j]}`);
    set(t, i, j, k); for (const [q, a] of [[i, 'da'], [j, 'da3'], [k, 'da2']]) if (!near05(partSize(t, a), D[q]) && !red(parts, q, partSize(t, a), D[q])) return fehlt(`T-Stück ${D[i]} / ${D[k]} / ${D[j]}: Reduzierung fehlt`); return { status: 'teil', parts, l: L, z: Z, run, winkel: 90 };
  }
  return fehlt(`${n} Leitungen an einem Punkt: zwei T-Stücke nötig`);
}

/** joints of the generated services: { at, sys, fam, legs, res }. mat = material of the heating net */
function serviceJoints(lines, mat = 'copper') {
  const J = new Map(), T = lines.filter(s => !['el', 'pe'].includes(s.sys) && PV.len(PV.add(s.b, s.a, -1)) > 0.5); T.forEach((s, i) => [[s.a, s.b, false], [s.b, s.a, true]].forEach(([p, q, e]) => { const k = p.map(Math.round).join(',') + s.sys; if (!J.has(k)) J.set(k, { at: p, sys: s.sys, legs: [] }); J.get(k).legs.push({ seg: s, i, end: e, in: e, d: s.d, dir: PV.nrm(PV.add(q, p, -1)), len: PV.len(PV.add(q, p, -1)) }); }));
  const out = []; for (const j of J.values()) { if (j.legs.length < 2) continue; j.fam = partFam(j.sys, j.legs.map(l => l.seg.mat).find(Boolean) || mat); j.bend = j.legs.every(l => l.seg.bend != null) ? 'innen' : null; if (j.bend) continue; const bl = j.legs.find(l => l.seg.bend != null); if (bl && j.legs.length === 2) { j.res = { status: 'gerade', parts: [], l: [0, 0], z: [0, 0] }; } else j.res = jointParts(j.legs, j.fam); out.push(j); } return out;
}
/** list of parts with number, open joints and places where two fittings need more room than there is */
function partsReport(lines, fits = [], mat = 'copper') {
  const joints = serviceJoints(lines, mat), teile = new Map(), fehlt = new Map(), eng = [], zaehl = { teil: 0, fehlt: 0, gebogen: 0 }, inc = (p, sys) => { const k = sys + '|' + p.id, e = teile.get(k) || { sys, part: p, n: 0 }; e.n++; teile.set(k, e); };
  const need = new Map(); for (const j of joints) { if (j.res.status === 'gerade') continue; zaehl[j.res.status]++; j.res.parts.forEach(p => inc(p, j.sys)); if (j.res.status === 'fehlt') { const k = j.fam + '|' + j.res.grund, e = fehlt.get(k) || { fam: j.fam, sys: j.sys, grund: j.res.grund, n: 0, at: j.at }; e.n++; fehlt.set(k, e); } j.legs.forEach((l, i) => { if (j.res.l[i]) need.set(l.i, [...(need.get(l.i) || []), { l: j.fam === 'ht' ? j.res.z[i] : j.res.l[i], at: j.at, seg: l.seg, len: l.len }]); }); }
  for (const f of fits) if (f.kind === 'bend90' && partFam(f.sys) === 'duct') { const p = partFind('duct', 'Bogen', q => near05(q.di, f.d) && q.winkel === 90); if (p && (f.R == null || f.R >= p.l - 1)) { inc(p, f.sys); zaehl.teil++; } else { zaehl.fehlt++; const grund = p ? `Bogen 90° DN ${f.d}: Radius ${Math.round(f.R)} statt ${p.r} mm, zu wenig Platz` : `Bogen 90° DN ${f.d}`, k = 'duct|' + grund, e = fehlt.get(k) || { fam: 'duct', sys: f.sys, grund, n: 0, at: f.at }; e.n++; fehlt.set(k, e); } }
  for (const v of need.values()) if (v.length === 2) { const s = v[0].l + v[1].l; if (s > v[0].len + 0.5) eng.push({ sys: v[0].seg.sys, at: PV.add(v[0].at, PV.add(v[1].at, v[0].at, -1), 0.5), ist: Math.round(v[0].len), soll: Math.round(s) }); }
  return { joints, teile: [...teile.values()].sort((a, b) => a.sys.localeCompare(b.sys) || a.part.id.localeCompare(b.part.id)), fehlt: [...fehlt.values()].sort((a, b) => b.n - a.n), eng, zaehl };
}

/** shape of a joint for the 3D view, in mm: [{ pts: axis, r, r1 (cone), k: 'body' | 'sleeve' | 'ring' | 'collar' }] */
function jointBodies(j) {
  const { res, legs, at, fam } = j; if (res.status !== 'teil') return []; const out = [], P = (i, d) => PV.add(at, legs[i].dir, d), s = partWall(fam, Math.max(...legs.map(l => l.d))), hasRed = i => res.parts.some(p => p.typ === 'Reduzierung') && res.redLegs?.includes(i);
  const tube = (pts, r, k, r1) => out.push({ pts, r, r1: r1 ?? r, k }), base = res.parts.find(p => p.typ !== 'Reduzierung'), redP = res.parts.filter(p => p.typ === 'Reduzierung'), dB = base ? partSize(base) : 0;
  const leg = i => { // the part of a fitting along one leg: from the axis body to its end
    const d = legs[i].d, r = d / 2, z = res.z[i], l = res.l[i], q = redP.length && base ? redP.find(p => near05(partSize(p, 'da2'), d)) : null, z0 = q ? z - q.l : z, rb = q ? partSize(q) / 2 : r;
    if (q) tube([P(i, z0), P(i, z)], rb + 0.35 * s, 'body', r + 0.35 * s);
    if (fam === 'copper' || fam === 'mepla') { tube([P(i, z), P(i, l)], r + s, 'sleeve'); const w = Math.max(3, (l - z) * 0.22); tube([P(i, l - 2 * w), P(i, l - w)], r + 1.9 * s, 'ring'); }
    else if (fam === 'ht') { tube([P(i, z), P(i, l)], PART_BY.get('ht-' + d) ? PART_BY.get('ht-' + d).muffe_da / 2 : r * 1.15, 'sleeve'); }
    else if (fam === 'steel') tube([P(i, l - s), P(i, l + s)], r + 0.5 * s, 'ring'); else if (fam === 'duct') tube([P(i, l - 6), P(i, l + 6)], r + 3, 'ring'); return { z0, rb }; };
  const G = legs.map((_, i) => (base || i === res.red ? leg(i) : { z0: 0, rb: legs[i].d / 2 }));
  if (!base) { const i = res.red, o = 1 - i; tube([at, P(i, res.z[i])], legs[o].d / 2, 'body', legs[i].d / 2); return out; }
  if (base.typ === 'Bogen') { // arc between the two legs with the radius of the part
    const w = res.winkel * Math.PI / 180, tm = Math.min(G[0].z0, G[1].z0), T = Math.min(tm, base.r ? base.r * Math.tan(w / 2) : tm), R = T / Math.tan(w / 2), p0 = P(0, T), p1 = P(1, T), m = PV.nrm(PV.add(legs[0].dir, legs[1].dir)), c = PV.add(at, m, R / Math.cos(w / 2)), pts = [P(0, G[0].z0)]; const N = Math.max(3, Math.ceil(res.winkel / 11)), v0 = PV.add(p0, c, -1), v1 = PV.add(p1, c, -1);
    for (let q = 0; q <= N; q++) { const a = q / N * w, k0 = Math.sin(w - a) / Math.sin(w), k1 = Math.sin(a) / Math.sin(w); pts.push([0, 1, 2].map(x => c[x] + v0[x] * k0 + v1[x] * k1)); } pts.push(P(1, G[1].z0)); tube(pts.filter((p, i) => !i || PV.len(PV.add(p, pts[i - 1], -1)) > 0.01), dB / 2 + (fam === 'mepla' ? s : fam === 'steel' || fam === 'duct' ? 0.4 : 0.35 * s), 'body');
  } else { const [a, b, k] = res.run, e = fam === 'mepla' ? s : 0.35 * s; tube([P(a, G[a].z0), P(b, G[b].z0)], dB / 2 + e, 'body'); tube([at, P(k, G[k].z0)], G[k].rb + e, 'body'); if (fam === 'duct') tube([P(k, dB / 2 * 0.9), P(k, dB / 2 + 12)], G[k].rb + 12, 'collar', G[k].rb + 1); }
  return out;
}
/** source of a part as text and link */
const partSource = p => p.q.map(s => { const [k, st] = s.split('|'); return { name: PARTS_SRC[k][0] + (st ? ', ' + st : ''), url: PARTS_SRC[k][1] }; });

// ---------------- radiators ----------------
const RADS = PARTS_DATA.filter(p => p.typ === 'Heizkörper');
/** output of a panel radiator [W] after DIN EN 442: standard output · (mean logarithmic excess temperature / 49.83)^n */
function radOutput(p, len, tV, tR, tI) { if (!(tV > tR && tR > tI)) return 0; const dt = (tV - tR) / Math.log((tV - tI) / (tR - tI)); return p.q_n_w_m * len / 1000 * (dt / 49.83) ** p.n; }
/** smallest radiator that covers the heat load: least depth first, then least length. Lengths in steps of 100 mm. { part, len, q, cover } */
function chooseRad(W, { tV, tR, tI, hMax = 600, lMax = 1800, types = null, typ = null, hoehe = null }) {
  const C = RADS.filter(p => (hoehe ? p.hoehe === hoehe : p.hoehe === hMax) && (!typ || p.hk_typ === typ) && (!types || types.includes(p.hk_typ))).sort((a, b) => a.tiefe - b.tiefe); let best = null;
  for (const p of C) { const max = Math.floor(Math.min(lMax, p.l_max) / 100) * 100; for (let l = p.l_min; l <= max; l += 100) { const q = radOutput(p, l, tV, tR, tI); if (q >= W - 0.5) return { part: p, len: l, q, cover: W > 0 ? q / W : null, ok: true }; if (!best || q > best.q) best = { part: p, len: l, q, cover: W > 0 ? q / W : null, ok: false }; } } return best;
}
if (typeof module !== 'undefined') module.exports = { PART_FAM, PART_BY, partFam, jointParts, serviceJoints, partsReport, jointBodies, partSource, RADS, radOutput, chooseRad, partWall, partSize };
