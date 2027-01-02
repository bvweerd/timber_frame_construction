// The hold-downs (*förankringsbeslag*) of the sheathed panels that the wind pulls up (stability.js), each on the end stud
// of its panel: a steel angle on the face of the stud that looks into the panel. Their places are in layout.holdDowns
// (at: u along the wall per end) for the wall drawing, the construction details and the 3D view.

import { ROLE } from '../../core/roles.js';
import { floorStraps } from './floorstraps.js';

const HEIGHT = 340, WIDTH = 60;

/** The free face of the end stud(s) of a panel that ends at u: past the studs that stand against each other. */
function freeFace(studs, u, dir) {
  const near = [...studs].sort((a, b) => Math.abs((a.u0 + a.u1) / 2 - u) - Math.abs((b.u0 + b.u1) / 2 - u))[0];
  if (!near) return null;
  let f = dir > 0 ? near.u1 : near.u0;
  for (let i = 0; i < 6; i++) { const next = studs.find((m) => Math.abs((dir > 0 ? m.u0 : m.u1) - f) < 2); if (!next) break; f = dir > 0 ? next.u1 : next.u0; }
  return f;
}

/**
 * Where the hold-downs of one end stand: one in the middle of the stud; two or three beside each other on its face from the inside, away
 * from the edge of the slab, a bracket of the king stud outside them (kingends.js); in a wall too thin for that the second on the other face of the studs.
 */
function placesOf(h, lv, x, l, ref, f, dir) {
  const depth = l.q - l.p, v = (l.p + l.q) / 2, apart = h.rules.structure.anchors.hold_down_anchor.apart_mm;
  // (the brackets on the outside, the hold-down past it)
  const beside = (lv.kingEnds ?? []).find((k) => k.wall === x.wall && k.foot.brackets && lv.openings.get(x.wall)?.some((o) => o.id === k.opening && Math.abs((k.side < 0 ? o.u0 - o.k : o.u1 + o.k) - (dir > 0 ? x.u0 : x.u1)) < 60));
  if (x.n < 2) return [{ f, dir, v: beside ? Math.max(v, l.p + 30 + 60 * beside.foot.brackets) : v }];
  const inner = lv.walls.find((w) => w.id === x.wall).exterior ? l.q - WIDTH / 2 : v + ((x.n - 1) * apart) / 2;
  if (depth >= x.n * apart) return Array.from({ length: x.n }, (_, i) => ({ f, dir, v: inner - i * apart }));
  const back = freeFace(ref.filter((q) => q.u1 - q.u0 < 100 && q.z0 < 60 && q.z1 - q.z0 > HEIGHT + 60), f, -dir), on = ref.some((m) => m.role === 'bottomPlate' && m.u0 <= back - 80 && m.u1 >= back + 80), clear = !ref.some((m) => !/Plate$/.test(m.role) && (dir > 0 ? m.u1 > back - 75 && m.u0 < back - 1 : m.u0 < back + 75 && m.u1 > back + 1) && m.z0 < HEIGHT + 60);
  if (!on || !clear) h.b.message('error', `Wall ${x.wall} (studs of ${Math.round(depth)} mm): no room for two hold-downs at the end at ${Math.round(f)} mm; choose studs of at least ${2 * apart} mm in this wall, or sheets that brace less in it, or more closed wall along it.`, 'strength.holdDown');
  return [{ f, dir, v }, { f: back, dir: -dir, v }];
}

/** @param {any} h ground storey (h.levels: all) @param {Record<string, any>} axesOf per wall @param {Map<string, any>} members per wall */
export function placeHoldDowns(h, axesOf, members) {
  for (const lv of h.levels ?? [h]) for (const x of lv.holdDowns ?? []) {
    const A = axesOf[x.wall], m = members.get(x.wall), l = m.refLayer;
    const studs = m.ref.filter((q) => q.u1 - q.u0 < 100 && q.z0 < 60 && q.z1 - q.z0 > HEIGHT + 60);     // standing on the bottom plate
    x.at = []; x.v = (l.p + l.q) / 2;
    for (const [u, dir] of [[x.u0, 1], [x.u1, -1]]) {
      const f = freeFace(studs, u, dir);
      if (f == null) continue;
      x.at.push(f);
      if (!lv.onFloor) for (const p of placesOf(h, lv, x, l, m.ref, f, dir)) h.b.hardware({ id: 'hold_down', pos: A.p(p.f + p.dir, p.v, 50 + HEIGHT / 2), n: A.d(p.dir, 0, 0), axis: [0, 0, 1], size: [HEIGHT, WIDTH, 3], label: 'hold-down', note: x.note });
    }
  }
  const up = (h.levels ?? []).find((lv) => lv.onFloor && lv.holdDowns?.length);
  if (!up) return;
  floorStraps(up, h, axesOf, members);
  // no wall below: the fitting stays, with a rod through the floor (the message of floorstraps.js)
  for (const x of up.holdDowns) for (const [i, f] of (x.at ?? []).entries()) if (!x.straps[i]) { const dir = i ? -1 : 1, l = members.get(x.wall).refLayer; h.b.hardware({ id: 'hold_down', count: x.n, pos: axesOf[x.wall].p(f + dir, (l.p + l.q) / 2, 50 + HEIGHT / 2), n: axesOf[x.wall].d(dir, 0, 0), axis: [0, 0, 1], size: [HEIGHT, WIDTH, 3], label: 'hold-down', note: 'on a rod through the floor' }); }
}

/**
 * The thickening of a slab of 100 mm under the anchor bolt of every hold-down in an interior wall that stands on no strip
 * (rules slab.hold_down_pad_mm): the anchor of a hold-down does not fit in 100 mm. Added to the pads of the foundation plan,
 * after placeHoldDowns. @param {any} h ground storey @param {Record<string, any>} axesOf per wall
 */
export function holdDownPads(h, axesOf) {
  const { b } = h, F = h.foundation, S = h.rules.framing.house.slab, B = S.hold_down_pad_mm;
  if (!F?.edge || !B) return;
  const pads = [], near = (p, a, c) => { const u = [c[0] - a[0], c[1] - a[1]], l2 = u[0] ** 2 + u[1] ** 2 || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1]) / l2)); return Math.hypot(p[0] - a[0] - t * u[0], p[1] - a[1] - t * u[1]); };
  for (const x of h.holdDowns ?? []) {
    if (h.walls.find((w) => w.id === x.wall)?.exterior) continue;             // on the thickened edge
    (x.at ?? []).forEach((f, i) => {
      const p = axesOf[x.wall].p(f + (i ? -42 : 42), 0, 0).slice(0, 2);      // the bolt, beside the stud
      if ((F.strips ?? []).some((s) => near(p, s.a, s.b) < s.width / 2 - 100)) return;
      if (h.walls.some((w) => w.exterior && near(p, w.a, w.b) < F.edge[0] - 100)) return;
      if ([...(F.pads ?? []), ...pads].some((q) => Math.max(Math.abs(q.at[0] - p[0]), Math.abs(q.at[1] - p[1])) < q.size / 2 - 100)) return;
      pads.push({ wall: x.wall, post: `hold-down of wall ${x.wall}`, at: p, size: B, holdDown: true, ok: true });
    });
  }
  if (!pads.length) return;
  const d = F.thickening ?? S.strip_depth_mm, k = B / 2, m3 = pads.length * (B / 1000) ** 2 * (d / 1000), colour = b.cat.material('concrete_c25').colour;
  for (const { at: [x, y] } of pads) b.shape({ name: 'Thickening of the slab under a hold-down', role: ROLE.postPad, poly: [[x - k, y - k], [x + k, y - k], [x + k, y + k], [x - k, y + k]].map(([p, q]) => [p, q, -S.concrete_mm - d]), n: [0, 0, 1], axis: [1, 0, 0], t: d, colour, layer: 'floor', kg: 0 });
  b.quantity('concrete_c25', m3, `${pads.length} thickenings ${B} × ${B} under the hold-downs of interior walls`);
  b.deduct('eps_s100_100', m3 / 0.1, 'less what is cut out under the thickenings of the hold-downs');
  F.pads = [...(F.pads ?? []), ...pads];
  b.message('info', `Slab: ${pads.length} × a thickening of ${B} × ${B} × ${d} mm under the hold-downs of the interior walls ${[...new Set(pads.map((p) => p.wall))].join(', ')}: the anchor of a hold-down does not fit in ${S.concrete_mm} mm of concrete. Mark the places before the pour (foundation plan); the mesh runs through over them, the engineer decides the anchor.`, 'slab.holdDownPads');
}
