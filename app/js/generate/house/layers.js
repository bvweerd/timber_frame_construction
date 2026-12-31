// The other layers of a wall: sheets (wind barrier, plasterboard) laid in columns of a sheet width with the joints on
// studs, insulation between the members of a framed layer (and as a layer of its own), the vapour barrier, the
// ventilated cavity with its battens (real timber, screwed through the wind barrier into the studs) and the
// cladding. Sheets, insulation, membrane and cladding are drawn as shapes and counted by area (b.quantity); the
// openings are cut out.
import { extent, materialId } from './plan.js';
import { gridCentres, topSegments, topMin } from './frame.js';
import { roofUnderAt } from './roofplan.js';
import { ROLE } from '../../core/roles.js';
import { polygonArea } from '../../core/geometry.js';
import { claddingKind } from './facade.js';
import { nailers } from './nailers.js';
import { rackingSheets } from './bracing.js';

/** Rectangle [u0, u1, z0, z1] minus holes, as non-overlapping rectangles. */
export function subtract(rect, holes) {
  let out = [rect];
  for (const [a, c, z0, z1] of holes) {
    out = out.flatMap((r) => {
      const [u0, u1, w0, w1] = r;
      if (c <= u0 || a >= u1 || z1 <= w0 || z0 >= w1) return [r];
      const parts = [];
      if (a > u0) parts.push([u0, a, w0, w1]);
      if (c < u1) parts.push([c, u1, w0, w1]);
      const m0 = Math.max(u0, a), m1 = Math.min(u1, c);
      if (z0 > w0) parts.push([m0, m1, w0, z0]);
      if (z1 < w1) parts.push([m0, m1, z1, w1]);
      return parts;
    });
  }
  return out.filter(([a, c, z0, z1]) => c - a > 1 && z1 - z0 > 1);
}

/** A rectangle [u0, u1, z0, z1] as polygons [[u, z]] under the top of a raked wall (the rectangle itself otherwise). */
function under(w, r) {
  const [a, c, z0, z1] = r;
  if (!w.top) return [[[a, z0], [c, z0], [c, z1], [a, z1]]];
  return topSegments(w, a, c).map(([x, zx, y, zy]) => [[x, z0], [y, z0], [y, Math.max(z0, Math.min(z1, zy))], [x, Math.max(z0, Math.min(z1, zx))]]).filter((q) => q[2][1] - z0 > 1 || q[3][1] - z0 > 1);
}

const area = (rs, w = {}) => rs.reduce((s, r) => s + under(w, r).reduce((x, q) => x + polygonArea(q), 0), 0) / 1e6;

/** Shape of a layer region: a thin plate in the wall plane (cut under the top of a raked wall); its name and role. braces: the wall it can brace (a sheet on its frame); board: what a sheet is made of. */
function plate(A, [name, role], r, p, q, m, /** @type {{ opacity?: number, braces?: string, board?: string }} */ { braces, board, ...o } = {}, w = {}) {
  for (const poly of under(w, r)) Object.assign(A.b.shape({ name, role, poly: poly.map(([u, z]) => A.p(u, p, z)), n: A.d(0, 1, 0), axis: A.d(1, 0, 0), t: Math.max(0.2, q - p), colour: m?.colour ?? '#cccccc', layer: m?.layer ?? 'other', ...o }), { outward: [-A.d(0, 1, 0)[0], -A.d(0, 1, 0)[1]], ...(braces ? { braces } : {}), ...(board ? { board } : {}) });
}

/**
 * @param {any} h @param {any} w wall @param {any} A wall axes @param {any[]} opens @param {Map<any, any[]>} framed members per frame layer
 */
export function otherLayers(h, w, A, opens, framed) {
  const { b, H } = h, cat = b.cat, W = h.rules.framing.house.sheet_width_mm;
  const holes = opens.map((o) => [o.u0, o.u1, o.z0, o.z1]);
  const frames = w.layers.filter((l) => l.kind === 'frame');
  // under an upper storey the layers outside the frame run on over the floor zone (rim joist) to the storey above
  const refP = frames.find((l) => l.role === 'loadbearing' || l.role === 'partition')?.p ?? 0;
  const top = (l) => (w.top ? Math.max(...w.top.map(([, z]) => z)) : H) + (w.topExtra && l.q <= refP + 0.5 ? w.topExtra : 0);
  // over a crawl space: down over the rim joist and the sill; behind a lean-to roof (leanto.js) the cavity and the
  // cladding start over its abutment flashing
  const low = (l) => (w.outerFrom && (l.kind === 'cladding' || l.kind === 'cavity') ? w.outerFrom : w.down && l.q <= refP + 0.5 ? -w.down : 0);
  const racks = rackingSheets(w.layers).filter((l) => h.rules.structure.racking.sheets[l.material]);
  for (const l of w.layers) {
    const [u0, u1] = extent(w, l), rect = [u0, u1, low(l), top(l)];
    if (l.kind === 'frame') {
      // insulation between the members: the layer area minus openings and timber
      if (!l.insulation) continue;
      const id = materialId(cat, l), m = cat.material(id);
      if (!m) { b.message('error', `Insulation ${id} (${l.t} mm) is not in the catalogue.`, 'material.item'); continue; }
      // a member shallower than the layer has wool beside it; between the planks of a sandwich header it is a batt of its own
      const sand = opens.filter((o) => l.role === 'loadbearing' && o.header?.sandwich), mm = framed.get(l) ?? [];
      const inSand = (x) => x.role === 'header' && sand.some((o) => x.u0 < o.u1 && x.u1 > o.u0);
      const timber = mm.reduce((s, x) => s + (x.u1 - x.u0) * (x.z1 - x.z0) * (inSand(x) ? 1 / mm.filter((y) => y.role === 'header' && y.u0 === x.u0).length : Math.min(1, (x.v1 - x.v0) / (l.q - l.p))), 0) / 1e6;
      for (const o of sand) {
        const th = [45, 70, 95, 120, 145].find((x) => x >= o.header.sandwich.core && cat.material(id.replace(/\d+$/, String(x)))), core = th && id.replace(/\d+$/, String(th));
        if (core) b.quantity(core, (o.header.length * o.header.depth) / 1e6, `between the planks of header ${o.id}, pressed into ${o.header.sandwich.core} mm`);
      }
      const rs = subtract(rect, holes);
      b.quantity(id, Math.max(0, area(rs, w) - timber), `${l.role} layer ${l.stud}, between the members`);
      for (const r of rs) plate(A, [`Insulation ${l.t}`, ROLE.insulation], r, l.p + 1, l.q - 1, m, { opacity: 0.25 }, w);
      continue;
    }
    if (l.kind === 'cavity') { (claddingKind(h.project) === 'battens' && w.layers.some((x) => x.kind === 'cladding') ? nailers : cavity)(h, w, A, l, opens, frames[0], framed.get(frames[0]) ?? [], top(l), low(l)); continue; }
    const id = materialId(cat, l), m = cat.material(id);
    if (!m) { b.message('error', `Material ${id} of wall ${w.id} is not in the catalogue.`, 'material.item'); continue; }
    const rs = subtract(rect, holes);
    const what = { sheet: l.material === 'gypsum' ? ['Plasterboard', ROLE.plasterboard] : l.bracing || l.material === 'osb' ? ['OSB sheathing', ROLE.bracingSheet] : ['Wind barrier', ROLE.windBarrier], membrane: l.wind ? ['Wind barrier', ROLE.windBarrier] : ['Vapour barrier', ROLE.vapourBarrier], insulation: [`Insulation ${l.t}`, ROLE.insulation], cladding: ['Cladding', ROLE.cladding] }[l.kind] ?? [l.kind, undefined];
    b.quantity(id, area(rs, w), `wall ${w.id}`);
    if (l.kind === 'membrane' && !l.wind) {
      const tape = opens.reduce((s, o) => s + 2 * (o.u1 - o.u0 + o.z1 - o.z0), 0) / 1000 + (2 * (u1 - u0)) / 1000;
      b.quantity('vapour_barrier_tape', tape, 'laps, openings, connections to slab and ceiling');
    }
    // sheets in columns of the sheet width from the start of the wall: joints on the studs at 600 c/c
    const cols = l.kind === 'sheet' ? gridCentres(u0, u1, W).filter((x) => x > u0 && x < u1) : [];
    const edges = [u0, ...cols, u1];
    for (let i = 0; i < edges.length - 1; i++) for (const r of subtract([edges[i], edges[i + 1], low(l), top(l)], holes)) plate(A, what, r, l.p, l.q, m, l.kind === 'insulation' ? { opacity: 0.25 } : l.kind === 'membrane' && !l.wind ? { opacity: 0.5 } : { ...(racks.includes(l) ? { braces: w.id } : {}), ...(l.kind === 'sheet' ? { board: m.name } : {}) }, w);
  }
}

/** The ventilated cavity behind lying boards: battens on the studs of the outermost frame, screwed through the wind barrier. */
function cavity(h, w, A, l, opens, frame, behind, H = h.H, z00 = 0) {
  const [t, wd] = l.battens.split('x').map(Number), sec = l.battens;
  const [u0, u1] = extent(w, l), sheet = w.layers.find((x) => x.kind === 'sheet' && x.q <= 0.01 && x.p < 0);
  const through = t + (sheet ? sheet.t : 0);
  // battens only where this wall's frame is behind them (not in the corner extension of the outer layers)
  // nor beyond the cavity's own end (at a reflex corner the frame runs on behind the other wall)
  const [g0, g1] = extent(w, frame), f0 = Math.max(g0, u0), f1 = Math.min(g1, u1);
  const centres = [f0 + wd / 2, ...gridCentres(f0 + 1.5 * wd, f1 - 1.5 * wd, frame.spacing, frame.stagger ?? 0), f1 - wd / 2];
  const atPoint = ([x, y]) => roofUnderAt(w.roofUnder, x, y);
  for (const c of centres) {
    const zMax = w.roofUnder ? Math.min(H, ...[c - wd / 2, c + wd / 2].flatMap((u) => [l.p, l.q].map((v) => atPoint(A.p(u, v, 0))))) : H;   // under the sloping top chords
    let pieces = [[z00, w.top ? Math.min(zMax, topMin(w, c - wd / 2, c + wd / 2)) : zMax]];   // under the top of a raked wall
    for (const o of opens) if (c + wd / 2 > o.u0 && c - wd / 2 < o.u1) pieces = pieces.flatMap(([z0, z1]) => (z0 < o.z1 && z1 > o.z0 ? [[z0, o.z0], [o.z1, z1]] : [[z0, z1]]));
    // a door's sill stands on the floor: the short piece under it as well
    for (const [z0, z1] of pieces) if (z1 - z0 > 150) {
      A.box('Cavity batten', sec, [c - wd / 2, l.p, z0], [c + wd / 2, l.q, z1], { groups: ['battens'], role: ROLE.cavityBatten, origin: 'rule:wall.cavityBatten', element: `wall/${w.id}/cavity/${Math.round(c)}/${Math.round(z0)}` });
      if (z0 < -100) A.screw([c, l.p, (z0 + 20 + 45 - h.rules.framing.house.crawl.floor_board) / 2], [0, 1, 0], { through, receive: 45, penetration: 40, type: 'structural_screw_5', label: 'cavity batten – rim joist (through the wind barrier)' });
      // screws into every member of the frame behind the batten (studs, plates, cripples), every 600 along it
      const tipV = l.p + through + 40 - 2;
      for (const m of behind) {
        if (m.v0 != null && (m.v0 > tipV || m.v1 < tipV)) continue;
        const a = Math.max(m.u0, c - wd / 2), e = Math.min(m.u1, c + wd / 2);
        // a sloping top plate: its band at the batten, not its bounding box
        const band = m.poly ? ((f) => [m.poly[0][1] + (m.poly[1][1] - m.poly[0][1]) * f, m.poly[3][1] + (m.poly[2][1] - m.poly[3][1]) * f])(((a + e) / 2 - m.poly[0][0]) / (m.poly[1][0] - m.poly[0][0])) : [m.z0, m.z1];
        const za = Math.max(band[0], z0), zb = Math.min(band[1], z1);
        if (e - a < 20 || zb - za < 20) continue;
        const n = Math.max(1, Math.round((zb - za) / 600));
        for (let k = 0; k < n; k++) A.screw([(a + e) / 2, l.p, za + ((k + 0.5) * (zb - za)) / n], [0, 1, 0], { through, receive: frame.t, penetration: 40, type: 'structural_screw_5', label: 'cavity batten – stud (through the wind barrier)' });
      }
    }
  }
}
