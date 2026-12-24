// The app: load catalogue and rules, keep the project (autosave in localStorage, share link in the URL hash,
// save/load as a file), run the pipeline on every change (on the page, or in a module worker with ?worker=1) and
// show 3D, wall drawings and lists. Only the open tab is drawn; the others are drawn when they are opened.
// The user selects an object in the plan, the 3D view, a list or a message (`select`): it is highlighted in both views
// and the panel beside them (panel.js) shows only its fields; with nothing selected the panel has the settings of the
// whole building.
import * as yaml from 'js-yaml';
import { Catalog } from '../core/catalog.js';
import { gardenShed, referenceHouse, crawlHouse, hipHouse, lHouse, lGableHouse, monoHouse, twoStorey, overhangHouse, setbackHouse, storeyAndHalf, storeyAndHalfPurlins, storeyAndHalfTie, storeyAndHalfAttic, annex, garage, extension, leanTo, bungalowTorsby, normalise } from '../core/project.js';
import { run } from '../analysis/index.js';
import { HEADER_KINDS } from '../structure/members.js';
import { Viewer } from '../output/viewer3d.js';
import { wallDrawing } from '../output/walldrawing.js';
import { gablesOf, gableDrawing } from '../output/gabledrawing.js';
import { Panel } from './panel.js';
import { all, find, nameOf, outline3d, objectOfPart, lookAt } from '../core/objects.js';
import { attachFraming } from './framing.js';
import { planDrawing } from '../output/plandrawing.js';
import { PlanEditor } from './planeditor.js';
import { importImage } from './importer.js';
import { driveMenu } from './drivemenu.js';
import { fromProject, toElectricalProject } from '../import/electrical.js';
import { calcReport } from '../output/report.js';
import { drawingSet, printableSet } from '../output/sheets.js';
import { permitDocument } from '../output/permitdoc.js';
import { permitMissing } from '../output/permitset.js';
import { planDxf } from '../output/dxf.js';
import { t, tm, setLanguage, chooseLanguage, translateDom, LANGUAGES } from './i18n.js';
import { brief } from '../analysis/brief.js';
import { Trial } from './trial.js';
import { Fixer } from './fixer.js';
import { Store } from './store.js';
import { Variants } from './variants.js';
import { host, key, dataUrl } from './host.js';
import { cloudMenu } from './cloudmenu.js';
import { BudgetTab } from './budgettab.js';
import { messagesTable, partsTable, cuttingTable, shoppingTable, structureTable, physicsTable } from '../output/tables.js';

// the language: ?lang=, the saved choice, the browser, else English; the dictionary before anything is drawn
const params = new URLSearchParams(location.search);
const lang = chooseLanguage(params.get('lang'), localStorage.getItem(key('tfc-lang')), [host?.lang, ...(navigator.languages ?? [])].filter(Boolean));
setLanguage(lang, lang === 'en' ? {} : await fetch(dataUrl(`app/i18n/${lang}.json`)).then((r) => r.json()).catch(() => ({})));
document.documentElement.lang = lang;
translateDom();
const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));
const store = new Store();

const load = async (p) => /** @type {any} */ ( yaml.load(await (await fetch(dataUrl(p))).text()));
const [timber, fasteners, materials, framing, buildingTypes, structure, buildUps, climate, physics, permit, budgetRules, services] = await Promise.all(['catalog/timber_se.yaml', 'catalog/fasteners_se.yaml', 'catalog/materials_se.yaml', 'rules/framing.yaml', 'rules/building_types.yaml', 'rules/structure.yaml', 'rules/buildups.yaml', 'rules/climate.yaml', 'rules/physics.yaml', 'rules/permit.yaml', 'rules/budget.yaml', 'rules/services.yaml'].map(load));
const cat = new Catalog(timber, fasteners, materials), rules = { framing, buildingTypes, structure, buildUps, climate, physics, permit, budget: budgetRules, services };
// header choices: auto, solid, glulam, or a section the user pins (checked by calculation, never replaced)
const headerChoices = [...HEADER_KINDS, ...structure.header.solid_depths.map((h) => `45x${h}`), ...cat.sections(['glulam'])];

/** Project from the share link, else the variant this tab had open or the one worked on last, else the template. */
function initial() {
  try {
    if (location.hash.startsWith('#p=')) return normalise(JSON.parse(decodeURIComponent(escape(atob(location.hash.slice(3))))));
    const saved = store.start();
    if (saved) return normalise(saved);
  } catch (e) { console.warn('Could not read the saved project', e); }
  return referenceHouse();
}
/** A house with an empty plan, to draw from scratch. */
function blankHouse() {
  const p = referenceHouse();
  Object.assign(p.building, { walls: [], openings: [], rooms: [] });
  p.name = 'New house';
  return p;
}
const TEMPLATES = { house: referenceHouse, blank: blankHouse, crawl: crawlHouse, hip: hipHouse, lhip: lHouse, lgable: lGableHouse, mono: monoHouse, twostorey: twoStorey, overhang: overhangHouse, setback: setbackHouse, storeyhalf: storeyAndHalf, storeyhalfpurlins: storeyAndHalfPurlins, storeyhalftie: storeyAndHalfTie, storeyhalfattic: storeyAndHalfAttic, bungalow: bungalowTorsby, annex, garage, extension, leanto: leanTo, shed: gardenShed };
const TEMPLATE_NAMES = [['house', 'House (floor plan)'], ['blank', 'House, empty plan'], ['crawl', 'House on a crawl space'], ['hip', 'House with a hip roof (valmat tak)'], ['lhip', 'L-shaped house with a hip roof (vinkelhus)'], ['lgable', 'L-shaped house with a gable roof and a valley'], ['mono', 'House with a mono-pitch roof (pulpettak)'], ['twostorey', 'House, two storeys'], ['overhang', 'House, two storeys with an overhang (utkragning)'], ['setback', 'House, smaller upper storey with a lean-to roof'], ['storeyhalf', 'House, storey and a half (1½)'], ['storeyhalfpurlins', 'House, 1½ with purlins (åsar)'], ['storeyhalftie', 'House, 1½ with rafters on the floor (sparrtak)'], ['storeyhalfattic', 'Storey and a half on attic trusses (vindsstolar)'], ['bungalow', 'Bungalow with a storage loft, Torsby (passive level)'], ['annex', 'Annex to live in (30 m²)'], ['garage', 'Garage (30 m²)'], ['extension', 'Extension against a house'], ['leanto', 'Extension with a lean-to roof (15 m²)'], ['shed', 'Garden shed']];

// a project from a link is not saved until it is changed; then it becomes a variant beside the user's own
// (in Nextcloud neither is the house one starts with: it becomes a file with the first change)
let shared = location.hash.startsWith('#p='), project = initial(), res = null, firstView = true, lastParts = 0;
/** @type {any} */ let framingMode = null;
const viewer = new Viewer($('#view3d'));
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
$('#other-copy').addEventListener('click', () => { $('#other-tab').hidden = true; variants.copy(project); });
$('#other-close').addEventListener('click', () => { $('#other-tab').hidden = true; });
window.addEventListener('hashchange', () => { if (location.hash.startsWith('#p=')) location.reload(); });   // a link pasted in an open page
const change = () => { own(); fixer.stop(); fixer.said = null; undo.push(JSON.stringify(project)); if (undo.length > 100) undo.shift(); redo.length = 0; };
const restore = (from, to) => { if (!from.length) return; own(); to.push(JSON.stringify(project)); project = normalise(JSON.parse(from.pop())); select(find(project, panel.sel) ? panel.sel : null); update(); };
const editor = new PlanEditor($('#plan'), { project: () => project, layout: () => res?.model.layout ?? null, rules, t, change, commit: () => { panel.render(); update(); }, select: (sel) => select(sel) });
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
function openProject(p) { project = p; firstView = true; uncut(); editor.view = null; editor.storey = 0; select(null); update(); }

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
function newVariant(p) { leave(null); openProject(p); }
function openVariant(id) { const d = store.get(id); if (!d) return; const p = normalise(d.project); leave(id); openProject(p); }
/** Keep the project in this browser; its file in Nextcloud follows. @param {boolean} [quiet] nothing was changed */
function keep(quiet = false) {
  if (shared) return;
  try { store.save(project); if (!quiet) cloud?.changed(); } catch (e) { console.warn('Could not save the project', e); $('#status').textContent = t('This browser has no room left to save: save the project to a file and delete a variant.'); }
}
const variants = new Variants({ bar: $('.variants'), tab: $('#tab-compare'), store, trial, rules, inCloud: (id) => !!cloud?.linked(id), project: () => project, change: () => change(), saved: () => { keep(); stale.add('compare'); stale.add('drawings'); }, open: openVariant, compare: () => { showTab('compare'); $('.output').scrollIntoView({ block: 'start' }); } });
const fixer = new Fixer($('#tab-checks'), { rules, trial, templates: TEMPLATES, names: TEMPLATE_NAMES, open: (key, p) => newVariant(p), apply: (p) => { change(); project = p; if (!find(project, panel.sel)) select(null); panel.render(); update(); } });
const budgetTab = new BudgetTab($('#tab-budget'), { project: () => project, brief: () => brief(res), rules, change: () => change(), saved: () => { keep(); stale.add('compare'); } });

/** Select an object in every view: { kind, id }, a settings group ({ kind: 'group' }), or null. */
function select(sel) {
  panel.show(sel);
  editor.show(panel.sel);
  mark();
  // on a phone the panel is a sheet over the lower half: bring the view with the object above it
  if (panel.sel && window.innerWidth < 900) document.querySelector($('.stage').dataset.show === '3d' ? '#view3d' : '.ed-svg')?.scrollIntoView({ block: 'start' });
}
/** Turn the 3D view to the selected object; an object inside the house shows with the roof cut away, until the user closes the cut or another project opens. */
function lookAtSelected() {
  const f = find(project, panel.sel), loops = f ? outline3d(f, res?.model.layout) : [];
  if (!f || !loops.length) return;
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
  viewer.setPanes(all(project).filter((f) => f.kind === 'opening').flatMap((f) => outline3d(f, layout).map((loop) => ({ ref: { kind: 'opening', id: f.id }, loop }))));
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
  $('#tab-drawings').innerHTML = `<p>${project.kind === 'house' ? `<button id="permit-set">${t('Permit drawings in Swedish (bygglov, A3)')}</button> <button id="permit-doc">${t('Permit document in Swedish')}</button> ` : ''}<button id="print-set">${t('Print or save as PDF (A3)')}</button> <button id="dxf">${t('Floor plan as DXF')}</button></p>`
    + (miss.length ? `<p class="small">${t('For a complete permit set, fill in under Building permit (bygglov) in the form')}: ${miss.join('; ')}.</p>` : '')
    + (problems.length ? `<ul class="messages">${problems.map((p) => `<li class="msg warning">${p}</li>`).join('')}</ul>` : '')
    + `<p class="small">${t('A3 landscape sheets at true scale. Print with the printer set to A3 and "actual size" (no fitting to the page).')}</p>`
    + sheets.map((s) => `<div class="sheet-box"><h4>${s.id} ${t(s.title)} · ${s.scales}</h4>${s.svg.replace(/width="420mm" height="297mm"/, 'width="100%"')}</div>`).join('');
}

// ---------- running the pipeline ----------
// On the page by default; in a module worker with ?worker=1, the model coming back as plain data. The worker keeps the
// page free while the pipeline runs, but copying the model back (structured clone of ~1 700 parts with their faces)
// costs more than it saves (two-storey house: ~290 ms from a change to the painted 3D view against ~240 ms on the
// page), so it is opt-in.
const worker = makeWorker();
function makeWorker() {
  if (params.get('worker') !== '1' || typeof Worker === 'undefined') return null;
  try {
    const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    w.postMessage({ init: { timber, fasteners, materials, rules } });
    return w;
  } catch (e) { console.warn('No module worker: the pipeline runs on the page', e); return null; }
}
/** @type {Map<number, { resolve: (r: any) => void, reject: (e: any) => void }>} */
const waiting = new Map();
let useWorker = !!worker;
if (worker) {
  worker.onmessage = (e) => {
    const w = waiting.get(e.data.id); waiting.delete(e.data.id);
    if (!w) return;
    if (e.data.error) w.reject(new Error(e.data.error)); else w.resolve(e.data.res);
  };
  // a worker that cannot load (an old browser, a module that fails): run on the page from now on
  worker.onerror = (e) => {
    console.warn('The pipeline worker failed; running on the page', e.message);
    useWorker = false; worker.terminate();
    for (const [, w] of waiting) w.reject(null);   // update() runs them again on the page
    waiting.clear();
  };
}
let seq = 0;
/** @returns {Promise<any>} */
function compute(p) {
  if (!useWorker) { try { return Promise.resolve(run(p, cat, rules)); } catch (e) { return Promise.reject(e); } }
  const id = ++seq;
  return new Promise((resolve, reject) => { waiting.set(id, { resolve: (r) => resolve({ ...r, project: p }), reject }); /** @type {Worker} */ (worker).postMessage({ id, project: p }); });
}

// ---------- updating ----------
// One run at a time: a change while it runs asks for one more run with the latest project. Number and text fields
// wait 250 ms (`later`), so the arrows of a number field or a quick edit give one run.
let timer = 0, running = null, again = false;
/** @type {Promise<void>} */ let settled = Promise.resolve();
let settle = () => {};
const busy = (on) => {
  if (on && !document.body.dataset.busy) { document.body.dataset.busy = '1'; settled = new Promise((r) => { settle = r; }); }
  if (!on) { delete document.body.dataset.busy; settle(); }
};
/** Wait for the latest result (a pending delayed run starts now). */
function ready() { if (timer) update(); return settled; }
function later() { clearTimeout(timer); busy(true); timer = setTimeout(update, 250); }

function update() {
  clearTimeout(timer); timer = 0;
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
    if (!timer) busy(false);
  });
}

/** Show a new result: 3D, the status, and the open tab (the others are marked stale and drawn when opened). */
function present() {
  viewer.show(res, !firstView && lastParts > 0); firstView = false; lastParts = res.model.parts.length;   // refit once there is something to see
  const errors = res.model.messages.filter((m) => m.type === 'error').length, warnings = res.model.messages.filter((m) => m.type === 'warning').length;
  $('#status').textContent = `${res.model.parts.length} ${t('parts')} · ${Math.round(res.costs.total).toLocaleString('sv-SE')} kr ${t('material')} · ${errors} ${t('errors')}, ${warnings} ${t('warnings')}`;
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
  checks: () => { $('#tab-checks').innerHTML = messagesTable(res, t, tm); linkMessages(); fixer.show(res); },
  plan: () => { $('#tab-plan').innerHTML = (res.model.layout?.storeys ?? [0]).map((_, k) => planDrawing(res.model, t, { storey: k })).join(''); },
  structure: () => { $('#tab-structure').innerHTML = structureTable(res, t, tm); },
  energy: () => { $('#tab-energy').innerHTML = physicsTable(res, t); },
  walls: () => {
    $('#tab-walls').innerHTML = `<div class="framing-host"></div>` + [...(res.model.members?.keys() ?? [])].map((w) => wallDrawing(w, res.model, t)).join('') + gablesOf(res.model).map((G) => gableDrawing(res.model, G, t) + gableDrawing(res.model, G, t, { battens: true })).join('');
    framingMode?.render();
  },
  drawings: () => drawings(),
  parts: () => { $('#tab-parts').innerHTML = partsTable(res, t); },
  cutting: () => { $('#tab-cutting').innerHTML = cuttingTable(res, t); },
  shopping: () => { $('#tab-shopping').innerHTML = shoppingTable(res, t, tm); },
  budget: () => budgetTab.render(),
  compare: () => { variants.compare(); },
};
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
    b.addEventListener('click', () => { select({ kind: f.kind, id: f.id }); lookAtSelected(); $('.views').scrollIntoView({ block: 'nearest' }); });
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
$('#new').addEventListener('click', () => newVariant(project.kind === 'house' ? referenceHouse() : gardenShed()));
$('#save').addEventListener('click', () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' }));
  a.download = `${project.name.replace(/[^\w-]+/g, '_')}.json`; a.click();
});
$('#open').addEventListener('change', async (e) => {
  const f = /** @type {HTMLInputElement} */ (e.target).files?.[0];
  if (!f) return;
  try {
    const doc = JSON.parse(await f.text());   // beside the projects there are: nothing is replaced
    if (doc.buildings) {
      // a home_electrical_plans project: its floors become the storeys of a house (ground floor and the one above)
      const B = project.kind === 'house' ? project.building.buildUps : { exterior: 'wall_standard_195', interior: 'interior_70' };
      const r = fromProject(doc, { buildUps: rules.buildUps, sheathing: project.building.sheathing || undefined, exterior: B.exterior, interior: B.interior, name: doc.name ?? f.name });
      if (!r.project) throw new Error(r.messages.map(tm).join(' '));
      newVariant(normalise(r.project));
      if (r.messages.length) alert(r.messages.map(tm).join('\n'));
    } else newVariant(normalise(doc));
  } catch (err) { alert(`${t('Could not open the project')}: ${err.message}`); }
  /** @type {HTMLInputElement} */ (e.target).value = '';   // the same file can be opened again
});
$('#import').addEventListener('change', async (e) => {
  const input = /** @type {HTMLInputElement} */ (e.target), f = input.files?.[0];
  if (!f) return;
  $('#status').textContent = t('Reading the plan …');
  try {
    const bu = project.kind === 'house' ? project.building.buildUps : { exterior: 'wall_standard_195', interior: 'interior_70' };
    const ocr = confirm(t('Read the room names in the image (OCR)? The first time this downloads about 20 MB.'));
    const r = await importImage(f, rules, { ...bu, ask: (q, d) => prompt(t(q), d), ocr, onProgress: (s, p) => { $('#status').textContent = `${t('Reading the text (OCR)')} ${Math.round(p * 100)} %`; } });
    if (!r.project) throw new Error(r.messages.map(tm).join(' '));
    change(); editor.background = /** @type {any} */ (r).background; openProject(r.project);
    if ($('.stage').dataset.show === '3d') showView('plan');
    if (r.messages.length) alert(r.messages.map(tm).join('\n'));
  } catch (err) { alert(`${t('Could not import the plan')}: ${err.message}`); update(); }
  input.value = '';
});
$('#export-el').addEventListener('click', async () => {
  if (project.kind !== 'house') return;
  await ready();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(toElectricalProject(project, rules.buildUps, res?.model?.layout), null, 2)], { type: 'application/json' }));
  a.download = `${project.name.replace(/[^\w-]+/g, '_')}-electrical.json`; a.click();
});
$('#export-calc').addEventListener('click', async () => {
  await ready();
  if (!res) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([calcReport(res, t, { tm })], { type: 'text/html' }));
  a.download = `${project.name.replace(/[^\w-]+/g, '_')}-calculations.html`; a.click();
});
$('#tab-drawings').addEventListener('click', async (e) => {
  await ready();
  const id = /** @type {HTMLElement} */ (e.target).id, name = project.name.replace(/[^\w-]+/g, '_');
  const save = (text, type, file) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = file; a.click(); };
  if (id === 'print-set') { const w = window.open(URL.createObjectURL(new Blob([printableSet(sheets, project.name)], { type: 'text/html' }))); if (!w) save(printableSet(sheets, project.name), 'text/html', `${name}-drawings.html`); }
  if (/^permit-/.test(id) && res) {
    // the municipality reads Swedish, whatever the language of the app
    const sv = await swedish(), show = (html, file) => { const w = window.open(URL.createObjectURL(new Blob([html], { type: 'text/html' }))); if (!w) save(html, 'text/html', file); };
    if (id === 'permit-set') show(printableSet(drawingSet(res, rules, sv, { only: 'A' }), `${project.name} – bygglovsritningar`, 'sv'), `${name}-bygglov.html`);
    else show(permitDocument(res, rules, sv, {}), `${name}-bygglov-dokument.html`);
  }
  if (id === 'dxf' && res) save(planDxf(res.model), 'application/dxf', `${name}-plan.dxf`);
});
/** The texts in Swedish. @returns {Promise<(s: string) => string>} */
async function swedish() {
  const book = await fetch(dataUrl('app/i18n/sv.json')).then((r) => r.json());
  return (s) => book[s] || (s ?? '');
}
$('#undo').addEventListener('click', () => restore(undo, redo));
$('#redo').addEventListener('click', () => restore(redo, undo));
document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || /INPUT|SELECT|TEXTAREA/.test(/** @type {HTMLElement} */ (e.target).tagName)) return;
  if (e.key === 'z' && !e.shiftKey) { e.preventDefault(); restore(undo, redo); }
  if (e.key === 'y' || (e.key === 'z' && e.shiftKey)) { e.preventDefault(); restore(redo, undo); }
});
// Google Drive, when this site has its keys (app/drive.json)
if (!host) driveMenu({ $, t, variant: () => store.id, keep, project: () => project, open: (p) => newVariant(normalise(p)),
  replace: (p) => { change(); project = normalise(p); if (!find(project, panel.sel)) select(null); panel.render(); update(); } }).catch((e) => console.warn('Google Drive', e));
$('#share').addEventListener('click', async () => {
  const url = `${host?.share ?? location.origin + location.pathname}#p=${btoa(unescape(encodeURIComponent(JSON.stringify(project))))}`;
  if (!host) history.replaceState(null, '', url);
  try { await navigator.clipboard.writeText(url); $('#status').textContent = t('Link copied to the clipboard.'); } catch { prompt(t('Copy this link'), url); }
});

// the language choice: saved, then the page reloads in it (every text is drawn again)
const langSel = /** @type {HTMLSelectElement} */ ($('#lang'));
langSel.innerHTML = Object.entries(LANGUAGES).map(([k, v]) => `<option value="${k}" ${k === lang ? 'selected' : ''}>${v}</option>`).join('');
langSel.addEventListener('change', () => { localStorage.setItem(key('tfc-lang'), langSel.value); const u = new URL(location.href); u.searchParams.delete('lang'); location.href = u.href; });

showView(localStorage.getItem(key('tfc-view')) ?? (window.innerWidth < 900 ? 'plan' : 'both'));
if (host) await startCloud();
form();
update();
cloud?.begin();

/** In Nextcloud: every variant is a file. The one that was open here, else the latest file, else the house to start with. */
async function startCloud() {
  $('#save').textContent = t('Download'); // variants are saved by themselves: this button makes a copy
  const kept = !!store.id;
  cloud = cloudMenu({
    button: $('#cloud'), ext: '.timberframe.json', folder: 'Timber frame', plans: {
      id: () => (shared ? null : store.id), project: () => project, keep: () => keep(true),
      clean: (p) => { if (!p?.building || typeof p.building !== 'object') throw new Error('not a project'); return normalise(p); },
      list: () => store.list().map((v) => ({ id: v.id, name: variants.label(v.project) })), read: (id) => store.get(id)?.project ?? null,
      open: openVariant, add: newVariant, take: (p) => { change(); project = p; if (!find(project, panel.sel)) select(null); panel.render(); update(); },
      link: (id) => store.link(id), setLink: (id, link) => store.setLink(id, link),
      busy: () => !!timer || !!editor.drag, fresh: () => newVariant(project.kind === 'house' ? referenceHouse() : gardenShed()),
    },
  });
  if (!kept) { shared = true; await cloud.first(); }
}
