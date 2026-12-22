// The model is plain data (core/model.js): it can be cloned (the worker posts it) and it is frozen.
import { rules, project, run, cat } from './shared.mjs';

const templates = () => Object.entries(project).filter(([, f]) => typeof f === 'function' && !f.length).map(([k, f]) => { try { return [k, f()]; } catch { return [k, null]; } }).filter(([, p]) => p?.building);

export const checks = [
  ['the model is plain, frozen data', (fail) => {
    for (const [name, p] of templates()) {
      const { model } = run(p, cat, rules);
      if (!Object.isFrozen(model)) fail(`${name}: the model is not frozen`);
      try { structuredClone(model); } catch (e) { fail(`${name}: the model cannot be cloned (${e.message})`); }
    }
  }],
];
