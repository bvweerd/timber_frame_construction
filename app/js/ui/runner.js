// Runs the pipeline (analysis/run.js) for the page.
// In a module worker, the model coming back as plain data; on the page with ?worker=0 or where there is no module worker. A
// run takes 0.5 to 1.5 s for a house; on the page nothing answers that long. Copying the model back (structured
// clone) costs 0.2 to 0.35 s, half of it in the worker.
import { run } from '../analysis/index.js';

/** So long a worker may take to load (ms): its request can get lost without an error, and then nothing would ever come. */
export const READY_MS = 15000;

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
      if (e.data.ready) { clearTimeout(silent); return; }
      const w = waiting.get(e.data.id); waiting.delete(e.data.id);
      if (!w) return;
      if (e.data.error) w.reject(new Error(e.data.error)); else w.resolve(e.data.res);
    };
    // a worker that cannot load (an old browser, a module that fails): run on the page from now on
    const giveUp = (/** @type {string} */ why) => {
      if (!useWorker) return;
      clearTimeout(silent); console.warn('The pipeline worker failed; running on the page', why);
      useWorker = false; worker.terminate();
      for (const [, w] of waiting) w.reject(null);   // update() runs them again on the page
      waiting.clear();
    };
    const silent = setTimeout(() => giveUp('it did not load in time'), READY_MS);
    worker.onerror = (e) => giveUp(e.message);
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
