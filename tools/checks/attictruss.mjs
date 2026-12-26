// Attic trusses over a storey and a half (vindsstolar, generate/house/attictruss.js).
import { cat, rules, project, run, snowCases } from './shared.mjs';

export const checks = [
  ['attic trusses', (fail) => {
    // no errors or warnings from light to heavy snow; no wall under the floor made load-bearing; the trusses ordered are the
    // trusses drawn, two on each side of the stairs opening and none across it; no truss runs through timber
    const make = (f = () => {}) => { const p = project.storeyAndHalfAttic(); f(p); return p; };
    for (const [sk, p] of snowCases(make, [1.0, 2.5, 3.5], [4.5])) { p.building.headers = 'auto'; for (const m of run(p, cat, rules).model.messages) if (m.type !== 'info') fail(`attic trusses at sk ${sk}: [${m.type}] ${m.text}`); }
    const m = run(make(), cat, rules).model, chords = m.shapes.filter((d) => d.role === 'trussBottomChord'), order = m.items.filter((x) => x.id.startsWith('attic_truss')).reduce((a, x) => a + x.count, 0);
    if (chords.length !== order || !order) fail(`attic trusses: ${chords.length} drawn, ${order} ordered`);
    if (m.items.filter((x) => x.id === 'truss_anchor').reduce((a, x) => a + x.count, 0) < 2 * order) fail('attic trusses: fewer than two anchors a truss');
    if (m.parts.some((d) => ['rafter', 'joist', 'collar', 'trimmerJoist'].includes(d.role))) fail('attic trusses: rafters, joists or collars are cut from timber as well');
    if (m.strength.some((x) => /rafter|collar|floor joists/i.test(x.member))) fail('attic trusses: a strength is claimed for a member of the truss');
    const st = make().building.storeys[0].stairs, xs = chords.map((d) => Math.min(...d.bottom.map((q) => q[0]), ...d.top.map((q) => q[0]))).sort((a, b) => a - b);
    if (xs.some((a) => a + 45 > st.x0 + 1 && a < st.x1 - 1)) fail('attic trusses: a truss across the stairs opening');
    for (const at of [[st.x0 - 90, st.x0 - 45], [st.x1, st.x1 + 45]]) if (!at.every((a) => xs.some((x) => Math.abs(x - a) < 1))) fail(`attic trusses: not doubled beside the opening at ${at}`);
    const gaps = xs.slice(1).map((a, i) => a - xs[i]).filter((g) => g > 601);
    if (gaps.length !== 1) fail(`attic trusses: ${gaps.length} bays wider than c/c 600, only the one of the stairs expected`);
    // on a wall the user marks load-bearing: it carries the floor and an anchor at each truss
    const mid = run(make((p) => { Object.assign(p.building.walls.find((w) => w.id === 'i3'), { a: [-6000, 600], b: [6000, 600], loadBearing: true }); p.building.walls = p.building.walls.filter((w) => w.id !== 'i5' && w.id !== 'i6'); p.building.openings = p.building.openings.filter((o) => o.wall !== 'i5' && o.wall !== 'i6'); }), cat, rules).model;
    if (mid.exception || !mid.info.some((x) => /on an interior support/.test(x.value)) || !mid.strength.some((x) => /wall i3/.test(x.member))) fail(`attic trusses: a load-bearing wall under them is not used ${mid.exception ?? ''}`);
    // a roof window: a bay of its own between two trusses, ordered as such, no truss cut or left out
    const lit = run(make((p) => { p.building.storeys[0].dormers = [{ id: 't1', type: 'roofWindow', wall: 'south2', centre: -3000, size: 'CK04' }, { id: 't2', type: 'roofWindow', wall: 'north2', centre: -3600, size: 'CK06' }]; }), cat, rules).model;
    for (const x of lit.messages) if (x.type === 'error') fail(`attic trusses with roof windows: ${x.text}`);
    if (lit.layout.roofWindows?.length !== 2 && lit.shapes.filter((d) => /^Roof window t/.test(d.name)).length !== 2) fail('attic trusses: not two roof windows');
    if (lit.parts.filter((d) => d.name === 'Roof window header (växel)').length !== 4) fail('attic trusses: not two headers a roof window');
    if (!lit.info.some((x) => /^Truss order/.test(x.label) && /605 at a roof window/.test(x.value))) fail('attic trusses: the bay of the roof window is not in the order');
    if (lit.shapes.filter((d) => d.role === 'trussBottomChord').length < chords.length) fail('attic trusses: a truss left out for a roof window');
    for (const [name, f, want] of [
      ['ridge along the short side', (p) => { p.building.roof.ridge = 'y'; }, /turn the ridge|not an eaves|./],
      ['low pitch', (p) => { p.building.roof.pitch = 25; }, /pitches of/],
      ['one storey', (p) => { p.building.storeys = []; }, /storey and a half/],
      ['dormer', (p) => { p.building.storeys[0].dormers = [{ id: 'k1', wall: 'south2', centre: 3000, width: 1560, window: { width: 900, height: 1000, sill: 800 } }]; }, /dormer/],
      ['stairs across', (p) => { p.building.storeys[0].stairs = { x0: -1452, y0: -500, x1: 1200, y1: 500 }; }, /between two trusses/],
      ['small overhang', (p) => { p.building.roof.overhang = 150; }, /eaves overhang/],
    ]) { const r = run(make(f), cat, rules).model; if (r.exception || !r.messages.some((x) => x.type === 'error' && x.code === 'roof.attic' && want.test(x.text))) fail(`attic trusses, ${name}: not refused with a reason ${r.exception ?? ''}`); }
    for (const k of ['twoStorey', 'referenceHouse', 'garage', 'annex', 'storeyAndHalf', 'storeyAndHalfTie']) { const p = project[k](); p.building.roof.structure = 'attic_truss'; const r = run(p, cat, rules).model; if (r.exception) fail(`attic trusses on ${k}: ${r.exception}`); }
  }],
];
