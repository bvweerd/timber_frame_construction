// The outside of the walls: standing boards on level nailing battens with cover battens, lying boards on upright ones, the foil.
import { cat, rules, project, run } from './shared.mjs';

const build = (set = {}, make = project.referenceHouse) => { const p = make(); Object.assign(p.building, set); return run(p, cat, rules).model; };
const battens = (m) => m.parts.filter((d) => d.role === 'cavityBatten');
const box = (d) => { const V = [...d.bottom, ...d.top]; return [0, 1, 2].map((i) => [Math.min(...V.map((v) => v[i])), Math.max(...V.map((v) => v[i]))]); };
const overlap = (p, q, e = 1) => p.every(([a, b], i) => Math.min(b, q[i][1]) - Math.max(a, q[i][0]) > e);

export const checks = [
  ['standing cladding: level battens, cover battens over the joints, clear of windows and corner boards', (fail) => {
    const F = rules.framing.facade;
    for (const make of [project.referenceHouse, project.twoStorey]) {
      const m = build({}, make), rows = battens(m).map(box), cover = m.shapes.filter((d) => d.role === 'coverBatten').map(box), trim = m.shapes.filter((d) => d.role === 'casing').map(box);
      if (!rows.length || rows.some(([x, y, z]) => z[1] - z[0] > Math.max(x[1] - x[0], y[1] - y[0]))) fail('a nailing batten stands upright behind standing boards');
      if (cover.length < 100) fail(`only ${cover.length} cover battens`);
      if (!trim.length) fail('no casings round the windows');
      for (const c of cover) if (trim.some((x) => overlap(c, x))) { fail(`a cover batten runs over a casing at ${c.map((x) => Math.round(x[0]))}`); break; }
      // up every wall a batten at most c/c 600, the first and last near the ends of the boards
      for (const [id, A] of Object.entries(m.layout.wallAxes)) {
        if (!m.layout.exterior[id]) continue;
        const zs = [...new Set(m.parts.filter((d) => d.role === 'cavityBatten' && d.element?.startsWith(`wall/${id}/`)).map((d) => Math.round((box(d)[2][0] + box(d)[2][1]) / 2)))].sort((a, b) => a - b);
        for (let i = 1; i < zs.length; i++) if (zs[i] - zs[i - 1] > F.nailer_spacing_mm + 1) fail(`wall ${id}: ${zs[i] - zs[i - 1]} mm between two nailing battens`);
        if (!zs.length) fail(`wall ${id}: no nailing battens (${A.o})`);
      }
      const q = m.quantities.get('cladding_board_22x120'), c = m.quantities.get('cover_batten_22x45');
      if (!q || Math.abs(c.amount * 0.125 - q.amount) > 0.1) fail('cover battens do not match the area of the boards');
    }
  }],
  ['lying cladding: upright battens, no cover battens to buy', (fail) => {
    const m = build({ cladding: 'lying' });
    if (battens(m).map(box).some(([x, y, z]) => z[1] - z[0] < 75 && Math.max(x[1] - x[0], y[1] - y[0]) > 75)) fail('a level batten behind lying boards');
    if (m.quantities.get('cover_batten_22x45') || !m.quantities.get('cladding_panel_22x120')) fail('wrong boards on the list');
  }],
  ['nails of the cladding stay out of the wind barrier', (fail) => {
    const S = rules.structure.fasteners;
    if (S.panel_nail.L > 22 + 28 || S.panel_nail_70.L > 44 + 28) fail('a cladding nail goes through the nailing batten');
  }],
  ['the vapour-open foil instead of the board', (fail) => {
    const m = build({ windBarrier: 'foil', sheathing: 'osb' }), no = build({ windBarrier: 'foil', sheathing: 'none' });
    if (m.quantities.get('wind_barrier_gypsum_9') || !(m.quantities.get('wind_barrier_foil')?.amount > 50)) fail('the board is still on the list, or no foil');
    if (m.messages.some((x) => x.code?.startsWith('moisture') && x.type !== 'info')) fail('the foil gives a moisture warning');
    if (!no.messages.some((x) => x.code === 'strength.racking' && x.type === 'error')) fail('a foil without OSB counts as bracing');
  }],
];
