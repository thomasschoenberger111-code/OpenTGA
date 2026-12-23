// The solver of the program against numbers another program shows on screen (liNear webinar 12/2018, table "Teilstrecken", minute 13): copper EN 1057, 65 °C.
// These are check values, not data for planning.
const test = require('node:test'), assert = require('node:assert/strict'), C = require('../../web/src/calc.js'), L = require('../src/lueftung.js'), { wert } = require('../src/daten.js');
const TEIL = [[1313, 32, 0.46, 76], [517, 25, 0.30, 47], [296, 20, 0.27, 52], [239, 20, 0.22, 36], [179, 16, 0.25, 62], [133, 16, 0.19, 37], [90, 13, 0.19, 50]]; // kg/h, di mm, m/s, Pa/m
test('heating pipes: velocity equal to the last digit, friction within 1.5 Pa/m on all 7 sections', () => { const w = C.waterAt(65); for (const [m, di, v, R] of TEIL) { const r = C.pipeDp(m / 3600, di / 1000, 1, 0.0015e-3, w, 0); assert.ok(Math.abs(r.v - v) < 0.0051, `${m}: ${r.v}`); assert.ok(Math.abs(r.r - R) < 1.5, `${m}: ${r.r} statt ${R}`); } });
test('round duct: 300 and 600 m³/h in DN 160 run at 4.15 and 8.30 m/s (ventilation video, minute 8)', () => { for (const [q, v] of [[300, 4.15], [600, 8.30]]) assert.ok(Math.abs(L.geschwindigkeit(q, wert('wickelfalz-160')) - v) < 0.011); });
