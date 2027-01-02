// The shapes of the data that passes between the layers, for `npm run types` (tsc over the JSDoc; no build step) and
// for the editor. The project is what a user saves; the model is what run() returns (core/model.js); the house context
// is what the stages of generate/house pass on. Lengths in mm unless a name says otherwise.

export interface Opening {
  id: string; wall: string; kind: string; centre: number; width: number;
  height?: number | null; sill?: number | null; hinge?: string; header?: string; product?: string; jacks?: number; fireRated?: boolean; opens?: string; screen?: boolean;
}
export interface Wall { id: string; a: number[]; b: number[]; exterior: boolean; buildUp?: string; sheathing?: 'osb' | 'none'; loadBearing?: boolean; existing?: boolean }
export interface Room { id: string; name: string; type?: string; poly: number[][]; wc?: 'wall'; wallCupboards?: boolean; sauna?: SaunaChoice }
/** A sauna (core/saunaplan.js); empty: as proposed. hard: m² of glass, tile or stone without insulation behind it. */
export interface SaunaChoice { height?: number; heater?: number; hard?: number; door?: 'wood'; benchWall?: string; heaterWall?: string; gap?: 'none'; foil?: 'none' }
export interface Stairs { x0: number; y0: number; x1: number; y1: number; shape?: string; top?: string; [k: string]: any }
export interface Dormer { id: string; [k: string]: any }
export interface Storey {
  wallHeight: number; walls: Wall[]; openings: Opening[]; rooms: Room[]; dormers?: Dormer[]; knee?: boolean; [k: string]: any;
}
export interface Roof {
  shape: string; pitch: number; overhang: number; covering: string; ridge?: string;
  structure?: string; purlins?: number; seat?: 'block' | 'notch'; existingAbove?: number; heel?: number; rafter?: string; loft?: any; [k: string]: any;
}
export interface Site {
  snowLoad: number; windSpeed?: number; terrain?: string; municipality?: string; north?: number;
  heating?: string; ventilation?: string; q50?: number; energyRules?: string;
  /** the design winter temperature of the plot (°C), instead of the town's (designTemperature) */
  dvut?: number;
  /** what the building permit asks (docs/architecture.md, Building permit) */
  property?: string; address?: string; builder?: string; designer?: string; revision?: string; road?: string;
  colours?: { facade?: string; roof?: string; trim?: string }; floorLevel?: number;
  /** the nearest other building: distance (mm); small: an outbuilding of at most 15 m² */
  neighbour?: { distance?: number; small?: boolean; side?: 'left' | 'right' | 'top' | 'bottom' };
  plot?: { width?: number; depth?: number; x?: number; y?: number; levels?: { sw?: number; se?: number; ne?: number; nw?: number } };
}
export interface Building {
  wallHeight?: any; buildUps?: any; sheathing?: 'osb'; cladding?: 'lying' | 'battens'; windBarrier?: 'foil'; foundation: { kind: string; [k: string]: any }; roof: Roof; openings: Opening[];
  /** a house: the floor plan */
  stairRisers?: 'closed'; walls?: Wall[]; rooms?: Room[]; storeys?: Storey[]; stairs?: Stairs | null; headers?: string; electrical?: any;
  /** false: partition walls carry no wind (structure of the exterior and load-bearing walls alone) */
  innerBracing?: boolean;
  /** false: no pipes and ducts drawn or listed */
  installations?: boolean;
  /** the side the sewage leaves at, the technical room, and every point the user placed, gave a flow (l/s), took away or added */
  services?: { side?: 'n' | 'e' | 's' | 'w' | ''; room?: string; cooker?: '' | 'unit' | 'recirculate' | 'none'; points?: Record<string, { at?: number[]; q?: number; off?: boolean; on?: boolean }> };
  /** a wood stove with a steel chimney: true (the app finds its place) or the middle of the chimney and the way it faces */
  stove?: boolean | { at?: number[]; dir?: 'n' | 'e' | 's' | 'w'; air?: boolean };
  /** a house: water floor heating (golvvärme) per storey; the manifolds by room id (empty: chosen by the generator) */
  floorHeating?: { ground?: boolean; upper?: boolean; covering?: 'wood' | 'vinyl' | 'tile'; manifold?: string; manifoldUpper?: string; underKitchen?: boolean };
  /** a shed: a rectangle */
  length?: number; depth?: number;
  /** a carport (generate/carport): the height under its low beam, the posts in each row (empty: by calculation), the cars it is for */
  clearHeight?: number; posts?: number | null; cars?: number;
}
/** What is ticked off on the building site (analysis/progress.js): keyed on content, with what the design asked at that moment. */
export interface Progress {
  /** ordered or delivered: `n` of them; only a note: no state */
  goods?: Record<string, { state?: 'ordered' | 'delivered'; n?: number; name?: string; note?: string }>;
  /** `n` sawn of the `of` that were needed then */
  sawn?: Record<string, { n: number; of: number }>;
  /** done, on `at` (YYYY-MM-DD, or empty); `sig`: what the frame or the description was */
  walls?: Record<string, { at?: string; sig: string; n?: number; name?: string }>;
  steps?: Record<string, { at?: string; sig: string; name?: string }>;
}
export interface Project {
  version: number; kind?: string; name: string; template?: string;
  settings: { buildingType: string; fastenerMaterial: string; safetyClass?: number };
  site: Site; heated?: boolean; building: Building; pins: any[]; progress?: Progress; [k: string]: any;
}

export interface Rules { framing: any; buildingTypes: any; structure: any; buildUps?: any; climate?: any; physics?: any; electrical?: any; permit?: any; budget?: any; deliveries?: any; carbon?: any }
export interface Message { type: 'error' | 'warning' | 'info'; text: string; code: string }

/** A part (timber: cut, fixed, counted) or a shape (drawn and weighed): a convex polygon with a thickness. */
export interface Part {
  name: string; role: string; kind: string; section?: string; group: string; t: number; w: number; length: number;
  n: number[]; U: number[]; V: number[]; profile: number[][]; bottom: number[][]; top: number[][];
  faces: { pts: number[][]; n: number[]; c: number[] }[]; mid: number[];
  origin?: string; element?: string; note?: string; layer?: string; colour?: string; opacity?: number; /** a sheet on the frame of this wall, which can brace it */ braces?: string; /** the board a sheet of a wall is made of (its name in the catalogue) */ board?: string; hardware?: any; kg?: number;
  [k: string]: any;
}
/** The result of the generators: plain data, frozen (core/model.js). */
export interface Model {
  parts: Part[]; shapes: Part[]; fixings: any[]; items: any[]; messages: Message[]; steps: string[];
  info: { label: string; value: string }[]; strength: any[]; dimensions: any[]; assemblies: any[];
  quantities: Map<string, { id: string; amount: number; notes: Set<string> }>;
  groups: Record<string, { name: string; colour: string; /** strength class per section */ classes?: Record<string, string> }>;
  /** walls, openings, storeys, roof frames and levels for the drawings; plain data */
  layout?: any; members?: any; loads?: any; physics?: any; electrical?: any; gableMembers?: any; exception?: any;
  [k: string]: any;
}

/** The underside of the roof over the walls (roofplan.js roofUnderAt), relative to the floor of the wall. */
export interface RoofUnder {
  ridge: 'x' | 'y';
  strips?: { a0: number; a1: number; c0: number; c1: number }[]; H?: number; tan?: number; ov?: number; ovG?: number;
  plane?: { c: number; dir: number; z: number; tan: number };
}
/** A wall with its layers and directions (plan.js), and what the roof and the floor above ask of it. */
export interface ResolvedWall extends Wall {
  len: number; u: number[]; v: number[]; layers: any[]; bu: any; buId: string; ref: any; posts?: any[]; backing: any[];
  /** a raked wall: its top as a polyline [[u, z]] */
  top?: number[][];
  /** the outer layers run on over the floor above, this far */
  topExtra?: number;
  roofUnder?: RoofUnder;
  [k: string]: any;
}
/** One storey while it is generated; the ground storey also carries what the storeys share (floor, foundation, loads). */
export interface HouseContext {
  project: Project; rules: any; b: any; H: number; z: number; walls: ResolvedWall[]; outline: number[][];
  strips?: any[]; loads?: any; levels?: HouseContext[]; openings?: any; floor?: any; foundation?: any; lineLoads?: any;
  ceilingTie?: any; [k: string]: any;
}
