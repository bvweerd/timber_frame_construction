// The parts of an intermediate floor (*mellanbjälklag*) sized by storey.js: rim joists, joists, headers and trimmers of the
// stairs opening, squash blocks under posts, the floor board, the ceiling below and the insulation.
import { crossPlate } from './crossplate.js';
import { rimBlocks } from './rimblocks.js';
import { storeyCeiling } from './floorceiling.js';
import { hanger } from './connections.js';
import { rectangles } from './slab.js';
import { floorBoardOf } from './heatedfloors.js';
import { subtract } from './layers.js';
import { norm, grow } from '../../core/geometry.js';
import { percentOf } from '../../core/rounding.js';
import { wallAlong } from './crawl.js';
import { buildStairs } from './stairs.js';
import { doorsAtStairs } from './stairdoors.js';
import { ROLE } from '../../core/roles.js';
import { refOf } from './plan.js';
import { offPlate, gapAt, around, aroundA, ends, eavesMembers, positions, tails, dormerAt, packsOf, FLOOR } from './floorgeom.js';
import { HOLD, placePlate, share } from './nailplates.js';
import { planks, plyJoint, plyScrewsAt, strips } from './headerpack.js';
import { soffit, reportCantilevers } from './overhang.js';
import { setbackBlocking } from './setback.js';
import { floorPostParts } from './freeposts.js';
import { beamParts } from './floorbeam.js';
import { denseUnderWet } from './wetfloor.js';
import { buildLookouts } from './lookout.js';


/** Build the intermediate floor: rim joists, joists, the stairs opening, boards, sound insulation, the ceiling below. */
export function buildFloor(h, fl, hU) {
  const { b } = h;
  b.begin('Intermediate floor', `joists ${fl.plies > 1 ? `${fl.plies} × ` : ''}45 × ${fl.depth} c/c ${fl.spacing}, chipboard ${fl.board}`);
  fl.cuts = [...squashBlocks(h, fl, hU), ...floorPostParts(h, fl)];
  const st = fl.stairs;
  if (st) for (const k of fl.cuts) if (k.a1 > st.sa0 - st.nt * 45 - 5 && k.a0 < st.sa1 + st.nt * 45 + 5 && k.c1 > st.cs - 1 && k.c0 < st.ce + 1) h.b.message('error', 'Stairs opening: its trimmers run into the squash blocks under a post of the ridge beam; move the opening clear of the post.', 'storey.stairs');
  fl.cuts.push(...beamParts(h, fl));
  rims(h, fl);
  for (const g of fl.groups) joists(h, fl, g);
  if (fl.over && !fl.tie) for (const g of fl.groups) eavesBlocking(h, fl, g, [0, 1].filter((k) => (g.over ?? fl.over)[k] > 0));
  if (fl.setback) setbackBlocking(h, fl);
  if (fl.look) buildLookouts(h, fl);
  if (fl.stairs) opening(h, fl, fl.stairs);
  rimBlocks(h, fl, hU);
  if (fl.stairs) { fl.flight = buildStairs(h, fl, hU); doorsAtStairs(h, hU, fl.flight, fl.stairs.rect); }
  surfaces(h, fl);
  if (fl.over) soffit(h, fl);
  b.end();
  if (fl.over) reportCantilevers(h, fl);
  if (!fl.attic) for (const [i, g] of fl.groups.entries()) b.strengthResult('beam', `Floor joists of the upper storey, band ${i + 1}`, g.joist, `${fl.plies > 1 ? `${fl.plies} × ` : ''}45 × ${fl.depth} ${g.joist.cls} c/c ${fl.spacing}, spans ${g.sup.slice(1).map((c, k) => Math.round(c - g.sup[k])).join(' + ')} mm`, FLOOR);
}

/**
 * Under a post of the ridge beam on an upper exterior wall the floor zone gets squash blocks (short studs, grain
 * vertical) over the depth of the frame, so the post load reaches the studs below without crushing the rim joist
 * across its grain; the rim joist and the edge joist stop at them (they lie on the top plate). Returns the cut-outs.
 */
function squashBlocks(h, fl, hU) {
  const { b } = h, { F } = fl, cuts = [];
  for (const w of h.walls.filter((x) => x.posts?.some((p) => p.fromAbove))) {
    const t = refOf(w).t, v0 = w.exterior ? 0 : -t / 2;
    for (const p of w.posts.filter((x) => x.fromAbove)) {
      const u0 = p.u - p.half, u1 = p.u + p.half, n = Math.round((u1 - u0) / 45);
      const G = (u, v) => [w.a[0] + w.u[0] * u + w.v[0] * v, w.a[1] + w.u[1] * u + w.v[1] * v];
      const pts = [G(u0, v0), G(u1, v0 + t)].map(F.ac);
      cuts.push({ a0: Math.min(pts[0][0], pts[1][0]), a1: Math.max(pts[0][0], pts[1][0]), c0: Math.min(pts[0][1], pts[1][1]), c1: Math.max(pts[0][1], pts[1][1]), inner: !w.exterior });
      const plate = crossPlate(h, hU, w, p), zT = fl.z0 + fl.depth - (plate?.t ?? 0), m = G(p.u, v0 + t / 2);
      if (plate) b.hardware({ id: `bearing_plate_cross_${plate.t}`, pos: [m[0], m[1], zT], n: [0, 0, 1], axis: [w.u[0], w.u[1], 0], size: [plate.along, plate.across, plate.t], label: `steel plate ${Math.round(plate.along)} × ${Math.round(plate.across)} × ${plate.t} mm`, note: `on the squash blocks under the post of wall ${p.fromAbove}, S235, ${Math.round(plate.along)} × ${Math.round(plate.across)} × ${plate.t} mm` });
      for (let k = 0; k < n; k++) {
        const ua = u0 + k * 45, A0 = G(ua, v0), A1 = G(ua + 45, v0 + t);
        const lo = [Math.min(A0[0], A1[0]), Math.min(A0[1], A1[1]), fl.z0], hi = [Math.max(A0[0], A1[0]), Math.max(A0[1], A1[1]), zT];
        b.box({ name: 'Squash block', role: ROLE.squashBlock, section: `45x${t}`, min: lo, max: hi, groups: ['structural'], origin: 'rule:storey.squashBlock', element: `storey/squash/${w.id}/${Math.round(p.u)}/${k}`, note: `under the ridge post on wall ${p.fromAbove}: grain vertical, carries the post through the floor onto wall ${w.id}` });
        const c = G(ua + 22.5, v0 + t - 1);
        b.screw({ pos: [c[0], c[1], fl.z0 + 40], dir: norm([-w.v[0] * 0.6, -w.v[1] * 0.6, -0.8]), through: 50, receive: 45, penetration: 35, type: 'structural_screw_5', label: 'squash block – top plate (toe screw)' });
      }
    }
  }
  return cuts;
}

/** Rim joists on the top plates along the outline, joined anywhere (they lie on the plate); toe-screwed to it. */
function rims(h, fl) {
  const { b } = h, { F } = fl, P = fl.Pout ?? fl.P, n = P.length, z0 = fl.z0, hj = fl.depth, maxL = b.cat.maxLengthOf('structural', `45x${hj}`) - 2 * b.cat.endTrim - b.cat.kerf;   // a piece with its end trims fits the stock length
  const pts = P, area = P.reduce((s, p, i) => s + p[0] * P[(i + 1) % n][1] - P[(i + 1) % n][0] * p[1], 0), ccw = area > 0;
  const turn = (k, P = pts) => { const n = P.length, a = P[(k + n - 1) % n], m = P[k % n], c = P[(k + 1) % n]; return ((m[0] - a[0]) * (c[1] - m[1]) - (m[1] - a[1]) * (c[0] - m[0])) * (ccw ? 1 : -1) > 0; };
  for (let i = 0; i < n; i++) {
    const p = P[i], q = P[(i + 1) % n], across = Math.abs(p[1] - q[1]) < 1, L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    // the rim on the ends of the cantilevers of an overhang (overhang.js): on no wall, screwed into every joist end
    // and the rim on the tips of the lookout joists over a gable (lookout.js)
    const free = across ? !fl.P.some((x) => Math.abs(x[1] - p[1]) < 1) : !!fl.look && !fl.P.some((x) => Math.abs(x[0] - p[0]) < 1);
    if (across && fl.tie) continue;                 // under a tie roof: eaves blocking between the joists instead
    const d = [Math.sign(q[0] - p[0]), Math.sign(q[1] - p[1])], inw = ccw ? [-d[1], d[0]] : [d[1], -d[0]];
    // rims across c run through the corners; the others stop short of an outer corner and run into an inner one
    const s0 = across || fl.tie ? 0 : turn(i) ? 45 : -45, s1 = across || fl.tie ? 0 : turn((i + 1) % n) ? 45 : -45, len = L - s0 - s1, pieces = Math.max(1, Math.ceil(len / maxL));
    const at = (u, v) => [p[0] + d[0] * u + inw[0] * v, p[1] + d[1] * u + inw[1] * v];
    const spans = [];
    for (let k = 0; k < pieces; k++) {
      const u0 = s0 + (k * len) / pieces, u1 = s0 + ((k + 1) * len) / pieces;
      if (across) {
        // across c (the joists end on it): around the squash blocks too (a runs with u or against it)
        const ca = at(u0, 0)[0], cb = at(u1, 0)[0], cc = Math.min(at(u0, 0)[1], at(u0, 45)[1]);
        for (const [x, y] of aroundA(fl.cuts ?? [], cc, 45, Math.min(ca, cb), Math.max(ca, cb))) spans.push(ca < cb ? [u0 + (x - ca), u0 + (y - ca)] : [u0 + (ca - y), u0 + (ca - x)]);
        continue;
      }
      // along c: around the squash blocks (c runs with u or against it)
      const ca = at(u0, 0)[1], cb = at(u1, 0)[1], aa = Math.min(at(u0, 0)[0], at(u0, 45)[0]);
      for (const [x, y] of around(fl.cuts ?? [], aa, 45, Math.min(ca, cb), Math.max(ca, cb))) spans.push(ca < cb ? [u0 + (x - ca), u0 + (y - ca)] : [u0 + (ca - y), u0 + (ca - x)]);
    }
    for (const [k, [u0, u1]] of spans.entries()) {
      const c0 = at(u0, 0), c1 = at(u1, 45), lo = F.xy(Math.min(c0[0], c1[0]), Math.min(c0[1], c1[1]), z0), hi = F.xy(Math.max(c0[0], c1[0]), Math.max(c0[1], c1[1]), z0 + hj);
      const ov = !free && !across && fl.over ? ', running on past the wall below as the edge of the overhang, screwed to the joist beside it every 300' : '';
      b.box({ name: 'Rim joist', role: ROLE.rimJoist, section: `45x${hj}`, min: lo.map((x, j) => Math.min(x, hi[j])), max: lo.map((x, j) => Math.max(x, hi[j])), groups: ['structural'], origin: 'rule:storey.rim', element: `storey/rim/${i}/${k}`, note: free ? 'on the ends of the cantilevered joists of the overhang, outside face in the wall line of the upper storey; carries its exterior wall' : `on the top plate, outside face in the wall line${ov}; mineral wool on its inside, the vapour barrier lapped around it` });
      if (free) continue;
      // not over an overhang: where a wall of the plan runs under the rim (clear of its outer corners; at an inner one the plate of the other wall goes on)
      const onPlate = (a, c) => fl.P.some((x, j) => {
        const y = fl.P[(j + 1) % fl.P.length], k = across ? 1 : 0, v = [a, c][1 - k], e = Math.sign(y[1 - k] - x[1 - k]), clear = (i) => (turn(i, fl.P) ? 40 : -40);
        return Math.abs(x[k] - y[k]) < 1 && Math.abs(x[k] - [a, c][k]) < 60 && (v - x[1 - k]) * e > clear(j) && (y[1 - k] - v) * e > clear(j + 1);
      });
      for (const u of u1 - u0 < 400 ? [(u0 + u1) / 2] : Array.from({ length: Math.floor((u1 - u0 - 250) / 600) + 1 }, (_, j) => u0 + 150 + j * 600)) {
        const [a, c] = at(u, 45);
        if (!onPlate(a, c) || (fl.look && (a < Math.min(...fl.P.map((x) => x[0])) + 40 || a > Math.max(...fl.P.map((x) => x[0])) - 40))) continue;
        b.screw({ pos: F.xy(a, c, z0 + 40), dir: norm(F.xy(-inw[0] * 0.25, -inw[1] * 0.25, -0.97)), through: 41, receive: 45, penetration: 35, type: 'structural_screw_5', label: 'rim joist – top plate (toe screws)' });
      }
    }
  }
}

/** What positions() could not solve beside a thick exterior wall (storey.js offPlates): a joist without a plate under it, joists further apart than calculated. */
function onPlatesCheck(b, fl, g, pos) {
  const wide = 45 * (fl.plies - 1), out = Math.max(0, ...(g.offPlate ?? []).map((z) => (z ? gapAt(pos, z) + wide : 0))), n = pos.filter((a) => offPlate(g, a, 0) || offPlate(g, a, 1)).length;
  if (n) b.message('warning', `Floor of the upper storey: joists beside a thick exterior wall that lie on neither its frame nor the top plate of the interior wall: ${n}; run the top plate on to the frame there, or block them up.`, 'strength.floor');
  const lone = fl.plies > 1 ? packsOf(pos).filter(([, w]) => w < 45 * fl.plies).length : 0;
  if (lone) b.message('info', `Floor of the upper storey: joists with no room for all their plies, beside a pack that shares their load: ${lone}.`, 'strength.floor');
  // the joist beside the gap carries half of it and half the ordinary spacing
  const u = ((g.joist.result?.utilisation ?? 0) * (out + fl.spacing)) / 2 / fl.spacing;
  if (out > fl.spacing + 1) b.message(u > 1 ? 'warning' : 'info', `Floor of the upper storey: beside a thick exterior wall two joists lie ${Math.round(out)} mm apart instead of c/c ${fl.spacing} (between them there is no plate to lie on); each then carries ${percentOf(u)} % of what it can.`, 'strength.floor');
}

/** Joists of one band: a piece per span, butt joint over a carrying wall with a nailing plate each side. */
export function joists(h, fl, g) {
  if (fl.attic) { eavesBlocking(h, fl, g); return; }              // the bottom chords of the trusses are the joists (attictruss.js)
  const { b } = h, { F } = fl, zU = fl.z0, hj = fl.depth, st = fl.stairs?.g === g ? fl.stairs : null, n = g.sup.length - 1;
  const maxL = b.cat.maxLengthOf('structural', `45x${hj}`) - 2 * b.cat.endTrim - b.cat.kerf;
  const lay = (/** @type {number} */ a, /** @type {number} */ k, joint = k > 0, inner = false) => {
    // in the bay of the stairs opening the trimmers and tail joists replace the joists that would cross it
    if (st && k === st.k && a + 45 > st.sa0 - st.nt * 45 - 5 && a < st.sa1 + st.nt * 45 + 5) return;
    // under a dormer the joist stops at the floor header in the facade (its rafter is cut at the upper header)
    const d0 = k === 0 && dormerAt(fl, g, a, 0), d1 = k === n - 1 && dormerAt(fl, g, a, 1);
    // a joist added under a wet room spans its bay only, from support to support (never out over an overhang)
    const out0 = inner && (g.over ?? fl.over)?.[0] > 0, out1 = inner && (g.over ?? fl.over)?.[1] > 0;
    const c0 = d0 ? g.c0 + headerOf(h.b.cat, d0).width : k === 0 && !out0 ? ends(fl, g)[0] : g.sup[k], c1 = d1 ? g.c1 - headerOf(h.b.cat, d1).width : k === n - 1 && !out1 ? ends(fl, g)[1] : g.sup[k + 1];
    // an edge joist on the top plate of a wall below stops at the squash blocks under a post
    // a span longer than a stock length (rejected in sizeFloor: it needs a support) is drawn in stock-length pieces
    const split = ([x, y]) => { const m = g.fits ? 1 : Math.ceil((y - x) / maxL); return Array.from({ length: m }, (_, j) => [x + ((y - x) * j) / m, x + ((y - x) * (j + 1)) / m, [j === 0 && x !== c0, j === m - 1 && y !== c1]]); };
    for (const [i, [x, y, plate]] of around(fl.cuts ?? [], a, 45, c0, c1).filter(([x, y]) => y - x >= 45).flatMap(split).entries()) piece(h, fl, g, a, x, y, { first: !out0 && k === 0 && x === c0 && !d0, last: !out1 && k === n - 1 && y === c1 && !d1, name: 'Floor joist', role: ROLE.joist, element: `storey/joist/${Math.round(a)}/${k}${i ? `/${i}` : ''}`, plate, hangers: [...(d0 && x === c0 ? [1] : []), ...(d1 && y === c1 ? [-1] : [])] });
    if (joint && !flushAt(fl, a, g.sup[k])) for (const side of [0, 1]) for (const z of fl.plates?.splice.at ?? [Math.max(hj / 2, Math.min(hj - 50, 130))]) placePlate(b, { pos: F.xy(a + side * 45, g.sup[k], zU + z), n: F.xy(side ? 1 : -1, 0, 0), axis: F.xy(0, 1, 0), nails: fl.plates ? share(fl.plates.splice.nails, 2 * fl.plates.splice.n, side) : HOLD, note: fl.tie ? 'butt joint of the floor joists over the carrying wall (the joist is a tie: plates checked in tension)' : 'butt joint of the floor joists over the carrying wall' });
  };
  const pos = positions(fl, g);
  onPlatesCheck(b, fl, g, pos);
  for (const a of pos) for (let k = 0; k < n; k++) lay(a, k);
  // closer under a tiled wet room upstairs where GVK 5.1.1 asks it (wetfloor.js)
  const extra = g.extra = Array.from({ length: n }, (_, k) => denseUnderWet(h, fl, g, k, pos, (a) => offPlate(g, a, 0) || offPlate(g, a, 1)));
  for (let k = 0; k < n; k++) for (const a of extra[k]) lay(a, k, k > 0 && extra[k - 1].includes(a), true);
  if (fl.tie) eavesBlocking(h, fl, g);
  for (const d of fl.tie ? fl.dormers ?? [] : []) if (!d.sb && d.aL >= g.a0 && d.aR <= g.a1) floorHeader(h, fl, g, d);
}

/** The planks of the floor header under dormer d, as many as its calculation gave (dormer.js). */
const headerOf = (cat, d, hj = 220) => d.calc?.tr?.floor?.pack ?? planks(cat, 2, hj);

/**
 * Under a dormer: the floor header in the facade between the trimmer joists, two planks or more on the top plate of the wall
 * below; the joists under the dormer end on it in joist hangers, a nailing plate over and under each joint (the joist
 * pulls on it: the rafter on its other end pushes it out), into the trimmer joists in hangers (dormer.js checks it).
 */
function floorHeader(h, fl, g, d) {
  const { b } = h, { F } = fl, z0 = fl.z0, hj = fl.depth, side = d.sd < 0 ? 0 : 1, a0 = d.aL + 45, a1 = d.aR - 45;
  const HP = headerOf(h.b.cat, d, hj), wh = HP.width, cIn = side ? g.c1 - wh : g.c0 + wh, cOf = (x) => (side ? g.c1 - x : g.c0 + x);
  for (const [j, [w0, w1]] of strips(HP).entries()) {
    const lo = F.xy(a0, cOf(w0), z0), hi = F.xy(a1, cOf(w1), z0 + hj);
    b.box({ name: 'Floor header (dormer)', role: ROLE.dormerFloorHeader, section: HP.section, ...(HP.rip ? { rip: hj } : {}), min: lo.map((x, k) => Math.min(x, hi[k])), max: lo.map((x, k) => Math.max(x, hi[k])), groups: HP.groups, origin: 'rule:storey.dormerHeader', element: `storey/dormerHeader/${d.id}/${j}`, note: `${HP.glulam ? `${HP.text}${HP.rip ? `, planed to ${hj} mm` : ''}` : `${HP.n} × 45 screwed together`}, in joist hangers on the trimmer joists; ties the joists under dormer ${d.id} to the trimmers` });
    for (const [a, dir] of [[d.aL - 45, 1], [d.aR + 45, -1]]) b.screw({ pos: F.xy(a, cOf((w0 + w1) / 2), z0 + hj / 2), dir: F.xy(dir, 0, 0), through: 90, receive: 400, penetration: 50, type: 'structural_screw_8', label: 'trimmer joist – floor header (through the trimmer)' });
  }
  plyScrewsAt(HP, d.calc?.tr?.floor?.join, a0, a1, (a, face, o) => b.screw({ ...o, pos: F.xy(a, cOf(face ? wh : 0), z0 + hj / 2), dir: F.xy(0, (side ? -1 : 1) * (face ? -1 : 1), 0), label: 'floor header – planks together' }));
  for (const a of [a0, a1]) hanger(h, { plies: HP.plies, depth: hj, F: 0, H: (d.calc?.hdr.Ph ?? 0) / 1000, duration: h.rules.structure.snow.duration, what: 'floor header in the facade under a dormer', pos: F.xy(a, cOf(wh / 2), z0 + hj / 2), n: F.xy(a === a0 ? 1 : -1, 0, 0), axis: F.xy(0, 1, 0), size: [wh + 20, hj - 20, 2], note: 'floor header in the trimmer joist' });
  for (const a of positions(fl, g).filter((x) => dormerAt(fl, g, x, side) === d)) {
    hanger(h, { plies: 1, depth: hj, F: joistEnd(g, g.L), duration: h.rules.structure.imposed.floor.duration, what: 'joist on the floor header under a dormer', pos: F.xy(a + 22.5, cIn, z0 + hj / 2), n: F.xy(0, side ? -1 : 1, 0), axis: F.xy(1, 0, 0), size: [65, hj - 20, 2], note: 'joist under the dormer in the floor header' });
    for (const [z, nz] of [[z0 + hj, 1], [z0, -1]]) placePlate(b, { pos: F.xy(a + 22.5, cIn, z), n: [0, 0, nz], axis: F.xy(0, 1, 0), nails: d.calc?.end.nails ?? HOLD, long: d.calc?.end.long, note: 'over the joint of joist and floor header (tension: the joist is a tie)' });
    b.screw({ pos: F.xy(a + 22.5, cOf(0), z0 + hj / 2), dir: F.xy(0, side ? -1 : 1, 0), through: wh, receive: 300, penetration: 80, type: 'structural_screw_8', label: 'floor header – joist (through the header)' });
  }
}

/**
 * Under a tie roof the joists run through the wall line: blocking between them on the top plate of each eaves wall
 * instead of the rim joist (it closes the floor zone and holds the joists upright); under an overhang (overhang.js)
 * the same on the wall the joists cantilever over.
 */
function eavesBlocking(h, fl, g, sides = [0, 1]) {
  const { b } = h, { F } = fl, z0 = fl.z0, hj = fl.depth;
  const note = fl.over ? 'between the cantilevered joists on the top plate of the wall under the overhang (closes the floor zone, holds the joists upright where they lever)' : 'between the joists on the top plate of the eaves wall (the joists run on as ties of the rafters)';
  for (const [side, c] of [[0, g.c0], [1, g.c1 - 45]].filter(([k]) => sides.includes(k))) {
    // the edge joists along the plan here; at a step of the roof strips (no edge joist at this wall) the blocking ends free
    const e0 = wallAlong(fl.P, g.a0, c, c + 45), e1 = wallAlong(fl.P, g.a1, c, c + 45);
    const xs = eavesMembers(fl, g, side), st = fl.stairs?.g === g && fl.stairs.k === (side ? g.sup.length - 2 : 0) ? fl.stairs : null;
    const dm = (fl.dormers ?? []).filter((d) => !d.sb && (d.sd < 0 ? 0 : 1) === side && d.aL >= g.a0 && d.aR <= g.a1).map((d) => [d.aL - 45, d.aR + 45]);
    const occ = [[g.a0 - 1, g.a0 + (e0 ? 45 : 0)], ...dm, ...xs.map((a) => [a, a + 45 * (st && (Math.abs(a - (st.sa0 - st.nt * 45)) < 1 || Math.abs(a - st.sa1) < 1) ? st.nt : 1)]), [g.a1 - (e1 ? 45 : 0), g.a1 + 1]].sort((p, q) => p[0] - q[0]);
    for (let i = 0, top = -Infinity; i + 1 < occ.length; i++) {
      top = Math.max(top, occ[i][1]);
      const a0 = top, a1 = occ[i + 1][0];
      if (a1 - a0 < 50) continue;
      const lo = F.xy(a0, c, z0), hi = F.xy(a1, c + 45, z0 + hj);
      b.box({ name: 'Eaves blocking', role: ROLE.eavesBlocking, section: `45x${hj}`, min: lo.map((x, j) => Math.min(x, hi[j])), max: lo.map((x, j) => Math.max(x, hi[j])), groups: ['structural'], origin: 'rule:storey.eavesBlocking', element: `storey/blocking/${side}/${Math.round(a0)}`, note });
      for (const [x, d] of [[a0, 1], [a1, -1]]) if ((e0 || x > g.a0 + 1) && (e1 || x < g.a1 - 1)) b.screw({ pos: F.xy(x - d * 45, c + 22.5, z0 + hj / 2), dir: F.xy(d, 0, 0), through: 45, receive: a1 - a0, penetration: 60, type: 'structural_screw_6', label: 'joist – eaves blocking (through the joist)', pair: true });
    }
  }
}

/** The beam hidden in the floor that a joist of n plies at a ends against at c. */
const flushAt = (fl, a, c, n = 1) => (fl.flush ?? []).find((f) => Math.abs(f.c - c) < 1 && a >= f.a0 - 1 && a + 45 * n <= f.a1 + 1);

/** One joist piece from c0 to c1 at a, with its screws: through the rim into an end, toe screws into the plate. */
function piece(h, fl, g, a, c0, c1, { first, last, name, role, element, n = 1, section = undefined, hangers = [], plate = [false, false], R = 0 }) {
  const { b } = h, { F } = fl, zU = fl.z0, hj = fl.depth, zJ = zU + hj;
  // against a beam hidden in the floor (floorbeam.js) an end hangs in a joist hanger on its face
  for (const [end, sgn] of [[c0, 1], [c1, -1]]) {
    const f = flushAt(fl, a, end, n); if (!f) continue;
    const c = end + sgn * f.half; hangers = [...hangers, sgn];
    if (sgn > 0) c0 = c; else c1 = c;
    hanger(h, { plies: n, depth: hj, F: Math.max(R, joistEnd(g, g.L)), duration: h.rules.structure.imposed.floor.duration, what: n > 1 ? 'trimmer joist on the beam in the floor' : 'joist on the beam in the floor', pos: F.xy(a + 22.5 * n, c, zU + hj / 2), n: F.xy(0, sgn, 0), axis: F.xy(1, 0, 0), size: [45 * n + 20, hj - 20, 2], note: 'joist in the beam hidden in the floor' });
  }
  const lo = F.xy(a, c0, zU), hi = F.xy(a + 45 * n, c1, zJ);
  // under a tie roof the end past the wall (or past the overhang) is cut along the underside of the rafter foot (the heel)
  const ov = g.over ?? fl.over ?? [0, 0], heel = [fl.tie && first && c0 < g.c0 - 1, fl.tie && last && c1 > g.c1 + 1];
  for (let i = 0; i < n; i++) {
    const l2 = F.xy(a + 45 * i, c0, zU), h2 = F.xy(a + 45 * (i + 1), c1, zJ);
    const note = [n > 1 ? `${n} × 45 screwed together every 300` : '', heel.some(Boolean) ? 'end past the wall cut along the rafter foot (heel), a nailing plate each side' : ''].filter(Boolean).join('; ') || undefined;
    if (heel.some(Boolean)) b.part({ name, role, section: section ?? `45x${hj}`, poly: [[c0, zU], [c1, zU], [heel[1] ? g.c1 + ov[1] : c1, zJ], [heel[0] ? g.c0 - ov[0] : c0, zJ]].map(([c, z]) => F.xy(a + 45 * i, c, z)), n: F.xy(1, 0, 0), axis: F.xy(0, 1, 0), length: c1 - c0, groups: ['structural'], origin: 'rule:storey.joist', element: `${element}/${i}`, note });
    else b.box({ name, role, section: section ?? `45x${hj}`, min: l2.map((x, j) => Math.min(x, h2[j])), max: l2.map((x, j) => Math.max(x, h2[j])), groups: ['structural'], origin: 'rule:storey.joist', element: `${element}/${i}`, note });
    if (i > 0) for (let c = (heel[0] ? g.c0 : c0) + 150; c < (heel[1] ? g.c1 : c1) - 100; c += 300) b.screw({ pos: F.xy(a + 45 * (i + 1), c, zU + hj / 2), dir: F.xy(-1, 0, 0), through: 45, receive: 45, penetration: 35, type: 'structural_screw_5', label: `${name.toLowerCase()} – ${n} × 45 together` });
  }
  void lo; void hi;
  for (const [end, cc, dir] of [[first, ends(fl, g)[0] - 45, 1], [last, ends(fl, g)[1] + 45, -1]]) if (end && !fl.tie) for (let i = 0; i < n; i++) b.screw({ pos: F.xy(a + 45 * i + 22.5, cc, zU + hj / 2), dir: F.xy(0, dir, 0), through: 45, receive: 300, penetration: 80, type: 'structural_screw_6', label: 'rim joist – floor joist', pair: true });
  // toe screws into the top plate under each bearing end (not into a joist hanger)
  const [s0, s1] = ends(fl, g), bear = (c) => (Math.abs(c - s0) < 1 ? g.c0 + (fl.tie ? 40 : 85) : Math.abs(c - s1) < 1 ? g.c1 - (fl.tie ? 40 : 85) : null);
  for (const [cc, sgn, onPlate] of [[c0, 1, plate[0]], [c1, -1, plate[1]]]) {
    if (hangers.includes(sgn)) continue;
    const inner = g.sup.slice(1, -1).some((s) => Math.abs(s - cc) < 1), c = onPlate ? cc + sgn * 40 : bear(cc) ?? (inner ? cc + sgn * 20 : null);
    if (c == null) continue;
    b.screw({ pos: F.xy(a + 45 * n - 1, c, zU + 35), dir: norm(F.xy(-0.35, 0, -0.94)), through: 37, receive: 200, penetration: 40, type: 'structural_screw_5', label: `${name.toLowerCase()} – top plate (toe screw)` });
  }
}

/** The end reaction (kN, design) of a floor joist over a span (mm). */
const joistEnd = (g, L) => ((g.joist.load?.uls ?? 0) * L) / 2000;

/** The stairs opening: trimmers along it, headers across it in joist hangers, tail joists to the supports. */
export function opening(h, fl, st) {
  const { b } = h, { F } = fl, g = st.g, zU = fl.z0, hj = fl.depth, n = g.sup.length - 1;
  const first = st.k === 0, last = st.k === n - 1;
  // between attic trusses the tail joists stop on the top plate, behind the eaves blocking
  const c0 = first ? (fl.attic ? g.c0 + 45 : ends(fl, g)[0]) : st.cs, c1 = last ? (fl.attic ? g.c1 - 45 : ends(fl, g)[1]) : st.ce, plate = [!!fl.attic && first, !!fl.attic && last];
  const ta = [st.sa0 - st.nt * 45, st.sa1];
  if (!fl.attic) for (const [i, a] of ta.entries()) piece(h, fl, g, a, c0, c1, { first, last, name: 'Trimmer joist', role: ROLE.trimmerJoist, element: `storey/trimmer/${i}`, n: st.nt, R: st.trimmer.result?.reaction ?? 0 });
  // on the side of a wall (st.onWall) one 45 as the edge of the floor: it carries no tail joists
  const wall = st.onWall ?? [null, null], pack = st.pack ?? planks(b.cat, st.nh, hj), edge = planks(b.cat, 1, hj), of = (i) => (wall[i] ? edge : pack);
  const hc = [st.sc0 - of(0).width, st.sc1];
  for (const [i, c] of hc.entries()) {
    if (wall[i] && (fl.flush ?? []).some((f) => f.id === wall[i])) continue;   // the beam in the floor is the edge
    for (const [j, [w0, w1]] of strips(of(i)).entries()) {
      const lo = F.xy(st.sa0, c + w0, zU), hi = F.xy(st.sa1, c + w1, zU + hj);
      b.box({ name: wall[i] ? 'Edge header (opening on the wall)' : 'Header joist (växel)', role: wall[i] ? ROLE.edgeHeader : ROLE.headerJoist, section: of(i).section, ...(of(i).rip ? { rip: hj } : {}), min: lo.map((x, k) => Math.min(x, hi[k])), max: lo.map((x, k) => Math.max(x, hi[k])), groups: of(i).groups, origin: 'rule:storey.header', element: `storey/header/${i}/${j}`, note: wall[i] ? `the edge of the floor along wall ${wall[i]}, in joist hangers on the trimmers; the boards are screwed to it` : pack.glulam ? `${pack.text}${pack.rip ? `, planed to ${hj} mm` : ''}, in joist hangers on the trimmers` : `${pack.n} × 45 screwed together, in joist hangers on the trimmers` });
      // into the trimmers through their side (the hanger carries; the screws hold it in place)
      for (const [a, dir] of [[st.sa0 - st.nt * 45, 1], [st.sa1 + st.nt * 45, -1]]) b.screw({ pos: F.xy(a, c + (w0 + w1) / 2, zU + hj / 2), dir: F.xy(dir, 0, 0), through: 45 * st.nt, receive: 400, penetration: 50, type: 'structural_screw_8', label: 'trimmer – header (through the trimmer)' });
    }
    for (const a of [st.sa0, st.sa1]) hanger(h, { plies: wall[i] ? 1 : pack.plies, depth: hj, F: st.header.result?.reaction ?? 0, duration: h.rules.structure.imposed.floor.duration, what: 'header of the stairs opening on the trimmers', pos: F.xy(a, c + of(i).width / 2, zU + hj / 2), n: F.xy(a === st.sa0 ? 1 : -1, 0, 0), axis: F.xy(0, 1, 0), size: [of(i).width + 20, hj - 20, 2], note: 'header in the trimmer', ...(st.nt > 1 ? { second: { along: F.xy(0, i ? -1 : 1, 0) } } : {}) });
  }
  // the planks of a header screwed together, so each carries its share (and is pulled along by a rafter roof's thrust)
  const join = st.pack ? st.join : plyJoint(h, pack, { inner: st.header.load?.uls ?? 0, duration: h.rules.structure.imposed.floor.duration, name: 'stairs opening: headers' });
  for (const [i, c] of hc.entries()) if (!wall[i]) plyScrewsAt(pack, join, st.sa0, st.sa1, (a, face, o) => b.screw({ ...o, pos: F.xy(a, c + (face ? pack.width : 0), zU + hj / 2), dir: F.xy(0, face ? -1 : 1, 0), label: 'header – planks together' }));
  // the pull of the header's ends goes into the trimmers through plates over and under the corner (tieroof.js)
  if (st.pull) for (const [i, c] of hc.entries()) if (!wall[i]) for (const [a, dir] of [[st.sa0, 1], [st.sa1, -1]]) for (const [z, nz] of [[zU + hj, 1], [zU, -1]]) for (const [k, y] of st.pull.corner.at.entries()) placePlate(b, { pos: F.xy(a + 20 * dir, c + pack.width / 2 + y, z), n: [0, 0, nz], axis: F.xy(1, 0, 0), nails: share(st.pull.corner.nails, st.pull.corner.at.length, k), long: st.pull.corner.long, note: 'over the corner of the header and the trimmer (the pull of the rafter pairs along the trimmer)' });
  // tail joists from the supports to the headers, at the regular positions inside the opening's width
  for (const a of tails(fl, g, st)) {
    if (!wall[0]) piece(h, fl, g, a, c0, hc[0], { first: first && !fl.attic, last: false, plate: [plate[0], false], name: 'Tail joist', role: ROLE.tailJoist, element: `storey/tail/${Math.round(a)}/0`, hangers: [-1] });
    if (!wall[1]) piece(h, fl, g, a, hc[1] + pack.width, c1, { first: false, last: last && !fl.attic, plate: [false, plate[1]], name: 'Tail joist', role: ROLE.tailJoist, element: `storey/tail/${Math.round(a)}/1`, hangers: [1] });
    for (const c of [hc[0], hc[1] + pack.width].filter((x, i) => !wall[i])) {
      hanger(h, { plies: 1, depth: hj, F: joistEnd(g, c === hc[0] ? c - c0 : c1 - c), duration: h.rules.structure.imposed.floor.duration, what: 'tail joist on a header of the stairs opening', pos: F.xy(a + 22.5, c, zU + hj / 2), n: F.xy(0, c === hc[0] ? -1 : 1, 0), axis: F.xy(1, 0, 0), size: [65, hj - 20, 2], note: 'tail joist in the header', ...(pack.n > 1 ? { second: a + 22.5 + 200 > st.sa1 ? { along: F.xy(-1, 0, 0) } : {} } : {}) });   // the last one: its screws on the side away from the trimmer
      const dir = c === hc[0] ? 1 : -1;
      b.screw({ pos: F.xy(a + 22.5, c + dir * pack.width, zU + hj / 2), dir: F.xy(0, -dir, 0), through: pack.width, receive: 300, penetration: 80, type: 'structural_screw_8', label: 'header – tail joist (through the header)' });
      // the tail joist of a rafter pair pulls on its header with the thrust (tieroof.js)
      if (st.pull) for (const [z, nz] of [[zU + hj, 1], [zU, -1]]) placePlate(b, { pos: F.xy(a + 22.5, c, z), n: [0, 0, nz], axis: F.xy(0, 1, 0), nails: st.pull.end.nails, long: st.pull.end.long, note: 'over the joint of tail joist and header (tension: the joist is a tie)' });
    }
  }
}

/** Boards, sound insulation and the ceiling of the room below, as layers per rectangle minus the stairs opening. */
function surfaces(h, fl) {
  const { b, rules, outline } = h, C = rules.framing.house.storey, zU = fl.z0, hj = fl.depth;
  const hole = fl.stairs ? [[fl.stairs.rect[0], fl.stairs.rect[2], fl.stairs.rect[1], fl.stairs.rect[3]]] : [];
  const rects = rectangles(fl.outline ?? outline).flatMap(([x0, y0, x1, y1]) => subtract([x0, x1, y0, y1], hole));
  // under an overhang the sound insulation stays over the room below; the overhang gets thermal insulation (overhang.js)
  const quiet = fl.over ? rectangles(outline).flatMap(([x0, y0, x1, y1]) => subtract([x0, x1, y0, y1], hole)) : rects;
  const R = ([x0, x1, y0, y1], z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
  // the ceiling of the room below between the exterior walls, not over them
  const deep = Math.max(0, ...h.walls.filter((w) => w.exterior).flatMap((w) => w.layers.map((l) => l.q)));
  for (const [x0, y0, x1, y1] of rectangles(grow(outline, -deep))) for (const r of subtract([x0, x1, y0, y1], hole)) b.shape({ name: 'Ceiling below: plasterboard on battens', role: ROLE.ceiling, poly: R(r, zU - 28 - 13), n: [0, 0, 1], axis: [1, 0, 0], t: 13, colour: '#f2f2ee', layer: 'sheets' });
  for (const r of rects) b.shape({ name: `Floor chipboard ${fl.board}`, role: ROLE.floorSheet, poly: R(r, zU + hj), n: [0, 0, 1], axis: [1, 0, 0], t: fl.board, colour: '#d8c29a', layer: 'sheets' });
  for (const r of quiet) {
    b.shape({ name: `Sound insulation ${C.sound_insulation_mm} between the joists`, role: ROLE.insulation, poly: R(r, zU), n: [0, 0, 1], axis: [1, 0, 0], t: C.sound_insulation_mm, colour: '#f3d36b', layer: 'insulation', opacity: 0.25 });
  }
  const area = (rs) => rs.reduce((s, [x0, x1, y0, y1]) => s + (x1 - x0) * (y1 - y0), 0) / 1e6, A = area(quiet);
  // a smaller upper storey (setback.js): the ceiling below covers the strip under the lean-to too
  const Ac = fl.setback ? area(rectangles(outline).flatMap(([x0, y0, x1, y1]) => subtract([x0, x1, y0, y1], hole))) : A;
  b.quantity(floorBoardOf(h, 1), area(rects), 'intermediate floor, glued in the joints and to the joists, screwed');
  b.quantity(`mineral_wool_${C.sound_insulation_mm}`, A * 0.93, 'sound insulation between the joists of the intermediate floor');
  const K = storeyCeiling(h.rules, h.project);
  b.quantity(K.item, Ac / (K.batten_spacing_mm / 1000), `${K.name} under the joists, c/c ${K.batten_spacing_mm}${K.channel ? ', screwed to every joist' : ''}`);
  b.quantity('gypsum_13', Ac * K.boards, K.boards > 1 ? 'ceiling of the ground storey, two layers on the resilient channels, the joints staggered' : 'ceiling of the ground storey');
  const O = fl.outline ?? outline, perim = O.reduce((s, p, i) => s + Math.hypot(...[0, 1].map((k) => O[(i + 1) % O.length][k] - p[k])), 0) / 1000;
  b.quantity(`mineral_wool_${C.sound_insulation_mm}`, perim * hj / 1000, 'on the inside of the rim joists (insulation in the wall line)');
  b.quantity('vapour_barrier_pe', perim * 0.6, 'strip around the rim joists, lapped to the vapour barrier of the walls below and above');
  fl.area = A;
}
