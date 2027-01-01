// npm run offline: the list in app/sw.js of every file the app needs without internet, each with a hash of its content, so a page
// never gets files of two versions. It runs tools/preload.mjs first, which writes in app/index.html. Run it last, after ANY change
// in app/, rules/ or catalog/.
//   npm run offline                write it              npm run offline -- --check   fail when it is out of date (CI)
//   --root <folder>                a copy of the site, without preload (tools/ui-offline.mjs)
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const at = process.argv.indexOf('--root'), ROOT = at > 0 ? path.resolve(process.argv[at + 1]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (at < 0) await import('./preload.mjs');
const SW = path.join(ROOT, 'app/sw.js'), MARK = /( {2}\/\/ files: made by tools\/offline\.mjs\n)(?: {2}'[^\n]*\n)*(?=\};)/;
const WANTED = /\.(js|mjs|css|html|json|yaml|webmanifest|png|svg|woff2?|wasm)$/, LEFT_OUT = /^app\/sw\.js$|\.d\.ts$/;

const files = ['app', 'catalog', 'rules'].flatMap((dir) => fs.readdirSync(path.join(ROOT, dir), { recursive: true }).map((f) => `${dir}/${String(f).split(path.sep).join('/')}`))
  .filter((f) => !LEFT_OUT.test(f) && fs.statSync(path.join(ROOT, f)).isFile());
// a file of a kind this tool does not know would be missing without internet, and nobody would see it
const odd = files.filter((f) => !WANTED.test(f) && !/(^|\/)LICENSE$|\.LICENSE$|\.ts$/.test(f));
if (odd.length) { console.log(`offline: is this needed without internet? Say so in tools/offline.mjs: ${odd.join(', ')}`); process.exit(1); }
/** As it is on the site: git keeps the line ends of texts as \n (.gitattributes). @param {string} f */
const hash = (f) => { const data = fs.readFileSync(path.join(ROOT, f)); return createHash('sha256').update(/\.(png|woff2?|wasm)$/.test(f) ? data : data.toString('utf8').replaceAll('\r\n', '\n')).digest('hex').slice(0, 20); };

// one line per file and no number for the whole: two branches that change different files merge without a conflict
const list = files.filter((f) => WANTED.test(f)).sort(), lines = list.map((f) => `  '${f}': '${hash(f)}',\n`).join('');
const now = fs.readFileSync(SW, 'utf8').replaceAll('\r\n', '\n');
// switched off for everybody: no list to keep
if (now === fs.readFileSync(new URL('./sw-off.js', import.meta.url), 'utf8').replaceAll('\r\n', '\n')) { console.log('offline: SWITCHED OFF, app/sw.js is tools/sw-off.js'); process.exit(0); }
if (!MARK.test(now)) throw new Error('app/sw.js: the line // files: made by tools/offline.mjs is missing');
const fresh = now.replace(MARK, (_, mark) => mark + lines);
if (fresh === now) console.log(`offline: ${list.length} files, up to date`);
else if (process.argv.includes('--check')) { console.log('offline: app/sw.js is out of date: npm run offline'); process.exit(1); } else { fs.writeFileSync(SW, fresh); console.log(`offline: ${list.length} files written`); }
