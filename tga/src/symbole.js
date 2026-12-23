// Puts a symbol of the catalogue on a plan. The plan is an SVG in real millimetres, the symbol has a size on paper.
'use strict';
const fs = require('fs'), path = require('path'), DIR = path.join(__dirname, '..', 'symbole'), KAT = require('../symbole/katalog.json'), { zahl, positiv } = require('./pruefen.js'), innen = new Map();
const symbol = id => { const s = KAT.find(k => k.id === id); if (!s) throw new Error(`Kein Symbol „${id}“ im Katalog`); return s; };
/** drawing of a symbol without the outer <svg> */
function zeichnung(id) { if (!innen.has(id)) innen.set(id, fs.readFileSync(path.join(DIR, symbol(id).datei), 'utf8').replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '')); return innen.get(id); }
/**
 * @param o { id, x, y [mm in the plan], groesse_mm on paper, massstab (100 for 1:100), drehung [°], spiegeln, farbe }
 * @returns {{ svg, fertig, kante }} kante = side of the symbol in the plan [mm]; fertig = false for a stub
 */
function platziere({ id, x, y, groesse_mm, massstab, drehung = 0, farbe = '#000' }) {
  const s = symbol(id), k = positiv(groesse_mm, 'Größe auf dem Papier') * positiv(massstab, 'Maßstab'), f = +(k / 100).toFixed(6), w = +(((zahl(drehung, 'Drehung') % 360) + 360) % 360).toFixed(4); zahl(x, 'x'); zahl(y, 'y'); if (!/^#[0-9a-f]{3,8}$/i.test(farbe)) throw new Error('Farbe als #rrggbb');
  return { svg: `<g data-symbol="${id}" transform="translate(${x} ${y}) rotate(${w}) scale(${f}) translate(-50 -50)" fill="none" stroke="${farbe}" stroke-width="2" stroke-linejoin="round">${zeichnung(id).replace(/#000/g, farbe)}</g>`, fertig: s.fertig, kante: k };
}
/** legend: every used symbol once, with its name; stubs are marked */
const legende = ids => [...new Set(ids)].map(symbol).map(s => ({ id: s.id, nummer: s.nummer, text: s.name_de, fertig: s.fertig }));
/** ready symbols and stubs by group */
function stand() { const g = {}; for (const s of KAT) { const e = (g[s.gruppe] ??= { fertig: 0, offen: 0 }); e[s.fertig ? 'fertig' : 'offen']++; } return g; }
module.exports = { KAT, symbol, zeichnung, platziere, legende, stand };
