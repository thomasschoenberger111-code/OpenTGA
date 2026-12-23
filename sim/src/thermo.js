// Heat inside building parts: one-dimensional conduction with material values after EN 1992-1-2, EN 1993-1-2, EN 1995-1-2,
// strength reduction of concrete, reinforcement, steel and timber.
import { SIGMA, iso834, clamp } from './base.js';

/** λ in W/mK, ρc in J/m³K at temperature T (°C) */
export const MAT = {
  concrete: T => [Math.max(.6, 1.36 - .136 * T / 100 + .0057 * (T / 100) ** 2), (T < 100 ? 2300 : T < 200 ? 2300 * (1 - .02 * (T - 20) / 180) : 2230) * (T < 100 ? 900 : T < 115 ? 1470 : T < 200 ? 1470 - 470 * (T - 115) / 85 : T < 400 ? 1000 + (T - 200) / 2 : 1100)],
  sandlime: T => [Math.max(.45, 1 - .0006 * T), 1800 * (T > 90 && T < 160 ? 1900 : 950)], brick: T => [Math.max(.4, .55 + .0002 * T), 1300 * (T > 90 && T < 160 ? 1400 : 950)], aac: T => [.13 + .00012 * T, 550 * (T > 90 && T < 160 ? 2600 : 1000)],
  gypsum: T => [T < 140 ? .25 : T < 400 ? .12 : T < 650 ? .15 : 2.5, 800 * (T > 90 && T < 170 ? 8500 : 960)], gypsumF: T => [T < 140 ? .25 : T < 400 ? .12 : T < 800 ? .15 : T < 900 ? .3 : 2.5, 850 * (T > 90 && T < 170 ? 8500 : 960)],
  wool: T => [.034 * Math.exp(.0022 * T), 45 * 900], air: T => [.12 + T * .0006, 1300], glass: () => [1, 2500 * 840], timber: T => [T < 200 ? .13 : T < 350 ? .11 : T < 800 ? .08 : .3, 450 * (T > 95 && T < 125 ? 9000 : T < 200 ? 1700 : 1100)], pur: T => [T < 250 ? .025 : .3, 40 * 1400], steel: () => [40, 7850 * 600],
};
/** wall as a stack of layers; both sides may be heated */
export function slab1d(lay, nMax = 24) {
  const tot = lay.reduce((t, l) => t + l[1], 0), nodes = []; for (const [m, mm] of lay) { const k = Math.max(1, Math.min(nMax, Math.round(mm / tot * nMax))); for (let i = 0; i < k; i++) nodes.push([MAT[m] || MAT.concrete, mm / k / 1000, m]); }
  const n = nodes.length, T = new Float64Array(n).fill(20), a = new Float64Array(n), b = new Float64Array(n), c = new Float64Array(n), d = new Float64Array(n);
  const flux = (Tg, Ts, h, e) => { const g = Tg + 273.15, s = Ts + 273.15, hr = e * SIGMA * (g * g + s * s) * (g + s); return h + hr; };
  return { T, x: nodes.map((q, i) => nodes.slice(0, i).reduce((t, r) => t + r[1], 0) + q[1] / 2).map(v => v * 1000), mat: nodes.map(q => q[2]),
    /** implicit step of dt seconds with gas temperatures on both sides (°C) */
    step(dt, Tl, Tr, hl = 25, hr = 4) {
      const k = [], rc = []; for (let i = 0; i < n; i++) { const [l, r] = nodes[i][0](T[i]); k.push(l); rc.push(r * nodes[i][1]); }
      const Hl = flux(Tl, T[0], hl, Tl > 60 ? .7 : .7), Hr = flux(Tr, T[n - 1], hr, .7);
      for (let i = 0; i < n; i++) { const w = i ? 1 / (nodes[i - 1][1] / 2 / k[i - 1] + nodes[i][1] / 2 / k[i]) : 1 / (1 / Hl + nodes[0][1] / 2 / k[0]), e = i < n - 1 ? 1 / (nodes[i][1] / 2 / k[i] + nodes[i + 1][1] / 2 / k[i + 1]) : 1 / (1 / Hr + nodes[i][1] / 2 / k[i]); const f = dt / rc[i]; a[i] = i ? -w * f : 0; c[i] = i < n - 1 ? -e * f : 0; b[i] = 1 + (w + e) * f; d[i] = T[i] + (i ? 0 : w * f * Tl) + (i < n - 1 ? 0 : e * f * Tr); }
      for (let i = 1; i < n; i++) { const m = a[i] / b[i - 1]; b[i] -= m * c[i - 1]; d[i] -= m * d[i - 1]; } T[n - 1] = d[n - 1] / b[n - 1]; for (let i = n - 2; i >= 0; i--) T[i] = (d[i] - c[i] * T[i + 1]) / b[i]; return T;
    },
    at(mm) { const x = this.x; if (mm <= x[0]) return T[0]; for (let i = 1; i < n; i++) if (mm <= x[i]) return T[i - 1] + (T[i] - T[i - 1]) * (mm - x[i - 1]) / (x[i] - x[i - 1]); return T[n - 1]; } };
}
/** minutes until the cold side of a wall is 140 K warmer under the standard fire (criterion I) */
export function insulationTime(lay, max = 360) { const s = slab1d(lay, 40); for (let t = 0; t < max * 60; t += 10) { s.step(10, iso834(t / 60), 20); if (s.T[s.T.length - 1] > 160) return t / 60; } return max; }

const tab = (X, Yv) => T => { if (T <= X[0]) return Yv[0]; for (let i = 1; i < X.length; i++) if (T <= X[i]) return Yv[i - 1] + (Yv[i] - Yv[i - 1]) * (T - X[i - 1]) / (X[i] - X[i - 1]); return Yv[Yv.length - 1]; };
/** strength left at temperature (EN 1993-1-2 table 3.1, EN 1992-1-2 tables 3.1 and 3.2) */
export const kySteel = tab([20, 400, 500, 600, 700, 800, 900, 1000, 1100, 1200], [1, 1, .78, .47, .23, .11, .06, .04, .02, 0]);
export const kERebar = tab([20, 400, 500, 600, 700, 800, 900, 1000], [1, 1, .78, .47, .23, .11, .06, 0]);
export const kESteel = tab([20, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1200], [1, 1, .9, .8, .7, .6, .31, .13, .09, .0675, 0]);
export const kConcrete = tab([20, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1200], [1, 1, .95, .85, .75, .6, .45, .3, .15, .08, 0]);
/** depth of the 500 °C line in concrete after t minutes of standard fire (mm), after EN 1992-1-2 annex A */
export const a500 = tab([0, 15, 30, 60, 90, 120, 180, 240, 360], [0, 4, 11, 22, 30, 37, 48, 58, 74]);
/** temperature in concrete at depth x mm after t minutes of standard fire (Wickström) */
export function tConcrete(x, t) { const h = Math.max(t, .1) / 60; const nw = clamp(1 - .0616 * h ** -.88, 0, 1), X = x / 1000, u = Math.max(0, .18 * Math.log(h / (X * X) + 1e-9) - .81); return 20 + (iso834(t) - 20) * clamp(nw * u, 0, 1); }
/** steel section in hot gas: step of dt seconds. hp = heated perimeter/area 1/m, prot = board thickness mm */
export function heatSteel(Ts, Tg, dt, hp, prot = 0) {
  const ca = Ts < 600 ? 425 + .773 * Ts - 1.69e-3 * Ts * Ts + 2.22e-6 * Ts ** 3 : Ts < 735 ? Math.min(5000, 666 + 13002 / (738 - Ts)) : Ts < 900 ? Math.min(5000, 545 + 17820 / Math.max(4, Ts - 731)) : 650;
  if (!prot) { const a = Tg + 273.15, b = Ts + 273.15, q = 25 * (Tg - Ts) + .7 * SIGMA * (a ** 4 - b ** 4); return clamp(Ts + .9 * hp * q * dt / (ca * 7850), -50, 1300); }
  const d = prot / 1000, lam = Tg > 700 ? .2 : .16, phi = 1700 * 800 * d * hp / (ca * 7850); return Ts + Math.max(0, lam / d * hp / (ca * 7850) * (Tg - Ts) / (1 + phi / 3) * dt) - (Tg < Ts ? lam / d * hp / (ca * 7850) * (Ts - Tg) / (1 + phi / 3) * dt : 0);
}
