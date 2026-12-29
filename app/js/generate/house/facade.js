// The outside of the walls as a builder makes it (building.cladding). Standing boards with cover battens (*stående panel med
// lockläkt*, the default): bottom boards 22 × 120 side by side, a batten 22 × 45 over every joint, on level nailing
// battens (layers.js nailers). Lying boards (*liggande panel*): on battens up the studs. The boards themselves are the
// cladding shapes of the walls and gables (one plate each: the joints lie under the battens); here come the cover
// battens or the joints of lying boards, and the casings (*foder*) round windows and doors, as shapes to be seen, and the
// amounts by what a board covers. Rules: framing.yaml facade.
import { ROLE } from '../../core/roles.js';
import { clip } from '../../core/geometry.js';

/** The cladding the project chose: 'battens' or 'lying'. @param {any} project */
export const claddingKind = (project) => (project?.building?.cladding === 'lying' ? 'lying' : 'battens');

/** The wind barrier the project chose, as a layer outside the framing: material of the catalogue and thickness. @param {any} project */
export const windBarrier = (project) => (project?.building?.windBarrier === 'foil' ? { id: 'wind_barrier_foil', t: 1 } : { id: 'wind_barrier_gypsum_9', t: 9 });

/** A cladding shape with the direction it looks in (plan), for the battens on it. @param {any} b @param {any} o @param {number[]} out */
export function cladShape(b, o, out) { const d = b.shape(o); d.outward = [out[0], out[1]]; return d; }

/** Windows and doors in the exterior walls as rectangles on the face of the cladding. */
function openingsOf(L) {
  return Object.entries(L.wallAxes).filter(([id]) => L.exterior[id]).flatMap(([id, A]) => (L.openings[id] ?? []).map((o) => ({ o, A, off: -(L.spans[id]?.[0] ?? 0) })));
}

/** @param {any} h the ground storey, the whole outside drawn @param {any} L the layout (wall planes, openings) */
export function facade(h, L) {
  const { b } = h, F = h.rules.framing.facade, kind = claddingKind(h.project), chosen = h.project.building.cladding;
  if (chosen && !['battens', 'lying'].includes(chosen)) b.message('error', `Cladding: ${chosen} is not known; choose battens or lying.`, 'cladding.kind');
  const plates = b.shapes.filter((d) => d.role === ROLE.cladding && d.outward && Math.abs(d.n[2]) < 0.01);
  if (!plates.length) return;
  const T = h.rules.framing.opening_trim.casing_mm, falu = h.project.building.paint === 'falu', trims = [];
  b.begin('Facade', 'cover battens and casings');
  for (const { o, A, off } of openingsOf(L)) {
    const z = A.o[2], window = o.kind === 'window', out = [-A.v[0], -A.v[1]];
    const bar = (u0, u1, z0, z1) => b.shape({ name: 'Casing outside (foder)', role: ROLE.casing, poly: [[u0, z0], [u1, z0], [u1, z1], [u0, z1]].map(([u, y]) => [A.o[0] + A.u[0] * u + out[0] * off, A.o[1] + A.u[1] * u + out[1] * off, z + y]), n: [out[0], out[1], 0], axis: [0, 0, 1], t: F.casing_t_mm, colour: '#f1ede4', layer: 'cladding' });
    bar(o.u0 - T, o.u0, o.z0, o.z1); bar(o.u1, o.u1 + T, o.z0, o.z1); bar(o.u0 - T, o.u1 + T, o.z1, o.z1 + T);
    if (window) bar(o.u0 - T, o.u1 + T, o.z0 - T, o.z0);
    trims.push({ out, p: [A.o[0] + out[0] * off, A.o[1] + out[1] * off], u: A.u, u0: o.u0 - T, u1: o.u1 + T, z0: z + o.z0 - (window ? T : 0), z1: z + o.z1 + T });
  }
  const corners = b.shapes.filter((d) => d.role === ROLE.cornerBoard).map((d) => { const V = [...d.bottom, ...d.top]; return [0, 1, 2].map((i) => [Math.min(...V.map((v) => v[i])), Math.max(...V.map((v) => v[i]))]); });
  const dirs = new Map();
  for (const d of plates) { const k = d.outward.map((x) => Math.round(x * 100)).join(); if (!dirs.has(k)) dirs.set(k, []); dirs.get(k).push(d); }
  for (const list of dirs.values()) {
    const [ox, oy] = list[0].outward, e = Math.abs(ox) > Math.abs(oy) ? [0, 1] : [1, 0], U = (p) => p[0] * e[0] + p[1] * e[1], N = (p) => p[0] * ox + p[1] * oy;
    const from = Math.min(...list.flatMap((d) => [...d.bottom, ...d.top].map(U)));     // one rhythm over the whole side, storeys and gables
    const joints = kind === 'battens' ? boardJoints(b, F, list, U) : [];
    for (const d of list) {
      const V = [...d.bottom, ...d.top], face = Math.max(...V.map(N)), rows = [d.bottom, d.top].map((q) => ({ q, m: q.reduce((s, p) => s + N(p), 0) / q.length }));
      const poly = rows[0].m > rows[1].m ? rows[0].q : rows[1].q, uz = poly.map((p) => [U(p), p[2]]);
      const P = ([u, z]) => [e[0] * u + ox * face, e[1] * u + oy * face, z];
      const near = trims.filter((t) => Math.hypot(t.out[0] - ox, t.out[1] - oy) < 0.1 && Math.abs(N(t.p) - face) < 60).map((t) => { const x = [t.u0, t.u1].map((u) => U([t.p[0] + t.u[0] * u, t.p[1] + t.u[1] * u])); return { u0: Math.min(...x), u1: Math.max(...x), z0: t.z0, z1: t.z1 }; });
      const bottom = Math.min(...uz.map((p) => p[1])), joint = joints.find((z) => Math.abs(z - bottom) < 2);
      if (joint != null) flashing(b, F, { uz, P, n: [ox, oy, 0], z: joint });
      if (d.name !== 'Cladding') hiddenBattens(b, F, { uz, base: Math.min(...list.filter((x) => x.name !== 'Cladding').flatMap((x) => [...x.bottom, ...x.top]).filter((v) => Math.abs(N(v) - face) < 80).map((v) => v[2])), P: ([u, z], back) => { const p = P([u, z]); return [p[0] - ox * back, p[1] - oy * back, p[2]]; }, n: [ox, oy, 0], level: kind === 'battens' });
      if (kind === 'battens') coverBattens(b, F, { uz, from, near, corners, P, n: [ox, oy, 0], falu, joints });
      else lyingJoints(b, F, { uz, near, P, n: [ox, oy, 0], falu });
    }
  }
  b.end();
}

/** The battens over the joints between the bottom boards on one plate of the cladding, clear of casings and corner boards. */
function coverBattens(b, F, { uz, from, near, corners, P, n, falu, joints }) {
  const [t, w] = F.cover.split('x').map(Number), pitch = F.board_mm + F.gap_mm, us = uz.map((p) => p[0]), lo = Math.min(...us), hi = Math.max(...us);
  for (let k = Math.max(0, Math.floor((lo - from) / pitch) - 1); from + k * pitch < hi + w; k++) {
    const u = from + k * pitch + F.board_mm + F.gap_mm / 2;
    if (u + w / 2 < lo || u - w / 2 > hi) continue;
    const hit = near.filter((x) => u + w / 2 > x.u0 && u - w / 2 < x.u1), z = uz.map((p) => p[1]);
    let spans = [[Math.min(...z), Math.max(...z)]];
    for (const x of hit) spans = spans.flatMap(([a, c]) => (a < x.z1 && c > x.z0 ? [[a, x.z0], [x.z1, c]] : [[a, c]]));
    for (const j of joints) spans = spans.flatMap(([a, c]) => (a < j - 1 && c > j + F.joint.gap_mm ? [[a, j], [j + F.joint.gap_mm, c]] : [[a > j - 1 && a < j + F.joint.gap_mm ? j + F.joint.gap_mm : a, c]]));
    const mid = P([u, 0]);
    for (const [a, c] of spans) {
      if (c - a < 40 || corners.some((q) => mid[0] > q[0][0] - 24 && mid[0] < q[0][1] + 24 && mid[1] > q[1][0] - 24 && mid[1] < q[1][1] + 24 && a < q[2][1] && c > q[2][0])) continue;
      const q = clip(clip(clip(clip(uz, [-1, 0], -(u - w / 2)), [1, 0], u + w / 2), [0, -1], -a), [0, 1], c);
      if (q.length < 3 || Math.max(...q.map((p) => p[1])) - Math.min(...q.map((p) => p[1])) < 40) continue;
      b.shape({ name: 'Cover batten (lockläkt)', role: ROLE.coverBatten, poly: q.map(P), n, axis: [0, 0, 1], t, colour: falu ? '#7c2d20' : '#bda77c', layer: 'cladding' });
    }
  }
}

/**
 * The heights of the level joints in the boards of one side: where it is higher than a board is long, at the foot of the
 * storey or gable above, where the walls have a nailing batten under and over it. @param {any} b @param {any} F rules facade @param {any[]} all plates @param {(p: number[]) => number} U along the side
 */
function boardJoints(b, F, all, U) {
  // the strip over the end rafters (verge.js) counts for the height only: the boards of the gable run on over it
  const list = all.filter((d) => !d.strip), zs = list.map((d) => { const z = [...d.bottom, ...d.top].map((v) => v[2]); return [Math.min(...z), Math.max(...z)]; }), top = Math.max(...all.flatMap((d) => [...d.bottom, ...d.top].map((v) => v[2]))), out = [];
  // a foot over (nearly) the whole width there, not the piece over a gable window
  const wide = (list2) => list2.reduce((a, d) => { const u = [...d.bottom, ...d.top].map(U); return a + Math.max(...u) - Math.min(...u); }, 0);
  const feet = [...new Set(zs.map((z) => Math.round(z[0])))].sort((p, q) => p - q).filter((z) => wide(list.filter((_, i) => Math.abs(zs[i][0] - z) < 2)) > 0.8 * wide(list.filter((_, i) => zs[i][0] < z + 2 && zs[i][1] > z + 2)));
  let from = feet[0];
  while (top - from > F.joint.board_max_mm) {
    const next = feet.filter((z) => z > from + 600 && z - from <= F.joint.board_max_mm).pop();
    if (next == null) { b.message('info', `Cladding: a side of ${Math.round(top - from)} mm high needs a level joint in the boards (at most ${F.joint.board_max_mm} mm long), with a drip flashing; place it on site between two nailing battens.`, 'cladding.joint'); break; }
    out.push(next); from = next;
  }
  return out;
}

/** The drip flashing (*droppbleck*) over the top of the lower boards along the foot of one plate. */
function flashing(b, F, { uz, P, n, z }) {
  const foot = uz.filter((p) => p[1] < z + 2).map((p) => p[0]), a = Math.min(...foot), c = Math.max(...foot);
  if (c - a < 50) return;
  b.shape({ name: 'Drip flashing in the cladding (droppbleck)', role: ROLE.facadeFlashing, poly: [[a, z], [c, z], [c, z + F.joint.gap_mm], [a, z + F.joint.gap_mm]].map(P), n, axis: P([1, 0]).map((v, i) => v - P([0, 0])[i]), t: F.joint.out_mm, colour: '#4a4f54', layer: 'cladding' });
  b.quantity('facade_flashing', (c - a) / 1000, 'over the level joints in the cladding, up behind the boards above');
}

/** The battens behind the cladding of gables, raised eaves and dormers, as shapes: their amount is counted with that part. */
function hiddenBattens(b, F, { uz, base, P, n, level }) {
  const [t, w] = F.nailer.split('x').map(Number), board = 22, k = level ? 1 : 0, all = uz.map((p) => p[k]), lo = Math.min(...all), hi = Math.max(...all), start = level ? base + F.end_mm : lo + w / 2;
  const rows = [];
  for (let x = start; x < hi - 40; x += F.nailer_spacing_mm) if (x > lo + 30) rows.push(x);
  if (level && hi - (rows.at(-1) ?? lo) > 2 * F.end_mm + w) rows.push(hi - F.end_mm);
  for (const x of rows) {
    const e = level ? [0, 1] : [1, 0], q = clip(clip(uz, e.map((v) => -v), -(x - w / 2)), e, x + w / 2);
    if (q.length < 3 || Math.max(...q.map((p) => p[1 - k])) - Math.min(...q.map((p) => p[1 - k])) < 150) continue;
    b.shape({ name: 'Cavity batten', role: ROLE.cavityBatten, poly: q.map((p) => P(p, board + t)), n, axis: level ? P([1, 0], 0).map((v, i) => v - P([0, 0], 0)[i]) : [0, 0, 1], t, colour: '#d9bd85', layer: 'framing' });
  }
}

/** The joints between lying boards on one plate, as thin lines. */
function lyingJoints(b, F, { uz, near, P, n, falu }) {
  const zs = uz.map((p) => p[1]), z1 = Math.max(...zs);
  for (let z = Math.ceil(Math.min(...zs) / F.lying_cover_mm) * F.lying_cover_mm; z < z1; z += F.lying_cover_mm) {
    const q = clip(clip(uz, [0, -1], -z), [0, 1], z + 6);
    if (q.length < 3) continue;
    const a = Math.min(...q.map((p) => p[0])), c = Math.max(...q.map((p) => p[0]));
    let spans = [[a, c]];
    for (const x of near) if (z + 6 > x.z0 && z < x.z1) spans = spans.flatMap(([s, e]) => (s < x.u1 && e > x.u0 ? [[s, x.u0], [x.u1, e]] : [[s, e]]));
    for (const [s, e] of spans) if (e - s > 20) b.shape({ name: 'Joint between lying boards', role: ROLE.coverBatten, poly: [[s, z], [e, z], [e, z + 6], [s, z + 6]].map(P), n, axis: P([1, 0]).map((v, i) => v - P([0, 0])[i]), t: 1, colour: falu ? '#5e2015' : '#8f7c56', layer: 'cladding' });
  }
}

/**
 * The amounts of standing boards with cover battens: the area of the walls by what a bottom board covers, a batten over every
 * joint; the boards under boxed eaves stay what they are. After the paint (it counts the area). @param {any} h @param {any} finish roof.eavesFinish
 */
export function facadeAmounts(h, finish) {
  if (claddingKind(h.project) !== 'battens') return;
  const { b } = h, F = h.rules.framing.facade, soffit = (finish?.boxed ? finish.m2 : 0) + (h.floor?.soffitM2 ?? 0);   // and under an overhang (overhang.js)
  let m2 = 0;
  for (const [id, to] of [['cladding_panel_22x120', 'cladding_board_22x120'], ['cladding_sawn_22x120', 'cladding_board_sawn_22x120']]) {
    const q = b.quantities.get(id);
    if (!q) continue;
    const keep = id.includes('panel') ? Math.min(soffit, q.amount) : 0, A = q.amount - keep;
    if (keep) q.amount = keep; else b.quantities.delete(id);
    if (A > 0.01) { b.quantity(to, A, 'bottom boards of the walls and gables, standing'); m2 += A; }
  }
  if (m2) b.quantity(h.project.building.paint === 'falu' ? 'cover_batten_sawn_22x45' : 'cover_batten_22x45', (m2 * 1000) / (F.board_mm + F.gap_mm), `over every joint of the bottom boards, ${F.overlap_mm} mm on both`);
}
