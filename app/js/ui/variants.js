// The projects in this browser: the bar over the views (name, which one is open, make a variant) and the Compare tab, with
// every variant side by side: size, cost, energy, errors.
import { budget } from '../analysis/budget.js';
import { projectName } from '../core/project.js';
import { uncounted } from '../analysis/carbon.js';
import { digitsOver } from '../core/rounding.js';
import { esc } from '../output/svgkit.js';
import { freeName } from './store.js';
import { t, tm } from './i18n.js';
import { host } from './common/host.js';

const kr = (x) => `${Math.round(x).toLocaleString('sv-SE')} kr`;
/** The decimals of the primary energy number beside its limit. */
const energyDigits = (e) => (e.limit == null ? 0 : digitsOver(e.EP, e.limit, 0));
const STRUCTURES = () => ({ trusses: t('trusses (takstolar)'), ridge_beam: t('rafters on a ridge beam (limträ)'), rafter_tie: t('rafter pairs with the floor or ceiling as tie (sparrtak)'), attic_truss: t('attic trusses with a room (vindsstolar)'), site_truss: t('site-built trusses, plywood gussets (egenbyggda)') });

export class Variants {
  /**
   * @param {{ bar: HTMLElement, tab: HTMLElement, store: import('./store.js').Store, trial: import('./trial.js').Trial, rules: any, inCloud: (id: string) => boolean, project: () => any,
   *   change: () => void, saved: () => void, open: (id: string) => void, compare: () => void, full: (e: unknown) => void, freed: () => void }} o
   */
  constructor(o) {
    this.o = o; this.turn = 0;
    this.name = /** @type {HTMLInputElement} */ (o.bar.querySelector('#project-name')); this.pick = /** @type {HTMLSelectElement} */ (o.bar.querySelector('#variant'));
    this.name.addEventListener('change', () => {
      const v = this.name.value.trim();
      if (!v) { this.render(); return; }          // a project always has a name (its files are named after it)
      o.change(); o.project().name = v; o.saved(); this.render();
    });
    this.pick.addEventListener('change', () => o.open(this.pick.value));
    o.bar.querySelector('#variant-copy')?.addEventListener('click', () => this.copy(o.project()));
    o.bar.querySelector('#variant-compare')?.addEventListener('click', () => o.compare());
    o.tab.addEventListener('click', (e) => this.click(/** @type {HTMLElement} */ (e.target).closest('button')));
  }

  label(p) { return projectName(p.name, t); }

  render() {
    const list = this.o.store.list(), now = this.o.project();
    if (document.activeElement !== this.name || this.name.value.trim() === '') this.name.value = this.label(now);
    /** @type {HTMLElement} */ (this.pick.closest('label')).hidden = list.length < 2;
    this.pick.innerHTML = list.map((v) => `<option value="${esc(v.id)}" ${v.id === this.o.store.id ? 'selected' : ''}>${esc(this.label(v.id === this.o.store.id ? now : v.project))}</option>`).join('');
    const c = this.o.bar.querySelector('#variant-compare');
    if (c) (c.querySelector('span') ?? c).textContent = `${t('Compare')} (${Math.max(1, list.length)})`;
  }

  /** A copy beside the project, opened to change it. @param {any} project @returns {boolean} false: this browser has no room for it */
  copy(project) {
    const p = structuredClone(project);
    p.name = freeName(this.label(project), this.o.store.list().map((v) => this.label(v.project)));
    let id;
    try { id = this.o.store.add(p); } catch (e) { this.o.full(e); return false; }
    this.o.open(id); return true;
  }

  click(b) {
    if (!b?.dataset.v) return;
    const { store } = this.o, id = b.dataset.v, d = store.get(id);
    if (!d) return;
    if (b.dataset.do === 'open') this.o.open(id);
    else if (b.dataset.do === 'copy') this.copy(d.project);
    else if (confirm(this.o.inCloud(id) ? t('Take "{name}" off this list? Its file stays in Nextcloud.', { name: this.label(d.project) }) : t('Delete the variant "{name}"? This cannot be undone.', { name: this.label(d.project) }))) { store.remove(id); this.o.freed(); this.render(); this.compare(); }
  }

  /** The Compare tab: a column per variant; the numbers of the others come from a run on the side. */
  async compare() {
    const turn = ++this.turn, { store, tab, trial, rules } = this.o, list = store.list();
    if (!tab.querySelector('table')) tab.innerHTML = `<p>${t('Calculating the variants …')}</p>`;
    const cols = await Promise.all(list.map(async (v) => { const b = await trial.brief(v.project).catch(() => null); return { ...v, b, sum: b ? budget(v.project, b, rules) : null }; }));
    if (turn !== this.turn) return;
    tab.innerHTML = this.table(cols);
  }

  table(cols) {
    const { rules, store } = this.o, base = cols.find((c) => c.id === store.id) ?? cols[0];
    const diff = (c, get, unit) => { if (c === base || !c.b || !base?.b) return ''; const d = (get(c) ?? NaN) - (get(base) ?? NaN); return Number.isFinite(d) && Math.abs(d) >= 0.5 ? `<span class="place">${d > 0 ? '+' : '−'}${Math.abs(Math.round(d)).toLocaleString('sv-SE')} ${unit}</span>` : ''; };
    const line = (name, cell) => `<tr><th scope="row">${name}</th>${cols.map((c) => `<td class="${c === base ? 'open' : ''}">${c.b ? cell(c) : '–'}</td>`).join('')}</tr>`;
    const num = (name, get, show, unit) => line(name, (c) => (get(c) == null ? '–' : `${show(get(c))}${diff(c, get, unit)}`));
    const B = (c) => c.project.building, storeys = (c) => { const U = B(c).storeys?.[0]; return !U ? t('one storey') : U.wallHeight <= rules.framing.house.storey.knee_wall_max_mm ? t('storey and a half (1½)') : t('two storeys'); };
    const count = (n, word, cls) => `<span class="${n ? cls : 'ok'}">${n} ${word}</span>`;
    // a difference only where both count the same materials
    const climate = (c) => {
      const C = c.b.carbon, O = base?.b?.carbon; if (!C) return '–';
      const { here, there } = c === base || !O ? { here: [], there: [] } : uncounted(C, O), names = (list) => esc(list.map((n) => (t(n) === n ? tm(n) : t(n))).join(', '));
      const why = [here.length ? t('not counted here: {names}', { names: names(here) }) : '', there.length ? t('not counted in the open one: {names}', { names: names(there) }) : ''].filter(Boolean).join('; ');
      return `${Math.round(C.total).toLocaleString('sv-SE')} kg${why ? `<span class="place">${t('not to compare')}: ${why}</span>` : diff(c, (x) => x.b.carbon?.total, 'kg')}`;
    };
    return `<p>${t('The differences are against the variant that is open. Make a variant to try something without losing this one.')}</p>
      <table class="compare"><thead><tr><th></th>${cols.map((c) => `<th scope="col" class="${c === base ? 'open' : ''}">${esc(this.label(c.project))}${c === base ? `<span class="place">${t('open now')}</span>` : ''}</th>`).join('')}</tr></thead><tbody>
      ${num(t('Floor area'), (c) => c.b.area, (x) => `${x.toFixed(0)} m²`, 'm²')}
      ${line(t('Storeys'), storeys)}
      ${line(t('Roof'), (c) => `${B(c).roof.pitch}° · ${esc(t(String(B(c).roof.covering ?? 'shingles').replace(/_/g, ' ')))}${c.project.kind === 'house' ? `<span class="place">${esc(STRUCTURES()[B(c).roof.structure ?? 'trusses'] ?? '')}</span>` : ''}`)}
      ${line(t('Exterior walls'), (c) => esc(t(rules.buildUps[B(c).buildUps?.exterior]?.name ?? '–')))}
      ${line(t('Site'), (c) => `${esc(c.project.site.municipality ?? '–')}<span class="place">sk ${esc(c.project.site.snowLoad)}</span>`)}
      ${num(t('Material of the shell'), (c) => c.b.material, kr, 'kr')}
      ${num(t('The same per m²'), (c) => (c.b.area ? c.b.material / c.b.area : null), (x) => `${kr(x)} / m²`, 'kr')}
      ${line(t('Whole project'), (c) => `${kr(c.sum.total)}${diff(c, (x) => x.sum.total, 'kr')}${c.sum.empty ? `<span class="place">${t('{n} posts not filled in', { n: c.sum.empty })}</span>` : ''}`)}
      ${line(t('Primary energy number'), (c) => (c.b.energy ? `<span class="${c.b.energy.limit == null || c.b.energy.EP <= c.b.energy.limit ? 'ok' : 'fail'}">${c.b.energy.EP.toFixed(energyDigits(c.b.energy))}</span> kWh/m²${c.b.energy.limit == null ? '' : ` (≤ ${c.b.energy.limit.toFixed(energyDigits(c.b.energy))})`}` : '–'))}
      ${num(t('Bought energy per year'), (c) => c.b.energy?.bought, (x) => `${Math.round(x).toLocaleString('sv-SE')} kWh`, 'kWh')}
      ${line(t('Climate impact of the materials (CO₂e)'), climate)}
      ${line(t('The same per m²'), (c) => (c.b.carbon?.perM2 == null ? '–' : `${Math.round(c.b.carbon.perM2)} kg / m²<span class="place">${t('covers {n} % of the known mass', { n: Math.floor(c.b.carbon.covered * 100) })}</span>`))}
      ${line(t('Checks'), (c) => `${count(c.b.errors, t('errors'), 'fail')}, ${c.b.warnings} ${t('warnings')}`)}
      <tr><th></th>${cols.map((c) => `<td class="${c === base ? 'open' : ''}"><div class="actions">${c.id === store.id ? '' : `<button type="button" data-do="open" data-v="${esc(c.id)}">${t('Open')}</button>`}<button type="button" data-do="copy" data-v="${esc(c.id)}">${t('Copy')}</button>${c.id === store.id ? '' : `<button type="button" class="danger" data-do="delete" data-v="${esc(c.id)}">${t('Delete')}</button>`}</div></td>`).join('')}</tr></tbody></table>
      <p class="small">${host ? t('Every variant is a file in Nextcloud. This list has the ones that were opened in this browser.') : t('The variants are kept in this browser only. Save a project to a file to keep it safe or to move it to another computer.')}</p>`;
  }
}
