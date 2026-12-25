// Generated at build time. Do not edit.
const PREFIX = 'j-squish-play-';
const CACHE = PREFIX + "960df85d84";
const FILES = [["assets/browserAll-DO2h_HRp.js","c41eded59b328e07"],["assets/CanvasRenderer-IFltZozA.js","a6eaff9dcd260d6a"],["assets/index-4O5ep4TY.css","06f80d5e7e2c67fe"],["assets/index-hhskoT-G.js","c1924cfd2efc9aae"],["assets/init-BndJlZUF.js","649ce4e3e0a48a9b"],["assets/WebGPURenderer-DIZRep5-.js","60588dbf6af5f42d"],["assets/webworkerAll-B_w-UgKO.js","9e17a12214c78fe7"],["icons/apple-touch-icon.png","9b497fae07b2b88f"],["icons/icon-192.png","a83a7dae009581b1"],["icons/icon-512.png","b51a06c55f3ca0ca"],["icons/icon-maskable-512.png","fbfe55607428c299"],["icons/icon.svg","c8c0202c9d10e9ed"],["index.html","7429d119f03c283c"],["manifest.webmanifest","23dafe58c21d55e1"]];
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
