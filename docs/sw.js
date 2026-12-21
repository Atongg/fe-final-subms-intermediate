  const CACHE_VERSION = 'v1';
  const APP_SHELL_CACHE = `submission-app-shell-${CACHE_VERSION}`;
  const RUNTIME_STATIC_CACHE = `submission-static-${CACHE_VERSION}`;
  const API_DATA_CACHE = `submission-api-data-${CACHE_VERSION}`;
  const MEDIA_IMAGE_CACHE = `submission-media-images-${CACHE_VERSION}`;

  const VALID_CACHES = [
    APP_SHELL_CACHE,
    RUNTIME_STATIC_CACHE,
    API_DATA_CACHE,
    MEDIA_IMAGE_CACHE,
  ];

  const SCOPE_URL = new URL('./', self.location.href).href;
  const INDEX_URL = new URL('./index.html', self.location.href).href;

  const PRECACHE_ASSETS = [
  "./",
  "./index.html",
  "./app.webmanifest",
  "./assets/index-DVsVEO1V.js",
  "./assets/index-xUSEkuib.css",
  "./favicon.png",
  "./images/icon-192x192.png",
  "./images/icon-512x512.png",
  "./images/icon-maskable-192x192.png",
  "./images/icon-maskable-512x512.png",
  "./images/logo.png"
];

  const STORY_API_ORIGIN = 'https://story-api.dicoding.dev';
  const MAX_IMAGE_CACHE_ENTRIES = 120;

  async function trimCache(cacheName, maxEntries) {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length <= maxEntries) return;

    const deleteCount = keys.length - maxEntries;
    await Promise.all(keys.slice(0, deleteCount).map((key) => cache.delete(key)));
  }

  self.addEventListener('install', (event) => {
    event.waitUntil(
      caches.open(APP_SHELL_CACHE).then(async (cache) => {
        await Promise.allSettled(
          PRECACHE_ASSETS.map(async (assetUrl) => {
            try {
              const resolvedUrl = new URL(assetUrl, self.location.href).href;
              const response = await fetch(resolvedUrl, { cache: 'reload' });
              if (response.ok) {
                await cache.put(resolvedUrl, response);
              }
            } catch (error) {
              console.warn('[SW] Gagal precache asset:', assetUrl, error);
            }
          })
        );
      })
    );
    self.skipWaiting();
  });

  self.addEventListener('activate', (event) => {
    event.waitUntil(
      caches
        .keys()
        .then((cacheNames) =>
          Promise.all(
            cacheNames
              .filter((name) => !VALID_CACHES.includes(name))
              .map((name) => caches.delete(name))
          )
        )
        .then(() => self.clients.claim())
    );
  });

  async function handleNavigationRequest(request) {
    const cache = await caches.open(APP_SHELL_CACHE);

    try {
      const networkResponse = await fetch(request);
      if (networkResponse && networkResponse.ok) {
        cache.put(INDEX_URL, networkResponse.clone());
      }
      return networkResponse;
    } catch {
      const cachedIndex =
        (await cache.match(INDEX_URL)) ||
        (await cache.match(SCOPE_URL)) ||
        (await caches.match(INDEX_URL));

      if (cachedIndex) {
        return cachedIndex;
      }

      return new Response(
        '<!DOCTYPE html><html lang="id"><body><h1>Anda sedang offline</h1><p>Halaman belum tersedia di cache.</p></body></html>',
        {
          status: 503,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        }
      );
    }
  }

  async function findStoryFromCachedList(storyId) {
    const cache = await caches.open(API_DATA_CACHE);
    const requests = await cache.keys();

    for (const req of requests) {
      if (req.url.includes('/v1/stories') && !req.url.includes(`/v1/stories/${storyId}`)) {
        const cachedResp = await cache.match(req);
        if (!cachedResp) continue;
        try {
          const json = await cachedResp.clone().json();
          const list = json.listStory || json.data || [];
          const matched = list.find((item) => item.id === storyId);
          if (matched) {
            return new Response(
              JSON.stringify({
                error: false,
                message: 'Story fetched from offline cache',
                story: matched,
              }),
              {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
              }
            );
          }
        } catch {
          // Lanjut ke entry cache lain
        }
      }
    }

    return null;
  }

  async function handleApiDataRequest(request) {
    const cache = await caches.open(API_DATA_CACHE);

    try {
      const networkResponse = await fetch(request);
      if (networkResponse && networkResponse.ok) {
        await cache.put(request.url, networkResponse.clone());
      }
      return networkResponse;
    } catch {
      const cachedResponse = await cache.match(request.url);
      if (cachedResponse) {
        return cachedResponse;
      }

      const url = new URL(request.url);
      const detailMatch = url.pathname.match(/^\/v1\/stories\/([^/]+)$/);
      if (detailMatch) {
        const fallbackDetail = await findStoryFromCachedList(decodeURIComponent(detailMatch[1]));
        if (fallbackDetail) {
          return fallbackDetail;
        }
      }

      return new Response(
        JSON.stringify({
          error: true,
          message: 'Anda sedang offline dan data cerita belum tersedia di cache.',
        }),
        {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    }
  }

  async function handleMediaImageRequest(request) {
    const cache = await caches.open(MEDIA_IMAGE_CACHE);
    const cachedResponse = await cache.match(request);

    if (cachedResponse) {
      return cachedResponse;
    }

    try {
      const networkResponse = await fetch(request);
      if (networkResponse && (networkResponse.ok || networkResponse.type === 'opaque')) {
        await cache.put(request, networkResponse.clone());
        trimCache(MEDIA_IMAGE_CACHE, MAX_IMAGE_CACHE_ENTRIES).catch(() => { });
      }
      return networkResponse;
    } catch {
      return Response.error();
    }
  }

  async function handleSameOriginStaticRequest(request) {
    const appShellMatch = await caches.match(request, { cacheName: APP_SHELL_CACHE });
    if (appShellMatch) {
      fetch(request)
        .then(async (networkResponse) => {
          if (networkResponse && networkResponse.ok) {
            const shellCache = await caches.open(APP_SHELL_CACHE);
            await shellCache.put(request, networkResponse);
          }
        })
        .catch(() => { });
      return appShellMatch;
    }

    const runtimeCache = await caches.open(RUNTIME_STATIC_CACHE);
    const cachedResponse = await runtimeCache.match(request);

    const networkPromise = fetch(request)
      .then(async (networkResponse) => {
        if (networkResponse && networkResponse.ok) {
          await runtimeCache.put(request, networkResponse.clone());
        }
        return networkResponse;
      })
      .catch(() => null);

    if (cachedResponse) {
      return cachedResponse;
    }

    const networkResponse = await networkPromise;
    if (networkResponse) {
      return networkResponse;
    }

    return Response.error();
  }

  self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

    if (request.mode === 'navigate') {
      event.respondWith(handleNavigationRequest(request));
      return;
    }

    if (url.origin === STORY_API_ORIGIN && url.pathname.startsWith('/v1/stories')) {
      event.respondWith(handleApiDataRequest(request));
      return;
    }

    if (
      (url.origin === STORY_API_ORIGIN && url.pathname.startsWith('/images/')) ||
      (url.origin !== self.location.origin && request.destination === 'image')
    ) {
      event.respondWith(handleMediaImageRequest(request));
      return;
    }

    if (url.origin === self.location.origin) {
      event.respondWith(handleSameOriginStaticRequest(request));
    }
  });

  function parsePushPayload(event) {
    if (!event.data) {
      return {
        title: 'Cerita Baru',
        options: {
          body: 'Ada cerita baru yang baru saja dibagikan.',
        },
      };
    }

    try {
      return event.data.json();
    } catch {
      return {
        title: 'Cerita Baru',
        options: {
          body: event.data.text() || 'Ada cerita baru yang baru saja dibagikan.',
        },
      };
    }
  }

  self.addEventListener('push', (event) => {
    const payload = parsePushPayload(event);
    const rawOptions = payload.options || {};
    const rawData = rawOptions.data || payload.data || {};
    const storyId = rawData.id || null;
    const targetHash = storyId ? `#/stories/${storyId}` : '#/';

    const title = payload.title || 'Story berhasil dibuat';
    const body =
      rawOptions.body ||
      payload.body ||
      'Anda telah membuat story baru.';
    const icon =
      rawOptions.icon ||
      payload.icon ||
      new URL('./images/icon-192x192.png', self.location.href).href;
    const badge =
      rawOptions.badge || new URL('./favicon.png', self.location.href).href;

    const actions =
      Array.isArray(rawOptions.actions) && rawOptions.actions.length > 0
        ? rawOptions.actions
        : [
          {
            action: storyId ? 'open-detail' : 'open-home',
            title: storyId ? 'Lihat Detail' : 'Buka Beranda',
          },
        ];

    const notificationOptions = {
      ...rawOptions,
      body,
      icon,
      badge,
      tag: rawOptions.tag || (storyId ? `story-${storyId}` : 'story-notification'),
      renotify: true,
      data: {
        ...rawData,
        id: storyId,
        hash: targetHash,
      },
      actions,
    };

    console.info('[SW] Push event diterima:', { title, storyId, payload });

    event.waitUntil(
      self.registration.showNotification(title, notificationOptions).catch((err) => {
        console.warn(
          '[SW] Gagal menampilkan notifikasi dengan opsi lengkap, mencoba fallback:',
          err
        );
        return self.registration.showNotification(title, {
          body,
          icon,
          badge,
          data: notificationOptions.data,
        });
      })
    );
  });

  self.addEventListener('notificationclick', (event) => {
    event.notification.close();

    const notificationData = event.notification.data || {};
    const storyId = notificationData.id;
    const targetHash = notificationData.hash || (storyId ? `#/stories/${storyId}` : '#/');
    const targetUrl = new URL(`./${targetHash}`, self.location.href).href;

    event.waitUntil(
      self.clients
        .matchAll({ type: 'window', includeUncontrolled: true })
        .then(async (clientList) => {
          for (const client of clientList) {
            if (client.url.startsWith(SCOPE_URL)) {
              if ('focus' in client) {
                await client.focus();
              }
              client.postMessage({
                type: 'NAVIGATE_TO',
                hash: targetHash,
              });
              return;
            }
          }

          if (self.clients.openWindow) {
            await self.clients.openWindow(targetUrl);
          }
        })
    );
  });
