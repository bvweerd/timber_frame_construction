// What the user can choose per window and per room beside the standard: a window that tilts and turns, an external
// screen, the meter cupboard, a wall-hung toilet, a rain shower and wall cupboards (windowrules.js, screens.js,
// meterroom.js, fittings.js), and what the panel does with them.
import { cat, rules, project, run } from './shared.mjs';
import { ROLE } from '../../app/js/core/roles.js';
import { furnished } from '../../app/js/core/furnishplan.js';
import { applyField, objectHtml } from '../../app/js/ui/objectpanel.js';
import { clearOf } from '../../app/js/generate/house/fittings.js';
import { elevationDrawing } from '../../app/js/output/elevation.js';
import { permitElevation } from '../../app/js/output/permitviews.js';
import { permitPlan } from '../../app/js/output/permitplan.js';
import { wallDrawing } from '../../app/js/output/walldrawing.js';
import { windowSchedule } from '../../app/js/output/windowschedule.js';

const model = (/** @type {any} */ p) => run(p, cat, rules).model;
const has = (/** @type {any} */ m, /** @type {string} */ code, type = '') => m.messages.filter((/** @type {any} */ x) => x.code === code && (!type || x.type === type));
const count = (/** @type {any} */ m, /** @type {RegExp} */ re) => m.items.filter((/** @type {any} */ x) => re.test(x.id)).reduce((/** @type {number} */ a, /** @type {any} */ x) => a + x.count, 0);
const errors = (/** @type {any} */ m) => m.messages.filter((/** @type {any} */ x) => x.type === 'error').map((/** @type {any} */ x) => x.text).join(' | ');
const ctx = (/** @type {any} */ p) => ({ project: p, rules, headerChoices: ['auto'], open: new Set(), layout: null });

/** The reference house with a cupboard of w × d mm (between the wall lines) in the corner of the hall at the front, its door in the wall towards the hall. */
function withMeter(w = 1250, d = 850, type = 'hall') {
  const p = project.referenceHouse(), B = p.building, hall = B.rooms.find((r) => r.type === 'hall');
  hall.type = type;
  hall.poly = [[-2000, -5000 + d], [-2000 + w, -5000 + d], [-2000 + w, -5000], [0, -5000], [0, -1350], [2000, -1350], [2000, 0], [-2000, 0]];
  B.walls.push({ id: 'm1', a: [-2000, -5000 + d], b: [-2000 + w, -5000 + d], exterior: false }, { id: 'm2', a: [-2000 + w, -5000], b: [-2000 + w, -5000 + d], exterior: false });
  B.rooms.push({ id: 'rm', name: 'Meter cupboard', type: 'meter', poly: [[-2000, -5000], [-2000 + w, -5000], [-2000 + w, -5000 + d], [-2000, -5000 + d]] });
  B.openings = B.openings.filter((o) => o.wall !== 'south' || Math.abs(o.centre) > 2600 || o.kind === 'door');
  return p;
}

export const checks = [
  ['a window that tilts and turns: its own unit, values, drawing and limits', (fail) => {
    const p = project.referenceHouse(), w = p.building.openings.find((o) => o.id === 'w1'), base = model(project.referenceHouse());
    applyField(ctx(p), { kind: 'opening', id: 'w1' }, 'opens', 'tilt_turn'); applyField(ctx(p), { kind: 'opening', id: 'w1' }, 'hinge', 'right');
    const m = model(p), r = m.layout.windows.find((x) => x.id === 'w1');
    if (errors(m)) fail(errors(m));
    if (count(m, /^window_tilt_turn:/) !== 1 || count(m, /^window_house:/) !== count(base, /^window_house:/) - 1) fail('not bought as a unit of its own');
    if (!r.tilt || r.hinge !== 'right' || r.u !== 0.8) fail(JSON.stringify(r));
    if (!windowSchedule(m).join('').includes('kipp-dreh')) fail('not in the schedule');
    if (!has(m, 'windows.tiltTurnUse').length || has(m, 'windows.tiltTurn').length) fail('messages');
    w.width = 2400; w.height = 1300; w.centre = -3900; if (!has(model(p), 'windows.tiltTurn', 'warning').length) fail('a sash of 2.4 m passes');
    // fire-rated: fixed, so never a window that opens
    w.width = 1200; w.fireRated = true; if (count(model(p), /^window_tilt_turn:/) || !count(model(p), /^window_fire_ei30:/)) fail('a fire-rated window opens');
    applyField(ctx(p), { kind: 'opening', id: 'w1' }, 'opens', ''); if ('opens' in w) fail('the choice stays in the project');
    // a window of the passive level goes back to its own unit
    const q = project.bungalowTorsby(), v = q.building.openings.find((o) => o.kind === 'window'), was = v.product;
    v.opens = 'tilt_turn'; model(q); if (v.product !== was) fail('the generator writes in the project');
  }],
  ['an external screen: bought, drawn outside, counted in the summer heat', (fail) => {
    // a living room with much glass to the south: too hot without, better with
    const make = (/** @type {boolean} */ on) => { const p = project.referenceHouse(); for (const o of p.building.openings) if (o.kind === 'window' || o.width >= 1500) { if (o.kind === 'window' && o.width >= 1000) Object.assign(o, { width: 1600, height: 1900, sill: 200 }); if (on) o.screen = true; } return p; };
    const load = (/** @type {any} */ m) => has(m, 'windows.summer').flatMap((/** @type {any} */ x) => [...x.text.matchAll(/\((\d+) W/g)].map((y) => Number(y[1])));
    const off = model(make(false)), on = model(make(true)), n = on.layout.windows.filter((/** @type {any} */ x) => x.screen).length;
    if (!load(off).length) fail('the test house is not hot'); if (load(on).length) fail(`still too hot: ${load(on)}`);
    if (!n || count(on, /^window_screen:/) !== n || count(off, /^window_screen:/)) fail(`${count(on, /^window_screen:/)} screens bought for ${n}`);
    if (!has(on, 'windows.screenSummer').length || !has(on, 'windows.screenOpens', 'warning').length) fail('messages');
    const S = on.shapes.filter((/** @type {any} */ x) => x.role === ROLE.screen); if (S.length !== 3 * n) fail(`${S.length} shapes`);
    if (S.some((/** @type {any} */ x) => [...x.bottom, ...x.top].flat().some((/** @type {number} */ v) => !Number.isFinite(v)))) fail('a screen without a place');
    if (!/<polygon/.test(elevationDrawing(on, 'S')) || /NaN/.test(elevationDrawing(on, 'S') + permitElevation(on, project.referenceHouse(), 'S'))) fail('the elevation');
    // outside the cladding of its wall, clear of it
    const face = Math.min(...on.shapes.filter((/** @type {any} */ x) => x.role === ROLE.cladding || x.role === ROLE.claddingBoard).flatMap((/** @type {any} */ x) => [...x.bottom, ...x.top].map((/** @type {number[]} */ q) => q[1])));
    for (const x of S.filter((/** @type {any} */ y) => y.n[1] < -0.9)) if (Math.max(...[...x.bottom, ...x.top].map((/** @type {number[]} */ q) => q[1])) > face + 1) fail(`${x.name} in the facade`);
    // with a window that turns inwards no warning; a door without glass gets none
    const p = project.referenceHouse(), w = p.building.openings.find((o) => o.id === 'w1'); Object.assign(w, { screen: true, opens: 'tilt_turn' });
    if (has(model(p), 'windows.screenOpens').length) fail('a window that turns inwards is said to be blocked');
    p.building.openings.find((o) => o.id === 'd1').screen = true; const d = model(p); if (count(d, /^window_screen:/) !== 1 || !has(d, 'windows.screen', 'warning').length) fail('a screen on a door without glass');
    if (errors(on)) fail(errors(on));
  }],
  ['the meter cupboard: size, door, the start of the conduits', (fail) => {
    const p = withMeter(); p.building.openings.push({ id: 'dm', wall: 'm1', kind: 'door', centre: 0, width: 800, height: 2100 });
    const m = model(p), bad = (/** @type {any} */ x) => has(x, 'rooms.meter', 'warning').map((/** @type {any} */ y) => y.text).join(' | ');
    if (bad(m)) fail(bad(m)); if (!has(m, 'rooms.meterPlace').length) fail('no word of the cabinet on the facade');
    const room = furnished(m.layout, 0).rooms.find((r) => r.room.type === 'meter'), unit = room?.pieces.find((/** @type {any} */ x) => x.kind === 'panel');
    if (!unit) fail('no consumer unit in the plan'); else if (Math.abs((unit.box[1] + unit.box[3]) / 2 - Math.min(...room.net.map((/** @type {number[]} */ q) => q[1]))) > 200) fail('the consumer unit does not hang opposite the door');
    if (!permitPlan(m, p).includes('data-mark="EL"')) fail('not in the permit plan');
    if (!/no door/.test(bad(model(withMeter())))) fail('no word of a missing door');
    const s = withMeter(1250, 600); s.building.openings.push({ id: 'dm', wall: 'm1', kind: 'door', centre: 0, width: 800, height: 2100 }); if (!/at least 770/.test(bad(model(s)))) fail(`too small: ${bad(model(s))}`);
    const b = withMeter(1250, 850, 'bedroom'); b.building.openings.push({ id: 'dm', wall: 'm1', kind: 'door', centre: 0, width: 800, height: 2100 }); if (!/practice reaches/.test(bad(model(b)))) fail('reached through a bedroom');
    if (!objectHtml(ctx(p), { kind: 'room', id: 'rm' })?.includes('value="meter" selected')) fail('not in the panel');
  }],
  ['the conduits of an electrical plan start in the meter cupboard', (fail) => {
    const p = withMeter(); p.building.openings.push({ id: 'dm', wall: 'm1', kind: 'door', centre: 0, width: 800, height: 2100 });
    p.building.electrical = { points: [{ id: 'e1', type: 'ceiling', x: -4000, y: -3400, storey: 0 }] };
    const cu = model(p).electrical?.conduits?.cu; if (cu?.from !== 'meter') fail(`from ${cu?.from}`);
  }],
  ['a wall-hung toilet, a rain shower and wall cupboards: noggins on the list and in the wall drawings', (fail) => {
    const p = project.referenceHouse(), bath = p.building.rooms.find((r) => r.type === 'bathroom_laundry'), kitchen = p.building.rooms.find((r) => r.type === 'kitchen'), c = ctx(p);
    applyField(c, { kind: 'room', id: bath.id }, 'wc', 'wall'); applyField(c, { kind: 'room', id: bath.id }, 'shower.head', 'rain'); applyField(c, { kind: 'room', id: kitchen.id }, 'wallCupboards', true);
    const m = model(p), F = m.layout.fittings, base = model(project.referenceHouse());
    if (errors(m)) fail(errors(m)); if (base.layout.fittings.length || base.quantities.has('noggin_45x95')) fail('noggins nobody asked for');
    if (!['wc', 'rainShower', 'cupboards'].every((k) => F.some((/** @type {any} */ x) => x.kind === k))) fail(JSON.stringify(F));
    if (count(m, /^wc_frame$/) !== 1 || count(m, /^shower_rain_set$/) !== 1 || !(m.quantities.get('noggin_45x95')?.amount > 3)) fail('not on the list');
    if (!((m.quantities.get('membrane_foil')?.amount ?? 0) > (base.quantities.get('membrane_foil')?.amount ?? 0))) fail('the box of the frame has no membrane');
    for (const x of F) if (!wallDrawing(x.wall, m).includes('class="fitting"')) fail(`${x.kind}: not in the drawing of wall ${x.wall}`);
    const plan = permitPlan(m, p); if (!plan.includes('wall-cupboards') || !plan.includes('data-mark="wch"')) fail('not in the permit plan');
    // the cupboards stay clear of the windows behind them and of the hood
    for (const x of F.filter((/** @type {any} */ y) => y.kind === 'cupboards')) for (const o of m.layout.openings[x.wall]) if (o.z1 > 1400 && x.u0 < o.u1 && x.u1 > o.u0) fail(`cupboards before ${o.id}`);
    if (JSON.stringify(clearOf(0, 3000, [[500, 1500], [2800, 3500]], 300)) !== '[[0,500],[1500,2800]]') fail('clearOf');
    // back to the standard: nothing left in the project
    applyField(c, { kind: 'room', id: bath.id }, 'wc', ''); applyField(c, { kind: 'room', id: bath.id }, 'shower.head', ''); applyField(c, { kind: 'room', id: kitchen.id }, 'wallCupboards', false);
    if ('wc' in bath || 'shower' in bath || 'wallCupboards' in kitchen) fail(JSON.stringify([bath, kitchen]));
    // no kitchen against a wall: a warning, not silence
    const q = project.referenceHouse(), k = q.building.rooms.find((r) => r.type === 'kitchen'); Object.assign(k, { wallCupboards: true, poly: [[1200, 0], [2200, 0], [2200, 1500], [1200, 1500]] });
    if (!has(model(q), 'room.cupboards', 'warning').length) fail('cupboards without a kitchen: no warning');
  }],
];
