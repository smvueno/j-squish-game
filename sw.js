// Generated at build time. Do not edit.
const PREFIX = 'j-squish-';
const CACHE = PREFIX + "284955e1e1";
const FILES = [["assets/browserAll-CpV7S5GN.js","0cdb31ed9e2358d4"],["assets/CanvasRenderer-DvYSDSdu.js","f0af82665b05a697"],["assets/Filter-DR1epe50.js","834510f7e47427d4"],["assets/getTexelRangeBoxes-Jl-HuNZg.js","a0cc39eb6afca577"],["assets/index-C21Iat0S.css","76b70e6af3b30d12"],["assets/index-DoQ1NPrz.js","2376f01825d641b2"],["assets/init-CqefusNJ.js","cdc7c7902c55508e"],["assets/RenderTargetSystem-k6vbrStm.js","f7f59d960d2d1140"],["assets/WebGLRenderer-CiHXDu_P.js","a31d9c8a9e66e95d"],["assets/WebGPURenderer-BIeu6QCn.js","09c8f22ea45666d1"],["assets/webworkerAll-BwJh1y6-.js","42f0c146851fc58e"],["icons/apple-touch-icon.png","49f0c0efe7d3f144"],["icons/icon-192.png","bbb640e36ea25ea9"],["icons/icon-512.png","5a96489d768ccd53"],["icons/icon-maskable-512.png","1b200c86de02ebdf"],["icons/icon.svg","f2fccf0116be2c94"],["index.html","4bf7180b5260de33"],["manifest.webmanifest","23dafe58c21d55e1"]];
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
