// Memory of the fire model: inside WebAssembly, where the C kernel (native/gas.c) can work on it, or ordinary arrays where WebAssembly is not allowed.
import { GAS } from './gaswasm.js';
let mod = null;
export function memory(bytes, plain) {
  if (!plain) try {
    mod ??= new WebAssembly.Module(Uint8Array.from(atob(GAS), c => c.charCodeAt(0))); const mem = new WebAssembly.Memory({ initial: Math.ceil(bytes / 65536) + 2 }), k = new WebAssembly.Instance(mod, { env: { memory: mem } }).exports; let at = (k.__heap_base.value + 15) & ~15;
    return { k, make(T, n) { const a = new T(mem.buffer, at, n); at = (at + n * T.BYTES_PER_ELEMENT + 15) & ~15; return a; } };
  } catch { mod = null; }
  return { k: null, make: (T, n) => new T(n) };
}
