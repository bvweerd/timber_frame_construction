// The building blocks of the panel as HTML strings: a labelled field with its explanation behind an info button, picture
// cards for a choice, and a foldable group. Labels and explanations come in translated; values are escaped here.
import { esc } from '../output/svgkit.js';
import { t } from './i18n.js';

export const options = (list, cur) => list.map(([k, v]) => `<option value="${esc(k)}" ${String(cur) === String(k) ? 'selected' : ''}>${esc(t(v))}</option>`).join('');
const attrs = (o) => Object.entries(o).filter(([, v]) => v !== undefined && v !== false && v !== null).map(([k, v]) => (v === true ? k : `${k}="${esc(v)}"`)).join(' ');
const idOf = (o) => o.id ?? `f-${(o['data-path'] ?? o['data-f'] ?? o['data-lb'] ?? 'loft').replace(/\W/g, '-')}`;

/** Label, control, unit and explanation. */
function wrap(label, id, control, { help = '', unit = '', cls = '' } = {}) {
  return `<div class="field ${cls}"><label for="${id}">${esc(label)}</label><span class="control">${control}${unit ? `<span class="unit">${esc(unit)}</span>` : ''}</span>${info(id, label, help)}</div>`;
}
const info = (id, label, help) => (help ? `<button type="button" class="info-button" aria-expanded="false" aria-controls="${id}-help" aria-label="${esc(t('Explanation'))}: ${esc(label)}">i</button><p class="help" id="${id}-help" hidden>${esc(help)}</p>` : '');

/** A number. @param {string} label @param {any} value @param {any} o attributes (data-path, min, max, step, placeholder) */
export function number(label, value, o, opt = {}) {
  const id = idOf(o);
  return wrap(label, id, `<input type="number" ${attrs({ id, inputmode: 'decimal', ...o, value: value ?? '' })}>`, { unit: 'mm', ...opt });
}
export function text(label, value, o, opt = {}) {
  const id = idOf(o);
  return wrap(label, id, `<input type="text" ${attrs({ id, ...o, value: value ?? '' })}>`, { cls: 'wide', ...opt });
}
/** Several lines of text. */
export function area(label, value, o, opt = {}) {
  const id = idOf(o);
  return wrap(label, id, `<textarea ${attrs({ id, rows: 5, spellcheck: 'false', ...o })}>${esc(value ?? '')}</textarea>`, { cls: 'wide', ...opt });
}
export function select(label, list, cur, o, opt = {}) {
  const id = idOf(o);
  return wrap(label, id, `<select ${attrs({ id, ...o })}>${options(list, cur)}</select>`, opt);
}
export function check(label, on, o, opt = {}) {
  const id = idOf(o);
  return `<div class="field check"><label for="${id}"><input type="checkbox" ${attrs({ id, ...o, checked: !!on })}> ${esc(label)}</label>${info(id, label, opt.help)}</div>`;
}

/** A choice as pictures: radio buttons with a small drawing. @param {string} label @param {string[][]} list [value, name, picture] */
export function cards(label, list, cur, o, opt = {}) {
  const id = idOf(o);
  return `<fieldset class="cards"><legend>${esc(label)}</legend>${info(id, label, opt.help)}<div class="card-row">${list.map(([k, v, pic]) => `<label class="card"><input type="radio" ${attrs({ name: id, value: k, checked: k === cur, ...o, id: undefined })}><svg viewBox="0 0 48 32" aria-hidden="true">${PICTURES[pic]}</svg><span>${esc(t(v))}</span></label>`).join('')}</div></fieldset>`;
}

/** A foldable group; `open`: the keys that are unfolded. */
export function group(key, title, summary, body, open) {
  return `<details class="group" data-group="${key}" ${open.has(key) ? 'open' : ''}><summary><span class="group-title">${esc(title)}</span> <span class="sum">${esc(summary)}</span></summary><div class="group-body">${body}</div></details>`;
}
export function more(key, body, open) {
  return body.trim() ? `<details class="more" data-group="${key}" ${open.has(key) ? 'open' : ''}><summary>${esc(t('More options'))}</summary>${body}</details>` : '';
}

const HOUSE = '<path d="M8 30V16M40 30V16M4 18L24 5L44 18M4 30H44"/>';
const PICTURES = {
  one: HOUSE,
  two: '<path d="M10 30V11M38 30V11M6 13L24 3L42 13M10 21H38M4 30H44"/>',
  half: '<path d="M10 30V17M38 30V17M5 20L24 2L43 20M10 20H38M4 30H44"/>',
  trusses: '<path d="M3 26L24 6L45 26ZM17 26L13.5 16L24 26L34.500 16L31 26M24 26V6"/>',
  ridge_beam: '<path d="M3 26L24 8L45 26"/><rect x="21.500" y="10" width="5" height="9" fill="currentColor"/>',
  attic_truss: '<path d="M3 27L24 5L45 27M3 27H45M13 27V17M35 27V17M16 13H32"/>',
  rafter_tie: '<path d="M3 26L24 6L45 26ZM14 15.500H34"/>',
  site_truss: '<path d="M3 26L24 6L45 26ZM17 26L13.5 16M31 26L34.500 16M17 26L24 6L31 26"/><circle cx="17" cy="26" r="2.500" fill="currentColor"/><circle cx="31" cy="26" r="2.500" fill="currentColor"/><circle cx="24" cy="7" r="2.500" fill="currentColor"/>',
  gable: '<path d="M4 22L12 6H44L36 22ZM4 22V31H36V22M36 22L44 6M36 31L44 22V6"/>',
  hip: '<path d="M4 22L16 7H32L44 22ZM16 7L12 22M32 7L36 22M4 22V31H44V22"/>',
  mono: '<path d="M4 20L36 6H44L12 20ZM4 20V31H36V12M36 31L44 26V6"/>',
  slab: '<path d="M4 14H44V20H4ZM8 20V26H14V20M34 20V26H40V20M12 14V4M36 14V4"/>',
  basement: '<path d="M4 12H44M8 12V36M40 12V36M8 34H40M2 18H8M40 34H46M12 12V4M36 12V4M34 34V22H40"/>',
  crawl: '<path d="M4 12H44M4 16H44M8 16V28M40 16V28M2 28H46M12 12V4M36 12V4"/>',
  straight: '<path d="M4 28H11V23H18V18H25V13H32V8H44"/>',
  quarter: '<path d="M6 8H30V20H6ZM12 8V20M18 8V20M24 8V20M30 8H42V20H30M30 24H42M30 28H42M30 20V30H42V20"/>',
  halfLanding: '<path d="M6 6H16V30H6ZM16 6H42V16H16ZM16 20H42V30H16ZM23 6V16M30 6V16M37 6V16M23 20V30M30 20V30M37 20V30"/>',
  halfWinder: '<path d="M6 6H16V30H6ZM16 6H42V16H16ZM16 20H42V30H16ZM29 6V16M36 6V16M29 20V30M36 20V30M16 18L6 6M16 18L6 14M16 18L6 22M16 18L6 30"/>',
  winder: '<path d="M6 8H42V20H6ZM12 8V20M18 8V20M24 8V20M30 20V8M30 20L36 8M30 20L42 13M30 24H42M30 28H42M30 20V30H42V20"/>',
  x: '<path d="M6 6H42V26H6Z"/><path d="M6 16H42" stroke-width="3"/>',
  y: '<path d="M6 6H42V26H6Z"/><path d="M24 6V26" stroke-width="3"/>',
};
