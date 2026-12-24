// Finishes of the wet rooms and the entrance (generate/house/wetrooms.js, core/finishes.js, rules/services.yaml
// wet_rooms): the defaults, a changed choice, each warning, the linear drain, the shower screen, the heat recovery.
import { cat, project, rules, run } from './shared.mjs';
import { fallOf } from '../../app/js/generate/house/wetrooms.js';
import { applyField, objectHtml } from '../../app/js/ui/objectpanel.js';
import { permitPlan } from '../../app/js/output/permitplan.js';

const model = (/** @type {string} */ make, change = (/** @type {any} */ _p) => {}) => { const p = project[make](); change(p); return run(p, cat, rules).model; };
const q = (/** @type {any} */ m, /** @type {string} */ id) => m.quantities.get(id)?.amount ?? 0;
const n = (/** @type {any} */ m, /** @type {string} */ id) => m.items.filter((/** @type {any} */ x) => x.id === id).reduce((/** @type {number} */ a, /** @type {any} */ x) => a + x.count, 0);
const codes = (/** @type {any} */ m, /** @type {string} */ c) => m.messages.filter((/** @type {any} */ x) => x.code === c);
const bath = (/** @type {any} */ p, k = 0) => (k ? p.building.storeys[0].rooms : p.building.rooms).find((/** @type {any} */ r) => /^bathroom/.test(r.type));
const W = rules.services.wet_rooms;

export const checks = [
  ['the reference house: tiles, wet room board, membrane, fall and drain by default', (fail) => {
    const m = model('referenceHouse'), base = model('referenceHouse', (p) => { p.building.rooms.forEach((/** @type {any} */ r) => { r.finish = { floor: 'other', wall: 'paint' }; r.type = r.type === 'bathroom_laundry' ? 'living' : r.type; }); });
    const R = m.layout.wetRooms, b = R?.find((/** @type {any} */ x) => x.id === 'r3'), hall = R?.find((/** @type {any} */ x) => x.id === 'r2');
    if (b?.floor !== 'tiles' || b?.wall !== 'tiles') fail(`bathroom: ${b?.floor} / ${b?.wall}`);
    if (hall?.floor !== 'entry') fail(`the hall with the front door: ${hall?.floor}`);
    if (!(q(m, 'floor_tiles') > 6 && q(m, 'floor_tiles') < 12)) fail(`${q(m, 'floor_tiles').toFixed(1)} m² of floor tiles (bathroom 6.3 and a zone at the door)`);
    if (!(q(m, 'wall_tiles') > 18)) fail(`${q(m, 'wall_tiles').toFixed(1)} m² of wall tiles`);
    if (Math.abs(q(m, 'tile_adhesive') - q(m, 'floor_tiles') - q(m, 'wall_tiles')) > 0.01) fail('the adhesive does not follow the tiles');
    const board = q(m, 'wet_room_board_13'), gyp = q(base, 'gypsum_13') - q(m, 'gypsum_13');
    if (!(board > 15) || Math.abs(gyp - board) > 0.5) fail(`wet room board ${board.toFixed(1)} m² for ${gyp.toFixed(1)} m² less plasterboard`);
    if (!(q(m, 'membrane_liquid') > 5) || !(q(m, 'membrane_foil') > 15)) fail('on the slab rolled on, on the boards foil (GVK 8.4.2)');
    if (n(m, 'floor_drain_75') !== 1 || n(m, 'membrane_drain_collar') !== 1 || n(m, 'membrane_collar_wc') !== 1 || !n(m, 'membrane_collar_pipe') || n(m, 'membrane_inner_corner') !== 4) fail('the drain, its collar, the pipe collars and the corners');
    if (!b?.falls || b.falls.shower < W.fall.shower[0] || b.falls.shower > W.fall.shower[1] || b.falls.rest < W.fall.rest[0] || b.falls.rest > W.fall.rest[1] || b.falls.rise < W.door_rise_mm) fail(`the fall: ${JSON.stringify(b?.falls)}`);
    if (q(m, 'fall_compound')) fail('fall mortar on a slab: the slab is cast with the fall');
    const bad = m.messages.filter((/** @type {any} */ x) => /^wet\./.test(x.code) && x.type !== 'info'); if (bad.length) fail(bad[0].text);
    if (!codes(m, 'wet.summary')[0]?.text.includes('våtrumsintyg')) fail('no word of the wet room certificate');
    if (q(base, 'floor_tiles') || q(base, 'wet_room_board_13')) fail('tiles where every room is "other"');
  }],
  ['a timber floor: foil and fall mortar on the chipboard; floor heating under the membrane', (fail) => {
    const m = model('crawlHouse'), h = model('crawlHouse', (p) => { p.building.floorHeating = { ground: true, covering: 'wood' }; });
    if (q(m, 'membrane_liquid') || !(q(m, 'fall_compound') > 0.05)) fail(`liquid ${q(m, 'membrane_liquid')}, mortar ${q(m, 'fall_compound')} m³`);
    if (!codes(h, 'wet.heating').length) fail('floor heating in a wet room on timber: no word of GVK 5.3');
    const up = model('twoStorey'); if (!(q(up, 'fall_compound') > 0) || up.layout.wetRooms.filter((/** @type {any} */ x) => x.storey === 1 && x.falls).length !== 1) fail('the bathroom upstairs: no fall on its timber floor');
  }],
  ['a changed choice stays the user\'s: tiles in the shower only, another floor, an unknown value', (fail) => {
    const m = model('referenceHouse'), s = model('referenceHouse', (p) => { bath(p).finish = { wall: 'shower' }; });
    if (!(q(s, 'wall_tiles') > 1 && q(s, 'wall_tiles') < q(m, 'wall_tiles') / 2)) fail(`tiles in the shower: ${q(s, 'wall_tiles').toFixed(1)} of ${q(m, 'wall_tiles').toFixed(1)} m²`);
    if (Math.abs(q(s, 'membrane_foil') - q(m, 'membrane_foil')) > 0.01) fail('the membrane covers every wall of a bathroom whatever its finish (GVK 8.1.1)');
    const o = model('referenceHouse', (p) => { bath(p).finish = { floor: 'other' }; });
    if (!codes(o, 'wet.floor').length || !codes(o, 'wet.washer').length) fail('another floor in a bathroom with a washing machine: no warning (GVK 8.1.1, Säker Vatten B4.2.2)');
    const p = project.referenceHouse(); bath(p).finish = { floor: 'marble' };
    const u = run(p, cat, rules).model;
    if (!codes(u, 'wet.finish').length || bath(p).finish.floor !== 'marble') fail('an unknown finish is changed in silence');
    const e = model('referenceHouse', (p) => { p.building.rooms.find((/** @type {any} */ r) => r.type === 'hall').finish = { floor: 'tiles' }; });
    if (!(q(e, 'floor_tiles') > q(m, 'floor_tiles') + 5)) fail('the whole hall tiled: not counted');
    const w = model('referenceHouse', (p) => { bath(p).finish = { wall: 'paint' }; });
    if (!codes(w, 'wet.wall').length) fail('painted walls in the shower: no warning');
  }],
  ['the fall: steeper where the door is near, a warning where GVK cannot be met; the drain 200 mm from the wall', (fail) => {
    /** @type {any[]} */ const msg = [];
    const h = { b: { message: (/** @type {string} */ type, /** @type {string} */ text, /** @type {string} */ code) => msg.push({ type, text, code }) } };
    const net = [[0, 0], [1800, 0], [1800, 1200], [0, 1200]], shw = { box: [0, 0, 900, 900], dir: [0, 1] };
    const f = fallOf(h, W, { name: 'small', net, shw, drain: [450, 450], doors: [{ at: [1200, 1200], exterior: false }], laundry: false, linear: false });
    if (!(f.rise >= W.door_rise_mm) || msg.some((x) => x.type === 'warning')) fail(`a door 0.4 m from the shower: ${JSON.stringify(f)} ${msg.map((x) => x.text)}`);
    msg.length = 0; fallOf(h, W, { name: 'tiny', net, shw, drain: [450, 450], doors: [{ at: [905, 300], exterior: false }], laundry: false, linear: false });
    if (!msg.some((x) => x.code === 'wet.fall' && x.type === 'warning')) fail('a door at the shower: no warning');
    msg.length = 0; fallOf(h, W, { name: 'wall', net, shw, drain: [150, 450], doors: [], laundry: false, linear: false });
    if (!msg.some((x) => x.code === 'wet.drainWall')) fail('a drain 150 mm from the wall: no warning (GVK 6.2.2)');
    const m = model('referenceHouse', (p) => { p.building.services = { points: { 'drain:r3:floor-drain': { at: [1880, -1848] } } }; });
    if (!codes(m, 'wet.drainWall').length) fail('a drain the user moved to the wall: no warning');
  }],
  ['a linear drain: on the list instead of the round one, between the joists or a warning with the way out', (fail) => {
    const m = model('referenceHouse', (p) => { bath(p).shower = { drain: 'linear' }; });
    if (n(m, 'linear_drain_800') !== 1 || n(m, 'floor_drain_75') || n(m, 'membrane_drain_collar') || !m.layout.wetRooms.find((/** @type {any} */ x) => x.id === 'r3').falls.linear) fail('the linear drain is not counted in place of the round one');
    const c = model('crawlHouse', (p) => { bath(p).shower = { drain: 'linear' }; }), s = model('storeyAndHalf', (p) => { bath(p, 1).shower = { drain: 'linear' }; });
    if (!codes(c, 'wet.linearJoist')[0]?.text.includes('round floor drain')) fail('across the joists of the crawl space: no warning with the way out');
    if (!/move the drain \d+ mm/.test(codes(s, 'wet.linearJoist')[0]?.text ?? '')) fail('a joist under the drain upstairs: no distance to move');
    if (codes(model('twoStorey', (p) => { bath(p, 1).shower = { drain: 'linear' }; }), 'wet.linearJoist').length) fail('a linear drain along the joists in one bay gets a warning');
  }],
  ['a shower screen: counted, drawn, and the free floor of the accessible bathroom', (fail) => {
    const d = model('referenceHouse', (p) => { bath(p).shower = { screen: 'door' }; }), f = model('referenceHouse', (p) => { bath(p).shower = { screen: 'fixed' }; });
    if (n(d, 'shower_door') !== 1 || n(f, 'shower_screen_fixed') !== 1 || n(d, 'shower_screen_fixed')) fail('the screen or door is not on the list');
    if (!codes(d, 'wet.screen').length) fail('a door: no word of the free floor');
    const svg = permitPlan(f, project.referenceHouse()); if (!/stroke-width="2.2"/.test(svg)) fail('the fixed screen is not drawn');
    const a = model('twoStorey', (p) => { bath(p).shower = { screen: 'fixed' }; }), ok = model('twoStorey', (p) => { bath(p).shower = { screen: 'door' }; });
    if (!codes(a, 'wet.screenAccess').length) fail('two storeys: a fixed screen in the accessible bathroom keeps its 1.7 × 1.9 m');
    if (codes(ok, 'wet.screenAccess').length) fail('two storeys: a door that folds away is reported');
  }],
  ['drain water heat recovery: horizontal downstairs, vertical upstairs, in the energy number with its payback', (fail) => {
    const m0 = model('referenceHouse'), m = model('referenceHouse', (p) => { bath(p).shower = { recovery: true }; });
    if (n(m, 'shower_heat_recovery_horizontal') !== 1 || !codes(m, 'wet.recovery').length) fail('downstairs: not the horizontal one');
    if (!(m.physics.dhw < m0.physics.dhw * 0.9 && m.physics.dhw > m0.physics.dhw * 0.8) || !(m.physics.EP < m0.physics.EP)) fail(`hot water ${m0.physics.dhw.toFixed(0)} → ${m.physics.dhw.toFixed(0)} kWh`);
    const e = codes(m, 'energy.showerHeat')[0]?.text ?? ''; if (!/saves about \d+ kWh/.test(e) || !/pay back in about \d+ years/.test(e) || !/SBUF 13571/.test(e)) fail(`the info: ${e}`);
    const u = model('twoStorey', (p) => { bath(p, 1).shower = { recovery: true }; });
    if (n(u, 'shower_heat_recovery_vertical') !== 1 || n(u, 'shower_heat_recovery_horizontal')) fail('upstairs: not the vertical one');
    const shafts = (u.layout.services?.shafts ?? []).some((/** @type {any} */ x) => x.storey === 0);
    if (shafts === !!codes(u, 'wet.recoveryShaft').length) fail(`a shaft below: ${shafts}, the warning: ${codes(u, 'wet.recoveryShaft').length}`);
  }],
  ['the panel: finish and shower of a room, back to the proposal', (fail) => {
    const p = project.referenceHouse(), c = { project: p, rules, layout: run(p, cat, rules).model.layout, headerChoices: ['auto'], open: () => false }, sel = { kind: 'room', id: 'r3' };
    const html = objectHtml(c, sel); for (const f of ['finish.floor', 'finish.wall', 'shower.drain', 'shower.screen', 'shower.recovery']) if (!html.includes(`data-f="${f}"`)) fail(`no field ${f}`);
    applyField(c, sel, 'shower.drain', 'linear'); applyField(c, sel, 'finish.floor', 'other');
    if (bath(p).shower?.drain !== 'linear' || bath(p).finish?.floor !== 'other') fail('the choice is not kept');
    applyField(c, sel, 'shower.drain', ''); applyField(c, sel, 'finish.floor', '');
    if (bath(p).shower || bath(p).finish) fail('back to the proposal leaves the choice in the project');
    if (objectHtml(c, { kind: 'room', id: 'r1' }).includes('data-f="shower.drain"')) fail('a bedroom with a shower field');
  }],
];
