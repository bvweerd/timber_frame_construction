// A carport (generate/carport, structure/canopy.js): the coefficients of an open mono-pitch roof, the knee-braced frame, the
// uplift and the pier against a calculation by hand, sizes over the snow zones, and an error that explains when nothing passes.
// The faults of the first version that a review found on 2026-12-31 are in tools/checks/carportfaults.mjs.
import { cat, rules, run, project } from '../lib.mjs';
import { canopyCoefficients, kneeFrame, rowShare } from '../../app/js/structure/canopy.js';
import { sizeCarport, sizingContext } from '../../app/js/generate/carport/sizing.js';
import { drawingSet } from '../../app/js/output/sheets.js';
import { ROLE } from '../../app/js/core/roles.js';

const S = rules.structure, near = (a, b, tol = 0.01) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
/** The template with other settings of the building and the site. @param {any} [B] @param {any} [site] */
const carport = (B = {}, site = {}) => { const p = project.carport(); Object.assign(p.building, B); Object.assign(p.site, site); return p; };
const model = (p) => run(p, cat, rules).model;
/** What is not in order, but for what is always said: the approval of the post base, and frost while the ground is not known. */
const wrong = (m) => m.messages.filter((x) => x.type !== 'info' && !(x.type === 'warning' && ['carport.postBase', 'foundation.frost'].includes(x.code)));

export const checks = [
  ['carport: the net coefficients of an open mono-pitch roof', (fail) => {
    // table 7.6 at 5° and 10°; at 6° a fifth of the way: down 0.4 + 0.02, up the lowest of φ = 0 and 1: −1.4
    const c = canopyCoefficients(S, 6);
    if (!near(c.down.cf, 0.42, 0.001) || !near(c.down.A, 0.88, 0.001) || !near(c.up.cf, -1.4, 0.001) || !near(c.up.B, -2.28, 0.001)) fail(`6°: ${JSON.stringify(c)}`);
    // rows at 0.5 and 5.5 m of a roof of 6 m, the resultant at 1.5 m: the near row carries (5.5 − 1.5) / 5 = 0.8
    if (!near(rowShare(S, { s1: 500, s2: 5500, d: 6000 }), 0.8, 0.001)) fail('the share of a row of posts');
  }],
  ['carport: a frame with knee braces against the calculation by hand', (fail) => {
    // two posts 2.4 m from hinge to beam, 5 m apart, a level member, braces 1 m from the post; 8 kN sideways, no other load.
    // By symmetry each foot takes 4 kN. The post about its top: 4 · 2.4 = Nh · 1, so the brace has √2 · 9.6 = 13.58 kN; the moment of
    // the post at the brace 4 · 1.4 = 5.6 kNm; the overturning 8 · 2.4 / 5 = 3.84 kN up at one foot and down at the other.
    const stiff = { E: 13000, A: 140 * 180, I: (180 * 140 ** 3) / 12 };
    const r = kneeFrame({ posts: [0, 5000].map((x) => ({ x, foot: 0, joint: 2310, top: 2400 })), ends: [-300, 5300], braces: [{ post: 0, dir: 1 }, { post: 1, dir: -1 }], a: 1000, beam: { ...stiff, I: stiff.I * 3 }, post: stiff, brace: { E: 11000, A: 45 * 170, slip: 5000 }, q: 0, H: 8 });
    for (const N of r.braces) if (!near(Math.abs(N), 13.58)) fail(`brace ${N.toFixed(2)} kN, by hand 13.58`);
    if (Math.sign(r.braces[0]) === Math.sign(r.braces[1])) fail('one brace is pushed, the other pulled');
    for (const p of r.posts) { if (!near(p.H, 4)) fail(`foot ${p.H} kN sideways, by hand 4`); if (!near(p.M, 5.6)) fail(`post ${p.M} kNm, by hand 5.6`); if (!near(Math.abs(p.N), 3.84)) fail(`foot ${p.N} kN, by hand ±3.84`); }
  }],
  ['carport: the wind lifts it – the feet, the weight and the piers', (fail) => {
    const p = carport({}, { snowLoad: 1, windSpeed: 24, terrain: 'III' }), m = model(p), C = m.layout.carport, pier = m.strength.find((s) => s.member === 'Piers under the posts'), up = pier.checks.find((c) => /uplift/.test(c.check));
    // the whole roof by hand: 1.5 · 1.4 · qp up, 0.9 · the roof's weight down, over all the feet. The worst foot carries more than the
    // mean (the resultant at d/4, the edge strips, the overturning), and never less
    const qp = m.loads.qp, D = p.building, area = (D.length + 2 * D.roof.overhang) / 1000 / Math.cos((6 * Math.PI) / 180) * (D.depth + 2 * D.roof.overhang) / 1000, mean = (1.5 * 1.4 * qp * area - 0.9 * m.loads.gRoof * area) / (2 * C.ys.length);
    if (!(up.value > mean && up.value < 6 * mean)) fail(`uplift ${up.value} kN at the worst post, ${mean.toFixed(2)} on the mean`);
    // the pier by hand: ø0.2 m, the pad and the fill straight above it
    const { B, t, depth } = C.pad, pad = (B / 1000) ** 2, own = 0.9 * (Math.PI * 0.01 * (depth + 100) / 1000 * 24 + pad * (t / 1000) * 24 + (pad - 0.04) * (depth / 1000) * 16);
    if (Math.abs(S.foundation.concrete_kn_m3 - 24) < 0.01 && !near(up.limit, own, 0.02)) fail(`the pier holds ${up.limit} kN, by hand ${own.toFixed(2)}`);
    // Broms with φd = atan(tan 30° / 1.3) = 23.9°, Kp = 2.366
    const L = depth / 1000, Hu = (0.5 * 16 * 0.2 * L ** 3 * 2.366) / (0.15 + L), side = pier.checks.find((c) => /Broms/.test(c.check));
    if (!near(side.limit, Hu, 0.01)) fail(`the pier sideways ${side.limit} kN, by hand ${Hu.toFixed(2)}`);
    // more wind: more uplift at the posts
    const more = model(carport({}, { snowLoad: 1, windSpeed: 26, terrain: 'III' })).strength.find((s) => s.member === 'Post bases (stolpskor)');
    if (!(more.checks.find((c) => /^uplift/.test(c.check)).value > up.value * 0.95)) fail('more wind gives no more uplift');
  }],
  ['carport: every horizontal force reaches the ground', (fail) => {
    // the sum of the feet of the frames is the wind the canopy takes: nothing is lost between the frames
    const p = project.carport(), cov = rules.framing.house_roof.coverings.sheet_metal, c = sizingContext({ project: p, cat, rules, cov: { ...cov, build: 111 }, loads: { g: 0.45, snow: { s: 1.6, psi0: 0.7, psi2: 0.2 }, safetyClass: 2, serviceClass: 2 }, slip: (br) => (2 * (2 / 3) * 420 ** 1.5 * br.d) / 23 }), r = sizeCarport(c);
    if (r.fail) { fail(`no size: ${r.fail}`); return; }
    if (!(r.feet.H * r.g.n * 2 >= 1.5 * r.drag.across)) fail(`feet ${(r.feet.H * r.g.n * 2).toFixed(1)} kN, wind ${(1.5 * r.drag.across).toFixed(1)}`);
    if (r.drag.across < r.drag.along) fail('the wind on the long low edge is the larger one here');
  }],
  ['carport: sizes over the snow zones', (fail) => {
    for (const [length, depth, cars] of [[5400, 4500, 2], [3000, 5000, 1], [2700, 2400, 1], [6000, 6000, 2]]) {
      let last = 0;
      for (const snowLoad of [1, 2, 3, 4.5, 5.5]) {
        const m = model(carport({ length, depth, cars }, { snowLoad })), bad = wrong(m).filter((x) => !['type.area', 'carport.room'].includes(x.code));
        // six metres between the rows under the heaviest snow is more than the rules' sizes carry: then it says so
        if (length === 6000 && snowLoad > 4 && bad.length) { if (!bad.every((x) => /^(carport\.frame|strength\.)/.test(x.code))) fail(`${length} × ${depth}, ${snowLoad}: ${bad[0].text}`); continue; }
        for (const x of bad) fail(`${length} × ${depth}, snow ${snowLoad}: ${x.text}`);
        const [b, h] = m.layout.carport.rafter.section.split('x').map(Number), I = (b * h ** 3) / m.layout.carport.rafter.spacing;
        if (I < last * 0.75) fail(`${length} × ${depth}: a lighter roof under ${snowLoad} kN/m²`); last = Math.max(last, I);
      }
    }
  }],
  ['carport: what no size carries is an error that says why', (fail) => {
    const says = (p, code, re) => { const x = model(p).messages.filter((q) => q.type === 'error' && q.code === code); if (!x.some((q) => re.test(q.text))) fail(`${code}: ${x[0]?.text ?? 'no error'}`); };
    says(carport({ length: 8000 }, { snowLoad: 5.5 }), 'strength.rafter', /deflection.*no rafter in the catalogue spans the 8 m.*narrower/);
    says(carport({ length: 8000, depth: 6000 }, { windSpeed: 26, terrain: 'I' }), 'carport.frame', /no set of posts.*reaches \d+ %/);
    says(carport({ foundation: { kind: 'piers', ground: 'soft' } }), 'foundation.ground', /geotechnical/);
    says(carport({ roof: { ...project.carport().building.roof, covering: 'concrete_tiles' } }), 'roof.pitch', /below the minimum/);
    const deeper = model(carport({ foundation: { kind: 'piers', depth: 600 } })).messages.find((q) => q.code === 'foundation.depth');
    if (deeper?.type !== 'warning') fail('piers made deeper than asked, without a warning');
  }],
  ['carport: posts, knee braces, anchors, drawings', (fail) => {
    for (const p of [carport(), carport({ length: 2700, depth: 2400, cars: 1, posts: 2 }), carport({ depth: 6000, clearHeight: 2600 }), carport({ roof: { shape: 'mono', pitch: 15, overhang: 400, covering: 'concrete_tiles' } })]) {
      const res = run(p, cat, rules), m = res.model, C = m.layout.carport, n = (role) => m.parts.filter((d) => d.role === role).length, posts = 2 * C.ys.length;
      if (m.exception) { fail(String(m.exception.stack ?? m.exception)); continue; }
      for (const x of m.messages) if (x.type === 'error' && /^check\./.test(x.code)) fail(x.text);
      if (n(ROLE.post) !== posts || n(ROLE.beam) !== 2) fail(`${n(ROLE.post)} posts, ${n(ROLE.beam)} beams`);
      const along = C.braces.filter((b) => b.dir).length;
      if (n(ROLE.kneeBrace) !== posts * (C.double ? 2 : 1) + along || along < 4) fail(`${n(ROLE.kneeBrace)} knee braces`);
      const count = (id) => m.items.filter((i) => i.id === id).reduce((s, i) => s + i.count, 0);
      if (count('truss_anchor') !== 4 * n(ROLE.rafter) || count('post_base') + count('post_base_140') !== posts) fail(`${count('truss_anchor')} anchors on ${n(ROLE.rafter)} rafters, ${count('post_base') + count('post_base_140')} post bases`);
      const set = drawingSet(res, rules);
      for (const id of ['A-01', 'A-02', 'K-01', 'K-02', 'D-01', 'G-01']) if (!set.some((s) => s.id === id)) fail(`no sheet ${id}`);
      for (const s of set) { if (/NaN|undefined|Infinity/.test(s.svg)) fail(`${s.id}: a number that is not filled in`); for (const q of s.problems) fail(q); }
    }
  }],
];
