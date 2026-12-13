// Service worker minimal : rend l'application installable. Aucun cache de données métier (pas de mode hors ligne dans le MVP).
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', () => {})
