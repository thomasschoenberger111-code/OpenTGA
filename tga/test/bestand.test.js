const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), B = require('../tools/bestand.js');
test('BESTAND.md is what the audit gives now', () => assert.equal(fs.readFileSync(B.ZIEL, 'utf8'), B.text()));
test('the audit finds the known difference and no other: wall of steel pipe', () => { const a = B.vergleich().filter(r => r.urteil === 'abweichend'); assert.equal(a.length, 8); assert.ok(a.every(r => /^Stahlrohr .*Wanddicke$/.test(r.was) && Math.abs(r.programm - r.wissen) < 0.051)); });
