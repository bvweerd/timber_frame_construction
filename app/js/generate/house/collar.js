// A collar tie (*hanbjälke*) on each rafter pair of a roof with the floor as tie (tieroof.js): one board on the side
// of the pair, bolted to each rafter, carrying a flat ceiling. With the collar the pair is no longer three-hinged, so
// it is solved as a plane frame (structure/frame.js): the feet on the joist (the tie, its axial stiffness counted),
// the rafters continuous past the collar, hinged at the ridge (nailing plates), the collar pinned at its bolts. Under
// snow the rafters sag inwards and the collar takes them in compression – the rafter spans from the foot to the
// collar and from the collar to the ridge instead of the whole slope; under snow on one side it ties or props the
// pair. Checks: rafter segments in compression (or tension) and bending with buckling over the segment (6.3.2), shear
// (6.1.7), final deflection of each segment; the collar in compression with buckling in the frame plane (held sideways
// by the ceiling battens) and bending from the ceiling; the bolts in single shear (8.5, 8.6). EN 1991-1-3 5.3.3: full
// snow, and full on one side with half on the other.
import { solveFrame } from '../../structure/frame.js';
import { lineLoad, withWind } from '../../structure/loads.js';
import { splitting } from '../../structure/notch.js';
import { beamColumn, boltRow } from '../../structure/timber.js';
import { percentOf } from '../../core/rounding.js';

/**
 * @param {{ S: any, cat: any, loads: any, D: number, tan: number, ca: number, sp: number, ov: number, zu: number,
 *   rafterDepths: number[], collarDepths: number[], joistDepth: number, boltD: number, bolts: number[], pair?: boolean, qCollar?: any, [k: string]: any }} o
 *   D the span between the feet (mm, along the joist) · zu the underside of the collar above the top of the joists ·
 *   sp the spacing of the pairs · ov the eaves overhang in plan
 * @returns {any} { ok, rafter, collar, H, N, V, Vr } for the first rafter depth (with the first collar that passes)
 */
export function collarFrame(o) {
  // a single collar beside the pair first; where its bolts (or the collar) do not carry it, a pair of collars, one on
  // each face of the rafters, the bolts in double shear (o.pair: allowed)
  const one = collarFrameOf(o, false);
  if (one?.ok || !o.pair) return one;
  const two = collarFrameOf(o, true);
  return two?.ok ? two : one;
}

/** @param {any} o as collarFrame @param {boolean} pair two collars, one on each face of the rafter pair */
function collarFrameOf(o, pair) {
  const { S, cat, loads, D, tan, ca, sp } = o, T = S.timber, cls = (/** @type {number} */ x) => cat.calcClass(`45x${x}`), E = (/** @type {number} */ x) => T[cls(x ?? 0)].E_0_mean, sc = loads.serviceClass, dur = S.snow.duration;
  const kdef = T.kdef[sc], psi2 = loads.snow.psi2;
  const ll = (g, q) => lineLoad(S, { g, q, width: sp, safetyClass: loads.safetyClass });
  const full = ll(loads.gRoof, loads.snow.s), half = ll(loads.gRoof, loads.snow.s / 2), ceil = ll(o.qCollar ?? S.dead_loads.ceiling.collar, 0);   // over a cold attic no ceiling hangs on the collar
  // the cases: N/mm (= kN/m) per horizontal length on the two sides and on the collar, the duration for kmod
  const cases = [
    { name: 'snow', qL: full.uls, qR: full.uls, qc: ceil.uls, dur },
    { name: 'snow on one side', qL: full.uls, qR: half.uls, qc: ceil.uls, dur },
    { name: 'permanent', qL: full.ulsPermanent, qR: full.ulsPermanent, qc: ceil.ulsPermanent, dur: 'permanent' },
  ];
  let best = null;
  for (const d of o.rafterDepths) {
    for (const dc of o.collarDepths) {
      const off = d / 2 / ca, zA = o.zu + dc / 2 - off, xc = zA / tan, r = (D / 2) * tan;
      if (xc < 300 || D / 2 - xc < o.minHalf) continue;
      const run = (qL, qR, qc, foot = 0) => solveFrame({
        nodes: [[0, 0], [xc, zA], [D / 2, r], [D - xc, zA], [D, 0]],
        elements: [
          { i: 0, j: 1, E: E(d), A: 45 * d, I: (45 * d ** 3) / 12, qz: qL },
          { i: 1, j: 2, E: E(d), A: 45 * d, I: (45 * d ** 3) / 12, qz: qL, hingeJ: true },
          { i: 2, j: 3, E: E(d), A: 45 * d, I: (45 * d ** 3) / 12, qz: qR, hingeI: true },
          { i: 3, j: 4, E: E(d), A: 45 * d, I: (45 * d ** 3) / 12, qz: qR },
          { i: 1, j: 3, E: E(dc), A: (pair ? 2 : 1) * 45 * dc, I: ((pair ? 2 : 1) * 45 * dc ** 3) / 12, qz: qc, hingeI: true, hingeJ: true },
          // the joist as tie; on a ridge beam (o.ridge) no tie: the beam carries the ridge, the feet stand on the plates
          { i: 0, j: 4, E: E(o.joistDepth), A: o.ridge ? 1e-6 : 45 * o.joistDepth, I: 1, hingeI: true, hingeJ: true },
        ],
        supports: [{ node: 0, x: true, z: true }, { node: 4, z: true }, ...(o.ridge ? [{ node: 2, z: true }] : [])],
        loads: [{ node: 0, fz: -qL * o.ov * foot }, { node: 4, fz: -qR * o.ov * foot }],
      });
      const rc = [], cc = [];
      let H = 0, Nf = 0, V = 0, Vr = 0, Nc = 0, split = { F: 0, R: 1, u: 0 };
      for (const c of cases) {
        const f = run(c.qL, c.qR, c.qc, 1);
        H = Math.max(H, f.el[5].N / 1000);
        V = Math.max(V, f.R[0][1] / 1000, f.R[1][1] / 1000);
        Nf = Math.max(Nf, -f.el[0].N / 1000, -f.el[3].N / 1000);
        Vr = Math.max(Vr, Math.abs(f.el[1].Fj[1]) / 1000);
        Nc = Math.max(Nc, Math.abs(f.el[4].N) / 1000);
        for (const [k, seg] of [[0, 'foot to collar'], [1, 'collar to ridge'], [2, 'collar to ridge'], [3, 'foot to collar']]) {
          const e = f.el[k], Mmax = Math.max(...Array.from({ length: 21 }, (_, j) => Math.abs(e.M((e.L * j) / 20))));
          const bc = beamColumn(S, { cls: cls(d), b: 45, h: d, L: e.L, N: -e.N / 1000, M: Mmax / 1e6, serviceClass: sc, duration: c.dur });
          rc.push({ check: `rafter ${seg}: ${-e.N >= 0 ? 'compression with buckling' : 'tension'} + bending (${c.name})`, ref: bc.ref, value: bc.u, limit: 1, u: bc.u, unit: '' });
          const Vm = Math.max(Math.abs(e.Vi), Math.abs(e.Vj));
          const m = T[cls(d)], fv = (T.kmod[sc][c.dur] * m.f_v_k) / m.gamma_M, tau = (1.5 * Vm) / (T.k_cr * 45 * d);
          rc.push({ check: `rafter ${seg}: shear (${c.name})`, ref: 'EN 1995-1-1 6.1.7', value: tau, limit: fv, u: tau / fv, unit: 'N/mm²' });
        }
        // the collar pulls or pushes the rafter across its grain at the bolts, which lie in the middle of its depth: the
        // larger shear force beside them
        const Fv = Math.max(Math.abs(f.el[0].Vj), Math.abs(f.el[1].Vi), Math.abs(f.el[2].Vj), Math.abs(f.el[3].Vi)) / 1000, F90 = splitting(S, { b: 45, h: d, he: d / 2, serviceClass: sc, duration: c.dur });
        if (Fv / F90 > split.u) split = { F: Fv, R: F90, u: Fv / F90 };
        const e = f.el[4], Mc = Math.max(...Array.from({ length: 21 }, (_, j) => Math.abs(e.M((e.L * j) / 20))));
        const bc = beamColumn(S, { cls: cls(dc), b: 45, h: dc, L: e.L, N: -e.N / 1000 / (pair ? 2 : 1), M: Mc / 1e6 / (pair ? 2 : 1), serviceClass: sc, duration: c.dur });
        cc.push({ check: `collar${pair ? ' (each of the pair)' : ''}: ${-e.N >= 0 ? 'compression with buckling in the frame plane' : 'tension'} + bending from the ceiling (${c.name})`, ref: bc.ref, value: bc.u, limit: 1, u: bc.u, unit: '' });
      }
      // SLS: the final deflection of each rafter segment and of the collar, w_G (1 + kdef) + w_Q (1 + ψ2 kdef)
      const fG = run(full.G, full.G, ceil.G), fQ = run(full.Q, full.Q, 0);
      const wMax = (f, k) => Math.max(...Array.from({ length: 21 }, (_, j) => Math.abs(f.el[k].w((f.el[k].L * j) / 20))));
      for (const [k, seg, lim] of [[0, 'rafter foot to collar', S.deflection.rafter], [1, 'rafter collar to ridge', S.deflection.rafter], [4, 'collar', S.deflection.joist]]) {
        const w = wMax(fG, k) * (1 + kdef) + wMax(fQ, k) * (1 + psi2 * kdef), lim2 = fG.el[k].L / lim;
        (k === 4 ? cc : rc).push({ check: `${seg}: final deflection`, ref: 'EN 1995-1-1 7.2', value: w, limit: lim2, u: w / lim2, unit: 'mm' });
      }
      // the bolts of the collar to each rafter: the force along the collar, at the pitch to the grain of the rafter
      const pitch = (Math.atan(tan) * 180) / Math.PI;
      // the fewest bolts of the smallest diameter that carry it (M12 first; M16 where o.boltDs offers it)
      let nb = o.bolts[o.bolts.length - 1], row = null, bd = o.boltD;
      search: for (const dd of o.boltDs ?? [o.boltD]) for (const n of o.bolts) {
        row = boltRow(S, { cls1: cls(dc), cls2: cls(d), t1: 45, t2: 45, a1: 0, a2: pitch, d: dd, n, serviceClass: sc, duration: dur, planes: pair ? 2 : 1 });
        nb = n; bd = dd;
        if (Nc <= row.Rd) break search;
      }
      cc.push({ check: `collar: ${nb} bolts M${bd} to each rafter, ${pair ? 'double shear (a collar on each face)' : 'single shear'}`, ref: 'EN 1995-1-1 8.5, 8.6', value: Nc, limit: row.Rd, u: Nc / row.Rd, unit: 'kN' });
      rc.push({ check: 'rafter: splitting at the bolts of the collar', ref: 'EN 1995-1-1 8.1.4', value: split.F, limit: split.R, u: split.u, unit: 'kN' });
      rc.push(...withWind(rc, o.windK ?? 0));
      const top = (cs) => cs.reduce((a, c) => (c.u > a.u ? c : a));
      const R = top(rc), C = top(cc);
      const res = {
        ok: R.u <= 1 && C.u <= 1,
        rafter: { depth: d, cls: cls(d), checks: rc, ok: R.u <= 1, utilisation: R.u, governs: R.check, L: Math.hypot(xc, zA) },
        collar: { depth: dc, cls: cls(dc), checks: cc, ok: C.u <= 1, utilisation: C.u, governs: C.check, L: D - 2 * xc, xc, zA, bolts: nb, boltD: bd, N: Nc, pair },
        H, N: Nf, V, Vr,
      };
      if (!best || (res.ok && !best.ok)) best = res;
      if (res.ok) return res;
      if (R.u > 1) break;   // a deeper collar will not help this rafter
    }
    if (best?.ok) return best;
  }
  return best;
}

/**
 * A collar tie on each rafter pair of a roof on a ridge beam (roof.collar with roof.structure ridge_beam, no purlins): the
 * collar carries the flat ceiling under the ridge and ties the pair under snow on one side and wind; the pair solved as a
 * plane frame on the ridge beam (collarFrame with o.ridge: the feet on the wall plates, the ridge on the beam, no tie). The
 * rafter stays as sized on its own (the collar relieves it); the collar, its bolts and the rafter at the bolts by
 * calculation. The collars stay under the ridge beam. Returns R.collar's form, or null (reported).
 * @param {any} h the roof context @param {any} R @param {any} s strip @param {{ depth: number }} rafter @param {any} ridge the ridge beam line (beam, sup)
 */
export function ridgeCollar(h, R, s, rafter, ridge) {
  const { b, rules, loads } = h, S = rules.structure, HC = R.HR.collar, roof = R.roof;
  if (R.purlins) { b.message('error', 'Collar ties on a ridge-beam roof: not together with purlins – the purlin posts stand where the flat ceiling would be and the purlins already shorten the rafters; choose one of the two.', 'roof.collar'); return null; }
  if (s.mono) return null;
  const D = s.c1 - s.c0, ceil = roof.collarCeiling ?? HC.ceiling_mm, zu = (h.z ?? 0) + ceil + 41 - (h.H + R.lift);
  if (ceil < HC.min_ceiling_mm) b.message('warning', `Collar tie: the ceiling under it at ${ceil} mm is lower than ${HC.min_ceiling_mm} mm, the least the former BBR 3:311 allowed even under a horizontal part of a ceiling.`, 'roof.collar');
  else if (ceil < HC.ceiling_mm) b.message('warning', `Collar tie: the ceiling under it at ${ceil} mm is lower than the room height of ${HC.ceiling_mm} mm in dwellings (practice, former BBR 3:311; BFS 2024:8 5 kap. asks a sufficient height); lower parts are allowed only where nobody needs to stand.`, 'roof.collar');
  const cf = collarFrame({ S, cat: b.cat, loads, windK: R.windK, D, tan: R.tan, ca: R.ca, sp: rules.framing.roof.rafter_spacing_mm, ov: R.ov, zu, ridge: true, rafterDepths: [rafter.depth], collarDepths: roof.collarSection ? [Number(String(roof.collarSection).split('x')[1])] : HC.depths, joistDepth: 0, boltD: HC.bolt_d, bolts: HC.bolts, minHalf: HC.min_length_mm / 2 });
  if (!cf) { b.message('error', `Collar tie: no room for a collar with the ceiling at ${ceil} mm under a ${R.pitch}° roof over ${Math.round(D)} mm on the ridge beam – a lower ceiling, a steeper roof, or no collar.`, 'roof.collar'); return null; }
  // under the ridge beam: the top of the collar below its underside (both above the underside of the rafters at the wall line)
  const bw = ridge?.beam?.width ?? 90, bd = ridge?.beam?.depth ?? 0, under = (D / 2 - bw / 2) * R.tan - bd, top = zu + cf.collar.depth;
  if (top > under) { b.message('error', `Collar tie: with the ceiling at ${ceil} mm the collars (45 × ${cf.collar.depth}) reach ${Math.round(top - under)} mm into the ridge beam ${ridge?.beam?.section ?? ''}; a ceiling at most ${Math.floor((ceil - (top - under)) / 10) * 10} mm, or no collar.`, 'roof.collar'); return null; }
  const all = [...cf.rafter.checks.filter((c) => /collar|splitting/.test(c.check)), ...cf.collar.checks].map((c) => ({ ...c, value: Math.round(c.value * 100) / 100, limit: Math.round(c.limit * 100) / 100 }));
  const worst = all.reduce((a, c) => (c.u > a.u ? c : a)), member = 'Collar tie (hanbjälke)', section = `45 × ${cf.collar.depth} ${cf.collar.cls}, ${Math.round(cf.collar.L)} mm, ${cf.collar.bolts} bolts M${cf.collar.boltD} to each rafter, ceiling at ${ceil} mm, on the rafters of the ridge beam roof; N = ${cf.collar.N.toFixed(1)} kN`;
  b.strength.push({ kind: 'beam', member, section, ok: worst.u <= 1, utilisation: worst.u, governs: worst.check, checks: all });
  if (worst.u <= 1) b.message('info', `${member}: ${section}, utilisation ${percentOf(worst.u)} % (${worst.check}).`, 'strength.roof');
  else b.message('error', `Strength: ${member} – ${section} reaches ${percentOf(worst.u)} % in ${worst.check}; ${roof.collarSection ? `the chosen collar ${roof.collarSection} does not pass` : 'a closer spacing, a deeper rafter – ask the engineer'}.`, 'strength.roof');
  return { ...cf.collar, zu, ceil, cold: false, warm: false, ridge: true };
}
