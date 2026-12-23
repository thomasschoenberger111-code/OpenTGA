'use strict';
/** input checks: a wrong input is an error with a name, never a silent zero */
const zahl = (v, name, { min = -Infinity, max = Infinity, offen = false } = {}) => { if (typeof v !== 'number' || !Number.isFinite(v)) throw new TypeError(`${name}: Zahl erwartet, nicht ${v}`); if (offen ? !(v > min) : v < min) throw new RangeError(`${name} = ${v}: ${offen ? 'größer als' : 'mindestens'} ${min}`); if (v > max) throw new RangeError(`${name} = ${v}: höchstens ${max}`); return v; };
const positiv = (v, name) => zahl(v, name, { min: 0, offen: true });
module.exports = { zahl, positiv };
