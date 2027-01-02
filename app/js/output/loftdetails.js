// The loft hatch of a storage loft (generate/house/loft.js), cut across the ceiling joists or truss chords through
// the middle of the hatch (sheets D, "Construction details"): framing, well, lid, the airtight joint.
import { bbox } from './project2d.js';
import { ROLE } from '../core/roles.js';
import { mapped, pl, rect, BLUE } from './detailkit.js';
import { percentOf } from '../core/rounding.js';

/** The hatch with its well and its framing, the ladder folded up. */
export function loftHatch(model, t) {
  const L = model.layout, K = L.loftHatch, tv = mapped(t); if (!K?.hatch) return null;
  const xs = K.hatch.map((p) => p[0]), ys = K.hatch.map((p) => p[1]), well = model.shapes.filter((d) => d.role === ROLE.hatchWell); if (!well.length) return null;
  // cut square to the longer side of the hatch, through its middle
  const longY = Math.max(...ys) - Math.min(...ys) >= Math.max(...xs) - Math.min(...xs);
  const F = longY ? { r: [1, 0, 0], up: [0, 0, 1], n: [0, 1, 0] } : { r: [0, 1, 0], up: [0, 0, 1], n: [-1, 0, 0] };
  const c = longY ? (Math.min(...ys) + Math.max(...ys)) / 2 : -(Math.min(...xs) + Math.max(...xs)) / 2;
  const R = (v) => (longY ? v[0] : v[1]), a0 = Math.min(...K.hatch.map(R)), a1 = Math.max(...K.hatch.map(R));
  const wb = bbox(well.map((d) => [...d.bottom, ...d.top].map((p) => [R(p), p[2]]))), H = Math.min(...well.flatMap((d) => d.bottom.map((p) => p[2]))) - 220;
  const zc = Math.min(...model.parts.filter((d) => d.role === ROLE.hatchTrimmer).flatMap((d) => d.bottom.concat(d.top).map((p) => p[2])));
  const z0 = Number.isFinite(zc) ? zc : H, top = wb[3], box = [a0 - 420, z0 - 260, a1 + 420, top + 200];
  const N = model.strength.find((x) => /^Loft hatch framing/.test(x.member)), warm = !model.shapes.some((d) => d.role === ROLE.looseFill);
  const lid = 60;
  return { structure: true, title: t('Loft hatch (vindslucka) in the ceiling'), s: 0.35, scales: [10, 20], F, c, box,
    hide: (d) => d.role === ROLE.loftLadder || d.role === ROLE.loftHatch || d.role === ROLE.railing || d.layer === 'roof',
    marks: (g) => `${rect(g, wb[0] + 13, z0 + 20, wb[2] - 13, top + 2, '#fff', 'none')}${rect(g, a0 + 5, z0 - 41, a1 - 5, z0 + lid - 41, '#e9e2d0')}${rect(g, a0 + 5, z0 - 33, a1 - 5, z0 + lid - 49, '#f6e7a8', 'none')}`
      + `${pl(g, [[a0 - 260, z0 - 3], [a0 - 2, z0 - 3], [a0 - 2, z0 + 15]], BLUE, 2.2)}${pl(g, [[a1 + 260, z0 - 3], [a1 + 2, z0 - 3], [a1 + 2, z0 + 15]], BLUE, 2.2)}`,
    notes: [
      { at: [(a0 + a1) / 2, z0 - 15], to: [box[0] + 60, z0 - 200], text: warm ? t('loft ladder with its lid (vindstrappa): the attic is insulated, the lid closes it against draught and fire') : tv('loft ladder with an insulated lid (vindstrappa), U {u} W/m²K – counted as its own part of the envelope; its seal all round airtight', { u: K.U }) },
      { at: [a0 - 2, z0 + 5], to: [box[0] + 60, z0 - 110], text: t('vapour barrier (blue) taped to the frame of the ladder all round: the weakest place of the ceiling for air') },
      { at: [wb[0] + 6, (z0 + top) / 2 + 60], to: [box[0] + 60, top + 120], text: warm ? t('well (sarg) of OSB 11 round the opening, on the framing') : t('well (sarg) of OSB 11 round the opening up to the top of the loose-fill: it holds the wool back from the hatch') },
      { at: [a1 + 22, z0 + 110], to: [box[2] - 60, top + 120], text: `${t('trimmer and noggins round the hatch in angle brackets; the ceiling joists or chords beside it are not cut')}${N ? tv(' – {u} % of its capacity ({ref}, planning basis)', { u: percentOf(N.utilisation), ref: 'EN 1995-1-1' }) : ''}` },
    ] };
}

export const loftDetails = [['loftHatch', loftHatch]];
