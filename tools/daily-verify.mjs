// npm run daily:verify: the bot plays every level of the daily pool (data/levels/daily-gen.json),
// rerolls the ones it cannot clear and the ones that repeat the day before, and writes
// data/levels/daily.json. A test fails when anything a daily level is built from changes later.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { format } from 'prettier';
import { load, root, verifyJobs } from './verify-pool.mjs';

const outFile = join(root, 'data/levels/daily.json');
const { server, mod } = await load('/src/bot/verify-entry.ts');
const { dailyTables: tables, dailyDef, defsHash, tuningHash } = mod;

const old = JSON.parse(await readFile(outFile, 'utf8'));
const recorded = new Map(
  old.generatorVersion === tables.version ? old.levels.map((l) => [l.number, l.attempt]) : [],
);
const jobs = Array.from({ length: tables.lastLevel }, (_, i) => [i + 1, recorded.get(i + 1) ?? 0]);
const byNumber = new Map();
const failed = [];
const run = async (list) => {
  for (const r of await verifyJobs(list, true)) {
    if (r.ok) byNumber.set(r.level.number, r.level);
    else failed.push(r.number);
  }
};
await run(jobs);

/** What makes two days feel the same: the kind of goal and the twists. */
const feel = (n) => {
  const { goal, rules } = byNumber.get(n).def;
  return `${goal.kind}+${rules.map((r) => r.id).sort()}`;
};
// Day after day, the pool's last level before its first too.
const repeats = () =>
  [...byNumber.keys()]
    .sort((a, b) => a - b)
    .filter((n) => n > 1 && feel(n) === feel(n - 1))
    .concat(feel(1) === feel(tables.lastLevel) ? [1] : []);
for (let round = 1; failed.length === 0 && round <= 40 && repeats().length > 0; round++)
  await run(repeats().map((n) => [n, byNumber.get(n).attempt + 1]));

if (failed.length > 0 || repeats().length > 0) {
  console.log(`not cleared: ${failed.join(', ')}; repeats: ${repeats().join(', ')}`);
  process.exit(1);
}
const all = [...byNumber.values()].sort((a, b) => a.number - b.number);
const levels = all.map((l) => ({
  number: l.number,
  attempt: l.attempt,
  stars: l.stars,
  limits: l.def.limits,
  clearRate: l.bot.clearRate,
  seconds: l.bot.medianSeconds,
}));
const json = JSON.stringify({
  generatorVersion: tables.version,
  tuningHash,
  defsHash: defsHash(levels.map((l) => dailyDef(l.number, l.attempt))),
  levels,
});
await writeFile(outFile, await format(json, { parser: 'json', filepath: outFile }));
console.log(`wrote ${levels.length} daily levels to data/levels/daily.json`);
await server.close();
