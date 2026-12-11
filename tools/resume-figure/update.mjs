// Sets the "log N+ shots" figure in the resume source to the shot count
// rounded down to a multiple of 50. Never lowers the figure.
// Usage: node tools/resume-figure/update.mjs [path/to/resume.tex]
// Prints changed=true|false (also written to $GITHUB_OUTPUT when set).
import { readFile, writeFile, appendFile } from 'node:fs/promises';
import { brews } from '../../src/data/coffee.ts';

const STEP = 50;
const texPath = process.argv[2] || 'resume/Sirius-Ganesh-Resume.tex';
// "log 250+ shots": the figure is the digits between "log " and "+ shots".
const pattern = /(\blog )(\d+)(\+ shots\b)/;

const tex = await readFile(texPath, 'utf8');
const match = tex.match(pattern);
if (!match) {
  console.error(`No "log N+ shots" text found in ${texPath}`);
  process.exit(1);
}

const current = Number(match[2]);
const target = Math.floor(brews.length / STEP) * STEP;
const changed = target > current;

console.log(`shots=${brews.length} resume=${current}+ target=${target}+ changed=${changed}`);
if (changed) await writeFile(texPath, tex.replace(pattern, `$1${target}$3`));
if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `changed=${changed}\nfigure=${target}\n`);
