// The Budget tab: the whole project in one table. The shell comes from the shopping list; every other post is a field
// with, where a public source gives one, a suggestion (analysis/budget.js, rules/budget.yaml).
import { budget } from '../analysis/budget.js';
import { esc } from '../output/svgkit.js';
import { t } from './i18n.js';

const kr = (x) => `${Math.round(x).toLocaleString('sv-SE')} kr`;
const field = (key, value, label, hint = '', extra = '') => `<input type="number" min="0" step="any" inputmode="decimal" data-b="${esc(key)}" value="${value ?? ''}" placeholder="${esc(hint)}" aria-label="${esc(label)}" ${extra}>`;

/** @param {any} b budget() @param {any} project @param {any} rules */
export function budgetHtml(b, project, rules) {
  const R = rules.budget, mine = project.budget ?? {}, posts = mine.posts ?? {};
  const row = (r) => {
    const name = t(r.name), off = r.state === 'off', u = posts[r.id] ?? {};
    const input = r.kind === 'hours'
      ? `${field(`${r.id}.hours`, u.hours, `${name}: ${t('hours')}`, t('hours'), off ? 'disabled' : '')} × ${field(`${r.id}.rate`, u.rate, `${name}: ${t('kr an hour')}`, String(r.rate), off ? 'disabled' : '')}`
      : field(`${r.id}.amount`, u.amount, name, r.suggestion === null ? '' : String(Math.round(r.suggestion)), off ? 'disabled' : '');
    const state = off ? t('not needed') : r.state === 'empty' ? `<span class="fail">${t('not filled in')}</span>` : `${kr(r.amount)}${r.state === 'suggested' ? ` <span class="verify" title="${esc(t('suggestion, not a quote'))}">*</span>` : ''}`;
    return `<tr class="${r.state}"><th scope="row">${esc(name)}${r.note ? `<span class="place">${esc(t(r.note))}</span>` : ''}${r.source ? `<span class="place">${t('Source')}: ${esc(t(r.source))}</span>` : ''}</th><td class="in">${input}</td><td class="n">${state}</td>
      <td><label class="off"><input type="checkbox" data-b="${esc(r.id)}.off" ${off ? 'checked' : ''} aria-label="${esc(name)}: ${esc(t('not needed'))}"> ${t('not needed')}</label></td></tr>`;
  };
  const own = b.own.map((o) => `<tr><th scope="row"><input type="text" data-b="own.${esc(o.id)}.name" value="${esc(o.name)}" aria-label="${esc(t('Name of your post'))}" placeholder="${esc(t('Name of your post'))}"></th><td class="in">${field(`own.${o.id}.amount`, o.amount, o.name || t('Amount'))}</td><td class="n">${o.amount === null ? `<span class="fail">${t('not filled in')}</span>` : kr(o.amount)}</td><td><button type="button" class="danger" data-drop="${esc(o.id)}" aria-label="${esc(`${t('Delete')} ${o.name}`)}">${t('Delete')}</button></td></tr>`);
  const group = (id) => `<tr class="head"><th colspan="4" scope="colgroup">${esc(t(R.groups[id]))}</th></tr>${id === 'build' ? `<tr><th scope="row">${t('Material of the shell')}<span class="place">${t('timber, sheets, insulation, slab, roof, windows and doors: from the shopping list')}</span></th><td></td><td class="n">${kr(b.shell)}</td><td></td></tr>` : ''}${b.rows.filter((r) => r.group === id).map(row).join('')}`;
  const open = [b.empty ? t('{n} posts are not filled in: the real total is higher.', { n: b.empty }) : '', b.suggested ? t('{n} amounts are suggestions (*).', { n: b.suggested }) : ''].filter(Boolean).join(' ');
  return `<div class="budget-total" role="status"><strong>${t('Whole project')}: ${kr(b.total)}</strong> <span>${b.area ? `${kr(b.total / b.area)} / m² · ${b.area.toFixed(0)} m²` : ''}</span><p>${open || t('Every post is filled in.')}</p></div>
    <table class="budget"><thead><tr><th>${t('Post')}</th><th>${t('Your amount (kr)')}</th><th>${t('In the total')}</th><th></th></tr></thead><tbody>${Object.keys(R.groups).map(group).join('')}
      <tr class="head"><th colspan="4" scope="colgroup">${t('Your own posts')}</th></tr>${own.join('')}
      <tr><td colspan="4"><button type="button" id="budget-add">${t('+ post')}</button></td></tr>
      <tr><th scope="row">${esc(t(R.contingency.name))} (%)<span class="place">${esc(t(R.contingency.note))}</span></th><td class="in">${field('contingency', mine.contingency, t(R.contingency.name), '0', 'max="100"')}</td><td class="n">${kr(b.contingency)}</td><td></td></tr>
      <tr class="total"><th scope="row">${t('Whole project')}</th><td></td><td class="n">${kr(b.total)}</td><td></td></tr></tbody></table>
    ${b.turnkey ? `<p>${t('To compare: a house contract (turnkey) of this size is about {a}, without groundwork, connections, fees and plot. Your shell, labour and interior together are now {b}.', { a: kr(b.turnkey), b: kr(b.house) })} <span class="small">${t('Source')}: ${esc(t(R.turnkey.source))}.</span></p>` : ''}
    <p class="small">${t('A first estimate, no quote. * = a suggestion from a public source (rules/budget.yaml), an average or a model for a house of 120 m²: ask for quotes. The amounts are saved in the project and go along with a share link.')}</p>`;
}

/** Put one edit in the project. @param {any} project @param {string} key @param {any} value null: empty */
export function setBudget(project, key, value) {
  const B = (project.budget ??= {}), at = key.split('.');
  if (key === 'contingency') { if (value === null) delete B.contingency; else B.contingency = value; return; }
  if (at[0] === 'own') { const o = (B.own ?? []).find((x) => x.id === at[1]); if (o) o[at[2]] = value; return; }
  const post = ((B.posts ??= {})[at[0]] ??= {});
  if (value === null || value === false) delete post[at[1]]; else post[at[1]] = value;
  if (!Object.keys(post).length) delete B.posts[at[0]];
}

export class BudgetTab {
  /** @param {HTMLElement} host @param {{ project: () => any, brief: () => any, rules: any, change: () => void, saved: () => void }} o */
  constructor(host, o) {
    this.host = host; this.o = o;
    host.addEventListener('change', (e) => this.edit(/** @type {HTMLInputElement} */ (e.target)));
    host.addEventListener('click', (e) => this.click(/** @type {HTMLElement} */ (e.target)));
  }

  render() {
    const p = this.o.project(), at = /** @type {HTMLElement | null} */ (document.activeElement)?.dataset?.b;
    this.host.innerHTML = budgetHtml(budget(p, this.o.brief(), this.o.rules), p, this.o.rules);
    if (at) /** @type {HTMLElement | null} */ (this.host.querySelector(`[data-b="${CSS.escape(at)}"]`))?.focus();
  }

  edit(input) {
    const key = input.dataset.b;
    if (!key) return;
    if (!input.validity.valid) { input.setAttribute('aria-invalid', 'true'); input.reportValidity(); return; }
    this.put(() => setBudget(this.o.project(), key, input.type === 'checkbox' ? input.checked : input.type === 'text' ? input.value : input.value === '' ? null : Number(input.value)));
  }

  click(target) {
    const drop = target.closest('[data-drop]')?.getAttribute('data-drop');
    if (drop) { this.put(() => { const B = this.o.project().budget; B.own = B.own.filter((x) => x.id !== drop); }); return; }
    if (!target.closest('#budget-add')) return;
    const own = this.o.project().budget?.own ?? [], id = `p${1 + Math.max(0, ...own.map((x) => Number(String(x.id).slice(1)) || 0))}`;
    this.put(() => { const B = (this.o.project().budget ??= {}); B.own = [...own, { id, name: '', amount: null }]; });
    /** @type {HTMLElement | null} */ (this.host.querySelector(`[data-b="own.${id}.name"]`))?.focus();
  }

  /** The building stays the same: save and draw, no new run. */
  put(edit) { this.o.change(); edit(); this.o.saved(); this.refresh(); }

  /** New results in the same table: a new table would lose the focus after Tab, and a click that ended the typing. */
  refresh() {
    const p = this.o.project(), next = document.createElement('div');
    next.innerHTML = budgetHtml(budget(p, this.o.brief(), this.o.rules), p, this.o.rules);
    const all = (root, q) => /** @type {any[]} */ ([...root.querySelectorAll(q)]), keys = (root) => all(root, '[data-b]').map((x) => x.dataset.b).join();
    if (keys(next) !== keys(this.host)) { this.render(); return; }
    const pairs = (q) => { const b = all(next, q); return all(this.host, q).map((x, i) => [x, b[i]]); };
    for (const [x, y] of pairs('.budget-total, .budget td.n, .budget-total ~ p')) x.innerHTML = y.innerHTML;
    for (const [x, y] of pairs('.budget tr')) x.className = y.className;
    for (const [x, y] of pairs('[data-b], [data-drop]')) { x.disabled = y.disabled; x.setAttribute('aria-label', y.getAttribute('aria-label')); x.removeAttribute('aria-invalid'); }
  }
}
