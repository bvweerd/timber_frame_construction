// Details for who builds the foundation and lays the floor heating: the groundwork beside the edge of the slab or the
// strip footing, the corner of the edge seen from above, a pipe through the slab, and the heating pipes in the slab
// and on a timber floor. Drawn from the numbers in layout.slab.ground and layout.heating (groundwork.js,
// floorheating.js), not from parts: none of it is in the 3D model.
import { basementDetails } from './basementdrawing.js';
import { BLUE, GREEN, WOOD, area, dim, mapped, pl, rect } from './detailkit.js';

const F0 = { r: [1, 0, 0], up: [0, 0, 1], n: [0, 1, 0] }, SOIL = '#e7dfd0', STONE = '#d8d0c4', EPS = '#dfe9f7', CONC = '#c9c9c9', FROST = '#cfe3f5';
const base = (title, box, s = 0.2, scales = [20]) => ({ structure: true, s, scales, title, F: F0, c: 0, box, hide: () => true });
const bar = (g, x, z, r = 12) => `<circle cx="${g.X(x).toFixed(1)}" cy="${g.Z(z).toFixed(1)}" r="${Math.max(2, r * (g.X(1) - g.X(0))).toFixed(1)}" fill="#b3261e"/>`;
const ring = (g, x, z, r, fill = '#fff', stroke = '#222', w = 1.2) => `<circle cx="${g.X(x).toFixed(1)}" cy="${g.Z(z).toFixed(1)}" r="${(r * (g.X(1) - g.X(0))).toFixed(1)}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`;
/** The bars across a width w at x0, n of them. */
const across = (g, x0, w, z, n, c) => Array.from({ length: n }, (_, i) => bar(g, x0 + c + ((w - 2 * c) * i) / (n - 1), z)).join('');

/** Ground, stone, drain and frost insulation left of a foundation whose outside is x = 0. */
function besideIt(g, G, B, xo) {
  const { zDig, bottom, ground, frost } = G, zi = Math.min(ground - 200, bottom + 250), slope = (x) => (x * 0.03);
  const fr = frost ? area(g, [[xo - frost.side, zi + slope(-frost.side)], [xo, zi], [xo, zi + frost.t], [xo - frost.side, zi + frost.t + slope(-frost.side)]], FROST) : '';
  return rect(g, B[0], B[1], B[2], ground, SOIL, 'none') + area(g, [[xo - G.over, zDig], [xo - G.over - 150, ground - 300], [xo, ground - 300], [xo, zDig]], STONE, 'none')
    + pl(g, [[xo - G.over - 150, ground - 300], [xo - G.over, zDig]], '#2f6b3a', 1.6, '5 3') + pl(g, [[xo - G.over - 150, ground - 300], [xo, ground - 300]], '#2f6b3a', 1.6, '5 3') + fr + pl(g, [[B[0], ground - 0.05 * (xo - B[0])], [xo, ground]], '#222', 2);
}
const drainPipe = (g, G) => ring(g, -G.drain.off, G.zDig + 55, 55, '#fff', BLUE, 2);

/** Groundwork, reinforcement and frost insulation at the edge of the slab. */
function slabEdge(model, t, heavy = false) {
  const L = model.layout, S = L.slab, G0 = S?.ground, tv = mapped(t); if (!G0 || S.kind === 'crawl' || (heavy && !S.across)) return null;
  const G = heavy && G0.heavy ? { ...G0, zDig: G0.zDig - G0.heavy.more, stone: G0.heavy.stone } : G0;
  const [w, d] = S.edge, B = G.bars, f = G.frost, box = [-Math.max(G.over + 300, (f?.side ?? 0) + 250), G.zDig - 130, w + (heavy ? Math.max(750, S.across.length - w + 150) : 750), 160], c = B.cover_mm, zb = G.bottom;
  const low = -d + c + 6, high = -c - 6;
  return { ...base(t(heavy ? 'The edge of the slab under a heavy post: bars at the top across it, deeper stone' : 'Groundwork, bars and frost insulation at the edge of the slab'), box, 0.2, [20, 25]),
    under: (g) => { return besideIt(g, G, box, 0) + rect(g, 0, G.zDig, box[2] + 10, zb, STONE, 'none') + pl(g, [[-G.over, G.zDig], [box[2] + 10, G.zDig]], '#2f6b3a', 1.6, '5 3') + rect(g, 0, zb, box[2] + 10, -100, EPS) + rect(g, 0, -100, box[2] + 10, 0, CONC, 'none') + rect(g, 0, -d, w, 0, CONC, 'none') + pl(g, [[box[2], -100], [w, -100], [w, -d], [0, -d], [0, 0], [box[2], 0]], '#222', 1) + area(g, [[-100, zb], [0, zb], [0, 0], [-100, -10]], EPS) + pl(g, [[box[2], zb], [-15, zb], [-15, -30]], GREEN, 2.2); },
    marks: (g) => drainPipe(g, G) + across(g, 0, w, low, B.low, c + 6) + across(g, 0, w, high - (heavy ? 12 : 0), S.edgeHigh ?? 2, c + 6) + (heavy ? pl(g, [[c + 6, high - 200], [c + 6, high], [S.across.length, high]], BLUE, 2.4) : '') + pl(g, [[c, -52], [box[2], -52]], '#222', 1.2, '7 3') + dim(g, [0, G.zDig - 60], [-G.over, G.zDig - 60]) + (f ? dim(g, [0, G.ground + 60], [-f.side, G.ground + 60]) : '') + dim(g, [w + 330, G.zDig], [w + 330, zb]) + dim(g, [w + 330, zb], [w + 330, -100]) + dim(g, [w + 330, -100], [w + 330, 0]) + dim(g, [box[0] + 60, G.zDig], [box[0] + 60, G.ground - 25], `${Math.round(G.ground - G.zDig)}`),
    notes: [
      ...(heavy ? [{ at: [w + 120, high], to: [w + 330, 130], text: tv('ø12 c/c {cc} at the top across the edge, 200 bent down at the outside, {l} mm into the house: it holds the edge level under the post', { cc: S.across.cc, l: S.across.length }) }] : []),
      { at: [c + 6, low], to: [w + 130, -d - 60], text: tv('{n} ø12 in the edge: {l} low, {h} high, cover {c}, laps {lap}, corner bars at the corners (the engineer decides them)', { n: B.edge, l: B.low, h: S.edgeHigh ?? 2, c, lap: B.lap }) },
      { at: [w + 200, -52], to: [w + 170, 90], text: t('mesh ø6 c/c 150 in the middle of the slab on spacers, over the edge bars') },
      { at: [-50, -150], to: [-230, 90], text: tv('edge element: at least {n} mm EPS on the outside of the edge{r}', { n: f?.edgeT ?? 100, r: f ? t(' (the frost rule asks it)') : '' }) },
      { at: [-15, zb + 60], to: [w + 480, zb + 70], text: t('radon and moisture membrane under the EPS, up between the edge element and the concrete; laps 200 taped') },
      ...(f ? [{ at: [-f.side * 0.5, G.ground - 150], to: [-f.side * 0.62, 100], text: tv('frost insulation (markisolering) {t} mm, {a} wide, {b} at the outward corners, falling away from the house; only on ground that heaves', { t: f.t, a: f.side, b: f.corner }) }] : []),
      { at: [-G.drain.off, G.zDig + 55], to: [-G.drain.off - 330, G.zDig + 40], text: tv('drain 110 mm in crushed stone, lower than the insulation of the slab, falling at least {f} mm per m', { f: G.drain.fall * 1000 }) },
      { at: [w + 520, G.zDig + 60], to: [w + 600, G.zDig - 60], text: tv('washed crushed stone (makadam) {n} mm, compacted, on geotextile (green) on undisturbed ground', { n: G.stone }) },
      { at: [box[0] + 150, G.ground - 40], to: [box[0] + 130, 60], text: t('the ground falls 1:20 over 3 m away from the house') },
    ] };
}

/** The same where a heavy post stands on it (edgeacross.js). */
const slabEdgeHeavy = (model, t) => slabEdge(model, t, true);

/** Groundwork and bars of the strip footing of a crawl space. */
function footingEdge(model, t) {
  const L = model.layout, S = L.slab, G = S?.ground, tv = mapped(t); if (!G || S.kind !== 'crawl' || S.basement) return null;
  const B = G.bars, f = G.frost, wide = 105, z0 = G.bottom, zt = z0 + 200, zi = S.zGround ?? G.ground, box = [-Math.max(G.over + 300, (f?.side ?? 0) + 250), G.zDig - 130, 1100, zi + 420], c = B.cover_mm;
  return { ...base(t('Groundwork, bars and frost insulation at the footing of the crawl space'), box),
    under: (g) => besideIt(g, G, box, 0) + area(g, [[0, G.zDig], [290 + wide + 400, G.zDig], [290 + wide + 550, zi], [0, zi]], '#efe9dc', 'none') + rect(g, -wide - 400, G.zDig, 290 + wide + 400, z0, STONE, 'none') + pl(g, [[-G.over, G.zDig], [290 + wide + 400, G.zDig], [290 + wide + 550, zi]], '#2f6b3a', 1.6, '5 3') + rect(g, 290, zi, box[2] + 10, zi + 100, EPS) + pl(g, [[290, zi], [box[2], zi]], GREEN, 2.2) + rect(g, -wide, z0, 290 + wide, zt, CONC) + Array.from({ length: Math.ceil((box[3] - zt) / 200) }, (_, i) => rect(g, 0, zt + i * 200, 290, zt + (i + 1) * 200 - 10, '#d4d0c6')).join(''),
    marks: (g) => drainPipe(g, G) + across(g, -wide, 500, z0 + c + 6, B.low, c + 6) + dim(g, [-wide, z0 - 40], [290 + wide, z0 - 40]) + (f ? dim(g, [0, G.ground + 70], [-f.side, G.ground + 70]) : '') + dim(g, [box[0] + 60, G.zDig], [box[0] + 60, G.ground - 25], `${Math.round(G.ground - G.zDig)}`),
    notes: [
      { at: [290 + wide - c, z0 + c], to: [830, z0 + 60], text: tv('{n} ø12 at the bottom of the footing, cover {c}, laps {lap}, corner bars at the corners (the engineer decides them)', { n: B.low, c, lap: B.lap }) },
      { at: [145, zt + 300], to: [520, zi + 300], text: t('foundation wall of light clinker blocks 290 in mortar, rendered outside, the vents above the ground') },
      ...(f ? [{ at: [-f.side * 0.5, Math.min(G.ground - 200, G.bottom + 250) + 45], to: [-f.side * 0.6, G.ground + 230], text: tv('frost insulation (markisolering) {t} mm, {a} wide, {b} at the outward corners, falling away from the house; only on ground that heaves', { t: f.t, a: f.side, b: f.corner }) }] : []),
      { at: [-G.drain.off, G.zDig + 55], to: [-G.drain.off - 280, G.zDig + 40], text: tv('drain 110 mm in crushed stone beside the footing, falling at least {f} mm per m', { f: G.drain.fall * 1000 }) },
      { at: [200, G.zDig + 60], to: [560, G.zDig - 60], text: tv('washed crushed stone (makadam) {n} mm, compacted, on geotextile (green) on undisturbed ground', { n: G.stone }) },
      { at: [800, zi + 50], to: [900, zi + 240], text: t('EPS on the moisture barrier on the ground of the crawl space; stone or sand under it, falling to a drained low point') },
    ] };
}

/** The corner of the slab edge from above: which bar goes where. */
function edgeCorner(model, t) {
  const S = model.layout.slab, G = S?.ground, tv = mapped(t); if (!G || S.kind === 'crawl') return null;
  const [w] = S.edge, B = G.bars, c = B.cover_mm, n = B.low, xs = Array.from({ length: n }, (_, i) => c + 6 + ((w - 2 * c - 12) * i) / (n - 1)), E = 1150;
  return { ...base(t('Corner of the slab edge seen from above: the bottom bars'), [-190, -190, E, E], 0.32, [10, 20]),
    under: (g) => area(g, [[-100, -100], [E + 10, -100], [E + 10, 0], [0, 0], [0, E + 10], [-100, E + 10]], EPS) + rect(g, 0, 0, E + 10, E + 10, '#eeeeea') + area(g, [[0, 0], [E + 10, 0], [E + 10, w], [w, w], [w, E + 10], [0, E + 10]], CONC) + pl(g, [[0, -100], [0, 0]], '#222', 1),
    marks: (g) => xs.map((x) => pl(g, [[x + 30, x], [E, x]], '#b3261e', 1.8) + pl(g, [[x, x + 30], [x, E]], '#b3261e', 1.8) + pl(g, [[x + 14, x + 14 + 750], [x + 14, x + 14], [x + 14 + 750, x + 14]], '#222', 3)).join('') + dim(g, [xs[0] + 14, -60], [xs[0] + 764, -60], '750') + dim(g, [0, E - 60], [w, E - 60]),
    notes: [
      { at: [700, xs[0]], to: [820, w + 120], text: tv('straight bars ø12 (red) end at the corner; {n} at the bottom, {h} at the top', { n, h: S.edgeHigh ?? 2 }) },
      { at: [xs.at(-1) + 14, 520], to: [w + 260, 640], text: tv('a corner bar (black) beside every bar, legs 750: the lap of {lap} mm in both directions', { lap: B.lap }) },
      { at: [-50, 700], to: [-120, 900], text: t('edge elements glued and screwed together at the corner, a corner element or a mitred joint; strut them outside before the pour') },
      { at: [w + 420, w + 420], to: [w + 500, w + 520], text: t('the mesh of the slab lies over the edge bars and is tied to them') },
    ] };
}

/** A pipe through the slab and its membrane. */
function pipeThrough(model, t) {
  const S = model.layout.slab, G = S?.ground, tv = mapped(t); if (!G || S.kind === 'crawl' || !G.pipes) return null;
  const zb = G.bottom, box = [-520, G.zDig - 230, 620, 230];
  return { ...base(t('A drain through the slab and the radon membrane'), box, 0.32, [10, 20]),
    under: (g) => rect(g, box[0] - 10, box[1] - 10, box[2] + 10, G.zDig, SOIL, 'none') + rect(g, box[0] - 10, G.zDig, box[2] + 10, zb, STONE, 'none') + rect(g, box[0] - 10, zb, box[2] + 10, -100, EPS) + Array.from({ length: Math.round((-100 - zb) / 100) - 1 }, (_, i) => pl(g, [[box[0], zb + 100 * (i + 1)], [box[2], zb + 100 * (i + 1)]], '#888', 0.7)).join('') + rect(g, box[0] - 10, -100, box[2] + 10, 0, CONC),
    marks: (g) => pl(g, [[box[0], -50], [-75, -50]], '#222', 1.2, '7 3') + pl(g, [[75, -50], [box[2], -50]], '#222', 1.2, '7 3') + rect(g, -70, -102, 70, 0, '#f0c9c0') + area(g, [[-55, 150], [55, 150], [55, G.zDig - 60], [box[2] + 10, G.zDig - 80], [box[2] + 10, G.zDig - 190], [-55, G.zDig - 165]], '#c98f5a') + pl(g, [[box[0], zb], [-62, zb], [-62, zb + 90]], GREEN, 2.6) + pl(g, [[62, zb + 90], [62, zb], [box[2], zb]], GREEN, 2.6) + rect(g, -78, zb + 60, -55, zb + 82, '#222') + rect(g, 55, zb + 60, 78, zb + 82, '#222'),
    notes: [
      { at: [0, 100], to: [210, 160], text: t('drain 110 to the place and level of the plumber, capped until it is used; it falls at least 10 mm per m under the slab') },
      { at: [66, zb + 72], to: [330, zb + 130], text: t('radon collar (radonstos) round the pipe with a hose clamp, taped to the membrane: the slab must be airtight against radon') },
      { at: [-63, -50], to: [-260, 120], text: t('soft strip round the pipe through the concrete, the joint on top sealed (radon, smell)') },
      { at: [-300, zb], to: [-420, zb + 110], text: t('membrane on the levelled stone; the lap of the next length away from the pipe') },
      { at: [400, G.zDig - 130], to: [480, G.zDig + 60], text: t('the pipe in its trench bedded in sand, tested before it is covered') },
      { at: [-200, -50], to: [-430, 60], text: tv('mesh cut round the pipe, one extra bar ø12 on both sides, {l} long', { l: 1000 }) },
    ] };
}

/** Heating pipes in the slab beside an inner wall. */
function pipesInSlab(model, t) {
  const H = model.layout.heating?.find((x) => x.type === 'slab'), G = model.layout.slab?.ground, tv = mapped(t); if (!H || !G) return null;
  const s = H.loops[0].spacing, box = [-520, -260, 560, 260], zp = -55 - 9, xs = [160, 160 + s, 160 + 2 * s].filter((x) => x < 540), xm = [-160, -160 - s, -160 - 2 * s].filter((x) => x > -500);
  return { ...base(t('Floor heating in the slab beside an inner wall'), box, 0.4, [10]),
    under: (g) => rect(g, box[0] - 10, box[1] - 10, box[2] + 10, -100, EPS) + rect(g, box[0] - 10, -100, box[2] + 10, 0, CONC),
    marks: (g) => pl(g, [[box[0], -50], [box[2], -50]], '#222', 1.6) + [...xs, ...xm].map((x) => ring(g, x, zp, 9, '#fff', '#c0392b', 2.2)).join('') + rect(g, box[0] - 10, 0, -60, 15, '#fff') + rect(g, 60, 0, box[2] + 10, 15, '#fff') + rect(g, -47, 3, 47, 48, WOOD) + rect(g, -47, 48, 47, 270, '#f3e2bd') + rect(g, -60, 15, -47, 270, '#f4f4f4') + rect(g, 47, 15, 60, 270, '#f4f4f4') + pl(g, [[-47, 1], [47, 1]], GREEN, 2.4) + pl(g, [[0, 60], [0, -72]], '#222', 3) + dim(g, [xs[0], -150], [xs[1] ?? xs[0] + s, -150]) + dim(g, [60, 45], [160, 45], '100'),
    notes: [
      { at: [xs[0], zp], to: [330, -205], text: tv('pipe PE-X 17 × 2.0 tied under the mesh every 500 mm, c/c {s}; {c} mm concrete over it', { s, c: 55 }) },
      { at: [0, -60], to: [-190, -200], text: t('the bolts and plugs of the bottom plate reach 45–75 mm into the slab: no pipe under the wall and none within 100 mm of it') },
      { at: [300, 8], to: [390, 130], text: t('floor covering that suits floor heating: thermal resistance at most 0.15 m²K/W, a wood floor at most 27 °C at its surface') },
      { at: [-400, -50], to: [-430, 140], text: t('the mesh stays in the middle of the slab on its spacers') },
      { at: [-300, -180], to: [-420, -130], text: t('pipes cross a wall in the doorways only, in a protective pipe; screw no threshold into the floor there') },
    ] };
}

/** Heating pipes on a timber floor. */
function pipesOnTimber(model, t) {
  const L = model.layout, H = L.heating?.find((x) => x.type === 'timber'), tv = mapped(t); if (!H) return null;
  const joist = H.storey ? L.floor.depth : L.slab.joistDepth, sp = H.storey ? L.floor.spacing : 600, crawl = !H.storey, zj = -22, box = [-420, zj - Math.min(joist, 220) - 60, 620, 190], at = [-300, -100, 100, 300, 500];
  return { ...base(t(crawl && L.slab.basement ? 'Floor heating on the timber floor over the basement' : crawl ? 'Floor heating on the timber floor over the crawl space' : 'Floor heating on the intermediate floor'), box, 0.4, [10]),
    under: (g) => rect(g, box[0] - 10, zj - joist, box[2] + 10, zj, crawl ? '#f8e6b0' : '#fff', 'none') + (crawl ? '' : rect(g, box[0] - 10, zj - joist, box[2] + 10, zj - joist + 95, '#f8e6b0', 'none')) + rect(g, box[0] - 10, zj - joist, box[2] + 10, zj, WOOD) + rect(g, box[0] - 10, zj, box[2] + 10, 0, '#d8c29a'),
    // seen across the pipes: the joist runs behind the cut from left to right, so the boards bridge from one to the next
    marks: (g) => at.map((x) => rect(g, x - 10, -20, x + 10, 0, '#fff', 'none') + pl(g, [[x - 95, 0], [x - 11, 0], [x - 10, -19], [x + 10, -19], [x + 11, 0], [x + 95, 0]], '#5a6b7b', 2.6) + ring(g, x, -9.5, 8.5, '#fff', '#c0392b', 2.2)).join('') + rect(g, box[0] - 10, 2, box[2] + 10, 16, '#e9d3a5') + [-200, 0, 200, 400].map((x) => pl(g, [[x, 0], [x, -52]], '#222', 1.8)).join('') + dim(g, [at[1], 60], [at[2], 60]),
    notes: [
      { at: [100, -9], to: [250, 130], text: t('pipe PE-X 17 × 2.0 pressed into aluminium plates in the grooves, c/c 200, across the joists; 150 mm between the plates') },
      { at: [-250, -12], to: [-330, 110], text: t('grooved floor chipboard 22 mm in place of the plain one, glued to the joists and in the joints; turning boards where the pipes turn') },
      { at: [0, -40], to: [-120, -120], text: t('screws between the grooves only, never through a pipe: mark the pipes on the boards and photograph them') },
      { at: [420, 9], to: [470, 80], text: t('floating wood floor straight on the plates; for tiles or a bathroom first the boards the wet-room system asks for') },
      { at: [300, zj - joist * 0.55], to: [430, zj - joist * 0.8], text: tv(crawl ? 'joist 45 × {d} c/c {c}, the space between filled with mineral wool: the heat goes up' : 'joist 45 × {d} c/c {c}, 95 mm mineral wool between them: most of the heat goes up', { d: joist, c: sp }) },
    ] };
}

/** id and builder of the details of the foundation and the floor heating. @type {[string, (model: any, t: (s: string) => string) => any][]} */
export const foundationDetails = [['slabEdge', slabEdge], ['slabEdgeHeavy', slabEdgeHeavy], ['edgeCorner', edgeCorner], ['pipeThrough', pipeThrough], ['footingEdge', footingEdge], ...basementDetails, ['pipesInSlab', pipesInSlab], ['pipesOnTimber', pipesOnTimber]];
