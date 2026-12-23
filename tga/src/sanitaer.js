// Plumbing: drinking water after DIN 1988-300, waste water after DIN EN 12056-2 / DIN 1986-100 (system I).
'use strict';
const { D, wert, offen, nachweis } = require('./daten.js'), { zahl, positiv } = require('./pruefen.js'), S = D.sanitaer;
const ID = (praefix, k) => (String(k).startsWith(praefix) ? k : praefix + k);

/** design flows of the outlets: [{ art, anzahl, warm }] -> list of single flows [l/s] */
function durchfluesse(liste, seite = 'kalt') {
  if (!['kalt', 'warm'].includes(seite)) throw new Error(`Seite „${seite}“`); const out = [], ids = [];
  for (const e of liste) { const z = wert(ID('vr-', e.art)), n = zahl(e.anzahl ?? 1, `${e.art}: Anzahl`, { min: 0 }), v = seite === 'kalt' ? z.vr_kalt : z.vr_warm; if (!Number.isInteger(n)) throw new Error(`${e.art}: Anzahl ganzzahlig`); for (let i = 0; i < n; i++) if (v > 0) out.push(v); ids.push(z.id); }
  return { vr: out, ids: [...new Set(ids)] };
}
/** peak flow of a section [l/s]: a · ΣVR^b − c, not above the sum and not below the largest outlet */
function spitzendurchfluss(summe, nutzung, groesster = 0) {
  zahl(summe, 'Summendurchfluss', { min: 0 }); zahl(groesster, 'größter Einzeldurchfluss', { min: 0 }); if (groesster > summe + 1e-9) throw new RangeError('Einzeldurchfluss größer als die Summe'); const z = wert(ID('vs-', nutzung));
  const formel = summe > 0 ? z.a * summe ** z.b - z.c : 0; return { VS: Math.min(summe, Math.max(groesster, formel)), formel, summe, norm: 'DIN 1988-300', nachweis: nachweis(z.id) };
}
/** one flat or bathroom unit: at most the two largest outlets of the section run at once.
 *  The source leaves the shower out when there is a tub in the same bathroom: pass only the outlets that can run together. */
function nutzungseinheit(vr) { const s = [...vr].sort((a, b) => b - a); return { VS: s.slice(0, 2).reduce((x, y) => x + y, 0), norm: 'DIN 1988-300', nachweis: nachweis('ne-zwei') }; }
/** section behind two units: sum of their flows, but not more than the formula over all outlets gives */
function zweiEinheiten(a, b, nutzung) { const sum = nutzungseinheit(a).VS + nutzungseinheit(b).VS, alle = [...a, ...b], f = spitzendurchfluss(alle.reduce((x, y) => x + y, 0), nutzung, Math.max(...alle)); return { VS: Math.min(sum, f.VS), summe: sum, formel: f.formel, norm: 'DIN 1988-300', nachweis: nachweis('ne-zwei', 'ne-summe', f.nachweis[0].id) }; }
/** velocity in a pipe [m/s] for a flow in l/s */
const geschwindigkeit = (q, teil) => positiv(q, 'Durchfluss') / 1000 / (Math.PI * (teil.di / 1000) ** 2 / 4);
/** smallest pipe that keeps the velocity limit; only the house connection has a limit with a source */
function trinkwasserRohr({ q, reihe, abschnitt = 'verteilung', vMax }) {
  const ha = abschnitt === 'hausanschluss', v = ha && vMax == null ? wert('v-ha').wert : offen('v-trinkwasser', vMax), R = D.details.filter(p => p.typ === 'Rohr' && p.reihe === reihe).sort((a, b) => a.di - b.di || a.s - b.s); if (!R.length) throw new Error(`Keine Rohrreihe „${reihe}“`);
  const p = R.find(r => geschwindigkeit(q, r) <= v); if (!p) return { teil: null, grund: `Kein Rohr der Reihe ${reihe} hält ${v} m/s ein` };
  return { teil: p, v: geschwindigkeit(q, p), norm: 'DIN 1988-300', nachweis: nachweis(p.id, ...(ha && vMax == null ? ['v-ha'] : [])), hinweise: ['Nur Geschwindigkeit geprüft: Druckverlust, Mindestfließdruck und Wasseraustausch gesondert nachweisen'] };
}

/** ΣDU and the largest single value: [{ art, anzahl }] */
function anschlusswerte(liste) { let sum = 0, max = 0, wcs = 0, wcMax = 0; const ids = []; for (const g of liste) { const z = wert(ID('du-', g.art)), n = zahl(g.anzahl ?? 1, `${g.art}: Anzahl`, { min: 0 }); sum += n * z.du; if (n) { max = Math.max(max, z.du); ids.push(z.id); if (/^du-wc/.test(z.id)) { wcs += n; wcMax = Math.max(wcMax, z.du); } } } return { sum, max, wcs, wcMax, kuechen: liste.filter(g => ID('du-', g.art) === 'du-spuele').reduce((s, g) => s + (g.anzahl ?? 1), 0), ids: [...new Set(ids)] }; }
/** waste water flow [l/s]: K · √ΣDU, at least the largest single DU */
function schmutzwasserabfluss(liste, nutzung) { const a = anschlusswerte(liste), k = wert(ID('k-', nutzung)), formel = k.k * Math.sqrt(a.sum); return { Qww: Math.max(formel, a.max), formel, ...a, K: k.k, norm: 'DIN EN 12056-2', nachweis: nachweis(k.id, ...a.ids) }; }
/** stack: smallest nominal size with enough capacity, not below the smallest size for WCs and kitchens, never below the pipe before it */
function fallleitung(liste, nutzung, { lueftung = 'haupt', innenradius = false, dnMin = 0 } = {}) {
  if (!['haupt', 'neben'].includes(lueftung)) throw new Error(`Lüftung „${lueftung}“`); const w = schmutzwasserabfluss(liste, nutzung), sp = lueftung + (innenradius ? '_innen' : ''), ids = []; let min = dnMin;
  if (w.wcs) { const z = wert(w.wcMax > 2 ? 'fall-min-wc9' : 'fall-min-wc6'); min = Math.max(min, z.dn); ids.push(z.id); } if (w.kuechen) { const z = wert('fall-min-kueche'); min = Math.max(min, z.dn); ids.push(z.id); }
  const rech = S.fallleitung.find(f => f[sp] >= w.Qww), z = S.fallleitung.find(f => f[sp] >= w.Qww && f.dn >= min); if (!z) return { ...w, dn: null, grund: 'Kein Eintrag der Tabelle reicht' };
  const hinweise = []; if (w.kuechen > 4) hinweise.push('Mehr als vier Küchenabläufe: Mindestnennweite DN 70 gilt nur bis vier'); return { ...w, dn: z.dn, dnRechnerisch: rech.dn, Qmax: z[sp], norm: 'DIN EN 12056-2', nachweis: [...w.nachweis, ...nachweis(z.id, ...ids)], hinweise };
}
/** unventilated branch pipe that collects several outlets */
function sammelanschluss(liste, nutzung, { laenge, boegen = 0, hoehe = 0 } = {}) {
  positiv(laenge, 'Länge'); const a = anschlusswerte(liste), K = wert(ID('k-', nutzung)), sp = { 0.5: 'du_k05', 0.7: 'du_k07', 1: 'du_k10' }[K.k], g = wert('ea-grenzen');
  const z = S.sammelanschluss.find(q => q[sp] >= a.sum && q.l_max_m >= laenge && !(q.dn === 70 && a.wcs) && !([80, 90].includes(q.dn) && a.wcs > 2) && !(a.wcMax > 2 && q.dn < 100) && !(a.wcs && q.dn < 80));
  const hinweise = []; if (boegen > g.boegen_max) hinweise.push(`${boegen} Bögen: über ${g.boegen_max} ist Belüftung nötig`); if (hoehe > g.h_max_m) hinweise.push(`Höhe ${hoehe} m: über ${g.h_max_m} m ist Belüftung nötig`);
  return { ...a, dn: hinweise.length || !z ? null : z.dn, ...(z ? {} : { grund: 'Unbelüftet nicht möglich: belüften oder Netz teilen' }), belueftungNoetig: !z || hinweise.length > 0, norm: 'DIN 1986-100', nachweis: nachweis(K.id, ...a.ids, 'ea-grenzen', ...(z ? [z.id] : [])), hinweise };
}
module.exports = { durchfluesse, spitzendurchfluss, nutzungseinheit, zweiEinheiten, geschwindigkeit, trinkwasserRohr, anschlusswerte, schmutzwasserabfluss, fallleitung, sammelanschluss };
