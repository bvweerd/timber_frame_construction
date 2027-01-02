// What the tools that every app shares (npm run common) have to know about this one.
import { referenceHouse } from '../app/js/core/project.js';

export default {
  repo: 'timber_frame_construction', home: 'app', js: 'app/js', main: 'js/ui/main.js',
  /** What belongs to the site, and so to the copy for offline use and to the package for Nextcloud. */
  folders: ['app', 'rules', 'catalog'],
  // tools/layers.mjs: "May import" of docs/architecture.md, Layers (a layer may always import its own modules)
  layers: {
    allow: {
      core: [], structure: ['core'], physics: ['core'], import: ['core', 'structure'], generate: ['core', 'structure', 'physics'], analysis: ['core', 'structure', 'generate'],
      output: ['core', 'structure', 'physics', 'import', 'generate', 'analysis'], ui: ['core', 'structure', 'physics', 'import', 'generate', 'analysis', 'output'],
    },
    browser: ['ui'], page: ['output/surfaces3d.js', 'output/viewer3d.js', 'output/walkscene.js'], lines: 150, chars: 15000,   // the limits of one function; today's largest is prepareTie (see the warning list): lower them as it is split
  },
  nextcloud: {
    id: 'timber_frame_construction',
    /** The plan of + in the Nextcloud app of a phone (nextcloud/lib/Direct/Creator.php). */
    empty: () => referenceHouse(),
  },
};
