// Furniture: what stands in the rooms. Each kind is a small set of boxes [x, y, z, width, depth, height, colour] around its own middle (metres).
import { USE } from './base.js';
const wood = '#b48a5a', dark = '#4a4f55', white = '#e9e8e3', grey = '#9aa0a4', blue = '#4d7ea8', red = '#a8483c', green = '#5d8a57', steel = '#c3c8cb';
export const FURN = {
  desk: [[0, 0, .7, 1.6, .8, .04, wood], [-.55, 0, 0, .4, .7, .7, white], [.1, .2, .74, .55, .05, .38, dark], [.1, -.65, 0, .5, .5, .48, dark], [.1, -.88, .45, .48, .08, .5, dark]],
  cabinet: [[0, 0, 0, 1.6, .45, 1.9, white]],
  sofa: [[0, 0, 0, 2, .9, .42, blue], [0, .38, .42, 2, .16, .4, blue]],
  table: [[0, 0, .7, .9, .9, .05, wood], [0, 0, 0, .1, .1, .7, dark], [0, .75, 0, .45, .45, .45, red], [0, -.75, 0, .45, .45, .45, red]],
  bigtable: [[0, 0, .7, 3, 1.2, .05, wood], [-1, .9, 0, .5, .5, .48, dark], [0, .9, 0, .5, .5, .48, dark], [1, .9, 0, .5, .5, .48, dark], [-1, -.9, 0, .5, .5, .48, dark], [0, -.9, 0, .5, .5, .48, dark], [1, -.9, 0, .5, .5, .48, dark]],
  shelf: [[0, 0, 0, 2.4, .7, .12, dark], [0, 0, .12, 2.4, .1, 1.5, white], [0, 0, .5, 2.3, .62, .3, '#c46a4e'], [0, 0, 1, 2.3, .62, .28, '#6f93a8']],
  rackwear: [[0, 0, 1.45, 1.6, .05, .05, steel], [0, 0, .55, 1.5, .5, .85, '#7d5c76']],
  wallshelf: [[0, 0, 0, 2.4, .4, 2.2, wood], [0, -.05, .5, 2.3, .38, .3, '#d3b04c'], [0, -.05, 1.1, 2.3, .38, .3, '#6d8f7a']],
  counter: [[0, 0, 0, 2.4, .7, 1, wood], [.5, 0, 1, .4, .3, .3, dark]],
  rack: [[0, 0, 0, 2.4, 1, .1, '#c97a2d'], [0, 0, 1.3, 2.4, 1, .1, '#c97a2d'], [0, 0, .1, 2.2, .9, 1, '#b99b6b'], [0, 0, 1.4, 2.2, .9, .9, '#a98c60'], [-1.2, 0, 0, .08, 1, 2.6, '#3f6a92'], [1.2, 0, 0, .08, 1, 2.6, '#3f6a92']],
  files: [[0, 0, 0, 2.4, .8, 2.3, '#cdb68c']],
  server: [[0, 0, 0, .7, 1, 2, '#2d3338'], [0, -.51, .3, .5, .02, 1.4, '#3a8f84']],
  car: [[0, 0, .25, 1.8, 4.4, .7, 'car'], [0, .1, .95, 1.6, 2.3, .55, '#2f3a42']],
  bed: [[0, 0, 0, 1.8, 2.1, .5, white], [0, 1.08, 0, 2, .1, 1.1, wood], [0, .8, .5, 1.5, .4, .12, '#f4f3ee'], [0, -.3, .5, 1.82, 1.4, .06, blue]],
  wardrobe: [[0, 0, 0, 1.8, .6, 2.2, wood]],
  kitchenette: [[0, 0, 0, 2.4, .6, .9, white], [0, 0, 1.45, 2.4, .35, .7, white]],
  stove: [[0, 0, 0, 2.4, 1, .9, steel], [0, 0, 2.1, 2.6, 1.3, .45, steel]],
  seats: [[0, 0, 0, 2.6, .55, .45, red], [0, .28, .45, 2.6, .12, .5, red]],
  screen: [[0, 0, 1, 8, .12, 3.4, '#f2f2f0']],
  chairs: [[0, 0, .4, 2.3, .48, .06, dark], [0, .22, .46, 2.3, .05, .42, dark]],
  treadmill: [[0, 0, 0, .8, 1.9, .25, dark], [0, .8, .25, .7, .1, 1.1, grey]],
  bench: [[0, 0, 0, 2, .5, .45, wood]],
  plant: [[0, 0, 0, .7, .7, .55, '#8b5e45'], [0, 0, .55, 1.1, 1.1, 1.5, green]],
  reception: [[0, 0, 0, 4, .9, 1.1, wood], [0, 0, 1.1, 4.1, 1, .06, white]],
  till: [[0, 0, 0, .9, 2.2, .9, grey], [0, .4, .9, .5, .4, .4, dark]],
  escal: [],
};
export function furnish(B, R) {
  const c = B.c, F = B.furn, M = B.M;
  const put = (r, t, X, Y, a = 0) => { const cx = Math.floor(X / c + M), cy = Math.floor(Y / c + M); if (B.room[r.s * B.A + cy * B.nx + cx] !== r.i) return 0; F.push({ t, s: r.s, x: X, y: Y, r: a, v: Math.floor(R() * 5) }); return 1; };
  // rows of items inside a rectangle: px, py distance, ax, ay start offset
  const grid = (r, t, px, py, m = 1, a = 0, x0 = r.x0 * c, y0 = r.y0 * c, x1 = r.x1 * c, y1 = r.y1 * c, p = 1) => { const w = x1 - x0 - 2 * m, d = y1 - y0 - 2 * m, nx = Math.max(1, Math.floor(w / px + .3)), ny = Math.max(1, Math.floor(d / py + .3)); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (p === 1 || R() < p) put(r, t, x0 + m + (i + .5) * w / nx, y0 + m + (j + .5) * d / ny, a); };
  for (const r of B.rooms) {
    if (!r.i || !r.cells) continue; const x0 = r.x0 * c, y0 = r.y0 * c, x1 = r.x1 * c, y1 = r.y1 * c, w = x1 - x0, d = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, wide = w >= d;
    switch (r.use) {
      case 'office': { const k = Math.max(1, Math.round(r.area / 13)); for (let i = 0; i < k; i++) { const f = (i + .5) / k; wide ? put(r, 'desk', x0 + f * w, cy + .5, i % 2 ? 0 : Math.PI) : put(r, 'desk', cx, y0 + f * d, i % 2 ? Math.PI / 2 : -Math.PI / 2); } put(r, 'cabinet', x0 + .95, y0 + .35, 0); break; }
      case 'open': { const [X0, Y0, X1, Y1] = [x0, y0, x0 + (r.cells > 700 ? 36 * c : w), y0 + (r.cells > 700 ? 36 * c : d)]; for (let y = Y0 + 2.4; y < Y1 - 1.4; y += 3.6) for (let x = X0 + 2; x < X1 - 1.4; x += 4.2) { put(r, 'desk', x, y - .45, 0); put(r, 'desk', x, y + .45, Math.PI); put(r, 'desk', x + 1.65, y - .45, 0); put(r, 'desk', x + 1.65, y + .45, Math.PI); } break; }
      case 'meeting': wide ? put(r, 'bigtable', cx, cy, 0) : put(r, 'bigtable', cx, cy, Math.PI / 2); break;
      case 'shop': { const t = ['shelf', 'rackwear', 'shelf', 'rackwear', 'wallshelf'][r.i % 5]; grid(r, t, 3.1, 2.3, 1.2, 0); put(r, 'counter', cx, cy, 0); break; }
      case 'market': wide ? grid(r, 'shelf', 2.5, 2.2, 1.6, 0) : grid(r, 'shelf', 2.2, 2.5, 1.6, Math.PI / 2); break;
      case 'food': grid(r, 'table', 2.5, 2.7, 1, 0, x0, y0, r.cells > 700 ? x0 + 36 * c : x1, r.cells > 700 ? y0 + 36 * c : y1, .9); break;
      case 'kitchen': grid(r, 'stove', 3.4, 2.8, .9); break;
      case 'cinema': { for (let y = y0 + 2; y < y1 - 3.2; y += 1.1) for (let x = x0 + 2.2; x < x1 - 1.6; x += 2.8) put(r, 'seats', x, y, Math.PI); F.push({ t: 'screen', s: r.s, x: cx, y: y1 - .4, r: 0, v: 0 }); break; }
      case 'fitness': grid(r, 'treadmill', 2.4, 3, 1.2); break;
      case 'garage': for (let y = y0 + 3; y < y0 + 60 * c; y += 8.4) for (let x = x0 + 1.4; x < x0 + 84 * c; x += 2.6) if (R() < .5) { if (put(r, 'car', x, y, R() < .5 ? 0 : Math.PI)) for (let dy = -2; dy <= 2; dy += 1.2) for (let dx = -.7; dx <= .7; dx += 1.2) { const i = r.s * B.A + Math.floor((y + dy) / c + M) * B.nx + Math.floor((x + dx) / c + M); if (B.room[i] === r.i) B.fuel[i] = 1000; } } break;
      case 'hotel': { const f = r.x1 - r.x0 < 6 || r.y1 - r.y0 < 6, a = wide ? Math.PI / 2 : 0, out = [x0 < 14.5 && !wide ? 0 : 0]; void f; void out; const q = side(r); put(r, 'bed', cx + q[0] * w * .2, cy + q[1] * d * .2, a); put(r, 'sofa', cx + q[0] * (w / 2 - 1), cy + q[1] * (d / 2 - 1), a); if (r.cells > 40) { put(r, 'bigtable', cx - w * .25, cy, a); put(r, 'sofa', cx + w * .25, cy + d * .2, a); } break; }
      case 'living': if (r.x1 - r.x0 < 6 && r.y1 - r.y0 < 6) { put(r, 'bed', cx, cy, 0); put(r, 'wardrobe', x0 + 1, y0 + .4, 0); } else { put(r, 'sofa', x0 + w * .22, y0 + d * .25, 0); put(r, 'bigtable', x0 + w * .3, cy, wide ? 0 : Math.PI / 2); put(r, 'kitchenette', x0 + 1.5, y0 + .45, 0); put(r, 'kitchenette', x0 + 1.5, y1 - .45, Math.PI); put(r, 'plant', x1 - 1, y0 + 1, 0); put(r, 'plant', x0 + 1, y1 - 1, 0); } break;
      case 'school': for (let y = y0 + 1.4; y < y1 - 1.4; y += 1.1) for (let x = x0 + 1.8; x < x1 - 1.2; x += 2.8) put(r, 'chairs', x, y, Math.PI); break;
      case 'store': grid(r, 'rack', 2.6, 2.7, .7, 0); break;
      case 'archive': grid(r, 'files', 2.6, 1.7, .5, 0); break;
      case 'server': grid(r, 'server', 1, 2.2, .7, 0); break;
      case 'service': if (r.cells > 5 && r.cells < 60) put(r, 'kitchenette', cx, y0 + .45, 0); break;
      case 'hall': if (r.cells > 60 && r.cells < 200) put(r, 'reception', cx + 4, cy, Math.PI / 2); break;
      case 'mall': if (r.area > 1500) for (let x = x0 + 13.5; x < x1 - 12; x += 7.2) for (const y of [y0 + 15.2, y1 - 15.2]) { put(r, 'bench', x + 2, y, 0); put(r, 'plant', x + 3.9, y, 0); } break;
    }
  }
  return B;
}
/** direction from the middle of a tower room to its facade (−1/0/1) */
function side(r) { const x = (r.x0 + r.x1) / 2 - 30, y = (r.y0 + r.y1) / 2 - 30; return Math.abs(x) > Math.abs(y) ? [Math.sign(x), 0] : [0, Math.sign(y)]; }
