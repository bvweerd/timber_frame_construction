// The app: load catalogue and rules, keep the project (autosave in localStorage, share link in the URL hash,
// save/load as a file), run the pipeline on every change (on the page, or in a module worker with ?worker=1) and
// show 3D, wall drawings and lists. Only the open tab is drawn; the others are drawn when they are opened.
// The user selects an object in the plan, the 3D view, a list or a message (`select`): it is highlighted in both views
// and the panel beside them (panel.js) shows only its fields; with nothing selected the panel has the settings of the
// whole building.
import * as yaml from 'js-yaml';
import { Catalog } from '../core/catalog.js';
import { gardenShed, referenceHouse, crawlHouse, basementHouse, hipHouse, lHouse, lGableHouse, monoHouse, twoStorey, overhangHouse, setbackHouse, storeyAndHalf, storeyAndHalfPurlins, storeyAndHalfTie, storeyAndHalfAttic, annex, garage, carport, extension, leanTo, bungalowTorsby, normalise } from '../core/project.js';
import { HEADER_KINDS } from '../structure/members.js';
import { Viewer } from '../output/viewer3d.js';
import { wallDrawing } from '../output/walldrawing.js';
import { gablesOf, gableDrawing } from '../output/gabledrawing.js';
import { Panel } from './panel.js';
import { all, find, nameOf, outline3d, objectOfPart, lookAt } from '../core/objects.js';
import { attachFraming } from './framing.js';
import { planDrawing } from '../output/plandrawing.js';
import { carportPlan, carportRow, carportSection } from '../output/carportdrawing.js';
import { PlanEditor } from './planeditor.js';
import { drawingSet } from '../output/sheets.js';
import { permitMissing } from '../output/permitset.js';
import { t, tm, setLanguage, chooseLanguage, translateDom, LANGUAGES } from './i18n.js';
import { brief } from '../analysis/brief.js';
import { Trial } from './trial.js';
import { Fixer } from './fixer.js';
import { Store } from './store.js';
import { Variants } from './variants.js';
import { host, key, dataUrl } from './common/host.js';
import { cloudMenu } from './common/cloudmenu.js';
import { persist } from './common/shell.js';
import { encodeLink, decodeLink } from './common/share.js';
import { carbonTable } from '../output/carbontable.js';
import { BudgetTab } from './budgettab.js';
import { SiteTab } from './sitetab.js';
import { drawIcons } from './common/icons.js';
import { chrome } from './chrome.js';
import { files } from './files.js';
import { runner } from './runner.js';
import { offline } from './common/offline.js';
import { Walk } from './walk.js';
import { offerModel } from './ar.js';
import { PurchaseTabs } from './purchasetab.js';
import { messagesTable, structureTable, physicsTable } from '../output/tables.js';

// the language: ?lang=, the saved choice, the browser, else English; the dictionary before anything is drawn
const params = new URLSearchParams(location.search);
const lang = chooseLanguage(params.get('lang'), localStorage.getItem(key('tfc-lang')), [host?.lang, ...(navigator.languages ?? [])].filter(Boolean));
setLanguage(lang, lang === 'en' ? {} : await fetch(dataUrl(`app/i18n/${lang}.json`)).then((r) => r.json()).catch(() => ({})));
document.documentElement.lang = lang;
translateDom(); drawIcons();
const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));
const store = new Store();

const load = async (p) => /** @type {any} */ ( yaml.load(await (await fetch(dataUrl(p))).text()));
const [timber, fasteners, materials, framing, buildingTypes, structure, buildUps, climate, physics, permit, budgetRules, services, deliveryRules, carbonRules] = await Promise.all(['catalog/timber_se.yaml', 'catalog/fasteners_se.yaml', 'catalog/materials_se.yaml', 'rules/framing.yaml', 'rules/building_types.yaml', 'rules/structure.yaml', 'rules/buildups.yaml', 'rules/climate.yaml', 'rules/physics.yaml', 'rules/permit.yaml', 'rules/budget.yaml', 'rules/services.yaml', 'rules/deliveries.yaml', 'rules/carbon.yaml'].map(load));
const cat = new Catalog(timber, fasteners, materials), rules = { framing, buildingTypes, structure, buildUps, climate, physics, permit, budget: budgetRules, services, deliveries: deliveryRules, carbon: carbonRules };
// header choices: auto, solid, glulam, or a section the user pins (checked by calculation, never replaced)
const headerChoices = [...HEADER_KINDS, ...structure.header.solid_depths.map((h) => `45x${h}`), ...cat.sections(['glulam'])];

/** Project from the share link, else the variant this tab had open or the one worked on last, else the template. */
async function initial() {
  const link = location.hash.startsWith('#p=');
  try {
    if (link) { const s = location.hash.slice(3); return normalise(s.startsWith('eyJ') ? JSON.parse(decodeURIComponent(escape(atob(s)))) : await decodeLink(s)); } // eyJ: a link from before they were packed
    const saved = store.start();
    if (saved) return normalise(saved);
  } catch (e) { shared = true; if (!link) store.spare(); unread(e, link); }   // as a project from a link: nothing is saved over what could not be read
  return referenceHouse();
}
/** Say that a project could not be read, and that it is still there. @param {any} e @param {boolean} [link] */
function unread(e, link = false) {
  console.warn('Could not read the project', e);
  const why = /newer than this app/.test(e?.message) ? t('It was made with a newer version of the app: reload the page to get that version.') : link ? t('The link is not complete: copy it again.') : t('Nothing was deleted.');
  $('#unread span').textContent = `${link ? t('The project in the link could not be read.') : t('The saved project could not be read.')} ${why}`; $('#unread').hidden = false;
}
/** A house with an empty plan, to draw from scratch. */
function blankHouse() {
  const p = referenceHouse();
  Object.assign(p.building, { walls: [], openings: [], rooms: [] });
  p.name = 'New house';
  return p;
}
const TEMPLATES = { house: referenceHouse, blank: blankHouse, crawl: crawlHouse, basement: basementHouse, hip: hipHouse, lhip: lHouse, lgable: lGableHouse, mono: monoHouse, twostorey: twoStorey, overhang: overhangHouse, setback: setbackHouse, storeyhalf: storeyAndHalf, storeyhalfpurlins: storeyAndHalfPurlins, storeyhalftie: storeyAndHalfTie, storeyhalfattic: storeyAndHalfAttic, bungalow: bungalowTorsby, annex, garage, carport, extension, leanto: leanTo, shed: gardenShed };
const TEMPLATE_NAMES = [['house', 'House (floor plan)'], ['blank', 'House, empty plan'], ['crawl', 'House on a crawl space'], ['basement', 'House on a basement in a slope (källare)'], ['hip', 'House with a hip roof (valmat tak)'], ['lhip', 'L-shaped house with a hip roof (vinkelhus)'], ['lgable', 'L-shaped house with a gable roof and a valley'], ['mono', 'House with a mono-pitch roof (pulpettak)'], ['twostorey', 'House, two storeys'], ['overhang', 'House, two storeys with an overhang (utkragning)'], ['setback', 'House, smaller upper storey with a lean-to roof'], ['storeyhalf', 'House, storey and a half (1½)'], ['storeyhalfpurlins', 'House, 1½ with purlins (åsar)'], ['storeyhalftie', 'House, 1½ with rafters on the floor (sparrtak)'], ['storeyhalfattic', 'Storey and a half on attic trusses (vindsstolar)'], ['bungalow', 'Bungalow with a storage loft, Torsby (passive level)'], ['annex', 'Annex to live in (30 m²)'], ['garage', 'Garage (30 m²)'], ['carport', 'Carport for two cars (30 m²)'], ['extension', 'Extension against a house'], ['leanto', 'Extension with a lean-to roof (15 m²)'], ['shed', 'Garden shed']];

// a project from a link is not saved until it is changed; then it becomes a variant beside the user's own
// (in Nextcloud neither is the house one starts with: it becomes a file with the first change)
let shared = location.hash.startsWith('#p='), project = await initial();
let res = null, firstView = true, lastParts = 0;
/** @type {any} */ let framingMode = null;
const viewer = new Viewer($('#view3d')), walk = new Walk({ box: $('#walk'), button: $('#walk-in'), viewer, t });
// undo/redo: whole-project snapshots (a project is a few kB)
const undo = [], redo = [];
/** From now on the project is the user's own: saved, and no longer read from the link after a reload. */
const own = () => { shared = false; if (location.hash) history.replaceState(null, '', location.pathname + location.search); };
// ?template=… (the gallery): a new variant from that template, or the one there is when it was never changed
if (TEMPLATES[params.get('template') ?? '']) {
  const name = /** @type {string} */ (params.get('template'));
  project = { ...TEMPLATES[name](), template: name }; shared = false;
  store.id = null;
  const same = store.list().find((v) => JSON.stringify(v.project) === JSON.stringify(project));
  if (same) store.use(same.id);
  const u = new URL(location.href); u.searchParams.delete('template'); history.replaceState(null, '', u.href);
}
// every variant has its own place; the same one changed in another tab: say so before either of the two is lost
window.addEventListener('storage', (e) => {
  if (store.mine(e) && e.newValue && !shared) $('#other-tab').hidden = JSON.stringify(JSON.parse(e.newValue).project) === JSON.stringify(project);
  variants.render();
});
$('#other-copy').addEventListener('click', () => { if (variants.copy(project)) $('#other-tab').hidden = true; });
$('#other-close').addEventListener('click', () => { $('#other-tab').hidden = true; });
$('#unread-close').addEventListener('click', () => { $('#unread').hidden = true; });
window.addEventListener('hashchange', () => { if (location.hash.startsWith('#p=')) location.reload(); });   // a link pasted in an open page
const change = () => { if (!host) persist(key('tfc-persist')); own(); fixer.stop(); fixer.said = null; undo.push(JSON.stringify(project)); if (undo.length > 100) undo.shift(); redo.length = 0; };
const restore = (from, to) => { if (!from.length) return; own(); to.push(JSON.stringify(project)); project = normalise(JSON.parse(from.pop())); select(find(project, panel.sel) ? panel.sel : null); update(); };
const editor = new PlanEditor($('#plan'), { project: () => project, layout: () => res?.model.layout ?? null, rules, t, change, commit: () => { panel.render(); update(); }, select: (sel) => select(sel), said: (text) => page.said(text) });
const panel = new Panel($('#form'), {
  project: () => project, layout: () => res?.model.layout ?? null, rules, headerChoices, templates: TEMPLATE_NAMES,
  template: (key) => {   // in the variant that is open
    if (!confirm(t('Start again from the template? The current project is replaced.'))) { form(); return; }
    change(); openProject({ ...TEMPLATES[key](), template: key });
  },
  change, update: () => update(), later: () => later(), pending: () => !!timer, select: (sel) => select(sel),
});

const form = () => panel.render();
/** Another project: nothing is selected and the 3D view fits it. */
function openProject(p) { project = p; firstView = true; uncut(); editor.port.view = null; editor.storey = 0; select(null); update(); }

// ---------- variants, fixes and the budget ----------
/** @type {ReturnType<typeof cloudMenu> | null} in Nextcloud: the variants as files */ let cloud = null;
const trial = new Trial({ timber, fasteners, materials, rules, cat });
/** The steps back of every variant, while the page is open. @type {Map<string, [string[], string[]]>} */
const steps = new Map();
/** Leave the variant that is open (it is saved) and take the steps back of another. @param {string | null} id */
function leave(id) {
  if (store.id) steps.set(store.id, [[...undo], [...redo]]);
  const [u, r] = (id && steps.get(id)) || [[], []];
  undo.splice(0, undo.length, ...u); redo.splice(0, redo.length, ...r);
  own(); store.id = null; if (id) store.use(id);
  $('#other-tab').hidden = true;
}
/** Another project beside the ones there are. */
function newVariant(p) { if (stay()) return; leave(null); openProject(p); }
function openVariant(id) {
  const d = store.get(id); if (!d || stay()) return;
  let p; try { p = normalise(d.project); } catch (e) { unread(e); return; }
  leave(id); openProject(p);
}
let unsaved = false;   // the last save failed
/** The last changes are nowhere but on this page, and the user does not want to lose them. */
const stay = () => unsaved && !keep(true) && !confirm(t('The last changes of this variant are not saved: this browser has no room left. Leave it and lose them?'));
/** No room left: said for as long as it lasts (a new result replaces what the status line says). @param {unknown} e */
const full = (e) => { console.warn('Could not save the project', e); $('#no-room').hidden = false; };
window.addEventListener('beforeunload', (e) => { if (unsaved && !keep(true)) e.preventDefault(); });
/** Keep the project in this browser; its file in Nextcloud follows. @param {boolean} [quiet] nothing was changed @returns {boolean} false: there is no room */
function keep(quiet = false) {
  if (shared) return true;   // it is in the link
  try { store.save(project); if (!quiet) cloud?.changed(); unsaved = false; $('#no-room').hidden = true; return true; } catch (e) { unsaved = true; full(e); return false; }
}
const variants = new Variants({ bar: $('header'), tab: $('#tab-compare'), store, trial, rules, inCloud: (id) => !!cloud?.linked(id), project: () => project, change: () => change(), saved: () => { keep(); stale.add('compare'); stale.add('drawings'); }, open: openVariant, compare: () => openTab('compare'), full, freed: () => { if (unsaved) keep(true); } });
/** The page around the parts: menus, the parts of the page on a phone, messages. */
const page = chrome({ openTab: (name) => openTab(name), undo: () => restore(undo, redo), step: () => undo.at(-1) });
/** Open a tab and bring it in view. @param {string} name */
function openTab(name) { showTab(name); page.part('output'); $('.output').scrollIntoView({ block: 'start' }); const b = $('.tabs .on'); b.parentElement?.scrollTo({ left: b.offsetLeft - 60 }); }
const fixer = new Fixer($('#tab-checks'), { rules, trial, templates: TEMPLATES, names: TEMPLATE_NAMES, open: (key, p) => newVariant(p), apply: (p) => { change(); project = p; if (!find(project, panel.sel)) select(null); panel.render(); update(); } });
const purchase = new PurchaseTabs({ shopping: $('#tab-shopping'), cutting: $('#tab-cutting'), parts: $('#tab-parts') }, { project: () => project, res: () => res, rules, cat, lang, ready: () => ready(), change: () => change(), later: () => later() });
const budgetTab = new BudgetTab($('#tab-budget'), { project: () => project, brief: () => brief(res), rules, change: () => change(), saved: () => { keep(); stale.add('compare'); stale.add('checks'); } });
const siteTab = new SiteTab($('#tab-site'), { project: () => project, res: () => res, current: () => current, rules, cat, change: () => change(), saved: () => { keep(); stale.add('compare'); stale.add('checks'); }, said: (text) => page.said(text) });

/** Select an object in every view: { kind, id }, a settings group ({ kind: 'group' }), or null. */
function select(sel) {
  panel.show(sel);
  editor.show(panel.sel);
  mark();
  if (panel.sel) page.part('views');
  // on a phone the panel is a sheet over the lower half: bring the view with the object above it
  if (panel.sel && window.innerWidth < 900) document.querySelector($('.stage').dataset.show === '3d' ? '#view3d' : '.ed-svg')?.scrollIntoView({ block: 'start' });
}
/** Turn the 3D view to the selected object; an object inside the house shows with the roof cut away, until the user closes the cut or another project opens. */
function lookAtSelected() {
  const f = find(project, panel.sel), loops = f ? outline3d(f, res?.model.layout) : [];
  if (!f || !loops.length) return;
  walk.leave();
  const look = lookAt(f, res.model.layout);
  viewer.focus(loops, look); $('#uncut').hidden = look.cut == null;
}
function uncut() { viewer.cutAt(null); $('#uncut').hidden = true; }
$('#uncut').addEventListener('click', uncut);
/** Outline the selected object in 3D and put a pane in every opening. */
function mark() {
  const layout = res?.model.layout, f = find(project, panel.sel);
  viewer.mark(f ? outline3d(f, layout) : []);
}
function panes() {
  const layout = res.model.layout;
  viewer.setPanes(all(project).filter((f) => f.kind === 'opening').flatMap((f) => outline3d(f, layout).map((loop) => ({ ref: { kind: 'opening', id: f.id }, loop, door: f.obj.kind === 'door' }))));
}
// a click in 3D selects (a drag turns the view)
let pressed = null;
$('#view3d').addEventListener('pointerdown', (e) => { pressed = [e.clientX, e.clientY]; });
$('#view3d').addEventListener('pointerup', (e) => {
  if (!pressed || !res || e.target === $('#uncut') || Math.hypot(e.clientX - pressed[0], e.clientY - pressed[1]) > 5) return;
  const hit = viewer.pick(e.clientX, e.clientY);
  select(hit?.ref ?? (hit?.part ? objectOfPart(project, res.model, hit.part) : null));
});

/** The drawing set on A3 sheets (built when its tab is open: it is the heaviest output). */
let sheets = [];
function drawings() {
  if (!res) return;
  sheets = drawingSet(res, rules, t, { tm });
  const problems = sheets.flatMap((s) => s.problems);
  const miss = project.kind === 'house' ? permitMissing(project, t) : [];
  $('#tab-drawings').innerHTML = `<p>${project.kind === 'house' ? `<button id="permit-set">${t('Permit drawings in Swedish (bygglov, A3)')}</button> <button id="permit-doc">${t('Permit document in Swedish')}</button> ` : ''}<button id="print-set">${t('Print or save as PDF (A3)')}</button> <button id="dxf">${t('Floor plan as DXF')}</button> <button id="ifc">${t('3D model as IFC')}</button></p>`
    + (miss.length ? `<p class="small">${t('For a complete permit set, fill in under Building permit (bygglov) in the form')}: ${miss.join('; ')}.</p>` : '')
    + (problems.length ? `<ul class="messages">${problems.map((p) => `<li class="msg warning">${p}</li>`).join('')}</ul>` : '')
    + `<p class="small">${t('A3 landscape sheets at true scale. Print with the printer set to A3 and "actual size" (no fitting to the page).')}</p>`
    + sheets.map((s) => `<div class="sheet-box"><h4>${s.id} ${t(s.title)} · ${s.scales}</h4>${s.svg.replace(/width="420mm" height="297mm"/, 'width="100%"')}</div>`).join('');
}

const compute = runner(params.get('worker') !== '0', { timber, fasteners, materials, rules }, cat);

// ---------- updating ----------
// One run at a time: a change while it runs asks for one more run with the latest project. Number and text fields
// wait 250 ms (`later`), so the arrows of a number field or a quick edit give one run.
let timer = 0, running = null, again = false;
/** `res` is of the project as it is now. */ let current = false;
const outdated = () => { current = false; $('#tab-site').inert = true; };
/** @type {Promise<void>} */ let settled = Promise.resolve();
let settle = () => {};
const busy = (on) => {
  if (on && !document.body.dataset.busy) { document.body.dataset.busy = '1'; settled = new Promise((r) => { settle = r; }); }
  if (!on) { delete document.body.dataset.busy; settle(); }
};
/** Wait for the latest result (a pending delayed run starts now). */
function ready() { if (timer) update(); return settled; }
function later() { outdated(); clearTimeout(timer); busy(true); timer = setTimeout(update, 250); }

function update() {
  clearTimeout(timer); timer = 0; outdated();
  fixer.stop(); keep(); variants.render();
  for (const x of document.querySelectorAll('.house-only')) /** @type {HTMLElement} */ (x).hidden = project.kind !== 'house';
  editor.render();   // the plan editor draws the project itself: at once, without waiting for the run
  busy(true);
  if (running) { again = true; return; }
  const p = project;
  running = compute(p).then((r) => {
    running = null;
    if (again) { again = false; update(); return; }   // the project changed meanwhile: its run replaces this one
    res = r; present();
    if (!timer) busy(false);
  }, (err) => {
    running = null;
    if (err) { console.error(err); $('#status').textContent = `${t('Could not generate the building')}: ${err.message ?? err}`; }
    if (again || !err) { again = false; update(); return; }   // !err: the worker failed and the page runs it now
    $('#tab-site').inert = false; stale.add('site'); if (activeTab() === 'site') renderTab('site');
    if (!timer) busy(false);
  });
}

/** Show a new result: 3D, the status, and the open tab (the others are marked stale and drawn when opened). */
function present() {
  walk.update(res, firstView);
  current = !timer; $('#tab-site').inert = !current;
  viewer.show(res, !firstView && lastParts > 0); firstView = false; lastParts = res.model.parts.length;   // refit once there is something to see
  const errors = res.model.messages.filter((m) => m.type === 'error').length, warnings = res.model.messages.filter((m) => m.type === 'warning').length;
  $('#status').textContent = `${res.model.parts.length} ${t('parts')} · ${Math.round(res.costs.total).toLocaleString('sv-SE')} kr ${t('material')} · ${errors} ${t('errors')}, ${warnings} ${t('warnings')}`;
  $('#status').dataset.level = errors ? 'error' : warnings ? 'warning' : 'ok'; page.count(errors, warnings);
  panel.render();   // the automatic values the generators chose
  editor.render();  // the loft hatch in the plan is where the generators put it
  panes(); mark();
  for (const k of Object.keys(TABS)) stale.add(k);
  // the checks are always current: they are short, and they are what a change is checked against
  renderTab('checks');
  renderTab(activeTab());
}

// ---------- tabs: drawn when open ----------
/** @type {Record<string, () => void>} */
const TABS = {
  checks: () => {
    $('#tab-checks').innerHTML = messagesTable(res, t, tm);
    for (const d of /** @type {NodeListOf<HTMLDetailsElement>} */ (document.querySelectorAll('#tab-checks details[data-fold]'))) { d.open = unfolded.has(d.dataset.fold ?? ''); d.addEventListener('toggle', () => { if (d.open) unfolded.add(d.dataset.fold ?? ''); else unfolded.delete(d.dataset.fold ?? ''); }); }
    linkMessages(); fixer.show(res);
  },
  plan: () => { $('#tab-plan').innerHTML = res.model.layout?.carport ? carportPlan(res.model, t) : (res.model.layout?.storeys ?? [0]).map((_, k) => planDrawing(res.model, t, { storey: k })).join(''); },
  structure: () => { $('#tab-structure').innerHTML = structureTable(res, t, tm, true); },
  energy: () => { $('#tab-energy').innerHTML = physicsTable(res, t) + carbonTable(res, rules.carbon, t, tm); },
  walls: () => {
    $('#tab-walls').innerHTML = `<div class="framing-host"></div>${carportSection(res.model, t)}${carportRow(res.model, t)}` + [...(res.model.members?.keys() ?? [])].map((w) => wallDrawing(w, res.model, t)).join('') + gablesOf(res.model).map((G) => gableDrawing(res.model, G, t) + gableDrawing(res.model, G, t, { battens: true })).join('');
    framingMode?.render();
  },
  drawings: () => drawings(),
  parts: () => purchase.parts(), cutting: () => purchase.cutting(), shopping: () => purchase.shopping(),
  budget: () => budgetTab.render(),
  site: () => siteTab.render(),
  compare: () => { variants.compare(); },
};
/** The parts of the checks the user opened: they stay open when a change draws the tab again. @type {Set<string>} */
const unfolded = new Set();
const stale = new Set(Object.keys(TABS));
const activeTab = () => /** @type {HTMLElement | null} */ (document.querySelector('.tabs button.on'))?.dataset.tab ?? 'checks';
/** @param {string} name */
function renderTab(name) {
  if (!stale.has(name) || !TABS[name] || !res) return;
  stale.delete(name);
  TABS[name]();
}
/** Open a tab (and draw it if it is stale). @param {string} name */
function showTab(name) {
  for (const b of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('.tabs button'))) { const on = b.dataset.tab === name; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); }
  for (const x of document.querySelectorAll('.tab')) x.classList.toggle('on', x.id === `tab-${name}`);
  renderTab(name);
}

/** A message that names a door, window, wall, room or dormer gets a button that selects it. */
function linkMessages() {
  const known = all(project).filter((f) => !['stairs', 'hatch', 'stove'].includes(f.kind)), hatch = find(project, { kind: 'hatch', id: 'hatch' }), stove = find(project, { kind: 'stove', id: 'stove' });
  for (const li of document.querySelectorAll('#tab-checks .msg')) {
    const m = /** @type {HTMLElement} */ (li), words = new Set((li.textContent ?? '').match(/[\w-]+/g)), f = (m.dataset.rule === 'roof.loft' ? hatch : m.dataset.rule?.startsWith('stove') ? stove : m.dataset.rule?.startsWith('services.') ? find(project, { kind: 'service', id: m.dataset.rule.slice(9) in { hot: 1, water: 1 } ? 'manifold' : /^(stack|hood|intake|riser:|supply:|exhaust:|cooker:|radiator:|towel:)/.test(m.dataset.rule.slice(9)) ? m.dataset.rule.slice(9) : '' }) : null) ?? known.find((x) => words.has(x.id)) ?? known.find((x) => x.kind === 'room' && x.obj.name && li.textContent?.includes(`Room ${x.obj.name}`));
    if (!f || /** @type {HTMLElement} */ (li).classList.contains('info')) continue;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'show'; b.textContent = t('Show'); b.setAttribute('aria-label', `${t('Show')} ${nameOf(f, t)}`);
    b.addEventListener('click', () => { select({ kind: f.kind, id: f.id }); lookAtSelected(); page.part('views'); $('.views').scrollIntoView({ block: 'nearest' }); });
    li.append(' ', b);
  }
}

// ---------- the views: plan, 3D or both ----------
/** @param {string} v 'plan', '3d' or 'both' */
function showView(v) {
  $('.stage').dataset.show = v;
  for (const b of document.querySelectorAll('[data-view]')) b.setAttribute('aria-pressed', String(/** @type {HTMLElement} */ (b).dataset.view === v));
  viewer.resize(); editor.render();
}
for (const b of document.querySelectorAll('[data-view]')) b.addEventListener('click', () => { const v = /** @type {HTMLElement} */ (b).dataset.view ?? 'both'; localStorage.setItem(key('tfc-view'), v); showView(v); });
new ResizeObserver(() => editor.render()).observe($('#plan'));

framingMode = attachFraming($('#tab-walls'), { project: () => project, res: () => res, change: () => change(), update: () => update(), t });
framingMode.render();
for (const b of document.querySelectorAll('.tabs button')) b.addEventListener('click', () => showTab(/** @type {string} */ (/** @type {HTMLElement} */ (b).dataset.tab)));
$('.tabs').addEventListener('keydown', (e) => {
  const step = { ArrowRight: 1, ArrowLeft: -1 }[/** @type {KeyboardEvent} */ (e).key], list = /** @type {HTMLElement[]} */ ([...document.querySelectorAll('.tabs button')]).filter((b) => !b.hidden);
  if (!step) return;
  const b = list[(list.indexOf(/** @type {HTMLElement} */ (e.target)) + step + list.length) % list.length];
  b.focus(); showTab(b.dataset.tab ?? 'checks');
});
for (const c of document.querySelectorAll('[data-layer]')) c.addEventListener('change', () => viewer.setLayer(/** @type {HTMLElement} */ (c).dataset.layer, /** @type {HTMLInputElement} */ (c).checked));
const facade = /** @type {HTMLSelectElement} */ ($('#facade'));
facade.value = localStorage.getItem(key('tfc-facade')) ?? 'wood'; viewer.facade = facade.value || 'wood';
facade.addEventListener('change', () => { localStorage.setItem(key('tfc-facade'), facade.value); viewer.paint(facade.value); });
/** A new project of the kind that is open. */
const fresh = () => (project.kind === 'house' ? referenceHouse() : project.kind === 'carport' ? carport() : gardenShed());
$('#new').addEventListener('click', () => newVariant(fresh()));
files({ rules, project: () => project, res: () => res, sheets: () => sheets, ready,
  add: (p) => newVariant(normalise(p)),
  draw: (p, background) => { change(); editor.background = background; openProject(p); if ($('.stage').dataset.show === '3d') showView('plan'); },
  again: () => update() });
$('#undo').addEventListener('click', () => restore(undo, redo));
$('#redo').addEventListener('click', () => restore(redo, undo));
document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || /INPUT|SELECT|TEXTAREA/.test(/** @type {HTMLElement} */ (e.target).tagName)) return;
  if (e.key === 'z' && !e.shiftKey) { e.preventDefault(); restore(undo, redo); }
  if (e.key === 'y' || (e.key === 'z' && e.shiftKey)) { e.preventDefault(); restore(redo, undo); }
});
$('#share').addEventListener('click', async () => {
  const url = `${host?.share ?? location.origin + location.pathname}#p=${await encodeLink(project)}`;
  try { await navigator.clipboard.writeText(url); page.say(t('Link copied to the clipboard.')); } catch { prompt(t('Copy this link'), url); }
});

// the language choice: saved, then the page reloads in it (every text is drawn again)
const langSel = /** @type {HTMLSelectElement} */ ($('#lang'));
langSel.innerHTML = Object.entries(LANGUAGES).map(([k, v]) => `<option value="${k}" ${k === lang ? 'selected' : ''}>${v[1]}</option>`).join('');
langSel.addEventListener('change', () => { localStorage.setItem(key('tfc-lang'), langSel.value); const u = new URL(location.href); u.searchParams.delete('lang'); location.href = u.href; });

showView(localStorage.getItem(key('tfc-view')) ?? (window.innerWidth < 900 ? 'plan' : 'both'));
if (host) await startCloud();
form();
update();
cloud?.begin();
// every change is saved already: saving again could replace what another tab saved since
offerModel(/** @type {HTMLButtonElement} */ ($('#ar-in')), { viewer, result: () => (current ? res : null), tell: (s) => page.say(s) }).catch((e) => console.warn('AR', e));
offline({ say: page.say, keep: () => !(timer || unsaved) || keep(true) || (page.say(t('This browser has no room left to save: save the project to a file and delete a variant.'), null, 15000), false),
  lost: () => (editor.background ? t('The picture under the plan is not saved: after the reload it is gone. Your plan stays. Reload now?') : '') }).catch((e) => console.warn('Offline', e));

/** In Nextcloud: every variant is a file. The one that was open here, else the latest file, else the house to start with. */
async function startCloud() {
  $('#save span').textContent = t('Download'); // variants are saved by themselves: this button makes a copy
  const kept = !!store.id;
  cloud = cloudMenu({
    button: $('#cloud'), ext: '.timberframe.json', folder: 'Timber frame', plans: {
      id: () => (shared ? null : store.id), project: () => project, // (only what was changed here: another tab can have saved a newer version)
      keep: () => { if (timer || unsaved || !store.id) keep(true); },
      clean: (p) => { if (!p?.building || typeof p.building !== 'object') throw new Error('not a project'); return normalise(p); },
      list: () => store.list().map((v) => ({ id: v.id, name: variants.label(v.project) })), read: (id) => store.get(id)?.project ?? null,
      open: openVariant, add: (p) => { newVariant(p); keep(true); }, take: (p) => { change(); project = p; if (!find(project, panel.sel)) select(null); panel.render(); update(); keep(true); },
      link: (id) => store.link(id), setLink: (id, link) => store.setLink(id, link),
      busy: () => !!timer || !!editor.drag, fresh: () => newVariant(fresh()),
    },
  });
  if (!kept) { shared = true; await cloud.first(); }
}
