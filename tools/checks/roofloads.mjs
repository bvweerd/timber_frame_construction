// What the roofs bring to the timber under them (audit of 2026-12-31, docs/structural-review.md): headers bent sideways,
// the ledger of a lean-to roof, snow in the valleys of an L, the nails of site-built trusses, the order of bought trusses
// and their spacing. The numbers are worked out by hand here, not read from the generator.
import { cat, rules, project, run } from './shared.mjs';

const model = (p) => run(p, cat, rules).model, near = (x, y, d) => Math.abs(x - y) <= d;
const row = (m, re) => m.strength.find((s) => re.test(s.member)), use = (r, re) => r?.checks.find((c) => re.test(c.check))?.u ?? NaN;
const errors = (m) => m.messages.filter((x) => x.type === 'error').map((x) => x.text).join(' | ');
const trusses = (m) => m.shapes.filter((d) => d.role === 'trussBottomChord').length;
/** One kN/m² of roof in the ULS (6.10b, safety class 2): 0.91 (1.2 G + 1.5 Q). */
const uls = (G, Q) => 0.91 * (1.2 * G + 1.5 * Q);
/** A chord 45 wide across its grain: kc,90 1.5, kmod 0.8, fc,90 2.5, γM 1.3; 30 mm extra past one side (kN). */
const chord = (contact) => (45 * (contact + 30) * 1.5 * 0.8 * 2.5) / 1.3 / 1000;

/** The girder of the wing on wall `id`: the design force on its studs (kN) and their use. */
const girder = (m, id) => { const r = row(m, new RegExp(`^Studs under girder truss 1 on wall ${id} `)); return { N: Number(r?.section.match(/N = ([\d.]+) kN/)?.[1]), u: r?.utilisation ?? NaN }; };

export const checks = [
  ['headers of planks bent sideways: each plank on its own', (fail) => {
    const m = model(project.storeyAndHalfTie());
    // loose planks: W = n · h · 45² / 6, one solid beam (45 n)² · h / 6 is n times as stiff: 71 % there was 105 % for 3 × 45 × 220
    const up = row(m, /upper header \(växel\)/i), stairs = row(m, /Stairs opening: header/i);
    if (!/90 × 225|90x225/.test(up?.section ?? '')) fail(`the upper header of the dormer is ${up?.section}: three loose planks 45 × 220 reach 105 %`);
    if (!/190 × 220/.test(stairs?.section ?? '')) fail(`the header of the stairs is ${stairs?.section}: loose planks 45 × 220 reach 222 % with the thrust of the rafters`);
    if (errors(m)) fail(errors(m));
  }],
  ['lean-to on a ledger: bearing, ledger and screws', (fail) => {
    // the template: 3.2 m, sk 2, the existing building 1.5 m higher, s 3.80; sheet 0.25 / cos 14° + ceiling 0.5 = 0.758
    const q = uls(0.758, 3.8), one = (sp) => q * 1.6 * sp, m = model(project.leanTo()), r = row(m, /^Ledger on the existing wall/);
    if (!near(one(1.2) / chord(35), 1.71, 0.03)) fail(`the hand calculation of the audit (171 %) comes out at ${one(1.2) / chord(35)}`);
    if (!r) { fail('no row for the ledger'); return; }
    if (!near(use(r, /across the grain of its chord/), one(0.6) / chord(35), 0.02)) fail(`truss on the ledger: ${use(r, /across the grain of its chord/)}, by hand ${one(0.6) / chord(35)}`);
    // the ledger itself: 35 × (45 + 60) mm, kc,90 1.25
    if (!near(use(r, /^ledger under/), (one(0.6) * 1000) / (35 * 105 * ((1.25 * 0.8 * 2.5) / 1.3)), 0.02)) fail(`the ledger across its grain: ${use(r, /^ledger under/)}`);
    if (!near(use(r, /screws into the stud/), one(0.6) / 6, 0.02)) fail(`the whole truss on the screws of one stud (3 × 2.0 kN): ${use(r, /screws into the stud/)}`);
    if (!m.info.some((i) => i.label === 'Truss order, bearing on the ledger' && /^35 mm/.test(i.value))) fail('the bearing on the ledger is not in the order');
    if (m.messages.some((x) => x.type !== 'info')) fail(m.messages.filter((x) => x.type !== 'info').map((x) => x.text).join(' | '));
    // 3 m higher: a wider ledger besides
    const p = project.leanTo(); p.building.roof.existingAbove = 3000;
    const hi = model(p), L = row(hi, /^Ledger on the existing wall/);
    if (!/^90 × /.test(L?.section ?? '') || L.utilisation > 1 || errors(hi)) fail(`3 m higher: ledger ${L?.section}, ${errors(hi)}`);
    const beam = hi.parts.find((d) => d.element?.includes('/lean/ledger')), s = hi.fixings.filter((f) => /^ledger – stud/.test(f.label));
    if (!beam?.section.startsWith('90x') || !s.length) fail('3 m higher: the wider ledger is not in the model, or has no screws');
  }],
  ['snow drifted into the valley of an L', (fail) => {
    // 27°: μ2 = 0.8 + 0.8 · 27 / 30 = 1.52, s = 3.04 against 1.60. The girder of the wing: 68.7 kN without the drift; all of
    // its snow at 1.45 × is 89.9 kN (audit, evenly over the half width); with the drift falling to the ridges less
    const m = model(project.lGableHouse()), g = girder(m, 'wing');
    if (!(g.N > 76 && g.N < 90)) fail(`the girder of the wing brings ${g.N} kN to its studs, by hand 76–90`);
    if (!(g.u <= 1) || errors(m)) fail(`the studs under the girder at ${g.u}; ${errors(m)}`);
    if (!m.info.some((i) => i.label === 'Truss order, snow' && /3\.04/.test(i.value) && /1\.60/.test(i.value))) fail('the drift in the valley is not in the truss order');
    if (!m.messages.some((x) => x.code === 'roof.valley')) fail('no word about the basis of the drift in the valley');
    // down to the slab: 1.60 · 5.5 m = 8.8 kN/m of even snow on the north wall and the drift of its most loaded truss, 14.4 kN (ULS)
    // c/c 598 by the row above: (14.4 / 0.598 / 0.91 − 1.2 · 6.8) / 1.5 = 12.2
    const edge = m.strength.find((x) => /^Slab: thickened edge/.test(x.member))?.section ?? '', q = Number(/wall north [\d.]+ \+ ([\d.]+) kN\/m/.exec(edge)?.[1]);
    if (!(q > 11.5 && q < 13)) fail(`the slab edge under wall north: ${edge}`);
    // 22°: μ2 1.39, the hip roof over the same plan
    const h = model(project.lHouse()), k = girder(h, 'wing');
    if (!(k.N > 72 && k.N < 88 && k.u <= 1) || errors(h)) fail(`hip roof over an L: ${k.N} kN, ${k.u}; ${errors(h)}`);
  }],
  ['site-built trusses: nails for all webs at a node', (fail) => {
    // garage 4.9 m, 14°, sheet, sk 5.5: the webs bring 9.27 kN together into the bottom chord, 5.79 kN the largest alone;
    // a nail 0.71 kN: 13 nails on the two faces, 7 a face; one web alone gave 4
    const p = project.garage(); Object.assign(p.building.roof, { structure: 'site_truss', pitch: 14, covering: 'sheet_metal' }); p.site.snowLoad = 5.5; delete p.site.municipality;
    delete p.site.windSpeed;
    const m = model(p), G = m.layout.trusses?.[0]?.gussets ?? [];
    // the two nodes of the bottom chord: two webs and the chord running through, its nails on both sides of the node
    const nodes = G.slice(-2).map((x) => x.nails.map((y) => y.n));
    if (nodes.length !== 2 || nodes.some((n) => !(Math.min(...n.slice(2)) >= 7))) fail(`nails a face at the nodes of the bottom chord: ${JSON.stringify(nodes)}, by hand 7 in the chord`);
  }],
  ['truss orders: every load and the bearing', (fail) => {
    for (const t of ['referenceHouse', 'hipHouse', 'lHouse', 'lGableHouse', 'monoHouse', 'leanTo', 'storeyAndHalfAttic']) {
      const p = project[t](); p.building.roof.solar = { side: 'best' };
      const all = model(p).info.filter((i) => /^Truss order/.test(i.label)).map((i) => i.value).join(' ');
      for (const [what, re] of [['sk', /sk 2 kN/], ['s', /s = 1\.60/], ['roof', /roof 0\.\d\d kN/], ['solar panels', /solar panels 0\.15/], ['ceiling', /ceiling 0\.5/], ['wind', /wind speed \d+ m\/s, terrain category/], ['safety class', /safety class 2/], ['bearing', /\d+ mm wide/], ['spacing', /c\/c \d+/]]) if (!re.test(all)) fail(`${t}: the order leaves out: ${what}`);
    }
  }],
  ['the spacing of the trusses by their reaction', (fail) => {
    // the extension of 4.2 m, sk 3.5, the existing building 3 m higher: s 7.40; 4 trusses over 3.2 m, 1.05 m each:
    // 0.91 (1.2 · 1.23 + 1.5 · 7.40) · 2.5 · 1.052 = 30.1 kN on 45 × (195 + 30), 23.4 kN: 129 %
    const p = project.extension(); p.site.snowLoad = 3.5; p.building.roof.existingAbove = 3000;
    const m = model(p), r = row(m, /^Truss on the top plate, wall east/), N = uls(0.65 / Math.cos((27 * Math.PI) / 180) + 0.5, 7.4) * 2.5 * 1.052;
    if (!near(N / chord(195), 1.29, 0.02)) fail(`by hand ${N / chord(195)}`);
    // (c/c 600 on the plate of 145 mm of the crossed double wall)
    if (trusses(m) < 6 || !m.messages.some((x) => x.code === 'roof.trussSpacing')) fail(`${trusses(m)} trusses: not closer under the drifted snow`);
    if (!near(r?.utilisation ?? 0, N / 2 / chord(145), 0.03)) fail(`c/c 600 the plate at ${r?.utilisation}, by hand ${N / 2 / chord(145)}`);
    // without the drift one c/c 1200 is enough, and the row is there: 23.2 kN on the reference house, 99 %
    const q = model(project.referenceHouse()), a = row(q, /^Truss on the top plate, wall south/);
    if (trusses(q) !== 11 || !near(a?.utilisation ?? 0, (uls(0.65 / Math.cos((27 * Math.PI) / 180) + 0.5, 1.6) * 5.5 * 1.196) / chord(195), 0.02)) fail(`reference house: ${trusses(q)} trusses, the plate at ${a?.utilisation}`);
  }],
  ['counter battens c/c 600 between trusses c/c 1200, one size of tile batten', (fail) => {
    const m = model(project.referenceHouse());
    if (!m.steps.some((s) => /counter battens c\/c 600: over each truss and one between every two/.test(s.text ?? s))) fail('the building step does not say where the counter battens lie');
    if (/\//.test(cat.materials.materials.tile_batten_38.name)) fail('the tile batten has two sizes');
  }],
];
