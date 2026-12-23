// Heating: design heat load of one room, radiator, pipe size. Only values of tga/data; what is missing there must be given.
'use strict';
const { D, wert, offen, nachweis } = require('./daten.js'), { zahl, positiv } = require('./pruefen.js');

/** logarithmic excess temperature [K]; DIN EN 442 */
function logUebertemperatur(tv, tr, ti) {
  zahl(tv, 'Vorlauf'); zahl(tr, 'Rücklauf'); zahl(ti, 'Raum'); if (!(tv > tr && tr > ti)) throw new RangeError(`Vorlauf > Rücklauf > Raum verlangt: ${tv}/${tr}/${ti}`);
  return (tv - tr) / Math.log((tv - ti) / (tr - ti));
}
/** output of a radiator at other temperatures: Q = Qn (dT / 49.83)^n. n from the data sheet, else the guide value for panel radiators */
function heizkoerperLeistung(Qn, t, n) {
  positiv(Qn, 'Normleistung'); const dT = logUebertemperatur(t.tv, t.tr, t.ti), exp = n == null ? wert('hk-n-platte').wert : positiv(n, 'Exponent n'), f = (dT / wert('hk-dt-norm').wert) ** exp;
  return { Q: Qn * f, faktor: f, dT, n: exp, norm: 'DIN EN 442', nachweis: nachweis('hk-dt-norm', ...(n == null ? ['hk-n-platte'] : [])), hinweise: n == null ? ['Exponent n = Richtwert für Plattenheizkörper: Wert des Datenblatts einsetzen'] : [] };
}
/** standard output (75/65/20) a radiator must have to give Q at the design temperatures */
function heizkoerperNormleistung(Q, t, n) { positiv(Q, 'Leistung'); const r = heizkoerperLeistung(1, t, n); return { ...r, Qn: Q / r.faktor, Q }; }

/** infiltration of a zone [m³/h]: (q_env,50 · A_env + q_ATD,50) · f_qv · f_e; DIN/TS 12831-1 */
function infiltration({ Aenv, qATD = 0, fe = 1, qenv50, fqv }) {
  positiv(Aenv, 'Hüllfläche'); zahl(qATD, 'Außenluftdurchlässe', { min: 0 }); const ids = []; if (qenv50 == null) { qenv50 = wert('qenv50-hoch').wert; ids.push('qenv50-hoch'); } if (fqv == null) { fqv = wert('fqv-normal').wert; ids.push('fqv-normal'); }
  return { q: (qenv50 * Aenv + qATD) * fqv * fe, norm: 'DIN EN 12831-1 / DIN/TS 12831-1', nachweis: nachweis(...ids), hinweise: ids.length ? ['Standardwerte für hohe Luftdichtheit und normale Abschirmung: am Gebäude prüfen'] : [] };
}
/**
 * heat load of one room (standard case, without heating-up): transmission through every part with its own neighbour
 * temperature, thermal bridges as addition to parts against outside, air volume with or without heat recovery.
 * raum: { ti | raumart, te, bauteile: [{ name, A, U, t }], dU: id, luft: [{ name, q, t, eta }], rhoCp }
 */
function heizlastRaum(raum) {
  const ids = []; let ti = raum.ti; if (ti == null) { ti = wert(raum.raumart).wert; ids.push(raum.raumart); } zahl(ti, 'Innentemperatur'); const te = zahl(raum.te, 'Norm-Außentemperatur'); if (!(ti > te)) throw new RangeError('Innentemperatur muss über der Außentemperatur liegen');
  const dUz = wert(raum.dU || 'dU-uebrige'); ids.push(dUz.id); if (!raum.bauteile || !raum.bauteile.length) throw new Error('Raum ohne Bauteile');
  const T = raum.bauteile.map(b => { const A = positiv(b.A, `${b.name}: Fläche`), U = positiv(b.U, `${b.name}: U-Wert`), aussen = b.t == null, t = aussen ? te : zahl(b.t, `${b.name}: Temperatur dahinter`), dU = aussen ? dUz.wert : 0; return { name: b.name, A, U, dU, dT: ti - t, W: A * (U + dU) * (ti - t) }; });
  const luft = raum.luft || [], c = luft.length ? offen('rho-cp-luft', raum.rhoCp) : 0;
  const V = luft.map(l => { const q = zahl(l.q, `${l.name}: Luftmenge`, { min: 0 }), t = l.t == null ? te : l.t, eta = zahl(l.eta || 0, `${l.name}: Rückwärmzahl`, { min: 0, max: 1 }); return { name: l.name, q, eta, dT: ti - t, W: c * q * (ti - t) * (1 - eta) }; });
  const s = L => L.reduce((x, y) => x + y.W, 0), PT = s(T), PV = s(V);
  return { ti, te, transmission: T, lueftung: V, PhiT: PT, PhiV: PV, Phi: PT + PV, norm: 'DIN EN 12831-1 mit DIN/TS 12831-1, Standardfall ohne Aufheizzuschlag', nachweis: nachweis(...ids), hinweise: [...(luft.length ? [] : ['Ohne Lüftungsverlust gerechnet: Mindestluftwechsel und Infiltration fehlen']), 'Erdreich vereinfacht über die angegebene Temperatur dahinter'] };
}
/** mass flow [kg/h] of a heat load; cp in Wh/(kg·K) */
function massenstrom(Q, spreizung, cp) { positiv(Q, 'Leistung'); positiv(spreizung, 'Spreizung'); return Q / (offen('cp-wasser', cp) * spreizung); }
/** velocity in a pipe of the library [m/s] */
const geschwindigkeit = (m, teil, rho) => positiv(m, 'Massenstrom') / 3600 / positiv(rho, 'Dichte') / (Math.PI * (teil.di / 1000) ** 2 / 4);
/** smallest pipe of a series that keeps the velocity the planner allows */
function rohrWaehlen({ m, reihe, vMax, rho }) {
  const v = offen('v-heizung', vMax), R = D.details.filter(p => p.typ === 'Rohr' && p.reihe === reihe).sort((a, b) => a.di - b.di || a.s - b.s); if (!R.length) throw new Error(`Keine Rohrreihe „${reihe}“`); const r = offen('wasser-dichte', rho);
  const p = R.find(q => geschwindigkeit(m, q, r) <= v); if (!p) return { teil: null, grund: `Kein Rohr der Reihe ${reihe} hält ${v} m/s ein` };
  return { teil: p, v: geschwindigkeit(m, p, r), norm: p.norm, nachweis: nachweis(p.id), hinweise: ['Druckverlust und Abgleich sind damit nicht nachgewiesen', ...(p.strittig ? [p.strittig] : [])] };
}
module.exports = { logUebertemperatur, heizkoerperLeistung, heizkoerperNormleistung, infiltration, heizlastRaum, massenstrom, geschwindigkeit, rohrWaehlen };
