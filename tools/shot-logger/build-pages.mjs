// Builds the GitHub Pages copy of the shot logger into the given directory
// (default _site): the same UI the local server renders, in 'pages' mode,
// plus a state.json snapshot of origin/main and the GitHub API backend.
//
//   node tools/shot-logger/build-pages.mjs _site
import { mkdir, writeFile, copyFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getState, renderPage } from './server.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(process.argv[2] || '_site');
await mkdir(out, { recursive: true });

const state = await getState();
delete state.today; // the page uses the phone's date, not the build date

// Scale support files. The hash goes into the script URL, so a phone browser
// that cached an older scale.js or scale-protocol.js loads the new pair.
const scaleFiles = ['scale.js', 'scale-protocol.js'];
const hash = createHash('sha1');
for (const f of scaleFiles) hash.update(await readFile(path.join(here, f)));
const scaleVer = hash.digest('hex').slice(0, 8);

await writeFile(path.join(out, 'index.html'), renderPage('pages', scaleVer));
for (const f of scaleFiles) await copyFile(path.join(here, f), path.join(out, f));
await writeFile(path.join(out, 'state.json'), JSON.stringify(state));
await copyFile(path.join(here, 'pages-api.js'), path.join(out, 'pages-api.js'));
await writeFile(path.join(out, '.nojekyll'), '');
console.log(`Built shot logger page in ${out} (${state.recent.length} recent shots, ${state.bags.length} open bags)`);
