// The pressure at the taps (SS-EN 806-3, the pipes in the house; Svenskt Vatten P83 for the pressure in the street):
// from the pressure at the connection, less the loss in the service pipe at the flow of the two largest taps open at
// once, less the loss in the pipe from the manifold to each tap at its own flow and the height it climbs. Friction by
// Darcy–Weisbach with Blasius (smooth plastic pipe); bends, couplings and the manifold as a factor on the length. The
// service pipe is 32 mm, 40 mm where 32 mm would leave a tap short and 40 mm does not.

/** The friction loss (kPa) of a flow q (l/s) through a pipe of inner diameter d (mm) and length L (mm). */
export function friction(q, d, L, nu = 1.31e-6) {
  if (!(q > 0)) return 0;
  const A = (Math.PI * (d / 1000) ** 2) / 4, v = q / 1000 / A, Re = (v * d) / 1000 / nu, f = Re < 2300 ? 64 / Re : 0.316 / Re ** 0.25;
  return (f * (L / d) * 1000 * v * v) / 2 / 1000;
}

/** The flow of a tap (l/s): the normal flow, more for a rain shower. @param {any} V rules.services.water @param {any} r */
export const flowOf = (V, r) => (r.rain && V.rain_l_s) || (V.flow_l_s[r.tap] ?? 0.2);

/**
 * The pressure at every tap; a warning where a tap gets less than its flow pressure. @param {any} h
 * @param {{ tap: string, length: number, storey: number, large?: boolean }[]} runs @param {number} service length of the service pipe in the plot (mm)
 */
export function tapPressure(h, runs, service) {
  const { b } = h, V = h.rules.services.water, P = V.pressure, taps = runs.filter((r) => r.tap);
  if (!taps.length || !P) return null;
  const well = h.project.building.services?.water === 'well', street = well ? h.rules.services.own.pump_kpa : P.street_kpa;
  const flows = taps.map((r) => flowOf(V, r)).sort((x, y) => y - x), Q = flows[0] + (flows[1] ?? 0);
  // the service pipe: 32 mm, or 40 mm where 32 mm leaves a tap short and 40 mm does not (not from a well: the pump is sized)
  const lossOf = (d) => friction(Q, d, (service + (well ? 0 : P.street_m * 1000)) * P.fittings), L = P.service_large;
  const lowest = (loss) => Math.min(...taps.map((r) => street - loss - (9.81 * ((r.storey ? h.floor.zTop : 0) + V.rise_mm)) / 1000 - friction(flowOf(V, r), (V.pipe_large ?? V.pipe).inner_mm, r.length * P.fittings)));
  const wide = !well && L && lowest(lossOf(P.service_inner_mm)) < P.at_tap_kpa && lowest(lossOf(L.inner_mm)) >= P.at_tap_kpa;
  const lossService = lossOf(wide ? L.inner_mm : P.service_inner_mm);
  if (wide) b.message('info', `Tap water: a ${L.outer_mm} mm service pipe instead of 32 mm – through 32 mm the ${Q.toFixed(2)} l/s of the two largest taps would lose ${Math.round(lossOf(P.service_inner_mm))} kPa and leave a tap under ${P.at_tap_kpa} kPa (SS-EN 806-3). The municipality decides the size of the connection.`, 'services.pipeSize');
  const at = taps.map((r) => {
    const q = flowOf(V, r), z = (r.storey ? h.floor.zTop : 0) + V.rise_mm;
    const head = street - lossService - (9.81 * z) / 1000, p = head - friction(q, V.pipe.inner_mm, r.length * P.fittings);
    // too little through 16 mm: the larger pipe for this tap, if there is one
    if (p >= P.at_tap_kpa || !V.pipe_large) return { r, q, p };
    r.large = true;
    return { r, q, p: head - friction(q, V.pipe_large.inner_mm, r.length * P.fittings), small: p };
  });
  const big = at.filter((x) => x.r.large);
  const low = at.reduce((x, y) => (y.p < x.p ? y : x)), name = (x) => `${x.r.tap === 'sink' ? 'kitchen sink' : x.r.tap}${x.r.storey ? ' upstairs' : ''}`;
  b.infoLine('Tap water pressure', `${street} kPa ${well ? 'at the pump of the well' : 'assumed at the connection'}; ${Math.round(lossService)} kPa lost in the service pipe at ${Q.toFixed(2)} l/s; lowest at the ${name(low)}: ${Math.round(low.p)} kPa at ${low.q} l/s (at least ${P.at_tap_kpa} kPa, SS-EN 806-3)`);
  if (low.p < P.at_tap_kpa) b.message('warning', `Tap water: the ${name(low)} gets about ${Math.round(low.p)} kPa at ${low.q} l/s, less than the ${P.at_tap_kpa} kPa a mixer needs (SS-EN 806-3) – ask the municipality for the pressure at the connection; a larger pipe to that tap or a pressure booster.`, 'services.pressure');
  if (big.length) b.message('info', `Tap water: a ${V.pipe_large.outer_mm} mm pipe from the manifold to ${big.map((x) => `the ${name(x)} (${Math.round(x.p)} kPa; ${V.pipe.outer_mm} mm would leave ${Math.round(x.small)})`).join(', ')} – the flow pressure a mixer needs is ${P.at_tap_kpa} kPa (SS-EN 806-3).`, 'services.pipeSize');
  return { large: big.length, street, service: Math.round(lossService), serviceItem: wide ? L.item : 'water_service_32', flow: Q, lowest: Math.round(low.p), tap: name(low) };
}
