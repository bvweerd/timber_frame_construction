// Runs a project on the side for a few numbers (analysis/brief.js): the search for a fix and the comparison of variants.
// In module workers of its own, made when they are asked something, so the page stays free: `at` of them at a time; on the page, one
// run per turn, when there is no worker.
import { run } from '../analysis/index.js';
import { brief } from '../analysis/brief.js';
import { READY_MS } from './runner.js';

export class Trial {
  /** @param {{ timber: any, fasteners: any, materials: any, rules: any, cat: any }} data */
  constructor(data) {
    this.data = data; this.seq = 0; /** @type {{ w: Worker, busy: number }[]} */ this.pool = [];
    // how many runs at the same time: by the cores and the memory of the device (GB, where the browser says it), for each worker has the whole app
    const nav = /** @type {any} */ (globalThis.navigator ?? {});
    this.at = Math.max(1, Math.min(3, Math.floor((nav.hardwareConcurrency ?? 2) / 4), Math.floor((nav.deviceMemory ?? 4) / 2)));
    this.failed = typeof Worker === 'undefined';
    /** @type {Map<number, { project: any, resolve: (r: any) => void, reject: (e: any) => void }>} */ this.waiting = new Map();
    /** @type {Map<string, Promise<any>>} */ this.known = new Map();
  }

  /** What a search may ask at the same time. */
  get runs() { return this.failed ? 1 : this.at; }

  /** The brief of a project; the same project is run once. @param {any} project @returns {Promise<any>} */
  brief(project) {
    const key = JSON.stringify(project), had = this.known.get(key);
    if (had) return had;
    const p = this.ask(project);
    if (this.known.size > 300) this.known.clear();
    this.known.set(key, p);
    return p;
  }

  ask(project) {
    if (!this.failed && this.pool.length < this.at && this.pool.every((x) => x.busy)) this.start();
    if (this.failed) return this.here(project);
    const id = ++this.seq;
    const on = this.pool.reduce((a, x) => (x.busy < a.busy ? x : a)); on.busy++;
    return new Promise((resolve, reject) => { this.waiting.set(id, { project, resolve, reject }); on.w.postMessage({ id, project, brief: true }); });
  }

  start() {
    try {
      const { timber, fasteners, materials, rules } = this.data, w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }), me = { w, busy: 0 };
      w.postMessage({ init: { timber, fasteners, materials, rules } });
      w.onmessage = (e) => { if (e.data.ready) { clearTimeout(silent); return; } const x = this.waiting.get(e.data.id); this.waiting.delete(e.data.id); me.busy--; if (e.data.error) x?.reject(new Error(e.data.error)); else x?.resolve(e.data.res); };
      const giveUp = () => {                    // a browser without module workers, or one that never loads: the page takes over what was asked
        clearTimeout(silent); if (this.failed) return;
        this.failed = true; for (const x of this.pool) x.w.terminate(); this.pool = [];
        const left = [...this.waiting.values()]; this.waiting.clear();
        for (const x of left) this.here(x.project).then(x.resolve, x.reject);
      };
      const silent = setTimeout(giveUp, READY_MS); w.onerror = giveUp;
      this.pool.push(me);
    } catch { this.failed = true; }
  }

  here(project) { return new Promise((resolve, reject) => { setTimeout(() => { try { resolve(brief(run(project, this.data.cat, this.data.rules))); } catch (e) { reject(e); } }, 0); }); }
}
