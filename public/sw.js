/*
 * Knowledge Archive service worker — the PWA install/offline layer.
 *
 * Installability: Chrome requires a registered service worker with a
 * fetch handler before it will offer "Install app"; this file is that
 * handler, and it doubles as the offline cache.
 *
 * Strategy: stale-while-revalidate for every same-origin GET — the
 * archive paints instantly from cache while a fresh copy refreshes
 * behind it, so a pushed site update appears on the next load without
 * ever blocking a first render. Everything same-origin is cached on
 * demand (hash-named _next chunks, fonts, sounds, ROMs, the game
 * runtime), so the whole archive — Games room included — works offline
 * after one visit.
 *
 * Deliberately bypassed:
 *   - cross-origin requests (the link rows' Google Drive / onion targets)
 *   - video/audio: the background boulder loop issues Range requests,
 *     which a full-response cache would break — it streams untouched
 *   - APKs and EXEs (the binaries the visitor
 *     explicitly downloads from the poster / My Apps cards — not assets
 *     to cache)
 *   - /app-update.json (the Android shell's own update manifest)
 */
const CACHE = 'knowledge-archive-v3';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(Promise.all([
    self.clients.claim(),
    caches.keys().then((keys) => Promise.all(
      keys
        .filter((key) => key.startsWith('knowledge-archive-') && key !== CACHE)
        .map((key) => caches.delete(key)),
    )),
  ]));
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (req.destination === 'video' || req.destination === 'audio') return;
  if (/\.(apk|exe)$/.test(url.pathname)) return;
  if (url.pathname === '/app-update.json') return;

  event.respondWith(
    caches.open(CACHE).then((cache) =>
      cache.match(req).then((hit) => {
        const refresh = fetch(req)
          .then(async (res) => {
            if (res.status === 200 && res.type === 'basic') {
              try {
                await cache.put(req, res.clone());
              } catch {
                // Storage may be full or unavailable; keep serving the response.
              }
            }
            return res;
          })
          .catch(() => hit);
        event.waitUntil(refresh.then(() => undefined));
        return hit || refresh;
      })
    )
  );
});
