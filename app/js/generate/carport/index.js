// A free-standing carport: a mono-pitch roof on two rows of posts, open all round (docs/carport.md). Sizes by calculation
// (sizing.js), the timber (frame.js), the roof with the layers, gutters and eaves of a house (house/rooflayers.js), then what
// the municipality and the builder want to know. The result has the form of the other generators: layout, loads, no wall members.
import { ROLE } from '../../core/roles.js';
import { percentOf } from '../../core/rounding.js';
import { axes } from '../../core/builder.js';
import { snow } from '../../structure/loads.js';
import { boltSlip } from '../../structure/canopy.js';
import { addFixings } from '../fixings.js';
import { checkType, checkNeighbour, siteClimate } from '../common.js';
import { frameOf } from '../house/roofplan.js';
import { covering, roofQuantities } from '../house/rooflayers.js';
import { drainage } from '../house/drainage.js';
import { eavesFinish } from '../house/eavesfinish.js';
import { result } from '../house/bracing.js';
import { braceCls } from './joints.js';
import { sizeCarport, sizingContext } from './sizing.js';
import { foundation, postsAndBeams, braces, rafters } from './frame.js';
import { inputFaults } from './input.js';
import { clearWidth, crossBrace, longBrace, longPosts } from './geometry.js';

/** @param {any} project @param {any} rules @param {any} b the builder @returns {{ loads: any, layout: any, members: Map<string, any> }} */
export function generateCarport(project, rules, b) {
  const faults = inputFaults(project, rules), size = (/** @type {any} */ x) => (Number.isFinite(x) ? x : 0), H = project.building ?? {};
  const empty = { kind: 'carport', length: size(H.length), depth: size(H.depth), zF: 0, zTop: size(H.clearHeight), zRidge: size(H.clearHeight), openings: {}, wallAxes: {}, groundZ: 0, wallDepth: 0 };
  for (const x of faults) b.message('error', x, 'carport.input');
  if (faults.length) return { loads: null, members: new Map(), layout: empty };
  const S = rules.structure, B = project.building, site = project.site ?? {}, roof = B.roof, cover = rules.framing.house_roof.coverings[roof.covering];
  const sn = snow(S, site.snowLoad ?? S.snow.default_sk, roof.pitch), safetyClass = project.settings.safetyClass ?? S.safety.default_class;
  const build = Number(cover.boarding.split('x')[0]) + cover.counter_batten + cover.batten + cover.tile_mm;
  const c = sizingContext({ project, cat: b.cat, rules, cov: { ...cover, build }, loads: { g: S.dead_loads.roof[roof.covering], snow: sn, safetyClass, serviceClass: 2 }, slip: (/** @type {any} */ br) => boltSlip(S, 2, br.d) });
  const loads = { ...c.loads, sk: site.snowLoad, gRoof: c.loads.g };
  if (roof.pitch < cover.min_pitch) b.message('error', `Roof pitch ${roof.pitch}° is below the minimum for ${roof.covering.replace(/_/g, ' ')} (${cover.min_pitch}°).`, 'roof.pitch');
  const r = sizeCarport(c);
  if (!r.g) { failed(b, c, r); climate(b, rules, project, c); return { loads, members: new Map(), layout: empty }; }
  c.rafter = r.t.rafter;
  foundation(b, c, r);
  postsAndBeams(b, c, r);
  braces(b, c, r);
  rafters(b, c, r);
  room(b, c, B, r.g);
  const top = roofOver(b, c, r, project);
  report(b, c, r);
  ground(b, c, r);
  climate(b, rules, project, c);
  const { g } = r, outline = [-g.X - g.ov - 22, g.yE[0] - 22, g.X + g.ov + 22, g.yE[1] + 22], m2 = ((outline[2] - outline[0]) * (outline[3] - outline[1])) / 1e6;
  checkType(b, rules.buildingTypes[project.settings.buildingType], m2, top.high, 'outside of the roof');
  b.message('info', `Building area ${m2.toFixed(1)} m²: a carport counts as a building, and open area counts too (SS 21054:2020). Taken here is the outside of the roof with its boards, the safe side: whether an overhang counts depends on how deep it is and how low its lowest point lies above the ground – ask the municipality when the area is close to a limit. Nearer than 30 m to the middle of a railway track, or 4.5 m to the boundary, it asks a permit (PBL 9 kap. 34 §).`, 'type.area');
  checkNeighbour(b, rules, project, m2);
  words(b, c, r, m2, top);
  addFixings(b, rules.framing, { support: r.rafter.spacing, eaves: top.out.eaves, barge: top.out.barge, closed: roof.covering === 'sheet_metal' });
  return { loads, members: new Map(), layout: { ...empty, zTop: g.zBeam, zRidge: top.high, roofOutline: outline, carport: plan(g, { ...r, gl: c.gl }, S.canopy.post_bracket[g.w]) } };
}

/** The room for the cars: between the posts, and between the knee braces at the height of the roof of a car. */
function room(b, c, B, g) {
  const car = c.rules.framing.carport.car, cars = B.cars || 1, inner = B.length - 2 * g.w, high = Math.round(clearWidth(g, car.height_mm));
  if (inner < cars * car.width_mm) b.message('warning', `Between the posts ${inner} mm; ${cars} × ${car.width_mm} mm is asked, one for each car (practice) – make the carport wider.`, 'carport.room');
  else if (high < cars * car.width_mm) b.message('warning', `Between the knee braces ${high} mm at the height of the roof of a car (${car.height_mm} mm above the ground), ${inner} mm between the posts; ${cars} × ${car.width_mm} mm is asked, one for each car (practice) – make the carport higher or wider.`, 'carport.room');
  if (B.depth + 2 * B.roof.overhang < car.length_mm) b.message('warning', `The roof is ${B.depth + 2 * B.roof.overhang} mm deep: a car sticks out of it (${car.length_mm} mm, practice).`, 'carport.room');
}

/** Nothing could be built: why, and what helps. */
function failed(b, c, r) {
  const B = c.project.building;
  if (r.fail === 'length') { b.message('error', `Rafters: ${Math.round(r.need)} mm along the slope is longer than any section in the catalogue – a narrower carport or a smaller overhang.`, 'carport.rafter'); return; }
  if (r.fail === 'posts') { b.message('error', B.posts && r.most ? `Carport: ${B.posts} posts in each row leave no room for the knee braces between them; the most that fit here is ${r.most}. Choose fewer posts, or let the app choose.` : 'Carport: no number of posts leaves room for the knee braces at this size – a deeper or a higher carport, or steel posts fixed in the ground designed by an engineer.', 'carport.posts'); return; }
  const x = r.rafter, span = Math.round(B.length / 1000 * 10) / 10;
  result(b, 'beam', 'Rafters', `${x.section} c/c ${x.spacing}`, x.result.checks, `no rafter in the catalogue spans the ${span} m between the rows of posts under this snow and wind: make the carport narrower, for one car, or have trusses or steel designed by an engineer.`, 'strength.rafter');
}

/** The covering, the boards round the roof, the gutter: the functions of a house roof with a ridge along y. */
function roofOver(b, c, r, project) {
  const { g } = r, HR = c.rules.framing.house_roof, F = frameOf('y'), roof = { ...project.building.roof, structure: 'ridge_beam', shape: 'mono', eaves: 'open' }, zT = (x) => g.zU(x) + g.hr / g.ca;
  const s = { id: 0, a0: g.yE[0], a1: g.yE[1], c0: -g.X, c1: g.X, mono: 1, ends: [null, null] };
  const R = { F, A: axes(b, { u: F.along, v: F.across }), HR, roof, cov: c.cov, build: c.cov.build, tan: g.tan, ca: g.ca, pitch: g.pitch, ov: g.ov, ovG: 0, ridgeBeam: true, lift: 0 };
  const h = { b, rules: c.rules, project, strips: [s], walls: [], outline: [[-g.X, -g.Y], [g.X, -g.Y], [g.X, g.Y], [-g.X, g.Y]], foundation: { zGround: 0 }, loads: c.loads }, out = { area: 0, eaves: 0, barge: 0, ridge: 0, gable: 0, eavesRuns: [], slopes: [] };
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
  if (r.fail) b.message('error', `Carport: no set of posts, beams and knee braces from the catalogue passes every check here; drawn is the nearest that was found with the largest posts and rafters – ${r.top.check} reaches ${percentOf(r.u)} %.`, 'carport.frame');
  const say = (kind, member, section, checks, code) => result(b, kind, member, section, checks, help, code);
  say('beam', 'Rafters', `${rafter.section} ${rafter.cls} c/c at most ${rafter.spacing}, ${Math.round((g.rows[1].xc - g.rows[0].xc) / g.ca)} mm between the beams`, rafter.result.checks, 'strength.rafter');
  say('beam', 'Rafters over the posts', `${rafter.section}, ${g.double ? 'two' : 'one'} over every post, with a knee brace at each end`, K.frameRafter, 'strength.rafter');
  say('beam', 'Beams on the posts (bärlinor)', `limträ ${g.w}x${g.hb} ${c.gl} over ${g.n} posts, ${Math.round(g.ys[1] - g.ys[0])} mm between them`, K.beam, 'strength.beam');
  say('stud', 'Posts', `${n} limträ ${g.w}x${g.d} ${c.gl}, up to ${Math.round(g.rows[1].zPost - g.foot)} mm long`, K.post, 'strength.post');
  say('joint', 'Knee braces (snedsträvor)', `${g.brace.section} ${braceCls(c, g.brace)} at 45°, bolted ${g.a} mm from the post, ${g.double ? 'on both faces of every post' : 'one across at every post'}, and one along the row in every bay`, K.brace, 'strength.brace');
  say('joint', 'Joints of post, beam and rafter', 'nailing plates, angle brackets, rafter anchors and screws', K.joint, 'strength.joint');
  say('joint', 'Post bases (stolpskor)', `${n} for a post ${g.w} wide, cast into the piers`, K.base, 'strength.postBase');
  shoe(b, c, r);
  say('foundation', 'Piers under the posts', `ø200 on pads ${pier.B} × ${pier.B} × ${pier.t}, ${pier.depth} mm in the ground`, K.pier, 'strength.foundation');
  b.infoLine('Wind on the open roof', `qp ${c.loads.qp.toFixed(2)} kN/m²; up ${(-c.coef.up.cf * c.loads.qp).toFixed(2)} and down ${(c.coef.down.cf * c.loads.qp).toFixed(2)} kN/m² over the whole roof, sideways ${r.drag.across.toFixed(1)} kN across and ${r.drag.along.toFixed(1)} kN along (characteristic)`);
  b.infoLine('Each post', `at most ${r.feet.down.toFixed(1)} kN down, ${r.feet.up.toFixed(1)} kN up and ${r.feet.H.toFixed(1)} kN sideways on its base (design); the top gives way ${Math.round(r.sway)} mm with the slip of the bolts`);
}

/** The post base: its capacity is not read in an approval, so what it has to carry is said. */
function shoe(b, c, { g, feet }) {
  const P = c.S.canopy.post_base[g.w], w = feet.both ?? { up: 0, H: feet.H }, s = feet.side;
  b.message('warning', `Post bases (stolpskor): their capacity has to come from the approval (ETA) of the shoe you choose, for a post ${g.w} mm wide. It has to carry at least ${feet.down.toFixed(1)} kN down and ${feet.up.toFixed(1)} kN up, with ${w.H.toFixed(1)} kN sideways at the same time as ${w.up.toFixed(1)} kN up, and ${s.H.toFixed(1)} kN sideways, the most, at the same time as ${Math.max(s.down, s.up).toFixed(1)} kN ${s.up > s.down ? 'up' : 'down'} (design values). Counted here with ${P.down_kN}, ${P.uplift_kN} and ${P.lateral_kN} kN from memory (rules/structure.yaml canopy.post_base).`, 'carport.postBase');
}

/** The ground: what carries the pads, and frost. */
function ground(b, c, r) {
  const F = c.project.building.foundation ?? {}, { ground: gr, frost, H0, first, engineer, depth, t } = r.pier, m = (H0 / 1000).toFixed(1);
  if (engineer) b.message('error', `Ground: in ${gr.name} the app does not work out how a pier holds the push and the uplift of the wind – a geotechnical engineer designs the foundation.${gr.kind === 'rock' ? ' On rock that is usually a short pier or a steel shoe anchored in drilled holes, not a dug one.' : ''} The piers drawn give an idea of the sizes only.`, 'foundation.ground');
  else b.message('info', `Ground: ${gr.kind ? gr.name : `not known, ${gr.kpa} kPa assumed`}. The piers are worked out in friction soil (sand, gravel, till)${F.groundwater ? ' with high groundwater: everything under the ground weighs less' : ' that is drained: the groundwater stays under the pads. When it can rise higher, say so under Foundation – the fill then holds much less'}.`, 'foundation.ground');
  if (!engineer && F.depth && depth > first) b.message('warning', `Piers ${depth} mm deep instead of ${first}: shallower ones do not hold the wind – uplift or the push at the top of the pier.`, 'foundation.depth');
  if (!frost) return;
  const why = gr.kind ? `${gr.name} heaves when it freezes` : 'the ground is not known and can heave when it freezes', rest = 'Fill round the piers with gravel or crushed stone: frozen ground also grips a pier at its side and lifts it.';
  if (depth + t >= H0) b.message('warning', `Frost: ${why}, to about ${m} m here where the snow is cleared away. The pads therefore stand ${depth + t} mm deep, under the frost. ${rest}${gr.kind ? '' : ' On sand, gravel or rock less is enough: find out which ground you have.'}`, 'foundation.frost');
  else b.message('warning', `Frost: ${why}, to about ${m} m here where the snow is cleared away, and the pads stand only ${depth + t} mm deep. Make the piers at least ${Math.ceil((H0 - t) / 100) * 100} mm deep, or have insulation in the ground round them designed. ${rest}`, 'foundation.frost');
}

function climate(b, rules, project, c) {
  siteClimate(b, rules, project.site ?? {}, true);
  b.message('info', 'Wind on an open roof: the coefficients of SS-EN 1991-1-4 7.3 were written down from memory, not read at the source (rules/structure.yaml canopy, verify) – the engineer checks them.', 'carport.wind');
  b.message('info', 'Planning basis: checked against the rules named in each message, not an approved structural design. The structural engineer and the municipality decide.', 'basis');
}

/** Info lines, dimensions and the steps of the work. */
function words(b, c, r, m2, top) {
  const { g, rafter, pier } = r, B = c.project.building, n = 2 * g.n, roof = B.roof;
  b.infoLine('Outside size', `posts ${B.length} × ${B.depth} mm, roof ${((g.X + g.ov + 22) * 2).toFixed(0)} × ${((g.yE[1] + 22) * 2).toFixed(0)} mm (${m2.toFixed(1)} m²), highest point ${Math.round(top.high)} mm`);
  b.infoLine('Room for cars', `${B.length - 2 * g.w} mm between the rows of posts, ${Math.round(clearWidth(g, c.rules.framing.carport.car.height_mm))} mm between the knee braces at ${c.rules.framing.carport.car.height_mm} mm above the ground, ${B.clearHeight} mm clear under the low beam`);
  b.infoLine('Roof', `${roof.covering.replace(/_/g, ' ')}, ${roof.pitch}°, ${top.out.area.toFixed(1)} m², mono-pitch, falls across the carport; rafters ${rafter.section} c/c at most ${rafter.spacing}`);
  b.dimension('front', [-g.X, 0, 0], [g.X, 0, 0], 'h', 'bottom', 0);
  b.dimension('front', [-g.X, 0, 0], [-g.X, 0, B.clearHeight], 'v', 'left', 0);
  b.step('piers', pier.engineer ? 'Piers: only after the design of the geotechnical engineer; the depth and the pads in the drawings are an example. Set out the posts and measure the diagonals.' : `Piers: set out the ${n} posts (measure the diagonals), dig to ${pier.depth + pier.t} mm, cast the pads with their bars, set the form tubes with four bars and cast them level at ${c.rules.framing.carport.pier_above_ground_mm} mm above the ground. Set the post bases in the wet concrete on a string line. Fill back with gravel in layers and compact it: the fill holds the carport down.`);
  b.step('posts', 'Posts: cut them to length (the high row is longer), seal the end grain, bolt them in the post bases and hold each one plumb with two temporary braces.');
  b.step('beams', 'Beams: lift each beam onto its row of posts with two people and a prop or a lift, plumb on the outer faces, nail the plates on both faces and an angle bracket under it on the front and the back of every post, its long leg on the post. Leave the temporary braces until the knee braces are bolted.');
  b.step('roof', 'Rafters: screw the seat blocks on the beams, lay the rafters over the posts first, then the others; screw them down from above and nail an anchor on each side.');
  b.step('knee_braces', `Knee braces: clamp them in place, drill through both members and bolt them with M${g.brace.d} carriage bolts, a washer under every nut. Tighten the nuts again after a year: the timber shrinks.`);
  const has = (id) => b.quantities.has(id), flashed = [has('eaves_flashing') && 'the eaves flashing (fotplåt) under the edge of the underlay', has('verge_flashing') && 'the verge flashing (vindskiveplåt) over the barge boards', has('mono_top_flashing') && 'the flashing of the high edge'].filter(Boolean);
  b.step('weathertight', `Roof boarding on the rafters, fascia and barge boards, underlay over the boarding (bottom to top, 10 cm overlap), then battens and covering${flashed.length ? `; with them ${flashed.join('; ')}` : ''}.`);
  b.step('gutter', 'Gutter along the low side with its downpipe; lead the water away from the piers.');
}

/** The numbers the drawings need (output/carportdrawing.js). */
const plan = (g, r, bracket) => ({ bracket: { post: bracket.leg_mm, beam: bracket.beam_leg_mm },
  X: g.X, Y: g.Y, ov: g.ov, w: g.w, d: g.d, hb: g.hb, a: g.a, foot: g.foot, pitch: g.pitch, ys: g.ys, yE: g.yE, rows: g.rows.map((q) => ({ x0: q.x0, x1: q.x1, xc: q.xc, zTop: q.zTop, zPost: q.zPost })), double: g.double,
  braces: g.rows.flatMap((q) => g.ys.map((_, i) => { const L = longBrace(g, q, i); return { x: q.xc, y: g.ys[i], sd: q.sd, dir: longPosts(g).includes(i) ? L.dir : 0, a: g.a, along: L.a, low: crossBrace(g, q).low[1], lowAlong: L.low[1] }; })),
  rafter: { section: r.rafter.section, spacing: r.rafter.spacing, ys: g.rafters.map((q) => q.y0), t: g.tr }, brace: g.brace, pad: { B: r.pier.B, t: r.pier.t, depth: r.pier.depth }, glulam: r.gl, post: `${g.w}x${g.d}`, beam: `${g.w}x${g.hb}`,
});
