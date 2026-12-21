// Generated at build time. Do not edit.
const PREFIX = 'j-squish-';
const CACHE = PREFIX + "d8ebfcaa94";
const FILES = [["assets/browserAll-Cv3Waxka.js","dc3bd384295828f3"],["assets/CanvasRenderer-DytsLqCR.js","0ebf38f06140cf96"],["assets/Filter-BBPkioii.js","ad750d03f9832fcc"],["assets/getTexelRangeBoxes-BkLLel3_.js","4dc551abfe1f6c32"],["assets/index-eVMlwSl8.js","d77178db5829cf0e"],["assets/index-eXDGVLtp.css","7514a1c869af6b50"],["assets/init-DTF2Mz7J.js","ff833e9f3f6d2a9a"],["assets/RenderTargetSystem-CcWspvRh.js","66f54ec71ebf9c49"],["assets/WebGLRenderer-DJHG0ocr.js","7c1e41e6f0f07c14"],["assets/WebGPURenderer-Du5gMu5G.js","5893433ee1e64863"],["assets/webworkerAll-TF1GWXT2.js","313a2c3f267df74e"],["icons/apple-touch-icon.png","49f0c0efe7d3f144"],["icons/icon-192.png","bbb640e36ea25ea9"],["icons/icon-512.png","5a96489d768ccd53"],["icons/icon-maskable-512.png","1b200c86de02ebdf"],["icons/icon.svg","f2fccf0116be2c94"],["index.html","cb671472034602c0"],["manifest.webmanifest","23dafe58c21d55e1"]];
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
