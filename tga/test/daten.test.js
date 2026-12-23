const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { D, zeilen, wert, offen, WertFehlt } = require('../src/daten.js'), W = require('../tools/wissen.js');
test('every line has a known source and is not marked as checked', () => {
  const Z = zeilen(); assert.ok(Z.length > 200); const ids = new Set();
  for (const { pfad, zeile } of Z) { assert.ok(Array.isArray(zeile.source) && zeile.source.length, `${pfad} ${zeile.id}: ohne Quelle`); for (const s of zeile.source) assert.ok(D.quellen[s.q], `${zeile.id}: Quelle ${s.q} unbekannt`); assert.ok(zeile.norm, `${zeile.id}: ohne Norm`); assert.equal(zeile.geprueft, false, zeile.id); assert.ok(!ids.has(zeile.id), `doppelt: ${zeile.id}`); ids.add(zeile.id); }
});
test('every source has a publisher and either an address or a file of the client', () => { for (const [k, q] of Object.entries(D.quellen)) { assert.ok(q.titel && q.herausgeber && q.art && q.gelesen, k); assert.ok(q.url ? /^https:\/\//.test(q.url) : /Auftraggeber/.test(q.herausgeber + (q.datei || '')), k); } });
test('all dimensions of the parts are positive and fit together', () => { for (const p of D.details) { for (const k of ['di', 'da', 's', 'l', 'r']) if (k in p) assert.ok(p[k] > 0, `${p.id} ${k}`); if (p.typ === 'Rohr') assert.ok(Math.abs(p.da - 2 * p.s - p.di) < 0.001, p.id); } });
test('weight and content of the sources agree with the dimensions', () => {
  const rho = { Stahl: 7.85, Kupfer: 8.92 }; // g/cm³, only used to find reading errors
  for (const p of D.details.filter(q => q.typ === 'Rohr' && q.gewicht_kg_m)) { const g = rho[p.material] * Math.PI * (p.da - p.s) * p.s / 1000, v = Math.PI * p.di * p.di / 4000; assert.ok(Math.abs(g / p.gewicht_kg_m - 1) < 0.035, `${p.id}: ${g.toFixed(3)} statt ${p.gewicht_kg_m} kg/m`); assert.ok(Math.abs(v - p.inhalt_l_m) < Math.max(0.006, 0.012 * v), `${p.id}: ${v.toFixed(3)} statt ${p.inhalt_l_m} l/m`); }
});
test('a missing value stops the calculation, a confirmed one is used', () => { assert.throws(() => offen('rho-cp-luft'), WertFehlt); assert.equal(offen('rho-cp-luft', 0.34), 0.34); assert.throws(() => offen('rho-cp-luft', -1)); assert.throws(() => wert('gibt-es-nicht')); for (const o of D.offen) assert.ok(o.bestaetigt === false || (o.quelle && o.wert != null), o.id); });
test('the texts are the ones written from the data', () => { for (const [f, s] of [['WISSEN.md', W.wissen()], ['OFFENE_FRAGEN.md', W.fragen()]]) assert.equal(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), s, `${f}: node tga/tools/wissen.js ausführen`); });
test('fittings: every leg is consistent, the size of a bend fits its radius', () => {
  const E = { 12: 18, 15: 22, 18: 22, 22: 23, 28: 24, 35: 26, 42: 36, 54: 40 }; // depth a copper pipe goes into the fitting, the same for all shapes of a size
  for (const p of D.details) {
    if (p.reihe === 'profipress') for (const [l, z, d] of p.typ === 'Bogen' ? [[p.l, p.z, p.da]] : [[p.l1, p.z1, p.da], [p.l2, p.z2, p.da2], [p.l3, p.z3, p.da3]]) assert.ok(Math.abs(l - z - E[d]) <= 2, `${p.id}: ${l} - ${z}`);
    if (p.typ === 'Bogen' && p.r) assert.ok(Math.abs(p.l - p.r * Math.tan(p.winkel * Math.PI / 360)) <= 5.01, p.id);
    if (p.typ === 'Bogen' && p.reihe === 'ht' && p.z1) assert.ok(p.z1 >= p.da / 2 * Math.tan(p.winkel * Math.PI / 360) - 0.5, `${p.id}: z1 kleiner als geometrisch möglich`);
    if (p.typ === 'Abzweig') { const e = p.l - p.z1 - p.z3, t = wert('ht-' + p.da).muffe_t; assert.ok(e > 0.5 * t && e < 1.3 * t, `${p.id}: Einstecklänge ${e}`); }
    if (p.reihe === 'tcpu') assert.ok(p.l2 >= p.di / 2 && 2 * p.l1 > p.di2, p.id);
  }
});
test('radiators: output per metre rises with height and type', () => { const H = D.details.filter(p => p.typ === 'Heizkörper'); for (const a of H) for (const b of H) { if (a.hk_typ === b.hk_typ && a.hoehe > b.hoehe) assert.ok(a.q_n_w_m > b.q_n_w_m && a.gewicht_kg_m > b.gewicht_kg_m); if (a.hoehe === b.hoehe && a.tiefe > b.tiefe) assert.ok(a.q_n_w_m > b.q_n_w_m, a.id + b.id); } });
