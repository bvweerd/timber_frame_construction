// The build-up details: the layers of walls, floors and roof with their thicknesses, as SVG strings with data-s (px per mm).
import { storeyCeiling } from '../generate/house/floorceiling.js';
import { resolveLayers } from '../core/buildups.js';
import { esc } from './svgkit.js';

const LAYER_FILL = { cladding: '#c8b48c', cavity: '#ffffff', sheet: '#e9e4da', frame: '#f3d36b', membrane: '#3a6fb0', insulation: '#f3d36b', concrete: '#c9c9c9', eps: '#eef3fa', stone: '#d8d0c4', loose: '#f3d36b' };

/** Name of a build-up layer as a builder says it. */
function layerName(l) {
  if (l.kind === 'cladding') return `cladding ${l.board.replace('x', ' × ')}`;
  if (l.kind === 'cavity') return `battens ${l.battens.replace('x', ' × ')}${l.ventilated ? ', ventilated cavity' : ''}`;
  if (l.kind === 'frame') return `studs ${l.stud.replace('x', ' × ')} c/c ${l.spacing}${l.insulation ? ` + ${l.insulation.replace(/_/g, ' ')}` : ''} (${l.role})`;
  if (l.wind) return 'wind barrier foil, vapour open (vindduk)';
  if (l.kind === 'membrane') return `${l.material.replace(/_/g, ' ')} (ångspärr)`;
  return `${(l.material ?? l.kind).replace(/_/g, ' ')}`;
}

/**
 * Layers of the ceiling and the floor to the ground (a slab, or a timber floor over a crawl space), as lists
 * [{ name, t, fill }] from the rules. @param {any} rules @param {any} [foundation] layout.slab of the model
 */
export function horizontalBuildUps(rules, foundation, frame = undefined) {
  const C = rules.framing.house_roof.ceiling, S = rules.framing.house.slab, site = frame?.find((f) => f.site);
  const ch = site?.chord ?? frame?.find((f) => f.bottom)?.bottom ?? rules.framing.house_roof.truss.bottom_chord, sp = site?.spacing ?? frame?.find((f) => f.kind === 'trusses')?.spacing ?? rules.framing.roof.truss_spacing_mm;
  return {
    ceiling: [
      { name: `loose-fill mineral wool (${site ? 'site-built trusses' : 'trusses'} ${ch.replace('x', ' × ')} c/c ${sp})`, t: C.insulation_mm, fill: LAYER_FILL.loose },
      { name: 'vapour barrier PE (ångspärr)', t: 0.2, fill: LAYER_FILL.membrane },
      { name: `ceiling battens ${C.batten.replace('x', ' × ')} c/c ${C.batten_spacing_mm} (glespanel)`, t: Number(C.batten.split('x')[0]), fill: LAYER_FILL.cavity },
      { name: 'plasterboard', t: 13, fill: LAYER_FILL.sheet },
    ],
    slab: foundation?.kind === 'crawl' ? crawlFloor(rules.framing.house.crawl, foundation, foundation.grooved) : [
      { name: 'floor finish (by the owner)', t: 15, fill: '#ffffff' },
      { name: 'concrete, reinforced', t: S.concrete_mm, fill: LAYER_FILL.concrete },
      { name: 'EPS S100', t: S.eps_mm, fill: LAYER_FILL.eps },
      { name: 'radon and moisture membrane, laps taped', t: 0.2, fill: LAYER_FILL.membrane },
      { name: 'crushed stone (makadam), compacted', t: foundation?.ground?.stone ?? rules.framing.house.groundwork.stone_mm, fill: LAYER_FILL.stone },
    ],
  };
}

/** The floor between the storeys, top down: { z, depth, board, spacing } of the layout. */
export function intermediateFloor(rules, fl, project) {
  const C = rules.framing.house.storey, K = storeyCeiling(rules, project);
  return [
    { name: 'floor finish (by the owner)', t: 15, fill: '#ffffff' },
    { name: 'floor chipboard, glued and screwed', t: fl.board ?? C.floor_board, fill: LAYER_FILL.sheet },
    { name: `joists 45 × ${fl.depth} c/c ${fl.spacing}, the air between them`, t: fl.depth - C.sound_insulation_mm, fill: LAYER_FILL.cavity },
    { name: "mineral wool between the joists (sound)", t: C.sound_insulation_mm, fill: LAYER_FILL.insulation },
    K.channel
      ? { name: `resilient channels ${K.depth} mm c/c ${K.batten_spacing_mm} (akustikprofil), screwed to every joist`, t: K.depth, fill: LAYER_FILL.cavity }
      : { name: `ceiling battens ${K.batten.replace('x', ' × ')} c/c ${K.batten_spacing_mm} (glespanel)`, t: K.depth, fill: LAYER_FILL.cavity },
    ...(K.boards > 1 ? [{ name: 'plasterboard, screwed to the channels only, the joints staggered', t: 13, fill: LAYER_FILL.sheet }] : []),
    { name: 'plasterboard', t: 13, fill: LAYER_FILL.sheet },
  ];
}

/** Floor over a crawl space, top down to the ground. */
function crawlFloor(C, f, heated) {
  const clear = C.floor_above_ground_mm - C.floor_board - f.joistDepth - C.wind_barrier - C.ground_eps_mm;
  return [
    { name: 'floor finish (by the owner)', t: 15, fill: '#ffffff' },
    { name: heated ? 'grooved floor chipboard with heating pipes and aluminium plates' : 'floor chipboard, glued and screwed', t: C.floor_board, fill: LAYER_FILL.sheet },
    { name: `joists 45 × ${f.joistDepth} c/c ${C.joist_spacing_mm} + mineral wool`, t: f.joistDepth, fill: LAYER_FILL.insulation },
    { name: 'wind barrier board (asfaboard)', t: C.wind_barrier, fill: '#8a7356' },
    ...(f.basement ? [] : [
    { name: 'ventilated crawl space', t: Math.round(clear), fill: LAYER_FILL.cavity },
    { name: 'EPS on a moisture barrier, on the ground', t: C.ground_eps_mm, fill: LAYER_FILL.eps }]),
  ];
}

/**
 * A build-up detail: the layers drawn to scale with their thickness and name. Walls are drawn as a horizontal section
 * (outside left), ceilings and floors as a vertical one (top first). @param {string} title
 * @param {{ name: string, t: number, fill: string }[] | any} layers a list, or a build-up from rules/buildups.yaml
 * @param {{ s?: number, vertical?: boolean, t?: (s: string) => string }} [o]
 */
export function buildUpDrawing(title, layers, { vertical = false, t = (x) => x } = {}) {
  // 1 px = 0.2 mm on paper at the intended scale (walls 1:5, ceilings and floors 1:10): 11 px text is 2.2 mm high
  const s = vertical ? 0.5 : 1;
  const list = Array.isArray(layers) ? layers : resolveLayers(layers).map((l) => ({ name: layerName(l), t: l.t, fill: LAYER_FILL[l.kind] ?? '#eee' }));
  const T = list.reduce((a, l) => a + Math.max(l.t, 0), 0), lineH = 16, pad = 20;
  const label = (l) => `${l.t < 1 ? l.t : Math.round(l.t)} ${t(l.name)}`;
  const textW = Math.max(...list.map((l) => label(l).length)) * 6.2;
  const out = [];
  if (!vertical) {
    const band = 160, strip = T * s, xt = pad + strip + 14;
    const W = xt + textW + pad, H = 46 + band + list.length * lineH + 20;
    out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${H}" class="buildup" data-s="${s}" font-family="sans-serif" font-size="11">`);
    out.push(`<text x="4" y="16" font-size="13" font-weight="bold">${esc(title)}</text><text x="4" y="32">${esc(t('outside'))} ← → ${esc(t('inside'))} · ${Math.round(T)} mm</text>`);
    let x = pad;
    // leaders: the outermost layer gets the lowest row, so no leader crosses another
    list.forEach((l, i) => {
      const w = Math.max(l.t * s, 1), cx = x + w / 2, ly = 46 + band + 14 + (list.length - 1 - i) * lineH;
      out.push(`<rect x="${x}" y="46" width="${w}" height="${band}" fill="${l.fill}" stroke="#333" stroke-width="0.5"/>`
        + `<polyline points="${cx},${46 + band} ${cx},${ly - 4} ${xt - 4},${ly - 4}" fill="none" stroke="#777" stroke-width="0.5"/><text x="${xt}" y="${ly}">${esc(label(l))}</text>`);
      x += w;
    });
    out.push('</svg>');
    return out.join('');
  }
  const W = pad + 160 + 14 + textW + pad, H = Math.max(T * s, list.length * lineH) + 2 * pad + 40;
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" class="buildup" data-s="${s}" font-family="sans-serif" font-size="11">`);
  out.push(`<text x="4" y="16" font-size="13" font-weight="bold">${esc(title)}</text>`);
  let y = 36, last = 0;
  for (const l of list) {
    const h = Math.max(l.t * s, 1), ly = Math.max(last + lineH, y + h / 2 + 4);
    last = ly;
    out.push(`<rect x="${pad}" y="${y}" width="160" height="${h}" fill="${l.fill}" stroke="#333" stroke-width="0.5"/><polyline points="${pad + 160},${y + h / 2} ${pad + 168},${ly - 4} ${pad + 172},${ly - 4}" fill="none" stroke="#777" stroke-width="0.5"/><text x="${pad + 174}" y="${ly}">${esc(label(l))}</text>`);
    y += h;
  }
  out.push('</svg>');
  return out.join('');
}
