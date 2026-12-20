import 'leaflet/dist/leaflet.css';
import '../styles/styles.css';

import App from './pages/app.js';
import NotificationHelper from './utils/notification-helper.js';

document.addEventListener('DOMContentLoaded', async () => {
  const app = new App({
    content: document.querySelector('#main-content'),
    drawerButton: document.querySelector('#drawer-button'),
    navigationDrawer: document.querySelector('#navigation-drawer'),
  });

  const skipLink = document.querySelector('.skip-to-content');
  if (skipLink) {
    skipLink.addEventListener('click', (event) => {
      event.preventDefault();
      const mainContent = document.querySelector('#main-content');
      if (mainContent) {
        mainContent.setAttribute('tabindex', '-1');
        mainContent.focus();
        mainContent.scrollIntoView({ behavior: 'smooth' });
      }
    });
  }

  if ('serviceWorker' in navigator) {
    NotificationHelper.registerServiceWorker().catch((error) => {
      console.warn('Registrasi Service Worker gagal:', error);
    });

    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event.data?.type === 'NAVIGATE_TO' && event.data?.hash) {
        window.location.hash = event.data.hash;
      }
    });
  }

  await app.renderPage();

  window.addEventListener('hashchange', async () => {
    await app.renderPage();
  });
});
