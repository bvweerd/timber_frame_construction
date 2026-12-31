// A free-standing carport: a mono-pitch roof on two rows of posts, open all round (docs/carport.md). Sizes by calculation
// (sizing.js), the timber (frame.js), the roof with the layers, gutters and eaves of a house (house/rooflayers.js), then what
// the municipality and the builder want to know. The result has the form of the other generators: layout, loads, no wall members.
import { ROLE } from '../../core/roles.js';
import { axes } from '../../core/builder.js';
import { snow } from '../../structure/loads.js';
import { boltSlip } from '../../structure/canopy.js';
import { addFixings } from '../fixings.js';
import { checkType, checkNeighbour, municipalityOf, siteClimate } from '../common.js';
import { frameOf } from '../house/roofplan.js';
import { covering, roofQuantities } from '../house/rooflayers.js';
import { drainage } from '../house/drainage.js';
import { eavesFinish } from '../house/eavesfinish.js';
import { result } from '../house/bracing.js';
import { groundOf, frostInsulation } from '../house/groundwork.js';
import { sizeCarport, sizingContext } from './sizing.js';
import { foundation, postsAndBeams, braces, rafters } from './frame.js';
import { crossBrace, longBrace, longPosts } from './geometry.js';

/** @param {any} project @param {any} rules @param {any} b the builder @returns {{ loads: any, layout: any, members: Map<string, any> }} */
export function generateCarport(project, rules, b) {
  const S = rules.structure, B = project.building, site = project.site ?? {}, roof = B.roof, cover = rules.framing.house_roof.coverings[roof.covering];
  const sn = snow(S, site.snowLoad ?? S.snow.default_sk, roof.pitch), safetyClass = project.settings.safetyClass ?? S.safety.default_class;
  const build = Number(cover.boarding.split('x')[0]) + cover.counter_batten + cover.batten + cover.tile_mm;
  const c = sizingContext({ project, cat: b.cat, rules, cov: { ...cover, build }, loads: { g: S.dead_loads.roof[roof.covering], snow: sn, safetyClass, serviceClass: 2 }, slip: (/** @type {any} */ br) => boltSlip(S, 2, br.d) });
  const loads = { ...c.loads, gRoof: c.loads.g };
  if (roof.pitch < cover.min_pitch) b.message('error', `Roof pitch ${roof.pitch}° is below the minimum for ${roof.covering.replace(/_/g, ' ')} (${cover.min_pitch}°).`, 'roof.pitch');
  room(b, c, B);
  const r = sizeCarport(c), empty = { kind: 'carport', length: B.length, depth: B.depth, zF: 0, zTop: B.clearHeight, zRidge: B.clearHeight, openings: {}, wallAxes: {}, groundZ: 0, wallDepth: 0 };
  if (!r.g) { failed(b, c, r); climate(b, rules, project, c); return { loads, members: new Map(), layout: empty }; }
  c.rafter = r.t.rafter;
  foundation(b, c, r);
  postsAndBeams(b, c, r);
  braces(b, c, r);
  rafters(b, c, r);
  const top = roofOver(b, c, r, project);
  report(b, c, r);
  ground(b, c, r);
  climate(b, rules, project, c);
  const { g } = r, outline = [-g.X - g.ov - 22, g.yE[0] - 22, g.X + g.ov + 22, g.yE[1] + 22], m2 = ((outline[2] - outline[0]) * (outline[3] - outline[1])) / 1e6;
  checkType(b, rules.buildingTypes[project.settings.buildingType], m2, top.high);
  b.message('info', `Building area ${m2.toFixed(1)} m²: a carport counts as a building; taken here is the outside of the roof with its boards. Municipalities may leave out a narrow overhang – ask yours when the area is close to a limit.`, 'type.area');
  checkNeighbour(b, rules, project, m2);
  words(b, c, r, m2, top);
  addFixings(b, rules.framing, { support: r.rafter.spacing, eaves: top.out.eaves, barge: top.out.barge, closed: roof.covering === 'sheet_metal' });
  return { loads, members: new Map(), layout: { ...empty, zTop: g.zBeam, zRidge: top.high, roofOutline: outline, carport: plan(g, r) } };
}

/** The room between the posts for the cars. */
function room(b, c, B) {
  const car = c.rules.framing.carport.car, cars = B.cars ?? 1, post = 2 * 140, inner = B.length - post;
  if (inner < cars * car.width_mm) b.message('warning', `Between the posts about ${inner} mm; ${cars} × ${car.width_mm} mm is asked, one for each car (practice) – make the carport wider.`, 'carport.room');
  if (B.depth + 2 * B.roof.overhang < car.length_mm) b.message('warning', `The roof is ${B.depth + 2 * B.roof.overhang} mm deep: a car sticks out of it (${car.length_mm} mm, practice).`, 'carport.room');
}

/** Nothing could be built: why, and what helps. */
function failed(b, c, r) {
  const B = c.project.building;
  if (r.fail === 'length') { b.message('error', `Rafters: ${Math.round(r.need)} mm along the slope is longer than any section in the catalogue – a narrower carport or a smaller overhang.`, 'carport.rafter'); return; }
  const x = r.rafter, span = Math.round(B.length / 1000 * 10) / 10;
  result(b, 'beam', 'Rafters', `${x.section} c/c ${x.spacing}`, x.result.checks, `no rafter in the catalogue spans the ${span} m between the rows of posts under this snow and wind: make the carport narrower, for one car, or have trusses or steel designed by an engineer.`, 'strength.rafter');
}

/** The covering, the boards round the roof, the gutter: the functions of a house roof with a ridge along y. */
function roofOver(b, c, r, project) {
  const { g } = r, HR = c.rules.framing.house_roof, F = frameOf('y'), roof = { ...project.building.roof, structure: 'ridge_beam', shape: 'mono', eaves: 'open' }, zT = (x) => g.zU(x) + g.hr / g.ca;
  const s = { id: 0, a0: g.yE[0], a1: g.yE[1], c0: -g.X, c1: g.X, mono: 1, ends: [null, null] };
  const R = { F, A: axes(b, { u: F.along, v: F.across }), HR, roof, cov: c.cov, build: c.cov.build, tan: g.tan, ca: g.ca, pitch: g.pitch, ov: g.ov, ovG: 0, ridgeBeam: true, lift: 0 };
  const h = { b, rules: c.rules, project, strips: [s], walls: [], outline: [[-g.X, -g.Y], [g.X, -g.Y], [g.X, g.Y], [-g.X, g.Y]], foundation: { zGround: 0 }, loads: c.loads }, out = { area: 0, eaves: 0, barge: 0, ridge: 0, gable: 0, eavesRuns: [] };
  b.begin('Roof: covering', roof.covering.replace(/_/g, ' '));
  covering(h, R, { s, zT, cm: g.X + g.ov, ext: [0, 0], hT: g.hr }, out);
  // barge boards on the end rafters
  for (const [y, n] of [[g.yE[0], -1], [g.yE[1], 1]]) b.shape({ name: 'Barge board (vindskiva)', role: ROLE.bargeBoard, poly: [[-g.X - g.ov, 0], [g.X + g.ov, 0], [g.X + g.ov, 145], [-g.X - g.ov, 145]].map(([x, k]) => [x, y, zT(x) + (k - 100) / g.ca]), n: [0, n, 0], axis: [g.ca, 0, g.tan * g.ca], t: 22, colour: '#f1ede4', layer: 'cladding' });
  roofQuantities({ ...h, b: Object.assign(Object.create(b), { infoLine() {} }) }, R, out);
  b.end();
  b.begin('Roof: gutter and downpipe', '');
  // the pipe goes down along the outside of the braces on the low row
  for (const e of out.eavesRuns) e.facade = -g.X - 45;
  drainage(h, h, R, out);
  eavesFinish(h, h, R, out);
  b.end();
  return { out, high: zT(g.X + g.ov) + c.cov.build / g.ca, drainage: out.drainage };
}

/** What the calculation says: a result per member, with every check. */
function report(b, c, r) {
  const { g, checks: K, rafter, pier } = r, n = 2 * g.n, B = c.project.building;
  const help = B.posts ? 'let the app choose the number of posts, or make the carport smaller.' : 'the largest sizes of the rules were tried (rules framing.yaml carport): make the carport smaller or lower, or have an engineer design steel posts fixed in the ground.';
  if (r.fail) b.message('error', `Carport: no set of posts, beams and knee braces from the catalogue passes every check here; drawn is the one that comes nearest – its ${r.top.check} reaches ${Math.round(r.u * 100)} %.`, 'carport.frame');
  const say = (kind, member, section, checks, code) => result(b, kind, member, section, checks, help, code);
  say('beam', 'Rafters', `${rafter.section} ${rafter.cls} c/c at most ${rafter.spacing}, ${Math.round((g.rows[1].xc - g.rows[0].xc) / g.ca)} mm between the beams`, rafter.result.checks, 'strength.rafter');
  say('beam', 'Rafters over the posts', `${rafter.section}, ${g.double ? 'two' : 'one'} over every post, with a knee brace at each end`, K.frameRafter, 'strength.rafter');
  say('beam', 'Beams on the posts (bärlinor)', `limträ ${g.w}x${g.hb} GL30c over ${g.n} posts, ${Math.round(g.ys[1] - g.ys[0])} mm between them`, K.beam, 'strength.beam');
  say('stud', 'Posts', `${n} limträ ${g.w}x${g.d} GL30c, up to ${Math.round(g.rows[1].zPost - g.foot)} mm long`, K.post, 'strength.post');
  say('joint', 'Knee braces (snedsträvor)', `${g.brace.section} C24 at 45°, bolted ${g.a} mm from the post, ${g.double ? 'on both faces of every post' : 'one across at every post'}, and one along the row in every bay`, K.brace, 'strength.brace');
  say('joint', 'Joints of post, beam and rafter', 'nailing plates, rafter anchors and screws', K.joint, 'strength.joint');
  say('joint', 'Post bases (stolpskor)', `${n} cast into the piers`, K.base, 'strength.postBase');
  say('foundation', 'Piers under the posts', `ø200 on pads ${pier.B} × ${pier.B} × ${pier.t}, ${pier.depth} mm in the ground`, K.pier, 'strength.foundation');
  b.infoLine('Wind on the open roof', `qp ${c.loads.qp.toFixed(2)} kN/m²; up ${(-c.coef.up.cf * c.loads.qp).toFixed(2)} and down ${(c.coef.down.cf * c.loads.qp).toFixed(2)} kN/m² over the whole roof, sideways ${r.drag.across.toFixed(1)} kN across and ${r.drag.along.toFixed(1)} kN along (characteristic)`);
  b.infoLine('Each post', `at most ${r.feet.down.toFixed(1)} kN down, ${r.feet.up.toFixed(1)} kN up and ${r.feet.H.toFixed(1)} kN sideways on its base (design); the top gives way ${Math.round(r.sway)} mm with the slip of the bolts`);
}

/** The ground: what carries the pads, and frost. */
function ground(b, c, r) {
  const F = c.project.building.foundation ?? {}, gr = groundOf(c.S, F), list = c.rules.framing.carport.pier_depths_mm;
  if (gr.soft) b.message('error', `Ground: ${gr.name} carries no pads by a table value – a geotechnical engineer has to design the foundation. The checks here go on with ${gr.kpa} kPa.`, 'foundation.ground');
  else if (!gr.kind) b.message('info', `Ground: not known, ${gr.kpa} kPa assumed (rules/structure.yaml foundation.ground); choose the kind of ground when you know it.`, 'foundation.ground');
  if (r.pier.depth > (Number(F.depth) || list[0])) b.message(F.depth ? 'warning' : 'info', `Piers ${r.pier.depth} mm deep instead of ${Number(F.depth) || list[0]}: shallower ones do not hold the wind – uplift or the push at the top of the pier.`, 'foundation.depth');
  const frost = frostInsulation(c.S.foundation.frost, municipalityOf(c.rules, c.project.site)?.fgeo ?? 1), H0 = frost.H0 * 1000;
  if (gr.heaves !== false && r.pier.depth + r.pier.t < H0) b.message('info', `Frost: the ground freezes to about ${(H0 / 1000).toFixed(1)} m where the snow is cleared away. On ground that heaves (silt, clay, silty till) dig the piers down to that depth, or lay insulation in the ground round them; on sand, gravel or rock ${r.pier.depth} mm is enough.`, 'foundation.frost');
}

function climate(b, rules, project, c) {
  siteClimate(b, rules, project.site ?? {}, true);
  b.message('info', 'Wind on an open roof: the coefficients of SS-EN 1991-1-4 7.3 and the capacity of the post bases were written down from memory, not read at the source (rules/structure.yaml canopy, verify) – the engineer checks them.', 'carport.wind');
  b.message('info', 'Planning basis: checked against the rules named in each message, not an approved structural design. The structural engineer and the municipality decide.', 'basis');
}

/** Info lines, dimensions and the steps of the work. */
function words(b, c, r, m2, top) {
  const { g, rafter, pier } = r, B = c.project.building, n = 2 * g.n, roof = B.roof;
  b.infoLine('Outside size', `posts ${B.length} × ${B.depth} mm, roof ${((g.X + g.ov + 22) * 2).toFixed(0)} × ${((g.yE[1] + 22) * 2).toFixed(0)} mm (${m2.toFixed(1)} m²), highest point ${Math.round(top.high)} mm`);
  b.infoLine('Room for cars', `${B.length - 2 * g.w} mm between the rows of posts, ${B.clearHeight} mm clear under the low beam; the knee braces take the corners away: at a post the brace starts ${Math.round(Math.min(...g.rows.map((q) => crossBrace(g, q).low[1])))} mm above the ground`);
  b.infoLine('Roof', `${roof.covering.replace(/_/g, ' ')}, ${roof.pitch}°, ${top.out.area.toFixed(1)} m², mono-pitch, falls across the carport; rafters ${rafter.section} c/c at most ${rafter.spacing}`);
  b.dimension('front', [-g.X, 0, 0], [g.X, 0, 0], 'h', 'bottom', 0);
  b.dimension('front', [-g.X, 0, 0], [-g.X, 0, B.clearHeight], 'v', 'left', 0);
  b.step(`Piers: set out the ${n} posts (measure the diagonals), dig to ${pier.depth + pier.t} mm, cast the pads with their bars, set the form tubes with four bars and cast them level at ${c.rules.framing.carport.pier_above_ground_mm} mm above the ground. Set the post bases in the wet concrete on a string line. Fill back in layers and compact it: the fill holds the carport down.`);
  b.step('Posts: cut them to length (the high row is longer), seal the end grain, bolt them in the post bases and hold each one plumb with two temporary braces.');
  b.step('Beams: lift each beam onto its row of posts with two people and a prop or a lift, plumb on the outer faces, and nail the plates on both faces. Leave the temporary braces until the knee braces are bolted.');
  b.step('Rafters: screw the seat blocks on the beams, lay the rafters over the posts first, then the others; screw them down from above and nail an anchor on each side.');
  b.step(`Knee braces: clamp them in place, drill through both members and bolt them with M${g.brace.d} carriage bolts, a washer under every nut. Tighten the nuts again after a year: the timber shrinks.`);
  b.step('Roof boarding on the rafters, underlay over it (bottom to top, 10 cm overlap), then battens and covering; fascia and barge boards.');
  b.step('Gutter along the low side with its downpipe; lead the water away from the piers.');
}

/** The numbers the drawings need (output/carportdrawing.js). */
const plan = (g, r) => ({
  X: g.X, Y: g.Y, ov: g.ov, w: g.w, d: g.d, hb: g.hb, a: g.a, foot: g.foot, pitch: g.pitch, ys: g.ys, yE: g.yE, rows: g.rows.map((q) => ({ x0: q.x0, x1: q.x1, xc: q.xc, zTop: q.zTop, zPost: q.zPost })), double: g.double,
  braces: g.rows.flatMap((q) => g.ys.map((_, i) => { const L = longBrace(g, q, i); return { x: q.xc, y: g.ys[i], sd: q.sd, dir: longPosts(g).includes(i) ? L.dir : 0, a: g.a, along: L.a, low: crossBrace(g, q).low[1], lowAlong: L.low[1] }; })),
  rafter: { section: r.rafter.section, spacing: r.rafter.spacing, ys: g.rafters.map((q) => q.y0), t: g.tr }, brace: g.brace, pad: { B: r.pier.B, t: r.pier.t, depth: r.pier.depth }, post: `${g.w}x${g.d}`, beam: `${g.w}x${g.hb}`,
});
