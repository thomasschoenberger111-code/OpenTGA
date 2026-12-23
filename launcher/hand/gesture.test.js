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

// ---------------- own gestures
const { learn, relations, Control, turned } = require('./gesture.js');
const flat = (cx, cy, s = 0.2) => hand(cx, cy, 'open', s), fistH = (cx, cy, s = 0.2) => hand(cx, cy, 'fist', s);
const two = (cx, cy, s = 0.2) => { const h = hand(cx, cy, 'fist', s); h[8] = [cx - .25 * s, cy - s]; h[7] = [cx - .25 * s, cy - .75 * s]; h[6] = [cx - .25 * s, cy - .45 * s]; h[12] = [cx - .08 * s, cy - s]; h[11] = [cx - .08 * s, cy - .75 * s]; h[10] = [cx - .08 * s, cy - .45 * s]; return h; };
const noisy = h => h.map(([x, y]) => [x + (Math.random() - .5) * .004, y + (Math.random() - .5) * .004]);
const demo = f => Array.from({ length: 100 }, (_, i) => ({ t: i * 33, h: f((1 - Math.cos(i / 100 * 4 * Math.PI)) / 2).map(noisy) }));
const run = (c, n, f) => { const S = { yaw: 0, px: 0, zoom: 1, fit: 0, modes: new Set() }; for (let i = 0; i < n; i++) { const o = c.update(f(i / (n - 1)).map(noisy), i * 33); S.yaw += o.yaw; S.px += o.px; S.zoom *= o.zoom; S.fit += o.fit ? 1 : 0; S.modes.add(o.mode); } return S; };
test('learns flat hand = turn, fist = stop, two fingers = move, and applies it', () => {
  const m = { rotate: learn('rotate', demo(u => [flat(.4 + .4 * u, .5)])), stop: learn('stop', demo(u => [fistH(.4 + .1 * u, .5)])), pan: learn('pan', demo(u => [two(.4 + .4 * u, .5)])) };
  assert.equal(m.rotate.drive, 'move'); assert.deepEqual(relations(m).conflict, []);
  const r = run(Control({ model: m }), 45, u => [flat(.3 + .5 * u, .45)]); assert.ok(r.yaw < -.8, r.yaw); assert.equal(r.px, 0);
  const s = run(Control({ model: m }), 45, u => [fistH(.3 + .5 * u, .45)]); assert.equal(s.yaw, 0); assert.equal(s.px, 0);
  assert.ok(run(Control({ model: m }), 45, u => [two(.3 + .5 * u, .45)]).px > 100);
});
test('zoom takes the movement that was shown', () => {
  const z = { depth: learn('zoom', demo(u => [flat(.6, .5, .15 + .12 * u)])), dist: learn('zoom', demo(u => [fistH(.5 - .2 * u, .5, .12), fistH(.8 + .2 * u, .5, .12)])), y: learn('zoom', demo(u => [two(.6, .7 - .4 * u)])) };
  for (const k in z) assert.equal(z[k].drive, k);
  assert.ok(run(Control({ model: { zoom: z.depth } }), 45, u => [flat(.6, .5, .15 + .12 * u)]).zoom < .6);
  assert.ok(run(Control({ model: { zoom: z.depth }, invert: { zoom: true } }), 45, u => [flat(.6, .5, .15 + .12 * u)]).zoom > 1.5);
});
test('the same hand with different movements works together, with the same movement it is reported', () => {
  const m = { rotate: learn('rotate', demo(u => [flat(.4 + .4 * u, .5)])), zoom: learn('zoom', demo(u => [flat(.6, .5, .15 + .12 * u)])) }, r = relations(m);
  assert.deepEqual(r.conflict, []); assert.ok(r.same.rotate.has('zoom'));
  const s = run(Control({ model: m }), 45, u => [flat(.6, .5, .15 + .12 * u)]); assert.ok(s.zoom < .6 && Math.abs(s.yaw) < .3, s.zoom + ' ' + s.yaw);
  m.pan = learn('pan', demo(u => [flat(.4 + .4 * u, .5)])); assert.deepEqual(relations(m).conflict, [['rotate', 'pan']]);
});
test('no movement, no hand and a held pose', () => {
  assert.equal(learn('rotate', demo(() => [flat(.5, .5)])).error, 'still'); assert.equal(learn('rotate', demo(() => [])).error, 'few');
  assert.equal(run(Control({ model: { fit: learn('fit', demo(() => [two(.5, .5)])) } }), 60, () => [two(.5, .5)]).fit, 1);
});
test('built-in gestures stay for actions that were not learned', () => { const m = { rotate: learn('rotate', demo(u => [flat(.4 + .4 * u, .5)])) }; assert.ok(run(Control({ model: m }), 45, u => [fistH(.3 + .5 * u, .5)]).px > 100); });
test('a sideways picture is turned upright', () => { const h = [[.2, .1]], r = turned([h], 16 / 9, 1); assert.ok(Math.abs(r.a - 9 / 16) < 1e-9); const b = turned(r.h.map(x => x), r.a, 3); assert.ok(Math.abs(b.h[0][0][0] - .2) < 1e-9 && Math.abs(b.h[0][0][1] - .1) < 1e-9 && Math.abs(b.a - 16 / 9) < 1e-9); });

// ---------------- the model moves, the hand follows
const { understand, certainty } = require('./gesture.js');
const part = (dur, targets, f) => { const F = []; for (let t = 0; t < dur; t += 50) F.push({ t, h: f(Math.max(0, t - 350)).map(noisy) }); return { frames: F, targets }; };
const sn = (T, a) => t => a * Math.sin(t / T * 2 * Math.PI);
test('understands direction and kind of movement from following the model', () => {
  const yaw = sn(3500, .8), pit = sn(3000, .3), zo = sn(4000, .5);
  const usual = understand('rotate', [part(7000, { yaw }, t => [flat(.6 - .15 * yaw(t), .5)]), part(6000, { pitch: pit }, t => [flat(.6, .5 + .5 * pit(t))])]);
  assert.equal(usual.map.yaw.k, 'x'); assert.ok(usual.map.yaw.g < 0); assert.equal(usual.map.pitch.k, 'y'); assert.ok(usual.map.pitch.g > 0);
  const mirrored = understand('rotate', [part(7000, { yaw }, t => [flat(.6 + .15 * yaw(t), .5)])]); assert.ok(mirrored.map.yaw.g > 0);
  const near = understand('zoom', [part(8000, { zoom: zo }, t => [two(.6, .5, .2 * Math.exp(-.4 * zo(t)))])]); assert.equal(near.map.zoom.k, 'depth'); assert.ok(near.map.zoom.g < 0);
  const up = understand('zoom', [part(8000, { zoom: zo }, t => [two(.6, .5 + .3 * zo(t))])]); assert.equal(up.map.zoom.k, 'y'); assert.ok(up.map.zoom.g > 0);
  const m = { rotate: mirrored, zoom: near }; assert.ok(certainty(m) > .95);
  const r = run(Control({ model: { rotate: mirrored } }), 45, u => [flat(.4 + .3 * u, .5)]); assert.ok(r.yaw > .5, r.yaw);
  assert.ok(run(Control({ model: { zoom: near } }), 45, u => [two(.6, .5, .15 + .12 * u)]).zoom < .7);
});
test('a hand that does something else is not taken for a gesture', () => {
  const yaw = sn(3500, .8); assert.equal(understand('rotate', [part(7000, { yaw }, () => [flat(.6, .5)])]).error, 'follow'); assert.equal(understand('zoom', [part(7000, { zoom: yaw }, () => [])]).error, 'few');
});

test('the hands drawn in the guide are recognised as what they show', () => {
  const { POSE } = require('./guide.js'), S = k => shape(POSE[k].map(([x, y]) => [.6 + x * .15, .5 + y * .15]));
  assert.ok(S('fist').fist); assert.ok(!S('pinch').fist && S('pinch').pinch < .3); assert.ok(!S('open').fist && S('open').pinch > .45);
});
