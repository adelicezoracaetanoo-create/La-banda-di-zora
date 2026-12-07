// La Banda di Zora - service worker semplice.
// Salva solo il guscio dell'app (pagina, manifest, icone). Video, foto e canzoni restano in rete.
const CACHE = 'banda-di-zora-v20';
// Cartella in cui vive il sito (es. /La-banda-di-zora/): i percorsi partono da qui, non dalla radice.
const BASE = new URL('./', self.location).pathname;
const HOME = BASE + 'index.html';
const SHELL = [BASE, HOME, BASE + 'manifest.webmanifest', BASE + 'icon-192.png', BASE + 'icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // Pagine: prima la rete (cosi' gli aggiornamenti arrivano), se manca la rete usa la copia salvata.
  // Ogni pagina si salva con il suo nome: Mangiando con Zora o il Cestello non prendono il posto della Banda.
  if (req.mode === 'navigate') {
    const isHome = url.pathname === BASE || url.pathname === HOME;
    const key = isHome ? HOME : url.pathname;
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(key, copy)); }
          return res;
        })
        .catch(() => caches.match(key).then((hit) => hit || caches.match(HOME)))
    );
    return;
  }

  // Manifest e icone: copia salvata, poi rete.
  if (SHELL.includes(url.pathname)) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
  }
  // Tutto il resto (video, foto, canzoni) passa direttamente dalla rete.
});
