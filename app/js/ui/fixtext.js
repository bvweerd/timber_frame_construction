// What a fix does, in words (analysis/fixes.js gives an id and its values).
import { t } from './i18n.js';

const ROOFS = () => ({ trusses: t('trusses (takstolar)'), ridge_beam: t('rafters on a ridge beam (limträ)'), rafter_tie: t('rafter pairs with the floor or ceiling as tie (sparrtak)'), attic_truss: t('attic trusses with a room (vindsstolar)'), site_truss: t('site-built trusses, plywood gussets (egenbyggda)') });

/** @param {{ id: string, vars: Record<string, any> }} f */
export function fixText(f) {
  const v = f.vars, value = typeof v.value === 'string' ? t(v.value.replace(/_/g, ' ')) : v.value;
  switch (f.id) {
    case 'osb': return t('OSB on the studs of the exterior walls');
    case 'osbInner': return t('OSB on one side of the interior walls {walls}', v);
    case 'osbWalls': return t('OSB on the studs of the walls {walls}', v);
    case 'wall': return t('wall {wall} as: {value}', { wall: v.wall, value });
    case 'exterior': return t('exterior walls as: {value}', { value });
    case 'covering': return t('roof covering: {value}', { value });
    case 'pitch': return t('roof pitch {value}°', { value });
    case 'overhang': return t('roof overhang {value} mm', { value });
    case 'structure': return t('roof structure: {value}', { value: ROOFS()[v.value] });
    case 'purlins': return v.mono ? (v.value === 1 ? t('one purlin (ås) under the mono-pitch roof') : t('{n} purlins (åsar) under the mono-pitch roof', { n: v.value })) : v.value === 1 ? t('one purlin (ås) per roof side') : t('two purlins (åsar) per roof side');
    case 'beam': return t('a beam (limträ) on posts under the joists, {mm} mm from the outer wall', v);
    case 'beams': return t('two beams (limträ) on posts under the joists, {mm} mm from the outer wall', v);
    case 'collar': return t('collar ties (hanbjälkar) on the rafters');
    case 'seatDepth': return t('the depth of the rafter notch by calculation');
    case 'seat': return t('rafters on a bevelled seat block, no notch');
    case 'ridge': return t('ridge in the other direction');
    case 'support': return t('trusses that span from eaves to eaves');
    case 'heel': return t('trusses without a raised heel');
    case 'foot': return t('automatic height of the rafter foot');
    case 'fill': return t('{value} mm loose-fill on the ceiling', { value });
    case 'ceiling': return t('ceiling under the collars at {value} mm', { value });
    case 'loft': return t('no storage loft');
    case 'gutters': return t('automatic size of the gutters');
    case 'ladder': return t('a roof ladder (takstege)');
    case 'eps': return t('{value} mm EPS under the slab', { value });
    case 'slab': return t('a slab on the ground instead of a crawl space');
    case 'heating': return t('heating: {value}', { value });
    case 'ventilation': return t('ventilation: {value}', { value });
    case 'climate': return t('snow and wind of {name}: {sk} kN/m² and {vb} m/s', v);
    case 'stairs': return t('a stairs opening over {room}', v);
    case 'pin': return t('remove the framing edit in wall {wall}', v);
    case 'move': return t('move {opening} {mm} mm along the wall', v);
    case 'width': return t('{opening} {value} mm wide', v);
    case 'height': return v.value ? t('{opening} {value} mm high', v) : t('automatic height of {opening}', v);
    case 'sill': return v.value ? t('sill of {opening} at {value} mm', v) : t('automatic sill of {opening}', v);
    case 'header': return t('automatic header over {opening}', v);
    default: return f.id;
  }
}
