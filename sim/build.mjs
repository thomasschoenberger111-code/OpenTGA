// builds one HTML file: page, picture, simulation (as worker) and the readers for foreign models
import * as esbuild from 'esbuild'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const dir = path.dirname(fileURLToPath(import.meta.url)), src = f => path.join(dir, 'src', f), min = !process.argv.includes('--dev');
const b = async (entry, o = {}) => (await esbuild.build({ entryPoints: [src(entry)], bundle: true, write: false, format: 'iife', target: 'es2022', minify: min, legalComments: 'none', logLevel: 'warning', absWorkingDir: dir, ...o })).outputFiles[0].text;
// web-ifc gets its engine from the page itself instead of loading a file
const ifc = { name: 'ifc', setup(q) { q.onLoad({ filter: /web-ifc-api\.js$/ }, async a => ({ contents: (await fs.promises.readFile(a.path, 'utf8')).replaceAll('noInitialRun: true,', 'noInitialRun: true, wasmBinary: globalThis.__ifcWasm,'), loader: 'js' })); } };
const safe = s => s.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const [app, worker] = await Promise.all([b('app.js', { plugins: [ifc], external: ['fs', 'path', 'module', 'crypto', 'node:*'] }), b('worker.js')]);
const wasm = fs.readFileSync(path.join(dir, 'node_modules', 'web-ifc', 'web-ifc.wasm')).toString('base64');
const icon = fs.readFileSync(path.join(dir, '..', 'web', 'src', 'head.html'), 'utf8').match(/data:image\/svg\+xml,[^"]*/)[0], logo = decodeURIComponent(icon.slice(19));
let h = fs.readFileSync(src('page.html'), 'utf8').replace('%%ICON%%', () => icon).replace('%%LOGO%%', () => logo).replace('%%SCRIPTS%%', () => `<script type="text/plain" id="ifc-wasm">${wasm}</script>\n<script type="text/plain" id="worker-src">${safe(worker)}</script>\n<script>${safe(app)}</script>`);
fs.mkdirSync(path.join(dir, 'dist'), { recursive: true }); const out = path.join(dir, 'dist', 'OpenTGA-Brandsimulator.html'); fs.writeFileSync(out, h); console.log(out, (h.length / 1e6).toFixed(2), 'MB; app', (app.length / 1e6).toFixed(2), 'worker', (worker.length / 1e6).toFixed(2));
