// The drawing set on A3 sheets (420 × 297 mm, landscape): every view at a true scale chosen from the scales a builder
// expects (the first one that fits its cell), a frame and a title block. A view that does not fit at any of its scales
// is placed at the last one and reported in `problems` – never cut off silently. docs/plan.md §2, phase 8.
import { saunaLayers } from './saunadrawing.js';
import { projectName } from '../core/project.js';
import { planDrawing } from './plandrawing.js';
import { elevationDrawing, sectionDrawing } from './elevation.js';
import { roofFramingPlan } from './framingplan.js';
import { slabPlan } from './slabplan.js';
import { basementPlan } from './basementdrawing.js';
import { excavationPlan, reinforcementPlan } from './groundplan.js';
import { heatingPlan } from './heatingplan.js';
import { airPlan, radiatorPlan, sewagePlan } from './servicesplan.js';
import { ceilingPlan } from './ceilingplan.js';
import { windowSchedule } from './windowschedule.js';
import { terraceDrawing } from './terracedrawing.js';
import { carportPlan, carportRow, carportSection } from './carportdrawing.js';
import { buildUpDrawing, horizontalBuildUps, intermediateFloor } from './buildupdrawing.js';
import { projectRules, wallBuildUp } from '../core/buildups.js';
import { wallDrawing } from './walldrawing.js';
import { nailingDrawing } from './nailing.js';
import { trussDrawing } from './trussdrawing.js';
import { stairSide, stairSection } from './stairdrawing.js';
import { detailDrawings } from './details.js';
import { permitMissing, permitSheets } from './permitset.js';
import { dormersOf, dormerDrawing } from './dormerdrawing.js';
import { gablesOf, gableDrawing } from './gabledrawing.js';
import { CSP, LEAST, esc, roomForTexts, toScale, wrapText } from './svgkit.js';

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
  if (!measure(svg)) return null;
  const text = !scales;                                           // a text block: its viewBox is in paper mm
  scales = scales ?? [1];
  const at = (d) => { const drawn = text ? svg : roomForTexts(svg, d), v = /** @type {{ w: number, h: number, s: number }} */ (measure(drawn)); return { drawn, m: v, size: [v.w / v.s / d, v.h / v.s / d] }; };      // size: paper mm
  let scale = scales[0], view = at(scale);
  for (const d of scales) { scale = d; view = at(d); if (view.size[0] <= cell.w + 0.01 && view.size[1] <= cell.h + 0.01) break; }
  const m = view.m;
  svg = view.drawn;
  const [w, h] = view.size, fits = w <= cell.w + 0.01 && h <= cell.h + 0.01;
  const x = cell.x + Math.max(0, (cell.w - w) / 2), y = text ? cell.y : cell.y + Math.max(0, (cell.h - h) / 2);
  // no figure under 1.8 mm on paper
  const least = text ? 0 : (LEAST * m.w) / w, inner = svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/font-size="([\d.]+)"/g, (all, v) => (Number(v) < least - 0.01 ? `font-size="${least.toFixed(2)}"` : all));
  const own = Number(/^<svg[^>]*?font-size="([\d.]+)"/.exec(svg)?.[1] ?? 11), font = /font-family="([^"]+)"/.exec(svg)?.[1] ?? 'sans-serif';
  return {
    scale, fits, w, h,
    svg: `<svg x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" viewBox="0 0 ${m.w} ${m.h}" font-family="${font}" font-size="${Math.max(own, least).toFixed(2)}" class="view">${inner}</svg>`
      + (text ? '' : `<text x="${(x + w).toFixed(1)}" y="${(y + 3).toFixed(1)}" text-anchor="end" font-size="3" font-family="sans-serif">1:${scale}</text>`),
    text,
  };
}

/** px per paper mm of the plans and walls drawn for one scale: their figures of 10 px are 2 mm high, 9 px 1.8 mm. */
const PX = 5;
const fit = (make, scales, cell) => toScale((d) => make(PX / d), scales, cell);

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
  const tb = { x: 230, y: 253, w: 178, h: 34 }, S = meta.site ?? {}, A = id.startsWith('A') && meta.missing;
  const cell = (x, y, label, value, size = 3) => `<text x="${tb.x + x}" y="${tb.y + y}" font-size="2.1">${esc(t(label))}</text><text x="${tb.x + x + 21}" y="${tb.y + y}" font-size="${size}">${esc(value || '–')}</text>`;
  const status = !A ? (id.startsWith('G') ? '' : t('Preliminary construction document')) : meta.permit ? t('Building permit document (bygglovshandling)') : t('Draft building permit document');
  const need = A && meta.missing.length ? wrapText(`${t('Still to fill in')}: ${meta.missing.join('; ')}.`, 125) : [];
  const rule = (y) => `<line x1="${tb.x}" y1="${tb.y + y}" x2="${tb.x + tb.w}" y2="${tb.y + y}" stroke="#000" stroke-width="0.2"/>`;
  // a scale bar for each scale on the sheet, so a print that is not at true size can still be measured
  const bars = [...new Set(placed.filter((p) => !p.text).map((p) => p.scale))].slice(0, 2).map((d, i) => {
    const m = [0.2, 0.5, 1, 2, 5, 10, 20, 50].find((x) => (x * 1000) / d >= 30) ?? 50, w = (m * 1000) / d, x = 24 + i * 95, y = tb.y + 29;
    return `<g stroke="#000" stroke-width="0.25">${[0, 1, 2, 3].map((k) => `<rect x="${(x + (k * w) / 4).toFixed(2)}" y="${y}" width="${(w / 4).toFixed(2)}" height="1.6" fill="${k % 2 ? '#fff' : '#000'}"/>`).join('')}</g><text x="${x}" y="${y - 1}" font-size="2.4">0</text><text x="${(x + w).toFixed(2)}" y="${y - 1}" font-size="2.4">${String(m).replace('.', ',')} m  (1:${d})</text>`;
  }).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${A3.w} ${A3.h}" width="${A3.w}mm" height="${A3.h}mm" class="sheet" data-sheet="${esc(id)}" font-family="sans-serif">
<rect width="${A3.w}" height="${A3.h}" fill="#fff"/>
<rect x="20" y="10" width="390" height="277" fill="none" stroke="#000" stroke-width="0.5"/>
${placed.map((p) => p.svg).join('\n')}
<rect x="${tb.x}" y="${tb.y}" width="${tb.w}" height="${tb.h}" fill="#fff" stroke="#000" stroke-width="0.35"/>
${rule(6)}${rule(11.5)}${rule(17)}${rule(25.5)}
<text x="${tb.x + 2}" y="${tb.y + 4.3}" font-size="3" font-weight="bold">${esc(status)}</text>
${cell(2, 10, 'Project', meta.project, meta.project.length > 60 ? 2.5 : 3)}
${cell(2, 15.5, 'Property', [S.property, S.address].filter(Boolean).join(', '), 2.8)}${cell(100, 15.5, 'Builder', S.builder, 2.8)}
${cell(2, 22.5, 'Drawing', t(title), 4.2)}
${cell(2, 31, 'Scale', `${scales} (A3)`)}${cell(66, 31, 'Date', meta.date)}${cell(112, 31, 'Revision', S.revision)}
<text x="${tb.x + tb.w - 3}" y="${tb.y + 23.5}" text-anchor="end" font-size="6.5" font-weight="bold">${esc(id)}</text>
<text x="${tb.x + tb.w - 3}" y="${tb.y + 31}" text-anchor="end" font-size="2.2">${esc(t('sheet'))} ${meta.n}/${meta.of}</text>
${[t('Planning basis – checked against the rules named in the app, not an approved design.'), t('The structural engineer, the kontrollansvarig and the municipality decide. Dimensions in mm.'), `${t('Made with the timber frame designer')}${meta.version ? ` ${meta.version}` : ''}.${S.designer ? ` ${t('Drawn by')}: ${S.designer}` : ''}`, ...need.slice(0, 3)].map((x, i) => `<text x="22" y="${tb.y + 5 + i * 3.6}" font-size="2.3">${esc(x)}</text>`).join('')}
${bars}
</svg>`;
  return { id, title, scales, svg, problems };
}

/**
 * The drawing set of a project. @param {any} res the result of run() @param {any} rules
 * @param {(s: string) => string} [t] @param {{ date?: string, version?: string, only?: string, tm?: (s: string) => string }} [o] only: the sheets whose id starts with it ('A': the permit set)
 * @returns {{ id: string, title: string, scales: string, svg: string, problems: string[] }[]}
 */
export function drawingSet(res, rules, t = (x) => x, o = {}) {
  const M = res.model, P = M.layout?.sheathing ? { ...res.project, building: { ...res.project.building, sheathing: M.layout.sheathing } } : res.project, house = P.kind === 'house';
  const north = P.site?.north ?? 0, full = [AREA], quad = grid(2, 2), two = grid(1, 2);
  const list = [];
  const add = (id, title, views) => list.push([id, title, views.filter(([svg]) => svg)]);
  const nextK = () => `K-${String(list.filter(([id, , v]) => id.startsWith('K') && v.length).length + 1).padStart(2, '0')}`;
  const storeys = M.layout?.storeys?.length ?? 1;
  if (!house) {
    add('A-01', 'Floor plan', [fit((s) => (M.layout?.carport ? carportPlan(M, t, { framing: false, s }) : planDrawing(M, t, { s })), [20, 25, 50, 100, 200], full[0])]);
    add('A-02', 'Elevations', ['S', 'E', 'N', 'W'].map((d, i) => [elevationDrawing(M, d, t, { north }), [50, 100, 200], quad[i]]));
    if (M.layout?.carport) {
      add('K-01', 'Framing plan', [fit((s) => carportPlan(M, t, { s }), [20, 25, 50, 100], full[0])]);
      add('K-02', 'Section and row of posts', [carportSection(M, t), carportRow(M, t)].map((x, i) => [x, [50, 100], grid(2, 1)[i]]));
    }
    const shed = detailDrawings(M, t);
    for (let i = 0; i < shed.length; i += 2) add(`D-${String(i / 2 + 1).padStart(2, '0')}`, 'Details', shed.slice(i, i + 2).map((d, j) => toScale(d.draw, d.scales, grid(2, 1)[j])));
  } else {
    // the A sheets are the drawings of the building permit; K and D are for the builder and the engineer
    for (const [id, title, views] of permitSheets(M, P, rules, t, { full: full[0], quad })) add(id, title, views);
    const ext = projectRules(P, rules).buildUps[P.building.buildUps.exterior], int = rules.buildUps[P.building.buildUps.interior], H = horizontalBuildUps(projectRules(P, rules), M.layout?.slab, M.layout?.roofFrame), crawl = M.layout?.slab?.kind === 'crawl';
    const notes = [`${t('Roof')}: ${t(P.building.roof.covering.replace(/_/g, ' '))} ${P.building.roof.pitch}°, ${t(P.building.roof.structure === 'ridge_beam' && P.building.roof.shape === 'mono' ? 'mono-pitch roof, rafters on limträ purlins and a knee wall' : P.building.roof.structure === 'ridge_beam' ? 'rafters on a limträ ridge beam' : P.building.roof.structure === 'attic_truss' ? 'attic trusses (vindsstolar)' : P.building.roof.structure === 'rafter_tie' ? (P.building.storeys?.length ? 'rafters with the floor as tie (sparrtak)' : (P.building.roof.loft?.kind === 'warm' ? 'rafter pairs with the ceiling joists as tie (sparrtak), insulated storage attic up to the collar ties' : 'rafter pairs with the ceiling joists as tie (sparrtak), cold attic'))  : P.building.roof.structure === 'site_truss' ? 'site-built trusses with plywood gussets' : 'trusses (takstolar)')}${collarNote(M, t)}`, `${t('Exterior walls')}: ${t(ext?.name ?? '')}`, ceilingNote(M, P, H, t), `${t(crawl ? 'Floor' : 'Slab')}: ${H.slab.slice(1).map((l) => `${l.t} ${t(l.name.replace(/ \(.*\)|,.*$| on a .*$/, ''))}`).join(' · ')}`];
    add('K-01', 'Roof framing plan', [fit((s) => roofFramingPlan(M, t, { s }), [50, 100, 200], full[0])]);
    for (let k = 0; k < storeys; k++) add(nextK(), k ? 'Wall framing plan, upper storey' : 'Wall framing plan', [fit((s) => planDrawing(M, t, { s, storey: k }), [50, 100, 200], full[0])]);
    for (const page of windowSchedule(M, t)) add(nextK(), 'Windows and doors', [[page, [50, 100], full[0]]]);
    for (const x of M.layout.terraces ?? []) add(nextK(), 'Terrace', [[terraceDrawing(x, t), [20, 25, 50, 100], full[0]]]);
    add(nextK(), 'Section A–A, construction', [[sectionDrawing(M, t, { ridge: P.building.roof.ridge ?? 'x', notes }), [50, 100], full[0]]]);
    if (P.building.roof.structure === 'rafter_tie') add(nextK(), 'Rafter pair', [[sectionDrawing(M, t, { ridge: P.building.roof.ridge ?? 'x', detail: true }), [20, 25, 50, 100], full[0]]]);
    if (P.building.roof.structure === 'rafter_tie') add(nextK(), 'Nailing plates of the rafter pair', [[nailingDrawing(M, t), [5, 10, 20], full[0]]]);
    for (const T of M.layout?.trusses ?? []) add(nextK(), 'Site-built truss', [[trussDrawing(T, t), [20, 25, 50], full[0]]]);
    for (const G of gablesOf(M)) {
      const inside = gableDrawing(M, G, t, { battens: true }), gable = (battens, cell) => toScale((d) => gableDrawing(M, G, t, { s: 4 / d, battens }), [20, 25, 50, 100], cell);
      add(nextK(), 'Gable framing', [gable(false, inside ? two[0] : full[0]), ...(inside ? [gable(true, two[1])] : [])]);
    }
    for (const D of dormersOf(M)) add(nextK(), 'Dormer (takkupa)', [
      [dormerDrawing(M, D, t), [20, 25, 50], grid(2, 1)[0]],
      [dormerDrawing(M, D, t, { cut: true }), [20, 25, 50], grid(2, 1)[1]],
    ]);
    if (M.layout?.floor) add(nextK(), 'Floor framing plan, upper storey', [fit((s) => roofFramingPlan(M, t, { s, floor: 'storey' }), [50, 100, 200], full[0])]);
    if (M.layout?.stairs) add(nextK(), 'Stair', [
      [stairSide(M.layout.stairs, M.layout.floor, t), [20, 25, 50], { x: AREA.x, y: AREA.y, w: 262, h: AREA.h }],
      [stairSection(M.layout.stairs, t), [10, 20, 25], { x: AREA.x + 268, y: AREA.y, w: AREA.w - 268, h: AREA.h }],
    ]);
    if (!crawl) add(nextK(), 'Foundation plan', [fit((s) => slabPlan(M, t, { s }), [50, 100, 200], full[0])]);
    if (M.layout?.slab?.basement) add(nextK(), 'Basement plan', [fit((s) => basementPlan(M, t, { s }), [50, 100, 200], full[0])]);
    add(nextK(), 'Setting out, excavation and drain', [[excavationPlan(M, t), [50, 100, 200], full[0]]]);
    add(nextK(), 'Reinforcement of the foundation', [[reinforcementPlan(M, t), [50, 100, 200], full[0]]]);
    if (crawl) add(nextK(), 'Floor framing plan', [fit((s) => roofFramingPlan(M, t, { s, floor: true }), [50, 100, 200], full[0])]);
    for (const H of M.layout?.heating ?? []) add(nextK(), 'Floor heating plan', [[heatingPlan(M, H, t), [50, 100, 200], full[0]]]);
    const Sv = M.layout?.services;
    for (let k = 0; k < storeys; k++) if (k ? Sv?.sewer?.upper.length : Sv?.sewer) add(nextK(), 'Water and sewage', [[sewagePlan(M, k, t), [50, 100, 200], full[0]]]);
    for (let k = 0; k < storeys; k++) if (Sv?.air?.nets.some((n) => n.storey === k)) add(nextK(), 'Ventilation ducts', [[airPlan(M, k, t), [50, 100, 200], full[0]]]);
    const heat = Sv?.heating; for (let k = 0; k < storeys; k++) if (heat && [heat.radiators, heat.towels, heat.mains ?? []].some((l) => l.some((x) => x.storey === k))) add(nextK(), 'Heating pipes and radiators', [[radiatorPlan(M, k, t), [50, 100, 200], full[0]]]);
    for (const C of M.layout?.ceilings ?? []) add(nextK(), 'Ceiling batten plan', [[ceilingPlan(M, C, t), [50, 100, 200], full[0]]]);
    // OSB on some of the exterior walls only: each of the two build-ups with its walls
    const own = M.layout?.sheathed ?? [], mixed = own.length ? ['none', 'osb'].map((k) => wallBuildUp(P.building, projectRules(P, rules).buildUps, { exterior: true, sheathing: k }).bu) : null;
    add('D-01', 'Build-ups', [
      [buildUpDrawing(`${t('Exterior wall')}: ${t(ext?.name ?? '')}`, mixed?.[0] ?? ext, { t }), [5, 10, 20], quad[0]],
      [buildUpDrawing(`${t('Interior wall')}: ${t(int?.name ?? '')}`, int, { t }), [5, 10, 20], quad[1]],
      vaulted(M, P, t, quad[2]) ?? [buildUpDrawing(t('Ceiling under the cold attic'), H.ceiling, { vertical: true, t }), [10, 20], quad[2]],
      [buildUpDrawing(t(crawl && M.layout.slab.basement ? 'Floor over the basement' : crawl ? 'Floor over the crawl space' : 'Slab on ground'), H.slab, { vertical: true, t }), [10, 20], quad[3]],
    ]);
    const fl = M.layout?.floor, pair = grid(2, 1), extra = [
      ...(mixed ? [[buildUpDrawing(t('Walls {walls}: with OSB on the studs').replace('{walls}', own.join(', ')), mixed[1], { t }), [5, 10, 20]]] : []),
      ...saunaLayers(M.layout).map((x, _, all) => [buildUpDrawing(`${t('Lining of the sauna, in front of the wall')}${all.length > 1 ? `: ${x.names.map((n) => t(n)).join(', ')}` : ''}`, x.layers, { t }), [5, 10, 20]]),
      ...(fl ? [[buildUpDrawing(t('Floor between the storeys'), intermediateFloor(rules, fl, P), { vertical: true, t }), [10, 20]]] : []),
    ];
    if (extra.length) add('D-02', 'Build-ups', extra.map(([svg, sc], j) => [svg, sc, extra.length > 4 ? grid(3, 2)[j] : extra.length > 2 ? quad[j] : extra.length > 1 ? pair[j] : full[0]]));
    const all = detailDrawings(M, t), pairs = (list) => list.flatMap((d, i) => (i % 2 ? [] : [list.slice(i, i + 2)]));
    let n = extra.length ? 2 : 1;
    for (const [title, list] of [['Details', all.filter((d) => !d.structure)], ['Construction details', all.filter((d) => d.structure)]]) {
      for (const pr of pairs(/** @type {any[]} */ (list))) add(`D-${String(++n).padStart(2, '0')}`, title, pr.map((d, j) => toScale(d.draw, d.scales, grid(2, 1)[j])));
    }
  }
  const walls = [...(M.members?.keys() ?? [])], k0 = list.filter(([id, , v]) => id.startsWith('K') && v.length).length;
  for (let i = 0; i < walls.length; i += 2) {
    const k = String(k0 + 1 + i / 2).padStart(2, '0');
    add(`K-${k}`, `Wall drawings ${walls.slice(i, i + 2).join(', ')}`, walls.slice(i, i + 2).map((w, j) => fit((s) => wallDrawing(w, M, t, { s }), [20, 25, 50, 100], two[j])));
  }
  stepsText(M.steps ?? [], o.tm ?? t).forEach((svg, i) => add(`G-${String(i + 1).padStart(2, '0')}`, 'Build sequence', [[svg, null, full[0]]]));
  const kept = list.filter(([, , views]) => views.length);      // a roof the generator rejected has no framing plan
  list.length = 0; list.push(...kept);
  const missing = house ? permitMissing(P, t) : [];
  const meta = { project: projectName(P.name, t), site: P.site ?? {}, permit: house && !missing.length && !M.messages.some((m) => m.type === 'error'), missing, date: o.date ?? new Date().toISOString().slice(0, 10), version: o.version, of: list.length };
  if (o.only) { const k = list.filter(([id]) => id.startsWith(o.only)); list.length = 0; list.push(...k); meta.of = list.length; }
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
  const roofBu = ['ridge_beam', 'rafter_tie', 'attic_truss'].includes(P.building.roof.structure) && M.physics?.buildUps.find((x) => x.element === 'roof' && /^Sloping ceiling/.test(x.name));
  // the ceiling joists of a one-storey tie roof: the layers of the energy calculation (not the truss build-up of the rules)
  const cold = !roofBu && P.building.roof.structure === 'rafter_tie' && M.physics?.buildUps.find((x) => x.element === 'roof' && x.name === 'Ceiling under the cold attic');
  if (cold) return `${t('Ceiling')}: ${cold.layers.map((l) => (l.d >= 1 ? `${Math.round(l.d)} ${t(l.name)}` : t(l.name))).join(' · ')}`;
  if (!roofBu) return `${t('Ceiling')}: ${H.ceiling[0].t} ${t(H.ceiling[0].name)}`;
  return `${t('Sloping ceiling under the rafters')}: ${roofBu.layers.map((l) => (l.d >= 1 ? `${Math.round(l.d)} ${t(l.name)}` : t(l.name))).join(' · ')}`;
}

function vaulted(M, P, t, cell) {
  const b = ['ridge_beam', 'rafter_tie', 'attic_truss'].includes(P.building.roof.structure) && M.physics?.buildUps.find((x) => x.element === 'roof' && /^Sloping ceiling/.test(x.name));
  if (!b) return null;
  const fill = (n) => (/wool|rafters/.test(n) ? '#f3d36b' : /vapour/.test(n) ? '#3a6fb0' : /batten/.test(n) ? '#ffffff' : '#e9e4da');
  const layers = [{ name: 'ventilated gap under the roof boarding', t: 50, fill: '#ffffff' }, ...b.layers.map((l) => ({ name: l.name, t: l.d, fill: fill(l.name) }))];
  return [buildUpDrawing(t('Sloping ceiling under the rafters'), layers, { vertical: true, t }), [10, 20], cell];
}

/** The build sequence as a text block in paper mm, wrapped to the width of the drawing area. */
function stepsText(steps, t) {
  const W = AREA.w, size = 3.2, per = Math.floor(W / (size * 0.5)), rows = Math.floor((AREA.h - 14) / (size * 1.45)), pages = [[]];
  steps.forEach((s, i) => {
    const lines = [], words = `${i + 1}. ${t(s)}`.split(' ');
    let line = '';
    for (const w of words) { if ((line + ' ' + w).length > per) { lines.push(line); line = '    ' + w; } else line = line ? `${line} ${w}` : w; }
    lines.push(line, '');
    // a step that does not fit starts the next sheet
    if (pages.at(-1).length + lines.length > rows && pages.at(-1).length) pages.push([]);
    pages.at(-1).push(...lines);
  });
  return !steps.length ? [] : pages.map((lines) => {
    const H = Math.min(AREA.h, 12 + lines.length * size * 1.45);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H.toFixed(1)}" data-s="1" font-family="sans-serif"><text x="0" y="6" font-size="5" font-weight="bold">${esc(t('Build sequence'))}</text>${lines.map((l, i) => `<text x="0" y="${(14 + i * size * 1.45).toFixed(1)}" font-size="${size}" xml:space="preserve">${esc(l)}</text>`).join('')}</svg>`;
  });
}

/** All sheets as one HTML document that prints as A3 landscape pages (the browser's print to PDF). */
export function printableSet(sheets, title, lang = 'en') {
  return `<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8">${CSP}<title>${esc(title)}</title>
<style>@page { size: A3 landscape; margin: 0; } body { margin: 0; } .page { width: 420mm; height: 297mm; page-break-after: always; overflow: hidden; } .page:last-child { page-break-after: auto; } svg.sheet { display: block; }
@media screen { body { background: #888; } .page { margin: 10px auto; box-shadow: 0 0 6px #333; } }</style></head><body>
${sheets.map((s) => `<div class="page">${s.svg}</div>`).join('\n')}
</body></html>`;
}
