// Generated at build time. Do not edit.
const PREFIX = 'j-squish-play-';
const CACHE = PREFIX + "1b6cf94ff9";
const FILES = [["assets/browserAll-CWtGcI5Z.js","90accb365cbe61bd"],["assets/CanvasRenderer-DSwmJAh9.js","4faf0ab75deb3ff7"],["assets/Filter-q9lHrrV3.js","23eedee00afda116"],["assets/getTexelRangeBoxes-TI6h7KAV.js","2536a1d39d88739c"],["assets/index-BqlMz9NC.css","16f812bd96a5b616"],["assets/index-DScPR00M.js","5872eaf14f6bda28"],["assets/init-BI1mz03M.js","e0a9e8ea1024866d"],["assets/RenderTargetSystem-Dercwtzc.js","eefa88c8f8e82282"],["assets/WebGLRenderer-B6i2tJXa.js","4bb7accb8b8749a8"],["assets/WebGPURenderer-Cbg818KR.js","39702990a25e65e3"],["assets/webworkerAll-M7KBD9uw.js","c0f158b86c820e9c"],["icons/apple-touch-icon.png","9b497fae07b2b88f"],["icons/icon-192.png","a83a7dae009581b1"],["icons/icon-512.png","b51a06c55f3ca0ca"],["icons/icon-maskable-512.png","fbfe55607428c299"],["icons/icon.svg","da363a484ed17efb"],["index.html","fbdb73b7941dfdf3"],["manifest.webmanifest","23dafe58c21d55e1"]];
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
