// The load path of docs/structural-review.md: what lands on a wall stands on a stud, every part under it is there and
// is checked, from the rafters to the ground.
import { cat, rules, project, run } from './shared.mjs';

const model = (f) => run(typeof f === 'string' ? project[f]() : f, cat, rules).model;
const count = (m, id) => (m.items instanceof Map ? [...m.items.values()] : m.items).filter((x) => x.id === id).reduce((a, x) => a + (x.count ?? x.n ?? 0), 0);

export const checks = [
  ['trusses, rafters and joists land on studs', (fail) => {
    const m = model('twoStorey');
    for (const what of ['truss', 'floor joist']) if (!m.parts.some((d) => d.name === `Stud under a ${what}`)) fail(`two storeys: no stud under a ${what} between the studs c/c 600`);
    if (!m.strength.some((x) => /under a truss \(/.test(x.section))) fail('two storeys: no stud checked with the reaction of a truss');
    // a stud the user takes out from under a truss: it stays out, with a warning
    const p = project.twoStorey(), [id, layer] = m.parts.find((d) => d.name === 'Stud under a truss').element.split('/').slice(1), at = m.members.get(id), k = (at.members ?? at).find((x) => x.name === 'Stud under a truss');
    p.pins = [{ id: 'x1', kind: 'stud.remove', wall: id, layer, u: k.u0 }];
    const r = model(p);
    if (!r.messages.some((x) => x.code === 'pin.landing' && x.type === 'warning')) fail('a stud removed from under a truss: no warning (pin.landing)');
    const back = r.members.get(id);
    if ((back.members ?? back).some((x) => x.name === k.name && Math.abs(x.u0 - k.u0) < 5)) fail('a stud removed from under a truss comes back');
  }],
  ['the rafters of a ridge-beam roof have a seat, their posts are stout', (fail) => {
    for (const k of ['storeyAndHalf', 'storeyAndHalfPurlins']) {
      const m = model(k), seats = m.parts.filter((d) => /^Rafter seat/.test(d.name)).length, feet = new Set(m.parts.filter((d) => d.name === 'Rafter').map((d) => d.element.split('/').slice(0, 5).join('/'))).size;
      if (seats !== feet) fail(`${k}: ${seats} seats under ${feet} rafters`);
      for (const d of m.parts.filter((x) => /(Ridge|Purlin) post/.test(x.name))) if (Number(d.section.split('x')[0]) < 90) fail(`${k}: ${d.name} ${d.section}, less than 90 along the beam`);
      if (!m.strength.some((x) => /^Posts under the ridge beam/.test(x.member))) fail(`${k}: the posts are not checked for buckling`);
    }
    // the rafter is held against the wind: a screw down into its seat, and nailing plates where the anchor does not reach it
    const m = model('storeyAndHalf'), n = m.parts.filter((d) => d.name === 'Rafter').length, held = m.fixings.filter((f) => /^rafter – seat/.test(f.label)).length;
    if (held < n) fail(`storey and a half: ${held} screws from a rafter into its seat for ${n} rafters`);
    const seat = m.parts.filter((d) => /^Rafter seat/.test(d.name)), near = (/** @type {any} */ d, /** @type {any} */ q) => d.name === 'nailing plate' && [0, 1, 2].every((i) => Math.abs(d.bottom[0][i] - q.bottom[0][i]) < 300);
    if (seat.some((q) => !m.shapes.some((d) => d.hardware && near(d, q)))) fail('storey and a half: a rafter without a nailing plate to its seat');
  }],
  ['every pier stands on a pad, every slab edge is checked on its EPS', (fail) => {
    const c = model('crawlHouse'), n = (name) => c.shapes.filter((d) => d.name === name).length;
    if (!n('Pad under a pier') || n('Pad under a pier') !== c.shapes.filter((d) => d.role === 'pier').length) fail(`crawl space: ${n('Pad under a pier')} pads under ${c.shapes.filter((d) => d.role === 'pier').length} piers`);
    if (!c.strength.some((x) => /strip footing/.test(x.member))) fail('crawl space: the strip footing is not checked');
    for (const k of ['referenceHouse', 'garage', 'twoStorey', 'bungalowTorsby']) { const m = model(k); if (!m.strength.some((x) => /thickened edge/.test(x.member) && x.ok)) fail(`${k}: the slab edge is not checked, or fails`); }
  }],
  ['the bracing walls: hold-downs, fasteners and closer nails on the list', (fail) => {
    const m = model('twoStorey');
    for (const id of ['hold_down', 'gypsum_screw']) if (!count(m, id)) fail(`two storeys: no ${id} on the shopping list`);
    // at 27 the ceiling reaches 114 %: an error that Solve takes away with OSB on inner walls (climate.mjs)
    const p = project.referenceHouse(); p.building.sheathing = 'osb'; Object.assign(p.site, { windSpeed: 26, terrain: '0', snowLoad: 2 });
    const r = model(p);
    if (!r.messages.some((x) => /nailed c\/c 100/.test(x.text)) || r.messages.some((x) => x.type === 'error')) fail(`the open coast: OSB not nailed closer, or an error: ${r.messages.filter((x) => x.type === 'error').map((x) => x.text).join(' | ')}`);
  }],
  ['closer trusses where c/c 1200 crushes the plates', (fail) => {
    const p = project.referenceHouse(), n = (m) => m.shapes.filter((d) => d.role === 'trussBottomChord').length, a = n(model(p));
    p.site.snowLoad = 5;
    const m = model(p);
    if (!(n(m) > 1.5 * a) || !m.messages.some((x) => x.code === 'roof.trussSpacing')) fail(`sk 5: ${n(m)} trusses against ${a}, or no message`);
  }],
];
