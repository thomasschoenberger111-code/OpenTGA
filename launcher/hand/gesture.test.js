const test = require('node:test'), assert = require('node:assert/strict');
const { Tracker, shape } = require('./gesture.js');
// a synthetic hand: wrist below, fingers up; kind open, pinch or fist
function hand(cx, cy, kind, s = 0.2) {
  const P = [[0, 1], [-.3, .8], [-.5, .55], [-.6, .3], [-.7, .1]], F = [-.25, -.08, .08, .25];
  F.forEach(x => { const tip = kind === 'fist' ? .55 : -1; P.push([x, 0], [x, -.45], [x, kind === 'fist' ? 0 : -.75], [x, tip]); });
  if (kind === 'fist') for (let f = 0; f < 4; f++) P[6 + 4 * f] = [F[f], -.25];
  if (kind === 'pinch') { P[4] = [-.42, -.5]; P[8] = [-.4, -.55]; P[7] = [-.35, -.5]; }
  return P.map(([x, y]) => [cx + x * s, cy + y * s]);
}
const play = (tr, n, f, t0 = 0) => { const S = { yaw: 0, pitch: 0, px: 0, py: 0, zoom: 1, modes: new Set() }; for (let i = 0; i < n; i++) { const o = tr.update(f(i / (n - 1)), t0 + i * 33); for (const k of ['yaw', 'pitch', 'px', 'py']) S[k] += o[k]; S.zoom *= o.zoom; S.modes.add(o.mode); } return S; };
test('the three hand shapes are told apart', () => {
  assert.equal(shape(hand(.5, .5, 'fist')).fist, true); assert.equal(shape(hand(.5, .5, 'pinch')).fist, false);
  assert.ok(shape(hand(.5, .5, 'pinch')).pinch < .3); assert.ok(shape(hand(.5, .5, 'open')).pinch > .45);
});
test('an open hand never moves the model', () => { const s = play(Tracker(), 40, u => [hand(.3 + .5 * u, .5, 'open')]); assert.deepEqual([s.yaw, s.pitch, s.px, s.py, s.zoom], [0, 0, 0, 0, 1]); });
test('pinch turns, to the right like the mouse', () => { const s = play(Tracker(), 40, u => [hand(.3 + .5 * u, .5, 'pinch')]); assert.ok(s.yaw < -.8 && s.yaw > -3, s.yaw); assert.equal(s.px, 0); assert.equal(s.zoom, 1); });
test('fist moves', () => { const s = play(Tracker(), 40, u => [hand(.3 + .4 * u, .5, 'fist')]); assert.ok(s.px > 100, s.px); assert.equal(s.yaw, 0); });
test('two closed hands: apart = closer, together = farther', () => {
  const z = (a, b) => play(Tracker(), 40, u => [hand(.6 - (a + (b - a) * u), .5, 'fist', .15), hand(.6 + (a + (b - a) * u), .5, 'fist', .15)]).zoom;
  assert.ok(z(.2, .45) < .65); assert.ok(z(.45, .2) > 1.5);
});
test('hands in swapped order and a short loss do not make a jump', () => {
  const tr = Tracker(), H = i => [hand(.3, .5, 'fist', .15), hand(.9, .5, 'fist', .15)]; let z = 1, p = 0;
  for (let i = 0; i < 40; i++) { const h = H(i); if (i % 2) h.reverse(); const o = tr.update(i === 20 ? [] : h, i * 33); z *= o.zoom; p += Math.abs(o.px); }
  assert.ok(Math.abs(z - 1) < .01 && p < 1, z + ' ' + p);
  const t2 = Tracker(); let y = 0; for (let i = 0; i < 60; i++) y += Math.abs(t2.update(i > 20 && i < 45 ? [] : [hand(i > 30 ? .9 : .3, .5, 'pinch')], i * 33).yaw); assert.ok(y < .01, y);
});
test('trembling is smoothed', () => { let k = 0; const s = play(Tracker(), 90, () => [hand(.5 + .003 * ((k++ * 7919) % 5 - 2) / 2, .5, 'pinch')]); assert.ok(Math.abs(s.yaw) < .03, s.yaw); });
test('one hand found twice does not zoom', () => { const s = play(Tracker(), 40, u => [hand(.3 + .3 * u, .5, 'pinch'), hand(.31 + .3 * u, .5, 'pinch')]); assert.ok(!s.modes.has('zoom')); assert.ok(s.yaw < -.4); });
