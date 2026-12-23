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

  // ---------------------------------------------------------------- own gestures, learned from a demonstration
  // A demonstration gives two things: the pose (which fingers, one or two hands) and what moves in it (the drive).
  const ACTIONS = ['rotate', 'pan', 'zoom', 'fit', 'stop'];
  function feature(h) { // independent of place, size and distance of the hand
    const p = shape(h).palm, w = h[0], f = [];
    for (const t of [4, 8, 12, 16, 20]) f.push(d(h[t], w) / p);
    for (const [t, m] of [[8, 5], [12, 9], [16, 13], [20, 17], [4, 8], [4, 9], [8, 12], [12, 16], [16, 20]]) f.push(d(h[t], h[m]) / p);
    const n = d(h[9], w) || 1; f.push(0.5 * (h[9][0] - w[0]) / n, 0.5 * (h[9][1] - w[1]) / n); // direction of the hand, less weight
    return f;
  }
  const featAll = hs => hs.slice().sort((a, b) => a[9][0] - b[9][0]).flatMap(feature);
  const dist = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2; return Math.sqrt(s / a.length); };
  const clean = l => { const L = (l || []).filter(h => h && h.length === 21), s = L.map(shape); return L.filter((_, i) => !s.slice(0, i).some(q => d(q.c, s[i].c) < 0.6 * Math.max(q.palm, s[i].palm))).slice(0, 2); };
  function signals(hs) {
    const s = hs.map(shape), n = hs.length, c = [s.reduce((a, q) => a + q.c[0], 0) / n, s.reduce((a, q) => a + q.c[1], 0) / n], palm = s.reduce((a, q) => a + q.palm, 0) / n;
    const h = hs[0];
    return { x: c[0], y: c[1], palm, depth: Math.log(palm), spread: s[0].pinch, dist: n > 1 ? Math.log(Math.max(0.02, d(s[0].c, s[1].c))) : 0,
      roll: n > 1 ? Math.atan2(s[1].c[1] - s[0].c[1], s[1].c[0] - s[0].c[0]) : Math.atan2(h[9][0] - h[0][0], h[0][1] - h[9][1]) };
  }
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const range = v => { const s = v.slice().sort((a, b) => a - b); return s[Math.floor((s.length - 1) * 0.92)] - s[Math.floor((s.length - 1) * 0.08)]; };
  // frames: [{t, h}]; returns the learned action or {error}
  function learn(action, frames) {
    const F = frames.map(f => ({ t: f.t, h: clean(f.h) })).filter(f => f.h.length), two = F.filter(f => f.h.length === 2).length, n = two > F.length * 0.6 ? 2 : 1, U = F.filter(f => f.h.length === n);
    if (U.length < 12) return { error: 'few' };
    const G = U.map(f => signals(f.h.slice().sort((a, b) => a[9][0] - b[9][0]))), palm = G.map(g => g.palm).sort((a, b) => a - b)[G.length >> 1];
    const r0 = G[0].roll, R = { x: range(G.map(g => g.x)) / palm / 1.6, y: range(G.map(g => g.y)) / palm / 1.6, depth: range(G.map(g => g.depth)) / 0.45, spread: range(G.map(g => g.spread)) / 0.55, roll: range(G.map(g => wrap(g.roll - r0))) / 0.8, dist: n > 1 ? range(G.map(g => g.dist)) / 0.45 : 0 };
    const move = Math.max(R.x, R.y); let drive = 'none', amp = 0;
    if (action === 'rotate') { drive = R.roll > move * 1.3 ? 'roll' : 'move'; amp = Math.max(R.roll, move); }
    else if (action === 'pan') { drive = 'move'; amp = move; }
    else if (action === 'zoom') { for (const k of ['depth', 'spread', 'dist', 'y', 'x', 'roll']) if (R[k] > amp * (k === 'x' || k === 'y' || k === 'roll' ? 1.25 : 1)) { amp = R[k]; drive = k; } }
    if (drive !== 'none' && amp < 0.3) return { error: 'still' };
    const step = Math.max(1, U.length / 70), S = []; for (let i = 0; i < U.length; i += step) S.push(featAll(U[Math.floor(i)].h).map(q => +q.toFixed(3)));
    return { action, n, drive, S };
  }
  // ---- find out what the user means: the model moves by itself, the user moves the hand as if he were steering it.
  // The signal of the hand that follows the model tells the movement, its direction and its strength.
  const GAIN = { yaw: { x: -0.8, roll: -1.6 }, pitch: { y: 0.6, depth: 1, roll: 1 }, px: { x: 170 }, py: { y: 170 }, zoom: { depth: -1.6, spread: -1.1, dist: -1.2, y: 0.35, x: -0.35, roll: -1 } };
  function series(frames) { // signals over time of the frames with the usual number of hands
    const F = frames.map(f => ({ t: f.t, h: clean(f.h) })).filter(f => f.h.length), n = F.filter(f => f.h.length === 2).length > F.length * 0.6 ? 2 : 1, U = F.filter(f => f.h.length === n);
    let r = 0, last = null; const palms = U.map(f => signals(f.h).palm).sort((a, b) => a - b), palm = palms[palms.length >> 1] || 0.1;
    return { n, U, G: U.map(f => { const g = signals(f.h.slice().sort((a, b) => a[9][0] - b[9][0])); r += last === null ? 0 : wrap(g.roll - last); last = g.roll; return { t: f.t, x: g.x / palm, y: g.y / palm, depth: g.depth, spread: g.spread, dist: g.dist, roll: r }; }) };
  }
  function follow(G, ch, target) { // target(t in ms): how the model moved in this channel
    let best = null;
    for (const k in GAIN[ch]) for (let lag = 0; lag <= 1000; lag += 50) {
      const P = G.filter(g => g.t >= lag + 200).map(g => [g[k], target(g.t - lag)]); if (P.length < 12) continue;
      const N = P.length, a = P.reduce((s, p) => s + p[0], 0) / N, b = P.reduce((s, p) => s + p[1], 0) / N; let sa = 0, sb = 0, sab = 0; for (const [u, v] of P) { sa += (u - a) ** 2; sb += (v - b) ** 2; sab += (u - a) * (v - b); }
      const c = sab / Math.sqrt(sa * sb || 1), amp = Math.sqrt(sa / N) / { x: 0.45, y: 0.45, depth: 0.12, spread: 0.15, dist: 0.12, roll: 0.22 }[k], sc = Math.abs(c) * Math.min(1, amp) * (ch === 'zoom' && (k === 'x' || k === 'y' || k === 'roll') ? 0.85 : 1);
      if (!best || sc > best.score) { const d0 = Math.abs(GAIN[ch][k]), g = Math.sqrt(sb / (sa || 1)); best = { k, g: +(Math.sign(c || 1) * Math.max(d0 * 0.35, Math.min(d0 * 3, g))).toFixed(4), corr: +c.toFixed(2), lag, score: sc }; }
    }
    return best;
  }
  // parts: [{frames, targets:{yaw:fn}}] of one action
  function understand(action, parts) {
    const all = parts.flatMap(p => p.frames), base = learn(action, all); if (base.error === 'few') return base;
    const map = {}, seen = {}; for (const p of parts) { const { G } = series(p.frames); for (const ch in p.targets) { const b = follow(G, ch, p.targets[ch]); if (b) { seen[ch] = b; if (b.score > 0.4) map[ch] = { k: b.k, g: b.g }; } } }
    const main = action === 'rotate' ? map.yaw : action === 'pan' ? map.px || map.py : map.zoom; if (!main) return { error: 'follow', seen };
    if (action === 'rotate' && !map.pitch) map.pitch = { k: 'y', g: 0.6 * (main.k === 'x' && main.g > 0 ? -1 : 1) };
    if (action === 'pan') { map.px = map.px || { k: 'x', g: 170 }; map.py = map.py || { k: 'y', g: 170 }; }
    if (base.error) { const s = series(all), step = Math.max(1, s.U.length / 70); base.n = s.n; base.S = []; for (let i = 0; i < s.U.length; i += step) base.S.push(featAll(s.U[Math.floor(i)].h).map(q => +q.toFixed(3))); }
    return { action, n: base.n, drive: action === 'rotate' ? (main.k === 'x' ? 'move' : main.k) : action === 'pan' ? 'move' : main.k, S: base.S, map, seen };
  }
  // how surely the learned poses are told apart: every pose is looked up without its own example
  function certainty(model) {
    const A = Object.values(model), rel = relations(model); let ok = 0, n = 0;
    for (const a of A) a.S.forEach((s, i) => { let b = null, bd = 1e9; for (const m of A) if (m.n === a.n) m.S.forEach((q, j) => { if (m === a && Math.abs(i - j) < 2) return; const e = dist(q, s); if (e < bd) { bd = e; b = m; } }); n++; if (b === a || b && rel.same[a.action] && rel.same[a.action].has(b.action)) ok++; });
    return n ? ok / n : 1;
  }
  function nearest(model, hs) { // [action, distance] sorted
    const f = featAll(hs);
    return Object.values(model).filter(m => m.n === hs.length).map(m => { const q = m.S.map(s => dist(s, f)).sort((a, b) => a - b); return [m.action, (q[0] + q[Math.min(1, q.length - 1)] + q[Math.min(2, q.length - 1)]) / 3]; }).sort((a, b) => a[1] - b[1]);
  }
  // Actions shown with the same pose: fine if different movements drive them (they then work together), otherwise a conflict.
  function relations(model) {
    const A = Object.values(model), same = {}, conflict = [];
    for (const a of A) for (const b of A) {
      if (a === b || a.n !== b.n) continue;
      const near = a.S.filter(s => Math.min(...b.S.map(q => dist(q, s))) < 0.13).length / a.S.length; if (near < 0.35) continue;
      const da = a.drive === 'x' || a.drive === 'y' ? 'move' : a.drive, db = b.drive === 'x' || b.drive === 'y' ? 'move' : b.drive;
      if (da === db || da === 'none' || db === 'none') { if (!conflict.some(c => c.includes(a.action) && c.includes(b.action))) conflict.push([a.action, b.action]); } else { (same[a.action] = same[a.action] || new Set()).add(b.action); (same[b.action] = same[b.action] || new Set()).add(a.action); }
    }
    return { same, conflict };
  }
  // opt: {model, speed, invert:{action:true}}; without a learned action the built-in gestures are used
  function Control(opt) {
    const base = Tracker(); let mode = 'none', cand = 'none', since = 0, prev = null, held = 0, F = null, rel = relations(opt.model || {});
    const own = () => Object.keys(opt.model || {}).length > 0;
    const fresh = () => ({ x: euro(), y: euro(), depth: euro(), spread: euro(), dist: euro(), rx: euro(), ry: euro() });
    return {
      set(o) { Object.assign(opt, o); rel = relations(opt.model || {}); prev = null; mode = 'none'; },
      update(list, t) {
        const sp = opt.speed || 1, inv = opt.invert || {}, hs = clean(list), out = { mode: 'none', modes: [], own: own(), hands: hs.length, yaw: 0, pitch: 0, px: 0, py: 0, zoom: 1, fit: false };
        const finish = () => { if (inv.rotate) { out.yaw = -out.yaw; out.pitch = -out.pitch; } if (inv.pan) { out.px = -out.px; out.py = -out.py; } let z = Math.log(out.zoom) * sp; if (inv.zoom) z = -z; out.zoom = Math.exp(Math.max(-0.25, Math.min(0.25, z))); for (const k of ['yaw', 'pitch', 'px', 'py']) out[k] *= sp; return out; };
        const b = base.update(list, t);
        let want = 'none';
        if (own() && hs.length) { const c = nearest(opt.model, hs); if (c.length && c[0][1] < 0.24) want = c[0][0]; }
        if (own() && want === 'none' && b.mode !== 'none' && !opt.model[b.mode]) { mode = 'none'; prev = null; Object.assign(out, { mode: b.mode, modes: [b.mode], yaw: b.yaw, pitch: b.pitch, px: b.px, py: b.py, zoom: b.zoom }); return finish(); }
        if (!own()) { Object.assign(out, { mode: b.mode, modes: b.mode === 'none' ? [] : [b.mode], yaw: b.yaw, pitch: b.pitch, px: b.px, py: b.py, zoom: b.zoom }); return finish(); }
        const kin = (a, q) => a === q || (rel.same[a] && rel.same[a].has(q));
        if (kin(mode, want) && mode !== 'none') want = mode; else if (kin(cand, want) && cand !== 'none' && want !== 'none') want = cand;
        if (want !== cand) { cand = want; since = t; }
        if (want !== mode) { if (t - since < 110) { prev = null; if (!hs.length || want !== 'none') return finish(); } else { mode = want; prev = null; held = 0; F = fresh(); } }
        if (mode === 'none' || !hs.length || want !== mode) { prev = null; return finish(); }
        out.mode = mode; out.modes = [mode, ...(rel.same[mode] || [])];
        if (mode === 'fit') { if (!held) held = t; else if (held > 0 && t - held > 600) { out.fit = true; held = -1; } return finish(); }
        if (mode === 'stop') { prev = null; return finish(); }
        const g = signals(hs.slice().sort((a, q) => a[9][0] - q[9][0])), R = Math.atan2(F.ry(Math.sin(g.roll), t), F.rx(Math.cos(g.roll), t));
        const now = { n: hs.length, x: F.x(g.x, t), y: F.y(g.y, t), depth: F.depth(g.depth, t), spread: F.spread(g.spread, t), dist: F.dist(g.dist, t), roll: R };
        if (prev && prev.n === now.n) {
          const D = { x: (now.x - prev.x) / g.palm, y: (now.y - prev.y) / g.palm, depth: now.depth - prev.depth, spread: now.spread - prev.spread, dist: now.dist - prev.dist, roll: wrap(now.roll - prev.roll) };
          if (Math.hypot(D.x, D.y) < 1.5 && Math.abs(D.depth) < 0.4 && Math.abs(D.dist) < 0.5 && Math.abs(D.roll) < 0.8) for (const a of out.modes) {
            const m = opt.model[a]; if (!m) continue;
            if (m.map) { for (const ch in m.map) { const v = D[m.map[ch].k] * m.map[ch].g; if (ch === 'zoom') out.zoom *= Math.exp(v); else out[ch] += v; } continue; }
            if (a === 'rotate') { if (m.drive === 'roll') out.yaw -= D.roll * 1.6; else { out.yaw -= D.x * 0.8; out.pitch += D.y * 0.6; } }
            else if (a === 'pan') { out.px += D.x * 170; out.py += D.y * 170; }
            else if (a === 'zoom') { const v = { depth: D.depth * 1.6, spread: D.spread * 1.1, dist: D.dist * 1.2, y: -D.y * 0.35, x: D.x * 0.35, roll: D.roll * 1.0 }[m.drive] || 0; out.zoom *= Math.exp(-v); }
          }
        }
        prev = now; return finish();
      },
    };
  }
  // turns the points of a picture that arrives sideways, k quarter turns clockwise
  function turned(list, a, k) { let L = list, A = a; for (let i = 0; i < (k & 3); i++) { const b = A; L = L.map(h => h.map(([x, y]) => [(1 - y) / b, x / b])); A = 1 / b; } return { h: L, a: A }; }

  const api = { Tracker, shape, learn, understand, certainty, relations, nearest, Control, turned, clean, ACTIONS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.OtgaGesture = api;
})(typeof window !== 'undefined' ? window : globalThis);
