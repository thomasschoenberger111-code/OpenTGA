// node tga/tools/kollision.js                         -> test model, writes tga/kollision/beispiel.json and beispiel.svg
// node tga/tools/kollision.js Projekt.opentga.json    -> recorded lines of a project against its building, writes next to the project file
'use strict';
const fs = require('fs'), path = require('path'), Ko = require('../kollision/kollision.js'), A = require('../kollision/aus_opentga.js'), T = require('../kollision/testmodell.js');
function beispiel() { const m = Ko.ausModell(T.modell()), E = Ko.pruefeKollision({ ...m, bauteile: T.bauteile, oeffnungen: T.oeffnungen }); return { json: Ko.ausgabe(E, 'Testmodell') + '\n', svg: Ko.plan({ linien: m.linien, bauteile: T.bauteile }, E) + '\n', E }; }
function projekt(datei) {
  const p = JSON.parse(fs.readFileSync(datei, 'utf8')), a = p.archData; if (!a?.mesh) throw new Error('Im Projekt ist kein IFC-Gebäude'); const { bauteile } = A.bauteile(a), linien = A.linien(a);
  return { E: Ko.pruefeKollision({ linien, bauteile, oeffnungen: A.oeffnungen(a), verbunden: A.stoss }), bauteile, linien, name: p.name };
}
if (require.main === module) {
  const f = process.argv[2]; if (!f) { const b = beispiel(), z = path.join(__dirname, '..', 'kollision'); fs.writeFileSync(path.join(z, 'beispiel.json'), b.json); fs.writeFileSync(path.join(z, 'beispiel.svg'), b.svg); console.log(Ko.zaehle(b.E)); }
  else { const r = projekt(f), z = f.replace(/(\.opentga)?\.json$/, '') + '_Kollision.json'; fs.writeFileSync(z, Ko.ausgabe(r.E, r.name)); console.log(z, Ko.zaehle(r.E)); }
}
module.exports = { beispiel, projekt };
