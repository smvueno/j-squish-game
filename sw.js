// Generated at build time. Do not edit.
const PREFIX = 'j-squish-';
const CACHE = PREFIX + "73d11dbaf2";
const FILES = [["assets/browserAll-BsTQNzxe.js","03e41dc5575edee8"],["assets/CanvasRenderer-BZyZCVoS.js","c0cbe4fd5580ba8d"],["assets/Filter-BFCF0pTa.js","6f9db4297ed57349"],["assets/getTexelRangeBoxes-X8v_e3sa.js","d876ad8057c83d96"],["assets/index-BCLWH6zK.js","42917ebd9d1d76e1"],["assets/index-BEj1TVAa.css","1db4b6003275ed19"],["assets/init-B2T6wUXH.js","80380d9babc947be"],["assets/RenderTargetSystem-G5kexntl.js","589cb857f5fb36bb"],["assets/WebGLRenderer-DmCc--uH.js","e9624939615a2a8a"],["assets/WebGPURenderer-BzIrOfHJ.js","d430aa94490516fe"],["assets/webworkerAll-CW1BONZo.js","93a84fac81709b0c"],["icons/apple-touch-icon.png","49f0c0efe7d3f144"],["icons/icon-192.png","bbb640e36ea25ea9"],["icons/icon-512.png","5a96489d768ccd53"],["icons/icon-maskable-512.png","1b200c86de02ebdf"],["icons/icon.svg","f2fccf0116be2c94"],["index.html","ba7f5ac44ae90b67"],["manifest.webmanifest","23dafe58c21d55e1"]];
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
