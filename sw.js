// Generated at build time. Do not edit.
const PREFIX = 'j-squish-';
const CACHE = PREFIX + "8aff1022ed";
const FILES = [["assets/browserAll-S1jlNxy9.js","0deb45c66b941a1b"],["assets/CanvasRenderer-CHEpWmQo.js","05b4900d1fda3fb7"],["assets/Filter-DVQ38Qxf.js","28a519eaf9d9ddc9"],["assets/getTexelRangeBoxes-BBON3dFv.js","312e722a4bef337a"],["assets/index-Bw9yIcz_.js","8e991c35c4ef5575"],["assets/index-Cn1BjkFP.css","b8048bbf08f25ba8"],["assets/init-d6618OXn.js","bd5fa1a835705c6c"],["assets/RenderTargetSystem-Cmc-uz3T.js","6852426e52e40126"],["assets/WebGLRenderer-gsuQMeyV.js","0c6f1c5cf5559c9c"],["assets/WebGPURenderer-vQqd0wc5.js","b1a747ca866d6829"],["assets/webworkerAll-Bk57zCtp.js","f21ae03ac331510d"],["icons/apple-touch-icon.png","d8c9e8ed57a3ceb4"],["icons/icon-192.png","0f6f659b23afe1a0"],["icons/icon-512.png","b47878c562192d53"],["icons/icon-maskable-512.png","63d27ad377e671c0"],["icons/icon.svg","9dabbf34c5a108a5"],["index.html","2b40d6dc04e8b552"],["manifest.webmanifest","23dafe58c21d55e1"]];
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

async function precache() {
  const cache = await caches.open(CACHE);
  try {
    await Promise.all(FILES.map((entry) => fetchOne(cache, entry)));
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
