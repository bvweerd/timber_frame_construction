// Part roles: a closed vocabulary of what a part or shape *is* (a stud, a rafter, a cladding board), so outputs,
// generators and tools select parts by role instead of by their display name. The name stays a label for people (and
// the key of its translation); `origin` says which rule made the part. Every b.part, b.box and b.shape sets a role from
// this list; analysis/checks.js reports a part without one (`check.role`).
//
// Wall members use the roles of the wall frame (`model.members`, `rule:wall.<role>`), so a stud has the same role as a
// part and as a member of the wall drawing.

/** 3D layers (the toggles of the viewer); a shape may also carry its own `layer`. */
export const LAYER = Object.freeze({
  framing: 'framing', cladding: 'cladding', roof: 'roof', floor: 'floor', sheets: 'sheets', insulation: 'insulation',
  existing: 'existing', other: 'other', services: 'services',
});

const L = LAYER;
/** role → { layer }: the 3D layer of a part of that role when it does not carry its own. */
const DEF = {
  // wall framing (the roles of model.members)
  stud: L.framing, endStud: L.framing, kingStud: L.framing, jackStud: L.framing, crippleStud: L.framing,
  sillCripple: L.framing, postStud: L.framing, backingStud: L.framing, trimmer: L.framing, noggin: L.framing,
  topPlate: L.framing, bottomPlate: L.framing, header: L.framing, head: L.framing, headCloser: L.framing, sill: L.framing,
  batten: L.framing, cavityBatten: L.framing, lining: L.framing,
  // gables
  gableStud: L.framing, gableJack: L.framing, gableCripple: L.framing, gableTrimmer: L.framing, gableHeader: L.framing,
  // floors and foundations
  joist: L.framing, floorBeam: L.framing, ceilingJoist: L.framing, edgeJoist: L.framing, rimJoist: L.framing, beam: L.framing, sillPlate: L.framing, floorBoard: L.floor,
  tailJoist: L.framing, trimmerJoist: L.framing, headerJoist: L.framing, edgeHeader: L.framing,
  dormerFloorHeader: L.framing, eavesBlocking: L.framing, squashBlock: L.framing, plateNoggin: L.framing, floorBlocking: L.framing,
  // roof
  rafter: L.framing, dormerRafter: L.framing, shortRafter: L.framing, upperHeader: L.framing, cheekStud: L.framing,
  collar: L.framing, collarBrace: L.framing, heelBlock: L.framing, tie: L.framing, ridgeBeam: L.framing, purlin: L.framing, ridgePost: L.framing, leanPost: L.framing,
  purlinPost: L.framing, post: L.framing, kneeBrace: L.framing, trussTopChord: L.framing, trussBottomChord: L.framing, trussWeb: L.framing, trussWebBrace: L.framing,
  hipJack: L.framing, hipRafter: L.framing, hipCap: L.roof, valleyFlashing: L.roof, ridgeCap: L.roof, ridgeBatten: L.roof,
  trussHeelPost: L.framing, trussHeelDiagonal: L.framing, gableTrussStud: L.framing, gusset: L.framing,
  windStrap: L.framing, bracingRunner: L.framing,
  roofBoarding: L.roof, eavesMesh: L.roof, roofCovering: L.roof, dormerCovering: L.roof, dripEdge: L.roof, gutter: L.roof, downpipe: L.roof, roofLadder: L.roof, snowGuard: L.roof, solarPanel: L.roof, terraceBeam: L.framing, terraceJoist: L.framing, terraceBoard: L.floor, canopy: L.cladding, screen: L.cladding, soffit: L.cladding, fascia: L.cladding, bargeBoard: L.cladding,
  bargeFiller: L.cladding,
  // cladding
  claddingBoard: L.cladding, cornerBoard: L.cladding, cladding: L.cladding, coverBatten: L.cladding, casing: L.cladding, facadeFlashing: L.cladding,
  // storage loft
  loftJoist: L.framing, loftRiser: L.framing, hatchNoggin: L.framing, hatchTrimmer: L.framing, hatchWell: L.sheets,
  loftHatch: L.other, loftLadder: L.other, railing: L.other,
  // wood stove and chimney
  sewer: L.services, waterPipe: L.services, airDuct: L.services, pipeShaft: L.services, serviceUnit: L.services, cookerHood: L.services, radiator: L.services, heatingPipe: L.services, roofHood: L.roof, wallVent: L.cladding,
  stove: L.other, hearthPlate: L.other, chimney: L.other, chimneyNoggin: L.framing,
  // sauna: the panel of its lining, the benches and the heater
  saunaPanel: L.sheets, saunaBench: L.other, saunaHeater: L.other,
  // stairs
  stringer: L.framing, tread: L.framing, childSafetyStrip: L.framing, riserBoard: L.framing, landingRim: L.framing, landingJoist: L.framing,
  landingPost: L.framing, landingDeck: L.framing, stairWallStud: L.framing, stairWallTopPlate: L.framing,
  stairWallBottomPlate: L.framing,
  // shapes: foundations, layers, bought units
  pier: L.floor, slab: L.floor, footing: L.floor, thickenedStrip: L.floor, postPad: L.floor, foundationWall: L.floor,
  groundInsulation: L.floor, insulation: L.insulation, looseFill: L.insulation, windDeflector: L.insulation, floorSheet: L.sheets,
  ceiling: L.sheets, plasterboard: L.sheets, windBarrier: L.sheets, windBarrierBoard: L.sheets, bracingSheet: L.sheets,
  vapourBarrier: L.sheets, existing: L.existing, window: L.other, door: L.other, hardware: L.other,
};

/** The roles: ROLE.stud === 'stud'. */
export const ROLE = Object.freeze(Object.fromEntries(Object.keys(DEF).map((k) => [k, k])));

/** @param {string} role @returns {boolean} */
export const isRole = (role) => Object.hasOwn(DEF, role);

/**
 * The 3D layer of a part or shape: its own layer, else the layer of its role. The shed's piers have no layer of their
 * own and show with the floor, like the house's.
 * @param {{ role: string, layer?: string }} d
 */
export const layerOf = (d) => d.layer ?? DEF[d.role] ?? L.other;

/** Every stud of a wall frame, the stair wall and the dormer cheeks: what a stringer or a box can be fixed to. */
export const STUDS = new Set([ROLE.stud, ROLE.endStud, ROLE.kingStud, ROLE.jackStud, ROLE.crippleStud, ROLE.postStud,
  ROLE.backingStud, ROLE.gableStud, ROLE.gableJack, ROLE.gableCripple, ROLE.gableTrimmer, ROLE.gableTrussStud, ROLE.cheekStud,
  ROLE.stairWallStud]);

/** The outer skin: boards on the outside of the walls and on the roof (no cladding screws go into these). */
export const SKIN = new Set([ROLE.roofBoarding, ROLE.bargeBoard, ROLE.bargeFiller, ROLE.claddingBoard, ROLE.cornerBoard,
  ROLE.fascia, ROLE.cladding, ROLE.coverBatten, ROLE.casing, ROLE.facadeFlashing]);

/** Posts that stand under a beam or a truss heel: drawn as a legend, not numbered, on the roof framing plan. */
export const POSTS = new Set([ROLE.postStud, ROLE.ridgePost, ROLE.leanPost, ROLE.purlinPost, ROLE.trussHeelPost, ROLE.landingPost,
  ROLE.postPad]);

/** The members of a truss (drawn as shapes: the truss maker's, or the parts of a site-built one). */
export const TRUSS = new Set([ROLE.trussTopChord, ROLE.trussBottomChord, ROLE.trussWeb, ROLE.trussHeelPost, ROLE.trussHeelDiagonal, ROLE.gusset, ROLE.hipJack, ROLE.hipRafter]);
