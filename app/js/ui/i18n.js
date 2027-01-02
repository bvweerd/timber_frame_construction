// UI language: English is the key, Swedish and Dutch are translations in app/i18n/<lang>.json (like gettext).
// Ported from home_electrical_plans app/js/ui/i18n.js unchanged (docs/provenance.md).
// Output modules get t() passed in; the engine itself never translates.
//
//   t('Group schedule')                      → 'Gruppförteckning'
//   t('{n} points', { n: 12 })               → '12 punkter'
//
// A missing translation returns the English text and is recorded (missing()) for tools/i18n.mjs.

export const LANGUAGES = { en: 'English', sv: 'Svenska', nl: 'Nederlands' };
let lang = 'en';
let book = {};
const absent = new Set();
/** @type {{ re: RegExp, to: string, sentence: boolean, named: boolean, order: number[] }[] | null} the texts with numbers in them ({0}, {1} …), made at the first message */
let patterns = null;

export function setLanguage(code, dict = {}) {
  lang = code in LANGUAGES ? code : 'en';
  book = {};
  for (const [k, v] of Object.entries(dict)) if (!k.startsWith('//') && typeof v === 'string' && v) book[k] = v;
  absent.clear();
  patterns = null; unknown.clear();
}
export const language = () => lang;
export const missing = () => [...absent];
/** Parts of messages without a translation as a whole (tools/i18n.mjs). */
const unknown = new Set();
export const unknownParts = () => [...unknown];

/** Pick a language: ?lang=, then the saved choice, then the browser, else English. */
export function chooseLanguage(asked, saved, browser = []) {
  for (const c of [asked, saved, ...browser]) {
    const k = String(c ?? '').toLowerCase().slice(0, 2);
    if (k in LANGUAGES) return k;
  }
  return 'en';
}

export function t(text, vars) {
  if (text == null || text === '') return '';
  let s = String(text);
  if (lang !== 'en' && /\p{L}{2}/u.test(s)) {
    if (book[s]) s = book[s];
    else if (!vars && tm(s) !== s) return tm(s);   // a text made with its numbers: Wall drawings south, east
    else absent.add(s);
  }
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
  return s;
}

/** The keys with {0}, {1} … as patterns, the one with the most fixed text first. */
function compile() {
  const fixed = (k) => k.replace(/\{\d+\}/g, '');
  return Object.keys(book).filter((k) => /\{\d+\}/.test(k)).sort((a, b) => fixed(b).length - fixed(a).length).map((k) => ({
    re: new RegExp(`^${k.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&').replace(/\\\.(?=\\\{|$)/g, '\\.(?!\\d)').replace(/\\\{\d+\\\}/g, '([^]*?)')}$`),   // a full stop, not the point in 9.1
    to: book[k], sentence: k.endsWith('.'), named: k.startsWith('{0}: '), list: k.includes('; '), small: fixed(k).length < 20 && !/[;:]/.test(k),   // a name ({0} post {1}) takes no part of a list
    order: [...k.matchAll(/\{(\d+)\}/g)].map((m) => Number(m[1])),
  }));
}

/** Split at a separator that is not inside brackets. @param {string} s @param {string} sep */
function split(s, sep) {
  const out = []; let from = 0, depth = 0;
  for (let i = 0; i < s.length; i++) {
    if (depth <= 0 && s.startsWith(sep, i)) { out.push(s.slice(from, i)); from = i + sep.length; i = from - 1; continue; }
    if (s[i] === '(') depth++; else if (s[i] === ')') depth--;
  }
  return [...out, s.slice(from)];
}

const balanced = (s) => { let d = 0; for (const c of s) { if (c === '(') d++; else if (c === ')' && --d < 0) return false; } return d === 0; };
/** Where the bracket opens that closes at the end of the text, or -1. @param {string} s */
function bracket(s) {
  if (!s.endsWith(')')) return -1;
  for (let i = s.length - 1, d = 0; i >= 0; i--) { if (s[i] === ')') d++; else if (s[i] === '(' && --d === 0) return i; }
  return -1;
}

/** The text made from the pattern it fits, or null. @param {string} s @returns {string | null} */
function fromPattern(s) {
  patterns ??= compile();
  const fill = (p, m) => { const v = Object.fromEntries(p.order.map((n, i) => [n, tm(m[i + 1])])); return p.to.replace(/\{(\d+)\}/g, (x, n) => v[n] ?? x); };
  const known = (x) => book[x] != null || (patterns ?? []).some((p) => !p.named && fits(p, x));
  // on a place of a name no part of a list, unless it is known as it stands; and no half of one (holes for the | screws)
  const whole = (y) => !/[;:] | –( |$)| (the|a|an|of|for|its|on|in)$/.test(y) || known(y);
  /** @returns {RegExpMatchArray | null} */
  const fits = (p, x) => { const m = x.match(p.re); return m && m.slice(1).every((y) => balanced(y) && (!p.small || whole(y))) ? m : null; };
  // a sentence: first the sentences, then the parts that could swallow one
  const order = s.endsWith('.') ? [...patterns.filter((p) => p.sentence), ...patterns.filter((p) => !p.sentence)] : patterns;
  for (const p of order) {
    const m = fits(p, s);
    if (!m) continue;
    // "{0}: {1} …" where the name has a colon of its own: the longest name that is known
    if (p.named) for (let i = s.lastIndexOf(': '); i > m[1].length; i = s.lastIndexOf(': ', i - 1)) {
      const rest = !s.slice(m[1].length, i).includes('; ') && known(s.slice(0, i)) ? `x${s.slice(i)}`.match(p.re) : null;
      if (rest) { rest[1] = s.slice(0, i); return fill(p, rest); }
    }
    return fill(p, m);
  }
  return null;
}

/**
 * Translate a text the engine made with its numbers and names in it (a message, a check, a member): the whole text,
 * else the pattern it was made from, and then what stands on the places of the pattern; else a list part by part.
 * What is not known stays English.
 * @param {string} text @returns {string}
 */
export function tm(text) {
  if (lang !== 'en' && text === 's') return '';   // the English plural: joint{0}
  if (lang === 'en' || text == null || !/\p{L}{2}/u.test(text)) return text ?? '';
  const [, before, s, after] = /** @type {RegExpMatchArray} */ (String(text).match(/^(\s*)([^]*?)(\s*)$/));
  if (book[s]) return before + book[s] + after;
  if (book[`${s}.`]) return before + book[`${s}.`].replace(/\.$/, '') + after;   // a sentence on a place of a pattern that has its full stop
  if (s.endsWith('.') && book[s.slice(0, -1)]) return `${before}${book[s.slice(0, -1)]}.${after}`;
  if (/^\d+( and \d+)+$/.test(s)) return before + s.replaceAll(' and ', ` ${book.and ?? 'and'} `) + after;   // 10 and 15 mm
  if (s.startsWith('; ')) {   // more than one piece that runs on in a sentence (; A; then B; C): the longest known piece first
    const x = s.split(/(?=; )/);
    for (let n = x.length - 1; n; n--) { const head = x.slice(0, n).join(''); if (book[head]) return before + book[head] + tm(x.slice(n).join('')) + after; }
  }
  if (s.endsWith(';')) return `${before}${tm(s.slice(0, -1))};${after}`;   // a list that runs on in the sentence: A; B; then …
  const list = split(s, '; ');   // a list of known names, before a pattern can swallow it
  const plain = (x) => { const m = x.match(/^(.*?)( \d+(?: × \d+| mm)*)$/); return book[x] ?? (m && book[m[1]] ? book[m[1]] + m[2] : null); };   // also with its size behind it
  if (list.length > 1 && list.every(plain)) return before + list.map(plain).join('; ') + after;
  const strip = s.match(/^Roof strip (\d+) – ([^]+)$/);   // a message about one strip of the roof
  if (strip) return `${before}${tm(`Roof strip ${strip[1]}`)} – ${tm(strip[2])}${after}`;
  // a list (Kitchen: 1.1 of 1.5 m²; Bedroom: …): one by one, unless a pattern knows it with its semicolons
  if (list.length > 1 && !s.endsWith('.') && !(patterns ??= compile()).some((p) => p.list && p.re.test(s)) && list.every((x) => tm(x) !== x)) return before + list.map(tm).join('; ') + after;
  const made = fromPattern(s);
  if (made != null) return before + made + after;
  const n = s.match(/^(.*?\p{L})( \d+| [a-z]+\d+)$/u);   // a name with its number: Bedroom 2, wall i3
  if (n && book[n[1]]) return before + book[n[1]] + n[2] + after;
  // a name of the catalogue with its size: Window … 880 × 1280, Structural screw 5 mm 5×80
  const size = s.match(/^(.*?) (M?\d+(?:[.,]\d+)?(?: ?× ?\d+(?:[.,]\d+)?)*(?: \(large\))?)$/);
  for (let i = size ? s.length : -1; i > 0; i = s.lastIndexOf(' ', i - 1)) {
    if (!/^[M\d.,×]*( [M\d.,×]+)*( \(large\))?$/.test(s.slice(i + 1))) { if (!/\(large\)$/.test(s)) break; else continue; }
    if (book[s.slice(0, i)]) return before + book[s.slice(0, i)] + s.slice(i).replace('(large)', `(${book.large ?? 'large'})`) + after;
  }
  // a joint (stud – top plate): by its members, when every one is known
  const joint = split(s, ' – ');
  if (joint.length > 1 && joint.every((x) => tm(x) !== x)) return before + joint.map(tm).join(' – ') + after;
  // two sentences on one place of a pattern
  const said = s.split(/(?<=\.) (?=\p{Lu})/u);
  if (said.length > 1 && said.every((x) => tm(x) !== x)) return before + said.map(tm).join(' ') + after;
  unknown.add(s);
  const first = split(s, '; ')[0].length < split(s, ': ')[0].length ? ['; ', ': '] : [': ', '; '];   // what the text is: a list of parts, or a name with what it says
  for (const sep of [' · ', ...first, ', ', ' + ', ' and ']) {
    const parts = split(s, sep);
    // no sentence half in one language: an 'and' splits only what is known on both sides
    if (parts.length > 1 && (sep !== ' and ' || parts.every((x) => tm(x) !== x))) return before + parts.map(tm).join(sep === ' and ' ? ` ${book.and ?? 'and'} ` : sep) + after;
  }
  const b = bracket(s);
  if (b > 0 || (b === 0 && s.length > 2)) return `${before}${tm(s.slice(0, b))}${book[s.slice(b)] ?? `(${tm(s.slice(b + 1, -1))})`}${after}`;
  return text;
}

/** Translate the static HTML: elements with data-t (text), data-t-title, data-t-placeholder. */
export function translateDom(root = document) {
  for (const el of /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll('[data-t]'))) {
    el.dataset.key ??= el.textContent.trim();
    el.textContent = t(el.dataset.key);
  }
  for (const el of /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll('[data-t-title]'))) {
    el.dataset.keyTitle ??= el.getAttribute('title');
    el.setAttribute('title', t(el.dataset.keyTitle));
  }
  for (const el of /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll('[data-t-placeholder]'))) {
    el.dataset.keyPh ??= el.getAttribute('placeholder');
    el.setAttribute('placeholder', t(el.dataset.keyPh));
  }
}
