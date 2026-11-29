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
    if (m.sys) for (const s of m.sys.segs) { ext(...s.a); ext(...s.b); }
    for (const r of B.rooms) { const f = roomFloor(r); ext(r.x0 - 400, r.y0 - 400, f.elev); ext(r.x1 + 400, r.y1 + 400, f.elev + f.height); }
    if (B.rooms.length) ext(x0, y0, -(B.found ? B.found.frost : 800));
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
    // building: room floors coloured by temperature and room outlines
    const glassC = [0.55, 0.75, 0.92];
    for (const r of B.rooms) {
      const f = roomFloor(r); if (f.elev > zCut) continue;
      const z = f.elev + 4, i = F ? m.simRooms.indexOf(r.id) : -1;
      const isSel = sel && sel.t === 'r' && sel.id === r.id;
      const fc = isSel ? selC : F && i >= 0 ? rgbOf(m.tempColor(F.Ta[i], 14, 26)) : (f.id === act.id ? [0.93, 0.91, 0.87] : [0.86, 0.85, 0.83]);
      quad(tri, V(r.x0, r.y0, z), V(r.x1, r.y0, z), V(r.x1, r.y1, z), V(r.x0, r.y1, z), fc);
      const lc = hex(C.sub), zl = f.elev + 6;
      [[r.x0, r.y0, r.x1, r.y0], [r.x1, r.y0, r.x1, r.y1], [r.x1, r.y1, r.x0, r.y1], [r.x0, r.y1, r.x0, r.y0]].forEach(([a2, b2, c2, d2]) => { push(line, V(a2, b2, zl), [0, 0, 1], lc); push(line, V(c2, d2, zl), [0, 0, 1], lc); });
    }
    // building solids: layered walls with openings, slabs, ground slab, strip foundation, roof; reinforcement in x-ray
    const xr = !!m.xray, solid = xr ? wall : tri, WLm = m.WL || {}, rebarC = [0.75, 0.16, 0.12];
    const boxA = (arr, bb, col) => {
      const [x0, y0, z0, x1, y1, z1] = bb; if (x1 - x0 < 0.5 || y1 - y0 < 0.5 || z1 - z0 < 0.5) return;
      const c4 = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], Bq = c4.map(([x, y]) => V(x, y, z0)), Tq = c4.map(([x, y]) => V(x, y, z1));
      quad(arr, Bq[3], Bq[2], Bq[1], Bq[0], col); quad(arr, Tq[0], Tq[1], Tq[2], Tq[3], col);
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(arr, Bq[i], Bq[j], Tq[j], Tq[i], col); }
    };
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
      const L = WLm[f.id]; if (!L || f.elev > zCut) return;
      const top = f.elev + f.height, holes = [], leaves = [];
      for (const r of B.rooms.filter(q => q.floor === f.id)) for (const o of m.openingsOf(B, m.BG, r)) {
        const bx = m.openingBox(r, o), z0 = f.elev + o.sill, z1 = f.elev + o.head, horiz = o.side === 'S' || o.side === 'N';
        holes.push([bx[0], bx[1], z0, bx[2], bx[3], z1]);
        const th = o.kind === 'window' ? 24 : 45, mx = (bx[0] + bx[2]) / 2, my = (bx[1] + bx[3]) / 2;
        const isSelO = sel && sel.t === 'o' && sel.id === o.el.id;
        leaves.push([horiz ? [bx[0], my - th / 2, z0, bx[2], my + th / 2, z1] : [mx - th / 2, bx[1], z0, mx + th / 2, bx[3], z1],
          isSelO ? selC : o.kind === 'window' ? glassC : o.kind === 'front' ? [0.33, 0.25, 0.19] : [0.78, 0.64, 0.47], o.kind === 'window']);
      }
      const selW = sel && sel.t === 'wall' && sel.floor === f.id ? sel.kind : null;
      for (const ly of L.ext) for (const rc of ly.rects) for (const p of minus([rc[0], rc[1], f.elev, rc[2], rc[3], top], holes)) boxA(solid, p, selW === 'ext' ? selC : mc(ly.mat));
      for (const [R2, mt] of [[L.intCore, L.coreMat], [L.intFin, L.finMat]]) for (const rc of R2) for (const p of minus([rc[0], rc[1], f.elev, rc[2], rc[3], top], holes)) boxA(solid, p, selW === 'int' ? selC : mc(mt));
      for (const [lb, col, glass] of leaves) boxA(glass ? wall : solid, lb, col);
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
        for (const [mt, d] of B.cons.ceiling.layers) { for (const rc of plan) boxA(solid, [rc[0], rc[1], z - d, rc[2], rc[3], z], mc(mt)); if (mt === 'concrete') { concTop = z; concBot = z - d; } z -= d; }
        if (xr) { mesh(plan, concTop - 30); mesh(plan, concBot + 30); }
      }
      if (idx === flSorted.length - 1 && m.showRoof) {
        const rl = B.cons.roof.layers, below = rl.filter(l => MATERIALS[l[0]] && MATERIALS[l[0]].l >= 0.06).reduce((s2, l) => s2 + l[1], 0);
        let z = top - below;
        for (const [mt, d] of rl) { const ins = MATERIALS[mt] && MATERIALS[mt].l < 0.06; for (const rc of (ins ? L.outer : grow(L.F, L.Ds))) boxA(solid, [rc[0], rc[1], z, rc[2], rc[3], z + d], mc(mt)); z += d; }
      }
    });
    // heating return line parallel to the supply line, generated building services, sanitary fixtures, plant
    const LY = m.layers || {}, SC = m.SYSCOL || {}, sysOn = k => LY[k] !== false;
    if (sysOn('hzg') && !F) {
      const rlC = hex(SC.rl || '#2f6fd6'), o = m.rlOff || [90, -90];
      for (const s of Object.values(P.segs)) {
        const A = P.nodes[s.a], B2 = P.nodes[s.b];
        if (Math.min(A.z || 0, B2.z || 0) > zCut || !rOf[s.id]) continue;
        cyl(V(A.x + o[0], A.y + o[1], A.z || 0), V(B2.x + o[0], B2.y + o[1], B2.z || 0), rOf[s.id], rlC, 10);
      }
    }
    const disc = (c, r, z, col, up) => { for (let i = 0; i < 20; i++) { const a0 = i / 20 * Math.PI * 2, a1 = (i + 1) / 20 * Math.PI * 2;
      const p0 = V(c[0], c[1], z), p1 = V(c[0] + Math.cos(a0) * r, c[1] + Math.sin(a0) * r, z), p2 = V(c[0] + Math.cos(a1) * r, c[1] + Math.sin(a1) * r, z);
      if (up) tri3(tri, p0, p1, p2, col); else tri3(tri, p0, p2, p1, col); } };
    const tank = (x, y, z, r, h, col) => { cyl(V(x, y, z), V(x, y, z + h), r / 1000, col, 20); disc([x, y], r, z + h, col, true); disc([x, y], r, z, col, false); };
    const SY = m.sys;
    if (SY) {
      const ends = {};
      for (const s of SY.segs) {
        if (!sysOn(m.layerOf[s.sys]) || Math.min(s.a[2], s.b[2]) > zCut) continue;
        const col = hex(SC[s.sys] || '#888888'), r = Math.max(s.d / 2000, 0.007), duct = s.sys === 'zul' || s.sys === 'abl' || s.sys === 'aul' || s.sys === 'fol';
        cyl(V(...s.a), V(...s.b), r, col, duct ? 16 : 10);
        for (const q of [s.a, s.b]) { const k = q.map(Math.round).join(',') + s.sys; if (!ends[k] || ends[k][1] < r) ends[k] = [q, r, col]; }
      }
      for (const k in ends) { const [q, r, col] = ends[k]; sphere(V(...q), r * 1.02, col); }
      for (const e of SY.equip) {
        const cat = e.kind === 'zul' || e.kind === 'abl' || e.kind === 'grille' || e.kind === 'unit' ? 'lu' : e.kind === 'pit' ? 'aw' : e.kind === 'meter' || e.kind === 'store' ? 'tw' : 'hzg';
        if (!sysOn(cat) || e.z > zCut) continue;
        const isSel = sel && sel.t === 'eq' && sel.k === e.kind, col = isSel ? selC : hex(e.col);
        if (e.shape === 'cyl') tank(e.x, e.y, e.z, e.w / 2, e.h, col);
        else boxA(tri, [e.x - e.w / 2, e.y - e.d / 2, e.z, e.x + e.w / 2, e.y + e.d / 2, e.z + e.h], col);
      }
    }
    for (const fx of (B.fixtures || [])) {
      const T = m.FIXTURES && m.FIXTURES[fx.type], room = B.rooms.find(q => q.id === fx.room); if (!T || !room) continue;
      const f = roomFloor(room); if (f.elev > zCut) continue;
      const isSel = sel && sel.t === 'fx' && sel.id === fx.id, wc = isSel ? selC : [0.97, 0.97, 0.98], z = f.elev;
      const turned = fx.rot === 90 || fx.rot === 270, hw = (turned ? T.d : T.w) / 2, hd = (turned ? T.w : T.d) / 2;
      const r = fx.rot * Math.PI / 180, bx = Math.sin(r), by = -Math.cos(r);
      const at = (back, w2, d2, z0, z1, col) => { const cx = fx.x + bx * back, cy = fx.y + by * back, a = turned ? d2 : w2, b = turned ? w2 : d2; boxA(tri, [cx - a, cy - b, z0, cx + a, cy + b, z1], col); };
      if (fx.type === 'wc') { at(T.d / 2 - 90, T.w / 2, 90, z + 150, z + 950, wc); at(-60, T.w / 2 - 20, T.d / 2 - 110, z, z + 400, wc); }
      else if (fx.type === 'du') { boxA(tri, [fx.x - hw, fx.y - hd, z, fx.x + hw, fx.y + hd, z + 60], wc); at(T.d / 2 - 30, 60, 30, z + 1000, z + 2100, [0.75, 0.77, 0.8]); }
      else if (fx.type === 'bw') boxA(tri, [fx.x - hw, fx.y - hd, z, fx.x + hw, fx.y + hd, z + 600], wc);
      else if (fx.type === 'gs' || fx.type === 'wm') boxA(tri, [fx.x - hw, fx.y - hd, z, fx.x + hw, fx.y + hd, z + T.ht], isSel ? selC : [0.88, 0.89, 0.9]);
      else { at(0, T.w / 2, T.d / 2, z + T.ht - 180, z + T.ht, wc); at(T.d / 2 - 60, 90, 50, z + 400, z + T.ht - 180, [0.8, 0.8, 0.82]); }
    }
    // terrain around the building (level -0.15 m)
    const L0 = flSorted.length && WLm[flSorted[0].id];
    if (L0) {
      const [ox0, oy0, ox1, oy1] = bbox(L0.outer), e = 4000, zt = -150, gc2 = [0.62, 0.72, 0.5];
      const frame = [[ox0 - e, oy0 - e, ox1 + e, oy0], [ox0 - e, oy1, ox1 + e, oy1 + e], [ox0 - e, oy0, ox0, oy1], [ox1, oy0, ox1 + e, oy1]];
      for (const [a2, b2, c2, d2] of frame) quad(xr ? wall : tri, V(a2, b2, zt), V(c2, b2, zt), V(c2, d2, zt), V(a2, d2, zt), gc2);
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
    if (bufs.wall) { bind(bufs.wall); gl.depthMask(false); gl.uniform1f(U.uA, host.model().xray ? 0.16 : 0.35); gl.uniform1f(U.uFlat, 0); gl.drawArrays(gl.TRIANGLES, 0, bufs.wall.n); gl.depthMask(true); }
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
