// Data of the knowledge base. Every value carries its source; a value without a source does not exist for the program.
'use strict';
const D = { quellen: require('../data/quellen.json'), heizung: require('../data/heizung.json'), sanitaer: require('../data/sanitaer.json'), lueftung: require('../data/lueftung.json'), brandschutz: require('../data/brandschutz.json'), details: require('../data/details.json'), offen: require('../data/offen.json') };

/** all lines that carry values, with their path: [{ pfad, zeile }] */
function zeilen() {
  const out = [], geh = (v, p) => { if (Array.isArray(v)) v.forEach(q => geh(q, p)); else if (v && typeof v === 'object') { if (typeof v.id === 'string') out.push({ pfad: p, zeile: v }); else for (const k of Object.keys(v)) geh(v[k], p ? p + '.' + k : k); } };
  for (const k of ['heizung', 'sanitaer', 'lueftung', 'brandschutz', 'details']) geh(D[k], k);
  return out;
}
const IDX = new Map(zeilen().map(z => [z.zeile.id, z.zeile]));
/** one line by its id; an unknown id is an error, never a default */
function wert(id) { const z = IDX.get(id); if (!z) throw new Error(`Kein Datensatz „${id}“`); return z; }

/** a value nobody has given a source for yet: the function that needs it stops and says so */
class WertFehlt extends Error { constructor(o) { super(`Wert fehlt: ${o.frage} [${o.einheit}] – siehe tga/OFFENE_FRAGEN.md, „${o.id}“`); this.name = 'WertFehlt'; this.offen = o.id; } }
/** value from the open list: given by the caller, or confirmed there by the planner together with its source */
function offen(id, gegeben) {
  if (gegeben != null) { if (!Number.isFinite(gegeben) || gegeben <= 0) throw new Error(`Ungültiger Wert für „${id}“: ${gegeben}`); return gegeben; }
  const o = D.offen.find(q => q.id === id); if (!o) throw new Error(`Keine offene Frage „${id}“`);
  if (o.bestaetigt && o.quelle && o.wert != null) return o.wert; throw new WertFehlt(o);
}
/** norm and sources of the lines a result was calculated from */
const nachweis = (...ids) => ids.map(id => { const z = wert(id); return { id, norm: z.norm, source: z.source, geprueft: z.geprueft, ...(z.strittig ? { strittig: z.strittig } : {}) }; });

module.exports = { D, zeilen, wert, offen, nachweis, WertFehlt };
