// Nails and screws in timber (SS-EN 1995-1-1 8.2.2, 8.3.2, 8.7). Design values in kN.

/**
 * One nail or screw in single shear between two timber members (8.6), not pre-drilled. A screw with a head (dh) and a
 * thread also holds the two together: a quarter of its withdrawal, at most its own shear (the rope effect, 8.2.2 (2)).
 * @param {any} S rules.structure @param {{ d: number, fu: number, t1: number, t2: number, serviceClass: number, duration: string, end?: boolean, dh?: number, thread?: number, screw?: boolean }} o
 *   d: the diameter, for a screw 1.1 × its core (8.7.1 (3)) · t1 the member under the head, t2 the depth in the other ·
 *   end: into end grain, one third (8.3.1.2 (4))
 */
export function shearOf(S, o) {
  const m = S.timber.C24, f = 0.082 * m.rho_k * o.d ** -0.3, My = 0.3 * o.fu * o.d ** 2.6, { t1, t2, d } = o, r = t2 / t1;
  const rope = (x) => x + (o.screw && !o.end ? Math.min(x, axial({ d: o.thread, dh: o.dh, pen: t2, screw: true, rho: m.rho_k }) / 4) : 0);
  const Fk = Math.min(
    f * t1 * d, f * t2 * d,
    ...[((f * t1 * d) / 2) * (Math.sqrt(1 + 2 * (1 + r + r * r) + r * r) - (1 + r)),
    ((1.05 * f * t1 * d) / 3) * (Math.sqrt(4 + (12 * My) / (f * d * t1 * t1)) - 1),
    ((1.05 * f * t2 * d) / 3) * (Math.sqrt(4 + (12 * My) / (f * d * t2 * t2)) - 1),
    1.15 * Math.sqrt(2 * My * f * d)].map(rope));
  return (S.timber.kmod[o.serviceClass][o.duration] * Fk) / S.connections.nail_gamma_M / 1000 / (o.end ? 3 : 1);
}

/**
 * One nail or screw pulled out along its axis: the point in the timber or the head through the member under it.
 * @param {any} S rules.structure @param {{ d: number, dh: number, pen: number, screw?: boolean, serviceClass: number, duration: string }} o
 *   dh the head · pen the depth of the point in the receiving member. A plain nail (8.26): fax 20e-6 ρ², less with a
 *   depth under 12 d, nothing under 8 d (8.3.2 (7)); a screw (8.39), (8.40): its thread
 */
export function pullOf(S, { serviceClass, duration, ...o }) {
  return (S.timber.kmod[serviceClass][duration] * axial({ ...o, rho: S.timber.C24.rho_k })) / S.connections.nail_gamma_M / 1000;
}

/** The characteristic force along a nail or screw (N): out at its point, or its head through the member under it. */
function axial({ d, dh, pen, screw = false, rho }) {
  const head = 70e-6 * rho * rho * dh * dh;
  const point = screw ? (pen < 6 * d ? 0 : 0.52 * d ** -0.5 * pen ** -0.1 * rho ** 0.8 * d * pen * Math.min(1, d / 8))
    : pen < 8 * d ? 0 : 20e-6 * rho * rho * d * pen * Math.min(1, pen / (4 * d) - 2);
  return Math.min(point, head);
}
