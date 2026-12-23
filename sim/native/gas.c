// The gas step of src/fire.js (move, edge, gasStep) in C for WebAssembly. Same formulas, same order, same rounding: the test
// "C kernel and JavaScript give the same fire" compares both bit by bit. Build with native/build.sh, result: src/gaswasm.js.
typedef unsigned char u8; typedef signed char i8; typedef float f32; typedef double f64; typedef int i32;
#define EX(n) __attribute__((export_name(n)))
static f32 *M, *E, *S, *C, *D, *GP, *Y, *Sl, *qx, *qy, *HL, *roofW, *outE, *outS, *Q, *mp, *pw, *pL, *ph, *pk; static u8 *isR, *vd, *up, *act, *rowA; static i8 *prda; static i32 *ex, *ey, *box, *burn; static f64 *Hs;
static i32 N, A, nx, ny, ns; static f64 dx, dt, area, kY, kS, AIR, OUT, KM, DX, CP, G, O2, CF, SOOT, CO0, DI, AR, VE, VR, CT, DC;

EX("init") void init(const i32 *p, const f64 *v) {
  f32 **f[] = { &M, &E, &S, &C, &D, &GP, &Y, &Sl, &qx, &qy, &HL, &roofW, &outE, &outS, &Q, &mp, &pw, &pL, &ph, &pk }; for (int i = 0; i < 20; i++) *f[i] = (f32 *)p[i];
  isR = (u8 *)p[20]; vd = (u8 *)p[21]; up = (u8 *)p[22]; act = (u8 *)p[23]; rowA = (u8 *)p[24]; prda = (i8 *)p[25]; ex = (i32 *)p[26]; ey = (i32 *)p[27]; box = (i32 *)p[28]; burn = (i32 *)p[29]; Hs = (f64 *)p[30];
  N = p[31]; A = p[32]; nx = p[33]; ny = p[34]; ns = p[35];
  dx = v[0]; dt = v[1]; area = v[2]; kY = v[3]; kS = v[4]; AIR = v[5]; OUT = v[6]; KM = v[7]; DX = v[8]; CP = v[9]; G = v[10]; O2 = v[11]; CF = v[12]; SOOT = v[13]; CO0 = v[14]; DI = v[15]; AR = v[16]; VE = v[17]; VR = v[18]; CT = v[19]; DC = v[20];
}
static inline void move(i32 u, i32 v, f64 qw, f64 H) {
  const f64 Du = D[u]; if (Du < .004) return; f64 f = qw * DX / Du; if (f > .2) f = .2; if (f < 1e-6) return;
  const f64 m = f * M[u], e = f * E[u], s = f * S[u], c = f * C[u]; M[u] = M[u] - m; E[u] = E[u] - e; S[u] = S[u] - s; C[u] = C[u] - c;
  const f64 hl = H - Du, k0 = m * AR / (hl > H * AIR ? hl : H * AIR), k = k0 > .45 ? .45 : k0;
  if (isR[v]) { M[v] = M[v] + m; E[v] = E[v] + e; S[v] = S[v] + s; C[v] = C[v] + c; Y[u] = Y[u] + k * ((f64)Y[v] - Y[u]); Sl[u] = Sl[u] + k * ((f64)Sl[v] - Sl[u]); }
  else { const f64 o = k * OUT; outE[v] = outE[v] + e; outS[v] = outS[v] + s; Y[u] = Y[u] + (o < .6 ? o : .6) * (O2 - Y[u]); Sl[u] = Sl[u] - k * Sl[u]; }
}
static inline f64 edge(i32 a, i32 b, i32 p, f64 q, f64 H) {
  f64 w = 1, L = 0, ho = 99, K = 0; if (p) { w = pw[p]; if (w <= 0) return 0; L = pL[p]; ho = ph[p]; K = pk[p]; }
  const f64 ha = D[a] - L, hb = D[b] - L, hm = ha > hb ? ha : hb; if (hm < .015) return 0;
  const f64 hf = hm < ho ? hm : ho, Pa = ha > 0 ? .5 * GP[a] * ha * ha : 0, Pb = hb > 0 ? .5 * GP[b] * hb * hb : 0;
  const f64 h2 = hf * hf, gm = Pa > Pb ? GP[a] : GP[b]; q = (q + DX * (Pa - Pb)) * h2 / (h2 + dt * __builtin_fabs(q) * (CF + K * hf * DI));
  if (q * q > gm * h2 * hf) q = q > 0 ? hf * __builtin_sqrt(gm * hf) : -hf * __builtin_sqrt(gm * hf);
  if (p && prda[p] && (prda[p] > 0 ? q > 0 : q < 0)) w *= .02;
  if (q > 1e-5) move(a, b, q * w, H); else if (q < -1e-5) move(b, a, -q * w, H);
  if (w > .3) {
    const f64 ya = Y[a], yb = Y[b], dy = ya - yb; if (dy > .003 || dy < -.003) { const f64 k = kY * w; if (isR[a]) Y[a] = ya - k * dy; if (isR[b]) Y[b] = yb + k * dy; }
    const f64 ds = (f64)Sl[a] - Sl[b]; if (ds > 1e-8 || ds < -1e-8) { const f64 k = kS * w; Sl[a] = Sl[a] - k * ds; Sl[b] = Sl[b] + k * ds; }
  }
  if (!p) { const f64 h = D[a] < D[b] ? D[a] : D[b]; if (h > .03) { f64 k = KM * __builtin_sqrt(gm * h) * h; if (k > .16) k = .16;
    f64 d = k * ((f64)M[a] - M[b]); M[a] = M[a] - d; M[b] = M[b] + d; d = k * ((f64)E[a] - E[b]); E[a] = E[a] - d; E[b] = E[b] + d;
    d = k * ((f64)S[a] - S[b]); S[a] = S[a] - d; S[b] = S[b] + d; d = k * ((f64)C[a] - C[b]); C[a] = C[a] - d; C[b] = C[b] + d; } }
  return q;
}
static void one(i32 nb) {
  for (i32 n = 0; n < nb; n++) { const i32 i = burn[n]; if (Q[i] <= 0) continue; const f64 k = dt / area; M[i] = M[i] + mp[i] * k; E[i] = E[i] + .78 * Q[i] * k; S[i] = S[i] + SOOT * Q[i] * k * (Y[i] < .16 ? 2. : 1.); C[i] = C[i] + CO0 * Q[i] * k * (Y[i] < .18 ? 1 + (.18 - Y[i]) * 220 : 1.); act[i / A] = 1; rowA[i / A * ny + i % A / nx] = 1; }
  for (i32 s = 0; s < ns; s++) {
    if (!act[s]) continue; const i32 *b = box + s * 4, x0 = b[0], x1 = b[1], y0 = b[2], y1 = b[3], o = s * A; const f64 H = Hs[s]; i32 any = 0;
    for (i32 y = y0; y < y1; y++) { i32 r = 0; for (i32 i = o + y * nx + x0, e = o + y * nx + x1; i < e; i++) { const f64 m = M[i]; if (m > 1e-5) { r = 1; const f64 v = E[i]; D[i] = (m + v * VE) * VR; GP[i] = G * v / (m * CT + v); } else if (D[i] != 0) { D[i] = 0; GP[i] = 0; M[i] = 0; E[i] = 0; } } rowA[s * ny + y] = r; any |= r; }
    if (!any) { act[s] = 0; for (i32 i = o + y0 * nx; i < o + y1 * nx; i++) qx[i] = qy[i] = 0; continue; }
    for (i32 y = y0; y < y1; y++) {
      const i32 ra = rowA[s * ny + y], rb = y ? rowA[s * ny + y - 1] : 0; if (!ra && !rb) continue;
      for (i32 i = o + y * nx + x0, e = o + y * nx + x1; i < e; i++) {
        if (ra && (D[i] > 0 || D[i - 1] > 0)) qx[i] = isR[i] || isR[i - 1] ? edge(i - 1, i, ex[i], qx[i], H) : 0;
        if (D[i] > 0 || D[i - nx] > 0) qy[i] = isR[i] || isR[i - nx] ? edge(i - nx, i, ey[i], qy[i], H) : 0;
      }
    }
    for (i32 y = y0; y < y1; y++) {
      if (!rowA[s * ny + y]) continue;
      for (i32 i = o + y * nx + x0, e = o + y * nx + x1; i < e; i++) {
        const f64 m = M[i]; if (m <= 1e-5 || !isR[i]) continue;
        if (up[i] && s < ns - 1) { const f64 th = E[i] / (m * CP); const i32 j = i + A; const f64 cap = Hs[s + 1] - D[j]; if (cap > 0) {
          const f64 t = th / 25, tc = t < .03 ? .03 : t > 1.4 ? 1.4 : t, c2 = cap * 2; f64 f = dt * 1.4 * tc * (c2 < 1 ? c2 : 1); if (f > .4) f = .4;
          const f64 a = f * m; M[i] = M[i] - a; M[j] = M[j] + a * (up[i] == 1 && vd[j] ? 1.22 : 1.06); const f64 b1 = f * E[i]; E[i] = E[i] - b1; E[j] = E[j] + b1; const f64 c1 = f * S[i]; S[i] = S[i] - c1; S[j] = S[j] + c1; const f64 d1 = f * C[i]; C[i] = C[i] - d1; C[j] = C[j] + d1; act[s + 1] = 1; } }
        if (roofW[i] > 0 && D[i] > .004) { const f64 g = .6 * roofW[i] * __builtin_sqrt(2. * GP[i] * D[i]) * dt / D[i], f = g < .4 ? g : .4; outE[i] = outE[i] + f * E[i]; outS[i] = outS[i] + f * S[i]; M[i] = M[i] * (1 - f); E[i] = E[i] * (1 - f); S[i] = S[i] * (1 - f); C[i] = C[i] * (1 - f); Y[i] = Y[i] + f * (O2 - Y[i]); }
        const f64 l = HL[i] * DC / M[i]; E[i] = E[i] * (l < .4 ? 1 - l : .6);
        const f64 lim = 1.25 * H; if (D[i] > lim) { const f64 f = lim / D[i]; M[i] = M[i] * f; E[i] = E[i] * f; S[i] = S[i] * f; C[i] = C[i] * f; }
      }
    }
  }
}
EX("gas") void gas(i32 n, i32 nb) { for (i32 k = 0; k < n; k++) one(nb); }
