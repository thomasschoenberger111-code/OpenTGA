// Reads an IFC file away from the page, so that the window stays usable.
import { readIfc } from '../../sim/src/ifc.js';
import { toArch } from './arch.js';
self.onmessage = async e => {
  try {
    const { buf, wasm, name } = e.data, u = new Uint8Array(buf), step = (s, k) => self.postMessage({ step: s, k });
    const head = new TextDecoder('latin1').decode(u.subarray(0, 4000)); if (!/ISO-10303-21/.test(head)) throw new Error('noifc');
    step('read'); const raw = await readIfc(u, new Uint8Array(wasm)); const a = toArch(raw, { file: name, step });
    a.date = (head.match(/FILE_NAME\s*\([\s\S]*?'(\d{4}-\d{2}-\d{2})T/) || [])[1] || ''; a.schema = (head.match(/FILE_SCHEMA\s*\(\s*\(\s*'([^']+)'/) || [])[1] || ''; self.postMessage({ arch: a });
  } catch (err) { self.postMessage({ error: String(err && err.message || err) }); }
};
