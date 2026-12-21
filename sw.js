// Generated at build time. Do not edit.
const PREFIX = 'j-squish-';
const CACHE = PREFIX + "0ec4859357";
const FILES = [["assets/browserAll-HwW3RV2f.js","1def32f409bbd91b"],["assets/CanvasRenderer-BnKXA4kL.js","ae2187fc71114c2f"],["assets/Filter-CjdTyirm.js","f6232f23d06bf662"],["assets/getTexelRangeBoxes-X_dD_k7N.js","f241910f4698b740"],["assets/index-B_s_zXUE.js","df5c0056ae728c62"],["assets/index-u19jJdTK.css","e681c99be72392f2"],["assets/init-zy-UGgvF.js","b90aed22971a11ac"],["assets/RenderTargetSystem-CTUB_tv-.js","d23e135f78ec4924"],["assets/WebGLRenderer-rks9SYSj.js","54a38bf0c6b85855"],["assets/WebGPURenderer-BrqWch7q.js","57559faf298b8457"],["assets/webworkerAll-D_1a58qb.js","3c9601ce1a6a95cd"],["icons/apple-touch-icon.png","d8c9e8ed57a3ceb4"],["icons/icon-192.png","0f6f659b23afe1a0"],["icons/icon-512.png","b47878c562192d53"],["icons/icon-maskable-512.png","63d27ad377e671c0"],["icons/icon.svg","9dabbf34c5a108a5"],["index.html","a4cff96c5a1abfa5"],["manifest.webmanifest","23dafe58c21d55e1"]];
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
