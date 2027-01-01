// A project comes from outside: a share link or a file that somebody else made. Ids, choices and numbers go into the
// drawings and the panels as they are, so they may not hold markup: every string and key loses < > " ' ` and &,
// each replaced by _ (the same everywhere, so an opening still finds its wall). Texts that a person writes stay as
// they are; the output escapes them. A project written by the app passes unchanged.

/** Fields with a text of the user. Everything under `site` (names, colours) and `data` (the electrical plan) too. */
const TEXT = new Set('name label note'.split(' '));
const TEXT_IN = new Set('site data'.split(' '));
/** A string without the characters of markup; a key made with it is the same after a load. @param {string} s */
export const clean = (s) => s.replace(/[<>"'`&]/g, '_');

/** @template T @param {T} v @param {boolean} [text] a text of the user @returns {T} */
export function sanitize(v, text = false) {
  if (typeof v === 'string') return /** @type {any} */ (text ? v : clean(v));
  if (Array.isArray(v)) return /** @type {any} */ (v.map((x) => sanitize(x, text)));
  if (!v || typeof v !== 'object') return v;
  return /** @type {any} */ (Object.fromEntries(Object.entries(v).filter(([k]) => k !== '__proto__').map(([k, x]) => [clean(k), sanitize(x, text || TEXT_IN.has(k) || (TEXT.has(k) && typeof x === 'string'))])));
}
