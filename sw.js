/* Tageseinsatzplan – Offline-Speicher
   Bei jeder neuen Version VERSION ändern, dann holen sich alle iPads die neue Fassung. */
const VERSION = 'v15.1';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'];
// Lesebibliotheken für den Import vorab sichern (Excel/PDF funktionieren dann auch offline).
const LIBS = [
  'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
  'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js',
  'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js'
];
const CORE_CACHE = 'core-' + VERSION;
const LIB_CACHE = 'libs-v1';

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    await (await caches.open(CORE_CACHE)).addAll(CORE);
    const libs = await caches.open(LIB_CACHE);
    await Promise.allSettled(LIBS.map(async url => { if (!(await libs.match(url))) await libs.add(url); }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('core-') && key !== CORE_CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

async function networkFirst(request) {
  const cache = await caches.open(CORE_CACHE);
  try {
    const response = await Promise.race([
      fetch(request, { cache: 'no-cache' }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 4000))
    ]);
    if (response.ok) cache.put('./index.html', response.clone());
    return response;
  } catch (e) {
    return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok || response.type === 'opaque') cache.put(request, response.clone());
  return response;
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (request.mode === 'navigate' && url.origin === location.origin) {
    // Seite immer zuerst aus dem Netz (Updates), offline aus dem Speicher.
    event.respondWith(networkFirst(request));
  } else if (url.origin === location.origin) {
    event.respondWith(cacheFirst(request, CORE_CACHE));
  } else if (url.protocol === 'https:') {
    // Bibliotheken und Sprachdaten für Import/Texterkennung nach erster Nutzung offline verfügbar.
    event.respondWith(cacheFirst(request, LIB_CACHE));
  }
});
