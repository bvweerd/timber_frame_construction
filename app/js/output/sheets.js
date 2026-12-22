// The drawing set on A3 sheets (420 × 297 mm, landscape): every view at a true scale chosen from the scales a builder
// expects (the first one that fits its cell), a frame and a title block. A view that does not fit at any of its scales
// is placed at the last one and reported in `problems` – never cut off silently. docs/plan.md §2, phase 8.
import { planDrawing } from './plandrawing.js';
import { elevationDrawing, sectionDrawing } from './elevation.js';
import { viewFrame, esc } from './project2d.js';
import { sitePlan, roofFramingPlan, slabPlan, buildUpDrawing, horizontalBuildUps } from './siteplan.js';
import { projectRules } from '../core/buildups.js';
import { wallDrawing } from './walldrawing.js';
import { trussDrawing } from './trussdrawing.js';
import { stairSide, stairSection } from './stairdrawing.js';
import { detailDrawings } from './details.js';
import { dormersOf, dormerDrawing } from './dormerdrawing.js';

export const A3 = { w: 420, h: 297 };
const AREA = { x: 22, y: 12, w: 386, h: 238 };            // drawing area inside the frame, above the title block

/** viewBox and px-per-mm of a view's SVG. @param {string} svg */
function measure(svg) {
  const vb = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg), s = /data-s="([\d.e-]+)"/.exec(svg);
  return vb && s ? { w: Number(vb[1]), h: Number(vb[2]), s: Number(s[1]) } : null;
}

/**
 * Place a view in a cell at the first scale that fits. @param {string} svg @param {number[]} scales e.g. [50, 100]
 * @param {{ x: number, y: number, w: number, h: number }} cell
 */
export function place(svg, scales, cell) {
  const m = measure(svg);
  if (!m) return null;
  const text = !scales;                                           // a text block: its viewBox is in paper mm
  scales = scales ?? [1];
  const size = (d) => [m.w / m.s / d, m.h / m.s / d];              // paper mm
  const scale = scales.find((d) => { const [w, h] = size(d); return w <= cell.w + 0.01 && h <= cell.h + 0.01; }) ?? scales[scales.length - 1];
  const [w, h] = size(scale), fits = w <= cell.w + 0.01 && h <= cell.h + 0.01;
  const x = cell.x + Math.max(0, (cell.w - w) / 2), y = text ? cell.y : cell.y + Math.max(0, (cell.h - h) / 2);
  const inner = svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  const font = /font-family="([^"]+)"/.exec(svg)?.[1] ?? 'sans-serif';
  return {
    scale, fits, w, h,
    svg: `<svg x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" viewBox="0 0 ${m.w} ${m.h}" font-family="${font}" font-size="11" class="view">${inner}</svg>`
      + (text ? '' : `<text x="${(x + w).toFixed(1)}" y="${(y + 3).toFixed(1)}" text-anchor="end" font-size="3" font-family="sans-serif">1:${scale}</text>`),
    text,
  };
}

/** Split the drawing area into a grid of cells. */
function grid(cols, rows) {
  const g = 6, w = (AREA.w - (cols - 1) * g) / cols, h = (AREA.h - (rows - 1) * g) / rows, out = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push({ x: AREA.x + c * (w + g), y: AREA.y + r * (h + g), w, h });
  return out;
}

/** One sheet: frame, title block and the placed views. */
function sheet(id, title, views, meta, t) {
  const placed = views.map(([svg, scales, cell]) => ({ ...place(svg, scales, cell), svg0: svg })).filter((p) => p.svg);
  const problems = placed.filter((p) => !p.fits).map((p) => `${id}: a view does not fit at 1:${p.scale}`);
  const scales = [...new Set(placed.filter((p) => !p.text).map((p) => `1:${p.scale}`))].join(', ') || '–';
  const tb = { x: 230, y: 256, w: 178, h: 31 };
  const row = (y, label, value, size = 3.2) => `<text x="${tb.x + 2}" y="${tb.y + y}" font-size="2.2" fill="#666">${esc(t(label))}</text><text x="${tb.x + 26}" y="${tb.y + y}" font-size="${size}">${esc(value)}</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${A3.w} ${A3.h}" width="${A3.w}mm" height="${A3.h}mm" class="sheet" data-sheet="${esc(id)}" font-family="sans-serif">
<rect width="${A3.w}" height="${A3.h}" fill="#fff"/>
<rect x="20" y="10" width="390" height="277" fill="none" stroke="#000" stroke-width="0.5"/>
${placed.map((p) => p.svg).join('\n')}
<rect x="${tb.x}" y="${tb.y}" width="${tb.w}" height="${tb.h}" fill="#fff" stroke="#000" stroke-width="0.35"/>
<line x1="${tb.x}" y1="${tb.y + 9}" x2="${tb.x + tb.w}" y2="${tb.y + 9}" stroke="#000" stroke-width="0.2"/>
${row(6.5, 'Project', meta.project, 3.4)}${row(15, 'Drawing', t(title), 3.6)}${row(21, 'Scale', `${scales} (A3)`)}${row(27, 'Date', meta.date)}
<text x="${tb.x + tb.w - 3}" y="${tb.y + 26}" text-anchor="end" font-size="7" font-weight="bold">${esc(id)}</text>
<text x="${tb.x + tb.w - 3}" y="${tb.y + 15}" text-anchor="end" font-size="2.2">${esc(t('sheet'))} ${meta.n}/${meta.of}</text>
<text x="22" y="${tb.y + 5}" font-size="2.4">${esc(t('Planning basis – checked against the rules named in the app, not an approved design.'))}</text>
<text x="22" y="${tb.y + 9}" font-size="2.4">${esc(t('The structural engineer, the kontrollansvarig and the municipality decide. Dimensions in mm.'))}</text>
<text x="22" y="${tb.y + 13}" font-size="2.4">${esc(t('Made with the timber frame designer'))}${meta.version ? ` ${esc(meta.version)}` : ''}.</text>
</svg>`;
  return { id, title, scales, svg, problems };
}

/**
 * The drawing set of a project. @param {any} res the result of run() @param {any} rules
 * @param {(s: string) => string} [t] @param {{ date?: string, version?: string }} [o]
 * @returns {{ id: string, title: string, scales: string, svg: string, problems: string[] }[]}
 */
export function drawingSet(res, rules, t = (x) => x, o = {}) {
  const M = res.model, P = res.project, house = P.kind === 'house';
  const north = P.site?.north ?? 0, full = [AREA], quad = grid(2, 2), two = grid(1, 2);
  const list = [];
  const add = (id, title, views) => list.push([id, title, views.filter(([svg]) => svg)]);
  const storeys = M.layout?.storeys?.length ?? 1;
  add('A-01', storeys > 1 ? 'Ground floor plan' : 'Floor plan', [[planDrawing(M, t), [50, 100, 200], full[0]]]);
  for (let k = 1; k < storeys; k++) add(`A-01-${k + 1}`, 'Upper floor plan', [[planDrawing(M, t, { storey: k }), [50, 100, 200], full[0]]]);
  // no elevation of a side that is the existing building (an extension)
  const against = (d) => (M.layout?.existing ?? []).some((w) => { const n = viewFrame(d, north).n; return -(n[0] * w.v[0] + n[1] * w.v[1]) > 0.9; });
  add('A-02', 'Elevations', ['S', 'E', 'N', 'W'].map((d, i) => [d, i]).filter(([d]) => !against(d)).map(([d, i]) => [elevationDrawing(M, d, t, { north }), [50, 100, 200], quad[i]]));
  if (house) {
    const ext = rules.buildUps[P.building.buildUps.exterior], int = rules.buildUps[P.building.buildUps.interior], H = horizontalBuildUps(projectRules(P, rules), M.layout?.slab, M.layout?.roofFrame), crawl = M.layout?.slab?.kind === 'crawl';
    const notes = [`${t('Roof')}: ${P.building.roof.covering.replace(/_/g, ' ')} ${P.building.roof.pitch}°, ${t(P.building.roof.structure === 'ridge_beam' ? 'rafters on a limträ ridge beam' : P.building.roof.structure === 'rafter_tie' ? (P.building.storeys?.length ? 'rafters with the floor as tie (sparrtak)' : (P.building.roof.loft?.kind === 'warm' ? 'rafter pairs with the ceiling joists as tie (sparrtak), insulated storage attic up to the collar ties' : 'rafter pairs with the ceiling joists as tie (sparrtak), cold attic'))  : P.building.roof.structure === 'site_truss' ? 'site-built trusses with plywood gussets' : 'trusses (takstolar)')}${collarNote(M, t)}`, `${t('Exterior walls')}: ${ext?.name ?? ''}`, ceilingNote(M, P, H, t), `${t(crawl ? 'Floor' : 'Slab')}: ${H.slab.slice(1).map((l) => `${l.t} ${l.name.replace(/ \(.*\)|,.*$| on a .*$/, '')}`).join(' · ')}`];
    add('A-03', 'Section A–A', [[sectionDrawing(M, t, { ridge: P.building.roof.ridge ?? 'x', notes }), [50, 100], full[0]]]);
    add('A-04', 'Site plan', [[sitePlan(M, P, t), [200, 400, 500], full[0]]]);
    add('K-01', 'Roof framing plan', [[roofFramingPlan(M, t), [50, 100, 200], full[0]]]);
    if (P.building.roof.structure === 'rafter_tie') add(`K-0${list.filter(([id, , v]) => id.startsWith('K') && v.length).length + 1}`, 'Rafter pair', [[sectionDrawing(M, t, { ridge: P.building.roof.ridge ?? 'x', detail: true }), [20, 25, 50], full[0]]]);
    for (const T of M.layout?.trusses ?? []) add(`K-0${list.filter(([id, , v]) => id.startsWith('K') && v.length).length + 1}`, 'Site-built truss', [[trussDrawing(T, t), [20, 25, 50], full[0]]]);
    for (const D of dormersOf(M)) add(`K-0${list.filter(([id, , v]) => id.startsWith('K') && v.length).length + 1}`, 'Dormer (takkupa)', [
      [dormerDrawing(M, D, t), [20, 25, 50], grid(2, 1)[0]],
      [dormerDrawing(M, D, t, { cut: true }), [20, 25, 50], grid(2, 1)[1]],
    ]);
    if (M.layout?.floor) add(`K-0${list.filter(([id, , v]) => id.startsWith('K') && v.length).length + 1}`, 'Floor framing plan, upper storey', [[roofFramingPlan(M, t, { floor: 'storey' }), [50, 100, 200], full[0]]]);
    if (M.layout?.stairs) add(`K-0${list.filter(([id, , v]) => id.startsWith('K') && v.length).length + 1}`, 'Stair', [
      [stairSide(M.layout.stairs, M.layout.floor, t), [20, 25, 50], { x: AREA.x, y: AREA.y, w: 262, h: AREA.h }],
      [stairSection(M.layout.stairs, t), [10, 20, 25], { x: AREA.x + 268, y: AREA.y, w: AREA.w - 268, h: AREA.h }],
    ]);
    if (!crawl) add(`K-0${list.filter(([id, , v]) => id.startsWith('K') && v.length).length + 1}`, 'Foundation plan', [[slabPlan(M, t), [50, 100, 200], full[0]]]);
    if (crawl) add(`K-0${list.filter(([id, , v]) => id.startsWith('K') && v.length).length + 1}`, 'Floor framing plan', [[roofFramingPlan(M, t, { floor: true }), [50, 100, 200], full[0]]]);
    add('D-01', 'Build-ups', [
      [buildUpDrawing(`${t('Exterior wall')}: ${ext?.name ?? ''}`, ext), [5, 10, 20], quad[0]],
      [buildUpDrawing(`${t('Interior wall')}: ${int?.name ?? ''}`, int), [5, 10, 20], quad[1]],
      vaulted(M, P, t, quad[2]) ?? [buildUpDrawing(t('Ceiling under the cold attic'), H.ceiling, { vertical: true }), [10, 20], quad[2]],
      [buildUpDrawing(t(crawl ? 'Floor over the crawl space' : 'Slab on ground'), H.slab, { vertical: true }), [10, 20], quad[3]],
    ]);
    const details = detailDrawings(M, t);
    for (let i = 0; i < details.length; i += 2) add(`D-0${2 + i / 2}`, 'Details', details.slice(i, i + 2).map((d, j) => [d.svg, [10, 20], grid(2, 1)[j]]));
  }
  const walls = [...(M.members?.keys() ?? [])], k0 = list.filter(([id, , v]) => id.startsWith('K') && v.length).length;
  for (let i = 0; i < walls.length; i += 2) {
    const k = String(k0 + 1 + i / 2).padStart(2, '0');
    add(`K-${k}`, `Wall drawings ${walls.slice(i, i + 2).join(', ')}`, walls.slice(i, i + 2).map((w, j) => [wallDrawing(w, M, t), [50, 100], two[j]]));
  }
  if (M.steps?.length) add('G-01', 'Build sequence', [[stepsText(M.steps, t), null, full[0]]]);
  const kept = list.filter(([, , views]) => views.length);      // a roof the generator rejected has no framing plan
  list.length = 0; list.push(...kept);
  const meta = { project: P.name, date: o.date ?? new Date().toISOString().slice(0, 10), version: o.version, of: list.length };
  return list.map(([id, title, views], i) => sheet(id, title, views, { ...meta, n: i + 1 }, t));
}

/** The sloping ceiling under rafters as a build-up detail, from the layers of the energy calculation. */
/** The ceiling line of the section notes: the cold attic over trusses, or the sloping ceiling under the rafters. */
/** The collar ties of a tie roof, for the roof line of the section notes. */
function collarNote(M, t) {
  const col = M.layout?.roofFrame?.find?.((f) => f.collar)?.collar;
  if (col && col.ceil == null) return `, ${t('collar ties {s} bolted to the rafters').replace('{s}', `${col.pair ? '2 × ' : ''}${col.section.replace('x', ' × ')}`)}`;
  return col ? `, ${t('flat ceiling under collar ties {s} at {c} mm').replace('{s}', col.section.replace('x', ' × ')).replace('{c}', col.ceil)}` : '';
}

function ceilingNote(M, P, H, t) {
  const roofBu = ['ridge_beam', 'rafter_tie'].includes(P.building.roof.structure) && M.physics?.buildUps.find((x) => x.element === 'roof' && /^Sloping ceiling/.test(x.name));
  // the ceiling joists of a one-storey tie roof: the layers of the energy calculation (not the truss build-up of the rules)
  const cold = !roofBu && P.building.roof.structure === 'rafter_tie' && M.physics?.buildUps.find((x) => x.element === 'roof' && x.name === 'Ceiling under the cold attic');
  if (cold) return `${t('Ceiling')}: ${cold.layers.map((l) => (l.d >= 1 ? `${Math.round(l.d)} ${l.name}` : l.name)).join(' · ')}`;
  if (!roofBu) return `${t('Ceiling')}: ${H.ceiling[0].t} ${H.ceiling[0].name}`;
  return `${t('Sloping ceiling under the rafters')}: ${roofBu.layers.map((l) => (l.d >= 1 ? `${Math.round(l.d)} ${l.name}` : l.name)).join(' · ')}`;
}

function vaulted(M, P, t, cell) {
  const b = ['ridge_beam', 'rafter_tie'].includes(P.building.roof.structure) && M.physics?.buildUps.find((x) => x.element === 'roof' && /^Sloping ceiling/.test(x.name));
  if (!b) return null;
  const fill = (n) => (/wool|rafters/.test(n) ? '#f3d36b' : /vapour/.test(n) ? '#3a6fb0' : /batten/.test(n) ? '#ffffff' : '#e9e4da');
  const layers = [{ name: 'ventilated gap under the roof boarding', t: 50, fill: '#ffffff' }, ...b.layers.map((l) => ({ name: l.name, t: l.d, fill: fill(l.name) }))];
  return [buildUpDrawing(t('Sloping ceiling under the rafters'), layers, { vertical: true }), [10, 20], cell];
}

/** The build sequence as a text block in paper mm, wrapped to the width of the drawing area. */
function stepsText(steps, t) {
  const W = AREA.w, size = 3.2, per = Math.floor(W / (size * 0.5)), lines = [];
  steps.forEach((s, i) => {
    const words = `${i + 1}. ${t(s)}`.split(' ');
    let line = '';
    for (const w of words) { if ((line + ' ' + w).length > per) { lines.push(line); line = '    ' + w; } else line = line ? `${line} ${w}` : w; }
    lines.push(line, '');
  });
  const H = Math.min(AREA.h, 12 + lines.length * size * 1.45);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H.toFixed(1)}" data-s="1" font-family="sans-serif"><text x="0" y="6" font-size="5" font-weight="bold">${esc(t('Build sequence'))}</text>${lines.map((l, i) => `<text x="0" y="${(14 + i * size * 1.45).toFixed(1)}" font-size="${size}" xml:space="preserve">${esc(l)}</text>`).join('')}</svg>`;
}

/** All sheets as one HTML document that prints as A3 landscape pages (the browser's print to PDF). */
export function printableSet(sheets, title) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>@page { size: A3 landscape; margin: 0; } body { margin: 0; } .page { width: 420mm; height: 297mm; page-break-after: always; overflow: hidden; } .page:last-child { page-break-after: auto; } svg.sheet { display: block; }
@media screen { body { background: #888; } .page { margin: 10px auto; box-shadow: 0 0 6px #333; } }</style></head><body>
${sheets.map((s) => `<div class="page">${s.svg}</div>`).join('\n')}
</body></html>`;
}
