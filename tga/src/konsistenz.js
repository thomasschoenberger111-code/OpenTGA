// Consistency of a model: does the view follow the parameters, do neighbours fit, does every part have a source. Runs after every change of a Modell.
'use strict';
const { D } = require('./daten.js'), M = require('./modell.js'), IDX = new Set(D.details.map(d => d.id));
const nahe = (a, b, tol) => Array.isArray(a) ? Array.isArray(b) && a.length === b.length && a.every((x, i) => nahe(x, b[i], tol)) : typeof a === 'number' ? typeof b === 'number' && Math.abs(a - b) <= tol : a === b;

/** @returns {{ fehler: {art, teile, text}[], hinweise: {art, teile, text}[] }} */
function pruefe(modell) {
  const fehler = [], hinweise = [], F = (art, teile, text) => fehler.push({ art, teile, text }), H = (art, teile, text) => hinweise.push({ art, teile, text }), ids = new Set(), ok = new Map();
  for (const t of modell.teile) {
    if (ids.has(t.id)) F('kennung', [t.id], 'Kennung doppelt vergeben'); ids.add(t.id);
    const sys = M.SYSTEME[t.system]; if (!sys) F('system', [t.id], `unbekanntes System „${t.system}“`);
    if (t.platzhalter) H('platzhalter', [t.id], `${t.platzhalter}: kein Bauteil in der Bibliothek${t.grund ? ' – ' + t.grund : ''}`);
    else if (!t.detail || !IDX.has(t.detail)) { F('quelle', [t.id], `Bauteil „${t.detail ?? 'ohne Angabe'}“ steht nicht in der Bibliothek: Maße ohne Quelle`); continue; }
    else {
      const d = M.detail(t); if (!d.source?.length) F('quelle', [t.id], 'Bauteil ohne Quelle');
      for (const k of ['dn', 'da', 'di', 's', 'l', 'r', 'material']) if (t[k] !== undefined && !nahe(t[k], d[k] ?? null, 0.01)) F('parameter', [t.id], `${k} = ${t[k]} am Teil, ${d[k]} in der Bibliothek`);
      if (sys && !d.kategorie.includes(sys.kategorie)) F('system', [t.id], `${d.bezeichnung} (${d.kategorie.join(', ')}) in ${sys.name}`);
      if (!d.geprueft) H('ungeprueft', [t.id], `${d.id}: Quelle nicht geprüft`);
    }
    try { ok.set(t.id, M.anschluesse(t)); const g = M.geometrie(t); if (modell.ansicht) { const v = modell.ansicht[t.id]; if (!v) F('ansicht', [t.id], 'fehlt in der Ansicht'); else for (const k of Object.keys(g)) if (!nahe(g[k], v[k], 0.01)) F('ansicht', [t.id], `Ansicht zeigt ${k} = ${JSON.stringify(v[k])}, aus den Parametern folgt ${JSON.stringify(g[k])}`); } } catch (e) { F('parameter', [t.id], e.message); }
  }
  if (modell.ansicht) for (const id of Object.keys(modell.ansicht)) if (!ids.has(id)) F('ansicht', [id], 'steht in der Ansicht, aber nicht im Modell');
  const belegt = new Map();
  for (const v of modell.verbindungen) {
    const paar = [v.a[0], v.b[0]], a = ok.get(v.a[0])?.[v.a[1]], b = ok.get(v.b[0])?.[v.b[1]]; if (!a || !b) { if (!ids.has(v.a[0]) || !ids.has(v.b[0]) || (ok.has(v.a[0]) && ok.has(v.b[0]))) F('verbindung', paar, 'Verbindung zeigt auf einen Anschluss, den es nicht gibt'); continue; }
    for (const r of M.passt(a, b)) F(r.art, paar, r.text); for (const e of [v.a, v.b]) { const k = e.join('#'); if (belegt.has(k)) F('verbindung', [e[0]], `Anschluss ${e[1]} doppelt belegt`); belegt.set(k, true); }
  }
  // ends that touch without being joined: the same rules, otherwise a wrong neighbour stays unseen
  const frei = []; for (const [id, an] of ok) for (const a of an) if (!belegt.has(id + '#' + a.nr)) frei.push({ id, ...a });
  for (let i = 0; i < frei.length; i++) for (let j = i + 1; j < frei.length; j++) { const a = frei[i], b = frei[j]; if (a.id === b.id || Math.hypot(...a.ort.map((x, k) => x - b.ort[k])) > 1) continue; const r = M.passt(a, b); if (r.length) r.forEach(q => F(q.art, [a.id, b.id], q.text)); else H('offen', [a.id, b.id], 'Enden berühren sich, sind aber nicht verbunden'); a.nachbar = b.nachbar = true; }
  for (const a of frei) if (!a.nachbar) H('offen', [a.id], `Anschluss ${a.nr} ist offen`);
  return { fehler, hinweise };
}
module.exports = { pruefe };
