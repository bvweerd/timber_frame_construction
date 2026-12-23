// Runs a project on the side for a few numbers (analysis/brief.js): the search for a fix and the comparison of variants.
// In a module worker of its own, made at the first question, so the page stays free; on the page, one run per turn, when
// there is no worker.
import { run } from '../analysis/index.js';
import { brief } from '../analysis/brief.js';

export class Trial {
  /** @param {{ timber: any, fasteners: any, materials: any, rules: any, cat: any }} data */
  constructor(data) {
    this.data = data; this.seq = 0; this.worker = null; this.failed = typeof Worker === 'undefined';
    /** @type {Map<number, { project: any, resolve: (r: any) => void, reject: (e: any) => void }>} */ this.waiting = new Map();
    /** @type {Map<string, Promise<any>>} */ this.known = new Map();
  }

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
    if (!this.failed && !this.worker) this.start();
    if (this.failed) return this.here(project);
    const id = ++this.seq;
    return new Promise((resolve, reject) => { this.waiting.set(id, { project, resolve, reject }); /** @type {Worker} */ (this.worker).postMessage({ id, project, brief: true }); });
  }

  start() {
    try {
      const { timber, fasteners, materials, rules } = this.data, w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      w.postMessage({ init: { timber, fasteners, materials, rules } });
      w.onmessage = (e) => { const x = this.waiting.get(e.data.id); this.waiting.delete(e.data.id); if (e.data.error) x?.reject(new Error(e.data.error)); else x?.resolve(e.data.res); };
      w.onerror = () => {                       // a browser without module workers: the page takes over what was asked
        this.failed = true; w.terminate(); this.worker = null;
        const left = [...this.waiting.values()]; this.waiting.clear();
        for (const x of left) this.here(x.project).then(x.resolve, x.reject);
      };
      this.worker = w;
    } catch { this.failed = true; }
  }

  here(project) { return new Promise((resolve, reject) => { setTimeout(() => { try { resolve(brief(run(project, this.data.cat, this.data.rules))); } catch (e) { reject(e); } }, 0); }); }
}
