const test = require('node:test'), assert = require('node:assert/strict'), H = require('../src/heizung.js'), { WertFehlt } = require('../src/daten.js');
const nah = (a, b, e) => assert.ok(Math.abs(a - b) <= e, `${a} statt ${b}`);
test('excess temperature 75/65/20 = 49.83 K (source RECHNER-HK)', () => nah(H.logUebertemperatur(75, 65, 20), 49.83, 0.005));
test('radiator 70/55/20: 42.1 K, factor 0.802, 1600 W need 1995 W (source RECHNER-HK, example 1)', () => { const r = H.heizkoerperNormleistung(1600, { tv: 70, tr: 55, ti: 20 }); nah(r.dT, 42.1, 0.06); nah(r.faktor, 0.802, 0.0005); nah(r.Qn, 1995, 1); assert.match(r.hinweise[0], /Datenblatt/); });
test('infiltration of the example house: 2.0 · 441.4 · 0.05 (source BEUTH-ERRATA)', () => nah(H.infiltration({ Aenv: 441.4 }).q, 44.14, 1e-9));
test('heat load of one room, checked by hand', () => {
  const r = H.heizlastRaum({ raumart: 'ti-wohnen', te: -12, dU: 'dU-kat-a', bauteile: [{ name: 'Außenwand', A: 10, U: 0.2 }, { name: 'Fenster', A: 2, U: 1 }, { name: 'Wand zum Flur', A: 8, U: 1.5, t: 15 }], luft: [{ name: 'Mindestluft', q: 25 }, { name: 'Anlage', q: 30, eta: 0.8 }], rhoCp: 0.34 });
  nah(r.PhiT, 10 * 0.25 * 32 + 2 * 1.05 * 32 + 8 * 1.5 * 5, 1e-9); nah(r.PhiV, 0.34 * 32 * (25 + 6), 1e-9); nah(r.Phi, r.PhiT + r.PhiV, 1e-9); assert.equal(r.ti, 20); assert.equal(r.nachweis.length, 2);
});
test('air without the confirmed heat capacity stops, impossible inputs are refused', () => {
  const b = [{ name: 'Wand', A: 10, U: 0.2 }]; assert.throws(() => H.heizlastRaum({ ti: 20, te: -12, bauteile: b, luft: [{ name: 'x', q: 10 }] }), WertFehlt); assert.throws(() => H.heizlastRaum({ ti: 20, te: 25, bauteile: b })); assert.throws(() => H.heizlastRaum({ ti: 20, te: -12, bauteile: [] })); assert.throws(() => H.heizlastRaum({ ti: 20, te: -12, bauteile: [{ name: 'Wand', A: NaN, U: 0.2 }] })); assert.throws(() => H.logUebertemperatur(55, 60, 20)); assert.match(H.heizlastRaum({ ti: 20, te: -12, bauteile: b }).hinweise[0], /Ohne Lüftung/);
});
test('the main pipe of the real plan: 6998 kg/h in 64x2 run at 0.70 m/s; no smaller pipe stays below 0.75 m/s (PLAN-2021)', () => {
  nah(H.massenstrom(11630, 10, 1.163), 1000, 1e-9); const r = H.rohrWaehlen({ m: 6998, reihe: 'edelstahl-press', vMax: 0.75, rho: 988 }); assert.equal(r.teil.bezeichnung, '64x2'); nah(r.v, 0.696, 0.002);
  assert.throws(() => H.rohrWaehlen({ m: 6998, reihe: 'edelstahl-press', rho: 988 }), WertFehlt); assert.equal(H.rohrWaehlen({ m: 1e6, reihe: 'edelstahl-press', vMax: 0.7, rho: 988 }).teil, null);
});
