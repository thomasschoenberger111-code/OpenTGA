// Model of a pipe or duct network. The parameters are the only truth: a part names its line in tga/data/details.json, its place, direction and length;
// sizes, connection points and geometry are always calculated from there and never stored. All lengths in mm.
'use strict';
const { D, wert, nachweis } = require('./daten.js'), { zahl, positiv } = require('./pruefen.js');
const add = (a, b, f = 1) => a.map((x, i) => x + b[i] * f), sub = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0), norm = a => Math.hypot(...a), einheit = a => { const n = norm(a); if (!(n > 0)) throw new Error('Richtung hat die Länge null'); return a.map(x => x / n); }, neg = a => a.map(x => -x || 0);

/** systems a connection can belong to; kategorie = which library parts may carry it */
const SYSTEME = {
  'HZ-VL': { name: 'Heizung Vorlauf', kategorie: 'Heizung', art: 'rohr' }, 'HZ-RL': { name: 'Heizung Rücklauf', kategorie: 'Heizung', art: 'rohr' },
  'TW-K': { name: 'Trinkwasser kalt', kategorie: 'Sanitär', art: 'rohr' }, 'TW-W': { name: 'Trinkwasser warm', kategorie: 'Sanitär', art: 'rohr' }, 'TW-Z': { name: 'Zirkulation', kategorie: 'Sanitär', art: 'rohr' },
  SW: { name: 'Schmutzwasser', kategorie: 'Abwasser', art: 'rohr' }, RW: { name: 'Regenwasser', kategorie: 'Abwasser', art: 'rohr' },
  ZUL: { name: 'Zuluft', kategorie: 'Lüftung', art: 'kanal' }, ABL: { name: 'Abluft', kategorie: 'Lüftung', art: 'kanal' }, AUL: { name: 'Außenluft', kategorie: 'Lüftung', art: 'kanal' }, FOL: { name: 'Fortluft', kategorie: 'Lüftung', art: 'kanal' },
};
/** kind of joint by series, taken from what the product or its standard is made for (DIN EN 10255: pipe suitable for welding and threading) */
const VERBINDUNG = { 'gewinderohr-m': ['Gewinde', 'Schweißen'], 'stahl-nahtlos': ['Schweißen'], 'stahl-geschweisst': ['Schweißen'], kupfer: ['Pressen', 'Löten'], 'edelstahl-press': ['Pressen'], wickelfalz: ['Stecken'], 'bogen-gepresst': ['Stecken'], 'bogen-segment': ['Stecken'], tcpu: ['Stecken'], rcu: ['Stecken'], profipress: ['Pressen'], 'stahl-schweiss': ['Schweißen'], mepla: ['Pressen'], ht: ['Stecken'] };
/** series of fittings that belong to a series of pipes */
const FORMSTUECK = { wickelfalz: ['bogen-gepresst', 'bogen-segment', 'tcpu', 'rcu'], kupfer: ['profipress'], 'stahl-nahtlos': ['stahl-schweiss'], 'stahl-geschweisst': ['stahl-schweiss'], 'gewinderohr-m': ['stahl-schweiss'], mepla: ['mepla'], ht: ['ht'] };
/** library bend for a pipe and an angle, or null */
const bogenFuer = (rohr, winkel) => D.details.find(b => b.typ === 'Bogen' && (FORMSTUECK[rohr.reihe] || []).includes(b.reihe) && Math.abs(b.winkel - winkel) <= 0.5 && b.l && (rohr.typ === 'Luftkanal rund' ? b.dn === rohr.dn : b.da === rohr.da)) || null;
const FLUSS = ['ein', 'aus'];

/** the library line of a part, or null for a marker without a part */
const detail = t => (t.platzhalter ? null : wert(t.detail));
/** directions of the two ends of a bend: in along `richtung`, out along `richtung2` */
function bogenRichtungen(t, d) { const e = einheit(t.richtung), a = einheit(t.richtung2 || []), w = Math.acos(Math.max(-1, Math.min(1, dot(e, a)))) * 180 / Math.PI; if (Math.abs(w - d.winkel) > 0.5) throw new Error(`${t.id}: Bogen ${d.winkel}° kann keine Umlenkung um ${w.toFixed(1)}° machen`); return [e, a]; }

/** connection points: place, direction outwards, size, kind of joint, system, flow */
function anschluesse(t) {
  if (t.platzhalter) return (t.anschluesse || []).map((a, i) => ({ nr: i, ort: a.ort, richtung: einheit(a.richtung), da: a.da, di: a.di, verbindung: a.verbindung || [], system: a.system || t.system, fluss: a.fluss }));
  const d = detail(t), e = einheit(t.richtung), m = { da: d.da ?? d.di, di: d.di, dn: d.dn, verbindung: VERBINDUNG[d.reihe] || [], system: t.system };
  if (d.typ === 'Bogen') { const [r1, r2] = bogenRichtungen(t, d); return [{ nr: 0, ort: t.ort, richtung: neg(r1), fluss: 'ein', ...m }, { nr: 1, ort: add(add(t.ort, r1, d.l), r2, d.l), richtung: r2, fluss: 'aus', ...m }]; }
  return [{ nr: 0, ort: t.ort, richtung: neg(e), fluss: 'ein', ...m }, { nr: 1, ort: add(t.ort, e, positiv(t.laenge, `${t.id}: Länge`)), richtung: e, fluss: 'aus', ...m }];
}
/** geometry of a part: axis, radius with and without insulation. Built from the parameters every time. */
function geometrie(t) {
  if (t.platzhalter) return { id: t.id, zeichen: t.platzhalter, orte: anschluesse(t).map(a => a.ort) };
  const d = detail(t), ra = (d.da ?? d.di) / 2, daemm = zahl(t.daemmung ?? 0, `${t.id}: Dämmung`, { min: 0 }), g = { id: t.id, ra, ...(d.di ? { ri: d.di / 2 } : {}), rMitDaemmung: ra + daemm };
  if (d.typ !== 'Bogen') return { ...g, achse: [t.ort, add(t.ort, einheit(t.richtung), positiv(t.laenge, `${t.id}: Länge`))], laenge: t.laenge };
  const [e, a] = bogenRichtungen(t, d), ecke = add(t.ort, e, d.l), W = d.winkel * Math.PI / 180, T = Math.min(d.r ? d.r * Math.tan(W / 2) : d.z ?? d.l, d.l), rr = T / Math.tan(W / 2), q = einheit(add(a, e, -dot(a, e))), anf = add(ecke, e, -T), m = add(anf, q, rr), N = 8, achse = [t.ort]; for (let i = 0; i <= N; i++) { const w = i / N * W; achse.push(add(add(m, q, -rr * Math.cos(w)), e, rr * Math.sin(w))); } achse.push(add(ecke, a, d.l));
  const kurz = achse.filter((p, i) => !i || norm(sub(p, achse[i - 1])) > 1e-6); return { ...g, achse: kurz, laenge: 2 * (d.l - T) + rr * W };
}

/** reasons why two connections do not fit; an empty list means they do */
function passt(a, b, { ort = true } = {}) {
  const r = []; if (a.system !== b.system) r.push({ art: 'system', text: `${SYSTEME[a.system]?.name || a.system} an ${SYSTEME[b.system]?.name || b.system}` });
  // round ducts go by their nominal size = inner diameter (DIN EN 1506); pipes need the same outer and inner diameter
  const kanal = [a, b].every(q => q.verbindung.includes('Stecken')); if (!(a.da > 0) || !(b.da > 0) || (!kanal && Math.abs(a.da - b.da) > 0.05) || Math.abs((a.di ?? b.di) - (b.di ?? a.di)) > 0.05) r.push({ art: 'groesse', text: `da ${a.da} / di ${a.di} mm an da ${b.da} / di ${b.di} mm ohne Reduzierung` });
  if (a.verbindung.length && b.verbindung.length && !a.verbindung.some(v => b.verbindung.includes(v))) r.push({ art: 'verbindung', text: `${a.verbindung.join('/')} an ${b.verbindung.join('/')}` });
  if (a.fluss && b.fluss && a.fluss === b.fluss) r.push({ art: 'fluss', text: `beide Anschlüsse „${a.fluss}“` });
  if (ort) { const l = norm(sub(a.ort, b.ort)); if (l > 1) r.push({ art: 'lage', text: `Anschlüsse liegen ${l.toFixed(0)} mm auseinander` }); else if (dot(a.richtung, b.richtung) > -0.9999) r.push({ art: 'lage', text: 'Anschlüsse stehen nicht gegenüber' }); }
  return r;
}

/** a network. Every change runs the consistency check; its result is in `bericht`. */
class Modell {
  constructor(name = 'Netz') { this.name = name; this.teile = []; this.verbindungen = []; this.ansicht = null; this.bericht = { fehler: [], hinweise: [] }; }
  teil(id) { const t = this.teile.find(q => q.id === id); if (!t) throw new Error(`Kein Teil „${id}“`); return t; }
  _nach() { this.bericht = require('./konsistenz.js').pruefe(this); return this.bericht; }
  /** new part from the library */
  dazu(t) { if (!t.id || this.teile.some(q => q.id === t.id)) throw new Error(`Kennung „${t.id}“ fehlt oder ist vergeben`); if (!t.platzhalter) wert(t.detail); if (!SYSTEME[t.system]) throw new Error(`System „${t.system}“`); anschluesse(t); this.teile.push(t); this._nach(); return t; }
  /** marker where the library has no part: shown as a sign, never as a body */
  marke({ id, was, grund, system, anschluesse: a }) { return this.dazu({ id, platzhalter: was, grund, system, anschluesse: a }); }
  /** join two connections; anything that does not fit is refused */
  verbinde([ia, na], [ib, nb]) {
    const a = anschluesse(this.teil(ia))[na], b = anschluesse(this.teil(ib))[nb]; if (!a || !b) throw new Error('Anschluss gibt es nicht'); const r = passt(a, b); if (r.length) throw new Error(`${ia} und ${ib} passen nicht: ${r.map(q => q.text).join('; ')}`);
    const belegt = (i, n) => this.verbindungen.some(v => [v.a, v.b].some(q => q[0] === i && q[1] === n)); if (belegt(ia, na) || belegt(ib, nb)) throw new Error('Anschluss ist schon belegt'); this.verbindungen.push({ a: [ia, na], b: [ib, nb] }); return this._nach();
  }
  /** change parameters of a part; geometry and check follow */
  aendere(id, neu) { const t = this.teil(id), alt = { ...t }; Object.assign(t, neu, { id }); try { anschluesse(t); } catch (e) { for (const k in t) delete t[k]; Object.assign(t, alt); throw e; } return this._nach(); }
  loesche(id) { this.teil(id); this.teile = this.teile.filter(t => t.id !== id); this.verbindungen = this.verbindungen.filter(v => v.a[0] !== id && v.b[0] !== id); return this._nach(); }
  /** calculated geometry of all parts; `ansicht` keeps what a view shows, so that the check can compare */
  zeichne() { this.ansicht = Object.fromEntries(this.teile.map(t => [t.id, geometrie(t)])); this._nach(); return this.ansicht; }
}

/**
 * network along a path: straight pipes from the library, a library bend where there is one, a marker where there is none.
 * punkte: corner points of the axis in mm, in the direction of flow
 */
function leitung(modell, { praefix, detail: id, system, punkte, daemmung = 0 }) {
  const d = wert(id), n = punkte.length; if (n < 2) throw new Error('Mindestens zwei Punkte'); let ende = null, start = punkte[0], nr = 0; const neu = [];
  const setze = (t, i = 0) => { modell.dazu(t); neu.push(t.id); if (ende) modell.verbinde(ende, [t.id, i]); ende = [t.id, 1]; };
  for (let i = 1; i < n; i++) {
    const e = einheit(sub(punkte[i], punkte[i - 1])), last = i === n - 1; let ab = 0, bogen = null, a = null;
    if (!last) { a = einheit(sub(punkte[i + 1], punkte[i])); const w = Math.acos(Math.max(-1, Math.min(1, dot(e, a)))) * 180 / Math.PI; if (w < 0.5) throw new Error('Zwei gerade Stücke hintereinander: Punkt weglassen'); bogen = bogenFuer(d, w); ab = bogen ? bogen.l : 0; bogen ||= { fehlt: w }; }
    const ziel = add(punkte[i], e, -ab), l = dot(sub(ziel, start), e); if (l < -1e-6) throw new Error(`Zu wenig Platz für den Bogen bei Punkt ${i}`);
    if (l > 1e-6) setze({ id: `${praefix}-${++nr}`, detail: id, system, ort: start, richtung: e, laenge: l, daemmung });
    if (last) break; start = ziel;
    if (bogen.id) { setze({ id: `${praefix}-${++nr}`, detail: bogen.id, system, ort: start, richtung: e, richtung2: a, daemmung }); start = add(punkte[i], a, ab); }
    else { const m = { da: d.da ?? d.di, di: d.di, verbindung: VERBINDUNG[d.reihe] }; setze({ id: `${praefix}-${++nr}`, platzhalter: `Bogen ${bogen.fehlt.toFixed(0)}°`, grund: 'Baumaß ohne Quelle (OFFENE_FRAGEN: formstuecke-rohr, t-stueck-kanal)', system, anschluesse: [{ ort: punkte[i], richtung: neg(e), fluss: 'ein', ...m }, { ort: punkte[i], richtung: a, fluss: 'aus', ...m }] }); }
  }
  return neu;
}
/** what the calculations need of a part: always from the same parameters as the geometry */
const rechenwerte = t => { const d = detail(t); if (!d) throw new Error(`${t.id}: Platzhalter ohne Maße kann nicht gerechnet werden`); return { teil: d, laenge_m: geometrie(t).laenge / 1000, daemmung: t.daemmung ?? 0, nachweis: nachweis(d.id) }; };
module.exports = { SYSTEME, VERBINDUNG, FORMSTUECK, bogenFuer, FLUSS, Modell, anschluesse, geometrie, detail, passt, leitung, rechenwerte, vek: { add, sub, dot, norm, einheit, neg } };
