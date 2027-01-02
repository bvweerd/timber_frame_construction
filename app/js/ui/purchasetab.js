// The tabs with what to buy and saw: the parts list, the cutting plan and the shopping list, each with a CSV; the prices of
// the user's own suppliers beside those of the catalogue, and the boards the user has (project.purchase, analysis/purchase.js).
import { purchaseState } from '../analysis/purchase.js';
import { deliveries } from '../analysis/deliveries.js';
import { csv, shoppingRows, partsRows, cuttingRows } from '../output/csv.js';
import { partsTable, cuttingTable, shoppingTable, deliveriesTable } from '../output/tables.js';
import { esc } from '../output/svgkit.js';
import { download } from './common/shell.js';
import { fileName } from './common/cloud.js';
import { t, tm } from './i18n.js';

const kr = (x) => `${Math.round(x).toLocaleString('sv-SE')} kr`;
const ROWS = { shopping: shoppingRows, cutting: cuttingRows, parts: partsRows };
const at = 'price supplier stock'.split(' ');

/** Put one edit in the project; an empty price is that of the catalogue again. @param {any} project @param {'price' | 'supplier' | 'stock'} kind @param {string} key @param {any} value */
export function setPurchase(project, kind, key, value) {
  const P = (project.purchase ??= {});
  if (kind === 'stock') { const [id, field] = key.split('.'), s = (P.stock ?? []).find((x) => x.id === id); if (s) s[field] = value; return; }
  const prices = (P.prices ??= {});
  if (kind === 'supplier') { if (prices[key]) prices[key].note = value; return; }
  if (value === null) delete prices[key]; else prices[key] = { ...prices[key], price: value };
}

export class PurchaseTabs {
  /**
   * @param {{ shopping: HTMLElement, cutting: HTMLElement, parts: HTMLElement }} hosts
   * @param {{ project: () => any, res: () => any, rules: any, cat: any, lang: string, ready: () => Promise<void>, change: () => void, later: () => void }} o
   */
  constructor(hosts, o) {
    this.hosts = hosts; this.o = o;
    /** Tabs whose new result waits until a field is no longer typed in. @type {Map<HTMLElement, () => void>} */ this.waiting = new Map();
    for (const [name, host] of Object.entries(hosts)) {
      host.addEventListener('change', (e) => this.edit(/** @type {HTMLInputElement} */ (e.target)));
      host.addEventListener('click', (e) => this.click(/** @type {HTMLElement} */ (e.target), name));
      host.addEventListener('focusout', () => setTimeout(() => { const next = this.waiting.get(host); if (next) { this.waiting.delete(host); next(); } }));
    }
  }

  /**
   * Draw a tab and give the focus back to the field that had it. A result that comes while a field is half typed waits
   * until that field is left: a new field would lose the figures. @param {HTMLElement} host @param {() => string} make
   */
  draw(host, make) {
    const typed = /** @type {HTMLInputElement} */ (document.activeElement);
    if (host.contains(typed) && typed.tagName === 'INPUT' && (typed.value !== typed.defaultValue || typed.validity.badInput)) { this.waiting.set(host, () => this.draw(host, make)); return; }
    this.waiting.delete(host);
    const html = make();
    const had = /** @type {HTMLElement | null} */ (host.contains(document.activeElement) ? document.activeElement : null), k = had && at.find((x) => had.dataset[x]);
    host.innerHTML = html;
    if (k) /** @type {HTMLElement | null} */ (host.querySelector(`[data-${k}="${CSS.escape(had.dataset[k] ?? '')}"]`))?.focus({ preventScroll: true });
  }

  button() { return `<button type="button" data-csv>${t('Download as CSV')}</button>`; }

  parts() { this.draw(this.hosts.parts, () => `<div class="purchase">${this.button()}</div>${partsTable(this.o.res(), t)}`); }

  cutting() {
    this.draw(this.hosts.cutting, () => { const res = this.o.res(); return `<div class="purchase">${this.button()}</div>${cuttingTable(res, t)}${this.stock(res)}`; });
  }

  shopping() { this.draw(this.hosts.shopping, () => this.shoppingHtml()); }

  shoppingHtml() {
    const res = this.o.res(), S = purchaseState(res), prices = res.project.purchase?.prices ?? {};
    const share = (x) => `${S.total ? Math.round((x / S.total) * 100) : 0} %`;
    const unused = S.unused.length ? `<details class="delivery" open><summary>${t('Your prices that fit nothing in this design now')} (${S.unused.length})</summary><p class="small">${t('They are kept: they count again when the same article or pack size comes back.')}</p><ul>${S.unused.map((k) => `<li>${esc(k.replaceAll('|', ' · '))}: ${esc(prices[k].price)} kr ${esc(prices[k].note ?? '')} <button type="button" data-drop-price="${esc(k)}" aria-label="${esc(`${t('Delete')} ${k.replaceAll('|', ' ')}`)}">${t('Delete')}</button></li>`).join('')}</ul></details>` : '';
    return `<div class="purchase">${this.button()}<p role="status">${t('Your own prices: {own} ({share}). Still indicative: {rest} ({restShare}).', { own: kr(S.own), share: share(S.own), rest: kr(S.indicative), restShare: share(S.indicative) })}</p></div>`
      + `<p class="small">${t('Fill in what your supplier asks, incl. VAT; the total, the budget and the comparison count with it. An empty field is the price of the catalogue.')}</p>${unused}`
      + shoppingTable(res, t, tm) + deliveriesTable(res, deliveries(res, this.o.rules.deliveries, this.o.cat), t, tm);
  }

  /** The boards the user has. @param {any} res */
  stock(res) {
    const list = res.project.purchase?.stock ?? [], used = new Map(purchaseState(res).stock.map((s) => [s.id, s.used])), name = (g, s) => `${tm(res.model.groups[g]?.name ?? g)} ${s.replace('x', ' × ')}`;
    const sections = res.cutting.sections.filter((s) => !this.o.cat.group(s.group)?.rip_lanes).map((s) => [`${s.group}|${s.section}`, name(s.group, s.section)]);
    const field = (s, k, label, max) => `<input type="number" min="1" max="${max}" step="1" inputmode="numeric" data-stock="${esc(s.id)}.${k}" value="${esc(s[k] ?? '')}" aria-label="${esc(label)}">`;
    const row = (s) => { const now = `${s.group}|${s.section}`, all = sections.some(([k]) => k === now) ? sections : [[now, name(String(s.group), String(s.section))], ...sections];
      return `<tr><td><select data-stock="${esc(s.id)}.section" aria-label="${esc(t('Section'))}">${all.map(([k, v]) => `<option value="${esc(k)}" ${k === now ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></td><td data-l="mm">${field(s, 'length', `${t('Length')} (mm)`, 20000)}</td><td data-l="×">${field(s, 'count', t('Number'), 9999)}</td><td class="n" data-l="${esc(t('Used'))}">${used.get(s.id) ?? 0}</td><td><button type="button" data-drop-stock="${esc(s.id)}">${t('Delete')}</button></td></tr>`; };
    return `<h3>${t('Timber you already have')}</h3><p class="small">${t('The cutting plan fills these boards first; only the rest is on the shopping list. For the frame use only timber with a stamp of the same strength class, dry and straight.')}</p>`
      + (list.length ? `<table class="stock"><thead><tr><th>${t('Section')}</th><th>${t('Length')} (mm)</th><th>${t('Number')}</th><th>${t('Used')}</th><th></th></tr></thead><tbody>${list.map(row).join('')}</tbody></table>` : '')
      + (sections.length ? `<button type="button" data-add-stock="${esc(sections[0][0])}">${t('+ boards')}</button>` : '');
  }

  /** @param {HTMLInputElement} input */
  edit(input) {
    const kind = /** @type {'price' | 'supplier' | 'stock' | undefined} */ (at.find((k) => input.dataset[k] !== undefined));
    if (!kind) return;
    if (!input.validity.valid) { input.setAttribute('aria-invalid', 'true'); input.reportValidity(); return; }
    const key = input.dataset[kind] ?? '';
    input.defaultValue = input.value;   // no longer half typed
    this.put((p) => {
      if (kind === 'stock' && key.endsWith('.section')) { const [group, section] = input.value.split('|'), id = key.split('.')[0]; setPurchase(p, 'stock', `${id}.group`, group); setPurchase(p, 'stock', `${id}.section`, section); return; }
      setPurchase(p, kind, key, input.type === 'text' ? input.value : input.value === '' ? null : Number(input.value));
    });
  }

  /** @param {HTMLElement} target @param {string} name the tab */
  async click(target, name) {
    const b = target.closest('button');
    if (!b) return;
    if (b.dataset.csv !== undefined) {
      await this.o.ready();
      download(fileName(this.o.project().name, `-${name}.csv`), csv(ROWS[name](this.o.res(), t, tm), this.o.lang), 'text/csv;charset=utf-8');
    } else if (b.dataset.dropPrice !== undefined) this.put((p) => setPurchase(p, 'price', b.dataset.dropPrice ?? '', null));
    else if (b.dataset.dropStock !== undefined) this.put((p) => { p.purchase.stock = p.purchase.stock.filter((s) => s.id !== b.dataset.dropStock); });
    else if (b.dataset.addStock !== undefined) this.put((p) => {
      const P = (p.purchase ??= {}), list = P.stock ?? [], [group, section] = b.dataset.addStock.split('|');
      P.stock = [...list, { id: `s${1 + Math.max(0, ...list.map((x) => Number(String(x.id).slice(1)) || 0))}`, group, section, length: 3000, count: 1 }];
    });
  }

  /** A price or a board changes what is bought: a new run, a moment later, so that Tab has reached the next field. @param {(p: any) => void} edit */
  put(edit) { this.o.change(); edit(this.o.project()); this.o.later(); }
}
