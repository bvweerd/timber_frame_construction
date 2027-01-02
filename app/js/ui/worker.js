// The pipeline in a module worker, so the page stays responsive while a house is generated (run() needs no DOM).
// The page posts the catalogue and the rules once ({ init }), then a project per change ({ id, project }); the
// result goes back as plain data (structured clone). It says { ready } when it has loaded: a worker that stays silent is given up (READY_MS).
import { Catalog } from '../core/catalog.js';
import { run } from '../analysis/index.js';
import { brief } from '../analysis/brief.js';

/** @type {Catalog | null} */ let cat = null;
/** @type {any} */ let rules = null;

self.onmessage = (e) => {
  const m = e.data;
  if (m.init) { cat = new Catalog(m.init.timber, m.init.fasteners, m.init.materials); rules = m.init.rules; self.postMessage({ ready: true }); return; }
  try {
    const res = run(m.project, /** @type {Catalog} */ (cat), rules);
    if (m.brief) { self.postMessage({ id: m.id, res: brief(res) }); return; }   // the fixes and the comparison: a few numbers
    // the model is plain data (core/model.js); the project is the page's own: not sent back
    self.postMessage({ id: m.id, res: { ...res, project: null } });
  } catch (err) {
    self.postMessage({ id: m.id, error: String(/** @type {any} */ (err)?.stack ?? err) });
  }
};
