// Member checks per SS-EN 1995-1-1 for a simply supported beam under a uniform line load: bending, shear, bearing at
// the supports and the final deflection with creep. Units: N, mm (line loads in kN/m = N/mm).

/**
 * @param {any} S rules.structure
 * @param {{ cls: string, b: number, h: number, L: number, uls: number, ulsPermanent: number, G: number, Q: number,
 *   psi2: number, serviceClass: number, duration: string, limit: number, bearing: number, glulam?: boolean,
 *   below?: { b: number, cls: string } }} o
 *   L: span (mm, between the centres of the supports) · uls/G/Q: line loads (kN/m) · limit: L/limit
 *   bearing: contact length at each support (mm); the beam ends flush outside and runs on inside (+30 mm one side)
 *   below: the member under the supports (a bottom plate on the floor, continuous support), checked for bearing too
 *   support: what the beam bears on, for the name of the check (default: the jack studs)
 * @returns {{ ok: boolean, utilisation: number, governs: string, checks: any[] }}
 */
export function beam(S, o) {
  const T = S.timber, m = T[o.cls];
  if (!m) throw new Error(`Timber class ${o.cls} is not in rules/structure.yaml`);
  const kmod = T.kmod[o.serviceClass][o.duration], kmodP = T.kmod[o.serviceClass].permanent, kdef = T.kdef[o.serviceClass];
  const kh = Math.min(m.kh_max, Math.max(1, (m.kh_ref / o.h) ** m.kh_exp));
  const W = (o.b * o.h ** 2) / 6, I = (o.b * o.h ** 3) / 12, A = o.b * o.h;
  const checks = [];
  // ULS: both the combination with snow (kmod of its duration) and the permanent one (kmod permanent)
  for (const [q, k, name] of [[o.uls, kmod, o.duration], [o.ulsPermanent, kmodP, 'permanent']]) {
    const M = (q * o.L ** 2) / 8, V = (q * o.L) / 2;
    const fmd = (k * kh * m.f_m_k) / m.gamma_M, fvd = (k * m.f_v_k) / m.gamma_M, fc90d = (k * m.f_c_90_k) / m.gamma_M;
    const sm = M / W, tau = (1.5 * V) / (T.k_cr * A);
    const kc = T.k_c_90.discrete[o.glulam ? 'glulam' : 'solid'], sc90 = V / (o.b * (o.bearing + T.bearing_extra_mm));
    checks.push(
      { check: `bending (${name})`, ref: 'EN 1995-1-1 6.1.6', value: sm, limit: fmd, u: sm / fmd },
      { check: `shear (${name})`, ref: 'EN 1995-1-1 6.1.7', value: tau, limit: fvd, u: tau / fvd },
      { check: `bearing on ${o.support ?? 'the jack studs'} (${name})`, ref: 'EN 1995-1-1 6.1.5', value: sc90, limit: kc * fc90d, u: sc90 / (kc * fc90d) },
    );
    if (o.below) {
      const mb = T[o.below.cls], fb = (k * mb.f_c_90_k) / mb.gamma_M, kb = T.k_c_90.continuous.solid;
      const sb = V / (o.below.b * (o.bearing + 2 * T.bearing_extra_mm));
      checks.push({ check: `bearing on the bottom plate (${name})`, ref: 'EN 1995-1-1 6.1.5', value: sb, limit: kb * fb, u: sb / (kb * fb) });
    }
  }
  // SLS: final deflection (EN 1995-1-1 2.2.3): w_G (1 + kdef) + w_Q (1 + psi2 · kdef)
  const w = (q) => (5 * q * o.L ** 4) / (384 * m.E_0_mean * I);
  const wFin = w(o.G) * (1 + kdef) + w(o.Q) * (1 + o.psi2 * kdef), wMax = o.L / o.limit;
  checks.push({ check: 'final deflection', ref: 'EN 1995-1-1 7.2', value: wFin, limit: wMax, u: wFin / wMax, unit: 'mm' });
  const top = checks.reduce((a, c) => (c.u > a.u ? c : a));
  return { ok: top.u <= 1, utilisation: top.u, governs: top.check, checks, kmod, kh, kdef };
}
