// Wind suction on the outside: the nails and screws of the cladding, its battens, the roof boarding, the counter battens
// and the tile battens, at the corner of a wall and the edge of a roof, where it is strongest (EN 1991-1-4 tables 7.1 and
// 7.4, cpe,1). Boards and tiles let air through and take a part of it (7.2.10); what is behind them takes the whole.
import { claddingKind } from './facade.js';
import { entryOf } from '../fixings.js';
import { pullOf } from '../../structure/screws.js';
import { trussSpacing } from './roofplan.js';
import { result } from './bracing.js';
import { LOWEST_CLASS } from '../../core/catalog.js';
import { refOf } from './plan.js';
import { clsOf } from '../common.js';
import { chordDepth } from './rooflayers.js';

const r2 = (x) => Math.round(x * 100) / 100;

/** Is the covering a closed skin on battens (sheet metal)? Its battens are screwed (generate/fixings.js). */
export const closedCovering = (roof) => roof.covering === 'sheet_metal';

/** @param {any} h ground storey @param {any} R prepared roof */
export function suctionChecks(h, R) {
  const { b, rules, project, loads } = h, S = rules.structure, W = S.wind, M = rules.framing.fixings.materials, gd = S.safety.gamma_d[loads.safetyClass] * S.combination.q;
  const qp = loads.wind.qp, cov = R.cov, support = R.ridgeBeam || R.tie ? Math.max(rules.framing.roof.rafter_spacing_mm, R.atticBay ?? 0) : trussSpacing(rules.framing.roof, project.building.roof);
  const wall = gd * qp * Math.abs(W.cpe_1.wall), roof = gd * qp * Math.abs(h.strips?.[0]?.mono ? W.cpe_1.roof_mono : W.cpe_1.roof), inside = gd * qp * W.cpi.pressure, rows = [];
  const pull = (item, cls, through, thick) => { const f = S.fasteners[item]; return pullOf(S, { ...f, cls, d: f.thread ?? f.d, pen: Math.min(f.L - through, thick ?? 200), serviceClass: 2, duration: W.duration }); };
  // perM2: fasteners per m² of the surface; F: kN/m² on them
  const row = (what, F, perM2, Rd, table) => rows.push({ check: `suction on ${what}`, ref: `EN 1991-1-4 ${table}, EN 1995-1-1 8.3.2`, value: r2(Math.max(0, F)), limit: r2(perM2 * Rd), u: Math.max(0, F) / (perM2 * Rd), unit: 'kN/m²' });
  const ext = h.walls.find((w) => w.exterior), boards = ext?.layers.some((l) => l.material === 'cladding_panel_22x120');
  if (boards) {
    if (claddingKind(project) === 'battens') {
      const pitch = (rules.framing.facade.board_mm + rules.framing.facade.gap_mm) / 1000;
      row('the bottom boards: nails in the nailing battens', wall * W.open_skin, entryOf(M, 'cladding_board_22x120').per, pull('panel_nail', LOWEST_CLASS, 22, 28), '7.1, 7.2.10');
      row('the cover battens: nails between the bottom boards in the nailing battens', wall * W.open_skin * 0.36, entryOf(M, 'cover_batten_22x45').per / pitch, pull('panel_nail_70', LOWEST_CLASS, 44, 28), '7.1, 7.2.10');
    } else row('the cladding boards: nails in the battens', wall * W.open_skin, entryOf(M, 'cladding_panel_22x120').per, pull('panel_nail', LOWEST_CLASS, 22, 28), '7.1, 7.2.10');
    row('the battens of the cladding: nails in the studs', wall * W.open_skin, entryOf(M, 'batten_28x70').per / 0.6, pull('wire_nail_75', b.cat.calcClass(refOf(ext).stud), 28 + 9), '7.1, 7.2.10');
  }
  if (cov?.boarding) {
    // the rafters or trusses under it; the chords of factory trusses by the rules, the truss maker decides
    const under = clsOf(h, ...h.strips.map((s) => chordDepth(R, s)));
    // what hangs on the boarding holds it down: only the covering, 0.9 of it
    const tiles = R.roof.covering === 'concrete_tiles', own = 0.9 * (tiles ? 0.4 : 0.05), e = entryOf(M, 'roof_boarding_23');
    row('the roof boarding (råspont): nails in the rafters or trusses', roof + inside - own, (1e6 * e.per_support) / (e.cover_mm * support), pull('wire_nail_75', under, 23), '7.4, 7.2.10');
    if (cov.counter_batten) {
      // under a closed covering, and where the suction is more than the nails hold: screws
      const F = Math.max(0, roof * (closedCovering(R.roof) ? 1 : W.open_skin) - own), line = Math.max(600, support) / 1000;
      const n = [entryOf(M, 'counter_batten_25').per / line, entryOf(M, 'tile_batten_38').per / (cov.batten_spacing_mm / 1000)];
      const hold = (f) => [pull(f, under, cov.counter_batten + 23), pull(f, LOWEST_CLASS, cov.batten, cov.counter_batten + 23)].map((x, i) => x * n[i]);
      R.battenScrews = closedCovering(R.roof) || hold('wire_nail_75').some((x) => x < F);
      const one = hold(R.battenScrews ? 'batten_screw' : 'wire_nail_75'), two = R.battenScrews && one.some((x) => x < F) ? 2 : 1, [c, t] = one.map((x) => x * two), word = two > 1 ? 'two screws at each crossing' : R.battenScrews ? 'screws' : 'nails';
      if (two > 1) {
        // the edge of the roof, zone F and G: a strip of 1 m along the eaves, the ridge and the verges
        const lim = (k) => { const v = h.outline.map((p) => p[k]); return (Math.max(...v) - Math.min(...v)) / 1000 + (2 * R.roof.overhang) / 1000; }, m = Math.ceil(2 * (lim(0) + lim(1)) * (n[0] + n[1]));
        b.item('batten_screw', m, 'a second screw at each crossing of the battens in the strip of 1 m along the edges of the roof');
        b.message('info', `Roof: the wind suction at the edges (${roof.toFixed(2)} kN/m² design) is more than one screw holds in the battens: two at each crossing in a strip of 1 m along the eaves, the ridge and the verges; ${m} more are on the shopping list.`, 'strength.joint');
      }
      if (R.battenScrews && !closedCovering(R.roof)) b.message('info', `Roof: the wind suction at the edges (${roof.toFixed(2)} kN/m² design) is more than nails hold in the counter battens; screws 5 × 90 in the counter battens and the tile battens are on the shopping list.`, 'strength.suction');
      row(`the counter battens: ${word} through the boarding in the rafters or trusses`, F, 1, c, '7.4, 7.2.10');
      row(`the battens of the covering: ${word} in the counter battens and the boarding`, F, 1, t, '7.4, 7.2.10');
    }
  }
  if (rows.length) result(b, 'joint', 'Wind suction on cladding, battens and roof', `corner of a wall ${wall.toFixed(2)} kN/m², edge of the roof ${roof.toFixed(2)} kN/m² (design)`, rows, 'longer or more nails, or screws, along the edges and corners.', 'strength.suction');
}
