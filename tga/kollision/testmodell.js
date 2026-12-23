// Small building for tests and for the report: one plain wall, one fire wall, one beam, two crossing pipes. Sizes of the pipes come from the library.
'use strict';
const { Modell, leitung } = require('../src/modell.js');
const bauteile = [
  { id: 'W1', name: 'Innenwand 115', ifc: 'IfcWall', polygon: [[3000, 0], [3115, 0], [3115, 5000], [3000, 5000]], z: [0, 3000], feuerwiderstand: null },
  { id: 'W2', name: 'Brandschutzwand 240', ifc: 'IfcWall', polygon: [[6000, 0], [6240, 0], [6240, 5000], [6000, 5000]], z: [0, 3000], feuerwiderstand: 'feuerbeständig' },
  { id: 'B1', name: 'Unterzug 200/480', ifc: 'IfcBeam', polygon: [[4500, 0], [4700, 0], [4700, 5000], [4500, 5000]], z: [2520, 3000] },
];
const oeffnungen = [{ id: 'O1', bauteil: 'W1', polygon: [[3000, 900], [3115, 900], [3115, 1100], [3000, 1100]], z: [2300, 2500] }];
function modell() {
  const m = new Modell('Testmodell'); leitung(m, { praefix: 'HV', detail: 'stahl-nahtlos-DN50', system: 'HZ-VL', punkte: [[500, 1000, 2400], [7500, 1000, 2400]], daemmung: 50 });
  leitung(m, { praefix: 'TW', detail: 'edelstahl-press-28x1,2', system: 'TW-K', punkte: [[5300, 200, 2420], [5300, 4800, 2420]], daemmung: 0 }); leitung(m, { praefix: 'ZU', detail: 'wickelfalz-160', system: 'ZUL', punkte: [[500, 3000, 2650], [7500, 3000, 2650]] }); return m;
}
module.exports = { bauteile, oeffnungen, modell };
