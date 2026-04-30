const STATIC_CACHE = 'static-v2';
const DYNAMIC_CACHE = 'dynamic-v2';

// Arquivos essenciais (App Shell)
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/img/cloudy-day.png',
  'https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.1/font/bootstrap-icons.css'
];

// Instalação (cache inicial)
self.addEventListener('install', event => {
  console.log('[SW] Instalando...');
  
  event.waitUntil(
    caches.open(STATIC_CACHE).then(cache => {
      return cache.addAll(STATIC_ASSETS);
    })
  );

  self.skipWaiting();
});

// Ativação (limpa caches antigos)
self.addEventListener('activate', event => {
  console.log('[SW] Ativado');

  event.waitUntil(
    caches.keys().then(keys => {
      return Promise.all(
        keys
          .filter(key => key !== STATIC_CACHE && key !== DYNAMIC_CACHE)
          .map(key => caches.delete(key))
      );
    })
  );

  self.clients.claim();
});

// Fetch (intercepta requisições)
self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);

  // 🔥 API (sempre pega online primeiro)
  if (url.origin.includes('openweathermap.org')) {
    event.respondWith(networkFirst(req));
    return;
  }

  // 🎨 CDN (ícones, etc)
  if (url.origin.includes('cdn.jsdelivr.net')) {
    event.respondWith(staleWhileRevalidate(req));
    return;
  }

  // 🧠 App (HTML, CSS, JS)
  event.respondWith(staleWhileRevalidate(req));
});


// =======================
// Estratégias de Cache
// =======================

// 🌐 Network First (API)
async function networkFirst(req) {
  try {
    const fresh = await fetch(req);
    const cache = await caches.open(DYNAMIC_CACHE);
    cache.put(req, fresh.clone());
    return fresh;
  } catch (err) {
    const cached = await caches.match(req);
    return cached || new Response(JSON.stringify({ error: 'Offline' }), {
      headers: { 'Content-Type': 'application/json' }
    });
  }
}

// ⚡ Stale While Revalidate
async function staleWhileRevalidate(req) {
  const cache = await caches.open(DYNAMIC_CACHE);
  const cached = await cache.match(req);

  const fetchPromise = fetch(req)
    .then(networkRes => {
      cache.put(req, networkRes.clone());
      return networkRes;
    })
    .catch(() => cached);

  return cached || fetchPromise;
}