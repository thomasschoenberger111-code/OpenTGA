// Ventilation: air volume of flats (DIN 1946-6) and other buildings (DIN EN 16798-1), duct size, friction of a branch.
'use strict';
const { D, wert, offen, nachweis } = require('./daten.js'), { zahl, positiv } = require('./pruefen.js'), { frictionFactor } = require('../../web/src/calc.js'), L = D.lueftung;

/** air volumes of a flat [m³/h] by its area */
function wohnung(A, { belegung = 'gering', waermeschutz = 'hoch' } = {}) {
  positiv(A, 'Fläche'); const z = wert('nl-formel'), fs = L.feuchteschutz.find(f => f.belegung.startsWith(belegung) && f.waermeschutz.startsWith(waermeschutz)); if (!fs) throw new Error(`Belegung „${belegung}“, Wärmeschutz „${waermeschutz}“`);
  const nl = z.a * A * A + z.b * A + z.c, amax = -z.b / (2 * z.a), st = Object.fromEntries(L.stufen.map(s => [s.id, nl * s.f]));
  return { feuchteschutz: nl * fs.f, reduziert: st['st-rl'], nennlueftung: st['st-nl'], intensiv: st['st-il'], norm: 'DIN 1946-6', nachweis: nachweis('nl-formel', fs.id, 'st-rl', 'st-nl', 'st-il'), hinweise: A > amax ? [`Über ${amax.toFixed(0)} m² fällt die Formel wieder: nicht mehr anwendbar`] : [] };
}
/** effective infiltration of a flat for the ventilation concept [m³/h]: e_z · V · n50 */
function infiltrationKonzept({ A, h = null, geschosse = 'mehrgeschossig', wind = 'schwach', n50 }) { const e = L.infiltration.find(i => i.geschosse === geschosse && i.wind === wind); if (!e) throw new Error('Geschosse oder Wind unbekannt'); const ids = [e.id]; if (n50 == null) { n50 = wert('n50-bestand').n50; ids.push('n50-bestand'); } positiv(h, 'lichte Raumhöhe'); return { q: e.e_z * positiv(A, 'Fläche') * h * n50, norm: 'DIN 1946-6', nachweis: nachweis(...ids) }; }
/** is a ventilation measure needed? */
function lueftungskonzept(o) { const w = wohnung(o.A, o), i = infiltrationKonzept(o); return { massnahmeNoetig: i.q < w.feuchteschutz, infiltration: i.q, feuchteschutz: w.feuchteschutz, norm: 'DIN 1946-6', nachweis: [...i.nachweis, ...w.nachweis] }; }
/** outside air of a room in a non-residential building [m³/h]: persons + area */
function nichtwohnraum({ personen, A, kategorie = 'II', gebaeude = 'arm' }) {
  zahl(personen, 'Personen', { min: 0 }); positiv(A, 'Fläche'); const z = wert('nw-' + kategorie), sp = { sehr_arm: 'q_flaeche_sehr_arm', arm: 'q_flaeche_arm', nicht_arm: 'q_flaeche_nicht_arm' }[gebaeude]; if (!sp) throw new Error(`Gebäude „${gebaeude}“`);
  const qP = personen * z.q_person, qA = A * z[sp]; return { q: qP + qA, qP, qA, jePerson: personen ? (qP + qA) / personen : null, norm: 'DIN EN 16798-1', nachweis: nachweis(z.id) };
}
/** velocity in a round duct [m/s] */
const geschwindigkeit = (q, teil) => positiv(q, 'Luftmenge') / 3600 / (Math.PI * (teil.di / 1000) ** 2 / 4);
/** smallest round duct of the series that keeps the velocity the planner allows */
function kanalWaehlen({ q, vMax, reihe = 'wickelfalz' }) { const v = offen('v-kanal', vMax), R = D.details.filter(p => p.typ === 'Luftkanal rund' && p.reihe === reihe).sort((a, b) => a.di - b.di), p = R.find(r => geschwindigkeit(q, r) <= v); return p ? { teil: p, v: geschwindigkeit(q, p), norm: p.norm, nachweis: nachweis(p.id), hinweise: ['Nur Geschwindigkeit geprüft'] } : { teil: null, grund: `Kein Kanal hält ${v} m/s ein` }; }
/**
 * pressure loss of a branch [Pa]: friction after Darcy-Weisbach / Colebrook-White plus fittings.
 * strang: [{ name, q, teil, L, einzel: [{ name, zeta, quelle }] }]; a zeta value without its source is refused.
 */
function druckverlust(strang, { rho, nu, k } = {}) {
  const st = rho != null && nu != null ? { rho: positiv(rho, 'Dichte'), nu: positiv(nu, 'Viskosität') } : offen('luft-stoffwerte'), kk = offen('k-wickelfalz', k), ids = new Set();
  const teile = strang.map(t => { const v = geschwindigkeit(t.q, t.teil), d = t.teil.di / 1000, re = v * d / st.nu, lam = frictionFactor(re, d, kk / 1000), pd = st.rho * v * v / 2, R = lam / d * pd; ids.add(t.teil.id);
    const e = (t.einzel || []).map(x => { zahl(x.zeta, `${t.name}, ${x.name}: Zeta`); if (!x.quelle) throw new Error(`${t.name}, ${x.name}: Zeta-Wert ohne Quelle`); return { ...x, dp: x.zeta * pd }; }); const dpr = R * zahl(t.L, `${t.name}: Länge`, { min: 0 }), dpz = e.reduce((s, x) => s + x.dp, 0); return { name: t.name, v, R, dpReibung: dpr, dpEinzel: dpz, dp: dpr + dpz, einzel: e }; });
  return { teile, dp: teile.reduce((s, t) => s + t.dp, 0), norm: 'Darcy-Weisbach / Colebrook-White', nachweis: nachweis(...ids), hinweise: teile.every(t => !t.einzel.length) ? ['Ohne Einzelwiderstände: Zeta-Werte des Herstellers fehlen'] : [] };
}
module.exports = { wohnung, infiltrationKonzept, lueftungskonzept, nichtwohnraum, geschwindigkeit, kanalWaehlen, druckverlust };
