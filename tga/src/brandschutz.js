// Fire protection: what a pipe, cable or duct needs where it goes through a fire-rated wall or floor (LAR / MLAR, M-LüAR).
// The result is a proposal with its paragraph. Whenever something is unknown the answer is "pruefen", never "nothing needed".
'use strict';
const { wert, nachweis } = require('./daten.js'), { zahl, positiv } = require('./pruefen.js');
const KLASSEN = ['feuerhemmend', 'hochfeuerhemmend', 'feuerbeständig'];
const STATUS = { frei: 'keine Anforderung', erleichterung: 'Erleichterung möglich', schott: 'Abschottung nötig', klappe: 'Brandschutzklappe nötig', pruefen: 'prüfen' };

/**
 * bauteil: { art: 'wand' | 'decke' | 'brandwand' | 'treppenraumwand', klasse: null (no requirement) | class | undefined (unknown), dicke [mm] }
 * leitung: { art: 'rohr' | 'kabel' | 'kanal', brennbar, medium_brennbar, da, beschichtung, daemmung: { dicke, brennbar, schmelz }, spalt, verschluss: 'mineral' | 'schaum',
 *            nachbarn: [{ da, brennbar, abstand, gedaemmt }], system: '18017-3' | 'kueche', nutzungseinheit_m2 } — all lengths in mm
 */
function durchfuehrung(bauteil, leitung) {
  const r = { status: null, massnahme: '', bedingungen: [], pruefen: [], hinweise: [], ids: [] }, use = (...i) => r.ids.push(...i);
  const ende = (status, massnahme) => ({ status, massnahme, bedingungen: r.bedingungen, pruefen: r.pruefen, hinweise: r.hinweise, norm: leitung.art === 'kanal' ? 'M-LüAR' : 'LAR / MLAR', nachweis: nachweis(...new Set(r.ids)) });
  if (!['rohr', 'kabel', 'kanal'].includes(leitung.art)) throw new Error(`Leitung „${leitung.art}“`);
  if (bauteil.klasse === null) return ende(STATUS.frei, 'Bauteil ohne Anforderung an den Feuerwiderstand');
  if (bauteil.klasse === undefined || !KLASSEN.includes(bauteil.klasse)) { r.pruefen.push('Feuerwiderstand des Bauteils ist nicht bekannt'); return ende(STATUS.pruefen, 'Anforderung an das Bauteil beim Brandschutzkonzept klären'); }
  if (leitung.art === 'kanal') {
    use('lue-klappe', 'lue-ausloesung', 'lue-rest'); r.bedingungen.push(`Restöffnung mit Mineralfaser bis ${wert('lue-rest').spalt_mineral_mm} mm, Schmelzpunkt über ${wert('lue-rest').schmelz_min_C} °C`);
    if (leitung.system === 'kueche') { use('lue-kueche', 'lue-kueche-rein'); r.pruefen.push('gewerbliche Küchenabluft: Leitung ab Austritt aus der Küche'); return ende(STATUS.pruefen, `Abluftleitung ${wert('lue-kueche').klasse}, nichtbrennbar; keine gewöhnliche Klappe ohne Eignungsnachweis für fetthaltige Luft`); }
    if (leitung.system === '18017-3') { use('lue-18017'); const z = wert('lue-18017'); if (bauteil.art === 'decke') { r.bedingungen.push(`Anschluss bis ${z.anschluss_max_cm2} cm², Hauptleitung bis ${z.hauptleitung_max_cm2} cm²`); return ende(STATUS.erleichterung, 'Absperrvorrichtung für Lüftung nach DIN 18017-3 mit Verwendbarkeitsnachweis'); } r.hinweise.push('Die Erleichterung nach 7.2 gilt nicht für die Trennung innerhalb eines Geschosses'); }
    else if (leitung.nutzungseinheit_m2 > 0 && leitung.nutzungseinheit_m2 <= wert('lue-ne200').a_max_m2) { use('lue-ne200'); r.hinweise.push(`Nutzungseinheit bis ${wert('lue-ne200').a_max_m2} m²: Absperrvorrichtung nach 7.1 statt Klappe möglich, Hauptleitung bis ${wert('lue-ne200').hauptleitung_max_cm2} cm²`); }
    return ende(STATUS.klappe, `Brandschutzklappe für ein ${bauteil.klasse}es Bauteil, Einbau nach Verwendbarkeitsnachweis`);
  }
  const schott = () => ende(STATUS.schott, `geprüfte Abschottung für ein ${bauteil.klasse}es Bauteil mit Verwendbarkeitsnachweis`);
  if (['brandwand', 'treppenraumwand'].includes(bauteil.art)) { r.pruefen.push('Ob die Erleichterungen hier gelten, ist im Richtlinientext nachzusehen'); use('lar-abstand'); return schott(); }
  if (leitung.brennbar === undefined) { r.pruefen.push('Baustoff der Leitung ist nicht bekannt'); use('lar-abstand'); return ende(STATUS.pruefen, 'Baustoff klären, sonst geprüfte Abschottung'); }
  if (leitung.art === 'kabel') { const z = wert('lar-kabel-fh'); use('lar-kabel-fh', 'lar-abstand'); if (bauteil.art === 'wand' && bauteil.klasse === 'feuerhemmend' && positiv(leitung.da, 'Durchmesser') <= z.d_max_mm) { r.bedingungen.push(`Spalt bis ${z.spalt_mineral_mm} mm mit Mineralfaser über ${z.schmelz_min_C} °C oder mit aufschäumendem Baustoff schließen`); return ende(STATUS.erleichterung, 'einzelnes Kabel oder Bündel durch feuerhemmende Wand ohne Abschottung'); } return schott(); }
  // pipe
  const da = positiv(leitung.da, 'Außendurchmesser'), dick = wert('lar-dicke').dicke_mm[bauteil.klasse], fehlt = []; use('lar-dicke', 'lar-abstand');
  if (leitung.brennbar && leitung.medium_brennbar !== false) { r.pruefen.push('brennbares Rohr: Erleichterung nur für nichtbrennbare Medien'); return schott(); }
  if (bauteil.dicke == null) { r.pruefen.push('Dicke des Bauteils ist nicht bekannt'); fehlt.push('dicke'); } else if (zahl(bauteil.dicke, 'Bauteildicke', { min: 0 }) < dick) { r.hinweise.push(`Bauteil ${bauteil.dicke} mm dick, für die Erleichterung mindestens ${dick} mm`); return schott(); }
  const g = leitung.daemmung;
  if (g && g.dicke > 0) {
    const z = wert('lar-daemm'); use('lar-daemm'); if (g.brennbar !== false) { use('lar-daemm-br'); r.bedingungen.push(`im Durchgang nichtbrennbare Dämmung über ${z.schmelz_min_C} °C, weiterführende brennbare Dämmung beidseits auf ${wert('lar-daemm-br').laenge_mm} mm schützen`); } else if (g.schmelz != null && g.schmelz < z.schmelz_min_C) { r.hinweise.push(`Dämmung schmilzt unter ${z.schmelz_min_C} °C`); return schott(); } else if (g.schmelz == null) r.bedingungen.push(`Dämmung mit Schmelzpunkt über ${z.schmelz_min_C} °C`);
    for (const n of leitung.nachbarn || []) if (n.abstand < z.abstand_mm) { r.hinweise.push(`Abstand zur nächsten Leitung ${Math.round(n.abstand)} mm, verlangt ${z.abstand_mm} mm`); return schott(); }
  }
  const regel = wert(leitung.brennbar ? 'lar-rohr-br' : 'lar-rohr-nb'); use(regel.id); if (da > regel.da_max_mm) { r.hinweise.push(`Außendurchmesser ${da} mm, Erleichterung bis ${regel.da_max_mm} mm`); return schott(); }
  if (!leitung.brennbar && leitung.beschichtung > regel.beschichtung_max_mm) { r.hinweise.push(`Beschichtung ${leitung.beschichtung} mm, erlaubt ${regel.beschichtung_max_mm} mm`); return schott(); }
  if (!(g && g.dicke > 0)) for (const n of leitung.nachbarn || []) { const f = leitung.brennbar || n.brennbar ? wert('lar-rohr-br').abstand_faktor : regel.abstand_faktor, soll = f * Math.max(da, n.da); if (n.abstand < soll) { use('lar-rohr-br'); r.hinweise.push(`Abstand zur nächsten Leitung ${Math.round(n.abstand)} mm, verlangt ${Math.round(soll)} mm`); return schott(); } }
  const s = wert('lar-spalt'); use('lar-spalt'); if (leitung.spalt != null) { const max = leitung.verschluss === 'schaum' ? s.spalt_schaum_mm : s.spalt_mineral_mm; if (leitung.spalt > max) { r.hinweise.push(`Restspalt ${leitung.spalt} mm, erlaubt ${max} mm`); return schott(); } }
  r.bedingungen.push(`Restspalt bis ${s.spalt_mineral_mm} mm mit Mineralfaser über ${s.schmelz_min_C} °C oder bis ${s.spalt_schaum_mm} mm mit aufschäumendem Baustoff, sonst Mörtel oder Beton in Bauteildicke prüfen`);
  if (fehlt.length) return ende(STATUS.pruefen, 'Angaben fehlen für die Erleichterung, sonst geprüfte Abschottung');
  return ende(STATUS.erleichterung, `Durchführung nach Abschnitt ${g && g.dicke > 0 ? '4.3.3' : '4.3.1 / 4.3.2'} ohne geprüfte Abschottung`);
}
module.exports = { durchfuehrung, STATUS, KLASSEN };
