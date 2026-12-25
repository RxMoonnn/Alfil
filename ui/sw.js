// Funciona sin conexión cuando la app se sirve como web (PWA). En la app de escritorio no se usa.
const CACHE = 'alfil-v28';
const FILES = ['./', 'index.html', 'css/app.css', 'css/reviewtools.css', 'css/collection.css', 'css/calibration.css', 'css/challenge.css', 'js/reviewtools.js', 'js/collection.js', 'js/calibration.js', 'js/official.js', 'js/challenge.js', 'js/update.js', 'css/pieces.css', 'js/icons.js', 'js/chess.js', 'js/book.js', 'js/data.js', 'js/tactics.js', 'js/play.js', 'js/openings.js', 'js/train.js', 'js/stats.js', 'js/home.js', 'js/complicado.js', 'js/classify.js', 'js/reviewmodel.js', 'js/engine.js', 'js/board.js', 'js/app.js', 'engine/stockfish.js', 'engine/stockfish.wasm', 'icon.svg', 'manifest.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('alfil-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || !u.href.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
});

