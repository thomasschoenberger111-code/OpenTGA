// draws storeys as SVG for checking: node tools/plan.mjs out.svg s1 s2 …
import { buildDemo } from '../src/demo.js'; import { USE, CONS } from '../src/base.js'; import fs from 'fs';
const t0 = Date.now(), B = buildDemo(); console.log('built', Date.now() - t0, 'ms; storeys', B.ns, 'rooms', B.rooms.length, 'panels', B.panels.length, 'cols', B.cols.length, 'furn', B.furn.length, 'tga', B.tga.length, 'heads', B.heads.length, 'dets', B.dets.length, 'stairs', B.stairs.map(s => s.tag + s.s0 + '-' + s.s1).join(' '));
const nd = B.rooms.filter(r => r.nodoor); console.log('rooms without door', nd.length, [...new Set(nd.map(r => r.s + ':' + r.use + ':' + r.n.de))].slice(0, 25).join(' | ')); console.log(B.tgaInfo);
const list = process.argv.slice(3).map(Number), k = 9; let y0 = 0, o = '';
for (const s of list) { const q = B.st[s]; o += `<g transform="translate(0 ${y0})"><text x="4" y="12" font-size="12">${q.n.de} ${q.kind}</text>`;
  for (let y = q.y0; y < q.y1; y++) for (let x = q.x0; x < q.x1; x++) { const r = B.rooms[B.room[s * B.A + y * B.nx + x]]; if (r.i) o += `<rect x="${x * k}" y="${(B.ny - y) * k}" width="${k}" height="${k}" fill="${USE[r.use].c}"/>`; }
  for (const p of B.panels) if (p && p.s === s) { const c = CONS[p.t], col = p.k === 'door' ? (p.open ? '#22c55e' : '#e11') : c.glass ? '#0af' : p.lb ? '#000' : c.fr >= 90 ? '#7a3' : '#a60'; const Y = v => (B.ny - v + 1) * k; o += p.d ? `<line x1="${p.a * k}" x2="${p.b * k}" y1="${Y(p.l)}" y2="${Y(p.l)}" stroke="${col}" stroke-width="${p.lb ? 2.4 : 1.6}"/>` : `<line x1="${p.l * k}" x2="${p.l * k}" y1="${Y(p.a)}" y2="${Y(p.b)}" stroke="${col}" stroke-width="${p.lb ? 2.4 : 1.6}"/>`; }
  for (const c of B.cols) if (c.s === s) o += `<rect x="${c.x * k - 3}" y="${(B.ny - c.y + 1) * k - 3}" width="6" height="6" fill="#222"/>`;
  o += '</g>'; y0 += (B.ny + 2) * k; }
fs.writeFileSync(process.argv[2], `<svg xmlns="http://www.w3.org/2000/svg" width="${B.nx * k}" height="${y0}" style="background:#fff">${o}</svg>`);
