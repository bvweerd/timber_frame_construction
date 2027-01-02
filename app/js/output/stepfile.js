// A small writer for STEP files (ISO 10303-21), the text form of IFC: values by its rules, entities with a number, and
// the 22-character ids of IFC, made from a text so the same part has the same id in every export. Pure.

/** A real number: always a decimal point, no exponent; NaN or infinity is an error, never a file that other programs crash on. @param {number} x @param {number} [digits] */
export function real(x, digits = 4) {
  if (!Number.isFinite(x)) throw new Error(`IFC: ${x} is not a number`);
  const s = x.toFixed(digits).replace(/0+$/, '');
  return s === '-0.' ? '0.' : s;
}

/** A text of at most `max` characters: quotes and backslashes doubled, everything outside printable ASCII as \X2\ (or \X4\) hex. @param {any} s @param {number} [max] */
export function text(s, max = 255) {
  let out = '', run = '';
  const flush = () => { if (run) out += `\\X2\\${run}\\X0\\`; run = ''; };
  for (const ch of [...String(s ?? '')].slice(0, max)) {
    const c = /** @type {number} */ (ch.codePointAt(0)), hex = (n, w) => n.toString(16).toUpperCase().padStart(w, '0');
    if (c >= 32 && c < 127) { flush(); out += ch === "'" ? "''" : ch === '\\' ? '\\\\' : ch; }
    else if (c > 0xffff) { flush(); out += `\\X4\\${hex(c, 8)}\\X0\\`; }
    else run += hex(c >= 0xd800 && c < 0xe000 ? 0xfffd : c, 4);   // half a character is no text
  }
  flush();
  return `'${out}'`;
}

const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$';
/** An IFC GlobalId (128 bits in 22 characters) from a text: the same text, the same id. @param {string} key */
export function guid(key) {
  const h = [0x9e3779b9, 0x243f6a88, 0xb7e15162, 0x71374491], K = [597399067, 2869860233, 951274213, 2716044179];
  for (let i = 0; i < key.length; i++) {
    const c = key.charCodeAt(i);
    for (let k = 0; k < 4; k++) h[k] = h[(k + 1) % 4] ^ Math.imul(h[k] ^ c, K[k]);
  }
  for (let round = 0; round < 3; round++) for (let k = 0; k < 4; k++) h[k] = Math.imul(h[k] ^ (h[k] >>> 15) ^ h[(k + 3) % 4], K[k]);
  let bits = h.reduce((v, x) => (v << 32n) | BigInt(x >>> 0), 0n), out = '';
  for (let i = 0; i < 22; i++) { out = DIGITS[Number(bits & 63n)] + out; bits >>= 6n; }
  return out;
}

export class StepFile {
  constructor() { /** @type {string[]} */ this.lines = []; /** @type {Map<string, string>} */ this.known = new Map(); }

  /** A new entity; the arguments are written values. @param {string} type @param {(string | string[])[]} args @returns {string} its reference */
  add(type, ...args) {
    const ref = `#${this.lines.length + 1}`;
    this.lines.push(`${ref}=${type.toUpperCase()}(${args.map((a) => (Array.isArray(a) ? `(${a.join(',')})` : a)).join(',')});`);
    return ref;
  }

  /** An entity without an identity (a point, a direction, a profile): written once, then used again. @param {string} type @param {(string | string[])[]} args */
  once(type, ...args) {
    const key = `${type}|${args.join('|')}`;
    let ref = this.known.get(key);
    if (!ref) { ref = this.add(type, ...args); this.known.set(key, ref); }
    return ref;
  }

  /** The whole file. @param {{ schema: string, description: string[], name: string, time: string, system: string, authorisation: string }} h */
  toString(h) {
    return ['ISO-10303-21;', 'HEADER;', `FILE_DESCRIPTION((${h.description.map((x) => text(x)).join(',')}),'2;1');`,
      `FILE_NAME(${text(h.name)},${text(h.time)},(${text('Not stated')}),(${text('Not stated')}),${text(h.system)},${text(h.system)},${text(h.authorisation)});`,
      `FILE_SCHEMA((${text(h.schema)}));`, 'ENDSEC;', 'DATA;', ...this.lines, 'ENDSEC;', 'END-ISO-10303-21;', ''].join('\n');
  }
}
