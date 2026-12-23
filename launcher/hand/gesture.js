// Hand gestures -> movement of the 3D view. Pure logic, tested with node (hand/gesture.test.js).
// Input: hands as 21 points [x, y] (x mirrored like a mirror, unit = picture height), time in ms.
// One hand pinched (thumb and index finger together) turns, one fist moves, two closed hands zoom, an open hand does nothing.
(function (root) {
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  function shape(h) {
    const palm = Math.max(d(h[0], h[9]), 1.25 * d(h[5], h[17]), 1e-4), w = h[0];
    const curled = [[8, 6], [12, 10], [16, 14], [20, 18]].map(([t, p]) => d(h[t], w) < d(h[p], w) * 1.02);
    const c = [5, 9, 13, 17].reduce((s, i) => [s[0] + h[i][0] / 4, s[1] + h[i][1] / 4], [0, 0]);
    return { palm, c, pinch: d(h[4], h[8]) / palm, fist: curled.every(Boolean) };
  }
  // smooths slow movement strongly and fast movement hardly (One Euro filter)
  function euro() {
    let x = null, v = 0, t0 = 0;
    return (y, t) => {
      if (x === null) { x = y; t0 = t; return x; }
      const dt = Math.max(0.005, Math.min(0.2, (t - t0) / 1000)), al = f => 1 / (1 + 1 / (2 * Math.PI * f * dt)); t0 = t;
      v += al(1.2) * ((y - x) / dt - v); x += al(1.4 + 5 * Math.abs(v)) * (y - x); return x;
    };
  }
  function Tracker() {
    let hands = [], mode = 'none', cand = 'none', since = 0, prev = null;
    const HOLD = 90, LOST = 220;
    return {
      update(list, t) {
        // recognise the hands again by their position
        const all = list.filter(h => h && h.length === 21).map(shape);
        const seen = all.filter((s, i) => !all.slice(0, i).some(q => d(q.c, s.c) < 0.6 * Math.max(q.palm, s.palm))), // the same hand found twice
          free = hands.slice(), next = [];
        for (const s of seen) {
          let b = null, bd = 0.35; for (const h of free) { const q = d(h.raw, s.c); if (q < bd) { bd = q; b = h; } }
          if (b) free.splice(free.indexOf(b), 1); else b = { fx: euro(), fy: euro(), fp: euro(), kind: 'open' };
          b.raw = s.c; b.c = [b.fx(s.c[0], t), b.fy(s.c[1], t)]; b.palm = b.fp(s.palm, t); b.t = t;
          b.kind = s.fist ? 'fist' : s.pinch < (b.kind === 'pinch' ? 0.45 : 0.3) ? 'pinch' : 'open'; next.push(b);
        }
        for (const h of free) if (t - h.t < LOST) next.push(h);
        hands = next.slice(0, 2);
        const shut = hands.filter(h => h.kind !== 'open');
        const want = hands.length === 2 && shut.length === 2 ? 'zoom' : shut.length === 1 ? (shut[0].kind === 'fist' ? 'pan' : 'rotate') : 'none';
        if (want !== cand) { cand = want; since = t; }
        if (want !== mode && (t - since >= HOLD || want === 'none' && !hands.length)) { mode = want; prev = null; }
        const out = { mode, hands: hands.length, kinds: hands.map(h => h.kind), yaw: 0, pitch: 0, px: 0, py: 0, zoom: 1 };
        if (mode === 'none' || want !== mode || shut.some(h => h.t !== t)) { prev = null; return out; }
        const c = mode === 'zoom' ? [(shut[0].c[0] + shut[1].c[0]) / 2, (shut[0].c[1] + shut[1].c[1]) / 2] : shut[0].c.slice();
        const now = { c, s: mode === 'zoom' ? d(shut[0].c, shut[1].c) : 0, id: shut[0] };
        if (prev && (mode === 'zoom' || prev.id === now.id)) {
          const palm = Math.max(0.05, mode === 'zoom' ? (shut[0].palm + shut[1].palm) / 2 : shut[0].palm), dx = (c[0] - prev.c[0]) / palm, dy = (c[1] - prev.c[1]) / palm;
          if (Math.hypot(dx, dy) < 1.5) { // larger jumps are recognition errors
            if (mode === 'rotate') { out.yaw = -dx * 0.8; out.pitch = dy * 0.6; } else { out.px = dx * 170; out.py = dy * 170; }
            if (mode === 'zoom') { out.px *= 0.5; out.py *= 0.5; out.zoom = Math.max(0.8, Math.min(1.25, prev.s / Math.max(now.s, 0.02))); }
          }
        }
        prev = now; return out;
      },
    };
  }
  const api = { Tracker, shape };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.OtgaGesture = api;
})(typeof window !== 'undefined' ? window : globalThis);
