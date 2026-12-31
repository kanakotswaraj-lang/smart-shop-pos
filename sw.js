const CACHE_NAME = 'smartpos-v1';
const STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.json'
];

// Install: അടിസ്ഥാന ഫയലുകൾ കാഷെ ചെയ്യുന്നു
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

// Activate: പഴയ കാഷെ വേർഷനുകൾ മായ്ക്കുന്നു
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// Fetch: Firebase/API ബൈപാസ്, HTML Network-First, മറ്റുള്ളവ Cache-First
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Firebase Auth, Firestore, Google APIs എന്നിവ കാഷെ ചെയ്യരുത്
  const isBypassHost =
    url.hostname.includes('googleapis.com') ||
    url.hostname.includes('gstatic.com') ||
    url.hostname.includes('firebaseapp.com') ||
    url.hostname.includes('wa.me');

  if (isBypassHost || url.protocol === 'myprint:') {
    return;
  }

  // HTML / നാവിഗേഷൻ റിക്വസ്റ്റുകൾക്ക് Network-First (പുതിയ കോഡ് അപ്ഡേറ്റ് കിട്ടാൻ)
  const isHtmlRequest =
    req.mode === 'navigate' ||
    url.pathname.endsWith('/') ||
    url.pathname.endsWith('/index.html');

  if (isHtmlRequest) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
    );
    return;
  }

  // ബാക്കി സ്റ്റാറ്റിക് ഫയലുകൾക്ക് Cache-First
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.status === 200 && url.origin === self.location.origin) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      });
    })
  );
});
