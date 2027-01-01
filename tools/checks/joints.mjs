// The joints that bring the wind into the walls and out of them are real: screws in timber, noggins, bolts and straps in
// the model, on the shopping list and on the drawings (walltops.js, wallfeet.js, floorstraps.js). Capacities by hand
// (EN 1995-1-1 section 8), not with the code of the app.
import { cat, rules, project, run, purlinHouse } from './shared.mjs';
import { ROLE } from '../../app/js/core/roles.js';
import { slabPlan } from '../../app/js/output/slabplan.js';
import { wallDrawing } from '../../app/js/output/walldrawing.js';
import { roofFramingPlan } from '../../app/js/output/framingplan.js';
import { detailDrawings } from '../../app/js/output/details.js';

/** @typedef {any} Any */
const model = (/** @type {Any} */ p) => run(p, cat, rules).model, made = new Map(), of = (/** @type {string} */ k) => made.get(k) ?? made.set(k, model(project[k]())).get(k);
const near = (/** @type {number} */ a, /** @type {number} */ b, tol = 0.02) => Math.abs(a - b) <= tol * Math.abs(b);
const box = (/** @type {Any} */ d) => [0, 1, 2].map((i) => { const v = [...d.bottom, ...d.top].map((p) => p[i]); return [Math.min(...v), Math.max(...v)]; });
const inside = (/** @type {number[][]} */ b, /** @type {number[]} */ p) => b.every(([lo, hi], i) => p[i] > lo - 0.5 && p[i] < hi + 0.5);
const count = (/** @type {Any} */ m, /** @type {string} */ id) => m.items.filter((/** @type {Any} */ x) => x.id === id).reduce((/** @type {number} */ a, /** @type {Any} */ x) => a + x.count, 0);
/** The straps that end on a block between the joists: on the drawing of one wall (floorties.js). */
const intoFloor = (/** @type {Any} */ m) => (m.layout.holdDowns ?? []).flatMap((/** @type {Any} */ x) => x.straps ?? []).filter((/** @type {Any} */ s) => s && !s.rod && !s.wall).length;
const marks = (/** @type {string} */ svg, /** @type {string} */ c) => svg.split(`class="${c}"`).length - 1;

/**
 * A screw through t1 into t2 of C24, not predrilled, short duration, service class 1 (kN design), by hand: (8.6) single shear
 * with d_ef = 1.1 × the core, f_h = 0.082 ρk d^-0.3 (8.15), My = 0.3 fu d^2.6 (8.14), the rope effect a quarter of the head
 * pulled through (10 N/mm² on the head).
 */
function shear(/** @type {number} */ d, /** @type {number} */ t1, /** @type {number} */ t2) {
  const D = d < 6 ? 3.6 : 4.3, dh = d < 6 ? 8.8 : 10.6, f = 0.082 * 350 * D ** -0.3, M = 0.3 * 900 * D ** 2.6, b = t2 / t1, rope = (10 * dh * dh) / 4;
  const c = (f * t1 * D) / 2 * (Math.sqrt(1 + 2 * (1 + b + b * b) + b * b) - (1 + b)), e = (/** @type {number} */ t) => ((1.05 * f * t * D) / 3) * (Math.sqrt(4 + (12 * M) / (f * D * t * t)) - 1);
  return (Math.min(f * t1 * D, f * t2 * D, c + rope, e(t1) + rope, e(t2) + rope, 1.15 * Math.sqrt(2 * M * f * D) + rope) * 0.9) / 1.3 / 1000;
}

/** The screws that join the plates of a wall (role) to the timber beside them (not the wall's own): each with its capacity by hand. */
function joined(/** @type {Any} */ m, /** @type {string} */ wall, /** @type {string} */ role) {
  const own = m.parts.filter((/** @type {Any} */ d) => d.element?.startsWith(`wall/${wall}/`)), plates = own.filter((/** @type {Any} */ d) => d.role === role).map(box);
  const mine = own.map(box), out = [];
  for (const f of m.fixings) {
    if (f.kind !== 'screw') continue;
    const at = (/** @type {number} */ t) => f.pos.map((/** @type {number} */ x, /** @type {number} */ i) => x + f.dir[i] * t), a = at(1), z = at(f.L - 2);
    const ina = plates.some((b) => inside(b, a)), inz = plates.some((b) => inside(b, z));
    if (ina === inz || mine.some((b) => inside(b, ina ? z : a))) continue;
    let t = 0; while (t < f.L && plates.some((b) => inside(b, at(ina ? 1 + t : f.L - 2 - t)))) t += 1;
    const [t1, t2] = ina ? [t, f.L - t] : [f.L - t, t];
    out.push({ f, R: shear(f.d, t1, Math.min(t2, 60)) });
  }
  return out;
}

export const checks = [
  ['joints: the wind gets into the top of every exterior wall, by hand', (/** @type {Any} */ fail) => {
    // ø5 × 80 at an angle, 41 in the rim and 35 in the plate: 0.88 kN; ø6 41 / 38.7: 1.11 kN
    if (!near(shear(5, 41, 35), 0.878) || !near(shear(6, 41, 38.7), 1.107)) fail(`the hand calculation: ${shear(5, 41, 35)}, ${shear(6, 41, 38.7)}`);
    // the rim joists of a two-storey house (11 screws ø5 at c/c 600 held a third of it), the gables under a gable truss
    for (const k of ['twoStorey', 'overhangHouse', 'referenceHouse', 'crawlHouse']) {
      const m = of(k), F = m.windForces;
      if (!F?.length) { fail(`${k}: no wind force per wall`); continue; }
      for (const w of new Set(F.filter((/** @type {Any} */ x) => m.layout.exterior[x.wall]).map((/** @type {Any} */ x) => x.wall))) {
        const Fd = Math.max(...F.filter((/** @type {Any} */ x) => x.wall === w).map((/** @type {Any} */ x) => x.top)), on = joined(m, w, ROLE.topPlate), R = on.reduce((a, x) => a + x.R, 0);
        if (R < Fd * 0.95) fail(`${k}, wall ${w}: ${Fd.toFixed(1)} kN into its top, ${on.length} screws hold ${R.toFixed(1)} kN`);
      }
      if (!m.strength.some((/** @type {Any} */ x) => /^Tops of the exterior walls/.test(x.member) && x.ok)) fail(`${k}: the tops of the exterior walls are not in the calculation, or fail`);
    }
  }],
  ['joints: the rim joist on the sill of a crawl space and the walls on a timber floor, by hand', (/** @type {Any} */ fail) => {
    for (const k of ['crawlHouse', 'twoStorey']) {
      const m = of(k);
      for (const x of (m.windForces ?? []).filter((/** @type {Any} */ y) => (k === 'crawlHouse' ? m.layout.exterior[y.wall] : y.storey === 1 && y.foot > 1))) {
        const on = joined(m, x.wall, ROLE.bottomPlate).filter((y) => y.f.d >= 6 || /(noggin|block).*through the floor/.test(y.f.label)), R = on.reduce((a, y) => a + y.R, 0);
        if (R < x.foot) fail(`${k}, wall ${x.wall}: ${x.foot} kN out of its foot, ${on.length} screws into the timber under the floor hold ${R.toFixed(1)} kN`);
      }
    }
    const m = of('crawlHouse'), rim = m.parts.filter((/** @type {Any} */ d) => d.role === ROLE.rimJoist).map(box), sill = m.parts.filter((/** @type {Any} */ d) => d.role === ROLE.sillPlate || /sill/i.test(d.name) && !/noggin|window/i.test(d.name)).map(box);
    for (const w of ['west', 'east']) {
      const x = Math.max(0, ...(m.windForces ?? []).filter((/** @type {Any} */ y) => y.wall === w).map((/** @type {Any} */ y) => y.foot)), plate = m.parts.filter((/** @type {Any} */ d) => d.element?.startsWith(`wall/${w}/`)).map(box), lo = Math.min(...plate.map((/** @type {Any} */ b) => b[0][0])) - 30, hi = Math.max(...plate.map((/** @type {Any} */ b) => b[0][1])) + 30;
      const n = m.fixings.filter((/** @type {Any} */ f) => { const z = f.pos.map((/** @type {number} */ p, /** @type {number} */ i) => p + f.dir[i] * (f.L - 2)); return f.kind === 'screw' && f.d === 5 && f.pos[0] > lo && f.pos[0] < hi && rim.some((/** @type {Any} */ b) => inside(b, f.pos)) && sill.some((/** @type {Any} */ b) => inside(b, z)); }).length;
      if (!x || n * 0.92 < x * 0.98) fail(`crawl space, wall ${w}: ${x} kN from the rim joist into the sill, ${n} toe screws of 0.92 kN`);
    }
  }],
  ['joints: noggins over the interior walls between two trusses, in the cut list and on the roof plan', (/** @type {Any} */ fail) => {
    const m = of('referenceHouse'), nog = m.parts.filter((/** @type {Any} */ d) => d.role === 'plateNoggin');
    for (const w of ['i2', 'i4']) {
      const on = nog.filter((/** @type {Any} */ d) => d.element.includes(`/${w}/`));
      if (on.length < 2) fail(`wall ${w} runs along the trusses: ${on.length} noggins over it`);
    }
    for (const w of ['i1', 'i2', 'i3', 'i4', 'i5', 'i6']) if (joined(m, w, ROLE.topPlate).length < 2) fail(`wall ${w}: its top plate is not fixed to anything above it`);
    const g = nog[0]; if (g && !(m.cutList ?? m.parts).length) fail('no cut list');
    if (nog.length && roofFramingPlan(m).length <= roofFramingPlan({ ...m, parts: m.parts.filter((/** @type {Any} */ d) => d.role !== 'plateNoggin') }).length) fail('the noggins are not on the roof framing plan');
    if (!marks(wallDrawing('i2', m), 'joint-noggin')) fail('the noggins are not on the drawing of wall i2');
    if (!m.steps.some((/** @type {Any} */ x) => /noggins \(kortlingar\)/.test(x.text ?? x))) fail('no step for the noggins');
  }],
  ['joints: every bolt, plug and strap of the list has its place, clear of the studs, and is on the drawings', (/** @type {Any} */ fail) => {
    const strong = project.twoStorey(); strong.building.roof.covering = 'sheet_metal'; Object.assign(strong.site, { terrain: 'I', windSpeed: 26 });
    for (const [k, m] of /** @type {[string, Any][]} */ ([['referenceHouse', of('referenceHouse')], ['twoStorey', of('twoStorey')], ['crawlHouse', of('crawlHouse')], ['two storeys, much wind', model(strong)]])) {
      const plates = (/** @type {string} */ id) => m.shapes.filter((/** @type {Any} */ d) => d.hardware?.id === id);
      for (const id of ['expansion_bolt_120', 'hammer_plug', 'tension_strap', 'floor_strap', 'chemical_anchor']) if (count(m, id) !== plates(id).length) fail(`${k}: ${count(m, id)} × ${id} on the list, ${plates(id).length} have a place`);
      if (!m.layout.wallJoints) { fail(`${k}: no joints per wall for the drawings`); continue; }
      const plan = slabPlan(m), svg = Object.fromEntries(Object.keys(m.layout.wallJoints).map((w) => [w, wallDrawing(w, m)])), all = Object.values(svg).join('');
      if (plan && (marks(plan, 'anchor-bolt') !== count(m, 'expansion_bolt_120') || marks(plan, 'anchor-plug') !== count(m, 'hammer_plug'))) fail(`${k}: ${marks(plan, 'anchor-bolt')} bolts on the foundation plan`);
      if (marks(all, 'anchor-bolt') !== count(m, 'expansion_bolt_120')) fail(`${k}: ${marks(all, 'anchor-bolt')} bolts on the wall drawings, ${count(m, 'expansion_bolt_120')} on the list`);
      if (marks(all, 'steel-strap') !== count(m, 'tension_strap') || marks(all, 'floor-strap') !== 2 * count(m, 'floor_strap') - intoFloor(m)) fail(`${k}: straps on the wall drawings ${marks(all, 'steel-strap')} and ${marks(all, 'floor-strap')}`);
      for (const [w, j] of Object.entries(m.layout.wallJoints)) if (j.foot && j.foot.kind !== 'screw') for (const u of j.foot.u) {
        const s = (m.members.get(w) ?? []).find((/** @type {Any} */ x) => x.role !== 'bottomPlate' && x.z0 < 60 && x.z1 > 100 && x.u1 - x.u0 < 200 && u > x.u0 - 15 && u < x.u1 + 15);
        if (s) fail(`${k}: a fastener of wall ${w} at ${Math.round(u)} under a stud`);
      }
    }
  }],
  ['joints: the pull of an upper storey goes past the floor onto studs, by hand', (/** @type {Any} */ fail) => {
    // 6 anchor nails 4.0 × 40 in a line c/c 40: 6^0.85 · 1.66 · 0.9 / 1.3 = 5.27 kN; net section 0.9 · (40 − 4 · 5) · 2 · 330 / 1.25 = 9.50 kN
    for (const k of ['twoStorey', 'overhangHouse', 'setbackHouse']) {
      const m = of(k), L = m.layout, up = (L.holdDowns ?? []).filter((/** @type {Any} */ x) => L.wallAxes[x.wall]?.o[2] > 100);
      const row = m.strength.find((/** @type {Any} */ x) => /^Hold-downs of the sheathed panels, upper storey/.test(x.member)), nails = row?.checks.find((/** @type {Any} */ x) => /anchor nails/.test(x.check));
      if (!row?.ok || !near(nails?.limit ?? 0, 5.27, 0.005) || !near(row.checks.find((/** @type {Any} */ x) => /net section/.test(x.check))?.limit ?? 0, 9.5, 0.005)) fail(`${k}: the straps past the floor: ${nails?.limit} kN`);
      const open = m.messages.filter((/** @type {Any} */ x) => /no stud of a wall under them/.test(x.text)).map((/** @type {Any} */ x) => x.text).join();
      for (const x of up) for (const [i, f] of x.at.entries()) {
        const s = x.straps?.[i];
        if (!s) { if (!open.includes(`wall ${x.wall} at ${Math.round(f)} mm`)) fail(`${k}: the hold-down of wall ${x.wall} at ${Math.round(f)} ends in the floor and nobody says so`); continue; }
        if (!s.wall) continue;                                             // into the floor: floorties.mjs
        for (const [w, u] of [[x.wall, s.u], ...(L.wallJoints[s.wall].floorStraps.filter((/** @type {Any} */ y) => !y.up).slice(0, 99).map((/** @type {Any} */ y) => [s.wall, y.u]))]) if (!(m.members.get(w) ?? []).some((/** @type {Any} */ y) => u > y.u0 - 1 && u < y.u1 + 1 && y.z1 - y.z0 > 900)) fail(`${k}: a strap at ${Math.round(u)} of wall ${w} without a stud`);
      }
    }
  }],
  ['joints: the detail of the hold-down stands over its own anchor pad', (/** @type {Any} */ fail) => {
    // some panels end at a stud beside a door (role trimmer): the detail showed another stud, with the pad cut off beside it
    const m = of('referenceHouse'), t = (/** @type {string} */ x) => x, all = m.layout.holdDowns, size = m.layout.slab.pads.find((/** @type {Any} */ x) => x.holdDown).size;
    if (!all.some((/** @type {Any} */ x) => x.at.some((/** @type {number} */ f) => (m.members.get(x.wall) ?? []).some((/** @type {Any} */ y) => y.role === 'trimmer' && (Math.abs(y.u0 - f) < 2 || Math.abs(y.u1 - f) < 2))))) fail('no hold-down on a trimmer in this house any more: choose another one for this check');
    for (const w of ['i1', 'i2', 'i3', 'i4', 'i6']) {
      const svg = detailDrawings({ ...m, layout: { ...m.layout, holdDowns: all.filter((/** @type {Any} */ x) => x.wall === w) } }, t).find((/** @type {Any} */ x) => /Hold-down at the end/.test(x.svg))?.svg ?? '';
      // the concrete, 0.4 px per mm: the pad with both its sides in the picture
      const widths = [...svg.matchAll(/<(?:polygon points|path d)="([^"]+)"[^>]*fill="#b[0-9a-f]+"/g)].map((x) => { const n = [...x[1].matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)].map((y) => Number(y[1])); return Math.max(...n) - Math.min(...n); });
      if (!widths.some((x) => near(x, 0.4 * size, 0.01))) fail(`wall ${w}: the pad of ${size} under the anchor is not whole in the detail (${widths.map((x) => Math.round(x / 0.4)).join(', ')})`);
    }
  }],
  ['joints: an interior wall that ends free under a sloping ceiling does not brace the house', (/** @type {Any} */ fail) => {
    // one storey under purlins: no joists over the walls of 2500, the rafters far above them
    const m = model(purlinHouse(1));
    if ((m.windForces ?? []).some((/** @type {Any} */ x) => /^i/.test(x.wall)) || !m.messages.some((/** @type {Any} */ x) => /^Interior wall i1: .*does not brace/.test(x.text))) fail('the interior walls take wind that cannot come into them');
    if (m.messages.some((/** @type {Any} */ x) => x.type === 'error')) fail('with OSB on the outer walls the house does not hold');
  }],
];
