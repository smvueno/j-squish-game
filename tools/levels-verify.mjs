// npm run levels:verify: generates levels 1 to 60, lets the bot play each several times (seeded) and
// writes the ones that pass to data/levels/levels.json with the bot's stats and the hash of the
// canonical tuning they were verified on (a test fails when the tuning changes later). A level that fails is
// rerolled (next attempt index); the recorded attempt keeps the shipped set stable on later runs.
// Levels 11 and up are also rerolled when they repeat a neighbour's goal and rules or overuse one
// goal/rule combination (variety check). Exits 1 if a level never passes or the set stays repetitive. Uses two worker threads (one per core).
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { format } from 'prettier';
import { load, root, verifyJobs as run } from './verify-pool.mjs';

const outFile = join(root, 'data/levels/levels.json');
const FIRST = 1;

const t0 = Date.now();
const { server, mod } = await load('/src/levelgen/index.ts');
const version = mod.genTables.version;
const LAST = mod.genTables.lastLevel;
await server.close();
const entry = await load('/src/bot/verify-entry.ts');
const { STAR_NOTES: notes, tuningHash, varietyFixes, varietyProblems } = entry.mod;
await entry.server.close();
const old = JSON.parse(await readFile(outFile, 'utf8'));
const recorded = new Map(
  old.generatorVersion === version ? old.levels.map((l) => [l.number, l.attempt]) : [],
);

const jobs = [];
for (let n = FIRST; n <= LAST; n++) jobs.push([n, recorded.get(n) ?? 0]);
const byNumber = new Map();
const failed = [];
for (const r of await run(jobs)) {
  if (r.ok) byNumber.set(r.level.number, r.level);
  else failed.push(r);
}
// Variety: reroll levels that repeat a neighbour or overuse a combination, until the set is varied.
for (let round = 1; failed.length === 0 && round <= 60; round++) {
  const fixes = varietyFixes([...byNumber.values()].map((l) => l.def));
  if (fixes.length === 0) break;
  console.log(`variety round ${round}: rerolling ${fixes.join(', ')}`);
  for (const r of await run(fixes.map((n) => [n, byNumber.get(n).attempt + 1]))) {
    if (r.ok) byNumber.set(r.level.number, r.level);
    else failed.push(r);
  }
}
const levels = [...byNumber.values()].sort((a, b) => a.number - b.number);
entry.mod.monotonicStars(levels);
const secs = levels.map((l) => l.bot.medianSeconds);
const drops = levels.map((l) => l.bot.medianDrops);
console.log(
  `median clear ${Math.min(...secs)} to ${Math.max(...secs)} s, ${Math.min(...drops)} to ${Math.max(...drops)} drops; ` +
    `${((Date.now() - t0) / 1000).toFixed(1)} s`,
);
if (failed.length > 0) {
  console.log(`not cleared at the required rate: ${failed.map((r) => r.number).join(', ')}`);
  process.exit(1);
}
const problems = varietyProblems(levels.map((l) => l.def));
if (problems.length > 0) {
  console.log(`the set is repetitive:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
const json = JSON.stringify({ generatorVersion: version, tuningHash, notes, levels });
await writeFile(outFile, await format(json, { parser: 'json', filepath: outFile }));
console.log(`wrote ${levels.length} levels to data/levels/levels.json`);
