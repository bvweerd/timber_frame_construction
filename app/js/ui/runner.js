// Runs the pipeline (analysis/run.js) for the page.
// On the page by default; in a module worker with ?worker=1, the model coming back as plain data. The worker keeps the
// page free while the pipeline runs, but copying the model back (structured clone of ~1 700 parts with their faces)
// costs more than it saves (two-storey house: ~290 ms from a change to the painted 3D view against ~240 ms on the
// page), so it is opt-in.
import { run } from '../analysis/index.js';

/** @param {boolean} wanted in a worker @param {{ timber: any, fasteners: any, materials: any, rules: any }} data @param {any} cat the catalogue
 * @returns {(p: any) => Promise<any>} the result of a project; null as the error: the worker failed, ask again */
export function runner(wanted, { timber, fasteners, materials, rules }, cat) {
  const worker = makeWorker();
  function makeWorker() {
    if (!wanted || typeof Worker === 'undefined') return null;
    try {
      const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      w.postMessage({ init: { timber, fasteners, materials, rules } });
      return w;
    } catch (e) { console.warn('No module worker: the pipeline runs on the page', e); return null; }
  }
  /** @type {Map<number, { resolve: (r: any) => void, reject: (e: any) => void }>} */
  const waiting = new Map();
  let useWorker = !!worker;
  if (worker) {
    worker.onmessage = (e) => {
      const w = waiting.get(e.data.id); waiting.delete(e.data.id);
      if (!w) return;
      if (e.data.error) w.reject(new Error(e.data.error)); else w.resolve(e.data.res);
    };
    // a worker that cannot load (an old browser, a module that fails): run on the page from now on
    worker.onerror = (e) => {
      console.warn('The pipeline worker failed; running on the page', e.message);
      useWorker = false; worker.terminate();
      for (const [, w] of waiting) w.reject(null);   // update() runs them again on the page
      waiting.clear();
    };
  }
  let seq = 0;
  /** @returns {Promise<any>} */
  function compute(p) {
    if (!useWorker) { try { return Promise.resolve(run(p, cat, rules)); } catch (e) { return Promise.reject(e); } }
    const id = ++seq;
    return new Promise((resolve, reject) => { waiting.set(id, { resolve: (r) => resolve({ ...r, project: p }), reject }); /** @type {Worker} */ (worker).postMessage({ id, project: p }); });
  }
  return compute;
}
