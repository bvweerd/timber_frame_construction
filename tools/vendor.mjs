// npm run vendor: copy three.js from node_modules to app/vendor/three, after an update of three or terser. The package has no
// minified build since 0.186, and the full one more than doubles the download, so the two big files are minified here;
// the rest is a plain copy. tools/checks/vendor.mjs compares.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { minify } from 'terser';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MINIFIED = { 'three.module.min.js': 'build/three.module.js', 'three.core.min.js': 'build/three.core.js' };
const COPIED = { 'OrbitControls.js': 'examples/jsm/controls/OrbitControls.js', 'exporters/USDZExporter.js': 'examples/jsm/exporters/USDZExporter.js', 'libs/fflate.module.js': 'examples/jsm/libs/fflate.module.js', LICENSE: 'LICENSE' };

/** What app/vendor/three should hold: [file name, text]. */
export async function vendored() {
  const read = (/** @type {string} */ f) => fs.readFileSync(path.join(ROOT, 'node_modules/three', f), 'utf8').replaceAll('\r\n', '\n');
  /** @type {[string, string][]} */
  const out = Object.entries(COPIED).map(([ours, theirs]) => [ours, read(theirs)]);
  for (const [ours, theirs] of Object.entries(MINIFIED)) {
    const { code } = await minify(read(theirs), { module: true, format: { comments: /@license/ } });
    if (!code) throw new Error(`${theirs}: nothing left after minifying`);
    out.push([ours, `${code.replaceAll('./three.core.js', './three.core.min.js')}\n`]);
  }
  return out;
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const [f, text] of await vendored()) { const to = path.join(ROOT, 'app/vendor/three', f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, text); }
  console.log('three.js written to app/vendor/three; now run npm run offline');
}
