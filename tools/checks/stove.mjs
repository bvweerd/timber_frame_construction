// The wood stove with its steel chimney (generate/house/stove.js), and the partition walls that carry no wind.
import { detailDrawings } from '../../app/js/output/details.js';
import { cat, project, rules, run } from './shared.mjs';
import { all, find, lookAt, outline3d } from '../../app/js/core/objects.js';
import { applyAction, applyField, objectHtml } from '../../app/js/ui/objectpanel.js';

const V = rules.framing.house_roof.stove, build = (make, change = (/** @type {any} */ _p) => {}) => { const p = project[make](); p.building.stove = true; change(p); return run(p, cat, rules).model; };
const bad = (m) => m.messages.filter((x) => x.type === 'error').map((x) => x.text);
/** The distance in the plan from the pipe to the nearest corner-to-corner edge of a member above the stove. */
const clearance = (m) => {
  const [px, py] = m.layout.stove.at, list = [...m.parts, ...m.shapes.filter((d) => /^truss/.test(d.role))].filter((d) => !['roofBoarding', 'floorBoard'].includes(d.role) && Math.max(...[...d.bottom, ...d.top].map((p) => p[2])) > V.body.height_mm + 20);
  let near = Infinity, what = '';
  for (const d of list) for (const f of d.faces) f.pts.forEach((a, i) => { const b = f.pts[(i + 1) % f.pts.length], u = [b[0] - a[0], b[1] - a[1]], l = u[0] ** 2 + u[1] ** 2 || 1, s = Math.max(0, Math.min(1, ((px - a[0]) * u[0] + (py - a[1]) * u[1]) / l)), q = Math.hypot(px - a[0] - s * u[0], py - a[1] - s * u[1]); if (q < near) { near = q; what = d.name; } });
  return { mm: near - V.pipe.outer_mm / 2, what };
};

export const checks = [
  ['a stove on a timber floor: its weight on the joists calculated, a heavy one a warning', (fail) => {
    const make = (kg) => { const r = structuredClone(rules); if (kg) r.framing.house_roof.stove.body.kg = kg; const p = project.crawlHouse(); p.building.stove = true; return run(p, cat, r).model; };
    const ok = make(0).messages.find((x) => x.code === 'stove.weight'), heavy = make(900).messages.find((x) => x.code === 'stove.weight');
    if (!ok || ok.type !== 'info' || !/EN 1995-1-1 as [\d.]+ kN on each of \d+ joists/.test(ok.text)) fail(`the ordinary stove: ${ok?.type} ${ok?.text}`);
    if (!heavy || heavy.type !== 'warning' || !/doubled|ask the maker/.test(heavy.text)) fail(`900 kg: ${heavy?.type} ${heavy?.text}`);
  }],
  ['a wood stove: a place in the living room, the chimney clear of every member, 1 m over the roof, on the list', (fail) => {
    for (const make of ['bungalowTorsby', 'referenceHouse', 'crawlHouse', 'hipHouse', 'annex', 'extension', 'storeyAndHalfAttic']) {
      const m = build(make), q = m.layout.stove, n = (id) => m.items.filter((x) => id.test(x.id)).reduce((a, x) => a + x.count, 0);
      if (!q) { fail(`${make}: no place found`); continue; }
      if (bad(m).length) fail(`${make}: ${bad(m)[0]}`);
      const c = clearance(m); if (c.mm < V.pipe.to_timber_mm - 1) fail(`${make}: ${Math.round(c.mm)} mm to ${c.what}`);
      if ((q.mouth - q.zRoof - q.r * q.tan) / Math.hypot(1, q.tan) < V.over_roof_mm - 1) fail(`${make}: the mouth is too low`);
      if (n(/^wood_stove$/) !== 1 || n(/^chimney_\d/) !== 1 || n(/^hearth_plate$/) !== 1) fail(`${make}: the stove, its plate or the chimney is not on the list`);
      const size = Number(m.items.find((x) => /^chimney_\d/.test(x.id)).id.split('_')[1]) + 1000 * n(/^chimney_extra_m$/); if (size < q.length) fail(`${make}: ${size} mm bought for ${q.length}`);
    }
    if (build('bungalowTorsby', (p) => { delete p.building.stove; }).layout.stove) fail('a stove nobody asked for');
  }],
  ['a stove the user placed stays there: a rafter above it is an error that says how far to move', (fail) => {
    const p = project.bungalowTorsby(); p.building.stove = { at: [-2375, 295], dir: 's' };
    const go = () => run(p, cat, rules).model, m = go(), e = m.messages.find((x) => x.code === 'stove.timber'), fits = /It fits (\d+) mm (to the (?:left|right|front|back))/.exec(e?.text ?? '');
    if (e?.type !== 'error' || !fits) { fail(`no error with a way out: ${e?.text}`); return; }
    if (JSON.stringify(m.layout.stove.at) !== '[-2375,295]') fail('the stove was moved');
    p.building.stove.at[/left|right/.test(fits[2]) ? 0 : 1] += Number(fits[1]) * (/right|back/.test(fits[2]) ? 1 : -1);
    if (bad(go()).length) fail(`the way out does not work: ${bad(go())[0]}`);
    p.building.stove = { at: [-1000, 2550], dir: 'e' };
    if (!bad(go()).some((x) => /in the way of a door/.test(x))) fail('a stove in a doorway gives no error');
  }],
  ['two storeys with joists c/c 400: the floor joist in the way is cut, in a trimmed bay clear of the pipe', (fail) => {
    for (const make of ['twoStorey', 'storeyAndHalf']) {
      const m = build(make), q = m.layout.stove;
      if (!q) { fail(`${make}: no place found: ${bad(m)[0]}`); continue; }
      if (bad(m).length) fail(`${make}: ${bad(m)[0]}`);
      const c = clearance(m); if (c.mm < V.pipe.to_timber_mm - 1) fail(`${make}: ${Math.round(c.mm)} mm to ${c.what}`);
      const of = (re) => m.parts.filter((d) => re.test(d.element ?? '')), tails = of(/^stove\/tail/), heads = of(/^stove\/header/), trims = of(/^stove\/trimmer/);
      if (make === 'twoStorey' && (!tails.length || heads.length !== 2 || trims.length !== 2)) fail(`${make}: bay ${tails.length} tails, ${heads.length} headers, ${trims.length} trimmers`);
      if (tails.length && !m.messages.some((x) => /floor joists? cut for it/.test(x.text))) fail(`${make}: the cut is not said`);
      if (tails.length !== 2 * (tails.length / 2) || m.items.filter((x) => /hanger/.test(x.id)).length === 0) fail(`${make}: no joist hangers`);
      if (tails.length) {
        // the headers and trimmers are calculated, and drawn on their own detail
        for (const re of [/^Chimney bay: headers/, /^Chimney bay: trimmers/]) { const r = m.strength.find((x) => re.test(x.member)); if (!r) fail(`${make}: no strength check ${re}`); else if (r.utilisation > 1) fail(`${make}: ${r.member} ${Math.round(r.utilisation * 100)} %`); }
        if (!detailDrawings(m).some((d) => /trimmed bay/.test(d.title))) fail(`${make}: no detail of the bay`);
      }
    }
  }],
  ['the stove as an object: found, moved, turned, without outside air, given back to the app, deleted', (fail) => {
    const p = project.bungalowTorsby(), sel = { kind: 'stove', id: 'stove' };
    if (find(p, sel)) fail('a stove in a project without one');
    p.building.stove = true;
    const layout = run(p, cat, rules).model.layout, c = { project: p, rules, headerChoices: [], open: new Set(), layout }, f = all(p).find((x) => x.kind === 'stove');
    if (!f || !outline3d(f, layout).length || lookAt(f, layout).cut == null) { fail('not found, or not shown in 3D'); return; }
    if (!/data-f="stoveX"/.test(objectHtml(c, sel) ?? '')) fail('no fields for its place');
    applyField(c, sel, 'stoveAir', false); applyField(c, sel, 'stoveX', 1500); applyField(c, sel, 'stoveDir', 'e');
    if (JSON.stringify(p.building.stove) !== JSON.stringify({ air: false, at: [-5100, 295], dir: 'e' })) fail(`edits: ${JSON.stringify(p.building.stove)}`);
    applyAction(c, sel, 'stove-auto'); if (JSON.stringify(p.building.stove) !== '{"air":false}') fail(`back to the app: ${JSON.stringify(p.building.stove)}`);
    applyAction(c, sel, 'delete'); if ('stove' in p.building) fail('still there after deleting');
  }],
  ['partition walls that do not brace: no hold-downs in them, the exterior walls asked for more', (fail) => {
    const go = (osb) => { const p = project.bungalowTorsby(); p.building.innerBracing = false; for (const w of p.building.walls) if (['east', 'west'].includes(w.id)) w.sheathing = osb ? 'osb' : 'none'; return run(p, cat, rules).model; };
    const bare = go(false), osb = go(true), inner = (m) => m.layout.holdDowns.filter((x) => !m.layout.loadBearing[x.wall]).map((x) => x.wall);
    if (!bad(bare).some((x) => /Racking, wind along y/.test(x))) fail('the wind barrier alone carries the wind on the long side');
    if (bad(osb).length || inner(osb).length || osb.messages.some((x) => /a thickening of/.test(x.text))) fail(`with OSB on the gables: ${bad(osb)[0] ?? inner(osb).join(', ')}`);
  }],
  ['no stove in a garage or a workshop, a warning in a storage room', (fail) => {
    const of = (type, name) => { const p = project.referenceHouse(); Object.assign(p.building.rooms.find((x) => x.id === 'r4'), { type, name }); p.building.stove = { at: [4000, -600], dir: 's' }; return run(p, cat, rules).model.messages.filter((x) => x.code === 'stove.room' && /15 §/.test(x.text)).map((x) => x.type).join(); };
    for (const [type, name, want] of [['garage', 'Garage', 'error'], ['storage', 'Verkstad', 'error'], ['storage', 'Förråd', 'warning'], ['living', 'Living room', '']]) if (of(type, name) !== want) fail(`${name}: ${of(type, name) || 'nothing'}, expected ${want || 'nothing'}`);
  }],
];
