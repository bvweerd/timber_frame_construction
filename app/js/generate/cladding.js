// Cladding: horizontal ytterpanel 22 × 95, interrupted at the openings; the gables run up to under the roof boarding.
// Every board is screwed into the timber that really is behind it. Corner boards cover the board ends.
// Ported from `bekleed` and `gevelbekleding` in Buildplans ontwerpen/tuinhuis.js (docs/provenance.md).
import { clip } from '../core/geometry.js';
import { fillBoards } from './common.js';
import { ROLE, SKIN } from '../core/roles.js';

const BEHIND = (d) => !SKIN.has(d.role);
const STEP = 5;   // mm between the samples along a board that look for the framing behind it (not a rule: a resolution)

/** Clad one facade. gable: the gable end walls run up under the roof boarding. */
function clad(c, A, u0, u1, open, gable) {
  const { b, ta, tP, yw, zF, zTop, hR, ca, zU, zR, zRidge, zB0, Y, BOARDS, rules } = c;
  const CL = rules.framing.cladding, [, bw] = CL.board.split('x').map(Number), [, barge] = CL.fascia.split('x').map(Number);
  const zC0 = zB0 + CL.start_above_rim_mm, zMax = gable ? zRidge : zU(Y) - 1;
  for (const q of fillBoards(zC0, zMax, bw, 0)) {
    const za = q.a0, zb = q.a1;
    let row = [[u0, za], [u1, za], [u1, zb], [u0, zb]];
    if (gable) { row = clip(row, [ta, 1], zTop + yw * ta + hR / ca); row = clip(row, [-ta, 1], zTop + yw * ta + hR / ca); }
    if (row.length < 3) continue;
    const ru0 = Math.min(...row.map((r) => r[0])), ru1 = Math.max(...row.map((r) => r[0]));
    if (ru1 - ru0 < 60) continue;
    // interrupt at the openings
    let pieces = [[ru0, ru1]];
    for (const o of open) {
      if (zb <= zF + o.z0 || za >= zF + o.z1) continue;
      pieces = pieces.flatMap(([s0, s1]) => (s1 <= o.u0 || s0 >= o.u1 ? [[s0, s1]] : [[s0, o.u0], [o.u1, s1]].filter(([p0, p1]) => p1 - p0 > 40)));
    }
    for (const [s0, s1] of pieces) {
      const poly = clip(clip(row, [-1, 0], -s0), [1, 0], s1);
      const zs = poly.map((p) => p[1]);
      if (poly.length < 3 || Math.max(...zs) - Math.min(...zs) < 40) continue;   // slivers at the ridge: the barge board covers them
      // find the framing behind the board first: one screw into each stud or plate, every ± 400 into a horizontal member
      const zc = (Math.min(...zs) + Math.max(...zs)) / 2;
      let runs = [], zz = zc;
      for (const dz of [0, 10, -10, 18, -18]) { zz = zc + dz; runs = membersBehind(b, A, poly, s0, s1, zz, BEHIND); if (runs.length) break; }
      // a tip of the gable with no framing behind it lies behind the barge board (as high as the fascia section, under the boarding): leave it out
      if (!runs.length && gable && poly.every(([u, z]) => z >= zR(u) - barge / ca - 1)) continue;
      A.part('Cladding board', rules.framing.cladding.board, poly.map(([u, z]) => [u, -tP, z]), [0, 1, 0], [1, 0, 0], { ...BOARDS, role: ROLE.claddingBoard, rip: q.rip, works: true, origin: 'rule:cladding.board', length: s1 - s0, note: 'horizontal ytterpanel, tongue up' });
      for (const r of runs) {
        const n = Math.max(1, Math.round((r.u1 - r.u0) / CL.screw_spacing_mm));
        for (let i = 0; i < n; i++) A.screw([r.u0 + ((i + 0.5) * (r.u1 - r.u0)) / n, -tP, zz], [0, 1, 0], { through: tP, receive: 40, penetration: 30, type: 'deck_screw', label: 'cladding – framing (countersunk)' });
      }
    }
  }
}

/** Runs along u at height z where one framing member is behind the board (at least 20 mm long). */
function membersBehind(b, A, poly, s0, s1, z, filter) {
  let run = null; const runs = [];
  for (let u = s0 + 15; u <= s1 - 15; u += STEP) {
    const strip = clip(clip(poly, [1, 0], u + 12), [-1, 0], -(u - 12));
    const inBoard = strip.some(([, q]) => q >= z + 12) && strip.some(([, q]) => q <= z - 12);
    const d = inBoard ? b.partAt(A.p(u, 12, z), filter) : null;
    if (d && run && run.d === d) run.u1 = u; else { if (run) runs.push(run); run = d ? { d, u0: u, u1: u } : null; }
  }
  if (run) runs.push(run);
  return runs.filter((r) => r.u1 - r.u0 >= 20);
}

/** Cladding on the four facades and corner boards on the corners. @param {any} c */
export function cladding(c) {
  const { b, X, Y, tP, ws, zF, zTop, ts, zU, zB0, openings, axes: A, BOARDS, rules } = c;
  const [cb1, cb2] = rules.framing.cladding.corner_boards;
  clad(c, A.front, -X + tP, X - tP, openings.front, false);
  clad(c, A.back, -X + tP, X - tP, openings.back, false);
  clad(c, A.left, -Y + tP, Y - tP, openings.left, true);
  clad(c, A.right, -Y + tP, Y - tP, openings.right, true);
  const zC0 = zB0 + rules.framing.cladding.start_above_rim_mm, zHk = zU(Y + 22) - 2;                    // corner boards: up to under the rafters and barge board
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const xv = sx * X, yv = sy * Y;
    b.box({ name: 'Corner board front', role: ROLE.cornerBoard, section: cb1, ...BOARDS, origin: 'rule:cladding.corner', min: [sx < 0 ? xv : xv - 95, sy < 0 ? yv - 22 : yv, zC0], max: [sx < 0 ? xv + 95 : xv, sy < 0 ? yv : yv + 22, zHk] });
    b.box({ name: 'Corner board side', role: ROLE.cornerBoard, section: cb2, ...BOARDS, origin: 'rule:cladding.corner', min: [sx < 0 ? xv - 22 : xv, sy < 0 ? yv - 22 : yv - 98, zC0], max: [sx < 0 ? xv : xv + 22, sy < 0 ? yv + 98 : yv + 22, zHk] });
    for (const z of [zF + ts + 150, (zF + zHk) / 2, zTop - ts - 150]) {
      b.screw({ pair: true, pos: [sx * (X - 47.5), sy * (Y + 22), z], dir: [0, -sy, 0], through: 44, receive: ws, penetration: 35, type: 'deck_screw', label: 'corner board – corner stud' });
      b.screw({ pair: true, pos: [sx * (X + 22), sy * (Y - 60), z], dir: [-sx, 0, 0], through: 44, receive: ws, penetration: 35, type: 'deck_screw', label: 'corner board – corner stud' });
    }
  }
}
