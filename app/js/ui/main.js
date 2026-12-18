// The app: load catalogue and rules, keep the project (autosave in localStorage, share link in the URL hash,
// save/load as a file), run the pipeline on every change and show 3D, wall drawings and lists.
// Phase 1: a form for the building and its openings; the floor plan editor follows in phase 4.
import yaml from 'js-yaml';
import { Catalog } from '../core/catalog.js';
import { friggebod, normalise, LIMITS, WALLS } from '../core/project.js';
import { run } from '../analysis/index.js';
import { Viewer } from '../output/viewer3d.js';
import { wallDrawing } from '../output/walldrawing.js';
import { planDrawing } from '../output/plandrawing.js';
import { messagesTable, partsTable, cuttingTable, shoppingTable, structureTable } from '../output/tables.js';

const t = (s) => s;                                   // translations follow in phase 11 (English is the key)
const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));
const KEY = 'tfc-project';

const load = async (p) => yaml.load(await (await fetch(new URL(`../../../${p}`, import.meta.url))).text());
const [timber, fasteners, framing, buildingTypes, structure] = await Promise.all(['catalog/timber_se.yaml', 'catalog/fasteners_se.yaml', 'rules/framing.yaml', 'rules/building_types.yaml', 'rules/structure.yaml'].map(load));
const cat = new Catalog(timber, fasteners), rules = { framing, buildingTypes, structure };

/** Project from the share link, else the autosave, else the template. */
function initial() {
  try {
    if (location.hash.startsWith('#p=')) return normalise(JSON.parse(decodeURIComponent(escape(atob(location.hash.slice(3))))));
    const saved = localStorage.getItem(KEY);
    if (saved) return normalise(JSON.parse(saved));
  } catch (e) { console.warn('Could not read the saved project', e); }
  return friggebod();
}

let project = initial(), res = null, firstView = true;
const viewer = new Viewer($('#view3d'));

function form() {
  const B = project.building;
  const num = (id, label, value, lim, path) => `<label>${t(label)} <input type="number" data-path="${path}" value="${value}" min="${lim.min}" max="${lim.max}" step="${lim.step}"></label>`;
  const types = Object.entries(rules.buildingTypes).map(([k, v]) => `<option value="${k}" ${project.settings.buildingType === k ? 'selected' : ''}>${v.name}</option>`).join('');
  const openings = B.openings.map((o, i) => `<tr data-i="${i}"><td>${o.id}</td>
    <td><select data-o="wall">${WALLS.map((w) => `<option ${o.wall === w ? 'selected' : ''}>${w}</option>`).join('')}</select></td>
    <td><select data-o="kind">${['door', 'window'].map((k) => `<option ${o.kind === k ? 'selected' : ''}>${k}</option>`).join('')}</select></td>
    <td><input type="number" data-o="centre" value="${Math.round(o.centre)}" step="10"></td>
    <td><input type="number" data-o="width" value="${o.width}" step="100" min="500" max="5000"></td>
    <td><input type="number" data-o="height" value="${o.height ?? ''}" step="100" placeholder="auto"></td>
    <td><input type="number" data-o="sill" value="${o.sill ?? ''}" step="50" placeholder="auto" ${o.kind === 'door' ? 'disabled' : ''}></td>
    <td><select data-o="header" title="${t('auto: the smallest section that passes the calculation, solid timber before glulam')}">${['auto', 'solid', 'glulam'].map((k) => `<option value="${k}" ${(o.header ?? 'auto') === k ? 'selected' : ''}>${t(k === 'glulam' ? 'limträ' : k)}</option>`).join('')}</select></td>
    <td><button data-del="${i}" title="${t('Remove')}">×</button></td></tr>`).join('');
  $('#form').innerHTML = `
    <label>${t('Building type')} <select data-path="settings.buildingType">${types}</select></label>
    ${num('length', 'Length (front)', B.length, LIMITS.length, 'building.length')}
    ${num('depth', 'Depth', B.depth, LIMITS.depth, 'building.depth')}
    ${num('wallHeight', 'Wall height', B.wallHeight, LIMITS.wallHeight, 'building.wallHeight')}
    ${num('pitch', 'Roof pitch (°)', B.roof.pitch, LIMITS.pitch, 'building.roof.pitch')}
    ${num('overhang', 'Roof overhang', B.roof.overhang, LIMITS.overhang, 'building.roof.overhang')}
    <h3>${t('Site and loads')}</h3>
    <label title="${t('characteristic snow load on the ground for the municipality (EKS, table C-1)')}">${t('Snow load sk (kN/m²)')} <input type="number" data-path="site.snowLoad" value="${project.site.snowLoad}" min="0.5" max="6" step="0.5"></label>
    <label>${t('Safety class')} <select data-path="settings.safetyClass" data-number>${[1, 2, 3].map((k) => `<option ${project.settings.safetyClass === k ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
    <label class="check"><input type="checkbox" data-path="heated" ${project.heated ? 'checked' : ''}> ${t('Heated (service class 1)')}</label>
    <h3>${t('Doors and windows')}</h3>
    <table class="openings"><thead><tr><th></th><th>${t('Wall')}</th><th>${t('Kind')}</th><th title="${t('offset of the centre from the middle of the wall')}">${t('Centre')}</th><th>${t('Width')}</th><th>${t('Height')}</th><th>${t('Sill')}</th><th title="${t('header over the opening')}">${t('Header')}</th><th></th></tr></thead><tbody>${openings}</tbody></table>
    <button id="add-window">${t('+ window')}</button> <button id="add-door">${t('+ door')}</button>
    <p class="small">${t('Sizes in mm (rough opening). Centre: offset from the middle of the wall; front/back from left to right seen from the front, left/right from front to back.')}</p>`;
}

function set(path, value) {
  const keys = path.split('.'); let o = project;
  for (const k of keys.slice(0, -1)) o = o[k];
  o[keys[keys.length - 1]] = value;
}

function update() {
  localStorage.setItem(KEY, JSON.stringify(project));
  res = run(project, cat, rules);
  viewer.show(res, !firstView); firstView = false;
  const errors = res.model.messages.filter((m) => m.type === 'error').length, warnings = res.model.messages.filter((m) => m.type === 'warning').length;
  $('#status').textContent = `${res.model.parts.length} ${t('parts')} · ${Math.round(res.costs.total).toLocaleString('sv-SE')} kr · ${errors} ${t('errors')}, ${warnings} ${t('warnings')}`;
  $('#tab-checks').innerHTML = messagesTable(res, t);
  $('#tab-plan').innerHTML = planDrawing(res.model, t);
  $('#tab-structure').innerHTML = structureTable(res, t);
  $('#tab-walls').innerHTML = WALLS.map((w) => wallDrawing(w, res.model, t)).join('');
  $('#tab-parts').innerHTML = partsTable(res, t);
  $('#tab-cutting').innerHTML = cuttingTable(res, t);
  $('#tab-shopping').innerHTML = shoppingTable(res, t);
}

$('#form').addEventListener('change', (e) => {
  const el = /** @type {HTMLInputElement} */ (e.target);
  if (el.dataset.path) set(el.dataset.path, el.type === 'checkbox' ? el.checked : el.type === 'number' || 'number' in el.dataset ? Number(el.value) : el.value);
  const row = el.closest('tr[data-i]');
  if (row && el.dataset.o) {
    const o = project.building.openings[Number(/** @type {HTMLElement} */ (row).dataset.i)], k = el.dataset.o;
    o[k] = el.type === 'number' ? (el.value === '' ? null : Number(el.value)) : el.value;
    if (k === 'kind' && o.kind === 'door') o.sill = null;
    form();
  }
  update();
});
$('#form').addEventListener('click', (e) => {
  const el = /** @type {HTMLElement} */ (e.target);
  const nextId = (p) => `${p}${1 + Math.max(0, ...project.building.openings.filter((o) => o.id.startsWith(p)).map((o) => Number(o.id.slice(1)) || 0))}`;
  if (el.dataset.del) project.building.openings.splice(Number(el.dataset.del), 1);
  else if (el.id === 'add-window') project.building.openings.push({ id: nextId('w'), wall: 'back', kind: 'window', centre: 0, width: 700, height: 800, sill: null, header: 'auto' });
  else if (el.id === 'add-door') project.building.openings.push({ id: nextId('d'), wall: 'back', kind: 'door', centre: 0, width: 900, height: null, hinge: 'left', header: 'auto' });
  else return;
  form(); update();
});
for (const b of document.querySelectorAll('.tabs button')) b.addEventListener('click', () => {
  for (const x of document.querySelectorAll('.tabs button, .tab')) x.classList.remove('on');
  b.classList.add('on'); $(`#tab-${/** @type {HTMLElement} */ (b).dataset.tab}`).classList.add('on');
});
for (const c of document.querySelectorAll('[data-layer]')) c.addEventListener('change', () => viewer.setLayer(/** @type {HTMLElement} */ (c).dataset.layer, /** @type {HTMLInputElement} */ (c).checked));
$('#new').addEventListener('click', () => { if (confirm(t('Start again from the template? The current project is replaced.'))) { project = friggebod(); firstView = true; form(); update(); } });
$('#save').addEventListener('click', () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' }));
  a.download = `${project.name.replace(/[^\w-]+/g, '_')}.json`; a.click();
});
$('#open').addEventListener('change', async (e) => {
  const f = /** @type {HTMLInputElement} */ (e.target).files?.[0];
  if (!f) return;
  try { project = normalise(JSON.parse(await f.text())); firstView = true; form(); update(); } catch (err) { alert(`${t('Could not open the project')}: ${err.message}`); }
});
$('#share').addEventListener('click', async () => {
  const url = `${location.origin}${location.pathname}#p=${btoa(unescape(encodeURIComponent(JSON.stringify(project))))}`;
  history.replaceState(null, '', url);
  try { await navigator.clipboard.writeText(url); $('#status').textContent = t('Link copied to the clipboard.'); } catch { prompt(t('Copy this link'), url); }
});

form();
update();
