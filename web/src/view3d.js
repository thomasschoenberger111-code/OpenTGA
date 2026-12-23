// ===================================================================
// OpenTGA 3D view (WebGL 1, no libraries). The 3D model is derived from the
// same network as the 2D plan: pipes with real outer diameters at their
// laying heights, radiators, heat source, plan lines and optional walls.
// ===================================================================
function View3D(canvas, host) {
  'use strict';
  let gl = null;
  try { gl = canvas.getContext('webgl', { antialias: true, alpha: false, preserveDrawingBuffer: true }); } catch (e) { gl = null; }
  if (!gl) return null;

  // ---------- math ----------
  const mul = (a, b) => { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; };
  const persp = (f, a, n, fa) => { const t = 1 / Math.tan(f / 2); return new Float32Array([t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (fa + n) / (n - fa), -1, 0, 0, 2 * fa * n / (n - fa), 0]); };
  const look = (e, c, u) => {
    let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2], l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
    let xx = u[1] * zz - u[2] * zy, xy = u[2] * zx - u[0] * zz, xz = u[0] * zy - u[1] * zx; l = Math.hypot(xx, xy, xz); xx /= l; xy /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0, -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
  };

  // ---------- shader: per-vertex colour, two-sided lambert + hemisphere ----------
  const VS = 'attribute vec3 aP;attribute vec3 aN;attribute vec3 aC;uniform mat4 uVP;varying vec3 vN;varying vec3 vC;varying vec3 vW;void main(){vN=aN;vC=aC;vW=aP;gl_Position=uVP*vec4(aP,1.0);}';
  // section mode: two clip planes (keep dot(c.xyz,p)+c.w >= 0), the cut plane and the end of the view depth
  const FS = 'precision mediump float;uniform vec3 uL;uniform float uA;uniform float uFlat;uniform vec3 uEye;uniform vec4 uC1;uniform vec4 uC2;uniform vec4 uVD;varying vec3 vN;varying vec3 vC;varying vec3 vW;' +
    // in a section the cut solids show their inside (faces turned away from the viewer): fill them dark like a hatch
    'void main(){if(dot(uC1.xyz,vW)+uC1.w<0.0||dot(uC2.xyz,vW)+uC2.w<0.0)discard;if(uVD.w>0.5&&dot(normalize(vN),uVD.xyz)>0.05){gl_FragColor=vec4(0.22,0.22,0.24,1.0);return;}vec3 n=normalize(vN);float d=abs(dot(n,uL));float h=0.5+0.5*n.z;vec3 c=vC*(0.42+0.18*h+0.5*d);gl_FragColor=vec4(mix(c,vC,uFlat),uA);}';
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
  gl.bindAttribLocation(pr, 0, 'aP'); gl.bindAttribLocation(pr, 1, 'aN'); gl.bindAttribLocation(pr, 2, 'aC');
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
  gl.useProgram(pr);
  const U = {}; ['uVP', 'uL', 'uA', 'uFlat', 'uEye', 'uC1', 'uC2', 'uVD'].forEach(n => { U[n] = gl.getUniformLocation(pr, n); });
  const L = [0.35, -0.45, 0.82], ll = Math.hypot(...L); gl.uniform3f(U.uL, L[0] / ll, L[1] / ll, L[2] / ll);
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  for (let i = 0; i < 3; i++) gl.enableVertexAttribArray(i);

  // ---------- geometry buffers (meters, model-centred, z up) ----------
  const bufs = { tri: null, wall: null, line: null };
  let AB = null; // architect's model: { a, center, parts: [{ k, lv, b, n }] }, built once
  let center = [0, 0, 0], radius = 10, dirty = true;
  const cam = { tx: 0, ty: 0, tz: 0, dist: 20, yaw: -0.9, pitch: 0.62 };
  let VP = null, W = 1, H = 1, DPR = 1;
  let SEC = null; // section view: { a, b, depth, flip, cx, cz, hw } (mm, model metres for cx/cz/hw)
  const hex = h => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); if (!m) return [0.6, 0.6, 0.6]; const n = parseInt(m[1], 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  const upload = (arr) => { if (!arr.length) return null; const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW); return { b, n: arr.length / 9 }; };

  // meshes of the architect (quantised, indexed) -> buffers per class and storey; devices as boxes
  function archBuild(a) {
    const drop = p => { gl.deleteBuffer(p.b); if (p.ln) gl.deleteBuffer(p.ln.b); }; if (!a) { if (AB) AB.parts.forEach(drop); AB = null; return; }
    if (AB && AB.a === a && AB.center.every((c, i) => c === center[i])) return;
    if (AB) AB.parts.forEach(drop);
    AB = { a, center: center.slice(), parts: [] };
    const dec = s => { const q = atob(s), u = new Uint8Array(q.length); for (let i = 0; i < q.length; i++) u[i] = q.charCodeAt(i); return new Uint16Array(u.buffer, 0, u.length >> 1); };
    const [q, ox, oy, oz] = a.q, put = (k, lv, n, P, C, e, ex) => { const o = new Float32Array(n * 27); let w = 0; // P(i): corner i of the triangle list in mm
      for (let t = 0; t < n; t++) { const A = P(t * 3), B = P(t * 3 + 1), D = P(t * 3 + 2), ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = D[0] - A[0], vy = D[1] - A[1], vz = D[2] - A[2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
        for (const p of [A, B, D]) { o[w++] = p[0] / 1000 - center[0]; o[w++] = p[1] / 1000 - center[1]; o[w++] = p[2] / 1000 - center[2]; o[w++] = x; o[w++] = y; o[w++] = z; o[w++] = C[0]; o[w++] = C[1]; o[w++] = C[2]; } }
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, o, gl.STATIC_DRAW); AB.parts.push({ k, lv, b, n: n * 3, o, ex, col: C, e: e && e.length ? e : [-1, 0] }); };
    for (const m of a.mesh) { const v = dec(m.v), I = dec(m.i), nv = v.length / 3, ok = I.every(i => i < nv); if (ok) put(m.k, m.lv, Math.floor(I.length / 3), i => { const j = I[i] * 3; return [ox + v[j] * q, oy + v[j + 1] * q, oz + v[j + 2] * q]; }, m.c, m.e); }
    for (const k of ['rad', 'vent']) a.levels.forEach((L, lv) => { const T = [], E = [];
      for (const d of a.devs) if (d.k === k && d.lv === lv) { E.push(d.el ?? -1, T.length / 3); const c = Math.cos(d.a), s = Math.sin(d.a), z = L.elev + d.z, C = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, w]) => [d.x + u * d.w / 2 * c - w * d.d / 2 * s, d.y + u * d.w / 2 * s + w * d.d / 2 * c]), at = (i, h) => [C[i][0], C[i][1], z + h * d.h];
        for (const f of [[at(0, 0), at(1, 0), at(1, 1), at(0, 1)], [at(1, 0), at(2, 0), at(2, 1), at(1, 1)], [at(2, 0), at(3, 0), at(3, 1), at(2, 1)], [at(3, 0), at(0, 0), at(0, 1), at(3, 1)], [at(0, 1), at(1, 1), at(2, 1), at(3, 1)], [at(3, 0), at(2, 0), at(1, 0), at(0, 0)]]) T.push(f[0], f[1], f[2], f[0], f[2], f[3]); }
      if (T.length) put(k, lv, T.length / 3, i => T[i], k === 'rad' ? [0.86, 0.3, 0.3] : [0.25, 0.6, 0.92], E); });
    if (a.ex) for (const g of host.model().exMesh(a)) (put('ex', g.lv, g.T.length / 3, i => g.T[i], g.c, g.E, g.y), g.L.length && (AB.parts[AB.parts.length - 1].ln = upload(g.L.flatMap(q => [q[0] / 1000 - center[0], q[1] / 1000 - center[1], q[2] / 1000 - center[2], 0, 0, 1, ...g.c]))));
  }
  /** which parts are shown at the moment */
  function archSee(m) {
    const act = AB.a.levels.findIndex(l => l.id === m.floorId), top = SEC || m.showRoof || act < 0 ? 999 : act, over = !!SEC || m.showRoof;
    const ph = m.exPhase || 'n';
    return p => p.ex ? p.lv <= top && m.exSee(p.ex) : p.lv <= top && !(ph === 'b' && p.k === 'furn') && !(ph !== 'n' && (p.k === 'rad' || p.k === 'vent')) && m.arSee(p.k) && (['roof', 'cover', 'beam'].includes(p.k) ? over : true) && (p.k === 'rad' ? m.lay('h_rad') : p.k === 'vent' ? m.lay('l_unit') : m.lay('a_wall') && !m.tga);
  }
  /** doors and windows the file does not hold, drawn into the openings of the walls (id 1e6 + number of the opening) */
  function archOpens(m) {
    if (!AB || (AB.ov === m.arOpenV && AB.oa === m.arch)) return; for (const p of AB.parts.filter(q => q.add)) gl.deleteBuffer(p.b); AB.parts = AB.parts.filter(q => !q.add); AB.ov = m.arOpenV; AB.oa = m.arch;
    AB.a.levels.forEach((L, lv) => { const G = { door: [[], []], window: [[], []], glass: [[], []] };
      const bx = (k, o, u0, u1, v0, v1, z0, z1, id) => { const C = Math.cos(o.a), S = Math.sin(o.a), p = (u, v, z) => [(o.x + u * C - v * S) / 1000 - center[0], (o.y + u * S + v * C) / 1000 - center[1], (L.elev + z) / 1000 - center[2]], q = [[p(u0, v0, z0), p(u1, v0, z0), p(u1, v0, z1), p(u0, v0, z1)], [p(u1, v0, z0), p(u1, v1, z0), p(u1, v1, z1), p(u1, v0, z1)], [p(u1, v1, z0), p(u0, v1, z0), p(u0, v1, z1), p(u1, v1, z1)], [p(u0, v1, z0), p(u0, v0, z0), p(u0, v0, z1), p(u0, v1, z1)], [p(u0, v0, z1), p(u1, v0, z1), p(u1, v1, z1), p(u0, v1, z1)], [p(u0, v1, z0), p(u1, v1, z0), p(u1, v0, z0), p(u0, v0, z0)]]; const [T, E] = G[k]; if (E[E.length - 2] !== id) E.push(id, T.length / 3); for (const f of q) T.push(f[0], f[1], f[2], f[0], f[2], f[3]); };
      AB.a.openings.forEach((o, i) => { if (o.lv !== lv || (m.exPhase === 'b' && (!o.ext || m.exShut.has(i)))) return; const kd = m.arOpens[i], w = o.w / 2 - 4, id = 1e6 + i, z0 = o.sill + 4, z1 = o.head - 4, f = 60; if (kd === 'pass') return;
        if (kd === 'door' && !(o.ext && o.w > 1450)) { const n = o.w > 1450 ? 2 : 1; bx('door', o, -w, -w + f, -45, 45, z0, z1, id); bx('door', o, w - f, w, -45, 45, z0, z1, id); bx('door', o, -w, w, -45, 45, z1 - f, z1, id); for (let j = 0; j < n; j++) { const a = -w + f + j * (2 * w - 2 * f) / n + 5, b = -w + f + (j + 1) * (2 * w - 2 * f) / n - 5; bx('door', o, a, b, -20, 20, z0 + 8, z1 - f, id); const hx = n === 2 ? (j ? a + 60 : b - 60) : b - 70; bx('door', o, hx - 60, hx + 12, -65, 65, 1040, 1062, id); } return; }
        const n = Math.max(1, Math.round(o.w / 1100)); for (let j = 0; j <= n; j++) { const c = -w + f / 2 + j * (2 * w - f) / n; bx('window', o, c - f / 2, c + f / 2, -35, 35, z0, z1, id); } bx('window', o, -w, w, -35, 35, z0, z0 + f, id); bx('window', o, -w, w, -35, 35, z1 - f, z1, id); bx('glass', o, -w + f, w - f, -8, 8, z0 + f, z1 - f, id); });
      for (const [k, c] of [['door', [0.72, 0.55, 0.38]], ['window', [0.93, 0.94, 0.95]], ['glass', [0.55, 0.78, 0.92]]]) { const [T, E] = G[k]; if (!T.length) continue; const n = T.length / 3, o = new Float32Array(n * 27); let w = 0; for (let t = 0; t < n; t++) { const [A, B, D] = [T[t * 3], T[t * 3 + 1], T[t * 3 + 2]], u = [0, 1, 2].map(i => B[i] - A[i]), v = [0, 1, 2].map(i => D[i] - A[i]), N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...N) || 1; for (const p of [A, B, D]) { o.set(p, w); o.set(N.map(q => q / l), w + 3); o.set(c, w + 6); w += 9; } }
        const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, o, gl.STATIC_DRAW); AB.parts.push({ k: k === 'glass' ? 'window' : k, glass: k === 'glass', add: true, lv, b, n: n * 3, o, e: E }); } });
  }
  const exWall = (m, p) => { if (!m.exHid || p.ex || p.add) return null; if (p.hq !== m.exHid) { p.hq = m.exHid; p.hn = false; for (let i = 0; i < p.e.length; i += 2) if (m.exHid.has(p.e[i])) p.hn = true; } return p.hn ? m.exHid : null; }; // parts that were not there as built
  const eachEl = (p, f) => { for (let i = 0; i < p.e.length; i += 2) { const a = p.e[i + 1], b = i + 3 < p.e.length ? p.e[i + 3] : p.n / 3; if (b > a) f(p.e[i], a, b); } };
  /** even-odd filling of outlines [s1, z1, s2, z2, ...] with strips */
  function fillEO(S, quadOut) {
    const zs = []; for (let i = 0; i < S.length; i += 4) zs.push(S[i + 1], S[i + 3]); zs.sort((a, b) => a - b); const Z = []; for (const z of zs) if (!Z.length || z - Z[Z.length - 1] > 5e-4) Z.push(z);
    for (let k = 0; k + 1 < Z.length; k++) { const z0 = Z[k], z1 = Z[k + 1], zm = (z0 + z1) / 2, X = []; for (let i = 0; i < S.length; i += 4) { const a = S[i + 1], b = S[i + 3]; if ((a < zm) === (b < zm)) continue; const at = z => S[i] + (S[i + 2] - S[i]) * (z - a) / (b - a); X.push([at(zm), at(z0), at(z1)]); } X.sort((p, q) => p[0] - q[0]); for (let i = 0; i + 1 < X.length; i += 2) quadOut(X[i][1], X[i + 1][1], z0, X[i][2], X[i + 1][2], z1); }
  }
  /** cut faces of the section and the marking of the selected parts */
  function archExtra(m) {
    archOpens(m);
    for (const k of ['cap', 'edge', 'mark']) if (AB && AB[k]) { gl.deleteBuffer(AB[k].b); AB[k] = null; }
    if (!AB) return; const see = archSee(m), v3 = (l, p, n, c) => l.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2]);
    if (SEC) {
      const d = secFrame(), tri = [], ln = [], bg = hex(m.COL['cv-bg']), dark = bg[0] + bg[1] + bg[2] < 1.5, N = [-d.nx, -d.ny, 0], ink = dark ? [1, 1, 1] : [0.08, 0.09, 0.1];
      const C = dark ? { wall: [0.8, 0.82, 0.86], column: [0.85, 0.52, 0.27], beam: [0.85, 0.52, 0.27], slab: [0.6, 0.64, 0.7], roof: [0.66, 0.7, 0.78], cover: [0.45, 0.6, 0.62], rad: [0.95, 0.35, 0.35], vent: [0.3, 0.65, 1] } : { wall: [0.3, 0.32, 0.36], column: [0.7, 0.38, 0.17], beam: [0.7, 0.38, 0.17], slab: [0.45, 0.47, 0.52], roof: [0.38, 0.41, 0.48], cover: [0.55, 0.7, 0.72], rad: [0.8, 0.2, 0.2], vent: [0.2, 0.5, 0.85] };
      const px = d.mx - d.nx * 0.004, py = d.my - d.ny * 0.004, at = (s, z) => [px + d.ux * s, py + d.uy * s, z], half = d.L / 2 + 0.6;
      for (const p of AB.parts) if (see(p)) eachEl(p, (e, a, b) => { if (exWall(m, p) && m.exHid.has(e)) return; const S = [], o = p.o; for (let t = a; t < b; t++) { const j = t * 27, D = [0, 1, 2].map(q => d.nx * o[j + q * 9] + d.ny * o[j + q * 9 + 1] + d.w || 1e-7); if (D[0] > 0 === D[1] > 0 && D[1] > 0 === D[2] > 0) continue; for (const [g, h] of [[0, 1], [1, 2], [2, 0]]) if (D[g] > 0 !== D[h] > 0) { const u = D[g] / (D[g] - D[h]), P = [0, 1, 2].map(r => o[j + g * 9 + r] + (o[j + h * 9 + r] - o[j + g * 9 + r]) * u); S.push((P[0] - d.mx) * d.ux + (P[1] - d.my) * d.uy, P[2]); } }
        if (S.length < 8) return; let lo = 1e9, hi = -1e9; for (let i = 0; i < S.length; i += 2) { lo = Math.min(lo, S[i]); hi = Math.max(hi, S[i]); } if (hi < -half || lo > half) return; const c = m.arSel && m.arSel.has(e) ? hex(m.COL.sel) : (p.ex && p.ex !== 'wall' && p.col) || C[p.ex || p.k] || (dark ? [0.55, 0.57, 0.6] : [0.6, 0.62, 0.65]), K = v => Math.max(-half, Math.min(half, v));
        fillEO(S, (a0, b0, z0, a1, b1, z1) => { const q = [at(K(a0), z0), at(K(b0), z0), at(K(b1), z1), at(K(a1), z1)]; for (const i of [0, 1, 2, 0, 2, 3]) v3(tri, q[i], N, c); }); for (let i = 0; i < S.length; i += 4) if (Math.abs(S[i]) <= half && Math.abs(S[i + 2]) <= half) { v3(ln, at(S[i], S[i + 1]), N, ink); v3(ln, at(S[i + 2], S[i + 3]), N, ink); } });
      const lc = hex(m.COL.accent || '#4a90ff'); for (const l of AB.a.levels) { const z = l.elev / 1000 - center[2]; v3(ln, at(-half - 2.5, z), N, lc); v3(ln, at(-half, z), N, lc); }
      AB.cap = upload(tri); AB.edge = upload(ln);
    }
    if (m.arSel || (m.sel && m.sel.t === 'ar')) { const tri = [], c = hex(m.COL.sel);
      if (m.arSel) for (const p of AB.parts) eachEl(p, (e, a, b) => { if (!m.arSel.has(e)) return; const o = p.o; for (let i = a * 3; i < b * 3; i++) v3(tri, [o[i * 9], o[i * 9 + 1], o[i * 9 + 2]], [o[i * 9 + 3], o[i * 9 + 4], o[i * 9 + 5]], c); });
      else { const r = AB.a.rooms.find(q => q.id === m.sel.id); if (r) { const S = [], q = r.poly, z = AB.a.levels[r.lv].elev / 1000 + 0.02 - center[2]; for (let i = 0; i < q.length; i += 2) { const j = (i + 2) % q.length; S.push(q[i] / 1000, q[i + 1] / 1000, q[j] / 1000, q[j + 1] / 1000); } fillEO(S, (a0, b0, y0, a1, b1, y1) => { const w = [[a0, y0], [b0, y0], [b1, y1], [a1, y1]].map(g => [g[0] - center[0], g[1] - center[1], z]); for (const i of [0, 1, 2, 0, 2, 3]) v3(tri, w[i], [0, 0, 1], c); }); } }
      AB.mark = upload(tri); }
  }
  /** part of the architect's model under the pointer: ray against the visible triangles */
  function archPick(sx, sy) {
    if (!AB || !VP) return null; const m = host.model(), see = archSee(m), I = inv4(VP); if (!I) return null;
    const un = z => { const x = sx / W * 2 - 1, y = 1 - sy / H * 2, o = [0, 1, 2, 3].map(i => I[i] * x + I[4 + i] * y + I[8 + i] * z + I[12 + i]); return [o[0] / o[3], o[1] / o[3], o[2] / o[3]]; }, A = un(-1), B = un(1), D = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], d = SEC ? secFrame() : null; let best = null, bt = 2;
    for (const p of AB.parts) if (see(p)) { const o = p.o, n = p.n / 3, kw = exWall(m, p); let mk = null; if (kw) { mk = new Uint8Array(n); eachEl(p, (e, q, r) => { if (!kw.has(e)) mk.fill(1, q, r); }); } for (let t = 0; t < n; t++) { if (mk && !mk[t]) continue; const j = t * 27, nx = o[j + 3], ny = o[j + 4], nz = o[j + 5], den = nx * D[0] + ny * D[1] + nz * D[2]; if (Math.abs(den) < 1e-9) continue; const u = (nx * (o[j] - A[0]) + ny * (o[j + 1] - A[1]) + nz * (o[j + 2] - A[2])) / den; if (u <= 0 || u >= bt) continue; const X = A[0] + D[0] * u, Y = A[1] + D[1] * u, Z = A[2] + D[2] * u; if (d) { const q = d.nx * X + d.ny * Y + d.w; if (q < 0 || q > SEC.depth / 1000) continue; }
      let s = 0, ok = true; for (let g = 0; g < 3 && ok; g++) { const a = j + g * 9, b = j + (g + 1) % 3 * 9, ex = o[b] - o[a], ey = o[b + 1] - o[a + 1], ez = o[b + 2] - o[a + 2], fx = X - o[a], fy = Y - o[a + 1], fz = Z - o[a + 2], c = nx * (ey * fz - ez * fy) + ny * (ez * fx - ex * fz) + nz * (ex * fy - ey * fx); if (c < -1e-7) { if (s > 0) ok = false; s = -1; } else if (c > 1e-7) { if (s < 0) ok = false; s = 1; } } if (ok) { bt = u; best = [p, t]; } } }
    if (d) { // the cut face lies in front of everything behind it
      const den = d.nx * D[0] + d.ny * D[1], u = -(d.nx * A[0] + d.ny * A[1] + d.w) / den, s = (A[0] + D[0] * u - d.mx) * d.ux + (A[1] + D[1] * u - d.my) * d.uy, z = A[2] + D[2] * u; let hit = null;
      for (const p of AB.parts) if (!hit && see(p)) eachEl(p, (e, a, b) => { if (hit != null || (exWall(m, p) && m.exHid.has(e))) return; let c = false; const o = p.o; for (let t = a; t < b; t++) { const j = t * 27, Q = [0, 1, 2].map(q => d.nx * o[j + q * 9] + d.ny * o[j + q * 9 + 1] + d.w || 1e-7); if (Q[0] > 0 === Q[1] > 0 && Q[1] > 0 === Q[2] > 0) continue; const S = []; for (const [g, h] of [[0, 1], [1, 2], [2, 0]]) if (Q[g] > 0 !== Q[h] > 0) { const v = Q[g] / (Q[g] - Q[h]), P = [0, 1, 2].map(r => o[j + g * 9 + r] + (o[j + h * 9 + r] - o[j + g * 9 + r]) * v); S.push((P[0] - d.mx) * d.ux + (P[1] - d.my) * d.uy, P[2]); } if ((S[1] > z) !== (S[3] > z) && s < S[0] + (S[2] - S[0]) * (z - S[1]) / (S[3] - S[1])) c = !c; } if (c) hit = e; });
      if (hit != null && hit >= 0) return elRef(hit); }
    if (!best) return null; let e = -1; eachEl(best[0], (q, a, b) => { if (best[1] >= a && best[1] < b) e = q; }); return e >= 0 ? elRef(e) : null;
  }
  const elRef = e => (e >= 2e6 ? { t: 'ax', id: e - 2e6 } : e >= 1e6 ? { t: 'ao', id: e - 1e6 } : { t: 'ae', id: e });
  /** outline of the part under the pointer */
  function archHover(s) {
    const id = s ? s.t + s.id : null; if (!AB || AB.hid === id) return; AB.hid = id; if (AB.hov) { gl.deleteBuffer(AB.hov.b); AB.hov = null; }
    if (s) { const e0 = s.t === 'ax' ? 2e6 + s.id : s.t === 'ao' ? 1e6 + s.id : s.id, tri = [], c = hex(host.model().COL.sel); for (const p of AB.parts) eachEl(p, (e, a, b) => { if (e !== e0) return; for (let i = a * 3; i < b * 3; i++) { const j = i * 9; tri.push(p.o[j], p.o[j + 1], p.o[j + 2], p.o[j + 3], p.o[j + 4], p.o[j + 5], c[0], c[1], c[2]); } }); if (tri.length) AB.hov = upload(tri); } render();
  }
  function inv4(m) { const a = [...m], o = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; for (let c = 0; c < 4; c++) { let p = c; for (let r = c; r < 4; r++) if (Math.abs(a[r * 4 + c]) > Math.abs(a[p * 4 + c])) p = r; if (Math.abs(a[p * 4 + c]) < 1e-14) return null; for (let k = 0; k < 4; k++) { [a[c * 4 + k], a[p * 4 + k]] = [a[p * 4 + k], a[c * 4 + k]]; [o[c * 4 + k], o[p * 4 + k]] = [o[p * 4 + k], o[c * 4 + k]]; } const f = a[c * 4 + c]; for (let k = 0; k < 4; k++) { a[c * 4 + k] /= f; o[c * 4 + k] /= f; } for (let r = 0; r < 4; r++) if (r !== c) { const g = a[r * 4 + c]; for (let k = 0; k < 4; k++) { a[r * 4 + k] -= g * a[c * 4 + k]; o[r * 4 + k] -= g * o[c * 4 + k]; } } } return o; }
  function archDraw(m) {
    if (!AB) return; const see = archSee(m), X = m.xray && !SEC; if (SEC) gl.uniform4f(U.uVD, 0, 0, 0, 0);
    for (const pass of [0, 1]) for (const p of AB.parts) { const dev = p.k === 'rad' || p.k === 'vent' || (p.ex && p.ex !== 'wall'), soft = !!((X && !dev) || p.glass); if (!see(p) || (pass === 1) !== soft) continue; const kw = exWall(m, p); bind(p); gl.depthMask(!soft); gl.uniform1f(U.uA, p.glass ? (X ? 0.1 : 0.38) : soft ? 0.13 : 1); gl.uniform1f(U.uFlat, 0); if (!kw) gl.drawArrays(gl.TRIANGLES, 0, p.n); else eachEl(p, (e, a, b) => { if (!kw.has(e)) gl.drawArrays(gl.TRIANGLES, a * 3, (b - a) * 3); }); }
    gl.depthMask(true); gl.uniform1f(U.uFlat, 1); gl.uniform1f(U.uA, 1); for (const p of AB.parts) if (p.ln && see(p)) { bind(p.ln); gl.drawArrays(gl.LINES, 0, p.ln.n); }
    if (AB.mark && !SEC) { gl.uniform1f(U.uFlat, 0); if (X) gl.disable(gl.DEPTH_TEST); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -2); bind(AB.mark); gl.drawArrays(gl.TRIANGLES, 0, AB.mark.n); gl.disable(gl.POLYGON_OFFSET_FILL); gl.enable(gl.DEPTH_TEST); gl.uniform1f(U.uFlat, 1); }
    if (AB.hov) { gl.uniform1f(U.uFlat, 0); gl.uniform1f(U.uA, 0.45); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-3, -3); bind(AB.hov); gl.drawArrays(gl.TRIANGLES, 0, AB.hov.n); gl.disable(gl.POLYGON_OFFSET_FILL); gl.uniform1f(U.uFlat, 1); gl.uniform1f(U.uA, 1); }
    if (SEC) { gl.uniform4f(U.uC1, 0, 0, 0, 1); if (AB.cap) { bind(AB.cap); gl.drawArrays(gl.TRIANGLES, 0, AB.cap.n); } if (AB.edge) { gl.depthFunc(gl.LEQUAL); bind(AB.edge); gl.drawArrays(gl.LINES, 0, AB.edge.n); gl.depthFunc(gl.LESS); } const d = secFrame(); gl.uniform4f(U.uC1, d.nx, d.ny, 0, d.w); gl.uniform4f(U.uVD, d.nx, d.ny, 0, 1); }
  }

  function build() {
    dirty = false;
    for (const k in bufs) if (bufs[k]) { gl.deleteBuffer(bufs[k].b); bufs[k] = null; }
    const m = host.model(), P = m.P, R = m.RES, C = m.COL, sel = m.sel, warnSegs = m.warnSegs || new Set();
    const B = P.building, rgbOf = str => str.match(/[\d.]+/g).slice(0, 3).map(v => v / 255), F = m.F;
    const flSorted = [...B.floors].sort((a, b) => a.elev - b.elev), act = flSorted.find(f => f.id === m.floorId) || flSorted[0];
    const zCut = SEC || act === flSorted[flSorted.length - 1] ? Infinity : act.elev + act.height - 1; // cut-away above the active floor (not in a section)
    const roomFloor = r => B.floors.find(f => f.id === r.floor) || flSorted[0];
    const tri = [], wall = [], line = [];
    // services in the floor build-up of the storey above belong to that storey: cut at the ceiling of the active floor
    const ceilT = (B.cons.ceiling.layers || []).reduce((q, l) => q + l[1], 0), nextF = flSorted[flSorted.indexOf(act) + 1];
    const zSvc = nextF && !SEC ? nextF.elev - ceilT : Infinity;
    const lay = k => (m.lay ? m.lay(k) : true), voids = typeof slabVoids === 'function' ? slabVoids(B) : {};
    const clipZ = (a, b, zm) => { if (Math.min(a[2], b[2]) > zm) return null; if (Math.max(a[2], b[2]) <= zm) return [a, b]; const u = (zm - a[2]) / (b[2] - a[2]), q = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, zm]; return a[2] < b[2] ? [a, q] : [q, b]; };
    const minus2 = (R, holes) => { let parts = [R]; for (const h of holes || []) { const nx = []; for (const p of parts) { if (h[0] >= p[2] || h[2] <= p[0] || h[1] >= p[3] || h[3] <= p[1]) { nx.push(p); continue; } const x0 = Math.max(p[0], h[0]), x1 = Math.min(p[2], h[2]); if (h[0] > p[0]) nx.push([p[0], p[1], h[0], p[3]]); if (h[2] < p[2]) nx.push([h[2], p[1], p[2], p[3]]); if (h[1] > p[1]) nx.push([x0, p[1], x1, h[1]]); if (h[3] < p[3]) nx.push([x0, h[3], x1, p[3]]); } parts = nx; } return parts; };
    // centre
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    const ext = (x, y, z) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; };
    for (const n of Object.values(P.nodes)) { ext(n.x, n.y, n.z || 0); ext(n.x, n.y, (n.z || 0) + 700); }
    if (m.sys) for (const s of m.sys.segs) { ext(...s.a); ext(...s.b); }
    for (const r of B.rooms) { const f = roomFloor(r); ext(r.x0 - 400, r.y0 - 400, f.elev); ext(r.x1 + 400, r.y1 + 400, f.elev + f.height); }
    if (m.arch) { const b = m.arch.bbox, T = m.arch.levels[m.arch.levels.length - 1]; ext(b[0], b[1], m.arch.levels[0].elev - 300); ext(b[2], b[3], T.elev + T.height); }
    if (B.rooms.length) ext(x0, y0, -(B.found ? B.found.frost : 800));
    if (P.underlay && P.underlay.visible && P.underlay.bbox) { const b = P.underlay.bbox; ext(b[0], b[1], 0); ext(b[2], b[3], P.criteria.wall_h_mm || 2600); }
    if (!Number.isFinite(x0)) { x0 = 0; y0 = 0; z0 = 0; x1 = 10000; y1 = 8000; z1 = 2600; }
    center = [(x0 + x1) / 2000, (y0 + y1) / 2000, (z0 + z1) / 2000];
    radius = Math.max(2, Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2000);
    archBuild(m.arch); archExtra(m);
    const V = (x, y, z) => [x / 1000 - center[0], y / 1000 - center[1], z / 1000 - center[2]];
    const push = (arr, p, n, c) => { arr.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2]); };
    const tri3 = (arr, a, b, c, col) => {
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1; n = n.map(q => q / l);
      push(arr, a, n, col); push(arr, b, n, col); push(arr, c, n, col);
    };
    const quad = (arr, a, b, c, d, col) => { tri3(arr, a, b, c, col); tri3(arr, a, c, d, col); };
    const cyl = (pa, pb, r, col, seg = 14, r1 = r) => { // r1: radius at pb (cone)
      const d = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]], len = Math.hypot(...d);
      if (len < 1e-6) return;
      const ax = d.map(q => q / len), ref = Math.abs(ax[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
      let u = [ax[1] * ref[2] - ax[2] * ref[1], ax[2] * ref[0] - ax[0] * ref[2], ax[0] * ref[1] - ax[1] * ref[0]]; const ul = Math.hypot(...u); u = u.map(q => q / ul);
      const w = [ax[1] * u[2] - ax[2] * u[1], ax[2] * u[0] - ax[0] * u[2], ax[0] * u[1] - ax[1] * u[0]];
      for (let i = 0; i < seg; i++) {
        const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
        const n0 = [u[0] * Math.cos(a0) + w[0] * Math.sin(a0), u[1] * Math.cos(a0) + w[1] * Math.sin(a0), u[2] * Math.cos(a0) + w[2] * Math.sin(a0)];
        const n1 = [u[0] * Math.cos(a1) + w[0] * Math.sin(a1), u[1] * Math.cos(a1) + w[1] * Math.sin(a1), u[2] * Math.cos(a1) + w[2] * Math.sin(a1)];
        const p0 = n0.map((q, k) => pa[k] + q * r), p1 = n1.map((q, k) => pa[k] + q * r), p2 = n1.map((q, k) => pb[k] + q * r1), p3 = n0.map((q, k) => pb[k] + q * r1);
        push(tri, p0, n0, col); push(tri, p1, n1, col); push(tri, p2, n1, col);
        push(tri, p0, n0, col); push(tri, p2, n1, col); push(tri, p3, n0, col);
      }
    };
    const sphere = (c, r, col) => {
      const la = 6, lo = 10, P2 = (i, j) => { const a = i / lo * Math.PI * 2, b = j / la * Math.PI; return [Math.cos(a) * Math.sin(b), Math.sin(a) * Math.sin(b), Math.cos(b)]; };
      for (let i = 0; i < lo; i++) for (let j = 0; j < la; j++) {
        const q = [P2(i, j), P2(i + 1, j), P2(i + 1, j + 1), P2(i, j + 1)];
        const pts = q.map(n => [c[0] + n[0] * r, c[1] + n[1] * r, c[2] + n[2] * r]);
        push(tri, pts[0], q[0], col); push(tri, pts[1], q[1], col); push(tri, pts[2], q[2], col);
        push(tri, pts[0], q[0], col); push(tri, pts[2], q[2], col); push(tri, pts[3], q[3], col);
      }
    };
    // tube with mitered ends: two segments of a bend share the same ring in the bisector plane (no sphere, no gap, no overlap);
    // m0/m1 = { J, n } miter plane at the start/end, cap0/cap1 = close a free end with a flat disc, uK = common frame of the bend
    const cylM = (pa, pb, r, col, seg, m0, m1, cap0, cap1, uK) => {
      const d = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]], len = Math.hypot(...d);
      if (len < 1e-6) return;
      const ax = d.map(q => q / len), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      let u;
      if (uK) { const k = dot(uK, ax); u = [uK[0] - ax[0] * k, uK[1] - ax[1] * k, uK[2] - ax[2] * k]; }
      else { const ref = Math.abs(ax[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]; u = [ax[1] * ref[2] - ax[2] * ref[1], ax[2] * ref[0] - ax[0] * ref[2], ax[0] * ref[1] - ax[1] * ref[0]]; }
      const ul = Math.hypot(...u) || 1; u = u.map(q => q / ul);
      const w = [ax[1] * u[2] - ax[2] * u[1], ax[2] * u[0] - ax[0] * u[2], ax[0] * u[1] - ax[1] * u[0]];
      const nrm = a => [u[0] * Math.cos(a) + w[0] * Math.sin(a), u[1] * Math.cos(a) + w[1] * Math.sin(a), u[2] * Math.cos(a) + w[2] * Math.sin(a)];
      const ringPt = (c, n, m) => { const p = [c[0] + n[0] * r, c[1] + n[1] * r, c[2] + n[2] * r]; if (m) { const den = dot(ax, m.n) || 1e-9, t = -dot([p[0] - m.J[0], p[1] - m.J[1], p[2] - m.J[2]], m.n) / den; p[0] += ax[0] * t; p[1] += ax[1] * t; p[2] += ax[2] * t; } return p; };
      const N = []; for (let i = 0; i <= seg; i++) N.push(nrm(i / seg * Math.PI * 2));
      const A = N.map(n => ringPt(pa, n, m0)), B = N.map(n => ringPt(pb, n, m1));
      for (let i = 0; i < seg; i++) {
        push(tri, A[i], N[i], col); push(tri, A[i + 1], N[i + 1], col); push(tri, B[i + 1], N[i + 1], col);
        push(tri, A[i], N[i], col); push(tri, B[i + 1], N[i + 1], col); push(tri, B[i], N[i], col);
        if (cap0) { push(tri, pa, ax.map(q => -q), col); push(tri, A[i + 1], ax.map(q => -q), col); push(tri, A[i], ax.map(q => -q), col); }
        if (cap1) { push(tri, pb, ax, col); push(tri, B[i], ax, col); push(tri, B[i + 1], ax, col); }
      }
    };
    const box = (cx, cy, z, ux, uy, len, dep, h, col) => { // oriented box: length along (vx,vy) = perpendicular of u, depth along u
      const vx = -uy, vy = ux, hl = len / 2;
      const c = [[0, -hl], [dep, -hl], [dep, hl], [0, hl]].map(([a, b]) => [cx + ux * a + vx * b, cy + uy * a + vy * b]);
      const B = c.map(([x, y]) => V(x, y, z)), T = c.map(([x, y]) => V(x, y, z + h));
      quad(tri, B[3], B[2], B[1], B[0], col); quad(tri, T[0], T[1], T[2], T[3], col);
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(tri, B[i], B[j], T[j], T[i], col); }
    };
    const boxA = (arr, bb, col) => {
      const [x0, y0, z0, x1, y1, z1] = bb; if (x1 - x0 < 0.5 || y1 - y0 < 0.5 || z1 - z0 < 0.5) return;
      const c4 = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], Bq = c4.map(([x, y]) => V(x, y, z0)), Tq = c4.map(([x, y]) => V(x, y, z1));
      quad(arr, Bq[3], Bq[2], Bq[1], Bq[0], col); quad(arr, Tq[0], Tq[1], Tq[2], Tq[3], col);
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(arr, Bq[i], Bq[j], Tq[j], Tq[i], col); }
      if (SEC) cutFace(bb, col);
    };
    // section: face of a box on the cut plane, in the darkened colour of its material (layers stay readable)
    const cutFace = (bb, col) => {
      const [x0, y0, z0, x1, y1, z1] = bb, ax = SEC.a[0], ay = SEC.a[1], dx = SEC.b[0] - ax, dy = SEC.b[1] - ay, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
      let t0 = -Infinity, t1 = Infinity;
      for (const [o, d, lo, hi] of [[ax, ux, x0, x1], [ay, uy, y0, y1]]) {
        if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) return; continue; }
        let a1 = (lo - o) / d, b1 = (hi - o) / d; if (a1 > b1) [a1, b1] = [b1, a1]; t0 = Math.max(t0, a1); t1 = Math.min(t1, b1);
      }
      if (!(t1 - t0 > 1)) return;
      const k = SEC.flip ? -1 : 1, nx = -uy * k, ny = ux * k, off = 2;
      let P0 = [ax + ux * t0 + nx * off, ay + uy * t0 + ny * off], P1 = [ax + ux * t1 + nx * off, ay + uy * t1 + ny * off];
      if (uy * nx - ux * ny > 0) [P0, P1] = [P1, P0];   // normal (P1-P0) x z must face the viewer (-n)
      const cc = col.map(c => c * 0.62);
      quad(tri, V(P0[0], P0[1], z0), V(P1[0], P1[1], z0), V(P1[0], P1[1], z1), V(P0[0], P0[1], z1), cc);
    };
    const pipeC = hex(C.pipe), selC = hex(C.sel), subC = hex(C.sub), warnC = hex(C.warn);
    const adj = {};
    for (const id in P.nodes) adj[id] = [];
    for (const s of Object.values(P.segs)) { adj[s.a].push(s); adj[s.b].push(s); }
    const rOf = {}, REAL = !!m.real && !!m.sys && typeof serviceJoints === 'function' && !!m.sys.lines, userCol = {};
    for (const s of Object.values(P.segs)) {
      if (Math.min(P.nodes[s.a].z || 0, P.nodes[s.b].z || 0) > zSvc || !lay('h_pipe')) continue;
      const r = R && R.ok ? R.segs[s.id] : null;
      // outer radius incl. insulation, true to scale (the same value the clearance check uses)
      const rad = Math.max(pipeOuterRadius(P, R, s.id) / 1000, 0.006);
      rOf[s.id] = rad;
      const A = P.nodes[s.a], B = P.nodes[s.b];
      const isSel = sel && sel.t === 's' && sel.id === s.id;
      const simC = F && F.Ts != null ? (m.act.has(s.id) ? rgbOf(m.tempColor(F.Ts, 20, 60)) : [0.47, 0.59, 0.7]) : null;
      const col = isSel ? selC : warnSegs.has(s.id) ? warnC : (R && R.ok && !r) ? subC : (simC || (m.colorOf && m.colorOf(r)) || pipeC);
      const cz = clipZ([A.x, A.y, A.z || 0], [B.x, B.y, B.z || 0], zSvc); userCol[s.id] = isSel || warnSegs.has(s.id) || simC || (R && R.ok && !r) || (m.colorOf && m.colorOf(r)) ? col : null; if (cz && !REAL) cyl(V(...cz[0]), V(...cz[1]), rad, col);
    }
    const radsSys = m.sys && m.sys.rads ? m.sys.rads : null;
    for (const n of Object.values(P.nodes)) {
      if ((n.z || 0) > zSvc) continue;
      const segs = adj[n.id];
      if (n.kind === 'junction' && segs.length >= 2 && lay('h_pipe') && !(REAL && !(sel && sel.t === 'n' && sel.id === n.id))) {
        const r = Math.max(...segs.map(s => rOf[s.id])) * 1.04;
        const col = sel && sel.t === 'n' && sel.id === n.id ? selC : pipeC;
        sphere(V(n.x, n.y, n.z || 0), r, col);
      }
      let ux = 0, uy = 1;
      const hs = segs.find(s => { const o = P.nodes[s.a === n.id ? s.b : s.a]; return Math.hypot(o.x - n.x, o.y - n.y) > 1; });
      if (hs) { const o = P.nodes[hs.a === n.id ? hs.b : hs.a], d = Math.hypot(n.x - o.x, n.y - o.y); ux = (n.x - o.x) / d; uy = (n.y - o.y) / d; }
      const isSel = sel && sel.t === 'n' && sel.id === n.id;
      const rdS = n.kind === 'terminal' && radsSys ? radsSys.find(q => q.id === n.id) : null;
      if (rdS) {
        if (!lay('h_rad')) continue;
        // panel radiator type 22 on two wall brackets, valve block (Hahnblock) under its end
        const fr = F && F.rad.find(q => q.id === n.id);
        const rc = fr && F.Ts != null && fr.Q > 5 ? rgbOf(m.tempColor((F.Ts + fr.Tr) / 2, 20, 60)) : (m.index === n.id && !F ? hex(C.accent) : [0.93, 0.93, 0.9]), cc = isSel ? selC : rc;
        const b = rdS.b, hz = rdS.horiz, back = rdS.wall + rdS.inw * 40;
        const pan = (d0, d1, z0, z1, col) => boxA(tri, hz ? [b[0], Math.min(back + rdS.inw * d0, back + rdS.inw * d1), z0, b[3], Math.max(back + rdS.inw * d0, back + rdS.inw * d1), z1] : [Math.min(back + rdS.inw * d0, back + rdS.inw * d1), b[1], z0, Math.max(back + rdS.inw * d0, back + rdS.inw * d1), b[4], z1], col);
        const dep = rdS.dep || 100, typ = rdS.part ? rdS.part.hk_typ : '22', nP = +typ[0] || 2, nK = parseInt(typ[1], 10) || 0, tP = 14, z0r = b[2], z1r = b[5], step = nP > 1 ? (dep - tP) / (nP - 1) : 0;
        for (let q = 0; q < nP; q++) { // water-carrying panels with vertical ribs on the visible side
          const at = nP > 1 ? q * step : dep - tP; pan(at, at + tP, z0r, z1r, cc); if (q === nP - 1 && REAL) { const a1 = hz ? b[0] : b[1], n = Math.floor(rdS.len / 50), cr = cc.map(v => v * 0.94); for (let i = 1; i < n; i++) { const c0 = a1 + i * rdS.len / n - 8, w0 = back + rdS.inw * dep, w1 = back + rdS.inw * (dep + 3); boxA(tri, hz ? [c0, Math.min(w0, w1), z0r + 40, c0 + 16, Math.max(w0, w1), z1r - 40] : [Math.min(w0, w1), c0, z0r + 40, Math.max(w0, w1), c0 + 16, z1r - 40], cr); } }
        }
        if (REAL) { // convector sheets: behind the single panel, or shared out over the gaps between the panels
          const strips = []; if (nP === 1) strips.push([4, dep - tP - 6]); else for (let g = 0; g < nP - 1; g++) { const cnt = g === 0 ? nK - (nP - 2) : 1, w = (step - tP) / Math.max(1, cnt); for (let k = 0; k < cnt; k++) strips.push([g * step + tP + k * w + 0.5, w - 1]); }
          const a1 = hz ? b[0] : b[1], n = Math.floor((rdS.len - 60) / 25); for (const [p0, wK] of strips) for (let i = 0; i <= n; i++) { const c0 = a1 + 30 + i * (rdS.len - 60) / n, w0 = back + rdS.inw * p0, w1 = back + rdS.inw * (p0 + wK); boxA(tri, hz ? [c0, Math.min(w0, w1), z0r + 30, c0 + 1.2, Math.max(w0, w1), z1r - 25] : [Math.min(w0, w1), c0, z0r + 30, Math.max(w0, w1), c0 + 1.2, z1r - 25], [0.82, 0.82, 0.8]); }
        } else pan(tP, dep - tP, z0r + 20, z1r - 10, [0.8, 0.8, 0.78]);
        if (nP > 1) { const a1 = hz ? b[0] : b[1], n = Math.floor(rdS.len / 60); if (REAL) for (let i = 0; i <= n; i++) { const c0 = a1 + i * (rdS.len - 14) / n; boxA(tri, hz ? [c0, Math.min(back, back + rdS.inw * dep), z1r - 4, c0 + 14, Math.max(back, back + rdS.inw * dep), z1r] : [Math.min(back, back + rdS.inw * dep), c0, z1r - 4, Math.max(back, back + rdS.inw * dep), c0 + 14, z1r], [0.88, 0.88, 0.86]); } else pan(0, dep, z1r - 8, z1r, [0.82, 0.82, 0.8]); }
        if (REAL) { const e = rdS.end > 0 ? (hz ? b[3] : b[4]) : (hz ? b[0] : b[1]), md = back + rdS.inw * dep / 2, zT = z1r - 45, A1 = hz ? [e, md, zT] : [md, e, zT], pt = d => (hz ? V(A1[0] + rdS.end * d, md, zT) : V(md, A1[1] + rdS.end * d, zT)); cyl(pt(0), pt(28), 0.013, [0.75, 0.77, 0.8], 14); cyl(pt(28), pt(85), 0.022, [0.95, 0.95, 0.95], 18, 0.024); cyl(pt(85), pt(88), 0.024, [0.9, 0.9, 0.9], 18, 0.012); }
        for (const tt of [0.15, 0.85]) { const a0 = (hz ? b[0] : b[1]) + (rdS.len) * tt; boxA(tri, hz ? [a0 - 20, Math.min(rdS.wall, back), b[2] + 450, a0 + 20, Math.max(rdS.wall, back), b[2] + 520] : [Math.min(rdS.wall, back), a0 - 20, b[2] + 450, Math.max(rdS.wall, back), a0 + 20, b[2] + 520], [0.45, 0.45, 0.47]); }
        const mid = back + rdS.inw * (rdS.dep || 100) / 2, a0 = Math.min(rdS.aV, rdS.aR) - 25, a1 = Math.max(rdS.aV, rdS.aR) + 25, zE = b[2] - 150;
        boxA(tri, hz ? [a0, mid - 22, zE + 85, a1, mid + 22, zE + 150] : [mid - 22, a0, zE + 85, mid + 22, a1, zE + 150], [0.86, 0.87, 0.9]);
        continue;
      }
      if (n.kind === 'terminal') {
        const len = Math.max(400, Math.min(1800, (n.demand_w || 1000) / 1600 * 1000));
        const fr = F && F.rad.find(q => q.id === n.id);
        const rc = fr && F.Ts != null && fr.Q > 5 ? rgbOf(m.tempColor((F.Ts + fr.Tr) / 2, 20, 60)) : (m.index === n.id && !F ? hex(C.accent) : [0.93, 0.93, 0.9]);
        const stN = m.sys && m.sys.ST ? m.sys.ST.filter(q => (n.z || 0) >= q.slab - 1).pop() : null, z0 = stN ? Math.max(n.z || 0, stN.E + 150) : (n.z || 0);
        // panel radiator type 22: two panels with convector fins, on two wall brackets
        box(n.x + ux * 10, n.y + uy * 10, z0, ux, uy, len, 28, 600, isSel ? selC : rc);
        box(n.x + ux * 72, n.y + uy * 72, z0, ux, uy, len, 28, 600, isSel ? selC : rc);
        box(n.x + ux * 38, n.y + uy * 38, z0 + 560, ux, uy, len, 34, 40, [0.82, 0.82, 0.8]);
        for (const t of [-0.35, 0.35]) box(n.x + ux * 100 - uy * len * t, n.y + uy * 100 + ux * len * t, z0 - 60, ux, uy, 40, 60, 80, [0.45, 0.45, 0.47]);
        sphere(V(n.x + ux * 10 + uy * len * 0.45, n.y + uy * 10 - ux * len * 0.45, z0 + 640), 0.022, [0.85, 0.85, 0.88]);
      } else if (n.kind === 'source' && !(m.sys && m.sys.equip.some(e => e.kind === 'gen'))) {
        box(n.x - ux * 300, n.y - uy * 300, Math.max(0, (n.z || 0) - 150), ux, uy, 600, 600, 900, isSel ? selC : [0.85, 0.3, 0.3]);
      }
    }
    // building: room floors coloured by temperature and room outlines
    const glassC = [0.55, 0.75, 0.92];
    for (const r of B.rooms) {
      const f = roomFloor(r); if (f.elev > zCut) continue;
      const z = f.elev + 4, i = F ? m.simRooms.indexOf(r.id) : -1;
      const isSel = sel && sel.t === 'r' && sel.id === r.id;
      const fc = isSel ? selC : F && i >= 0 ? rgbOf(m.tempColor(F.Ta[i], 14, 26)) : (f.id === act.id ? [0.93, 0.91, 0.87] : [0.86, 0.85, 0.83]);
      for (const q of minus2([r.x0, r.y0, r.x1, r.y1], voids[f.id])) quad(m.tga ? wall : tri, V(q[0], q[1], z), V(q[2], q[1], z), V(q[2], q[3], z), V(q[0], q[3], z), fc);
      const lc = hex(C.sub), zl = f.elev + 6;
      [[r.x0, r.y0, r.x1, r.y0], [r.x1, r.y0, r.x1, r.y1], [r.x1, r.y1, r.x0, r.y1], [r.x0, r.y1, r.x0, r.y0]].forEach(([a2, b2, c2, d2]) => { push(line, V(a2, b2, zl), [0, 0, 1], lc); push(line, V(c2, d2, zl), [0, 0, 1], lc); });
    }
    // building solids: layered walls with openings, slabs, ground slab, strip foundation, roof; reinforcement in x-ray
    const xr = !!m.xray, solid = xr ? wall : tri, WLm = m.WL || {}, rebarC = [0.75, 0.16, 0.12];
    const minus = (bb, holes) => {
      let parts = [bb];
      for (const h of holes) {
        const next = [];
        for (const p of parts) {
          if (h[0] >= p[3] || h[3] <= p[0] || h[1] >= p[4] || h[4] <= p[1] || h[2] >= p[5] || h[5] <= p[2]) { next.push(p); continue; }
          const [x0, y0, z0, x1, y1, z1] = p, hx0 = Math.max(x0, h[0]), hx1 = Math.min(x1, h[3]), hy0 = Math.max(y0, h[1]), hy1 = Math.min(y1, h[4]), hz0 = Math.max(z0, h[2]), hz1 = Math.min(z1, h[5]);
          if (hx0 > x0) next.push([x0, y0, z0, hx0, y1, z1]); if (hx1 < x1) next.push([hx1, y0, z0, x1, y1, z1]);
          if (hy0 > y0) next.push([hx0, y0, z0, hx1, hy0, z1]); if (hy1 < y1) next.push([hx0, hy1, z0, hx1, y1, z1]);
          if (hz0 > z0) next.push([hx0, hy0, z0, hx1, hy1, hz0]); if (hz1 < z1) next.push([hx0, hy0, hz1, hx1, hy1, z1]);
        }
        parts = next;
      }
      return parts;
    };
    const mc = mt => hex(m.matColor(mt));
    const bbox = R => R.reduce((q, r) => [Math.min(q[0], r[0]), Math.min(q[1], r[1]), Math.max(q[2], r[2]), Math.max(q[3], r[3])], [Infinity, Infinity, -Infinity, -Infinity]);
    const mesh = (R, z) => { // reinforcement mesh, bars every 150 mm in both directions
      const [x0, y0, x1, y1] = bbox(R);
      for (let x = x0 + 50; x <= x1 - 50; x += 150) { push(line, V(x, y0 + 40, z), [0, 0, 1], rebarC); push(line, V(x, y1 - 40, z), [0, 0, 1], rebarC); }
      for (let y = y0 + 50; y <= y1 - 50; y += 150) { push(line, V(x0 + 40, y, z + 8), [0, 0, 1], rebarC); push(line, V(x1 - 40, y, z + 8), [0, 0, 1], rebarC); }
    };
    flSorted.forEach((f, idx) => {
      const L = WLm[f.id]; if (!L || f.elev > zCut || m.tga) return;
      const top = f.elev + f.height, holes = [], leaves = [];
      // walls stand on the raw slab: the floor build-up (screed, insulation, pipes) runs up to them
      const fc0 = (idx === 0 ? B.cons.floor_ground : B.cons.ceiling).layers, ci = fc0.findIndex(l => l[0] === 'concrete');
      const wb = f.elev - (ci > 0 ? fc0.slice(0, ci).reduce((q, l) => q + l[1], 0) : 0);
      for (const r of B.rooms.filter(q => q.floor === f.id)) for (const o of m.openingsOf(B, m.BG, r)) {
        const bx = m.openingBox(r, o), z0 = f.elev + o.sill, z1 = f.elev + o.head, horiz = o.side === 'S' || o.side === 'N';
        holes.push([bx[0], bx[1], z0, bx[2], bx[3], z1]);
        const th = o.kind === 'window' ? 24 : 45, mx = (bx[0] + bx[2]) / 2, my = (bx[1] + bx[3]) / 2;
        const isSelO = sel && sel.t === 'o' && sel.id === o.el.id;
        leaves.push([horiz ? [bx[0], my - th / 2, z0, bx[2], my + th / 2, z1] : [mx - th / 2, bx[1], z0, mx + th / 2, bx[3], z1],
          isSelO ? selC : o.kind === 'window' ? glassC : o.kind === 'front' ? [0.33, 0.25, 0.19] : [0.78, 0.64, 0.47], o.kind === 'window']);
      }
      const selW = sel && sel.t === 'wall' && sel.floor === f.id ? sel.kind : null;
      if (lay('a_wall')) {
        for (const ly of L.ext) for (const rc of ly.rects) for (const p of minus([rc[0], rc[1], wb, rc[2], rc[3], top], holes)) boxA(solid, p, selW === 'ext' ? selC : mc(ly.mat));
        for (const [R2, mt] of [[L.intCore, L.coreMat], [L.intFin, L.finMat]]) for (const rc of R2) for (const p of minus([rc[0], rc[1], wb, rc[2], rc[3], top], holes)) boxA(solid, p, selW === 'int' ? selC : mc(mt));
      }
      if (lay('a_open')) for (const [lb, col, glass] of leaves) boxA(glass ? wall : solid, lb, col);
      if (idx === 0) {
        let z = f.elev, concTop = 0, concBot = 0;
        for (const [mt, d] of B.cons.floor_ground.layers) {
          for (const rc of (mt === 'concrete' ? L.outer : L.F)) boxA(solid, [rc[0], rc[1], z - d, rc[2], rc[3], z], mc(mt));
          if (mt === 'concrete') { concTop = z; concBot = z - d; }
          z -= d;
        }
        const frost = -(B.found.frost || 800);
        for (const ly of L.ext) for (const rc of ly.rects) boxA(solid, [rc[0], rc[1], frost, rc[2], rc[3], concBot], mc('concrete'));
        if (xr) {
          mesh(L.outer, concTop - 40); mesh(L.outer, concBot + 40);
          for (const ly of L.ext) for (const rc of ly.rects) { // strip: 4 longitudinal bars and stirrups every 250 mm
            const along = rc[2] - rc[0] >= rc[3] - rc[1];
            if (rc[2] - rc[0] < 150 || rc[3] - rc[1] < 150) continue;
            const zs = [concBot - 50, frost + 50];
            for (const zz of zs) for (const off of [50, -50]) {
              if (along) { const y = off > 0 ? rc[1] + off : rc[3] + off; push(line, V(rc[0], y, zz), [0, 0, 1], rebarC); push(line, V(rc[2], y, zz), [0, 0, 1], rebarC); }
              else { const x = off > 0 ? rc[0] + off : rc[2] + off; push(line, V(x, rc[1], zz), [0, 0, 1], rebarC); push(line, V(x, rc[3], zz), [0, 0, 1], rebarC); }
            }
            for (let u = (along ? rc[0] : rc[1]) + 100; u < (along ? rc[2] : rc[3]) - 50; u += 250) {
              const q = along ? [[u, rc[1] + 50], [u, rc[3] - 50]] : [[rc[0] + 50, u], [rc[2] - 50, u]];
              const pts = [[q[0][0], q[0][1], zs[0]], [q[1][0], q[1][1], zs[0]], [q[1][0], q[1][1], zs[1]], [q[0][0], q[0][1], zs[1]]];
              for (let k = 0; k < 4; k++) { const a3 = pts[k], b3 = pts[(k + 1) % 4]; push(line, V(...a3), [0, 0, 1], rebarC); push(line, V(...b3), [0, 0, 1], rebarC); }
            }
          }
        }
      } else {
        const Lb = WLm[flSorted[idx - 1].id], plan = grow(Lb ? Lb.F : L.F, L.Ds);
        let z = f.elev, concTop = 0, concBot = 0;
        const vh = voids[f.id] || [], planV = plan.flatMap(rc => minus2(rc, vh)), inner = L.F.flatMap(rc => minus2(rc, vh));
        let below = false;
        for (const [mt, d] of B.cons.ceiling.layers) { if (mt === 'concrete') below = true; for (const rc of (below ? planV : inner)) boxA(solid, [rc[0], rc[1], z - d, rc[2], rc[3], z], mc(mt)); if (mt === 'concrete') { concTop = z; concBot = z - d; } z -= d; }
        if (xr) { mesh(plan, concTop - 30); mesh(plan, concBot + 30); }
      }
      if (idx === flSorted.length - 1 && m.showRoof) {
        const rl = B.cons.roof.layers, below = rl.filter(l => MATERIALS[l[0]] && MATERIALS[l[0]].l >= 0.06).reduce((s2, l) => s2 + l[1], 0);
        let z = top - below;
        for (const [mt, d] of rl) { const ins = MATERIALS[mt] && MATERIALS[mt].l < 0.06; for (const rc of (ins ? L.outer : grow(L.F, L.Ds))) boxA(solid, [rc[0], rc[1], z, rc[2], rc[3], z + d], mc(mt)); z += d; }
      }
    });
    // ---------- building services: lines, fittings, supports, plant, fixtures, electrical ----------
    const LY = m.layers || {}, SC = m.SYSCOL || {}, sysOn = k => LY[k] !== false, SY = m.sys;
    const disc = (c, r, z, col, up, arr = tri) => { for (let i = 0; i < 20; i++) { const a0 = i / 20 * Math.PI * 2, a1 = (i + 1) / 20 * Math.PI * 2;
      const p0 = V(c[0], c[1], z), p1 = V(c[0] + Math.cos(a0) * r, c[1] + Math.sin(a0) * r, z), p2 = V(c[0] + Math.cos(a1) * r, c[1] + Math.sin(a1) * r, z);
      if (up) tri3(arr, p0, p1, p2, col); else tri3(arr, p0, p2, p1, col); } };
    const tank = (x, y, z, r, h, col) => { cyl(V(x, y, z), V(x, y, z + h), r / 1000, col, 22); disc([x, y], r, z + h, col, true); disc([x, y], r, z, col, false); };
    const steel = [0.55, 0.57, 0.6], white = [0.97, 0.97, 0.98], chrome = [0.78, 0.8, 0.83];
    const lineSeg = (a, b, col) => { push(line, V(...a), [0, 0, 1], col); push(line, V(...b), [0, 0, 1], col); };
    if (SY) {
      // line segments are collected first: a joint is only drawn where it is one (see joints below)
      const drawSet = (list, o) => { const tubes = [], joints = {};
      for (const s0 of list) {
        const grp = m.layerOf[s0.sys];
        if (!sysOn(grp) || (m.segLayer && !lay(m.segLayer(s0)))) continue;
        const cz = clipZ(s0.a, s0.b, zSvc); if (!cz) continue;
        const s = { ...s0, a: cz[0], b: cz[1] };
        const col = hex(SC[s.sys] || '#888888');
        if (s.sys === 'el' || s.sys === 'pe') { lineSeg(s.a, s.b, col); continue; }
        const cu = o.cut ? o.cut(s0) : [0, 0], c0 = cu[0] && cz[0] === s0.a ? cu[0] : 0, c1 = cu[1] && cz[1] === s0.b ? cu[1] : 0; if (c0 || c1) { const LL = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1], s.b[2] - s.a[2]); if (c0 + c1 > LL - 0.5) continue; const w = [0, 1, 2].map(i => (s.b[i] - s.a[i]) / LL), a9 = s.a, b9 = s.b; s.a = a9.map((v, i) => v + w[i] * c0); s.b = b9.map((v, i) => v - w[i] * c1); }
        const r = Math.max((o.r ? o.r(s0) : s.r) / 1000, 0.004), duct = grp === 'lu', A = V(...s.a), Bq = V(...s.b);
        const L = Math.hypot(Bq[0] - A[0], Bq[1] - A[1], Bq[2] - A[2]); if (L < 1e-6) continue;
        const T = { a: A, b: Bq, r, col: o.col ? o.col(s0, col) : col, src: s0, seg: duct ? (o.real ? 26 : 18) : o.real ? 14 : 10, sys: s.sys, ax: [(Bq[0] - A[0]) / L, (Bq[1] - A[1]) / L, (Bq[2] - A[2]) / L], m0: null, m1: null, cap0: false, cap1: false, uK: null, sel: false };
        tubes.push(T);
        [[s.a, 0], [s.b, 1]].forEach(([q, e]) => { if (e ? c1 : c0) { T[e ? 'cap1' : 'cap0'] = true; return; } const k = q.map(Math.round).join(',') + s.sys; (joints[k] = joints[k] || []).push({ T, e }); });
      }
      const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dotp = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], nrmz = a => { const l = Math.hypot(...a) || 1; return a.map(q => q / l); };
      for (const k in joints) {
        const J = joints[k], P0 = J[0].e ? J[0].T.b : J[0].T.a;
        const away = j => j.e ? j.T.ax.map(q => -q) : j.T.ax;     // direction from the joint into the segment
        if (J.length === 1) { J[0].T[J[0].e ? 'cap1' : 'cap0'] = true; continue; }
        if (J.length === 2) {
          const [p, q] = J, da = away(p), db = away(q), c = dotp(da, db);
          if (Math.abs(p.T.r - q.T.r) > 0.0003) {                                        // change of diameter
            const [big, sm] = p.T.r > q.T.r ? [p, q] : [q, p];
            if (c < -0.995) {                                                           // concentric reducer: a cone over the first part of the smaller pipe
              const smL = Math.hypot(sm.T.b[0] - sm.T.a[0], sm.T.b[1] - sm.T.a[1], sm.T.b[2] - sm.T.a[2]), Lc = Math.min(Math.max(3 * (big.T.r - sm.T.r), 0.05), 0.4 * smL), dd = away(sm);
              cyl(P0, [P0[0] + dd[0] * Lc, P0[1] + dd[1] * Lc, P0[2] + dd[2] * Lc], big.T.r, big.T.col, big.T.seg, sm.T.r);
            } else sphere(P0, big.T.r, big.T.col);                                      // a bend where the size changes: one ball
            continue;
          }
          if (c < -0.995) continue;                                                     // straight run: the pieces simply meet
          if (c <= 0.1736) {                                                         // bend up to 100°: both pieces end in the bisector plane
            const kk = nrmz(cross(da, db)), n = nrmz([db[0] - da[0], db[1] - da[1], db[2] - da[2]]);
            for (const j of J) { j.T[j.e ? 'm1' : 'm0'] = { J: P0, n }; if (!j.T.uK) j.T.uK = kk; }
            continue;
          }
          sphere(P0, Math.max(p.T.r, q.T.r), p.T.col); continue;                      // very sharp turn: ball joint
        }
        // tee or cross: a branch ends inside the larger run; only a ball where no two of the largest pieces run straight through
        const rm = Math.max(...J.map(j => j.T.r)), big = J.filter(j => j.T.r > rm - 0.0003);
        let through = false; for (let i = 0; i < big.length; i++) for (let j2 = i + 1; j2 < big.length; j2++) if (dotp(away(big[i]), away(big[j2])) < -0.995) through = true;
        if (!through) sphere(P0, rm, big[0].T.col);
      }
      for (const T of tubes) cylM(T.a, T.b, T.r, T.col, T.seg, T.m0, T.m1, T.cap0, T.cap1, T.uK);
      return tubes; };
      let tubes;
      if (!REAL) tubes = drawSet(SY.segs, {});
      else {
        // real parts: bare pipe in the colour of its material, insulation as a sleeve that ends at the fittings, fittings with the dimensions of the manufacturer
        const vis = l => sysOn(m.layerOf[l.sys]) && !(m.segLayer && !lay(m.segLayer(l))) && !(l.user && !lay('h_pipe')), all = SY.lines.filter(l => !['el', 'pe'].includes(l.sys) && vis(l)), J = serviceJoints(all, m.netMat), cutP = new Map(), cutI = new Map(), famOf = l => partFam(l.sys, l.mat || m.netMat), rgb = h => hex(h);
        for (const j of J) if (j.res.status === 'teil') j.legs.forEach((g, i) => { const k = g.seg, e = g.end ? 1 : 0; if (!cutP.has(k)) { cutP.set(k, [0, 0]); cutI.set(k, [0, 0]); } cutP.get(k)[e] = Math.max(0.01, j.res.z[i]); cutI.get(k)[e] = j.res.l[i] + 8; });
        for (const f of SY.fits) if (f.kind === 'bend90' && f.R) for (const l of all) if (l.sys === f.sys && l.bend == null) for (const e of [0, 1]) { const p = e ? l.b : l.a; if (Math.abs(Math.hypot(p[0] - f.at[0], p[1] - f.at[1]) - f.R) < 3 && Math.abs(p[2] - f.at[2]) < 2) { const w = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1], l.b[2] - l.a[2]) || 1, q = [0, 1, 2].map(i => (l.b[i] - l.a[i]) / w * 5), rr = l.d / 2000 + 0.003; if (p[2] <= zSvc) cyl(V(p[0] - q[0], p[1] - q[1], p[2] - q[2]), V(p[0] + q[0], p[1] + q[1], p[2] + q[2]), rr, rgb(PART_FAM.duct.fcol), 26); for (const g of [1, -1]) { const e9 = [0, 1, 2].map(i => p[i] + g * q[i]); cyl(V(...e9), V(...e9.map((v, i) => v + g * q[i] * 0.05)), rr, rgb(PART_FAM.duct.fcol), 26, rr * 0.8); } } }
        const el = SY.segs.filter(l => ['el', 'pe'].includes(l.sys)), insC = [0.34, 0.35, 0.37], ov = l => (l.user ? userCol[l.user] : null);
        tubes = drawSet(el.concat(all), { real: true, r: l => l.d / 2, col: (l, c) => ov(l) || (famOf(l) === 'none' ? c : rgb(PART_FAM[famOf(l)].col)), cut: l => cutP.get(l) || [0, 0] });
        const insT = lay('g_ins') ? drawSet(all.filter(l => l.ins > 0.5), { real: true, r: l => l.d / 2 + l.ins, col: l => ov(l) || insC, cut: l => cutI.get(l) || [0, 0] }) : [];
        // coloured bands show the system, as labels on the finished installation do
        const banded = new Set(insT.map(T => T.src)); for (const T of [...insT, ...tubes.filter(q => !banded.has(q.src))]) { if (T.src.bend != null || ['el', 'pe'].includes(T.sys)) continue; const L = Math.hypot(T.b[0] - T.a[0], T.b[1] - T.a[1], T.b[2] - T.a[2]); if (L < 0.25) continue; const n = Math.max(1, Math.round(L / 1.2)), h = Math.min(0.03, L / 8), c = hex(SC[T.sys] || '#888888'); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n * L, p = [0, 1, 2].map(k => T.a[k] + T.ax[k] * (u - h)), q = [0, 1, 2].map(k => T.a[k] + T.ax[k] * (u + h)); cyl(p, q, T.r + 0.0008, c, T.seg); } }
        for (const j of J) { if (j.at[2] > zSvc) continue; const fc = rgb(PART_FAM[j.fam].fcol), sg = j.fam === 'duct' ? 26 : 16; for (const b of jointBodies(j)) { const c = b.k === 'body' ? fc : b.k === 'ring' ? fc.map(v => v * 0.82) : j.fam === 'mepla' ? [0.72, 0.74, 0.77] : fc.map(v => Math.min(1, v * 1.06)); if (b.pts.length === 2) { cyl(V(...b.pts[0]), V(...b.pts[1]), b.r / 1000, c, sg, b.r1 / 1000); if (b.k !== 'body') for (const e of [0, 1]) { const o9 = b.pts[1 - e], p9 = b.pts[e], d9 = [0, 1, 2].map(i => p9[i] - o9[i]), l9 = Math.hypot(...d9) || 1; cyl(V(...p9), V(...p9.map((v, i) => v + d9[i] / l9 * 0.4)), b.r / 1000, c, sg, b.r / 1000 * 0.7); } continue; }
          let kk = null; for (let i = 0; i + 1 < b.pts.length; i++) { const p = b.pts, d = (x, y) => nr([y[0] - x[0], y[1] - x[1], y[2] - x[2]]), nr = v => { const l = Math.hypot(...v) || 1; return v.map(q => q / l); }, bis = q => { if (q <= 0 || q >= p.length - 1) return null; const u = d(p[q - 1], p[q]), w = d(p[q], p[q + 1]), n = nr([u[0] + w[0], u[1] + w[1], u[2] + w[2]]), x = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; if (!kk && Math.hypot(...x) > 1e-6) kk = nr(x); return { J: V(...p[q]), n }; }; for (let q = 1; q < p.length - 1 && !kk; q++) bis(q); cylM(V(...p[i]), V(...p[i + 1]), b.r / 1000, c, sg, bis(i), bis(i + 1), i === 0, i === p.length - 2, kk); } } }
      }
      // fittings: press fittings and branch pieces slightly thicker, traps, roof vent, wall sleeves
      const ballValve = (f, T) => { // ball valve with press ends: length, height and handle of the data sheet
        const p = typeof PARTS_DATA !== 'undefined' && PARTS_DATA.find(q => q.reihe === 'globo-hp' && q.da === f.d); if (!p || !T) return; const c = V(...f.at), ax = T.ax, h = p.l / 2000, br = [0.72, 0.45, 0.3], P9 = u => ax.map((v, i) => c[i] + v * u), up = Math.abs(ax[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1], top = c.map((v, i) => v + up[i] * p.h / 1000);
        cyl(P9(-h), P9(h), f.d / 2000 + 0.003, br, 16); cyl(P9(-h * 0.45), P9(h * 0.45), f.d / 2000 + 0.011, br, 8); cyl(c, top, 0.006, [0.7, 0.72, 0.75], 10); cyl(top, top.map((v, i) => v + ax[i] * p.griff / 1000), 0.007, [0.8, 0.12, 0.1], 10); };
      for (const f of SY.fits) {
        if (!f.at || !lay('g_fit') || (f.sys && !sysOn(m.layerOf[f.sys])) || f.at[2] > zSvc) continue;
        const r = (f.d || 20) / 2000, near = (tol) => tubes.find(T => { const p = V(...f.at), d = (q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); return (!f.sys || T.sys === f.sys) && Math.min(d(T.a), d(T.b)) < tol; });
        if (['elbow', 'tee', 'reducer', 'ybranch', 'bend45', 'tee87', 'capvalve'].includes(f.kind)) { if (REAL && f.kind !== 'capvalve') continue; if (REAL && f.kind === 'capvalve') { ballValve(f, near(0.05)); continue; } if (near(0.006)) sphere(V(...f.at), r * 1.14, f.sys ? hex(SC[f.sys]).map(v => v * 0.8) : steel); }
        else if (f.kind === 'trap') { if (!REAL) sphere(V(...f.at), r * 1.6, white); }
        else if (f.kind === 'roofvent') { cyl(V(...f.at), V(f.at[0], f.at[1], f.at[2] + 250), r * 1.1, [0.35, 0.35, 0.38], 12); disc([f.at[0], f.at[1]], (f.d || 110) * 0.8, f.at[2] + 250, [0.3, 0.3, 0.32], true); }
        else if (f.kind === 'sleeve') { const T = near(0.05); if (T) { const c = V(...f.at), h = 0.06; cyl([c[0] - T.ax[0] * h, c[1] - T.ax[1] * h, c[2] - T.ax[2] * h], [c[0] + T.ax[0] * h, c[1] + T.ax[1] * h, c[2] + T.ax[2] * h], T.r * 1.35, [0.55, 0.55, 0.55], 16); } }
        else if (f.kind === 'hblock') continue;
        else if (f.kind.startsWith('w_')) { const c = { w_meter: [0.2, 0.45, 0.8], w_filter: [0.85, 0.85, 0.9], w_prv: [0.75, 0.55, 0.2], w_check: [0.5, 0.5, 0.55] }[f.kind]; box(f.at[0] - 60, f.at[1] - 45, f.at[2] - 60, 1, 0, 90, 120, 120, c); }
      }
      // supports: threaded rods with clamps, wall clamps, clips on the raw slab, sand bed, brackets
      if (!F && lay('g_sup')) for (const sp of SY.sups) {
        if (sp.sys && !sysOn(m.layerOf[sp.sys])) continue;
        if (sp.at && sp.at[2] > zSvc) continue;
        if (sp.kind === 'hanger' && sp.at[2] <= zCut) {
          const top = sp.top, p = sp.at, d = sp.dir || [1, 0, 0], L = Math.hypot(...d) || 1, dd = d.map(v => v / L * 18);
          cyl(V(p[0], p[1], p[2] + sp.r), V(p[0], p[1], top), 0.005, steel, 6);
          cyl(V(p[0] - dd[0], p[1] - dd[1], p[2] - dd[2]), V(p[0] + dd[0], p[1] + dd[1], p[2] + dd[2]), (sp.r + 6) / 1000, steel, 18);
          { const hl = Math.hypot(d[0], d[1]) || 1, ux = hl > 1e-6 && Math.hypot(d[0], d[1]) > 1e-3 ? d[0] / hl : 1, uy = Math.hypot(d[0], d[1]) > 1e-3 ? d[1] / hl : 0; box(p[0] - ux * 40, p[1] - uy * 40, top - 8, ux, uy, 80, 80, 8, steel); }
        } else if (sp.kind === 'clamp' && sp.at[2] <= zCut) {
          const p = sp.at;
          cyl(V(p[0], p[1], p[2] - 15), V(p[0], p[1], p[2] + 15), (sp.r + 7) / 1000, sp.fix ? [0.25, 0.25, 0.28] : steel, 18);
          if (sp.wall) cyl(V(p[0], p[1], p[2]), V(...sp.wall), 0.005, steel, 6);
        } else if (sp.kind === 'clip' && sp.at[2] <= zCut && m.xray) {
          const p = sp.at, d = sp.dir || [1, 0], L = Math.hypot(d[0], d[1]) || 1, ax = Math.abs(d[0] / L) > 0.5;
          box(p[0] - (ax ? 12 : sp.r + 6), p[1] - (ax ? sp.r + 6 : 12), p[2] - 3, 1, 0, ax ? 24 : 2 * sp.r + 12, ax ? 2 * sp.r + 12 : 24, 2 * sp.r + 6, steel);
        } else if (sp.kind === 'bed' && m.xray) {
          const a = sp.a, b = sp.b, w = sp.r + 100;
          if (Math.abs(a[0] - b[0]) < 1 || Math.abs(a[1] - b[1]) < 1) boxA(wall, [Math.min(a[0], b[0]) - (Math.abs(a[0] - b[0]) < 1 ? w : 0), Math.min(a[1], b[1]) - (Math.abs(a[1] - b[1]) < 1 ? w : 0), Math.min(a[2], b[2]) - sp.r - 100, Math.max(a[0], b[0]) + (Math.abs(a[0] - b[0]) < 1 ? w : 0), Math.max(a[1], b[1]) + (Math.abs(a[1] - b[1]) < 1 ? w : 0), Math.max(a[2], b[2]) + sp.r + 100], [0.86, 0.78, 0.55]);
        }
      }
      // pre-walls (plasterboard on a steel frame) and service shafts
      for (const pw of SY.prewalls) {
        const b = pw.box; if (b[2] > zCut || !lay('t_obj')) continue;
        boxA(wall, b, [0.86, 0.86, 0.84]);
        const along = Math.abs(b[3] - b[0]) >= Math.abs(b[4] - b[1]), n = Math.max(2, Math.round((along ? b[3] - b[0] : b[4] - b[1]) / 625) + 1);
        for (let i = 0; i < n; i++) { const t = i / (n - 1); const x = along ? b[0] + 30 + (b[3] - b[0] - 60) * t : (b[0] + b[3]) / 2, y = along ? (b[1] + b[4]) / 2 : b[1] + 30 + (b[4] - b[1] - 60) * t; box(x - 20, y - 20, b[2], 1, 0, 40, 40, b[5] - b[2], steel); }
      }
      for (const sh of SY.shafts) { const b = sh.box; if (b[2] > zCut) continue; boxA(wall, b, [0.9, 0.9, 0.88]); }
      // plant
      for (const e of SY.equip) {
        const cat = ['zul', 'abl', 'grille', 'unit'].includes(e.kind) ? 'lu' : e.kind === 'pit' ? 'aw' : ['meter', 'store', 'entry'].includes(e.kind) ? 'tw' : e.kind === 'board' ? 'el' : 'hzg';
        if (!sysOn(cat) || e.z > zSvc || e.kind === 'meter' || e.kind === 'rad' || (m.eqLayer && !lay(e.rw ? 'd_rain' : m.eqLayer(e.kind)))) continue;
        const isSel = sel && sel.t === 'eq' && sel.k === e.kind, col = isSel ? selC : hex(e.col), dd = e.d || e.w;
        if (e.kind === 'zul' || e.kind === 'abl') { if (e.wall) boxA(tri, [e.x - e.w / 2, e.y - dd / 2, e.z, e.x + e.w / 2, e.y + dd / 2, e.z + e.h], white); else { disc([e.x, e.y], 130, e.z, white, false); cyl(V(e.x, e.y, e.z), V(e.x, e.y, e.z + 30), 0.13, col, 18); } continue; }
        if (e.kind === 'store' || e.kind === 'buffer') { tank(e.x, e.y, e.z, e.w / 2, e.h, col); tank(e.x, e.y, e.z + e.h, e.w / 2 - 40, 60, col.map(v => v * 0.9)); for (const a of [0, 2.1, 4.2]) cyl(V(e.x + Math.cos(a) * e.w * 0.35, e.y + Math.sin(a) * e.w * 0.35, e.z - 60), V(e.x + Math.cos(a) * e.w * 0.35, e.y + Math.sin(a) * e.w * 0.35, e.z), 0.015, steel, 6); continue; }
        if (e.kind === 'mag') { tank(e.x, e.y, e.z + 60, e.w / 2, e.h - 120, col); sphere(V(e.x, e.y, e.z + e.h - 60), e.w / 2000 * 0.95, col); sphere(V(e.x, e.y, e.z + 60), e.w / 2000 * 0.95, col); continue; }
        if (e.kind === 'pit') { if (m.xray || m.tga) tank(e.x, e.y, e.z, e.w / 2, e.h, [0.6, 0.6, 0.6]); disc([e.x, e.y], e.w / 2, e.z + e.h + 2, [0.35, 0.35, 0.37], true); continue; }
        boxA(tri, [e.x - e.w / 2, e.y - dd / 2, e.z, e.x + e.w / 2, e.y + dd / 2, e.z + e.h], col);
        if (e.kind === 'gen') { boxA(tri, [e.x - e.w / 2 + 40, e.y - dd / 2 - 4, e.z + e.h - 400, e.x + e.w / 2 - 40, e.y - dd / 2, e.z + e.h - 120], [0.2, 0.22, 0.25]); }
        if (e.kind === 'outdoor') { disc([e.x, e.y - dd / 2 - 2], 0, 0, col, true); cyl(V(e.x, e.y - dd / 2 - 1, e.z + e.h / 2), V(e.x, e.y - dd / 2 - 3, e.z + e.h / 2), 0.34, [0.25, 0.27, 0.3], 24); for (const t of [-0.4, 0.4]) box(e.x + e.w * t - 30, e.y - dd / 2, e.z - 300, 1, 0, 60, dd, 300, steel); }
        if (e.kind === 'unit') for (const [dx, dy] of e.spig || []) { // collars only on spigots that a duct stub really leaves
          const T = tubes.find(q => q.sys && Math.abs(q.ax[2]) > 0.9 && [q.a, q.b].some(pt => Math.abs(pt[0] - (e.x + dx) / 1000 + center[0]) < 0.02 && Math.abs(pt[1] - (e.y + dy) / 1000 + center[1]) < 0.02 && Math.abs(pt[2] - (e.z + e.h) / 1000 + center[2]) < 0.03));
          if (T) cyl(V(e.x + dx, e.y + dy, e.z + e.h), V(e.x + dx, e.y + dy, e.z + e.h + 70), T.r * 1.12, steel, 18);
        }
        if (e.kind === 'board') boxA(tri, [e.x - e.w / 2 + 20, e.y - dd / 2 - 3, e.z + 30, e.x + e.w / 2 - 20, e.y + dd / 2 + 3, e.z + e.h - 30], [0.92, 0.92, 0.93]);
      }
      // electrical outlets on the walls, lights at the ceiling
      if (sysOn('el') && SY.el && lay('e_dev') && !m.tga) for (const p of SY.el.points) {
        if (p.z > zSvc + 50) continue;
        const ec = [0.98, 0.98, 0.96];
        if (p.kind === 'light') { disc([p.x, p.y], 70, p.z - 2, [1, 0.93, 0.6], false); continue; }
        const nx = p.nx || 0, ny = p.ny || 0, w = p.kind === 'cooker' ? 110 : 80, t = 12;
        const x0 = p.x - (Math.abs(nx) > 0 ? 0 : w / 2), y0 = p.y - (Math.abs(ny) > 0 ? 0 : w / 2);
        const bb = [Math.min(x0, x0 + nx * t) - (Math.abs(nx) > 0 ? 0 : 0), Math.min(y0, y0 + ny * t), p.z - w / 2, Math.max(x0 + (Math.abs(nx) > 0 ? 0 : w), x0 + nx * t), Math.max(y0 + (Math.abs(ny) > 0 ? 0 : w), y0 + ny * t), p.z + w / 2];
        boxA(tri, bb, p.kind === 'wall_light' ? [1, 0.93, 0.6] : ec);
      }
      if (sysOn('el') && SY.el && SY.el.earth && m.xray && lay('e_earth')) for (let k = 1; k < SY.el.earth.length; k++) lineSeg(SY.el.earth[k - 1], SY.el.earth[k], [0.35, 0.4, 0.2]);
      // clashes and clearance shortfalls (should be none)
      for (const c of SY.clashes || []) sphere(V(...c.at), c.soft ? 0.045 : 0.07, c.soft ? [0.95, 0.65, 0.1] : [0.9, 0.1, 0.1]); // red: overlap, amber: closer than the clearance rule
    }
    // sanitary fixtures, modelled after the real objects
    const ring = (fx, cu, cv, rings, col, arr = tri) => { // elliptical lathe in the fixture frame: rings [[ru, rv, z]]
      const N = 24, rr = (fx.rot || 0) * Math.PI / 180, c = Math.cos(rr), sn = Math.sin(rr), W2 = (u, v, z) => V(fx.x + c * u - sn * v, fx.y + sn * u + c * v, z);
      for (let k = 1; k < rings.length; k++) for (let i = 0; i < N; i++) {
        const a0 = i / N * Math.PI * 2, a1 = (i + 1) / N * Math.PI * 2, [ru0, rv0, z0] = rings[k - 1], [ru1, rv1, z1] = rings[k];
        quad(arr, W2(cu + Math.cos(a0) * ru0, cv + Math.sin(a0) * rv0, z0), W2(cu + Math.cos(a1) * ru0, cv + Math.sin(a1) * rv0, z0), W2(cu + Math.cos(a1) * ru1, cv + Math.sin(a1) * rv1, z1), W2(cu + Math.cos(a0) * ru1, cv + Math.sin(a0) * rv1, z1), col);
      }
    };
    const lbox = (fx, u0, v0, z0, u1, v1, z1, col, arr = tri) => {
      const rr = (fx.rot || 0) * Math.PI / 180, c = Math.cos(rr), sn = Math.sin(rr), W2 = (u, v, z) => V(fx.x + c * u - sn * v, fx.y + sn * u + c * v, z);
      const Bq = [W2(u0, v0, z0), W2(u1, v0, z0), W2(u1, v1, z0), W2(u0, v1, z0)], Tq = [W2(u0, v0, z1), W2(u1, v0, z1), W2(u1, v1, z1), W2(u0, v1, z1)];
      quad(arr, Bq[3], Bq[2], Bq[1], Bq[0], col); quad(arr, Tq[0], Tq[1], Tq[2], Tq[3], col);
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(arr, Bq[i], Bq[j], Tq[j], Tq[i], col); }
    };
    const lcyl = (fx, u0, v0, z0, u1, v1, z1, r, col) => { const rr = (fx.rot || 0) * Math.PI / 180, c = Math.cos(rr), sn = Math.sin(rr); cyl(V(fx.x + c * u0 - sn * v0, fx.y + sn * u0 + c * v0, z0), V(fx.x + c * u1 - sn * v1, fx.y + sn * u1 + c * v1, z1), r / 1000, col, 10); };
    for (const fx of (B.fixtures || [])) {
      const T = m.FIXTURES && m.FIXTURES[fx.type], room = B.rooms.find(q => q.id === fx.room); if (!T || !room) continue;
      const f = roomFloor(room); if (f.elev > zCut || !lay('t_obj')) continue;
      const isSel = sel && sel.t === 'fx' && sel.id === fx.id, wc = isSel ? selC : white, z = f.elev, w = T.w / 2, d = T.d / 2;
      if (fx.type === 'wc') {
        lbox(fx, -95, -d - 10, z + 255, 95, -d + 110, z + 400, wc);
        ring(fx, 0, 20, [[w - 8, d - 25, z + 400], [w - 12, d - 32, z + 330], [w - 45, d - 85, z + 255], [w - 120, d - 190, z + 250]], wc);
        ring(fx, 0, 35, [[w - 8, d - 25, z + 402], [w - 40, d - 70, z + 402], [w - 70, d - 120, z + 330], [w - 140, d - 210, z + 300]], [0.88, 0.9, 0.92]);
        ring(fx, 0, 20, [[w - 5, d - 22, z + 404], [w - 5, d - 22, z + 420], [w - 42, d - 72, z + 420], [w - 42, d - 72, z + 404]], wc);
        lbox(fx, -120, -d - 18, z + 1000, 120, -d - 10, z + 1150, [0.92, 0.93, 0.95]);
      } else if (fx.type === 'wt' || fx.type === 'hwb') {
        const zt = z + T.ht;
        ring(fx, 0, 0, [[w, d, zt], [w - 8, d - 8, zt - 50], [w - 50, d - 50, zt - 140]], wc);
        ring(fx, 0, 10, [[w - 25, d - 25, zt + 1], [w - 40, d - 45, zt - 40], [w - 90, d - 90, zt - 110], [10, 10, zt - 120]], [0.9, 0.92, 0.94]);
        lbox(fx, -w, -d, zt - 15, w, -d + 70, zt + 2, wc);
        lcyl(fx, 0, -d + 40, zt, 0, -d + 40, zt + 170, 16, chrome); lcyl(fx, 0, -d + 40, zt + 165, 0, -d + 170, zt + 165, 11, chrome);
        lcyl(fx, 0, 0, zt - 140, 0, 0, zt - 300, 18, chrome); lcyl(fx, 0, 0, zt - 300, 0, -d - 15, zt - 300, 18, chrome);
        for (const u of [-60, 60]) lcyl(fx, u, -d - 15, z + 550, u, -d + 40, z + 550, 9, chrome);
      } else if (fx.type === 'du') {
        lbox(fx, -w, -d, z, w, d, z + 30, wc); lbox(fx, -w, -d, z + 30, -w + 40, d, z + 60, wc); lbox(fx, w - 40, -d, z + 30, w, d, z + 60, wc); lbox(fx, -w, -d, z + 30, w, -d + 40, z + 60, wc); lbox(fx, -w, d - 40, z + 30, w, d, z + 60, wc);
        ring(fx, 0, 0, [[45, 45, z + 31], [0, 0, z + 31]], [0.6, 0.62, 0.65]);
        lbox(fx, -w, d - 8, z + 60, w, d, z + 2000, [0.75, 0.88, 0.95], wall); lbox(fx, -w, -d, z + 60, -w + 8, d, z + 2000, [0.75, 0.88, 0.95], wall);
        lcyl(fx, w - 200, -d + 30, z + 1100, w - 200, -d + 30, z + 2050, 12, chrome); lcyl(fx, w - 200, -d + 30, z + 2050, w - 200, -d + 220, z + 2050, 10, chrome);
        ring(fx, w - 200, -d + 220, [[110, 110, z + 2040], [0, 0, z + 2040]], chrome);
        lbox(fx, w - 280, -d - 5, z + 1060, w - 120, -d + 30, z + 1140, chrome);
      } else if (fx.type === 'bw') {
        const zt = z + T.ht, rim = 70, zb = z + 170;
        lbox(fx, -w, -d, z, w, -d + rim, zt, wc); lbox(fx, -w, d - rim, z, w, d, zt, wc); lbox(fx, -w, -d, z, -w + rim, d, zt, wc); lbox(fx, w - rim, -d, z, w, d, zt, wc);
        lbox(fx, -w + rim, -d + rim, z, w - rim, d - rim, zb, [0.9, 0.92, 0.94]);
        ring(fx, -w + 230, 0, [[30, 30, zb + 1], [0, 0, zb + 1]], [0.6, 0.62, 0.65]);
        lcyl(fx, 0, -d + 35, zt, 0, -d + 35, zt + 120, 14, chrome); lcyl(fx, 0, -d + 35, zt + 110, 0, -d + 150, zt + 110, 10, chrome);
      } else if (fx.type === 'sp' || fx.type === 'gs') {
        const wood = isSel ? selC : [0.78, 0.66, 0.5], top = [0.42, 0.42, 0.44];
        lbox(fx, -w, -d, z, w, d - 50, z + 100, [0.25, 0.25, 0.27]);
        lbox(fx, -w + 2, -d, z + 100, w - 2, d - 20, z + 860, fx.type === 'gs' ? [0.9, 0.9, 0.9] : wood);
        lbox(fx, -w, -d, z + 860, w, d + 20, z + 900, top);
        if (fx.type === 'sp') {
          lbox(fx, -w + 80, -d + 90, z + 720, w - 80, d - 60, z + 901, [0.72, 0.74, 0.77]);
          lcyl(fx, 0, -d + 50, z + 900, 0, -d + 50, z + 1200, 15, chrome); lcyl(fx, 0, -d + 50, z + 1190, 0, -d + 260, z + 1150, 11, chrome);
        } else lbox(fx, -w + 60, d - 22, z + 760, w - 60, d - 10, z + 790, chrome);
      } else if (fx.type === 'wm') {
        lbox(fx, -w, -d, z, w, d, z + 850, wc);
        ring(fx, 0, d + 1, [[0, 0, z + 0]], wc);
        const rr2 = (fx.rot || 0) * Math.PI / 180, c2 = Math.cos(rr2), s2 = Math.sin(rr2), front = [fx.x - s2 * (d + 2), fx.y + c2 * (d + 2)];
        cyl(V(front[0], front[1], z + 430), V(front[0] - s2 * 25, front[1] + c2 * 25, z + 430), 0.17, [0.35, 0.4, 0.48], 24);
        lbox(fx, -w + 30, d, z + 760, w - 30, d + 4, z + 830, [0.85, 0.85, 0.88]);
      }
    }
    // stairs: steps on a solid flight, intermediate landing, railing round the opening in the upper floor
    if (lay('a_stair') && typeof stairGeom === 'function') for (const s of B.stairs || []) {
      const g = stairGeom(B, s); if (g.f.elev > zCut) continue;
      const isSelS = sel && sel.t === 'st' && sel.id === s.id, wood = isSelS ? selC : [0.72, 0.55, 0.36], conc = [0.8, 0.79, 0.76];
      for (const st of g.steps) { const r = st.r; boxA(tri, [r[0], r[1], st.z - 45, r[2], r[3], st.z], wood); boxA(tri, [r[0], r[1], Math.max(g.f.elev, st.z - g.rise - 160), r[2], r[3], st.z - 45], conc); }
      if (g.landing) { const r = g.landing.r; boxA(tri, [r[0], r[1], g.landing.z - 200, r[2], r[3], g.landing.z - 45], conc); boxA(tri, [r[0], r[1], g.landing.z - 45, r[2], r[3], g.landing.z], wood); }
      if (g.up && g.up.elev <= zCut) for (const rl of g.rails) {
        const zz = g.up.elev, mt = [0.32, 0.33, 0.35];
        cyl(V(rl[0], rl[1], zz + 900), V(rl[2], rl[3], zz + 900), 0.02, mt, 10);
        const L = Math.hypot(rl[2] - rl[0], rl[3] - rl[1]), nP = Math.max(1, Math.round(L / 120));
        for (let i = 0; i <= nP; i++) { const u = i / nP, x = rl[0] + (rl[2] - rl[0]) * u, y = rl[1] + (rl[3] - rl[1]) * u; cyl(V(x, y, zz), V(x, y, zz + 900), i === 0 || i === nP ? 0.015 : 0.006, mt, 6); }
      }
    }
    // fire protection: smoke alarms on the ceilings, escape routes, ladders of the fire brigade
    if (m.FS) {
      if (lay('b_rwm')) for (const sm of m.FS.smoke) { if (sm.z > zSvc + 10) continue; cyl(V(sm.x, sm.y, sm.z - 35), V(sm.x, sm.y, sm.z), 0.055, [0.97, 0.97, 0.97], 18); disc([sm.x, sm.y], 18, sm.z - 36, sm.req ? [0.85, 0.2, 0.18] : [0.95, 0.6, 0.55], false); }
      if (lay('b_route')) for (const rt of m.FS.routes) for (let i = 1; i < rt.pts.length; i++) { const a = rt.pts[i - 1], b = rt.pts[i]; if (Math.max(a[2], b[2]) > zSvc) continue; lineSeg([a[0], a[1], a[2] + 60], [b[0], b[1], b[2] + 60], [0.12, 0.62, 0.33]); }
      if (lay('b_fw')) for (const l of m.FS.ladders) {
        if (l.top[2] > zCut + 1) continue;
        const zg = m.FS.L ? m.FS.L.ground : -250, dx = l.top[0] - l.x, dy = l.top[1] - l.y, dl = Math.hypot(dx, dy) || 1, nx = -dy / dl * 220, ny = dx / dl * 220, rc = [0.85, 0.2, 0.18];
        for (const o of [-1, 1]) cyl(V(l.x + nx * o, l.y + ny * o, zg), V(l.top[0] + nx * o, l.top[1] + ny * o, l.top[2] + 900), 0.025, rc, 8);
        const n = Math.round((l.top[2] + 900 - zg) / 280);
        for (let i = 1; i < n; i++) { const u = i / n, x = l.x + dx * u, y = l.y + dy * u, z = zg + (l.top[2] + 900 - zg) * u; cyl(V(x - nx, y - ny, z), V(x + nx, y + ny, z), 0.012, rc, 6); }
      }
    }
    // terrain of the plot, footway and road (site plan levels)
    const L0 = flSorted.length && WLm[flSorted[0].id], SL = L0 && typeof siteLayout === 'function' ? siteLayout(B, WLm) : null;
    if (L0 && !m.tga && lay('s_plot')) {
      const [ox0, oy0, ox1, oy1] = bbox(L0.outer), zt = SL ? SL.ground : -150, gc2 = [0.62, 0.72, 0.5];
      const plot = SL ? SL.plot : [ox0 - 4000, oy0 - 4000, ox1 + 4000, oy1 + 4000];
      for (const q of minus2(plot, [[ox0, oy0, ox1, oy1]])) quad(xr ? wall : tri, V(q[0], q[1], zt), V(q[2], q[1], zt), V(q[2], q[3], zt), V(q[0], q[3], zt), gc2);
      if (SL) for (const [R, c] of [[SL.walk, [0.74, 0.74, 0.72]], [SL.road, [0.46, 0.47, 0.49]]]) quad(xr ? wall : tri, V(R[0], R[1], SL.street), V(R[2], R[1], SL.street), V(R[2], R[3], SL.street), V(R[0], R[3], SL.street), c);
    }
      if (m.marks) { // result of the check: findings as balls, openings as frames in the element
        for (const q of m.marks.pts) if (q.at[2] <= zSvc + 50) sphere(V(...q.at), Math.max(0.035, q.r / 1000 * 1.25), q.k === 'im_bauteil' ? [0.95, 0.55, 0.1] : [0.9, 0.1, 0.1]);
        for (const f of m.marks.frames) { if (f.mitte[2] > zSvc + 50) continue; const flat = Math.abs(f.normale[2]) > 0.5, u = [f.laengs[0], f.laengs[1], 0], v = flat ? [-u[1], u[0], 0] : [0, 0, 1], n = f.normale, d = f.tiefe / 2 + 8, c = [0.1, 0.45, 0.95]; const pt = (a, b, e) => V(...[0, 1, 2].map(i => f.mitte[i] + u[i] * a * f.breite / 2 + v[i] * b * f.hoehe / 2 + n[i] * e * d)); for (const e of [-1, 1]) { const C4 = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => pt(a, b, e)); for (let i = 0; i < 4; i++) cyl(C4[i], C4[(i + 1) % 4], 0.006, c, 6); } }
      }
    // public sewers in the street (x-ray and services view)
    if (SL && (m.xray || m.tga) && lay('s_sewer')) for (const sw of SL.sewers) cyl(V(sw.line[0][0], sw.line[0][1], sw.inv + sw.dn / 2), V(sw.line[1][0], sw.line[1][1], sw.inv + sw.dn / 2), sw.dn / 2000, hex((m.SYSCOL || {})[sw.k === 'sw' ? 'ww' : 'rw'] || '#888888'), 18);
    // plan lines on the floor, walls from the DXF only when there is no room model
    const u = P.underlay, uc = hex(C.under);
    if (u && u.visible) {
      const wallH = P.criteria.wall_h_mm || 2600, wc = [0.86, 0.78, 0.66];
      const walls = m.walls && !B.rooms.length && u.polys.reduce((s, a) => s + a.length / 2, 0) < 30000;
      for (const a of u.polys) for (let i = 2; i < a.length; i += 2) {
        const p = V(a[i - 2], a[i - 1], 0), q = V(a[i], a[i + 1], 0);
        push(line, p, [0, 0, 1], uc); push(line, q, [0, 0, 1], uc);
        if (walls) { const p2 = V(a[i - 2], a[i - 1], wallH), q2 = V(a[i], a[i + 1], wallH); quad(wall, p, q, q2, p2, wc); }
      }
    }
    // floor grid (1 m) under the model
    const gc = hex(C['cv-grid2']), gx0 = Math.floor(x0 / 1000), gx1 = Math.ceil(x1 / 1000), gy0 = Math.floor(y0 / 1000), gy1 = Math.ceil(y1 / 1000);
    if ((gx1 - gx0) * (gy1 - gy0) < 40000) {
      for (let x = gx0; x <= gx1; x++) { push(line, V(x * 1000, gy0 * 1000, -2), [0, 0, 1], gc); push(line, V(x * 1000, gy1 * 1000, -2), [0, 0, 1], gc); }
      for (let y = gy0; y <= gy1; y++) { push(line, V(gx0 * 1000, y * 1000, -2), [0, 0, 1], gc); push(line, V(gx1 * 1000, y * 1000, -2), [0, 0, 1], gc); }
    }
    bufs.tri = upload(tri); bufs.wall = upload(wall); bufs.line = upload(line);
  }

  const bind = buf => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf.b);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 36, 12); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 36, 24);
  };
  function eye() {
    const cp = Math.cos(cam.pitch);
    return [cam.tx + cam.dist * cp * Math.cos(cam.yaw), cam.ty + cam.dist * cp * Math.sin(cam.yaw), cam.tz + cam.dist * Math.sin(cam.pitch)];
  }
  // section frame in model coordinates: normal (viewing direction), midpoint, plane offset w (n.p + w >= 0 behind the cut)
  function secFrame() {
    const dx = SEC.b[0] - SEC.a[0], dy = SEC.b[1] - SEC.a[1], L = Math.hypot(dx, dy) || 1, k = SEC.flip ? -1 : 1;
    const nx = -dy / L * k, ny = dx / L * k, ax = SEC.a[0] / 1000 - center[0], ay = SEC.a[1] / 1000 - center[1];
    return { nx, ny, ux: dx / L, uy: dy / L, L: L / 1000, mx: (SEC.a[0] + SEC.b[0]) / 2000 - center[0], my: (SEC.a[1] + SEC.b[1]) / 2000 - center[1], w: -(nx * ax + ny * ay) };
  }
  function section(q) {
    if (!q) { SEC = null; dirty = true; render(); return; }
    if (dirty) build();
    SEC = { a: q.a, b: q.b, depth: q.depth, flip: q.flip, cx: 0, cz: 0, hw: 10 };
    dirty = true; build();
    const d = secFrame();
    // the eye stands right behind the midpoint of a-b: horizontal centre 0, a -> b runs left to right
    SEC.cx = 0;
    SEC.cz = 0; SEC.hw = Math.max(d.L / 2 + 1.5, radius * 0.9 * W / Math.max(H, 1));
    if (AB) { const T = AB.a.levels, zt = T[T.length - 1].elev + T[T.length - 1].height + 600, zb = T[0].elev - 900; SEC.cz = (zt + zb) / 2000 - center[2]; SEC.hw = Math.max(d.L / 2 + 3.4, (zt - zb) / 2000 * 1.15 * W / Math.max(H, 1)); }
    render();
  }
  let raf = 0;
  function draw() {
    raf = 0;
    if (!host.visible()) return;
    const r = canvas.getBoundingClientRect();
    DPR = window.devicePixelRatio || 1; W = Math.max(1, r.width); H = Math.max(1, r.height);
    const pw = Math.round(W * DPR), ph = Math.round(H * DPR);
    if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
    if (dirty) build();
    gl.viewport(0, 0, pw, ph);
    const bg = hex(host.model().COL['cv-bg']);
    gl.clearColor(bg[0], bg[1], bg[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    let e = eye();
    if (SEC) {
      // orthographic view along the section normal; cut plane through a-b, depth behind it
      const d = secFrame(), hh = SEC.hw * H / W, far = radius * 6 + SEC.depth / 1000 + 10;
      e = [d.mx - d.nx * radius * 3, d.my - d.ny * radius * 3, SEC.cz];
      const lk = look(e, [e[0] + d.nx, e[1] + d.ny, SEC.cz], [0, 0, 1]);
      const l = SEC.cx - SEC.hw, r = SEC.cx + SEC.hw, b = -hh, t = hh, n = 0.01;
      const O = new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (far - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(far + n) / (far - n), 1]);
      VP = mul(O, lk);
      gl.uniform4f(U.uC1, d.nx, d.ny, 0, d.w); gl.uniform4f(U.uC2, -d.nx, -d.ny, 0, SEC.depth / 1000 - d.w); gl.uniform4f(U.uVD, d.nx, d.ny, 0, 1);
    } else {
      VP = mul(persp(0.75, W / H, Math.max(0.05, cam.dist / 200), cam.dist * 8 + radius * 4), look(e, [cam.tx, cam.ty, cam.tz], [0, 0, 1]));
      gl.uniform4f(U.uC1, 0, 0, 0, 1); gl.uniform4f(U.uC2, 0, 0, 0, 1); gl.uniform4f(U.uVD, 0, 0, 0, 0);
    }
    gl.uniformMatrix4fv(U.uVP, false, VP); gl.uniform3f(U.uEye, e[0], e[1], e[2]);
    gl.depthMask(true);
    if (bufs.tri) { bind(bufs.tri); gl.uniform1f(U.uA, 1); gl.uniform1f(U.uFlat, 0); gl.drawArrays(gl.TRIANGLES, 0, bufs.tri.n); }
    archDraw(host.model());
    if (bufs.line) { bind(bufs.line); gl.uniform1f(U.uA, 0.9); gl.uniform1f(U.uFlat, 1); gl.drawArrays(gl.LINES, 0, bufs.line.n); }
    if (bufs.wall) { bind(bufs.wall); gl.depthMask(!!SEC); gl.uniform1f(U.uA, SEC ? 1 : host.model().xray ? 0.16 : 0.35); gl.uniform1f(U.uFlat, 0); gl.drawArrays(gl.TRIANGLES, 0, bufs.wall.n); gl.depthMask(true); }
    if (host.overlay) host.overlay(project, W, H, DPR);
  }
  const render = () => { if (!raf) raf = requestAnimationFrame(draw); };

  // ---------- projection for picking ----------
  function project(x, y, z) {
    if (!VP) return null;
    const p = [x / 1000 - center[0], y / 1000 - center[1], z / 1000 - center[2], 1];
    const o = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) o[i] = VP[i] * p[0] + VP[4 + i] * p[1] + VP[8 + i] * p[2] + VP[12 + i] * p[3];
    if (o[3] <= 0) return null;
    return [(o[0] / o[3] * 0.5 + 0.5) * W, (1 - (o[1] / o[3] * 0.5 + 0.5)) * H];
  }
  function pick(sx, sy) {
    const { P } = host.model();
    let best = null, bd = 16;
    for (const n of Object.values(P.nodes)) {
      if (n.kind === 'junction') continue;
      const s = project(n.x, n.y, (n.z || 0) + 300); if (!s) continue;
      const d = Math.hypot(s[0] - sx, s[1] - sy); if (d < bd) { bd = d; best = { t: 'n', id: n.id }; }
    }
    if (best) return best;
    bd = 9;
    for (const sg of Object.values(P.segs)) {
      const A = P.nodes[sg.a], B = P.nodes[sg.b], a = project(A.x, A.y, A.z || 0), b = project(B.x, B.y, B.z || 0);
      if (!a || !b) continue;
      const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, u = L2 > 0 ? Math.max(0, Math.min(1, ((sx - a[0]) * dx + (sy - a[1]) * dy) / L2)) : 0;
      const d = Math.hypot(sx - a[0] - u * dx, sy - a[1] - u * dy);
      if (d < bd) { bd = d; best = { t: 's', id: sg.id }; }
    }
    return best || archPick(sx, sy);
  }

  // ---------- camera interaction ----------
  const ptrs = new Map();
  let g = null;
  const pos = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId);
    const p = pos(e); ptrs.set(e.pointerId, p);
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; g = { t: 'pinch', d0: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, dist0: cam.dist, m0: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], c0: [cam.tx, cam.ty, cam.tz] }; return; }
    g = { t: e.button === 0 && !e.shiftKey ? 'orbit' : 'pan', x: p[0], y: p[1], sx: p[0], sy: p[1], moved: false, c0: [cam.tx, cam.ty, cam.tz] };
  });
  const panBy = (dx, dy, c0) => {
    const k = cam.dist * 0.0016 * (720 / Math.max(H, 300)) * 1.5;
    const rx = -Math.sin(cam.yaw), ry = Math.cos(cam.yaw);
    const fx = -Math.cos(cam.yaw) * Math.sin(cam.pitch), fy = -Math.sin(cam.yaw) * Math.sin(cam.pitch), fz = Math.cos(cam.pitch);
    cam.tx = c0[0] - rx * dx * k + fx * dy * k; cam.ty = c0[1] - ry * dx * k + fy * dy * k; cam.tz = c0[2] + fz * dy * k;
  };
  // the part under the pointer lights up; only system cursors are used (hand cursors are missing in some Windows windows)
  let hvT = 0, hvP = null; canvas.addEventListener('pointerleave', () => { hvP = null; archHover(null); canvas.classList.remove('hit'); if (host.hover) host.hover(null); });
  canvas.addEventListener('pointermove', e => {
    const p = pos(e); if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, p);
    if (!g && e.pointerType !== 'touch') { hvP = p; if (!hvT) hvT = setTimeout(() => { hvT = 0; if (!hvP || g) return; const s = pick(hvP[0], hvP[1]), a = s && (s.t === 'ae' || s.t === 'ao' || s.t === 'ax') ? s : null; archHover(a); canvas.classList.toggle('hit', !!s); if (host.hover) host.hover(a, hvP[0], hvP[1]); }, 45); }
    canvas.classList.toggle('mv', !!(g && g.moved)); if (g && g.moved && host.hover) host.hover(null);
    if (!g) return;
    if (g.t === 'pinch') {
      if (ptrs.size < 2) return;
      const [a, b] = [...ptrs.values()], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      cam.dist = Math.max(0.5, Math.min(radius * 12, g.dist0 * g.d0 / (Math.hypot(a[0] - b[0], a[1] - b[1]) || 1)));
      panBy(m[0] - g.m0[0], m[1] - g.m0[1], g.c0); render(); return;
    }
    if (Math.hypot(p[0] - g.sx, p[1] - g.sy) > 5) g.moved = true;
    if (!g.moved) return;
    if (SEC) { const k = 2 * SEC.hw / W; SEC.cx -= (p[0] - g.x) * k; SEC.cz += (p[1] - g.y) * k; g.x = p[0]; g.y = p[1]; render(); return; }
    if (g.t === 'orbit') { cam.yaw -= (p[0] - g.x) * 0.008; cam.pitch = Math.max(0.05, Math.min(1.53, cam.pitch + (p[1] - g.y) * 0.006)); g.x = p[0]; g.y = p[1]; }
    else panBy(p[0] - g.sx, p[1] - g.sy, g.c0);
    render();
  });
  const end = e => {
    const had = ptrs.delete(e.pointerId);
    if (!g || !had) return;
    if (g.t === 'pinch') { if (!ptrs.size) g = null; return; }
    const gg = g; g = null; canvas.classList.remove('mv');
    if (!gg.moved && e.type === 'pointerup' && e.button === 0) { const p = pos(e); host.pick(pick(p[0], p[1])); }
  };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('wheel', e => { e.preventDefault(); if (SEC) { SEC.hw = Math.max(0.5, Math.min(radius * 6, SEC.hw * Math.exp(e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0012)))); render(); return; } cam.dist = Math.max(0.5, Math.min(radius * 12, cam.dist * Math.exp(e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0012)))); render(); }, { passive: false });

  function fit() {
    if (dirty) build();
    const r = canvas.getBoundingClientRect(), aspect = r.width > 0 && r.height > 0 ? r.width / r.height : 1.5;
    cam.tx = 0; cam.ty = 0; cam.tz = -center[2] * 0.4; cam.dist = radius * 2.3 / Math.min(1, aspect * 1.1); render();
  }
  const stats = () => ({ tri: bufs.tri ? bufs.tri.n : 0, wall: bufs.wall ? bufs.wall.n : 0, line: bufs.line ? bufs.line.n : 0, lost: gl.isContextLost(), center, radius });
  // look at a point of the model (mm) from a distance (m)
  const focus = (x, y, z, dist, yaw, pitch) => { if (dirty) build(); cam.tx = x / 1000 - center[0]; cam.ty = y / 1000 - center[1]; cam.tz = z / 1000 - center[2]; cam.dist = dist; if (yaw != null) cam.yaw = yaw; if (pitch != null) cam.pitch = pitch; render(); };
  // relative movement from another input (hand control): angles in rad, shift in px, zoom as a factor of the distance
  function move(m) {
    const f = Math.max(0.5, Math.min(2, m.zoom || 1));
    if (SEC) { const k = 2 * SEC.hw / W; SEC.cx -= (m.px || 0) * k; SEC.cz += (m.py || 0) * k; SEC.hw = Math.max(0.5, Math.min(radius * 6, SEC.hw * f)); render(); return; }
    cam.yaw += m.yaw || 0; cam.pitch = Math.max(0.05, Math.min(1.53, cam.pitch + (m.pitch || 0)));
    if (m.px || m.py) panBy(m.px || 0, m.py || 0, [cam.tx, cam.ty, cam.tz]);
    cam.dist = Math.max(0.5, Math.min(radius * 12, cam.dist * f)); render();
  }
  return { move, camera: () => ({ ...cam }), setCamera(c) { Object.assign(cam, c); render(); }, stats, focus, invalidate() { dirty = true; render(); }, render, fit, pick, project, section, sectionOn: () => !!SEC };
}
