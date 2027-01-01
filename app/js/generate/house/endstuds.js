// The studs at the ends of the braced panels (EN 1995-1-1 9.2.4.2): the wind that pulls a panel up at one end presses it down at
// the other, F · h / b with what comes from the storey above, next to the load the stud carries already. Where the studs that
// stand there do not hold it in buckling (6.3.2) or crush the plate (6.1.5), more are set tight beside them, screwed together.
// The support of the boards is not counted: across the wall, where a thin stud buckles, they give none.
import { ROLE } from '../../core/roles.js';
import { stud } from '../../structure/timber.js';
import { result } from './bracing.js';
import { topAt, refOf } from './plan.js';
import { studCombos, studWind } from './studloads.js';
import { screw } from './planks.js';
import { inWall, solids } from './wallfix.js';

const r2 = (/** @type {number} */ x) => Math.round(x * 100) / 100, MAX_MORE = 3;
const at = (/** @type {any} */ h) => ((h.levels?.length ?? 1) > 1 ? (h.onFloor ? ', upper storey' : ', ground storey') : '');

/** The studs from plate to plate that stand tight beside each other at u, the end of a panel: { u0, u1, n }, or null. @param {any[]} ref members of the carrying layer @param {number} u @param {number} dir 1 where the panel begins, -1 where it ends */
export function packAt(ref, u, dir) {
  const studs = ref.filter((m) => /[sS]tud$|trimmer/.test(m.role) && m.role !== 'jackStud' && m.u1 - m.u0 < 100 && m.z0 < 60 && m.z1 - m.z0 > 600);
  const edge = (/** @type {any} */ m) => (dir > 0 ? m.u0 : m.u1), near = studs.map((m) => ({ m, x: Math.abs(edge(m) - u) })).sort((a, b) => Math.min(a.x, Math.abs((a.m.u0 + a.m.u1) / 2 - u)) - Math.min(b.x, Math.abs((b.m.u0 + b.m.u1) / 2 - u)))[0]?.m;
  if (!near || Math.abs((near.u0 + near.u1) / 2 - u) > 330) return null;
  let { u0, u1 } = near, n = 1;
  for (let go = true; go;) { const m = studs.find((x) => (Math.abs(x.u0 - u1) < 2 && x.u1 > u1) || (Math.abs(x.u1 - u0) < 2 && x.u0 < u0)); go = !!m; if (m) { u0 = Math.min(u0, m.u0); u1 = Math.max(u1, m.u1); n++; } }
  return { u0, u1, n };
}

/** Check both ends of every braced panel of a storey; what has to stand beside them goes in h.moreStuds. @param {any} h @param {Map<string, any>} members */
export function endStuds(h, members) {
  const { b, loads } = h, S = h.rules.structure, rows = [], all = solids(b);
  for (const x of h.pulls ?? []) {
    const w = h.walls.find((/** @type {any} */ y) => y.id === x.wall), ref = members.get(w.id).ref, l = refOf(w), [ts, depth] = l.stud.split('x').map(Number), cls = b.cat.calcClass(l.stud), line = h.lineLoads?.(w) ?? { G: 0, Q: 0 };
    for (const [u, dir] of [[x.a, 1], [x.a + x.p, -1]]) {
      const p = packAt(ref, u, dir); if (!p) continue;
      const king = h.moreStuds.find((/** @type {any} */ y) => y.wall === w.id && y.king && y.side === dir && Math.abs((dir > 0 ? y.u1 : y.u0) - (dir > 0 ? p.u1 : p.u0)) < 2);      // those of kingends.js
      if (king) { if (dir > 0) p.u1 += king.more * ts; else p.u0 -= king.more * ts; p.n += king.more; }
      const mid = (p.u0 + p.u1) / 2, o = (h.openings.get(w.id) ?? []).find((/** @type {any} */ y) => Math.abs((dir > 0 ? y.u1 + y.k : y.u0 - y.k) - u) < 2), half = l.spacing / 2000;
      const rest = w.landings ? w.rest : line, on = (w.landings ?? []).filter((/** @type {any} */ y) => y.u > p.u0 - 30 && y.u < p.u1 + 30), sum = (/** @type {'G' | 'Q'} */ q) => rest[q] * half + on.reduce((/** @type {number} */ t, /** @type {any} */ y) => t + y[q], 0);
      const qw = w.exterior ? studWind(S, loads.wind) * (half + (o ? o.width / 2000 : 0)) : 0, L = (w.top ? topAt(w, mid) : h.H) - 2 * ts;
      const jacks = o?.header?.jacks ?? 0, c = studCombos(h, sum('G'), sum('Q'), qw, line).find((/** @type {any} */ y) => /^wind/.test(y.name));
      // the jack studs beside a king stud bend with it under the wind, their share of it
      const of = (/** @type {number} */ n) => stud(S, { cls, b: n * ts, h: depth, L, serviceClass: loads.serviceClass, combos: [{ ...c, N: c.N + x.C, q: (c.q * n) / (n + jacks), name: 'wind on the panel' }], plate: { cls } });
      let more = 0; while (more < MAX_MORE && !of(p.n + more).ok) more++;
      let side = 0;
      if (more) {
        const free = (/** @type {number} */ d) => { const a = d > 0 ? p.u1 : p.u0 - more * ts, e = a + more * ts; return ref.some((m) => m.role === 'bottomPlate' && m.u0 <= a + 1 && m.u1 >= e - 1) && !ref.some((m) => !/Plate$/.test(m.role) && !(m.role === 'noggin' && !m.sloping && (d > 0 ? m.u0 > a - 2 : m.u1 < e + 2)) && m.u0 < e - 1 && m.u1 > a + 1) && !all.some((y) => { if (y.d.element?.startsWith(`wall/${w.id}/`) || y.kind === 'timber') return false; const q = inWall(w, h.z ?? 0, y); return q.u0 < e && q.u1 > a && q.v0 < l.q - 1 && q.v1 > l.p + 1 && q.z0 < L && q.z1 > ts + 1; }); };
        side = free(dir) ? dir : free(-dir) ? -dir : 0;
        if (side) h.moreStuds.push({ wall: w.id, u0: p.u0, u1: p.u1, side, more, N: c.N + x.C, n: p.n });
      }
      const n = p.n + (side ? more : 0), r = of(n), worst = r.checks.reduce((/** @type {any} */ q, /** @type {any} */ y) => (y.u > q.u ? y : q));
      const N = (c.N + x.C).toFixed(1);
      rows.push({ ...worst, check: /bearing/.test(worst.check) ? `bearing on the plate under the studs at the end of a panel of wall ${w.id} (${n} × ${ts} mm), ${N} kN` : `buckling of the studs at the end of a panel of wall ${w.id} (${n} × ${ts} mm), ${N} kN`, value: r2(worst.value), limit: r2(worst.limit) });
    }
  }
  if (rows.length) result(b, 'stud', `End studs of the braced panels${at(h)}`, 'the wind presses on one end of every panel (F · h / b) with the load from above', [rows.reduce((q, y) => (y.u > q.u ? y : q))], 'a wall with deeper studs, or more closed wall along that direction.', 'strength.stud');
}

/**
 * The noggins that end at the studs where more are set beside them, a … e along the wall: shorter by those studs, their screws at that
 * end through the last of them; away where less than 40 mm is left. @param {any} b @param {any} A @param {any} m members of the wall @param {any} l @param {number} a @param {number} e @param {number} side
 */
function makeRoom(b, A, m, l, a, e, side) {
  const D = A.d(1, 0, 0), O = A.p(0, 0, 0), uOf = (/** @type {number[]} */ p) => p.reduce((t, v, i) => t + (v - O[i]) * D[i], 0), zOf = (/** @type {number[]} */ p) => p[2] - O[2];
  for (const n of m.ref.filter((/** @type {any} */ x) => x.role === 'noggin' && !x.sloping && x.u0 < e - 1 && x.u1 > a + 1)) {
    const u0 = side > 0 ? e : n.u0, u1 = side > 0 ? n.u1 : a, V = A.p(0, (n.v0 + n.v1) / 2, 0), across = (/** @type {number[]} */ p) => Math.abs((p[0] - V[0]) * D[1] - (p[1] - V[1]) * D[0]);
    const old = b.parts.find((/** @type {any} */ d) => d.role === ROLE.noggin && Math.abs(uOf(d.mid) - (n.u0 + n.u1) / 2) < 1 && Math.abs(zOf(d.mid) - (n.z0 + n.z1) / 2) < 1 && across(d.mid) < 1);
    if (!old) continue;
    const near = (/** @type {any} */ f, /** @type {number} */ u) => Math.abs(uOf(f.pos) - u) < 50 && zOf(f.pos) > n.z0 - 1 && zOf(f.pos) < n.z1 + 1 && across(f.pos) < 100 && Math.abs(f.dir[2]) < 0.5, end = side > 0 ? n.u0 : n.u1;
    b.parts.splice(b.parts.indexOf(old), 1);
    if (u1 - u0 < 40) { b.fixings = b.fixings.filter((/** @type {any} */ f) => !near(f, n.u0) && !near(f, n.u1)); m.ref.splice(m.ref.indexOf(n), 1); continue; }
    A.box(old.name, old.section, [u0, n.v0, n.z0], [u1, n.v1, n.z1], { role: ROLE.noggin, groups: ['structural'], origin: old.origin, element: old.element, ...(old.note ? { note: old.note } : {}) });
    for (const f of b.fixings) if (near(f, end)) f.pos = f.pos.map((/** @type {number} */ v, /** @type {number} */ i) => v + D[i] * side * (e - a));
    Object.assign(n, { u0, u1 });
  }
}

/** The studs set beside them, with their screws. @param {any} h ground storey @param {Record<string, any>} axesOf @param {Map<string, any>} members */
export function placeEndStuds(h, axesOf, members) {
  const { b } = h, S = h.rules.structure, dur = S.wind.duration, done = [];
  for (const lv of h.levels ?? [h]) for (const x of [...(lv.moreStuds ?? [])].sort((p, q) => (q.king ? 1 : 0) - (p.king ? 1 : 0) || q.more - p.more)) {
    const w = lv.walls.find((/** @type {any} */ y) => y.id === x.wall), A = axesOf[w.id], m = members.get(w.id), l = m.refLayer, [ts] = l.stud.split('x').map(Number), vm = (l.p + l.q) / 2, cls = b.cat.calcClass(l.stud);
    // (those beside a king stud first: the others stand beside them)
    // the two ends of a short panel, or of two panels at a stud between them: once
    if (done.some((y) => y.wall === x.wall && y.side === x.side && Math.abs(y.u0 - x.u0) < 2 && y.more >= x.more)) continue;
    done.push(x);
    const by = m.ref.find((/** @type {any} */ q) => /[sS]tud$|trimmer/.test(q.role) && Math.abs((x.side > 0 ? q.u1 - x.u1 : q.u0 - x.u0)) < 2 && q.z0 < 60 && q.z1 - q.z0 > 600), [, , c1, c0] = by.poly ?? [0, 0, [by.u1, by.z1], [by.u0, by.z1]], slope = (c1[1] - c0[1]) / ts, top = (/** @type {number} */ u) => c0[1] + slope * (u - by.u0);
    // each stud passes on to the next what stands beyond it
    makeRoom(b, A, m, l, x.side > 0 ? x.u1 : x.u0 - x.more * ts, x.side > 0 ? x.u1 + x.more * ts : x.u0, x.side);
    for (let i = 0; i < x.more; i++) {
      const a = x.side > 0 ? x.u1 + i * ts : x.u0 - (i + 1) * ts, e = a + ts, z0 = ts, za = top(a), ze = top(e);
      A.part(x.king ? 'Stud beside a king stud' : 'Stud at the end of a braced panel', l.stud, [[a, l.p, z0], [e, l.p, z0], [e, l.p, ze], [a, l.p, za]], [0, 1, 0], [0, 0, 1], { role: ROLE.stud, groups: ['structural'], origin: 'rule:wall.stud', element: `wall/${w.id}/${l.role}/stud/end${Math.round(a)}`, across: true, length: Math.max(za, ze) - z0, note: x.king ? 'tight beside the king stud: it holds the wind on the opening with it' : 'tight beside the end stud: the wind presses on it' });
      m.ref.push({ role: 'stud', name: x.king ? 'Stud beside a king stud' : 'Stud at the end of a braced panel', u0: a, u1: e, z0, z1: Math.max(za, ze), v0: l.p, v1: l.q, ...(Math.abs(slope) > 1e-6 ? { poly: [[a, z0], [e, z0], [e, ze], [a, za]] } : {}) });
      const u = a + ts / 2, one = { through: ts, receive: Math.min(za, ze) - z0, penetration: 60, type: x.king ? 'structural_screw_6' : 'structural_screw_5', pair: true };
      A.screw([u, vm, 0], [0, 0, 1], { ...one, label: 'stud – bottom plate (from below)' });
      A.screw([u, vm, w.top ? topAt(w, u) : lv.H], [0, 0, -1], { ...one, label: 'top plate – stud' });
      const F = (x.N * (x.more - i)) / (x.n + x.more), tie = screw(S, 'structural_screw_5', cls, ts, 35, lv, dur), pairs = Math.max(4, Math.ceil(F / (2 * tie))), z1 = Math.min(za, ze) - 100;
      for (let j = 0; j < pairs; j++) A.screw([x.side > 0 ? e : a, vm, z0 + 100 + ((z1 - z0 - 100) * j) / (pairs - 1)], [-x.side, 0, 0], { through: ts, receive: ts, penetration: 35, type: 'structural_screw_5', label: x.king ? 'stud beside a king stud – king stud' : 'stud at the end of a braced panel – the stud beside it', pair: true });
    }
  }
  h.endStudWalls = [...new Set(done.filter((x) => !x.king).map((x) => x.wall))];
  if (h.endStudWalls.length) b.message('info', `Bracing walls: the wind presses on the ends of their panels; the end studs get more studs tight beside them in the walls ${h.endStudWalls.join(', ')} (EN 1995-1-1 6.3.2), drawn in the wall drawings and on the list.`, 'strength.stud');
}

/** The step for them: the walls that are only built after the airtightness test have it at their own place. @param {any} h @param {string[]} later their ids */
export function endStudStep(h, later) {
  const all = h.endStudWalls ?? [], step = (/** @type {'stud_ends' | 'interior_walls'} */ id, /** @type {string[]} */ on) => { if (on.length) h.b.step(id, `Ends of the braced panels, in the walls ${on.join(', ')}: the extra studs of the wall drawing tight beside the end studs, screwed to the noggins first and then to them, with pairs of screws ø5 from plate to plate; they take the pressure of the wind.`); };
  return { now: () => step('stud_ends', all.filter((/** @type {string} */ x) => !later.includes(x))), later: () => step('interior_walls', all.filter((/** @type {string} */ x) => later.includes(x))) };
}
