// Foundation and floor: rim joists on concrete piers, floor joists between them, floor boards on top.
// Ported from `fundering` in Buildplans ontwerpen/tuinhuis.js (docs/provenance.md).
import { spacedPositions, fillBoards } from './common.js';
import { ROLE } from '../core/roles.js';

/** @param {any} c layout context */
export function foundation(c) {
  const { b, L, X, tP, ts, yw, zB0, hJ, zF, TREATED, rules } = c;
  const R = rules.framing.floor;
  const sJ = `45x${hJ}`;
  b.begin('Foundation and floor joists', 'rim joists on concrete piers, floor joists between them');
  const xJ = spacedPositions(-X + tP, X - tP, ts, R.joist_spacing_mm);
  const nP = Math.max(2, Math.ceil((L - 2 * tP) / R.pier_spacing_max_mm) + 1);
  for (const s of [-1, 1]) {
    const y0 = s < 0 ? -yw : yw - ts;
    b.box({ name: 'Rim joist', role: ROLE.rimJoist, section: sJ, ...TREATED, origin: 'rule:floor.rim', element: `floor/rim/${s < 0 ? 'front' : 'back'}`, min: [-X + tP, y0, zB0], max: [X - tP, y0 + ts, zB0 + hJ] });
    for (let i = 0; i < nP; i++) {
      const x = -X + tP + 100 + (i * (L - 2 * tP - 200)) / (nP - 1), yc = y0 + 22.5;
      b.shape({ name: 'Concrete pier ø200', role: ROLE.pier, poly: [[x - 100, yc - 100, 0], [x + 100, yc - 100, 0], [x + 100, yc + 100, 0], [x - 100, yc + 100, 0]], n: [0, 0, 1], axis: [1, 0, 0], t: zB0, colour: '#9a9a9a', kg: 0 });
      b.angleBracket({ c: [x, s < 0 ? y0 + ts : y0, zB0], nA: [0, 0, 1], nB: [0, -s, 0], note: 'rim joist on the pier (expansion anchor)' });
    }
  }
  b.item('concrete_pier', 2 * nP, 'piers under the rim joists, below the frost depth');
  b.item('expansion_bolt', 2 * nP, 'angle bracket to pier');
  xJ.forEach((x, i) => {
    b.box({ name: 'Floor joist', role: ROLE.joist, section: sJ, ...TREATED, origin: 'rule:floor.joist', element: `floor/joist/${i}`, min: [x, -yw + ts, zB0], max: [x + ts, yw - ts, zB0 + hJ] });
    for (const s of [-1, 1]) for (const dz of [-35, 35]) b.screw({ pos: [x + 22.5, s * yw, zB0 + hJ / 2 + dz], dir: [0, -s, 0], through: ts, receive: 100, penetration: 80, type: 'structural_screw_6', label: 'rim joist – floor joist' });
  });
  b.end();
  // floor: boards along x over the joists
  const [ft, fw] = R.floor_boards.split('x').map(Number);
  const boardMids = [];
  for (const q of fillBoards(-yw, yw, fw, 4)) {
    boardMids.push((q.a0 + q.a1) / 2);
    b.box({ name: 'Floor board', role: ROLE.floorBoard, section: R.floor_boards, groups: ['decking', 'treated'], rip: q.rip, origin: 'rule:floor.board', min: [-X + tP, q.a0, zF - ft], max: [X - tP, q.a1, zF] });
    const bw = q.a1 - q.a0;
    for (const x of xJ) for (const f of bw >= 70 ? [0.27, 0.73] : [0.5]) b.screw({ pos: [x + 22.5, q.a0 + f * bw, zF], dir: [0, 0, -1], through: ft, receive: hJ, penetration: 40, type: 'deck_screw', label: 'floor board – joist' });
  }
  return { xJ, boardMids };
}
