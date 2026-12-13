/* ParticleX CDN routing. Only public, immutable, explicitly listed GET assets are eligible. */
'use strict';
importScripts('./js/cdn-config.js');

const config = self.CDN_RACE_CONFIG;
const scope = self.registration.scope;
const prefix = 'particlex-cdn:' + encodeURIComponent(scope) + ':';
const cacheName = prefix + config.version;
const meta = scope + '.cdn-pref.json';
const routes = new Map(config.resources.map(item => [item.src, item]));
const known = config.providers.map(provider => provider.id);
let preference;
const cache = caches.open(cacheName).catch(() => null);
const restored = cache.then(async store => {
  const entry = await store?.match(meta);
  if (entry && !preference) {
    const saved = await entry.json();
    if (!preference && valid(saved)) preference = saved;
  }
}).catch(() => {});

function valid(pref) {
  return pref && pref.version === config.version && Array.isArray(pref.chain)
    && pref.chain.length === known.length && new Set(pref.chain).size === known.length
    && pref.chain.every(id => known.includes(id)) && Number.isFinite(pref.ts)
    && pref.ts <= Date.now() && Date.now() - pref.ts < config.prefTTL;
}

self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => {
  const clean = caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith(prefix) && key !== cacheName)
    .map(key => caches.delete(key)))).catch(() => {});
  event.waitUntil(Promise.all([clean, self.clients.claim()]));
});

self.addEventListener('message', event => {
  if (!event.source?.url?.startsWith(scope)) return;
  const data = event.data || {};
  if (data.type === 'PARTICLEX_CDN_CONFIG') {
    // Serve the provider list to the page without downloading cdn-config.js a second time.
    const { enable, version, providers, prefTTL, probeTimeout, probeSamples } = config;
    event.ports[0]?.postMessage({ enable, version, providers, prefTTL, probeTimeout, probeSamples });
  } else if (data.type === 'PARTICLEX_CDN_PREF' && valid(data.pref)) {
    const { version, chain, ts } = data.pref;
    preference = { version, chain, ts };
    const body = JSON.stringify(preference);
    event.waitUntil(cache.then(store => store?.put(meta, new Response(body))).catch(() => {}));
  }
});

// Check the complete response, not only headers. Return the original request URL to the
// browser so relative font paths in a stylesheet resolve against the canonical base.
async function verified(asset, url, timeout) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, {
      mode: 'cors', credentials: 'omit', redirect: 'error',
      integrity: asset.sri, signal: controller.signal
    });
    if (response.status !== 200 || response.type === 'opaque') throw new Error('Bad CDN response');
    const body = await response.arrayBuffer();
    const headers = new Headers();
    for (const key of ['content-type', 'cache-control', 'expires']) {
      if (response.headers.has(key)) headers.set(key, response.headers.get(key));
    }
    return new Response(body, { headers });
  } finally {
    clearTimeout(timer);
  }
}

async function route(request, asset) {
  await restored;
  const isImage = asset.destination === 'image';
  const store = isImage ? null : await cache;
  if (store && request.cache !== 'reload' && request.cache !== 'no-cache') {
    const cached = await store.match(asset.src).catch(() => null);
    if (cached) return cached;
  }
  const order = valid(preference) ? preference.chain : known;
  const candidates = order.filter(id => Object.hasOwn(asset.urls, id));
  // Always include the canonical source among the first two attempts.
  const origin = candidates.findIndex(id => asset.urls[id] === asset.src);
  if (origin > 1) candidates.splice(1, 0, candidates.splice(origin, 1)[0]);
  // Cap the whole retry chain. The native image origin is never cut off at 3s:
  // a slow but valid large cover must not become a broken image.
  const deadline = Date.now() + 2 * config.fetchTimeout;
  for (const id of candidates) {
    const url = asset.urls[id];
    try {
      if (isImage && url === asset.src) {
        // Only the original <img> URL may be opaque. Its normal decode/error fallback still runs.
        return await fetch(request);
      }
      const remaining = deadline - Date.now();
      if (remaining <= 0) continue;
      const response = await verified(asset, url, Math.min(remaining, config.fetchTimeout));
      if (store && !/no-store|private/i.test(response.headers.get('cache-control') || '')) {
        await store.put(asset.src, response.clone()).catch(() => {});
      }
      return response;
    } catch {
      // A timeout, SRI mismatch, HTTP error or failed CORS check advances to the next mirror.
    }
  }
  return Response.error();
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (!config.enable || req.method !== 'GET' || req.cache === 'no-store'
      || req.headers.has('authorization') || req.headers.has('range')) return;
  const asset = routes.get(req.url);
  if (!asset || req.destination !== asset.destination) return;
  if (req.mode === 'cors' && req.credentials === 'include') return;
  if (req.integrity && req.integrity !== asset.sri) return;
  // Chromium can omit the parser's integrity metadata here. verified() still pins all bytes.
  if (asset.destination === 'image' && req.mode !== 'no-cors') return;
  event.respondWith(route(req, asset));
});
