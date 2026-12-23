// The plans of the installations of a storey: sewage with tap water, ventilation with the cooker hood, and heating. From layout.services
// (generate/house/services.js), over the walls and the proposed furnishing.
import { esc, template } from './svgkit.js';
import { line, patch, dot, planFrame } from './planframe.js';
import { furnished } from '../core/furnishplan.js';

const C = { sewer: '#7a4a2c', cold: '#2f6fb0', hot: '#c0392b', supply: '#2b78ad', exhaust: '#c97a18', grey: '#8c6d46', cook: '#7d6b8a' };
const box = (/** @type {number[]} */ [a, b, c, d]) => [[a, b], [c, b], [c, d], [a, d]];

/** Walls and furniture of a storey, grey behind the pipes. */
function ground(g, L, k) {
  const out = [`<polygon points="${g.pts(L.outline)}" fill="#fff" stroke="#222" stroke-width="1"/>`];
  for (const r of furnished(L, k).rooms) for (const f of r.pieces) if (f.kind !== 'turn') out.push(`<polygon points="${g.pts(box(f.box))}" fill="#f5f5f3" stroke="#bbb" stroke-width="0.6"/>`);
  for (const id of L.storeys[k].walls) {
    const A = L.wallAxes[id], [p, q] = L.spans[id], at = (u, v) => [0, 1].map((i) => A.o[i] + A.u[i] * u + A.v[i] * v), cuts = [0, ...(L.openings[id] ?? []).filter((o) => !o.gable).sort((a, b) => a.u0 - b.u0).flatMap((o) => [o.u0, o.u1]), L.lengths[id]];
    for (let i = 0; i < cuts.length; i += 2) if (cuts[i + 1] - cuts[i] > 1) out.push(`<polygon points="${g.pts([at(cuts[i], p), at(cuts[i + 1], p), at(cuts[i + 1], q), at(cuts[i], q)])}" fill="#d9d7d1" stroke="#999" stroke-width="0.5"/>`);
  }
  return out;
}
const poly = (g, pts, colour, w, dash = '') => `<polyline points="${g.pts(pts)}" fill="none" stroke="${colour}" stroke-width="${w}" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;

/** Sewage and tap water of a storey. @param {any} model @param {number} k @param {(s: string) => string} [t] */
export function sewagePlan(model, k, t = (x) => x, { s = 0.05 } = {}) {
  const L = model.layout, V = L.services, W = V.sewer, H = V.water, tv = (q, v = {}) => template(t, q, v), taps = (H?.runs ?? []).filter((r) => (r.storey ?? 0) === k), points = V.points.filter((x) => x.storey === k && /^(drain|manifold)/.test(x.id) || x.id === 'stack').map((x) => { const r = (H?.runs ?? []).find((q) => q.tap && Math.hypot(q.at[0] - x.at[0], q.at[1] - x.at[1]) < 2 && (q.storey ?? 0) === k); return { ...x, name: x.name.replace('Drain: ', ''), note: r ? t(r.hot ? 'cold + hot' : 'cold') : '' }; });
  const legend = [
    ...(k ? [[line(C.sewer, 3), t('drain in the floor, along the joists')], [line(C.sewer, 3, '6 3'), t('drain under the joists, in a lowered ceiling')]]
      : [[line(C.sewer, 4), tv('sewage main Ø110 under the floor, fall {f} mm per m', { f: mm(W.fall * 1000) })], [line(C.sewer, 2.2), t('branches, into the main at 45° at most; Ø110 for a WC, Ø75 for a floor drain, Ø50 for the rest')], ['', tv('underside of the main below the finished floor: {a} mm at its start, {b} mm at the facade', { a: mm(-W.zStart), b: mm(-W.zEnd) })]]),
    ...(V.stack ? [[line(C.sewer, 4), t(W.stack?.storeys > 1 ? 'stack Ø110 with its vent through the roof, boxed in and with an access point 400 mm above the floor' : 'vent Ø110 straight up through the roof, boxed in')]] : []),
    [line(C.cold, 1.4), t('cold water, pipe in pipe: each tap its own pipe without joints')], [line(C.hot, 1.4), t('hot water')],
    ...(k ? [] : [[dot(C.cold), tv('manifold with the water meter, in {r}', { r: t(H?.room ?? '') })], [line(C.cold, 2.4, '7 3'), t('water service in a protective pipe, below the frost depth outside')]]),
  ];
  return planFrame({ title: t(k ? 'Water and sewage, upper storey' : 'Water and sewage, ground storey'), cls: 'services-plan', around: [...L.outline, ...(k ? [] : [W.out])], margin: 300, s, legend: [...legend, ...shaftRow(V, k, t)], extra: pointTable(L, t, t('Drains and taps'), points, 'water'),
    foot: t('A proposal from the furnishing of the plan: measure the places from the drawings of the WC, the cabinets and the machines you buy. Read with Säker Vatten 2026:1; an authorised plumber designs, installs and tests the pipes.'),
    draw: (g) => {
      const out = ground(g, L, k);
      for (const r of taps) { const off = (d) => r.pts.map((p) => [p[0] + d, p[1] + d]); out.push(poly(g, off(-25), C.cold, 0.9)); if (r.hot) out.push(poly(g, off(25), C.hot, 0.9)); }
      if (k) for (const r of W.upper) out.push(poly(g, r.pts, C.sewer, r.d > 100 ? 4 : 2.4, r.under ? '6 3' : ''));
      else {
        if (H?.service) out.push(poly(g, H.service, C.cold, 2, '7 3'));
        out.push(poly(g, [W.main[0], W.out], C.sewer, 5));
        for (const b of W.branches) out.push(poly(g, b.pts, C.sewer, b.d > 100 ? 4 : b.d > 60 ? 2.8 : 2));
      }
      out.push(...shafts(g, V, k));
      out.push(...marks(g, points, (id) => (id === 'manifold' ? C.cold : C.sewer)));
      return out;
    } });
}
/** The list of points: number, place from the left and the front corner of the framing. */
function pointTable(L, t, title, list, last) {
  const x0 = Math.min(...L.outline.map((p) => p[0])), y0 = Math.min(...L.outline.map((p) => p[1])), cols = [0, 22, 232, 288, 322, 372], room = (x) => (x.room ? `, ${t(x.room)}` : '');
  return (x, y) => {
    const out = [`<text x="${x}" y="${y}" font-size="11" font-weight="bold">${esc(title)}</text>`, ...['', t('point'), t(last), last === 'output' ? '' : 'Ø', t('from left'), t('from front')].map((h, i) => `<text x="${x + cols[i]}" y="${y + 15}" font-size="9" font-style="italic">${esc(h)}</text>`)];
    list.forEach((p, i) => { const yy = y + 29 + i * 13; [String(i + 1), `${t(p.name)}${room(p)}`.slice(0, 48), p.note ?? '', p.d ?? '', mm(p.at[0] - x0), mm(p.at[1] - y0)].forEach((v, k) => out.push(`<text x="${x + cols[k]}" y="${yy}" font-size="9"${k ? '' : ' font-weight="bold"'}>${esc(v)}</text>`)); });
    return { svg: out.join(''), h: 44 + list.length * 13, w: 420 };
  };
}
const mm = (x) => String(Math.round(x));
/** The shafts of a storey: their outline with the size. */
const shafts = (g, V, k) => V.shafts.filter((x) => x.storey === k).map((x) => `<polygon points="${g.pts(box(x.box))}" fill="#efe9dc" stroke="#333" stroke-width="1"/>`);
const shaftRow = (V, k, t) => { const l = V.shafts.filter((x) => x.storey === k); return l.length ? [[patch('#efe9dc', '#333'), template(t, 'pipe shaft {s} mm outside: studs 45 × 45, mineral wool, plasterboard; hatch at the access point', { s: l.map((x) => `${mm(x.box[2] - x.box[0])} × ${mm(x.box[3] - x.box[1])}`).join(', ') })]] : []; };
/** The numbers of the points in circles; one that has no room beside another moves out, with a line to its place. */
function marks(g, points, colour) {
  const used = [], under = [], over = [], free = (x, y) => used.every(([u, v]) => Math.hypot(u - x, v - y) > 15);
  points.forEach((p, i) => {
    const [x, y] = g.P(p.at); let at = [x, y];
    if (!free(x, y) || p.id === 'unit') out: for (let r = 24; r < 90; r += 12) for (let a = 0; a < 12; a++) { const q = [x + r * Math.cos((a * Math.PI) / 6), y - r * Math.sin((a * Math.PI) / 6)]; if (free(q[0], q[1])) { at = q; break out; } }
    used.push(at); const c = colour(p.id);
    if (at[0] !== x || at[1] !== y) under.push(`<line x1="${x}" y1="${y}" x2="${at[0].toFixed(1)}" y2="${at[1].toFixed(1)}" stroke="#222" stroke-width="0.7"/><circle cx="${x}" cy="${y}" r="1.8" fill="#222"/>`);
    over.push(`<circle cx="${at[0].toFixed(1)}" cy="${at[1].toFixed(1)}" r="7" fill="#fff" stroke="${c}" stroke-width="1.6"/><text x="${at[0].toFixed(1)}" y="${(at[1] + 3).toFixed(1)}" text-anchor="middle" font-size="8.5" font-weight="bold">${i + 1}</text>`);
  });
  return [...under, ...over];
}

/** The ventilation of a storey. @param {any} model @param {number} k @param {(s: string) => string} [t] */
export function airPlan(model, k, t = (x) => x, { s = 0.05 } = {}) {
  const L = model.layout, V = L.services, A = V.air, H = V.cooker, tv = (q, v = {}) => template(t, q, v), nets = A.nets.filter((n) => n.storey === k), above = nets.some((n) => n.above), has = (kind) => nets.some((n) => n.kind === kind), points = V.points.filter((x) => !/^(drain|manifold|stack|radiator|towel|heater|heatmanifold|riser:heating)/.test(x.id) && x.storey === k).map((x) => ({ ...x, note: x.q ? `${Math.round(x.q)} l/s` : '' }));
  const legend = [
    ...(has('supply') ? [[line(C.supply, 3), t('supply air: to the bedrooms and the living room')]] : []), ...(has('exhaust') ? [[line(C.exhaust, 3), t('exhaust air: from the kitchen, the bathrooms and the laundry')]] : []),
    ['', t(above ? 'on the ceiling joists or bottom chords in the cold attic, under and in the loose-fill, insulated; every passage of the vapour barrier with a collar' : 'under the ceiling, in a lowered part or boxed in; through the walls between the studs')],
    ['', t('main duct Ø160, branches Ø125; the numbers are those of the list')],
    ['', t('valves in the ceiling; leave 10–15 mm under the inner doors, so the air can pass')],
    ...(k ? [] : [[patch('#222'), tv(A.ftx ? 'ventilation unit (FTX), in {r}' : A.pump ? 'exhaust air heat pump, in {r}' : 'exhaust fan, in {r}', { r: t(A.unit.room) })], ['', t(A.ftx ? 'connections on the unit: U outdoor air (uteluft), T supply (tilluft), F exhaust (frånluft), A used air (avluft), Ø160 each; condensate to the floor drain; a socket of its own' : 'connections: F exhaust (frånluft), A used air (avluft), Ø160 each; a socket of its own')]]),
    ...(A.hood ? [[line(C.grey, 4), t('used air straight up to the hood on the roof')]] : []), ...(A.intake && !k ? [[line('#3a9383', 4), t('outdoor air from the intake in the wall')]] : []),
    ...(H && H.storey === k ? [[line(C.cook, 4), t(H.out === 'recirculate' ? 'cooker hood with a carbon filter, no duct' : H.out === 'unit' ? 'cooker hood on its own connection K of the unit, Ø125, insulated to EI 15' : 'cooker hood with its own duct Ø160 through the roof, insulated to EI 15')]] : []),
    ['', tv('about {q} l/s for {m} m²', { q: Math.round(A.total), m: Math.round(A.area) })],
  ];
  return planFrame({ title: t(k ? 'Ventilation, upper storey' : 'Ventilation, ground storey'), cls: 'services-plan', around: L.outline, margin: 300, s, legend: [...legend, ...shaftRow(V, k, t)], extra: pointTable(L, t, t('Connection points and valves'), points, 'flow'),
    foot: t('An estimate of the flows and the ways: the ventilation contractor designs and balances the system; an inspection (OVK) comes before use. The duct of the cooker hood is a fire matter: EI 15 all the way out.'),
    draw: (g) => {
      const out = [...ground(g, L, k), ...shafts(g, V, k)], colour = (id) => (/^supply|supply$/.test(id) ? C.supply : /^exhaust|exhaust$/.test(id) ? C.exhaust : id === 'hood' ? C.grey : /cooker/.test(id) ? C.cook : id === 'unit' ? '#222' : '#3a9383');
      for (const n of nets) { const c = C[n.kind]; out.push(poly(g, n.trunk, c, 6), poly(g, n.link, c, 6)); for (const r of n.runs) out.push(poly(g, [...r.pts, r.at], c, 3.6)); }
      if (H && H.storey === k && H.up) out.push(poly(g, [H.at, H.up.at], C.cook, 5));
      if (H?.net && H.storey === k) { out.push(poly(g, H.net.trunk, C.cook, 4), poly(g, H.net.link, C.cook, 4)); for (const r of H.net.runs) out.push(poly(g, [...r.pts, r.at], C.cook, 4)); }
      if (!k) {
        const X = A.unit.connections, [x, y] = g.P(A.unit.at), names = { outdoor: 'U', supply: 'T', exhaust: 'F', used: 'A', cooker: 'K' };
        if (A.intake) out.push(poly(g, [X.outdoor, A.intake.at], '#3a9383', 4));
        if (A.hood) out.push(poly(g, [X.used, A.hood], C.grey, 4));
        for (const id of ['exhaust', 'supply']) { const r = V.points.find((q) => q.id === `riser:${id}`); if (r && X[id]) out.push(poly(g, [X[id], r.at], C[id], 6)); }
        out.push(`<rect x="${x - 15}" y="${y - 15}" width="30" height="30" fill="#fff" stroke="#222" stroke-width="1.6"/>`);
        for (const [id, p] of Object.entries(X)) { const [u, v] = g.P(p); out.push(`<text x="${u}" y="${v + 3}" text-anchor="middle" font-size="8.5" font-weight="bold">${names[id]}</text>`); }
      }
      out.push(...marks(g, points, colour));
      return out;
    } });
}

/** The heating of a storey: heat source, mains, manifolds, radiators and towel radiators. @param {any} model @param {number} k @param {(s: string) => string} [t] */
export function radiatorPlan(model, k, t = (x) => x, { s = 0.05 } = {}) {
  const L = model.layout, V = L.services, H = V.heating, tv = (q, v = {}) => template(t, q, v), of = (l) => (l ?? []).filter((x) => x.storey === k), bodies = [...of(H.radiators), ...of(H.towels)], mains = of(H.mains), pipes = of(H.runs);
  const points = V.points.filter((x) => /^(radiator|towel|heater|heatmanifold)/.test(x.id) && x.storey === k || x.id === 'riser:heating').map((x) => ({ ...x, d: '', note: x.w ? `${Math.round(x.w)} W, ${H.electric && x.id.startsWith('radiator') ? '' : `${x.len} mm`}`.replace(/, $/, '') : '' }));
  const legend = [
    ...(of(H.radiators).length ? [[patch('#f3c9c2', '#c0392b'), t(H.electric ? 'electric radiator, 100 mm above the floor' : 'panel radiator type 22, 500 high, 100 mm above the floor')]] : []),
    ...(of(H.towels).length ? [[patch('#fff', '#c0392b'), t('towel radiator about 500 × 1200, at least 600 mm outside the shower')]] : []),
    ...(pipes.length ? [[line(C.hot, 1.4), t('flow, pipe in pipe 16 mm: every radiator its own two pipes without joints')], [line(C.cold, 1.4), t('return')]] : []),
    ...[...new Set(mains.map((x) => `${x.d}|${x.what}`))].map((x) => [line(C.hot, 4), `${tv('mains Ø{d}, flow and return, insulated', { d: x.split('|')[0] })}: ${t(x.split('|')[1])}`]),
    ...(H.electric ? [] : [['', tv('water {a} / {b} °C', { a: H.supply, b: H.return })]]), ['', tv('heat need of the house about {p} kW at {te} °C outside', { p: (H.power / 1000).toFixed(1), te: H.Te })],
  ];
  return planFrame({ title: t(k ? 'Heating, upper storey' : 'Heating, ground storey'), cls: 'services-plan', around: L.outline, margin: 300, s, legend: [...legend, ...shaftRow(V, k, t)], extra: pointTable(L, t, t('Radiators and connection points'), points, 'output'),
    foot: t('A proposal: the installer designs the pipes, balances the radiators and tests the system under pressure. Put noggins in the walls behind the radiators before the boards go on. The loops of a floor heating have a plan of their own.'),
    draw: (g) => {
      const out = [...ground(g, L, k), ...shafts(g, V, k)], off = (pts, d) => pts.map((p) => [p[0] + d, p[1] + d]);
      for (const x of mains) if (x.pts.length > 1) out.push(poly(g, off(x.pts, -35), C.hot, 2.6), poly(g, off(x.pts, 35), C.cold, 2.6));
      for (const x of pipes) out.push(poly(g, off(x.pts, -20), C.hot, 0.9), poly(g, off(x.pts, 20), C.cold, 0.9));
      for (const x of bodies) { const e = x.water === undefined && H.electric ? 1000 : x.len, at = (u, v) => [0, 1].map((i) => x.at[i] + (x.t[i] * u * e) / 2 + x.n[i] * v * 50); out.push(`<polygon points="${g.pts([at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)])}" fill="${x.id.startsWith('towel') ? '#fff' : '#f3c9c2'}" stroke="#c0392b" stroke-width="1"/>`); }
      out.push(...marks(g, points, () => C.hot));
      return out;
    } });
}
