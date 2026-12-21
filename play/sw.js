// Generated at build time. Do not edit.
const PREFIX = 'j-squish-play-';
const CACHE = PREFIX + "8fe02521e7";
const FILES = [["assets/browserAll-RwWvMx0g.js","b3dfb02ec614864e"],["assets/CanvasRenderer-r6JwASQt.js","ed1786ea905d79d2"],["assets/Filter-50S8hdi4.js","87f6277ffdaf2635"],["assets/getTexelRangeBoxes-DObmAmUP.js","46902d7208beed39"],["assets/index-CE5dC7cU.js","0d8d303a357cba08"],["assets/index-DzHujVNZ.css","742053b6706921fd"],["assets/init-oo-uC7s9.js","eb37290b35733df9"],["assets/RenderTargetSystem-CzR0GXDi.js","9ac7de503c5eed82"],["assets/WebGLRenderer-Sec_rqHv.js","2780a696f65fe131"],["assets/WebGPURenderer-D7pxYU3n.js","80fb5a731824d83f"],["assets/webworkerAll-C8tNqqWy.js","26b10da366fc911f"],["icons/apple-touch-icon.png","49f0c0efe7d3f144"],["icons/icon-192.png","bbb640e36ea25ea9"],["icons/icon-512.png","5a96489d768ccd53"],["icons/icon-maskable-512.png","1b200c86de02ebdf"],["icons/icon.svg","f2fccf0116be2c94"],["index.html","d97c2f57aa7fab26"],["manifest.webmanifest","23dafe58c21d55e1"]];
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
