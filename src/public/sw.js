self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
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
  const icon = rawOptions.icon || payload.icon || '/images/logo.png';
  const badge = rawOptions.badge || '/favicon.png';

  const actions = Array.isArray(rawOptions.actions) && rawOptions.actions.length > 0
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
      console.warn('[SW] Gagal menampilkan notifikasi :', err);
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
  const targetUrl = new URL(`/${targetHash}`, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(async (clientList) => {
        for (const client of clientList) {
          if (client.url.startsWith(self.location.origin)) {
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
