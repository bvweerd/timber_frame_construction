// The Building site tab: ticking off what is ordered, delivered, sawn and built, with one hand on a phone. The figures and
// the rules (what a tick is kept under, what changed with the design) are in analysis/progress.js; here is the HTML and the
// taps. A tick saves the project and patches the page in place, without a new run.
import { sitePlan, siteProgress, setGoods, setNote, setStage, setSawn, setDone, setDate, accept, drop } from '../analysis/progress.js';
import { esc, sec } from '../output/svgkit.js';
import { t, tm, language } from './i18n.js';

const LOCALE = { en: 'en-GB', sv: 'sv-SE', nl: 'nl-NL' };
/** A date (YYYY-MM-DD) as it is written in the language of the page. @param {string} at @param {string} lang */
export const dateText = (at, lang) => { const [y, m, d] = at.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(LOCALE[lang] ?? LOCALE.en, { day: 'numeric', month: 'short', year: 'numeric' }); };
/** Today where the user is, not in Greenwich. */
const today = () => { const d = new Date(), two = (x) => String(x).padStart(2, '0'); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
/** A building step as a title and the rest: "Walls: build each wall flat …". @param {string} s */
function halves(s) { const i = s.indexOf(': '), cut = i > 0 && i < 140 ? i : s.search(/[,.–(]/), at = cut > 0 ? cut : s.length; return [s.slice(0, at).trim(), s.slice(at).replace(/^[:,.–]?\s*/, '')]; }

/**
 * What the view needs beside the figures: the names in the language, the folds that are open, the filter, the rows ticked
 * since the filter was set (they stay until it is set again, so nothing jumps away under the thumb), the notes and dates being written.
 * @typedef {{ name: (s: string) => string, group: (id: string) => string, lang: string, open: Set<string>, only: boolean, kept: Set<string>, writing: Set<string> }} View
 */
const bar = (x) => `<span class="use" aria-hidden="true"><span style="width:${x.total ? Math.round((x.done / x.total) * 100) : 0}%"></span></span>`;
const timberName = (x, v) => `${sec(x.section)} ${v.group(x.group)}`;
const warn = (text, act, label) => `<p class="msg warning"><span>${text}</span> <button type="button" data-act="${act}">${label}</button></p>`;

function goodsRow(l, v) {
  const id = `goods:${l.key}`, name = l.timber ? timberName(l.timber, v) : v.name(l.name), buy = l.timber ? `${l.need} × ${l.timber.length} mm` : v.name(l.buy), full = l.timber ? `${name} ${l.timber.length} mm` : name;
  const pick = (state, label) => `<button type="button" data-act="${state}" aria-pressed="${l.state === state}" aria-label="${esc(`${label}: ${full}`)}">${label}</button>`;
  const text = l.state === 'ordered' ? t('Changed since you ticked it: {a} ordered, now {b} needed.', { a: l.have, b: l.need }) : t('Changed since you ticked it: {a} delivered, now {b} needed.', { a: l.have, b: l.need });
  return `<li data-id="${esc(id)}" class="${l.open ? '' : 'ready'}"><div class="what"><b>${esc(name)}</b> <span>${esc(buy)}</span></div>
    <div class="pick" role="group" aria-label="${esc(full)}">${pick('open', t('To order'))}${pick('ordered', t('Ordered'))}${pick('delivered', t('Delivered'))}<button type="button" class="quiet" data-act="note" aria-expanded="${v.writing.has(id) || !!l.note}" aria-label="${esc(`${t('Note')}: ${full}`)}">${t('Note')}</button></div>
    <div class="extra">${l.changed ? warn(text, 'accept', l.state === 'ordered' ? t('Now {n} ordered', { n: l.need }) : t('Now {n} delivered', { n: l.need })) : ''}</div>
    <div class="extra">${v.writing.has(id) || l.note ? `<input type="text" maxlength="200" data-act="note-text" value="${esc(l.note)}" placeholder="${esc(t('supplier, order number, date …'))}" aria-label="${esc(`${t('Note')}: ${full}`)}">` : ''}</div></li>`;
}

function sawRow(r, v) {
  const name = `${v.name(r.name)}, ${r.length} mm`, angle = r.angles.some((x) => Math.abs(x) > 0.05) ? ` · ${r.angles.map((x) => `${Math.abs(x).toFixed(1)}°`).join(' / ')}` : '', rip = r.rip ? ` · ${t('rip to {n} mm', { n: r.rip })}` : '', label = `${t('Pos.')} ${r.pos}: ${name}${rip}`;
  return `<li data-id="${esc(`sawn:${r.key}`)}" class="${r.open ? '' : 'ready'}"><div class="what"><b>${r.pos}. ${esc(v.name(r.name))}</b> <span>${r.length} mm${angle}${rip}</span></div>
    <div class="count" role="group" aria-label="${esc(label)}"><button type="button" data-act="less" aria-label="${esc(`${t('One less')}: ${label}`)}" ${r.done ? '' : 'disabled'}>−</button><input type="number" min="0" step="1" inputmode="numeric" data-act="sawn" value="${r.done}" aria-label="${esc(`${t('Sawn')}: ${label}`)}"><span>/ ${r.need}</span><button type="button" data-act="more" aria-label="${esc(`${t('One more')}: ${label}`)}">+</button><button type="button" data-act="all" aria-label="${esc(`${t('All')}: ${label}`)}" ${r.done === r.need ? 'disabled' : ''}>${t('All')}</button></div>
    <div class="extra">${r.changed ? warn(t('Changed since you ticked it: {a} sawn of the {c} needed then, now {b} needed.', { a: r.done, b: r.need, c: r.was }), 'accept', t('Seen: {n} needed', { n: r.need })) : r.done > r.need ? `<p class="small">${t('{n} more than needed', { n: r.done - r.need })}</p>` : ''}</div></li>`;
}

/** A wall frame or a step: a box to tick, and the date behind it. */
function doneRow(kind, r, v, title, about, changed) {
  const id = `${kind}:${r.key}`, write = v.writing.has(id);
  const date = !r.done ? '' : write ? `<input type="date" data-act="date" value="${r.at}" aria-label="${esc(`${t('Date')}: ${title}`)}">`
    : `<button type="button" class="quiet" data-act="when" aria-label="${esc(`${t('Date')}: ${title}, ${r.at ? dateText(r.at, v.lang) : t('no date')}`)}">${r.at ? dateText(r.at, v.lang) : t('Date')}</button>`;
  return `<li data-id="${esc(id)}" class="${r.open ? '' : 'ready'}"><div class="done"><label><input type="checkbox" data-act="done" ${r.done ? 'checked' : ''}> <b>${esc(title)}</b></label>${date}</div>
    <div class="extra">${r.changed ? warn(changed, 'accept', t('It is right as built')) : ''}</div>${about}</li>`;
}
const wallRow = (w, v) => doneRow('walls', w, v, v.name(w.name), `<p class="small">${w.kg} kg · ${t('people to raise it: {n}', { n: w.people })}</p>`,
  w.was && w.was !== w.n ? t('Changed since you ticked it: {a} parts then, {b} now.', { a: w.was, b: w.n }) : t('Changed since you ticked it: as many parts, but other sizes or places.'));
function stepRow(s, v) {
  const [title, rest] = halves(v.name(s.text)), id = `how:${s.key}`;
  return doneRow('steps', s, v, title, rest ? `<details class="how" data-fold="${esc(id)}" ${v.open.has(id) ? 'open' : ''}><summary>${t('How')}<span class="sr">: ${esc(title)}</span></summary><p>${esc(rest)}</p></details>` : '', t('Changed since you ticked it: read the description again.'));
}

function goneRow(g, v) {
  const name = g.timber ? `${timberName(g.timber, v)} ${g.timber.length} mm${g.kind === 'sawn' ? `, ${v.name(g.name)}` : ''}` : v.name(g.name), stage = g.stage ? ` (${t(g.stage)})` : '';
  const what = g.state === 'ordered' ? t('{n} ordered', { n: g.n }) : g.state === 'delivered' ? t('{n} delivered', { n: g.n }) : g.state === 'sawn' ? t('{n} sawn', { n: g.n }) : g.state === 'done' ? (g.at ? t('done on {d}', { d: dateText(g.at, v.lang) }) : t('Done')) : t('Note');
  return `<li data-id="${esc(`gone:${g.kind}:${g.key}`)}"><div class="what"><b>${esc(name)}${esc(stage)}</b> <span>${what}${g.note ? ` · ${esc(g.note)}` : ''}</span></div><button type="button" class="danger" data-act="drop" aria-label="${esc(`${t('Take off the list')}: ${name}`)}">${t('Take off the list')}</button></li>`;
}

/** The whole tab. @param {ReturnType<typeof siteProgress>} x @param {View} v */
export function siteHtml(x, v) {
  const show = (rows, kind) => rows.filter((r) => !v.only || r.open || v.kept.has(`${kind}:${r.key}`));
  const list = (rows, kind, row) => { const some = show(rows, kind); return some.length ? `<ul class="ticks">${some.map((r) => row(r, v)).join('')}</ul>` : `<p class="small">${t('Nothing open here.')}</p>`; };
  const fold = (id, title, sum, changed, body) => `<details class="fold" data-fold="${esc(id)}" ${v.open.has(id) ? 'open' : ''}><summary><b>${esc(title)}</b><span class="sum">${changed ? `<span class="badge">${t('{n} changed', { n: changed })}</span>` : ''}${sum}</span></summary><div>${v.open.has(id) ? body() : ''}</div></details>`;
  const T = x.totals, total = (label, n) => `<div><dt>${label}</dt><dd>${bar(n)} ${n.done} / ${n.total}</dd></div>`, alert = [x.changed ? t('Changed with the design after you ticked them: {n}.', { n: x.changed }) : '', x.gone.length ? t('Ticked and no longer in the design: {n}.', { n: x.gone.length }) : ''].filter(Boolean).join(' ');
  const next = [x.next.step ? `<li><span>${t('Build')}:</span> <b>${esc(halves(v.name(x.next.step.text))[0])}</b></li>` : '', x.next.order ? `<li><span>${t('Order')}:</span> <b>${esc(t(x.next.order.name))}</b> (${t('lines: {n}', { n: x.next.order.n })})</li>` : '', x.next.coming ? `<li><span>${t('On its way')}:</span> <b>${esc(t(x.next.coming.name))}</b> (${t('lines: {n}', { n: x.next.coming.n })})</li>` : ''].join('');
  // the steps are done and something else is not: that
  const saws = x.totals.sawn.total - x.totals.sawn.done, rest = x.next.step ? '' : [x.next.wall ? `<li><span>${t('Wall frames')}:</span> <b>${esc(v.name(x.next.wall.name))}</b></li>` : '', saws ? `<li><span>${t('Timber to saw')}:</span> <b>${saws}</b></li>` : ''].join('');
  const none = x.next.left ? t('Look at what changed with the design.') : t('Everything is ticked off.');
  const stage = (s, i) => fold(`stage:${s.id}`, `${i + 1}. ${t(s.name)}`, `${bar({ done: s.delivered, total: s.total })} ${t('{a} of {b} delivered, {c} ordered', { a: s.delivered, b: s.total, c: s.ordered })}`, s.changed,
    () => `<p class="small">${esc(t(s.note))}</p><div class="whole" data-stage="${esc(s.id)}"><button type="button" data-act="stage-ordered">${t('All ordered')}</button><button type="button" data-act="stage-delivered">${t('All delivered')}</button></div>${list(s.lines, 'goods', goodsRow)}`);
  const sections = [...new Set(x.saw.map((r) => `${r.group}|${r.section}`))].map((k) => x.saw.filter((r) => `${r.group}|${r.section}` === k));
  const saw = (rows) => { const n = { total: rows.reduce((a, r) => a + r.need, 0), done: rows.reduce((a, r) => a + Math.min(r.done, r.need), 0) }; return fold(`saw:${rows[0].group}|${rows[0].section}`, timberName(rows[0], v), `${bar(n)} ${t('{a} of {b} sawn', { a: n.done, b: n.total })}`, rows.filter((r) => r.changed).length, () => list(rows, 'sawn', sawRow)); };
  const built = (id, title, n, rows, row) => fold(id, title, `${bar(n)} ${t('{a} of {b} done', { a: n.done, b: n.total })}`, rows.filter((r) => r.changed).length, () => list(rows, id, row));
  return `<div class="site"><div class="budget-total"><h3>${t('What comes next')}</h3><ul class="next">${next + rest || `<li>${none}</li>`}</ul>
      <dl class="sums">${total(t('Ordered'), T.ordered)}${total(t('Delivered'), T.delivered)}${total(t('Sawn'), T.sawn)}${total(t('Wall frames'), T.walls)}${total(t('Building steps'), T.steps)}</dl></div>
    <div class="alerts">${alert ? `<p class="msg warning">${alert}</p>` : ''}</div>
    <label class="only"><input type="checkbox" data-act="only" ${v.only ? 'checked' : ''}> ${t('Only what is still open')}</label>
    <div class="lost">${x.gone.length ? `<h3>${t('No longer in the design')}</h3><p class="small">${t('You ticked these and the design changed after that. They stay here until you take them off: something may have to be cancelled, sent back or used elsewhere.')}</p><ul class="ticks">${x.gone.map((g) => goneRow(g, v)).join('')}</ul>` : ''}</div>
    <h3>${t('Work on the site')}</h3>${built('steps', t('Building steps'), T.steps, x.steps, stepRow)}${built('walls', t('Wall frames'), T.walls, x.walls, wallRow)}
    <h3>${t('Goods per building stage')}</h3>${x.stages.map(stage).join('')}
    <h3>${t('Timber to saw')}</h3>${sections.map(saw).join('')}
    <p class="small">${t('What you tick is saved in the project and goes along with undo, the file and a share link. When the design changes, a tick keeps the number it was made for.')}</p></div>`;
}

/** Make `was` equal to `now` and keep the elements: the focus, and a tap that also ended the typing in a field. @param {Element} was @param {Element} now */
function patch(was, now) {
  for (const a of [...was.attributes]) if (!now.hasAttribute(a.name)) was.removeAttribute(a.name);
  for (const a of now.attributes) if (was.getAttribute(a.name) !== a.value) was.setAttribute(a.name, a.value);
  if (was instanceof HTMLInputElement) { was.checked = was.hasAttribute('checked'); if (was.type !== 'checkbox' && was.value !== (was.getAttribute('value') ?? '')) was.value = was.getAttribute('value') ?? ''; return; }
  const a = [...was.childNodes], b = [...now.childNodes];
  if (!was.children.length && !now.children.length) { if (was.textContent !== now.textContent) was.textContent = now.textContent; return; }
  b.forEach((y, i) => {
    const x = a[i];
    if (!x) was.append(y);
    else if (x instanceof Element && y instanceof Element && x.tagName === y.tagName && x.getAttribute('data-id') === y.getAttribute('data-id') && x.getAttribute('type') === y.getAttribute('type')) patch(x, y);
    else if (x instanceof Element || y instanceof Element) x.replaceWith(y);
    else if (x.textContent !== y.textContent) x.textContent = y.textContent;
  });
  for (const x of a.slice(b.length)) x.remove();
}

export class SiteTab {
  /** @param {HTMLElement} host @param {{ project: () => any, res: () => any, current: () => boolean, rules: any, cat: any, change: () => void, saved: () => void, said: (text: string) => void }} o */
  constructor(host, o) {
    this.host = host; this.o = o;
    /** @type {any} the run the plan is made of */ this.res = null;
    /** @type {any} */ this.plan = null; /** @type {any} */ this.now = null;
    const names = new Map(), name = (s) => { if (!names.has(s)) names.set(s, tm(s)); return names.get(s); };
    /** @type {View} */ this.view = { name, group: (id) => name(this.res?.model.groups[id]?.name ?? id), lang: language(), open: new Set(['steps']), only: false, kept: new Set(), writing: new Set() };
    host.addEventListener('click', (e) => { const b = /** @type {HTMLElement} */ (e.target).closest('button[data-act]'); if (b) this.act(/** @type {HTMLElement} */ (b)); });
    host.addEventListener('change', (e) => { const x = /** @type {HTMLElement} */ (e.target); if (x.dataset.act) this.act(x); });
    // a date is typed in parts, each of them a change: the field closes when it is left
    host.addEventListener('focusout', (e) => { const x = /** @type {HTMLElement} */ (e.target), id = x.closest('[data-id]')?.getAttribute('data-id'); if (x.dataset.act === 'date' && id && this.view.writing.delete(id)) this.draw(); });
    // the rows of a stage are made when it opens
    host.addEventListener('toggle', (e) => {
      const d = /** @type {HTMLDetailsElement} */ (e.target), id = d.dataset?.fold;
      if (!id || d.open === this.view.open.has(id)) return;
      if (d.open) this.view.open.add(id); else this.view.open.delete(id);
      this.draw();
    }, true);
  }

  /** The tab is opened, or the design changed. */
  render() { this.view.kept.clear(); this.draw(); }

  draw() {
    // the list of another building may not be ticked in this project: during a run the tab is inert, after a failed one there is no list
    if (!this.o.current()) { if (this.host.inert) return; const p = document.createElement('p'); p.textContent = t('There is no list of this building: it could not be calculated.'); this.host.replaceChildren(p); return; }
    const res = this.o.res();
    if (this.res !== res) { this.res = res; this.plan = sitePlan(res, this.o.rules.deliveries, this.o.cat); }
    this.now = siteProgress(this.plan, this.o.project().progress);
    const next = document.createElement('div');
    next.innerHTML = siteHtml(this.now, this.view);
    const at = /** @type {HTMLElement | null} */ (document.activeElement), row = this.host.contains(at) ? at?.closest('[data-id]')?.getAttribute('data-id') : null;
    const was = this.host.querySelector(':scope > .site');
    if (was) patch(was, /** @type {Element} */ (next.firstElementChild)); else this.host.replaceChildren(...next.childNodes);
    // the button that had the focus is gone: on with the first of its row
    if (row && !this.host.contains(document.activeElement)) /** @type {HTMLElement | null} */ (this.host.querySelector(`[data-id="${CSS.escape(row)}"] :is(button, input)`))?.focus();
  }

  /** A tap or a field that was filled in. @param {HTMLElement} el */
  act(el) {
    if (!this.o.current()) { this.draw(); return; }
    const act = el.dataset.act ?? '', input = /** @type {HTMLInputElement} */ (el), v = this.view, x = this.now;
    if (act === 'only') { v.only = input.checked; v.kept.clear(); this.draw(); return; }
    const stage = el.closest('[data-stage]')?.getAttribute('data-stage');
    if (stage) { this.stage(x.stages.find((s) => s.id === stage), act === 'stage-ordered' ? 'ordered' : 'delivered'); return; }
    const id = el.closest('[data-id]')?.getAttribute('data-id') ?? '', at = id.indexOf(':'), kind = /** @type {any} */ (id.slice(0, at)), key = id.slice(at + 1);
    if (kind === 'gone') { const i = key.indexOf(':'); this.put(id, (p) => drop(p, /** @type {any} */ (key.slice(0, i)), key.slice(i + 1))); return; }
    const rows = kind === 'goods' ? x.stages.flatMap((s) => s.lines) : kind === 'sawn' ? x.saw : x[kind], row = rows?.find((r) => r.key === key);
    if (!row) return;
    if (act === 'note' || act === 'when') {
      if (v.writing.has(id)) v.writing.delete(id); else v.writing.add(id);
      this.draw();
      const field = /** @type {HTMLInputElement | null} */ (this.host.querySelector(`[data-id="${CSS.escape(id)}"] [data-act="${act === 'note' ? 'note-text' : 'date'}"]`)); field?.focus();
      return;
    }
    if ('validity' in input && !input.validity.valid) { input.setAttribute('aria-invalid', 'true'); input.reportValidity(); return; }
    /** @type {Record<string, (p: any) => void>} */
    const edits = {
      open: (p) => setGoods(p, row, 'open'), ordered: (p) => setGoods(p, row, 'ordered'), delivered: (p) => setGoods(p, row, 'delivered'),
      'note-text': (p) => { v.writing.delete(id); setNote(p, row, input.value); },
      less: (p) => setSawn(p, row, row.done - 1), more: (p) => setSawn(p, row, row.done + 1), all: (p) => setSawn(p, row, row.need), sawn: (p) => setSawn(p, row, input.value),
      done: (p) => { v.writing.delete(id); setDone(p, kind, row, input.checked, today(), kind === 'steps' ? halves(v.name(row.text))[0] : row.name); },
      date: (p) => setDate(p, kind, row, input.value),
      accept: (p) => accept(p, kind, row),
    };
    if (act in edits && row.state !== act) this.put(id, edits[act]);
  }

  stage(s, state) {
    let n = 0;
    this.put(s.lines.filter((l) => l.state !== state).map((l) => `goods:${l.key}`), (p) => { n = setStage(p, s.lines, state); });
    this.o.said(state === 'ordered' ? t('Lines ordered: {n}', { n }) : t('Lines delivered: {n}', { n }));
  }

  /** The building stays the same: save and draw, no new run. @param {string | string[]} ids the rows it is about @param {(p: any) => void} edit */
  put(ids, edit) { for (const id of [ids].flat()) this.view.kept.add(id); this.o.change(); edit(this.o.project()); this.o.saved(); this.draw(); }
}
