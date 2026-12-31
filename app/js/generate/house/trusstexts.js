// Texts that every roof on bought trusses shares: the end of its order line (the loads and bearings follow in lines of
// their own, trussorder.js) and why the trusses stand closer than c/c 1200 (trussbearing.js).

import { percentOf } from '../../core/rounding.js';

/** What every order line of trusses ends with. */
export const ORDER_END = 'the loads and the bearings: the lines "Truss order" after it. The truss maker designs the trusses.';

/** Why the trusses stand closer than c/c 1200. */
export function closeMessage(h) {
  const F = h.rules.framing.roof, C = F.trussesClose, S = 'roof.trussSpacing';
  if (!C) return;
  if (C === true) h.b.message('info', `Trusses c/c ${F.truss_spacing_mm} mm: c/c 1200 the reaction of a truss crushes the top plate of the interior support under it (EN 1995-1-1 6.1.5; rules/framing.yaml truss_spacing_close).`, S);
  else h.b.message('info', `Trusses c/c ${F.truss_spacing_mm} mm: c/c 1200 one truss brings ${C.N.toFixed(1)} kN (ULS, with the drifted snow where there is any) to ${C.what}, ${percentOf(C.u)} % of what 45 mm of timber takes across the grain (EN 1995-1-1 6.1.5; rules/framing.yaml truss_spacing_close).`, S);
}
