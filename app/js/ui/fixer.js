// "Solve" in the Checks tab: for every error and warning the app looks, on the side, for a change that makes it go away
// (analysis/fixes.js) and offers it as a button with what it does and costs. A click applies it; Undo takes it back.
import { findFix, fixAll, candidates, templatesFor, messageKey } from '../analysis/fixes.js';
import { brief } from '../analysis/brief.js';
import { fixText } from './fixtext.js';
import { t } from './i18n.js';

const kr = (x) => `${x < 0 ? '−' : '+'}${Math.abs(Math.round(x)).toLocaleString('sv-SE')} kr`;
const el = (tag, cls, text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
const button = (cls, text, act) => { const b = /** @type {HTMLButtonElement} */ (el('button', cls, text)); b.type = 'button'; b.addEventListener('click', act); return b; };

export class Fixer {
  /**
   * @param {HTMLElement} host the Checks tab
   * @param {{ rules: any, trial: import('./trial.js').Trial, apply: (project: any) => void, templates: Record<string, () => any>, names: string[][], open: (key: string, project: any) => void }} o
   *   apply: the user took a fix; open: start a new variant from a template
   */
  constructor(host, o) { this.host = host; this.o = o; this.turn = 0; this.said = null; }

  /** The project changed: a search that still runs is of no use any more. */
  stop() {
    this.turn++; delete document.body.dataset.solving;
    for (const b of this.host.querySelectorAll('button.solve, button.solve-all, button.start-from')) b.remove();   // they hold the project of before the change
  }

  /** Look for the fixes of the messages that are on the screen. @param {any} res */
  async show(res) {
    this.stop();
    const { rules, trial } = this.o, turn = this.turn, stopped = () => turn !== this.turn, project = structuredClone(res.project), before = brief(res), evaluate = (p) => trial.brief(p);
    const bar = el('div', 'fixbar'); bar.setAttribute('role', 'status');
    if (this.said?.project === res.project) bar.append(el('p', 'done', this.said.text));
    this.host.prepend(bar);
    const todo = res.model.messages.map((m, i) => ({ m, li: this.host.querySelector(`[data-m="${i}"]`) })).filter((x) => x.li && x.m.type !== 'info' && candidates(project, x.m, rules).length)
      .sort((a, b) => Number(b.m.type === 'error') - Number(a.m.type === 'error'));
    if (before.errors > 1 && todo.some((x) => x.m.type === 'error')) bar.append(button('solve-all', t('Solve every error the app can solve'), () => this.all(project, before, bar)));
    if (!todo.length) { if (before.errors) this.template(project, bar, evaluate, stopped); return; }
    const busy = el('p', 'small', t('Looking for solutions …')); bar.append(busy);
    document.body.dataset.solving = '1';
    const seen = new Map();
    for (const { m, li } of todo) {
      const k = `${m.type}|${messageKey(m)}`;
      if (!seen.has(k)) seen.set(k, await findFix(project, before, m, rules, evaluate, stopped, this.o.trial.runs));
      if (stopped()) return;
      const f = seen.get(k);
      if (!f) continue;
      const cost = f.brief.material - before.material;
      li.append(' ', button('solve', `${t('Solve')}: ${fixText(f)}${Math.abs(cost) >= 50 ? ` (${kr(cost)}${m.type === 'error' && /^opening\./.test(m.code) ? `, ${t('with the opening itself, now left out')}` : ''})` : ''}`, () => this.take(f.project, [f])));
    }
    if (before.messages.some((m) => m.type === 'error' && !seen.get(`error|${messageKey(m)}`))) await this.template(project, bar, evaluate, stopped);
    if (stopped()) return;
    busy.remove(); delete document.body.dataset.solving;
  }

  take(project, steps, left = '') {
    this.o.apply(project);
    this.said = { project, text: `${t('Changed')}: ${steps.map(fixText).join('; ')}. ${left}${t('Undo takes it back.')}` };
  }

  /** Fix after fix, then one step for Undo. */
  async all(project, before, bar) {
    this.stop();
    const turn = this.turn, stopped = () => turn !== this.turn;
    bar.replaceChildren(el('p', '', t('Looking for solutions …')));
    document.body.dataset.solving = '1';
    const r = await fixAll(project, before, this.o.rules, (p) => this.o.trial.brief(p), stopped, this.o.trial.runs);
    if (stopped()) return;
    delete document.body.dataset.solving;
    if (r.steps.length) { this.take(r.project, r.steps, r.brief.errors ? `${t('{n} errors are left.', { n: r.brief.errors })} ` : ''); return; }
    bar.replaceChildren(el('p', '', t('The app found no change that solves these errors.')));
    await this.template(project, bar, (p) => this.o.trial.brief(p), stopped);
  }

  /** A plan that cannot carry its upper storey: offer the template that can, on the same site, as a new variant. */
  async template(project, bar, evaluate, stopped) {
    for (const key of templatesFor(project, this.o.rules)) {
      const p = { ...this.o.templates[key](), template: key };
      p.site = { ...p.site, ...project.site };
      const b = await evaluate(p).catch(() => null);
      if (stopped()) return;
      if (!b || b.errors) continue;
      bar.append(el('p', '', t('Some errors come from the plan itself, for example a house too deep for its upper floor. This template has no errors on your site; it opens as a new variant and this one stays.')),
        button('start-from', `${t('Start from')}: ${t(this.o.names.find(([k]) => k === key)?.[1] ?? key)}`, () => this.o.open(key, p)));
      return;
    }
  }
}
