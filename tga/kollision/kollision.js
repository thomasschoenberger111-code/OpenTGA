// Pipes and ducts against walls, floors, beams, columns and each other, with insulation. All lengths in mm.
'use strict';
const K = require('./koerper.js'), { V } = K, M = require('../src/modell.js'), { durchfuehrung, STATUS, KLASSEN } = require('../src/brandschutz.js'), { zahl } = require('../src/pruefen.js');
const ART = { IfcWall: 'wand', IfcWallStandardCase: 'wand', IfcSlab: 'decke', IfcBeam: 'balken', IfcColumn: 'stuetze' }, NAME = { wand: 'Wand', decke: 'Decke', balken: 'Balken', stuetze: 'Stütze' };
const FARBE = { kollision: '#d03b3b', im_bauteil: '#d03b3b', durchgang: '#2a78d6', abstand: '#fab219' }, NICHTBRENNBAR = ['Stahl', 'Kupfer', 'Edelstahl', 'Stahl verzinkt'];

/** lines of a Modell: one per part with a body; markers without a body are listed apart */
function ausModell(modell) {
  const linien = [], marken = []; for (const t of modell.teile) { const g = M.geometrie(t); if (!g.achse) { marken.push({ id: t.id, was: t.platzhalter, orte: g.orte }); continue; } const d = M.detail(t), kanal = M.SYSTEME[t.system].art === 'kanal'; linien.push({ id: t.id, system: t.system, achse: g.achse, da: 2 * g.ra, r: g.rMitDaemmung, art: kanal ? 'kanal' : 'rohr', brennbar: NICHTBRENNBAR.includes(d.material) ? false : undefined, daemmung: t.daemmung ? { dicke: t.daemmung, brennbar: t.daemmstoff?.brennbar, schmelz: t.daemmstoff?.schmelz } : null, detail: d.id }); }
  const nb = new Map(modell.teile.map(t => [t.id, new Set()])); for (const v of modell.verbindungen) { nb.get(v.a[0])?.add(v.b[0]); nb.get(v.b[0])?.add(v.a[0]); }
  // neighbours of neighbours touch at a bend or a marker, that is no collision
  const nah = new Map([...nb].map(([i, s]) => [i, new Set([...s].flatMap(x => [x, ...nb.get(x)]))])); return { linien, marken, verbunden: (a, b) => !!nah.get(a.id)?.has(b.id) };
}
/** fire class as the IFC gives it (Pset_…Common.FireRating). Words of the building code are taken; F or EI classes need a confirmed assignment. */
function klasse(b, zuordnung = {}) {
  const t = b.feuerwiderstand; if (t === null) return { klasse: null }; if (t === undefined || String(t).trim() === '') return { klasse: undefined, grund: 'Im IFC steht kein Feuerwiderstand (FireRating). Das heißt nicht, dass keine Anforderung besteht.' };
  const s = String(t).trim().toLowerCase(), k = KLASSEN.find(x => s === x) || zuordnung[t]; return k ? { klasse: k } : { klasse: undefined, roh: t, grund: `Klasse „${t}“ aus dem IFC: Zuordnung zu feuerhemmend / hochfeuerhemmend / feuerbeständig ist nicht belegt (OFFENE_FRAGEN: bsk-klassen)` };
}
/** name of an element for texts */
const heisst = b => (!b.name ? `${NAME[b.art]} ${b.id}` : /wand|decke|balken|unterzug|stütze/i.test(b.name) ? b.name : `${NAME[b.art]} ${b.name}`);
/** thickness of an element across its plane */
const dicke = b => b.dicke ?? (b.art === 'decke' ? Math.max(...b.prismen.map(p => p.z[1])) - Math.min(...b.prismen.map(p => p.z[0])) : b.rechteck.dicke);
const vorbereiten = b => { const art = ART[b.ifc] || b.art; if (!NAME[art]) throw new Error(`${b.id}: Bauteil „${b.ifc || b.art}“`); const prismen = b.prismen || [{ polygon: b.polygon, z: b.z }]; return { ...b, art, prismen, rechteck: b.rechteck || K.rechteck(prismen.flatMap(p => p.polygon).length > 4 && prismen.length > 1 ? huellPolygon(prismen.flatMap(p => p.polygon)) : prismen[0].polygon), box: K.huelle(prismen.flatMap(p => p.polygon.flatMap(q => p.z.map(z => [...q, z])))) }; };
/** convex hull in plan */
function huellPolygon(P) { const S = [...P].sort((a, b) => a[0] - b[0] || a[1] - b[1]), k = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), h = L => { const r = []; for (const p of L) { while (r.length > 1 && k(r[r.length - 2], r[r.length - 1], p) <= 0) r.pop(); r.push(p); } r.pop(); return r; }; return [...h(S), ...h([...S].reverse())]; }

/** points on the outside of a line between two parameters of a segment */
function mantel(a, b, r, T, n = 48) { const e = V.sub(b, a), l = V.len(e), [u, v] = K.quer(e.map(x => x / l)), out = []; for (const t of T) { const m = K.lerp(a, b, t); for (let i = 0; i < n; i++) { const w = 2 * Math.PI * i / n; out.push(m.map((x, k) => x + r * (Math.cos(w) * u[k] + Math.sin(w) * v[k]))); } } return out; }
/** size of the passage in the plane of the element: along the wall × height, or x × y in a floor */
function lichteGroesse(b, a, e, r, T) {
  // exact extent of an oblique cylinder in the plane: r · √(1 − c²) + shift across the thickness is covered by both faces
  const n = b.art === 'decke' ? [0, 0, 1] : [...b.rechteck.normale, 0], achsen = b.art === 'decke' ? [[1, 0, 0], [0, 1, 0]] : [[...b.rechteck.laengs, 0], [0, 0, 1]], d = V.sub(e, a), l = V.len(d), c = d.map(x => x / l), cn = Math.abs(V.dot(c, n)); if (cn < 1e-6) return null;
  const P = T.map(t => K.lerp(a, e, t)); return achsen.map(x => { const cx = V.dot(c, x), q = P.map(p => V.dot(p, x)); return Math.max(...q) - Math.min(...q) + 2 * r * Math.sqrt(1 + (cx / cn) ** 2); });
}

/**
 * @param linien   [{ id, system, achse, da, r, art, brennbar, daemmung }]
 * @param bauteile [{ id, ifc | art, polygon, z | prismen, feuerwiderstand, brandwand, treppenraum }]
 * @param oeffnungen [{ id, bauteil, polygon, z }] openings that are already there
 * @param zugabe   allowance around the passage on each side { wert, quelle }; without it the size is given without allowance
 * @param minAbstand smallest clear distance between two lines { wert, quelle }
 */
function pruefeKollision({ linien, bauteile = [], oeffnungen = [], zugabe = null, minAbstand = null, zuordnung = {}, verbunden = () => false, linienpaare = true }) {
  for (const [n, v] of [['Zugabe', zugabe], ['Mindestabstand', minAbstand]]) if (v) { zahl(v.wert, n, { min: 0 }); if (!v.quelle) throw new Error(`${n} ohne Quelle`); }
  const B = bauteile.map(vorbereiten), L = linien.map(l => ({ ...l, box: K.huelle(l.achse, l.r) })), E = [], durch = [];
  for (const b of B) for (const l of L) {
    if (!K.trifft(b.box, l.box)) continue; let innen = [], nah = { d: Infinity };
    for (let i = 1; i < l.achse.length; i++) { const a = l.achse[i - 1], e = l.achse[i], T = K.vereint(b.prismen.flatMap(p => K.imKoerper(p, a, e))); T.forEach(t => innen.push({ a, e, T: t, i })); if (!T.length) for (const p of b.prismen) { const q = K.abstand(p, a, e); if (q.d < nah.d) nah = q; } }
    // a bend consists of short pieces: join what continues
    const stuecke = []; for (const s of innen) { const v = stuecke[stuecke.length - 1]; if (v && s.T[0] < 1e-6 && v.ende > 1 - 1e-6 && v.i === s.i - 1) { v.teile.push(s); v.ende = s.T[1]; v.i = s.i; } else stuecke.push({ teile: [s], ende: s.T[1], i: s.i }); }
    if (!stuecke.length) { if (nah.d < l.r - 0.01) E.push({ art: 'kollision', ort: nah.p, elemente: [l.id, b.id], text: `${l.id} streift ${heisst(b)}: ${Math.round(l.r - nah.d)} mm zu nah`, massnahme: 'Leitung verschieben', bauteilart: b.art, tiefe: l.r - nah.d }); continue; }
    for (const s of stuecke) {
      const t0 = s.teile[0], t1 = s.teile[s.teile.length - 1], von = K.lerp(t0.a, t0.e, t0.T[0]), bis = K.lerp(t1.a, t1.e, t1.T[1]), ort = K.lerp(von, bis, 0.5), basis = { ort, elemente: [l.id, b.id], bauteilart: b.art };
      if (b.art === 'balken' || b.art === 'stuetze') { E.push({ art: 'kollision', ...basis, text: `${l.id} geht durch ${heisst(b)}`, massnahme: 'Leitung umlegen; Durchbruch nur mit Nachweis des Tragwerksplaners' }); continue; }
      const nrm = b.art === 'decke' ? [0, 0, 1] : [...b.rechteck.normale, 0], dk = dicke(b), quer = Math.abs(V.dot(V.sub(bis, von), nrm)), rand = (l.achse[0] === t0.a && t0.i === 1 && t0.T[0] < 1e-9 && b.prismen.some(p => K.imPrisma(p, von))) || (t1.i === l.achse.length - 1 && t1.T[1] > 1 - 1e-9 && b.prismen.some(p => K.imPrisma(p, bis)));
      if (l.schlitz) continue; // laid in a slot of the wall on purpose
      if (rand || quer < dk - 1) { E.push({ art: 'im_bauteil', ...basis, laenge: s.teile.reduce((q, x) => q + V.len(V.sub(x.e, x.a)) * (x.T[1] - x.T[0]), 0), text: rand ? `${l.id} endet in ${heisst(b)}` : `${l.id} verläuft in ${heisst(b)}`, massnahme: 'Prüfen, ob die Leitung im Bauteil gewollt ist; sonst verschieben' }); continue; }
      const o = oeffnungen.filter(q => q.bauteil == null || q.bauteil === b.id).find(q => s.teile.every(x => { const Lx = V.len(V.sub(x.e, x.a)), f = Math.min(0.5 / Lx, (x.T[1] - x.T[0]) / 4); return mantel(x.a, x.e, l.r, [x.T[0] + f, (x.T[0] + x.T[1]) / 2, x.T[1] - f]).every(p => { const im = b.prismen.some(w => K.imPrisma(w, p)); return !im || K.imPrisma({ polygon: q.polygon, z: q.z }, p); }); }));
      const g = lichteGroesse(b, t0.a, t0.e, l.r, [t0.T[0], s.teile.length === 1 ? t0.T[1] : t0.T[0]]), z = zugabe ? 2 * zugabe.wert : 0, r = { art: 'durchgang', ...basis, winkel: Math.round(Math.asin(Math.min(1, Math.abs(V.dot(V.sub(t0.e, t0.a), nrm)) / V.len(V.sub(t0.e, t0.a)))) * 1800 / Math.PI) / 10, oeffnung: o ? { vorhanden: o.id } : g ? { vorschlag: g.map(x => Math.ceil(x + z)), zugabe: zugabe || 'fehlt (OFFENE_FRAGEN: durchbruch-zugabe)', senkrecht: Math.abs(V.dot(V.sub(t0.e, t0.a), nrm)) / V.len(V.sub(t0.e, t0.a)) > 0.9999 ? { kernbohrung: Math.ceil(2 * l.r + z) } : null } : null };
      if (g) { const n2 = b.art === 'decke' ? [0, 0, 1] : [...b.rechteck.normale, 0]; r.rahmen = { mitte: [0, 1, 2].map(i => Math.round(ort[i])), normale: n2.map(x => +x.toFixed(4)), laengs: b.art === 'decke' ? [1, 0] : b.rechteck.laengs.map(x => +x.toFixed(4)), breite: Math.ceil(g[0] + z), hoehe: Math.ceil(g[1] + z), tiefe: Math.round(dk) }; }
      durch.push({ r, b, l, m: ort, e: V.sub(t0.e, t0.a) }); E.push(r);
    }
  }
  // fire protection: neighbours in the same element decide about the distances
  for (const d of durch) {
    const kl = klasse(d.b, zuordnung), art = d.b.brandwand ? 'brandwand' : d.b.treppenraum ? 'treppenraumwand' : d.b.art, nb = durch.filter(q => q !== d && q.b === d.b && q.l !== d.l).map(q => ({ id: q.l.id, da: q.l.da, brennbar: q.l.brennbar, abstand: Math.max(0, V.len(V.sub(q.m, d.m)) - q.l.r - d.l.r) }));
    const f = durchfuehrung({ art, klasse: kl.klasse, dicke: Math.round(dicke(d.b)) }, { art: d.l.art, da: d.l.da, brennbar: d.l.brennbar, medium_brennbar: d.l.system === 'GAS' ? true : false, daemmung: d.l.daemmung, nachbarn: nb, system: d.l.sonder }); if (kl.grund) f.pruefen = [kl.grund, ...f.pruefen]; if (kl.roh && f.status === STATUS.pruefen) f.massnahme = `Bauteil mit Klasse ${kl.roh}: bis zur Klärung geprüfte Abschottung oder Brandschutzklappe vorsehen`;
    d.r.brandschutz = { klasse: kl.klasse ?? kl.roh ?? (kl.klasse === null ? 'keine Anforderung' : 'unbekannt'), ...f }; const h = d.r.oeffnung?.vorhanden, brand = f.status !== STATUS.frei;
    d.r.text = `${d.l.id} durch ${heisst(d.b)}${h ? `, Öffnung ${h}` : ', keine Öffnung'}`; d.r.massnahme = [h ? null : d.r.oeffnung?.vorschlag ? `Öffnung mindestens ${d.r.oeffnung.vorschlag.join(' × ')} mm${zugabe ? '' : ' ohne Zugabe'}` : 'Öffnung vorsehen', brand ? `${f.status}: ${f.massnahme}` : null].filter(Boolean).join('; ') || 'nichts zu tun';
  }
  if (linienpaare) for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const a = L[i], b = L[j], f = minAbstand ? minAbstand.wert : 0; if (!K.trifft(a.box, b.box, f) || verbunden(a, b)) continue; let best = { d: Infinity }; for (let x = 1; x < a.achse.length; x++) for (let y = 1; y < b.achse.length; y++) { const q = K.segSeg(a.achse[x - 1], a.achse[x], b.achse[y - 1], b.achse[y]); if (q.d < best.d) best = q; }
    const frei = best.d - a.r - b.r, ort = K.lerp(best.p, best.q, 0.5); if (frei < -0.01) E.push({ art: 'kollision', ort, elemente: [a.id, b.id], tiefe: -frei, text: `${a.id} (${a.system}) und ${b.id} (${b.system}) überschneiden sich um ${Math.round(-frei)} mm`, massnahme: 'Eine Leitung in anderer Höhe führen' }); else if (minAbstand && frei < minAbstand.wert - 0.01) E.push({ art: 'abstand', ort, elemente: [a.id, b.id], text: `${a.id} und ${b.id}: ${Math.round(frei)} mm frei, verlangt ${minAbstand.wert} mm`, massnahme: 'Abstand herstellen', quelle: minAbstand.quelle });
  }
  const RANG = { kollision: 0, im_bauteil: 1, abstand: 2, durchgang: 3 }; E.sort((a, b) => RANG[a.art] - RANG[b.art] || a.ort[2] - b.ort[2] || a.ort[0] - b.ort[0] || a.ort[1] - b.ort[1]); E.forEach((e, i) => { e.nr = i + 1; e.ort = e.ort.map(x => Math.round(x)); }); return E;
}
/** passages of one element that lie closer than `steg` become one opening. steg and its source come from the planner */
function zusammenfassen(E, steg) {
  zahl(steg.wert, 'Steg', { min: 0 }); if (!steg.quelle) throw new Error('Steg ohne Quelle'); const out = [], G = new Map(); for (const e of E.filter(q => q.art === 'durchgang' && q.rahmen && !q.oeffnung?.vorhanden)) { const k = e.elemente[1]; if (!G.has(k)) G.set(k, []); G.get(k).push(e); }
  for (const [bauteil, L] of G) { const f = L[0].rahmen, decke = Math.abs(f.normale[2]) > 0.5, uv = m => (decke ? [m[0], m[1]] : [m[0] * f.laengs[0] + m[1] * f.laengs[1], m[2]]); let R = L.map(e => { const [u, v] = uv(e.rahmen.mitte), r = e.rahmen; return { x0: u - r.breite / 2, x1: u + r.breite / 2, y0: v - r.hoehe / 2, y1: v + r.hoehe / 2, nr: [e.nr], e }; });
    for (let neu = true; neu;) { neu = false; for (let i = 0; i < R.length && !neu; i++) for (let j = i + 1; j < R.length; j++) { const a = R[i], b = R[j], dx = Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1), dy = Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1); if (Math.max(dx, dy) < steg.wert) { R[i] = { x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), y0: Math.min(a.y0, b.y0), y1: Math.max(a.y1, b.y1), nr: [...a.nr, ...b.nr], e: a.e }; R.splice(j, 1); neu = true; break; } } }
    for (const r of R) { const cu = (r.x0 + r.x1) / 2, cv = (r.y0 + r.y1) / 2, m = r.e.rahmen.mitte, du = cu - uv(m)[0]; out.push({ bauteil, nr: r.nr, breite: Math.ceil(r.x1 - r.x0), hoehe: Math.ceil(r.y1 - r.y0), unterkante: decke ? null : Math.floor(r.y0), rahmen: { ...r.e.rahmen, mitte: decke ? [cu, cv, m[2]] : [m[0] + du * f.laengs[0], m[1] + du * f.laengs[1], cv], breite: Math.ceil(r.x1 - r.x0), hoehe: Math.ceil(r.y1 - r.y0) }, brandschutz: r.nr.map(n => E.find(e => e.nr === n).brandschutz?.status) }); } }
  return out;
}
/** summary for the report */
const zaehle = E => ({ kollisionen: E.filter(e => e.art === 'kollision').length, im_bauteil: E.filter(e => e.art === 'im_bauteil').length, abstand: E.filter(e => e.art === 'abstand').length, durchgaenge: E.filter(e => e.art === 'durchgang').length, mit_oeffnung: E.filter(e => e.oeffnung?.vorhanden).length, brandschutz: E.filter(e => e.brandschutz && e.brandschutz.status !== STATUS.frei).length });
/** exchange format: plain JSON, coordinates in mm */
const ausgabe = (E, projekt = '') => JSON.stringify({ format: 'opentga-kollision', version: 1, einheit: 'mm', projekt, zusammenfassung: zaehle(E), hinweis: 'Maschinell ermittelt, vom Planer zu prüfen', ergebnisse: E }, null, 1);
/** colours for the model: { elemente: { id: colour }, marken: [{ nr, ort, farbe, text }] } */
function hervorheben(E) { const elemente = {}; for (const e of [...E].reverse()) for (const id of e.elemente) elemente[id] = FARBE[e.art]; return { elemente, marken: E.map(e => ({ nr: e.nr, ort: e.ort, farbe: FARBE[e.art], text: e.text })) }; }
/** plan view as SVG: elements, lines, numbered results */
function plan({ linien, bauteile }, E, { rand = 500 } = {}) {
  const B = bauteile.map(vorbereiten), P = [...B.flatMap(b => b.prismen.flatMap(p => p.polygon)), ...linien.flatMap(l => l.achse)], xs = P.map(p => p[0]), ys = P.map(p => p[1]), x0 = Math.min(...xs) - rand, y1 = Math.max(...ys) + rand, w = Math.max(...xs) + rand - x0, h = y1 - Math.min(...ys) + rand, H = hervorheben(E), esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`), xy = p => `${Math.round(p[0] - x0)},${Math.round(y1 - p[1])}`, fs = Math.max(w, h) / 60;
  const F = { wand: '#c9c8c2', decke: 'none', balken: '#e2c9a0', stuetze: '#9d9c96' }, S = b => (H.elemente[b.id] && b.art !== 'decke' ? H.elemente[b.id] : '#6b6a65');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.round(w)} ${Math.round(h)}" font-family="Arial, sans-serif"><rect width="100%" height="100%" fill="#fff"/>${B.map(b => b.prismen.map(p => `<polygon points="${p.polygon.map(xy).join(' ')}" fill="${F[b.art]}" stroke="${S(b)}" stroke-width="${fs / 6}"${b.art === 'decke' ? ` stroke-dasharray="${fs}"` : ''}><title>${esc(b.name || b.id)}</title></polygon>`).join('')).join('')}${linien.map(l => { const lot = l.achse.every(p => Math.hypot(p[0] - l.achse[0][0], p[1] - l.achse[0][1]) < 1), c = H.elemente[l.id] || '#3a8f3a'; return lot ? `<circle cx="${xy(l.achse[0]).split(',')[0]}" cy="${xy(l.achse[0]).split(',')[1]}" r="${l.r}" fill="${c}" fill-opacity=".35" stroke="${c}" stroke-width="${fs / 8}"><title>${esc(l.id)}</title></circle>` : `<polyline points="${l.achse.map(xy).join(' ')}" fill="none" stroke="${c}" stroke-opacity=".45" stroke-width="${2 * l.r}"><title>${esc(l.id)}</title></polyline>`; }).join('')}${H.marken.map(m => { const [x, y] = xy(m.ort).split(',').map(Number); return `<g><title>${esc(m.text)}</title><circle cx="${x}" cy="${y}" r="${fs * 0.9}" fill="#fff" stroke="${m.farbe}" stroke-width="${fs / 5}"/><text x="${x}" y="${y + fs * 0.36}" font-size="${fs}" text-anchor="middle" fill="#0b0b0b">${m.nr}</text></g>`; }).join('')}</svg>`;
}
module.exports = { zusammenfassen, ART, FARBE, ausModell, klasse, pruefeKollision, zaehle, ausgabe, hervorheben, plan, vorbereiten };
