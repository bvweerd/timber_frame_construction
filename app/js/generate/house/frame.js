// The framed layers of a house wall (docs/plan.md §6, §7): a vertical layer with plates, studs at the spacing of the
// build-up counted from the start of the wall (so sheet joints fall on studs), joints in the plates over a stud,
// backing studs where another wall joins, and the openings – in the reference layer (load-bearing or partition) king
// and jack studs with the calculated header, in the other layers a trimmer and a flat head; a horizontal layer
// (service cavity, crossed insulation frame) as rows of battens with a lining around each opening. Every member is
// screwed: studs through the plates, battens and linings into the layer behind where they cross.
import { extent, refOf, topAt } from './plan.js';
import { plateCheck, tooMuch } from './landings.js';
import { ROLE } from '../../core/roles.js';
import { plyPositions } from '../../structure/members.js';
import { norm } from '../../core/geometry.js';
import { percentOf } from '../../core/rounding.js';
import { across, backSheets } from './sheetframe.js';

export { topAt };

/** Pieces of [a0, a1], joined over the centre of a stud from `centres` where a piece would exceed maxL. */
export function splitAt(a0, a1, maxL, centres) {
  const out = [];
  let s = a0;
  while (a1 - s > maxL) {
    const c = centres.filter((x) => x > s + 300 && x - s <= maxL && x < a1 - 300).pop();   // no stub at either end
    if (c == null) break;                      // no stud to join on: the caller reports the length
    out.push([s, c]); s = c;
  }
  out.push([s, a1]);
  return out;
}

/** Centres of a grid with spacing sp and offset from the start of the wall (u = 0), inside [u0, u1]. */
export function gridCentres(u0, u1, sp, offset = 0) {
  const out = [];
  for (let c = Math.ceil((u0 - offset) / sp) * sp + offset; c <= u1 + 1e-6; c += sp) out.push(c);
  return out;
}

/** The pieces of [u0, u1] where the top of a raked wall is at least z: [[a, c], …]. */
export function under(w, z, u0, u1) {
  const xs = [u0, ...w.top.map(([u]) => u).filter((u) => u > u0 && u < u1), u1], out = [];
  for (let i = 0; i + 1 < xs.length; i++) {
    const a = xs[i], c = xs[i + 1], za = topAt(w, a + 1e-3) - z, zc = topAt(w, c - 1e-3) - z;
    if (za < 0 && zc < 0) continue;
    const x = za < 0 ? a + ((c - a) * -za) / (zc - za) : a, y = zc < 0 ? a + ((c - a) * za) / (za - zc) : c;
    if (out.length && Math.abs(out.at(-1)[1] - x) < 1e-3) out.at(-1)[1] = y; else out.push([x, y]);
  }
  return out;
}

/** The lowest top of a raked wall over [a, c] (vertices included). */
export function topMin(w, a, c) {
  return Math.min(topAt(w, a), topAt(w, c), ...w.top.filter(([u]) => u > a && u < c).map(([u]) => topAt(w, u)));
}

/** The sloping pieces of the top over [u0, u1]: [a, za, c, zc] between the vertices (steps left out). */
export function topSegments(w, u0, u1) {
  const xs = [u0, ...w.top.map(([u]) => u).filter((u) => u > u0 + 1 && u < u1 - 1), u1];
  const out = [];
  for (let i = 0; i + 1 < xs.length; i++) {
    const a = xs[i], c = xs[i + 1];
    if (c - a < 1) continue;
    const m = (a + c) / 2, T = w.top, k = T.findIndex(([u], j) => j + 1 < T.length && u <= m && T[j + 1][0] >= m);
    const [ua, za] = T[k], [uc, zc] = T[k + 1], at = (u) => za + ((zc - za) * (u - ua)) / (uc - ua);
    out.push([a, at(a), c, at(c)]);
  }
  return out;
}

/** How far a screw into the rim joist stays from the end of it (10 d of a 6 mm screw, EN 1995-1-1 tabell 8.6). */
const RIM_END = 60;

/** The timber floor a wall stands on (crawl space or the floor of an upper storey): { board, rim } or null (a slab). */
export function timberFloor(h) {
  if (h.onFloor) return h.onFloor;
  return h.foundation?.kind === 'crawl' ? { board: h.rules.framing.house.crawl.floor_board, rim: 145 } : null;
}

/**
 * A vertical framed layer. ref: the layer that carries the openings' headers (load-bearing or partition);
 * plates: false for a service layer of loose studs; backing: studs for the walls that join here; posts: studs under a
 * post that stands on the wall (ridge beam).
 * @returns {any[]} members { role, name, u0, u1, z0, z1 }
 */
export function frameVertical(h, w, A, l, opens, { ref, plates = true, backing = [], posts = [], behind = [] }) {
  const { b, H } = h, [ts, depth] = l.stud.split('x').map(Number), p = l.p, q = l.q, vm = (p + q) / 2, sec = l.stud;
  const [u0, u1] = extent(w, l), members = [], groups = ['structural'];
  const box = (name, role, s, a, c, z0, z1, section = sec, extra = {}) => {
    const { pinned, ...rest } = extra;
    A.box(name, section, [a, s[0], z0], [c, s[1], z1], { groups, role, origin: `rule:wall.${role}`, element: `wall/${w.id}/${l.role}/${role}/${Math.round(a)}/${Math.round(z0)}`, ...rest });
    members.push({ role, name, u0: a, u1: c, z0, z1, v0: s[0], v1: s[1], ...(pinned ? { pinned } : {}) });
  };
  // a raked wall (under a sloping ceiling): the top plates follow its top, the studs end under them (zs1 = Infinity
  // stands for "up to the top plate"); the loose studs of a service layer run up to the ceiling itself
  const raked = !!w.top;
  const V = [p, q], zs0 = plates ? ts : 0, zs1 = raked ? Infinity : plates ? H - ts : H;
  const grid = gridCentres(u0, u1, l.spacing, l.stagger ?? 0);
  // the user's pins on this layer (docs/plan.md §7, phase 5): studs removed, moved or added, noggins
  const pins = (h.pins ?? []).filter((x) => x.wall === w.id && x.layer === l.role);
  const pinAt = (kind, su) => pins.find((x) => x.kind === kind && Math.abs(x.u - su) < 1);
  // plates join over a stud that stays where the grid put it
  const centres = grid.filter((c) => !pinAt('stud.remove', c - ts / 2) && !pinAt('stud.move', c - ts / 2));
  const maxL = b.cat.maxLengthOf('structural', sec) - 20;
  const jacks = (o) => (ref ? o.header.jacks : 0), kk = (o) => (1 + jacks(o)) * ts;
  // plates: the bottom plate stops at the king studs of a door; both join over a stud
  const joints = { bottom: [], top: [] };
  if (plates) {
    let pieces = [[u0, u1]];
    for (const d of opens.filter((o) => o.kind === 'door')) pieces = pieces.flatMap(([s0, s1]) => (s0 < d.u0 && s1 > d.u1 ? [[s0, d.u0 - kk(d)], [d.u1 + kk(d), s1]] : [[s0, s1]]));
    for (const [s0, s1] of pieces) for (const [a, c] of splitAt(s0, s1, maxL, centres)) {
      box('Bottom plate', 'bottomPlate', V, a, c, 0, ts);
      joints.bottom.push(a, c);
      // on a timber floor: the bottom plate screwed through the floor board into the rim joist under the wall line
      const floor = timberFloor(h);
      // (the front wall of a set-back dormer stands on the floor between the joist ends: screwed into each joist under it, dormer.js)
      // the rim joist lies under the wall line, up to its corners: at an inner corner the plate runs on past the end of the rim,
      // over the floor behind the other wall – a screw that would come there goes in just before the corner
      const overRim = (u) => Math.max(RIM_END, Math.min(w.len - RIM_END, u));
      if (Math.abs(p) < 1 && w.exterior && floor && !w.setback && !w.noRim) for (let u = a + 150; u < c - 100; u += floor.spacing ?? 600) A.screw([overRim(u), p + 22.5, ts], [0, 0, -1], { through: ts + floor.board, receive: floor.rim, penetration: 60, type: 'structural_screw_6', label: 'bottom plate – rim joist (through the floor)' });
      if (ref && !floor) b.quantity('sill_seal', (c - a) / 1000, `under the bottom plates of the ${w.exterior ? 'exterior' : 'interior'} walls${w.exterior ? '' : ' on the slab'}`);   // its anchor bolts: wallfeet.js
    }
    if (raked) rakedPlates(h, w, A, l, { u0, u1, ts, sec, groups, members, maxL, centres, joints });
    else for (const [a, c] of splitAt(u0, u1, maxL, centres)) { box('Top plate', 'topPlate', V, a, c, H - ts, H); joints.top.push(a, c); }
  }
  // a stud over a plate joint is screwed into both plate ends
  const at = (list, su) => (list.some((x) => Math.abs(x - (su + ts / 2)) < 1) ? [su + ts / 4, su + (3 * ts) / 4] : [su + ts / 2]);
  const screwPlates = (su, za, zc, name, below = true, above = true) => {
    if (plates && below && za === zs0) for (const x of at(joints.bottom, su)) A.screw([x, vm, 0], [0, 0, 1], { through: ts, receive: zc - za, penetration: 60, type: 'structural_screw_5', label: `${name.toLowerCase()} – bottom plate (from below)`, pair: true });
    if (plates && above && zc === zs1) for (const x of at(joints.top, su)) A.screw([x, vm, H], [0, 0, -1], { through: ts, receive: zc - za, penetration: 60, type: 'structural_screw_5', label: `top plate – ${name.toLowerCase()}`, pair: true });
  };
  const stud = (name, role, su, za, zc, o = {}) => {
    if (zc !== Infinity) { box(name, role, V, su, su + ts, za, zc, sec, { ...(o.pinned ? { pinned: true } : {}), ...(o.id ? { element: `wall/${w.id}/${l.role}/${role}/${o.id}/${Math.round(za)}` } : {}) }); screwPlates(su, za, zc, name, o.below, o.above); return; }
    // up to the sloping top plate: the top cut follows the slope (a flat cut where the stud stands under a vertex)
    // a vertical step of the top right at the side of the stud (beside a post under a beam): the side over the stud
    const step = (u) => w.top.some(([x], i) => i > 0 && Math.abs(x - u) < 0.01 && Math.abs(w.top[i - 1][0] - x) < 0.01);
    const under = (u) => topAt(w, u) - (plates ? plateDepth(w, u, ts) : 0), z0 = under(step(su) ? su + 0.5 : su), z1 = under(step(su + ts) ? su + ts - 0.5 : su + ts);
    const flat = w.top.some(([u]) => u > su && u < su + ts), za0 = flat ? Math.min(z0, z1) : z0, zc0 = flat ? Math.min(z0, z1) : z1;
    if (Math.min(za0, zc0) - za < 60) return false;
    A.part(name, sec, [[su, p, za], [su + ts, p, za], [su + ts, p, zc0], [su, p, za0]], [0, 1, 0], [0, 0, 1], { groups, role, origin: `rule:wall.${role}`, element: `wall/${w.id}/${l.role}/${role}/${o.id ?? Math.round(su)}/${Math.round(za)}`, across: true, length: Math.max(za0, zc0) - za, note: flat ? undefined : `top cut sloping under the ${plates ? 'top plate' : 'ceiling'}` });
    members.push({ role, name, u0: su, u1: su + ts, z0: za, z1: Math.max(za0, zc0), v0: p, v1: q, poly: [[su, za], [su + ts, za], [su + ts, zc0], [su, za0]], ...(o.pinned ? { pinned: true } : {}) });
    screwPlates(su, za, Math.min(za0, zc0), name, o.below, false);
    if (!plates) return;
    // from the top plate where it lies lowest over the stud (a stud under a step of the top: on the low side)
    const xs = [su + ts / 2, su + 8, su + ts - 8].sort((x, y) => topAt(w, x) - topAt(w, y) || Math.abs(x - su - ts / 2) - Math.abs(y - su - ts / 2)), x = xs[0];
    // two screws: one in each piece over a joint, else beside each other across the plate
    const over = at(joints.top, su);
    if (o.above !== false) for (const [y, v] of over.length > 1 ? over.map((u) => [u, vm]) : [[x, vm - 15], [x, vm + 15]]) A.screw([y, v, topAt(w, y)], [0, 0, -1], { through: topAt(w, x) - Math.min(za0, zc0), receive: Math.min(za0, zc0) - za, penetration: 60, type: 'structural_screw_5', label: `top plate – ${name.toLowerCase()}` });
  };
  // what is taken: openings with their studs, backing studs
  // a post on a header (openings.js postOverOpening) stands over its opening, its load beside it on the jack studs
  const onHeader = posts.filter((j) => j.header && !j.gable);
  posts = posts.filter((j) => !j.header && !j.jack);
  // the part of it past the king stud stands on studs of its own: flush with the outside of the post (the top of a raked wall steps there), at
  // least one, against the king stud
  const past = ref ? onHeader.flatMap((j) => { const o = opens.find((x) => x.id === j.header); if (!o) return []; return [[o.u0 - kk(o), j.u - j.half, -1], [o.u1 + kk(o), j.u + j.half, 1]].filter(([king, post, d]) => (post - king) * d > 10).map(([king, post, d]) => { const n = Math.floor((Math.abs(post - king) + 0.5) / ts), from = n ? post - d * n * ts : king, m = Math.max(1, n); return { from, d, n: m, tight: Math.abs(from - king) < 1, u0: d > 0 ? from : from - m * ts }; }); }) : [];
  const taken = [...opens.map((o) => [o.u0 - kk(o), o.u1 + kk(o)]), ...past.map((x) => [x.u0, x.u0 + x.n * ts]), ...[...backing, ...posts].map((j) => [j.u - j.half, j.u + j.half])];
  const free = (a) => a >= u0 + ts + 40 && a + ts <= u1 - ts - 40 && taken.every(([s, e]) => a + ts <= s - 5 || a >= e + 5);
  stud('End stud', 'endStud', u0, zs0, zs1);
  stud('End stud', 'endStud', u1 - ts, zs0, zs1);
  pinnedStuds(h, w, l, { grid, pins, pinAt, free, ts, stud, zs0, zs1 });
  // a loose stud half past the end of the crossed layer it is screwed to (at an inner corner): too little of it left for
  // a screw – a second stud beside it, all on that layer, and the two screwed together
  if (behind.length) {
    const lo = Math.min(...behind.map((m) => m.u0)), hi = Math.max(...behind.map((m) => m.u1));
    for (const m of members.filter((x) => x.name === 'Stud')) for (const [on, a, d] of [[hi - m.u0, m.u0 - ts, 1], [m.u1 - lo, m.u1, -1]]) {
      if (on >= 20 || on <= 0 || !free(a) || members.some((x) => x.u1 > a + 1 && x.u0 < a + ts - 1)) continue;
      if (stud('Stud', 'stud', a, m.z0, zs1) === false) continue;
      for (let z = m.z0 + 150, zt = Math.min(m.z1, members.at(-1).z1) - 100; z <= zt; z += 600) A.screw([d > 0 ? a : a + ts, vm, z], [d, 0, 0], { through: ts, receive: ts, penetration: 35, type: 'structural_screw_5', label: 'stud – stud beside it (service layer, inner corner)' });
    }
  }
  // backing studs where a post stands at the junction: the post studs back the joining wall
  const underPost = (a) => posts.some((j) => a + ts > j.u - j.half + 1 && a < j.u + j.half - 1);
  // two walls that join from both sides at the same place share their backing studs
  const backed = [];
  // (a post that covers less than half of a backing stud: the stud moves to beside the post, its screws need the timber)
  const beside = (a) => {
    const j = posts.find((x) => a + ts > x.u - x.half + 1 && a < x.u + x.half - 1); if (!j) return a;
    const to = j.u - j.half - a > ts / 2 ? j.u - j.half - ts : a + ts - j.u - j.half > ts / 2 ? j.u + j.half : a;
    return to < u0 + ts || to + ts > u1 - ts || taken.some(([s, e]) => to + ts > s + 1 && to < e - 1 && !backing.some((x) => Math.abs(x.u - x.half - s) < 1)) ? a : to;
  };
  for (const j of backing) for (const a of [j.u - j.half, j.u + j.half - ts].map(beside)) {
    // (at the very end of the wall, past or in its end stud: that stud and the wall round the corner back it)
    if (a + ts <= u0 + ts - 1 || a >= u1 - ts + 1 || underPost(a) || backed.some((x) => a + ts > x + 1 && a < x + ts - 1)) continue;
    backed.push(a); stud('Backing stud', 'backingStud', a, zs0, zs1);
  }
  // studs side by side under a post (ridge beam): as many as cover the post
  // screwed to each other, as the king and jack studs: the pack is one post (stability.js counts it as one)
  for (const j of posts) for (let a = j.u - j.half, last = false; a < j.u + j.half - 1; a += ts) {
    const on = stud('Post stud', 'postStud', a, zs0, zs1) !== false, top = members.at(-1)?.z1 ?? zs1;
    if (on && last) for (let z = zs0 + 150; z < top - 100; z += 600) A.screw([a + ts, vm, z], [-1, 0, 0], { through: ts, receive: ts, penetration: 35, type: 'structural_screw_5', label: 'post stud – post stud', pair: true });
    last = on;
  }
  for (const x of past) for (let i = 0; i < x.n; i++) {
    const a = x.d > 0 ? x.from + i * ts : x.from - (i + 1) * ts;
    if (a < u0 + ts || a + ts > u1 - ts || members.some((m) => /[sS]tud$|trimmer/.test(m.role) && m.u1 > a + 1 && m.u0 < a + ts - 1) || stud('Post stud', 'postStud', a, zs0, zs1) === false) break;
    if (i || x.tight) for (let z = zs0 + 150; z < (members.at(-1)?.z1 ?? zs1) - 100; z += 600) A.screw([x.d > 0 ? a + ts : a, vm, z], [-x.d, 0, 0], { through: ts, receive: ts, penetration: 35, type: 'structural_screw_5', label: i ? 'post stud – post stud' : 'post stud – king stud', pair: true });
  }
  for (const o of opens) openingInLayer(h, A, o, { ref, ts, depth, p, q, vm, V, zs0, zs1, centres, box, stud, members, exterior: w.exterior, wall: w.id, layer: l.role, jacks: jacks(o), k: kk(o), sec, posts: onHeader.filter((j) => j.header === o.id) });
  if (ref && plates && !raked && w.landings) underLandings(h, w, { members, opens, pins, ts, zs0, zs1, stud, jacks, beside: (a, d) => { for (let z = zs0 + 150; z < zs1 - 100; z += 600) A.screw([d < 0 ? a + ts : a, vm, z], [d, 0, 0], { through: ts, receive: ts, penetration: 35, type: 'structural_screw_5', label: 'stud – stud beside it (under a heavy load)', pair: true }); } });
  for (const x of pins.filter((y) => y.kind === 'noggin')) noggin(h, w, A, l, x, { members, taken, ts, vm, V, zs0, zs1, box });
  removalWarnings(h, w, l, { pins, members, ts, u0, u1, zs0 });
  sheetBacking(h, w, A, l, { members, opens, pins, ts, vm, V, zs0, zs1, box, stud, plates });
  // a short bottom plate between two doors has no stud on it: the king studs beside it are screwed into its ends
  for (const m of plates ? members.filter((x) => x.role === 'bottomPlate') : []) {
    if (members.some((x) => x.z1 - x.z0 > 100 && Math.abs(x.z0 - zs0) < 1 && Math.min(x.u1, m.u1) - Math.max(x.u0, m.u0) > ts / 2)) continue;
    for (const d of [1, -1]) if (members.some((x) => x.role === 'kingStud' && Math.abs(d > 0 ? x.u1 - m.u0 : x.u0 - m.u1) < 1)) A.screw([d > 0 ? m.u0 - ts : m.u1 + ts, vm, ts / 2], [d, 0, 0], { through: ts, receive: m.u1 - m.u0, penetration: 60, type: 'structural_screw_6', label: 'king stud – bottom plate between two doors (through the stud)' });
  }
  return members;
}

/**
 * Trusses, rafters and joists that land between two studs bend the top plate, a single 45 on the flat. Where the plate
 * does not carry them (landings.js plateCheck) a stud goes under the member (practice: *takstolen ska stå över en regel*).
 * Over an opening the header stands tight under the plate and takes them itself. A stud the user removed there is not put
 * back: the plate that does not carry it is an error.
 */
function underLandings(h, w, { members, opens, pins, ts, zs0, zs1, stud, jacks, beside }) {
  const l0 = refOf(w).stud.replace('x', ' × '), blocked = new Set(), uprights = () => members.filter((m) => m.u1 - m.u0 < ts + 1 && m.z1 >= zs1 - 1 && m.z1 - m.z0 > 5).sort((p, q) => p.u0 - q.u0);
  const overHeader = (a, c) => opens.find((o) => { const e = jacks(o) * ts; return a >= o.u0 - e - 1 && c <= o.u1 + e + 1; });
  for (let again = true; again;) {
    again = false;
    const V = uprights();
    for (let i = 0; i + 1 < V.length && !again; i++) {
      const [p, q] = [V[i], V[i + 1]], a = (p.u0 + p.u1) / 2, c = (q.u0 + q.u1) / 2, o = overHeader(p.u1, q.u0);
      const pts = w.landings.filter((x) => x.u > a && x.u < c);
      if (!pts.length || (o && o.header.kind !== 'flat')) continue;   // on the header itself
      const r = plateCheck(h, w, a, c, pts);
      if (r.ok) continue;
      const x = pts.filter((y) => !blocked.has(y)).sort((y, z) => z.G + z.Q - y.G - y.Q || Math.abs(y.u - (a + c) / 2) - Math.abs(z.u - (a + c) / 2))[0];
      if (!x) continue;
      const su = Math.min(q.u0 - ts, Math.max(p.u1, x.u - ts / 2)), rm = pins.find((y) => y.kind === 'stud.remove' && Math.abs(y.u - su) < ts);
      if (q.u0 - p.u1 < ts || rm) {
        blocked.add(x);
        if (rm) { h.pinReport.set(rm.id, 'applied'); const { utilisation, governs, checks } = r.result; h.b.strength.push({ kind: 'beam', member: `Top plate, wall ${w.id}, without a stud at ${Math.round(x.u)}`, section: l0, span: r.L, load: r.load, ok: false, utilisation, governs, checks }); h.b.message('error', `Wall ${w.id}: a ${x.what} stands on the top plate at ${Math.round(x.u)} without a stud under it; between its studs the plate reaches ${percentOf(r.result.utilisation)} % in ${r.result.governs} (EN 1995-1-1). The stud was removed by pin ${rm.id}.`, 'pin.landing'); }
      } else stud(`Stud under a ${x.what}`, 'stud', su, zs0, zs1);
      again = true;
    }
  }
  // a load that would crush the plate over one stud (landings.js tooMuch): a second one tight beside it, screwed to it
  const place = w.landings.filter((x) => tooMuch(h, w, x)).sort((x, y) => x.u - y.u);
  for (const x of place) {
    const V = uprights(), m = V.find((y) => x.u > y.u0 - 1 && x.u < y.u1 + 1); if (!m || overHeader(m.u0, m.u1)) continue;
    const touch = V.some((y) => y !== m && (Math.abs(y.u0 - m.u1) < 1 || Math.abs(y.u1 - m.u0) < 1)), free = (a) => V.every((y) => y.u1 <= a + 1 || y.u0 >= a + ts - 1);
    const a = touch ? null : [m.u1, m.u0 - ts].filter((y) => free(y) && !pins.some((q) => q.kind === 'stud.remove' && Math.abs(q.u - y) < ts))[0];
    if (a != null && stud(`Stud under a ${x.what}`, 'stud', a, zs0, zs1) !== false) beside(a, a > m.u0 ? -1 : 1);
    if (touch || a != null) x.studs = 2;
  }
}

/** Vertical depth of a sloping top plate of thickness ts at u. */
function plateDepth(w, u, ts) {
  const seg = w.top.findIndex(([a], i) => i + 1 < w.top.length && a <= u && w.top[i + 1][0] >= u && w.top[i + 1][0] - a > 1);
  if (seg < 0) return ts;
  const [a, za] = w.top[seg], [c, zc] = w.top[seg + 1];
  return ts * Math.hypot(1, (zc - za) / (c - a));
}

/** The top plates of a raked wall: a sloping piece per stretch of its top, cut plumb where they meet. */
function rakedPlates(h, w, A, l, { u0, u1, ts, sec, groups, members, maxL, centres, joints }) {
  // a stretch longer than the stock joins over a stud, a sloping one with a plumb cut
  const pieces = topSegments(w, u0, u1).flatMap(([a, za, c, zc]) => {
    const f = Math.hypot(c - a, zc - za) / (c - a), z = (u) => za + ((zc - za) * (u - a)) / (c - a);
    if ((c - a) * f <= maxL) return [[a, za, c, zc]];
    const parts = splitAt(a, c, maxL / f, centres); joints.top.push(...parts.flat().filter((u) => u > a && u < c));
    return parts.map(([p, q]) => [p, z(p), q, z(q)]);
  });
  for (const [i, [a, za, c, zc]] of pieces.entries()) {
    const tv = ts * Math.hypot(1, (zc - za) / (c - a)), L = Math.hypot(c - a, zc - za);
    if (L > maxL) h.b.message('error', `Wall ${w.id}: a sloping top plate of ${Math.round(L)} mm is longer than a stock length.`, 'material.length');
    A.part('Top plate', sec, [[a, l.p, za - tv], [c, l.p, zc - tv], [c, l.p, zc], [a, l.p, za]], [0, 1, 0], [c - a, 0, zc - za], { groups, role: ROLE.topPlate, origin: 'rule:wall.topPlate', element: `wall/${w.id}/${l.role}/topPlate/${i}`, across: true, length: L, note: 'sloping under the ceiling; plumb cuts; screwed to noggins between the rafters' });
    members.push({ role: 'topPlate', name: 'Top plate', u0: a, u1: c, z0: Math.min(za, zc) - tv, z1: Math.max(za, zc), v0: l.p, v1: l.q, poly: [[a, za - tv], [c, zc - tv], [c, zc], [a, za]] });
  }
}

/** Record what became of a pin: applied, or rejected with the rule (the pin stays in the project either way). */
export function pinResult(h, pin, ok, text) {
  h.pinReport.set(pin.id, ok ? 'applied' : 'rejected');
  if (!ok) h.b.message('error', `Pin ${pin.id} (wall ${pin.wall}): ${text} The pin is kept; change or remove it.`, 'pin.rejected');
}

/**
 * The studs of the grid with the pins applied: a removed stud is left out (a warning when the gap breaks the spacing
 * or a sheet joint has nothing behind it), a moved one goes where the user put it if the place is free, an added one
 * likewise. Never moved back silently: a pin that cannot be applied is an error and the stud stays on the grid.
 */
function pinnedStuds(h, w, l, c) {
  const { grid, pins, pinAt, free, ts, stud, zs0, zs1 } = c;
  const placed = [];
  const clear = (a) => free(a) && placed.every((x) => a + ts <= x - 5 || a >= x + ts + 5);
  for (const g of grid) {
    const su = g - ts / 2;
    if (!free(su)) continue;
    const rm = pinAt('stud.remove', su), mv = pinAt('stud.move', su);
    if (rm) { h.pinReport.set(rm.id, 'applied'); continue; }
    if (mv) {
      const others = grid.map((x) => x - ts / 2).filter((x) => x !== su && free(x) && !pinAt('stud.remove', x) && !pinAt('stud.move', x));
      if (clear(mv.to) && others.every((x) => mv.to + ts <= x - 5 || mv.to >= x + ts + 5)) { placed.push(mv.to); h.pinReport.set(mv.id, 'applied'); continue; }
      pinResult(h, mv, false, `the stud at ${Math.round(su)} cannot move to ${Math.round(mv.to)}: that place is taken (opening, end, other stud) or outside the wall.`);
    }
    placed.push(su);
  }
  for (const x of pins.filter((y) => y.kind === 'stud.add')) {
    if (clear(x.u)) { placed.push(x.u); h.pinReport.set(x.id, 'applied'); } else pinResult(h, x, false, `no room for a stud at ${Math.round(x.u)} (opening, end or another stud there).`);
  }
  for (const su of placed) {
    const pinned = pins.some((x) => (x.kind === 'stud.add' && x.u === su) || (x.kind === 'stud.move' && x.to === su));
    stud(pinned ? 'Stud (pinned)' : 'Stud', 'stud', su, zs0, zs1, pinned ? { pinned } : {});
  }
}

/** The rule a removed stud can break: the spacing of the build-up (after all members; its sheet joints: sheetframe.js). */
function removalWarnings(h, w, l, { pins, members, ts, u0, u1, zs0 }) {
  const verticals = members.filter((m) => m.z1 - m.z0 > m.u1 - m.u0 && m.z0 <= zs0 + 1).map((m) => [m.u0, m.u1]);
  for (const x of pins.filter((y) => y.kind === 'stud.remove' && h.pinReport.get(y.id) === 'applied')) {
    const left = Math.max(u0, ...verticals.filter(([, b]) => b <= x.u + 1).map(([, b]) => b)), right = Math.min(u1, ...verticals.filter(([a]) => a >= x.u + ts - 1).map(([a]) => a));
    if (right - left + ts > l.spacing + 50) h.b.message('warning', `Wall ${w.id}: without the stud at ${Math.round(x.u)} the studs are ${Math.round(right - left + ts)} mm apart (rule: c/c ≤ ${l.spacing} for the build-up, rules/buildups.yaml).`, 'pin.spacing');
  }
}

/** A pin on the stud of a sheet joint: taken away, or put where the user wants it; false when that place is taken (the stud stays). */
function applyPin(h, pin, { members, opens, ts, zs0, zs1, stud }) {
  if (pin.kind === 'stud.remove' || h.pinReport.get(pin.id) === 'applied') { h.pinReport.set(pin.id, 'applied'); return true; }
  if (h.pinReport.has(pin.id)) return false;
  const a = pin.to - 5, b = pin.to + ts + 5, free = pin.to >= Math.min(...members.map((m) => m.u0)) && pin.to + ts <= Math.max(...members.map((m) => m.u1)) && members.every((m) => m.u1 <= a || m.u0 >= b || m.z1 <= zs0 + 1 || m.z0 >= zs1 - 1) && opens.every((o) => o.u1 <= a || o.u0 >= b);
  if (!free || stud('Stud (pinned)', 'stud', pin.to, zs0, zs1, { pinned: true }) === false) {
    pinResult(h, pin, false, `the stud at ${Math.round(pin.u)} cannot move to ${Math.round(pin.to)}: that place is taken (opening, end, other stud) or outside the wall.`);
    return false;
  }
  h.pinReport.set(pin.id, 'applied');
  return true;
}

/** The timber behind the edges of the sheets on a vertical layer (sheetframe.js): studs between the plates, short studs at an opening, rows of noggins. */
function sheetBacking(h, w, A, l, { members, opens, pins, ts, vm, V, zs0, zs1, box, stud, plates }) {
  const screw = (u, m, dir) => { const t = m.z1 - m.z0; A.screw([u, ((m.v0 ?? V[0]) + (m.v1 ?? V[1])) / 2, dir > 0 ? m.z0 : m.z1], [0, 0, dir], { through: t, receive: 100, penetration: 60, type: t > 100 ? 'structural_screw_8' : ['structural_screw_5', 'structural_screw_6'], label: 'short stud behind a sheet joint', pair: t <= 100 }); };
  backSheets(h, w, l, {
    members, opens, pins, ts, topAt, plateDepth, applied: (pin) => applyPin(h, pin, { members, opens, ts, zs0, zs1, stud }),
    add: ({ u, su, below, above, full, under }) => {
      const za = !below || below.role === 'bottomPlate' ? zs0 : below.z1, zc = !above || above.role === 'topPlate' ? zs1 : above.z0;
      const [name, role] = full ? ['Stud at a sheet joint', 'stud'] : under ? ['Sill cripple', 'sillCripple'] : ['Cripple stud', 'crippleStud'];
      if (stud(name, role, su, za, zc, { below: za === zs0, above: zc === zs1, id: `joint${Math.round(u)}` }) === false) return;
      // on a head or under a sill: through the thinnest of the two
      const ends = [[za === zs0 ? null : below, 1], [zc === zs1 ? null : above, -1]].filter(([m]) => m).sort(([p], [q]) => p.z1 - p.z0 - q.z1 + q.z0);
      if (!ends.length) return;
      const [m, dir] = ends[0];
      // on the end of a stud under a step of the top plate there is nothing to screw through: a toe screw from its free side into that stud
      if (m.z1 - m.z0 > 300) { const s = (m.u0 + m.u1) / 2 >= su + ts / 2 ? 1 : -1; A.screw([s > 0 ? su : su + ts, vm, (dir > 0 ? za : zc) + dir * 40], norm([s * 0.5, 0, -dir * 0.87]), { through: 46, receive: 200, penetration: 44, type: 'structural_screw_5', label: 'short stud behind a sheet joint – stud under it (toe screw)' }); return; }
      screw(su + ts / 2, m, dir);
    },
    noggin: (a, c, z) => {
      box('Noggin behind a sheet edge', 'noggin', V, a.u1, c.u0, z - ts / 2, z + ts / 2);
      for (const [m, u, d] of [[a, a.u0, 1], [c, c.u1, -1]]) if (m.slope && !plates) continue; else if (m.slope) { const x = u + d * 20, zt = topAt(w, x); const { tilt, cos, ...fit } = A.b.cat.tiltScrew(zt - z - ts / 2, ts, ['structural_screw_5', 'structural_screw_6'], 40) ?? { tilt: 0, cos: 1, through: zt - z - ts / 2, receive: ts, penetration: 40, type: 'structural_screw_5' }; A.screw([x, vm, zt], [d * tilt, 0, -cos], { ...fit, label: 'top plate – noggin behind a sheet edge' }); } else A.screw([u, vm, z], [d, 0, 0], { through: ts, receive: c.u0 - a.u1, penetration: 50, type: 'structural_screw_5', label: 'stud – noggin (through the stud)', pair: true });
    },
    // loose studs under a sloping ceiling: noggins along it, screwed to the batten along the ceiling behind them
    rake: (a, c) => {
      for (const [p, zp, q, zq] of topSegments(w, a.u1, c.u0)) {
        const d = ts * Math.hypot(1, (zq - zp) / (q - p)), poly = [[p, zp - d], [q, zq - d], [q, zq], [p, zp]];
        if (q - p < 60) continue;
        A.part('Noggin behind a sheet edge', l.stud, poly.map(([u, z]) => [u, V[0], z]), [0, 1, 0], [q - p, 0, zq - zp], { groups: ['structural'], role: ROLE.noggin, origin: 'rule:wall.noggin', element: `wall/${w.id}/${l.role}/rake/${Math.round(p)}`, across: true, length: Math.hypot(q - p, zq - zp), note: 'along the sloping ceiling; plumb cuts' });
        members.push({ role: 'noggin', sloping: true, name: 'Noggin behind a sheet edge', u0: p, u1: q, z0: Math.min(zp, zq) - d, z1: Math.max(zp, zq), v0: V[0], v1: V[1], poly });
      }
    },
  });
}

/** A noggin (*kortling*) between the vertical members either side of a point, flat at height z. */
function noggin(h, w, A, l, x, c) {
  const { members, taken, ts, vm, V, zs0, zs1, box } = c;
  const z = x.z;
  if (!(z > zs0 + 100 && z + ts < zs1 - 100)) { pinResult(h, x, false, `a noggin at ${Math.round(z)} mm is not between the plates.`); return; }
  const vert = members.filter((m) => m.z1 - m.z0 > m.u1 - m.u0 && m.z0 <= z && m.z1 >= z + ts);
  const left = vert.filter((m) => m.u1 <= x.u + 1).sort((p, q) => q.u1 - p.u1)[0], right = vert.filter((m) => m.u0 >= x.u - 1).sort((p, q) => p.u0 - q.u0)[0];
  if (!left || !right || right.u0 - left.u1 < 100) { pinResult(h, x, false, `no two studs with room between them at ${Math.round(x.u)}.`); return; }
  const a = left.u1, b = right.u0;
  if (vert.some((m) => m.u0 < b - 1 && m.u1 > a + 1)) { pinResult(h, x, false, `a stud stands at ${Math.round(x.u)}; put the noggin between two studs.`); return; }
  if (taken.some(([s, e]) => a < e && b > s)) { pinResult(h, x, false, `a noggin at ${Math.round(x.u)} would cross an opening or a junction.`); return; }
  if (members.some((m) => m.z1 - m.z0 <= m.u1 - m.u0 && m.u0 < b && m.u1 > a && m.z0 < z + ts && m.z1 > z)) { pinResult(h, x, false, `a noggin at ${Math.round(z)} mm would hit another member.`); return; }
  box('Noggin (pinned)', 'noggin', V, a, b, z, z + ts, undefined, { pinned: true });
  for (const [u, d] of [[left.u0, 1], [right.u1, -1]]) A.screw([u, vm, z + ts / 2], [d, 0, 0], { through: ts, receive: b - a, penetration: 50, type: 'structural_screw_5', label: 'stud – noggin (through the stud)', pair: true });
  h.pinReport.set(x.id, 'applied');
}

/**
 * King and jack studs, header, head, cripples and sill of one opening in a vertical layer. In a flat wall the header
 * stands tight under the top plate, on jack studs that run up to it (in an insulated outer wall as a sandwich: a plank
 * outside, wool, one or two planks inside): the floor or roof presses on the plate and the
 * plate on the header over its whole length, with no short studs or loose wool in between; a flat head closes the
 * opening itself (Svenskt Trä, Träguiden: avväxling). Under a sloping top plate the header lies on the opening, with
 * cripple studs up to the plate.
 */
function openingInLayer(h, A, o, c) {
  const { ts, depth, p, q, vm, V, zs0, zs1, centres, box, stud, jacks: j, k, sec } = c;
  const door = o.kind === 'door', za = door ? 0 : zs0;
  const Hd = c.ref ? o.header : { kind: 'flat', depth: ts, section: sec };
  const tight = Hd.kind !== 'flat' && zs1 !== Infinity, zo0 = o.z0, zo1 = o.z1, zh0 = tight ? zs1 - Hd.depth : zo1, zh1 = zh0 + Hd.depth, gap = zh0 - zo1, e0 = o.u0 - j * ts, e1 = o.u1 + j * ts;
  for (const [side, ko] of [[-1, o.u0 - k], [1, o.u1 + j * ts]]) {
    stud(j ? 'King stud' : 'Trimmer', j ? 'kingStud' : 'trimmer', ko, za, zs1, { below: !door });
    for (let i = 0; i < j; i++) {
      const sk = side < 0 ? o.u0 - (i + 1) * ts : o.u1 + i * ts;
      stud('Jack stud', 'jackStud', sk, za, zh0, { above: false, below: !door });
      const outer = side < 0 ? sk - ts : sk + ts;
      // (three screws within the length of the jack stud, also beside a very low opening)
      const reach = Math.min(400, (zh0 - za) / 2 - 60), mid = Math.max(za + 60 + reach, Math.min(zh0 - 60 - reach, (za + zo1) / 2));
      for (const dz of [-reach, 0, reach]) A.screw([side < 0 ? outer : outer + ts, vm, mid + dz], [-side, 0, 0], { through: ts, receive: ts, penetration: 35, type: 'structural_screw_5', label: i === j - 1 ? 'king stud – jack stud' : 'jack stud – jack stud', pair: true });
    }
  }
  if (Hd.kind === 'glulam') {
    // flush with the inner face, like the solid header: the linings of the inner layers are screwed into it
    // a beam wider than the wall (an open passage) stands out of the face the header flips to (Hd.flip: out of the q face)
    const v0 = Hd.width > q - p && Hd.flip ? p : q - Hd.width;
    box('Header (limträ)', 'header', [v0, v0 + Hd.width], e0, e1, zh0, zh1, Hd.section, { groups: Hd.groups });
  } else if (Hd.kind === 'solid') {
    // planks of 45 on edge: a sandwich (one flush with the outside, wool, the rest flush with the inside) or all together
    // flush with the inside; the inner layers are fixed to the innermost one
    const n = (Hd.plies ?? 2) - (Hd.sandwich ? 1 : 0);
    for (const v of plyPositions(Hd, p, q, ts)) box('Header', 'header', v, e0, e1, zh0, zh1, Hd.section);
    // the planks of a header made on site: screwed together from the outside, two or three rows, c/c by calculation (planks.js), staggered
    if (n > 1) for (let u = e0 + (Hd.screws?.step ?? 300) / 2, r = 0; u < e1 - 100; u += Hd.screws?.step ?? 300, r++) for (const f of Hd.screws?.rows === 3 ? [0.2, 0.5, 0.8] : [0.25, 0.75]) A.screw([u + (r % 2 ? 50 : 0), q - n * ts + 1, zh0 + Hd.depth * f], [0, 1, 0], { through: ts, receive: (n - 1) * ts, penetration: (n - 2) * ts + (n === 2 ? 35 : 30), type: 'structural_screw_6', label: `header plies together (${n} × 45), c/c ${Hd.screws?.step ?? 300}` });
  } else box('Head', 'head', V, e0, e1, zo1, zh1);
  // the header is thinner than the wall: outside it a member on the flat closes the head of the opening, on the jack
  // studs like the header. It carries the insulation over the window and takes the edge of the wind barrier, the head
  // flashing and the lining (practice; without it the wool hangs loose over the frame)
  if (tight) underHeader(A, o, c, { zh0, zh1, gap, e0, e1, Hd, inner: Hd.kind === 'glulam' ? Math.min(Hd.width, depth) : (Hd.plies ?? 2) * ts });
  const rest = depth - (Hd.kind === 'glulam' ? Math.min(Hd.width, depth) : (Hd.plies ?? 2) * ts), closer = c.exterior && c.ref && !tight && !Hd.sandwich ? [145, 120, 95, 70, 45].find((x) => x <= rest) : null;
  // a sandwich without a head under it: a member on the flat between the planks holds the wool
  const mid = Hd.sandwich && (!tight || gap < ts - 0.5) ? [145, 120, 95, 70, 45].find((x) => x <= Hd.sandwich.core) : null;
  if (mid) {
    box('Head closer', 'headCloser', [p + ts, p + ts + mid], o.u0, o.u1, zh0, zh0 + ts, `45x${mid}`);
    for (let u = o.u0 + 100; u < o.u1 - 50; u += 400) A.screw([u, p, zh0 + ts / 2], [0, 1, 0], { through: ts, receive: mid, penetration: 40, type: 'structural_screw_5', label: 'outer header plank – closer' });
  }
  if (closer) {
    box('Head closer', 'headCloser', [p, p + closer], e0, e1, zo1, zo1 + ts, `45x${closer}`);
    for (const [ue, d] of [[o.u0 - k, 1], [o.u1 + k, -1]]) A.screw([ue, p + closer / 2, zo1 + ts / 2], [d, 0, 0], { through: ts, receive: o.u1 - o.u0, penetration: 60, type: 'structural_screw_6', label: 'king stud – head closer' });
  }
  const hv = Hd.kind === 'solid' ? plyPositions(Hd, p, q, ts).map(([a, b]) => (a + b) / 2) : Hd.kind === 'glulam' ? [q - Hd.width / 2] : [vm];
  for (const [ue, d] of [[o.u0 - k, 1], [o.u1 + k, -1]]) for (const v of hv) for (const dz of [-Hd.depth / 4, Hd.depth / 4]) A.screw([ue, v, zh0 + Hd.depth / 2 + dz], [d, 0, 0], { through: ts, receive: o.u1 - o.u0, penetration: 70, type: 'structural_screw_6', label: 'king stud – header', pair: Hd.kind === 'flat' });
  // studs side by side between the header and the top plate under a post that stands on the header
  const over = (c.posts ?? []).map((j) => [Math.max(e0, j.u - j.half), Math.min(e1, j.u + j.half)]).filter(([x0, x1]) => x1 - x0 >= ts - 1);
  for (const [x0, x1] of over) for (let a = x0; a + ts <= x1 + 1; a += ts) {
    if (zs1 - zh1 <= 60 || stud('Post stud', 'postStud', a, zh1, zs1, { below: false }) === false) continue;
    A.screw([a + ts / 2, hv[hv.length - 1], zh1 - Hd.depth], [0, 0, 1], { through: Hd.depth, receive: Math.min(400, zs1 - zh1), penetration: 60, type: Hd.depth > 100 ? 'structural_screw_8' : 'structural_screw_6', label: 'header – post stud (from below)' });
  }
  for (const cu of centres) if (cu - ts / 2 > e0 + 5 && cu + ts / 2 < e1 - 5 && zs1 - zh1 > 60 && over.every(([x0, x1]) => cu + ts / 2 <= x0 + 1 || cu - ts / 2 >= x1 - 1)) {
    if (stud('Cripple stud', 'crippleStud', cu - ts / 2, zh1, zs1, { below: false }) === false) continue;
    A.screw([cu, hv[hv.length - 1], zh1 - Hd.depth], [0, 0, 1], { through: Hd.depth, receive: Math.min(400, zs1 - zh1), penetration: 60, type: Hd.depth > 100 ? 'structural_screw_8' : 'structural_screw_6', label: 'header – cripple stud (from below)', pair: true });
  }
  if (!door) {
    box('Sill', 'sill', V, o.u0, o.u1, zo0 - ts, zo0);
    for (const [ue, d] of [[o.u0 - ts, 1], [o.u1 + ts, -1]]) A.screw([ue, vm, zo0 - ts / 2], [d, 0, 0], { through: ts, receive: o.u1 - o.u0, penetration: 70, type: 'structural_screw_6', label: 'jack stud – sill', pair: true });
    for (const cu of centres) if (cu - ts / 2 > o.u0 + 5 && cu + ts / 2 < o.u1 - 5 && zo0 - ts - zs0 > 60) stud('Sill cripple', 'sillCripple', cu - ts / 2, zs0, zo0 - ts, { above: false });
    for (const cu of centres) if (cu - ts / 2 > o.u0 + 5 && cu + ts / 2 < o.u1 - 5 && zo0 - ts - zs0 > 60) A.screw([cu, vm, zo0], [0, 0, -1], { through: ts, receive: zo0 - ts - zs0, penetration: 60, type: 'structural_screw_5', label: 'sill – sill cripple', pair: true });
  }
}

/**
 * Between the opening and a header under the top plate: a head on the flat between the jack studs, as deep as the wall
 * (it carries no load: it takes the window frame, the wind barrier and the linings), short studs from it to the header
 * at the stud spacing; where the space is less than a member on the flat, a packing ripped to fit under the header and
 * a member on the flat outside it.
 */
function underHeader(A, o, c, { zh0, zh1, gap, e0, e1, inner, Hd }) {
  const { ts, depth, p, q, vm, V, centres, box, stud } = c, zo1 = o.z1;
  for (const v of Hd.sandwich ? [p + ts / 2, q - ts / 2] : [q - ts / 2]) for (let u = e0 + 150; u < e1 - 100; u += 600) A.screw([u, v, zh1 + ts], [0, 0, -1], { through: ts, receive: zh1 - zh0, penetration: 60, type: 'structural_screw_5', label: 'top plate – header' });
  const screwIn = (v, z, label) => { for (const [ue, d] of [[o.u0 - ts, 1], [o.u1 + ts, -1]]) A.screw([ue, v, z], [d, 0, 0], { through: ts, receive: o.u1 - o.u0, penetration: 70, type: 'structural_screw_6', label, pair: v === vm }); };
  if (gap >= ts - 0.5) {
    box('Head', 'head', V, o.u0, o.u1, zo1, zo1 + ts);
    screwIn(vm, zo1 + ts / 2, 'jack stud – head');
    if (gap - ts > 60) for (const cu of centres) if (cu - ts / 2 > o.u0 + 5 && cu + ts / 2 < o.u1 - 5) {
      stud('Cripple stud', 'crippleStud', cu - ts / 2, zo1 + ts, zh0, { below: false, above: false });
      A.screw([cu, vm, zo1], [0, 0, 1], { through: ts, receive: gap - ts, penetration: Math.min(60, gap - ts), type: 'structural_screw_5', label: 'head – cripple stud (from below)', pair: true });
    }
    return;
  }
  if (gap > 3) {
    // (a header narrower than two packings in a thin wall: one under it)
    for (const v of [Hd.sandwich ? p : q - inner, q - ts].filter((x, i, l) => !i || x - l[0] >= ts)) {
      A.part('Head packing', `${ts}x45`, [[o.u0, v, zo1], [o.u1, v, zo1], [o.u1, v, zh0], [o.u0, v, zh0]], [0, 1, 0], [1, 0, 0], { groups: ['structural'], role: ROLE.head, origin: 'rule:wall.head', element: `wall/${c.wall}/${c.layer}/packing/${o.id}/${Math.round(v)}`, note: `45 × 45 ripped to ${Math.round(gap)} mm, under the header` });
      c.members.push({ role: 'head', name: 'Head packing', u0: o.u0, u1: o.u1, z0: zo1, z1: zh0, v0: v, v1: v + ts });
      for (let u = o.u0 + 100; u < o.u1 - 50; u += 400) A.screw([u, v + ts / 2, zo1], [0, 0, 1], { through: gap, receive: zh1 - zh0, penetration: 40, type: 'structural_screw_5', label: 'head packing – header (from below)' });
    }
  }
  const flat = c.exterior && !Hd.sandwich ? [145, 120, 95, 70, 45].find((x) => x <= depth - inner) : null;
  if (flat) { box('Head closer', 'headCloser', [p, p + flat], o.u0, o.u1, zo1, zo1 + ts, `45x${flat}`); screwIn(p + flat / 2, zo1 + ts / 2, 'jack stud – head closer'); }
}

/**
 * A horizontal framed layer: rows of battens at the spacing from the slab, interrupted by openings, which get a
 * lining (head, sill and sides) of the same section; rows join over a stud of the layer behind.
 * @returns {any[]} members
 */
export function frameHorizontal(h, w, A, l, opens, centresBehind) {
  const { b, H } = h, [ts] = l.stud.split('x').map(Number), sec = l.stud, V = [l.p, l.q];
  const [u0, u1] = extent(w, l), members = [], groups = ['structural'];
  const box = (name, role, a, c, z0, z1) => {
    A.box(name, sec, [a, V[0], z0], [c, V[1], z1], { groups, role, origin: `rule:wall.${role}`, element: `wall/${w.id}/${l.role}/${role}/${Math.round(a)}/${Math.round(z0)}` });
    members.push({ role, name, u0: a, u1: c, z0, z1, v0: V[0], v1: V[1] });
  };
  const lin = opens.map((o) => ({ o, a: o.u0 - ts, c: o.u1 + ts, z0: o.kind === 'door' ? 0 : o.z0 - ts, z1: o.z1 + ts }));
  // a raked wall: rows up to its highest point, each only where the top is above it (no top row)
  const Hr = w.top ? Math.max(...w.top.map(([, z]) => z)) : H;
  const rows = [[0, ts]];
  for (let c = l.spacing; c < Hr - ts - ts / 2; c += l.spacing) rows.push([c - ts / 2, c + ts / 2]);
  if (!w.top) rows.push([H - ts, H]);
  // a raked wall: a batten along its top as well, behind the upper edge of the boards; the rows end against it
  const slopes = w.top ? topSegments(w, u0, u1).filter(([a, , c]) => c - a > 60) : [], tv = Math.max(ts, ...slopes.map(([a, za, c, zc]) => ts * Math.hypot(1, (zc - za) / (c - a))));
  const maxL = b.cat.maxLengthOf('structural', sec) - 20;
  for (const [z0, z1] of rows) {
    let pieces = w.top ? under(w, z1 + tv + 1, u0, u1) : [[u0, u1]];
    for (const x of lin) if (z0 < x.z1 && z1 > x.z0) pieces = pieces.flatMap(([s, e]) => (s < x.c && e > x.a ? [[s, x.a], [x.c, e]] : [[s, e]]));
    // (under a raked top a short end that crosses no stud behind it has nothing to be screwed to: left out)
    for (const [s, e] of pieces) if (e - s > 50 && (!w.top || centresBehind.some((x) => x > s + 10 && x < e - 10))) for (const [a, c] of splitAt(s, e, maxL, centresBehind)) box('Batten', 'batten', a, c, z0, z1);
  }
  for (const x of lin) {
    if (x.o.kind !== 'door') box('Lining', 'lining', x.a, x.c, x.z0, x.o.z0);
    box('Lining', 'lining', x.a, x.c, x.o.z1, x.z1);
    for (const [a, c] of [[x.a, x.o.u0], [x.o.u1, x.c]]) box('Lining', 'lining', a, c, x.o.kind === 'door' ? 0 : x.o.z0, x.o.z1);
  }
  for (const [a, za, c, zc] of slopes) {
    const f = Math.hypot(c - a, zc - za) / (c - a), z = (u) => za + ((zc - za) * (u - a)) / (c - a), d = ts * f;
    for (const [p, q] of splitAt(a, c, maxL / f, centresBehind)) {
      const poly = [[p, z(p) - d], [q, z(q) - d], [q, z(q)], [p, z(p)]];
      if (Math.abs(zc - za) < 1) { box('Batten', 'batten', p, q, za - ts, za); continue; }
      A.part('Sloping batten', sec, poly.map(([u, y]) => [u, V[0], y]), [0, 1, 0], [c - a, 0, zc - za], { groups, role: ROLE.lining, origin: 'rule:wall.lining', element: `wall/${w.id}/${l.role}/slope/${Math.round(p)}`, across: true, length: (q - p) * f, note: 'along the sloping ceiling; plumb cuts' });
      members.push({ role: 'lining', sloping: true, name: 'Sloping batten', u0: p, u1: q, z0: Math.min(z(p), z(q)) - d, z1: Math.max(z(p), z(q)), v0: V[0], v1: V[1], poly });
    }
  }
  // upright noggins between the battens behind the upright edges of the boards (one layer of plasterboard on battens c/c 600:
  // Gyproc Monteringshandbok); on a stud behind they are screwed like the battens (screwCrossings), and through the battens
  backSheets(h, w, l, {
    members, opens, ts, topAt,
    add: ({ su, below, above }) => {
      const za = below?.z1 ?? 0, zc = above?.z0 ?? (w.top ? topMin(w, su, su + ts) : H), v = (V[0] + V[1]) / 2;
      if (zc - za < 60) return;
      box('Noggin behind a sheet edge', 'noggin', su, su + ts, za, zc);
      // through the batten or the lining it ends on, where that lies over it
      for (const [m, d] of [[above && !above.poly && above.z1 < H - 1 ? above : null, -1], [below && below.z0 > 1 ? below : null, 1]]) {
        const a = Math.max(su, m?.u0 ?? su), c = Math.min(su + ts, m?.u1 ?? su);
        if (m && m.z1 - m.z0 <= ts + 1 && c - a >= 20) A.screw([(a + c) / 2, v, d > 0 ? m.z0 : m.z1], [0, 0, d], { through: m.z1 - m.z0, receive: zc - za, penetration: 60, type: 'structural_screw_5', label: 'batten – noggin behind a sheet edge', pair: true });
      }
    },
  });
  return members;
}

/** Screws from every member of a layer into the members of the layer it lies against (or behind a sheet of outer.gap mm), where they overlap. */
export function screwCrossings(A, inner, innerLayer, outer, label) {
  const t = innerLayer.q - innerLayer.p + (outer.gap > 0.5 ? outer.gap : 0), pen = Math.min(40, innerLayer.q - innerLayer.p), tipV = innerLayer.q - t - pen + 2;
  // through a deep crossed layer (45 × 145) the 5 mm screws are too short: 6 mm come up to 200 mm; where that leaves less
  // than the penetration wanted in the stud behind (45 × 195 crossed) 8 mm, longer
  const type = t + pen > 200 ? 'structural_screw_8' : t > 100 ? 'structural_screw_6' : 'structural_screw_5';
  const deep = (n) => (n.v0 != null ? Math.max(45, n.v1 - n.v0) : 45);   // the timber behind, for the long screws
  // the first choice, and where it has no length that holds in the timber behind another
  const types = [type, ...['structural_screw_6', 'structural_screw_5', 'structural_screw_8'].filter((x) => x !== type)];
  for (const m of inner) for (const n of outer) {
    if (n.v0 != null && (tipV < n.v0 + 1 || tipV > n.v1 - 1)) continue;   // the member behind does not reach the tip
    if (!A.b.cat.fitScrew(t, deep(n), types)) continue;                       // a flat member behind a deep layer: no length that holds in it, the studs beside it take the screws
    const a = Math.max(m.u0, n.u0), c = Math.min(m.u1, n.u1), z0 = Math.max(m.z0, n.z0), z1 = Math.min(m.z1, n.z1);
    if (c - a < 20 || z1 - z0 < 20) continue;                                // half a stud under a joint still takes a screw
    if (m.sloping) {
      // a sloping batten or noggin: where it crosses a stud, along a sloping plate every 600
      const k = Math.max(1, Math.round((c - a) / 600));
      for (let i = 0; i < k; i++) {
        const u = a + ((i + 0.5) * (c - a)) / k, p = across(m, 0, u), q = across(n, 0, u), lo = p && q ? Math.max(p[0], q[0]) : 0, hi = p && q ? Math.min(p[1], q[1]) : 0;
        if (hi - lo >= 20) A.screw([u, innerLayer.q, (lo + hi) / 2], [0, -1, 0], { through: t, receive: deep(n), penetration: pen, type: types, label });
      }
      continue;
    }
    if (n.poly) {
      // a sloping top plate: where the member crosses its band, one screw in the middle of the crossing
      const [[pa, pl], [pc, ql], [, qh], [, ph]] = n.poly, u = (a + c) / 2, f = (u - pa) / (pc - pa);
      const lo = Math.max(m.z0, pl + (ql - pl) * f), hi = Math.min(m.z1, ph + (qh - ph) * f);
      if (hi - lo >= 20) A.screw([u, innerLayer.q, (lo + hi) / 2], [0, -1, 0], { through: t, receive: deep(n), penetration: pen, type: types, label });
      continue;
    }
    // long overlaps (a lining over a jack stud): a screw every 600
    const nU = Math.max(1, Math.round((c - a) / 600)), nZ = Math.max(1, Math.round((z1 - z0) / 600));
    for (let i = 0; i < nU; i++) for (let k = 0; k < nZ; k++) {
      const u = a + ((i + 0.5) * (c - a)) / nU, z = z0 + ((k + 0.5) * (z1 - z0)) / nZ;
      A.screw([u, innerLayer.q, z], [0, -1, 0], { through: t, receive: deep(n), penetration: pen, type: types, label });
    }
  }
}
