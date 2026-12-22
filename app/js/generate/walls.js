// Wall frames: bottom plate (interrupted at doors), studs at 600 c/c, top plate; at each opening king studs, jack
// studs and a double header on edge, cripple studs above; under a window a sill with cripple studs below.
// Ported from `wand` and `wanden` in Buildplans ontwerpen/tuinhuis.js (docs/provenance.md).
import { axes } from '../core/builder.js';
import { spacedPositions } from './layout.js';
import { ROLE } from '../core/roles.js';

/** Screw type for a length: 5 mm up to 120, 6 mm up to 200, 8 mm above (Buildplans `kskr`). @param {number} L */
export const structuralScrew = (L) => (L <= 120 ? 'structural_screw_5' : L <= 200 ? 'structural_screw_6' : 'structural_screw_8');

/**
 * One wall (assembly) in local axes: u along the wall, v inwards (v = 0: outside of the framing), z up.
 * Records the members per wall in c.members (for the cladding and the wall drawing).
 * @param {any} c @param {string} id @param {any} A local axes @param {number} u0 @param {number} u1 @param {any[]} open
 */
function wallFrame(c, id, A, u0, u1, open) {
  const { b, ts, ws, hJ, zF, zTop, boardMids, STRUCT, rules } = c;
  const sec = rules.framing.wall.stud_section, el = (kind, u) => `wall/${id}/${kind}/${Math.round(u)}`;
  const members = []; c.members.set(id, members);
  b.begin(`Wall ${id}`, 'bottom plate, studs at 600 c/c, top plate; trimming around the openings');
  const zs0 = zF, zs1 = zF + ts, zb0 = zTop - ts;
  // bottom plate: interrupted at doors
  const plates = [[u0, u1]];
  for (const d of open.filter((o) => o.kind === 'door')) {
    const i = plates.findIndex(([s0, s1]) => s0 < d.u0 && s1 > d.u1);
    if (i >= 0) { const [s0, s1] = plates[i]; plates.splice(i, 1, [s0, d.u0 - d.k], [d.u1 + d.k, s1]); }
  }
  // a screw into or through the floor lands on a floor board: along the front and back walls the boards run with the
  // wall, so shift the screw across the plate past a 4 mm gap between two boards
  const onFloor = (u, v) => {
    for (const dv of [0, 5, -5, 10, -10, 15, -15]) {
      const w = v + dv;
      if (w >= 10 && w <= ws - 10 && b.partAt(A.p(u, w, zF - 14), (d) => d.role === ROLE.floorBoard)) return w;
    }
    return v;
  };
  const onBoard = (u) => (A.d(1, 0, 0)[1] ? boardMids.reduce((m, q) => (Math.abs(q - u) < Math.abs(m - u) ? q : m)) : u);
  for (const [s0, s1] of plates) {
    A.box('Bottom plate', sec, [s0, 0, zs0], [s1, ws, zs1], { ...STRUCT, role: ROLE.bottomPlate, origin: 'rule:wall.bottomPlate', element: el('bottom', s0) });
    members.push({ role: 'plate', u0: s0, u1: s1, z0: zs0, z1: zs1 });
    const n = Math.max(2, Math.ceil((s1 - s0) / 600));
    for (let i = 0; i < n; i++) { const e = Math.min(150, (s1 - s0) / 4), su = onBoard(s0 + e + (i * (s1 - s0 - 2 * e)) / Math.max(1, n - 1)); A.screw([su, onFloor(su, 22.5), zs1], [0, 0, -1], { through: ts, receive: 28 + hJ, penetration: 70, type: 'structural_screw_6', label: 'bottom plate – floor/joist', pair: true }); }
  }
  A.box('Top plate', sec, [u0, 0, zb0], [u1, ws, zTop], { ...STRUCT, role: ROLE.topPlate, origin: 'rule:wall.topPlate', element: el('top', u0) });
  members.push({ role: 'plate', u0, u1, z0: zb0, z1: zTop });
  // studs
  const stud = (name, role, su, za, zc, o = {}) => {
    A.box(name, sec, [su, 0, za], [su + ts, ws, zc], { ...STRUCT, role, origin: `rule:wall.${role}`, element: el(role, su) });
    members.push({ role, u0: su, u1: su + ts, z0: za, z1: zc });
    const below = o.belowThrough ?? ts, above = o.aboveThrough ?? ts;
    if (o.below !== false) for (const dv of [-25, 25]) A.screw([su + 22.5, o.belowName === 'floor' ? onFloor(su + 22.5, 47.5 + dv) : 47.5 + dv, za - below], [0, 0, 1], { through: below, receive: zc - za, penetration: 60, type: structuralScrew(below + 60), label: `${name.toLowerCase()} – ${o.belowName ?? 'bottom plate'} (from below)` });
    if (o.above !== false) for (const dv of [-25, 25]) A.screw([su + 22.5, 47.5 + dv, zc + above], [0, 0, -1], { through: above, receive: zc - za, penetration: 60, type: structuralScrew(above + 60), label: `${o.aboveName ?? 'top plate'} – ${name.toLowerCase()}` });
  };
  const free = (su) => open.every((o) => su + ts <= o.u0 - o.k - 5 || su >= o.u1 + o.k + 5);
  const grid = spacedPositions(u0, u1, ts, rules.framing.wall.stud_spacing_mm);
  for (const su of grid) if (free(su)) stud('Stud', 'stud', su, zs1, zb0);
  for (const o of open) {
    const H = o.header, hO = H.depth, zo0 = zF + o.z0, zo1 = zF + o.z1, zh1 = zo1 + hO, door = o.kind === 'door';
    const onFloor = door ? { belowThrough: 28, belowName: 'floor' } : {};
    // king studs (full height) and the jack studs the calculation asks for (up to the header), each side; every
    // stud screwed to the one outside it
    const j = H.jacks, e0 = o.u0 - j * ts, e1 = o.u1 + j * ts;     // ends of the header
    for (const [side, ko] of [[-1, o.u0 - o.k], [1, o.u1 + j * ts]]) {
      stud('King stud', 'kingStud', ko, door ? zF : zs1, zb0, onFloor);
      for (let i = 0; i < j; i++) {
        const sk = side < 0 ? o.u0 - (i + 1) * ts : o.u1 + i * ts;
        stud('Jack stud', 'jackStud', sk, door ? zF : zs1, zo1, { above: false, ...onFloor });
        const outer = side < 0 ? sk - ts : sk + ts;               // the stud outside this one (king or jack)
        for (const dz of [-400, 0, 400]) A.screw([side < 0 ? outer : outer + ts, 47.5, (zs1 + zo1) / 2 + dz], [-side, 0, 0], { through: ts, receive: ts, penetration: 35, type: 'structural_screw_5', label: i === j - 1 ? 'king stud – jack stud' : 'jack stud – jack stud', pair: true });
      }
    }
    if (H.kind === 'glulam') {
      // one glulam (*limträ*) beam, as wide as fits in the wall, centred in it
      const v0 = (ws - H.width) / 2, v1 = v0 + H.width;
      A.box('Header (limträ)', H.section, [e0, v0, zo1], [e1, v1, zh1], { groups: H.groups, role: ROLE.header, origin: 'rule:opening.header.glulam', element: `opening/${o.id}/header` });
      for (const [ue, d] of [[o.u0 - o.k, 1], [o.u1 + o.k, -1]]) for (const dv of [-H.width / 4, H.width / 4]) for (const dz of [-hO / 4, hO / 4]) A.screw([ue, ws / 2 + dv, zo1 + hO / 2 + dz], [d, 0, 0], { through: ts, receive: o.u1 - o.u0, penetration: 70, type: 'structural_screw_6', label: 'king stud – header' });
    } else {
      // double header on edge over the jack studs (2 × 45 = 90 wide in a 95 wall)
      for (const [v0, v1] of [[2.5, 2.5 + ts], [2.5 + ts, 2.5 + 2 * ts]]) {
        A.box('Header', `45x${hO}`, [e0, v0, zo1], [e1, v1, zh1], { ...STRUCT, role: ROLE.header, origin: 'rule:opening.header', element: `opening/${o.id}/header/${v0}` });
        for (const [ue, d] of [[o.u0 - o.k, 1], [o.u1 + o.k, -1]]) for (const dz of [-hO / 4, hO / 4]) A.screw([ue, (v0 + v1) / 2, zo1 + hO / 2 + dz], [d, 0, 0], { through: ts, receive: o.u1 - o.u0, penetration: 70, type: 'structural_screw_6', label: 'king stud – header' });
      }
    }
    members.push({ role: 'header', u0: e0, u1: e1, z0: zo1, z1: zh1 });
    // cripple studs above the header up to the top plate
    for (const su of grid) if (su > e0 + 5 && su + ts < e1 - 5 && zb0 - zh1 > 60) stud('Cripple stud', 'crippleStud', su, zh1, zb0, { belowThrough: hO, belowName: 'header' });
    if (!door) {
      // sill under the window and cripple studs below it
      A.box('Sill', sec, [o.u0, 0, zo0 - ts], [o.u1, ws, zo0], { ...STRUCT, role: ROLE.sill, origin: 'rule:opening.sill', element: `opening/${o.id}/sill` });
      members.push({ role: 'sill', u0: o.u0, u1: o.u1, z0: zo0 - ts, z1: zo0 });
      for (const [ue, d] of [[o.u0 - ts, 1], [o.u1 + ts, -1]]) for (const dv of [-25, 25]) A.screw([ue, 47.5 + dv, zo0 - 22.5], [d, 0, 0], { through: ts, receive: o.u1 - o.u0, penetration: 70, type: 'structural_screw_6', label: 'jack stud – sill' });
      for (const su of grid) if (su > o.u0 + 5 && su + ts < o.u1 - 5) stud('Sill cripple', 'sillCripple', su, zs1, zo0 - ts, { aboveName: 'sill' });
    }
  }
  b.end();
}

/** The four walls and the corner connections. @param {any} c */
export function walls(c) {
  const { b, X, tP, ts, ws, yw, yz, zF, zTop, openings, frames } = c;
  c.members = new Map();
  const A = {
    front: axes(b, { o: [0, -yw, 0], u: [1, 0, 0], v: [0, 1, 0] }),
    back: axes(b, { o: [0, yw, 0], u: [1, 0, 0], v: [0, -1, 0] }),
    left: axes(b, { o: [-X + tP, 0, 0], u: [0, 1, 0], v: [1, 0, 0] }),
    right: axes(b, { o: [X - tP, 0, 0], u: [0, 1, 0], v: [-1, 0, 0] }),
  };
  for (const id of ['front', 'back', 'left', 'right']) wallFrame(c, id, A[id], frames[id][0], frames[id][1], openings[id]);
  // corners: side wall to front/back wall (2 structural screws at 3 heights)
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const z of [zF + 300, (zF + zTop) / 2, zTop - 300]) b.screw({ pair: true, pos: [sx * (X - tP - 22.5), sy * (yz - ts), z], dir: [0, sy, 0], through: ts, receive: ws, penetration: 80, type: 'structural_screw_6', label: 'corner: side wall – front/back wall' });
  return { axes: A };
}
