// The panel beside the plan: the settings of the whole building (form.js), or the one object that is selected
// (objectpanel.js). It keeps the selection and turns the edits into changes of the project. After an edit the page is
// patched to the new HTML (morph), so the field with the focus, unfolded groups and the scroll position stay.
import { formHtml, storeyKind } from './form.js';
import { objectHtml, applyField, applyAction, addTo, freeWall } from './objectpanel.js';
import { find, views } from '../core/objects.js';
import { addStorey } from '../core/planedit.js';
import { t } from './i18n.js';

/** Patch the children of `a` to those of `b`, keeping the elements that stay the same kind. @param {any} a @param {any} b */
export function morph(a, b) {
  const from = [...a.childNodes], to = [...b.childNodes];
  to.forEach((n, i) => {
    const o = from[i];
    if (!o) { a.appendChild(n); return; }
    if (o.nodeType !== n.nodeType || o.nodeName !== n.nodeName || o.dataset?.object !== n.dataset?.object || o.dataset?.group !== n.dataset?.group) { if (o.parentNode === a) a.replaceChild(n, o); else a.appendChild(n); return; }
    if (o.nodeType !== 1) { if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue; return; }
    // what the user unfolded stays: `open` of a group, `hidden` and `aria-expanded` of an explanation
    const keep = (k) => (o.nodeName === 'DETAILS' && k === 'open') || (o.id === n.id && k === 'hidden') || (k === 'aria-expanded' && o.getAttribute('aria-controls') === n.getAttribute('aria-controls'));
    for (const { name } of [...o.attributes]) if (!n.hasAttribute(name) && !keep(name)) o.removeAttribute(name);
    for (const { name, value } of [...n.attributes]) if (o.getAttribute(name) !== value && !keep(name)) o.setAttribute(name, value);
    if (o.nodeName === 'INPUT') {
      if (/^(radio|checkbox)$/.test(o.type)) o.checked = n.hasAttribute('checked');
      else if (o.type !== 'search' && !(o.typing && o === document.activeElement) && o.value !== (n.getAttribute('value') ?? '')) o.value = n.getAttribute('value') ?? '';
      return;
    }
    morph(o, n);
    if (o.nodeName === 'SELECT') o.value = n.value;
  });
  for (const o of from.slice(to.length)) o.remove();
}

const TYPED = (el) => el.tagName === 'INPUT' && /^(number|text)$/.test(el.type);

export class Panel {
  /**
   * @param {HTMLElement} host
   * @param {{ project: () => any, layout: () => any, rules: any, headerChoices: string[], templates: string[][], template: (key: string) => void,
   *   change: () => void, update: () => void, later: () => void, pending: () => boolean, select: (sel: any) => void }} o
   *   change: undo snapshot before an edit; update / later: run the pipeline now / after a pause; select: show a new selection
   */
  constructor(host, o) {
    this.host = host; this.o = o; this.sel = null; this.open = new Set(['house']); this.last = null;
    host.addEventListener('change', (e) => this.edit(/** @type {HTMLInputElement} */ (e.target)));
    host.addEventListener('click', (e) => this.click(/** @type {HTMLElement} */ (e.target)));
    host.addEventListener('input', (e) => {
      const el = /** @type {any} */ (e.target);
      if (el.id === 'find') this.filter(); else el.typing = true;   // a run that ends now leaves the half-typed value (morph)
    });
    host.addEventListener('toggle', (e) => {
      const d = /** @type {HTMLDetailsElement} */ (e.target), k = d.dataset.group;
      if (k && d.isConnected) { if (d.open) this.open.add(k); else this.open.delete(k); }
    }, true);
  }

  /** Draw the panel again; a call while it is being drawn (a field that loses the focus as it goes) draws once more after it. */
  render() {
    if (this.drawing) { this.again = true; return; }
    this.drawing = true;
    try { this.draw(); } finally { this.drawing = false; }
    if (this.again) { this.again = false; this.render(); }
  }

  draw() {
    const o = this.o, project = o.project(), c = { project, rules: o.rules, headerChoices: o.headerChoices, templates: o.templates, open: this.open, layout: o.layout() };
    if (this.sel && !find(project, this.sel)) this.sel = null;
    const html = this.sel ? objectHtml(c, this.sel) : formHtml(c), next = document.createElement('div');
    next.innerHTML = html ?? '';
    this.host.classList.toggle('selected', !!this.sel);
    morph(this.host, next);
    this.filter();
  }

  /** Show an object, a settings group ({ kind: 'group' }), or (null) all settings. */
  show(sel) {
    const group = sel?.kind === 'group' ? sel.id : null, was = this.sel;
    this.sel = group ? null : sel;
    if (group) this.open.add(group);
    this.render();
    if (group) { const d = /** @type {HTMLDetailsElement} */ (this.host.querySelector(`[data-group="${group}"]`)); if (d) { d.open = true; d.scrollIntoView({ block: 'nearest' }); } }
    else if (this.sel && (was?.id !== this.sel.id || was?.kind !== this.sel.kind)) this.host.scrollTop = 0;
  }

  /** The keyboard goes with the panel: to the title of the object, and back to its place in the list. */
  focus(what) { /** @type {HTMLElement|null} */ (this.host.querySelector(what))?.focus({ preventScroll: what === 'h2' }); }

  filter() {
    const q = /** @type {HTMLInputElement} */ (this.host.querySelector('#find'))?.value.trim().toLowerCase() ?? '';
    for (const li of this.host.querySelectorAll('.group .objects li')) /** @type {HTMLElement} */ (li).hidden = !(li.textContent ?? '').toLowerCase().includes(q);
  }

  /** The value of a field, or undefined (with a message beside it) when it is not a number in its range. */
  value(el) {
    if (el.type === 'checkbox') return el.checked;
    if ('yesno' in el.dataset) return el.value === '' ? null : el.value === 'yes';
    if (el.type !== 'number') return 'number' in el.dataset ? (el.value === '' && 'empty' in el.dataset ? null : Number(el.value)) : el.value;
    const note = el.closest('.field')?.querySelector('.invalid'), v = el.validity;
    note?.remove(); el.removeAttribute('aria-invalid');
    if (el.value === '' && !v.badInput && 'empty' in el.dataset) return null;
    if (el.value === '' || v.badInput || v.rangeUnderflow || v.rangeOverflow) {
      const p = document.createElement('p');
      p.className = 'invalid'; p.setAttribute('role', 'alert');
      p.textContent = el.min !== '' && el.max !== '' ? t('Enter a number from {min} to {max}. Nothing was changed.', { min: el.min, max: el.max }) : el.min !== '' ? t('Enter a number of at least {min}. Nothing was changed.', { min: el.min }) : t('Enter a number. Nothing was changed.');
      el.closest('.field')?.append(p); el.setAttribute('aria-invalid', 'true');
      return undefined;
    }
    return Number(el.value) * Number(el.dataset.scale ?? 1);
  }

  edit(el) {
    const o = this.o, d = el.dataset;
    el.typing = false;
    if (!el.isConnected || el.type === 'search') return;
    if (el.id === 'template') { o.template(el.value); return; }
    const value = this.value(el);
    if (value === undefined) return;
    if ('storeys' in d && el.value === 'one' && o.project().building.storeys?.length && !confirm(t('Remove the upper storey with its walls, openings and rooms?'))) { this.render(); return; }
    // quick steps of one number field are one undo step
    const same = TYPED(el) && o.pending() && this.last === el;
    this.last = TYPED(el) ? el : null;
    if (!same) o.change();
    const project = o.project();
    if ('storeys' in d) this.setStoreys(el.value);
    else if (el.id === 'municipality') this.setMunicipality(el.value);
    else if ('loftkind' in d) { const r = project.building.roof; r.loft = { ...(typeof r.loft === 'object' && r.loft ? r.loft : {}), kind: el.value }; if (el.value === 'cold') delete r.loft.kind; }
    else if ('solar' in d) { const r = project.building.roof; if (el.value) r.solar = { ...r.solar, slopes: el.value }; else delete r.solar; }
    else if (d.f) applyField({ project, rules: o.rules, layout: o.layout() }, this.sel, d.f, value);
    else if (d.path) setPath(project, d.path, value);
    this.render();
    if (TYPED(el)) o.later(); else o.update();
  }

  click(target) {
    const o = this.o, b = /** @type {HTMLElement} */ (target.closest('button'));
    if (!b) return;
    if (b.classList.contains('info-button')) { const p = document.getElementById(b.getAttribute('aria-controls') ?? ''); if (p) { p.hidden = !p.hidden; b.setAttribute('aria-expanded', String(!p.hidden)); } return; }
    if (b.dataset.pick) { const i = b.dataset.pick.indexOf(':'); o.select({ kind: b.dataset.pick.slice(0, i), id: b.dataset.pick.slice(i + 1) }); this.focus('h2'); return; }
    if (b.dataset.act === 'close') { const s = this.sel; o.select(null); if (s) this.focus(`[data-pick="${CSS.escape(`${s.kind}:${s.id}`)}"]`); return; }
    const project = o.project(), all = views(project);
    let sel = this.sel;
    if (b.dataset.act) { o.change(); sel = applyAction({ project, rules: o.rules }, sel, b.dataset.act); }
    else if (b.id === 'add-window' || b.id === 'add-door') {
      const w = freeWall(all[0]);
      if (!w) return;
      o.change(); sel = addTo(all[0], w, b.id.slice(4), project.kind === 'shed');
    } else if (b.id === 'add-dormer' || b.id === 'add-roof-window') { o.change(); sel = this.addDormer(project, b.id === 'add-roof-window'); }
    else return;
    o.select(sel); o.update();
  }

  /** A dormer, or a roof window (an entry of the same list with type roofWindow: placed and moved the same way). */
  addDormer(project, roofWindow = false) {
    const U = project.building.storeys[0], x = (project.building.roof.ridge ?? 'x') === 'x', p = roofWindow ? 't' : 'k', n = 1 + Math.max(0, ...(U.dormers ?? []).filter((d) => String(d.id)[0] === p).map((d) => Number(String(d.id).slice(1)) || 0));
    const eaves = U.walls.find((w) => w.exterior && (x ? w.a[1] === w.b[1] : w.a[0] === w.b[0])), RW = this.o.rules.framing.house_roof.roof_window;
    U.dormers = [...(U.dormers ?? []), roofWindow ? { id: `t${n}`, type: 'roofWindow', wall: eaves?.id, centre: 0, size: RW.default_size } : { id: `k${n}`, wall: eaves?.id, centre: 0, width: this.o.rules.framing.house_roof.dormer.width_mm, window: { width: 1200, height: 1000, sill: 800 } }];
    return { kind: 'dormer', id: `${p}${n}` };
  }

  setMunicipality(name) {
    const project = this.o.project(), m = this.o.rules.climate.municipalities.find((x) => x.name === name);
    project.site.municipality = m?.name ?? null;
    if (m) { project.site.snowLoad = m.sk; if (project.kind === 'house') project.site.windSpeed = m.vb; }
  }

  /** Change the number of storeys: add an upper storey on the outline, change its walls, or remove it (Undo brings it back). */
  setStoreys(kind) {
    const B = this.o.project().building, heights = this.o.rules.framing.house.storey.wall_heights_mm;
    if (kind === storeyKind(this.o.rules, B)) return;
    if (kind === 'one') { B.storeys = []; return; }
    const wallHeight = heights[kind === 'half' ? 'knee' : 'full'];
    if (!B.storeys?.length) addStorey(B, { knee: kind === 'half', wallHeight }); else B.storeys[0].wallHeight = wallHeight;
    // knee walls need a sloping ceiling: the user's choice of storeys sets the roof structure (shown in the form)
    if (kind === 'half' && !['ridge_beam', 'rafter_tie', 'attic_truss'].includes(B.roof.structure)) { B.roof.structure = 'ridge_beam'; alert(t('A storey and a half has a sloping ceiling: the roof structure is now "rafters on a ridge beam".')); }
  }
}

function setPath(project, path, value) {
  const keys = path.split('.'); let o = project;
  for (const k of keys.slice(0, -1)) o = o[k] ??= {};
  o[keys[keys.length - 1]] = value;
}
