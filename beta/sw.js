// Generated at build time. Do not edit.
const PREFIX = 'j-squish-beta-';
const CACHE = PREFIX + "66f6b917c8";
const FILES = [["assets/browserAll-DHyybyzo.js","843397fb3192f011"],["assets/CanvasRenderer-BSwMljtY.js","9d5e46ef8e9baed1"],["assets/index-BnsVC2kP.js","97de99db4f8164cb"],["assets/index-C_0lyTYS.css","67f3a3861b3eccbd"],["assets/init-DQoa8Vx_.js","a837bf2401fdee1e"],["assets/WebGPURenderer-CxKV3nBV.js","407069c0b7b66d8c"],["assets/webworkerAll-C4Cr62yJ.js","3d55bceaa628b9d7"],["icons/apple-touch-icon.png","0bcd9501b8b86b46"],["icons/icon-192.png","1269905e8ceb90c9"],["icons/icon-512.png","4816d32815b71fe9"],["icons/icon-maskable-512.png","5888af754048effd"],["icons/icon.svg","afce75512653414c"],["index.html","f0a4d893d8b40cc5"],["manifest.webmanifest","d5fb65f5f78f96e3"],["version.json","4183c5d0468ed9c8"]];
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
  e.waitUntil(precache().then(() => self.skipWaiting()));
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
  const find = () => cache.match(request.mode === 'navigate' ? url('./') : request, { ignoreSearch: true });
  // Names in assets/ carry a content hash, so a stored one is never old.
  const hit = request.url.startsWith(url('assets/')) ? await find() : undefined;
  if (hit) return hit;
  try {
    // By address: a navigation request cannot be sent again with other options.
    const res = await fetch(request.url, { cache: 'no-store' });
    if (res.ok) return res;
    return (await find()) ?? res;
  } catch {
    return (await find()) ?? Response.error();
  }
}

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  e.respondWith(answer(request));
});
