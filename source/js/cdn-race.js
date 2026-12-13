/* Start after initial load. Direct links remain usable without a controller or persistent storage. */
(() => {
  'use strict';
  if (!window.isSecureContext || !('serviceWorker' in navigator) || !document.currentScript) return;
  const scope = new URL('../', document.currentScript.src);
  if (scope.origin !== location.origin) return;
  const sw = new URL('sw.js', scope).href;
  const key = 'cdn-pref' + (scope.pathname === '/' ? '' : ':' + scope.pathname);
  const workers = navigator.serviceWorker;
  let active;
  let config;
  let running;

  function read() {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  }
  function notify(pref) {
    if (pref && active) active.postMessage({ type: 'PARTICLEX_CDN_PREF', pref });
  }
  function fresh(pref) {
    return pref && pref.version === config.version && Array.isArray(pref.chain)
      && pref.chain.length === config.providers.length && new Set(pref.chain).size === pref.chain.length
      && config.providers.every(p => pref.chain.includes(p.id))
      && Number.isFinite(pref.ts) && pref.ts <= Date.now() && Date.now() - pref.ts < config.prefTTL;
  }

  async function sample(provider) {
    const samples = [];
    for (let n = 0; n < config.probeSamples; n++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), config.probeTimeout);
      try {
        const start = performance.now();
        const response = await fetch(provider.probe, {
          method: provider.id === 'eo' || provider.id === 'cf' ? 'HEAD' : 'GET',
          mode: provider.noCors ? 'no-cors' : 'cors', credentials: 'omit', cache: 'no-store',
          redirect: provider.noCors ? 'follow' : 'error', signal: controller.signal
        });
        if (response.ok || (provider.noCors && response.type === 'opaque')) {
          samples.push(performance.now() - start);
        }
      } catch {
        // A failed probe ranks last; don't delay a real page request to retry it.
      } finally {
        clearTimeout(timer);
      }
    }
    if (!samples.length) return Infinity;
    samples.sort((a, b) => a - b);
    return (samples[Math.floor((samples.length - 1) / 2)] + samples[Math.floor(samples.length / 2)]) / 2;
  }

  async function measure() {
    const results = await Promise.all(config.providers.map(async p => ({ id: p.id, rtt: await sample(p) })));
    results.sort((a, b) => a.rtt - b.rtt);
    if (!Number.isFinite(results[0].rtt)) return null;
    const pref = {
      version: config.version, ts: Date.now(),
      chain: results.map(x => x.id), rtt: Math.round(results[0].rtt)
    };
    try { localStorage.setItem(key, JSON.stringify(pref)); } catch {}
    notify(pref);
    return pref;
  }

  function race() {
    if (!running) running = measure().finally(() => { running = null; });
    return running;
  }

  function connect() {
    const worker = workers.controller;
    if (!worker || worker.scriptURL !== sw || worker === active) return;
    active = worker;
    const channel = new MessageChannel();
    const timer = setTimeout(() => channel.port1.close(), 3000);
    channel.port1.onmessage = event => {
      clearTimeout(timer);
      channel.port1.close();
      if (worker !== active || !event.data?.enable) return;
      config = event.data;
      window.cdnRace = { config, read, race, clear() { try { localStorage.removeItem(key); } catch {} } };
      const pref = read();
      if (fresh(pref)) return notify(pref);
      if (navigator.connection?.saveData || !navigator.onLine) return;
      race().catch(() => {});
    };
    worker.postMessage({ type: 'PARTICLEX_CDN_CONFIG' }, [channel.port2]);
  }

  async function start() {
    try {
      const registration = await workers.getRegistration(scope.href);
      if (registration?.scope === scope.href && [registration.active, registration.waiting, registration.installing]
          .some(worker => worker && worker.scriptURL !== sw)) return;
      workers.addEventListener('controllerchange', connect);
      await workers.register(sw, { scope: scope.href, updateViaCache: 'none' });
      connect();
    } catch {
      // Non-secure pages, restricted storage, or registration failures keep direct delivery.
    }
  }

  const schedule = () => {
    if (window.requestIdleCallback) requestIdleCallback(start, { timeout: 2000 });
    else setTimeout(start, 0);
  };
  if (document.readyState === 'complete') schedule();
  else window.addEventListener('load', schedule, { once: true });
})();
