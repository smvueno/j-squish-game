// Generated at build time. Do not edit.
const PREFIX = 'j-squish-play-';
const CACHE = PREFIX + "7dff2b5afe";
const FILES = [["assets/browserAll-Ddj8htOl.js","f63cb5d96faf2358"],["assets/CanvasRenderer-BDfWtHAb.js","e94d80aa0ff2d7fa"],["assets/Filter-DF7KeGtp.js","52ebcb2573c4f9fc"],["assets/getTexelRangeBoxes-DvFCAZok.js","0bd0135a1d4ba86e"],["assets/index-BqlMz9NC.css","16f812bd96a5b616"],["assets/index-wH36sui_.js","3374f5564ed45079"],["assets/init-Bev-JIOM.js","0c5492006fc4a32d"],["assets/RenderTargetSystem-CSVZALOn.js","c9c9bd83f12dabd8"],["assets/WebGLRenderer-B44cw4e9.js","c519add5aa045e88"],["assets/WebGPURenderer-D0Uxhq5I.js","353edead7d651dea"],["assets/webworkerAll-DK1ASG3x.js","fdff66f674c65df2"],["icons/apple-touch-icon.png","9b497fae07b2b88f"],["icons/icon-192.png","a83a7dae009581b1"],["icons/icon-512.png","b51a06c55f3ca0ca"],["icons/icon-maskable-512.png","fbfe55607428c299"],["icons/icon.svg","c8c0202c9d10e9ed"],["index.html","e15d39adc28041db"],["manifest.webmanifest","23dafe58c21d55e1"]];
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
