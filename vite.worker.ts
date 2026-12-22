// The service worker's source and the build check of its file list. Kept apart from the plugin so the check can be unit-tested.
import { createHash } from 'node:crypto';
import { posix } from 'node:path';

export type PrecacheEntry = [file: string, hash: string];

export interface DistFile {
  /** Path inside dist, with forward slashes. */
  name: string;
  content: string | Uint8Array;
}

/** A short content hash, the same one the worker checks after downloading each file. */
export const hashOf = (content: string | Uint8Array): string =>
  createHash('sha1').update(content).digest('hex').slice(0, 16);

/** One cache per version: a hash of every file name and content in the list. */
export function versionOf(list: PrecacheEntry[]): string {
  return hashOf(JSON.stringify([...list].sort((a, b) => a[0].localeCompare(b[0])))).slice(0, 10);
}

/**
 * The worker. At install it downloads every file in the list into this version's own cache and
 * only then is it installed; if anything fails the cache is deleted and the old version stays in
 * charge (the browser tries again at the next launch). It never takes over by itself: the page
 * sends "skip" when the player is between games. Pages answer only from their own version's cache.
 */
export function workerSource(version: string, list: PrecacheEntry[]): string {
  return `// Generated at build time. Do not edit.
const PREFIX = 'j-squish-play-';
const CACHE = PREFIX + ${JSON.stringify(version)};
const FILES = ${JSON.stringify(list)};
const BASE = self.registration.scope;
const url = (file) => new URL(file, BASE).href;

async function sha(buffer) {
  const digest = await crypto.subtle.digest('SHA-1', buffer);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
}

async function fetchOne(cache, [file, hash]) {
  const res = await fetch(new Request(url(file), { cache: 'reload' }));
  if (!res.ok || res.redirected) throw new Error(file + ' ' + res.status);
  const copy = res.clone();
  // The page is not checked: a host may rewrite HTML on the way. Every other file must be exactly this version's.
  if (file !== 'index.html' && (await sha(await res.arrayBuffer())) !== hash) throw new Error(file + ' is not this version');
  await cache.put(url(file), copy.clone());
  if (file === 'index.html') await cache.put(url('./'), copy);
}

async function tell(done) {
  try {
    const all = await self.clients.matchAll({ includeUncontrolled: true });
    for (const c of all) c.postMessage({ type: 'progress', done, total: FILES.length });
  } catch {
    // Progress is only for the bar; the download goes on without it.
  }
}

async function precache() {
  const cache = await caches.open(CACHE);
  let done = 0;
  try {
    await Promise.all(FILES.map((entry) => fetchOne(cache, entry).then(() => tell(++done))));
  } catch (error) {
    await caches.delete(CACHE);
    throw error;
  }
}

self.addEventListener('install', (e) => {
  e.waitUntil(precache());
});

self.addEventListener('message', (e) => {
  if (e.data === 'skip') self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function answer(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request, { ignoreSearch: true });
  if (hit) return hit;
  if (request.mode === 'navigate') {
    const page = await cache.match(url('./'));
    if (page) return page;
  }
  try {
    return await fetch(request);
  } catch {
    return Response.error();
  }
}

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  e.respondWith(answer(request));
});
`;
}

const text = (c: string | Uint8Array): string =>
  typeof c === 'string' ? c : new TextDecoder().decode(c);

/** The list the built worker carries. */
export function listOfWorker(source: string): PrecacheEntry[] {
  const m = /const FILES = (\[.*\]);/.exec(source);
  if (!m?.[1]) throw new Error('sw.js has no file list');
  return JSON.parse(m[1]) as PrecacheEntry[];
}

/** Names the code mentions that are not files to fetch: the worker itself, and the name wasm-bindgen gives its own glue module in the wasm import table. */
const NOT_FILES = new Set(['sw.js', 'rapier_wasm2d_bg.js']);

const LOCAL_FILE =
  /(?:\.\/|\.\.\/|\/)?[\w@%+.-]+(?:\/[\w@%+.-]+)*\.(?:js|mjs|css|wasm|png|svg|jpg|webp|woff2?|ttf|json|webmanifest|mp3|ogg|ico)\b/g;

/** Local files a built file refers to, as paths inside dist. */
function referencesOf(file: DistFile): string[] {
  const dir = posix.dirname(file.name);
  const body = text(file.content);
  const found: string[] = [];
  const add = (ref: string) => {
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#|data:)/i.test(ref)) return;
    found.push(posix.normalize(posix.join(dir, ref.split(/[?#]/)[0] ?? ref)));
  };
  if (file.name.endsWith('.html')) {
    for (const m of body.matchAll(/\b(?:src|href)="([^"]+)"/g)) if (m[1]) add(m[1]);
  } else if (file.name.endsWith('.css')) {
    for (const m of body.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) if (m[1]) add(m[1]);
  } else if (file.name.endsWith('.webmanifest')) {
    const manifest = JSON.parse(body) as { start_url?: string; icons?: { src: string }[] };
    for (const icon of manifest.icons ?? []) add(icon.src);
  } else if (file.name.endsWith('.js')) {
    // Imports and file names written as "./name.ext" in the code.
    for (const m of body.matchAll(/["'`](\.{1,2}\/[^"'`\s]+)["'`]/g)) {
      const ref = m[1];
      if (!ref || !new RegExp(`^${LOCAL_FILE.source}$`).test(ref)) continue;
      if (NOT_FILES.has(posix.basename(ref))) continue;
      add(ref);
    }
  }
  return found;
}

/**
 * Checks that the worker's list is exactly the files in dist (names and hashes), and that every
 * local file the page, the styles, the code or the manifest refer to is one of them. Returns the
 * problems, empty when all is well.
 */
export function checkPrecache(files: DistFile[], list: PrecacheEntry[]): string[] {
  const problems: string[] = [];
  const built = new Map(files.filter((f) => f.name !== 'sw.js').map((f) => [f.name, f]));
  const listed = new Map(list);
  for (const [name, f] of built) {
    const hash = listed.get(name);
    if (hash === undefined) problems.push(`${name} is built but not in the precache list`);
    else if (hash !== hashOf(f.content)) problems.push(`${name} differs from its hash in the list`);
  }
  for (const [name] of list) {
    if (!built.has(name)) problems.push(`${name} is in the precache list but not built`);
  }
  for (const f of built.values()) {
    for (const ref of referencesOf(f)) {
      if (ref === '' || ref === '.') continue;
      if (!listed.has(ref)) problems.push(`${f.name} refers to ${ref}, which is not precached`);
    }
  }
  if (!listed.has('index.html')) problems.push('index.html is not in the precache list');
  return [...new Set(problems)];
}
