// Builds dist-single/index.html: one file with all JS, CSS, the Rapier wasm and the art inlined.
// For test builds shown in a sandboxed viewer, so the page makes no network request at all.
// `--mode test` keeps the debug hook (window.__jsquish) for scripted checks.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const work = join(root, 'dist-single-work');
const out = join(root, 'dist-single');

// The single-file build has no service worker, manifest or network use.
process.env.VITE_SINGLE = '1';

await rm(work, { recursive: true, force: true });
const modeAt = process.argv.indexOf('--mode');
const mode = modeAt > 0 ? process.argv[modeAt + 1] : 'production';

await build({
  root,
  mode,
  logLevel: 'warn',
  build: {
    outDir: work,
    emptyOutDir: true,
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    cssCodeSplit: false,
    modulePreload: false,
    chunkSizeWarningLimit: 8000,
    rolldownOptions: { output: { codeSplitting: false } },
  },
});

const scriptTag = /<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/;
const styleTag = /<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/;
let html = await readFile(join(work, 'index.html'), 'utf8');

const file = (url) => readFile(join(work, url.replace(/^\//, '')), 'utf8');
const js = await file(html.match(scriptTag)?.[1] ?? '');
const css = await file(html.match(styleTag)?.[1] ?? '');
html = html
  .replace(styleTag, () => `<style>${css}</style>`)
  .replace(scriptTag, () => '')
  // The script goes last in <body>, so the page exists when it runs.
  .replace(
    '</body>',
    () => `<script type="module">${js.replaceAll('</script', '<\\/script')}</script></body>`,
  );

await mkdir(out, { recursive: true });
await writeFile(join(out, 'index.html'), html);
await rm(work, { recursive: true, force: true });
console.log(`dist-single/index.html ${(Buffer.byteLength(html) / 1024).toFixed(0)} KiB`);
