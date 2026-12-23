// Compares the sizes and numbers of the existing program (web/src) with the knowledge base; changes nothing there: node tga/tools/bestand.js
'use strict';
const fs = require('fs'), path = require('path'), W = f => require('../../web/src/' + f), C = W('calc.js'), Bm = W('building.js'), Site = W('site.js'), Pl = W('planning.js'); Object.assign(global, C, Bm, Site, Pl);
const S = W('systems.js'), V = W('vent.js'), { D, wert } = require('../src/daten.js'), zahl = v => (v == null ? '–' : String(+(+v).toFixed(3)).replace('.', ','));

/** @returns {{ was, wo, programm, wissen, urteil: 'gleich' | 'abweichend' | 'ohne Quelle', bezug }[]} */
function vergleich() {
  const R = [], z = (was, wo, programm, soll, bezug, tol = 1e-9) => R.push({ was, wo, programm, wissen: soll, urteil: soll == null ? 'ohne Quelle' : Math.abs(programm - soll) <= tol ? 'gleich' : 'abweichend', bezug });
  const K = 'web/src/calc.js, CATALOG', q = (reihe, name) => D.details.find(d => d.reihe === reihe && d.bezeichnung.replace(',', '.') === name.replace(',', '.'));
  for (const [n, da, s] of C.CATALOG.steel.sizes) { const d = q('gewinderohr-m', n); z(`Stahlrohr ${n}, da`, K, da, d?.da, d?.id); z(`Stahlrohr ${n}, Wanddicke`, K, s, d?.s, d?.id); }
  for (const [n, da, s] of C.CATALOG.copper.sizes) { const d = q('kupfer', n); z(`Kupferrohr ${n}, da`, K, da, d?.da, d?.id || 'keine Quelle in tga/data'); z(`Kupferrohr ${n}, Wanddicke`, K, s, d?.s, d?.id || 'keine Quelle in tga/data'); }
  for (const [n, da] of C.CATALOG.mlcp.sizes) z(`Mehrschichtverbundrohr ${n}`, K, da, null, 'keine Quelle in tga/data');
  for (const [k, n] of [['copper', 'k-kupfer'], ['steel', 'k-stahl'], ['mlcp', 'k-kupfer']]) z(`Rauheit ${k}`, K, C.CATALOG[k].k_mm, null, n);
  const cr = C.DEFAULT_CRITERIA(); z('Geschwindigkeit Heizung, höchstens', 'web/src/calc.js, DEFAULT_CRITERIA', cr.v_max, null, 'v-heizung'); z('Druckgefälle Heizung, höchstens', 'web/src/calc.js, DEFAULT_CRITERIA', cr.r_max, null, 'v-heizung'); for (const k in cr.zeta) z(`Zeta ${k}`, 'web/src/calc.js, DEFAULT_CRITERIA', cr.zeta[k], null, 'zeta-rohr');
  const FX = 'web/src/systems.js, FIXTURES'; for (const [k, vr, du] of [['wc', 'vr-wc-spk', 'du-wc-6'], ['wt', 'vr-waschtisch', 'du-waschtisch'], ['du', 'vr-dusche', 'du-dusche-o'], ['bw', 'vr-wanne', 'du-ba-50'], ['sp', 'vr-spuele', 'du-spuele'], ['gs', 'vr-gs', 'du-gs'], ['wm', 'vr-wm', 'du-wm-6']]) { const f = S.FIXTURES[k]; z(`${f.name[0]}, Durchfluss kalt`, FX, f.c, wert(vr).vr_kalt, vr); z(`${f.name[0]}, DU`, FX, f.du, du === 'du-ba-50' ? D.sanitaer.du.find(x => /wanne/i.test(x.gegenstand))?.du : wert(du).du, du === 'du-ba-50' ? D.sanitaer.du.find(x => /wanne/i.test(x.gegenstand))?.id || 'Badewanne fehlt in der DU-Tabelle' : du); }
  for (const x of [0.5, 1, 2, 5]) { const s = wert('vs-wohnen'); z(`Spitzendurchfluss Wohnen bei ${zahl(x)} l/s`, 'web/src/systems.js, peakFlow', S.peakFlow(x, 0.15), Math.max(0.15, Math.min(x, s.a * x ** s.b - s.c)), 'vs-wohnen', 1e-6); }
  for (const [dn, cap] of S.DRAIN_DN) z(`Abfluss liegend DN ${dn}, Abflussvermögen`, 'web/src/systems.js, DRAIN_DN', cap, null, 'abfluss-liegend');
  for (const k of ['I', 'II', 'III']) { const n = wert('nw-' + k); z(`Kategorie ${k}, je Person`, 'web/src/vent.js, VENT_CAT', V.VENT_CAT[k][0], n.q_person_ls * 3.6, n.id, 1e-6); z(`Kategorie ${k}, je m²`, 'web/src/vent.js, VENT_CAT', V.VENT_CAT[k][1], n.q_flaeche_arm, n.id, 0.051); }
  for (const dn of V.VENT_DN) z(`Kanal DN ${dn}`, 'web/src/vent.js, VENT_DN', dn, D.details.find(d => d.typ === 'Luftkanal rund' && d.dn === dn)?.di, 'wickelfalz-' + dn); z('Rauheit Wickelfalzrohr', 'web/src/vent.js, AIR', V.AIR.k * 1000, null, 'k-wickelfalz'); z('Dichte Luft', 'web/src/vent.js, AIR', V.AIR.rho, null, 'luft-stoffwerte'); z('Viskosität Luft · 10⁵', 'web/src/vent.js, AIR', V.AIR.nu * 1e5, null, 'luft-stoffwerte'); z('Wärmekapazität Luft', 'web/src/vent.js, AIR; web/src/heat.js', V.AIR.cp, null, 'rho-cp-luft');
  for (const [k, n] of [['kitchen', 'Küche'], ['bath', 'Bad'], ['wc', 'WC']]) z(`Abluft ${n}`, 'web/src/vent.js, EXT_DWELL', { kitchen: 40, bath: 40, wc: 20 }[k], null, 'ab-bad-wc-kueche');
  for (const [w, q100] of [[2.5, 100], [3, 101]]) z(`Geschwindigkeit Wohnung ${q100 > 100 ? 'über' : 'bis'} 100 m³/h, höchstens`, 'web/src/vent.js, ventVmax', V.ventVmax(q100, true), null, 'v-kanal'); 
  return R;
}
/** the demo house of the program: which of the drawn pipes and ducts have a library line behind their size */
function beispielhaus() {
  const N = new Proxy({}, { get: (_, k) => String(k) }), B = Bm.demoBuilding(N), net = Bm.demoNetwork(N), P = { nodes: net.nodes, segs: net.segs, supply_temp_c: 55, return_temp_c: 45, criteria: C.DEFAULT_CRITERIA(), building: B };
  const G = Bm.buildingGeometry(B), WL = Bm.wallLayout(B, G), HL = Bm.roomHeatLoads(B, G, Bm.airflowNetwork(B, G)); for (const n of Object.values(P.nodes)) if (n.kind === 'terminal') { const r = Bm.roomAt(B, n.x, n.y, n.z); if (r) n.demand_w = Math.ceil(HL.rooms[r.id].total * 1.1 / 10) * 10; }
  const o = S.buildSystems(P, B, G, WL, C.solveNetwork(P)), g = new Map(), hat = d => D.details.some(p => p.typ !== 'Bogen' && (Math.abs(p.da - d) < 0.05 || (p.typ === 'Luftkanal rund' && Math.abs(p.di - d) < 0.05)));
  for (const l of o.lines) { const k = `${l.sys}|${l.d}`, e = g.get(k) || { sys: l.sys, d: l.d, n: 0, m: 0, quelle: hat(l.d) }; e.n++; e.m += Math.hypot(...l.a.map((x, i) => x - l.b[i])) / 1000; g.set(k, e); }
  return { zahl: o.lines.length, gruppen: [...g.values()].sort((a, b) => a.sys.localeCompare(b.sys) || a.d - b.d) };
}
function text() {
  const R = vergleich(), n = u => R.filter(r => r.urteil === u).length, H = beispielhaus(), ohne = H.gruppen.filter(q => !q.quelle), T = (L, f, k) => `| ${k.join(' | ')} |\n|${k.map(() => ' --- |').join('')}\n${L.map(r => `| ${f(r).join(' | ')} |`).join('\n')}\n`;
  return `# Prüfung des vorhandenen Programms

Erzeugt mit \`node tga/tools/bestand.js\`. Verglichen werden Maße und Zahlen in \`web/src/\` mit den Daten in \`tga/data/\`. Am Programm ist nichts geändert.

**${R.length} Werte verglichen: ${n('gleich')} gleich, ${n('abweichend')} abweichend, ${n('ohne Quelle')} ohne Quelle.**

## Abweichend

${T(R.filter(r => r.urteil === 'abweichend'), r => [r.was, r.wo, zahl(r.programm), zahl(r.wissen), r.bezug], ['Wert', 'Stelle', 'Programm', 'Wissen', 'Datensatz'])}
## Ohne Quelle

Diese Zahlen rechnet das Programm, in \`tga/data/\` gibt es dafür keinen Beleg. Das heißt nicht, dass sie falsch sind.

${T(R.filter(r => r.urteil === 'ohne Quelle'), r => [r.was, r.wo, zahl(r.programm), r.bezug], ['Wert', 'Stelle', 'Programm', 'offene Frage'])}
## Gezeichnetes Netz im Beispielhaus

Das Programm legt ${H.zahl} Leitungsstücke. Ihre Geometrie entsteht aus einem Durchmesser an der Linie, nicht aus einem Bauteil mit Quelle; Bögen und T-Stücke haben kein eigenes Bauteil. ${ohne.reduce((s, q) => s + q.n, 0)} Stücke haben einen Außendurchmesser, den kein Rohr und kein Kanal in \`tga/data/details.json\` hat:

${T(ohne, q => [q.sys, zahl(q.d), q.n, zahl(+q.m.toFixed(1))], ['System im Programm', 'da mm', 'Stücke', 'm'])}`;
}
const ZIEL = path.join(__dirname, '..', 'BESTAND.md');
if (require.main === module) { fs.writeFileSync(ZIEL, text()); console.log(text().split('\n').slice(4, 7).join('\n')); }
module.exports = { vergleich, beispielhaus, text, ZIEL };
