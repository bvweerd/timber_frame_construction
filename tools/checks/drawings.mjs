// The sheets as paper: no figure under 1.8 mm on A3, no text outside its view, and the dimensions one sets out by – interior
// walls, pads, inner corners, trusses of a wing – are on the plans.
import fs from 'node:fs';
import { cat, rules, project, run, rng, monoRafterHouse } from './shared.mjs';
import { footPostBungalow, gableDormerHouse, purlinHouse, steppedTieHouse } from '../lib.mjs';
import { roomForTexts } from '../../app/js/output/svgkit.js';
import { drawingSet } from '../../app/js/output/sheets.js';
import { roofFramingPlan } from '../../app/js/output/framingplan.js';
import { slabPlan } from '../../app/js/output/slabplan.js';
import { planDrawing } from '../../app/js/output/plandrawing.js';
import { basementPlan } from '../../app/js/output/basementdrawing.js';
import { permitSection } from '../../app/js/output/permitviews.js';
import { sectionDrawing } from '../../app/js/output/elevation.js';
import { randomHouse } from '../../app/js/import/generate.js';
import { detailDrawings } from '../../app/js/output/details.js';
import { stairSide } from '../../app/js/output/stairdrawing.js';
import { spread } from '../../app/js/output/settingout.js';

const templates = Object.entries(project).filter(([, f]) => typeof f === 'function' && !f.length && /** @type {any} */ (f)()?.building).map(([k, f]) => /** @type {[string, () => any]} */ ([k, f]));
const LEAST = 1.8;

/** A transform attribute as [a, b, c, d, e, f]. */
function matrix(text = '') {
  let m = [1, 0, 0, 1, 0, 0];
  const mul = (p, q) => [p[0] * q[0] + p[2] * q[1], p[1] * q[0] + p[3] * q[1], p[0] * q[2] + p[2] * q[3], p[1] * q[2] + p[3] * q[3], p[0] * q[4] + p[2] * q[5] + p[4], p[1] * q[4] + p[3] * q[5] + p[5]];
  for (const [, k, v] of text.matchAll(/(\w+)\(([^)]*)\)/g)) {
    const n = v.trim().split(/[\s,]+/).map(Number);
    if (k === 'translate') m = mul(m, [1, 0, 0, 1, n[0], n[1] ?? 0]);
    if (k === 'scale') m = mul(m, [n[0], 0, 0, n[1] ?? n[0], 0, 0]);
    if (k === 'rotate') { const a = (n[0] * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), [x, y] = [n[1] ?? 0, n[2] ?? 0]; m = mul(mul(mul(m, [1, 0, 0, 1, x, y]), [c, s, -s, c, 0, 0]), [1, 0, 0, 1, -x, -y]); }
  }
  return { m, mul };
}

/** Every text of the views of a sheet: its words, its height in mm on paper and how far it runs out of its view, mm. */
function texts(svg) {
  const out = [], at = (s, k) => new RegExp(`\\b${k}="([^"]*)"`).exec(s)?.[1];
  for (const view of svg.split('<svg ').slice(1).filter((v) => v.includes('class="view"'))) {
    const head = view.slice(0, view.indexOf('>')), [, , vw, vh] = String(at(head, 'viewBox')).split(' ').map(Number), k = Number(at(head, 'width')) / vw, stack = [[1, 0, 0, 1, 0, 0]];
    for (const [, close, tag, attrs, self, words] of view.slice(view.indexOf('>') + 1).split('</svg>')[0].matchAll(/<(\/?)(g|text)\b([^>]*?)(\/?)>([^<]*)/g)) {
      if (close) { if (tag === 'g') stack.pop(); continue; }
      const { m, mul } = matrix(at(attrs, 'transform')), M = mul(stack.at(-1), m);
      if (tag === 'g') { if (!self) stack.push(M); continue; }
      if (!words.trim()) continue;
      const size = Number(at(attrs, 'font-size') ?? at(head, 'font-size')), w = words.replace(/&\w+;/g, '&').length * size * 0.47, x = Number(at(attrs, 'x') ?? 0), y = Number(at(attrs, 'y') ?? 0), a = at(attrs, 'text-anchor');
      const x0 = a === 'end' ? x - w : a === 'middle' ? x - w / 2 : x, q = [[x0, y], [x0 + w, y], [x0, y - size * 0.7], [x0 + w, y - size * 0.7]].map(([p, r]) => [M[0] * p + M[2] * r + M[4], M[1] * p + M[3] * r + M[5]]);
      out.push({ words, mm: size * Math.hypot(M[2], M[3]) * k, over: k * Math.max(...q.flatMap(([p, r]) => [-p, p - vw, -r, r - vh])) });
    }
  }
  return out;
}

function sheetsOf(name, make, t, fail) {
  for (const s of drawingSet(run(make(), cat, rules), rules, t)) {
    for (const x of s.problems) fail(`${name}: ${x}`);
    const all = texts(s.svg), small = all.filter((x) => x.mm < LEAST - 0.02), out = all.filter((x) => x.over > 0.3);
    if (small.length) fail(`${name}, ${s.id}: ${small.length} texts under ${LEAST} mm on paper, the smallest ${Math.min(...small.map((x) => x.mm)).toFixed(2)} mm: "${small[0].words.slice(0, 40)}"`);
    if (out.length) fail(`${name}, ${s.id}: ${out.length} texts run out of their view: "${out[0].words.slice(0, 60)}", ${out[0].over.toFixed(1)} mm`);
  }
}
const half = Math.ceil(templates.length / 2);

/** The figures of a class of drawing: every text of a string of SVG. */
const words = (svg) => [...svg.matchAll(/<text[^>]*>([^<]*)</g)].map((x) => x[1]);

export const checks = [
  ['every text on the sheets is 1.8 mm or more and inside its view (first half of the templates)', (fail) => { for (const [n, f] of templates.slice(0, half)) sheetsOf(n, f, (x) => x, fail); }],
  ['every text on the sheets is 1.8 mm or more and inside its view (second half)', (fail) => { for (const [n, f] of templates.slice(half)) sheetsOf(n, f, (x) => x, fail); }],
  ['the same in Swedish and Dutch, where the words are longer', (fail) => {
    for (const lang of ['sv', 'nl']) {
      const d = JSON.parse(fs.readFileSync(new URL(`../../app/i18n/${lang}.json`, import.meta.url), 'utf8')), t = (k) => d[k] ?? k;
      for (const n of ['referenceHouse', 'garage', 'gardenShed', 'extension']) sheetsOf(`${n} (${lang})`, project[n], t, fail);
    }
  }],
  ['the same on roofs that are no template: mono-pitch on rafters, two stepped strips, a roof window; the notes of a detail are at most 2.5 mm', (fail) => {
    const roofWindow = () => { const p = project.storeyAndHalfTie(); p.building.storeys[0].dormers.push({ id: 't1', type: 'roofWindow', wall: 'south2', centre: -4700 }); return p; };
    for (const [n, f] of /** @type {[string, () => any][]} */ ([['mono-pitch roof on rafters', monoRafterHouse], ['mono-pitch roof on rafters, high at the other side', () => monoRafterHouse({ high: 'c0' })], ['mono-pitch roof on rafters at 20°', () => monoRafterHouse({ pitch: 20 })], ['two stepped roof strips', steppedTieHouse], ['roof window', roofWindow]])) {
      sheetsOf(n, f, (x) => x, fail);
      for (const d of detailDrawings(run(f(), cat, rules).model)) for (const k of d.scales) {
        const px = Number(/data-s="([\d.e-]+)"/.exec(d.draw(k))?.[1]) * k;
        if (px < 3.99) fail(`${n}: the notes of detail ${d.id} are ${(10 / px).toFixed(1)} mm high at 1:${k}`);
      }
    }
  }],
  ['a view makes room for names that run over its edges, also turned and in a moved group; nothing else moves', (fail) => {
    const view = (/** @type {string} */ x) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 80" data-s="0.1" font-size="10">${x}</svg>`, box = (/** @type {string} */ x) => /viewBox="0 0 (\S+) (\S+)"/.exec(x)?.slice(1).map(Number) ?? [];
    const calm = view('<text x="20" y="40">ab</text>');
    if (roomForTexts(calm, 50) !== calm) fail('a view with its texts inside is changed');
    const right = roomForTexts(view('<text x="90" y="40">a long name</text>'), 50), left = roomForTexts(view('<text x="10" y="40" text-anchor="end">a long name</text>'), 50);
    if (!(box(right)[0] > 140) || !right.includes('translate(0.0 0.0)') || box(right)[1] !== 80) fail(`no room at the right: ${right}`);
    if (!(box(left)[0] > 140) || !/translate\([1-9]/.test(left)) fail(`no room at the left: ${left}`);
    const turned = roomForTexts(view('<g transform="translate(0 10)"><text transform="translate(50 60) rotate(-90)" text-anchor="end">a long name</text></g>'), 50);
    if (!(box(turned)[1] > 120) || box(turned)[0] !== 100) fail(`no room under a turned name: ${turned}`);
    if (roomForTexts(right, 50) !== right) fail('a view that has its room grows again');
  }],
  ['names stay inside their views in Dutch and Swedish too: a rafter pair, dormers, purlins of planks, a basement, a steep section', (fail) => {
    const solid = () => { const p = project.annex(); Object.assign(p.building.roof, { structure: 'ridge_beam', purlins: 1, purlinMaterial: 'solid' }); p.building.sheathing = 'osb'; return p; };
    for (const lang of ['nl', 'sv']) {
      const d = JSON.parse(fs.readFileSync(new URL(`../../app/i18n/${lang}.json`, import.meta.url), 'utf8')), t = (/** @type {string} */ k) => d[k] ?? k;
      for (const [n, f] of /** @type {[string, () => any][]} */ ([['storeyAndHalfTie', project.storeyAndHalfTie], ['a gable dormer', gableDormerHouse], ['purlins of planks', solid], ['stub posts', footPostBungalow], ['basementHouse', project.basementHouse]])) sheetsOf(`${n} (${lang})`, f, t, fail);
    }
  }],
  ['a section through a lower or narrower part of the house, or with the road far under it, holds every line and the ridge; a purlin keeps its name', (fail) => {
    // lines and polylines outside a turned or moved group, in the coordinates of the view
    const inside = (/** @type {string} */ name, /** @type {string} */ whole) => {
      const svg = whole.replace(/<defs>[^]*?<\/defs>|<pattern[^]*?<\/pattern>/g, '');
      const [w, h] = /viewBox="0 0 (\S+) (\S+)"/.exec(svg)?.slice(1).map(Number) ?? [0, 0];
      const pts = [...[...svg.matchAll(/<line x1="([^"]+)" y1="([^"]+)" x2="([^"]+)" y2="([^"]+)"/g)].flatMap((m) => [[+m[1], +m[2]], [+m[3], +m[4]]]), ...[...svg.matchAll(/<polyline points="([^"]+)"/g)].flatMap((m) => m[1].split(' ').map((p) => p.split(',').map(Number)))];
      const out = pts.filter(([x, y]) => !(x > -1 && y > 20 && x < w + 1 && y < h + 1));
      if (!pts.length || out.length) fail(`${name}: ${out.length} of ${pts.length} points outside ${w} × ${h} or through the title: ${out[0]}`);
    };
    let narrower = 0;
    for (const n of [1, 2, 4, 5, 6]) for (const roof of [{ shape: 'mono', pitch: 12, ridge: 'y' }, { structure: 'rafter_tie' }]) {
      const p = randomHouse(rng(n)); Object.assign(p.building.roof, roof);
      const M = run(p, cat, rules).model, name = `house ${n}, ${roof.shape ?? roof.structure}`, view = permitSection(M, p), top = Math.max(...[...view.matchAll(/<polygon points="([^"]+)"/g)].flatMap((m) => m[1].split(' ').map((q) => -Number(q.split(',')[1]))));
      if (-top > 60) narrower++;
      inside(`${name}, permit section`, view); inside(`${name}, section`, sectionDrawing(M, (x) => x, { ridge: p.building.roof.ridge })); if (roof.structure) inside(`${name}, rafter pair`, sectionDrawing(M, (x) => x, { ridge: p.building.roof.ridge, detail: true }));
    }
    if (!narrower) fail('no generated house has its cut through a lower part: the check sees nothing');
    const low = project.referenceHouse(); Object.assign(low.site, { floorLevel: 131.2, road: 'bottom', plot: { width: 16000, depth: 20000, x: 2000, y: 0, levels: { sw: 129.1, se: 129.4, nw: 131, ne: 131 } } });
    const S = permitSection(run(low, cat, rules).model, low), dim = Math.max(...[...S.matchAll(/<line [^>]*y2="([^"]+)"/g)].map((m) => +m[1])), note = Math.min(...[...S.matchAll(/<text x="12" y="([^"]+)" font-size="10"/g)].map((m) => +m[1]));
    if (!/mean level of the road/.test(S) || !(dim < note - 8)) fail(`a low road: lines down to ${dim}, the notes start at ${note}`);
    // purlin B stands on posts on a wall along it, its first span is 600: the name keeps beside the purlin
    const two = purlinHouse(2); two.building.walls.find((w) => w.id === 'i2').loadBearing = true;
    // the name of the ridge beam stands above the level of the ridge, not on it
    const cutTwo = sectionDrawing(run(two, cat, rules).model), yOf = (/** @type {RegExp} */ re) => +(/ y="([^"]+)"/.exec([...cutTwo.matchAll(/<text[^>]*>[^<]*/g)].map((m) => m[0]).filter((x) => re.test(x))[0] ?? '')?.[1] ?? NaN), levelsAt = [...cutTwo.matchAll(/<text[^>]* y="([^"]+)"[^>]*>\+/g)].map((m) => +m[1]);
    if (!(Math.min(...levelsAt) - yOf(/>Ridge beam/) >= 12)) fail(`the ridge beam's name at ${yOf(/>Ridge beam/)}, the level of the ridge at ${Math.min(...levelsAt)}`);
    const D = JSON.parse(fs.readFileSync(new URL('../../app/i18n/nl.json', import.meta.url), 'utf8')), plan = roofFramingPlan(run(two, cat, rules).model, (k) => D[k] ?? k);
    const names = [...plan.matchAll(/rotate\(-90 [\d.]+ ([\d.]+)\)">[^]*?<text[^>]*>(Gording [^<]+)</g)], slab = /<(?:rect|polygon)[^>]*>/.exec(plan)?.[0] ?? '', y = slab.includes('points') ? [.../points="([^"]+)"/.exec(slab)[1].matchAll(/,([\d.]+)/g)].map((m) => +m[1]) : [+/ y="([\d.]+)"/.exec(slab)[1], +/ y="([\d.]+)"/.exec(slab)[1] + +/height="([\d.]+)"/.exec(slab)[1]];
    if (names.length < 4) fail(`${names.length} names of purlins up the drawing`);
    for (const [, at, name] of names) if (+at + name.length * 2.5 > Math.max(...y) + 1 || +at - name.length * 2.5 < Math.min(...y) - 1) fail(`"${name}" at ${at} runs past the roof (${Math.min(...y)}..${Math.max(...y)})`);
  }],
  ['interior walls, pads and inner corners are set out from one corner', (fail) => {
    for (const n of ['referenceHouse', 'lGableHouse', 'crawlHouse', 'twoStorey', 'storeyAndHalfTie']) {
      const M = run(project[n](), cat, rules).model, L = M.layout, x0 = Math.min(...L.outline.map((p) => p[0])), y0 = Math.min(...L.outline.map((p) => p[1]));
      L.storeys.forEach((st, k) => {
        const has = words(planDrawing(M, (x) => x, { storey: k }));
        for (const id of st.walls.filter((w) => !L.exterior[w])) {
          const plates = M.parts.filter((d) => d.role === 'bottomPlate' && d.element?.startsWith(`wall/${id}/`)), a = Math.abs(L.wallAxes[id].u[0]) > 0.5 ? 1 : 0; if (!plates.length) continue;
          const near = Math.round(Math.min(...plates.map((d) => d.mid[a] - Number(d.section.split('x')[1]) / 2)) - [x0, y0][a]);
          if (!has.some((w) => w.startsWith(`${near} `) && w.slice(String(near).length).split(/[ ,]+/).includes(id))) fail(`${n}: interior wall ${id} has no setting-out dimension ${near} on the plan of storey ${k}`);
        }
      });
      const slab = words(slabPlan(M));
      if (slab.length) {
        for (const p of L.slab.pads ?? []) for (const [i, zero] of [x0, y0].entries()) { const v = Math.round(p.at[i] - zero); if (!slab.some((w) => new RegExp(`^${v}\\b`).test(w))) fail(`${n}: the pad at ${p.at} has no dimension ${v} on the foundation plan`); }
        if (L.outline.length > 4) for (const p of L.outline) for (const [i, zero] of [x0, y0].entries()) { const v = String(Math.round(p[i] - zero)); if (!slab.some((w) => w.split(' ')[0] === v)) fail(`${n}: the corner at ${p} has no dimension ${v} on the foundation plan`); }
      }
    }
    const q = spread([0, 2, 4, 100], 10);
    if (q.some((x, i) => i && x - q[i - 1] < 9.99) || Math.abs(q[1] - 2) > 0.01 || q[3] !== 100) fail(`labels that would touch do not move apart around their middle: ${q}`);
  }],
  ['the roof framing plan counts the trusses of a wing apart from those of the main roof', (fail) => {
    const M = run(project.lGableHouse(), cat, rules).model, has = words(roofFramingPlan(M)).filter((w) => /^\d+$/.test(w)).map(Number), chords = [...M.parts, ...M.shapes].filter((d) => d.role === 'trussBottomChord');
    if (!chords.length) fail('no trusses to look at');
    if (has.some((v) => v > 45 && v < 545)) fail(`a spacing no two trusses have: ${has}`);
    if (has.filter((v) => v === 600).length < 4 || has.filter((v) => v >= 550 && v <= 551).length < 5) fail(`the trusses of the wing and the lay-on trusses have no spacing: ${has}`);
    const hip = words(roofFramingPlan(run(project.hipHouse(), cat, rules).model)).filter((w) => w === '1106').length;
    if (!hip) fail('the jack trusses of a hip roof have no spacing');
  }],
  ['what is drawn and noted fits the building: the stair on a landing, the window of a garage, the ground at the wall, the basement', (fail) => {
    const model = (/** @type {any} */ p) => run(p, cat, rules).model, tie = model(project.storeyAndHalfTie()), side = words(stairSide(tie.layout.stairs, tie.layout.floor)).join(' ');
    if (/level cut on the floor 0 mm/.test(side) || !/against the landing rim/.test(side) || !/Lower flight/.test(side)) fail(`stair on a landing: ${side.slice(-500)}`);
    const text = (/** @type {any} */ m, /** @type {string} */ id) => words(detailDrawings(m).find((d) => d.id === id)?.svg ?? '').join(' ');
    const cold = text(model(project.garage()), 'window'), warm = model(project.referenceHouse()), w = text(warm, 'window');
    if (/triple|window board and lining/.test(cold) || !/triple glazing/.test(w)) fail('the window of an unheated garage is drawn with triple glazing or a window board, or that of a house without');
    if (!/bevelled/.test(text(warm, 'foot')) || !/300 mm under the cladding/.test(text(warm, 'foot'))) fail('the foot of the wall says nothing of the top of the edge element or of paving');
    const base = model(project.basementHouse()), K = base.layout.slab.basement, O = base.layout.outline, got = words(basementPlan(base)), zero = [0, 1].map((k) => Math.min(...O.map((/** @type {number[]} */ p) => p[k])));
    for (const c of K.columns) for (const k of [0, 1]) if (!got.some((x) => x.split(' ')[0] === String(Math.round(c.at[k] - zero[k])))) fail(`basement: the column at ${c.at} has no dimension`);
    const p = project.lGableHouse(); p.site.snowLoad = 3.5;
    const H = model(p), plan = words(slabPlan(H)), o = H.layout.outline, z = [0, 1].map((k) => Math.min(...o.map((/** @type {number[]} */ q) => q[k])));
    if (!H.layout.slab.across?.at?.length) fail('no heavy posts: the case tests nothing');
    for (const x of H.layout.slab.across?.at ?? []) { const k = Math.abs(x.a[0] - x.b[0]) > 1 ? 0 : 1; for (const q of [x.a, x.b]) if (!plan.some((t) => t.split(' ')[0] === String(Math.round(q[k] - z[k])))) fail(`bars at the top of the edge: no dimension of ${q}`); }
  }],
];
