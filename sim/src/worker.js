import { createEngine } from './engine.js';
import { buildDemo } from './demo.js';
const h = createEngine((m, t) => self.postMessage(m, t || []));
self.onmessage = e => { const m = e.data; try { if (m.type === 'init' && m.demo) m.B = buildDemo(m.demo); h(m); } catch (err) { self.postMessage({ type: 'error', text: String(err && err.stack || err) }); } };
