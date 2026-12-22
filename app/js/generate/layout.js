// Layout: the dimensions every generator shares (levels, member sizes, roof geometry) and the openings resolved per
// wall. Ported from `indeling` in Buildplans ontwerpen/tuinhuis.js (docs/provenance.md).
import { rad } from '../core/geometry.js';
import { snow } from '../structure/loads.js';
import { sizeHeader } from '../structure/members.js';

/** Positions (lower edge) of members of width w between a0 and a1, at most c centre to centre, first and last at the ends. */
export function spacedPositions(a0, a1, w, c = 600) {
  const n = Math.max(1, Math.ceil((a1 - a0 - w) / c - 1e-9)), s = (a1 - a0 - w) / n;
  return Array.from({ length: n + 1 }, (_, i) => a0 + i * s);
}

/**
 * Fill a0..a1 with boards of width w and gap g: full boards, the last one ripped so the surface is filled; a last
 * strip under `min` makes the last two boards equally ripped. Ported from Buildplans `verdeelPlanken`.
 * @returns {{ a0: number, a1: number, rip?: number }[]}
 */
export function fillBoards(a0, a1, w, gap, min = 60) {
  const S = a1 - a0, rip = (b) => (b < w - 0.01 ? b : undefined);
  if (S <= w) return [{ a0, a1, rip: rip(S) }];
  const n = Math.ceil((S + gap) / (w + gap) - 1e-6);
  const last = S - (n - 1) * (w + gap);
  if (last < min) {
    if (n === 2) { const b2 = (S - gap) / 2; return [{ a0, a1: a0 + b2, rip: rip(b2) }, { a0: a1 - b2, a1, rip: rip(b2) }]; }
    const b2 = (w + last) / 2, out = [];
    for (let i = 0; i < n; i++) { const a = a0 + i * (w + gap) - (i === n - 1 ? w - b2 : 0), b = i >= n - 2 ? b2 : w; out.push({ a0: a, a1: a + b, rip: rip(b) }); }
    return out;
  }
  const out = [];
  let a = a0;
  for (let i = 0; i < n; i++) { const b = i === n - 1 ? Math.min(w, last) : w; out.push({ a0: a, a1: a + b, rip: rip(b) }); a += b + gap; }
  return out;
}

/** First entry of a size table whose limit is ≥ x. @param {{depth: number}[]} table @param {string} key @param {number} x */
const fromTable = (table, key, x) => (table.find((r) => x <= r[key]) ?? table[table.length - 1]).depth;

/**
 * @param {import('../core/project.js').Project} project
 * @param {any} rules
 * @param {import('../core/builder.js').Builder} b
 */
export function layout(project, rules, b) {
  const B = project.building, R = rules.framing;
  const L = B.length, D = B.depth, X = L / 2, Y = D / 2;
  const a = rad(B.roof.pitch), ta = Math.tan(a), ca = Math.cos(a), sa = Math.sin(a);
  const ov = B.roof.overhang;
  const tP = Number(R.cladding.board.split('x')[0]);             // cladding thickness
  const [ts, ws] = R.wall.stud_section.split('x').map(Number);    // stud 45 × 95
  const joistSpan = D - 2 * tP - 2 * ts;
  const zB0 = R.floor.height_above_ground_mm;                    // underside of the rim joists
  const hJ = fromTable(R.floor.joist_depths, 'max_span_mm', joistSpan);
  const floorT = Number(R.floor.floor_boards.split('x')[0]);
  const zF = zB0 + hJ + floorT;                                  // top of the floor
  const zTop = zF + B.wallHeight;                                // top of the top plate
  const hR = fromTable(R.roof.rafter_depths, 'max_slope_mm', D / 2 / ca);   // rafter 45 × hR
  const yw = Y - tP;                                             // outside of the framing, front and back
  const zU = (y) => zTop + (yw - Math.abs(y)) * ta;             // underside of the rafters (through the outer top corner of the wall)
  const zR = (y) => zU(y) + hR / ca;                             // top of the rafters = underside of the roof boarding
  const zRidge = zR(0) + 20 + 5;
  const groups = (g) => ({ groups: g });
  const TREATED = groups(['treated', 'structural']), STRUCT = groups(['structural']), BOARDS = groups(['boards']);
  // loads for the structural sizing (rules/structure.yaml): snow by the site's sk and the roof pitch, roof dead load
  // per m² of roof surface → per m² of plan; service class 1 inside a heated building, otherwise 2
  const S = rules.structure, sk = project.site?.snowLoad ?? S.snow.default_sk;
  const sn = snow(S, sk, B.roof.pitch);
  const gRoof = S.dead_loads.roof[B.roof.covering] / ca;
  const serviceClass = project.heated ? 1 : 2, safetyClass = project.settings.safetyClass ?? S.safety.default_class;
  // tributary width of the roof on a wall: eaves walls half the depth + the overhang, gable walls half a rafter spacing + the overhang
  const tributary = (wall) => (wall === 'front' || wall === 'back' ? Y + ov : R.roof.rafter_spacing_mm / 2 + ov);
  const headers = new Map();
  /** Header over an opening, sized by calculation (structure/members.js); cached per opening. */
  const headerFor = (o) => {
    if (!headers.has(o.id)) headers.set(o.id, sizeHeader({ S, cat: b.cat, choice: o.header ?? 'auto', opening: o.width, wallDepth: ws, ts, plate: o.kind === 'door' ? undefined : { b: ws, cls: 'C24' }, load: { g: gRoof, q: sn.s, width: tributary(o.wall) }, snow: sn, serviceClass, safetyClass }));
    return headers.get(o.id);
  };
  const headerDepth = (o) => headerFor(o).depth;

  // wall frames: start and end along u (front/back run through, left/right between them)
  const yz = yw - ws;
  const frames = { front: [-X + tP, X - tP], back: [-X + tP, X - tP], left: [-yz, yz], right: [-yz, yz] };
  const c = { project, rules, b, L, D, X, Y, ta, ca, sa, ov, tP, ts, ws, joistSpan, zB0, hJ, zF, zTop, hR, yw, yz, zU, zR, zRidge, TREATED, STRUCT, BOARDS, headerDepth, headerFor, frames, loads: { sk, snow: sn, gRoof, serviceClass, safetyClass } };
  Object.assign(c, resolveOpenings(c));
  return c;
}

/** Record the calculation of a header (b.strength) and report it: info when it passes, an error naming the check when not. */
export function reportHeader(b, o, H, extra = '') {
  const pct = (u) => `${Math.round(u * 100)} %`;
  const name = `${H.kind === 'solid' ? `${H.plies ?? 2} × ${H.section} ${H.cls}` : `limträ ${H.section} ${H.cls}`} on ${H.jacks} jack stud${H.jacks > 1 ? 's' : ''} each side`;
  b.strength.push({ kind: 'beam', member: `Header ${o.id}`, section: name, span: H.L, jacks: H.jacks, load: H.load, ok: H.ok, utilisation: H.result?.utilisation, governs: H.result?.governs, checks: H.result?.checks ?? [] });
  if (!H.result) return;
  if (H.ok) b.message('info', `Header ${o.id} (${o.wall}, opening ${o.width} mm): ${name}, utilisation ${pct(H.result.utilisation)} (${H.result.governs}; line load ${H.load.uls.toFixed(2)} kN/m ULS${extra}).`, 'strength.header');
  else if (!['auto', 'solid', 'glulam', undefined].includes(o.header)) b.message('error', `Strength: header ${o.id} – the chosen section, ${name}, reaches ${pct(H.result.utilisation)} in ${H.result.governs}; it is not replaced – choose another section or auto.`, 'strength.header');
  else b.message('error', `Strength: header ${o.id} – no ${o.header === 'solid' ? 'solid' : o.header === 'glulam' ? 'glulam' : ''} section passes; the largest, ${name}, reaches ${pct(H.result.utilisation)} in ${H.result.governs}${extra}${o.header === 'solid' ? ' – a narrower opening, more support (a post or a wall under the load) or a glulam (limträ) header' : ''}.`, 'strength.header');
}

/**
 * Openings per wall in local coordinates { id, kind, u0, u1, z0, z1 } (z from the top of the floor). Door height and
 * window sill follow the rules when the project leaves them open; an opening that does not fit is reported and not
 * framed – never moved.
 */
function resolveOpenings(c) {
  const { project, rules, b, ts, frames, headerDepth, headerFor } = c, R = rules.framing.opening, wh = project.building.wallHeight;
  const doorHeight = (o) => o.height ?? (R.door_heights_mm.find((h) => wh - ts - headerDepth(o) >= h) ?? R.door_heights_mm[R.door_heights_mm.length - 1]);
  const doors = project.building.openings.filter((o) => o.kind === 'door');
  const doorHead = doors.length ? Math.max(...doors.map(doorHeight)) : R.door_heights_mm[0];
  /** @type {Record<string, any[]>} */
  const perWall = { front: [], back: [], left: [], right: [] };
  for (const o of project.building.openings) {
    if (!perWall[o.wall]) { b.message('error', `Opening ${o.id} is on an unknown wall "${o.wall}".`, 'opening.wall'); continue; }
    const top = wh - ts - headerDepth(o);                  // highest head under the header
    let z0, z1;
    if (o.kind === 'door') {
      z0 = 0; z1 = doorHeight(o);
      if (z1 > top) { b.message('error', `Door ${o.id}: ${z1} mm high does not fit under the header (max ${Math.round(top)} mm).`, 'opening.height'); continue; }
    } else {
      let h = o.height ?? 800;
      if (o.sill == null && top - h < R.min_sill_mm) {
        h = Math.max(500, Math.floor((top - R.min_sill_mm) / 100) * 100);
        b.adjusted(`Window ${o.id} is too high for this wall (sill at least ${R.min_sill_mm} + header): height ${h} mm used.`);
      }
      const sill = o.sill ?? Math.max(R.min_sill_mm, Math.min(R.max_sill_mm, Math.min(doorHead, top) - h));
      z0 = sill; z1 = sill + h;
      if (z1 > top + 0.5) { b.message('error', `Window ${o.id}: head at ${Math.round(z1)} mm is above the header (max ${Math.round(top)} mm).`, 'opening.height'); continue; }
    }
    const header = headerFor(o);
    if (!header.depth) { b.message('error', `Opening ${o.id}: no glulam (limträ) beam in the catalogue fits in a ${c.ws} mm wall.`, 'material.glulam'); continue; }
    // king stud + the jack studs the calculation asks for, each side; k = their width
    const u0 = o.centre - o.width / 2, u1 = o.centre + o.width / 2, [f0, f1] = frames[o.wall], k = (1 + header.jacks) * ts;
    // they must stay inside the frame, clear of the end stud
    // 5 mm: the same gap the stud grid keeps to an opening (walls.js `free`), so the end stud stays
    if (u0 - k < f0 + ts + 5 || u1 + k > f1 - ts - 5) { b.message('error', `Opening ${o.id} does not fit in the ${o.wall} wall: it needs ${o.width + 2 * k} mm with its studs, clear of the corner.`, 'opening.fit'); continue; }
    if (u0 - k - (f0 + ts) < R.clearance_to_corner_mm || (f1 - ts) - (u1 + k) < R.clearance_to_corner_mm) b.message('warning', `Opening ${o.id} is less than ${R.clearance_to_corner_mm} mm from the corner of the ${o.wall} wall.`, 'opening.corner');
    const clash = perWall[o.wall].find((q) => u0 - k < q.u1 + q.k && u1 + k > q.u0 - q.k);
    if (clash) { b.message('error', `Openings ${clash.id} and ${o.id} overlap in the ${o.wall} wall (including their studs).`, 'opening.overlap'); continue; }
    reportHeader(b, o, header);
    perWall[o.wall].push({ id: o.id, kind: o.kind, u0, u1, z0, z1, hinge: o.hinge, header, k });
  }
  for (const w of Object.keys(perWall)) perWall[w].sort((p, q) => p.u0 - q.u0);
  return { openings: perWall, doorHead };
}
