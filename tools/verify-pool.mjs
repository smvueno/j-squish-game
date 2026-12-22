// The bot on two worker threads (one per core), for levels:verify and daily:verify: each job is
// [level, first attempt], each answer a VerifyResult (see src/bot/verify.ts).
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { createServer } from 'vite';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const WORKERS = 2;

/** Loads a source module of the game in Node. */
export async function load(path) {
  const server = await createServer({
    root,
    logLevel: 'error',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false },
  });
  return { server, mod: await server.ssrLoadModule(path) };
}

/** Verify the jobs, printing one line per level. `daily` plays the daily pool instead of the trail. */
export function verifyJobs(jobs, daily = false) {
  return Promise.all(
    Array.from({ length: Math.min(WORKERS, jobs.length) }, (_, w) => {
      const mine = jobs.filter((_, i) => i % WORKERS === w);
      const out = [];
      return new Promise((resolve, reject) => {
        const worker = new Worker(fileURLToPath(import.meta.url), {
          workerData: { jobs: mine, daily },
        });
        worker.on('message', (r) => {
          out.push(r);
          const n = r.ok ? r.level.number : r.number;
          const s = r.ok ? r.level.bot : r.last;
          const tag = r.ok ? `ok (attempt ${r.level.attempt})` : 'FAILED';
          console.log(
            `level ${String(n).padStart(2)} ${tag}: clear ${s.clearRate}, ${s.medianSeconds} s, ${s.medianDrops} drops, random ${s.randomWin ?? '-'}, tries ${r.tried}`,
          );
        });
        worker.on('error', reject);
        worker.on('exit', (code) =>
          code === 0 ? resolve(out) : reject(new Error(`worker exit ${code}`)),
        );
      });
    }),
  ).then((parts) => parts.flat());
}

if (!isMainThread) {
  const { server, mod } = await load('/src/bot/verify-entry.ts');
  await mod.initPhysics();
  const set = workerData.daily ? [mod.dailyTables, mod.dailyDef] : [];
  for (const [n, start] of workerData.jobs)
    parentPort.postMessage(mod.verifyLevel(n, start, ...set));
  await server.close();
}
