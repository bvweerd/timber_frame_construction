// What a review of the first carport found (2026-12-31), one check for each: numbers of posts that cannot be built, the joints and
// the post base under forces that come together, the nearest set when nothing passes, settings that are no numbers, the ground,
// the weight of the rafters, the room between the braces, braces against rafters, the words for a building without walls.
import { cat, rules, run, project } from '../lib.mjs';
import { snow } from '../../app/js/structure/loads.js';
import { boltSlip } from '../../app/js/structure/canopy.js';
import { cornerRd, nailRk } from '../../app/js/structure/nailplate.js';
import { assess, sizingContext } from '../../app/js/generate/carport/sizing.js';
import { structureTable } from '../../app/js/output/tables.js';
import { formHtml } from '../../app/js/ui/form.js';

const S = rules.structure, near = (a, b, tol = 0.01) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
/** @param {any} [B] @param {any} [site] */
const carport = (B = {}, site = {}) => { const p = project.carport(), { roof, foundation, ...rest } = B; Object.assign(p.building, rest); Object.assign(p.building.roof, roof); Object.assign(p.building.foundation, foundation); Object.assign(p.site, site); return p; };
const model = (p) => run(p, cat, rules).model;
const errors = (m, re = /./) => m.messages.filter((x) => x.type === 'error' && re.test(x.code ?? ''));
const member = (m, name) => m.strength.find((s) => s.member === name);
/** The context of the sizing, as generate/carport/index.js makes it. */
const context = (p, catalogue = cat) => {
  const cover = rules.framing.house_roof.coverings.sheet_metal, build = Number(cover.boarding.split('x')[0]) + cover.counter_batten + cover.batten + cover.tile_mm;
  return sizingContext({ project: p, cat: catalogue, rules, cov: { ...cover, build }, loads: { g: S.dead_loads.roof.sheet_metal, snow: snow(S, p.site.snowLoad, p.building.roof.pitch), safetyClass: 2, serviceClass: 2 }, slip: (br) => boltSlip(S, 2, br.d) });
};
const rafter = { kind: 'solid', width: 45, depth: 220, section: '45x220', cls: 'C24', groups: ['structural'] };

export const checks = [
  ['carport: every number of posts is built, or an error says how many fit', (fail) => {
    for (const depth of [2400, 4600]) {
      const p0 = carport({ depth }), listed = [...formHtml({ project: p0, rules, templates: [], open: new Set() }).split('data-path="building.posts"')[1].split('</select>')[0].matchAll(/value="(\d+)"/g)].map((x) => Number(x[1]));
      for (const posts of rules.framing.carport.post_counts) {
        const m = model(carport({ depth, posts }, { snowLoad: 2.5 })), built = !!m.layout.carport;
        if (built !== m.parts.length > 0) fail(`${depth}, ${posts} posts: ${m.parts.length} parts`);
        if (!built && !errors(m, /^carport\.posts$/).some((x) => new RegExp(`${posts} posts.*most that fit here is ${Math.max(...listed)}\\.`).test(x.text))) fail(`${depth}, ${posts} posts: nothing built, ${errors(m)[0]?.text ?? 'no error'}`);
        if (built !== listed.includes(posts)) fail(`${depth}, ${posts} posts: ${built ? 'built' : 'not built'}, the form ${listed.includes(posts) ? 'offers it' : 'does not'}`);
      }
    }
    // a number that no longer fits stays visible in the form, it does not turn into auto
    if (!/value="7" selected[^>]*>7 \(does not fit\)/.test(formHtml({ project: carport({ depth: 2400, posts: 7 }), rules, templates: [], open: new Set() }))) fail('7 posts chosen where 4 fit: the form shows something else');
  }],
  ['the span and the line load of a beam are in the structure table', (fail) => {
    // a header of a house and of the shed: span and loads; a beam of a carport has no single span, and no NaN
    for (const [name, make] of [['reference house', project.referenceHouse], ['shed', project.gardenShed], ['carport', project.carport]]) {
      const res = run(make(), cat, rules), beams = res.model.strength.filter((s) => s.kind === 'beam' && s.checks && s.span);
      if (name !== 'carport' && !beams.length) fail(`${name}: no beam with a span`);
      for (const fold of [false, true]) {
        const html = structureTable(res, (x) => x, (x) => x, fold);
        for (const s of beams) if (!html.includes(`span ${Math.round(s.span)} mm, line load ${s.load.uls.toFixed(2)} kN/m (ULS)`)) fail(`${name}: ${s.member} without its span and load${fold ? ' on the page' : ''}`);
        if (/NaN|undefined/.test(html)) fail(`${name}: a number that is not filled in`);
      }
    }
  }],
  ['carport: post and beam hold sideways too', (fail) => {
    // two nails 50 mm from the corner and 30 mm to each side: each carries F/2 along the corner and F · 50 / 60 across it,
    // together 0.972 F; the nail 0.7 / 1.3 of its characteristic capacity outdoors under wind
    const by = ((S.timber.kmod[3].short / 1.3) * nailRk(S, 'GL30c')) / 1000 / Math.hypot(0.5, 50 / 60), rd = cornerRd(S, [[50, -30], [50, 30]], { cls: 'GL30c', serviceClass: 3, duration: 'short' });
    if (!near(rd, by, 0.001)) fail(`two nails: ${rd} kN, by hand ${by}`);
    for (const site of [{}, { snowLoad: 1, windSpeed: 26 }]) {
      const m = model(carport({}, site)), C = m.layout.carport, K = member(m, 'Joints of post, beam and rafter').checks, find = (re) => K.find((c) => re.test(c.check));
      const plate = find(/^nailing plate 100/), across = find(/angle brackets.*across/), along = find(/^nailing plates, post – beam: the force along/), both = find(/both forces sideways/);
      if (!across || !along || !both) { fail('the force between post and beam sideways is not checked'); continue; }
      if (!(across.value > 1) || !(both.u >= Math.max(plate.u, across.u, along.u) - 1e-6) || both.u > plate.u + across.u + along.u + 1e-6) fail(`together ${both.u.toFixed(2)}, alone ${[plate, across, along].map((x) => x.u.toFixed(2))}`);
      const id = S.canopy.post_bracket[Number(C.post.split('x')[0])].id, n = m.items.filter((i) => i.id === id).reduce((s, i) => s + i.count, 0), drawn = m.shapes.filter((d) => d.hardware?.id === id).length;
      if (n !== 4 * C.ys.length || drawn !== 2 * n) fail(`${n} angle brackets counted, ${drawn} legs drawn on ${2 * C.ys.length} posts`);
    }
  }],
  ['carport: the post base under uplift and push at the same time', (fail) => {
    for (const w of new Set(rules.framing.carport.post_sections.map((s) => s.split('x')[0]))) if (!S.canopy.post_base[w] || !S.canopy.post_bracket[w]) fail(`no post base or bracket for a post ${w} wide`);
    for (const site of [{}, { snowLoad: 1, windSpeed: 26 }]) {
      const m = model(carport({}, site)), K = member(m, 'Post bases (stolpskor)').checks, u = (re) => K.find((c) => re.test(c.check)).u, both = K.find((c) => /at the same time/.test(c.check));
      if (!both) { fail('no check of the two together'); continue; }
      if (both.u < Math.max(u(/^uplift/), u(/^sideways/)) || both.u > u(/^uplift/) + u(/^sideways/) + 1e-6) fail(`together ${both.u}, alone ${u(/^uplift/)} and ${u(/^sideways/)}`);
      const say = m.messages.find((x) => x.code === 'carport.postBase');
      if (say?.type !== 'warning' || !/approval.*for a post 140 mm wide.*kN up, with .* kN sideways at the same time/.test(say.text)) fail(`the approval of the shoe: ${say?.type} ${say?.text}`);
    }
    // the template keeps something in hand everywhere
    for (const s of model(project.carport()).strength) if (s.utilisation > S.canopy.target) fail(`template: ${s.member} ${Math.round(s.utilisation * 100)} %`);
  }],
  ['carport: when nothing passes, no other number of posts or braces comes nearer', (fail) => {
    const p = carport({ length: 8000, depth: 9000, clearHeight: 3500, roof: { pitch: 20 } }), m = model(p), u = Math.max(...m.strength.map((s) => s.utilisation)), c = context(p);
    if (!errors(m, /^carport\.frame$/).some((x) => /nearest that was found with the largest posts and rafters/.test(x.text))) fail('no error that nothing passes');
    const R = { kind: 'glulam', width: 56, depth: 315, section: '56x315', cls: cat.group('glulam').strength_class, groups: ['glulam'] };
    for (const n of rules.framing.carport.post_counts) for (const a of rules.framing.carport.brace_reach_mm) for (const double of [false, true]) {
      const r = assess(c, { n, w: 140, d: 180, hb: 315, a, brace: S.canopy.braces[1], double, rafter: R, spacing: 300 });
      if (!r.clash && r.u < u - 1e-6) fail(`${n} posts, braces ${a}${double ? ' double' : ''}: ${Math.round(r.u * 100)} %, drawn ${Math.round(u * 100)} %`);
    }
  }],
  ['carport: a setting that is no number, or out of its limits, is an error that names it', (fail) => {
    const cases = [...['abc', 0, -5, null, NaN, Infinity, 99999].flatMap((x) => [[{ length: x }, {}, 'Width over the posts'], [{ depth: x }, {}, 'Depth over the posts'], [{ clearHeight: x }, {}, 'Clear height'], [{ roof: { pitch: x } }, {}, 'Roof pitch'], [{}, { snowLoad: x }, 'Snow load sk'], [{}, { windSpeed: x }, 'Wind speed vb']]),
      ...['abc', '3', 0, 1, 1.5, 2.5, 12, 200, -2].map((x) => [{ posts: x }, {}, 'Posts in each row']), [{ cars: 1.5 }, {}, 'Room for'], [{ foundation: { depth: 'deep' } }, {}, 'Depth of the piers'], [{ foundation: { ground: 'cheese' } }, {}, 'Ground'], [{ roof: { covering: 'straw' } }, {}, 'Covering'], [{}, { terrain: 'V' }, 'Terrain']];
    const t0 = Date.now();
    for (const [B, site, path] of cases) {
      const m = model(carport(B, site)), x = errors(m), what = `${path} ${JSON.stringify(Object.values({ ...B, ...site })[0])}`;
      if (m.exception || m.parts.length || x.length !== 1 || x[0].code !== 'carport.input' || !x[0].text.startsWith(`Setting: ${path}`)) fail(`${what}: ${m.exception?.message ?? `${m.parts.length} parts, ${x[0]?.text ?? 'no error'}`}`);
    }
    if (Date.now() - t0 > 20000) fail(`wrong settings take ${Date.now() - t0} ms`);
    for (const B of [{ posts: null }, { posts: '' }, { posts: undefined }, { foundation: { depth: '' } }]) if (errors(model(carport(B))).length) fail(`empty is auto: ${JSON.stringify(B)}`);
  }],
  ['carport: the pier by the kind of ground, frost and groundwater', (fail) => {
    const of = (foundation) => { const m = model(carport({ foundation })), K = member(m, 'Piers under the posts').checks; return { m, C: m.layout.carport, frost: m.messages.find((x) => x.code === 'foundation.frost'), side: K.find((c) => /Broms/.test(c.check)), up: K.find((c) => /^uplift against/.test(c.check)), says: m.messages.find((x) => x.code === 'foundation.ground') }; };
    for (const ground of ['rock', 'firm_clay', 'silt', 'soft']) { const r = of({ ground }); if (r.says.type !== 'error' || !/engineer/.test(r.says.text) || r.side) fail(`${ground}: ${r.says.type}, ${r.side ? 'a capacity in friction soil' : ''}`); }
    if (/dig to/.test(of({ ground: 'rock' }).m.steps.map((s) => s.text ?? s).join(' '))) fail('rock: the steps say to dig');
    // Stockholm, the default: frost to 1.6 m. Ground that heaves or is not known: under it; sand and gravel need no more than the wind
    for (const ground of [undefined, 'moraine']) { const r = of({ ground }); if (r.frost?.type !== 'warning' || r.C.pad.depth + r.C.pad.t < 1600) fail(`${ground}: pad at ${r.C.pad.depth + r.C.pad.t}, ${r.frost?.type}`); }
    { const r = of({ ground: 'moraine', depth: 900 }); if (r.C.pad.depth !== 900 || !/only 1100 mm deep.*at least 1400/.test(r.frost?.text)) fail(`900 mm set in till: ${r.C.pad.depth}, ${r.frost?.text}`); }
    const dry = of({ ground: 'gravel', depth: 1500 }), wet = of({ ground: 'gravel', depth: 1500, groundwater: true });
    if (dry.frost || dry.says.type !== 'info' || !/drained/.test(dry.says.text)) fail('gravel: frost, or not said that it is drained');
    // the same pier under water: concrete 14 instead of 24 kN/m³, the fill 9 instead of 16
    const hold = (C, c, f) => { const { B, t, depth } = C.pad, A = (B / 1000) ** 2; return 0.9 * ((Math.PI * 0.01 * (depth + 100) / 1000 + (A * t) / 1000) * c + ((A - 0.04) * depth * f) / 1000); };
    if (!near(dry.up.limit, hold(dry.C, 24, 16)) || !near(wet.up.limit, hold(wet.C, 14, 9))) fail(`holds ${dry.up.limit} dry and ${wet.up.limit} under water, by hand ${hold(dry.C, 24, 16).toFixed(2)} and ${hold(wet.C, 14, 9).toFixed(2)}`);
  }],
  ['carport: the weight of the rafters presses, and does not hold the roof down', (fail) => {
    // a catalogue with timber ten times as heavy: more on the feet, the same uplift
    const p = project.carport(), heavy = Object.create(cat, { density: { value: (g) => cat.density(g) * (g === 'structural' ? 10 : 1) } }), t = { n: 4, w: 140, d: 180, hb: 180, a: 1200, brace: S.canopy.braces[1], double: true, rafter, spacing: 300 };
    const [a, b] = [cat, heavy].map((x) => assess(context(p, x), t)), plan = 5.9 * 5.0, own = (0.045 * 0.22 * (5.9 / Math.cos((6 * Math.PI) / 180)) * a.g.rafters.length * cat.density('structural') * 9.81) / 1000;
    // nine more times the rafters over eight posts, 0.91 · 1.2 or 1.0: the mean, the worst post more
    const more = b.feet.down - a.feet.down, mean = (9 * own) / 8;
    if (!(more > 0.9 * mean && more < 2 * mean)) fail(`rafters of ${own.toFixed(2)} kN (${(own / plan).toFixed(2)} kN/m²): ${more.toFixed(2)} kN more on a foot, the mean ${mean.toFixed(2)}`);
    if (!near(a.feet.up, b.feet.up, 0.001)) fail(`uplift ${a.feet.up} and ${b.feet.up}`);
  }],
  ['carport: the words for a building without walls, and its area', (fail) => {
    const m = model(carport({ depth: 6000 }, { neighbour: { distance: 5000 } })), said = (code) => m.messages.filter((x) => x.code === code).map((x) => x.text).join(' ');
    if (/outside of the walls/.test(said('type.area')) || !/outside of the roof/.test(said('type.area'))) fail(`area: ${said('type.area')}`);
    if (/shed/.test(said('fire.distance')) || !/no walls/.test(said('fire.distance'))) fail(`fire: ${said('fire.distance')}`);
    // Boverket, PBL kunskapsbanken, Nybyggnad av komplementbyggnad, read 2026-12-31
    if (/leave out/.test(said('type.area')) || !/SS 21054:2020.*how deep it is and how low its lowest point.*30 m to the middle of a railway/.test(said('type.area'))) fail(`area by the standard: ${said('type.area')}`);
  }],
  ['carport: the room between the knee braces at the height of a car', (fail) => {
    const room = (B) => { const m = model(carport(B)); return { C: m.layout.carport, x: m.messages.find((q) => q.code === 'carport.room'), info: m.info.find((i) => i.label === 'Room for cars').value }; };
    const lowRoof = room({ clearHeight: 2100 }), C = lowRoof.C, h = Number(C.brace.section.split('x')[1]);
    // the underside of a brace at 45°: from the middle of the post as far as the height over its lower bolts, plus h / √2 · 2 / 2 level
    const wide = C.rows[1].x0 - C.rows[0].x1 - [0, 1].reduce((s, i) => s + Math.max(0, 1500 - C.braces.find((b) => b.x === C.rows[i].xc).low + (h * Math.SQRT2) / 2 - C.w / 2), 0);
    if (!lowRoof.x || !lowRoof.x.text.startsWith(`Between the knee braces ${Math.round(wide)} mm`)) fail(`2100 mm clear, by hand ${Math.round(wide)}: ${lowRoof.x?.text ?? 'no warning'}`);
    const own = room({}); if (own.x || !/mm between the knee braces at 1500/.test(own.info)) fail(`template: ${own.x?.text ?? own.info}`);
  }],
  ['carport: no knee brace in a rafter on a steep roof', (fail) => {
    for (const pitch of [14, 17, 20]) for (const x of errors(model(carport({ length: 3600, depth: 5000, cars: 1, roof: { pitch } })), /^check\./)) fail(`${pitch}°: ${x.text}`);
  }],
];
