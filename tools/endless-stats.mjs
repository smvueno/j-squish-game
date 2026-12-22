// npm run endless:stats [-- games] : the bot plays seeded endless games and prints how often a
// watermelon is made and two meet, the scores and the game length. ENDLESS='{"jarWidth":7}' tries
// other numbers over data/tuning/endless-run.json without editing it. Two worker threads.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { createServer } from 'vite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const WORKERS = 2;

if (!isMainThread) {
  const server = await createServer({
    root,
    logLevel: 'error',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false },
  });
  const bot = await server.ssrLoadModule('/src/bot/index.ts');
  const { initPhysics } = await server.ssrLoadModule('/src/sim/index.ts');
  const { endlessRules } = await server.ssrLoadModule('/src/content/index.ts');
  await initPhysics();
  const rules = { ...endlessRules, ...workerData.over };
  for (const seed of workerData.seeds) parentPort.postMessage(bot.playEndless(seed, rules));
  await server.close();
} else {
  const games = Number(process.argv[2] ?? 100);
  const over = JSON.parse(process.env.ENDLESS ?? '{}');
  const t0 = Date.now();
  const runs = [];
  await Promise.all(
    Array.from({ length: WORKERS }, (_, w) => {
      const seeds = Array.from({ length: games }, (_, i) => 1000 + i).filter(
        (_, i) => i % WORKERS === w,
      );
      return new Promise((resolve, reject) => {
        const worker = new Worker(fileURLToPath(import.meta.url), {
          workerData: { seeds, over },
        });
        worker.on('message', (r) => runs.push(r));
        worker.on('error', reject);
        worker.on('exit', resolve);
      });
    }),
  );
  const share = (test) => Math.round((100 * runs.filter(test).length) / runs.length);
  const median = (key) => runs.map((r) => r[key]).sort((a, b) => a - b)[runs.length >> 1];
  console.log(
    `${runs.length} games: first watermelon ${share((r) => r.melons >= 1)}%, ` +
      `two made ${share((r) => r.melons >= 2)}%, two met ${share((r) => r.clears >= 1)}%, x4 or more ${share((r) => r.clears >= 2)}%; ` +
      `score median ${median('score')} best ${Math.max(...runs.map((r) => r.score))}; ` +
      `median ${median('drops')} drops (${Math.round((Date.now() - t0) / 1000)} s)`,
  );
}
