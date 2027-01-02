// Fixes the app can offer for an error or a warning. Nothing is assumed to help: every candidate change is made on a copy
// of the project, the whole pipeline runs on it, and it is offered only when the message is gone and no new error came.
// The user applies it with a click (rule 3 of CLAUDE.md: never a silent fix) and Undo takes it back.
//
// The candidates of a message come in the order of how little they change the house; the first one that helps is the
// fix. What a fix says is made in ui/fixtext.js from its id and vars.
import { onTimberFloor } from '../core/ground.js';
import { views } from '../core/objects.js';
import { setStairs, addWall } from '../core/planedit.js';

/** @typedef {{ id: string, vars?: Record<string, any>, apply: (p: any) => void }} Candidate */
/** @typedef {{ id: string, vars: Record<string, any>, project: any, brief: any }} Fix */

/** What a message is about, without its numbers: two runs are compared by this. */
export const messageKey = (m) => `${m.code}|${m.text.split(' – ')[0].replace(/\d+(?:[.,]\d+)?x\d+/g, '#').replace(/(?<![\w.,])\d+(?:[.,]\d+)?/g, '#')}`;
const tally = (ms, type) => { const n = new Map(); for (const m of ms) if (m.type === type) n.set(messageKey(m), (n.get(messageKey(m)) ?? 0) + 1); return n; };

/** Does `after` solve message m of `before`, with no error that was not there? */
export function solves(before, after, m) {
  const k = messageKey(m), was = tally(before.messages, 'error'), now = tally(after.messages, 'error');
  for (const [key, n] of now) if (n > (was.get(key) ?? 0)) return false;
  if ((tally(after.messages, m.type).get(k) ?? 0) >= (tally(before.messages, m.type).get(k) ?? 0)) return false;
  return m.type === 'error' ? after.errors < before.errors : after.errors <= before.errors && after.warnings < before.warnings;
}

// ---------- the candidates ----------
/** @param {string} id @param {(p: any) => void} apply @param {Record<string, any>} [vars] @returns {Candidate} */
const change = (id, apply, vars = {}) => ({ id, vars, apply });
const roof = (id, key, value, vars = { value }) => change(id, (p) => { p.building.roof[key] = value; }, vars);
const site = (id, key, value, name) => change(id, (p) => { p.site[key] = value; }, { value: name });
const wallIn = (p, id) => views(p).flatMap((v) => v.walls).find((w) => w.id === id);
const openingIn = (p, id) => views(p).flatMap((v) => v.openings).find((o) => o.id === id);
/** Ids of the project a text names. */
const named = (text, list) => { const words = new Set(text.match(/[\w-]+/g)); return list.filter((x) => words.has(x.id)); };

/** Another covering, pitch, overhang or structure of the roof: from a small change to a large one. */
function roofChanges(p, rules, only = null) {
  const R = p.building.roof, H = rules.framing.house_roof, knee = (p.building.storeys?.[0]?.wallHeight ?? 9999) <= rules.framing.house.storey.knee_wall_max_mm;
  const cov = H.coverings, s = R.structure ?? 'trusses', now = Number(R.pitch), out = {
    seat: R.seat === 'notch' ? [...(R.seatDepth === 'auto' ? [] : [roof('seatDepth', 'seatDepth', 'auto')]), roof('seat', 'seat', 'block')] : [],
    collar: s === 'rafter_tie' && !R.collar ? [roof('collar', 'collar', true)] : [],
    purlins: s === 'ridge_beam' ? (R.shape === 'mono' ? [1, 2, 3] : [1, 2]).filter((n) => n > Number(R.purlins ?? 0)).map((n) => roof('purlins', 'purlins', n, { value: n, mono: R.shape === 'mono' })) : [],
    overhang: [500, 400, 300, 200].filter((v) => v < R.overhang).map((v) => roof('overhang', 'overhang', v)),
    covering: Object.keys(cov).filter((k) => k !== R.covering && (cov[k].min_pitch ?? 0) <= now).map((k) => roof('covering', 'covering', k)),
    pitch: [3, -3, 6, -6, 9, -9, 12, 15].map((d) => now + d).concat(cov[R.covering]?.min_pitch ?? []).filter((v) => v >= 14 && v <= 45 && v !== now).map((v) => roof('pitch', 'pitch', v)),
    structure: (knee ? ['ridge_beam', 'rafter_tie', 'attic_truss'] : ['trusses', 'site_truss', 'ridge_beam', 'rafter_tie']).filter((k) => k !== s).map((k) => roof('structure', 'structure', k)),
    ridge: [roof('ridge', 'ridge', (R.ridge ?? 'x') === 'x' ? 'y' : 'x')],
    support: (R.trussSupport ?? 'none') !== 'none' ? [roof('support', 'trussSupport', 'none')] : [],
    heel: R.heel ? [roof('heel', 'heel', 0)] : [],
    foot: R.raisedFoot != null && R.raisedFoot !== 'auto' ? [roof('foot', 'raisedFoot', 'auto')] : [],
    fill: [500, 400, 600, 300, 700, 800].filter((v) => v !== R.insulation).map((v) => roof('fill', 'insulation', v)),
    ceiling: R.collarCeiling > 2300 ? [roof('ceiling', 'collarCeiling', 2300)] : [],
    loft: R.loft ? [change('loft', (q) => { delete q.building.roof.loft; })] : [],
  };
  return (only ?? ['seat', 'collar', 'purlins', 'overhang', 'covering', 'pitch', 'structure']).flatMap((k) => out[k]);
}

/** A thicker build-up: of one interior wall, or of all exterior walls. */
function thicker(p, rules, ids) {
  const B = p.building, depth = (k) => (rules.buildUps[k]?.layers ?? []).filter((l) => l.kind === 'frame').reduce((s, l) => s + Number(String(l.stud).split('x')[1]), 0);
  const list = (interior, now) => Object.entries(rules.buildUps).filter(([k, v]) => v.layers && !!v.interior === interior && depth(k) > depth(now) && (interior || !!v.heated === !!rules.buildUps[now]?.heated)).map(([k]) => k).sort((a, b) => depth(a) - depth(b));
  const inner = ids.filter((w) => !w.exterior).flatMap((w) => list(true, w.buildUp ?? B.buildUps.interior).map((k) => change('wall', (q) => { wallIn(q, w.id).buildUp = k; }, { wall: w.id, value: rules.buildUps[k].name })));
  const outer = !ids.length || ids.some((w) => w.exterior) ? list(false, B.buildUps.exterior).map((k) => change('exterior', (q) => { q.building.buildUps.exterior = k; }, { value: rules.buildUps[k].name })) : [];
  return [...inner, ...outer];
}
const osb = (p) => (p.kind === 'house' && p.building.sheathing !== 'osb' ? [change('osb', (q) => { q.building.sheathing = 'osb'; })] : []);

/** OSB on the exterior walls of one direction only: the two or more walls that brace the house against that wind. */
const osbAlong = (p, dir) => {
  const on = (q) => views(q).flatMap((v) => v.walls).filter((w) => w.exterior && !w.existing && Math.abs(w.a[dir === 'x' ? 1 : 0] - w.b[dir === 'x' ? 1 : 0]) < 1), ids = on(p).filter((w) => w.sheathing !== 'osb').map((w) => w.id);
  return p.kind !== 'house' || !ids.length || p.building.sheathing === 'osb' && !on(p).some((w) => w.sheathing === 'none') ? [] : [change('osbWalls', (q) => { for (const w of on(q)) w.sheathing = 'osb'; }, { walls: ids.join(', ') })];
};

/** OSB on one side of the longest interior wall along the wind, then of all of them. */
const osbInner = (p, dir) => {
  if (p.kind !== 'house') return [];
  const k = dir === 'x' ? 1 : 0, on = (q) => views(q).flatMap((v) => v.walls).filter((w) => !w.exterior && !w.existing && w.sheathing !== 'osb' && Math.abs(w.a[k] - w.b[k]) < 1).sort((a, b) => Math.abs(b.a[1 - k] - b.b[1 - k]) - Math.abs(a.a[1 - k] - a.b[1 - k]));
  const ids = on(p).map((w) => w.id), some = (list) => change('osbInner', (q) => { for (const w of on(q)) if (list.includes(w.id)) w.sheathing = 'osb'; }, { walls: list.join(', ') });
  return ids.length ? [some(ids.slice(0, 1)), ...(ids.length > 1 ? [some(ids)] : [])] : [];
};

/** An opening along its wall, step by step away from where it is. */
const moved = (o) => [100, 200, 300, 400, 500, 700, 900, 1200, 1500, 2000].flatMap((d) => [d, -d]).map((d) => change('move', (q) => { openingIn(q, o.id).centre += d; }, { opening: o.id, mm: Math.abs(d) }));
const sized = (o, key, values) => values.map((v) => change(key, (q) => { openingIn(q, o.id)[key] = v; }, { opening: o.id, value: v ?? 0 }));

/** A stairs opening beside a wall of a room below: along each side of each room, halls first. */
function stairs(p, rules) {
  const B = p.building, need = rules.framing.house.storey.stairs.min_width_mm + 150, box = (r) => { const x = r.poly.map((q) => q[0]), y = r.poly.map((q) => q[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };
  const rank = (r) => (r.type === 'hall' ? 0 : r.type === 'living' ? 1 : 2), rooms = (B.rooms ?? []).filter((r) => r.poly?.length === 4 && rank(r) < 2).sort((a, b) => rank(a) - rank(b));
  const inner = { x: 65, y: 65 }, out = [];
  for (const L of [4000, 3600, 3200]) for (const r of rooms) {
    const [x0, y0, x1, y1] = box(r), X = [x0 + inner.x, x1 - inner.x], Y = [y0 + inner.y, y1 - inner.y], put = (a, b) => out.push(change('stairs', (q) => { setStairs(views(q)[1], a, b); }, { room: r.name ?? r.id }));
    const spots = (lo, hi, len) => (hi - lo < len ? [] : [...new Set([lo + (hi - lo - len) / 2, lo + 300, hi - 300 - len].filter((v) => v >= lo && v + len <= hi).map((v) => Math.round(v / 10) * 10))]);
    for (const x of spots(X[0], X[1], L)) for (const y of [Y[0] + 400, Y[1] - 400 - need]) if (Y[1] - Y[0] >= need + 400) put([x, y], [x + L, y + need]);
    for (const y of spots(Y[0], Y[1], L)) for (const x of [X[0] + 400, X[1] - 400 - need]) if (X[1] - X[0] >= need + 400) put([x, y], [x + need, y + L]);
  }
  return out.slice(0, 40);
}

/**
 * A beam on posts under joists that span too far (wall.beam, generate/house/floorbeam.js), from outer wall to outer wall
 * of a rectangular plan: on the line of an inner wall first, else in the middle, then two of them; along the axes given (0: x, 1: y).
 */
function beams(p, axes = [0, 1]) {
  const walls = p.building.walls, ext = walls.filter((w) => w.exterior); if (ext.length !== 4) return [];
  return axes.flatMap((k) => {
    const c = 1 - k, U = ext.flatMap((w) => [w.a[k], w.b[k]]), C = ext.flatMap((w) => [w.a[c], w.b[c]]), lo = Math.min(...C), hi = Math.max(...C), mid = (lo + hi) / 2;
    const lines = walls.filter((w) => !w.exterior && !w.beam && Math.abs(w.a[c] - w.b[c]) < 1 && w.a[c] > lo + 900 && w.a[c] < hi - 900).sort((a, b) => Math.abs(a.a[c] - mid) - Math.abs(b.a[c] - mid)).map((w) => w.a[c]);
    const r = (v) => Math.round(v / 10) * 10, one = [...new Set([...lines, r(mid)])].slice(0, 4), quarter = (hi - lo) / 4;
    const two = [...(one.length > 1 ? [[one[0], one[1]]] : []), [r(lo + quarter), r(hi - quarter)]];
    return [...one.map((x) => [x]), ...two].map((at) => change(at.length > 1 ? 'beams' : 'beam', (q) => {
      for (const x of at) { const P = (u) => (k ? [x, u] : [u, x]); addWall(q.building, P(Math.min(...U)), P(Math.max(...U)), { exterior: false }).beam = true; }
    }, { mm: at.map((x) => Math.round(x - lo)).sort((a, b) => a - b).join(', ') }));
  });
}

const others = (o, now) => Object.entries(o).filter(([k, v]) => v.name && k !== now);
/** Heating, ventilation, insulation: what lowers the energy number. */
function energy(p, rules) {
  const P = rules.physics, s = p.site, B = p.building, eps = B.foundation?.eps ?? rules.framing.house.slab.eps_mm;
  return [...others(P.heating.systems, s.heating ?? P.heating.default).map(([k, v]) => site('heating', 'heating', k, v.name)),
    ...others(P.ventilation.systems, s.ventilation ?? 'exhaust').map(([k, v]) => site('ventilation', 'ventilation', k, v.name)),
    ...[300, 400].filter((v) => v > eps && !onTimberFloor(p)).map((v) => change('eps', (q) => { q.building.foundation.eps = v; }, { value: v })),
    ...thicker(p, rules, [])];
}

/** The candidate changes for a message, least change first. @returns {Candidate[]} */
export function candidates(project, m, rules) {
  const p = project, B = p.building, house = p.kind === 'house', all = views(p), code = m.code ?? '';
  const openings = named(m.text, all.flatMap((v) => v.openings)), walls = named(m.text, all.flatMap((v) => v.walls));
  if (code.startsWith('pin.')) return (p.pins ?? []).filter((x) => new RegExp(`\\b${x.id}\\b`).test(m.text)).map((x) => change('pin', (q) => { q.pins = q.pins.filter((y) => y.id !== x.id); }, { pin: x.id, wall: x.wall }));
  if (code === 'site.climate') { const c = rules.climate.municipalities.find((x) => x.name === (rules.climate.aliases?.[p.site.municipality] ?? p.site.municipality)); return c ? [change('climate', (q) => { q.site.snowLoad = c.sk; if (house) q.site.windSpeed = c.vb; }, { name: c.name, sk: c.sk, vb: c.vb })] : []; }
  if (code === 'opening.header') return openings.flatMap((o) => sized(o, 'header', ['auto']));
  if (code === 'opening.height') return openings.flatMap((o) => [...sized(o, 'height', [null, 2100, 1300, 1200, 1000, 800, 600]), ...(o.kind === 'window' ? sized(o, 'sill', [null, 900, 600, 300]) : [])]);
  if (/^opening\.(overlap|junction|fit|gable)$/.test(code)) return [...openings.flatMap(moved), ...openings.flatMap((o) => sized(o, 'width', [100, 200, 300, 400, 600].map((d) => o.width - d).filter((v) => v >= 500)))];
  if (code === 'strength.header') return openings.flatMap((o) => [...(o.header && o.header !== 'auto' ? sized(o, 'header', ['auto']) : []), ...sized(o, 'width', [200, 400, 600, 900, 1200].map((d) => o.width - d).filter((v) => v >= 600))]);
  if (!house) return code === 'roof.pitch' ? [15, 18, 20, 22, 25].filter((v) => v > B.roof.pitch).map((v) => roof('pitch', 'pitch', v)) : [];
  const r = (...only) => roofChanges(p, rules, only);
  if (code === 'storey.stairs') return all[1] && !all[1].stairs ? stairs(p, rules) : [];
  if (/^rooms\./.test(code)) return openings.filter((o) => o.kind === 'door').flatMap((o) => sized(o, 'width', [900, 1000, 1100].filter((v) => v > o.width)));
  if (code === 'slab.eps') return [300, 200, 400].map((v) => change('eps', (q) => { q.building.foundation.eps = v; }, { value: v }));
  if (code === 'roof.insulation') return r('fill');
  if (code === 'roof.gutters') return [roof('gutters', 'gutters', 'auto')];
  if (code === 'roof.ladder') return B.roof.ladder === false ? [roof('ladder', 'ladder', true)] : [];
  if (/^(energy|moisture)\./.test(code)) return [...(code === 'energy.system' || code === 'energy.ep' ? [] : r('fill')), ...energy(p, rules)];
  if (/^heating\./.test(code)) return others(rules.physics.heating.systems, p.site.heating).map(([k, v]) => site('heating', 'heating', k, v.name));
  if (/^strength\.(racking|holdDown|diaphragm)$/.test(code)) {
    // a hold-down does not name its wind: across the ridge first, the side of the roof
    const dirs = /wind along x/.test(m.text) ? ['x'] : /wind along y/.test(m.text) ? ['y'] : (B.roof?.ridge ?? 'x') === 'x' ? ['y', 'x'] : ['x', 'y'];
    return [...dirs.flatMap((d) => osbAlong(p, d)), ...osb(p), ...dirs.flatMap((d) => osbInner(p, d)), ...(code === 'strength.racking' ? [] : r('pitch', 'covering')), ...r('structure')];
  }
  if (code === 'strength.stud') return [...osb(p), ...thicker(p, rules, walls), ...r('covering', 'purlins', 'pitch', 'structure')];
  if (code === 'strength.floor') return [...(all[1] ? beams(p) : []), ...(onTimberFloor(p) ? [change('slab', (q) => { q.building.foundation.kind = 'slab'; })] : []), ...r('structure').filter((c) => c.vars.value === 'attic_truss')];
  if (code === 'strength.roof' && /ceiling joists/i.test(m.text) && !all[1] && B.roof.structure === 'rafter_tie') return [...beams(p, [(B.roof.ridge ?? 'x') === 'x' ? 0 : 1]), ...r('loft', 'pitch', 'covering', 'structure')];
  if (code === 'roof.loft') return r('pitch', 'loft');
  if (/^storey\./.test(code)) return r('structure');
  if (/^(roof|strength|crawl|material|check)\./.test(code)) return r('support', 'heel', 'foot', 'ceiling', 'seat', 'collar', 'purlins', 'overhang', 'covering', 'pitch', 'structure', 'ridge', 'loft');
  return [];
}

// ---------- trying them ----------
const MAX = 45;                      // candidates per message: a run takes 0.5 to 1.5 s

/**
 * The first change that solves message m, or null. `evaluate` runs the pipeline on a project and gives its brief();
 * `stopped` ends the search (the project changed meanwhile).
 * @param {any} project @param {any} before brief of project @param {any} m @param {any} rules
 * @param {(p: any) => any | Promise<any>} evaluate @param {() => boolean} [stopped] @param {number} [at] runs at the same time @returns {Promise<Fix | null>}
 */
export async function findFix(project, before, m, rules, evaluate, stopped = () => false, at = 1) {
  const list = candidates(project, m, rules).slice(0, MAX), runs = /** @type {Map<number, { p: any, after: Promise<any> }>} */ (new Map());
  // `at` of them run at the same time; the first in the list that solves it is taken, whichever is ready first
  const start = (/** @type {number} */ i) => { if (runs.has(i) || !list[i]) return; const p = structuredClone(project); list[i].apply(p); runs.set(i, { p, after: (async () => evaluate(p))().catch(() => null) }); };
  for (const [i, c] of list.entries()) {
    if (stopped()) return null;
    for (let k = i; k < i + at; k++) start(k);
    const { p, after: run } = /** @type {any} */ (runs.get(i)), after = await run; runs.delete(i);
    if (!after) continue;   // a change the generators cannot build is no fix
    if (solves(before, after, m)) return { id: c.id, vars: c.vars ?? {}, project: p, brief: after };
  }
  return null;
}

/** Fix after fix until no error is left that the app can solve. @returns {Promise<{ steps: Fix[], project: any, brief: any }>} */
export async function fixAll(project, before, rules, evaluate, stopped = () => false, at = 1) {
  const steps = [], hopeless = new Set();
  let p = project, now = before;
  while (now.errors && steps.length < 12 && !stopped()) {
    const m = now.messages.find((x) => x.type === 'error' && !hopeless.has(messageKey(x)));
    if (!m) break;
    const f = await findFix(p, now, m, rules, evaluate, stopped, at);
    if (!f) { hopeless.add(messageKey(m)); continue; }
    steps.push(f); p = f.project; now = f.brief; hopeless.clear();
  }
  return { steps, project: p, brief: now };
}

/** Templates with the same number of storeys: to start from when a plan cannot carry its upper storey. */
export function templatesFor(project, rules) {
  const U = project.building.storeys?.[0];
  if (project.kind !== 'house' || !U) return [];
  return U.wallHeight <= rules.framing.house.storey.knee_wall_max_mm ? ['storeyhalf', 'storeyhalfattic', 'storeyhalfpurlins', 'storeyhalftie'] : ['twostorey'];
}
