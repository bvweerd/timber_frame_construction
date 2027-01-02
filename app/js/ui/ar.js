// The building in augmented reality: on the plot in true size, or as a model on the table. It is what the 3D view shows, with the layers that
// are on there. Laying it down and the panel over the camera are common/ar.js and common/arstage.js, loaded only where a device can do it.
import { LAYER } from '../core/roles.js';
import { finishedAt } from '../core/ground.js';

const FRAME = [LAYER.framing, LAYER.floor, LAYER.existing], SPARE = [LAYER.insulation, LAYER.services, LAYER.sheets];

/** What is laid down: the meshes, the walls to line up by and where the ground is. @param {any} res the last result @param {any[]} items */
export function thingOf(res, items) {
  const L = res.model.layout, [w, d] = [(L.length ?? res.bounds.size[0]) / 2, (L.depth ?? res.bounds.size[1]) / 2], outline = L.outline ?? [[-w, -d], [w, -d], [w, d], [-w, d]];
  const xs = outline.map((/** @type {number[]} */ p) => p[0]), front = Math.min(...outline.map((/** @type {number[]} */ p) => p[1])), T = L.ground;
  // on a slope the ground before the middle of the front lies where one aims, and the lowest ground is where nothing shows any more
  const ground = T ? finishedAt(T, [(Math.min(...xs) + Math.max(...xs)) / 2, front]) : L.groundZ ?? 0;
  return { items, box: res.bounds, outline, ground, low: T ? Math.min(ground, ...outline.map((/** @type {number[]} */ p) => finishedAt(T, p))) : ground, frame: FRAME, spare: SPARE };
}

/** @param {HTMLButtonElement} button @param {{ viewer: any, result: () => any, tell: (text: string) => void }} o */
export async function offerModel(button, { viewer, result, tell }) {
  if (!(/** @type {any} */ (navigator).xr || document.createElement('a').relList?.supports?.('ar'))) return;
  const { offerAr } = await import('./common/arstage.js');
  await offerAr(button, {
    thing: () => { const res = result(); return res?.model.parts.length ? thingOf(res, viewer.shown()) : null; }, tell,
    exporter: async () => (await import('three/addons/exporters/USDZExporter.js')).USDZExporter, icon: 'icons/192.png', name: 'building',
  });
}
