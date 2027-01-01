// What a role (core/roles.js) is in the IFC4 export (ifc.js): its class and predefined type, the storey it belongs to,
// whether it carries load and what it is made of. Only what the model knows: a material or a load-bearing state that
// depends on the choice of a supplier or an engineer is left out. Every role has an entry (tools/checks/ifc.mjs).
import { ROLE } from '../core/roles.js';

/**
 * at: 'foundation', 'floor' (the storey whose floor it is), 'stair' (the storey it starts on), 'roof'; without it the
 * height decides. bearing: true, false, 'wall' (as the wall it stands in) or undefined (the model does not say; also a
 * ceiling, which the wind calculation takes as a stiff plate). braces: part of the frame its sheets are fixed to.
 * @typedef {{ cls: string, type: string, at?: string, bearing?: boolean | 'wall', braces?: boolean, material?: string }} IfcKind
 */
/** @type {Record<string, IfcKind>} */
const KIND = {};
/** @param {string} what class.TYPE @param {Omit<IfcKind, 'cls' | 'type'>} more @param {string[]} roles */
const set = (what, more, roles) => { const [cls, type] = what.split('.'); for (const r of roles) KIND[r] = { cls, type, ...more }; };

const R = ROLE, FLOOR = { at: 'floor', bearing: true }, ROOF = { at: 'roof', bearing: true }, STAIR = { at: 'stair', bearing: true }, NO = { bearing: false };
// the frames of the walls
set('IfcMember.STUD', { bearing: 'wall', braces: true }, [R.stud, R.endStud, R.kingStud, R.jackStud]);
set('IfcMember.STUD', { braces: true }, [R.crippleStud, R.sillCripple, R.backingStud]);
set('IfcMember.STUD', {}, [R.trimmer, R.gableStud, R.gableJack, R.gableCripple, R.gableTrimmer, R.cheekStud, R.stairWallStud]);
set('IfcMember.POST', { bearing: true, braces: true }, [R.postStud]);
set('IfcMember.PLATE', { bearing: 'wall', braces: true }, [R.topPlate, R.bottomPlate]);
set('IfcMember.PLATE', {}, [R.stairWallTopPlate, R.stairWallBottomPlate]);
set('IfcMember.MEMBER', {}, [R.noggin, R.head, R.headCloser, R.sill]);
set('IfcMember.MEMBER', NO, [R.batten, R.cavityBatten, R.lining]);
set('IfcBeam.LINTEL', { bearing: 'wall' }, [R.header]);
set('IfcBeam.LINTEL', {}, [R.gableHeader]);
// floors
set('IfcBeam.JOIST', FLOOR, [R.joist, R.edgeJoist, R.rimJoist, R.tailJoist, R.trimmerJoist, R.headerJoist, R.edgeHeader, R.dormerFloorHeader]);
set('IfcBeam.BEAM', FLOOR, [R.floorBeam, R.beam]);
set('IfcMember.PLATE', FLOOR, [R.sillPlate]);
set('IfcMember.STRUT', FLOOR, [R.squashBlock]);
set('IfcMember.MEMBER', { at: 'floor' }, [R.eavesBlocking, R.hatchNoggin, R.plateNoggin, R.floorBlocking]);
set('IfcBeam.JOIST', FLOOR, [R.loftJoist, R.hatchTrimmer]);
set('IfcMember.MEMBER', { at: 'floor' }, [R.loftRiser]);
set('IfcCovering.FLOORING', { at: 'floor' }, [R.floorBoard]);
set('IfcPlate.SHEET', { at: 'floor', material: 'Floor chipboard' }, [R.floorSheet]);
set('IfcBeam.JOIST', ROOF, [R.ceilingJoist]);
// the roof
set('IfcMember.RAFTER', ROOF, [R.rafter, R.dormerRafter, R.shortRafter]);
set('IfcBeam.BEAM', ROOF, [R.upperHeader, R.ridgeBeam]);
set('IfcMember.PURLIN', ROOF, [R.purlin]);
set('IfcMember.COLLAR', ROOF, [R.collar, R.tie]);
set('IfcMember.BRACE', { at: 'roof' }, [R.collarBrace, R.trussWebBrace]);
set('IfcMember.STRUT', ROOF, [R.heelBlock, R.bracingRunner]);
set('IfcMember.BRACE', { at: 'roof', bearing: true, material: 'Steel' }, [R.windStrap]);
set('IfcMember.MEMBER', { at: 'roof' }, [R.chimneyNoggin]);
set('IfcColumn.COLUMN', { bearing: true }, [R.ridgePost, R.leanPost, R.purlinPost, R.post]);
set('IfcMember.BRACE', { bearing: true }, [R.kneeBrace]);
const TRUSS = { ...ROOF, material: 'Timber, strength class by the maker of the trusses' };
set('IfcMember.CHORD', TRUSS, [R.trussTopChord, R.trussBottomChord, R.hipJack]);
set('IfcMember.STRUT', TRUSS, [R.trussWeb, R.trussHeelDiagonal]);
set('IfcMember.POST', TRUSS, [R.trussHeelPost]);
set('IfcMember.RAFTER', TRUSS, [R.hipRafter]);
set('IfcMember.STUD', { at: 'roof', material: TRUSS.material }, [R.gableTrussStud]);
set('IfcPlate.SHEET', { at: 'roof', bearing: true }, [R.gusset]);
set('IfcPlate.SHEET', { at: 'roof', material: 'Timber boards' }, [R.roofBoarding]);
set('IfcCovering.ROOFING', { at: 'roof', ...NO }, [R.roofCovering, R.dormerCovering, R.hipCap, R.ridgeCap]);
set('IfcCovering.ROOFING', { at: 'roof', ...NO, material: 'Sheet metal' }, [R.valleyFlashing, R.dripEdge]);
set('IfcMember.MEMBER', { at: 'roof', ...NO, material: 'Timber' }, [R.ridgeBatten]);
set('IfcCovering.CLADDING', { at: 'roof', ...NO, material: 'Timber boards' }, [R.soffit, R.fascia, R.bargeBoard, R.bargeFiller]);
set('IfcBuildingElementProxy.ELEMENT', { at: 'roof', ...NO }, [R.eavesMesh, R.roofLadder, R.snowGuard]);
set('IfcPipeSegment.GUTTER', { at: 'roof', ...NO }, [R.gutter]);
set('IfcPipeSegment.RIGIDSEGMENT', { at: 'roof', ...NO }, [R.downpipe]);
set('IfcSolarDevice.SOLARPANEL', { at: 'roof', ...NO }, [R.solarPanel]);
// the outside of the walls and the terrace
set('IfcCovering.CLADDING', { ...NO, material: 'Timber boards' }, [R.claddingBoard, R.cornerBoard, R.cladding, R.coverBatten, R.casing]);
set('IfcCovering.CLADDING', { ...NO, material: 'Sheet metal' }, [R.facadeFlashing]);
set('IfcBuildingElementProxy.ELEMENT', NO, [R.screen, R.canopy]);
set('IfcBeam.JOIST', FLOOR, [R.terraceJoist]);
set('IfcBeam.BEAM', FLOOR, [R.terraceBeam]);
set('IfcCovering.FLOORING', { at: 'floor' }, [R.terraceBoard]);
// the stairs, railings and the loft
set('IfcMember.STRINGER', STAIR, [R.stringer]);
set('IfcPlate.SHEET', { at: 'stair' }, [R.tread, R.riserBoard, R.landingDeck]);
set('IfcMember.MEMBER', { at: 'stair', ...NO }, [R.childSafetyStrip]);
set('IfcBeam.JOIST', STAIR, [R.landingRim, R.landingJoist]);
set('IfcColumn.COLUMN', STAIR, [R.landingPost]);
set('IfcMember.MEMBER', {}, [R.railing]);
set('IfcBuildingElementProxy.ELEMENT', NO, [R.loftHatch, R.loftLadder]);
set('IfcPlate.SHEET', { ...NO, material: 'OSB' }, [R.hatchWell]);
// the foundation
const BASE = { at: 'foundation', bearing: true, material: 'Concrete' };
set('IfcSlab.BASESLAB', BASE, [R.slab]);
set('IfcFooting.STRIP_FOOTING', BASE, [R.footing, R.thickenedStrip]);
set('IfcFooting.PAD_FOOTING', BASE, [R.pier, R.postPad]);
set('IfcWall.SOLIDWALL', { ...BASE, material: 'Lightweight aggregate blocks' }, [R.foundationWall]);
set('IfcCovering.INSULATION', { at: 'foundation', material: 'EPS' }, [R.groundInsulation]);
// the layers of the walls, the floors and the roof
set('IfcCovering.INSULATION', { ...NO, material: 'Insulation' }, [R.insulation]);
set('IfcCovering.INSULATION', { at: 'roof', ...NO, material: 'Loose-fill insulation' }, [R.looseFill]);
set('IfcBuildingElementProxy.ELEMENT', { at: 'roof', ...NO }, [R.windDeflector]);
set('IfcCovering.CEILING', { material: 'Plasterboard' }, [R.ceiling]);
set('IfcPlate.SHEET', { ...NO, material: 'Plasterboard' }, [R.plasterboard]);
set('IfcPlate.SHEET', { ...NO, material: 'Wind barrier board' }, [R.windBarrierBoard]);
set('IfcPlate.SHEET', { material: 'OSB' }, [R.bracingSheet]);
set('IfcCovering.MEMBRANE', { ...NO, material: 'Wind barrier' }, [R.windBarrier]);
set('IfcCovering.MEMBRANE', { ...NO, material: 'Vapour barrier' }, [R.vapourBarrier]);
// installations and what is bought as one piece
set('IfcPipeSegment.RIGIDSEGMENT', NO, [R.sewer]);
set('IfcPipeSegment.FLEXIBLESEGMENT', NO, [R.waterPipe, R.heatingPipe]);
set('IfcDuctSegment.RIGIDSEGMENT', NO, [R.airDuct]);
set('IfcSpaceHeater.RADIATOR', NO, [R.radiator]);
// a sauna: its panel, and the benches and the heater, for which IFC4 has no class of its own
set('IfcCovering.CLADDING', { ...NO, material: 'Timber boards' }, [R.saunaPanel]);
set('IfcBuildingElementProxy.ELEMENT', NO, [R.saunaBench, R.saunaHeater]);
set('IfcBuildingElementProxy.ELEMENT', NO, [R.pipeShaft, R.serviceUnit, R.cookerHood, R.wallVent, R.stove, R.hearthPlate]);
set('IfcBuildingElementProxy.ELEMENT', { at: 'roof', ...NO }, [R.roofHood]);
set('IfcChimney.NOTDEFINED', NO, [R.chimney]);
set('IfcWindow.WINDOW', NO, [R.window]);
set('IfcDoor.DOOR', NO, [R.door]);
set('IfcDiscreteAccessory.NOTDEFINED', { material: 'Steel' }, [R.hardware]);
set('IfcBuildingElementProxy.ELEMENT', {}, [R.existing]);

export const IFC_KIND = Object.freeze(KIND);

/** What a role is; one without an entry is a thing with a place and a shape, and nothing is claimed of it. @param {string} role @returns {IfcKind} */
const roleKind = (role) => (Object.hasOwn(IFC_KIND, role) ? IFC_KIND[role] : { cls: 'IfcBuildingElementProxy', type: 'NOTDEFINED' });

const WIND_BOARD = Object.freeze({ cls: 'IfcPlate', type: 'SHEET', bearing: false, material: 'Wind barrier board' });
const CAST_WALL = Object.freeze({ ...KIND[ROLE.foundationWall], material: 'Concrete' }), CAST_COLUMN = Object.freeze({ ...BASE, cls: 'IfcColumn', type: 'COLUMN' });
const PAD = Object.freeze({ ...KIND[ROLE.footing], type: 'PAD_FOOTING' });
/** What a part is: its role, but a wind barrier is a foil or a board (the role is the same): a board has a thickness; and a square footing is the pad under a pier;
 * what is cast on the site (cast: true) where the role is of blocks or of a pier bought: a concrete wall, a column. @param {any} d @returns {IfcKind} */
export function kindOf(d) {
  if (d.role === ROLE.footing && Math.abs(d.length - d.w) < 1) return PAD;
  if (d.cast && d.role === ROLE.foundationWall) return CAST_WALL;
  if (d.cast && d.role === ROLE.pier) return CAST_COLUMN;
  const kind = d.role === ROLE.windBarrier && (d.board || d.braces || d.t > 2) ? WIND_BOARD : roleKind(d.role);
  return d.board ? { ...kind, material: d.board } : kind;
}
