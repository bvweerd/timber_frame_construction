// Files in and out: save and open a project, a plan from an image or from the electrical planner, and what goes to others: the
// calculation report, the drawing set, the permit papers, the DXF and the IFC model.
import { fromProject, toElectricalProject } from '../import/electrical.js';
import { calcReport } from '../output/report.js';
import { drawingSet, printableSet } from '../output/sheets.js';
import { permitDocument } from '../output/permitdoc.js';
import { dxfBytes, planDxf } from '../output/dxf.js';
import { modelIfc, ifcState } from '../output/ifc.js';
import { importImage } from './importer.js';
import { dataUrl } from './common/host.js';
import { fileName } from './common/cloud.js';
import { t, tm } from './i18n.js';
import { download } from './common/shell.js';

const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));

/** The texts in Swedish. @returns {Promise<(s: string) => string>} */
async function swedish() {
  const book = await fetch(dataUrl('app/i18n/sv.json')).then((r) => r.json());
  return (s) => book[s] || (s ?? '');
}
/** In a window of its own to print; a file where the browser allows none. @param {string} html @param {string} file */
function show(html, file) { if (!window.open(URL.createObjectURL(new Blob([html], { type: 'text/html' })))) download(file, html, 'text/html'); }

/**
 * @param {{ rules: any, project: () => any, res: () => any, sheets: () => any[], ready: () => Promise<void>, add: (p: any) => void,
 *   draw: (p: any, background: any) => void, again: () => void }} o add: a project beside the ones there are; draw: into the plan that is
 *   open, with the picture it was read from; ready: wait for the latest result
 */
export function files(o) {
  const { rules, add } = o, file = (end) => fileName(o.project().name, end);
  $('#save').addEventListener('click', () => download(file('.json'), JSON.stringify(o.project(), null, 2)));
  $('#open').addEventListener('change', async (e) => {
    const f = /** @type {HTMLInputElement} */ (e.target).files?.[0];
    if (!f) return;
    try {
      const doc = JSON.parse(await f.text());   // beside the projects there are: nothing is replaced
      if (doc.buildings) {
        // a home_electrical_plans project: its floors become the storeys of a house (ground floor and the one above)
        const B = o.project().kind === 'house' ? o.project().building.buildUps : { exterior: 'wall_standard_195', interior: 'interior_70' };
        const r = fromProject(doc, { buildUps: rules.buildUps, sheathing: o.project().building.sheathing || undefined, exterior: B.exterior, interior: B.interior, name: doc.name ?? f.name });
        if (!r.project) throw new Error(r.messages.map(tm).join(' '));
        add(r.project);
        if (r.messages.length) alert(r.messages.map(tm).join('\n'));
      } else add(doc);
    } catch (err) { alert(`${t('Could not open the project')}: ${err.message}`); }
    /** @type {HTMLInputElement} */ (e.target).value = '';   // the same file can be opened again
  });
  $('#import').addEventListener('change', async (e) => {
    const input = /** @type {HTMLInputElement} */ (e.target), f = input.files?.[0];
    if (!f) return;
    $('#status').textContent = t('Reading the plan …');
    try {
      const bu = o.project().kind === 'house' ? o.project().building.buildUps : { exterior: 'wall_standard_195', interior: 'interior_70' };
      const ocr = !navigator.onLine || confirm(t('Read the room names in the image (OCR)? The first time this downloads about 20 MB.'));
      const r = await importImage(f, rules, { ...bu, ask: (q, d) => prompt(t(q), d), ocr, onProgress: (s, p) => { $('#status').textContent = `${t('Reading the text (OCR)')} ${Math.round(p * 100)} %`; } });
      if (!r.project) throw new Error(r.messages.map(tm).join(' '));
      o.draw(r.project, /** @type {any} */ (r).background);
      if (r.messages.length) alert(r.messages.map(tm).join('\n'));
    } catch (err) { alert(`${t('Could not import the plan')}: ${err.message}`); o.again(); }
    input.value = '';
  });
  $('#export-el').addEventListener('click', async () => {
    if (o.project().kind !== 'house') return;
    await o.ready();
    download(file('-electrical.json'), JSON.stringify(toElectricalProject(o.project(), rules.buildUps, o.res()?.model?.layout), null, 2));
  });
  $('#export-calc').addEventListener('click', async () => {
    await o.ready();
    if (o.res()) download(file('-calculations.html'), calcReport(o.res(), t, { tm }), 'text/html');
  });
  const ifc = () => {
    const res = o.res(), { empty, errors, leftOut } = ifcState(res);
    if (empty) { alert(t('There is nothing to export yet: draw the exterior walls of the building first.')); return; }
    let text; try { text = modelIfc(res, { t, tm, date: new Date() }); } catch (err) { alert(`${t('The IFC file could not be made')}: ${err.message}`); return; }
    download(file('.ifc'), text, 'application/x-step');
    const say = [errors && t('Open errors in this building: {n}. The IFC file names them; solve them before the structural engineer works with the model.', { n: errors }),
      leftOut && t('Parts without a usable shape, left out of the IFC file: {n}. Finish the plan first.', { n: leftOut })].filter(Boolean);
    if (say.length) alert(say.join('\n\n'));
  };
  $('#export-ifc').addEventListener('click', async () => { await o.ready(); ifc(); });
  $('#tab-drawings').addEventListener('click', async (e) => {
    await o.ready();
    const id = /** @type {HTMLElement} */ (e.target).id, res = o.res();
    if (id === 'print-set') show(printableSet(o.sheets(), o.project().name), file('-drawings.html'));
    if (/^permit-/.test(id) && res) {
      const sv = await swedish();   // the municipality reads Swedish, whatever the language of the app
      if (id === 'permit-set') show(printableSet(drawingSet(res, rules, sv, { only: 'A' }), `${o.project().name} – bygglovsritningar`, 'sv'), file('-bygglov.html'));
      else show(permitDocument(res, rules, sv, {}), file('-bygglov-dokument.html'));
    }
    if (id === 'dxf' && res) download(file('-plan.dxf'), dxfBytes(planDxf(res.model)), 'application/dxf');
    if (id === 'ifc') ifc();
  });
}
