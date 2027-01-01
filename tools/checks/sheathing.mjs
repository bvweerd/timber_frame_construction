// OSB on the studs of single exterior walls (wall.sheathing, core/buildups.js wallBuildUp).
import { cat, rules, project, run } from './shared.mjs';
import { applyField, objectHtml } from '../../app/js/ui/objectpanel.js';
import { candidates } from '../../app/js/analysis/fixes.js';

/** The reference house on an L-shaped plan: a reflex corner. */
const angled = () => {
  const p = project.referenceHouse(), P = [[-6000, -5000], [6000, -5000], [6000, 5000], [0, 5000], [0, 1000], [-6000, 1000]];
  p.building.walls = P.map((a, i) => ({ id: `e${i}`, a, b: P[(i + 1) % P.length], exterior: true })); p.building.rooms = [];
  p.building.openings = [{ id: 'd1', wall: 'e0', kind: 'door', centre: 0, width: 1000, height: 2100, sill: null, header: 'auto', hinge: 'left' }];
  return p;
};
const outer = (p) => [p.building, ...(p.building.storeys ?? [])].flatMap((s) => s.walls.filter((w) => w.exterior));
const bounds = (d) => [0, 1, 2].map((i) => { const v = [...d.bottom, ...d.top].map((q) => q[i]); return [Math.min(...v), Math.max(...v)]; });
const LAYERS = /^(Insulation|OSB|Plasterboard|Vapour|Wind barrier|Cladding)/;
/** Pairs of layers of the walls that lie through each other, and the volume of the insulation between the studs. */
const clashes = (m) => {
  const L = m.shapes.filter((d) => LAYERS.test(d.name)).map((d) => ({ d, b: bounds(d) })), out = [];
  for (let i = 0; i < L.length; i++) for (let k = i + 1; k < L.length; k++) if (L[i].b.every(([a, c], j) => a < L[k].b[j][1] - 1.5 && c > L[k].b[j][0] + 1.5)) out.push(`${L[i].d.name} / ${L[k].d.name}`);
  return out;
};

export const checks = [
  ['OSB on some of the exterior walls', (fail) => {
    for (const make of ['referenceHouse', 'annex', 'storeyAndHalf', 'bungalowTorsby', 'crawlHouse', 'angled']) for (const some of ['x', 'y', 'one', 'not']) {
      const p = make === 'angled' ? angled() : project[make](), all = outer(p), dir = (w) => (w.a[1] === w.b[1] ? 'x' : 'y'), base = p.building.sheathing;
      const pick = some === 'one' ? all.slice(0, 1) : some === 'not' ? all.slice(1, 2) : all.filter((w) => dir(w) === some);
      p.building.sheathing = some === 'not' ? 'osb' : 'none'; for (const w of all) delete w.sheathing;
      for (const w of pick) w.sheathing = some === 'not' ? 'none' : 'osb';
      const q = structuredClone(p); for (const w of outer(q)) delete w.sheathing;
      const m = run(p, cat, rules).model, ref = run(q, cat, rules).model, name = `${make}, ${some}${base ? '' : ' (from the wind barrier)'}`;
      const bad = m.messages.filter((x) => x.type === 'error' && !/^strength\./.test(x.code ?? ''));
      if (bad.length) fail(`${name}: ${bad.map((x) => x.text).join(' | ')}`);
      const a = [...new Set(clashes(m))].filter((x) => !new Set(clashes(ref)).has(x));
      if (a.length) fail(`${name}: layers through each other: ${a.slice(0, 4).join(', ')}`);
      const want = (some === 'not' ? all.filter((w) => !pick.includes(w)) : pick).map((w) => w.id).sort().join(), has = m.layout.sheathed.slice().sort().join();
      if (want !== has) fail(`${name}: OSB on ${has} instead of ${want}`);
      if (!m.shapes.some((d) => d.name === 'OSB sheathing')) fail(`${name}: no OSB`);
    }
  }],
  ['OSB on one side of the interior walls', (fail) => {
    for (const make of ['referenceHouse', 'storeyAndHalf', 'bungalowTorsby', 'crawlHouse', 'twoStorey']) for (const some of ['x', 'y', 'all']) {
      const p = project[make](), q = project[make](), inner = [p.building, ...(p.building.storeys ?? [])].flatMap((s) => s.walls.filter((w) => !w.exterior));
      const pick = inner.filter((w) => some === 'all' || (w.a[1] === w.b[1] ? 'x' : 'y') === some);
      for (const w of pick) w.sheathing = 'osb';
      const m = run(p, cat, rules).model, ref = run(q, cat, rules).model, name = `${make}, ${some}`;
      // (OSB draws more wind to wall i2 of the two storeys than one hold-down per end holds, and two do not fit beside each other on studs of 70: said so)
      const bad = m.messages.filter((x) => x.type === 'error' && !ref.messages.some((y) => y.text === x.text) && !/^Wall i2 \(studs of 70 mm\): no room for two hold-downs/.test(x.text));
      if (bad.length) fail(`${name}: ${bad.map((x) => x.text).slice(0, 3).join(' | ')}`);
      const had = new Set(clashes(ref)), a = [...new Set(clashes(m))].filter((x) => !had.has(x) && !had.has(x.replace('OSB sheathing', 'Plasterboard')));     // (a sloping layer against its bounding box, as the plasterboard)
      if (a.length) fail(`${name}: layers through each other: ${a.slice(0, 4).join(', ')}`);
      const osb = (n) => n.quantities.get('osb_11')?.amount ?? 0, R = (n, d) => n.strength.find((x) => x.member.startsWith(`Racking, wind along ${d}`))?.checks[0].limit ?? 0;
      if (pick.length && !(osb(m) > osb(ref) + 1)) fail(`${name}: no more OSB on the list`);
      if (some !== 'all' && pick.some((w) => Math.hypot(w.a[0] - w.b[0], w.a[1] - w.b[1]) > 3000) && !(R(m, some) > R(ref, some))) fail(`${name}: the OSB does not brace (${R(m, some)} kN, was ${R(ref, some)})`);
    }
  }],
  ['the bracing of a wall in the panel and as a fix', (fail) => {
    const p = project.referenceHouse(); delete p.building.sheathing;
    const c = { project: p, rules, layout: null, headerChoices: ['auto'], open: new Set() }, w = p.building.walls.find((x) => x.exterior), sel = { kind: 'wall', id: w.id };
    if (!objectHtml(c, sel).includes('data-f="sheathing"') || !objectHtml(c, { kind: 'wall', id: p.building.walls.find((x) => !x.exterior).id }).includes('OSB on one side')) fail('the choice is missing on a wall');
    applyField(c, sel, 'sheathing', 'osb'); if (w.sheathing !== 'osb') fail('OSB is not kept on the wall');
    applyField(c, sel, 'sheathing', ''); if ('sheathing' in w) fail('back to the choice of the house');
    const f = candidates(p, { code: 'strength.racking', text: 'Strength: Racking, wind along y – x' }, rules)[0];
    if (f?.id !== 'osbWalls') { fail('no fix with OSB on the walls along the wind'); return; }
    f.apply(p);
    if (p.building.walls.some((x) => x.exterior && (x.sheathing === 'osb') !== (x.a[0] === x.b[0]))) fail('the fix braces the wrong walls');
  }],
];
