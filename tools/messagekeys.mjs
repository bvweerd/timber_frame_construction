// The texts of the checks in the source: every message as a pattern, its numbers as {0}, {1} … (npm run i18n). The
// generators write them as template literals, so a small scanner of strings and templates finds them. `main`: whole messages,
// `parts`: texts chosen inside one (a condition, a list of words).
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib.mjs';

const unescape = (s) => s.replace(/\\(['"`\\$])/g, '$1').replace(/\\n/g, '\n').replace(/\\u([0-9a-fA-F]{4})/g, (m, h) => String.fromCharCode(parseInt(h, 16)));

/** Reads the string or template that starts at i. @returns {{ end: number, key: string, inner: string[] }} */
function literal(src, i) {
  const q = src[i]; let key = '', k = i + 1; const inner = [];
  for (; k < src.length && src[k] !== q; k++) {
    if (src[k] === '\\') { key += src.slice(k, k + 2); k++; } else if (q === '`' && src[k] === '$' && src[k + 1] === '{') {
      const e = close(src, k + 1); key += `{${inner.length}}`; inner.push(src.slice(k + 2, e)); k = e;
    } else key += src[k];
  }
  return { end: k, key: unescape(key), inner };
}
/** The bracket that closes the one at i, over strings, templates and regular expressions. */
function close(src, i) {
  for (let k = i + 1, d = 1; k < src.length; k++) {
    const c = src[k];
    if (/['"`]/.test(c)) k = literal(src, k).end;
    else if (c === '/' && /[(,=:?&|!]\s*$/.test(src.slice(Math.max(0, k - 4), k))) { let set = false; for (k++; src[k] !== '/' || set; k++) { if (src[k] === '\\') k++; else if (src[k] === '[') set = true; else if (src[k] === ']') set = false; } } else if (/[([{]/.test(c)) d++;
    else if (/[)\]}]/.test(c) && --d === 0) return k;
  }
  return src.length;
}
/** The arguments of the call whose bracket opens at i. */
function args(src, i) {
  const end = close(src, i), out = []; let from = i + 1;
  for (let k = i + 1; k < end; k++) { if (/['"`]/.test(src[k])) k = literal(src, k).end; else if (/[([{]/.test(src[k])) k = close(src, k); else if (src[k] === ',') { out.push(src.slice(from, k)); from = k + 1; } }
  return [...out, src.slice(from, end)];
}
const text = (s) => /[a-zåäö]{3}/i.test(s.replace(/\{\d+\}/g, ''));

/** @returns {{ main: Map<string, string>, parts: Map<string, string> }} pattern → file */
export function messageKeys() {
  const main = new Map(), parts = new Map();
  const collect = (expr, file, top) => {
    for (let k = 0; k < expr.length; k++) {
      if (!/['"`]/.test(expr[k])) continue;
      const l = literal(expr, k), compared = /[!=]==?\s*$/.test(expr.slice(0, k)) || /^\s*[!=]==?/.test(expr.slice(l.end + 1)) || (/[[(]\s*$/.test(expr.slice(0, k)) && /^\s*[\])]/.test(expr.slice(l.end + 1)) && /(\w\[|(includes|join|startsWith|endsWith|get|has|find)\()\s*$/.test(expr.slice(0, k)));
      if (!compared && text(l.key)) (top ? main : parts).set(l.key, file);
      for (const x of l.inner) collect(x, file, false);
      k = l.end;
    }
  };
  (function walk(d) {
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f); if (fs.statSync(p).isDirectory()) { walk(p); continue; } if (!f.endsWith('.js')) continue;
      const src = fs.readFileSync(p, 'utf8');
      for (const m of src.matchAll(/\.message\(/g)) { const a = args(src, m.index + m[0].length - 1); if (a[1]) collect(a[1], f, true); }
      // the summary under the messages, and the messages of an import
      for (const m of src.matchAll(/\.infoLine\(/g)) { const x = args(src, m.index + m[0].length - 1); if (x[1]) collect(x[1], f, true); if (/^\s*`/.test(x[0] ?? '')) collect(x[0], f, true); }
      // the building steps, after their id
      for (const m of src.matchAll(/\.step\(/g)) for (const x of args(src, m.index + m[0].length - 1).slice(1)) collect(x, f, true);
      for (const m of src.matchAll(/\bmessages\.push\(/g)) collect(args(src, m.index + m[0].length - 1)[0] ?? '', f, true);
      for (const m of src.matchAll(/\bmessages: \[(?=['"`.])/g)) for (const x of args(src, m.index + m[0].length - 1)) collect(x, f, true);
      // the member and its section in a strength result, and the names of the checks: parts of those texts
      for (const m of src.matchAll(/\.strengthResult\(/g)) { const a = args(src, m.index + m[0].length - 1); for (const x of [a[1], a[3]]) if (x) collect(x, f, false); }
      for (const m of src.matchAll(/\bcheck: (?=['"`])/g)) { const i = m.index + m[0].length; collect(src.slice(i, literal(src, i).end + 1), f, false); }
      // the texts of a strength result: { info: (…) => `…`, error: (…) => `…` }
      for (const m of src.matchAll(/\b(?:info|error|warning): \([^)]*\) => (?=[`'(\w])/g)) { const i = m.index + m[0].length, l = src[i] === '`' ? literal(src, i) : null; collect(l ? src.slice(i, l.end + 1) : args(src.slice(i - 1).replace(/^./, '('), 0)[0], f, true); }
    }
  })(path.join(ROOT, 'app/js'));
  for (const k of main.keys()) parts.delete(k);
  return { main, parts };
}

/** Every text of the engine (app/js outside ui/ and output/) and of the rules, as patterns. @param {any} rules */
export function engineTexts(rules) {
  const out = new Set();
  const collect = (src) => {
    for (let k = 0; k < src.length; k++) {
      if (src[k] === '/' && src[k + 1] === '/') { while (k < src.length && src[k] !== '\n') k++; continue; }
      if (src[k] === '/' && src[k + 1] === '*') { k = src.indexOf('*/', k) + 1; continue; }
      if (src[k] === '/' && /[(,=:?&|!]\s*$/.test(src.slice(Math.max(0, k - 4), k))) { let set = false; for (k++; src[k] !== '/' || set; k++) { if (src[k] === '\\') k++; else if (src[k] === '[') set = true; else if (src[k] === ']') set = false; } continue; }
      if (!/['"`]/.test(src[k])) continue;
      const l = literal(src, k); if (text(l.key)) out.add(l.key.trim());
      for (const x of l.inner) collect(x);
      k = l.end;
    }
  };
  (function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) { if (!/^(ui|output)$/.test(f)) walk(p); } else if (f.endsWith('.js')) collect(fs.readFileSync(p, 'utf8')); } })(path.join(ROOT, 'app/js'));
  (function each(x) { if (typeof x === 'string') { if (/[a-z] [a-z]/i.test(x) || /^[a-z]{4,}$/.test(x)) out.add(x.trim()); } else if (x && typeof x === 'object') Object.values(x).forEach(each); })(rules);
  return out;
}
/** The pattern of the engine each text was made from: the one with the most fixed text. @param {Iterable<string>} texts @param {Set<string>} engine */
export function sourcesOf(texts, engine) {
  const fixed = (k) => k.replace(/\{\d+\}/g, '').length;
  const pats = [...engine].filter((k) => /[a-zåäö]{3}/i.test(k.replace(/\{\d+\}/g, ''))).sort((a, b) => fixed(b) - fixed(a)).map((k) => ({ k, re: new RegExp(`^${k.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&').replace(/\\\{\d+\\\}/g, '([^]*?)')}$`) }));
  const found = new Map();
  for (const s of texts) { const p = pats.find((x) => x.re.test(s)); if (p) found.set(p.k, s); }
  return found;
}
