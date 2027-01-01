// The timber and the foundation of a carport as parts: piers on pads, post bases, posts, beams, rafters on bevelled seat
// blocks, knee braces both ways with their bolts, plates, anchors and screws (geometry.js, sizing.js).
import { tubes } from '../house/piers.js';
import { clip } from '../../core/geometry.js';
import { ROLE } from '../../core/roles.js';
import { BRACE_GROUPS, crossBrace, longBrace, longPosts, pastTop } from './geometry.js';
import { plateOf } from './joints.js';

const STRUCT = { groups: ['structural'] };

/** Pads and piers with their bars, and the post bases. */
export function foundation(b, c, r) {
  const { g, pier } = r, K = c.rules.framing.carport, above = K.pier_above_ground_mm, n = 2 * g.n, base = g.w > 90 ? `post_base_${g.w}` : 'post_base', H = pier.depth + above, places = g.rows.flatMap((q) => g.ys.map((y) => [q.xc, y]));
  b.begin('Foundation: piers', `${n} piers ø200 on pads ${pier.B} × ${pier.B} × ${pier.t}, ${pier.depth} mm deep`);
  for (const [x, y] of places) {
    const sq = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [x + (i * pier.B) / 2, y + (j * pier.B) / 2, -pier.depth - pier.t]);
    b.shape({ name: 'Pad under a pier', role: ROLE.footing, poly: sq, n: [0, 0, 1], axis: [1, 0, 0], t: pier.t, colour: '#bdbdbd', layer: 'floor' });
    b.shape({ name: 'Concrete pier', role: ROLE.pier, poly: Array.from({ length: 12 }, (_, k) => [x + 100 * Math.cos((k * Math.PI) / 6), y + 100 * Math.sin((k * Math.PI) / 6), -pier.depth]), n: [0, 0, 1], axis: [1, 0, 0], t: H, colour: '#a8a8a8', layer: 'floor' });
    b.hardware({ id: base, pos: [x, y, g.foot - 6], n: [0, 0, 1], axis: [0, 1, 0], size: [g.d, g.w, 6], label: 'post base', note: 'cast into the pier, bolted to the post; the end of the post clear of the concrete' });
    b.shape({ name: 'post base', role: ROLE.hardware, poly: [[x - 10, y - 10, above - 0], [x + 10, y - 10, above], [x + 10, y + 10, above], [x - 10, y + 10, above]], n: [0, 0, 1], axis: [1, 0, 0], t: K.post_above_pier_mm - 6, colour: '#3b3b3b', hardware: { id: base, label: 'post base' } });
  }
  b.quantity('concrete_c25', n * (pier.B / 1000) ** 2 * (pier.t / 1000), `pads ${pier.B} × ${pier.B} × ${pier.t} under the piers`);
  b.item('concrete_pier', n * tubes(H), 'form tubes ø200, one on the other, under the posts of the carport');
  b.quantity('rebar_12', n * (4 * (H + 300) + 6 * (pier.B - 80)) / 1000, 'four bars in every pier, bent 300 mm out into the pad, and three bars each way in the pad');
  b.end();
}

/** Posts and beams, with the nailing plates between them. */
export function postsAndBeams(b, c, r) {
  const { g } = r, sec = `${g.w}x${g.d}`, plate = c.rules.framing.carport.plate, B = c.S.canopy.post_bracket[g.w], nails = plateOf(c, g, c.S.wind.duration).nails;
  b.begin('Frame: posts, beams and knee braces', `posts ${sec}, beams ${g.w}x${g.hb} ${c.gl}`);
  g.rows.forEach((q, k) => {
    g.ys.forEach((y, i) => {
      b.box({ name: 'Carport post', section: sec, role: ROLE.post, min: [q.x0, y - g.d / 2, g.foot], max: [q.x1, y + g.d / 2, q.zPost], groups: ['glulam'], origin: 'rule:carport.post', element: `carport/post/${k}/${i}`, note: 'treat the foot against water: oil or end-grain sealer' });
      for (const [x, s] of [[q.x0, -1], [q.x1, 1]]) b.hardware({ id: plate.id, pos: [x, y, q.zPost], n: [s, 0, 0], axis: [0, 0, 1], size: [...plate.size, 2], label: 'nailing plate post – beam', note: `one on each face, ${nails} anchor nails in each` });
      b.item('anchor_nail_40', 2 * nails, 'nailing plates post – beam');
      // across the row the plates give way: a bracket on the front and the back of the post, under the beam
      for (const s of [-1, 1]) b.angleBracket({ id: B.id, c: [q.xc, y + (s * g.d) / 2, q.zPost], nA: [0, s, 0], nB: [0, 0, -1], leg: B.leg_mm, legB: B.beam_leg_mm, width: B.width_mm, label: 'angle bracket post – beam', note: `the long leg on the post, on its front and its back, under the beam: it holds the push across the row; ${B.post.length} anchor nails in the post, the first at least ${Math.min(...B.post.map((p) => p[0]))} mm from its end, ${B.beam.length} in the beam` });
    });
    b.box({ name: 'Beam on the posts (bärlina)', section: `${g.w}x${g.hb}`, role: ROLE.beam, min: [q.x0, g.yE[0], q.zTop - g.hb], max: [q.x1, g.yE[1], q.zTop], groups: ['glulam'], origin: 'rule:carport.beam', element: `carport/beam/${k}`, note: 'in one piece over all the posts' });
  });
}

/** A brace as a polygon in its own plane: along low → up, half its depth to each side, cut plumb behind the post and along the top of the member. */
function braceShape(low, up, h, cuts) {
  const u = [up[0] - low[0], up[1] - low[1]].map((v) => v / Math.hypot(up[0] - low[0], up[1] - low[1])), v = [-u[1], u[0]], at = (p, a, q) => [p[0] + a * u[0] + q * v[0], p[1] + a * u[1] + q * v[1]];
  let P = [at(low, -600, -h / 2), at(up, 600, -h / 2), at(up, 600, h / 2), at(low, -600, h / 2)];
  for (const [n, k] of cuts) P = clip(P, n, k);
  return { P, u };
}

/** The knee braces of every post: across beside the rafter over it, along on the outer face of post and beam. */
export function braces(b, c, r) {
  const { g } = r, { section, d, pitch_mm: s } = g.brace, h = Number(section.split('x')[1]), t = 45, note = 'cut plumb behind the post and at its upper end, and along the top of the member; two bolts at each end';
  const part = (name, el, P, n, u, L) => b.part({ name, section, role: ROLE.kneeBrace, poly: P, n, axis: u, length: L, angleA: 45, angleB: 45, groups: BRACE_GROUPS, origin: 'rule:carport.brace', element: el, note });
  g.rows.forEach((q, k) => g.frames.forEach((f, i) => {
    // across: beside the rafter over the post
    const X = crossBrace(g, q), p = Math.max(g.past, g.w / 2), cut = 10 / g.ca, tk = 45 * g.tan;
    for (const { out, face } of f.sides) {
      const { P, u } = braceShape(X.low, X.up, h, [[[-q.sd, 0], -q.sd * q.xc + p], [[-g.tan, 1], g.zBeam + g.X * g.tan + g.hr / g.ca - cut], [[q.sd, 0], q.sd * X.up[0] + pastTop(g)]]), y0 = out > 0 ? face : face - t, L = spanOf(P, u);
      part('Knee brace across (snedsträva)', `carport/brace/x/${k}/${i}/${out}`, P.map(([x, z]) => [x, y0, z]), [0, 1, 0], [u[0], 0, u[1]], L);
      for (const e of [-1, 1]) {
        b.bolt({ pos: [X.up[0] + (e * s * g.ca) / 2, face + out * t, X.up[1] + (e * s * g.tan * g.ca) / 2], dir: [0, -out, 0], grip: t + g.tr, d, label: 'knee brace – rafter' });
        // one bolt through the post and the braces on both faces
        if (!g.double || out === f.sides[0].out) b.bolt({ pos: [X.low[0], face + out * t, X.low[1] + (e * s) / 2], dir: [0, -out, 0], grip: g.d + t * (g.double ? 2 : 1), d, label: 'knee brace – post' });
      }
    }
    // along: on the outer face
    if (!longPosts(g).includes(i)) return;
    const Y = longBrace(g, q, i), { P, u } = braceShape(Y.low, Y.up, h, [[[-Y.dir, 0], -Y.dir * g.ys[i] + Math.max(g.past, g.d / 2)], [[0, 1], q.zTop - 10 - (q.sd > 0 ? tk : 0)], [[Y.dir, 0], Y.dir * Y.up[0] + pastTop(g)]]), xo = q.sd > 0 ? q.x0 : q.x1, n = [-q.sd, 0, 0];
    part('Knee brace along (snedsträva)', `carport/brace/y/${k}/${i}`, P.map(([y, z]) => [xo, y, z]), n, [0, u[0], u[1]], spanOf(P, u));
    for (const e of [-1, 1]) {
      b.bolt({ pos: [xo - q.sd * t, Y.up[0] + (e * s) / 2, Y.up[1]], dir: [q.sd, 0, 0], grip: g.w + t, d, label: 'knee brace – beam' });
      b.bolt({ pos: [xo - q.sd * t, Y.low[0], Y.low[1] + (e * s) / 2], dir: [q.sd, 0, 0], grip: g.w + t, d, label: 'knee brace – post' });
    }
  }));
  b.end();
}
const spanOf = (P, u) => { const s = P.map((p) => p[0] * u[0] + p[1] * u[1]); return Math.max(...s) - Math.min(...s); };

/** The rafters on their seat blocks, screwed and anchored to both beams. */
export function rafters(b, c, r) {
  const { g, rafter } = r, xa = -g.X - g.ov, xb = g.X + g.ov, up = (x) => g.zU(x) + g.hr / g.ca, A = [1 * g.ca, 0, g.tan * g.ca];
  b.begin('Roof: rafters', `${rafter.section} c/c at most ${rafter.spacing}`);
  g.rafters.forEach((f, i) => {
    b.part({ name: 'Rafter', section: rafter.section, role: ROLE.rafter, poly: [[xa, g.zU(xa)], [xb, g.zU(xb)], [xb, up(xb)], [xa, up(xa)]].map(([x, z]) => [x, f.y0, z]), n: [0, 1, 0], axis: A, length: g.roof.length + g.hr * g.tan, angleA: g.pitch, angleB: 90 - g.pitch, groups: rafter.groups, origin: 'rule:carport.rafter', element: `carport/rafter/${i}`, note: `plumb cuts; on a bevelled seat block on each beam${f.frame == null ? '' : ', over a post: the knee brace is bolted to it'}` });
    g.rows.forEach((q, k) => {
      // the seat block: from the outer or inner edge where the rafter meets the beam, up to the pitch over its width
      b.part({ name: 'Rafter seat (bevelled block)', section: '45x145', role: ROLE.heelBlock, poly: [[q.x0, q.zTop], [q.x1, q.zTop], [q.x1, g.zU(q.x1)]].map(([x, z]) => [x, f.y0, z]), n: [0, 1, 0], axis: [1, 0, 0], length: g.w, angleA: g.pitch, ...STRUCT, origin: 'rule:carport.seat', element: `carport/seat/${i}/${k}`, note: `under the rafter, 0 to ${Math.round(g.zU(q.x1) - q.zTop)} mm high, cut to the pitch; its grain across the beam` });
      for (const dy of [10, 35]) { const x = q.x0 + g.w * 0.8, h = g.zU(x) - q.zTop; b.screw({ pos: [x, f.y0 + dy, g.zU(x)], dir: [0, 0, -1], through: h, receive: g.hb, penetration: 45, type: 'structural_screw_5', label: 'seat block – beam' }); }
      for (const [dx, dy] of f.frame == null ? [[0, 0]] : [[-g.w / 4, -8], [g.w / 4 - 10, 8]]) { const x = q.xc + dx; b.screw({ pos: [x, f.y0 + g.tr / 2 + dy, up(x)], dir: [0, 0, -1], through: up(x) - q.zTop, receive: g.hb, penetration: 80, type: 'structural_screw_8', label: 'rafter – beam (from above, + rafter anchors)' }); }
      for (const s of [-1, 1]) b.hardware({ id: 'truss_anchor', pos: [q.xc, f.y0 + (s > 0 ? g.tr : 0), q.zTop + 20], n: [0, s, 0], axis: [0, 0, 1], size: [170, 40, 2], label: 'rafter anchor', note: 'two on every rafter at each beam, one on each side' });
    });
  });
  b.end();
}
