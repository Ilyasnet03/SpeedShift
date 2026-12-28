/*
 * Service worker SpeedShift.
 * - Coquille de l'application en cache : l'appli s'ouvre instantanément, même hors ligne.
 * - Pages : réseau d'abord, puis la dernière version en cache, puis la page hors connexion.
 * - Fichiers de build (/assets/*, noms hachés) : cache d'abord.
 * - Photos et polices : cache puis mise à jour en arrière-plan (limité en nombre).
 * - L'API (données privées, messages, comptes) n'est JAMAIS mise en cache.
 * Changer VERSION invalide les anciens caches.
 */
const VERSION = 'v5';
const SHELL_CACHE = `speedshift-shell-${VERSION}`;
const ASSET_CACHE = `speedshift-assets-${VERSION}`;
const IMAGE_CACHE = `speedshift-images-${VERSION}`;
const FONT_CACHE = `speedshift-fonts-${VERSION}`;
const KNOWN_CACHES = [SHELL_CACHE, ASSET_CACHE, IMAGE_CACHE, FONT_CACHE];
const MAX_IMAGES = 120;
const IMAGE_HOSTS = [self.location.hostname, 'res.cloudinary.com'];
const OFFLINE_URL = '/offline.html';
const SHELL = ['/', OFFLINE_URL, '/offline.js', '/host-redirect.js', '/splash.js', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith('speedshift-') && !KNOWN_CACHES.includes(name)).map((name) => caches.delete(name)));
    if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
    await self.clients.claim();
  })());
});

// La page demande l'activation immédiate d'une nouvelle version (bouton « Mettre à jour »).
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

async function trimCache(name, max) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  if (keys.length > max) await Promise.all(keys.slice(0, keys.length - max).map((key) => cache.delete(key)));
}

async function networkFirstPage(event) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const preloaded = await event.preloadResponse;
    const response = preloaded || await fetch(event.request);
    // Toutes les routes servent la même coquille index.html : on garde la plus récente.
    if (response.ok && response.headers.get('content-type')?.includes('text/html')) cache.put('/', response.clone());
    return response;
  } catch {
    return (await cache.match('/')) || (await cache.match(OFFLINE_URL)) || Response.error();
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

async function staleWhileRevalidate(request, cacheName, max) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const network = fetch(request).then((response) => {
    // Les réponses opaques (images tierces sans CORS) pèsent lourd dans le quota : on les laisse au cache HTTP.
    if (response.ok) {
      cache.put(request, response.clone()).then(() => max && trimCache(cacheName, max));
    }
    return response;
  }).catch(() => cached);
  return cached || network;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // Jamais de cache pour l'API, les fichiers envoyés, le temps réel et les outils de mesure.
  const isApi = url.pathname.startsWith('/api/') || url.pathname.startsWith('/share/');
  const isTracking = /google-analytics\.com|googletagmanager\.com/.test(url.hostname);
  if (isApi || isTracking) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstPage(event));
    return;
  }

  if (url.origin === self.location.origin && SHELL.includes(url.pathname) && url.pathname !== '/') {
    event.respondWith(staleWhileRevalidate(request, SHELL_CACHE));
    return;
  }

  if (url.origin === self.location.origin && url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(request, ASSET_CACHE));
    return;
  }

  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(staleWhileRevalidate(request, FONT_CACHE, 30));
    return;
  }

  // Seules les photos du site, de Cloudinary et de l'API passent par le cache : ce sont les origines autorisées
  // par la politique de sécurité (connect-src) ; les autres images se chargent normalement.
  if (request.destination === 'image' && IMAGE_HOSTS.includes(url.hostname) && !url.pathname.startsWith('/uploads/private')) {
    event.respondWith(staleWhileRevalidate(request, IMAGE_CACHE, MAX_IMAGES));
  }
});

// Nouveau message envoyé par le serveur (contenu chiffré, déchiffré par le navigateur).
self.addEventListener('push', (event) => {
  let message;
  try {
    message = event.data.json();
  } catch {
    return;
  }
  event.waitUntil((async () => {
    // Pages à l'écran seulement : recharger une conversation masquée marquerait le message comme lu.
    const visible = (await self.clients.matchAll({ type: 'window' })).filter((client) => client.visibilityState === 'visible');
    visible.forEach((client) => client.postMessage({ type: 'NEW_MESSAGE' }));
    // Site à l'écran : la carte de l'application suffit. Safari exige une notification à chaque envoi.
    const subscription = await self.registration.pushManager.getSubscription();
    const isApple = subscription ? new URL(subscription.endpoint).hostname.endsWith('.push.apple.com') : false;
    if (!isApple && visible.length > 0) return;
    await self.registration.showNotification(message.title, {
      body: message.body,
      icon: '/icons/icon-192.png',
      lang: message.lang,
      dir: message.lang === 'ar' ? 'rtl' : 'auto',
      // Une seule notification par conversation, qui sonne à chaque nouveau message.
      tag: `speedshift-message-${message.conversationId}`,
      renotify: true,
      data: { url: message.url }
    });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = event.notification.data?.url || '/messages';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      const existing = clients.find((client) => 'focus' in client);
      if (existing) {
        existing.navigate(target);
        return existing.focus();
      }
      return self.clients.openWindow(target);
    })
  );
});
