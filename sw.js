// Service worker: keeps a copy of every app file so it opens with no internet.
// Bump VERSION whenever any file changes so phones pick up the new copy.
const VERSION = 'v2';
const CACHE = `workout-tracker-${VERSION}`;
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  'js/app.js', 'js/store.js',
  'js/core/library.js', 'js/core/plan.js', 'js/core/workout.js', 'js/core/swap.js',
  'js/core/timer.js', 'js/core/ics.js', 'js/core/backup.js',
  'js/ui/components.js', 'js/ui/today.js', 'js/ui/workout.js', 'js/ui/plans.js',
  'js/ui/history.js', 'js/ui/settings.js', 'js/ui/calendar.js', 'js/core/progress.js',
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()));
});

// Cache first (works offline), then the network for anything not cached.
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then(hit => hit || fetch(event.request)));
});
