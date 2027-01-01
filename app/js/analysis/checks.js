// Checks of the generated model. They never change the model; they return messages with a code.
// Ported (in part) from Buildplans analyse/controle.js (docs/provenance.md):
//   1. timber parts do not interpenetrate (> 1 mm)
//   2. every screw starts in timber, its tip ends in a second part and at least 6 d of it is in there; a bolt passes through timber
//   3. every timber part is fixed (a screw or bolt has its head or tip in it)
//   4. every part can be bought: section in the catalogue and not longer than the longest stock length
//   5. every part and shape has a role (core/roles.js)
import { add, mul, inside, partBounds, penetration, cellKey } from '../core/geometry.js';
import { minTip } from '../core/catalog.js';
import { isRole, ROLE } from '../core/roles.js';

/** Grid index over parts for fast point queries. @param {any[]} parts @param {number} cell */
function index(parts, cell = 300) {
  const cells = new Map();
  parts.forEach((d, i) => {
    const bb = partBounds(d), lo = bb.map(([a]) => Math.floor((a - 5) / cell)), hi = bb.map(([, c]) => Math.floor((c + 5) / cell));
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
      const k = cellKey(x, y, z), l = cells.get(k); if (l) l.push(i); else cells.set(k, [i]);
    }
  });
  const near = (p) => (cells.get(cellKey(Math.floor(p[0] / cell), Math.floor(p[1] / cell), Math.floor(p[2] / cell))) ?? []).map((i) => parts[i]);
  return {
    near,
    /** all parts containing p @param {number[]} p @param {number} tol */
    at: (p, tol) => near(p).filter((d) => inside(d, p, tol)),
    /** pairs of parts whose bounds overlap */
    pairs() {
      const seen = new Set(), out = [];
      for (const l of cells.values()) for (let a = 0; a < l.length; a++) for (let b = a + 1; b < l.length; b++) {
        const k = l[a] < l[b] ? `${l[a]}|${l[b]}` : `${l[b]}|${l[a]}`;
        if (!seen.has(k)) { seen.add(k); out.push([parts[l[a]], parts[l[b]]]); }
      }
      return out;
    },
  };
}

/** @param {import('../core/builder.js').Builder} b @returns {{ type: string, text: string, code: string }[]} */
export function check(b) {
  const out = [], msg = (type, text, code) => { if (!out.some((m) => m.text === text)) out.push({ type, text, code }); };
  const idx = index(b.parts);
  // 1. interpenetration
  const clashes = [], stairs = [], ofStairs = (d) => /^Stair /.test(d.name);
  for (const [p, q] of idx.pairs()) { const d = penetration(p, q); if (d > 1) (ofStairs(p) !== ofStairs(q) ? stairs : clashes).push({ d, text: `${p.name} / ${q.name} (${Math.round(d)} mm)` }); }
  if (clashes.length && !b.roofless) msg('error', `Check: ${clashes.length} pair(s) of parts overlap: ${[...new Set(clashes.map((x) => x.text))].slice(0, 3).join(', ')}${clashes.length > 3 ? ' …' : ''}.`, 'check.overlap');
  if (stairs.length) { const x = stairs.reduce((a, y) => (y.d > a.d ? y : a)); msg('error', `Check: the stairs stand in the timber of the house: ${stairs.length} pair(s) of parts overlap, at most ${x.text}. Move the stairs opening by at least that much away from the wall, or change the landing or the turn.`, 'check.stairs'); }
  // 2 + 3. fixings in timber; parts fixed
  // (the chords of a bought truss are timber too: a header or a blocking is screwed to them)
  const truss = index(b.shapes.filter((d) => d.role === ROLE.trussBottomChord || d.role === ROLE.trussTopChord || d.role === ROLE.hipJack));
  const fixed = new Set(), shallow = [], badStart = [], badTip = [];
  for (const f of b.fixings) {
    const headP = add(f.pos, mul(f.dir, 1)), head = idx.at(headP, 0.6)[0] ?? truss.at(headP, 0.6)[0];
    const tipP = add(f.pos, mul(f.dir, (f.kind === 'bolt' ? f.grip : f.L) - 2));
    const tip = [...idx.at(tipP, 0.6), ...truss.at(tipP, 0.6)].find((d) => d !== head);
    for (const d of [head, tip]) if (d) { fixed.add(d); if (d.of) fixed.add(d.of); }
    // a bolt holds what it goes through as well (a post between two knee braces)
    if (f.kind === 'bolt') for (const d of idx.at(add(f.pos, mul(f.dir, f.grip / 2)), 0.6)) fixed.add(d);
    // how far it goes in the second part: back from the tip, through one timber or more, to the first
    if (head && tip && f.kind === 'screw' && !f.existing) {
      const q = add(f.pos, mul(f.dir, 1)), first = new Set([head, ...idx.at(q, 0.3), ...truss.at(q, 0.3)]);
      let n = 0;
      for (let k = f.L - 1; k > 0 && n < minTip(f.d); k--) { const p = add(f.pos, mul(f.dir, k)), on = [...idx.at(p, 0.3), ...truss.at(p, 0.3)]; if (on.some((d) => !first.has(d) && d.of !== head && d !== head.of)) n++; else if (on.length) break; }
      if (n < minTip(f.d)) shallow.push({ n, label: f.label });
    }
    if (!head) badStart.push(f.label);
    else if (!tip && f.kind === 'screw' && !f.existing) badTip.push(f.label);
  }
  const ex = (l) => [...new Set(l)].slice(0, 3).join(', ');
  // (a short piece between two others, with a screw of both right through it, is held)
  const through = (d) => b.fixings.some((f) => f.kind === 'screw' && f.L > 60 && Math.hypot(...f.pos.map((x, i) => x - d.mid[i])) < f.L + 50 && Array.from({ length: Math.floor(f.L / 5) }, (_, k) => idx.at(add(f.pos, mul(f.dir, 5 * k + 2)), 0.3).includes(d)).filter(Boolean).length >= 6);
  const loose = b.parts.filter((d) => !d.of && !fixed.has(d) && !through(d));
  // a refused roof is not there: the plates, joists and studs it would hold are loose because of that error, not of one of their own
  if (b.roofless) { if (clashes.length + badStart.length + badTip.length + loose.length + shallow.length) msg('info', 'The roof is not built (see the error about it), so the fixings between the walls, the floor and the roof are not checked yet.', 'check.roofless'); badStart.length = badTip.length = loose.length = shallow.length = 0; }
  if (badStart.length) msg('error', `Check: ${badStart.length} fixing(s) do not start in timber: ${ex(badStart)}.`, 'check.fixingStart');
  if (badTip.length) msg('error', `Check: ${badTip.length} screw(s) do not reach a second part: ${ex(badTip)}.`, 'check.fixingTip');
  if (shallow.length) { const x = shallow.reduce((a, y) => (y.n < a.n ? y : a)); msg('error', `Check: ${shallow.length} screw(s) go less than 6 times their diameter into the second part, at least ${x.n} mm: ${ex(shallow.map((y) => y.label))}.`, 'check.fixingDepth'); }
  if (loose.length) msg('error', `Check: ${loose.length} part(s) are not fixed to anything: ${ex(loose.map((d) => d.name))}.`, 'check.fixed');
  // 4. catalogue
  for (const d of b.parts) if (!b.cat.findSection(d.section, [d.group])) msg('error', `Check: ${d.name} ${d.section} is not in the catalogue.`, 'check.catalogue');
  // 5. every part and shape has a role from core/roles.js (outputs and tools select by role, not by name)
  const noRole = [...b.parts, ...b.shapes].filter((d) => !isRole(d.role));
  if (noRole.length) msg('error', `Check: ${noRole.length} part(s) without a known role: ${ex(noRole.map((d) => `${d.name} (${d.role})`))}.`, 'check.role');
  return out;
}
