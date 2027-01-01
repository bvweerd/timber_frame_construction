// The window one climbs out of in a fire (generate/house/escape.js, windowrules.js; BFS 2024:7 7 kap. 13 and 14 §§) and
// the roof windows against BFS 2024:9 4 §.
import { cat, rules, project, run } from './shared.mjs';

const model = (p) => run(p, cat, rules).model, row = (m, id) => m.layout.windows.find((w) => w.id === id);
const said = (m, type) => m.messages.filter((x) => x.type === type && /^windows\.escape/.test(x.code)).map((x) => x.text).join(' | ');
/** Every upper window 400 wide but one. */
const only = (p, id, size = {}) => { for (const o of p.building.storeys[0].openings) if (o.kind === 'window') Object.assign(o, o.id === id ? size : { width: 400 }); return p; };

export const checks = [
  ['a window for escape on a landing open to the stairs is no way out', (fail) => {
    const m = model(only(project.twoStorey(), 'w12'));
    if (row(m, 'w12').escape || row(m, 'w12').noEscape !== 'stairs') fail(`w12 on the landing: ${JSON.stringify(row(m, 'w12'))}`);
    if (!/no second way out.*w12 in a room that is open to the stairs/.test(said(m, 'warning'))) fail(`no warning: ${said(m, 'warning')}`);
    if (/BFS 2024:7 asks/.test(said(m, 'info'))) fail('it still says the rule is met');
    // a bedroom behind its door is one; what is not checked is named
    const q = model(only(project.twoStorey(), 'w11'));
    if (!row(q, 'w11').escape || said(q, 'warning')) fail(`w11 in a bedroom: ${JSON.stringify(row(q, 'w11'))} ${said(q, 'warning')}`);
    if (!/w11, checked against .*Not checked:/.test(said(q, 'info'))) fail(`the text: ${said(q, 'info')}`);
    // that bedroom with an open passage instead of its door lies open to the stairs
    const p = only(project.twoStorey(), 'w11'), r = row(q, 'w11').room, U = p.building.storeys[0];
    for (const o of U.openings) if (o.kind === 'door') o.product = 'passage';
    if (row(model(p), 'w11').escape) fail(`${r.name} counts without a door`);
  }],
  ['a window above a lower roof is no way out, one in a sauna neither', (fail) => {
    const p = only(project.setbackHouse(), 'w12', { width: 1200, height: 900, sill: 1150 });
    Object.assign(p.building.roof, { leanPitch: 6, covering: 'sheet_metal' });
    const m = model(p);
    if (row(m, 'w12').escape || row(m, 'w12').noEscape !== 'roof') fail(`w12 over the lean-to: ${JSON.stringify(row(m, 'w12'))}`);
    if (!/w12 above a lower roof/.test(said(m, 'warning'))) fail(`no warning: ${said(m, 'warning')}`);
    const q = only(project.twoStorey(), 'w11'); q.building.storeys[0].rooms.find((r) => r.id === row(model(q), 'w11').room.id).type = 'sauna';
    if (row(model(q), 'w11').noEscape !== 'sauna') fail('a window in the sauna counts');
    // every template keeps a way out of its upper storey
    for (const make of ['twoStorey', 'overhangHouse', 'setbackHouse', 'storeyAndHalf', 'storeyAndHalfPurlins', 'storeyAndHalfTie', 'storeyAndHalfAttic']) {
      const n = model(project[make]()); if (said(n, 'warning') || !n.layout.windows.some((w) => w.storey === 1 && w.escape)) fail(`${make}: no way out upstairs`);
    }
  }],
  ['a roof window opens: its fall and its child safety catch', (fail) => {
    const p = project.storeyAndHalfTie(); p.building.storeys[0].dormers.push({ id: 't1', type: 'roofWindow', wall: 'south2', centre: -4700, size: 'CK06' });
    const m = model(p), t = row(m, 't1'), z = m.layout.storeys[1].z - m.layout.groundZ;
    if (t.fall !== Math.round(z + t.sill) || t.child !== 'catch') fail(JSON.stringify({ fall: t.fall, child: t.child, sill: t.sill, z }));
    if (!m.messages.some((x) => x.code === 'windows.child' && /\bt1\b/.test(x.text))) fail('not in the message');
  }],
];
