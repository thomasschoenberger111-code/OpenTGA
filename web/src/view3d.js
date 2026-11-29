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
  const VS = 'attribute vec3 aP;attribute vec3 aN;attribute vec3 aC;uniform mat4 uVP;varying vec3 vN;varying vec3 vC;void main(){vN=aN;vC=aC;gl_Position=uVP*vec4(aP,1.0);}';
  const FS = 'precision mediump float;uniform vec3 uL;uniform float uA;uniform float uFlat;uniform vec3 uEye;varying vec3 vN;varying vec3 vC;' +
    'void main(){vec3 n=normalize(vN);float d=abs(dot(n,uL));float h=0.5+0.5*n.z;vec3 c=vC*(0.42+0.18*h+0.5*d);gl_FragColor=vec4(mix(c,vC,uFlat),uA);}';
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
  gl.bindAttribLocation(pr, 0, 'aP'); gl.bindAttribLocation(pr, 1, 'aN'); gl.bindAttribLocation(pr, 2, 'aC');
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
  gl.useProgram(pr);
  const U = {}; ['uVP', 'uL', 'uA', 'uFlat', 'uEye'].forEach(n => { U[n] = gl.getUniformLocation(pr, n); });
  const L = [0.35, -0.45, 0.82], ll = Math.hypot(...L); gl.uniform3f(U.uL, L[0] / ll, L[1] / ll, L[2] / ll);
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  for (let i = 0; i < 3; i++) gl.enableVertexAttribArray(i);

  // ---------- geometry buffers (meters, model-centred, z up) ----------
  const bufs = { tri: null, wall: null, line: null };
  let center = [0, 0, 0], radius = 10, dirty = true;
  const cam = { tx: 0, ty: 0, tz: 0, dist: 20, yaw: -0.9, pitch: 0.62 };
  let VP = null, W = 1, H = 1, DPR = 1;
  const hex = h => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); if (!m) return [0.6, 0.6, 0.6]; const n = parseInt(m[1], 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  const upload = (arr) => { if (!arr.length) return null; const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW); return { b, n: arr.length / 9 }; };

  function build() {
    dirty = false;
    for (const k in bufs) if (bufs[k]) { gl.deleteBuffer(bufs[k].b); bufs[k] = null; }
    const m = host.model(), P = m.P, R = m.RES, C = m.COL, sel = m.sel, warnSegs = m.warnSegs || new Set();
    const B = P.building, rgbOf = str => str.match(/[\d.]+/g).slice(0, 3).map(v => v / 255), F = m.F;
    const flSorted = [...B.floors].sort((a, b) => a.elev - b.elev), act = flSorted.find(f => f.id === m.floorId) || flSorted[0];
    const zCut = act === flSorted[flSorted.length - 1] ? Infinity : act.elev + act.height - 1; // cut-away above the active floor
    const roomFloor = r => B.floors.find(f => f.id === r.floor) || flSorted[0];
    const tri = [], wall = [], line = [];
    // centre
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    const ext = (x, y, z) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; };
    for (const n of Object.values(P.nodes)) { ext(n.x, n.y, n.z || 0); ext(n.x, n.y, (n.z || 0) + 700); }
    for (const r of B.rooms) { const f = roomFloor(r); ext(r.x0, r.y0, f.elev); ext(r.x1, r.y1, f.elev + f.height); }
    if (P.underlay && P.underlay.visible && P.underlay.bbox) { const b = P.underlay.bbox; ext(b[0], b[1], 0); ext(b[2], b[3], P.criteria.wall_h_mm || 2600); }
    if (!Number.isFinite(x0)) { x0 = 0; y0 = 0; z0 = 0; x1 = 10000; y1 = 8000; z1 = 2600; }
    center = [(x0 + x1) / 2000, (y0 + y1) / 2000, (z0 + z1) / 2000];
    radius = Math.max(2, Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2000);
    const V = (x, y, z) => [x / 1000 - center[0], y / 1000 - center[1], z / 1000 - center[2]];
    const push = (arr, p, n, c) => { arr.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2]); };
    const tri3 = (arr, a, b, c, col) => {
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1; n = n.map(q => q / l);
      push(arr, a, n, col); push(arr, b, n, col); push(arr, c, n, col);
    };
    const quad = (arr, a, b, c, d, col) => { tri3(arr, a, b, c, col); tri3(arr, a, c, d, col); };
    const cyl = (pa, pb, r, col, seg = 14) => {
      const d = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]], len = Math.hypot(...d);
      if (len < 1e-6) return;
      const ax = d.map(q => q / len), ref = Math.abs(ax[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
      let u = [ax[1] * ref[2] - ax[2] * ref[1], ax[2] * ref[0] - ax[0] * ref[2], ax[0] * ref[1] - ax[1] * ref[0]]; const ul = Math.hypot(...u); u = u.map(q => q / ul);
      const w = [ax[1] * u[2] - ax[2] * u[1], ax[2] * u[0] - ax[0] * u[2], ax[0] * u[1] - ax[1] * u[0]];
      for (let i = 0; i < seg; i++) {
        const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
        const n0 = [u[0] * Math.cos(a0) + w[0] * Math.sin(a0), u[1] * Math.cos(a0) + w[1] * Math.sin(a0), u[2] * Math.cos(a0) + w[2] * Math.sin(a0)];
        const n1 = [u[0] * Math.cos(a1) + w[0] * Math.sin(a1), u[1] * Math.cos(a1) + w[1] * Math.sin(a1), u[2] * Math.cos(a1) + w[2] * Math.sin(a1)];
        const p0 = n0.map((q, k) => pa[k] + q * r), p1 = n1.map((q, k) => pa[k] + q * r), p2 = n1.map((q, k) => pb[k] + q * r), p3 = n0.map((q, k) => pb[k] + q * r);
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
    const box = (cx, cy, z, ux, uy, len, dep, h, col) => { // oriented box: length along (vx,vy) = perpendicular of u, depth along u
      const vx = -uy, vy = ux, hl = len / 2;
      const c = [[0, -hl], [dep, -hl], [dep, hl], [0, hl]].map(([a, b]) => [cx + ux * a + vx * b, cy + uy * a + vy * b]);
      const B = c.map(([x, y]) => V(x, y, z)), T = c.map(([x, y]) => V(x, y, z + h));
      quad(tri, B[3], B[2], B[1], B[0], col); quad(tri, T[0], T[1], T[2], T[3], col);
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(tri, B[i], B[j], T[j], T[i], col); }
    };
    const pipeC = hex(C.pipe), selC = hex(C.sel), subC = hex(C.sub), warnC = hex(C.warn);
    const adj = {};
    for (const id in P.nodes) adj[id] = [];
    for (const s of Object.values(P.segs)) { adj[s.a].push(s); adj[s.b].push(s); }
    const rOf = {};
    for (const s of Object.values(P.segs)) {
      if (Math.min(P.nodes[s.a].z || 0, P.nodes[s.b].z || 0) > zCut) continue;
      const r = R && R.ok ? R.segs[s.id] : null;
      // outer radius incl. insulation, true to scale (the same value the clearance check uses)
      const rad = Math.max(pipeOuterRadius(P, R, s.id) / 1000, 0.006);
      rOf[s.id] = rad;
      const A = P.nodes[s.a], B = P.nodes[s.b];
      const isSel = sel && sel.t === 's' && sel.id === s.id;
      const simC = F && F.Ts != null ? (m.act.has(s.id) ? rgbOf(m.tempColor(F.Ts, 20, 60)) : [0.47, 0.59, 0.7]) : null;
      const col = isSel ? selC : warnSegs.has(s.id) ? warnC : (R && R.ok && !r) ? subC : (simC || (m.colorOf && m.colorOf(r)) || pipeC);
      cyl(V(A.x, A.y, A.z || 0), V(B.x, B.y, B.z || 0), rad, col);
    }
    for (const n of Object.values(P.nodes)) {
      if ((n.z || 0) > zCut) continue;
      const segs = adj[n.id];
      if (n.kind === 'junction' && segs.length >= 2) {
        const r = Math.max(...segs.map(s => rOf[s.id])) * 1.04;
        const col = sel && sel.t === 'n' && sel.id === n.id ? selC : pipeC;
        sphere(V(n.x, n.y, n.z || 0), r, col);
      }
      let ux = 0, uy = 1;
      const hs = segs.find(s => { const o = P.nodes[s.a === n.id ? s.b : s.a]; return Math.hypot(o.x - n.x, o.y - n.y) > 1; });
      if (hs) { const o = P.nodes[hs.a === n.id ? hs.b : hs.a], d = Math.hypot(n.x - o.x, n.y - o.y); ux = (n.x - o.x) / d; uy = (n.y - o.y) / d; }
      const isSel = sel && sel.t === 'n' && sel.id === n.id;
      if (n.kind === 'terminal') {
        const len = Math.max(400, Math.min(1800, (n.demand_w || 1000) / 1600 * 1000));
        const fr = F && F.rad.find(q => q.id === n.id);
        const rc = fr && F.Ts != null && fr.Q > 5 ? rgbOf(m.tempColor((F.Ts + fr.Tr) / 2, 20, 60)) : (m.index === n.id && !F ? hex(C.accent) : [0.93, 0.93, 0.9]);
        box(n.x, n.y, (n.z || 0), ux, uy, len, 100, 600, isSel ? selC : rc);
      } else if (n.kind === 'source') {
        box(n.x - ux * 300, n.y - uy * 300, Math.max(0, (n.z || 0) - 150), ux, uy, 600, 600, 900, isSel ? selC : [0.85, 0.3, 0.3]);
      }
    }
    // building: floor slabs coloured by temperature, exterior walls, windows, room outlines
    const wallC = [0.86, 0.78, 0.66], glassC = [0.55, 0.75, 0.92];
    for (const r of B.rooms) {
      const f = roomFloor(r); if (f.elev > zCut) continue;
      const z = f.elev + 4, i = F ? m.simRooms.indexOf(r.id) : -1;
      const isSel = sel && sel.t === 'r' && sel.id === r.id;
      const fc = isSel ? selC : F && i >= 0 ? rgbOf(m.tempColor(F.Ta[i], 14, 26)) : (f.id === act.id ? [0.92, 0.91, 0.88] : [0.85, 0.85, 0.83]);
      quad(tri, V(r.x0, r.y0, z), V(r.x1, r.y0, z), V(r.x1, r.y1, z), V(r.x0, r.y1, z), fc);
      const lc = hex(C.sub), zl = f.elev + 6;
      [[r.x0, r.y0, r.x1, r.y0], [r.x1, r.y0, r.x1, r.y1], [r.x1, r.y1, r.x0, r.y1], [r.x0, r.y1, r.x0, r.y0]].forEach(([a, b, c2, d]) => { push(line, V(a, b, zl), [0, 0, 1], lc); push(line, V(c2, d, zl), [0, 0, 1], lc); });
      if (m.walls) {
        for (const [, ax, ay, bx, by] of m.wallSegs(r)) quad(wall, V(ax, ay, f.elev), V(bx, by, f.elev), V(bx, by, f.elev + f.height), V(ax, ay, f.elev + f.height), wallC);
        for (const ws of m.windowSpots(r)) {
          const tall = ws.w.h > 1900, z0 = f.elev + (tall ? 0 : 900), z1 = Math.min(f.elev + f.height - 150, z0 + ws.w.h);
          const off = 25, ox = ws.sd === 'W' ? -off : ws.sd === 'E' ? off : 0, oy = ws.sd === 'S' ? -off : ws.sd === 'N' ? off : 0;
          for (const k of [1, -1]) quad(wall, V(ws.x0 + ox * k, ws.y0 + oy * k, z0), V(ws.x1 + ox * k, ws.y1 + oy * k, z0), V(ws.x1 + ox * k, ws.y1 + oy * k, z1), V(ws.x0 + ox * k, ws.y0 + oy * k, z1), glassC);
        }
      }
    }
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
    const e = eye();
    VP = mul(persp(0.75, W / H, Math.max(0.05, cam.dist / 200), cam.dist * 8 + radius * 4), look(e, [cam.tx, cam.ty, cam.tz], [0, 0, 1]));
    gl.uniformMatrix4fv(U.uVP, false, VP); gl.uniform3f(U.uEye, e[0], e[1], e[2]);
    gl.depthMask(true);
    if (bufs.tri) { bind(bufs.tri); gl.uniform1f(U.uA, 1); gl.uniform1f(U.uFlat, 0); gl.drawArrays(gl.TRIANGLES, 0, bufs.tri.n); }
    if (bufs.line) { bind(bufs.line); gl.uniform1f(U.uA, 0.9); gl.uniform1f(U.uFlat, 1); gl.drawArrays(gl.LINES, 0, bufs.line.n); }
    if (bufs.wall) { bind(bufs.wall); gl.depthMask(false); gl.uniform1f(U.uA, 0.28); gl.uniform1f(U.uFlat, 0); gl.drawArrays(gl.TRIANGLES, 0, bufs.wall.n); gl.depthMask(true); }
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
    return best;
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
  canvas.addEventListener('pointermove', e => {
    const p = pos(e); if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, p);
    if (!g) return;
    if (g.t === 'pinch') {
      if (ptrs.size < 2) return;
      const [a, b] = [...ptrs.values()], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      cam.dist = Math.max(0.5, Math.min(radius * 12, g.dist0 * g.d0 / (Math.hypot(a[0] - b[0], a[1] - b[1]) || 1)));
      panBy(m[0] - g.m0[0], m[1] - g.m0[1], g.c0); render(); return;
    }
    if (Math.hypot(p[0] - g.sx, p[1] - g.sy) > 5) g.moved = true;
    if (!g.moved) return;
    if (g.t === 'orbit') { cam.yaw -= (p[0] - g.x) * 0.008; cam.pitch = Math.max(0.05, Math.min(1.53, cam.pitch + (p[1] - g.y) * 0.006)); g.x = p[0]; g.y = p[1]; }
    else panBy(p[0] - g.sx, p[1] - g.sy, g.c0);
    render();
  });
  const end = e => {
    const had = ptrs.delete(e.pointerId);
    if (!g || !had) return;
    if (g.t === 'pinch') { if (!ptrs.size) g = null; return; }
    const gg = g; g = null;
    if (!gg.moved && e.type === 'pointerup' && e.button === 0) { const p = pos(e); host.pick(pick(p[0], p[1])); }
  };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('wheel', e => { e.preventDefault(); cam.dist = Math.max(0.5, Math.min(radius * 12, cam.dist * Math.exp(e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0012)))); render(); }, { passive: false });

  function fit() {
    if (dirty) build();
    const r = canvas.getBoundingClientRect(), aspect = r.width > 0 && r.height > 0 ? r.width / r.height : 1.5;
    cam.tx = 0; cam.ty = 0; cam.tz = -center[2] * 0.4; cam.dist = radius * 2.3 / Math.min(1, aspect * 1.1); render();
  }
  return { invalidate() { dirty = true; render(); }, render, fit, pick, project };
}
