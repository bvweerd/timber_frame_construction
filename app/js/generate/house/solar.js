// Solar panels on the roof (*solceller*; roof.solar, rules house_roof.solar): the panels that fit on a slope in rows,
// clear of everything that stands on or in it (roof windows, dormers, the chimney, hoods, ladder, walkways), what they
// weigh on the roof and what they give in a year. A proposal: the installer designs the fixing and the electrics.
import { ROLE } from '../../core/roles.js';
import { norm, add, mul } from '../../core/geometry.js';

/** The weight of the panels on the roof, kN/m² of the slope: on every slope, as the user may choose the other one later. @param {any} rules @param {any} roof building.roof */
export const solarLoad = (rules, roof) => (roof.solar ? rules.framing.house_roof.solar.load_kn_m2 : 0);

/** The share of the best yield for a slope that faces `az` degrees from the south at a pitch. @param {any} S rules house_roof.solar @param {number} az @param {number} pitch */
export function yieldShare(S, az, pitch) {
  const c = Math.cos((az * Math.PI) / 180), tilt = 1 - S.tilt_loss_per_deg * Math.max(0, S.best_tilt[0] - pitch, pitch - S.best_tilt[1]);
  // south 1, east and west 1 − ew_loss; to the north it falls on, the more the steeper the roof
  return c >= 0 ? (1 - S.ew_loss * (1 - c)) * (1 - (1 - tilt) * c) : (1 - S.ew_loss) + S.north_loss * c * Math.min(1, pitch / 45);
}

/** What stands on the slope of a run: rectangles [a0, a1, t0, t1] (t in plan up from the eaves). */
function obstacles(b, R, r) {
  const k = Math.hypot(1, r.tan), out = [], skip = new Set([ROLE.roofCovering, ROLE.ridgeCap, ROLE.ridgeBatten, ROLE.hipCap, ROLE.gutter]);
  for (const d of [...b.parts, ...b.shapes]) {
    if (skip.has(d.role)) continue;
    let up = false; const as = [], ts = [];
    for (const p of [...d.bottom, ...d.bottom.map((q) => add(q, mul(d.n, d.t)))]) {
      const [a, c] = R.F.ac(p), t = (r.c - c) * r.sd;
      as.push(a); ts.push(t);
      if ((p[2] - r.z - t * r.tan) / k - r.build > 15) up = true;
    }
    const box = [Math.min(...as), Math.max(...as), Math.min(...ts), Math.max(...ts)];
    if (up && box[1] > r.u && box[0] < r.v && box[3] > 0 && box[2] < r.reach - 1) out.push(box);
  }
  for (const w of (r.hip ? null : R.roofWindowOut) ?? []) {
    const q = w.poly.map(([a, c]) => [a, (r.c - c) * r.sd]), as = q.map((p) => p[0]), ts = q.map((p) => p[1]);
    if (Math.max(...ts) > 0 && Math.min(...ts) < r.reach) out.push([Math.min(...as) - 60, Math.max(...as) + 60, Math.min(...ts) - 60, Math.max(...ts) + 60]);
  }
  return out;
}

/** Whether the corners lie in a face (convex, in plan), at least m from its edges. */
function within(face, pts, m) {
  const turn = Math.sign(face.reduce((s, p, i) => { const q = face[(i + 1) % face.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0));
  return face.every((p, i) => { const q = face[(i + 1) % face.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return l < 1 || pts.every((x) => (turn * ((q[0] - p[0]) * (x[1] - p[1]) - (q[1] - p[1]) * (x[0] - p[0]))) / l >= m - 1); });
}

/** The panels that fit on a run, standing or lying: the layout with the most of them. */
function fit(b, R, r, S) {
  const [lo, hi] = r.whole || r.faces ? [r.u, r.v] : r.clear ?? [r.u, r.v], k = Math.hypot(1, r.tan), m = S.edge_mm, g = S.gap_mm, busy = obstacles(b, R, r), len = r.reach * k;
  let best = [];
  for (const [w, l] of [S.panel_mm, [...S.panel_mm].reverse()]) {
    const rows = Math.floor((len - 2 * m + g) / (l + g)), wide = hi - lo - 2 * m;
    if (rows < 1 || wide < w) continue;
    const slack = len - 2 * m - rows * (l + g) + g;
    for (const down of [slack / 2, 0, slack]) for (let shift = 0; shift < w + g; shift += 100) {
      const put = [];
      for (let i = 0; i < rows; i++) for (let a = lo + m + shift; a + w <= hi - m + 0.5; a += w + g) {
        const t1 = (len - m - down - i * (l + g)) / k, t0 = t1 - l / k, c = S.clear_mm, x = r.whole ? t1 : 0;      // a hipped face narrows as it goes up
        const fits = !r.faces || r.faces.some((q) => within(q, [[a, t0], [a + w, t0], [a + w, t1], [a, t1]].map(([y, t]) => [y, r.c - r.sd * t]), m / k));
        if (fits && a >= lo + x + m && a + w <= hi - x - m && !busy.some((q) => a < q[1] + c && a + w > q[0] - c && t0 < q[3] + c / k && t1 > q[2] - c / k)) put.push({ a, w, t0, t1, row: i });
      }
      if (put.length > best.length) best = put;
    }
  }
  return best;
}

/** @param {any} h the ground storey @param {any} R @param {any} roof the result of buildRoof (eavesRuns) */
export function solarPanels(h, R, roof) {
  const want = h.project.building.roof.solar, S = R.HR.solar, { b } = h;
  if (!want || !S) return;
  const north = h.project.site?.north ?? 0;
  const slopes = roof.eavesRuns.filter((r) => (r.whole || r.faces?.length || (!r.hip && (!r.corner || r.clear))) && r.reach > 0).map((r) => {
    // down the slope is outwards: the angle of that direction from the south
    const { F } = r.hip?.R ?? R, p = F.xy(0, 0), q = F.xy(0, r.sd), az = ((((Math.atan2(q[0] - p[0], q[1] - p[1]) * 180) / Math.PI - north - 180) % 360) + 540) % 360 - 180;
    return { r, az, share: yieldShare(S, az, R.pitch) };
  }).sort((p, q) => q.share - p.share);
  const top = slopes[0]?.share, chosen = want.slopes === 'all' ? slopes : slopes.filter((s) => s.share > top - 0.005);
  // the panels nearest the ridge and the middle first, when the user wants no more than a power
  const limit = want.kw > 0 ? Math.max(1, Math.floor((want.kw * 1000) / S.panel_w + 1e-6)) : Infinity, made = [];
  for (const s of chosen) {
    const mid = (s.r.u + s.r.v) / 2, list = fit(b, s.r.hip?.R ?? R, s.r, S).sort((p, q) => p.row - q.row || Math.abs(p.a + p.w / 2 - mid) - Math.abs(q.a + q.w / 2 - mid));
    for (const x of list) if (made.length < limit) made.push({ ...x, s });
  }
  if (!made.length) { b.message('warning', `Solar panels: no room for a panel of ${S.panel_mm.join(' × ')} mm on the chosen slope, ${S.edge_mm} mm from its edges and clear of what stands on it.`, 'roof.solar'); return; }
  const rects = [];
  for (const x of made) {
    const r = x.s.r, { A, F } = r.hip?.R ?? R, k = Math.hypot(1, r.tan), n = norm(A.d(0, (r.sd * r.tan) / k, 1 / k)), P = (a, t) => add(A.p(a, r.c - r.sd * t, r.z + t * r.tan), mul(n, r.build + S.stand_mm));
    b.shape({ name: 'Solar panel (solcell)', role: ROLE.solarPanel, poly: [P(x.a, x.t0), P(x.a + x.w, x.t0), P(x.a + x.w, x.t1), P(x.a, x.t1)], n, axis: F.along, t: S.thick_mm, colour: '#1c2a3f', layer: 'roof', kg: S.panel_kg });
    rects.push([[x.a, x.t0], [x.a + x.w, x.t0], [x.a + x.w, x.t1], [x.a, x.t1]].map(([a, t]) => F.xy(a, r.c - r.sd * t)));
  }
  const kw = (made.length * S.panel_w) / 1000, year = made.reduce((a, x) => a + (S.panel_w / 1000) * S.yield_kwh_per_kw * x.s.share, 0), round = (v) => Math.round(v / 100) * 100;
  b.item('solar_panel_installed', made.length, `${kw.toFixed(1)} kW on the roof, with the rails, the inverter and the installation`);
  roof.solar = { panels: rects, kw, year, count: made.length };
  b.infoLine('Solar panels', `${made.length} × ${S.panel_w} W = ${kw.toFixed(1)} kW, about ${round(year)} kWh a year`);
  b.message('info', `Solar panels: ${made.length} panels of ${S.panel_w} W, ${kw.toFixed(1)} kW, give about ${round(year)} kWh a year (${S.yield_kwh_per_kw} kWh per kW on the best slope, ${Math.round((100 * year) / kw / S.yield_kwh_per_kw)} % of that here, without shade; Energimyndigheten: 800–1100). Not in the energy number of this house. The roof is calculated with ${S.load_kn_m2} kN/m² for them${R.ridgeBeam || R.tie || R.siteBuilt ? '' : '; give the truss maker that load'}. The installer designs the rails, their fixing against the wind and the electrics; ask the municipality whether a permit is needed (detailed plan, valuable surroundings).`, 'roof.solar');
}
