// Sizing of members by calculation: try the candidate sections from small to large and take the first one that
// passes all checks of timber.js. The generators call this; the results go to b.strength (with every check) so
// the user can see why a section was chosen.

import { beam } from './timber.js';
import { lineLoad } from './loads.js';

/** A characteristic point load (kN) at a (mm) as beam() takes it. */
const pointLoad = (S, x, a, safetyClass) => { const p = lineLoad(S, { g: 0, q: 0, width: 0, gLine: x.G, qLine: x.Q, safetyClass }); return { a, uls: p.uls, ulsPermanent: p.ulsPermanent, G: x.G, Q: x.Q }; };
/** What an opening may ask for besides a section of its own (`45x195`, `90x270`). */
export const HEADER_KINDS = ['auto', 'solid', 'packed', 'glulam'];

/**
 * Where the planks of a solid header lie in the depth p … q of the layer, from the outside in.
 * @param {{ plies?: number, sandwich?: { core: number } }} H @returns {number[][]}
 */
export function plyPositions(H, p, q, ts) {
  const n = H.plies ?? 2, inner = H.sandwich ? n - 1 : n;
  return [...(H.sandwich ? [[p, p + ts]] : []), ...Array.from({ length: inner }, (_, i) => [q - (inner - i) * ts, q - (inner - i - 1) * ts])];
}

/**
 * Header over an opening. choice: auto (solid made on site – 2, 3 or 4 plies – if one passes, otherwise glulam) · solid (made on site: 2, then
 * 3 or 4 plies of 45 on edge, as many as fit in the layer) · glulam · a section
 * (`45x195` solid, `90x270` glulam) the user pinned.
 * For each section from small to large, 1 to max_jacks jack studs under each end are tried: the result is the smallest
 * section and, for it, the fewest jack studs that pass.
 * @param {{ S: any, cat: any, choice: string, opening: number, wallDepth: number, ts: number, load: { g: number, q: number, width: number, gLine?: number, qLine?: number },
 *   snow: { psi2: number }, serviceClass: number, safetyClass?: number, plate?: { b: number, cls: string }, duration?: string, psi2?: number,
 *   points?: { u: number, G: number, Q: number }[], minJacks?: number, maxJacks?: number, wide?: number, insulated?: boolean, held?: number }} o
 *   opening: clear width (mm) · load: kN/m² of plan over a tributary width (mm), plus gLine/qLine kN/m from a storey
 *   above · plate: the bottom plate under the jack studs · duration, psi2: when an imposed floor load is on it ·
 *   points: posts standing on the header, u from the left edge of the opening (mm), G and Q (kN, characteristic) ·
 *   minJacks: at least this many jack studs (under a post the studs beside the opening carry it down) ·
 *   maxJacks: more jack studs than the rules allow (an open passage) · wide: glulam up to this width, wider than the wall ·
 *   insulated: an insulated outer wall – first a sandwich header (rules header.sandwich), unless the choice is packed
 * @returns {{ kind: 'solid'|'glulam', depth: number, width: number, section: string, groups: string[], cls: string,
 *   jacks: number, L: number, length: number, result: any, ok: boolean, tried: number, load: any, plies?: number, sandwich?: { core: number, share: number } }}
 */
export function sizeHeader(o) {
  const { S, cat, choice, opening, wallDepth, ts } = o, H = S.header;
  // solid: plies of 45 on edge nailed together – 2 (auto), and for a header made on site also 3 or 4 when they fit in the layer
  const plies = (n) => H.solid_depths.filter((h) => cat.findSection(`${ts}x${h}`, ['structural'])).map((h) => ({ kind: 'solid', plies: n, width: n * ts, depth: h, section: `${ts}x${h}`, groups: ['structural'], cls: cat.calcClass(`${ts}x${h}`) }));
  const solid = plies(2 * ts <= wallDepth ? 2 : 1), solidAll = [solid, ...[3, 4].filter((n) => n <= H.max_plies && n * ts <= wallDepth).map(plies)].flat();
  const all = cat.sections(['glulam']).map((x) => x.split('x').map(Number)), glulam = all.filter(([w]) => w <= wallDepth);
  const best = Math.max(0, ...glulam.map(([w]) => w)), glc = ([w, h]) => ({ kind: 'glulam', width: w, depth: h, section: `${w}x${h}`, groups: ['glulam'], cls: cat.glulamClass() });
  // o.wide: a beam in an open passage may be wider than the wall (out of both faces): after the widest that fits, by size
  const wider = o.wide ? all.filter(([w]) => w > wallDepth && w <= o.wide).sort((a, b) => a[0] * a[1] - b[0] * b[1] || a[1] - b[1]) : [];
  const gl = [...glulam.filter(([w]) => w === best).sort((a, b) => a[1] - b[1]), ...wider].map(glc);
  // a sandwich: a plank outside, the wool, one or two planks inside
  const SW = H.sandwich, sandwich = o.insulated && choice !== 'packed' ? Object.keys(SW.ply_share).map(Number).filter((n) => wallDepth - n * ts >= SW.min_core)
    .flatMap((n) => plies(n).map((c) => ({ ...c, sandwich: { core: wallDepth - n * ts, share: SW.ply_share[n] } }))) : [];
  // a section the user chose (a pin): only that one – when it fails it is an error, never replaced
  const fixed = !HEADER_KINDS.includes(choice);
  const anyGl = glulam.map(([w, h]) => ({ kind: 'glulam', width: w, depth: h, section: `${w}x${h}`, groups: ['glulam'], cls: cat.glulamClass() }));
  const candidates = choice === 'solid' || choice === 'packed' ? [...sandwich, ...solidAll] : choice === 'glulam' ? gl : fixed ? [...sandwich, ...solid, ...anyGl].filter((c) => c.section === choice) : [...sandwich, ...solidAll, ...gl];
  let last = null, tried = 0;
  for (const c of candidates) for (let jacks = o.minJacks ?? 1; jacks <= Math.max(o.maxJacks ?? H.max_jacks, o.minJacks ?? 1); jacks++) {
    tried++;
    const L = opening + jacks * ts, length = opening + 2 * jacks * ts;     // span between the centres of the jack groups
    const density = cat.density(c.groups[0]), gSelf = (c.width * c.depth * 1e-6 * density * 9.81) / 1000;   // kN/m
    const load = lineLoad(S, { ...o.load, gSelf, safetyClass: o.safetyClass });
    // a post on the header (o.points: u from the left edge of the opening, G and Q in kN): at u + half a jack group
    const points = (o.points ?? []).map((x) => pointLoad(S, x, x.u + (jacks * ts) / 2, o.safetyClass));
    // one plank with its share of the load = the whole load on a width of ts / share
    const result = beam(S, { held: o.held, ...(c.kind === 'solid' ? { ply: ts } : {}), ...(c.width > wallDepth ? { bb: wallDepth } : {}), cls: c.cls, b: c.sandwich ? ts / c.sandwich.share : c.width, h: c.depth, L, uls: load.uls, ulsPermanent: load.ulsPermanent, G: load.G, Q: load.Q, psi2: o.psi2 ?? o.snow.psi2, serviceClass: o.serviceClass, duration: o.duration ?? S.snow.duration, limit: S.deflection.header, bearing: jacks * ts, glulam: c.kind === 'glulam', below: o.plate, points });
    last = { ...c, jacks, L, length, result, ok: result.ok, tried, load };
    if (result.ok) return last;
    // more jack studs only help the bearing: stop adding them when something else fails
    if (!result.checks.every((x) => x.u <= 1 || x.check.startsWith('bearing'))) break;
  }
  return last ?? { kind: 'glulam', depth: 0, width: 0, section: '', groups: ['glulam'], cls: '', jacks: 1, L: opening, length: opening, result: null, ok: false, tried, load: null };
}

/**
 * Any simply supported member under a uniform load: the first candidate (from small to large) that passes every
 * check. A candidate without a class (cls) is calculated in the one the catalogue states. Used for rafters and ridge beams; a candidate of plies planks (a solid purlin) buckles sideways plank by plank. load: kN/m² over a width (mm) – already resolved to the member's direction.
 * @param {{ S: any, cat: any, candidates: { kind: string, width: number, depth: number, section: string, groups: string[], cls?: string, plies?: number }[],
 *   L: number, load: { g: number, q: number, width: number, gLine?: number, qLine?: number }, snow: { psi2: number }, serviceClass: number, safetyClass?: number,
 *   limit: number, bearing: number, support?: string, onto?: { cls: string } | null, duration?: string, psi2?: number, moment?: number, shear?: number, reaction?: number,
 *   points?: { u: number, G: number, Q: number }[], held?: number, extra?: (c: any, load: any, result: any) => any[] }} o
 *   held: see beam() · extra: more checks of a candidate (a notch, wind on the roof), counted with the others
 *   load may add gLine/qLine (kN/m) · duration, psi2: of the leading variable load when it is not snow (an imposed
 *   floor load) · points: point loads (kN, characteristic) at u from the left support
 */
export function sizeMember(o) {
  const { S, cat } = o;
  let last = null, tried = 0;
  for (const x of o.candidates) {
    const c = { ...x, cls: x.cls ?? cat.calcClass(x.section, x.groups) };
    tried++;
    const gSelf = (c.width * c.depth * 1e-6 * cat.density(c.groups[0]) * 9.81) / 1000;
    const load = lineLoad(S, { ...o.load, gSelf, safetyClass: o.safetyClass });
    const points = (o.points ?? []).map((x) => pointLoad(S, x, x.u, o.safetyClass));
    const result = beam(S, { points, cls: c.cls, b: c.width, h: c.depth, L: o.L, uls: load.uls, ulsPermanent: load.ulsPermanent, G: load.G, Q: load.Q, psi2: o.psi2 ?? o.snow.psi2, serviceClass: o.serviceClass, duration: o.duration ?? S.snow.duration, limit: o.limit, bearing: o.bearing, moment: o.moment, shear: o.shear, reaction: o.reaction, held: o.held, ...(c.plies > 1 ? { ply: c.width / c.plies } : {}), glulam: c.kind === 'glulam', support: o.support, onto: o.onto });
    if (o.extra) {
      result.checks.push(...o.extra(c, load, result));
      const top = result.checks.reduce((a, x) => (x.u > a.u ? x : a));
      Object.assign(result, { ok: top.u <= 1, utilisation: top.u, governs: top.check });
    }
    last = { ...c, L: o.L, result, ok: result.ok, tried, load };
    if (result.ok) return last;
  }
  return last;
}
