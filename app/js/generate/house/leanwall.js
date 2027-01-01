// The high side of a lean-to roof on a stud wall of its own (roof.leanSupport: 'wall', monoroof.js): a load-bearing
// stud wall close beside the existing wall – bottom plate on a sill seal on the slab, anchored with expansion bolts,
// studs c/c of the rule, a double top plate the trusses stand on. The existing building then carries none of the roof.
// The wall is held in its plane by the side walls (its end studs screwed to theirs) and out of it by the trusses and
// its plasterboard on the room side. The studs are checked as columns under the line load of half the roof (EN 1995-1-1
// 6.3.2); the slab edge under it carries that line load – the engineer's (rule house_roof.lean_to, `verify`).
import { onTimberFloor } from '../../core/ground.js';
import { stud } from '../../structure/timber.js';
import { ROLE } from '../../core/roles.js';
import { sizeMember } from '../../structure/members.js';
import { struct, clsOf } from '../common.js';
import { existingOpenings } from './leanbeam.js';
import { percentOf } from '../../core/rounding.js';

/** @param {any} h @param {any} R @param {any} g the geometry of the strip @param {number[]} xs the trusses along it */
export function leanWall(h, R, g, xs, opt = {}) {
  const { b, rules, loads } = h, { s } = g, A = R.A, k = s.mono, L = rules.framing.house_roof.lean_to, W = L.wall, S = rules.structure;
  if (onTimberFloor(h.project)) { b.message('error', 'Lean-to roof on its own wall: the wall stands on the slab; over a crawl space choose the ledger on the existing wall (Roof → Lean-to support).', 'roof.lean'); return; }
  const cw = k > 0 ? s.c1 : s.c0, cOut = cw - k * L.beam_gap_mm;
  const side = Math.max(0, ...h.walls.filter((w) => w.exterior).map((w) => Math.max(...w.layers.map((l) => l.q)))), a0 = s.a0 + side, a1 = s.a1 - side;
  // on rafters (leanrafters.js) the wall's top lies under their bearing edge: it depends on the depth of its studs
  const D = s.c1 - s.c0, t = 45, sp = W.stud_spacing_mm, topOf = (d) => (opt.topOf ? opt.topOf(d) : h.H);
  // the line load of half the roof (ULS 6.10b, snow leading) on one stud
  const q = (S.safety.gamma_d[loads.safetyClass] ?? 1) * (S.combination.g_610b * loads.gRoof + 1.5 * loads.snow.s) * (opt.width ?? D / 2) / 1000, N = (q * sp) / 1000;
  // the narrowest stud that passes: held about its weak axis by the plasterboard, buckling about the strong one over its length
  let depth = W.stud_depths[0], r = null;
  for (const d of W.stud_depths) { depth = d; r = stud(S, { cls: clsOf(h, d), b: t, h: d, L: topOf(d) - 3 * t, serviceClass: loads.serviceClass, combos: [{ name: 'snow', N, q: 0, duration: S.snow.duration }] }); if (r.ok) break; }
  const H = topOf(depth), cIn = cOut - k * depth, c = [Math.min(cIn, cOut), Math.max(cIn, cOut)], cm = (cIn + cOut) / 2, sec = `45x${depth}`;
  b.message(r?.ok ? 'info' : 'error', `Lean-to wall: studs ${sec} ${clsOf(h, depth)} c/c ${sp}, ${N.toFixed(1)} kN (ULS) each, utilisation ${percentOf(r?.utilisation ?? 9)} % (EN 1995-1-1 6.3.2, held by the plasterboard about the weak axis).`, 'strength.stud');
  b.begin('Lean-to wall', `studs ${sec} c/c ${sp} beside the existing wall`);
  const box = (name, role, x0, x1, z0, z1, id, note = undefined) => A.box(name, sec, [x0, c[0], z0], [x1, c[1], z1], { groups: ['structural'], origin: 'rule:house_roof.lean_to', role, element: `roof/${s.id}/lean/wall/${id}`, note });
  // an opening of the existing wall gets one in the new wall: a header of two plies on jack studs, king studs beside them,
  // cripple studs over the header (and under a sill), the bottom plate cut through a door
  const ops = existingOpenings(h, R, s, 10).filter((o) => o.hi > a0 + 2 * t && o.lo < a1 - 2 * t);
  const zh = (o) => o.top + 10, plates = [[a0, a1]];
  for (const o of ops.filter((x) => x.bot < 1)) for (const [k2, [p, q]] of plates.entries()) if (o.lo < q && o.hi > p) { plates.splice(k2, 1, [p, o.lo], [o.hi, q]); break; }
  for (const [i, [p, q]] of plates.filter(([p, q]) => q - p > 50).entries()) box('Lean-to wall: bottom plate', ROLE.bottomPlate, p, q, 0, t, `bottom/${i}`, 'on a sill seal on the slab, expansion bolts');
  box('Lean-to wall: top plate', ROLE.topPlate, a0, a1, H - 2 * t, H - t, 'top/0');
  box('Lean-to wall: top plate', ROLE.topPlate, a0, a1, H - t, H, 'top/1', 'the trusses stand on it (a double plate: a truss need not stand over a stud)');
  const studs = [a0]; for (let a = a0 + sp; a < a1 - t - 100; a += sp) if (!ops.some((o) => a + t > o.lo - 2 * t - 50 && a < o.hi + 2 * t + 50)) studs.push(a); studs.push(a1 - t);
  const plateScrews = (a, z0, z1) => { for (const [z, dz] of [[z0 - t, 1], [z1 + t, -1]]) for (const dc of [-depth / 4, depth / 4]) A.screw([a + t / 2, cm + dc, z], [0, 0, dz], { through: t, receive: z1 - z0, penetration: 50, type: 'structural_screw_5', label: 'lean-to wall: plate – stud' }); };
  for (const [i, a] of studs.entries()) {
    const end = i === 0 || i === studs.length - 1;
    box(end ? 'Lean-to wall: end stud' : 'Lean-to wall: stud', end ? ROLE.endStud : ROLE.stud, a, a + t, t, H - 2 * t, `stud/${i}`);
    plateScrews(a, t, H - 2 * t);
  }
  for (const [j, o] of ops.entries()) {
    const span = o.hi - o.lo + t, hdr = sizeMember({ S, cat: b.cat, snow: loads.snow, serviceClass: loads.serviceClass, safetyClass: loads.safetyClass, candidates: W.header_depths.map((d) => struct(d, 2)), L: span, load: { g: loads.gRoof, q: loads.snow.s, width: opt.width ?? D / 2 }, held: rules.framing.roof.rafter_spacing_mm, limit: S.deflection.header, bearing: t, support: 'the jack stud' });
    const hd = hdr?.depth ?? W.header_depths.at(-1), z0 = zh(o), z1 = z0 + hd;
    b.strengthResult('beam', `Lean-to wall: header over ${o.id}`, hdr, `2 × 45 × ${hd} ${clsOf(h, hd)} over ${Math.round(o.hi - o.lo)} mm`, { code: 'strength.header' });
    if (z1 > H - 2 * t) b.message('error', `Lean-to wall: the header over opening ${o.id} of the existing wall (${hd} mm) does not fit under the top plates – ${Math.round(z1 - H + 2 * t)} mm too high; choose the ledger or the posts.`, 'roof.lean');
    for (const [x, kind] of /** @type {[number, string][]} */ ([[o.lo - 2 * t, 'king'], [o.lo - t, 'jack'], [o.hi, 'jack'], [o.hi + t, 'king']])) {
      const jack = kind === 'jack';
      box(jack ? 'Lean-to wall: jack stud' : 'Lean-to wall: king stud', jack ? ROLE.jackStud : ROLE.kingStud, x, x + t, t, jack ? z0 : H - 2 * t, `open/${j}/${kind}/${x < o.lo ? 0 : 1}`);
      if (!jack) plateScrews(x, t, H - 2 * t); else for (let z = 300; z < z0 - 100; z += 600) A.screw([x + (x < o.lo ? t : 0), cm, z], [x < o.lo ? -1 : 1, 0, 0], { through: t, receive: t, penetration: 35, type: 'structural_screw_5', label: 'lean-to wall: jack – king stud' });
    }
    for (let ply = 0; ply < 2; ply++) A.box(`Lean-to wall: header over ${o.id}`, `45x${hd}`, [o.lo - t, c[0] + ply * t, z0], [o.hi + t, c[0] + (ply + 1) * t, z1], { groups: ['structural'], origin: 'rule:house_roof.lean_to', role: ROLE.header, element: `roof/${s.id}/lean/wall/open/${j}/header/${ply}` });
    for (let a = o.lo; a < o.hi; a += 300) A.screw([a + 50, c[0], (z0 + z1) / 2], [0, 1, 0], { through: t, receive: t, penetration: 35, type: 'structural_screw_5', label: 'lean-to wall: header plies together' });
    for (const [x, dir] of [[o.lo - 2 * t, 1], [o.hi + 2 * t, -1]]) A.screw([x, cm, (z0 + z1) / 2], [dir, 0, 0], { through: t, receive: o.hi - o.lo, penetration: 60, type: 'structural_screw_6', label: 'lean-to wall: king stud – header' });
    // cripple studs over the header, and under the sill of a window
    for (let a = o.lo; a < o.hi - t / 2; a += sp / 2) {
      if (H - 2 * t - z1 > 50) { box('Lean-to wall: cripple stud', ROLE.crippleStud, a, a + t, z1, H - 2 * t, `open/${j}/cripple/${Math.round(a)}`); plateScrews(a, z1, H - 2 * t); }
      if (o.bot > 200) { box('Lean-to wall: cripple stud', ROLE.sillCripple, a, a + t, t, o.bot - 10 - t, `open/${j}/under/${Math.round(a)}`); plateScrews(a, t, o.bot - 10 - t); }
    }
    if (o.bot > 200) box(`Lean-to wall: sill under ${o.id}`, ROLE.sill, o.lo, o.hi, o.bot - 10 - t, o.bot - 10, `open/${j}/sill`);
  }
  // the end of the upper top plate into the cap plate of each side wall, which runs on to the existing wall: they hold
  // the wall in its plane together with its plasterboard
  for (const [a, dir] of [[a0 + t, -1], [a1 - t, 1]]) for (const dc of [-depth / 4, depth / 4]) A.screw([a, cm + dc, h.H - t / 2], [dir, 0, 0], { through: t, receive: 200, penetration: 60, type: 'structural_screw_6', label: 'lean-to wall top plate – side wall top plate' });
  // the two top plates together, the bottom plate to the slab
  for (let a = a0 + 150; a < a1 - 100; a += 300) A.screw([a, cm, H], [0, 0, -1], { through: t, receive: t, penetration: 35, type: 'structural_screw_5', label: 'lean-to wall: top plates together' });
  const bolts = Math.max(2, Math.ceil((a1 - a0 - 600) / W.anchor_spacing_mm) + 1);
  b.item('expansion_bolt', bolts, 'bottom plate of the lean-to wall to the slab');
  b.quantity('sill_seal', (a1 - a0) / 1000, 'under the bottom plate of the lean-to wall');
  b.quantity('gypsum_13', ((a1 - a0) * (H - 28)) / 1e6, 'room side of the lean-to wall, on the studs');
  // each truss screwed down into the top plates besides its anchor
  for (const a of xs.filter((x) => x > a0 && x + 45 < a1)) A.screw([a + 22.5, cm, H + 45], [0, 0, -1], { through: 45, receive: 2 * t, penetration: 60, type: 'structural_screw_6', label: 'truss bottom chord – lean-to wall (from above)' });
  b.end();
  b.message('info', `Lean-to roof on its own wall: a stud wall ${sec} c/c ${sp} carries the high side of the roof, ${L.beam_gap_mm} mm clear of the existing wall ${s.lean.wall}: the existing building carries none of the roof; the slab edge under the wall carries ${q.toFixed(1)} kN/m (ULS) – the engineer's.`, 'roof.lean');
  return { cIn, cOut, top: H, depth, under: 2 * t };
}
