import routes from '../routes/routes.js';
import { getActiveRoute } from '../routes/url-parser.js';
import AuthModel from '../data/auth-model.js';
import NotificationHelper from '../utils/notification-helper.js';
import SyncManager from '../utils/sync-manager.js';
import logoutIcon from '@/assets/icons/logout.svg?raw';
import bellIcon from '@/assets/icons/bell.svg?raw';
import bellOffIcon from '@/assets/icons/bell-off.svg?raw';
import downloadIcon from '@/assets/icons/download.svg?raw';

class App {
  #content = null;
  #drawerButton = null;
  #navigationDrawer = null;
  #currentPage = null;
  #isPushSubscribed = false;
  #toastTimer = null;
  #deferredInstallPrompt = null;

  constructor({ navigationDrawer, drawerButton, content }) {
    this.#content = content;
    this.#drawerButton = drawerButton;
    this.#navigationDrawer = navigationDrawer;

    this.#setupDrawer();
    this.#setupPwaInstallPrompt();
    this.#setupNetworkStatusIndicator();
    this.#runAutoSync();
  }

  #setupDrawer() {
    const overlay = document.querySelector('#drawer-overlay');

    const toggleDrawer = () => {
      const isOpen = this.#navigationDrawer.classList.toggle('open');
      if (overlay) {
        overlay.classList.toggle('open', isOpen);
      }
      this.#drawerButton.setAttribute('aria-expanded', String(isOpen));
      this.#drawerButton.setAttribute(
        'aria-label',
        isOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'
      );

      if (isOpen) {
        const firstLink = this.#navigationDrawer.querySelector('a, button');
        if (firstLink) {
          firstLink.focus();
        }
      }
    };

    const closeDrawer = () => {
      const wasOpen = this.#navigationDrawer.classList.contains('open');
      this.#navigationDrawer.classList.remove('open');
      if (overlay) {
        overlay.classList.remove('open');
      }
      this.#drawerButton.setAttribute('aria-expanded', 'false');
      this.#drawerButton.setAttribute('aria-label', 'Buka menu navigasi');

      if (wasOpen) {
        this.#drawerButton.focus();
      }
    };

    this.#drawerButton.addEventListener('click', (event) => {
      event.stopPropagation();
      toggleDrawer();
    });

    if (overlay) {
      overlay.addEventListener('click', (event) => {
        event.stopPropagation();
        closeDrawer();
      });
    }

    document.addEventListener('click', (event) => {
      if (
        !this.#navigationDrawer.contains(event.target) &&
        !this.#drawerButton.contains(event.target)
      ) {
        closeDrawer();
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && this.#navigationDrawer.classList.contains('open')) {
        closeDrawer();
      }
    });

    this.#navigationDrawer.addEventListener('click', (event) => {
      const clickedEl = event.target.closest('a, button');
      if (clickedEl) {
        closeDrawer();
      }
    });
  }

  #updateNavigation() {
    const navList = document.querySelector('#nav-list');
    const brandLink = document.querySelector('.brand-name');
    if (!navList) return;

    const isAuthenticated = AuthModel.isAuthenticated();
    const activeRoute = getActiveRoute();

    if (brandLink) {
      brandLink.setAttribute('href', isAuthenticated ? '#/' : '#/login');
    }

    if (isAuthenticated) {
      const user = AuthModel.getUser();
      const userName = user?.name ? ` (${user.name})` : '';

      navList.innerHTML = `
        <li><a href="#/" class="${activeRoute === '/' ? 'active' : ''}">Beranda</a></li>
        <li><a href="#/saved" class="${activeRoute === '/saved' ? 'active' : ''}">Tersimpan</a></li>
        <li><a href="#/about" class="${activeRoute === '/about' ? 'active' : ''}">About</a></li>
        <li>
          <button
            id="push-toggle-button"
            class="nav-push-btn ${this.#isPushSubscribed ? 'is-subscribed' : ''}"
            type="button"
            aria-pressed="${String(this.#isPushSubscribed)}"
            title="${this.#isPushSubscribed ? 'Nonaktifkan Push Notification' : 'Aktifkan Push Notification'}"
          >
            ${this.#isPushSubscribed ? bellIcon : bellOffIcon}
            <span class="nav-push-label">${this.#isPushSubscribed ? 'Notifikasi Aktif' : 'Aktifkan Notifikasi'}</span>
          </button>
        </li>
        <li>
          <button id="logout-button" class="nav-logout-btn" type="button" title="Logout${userName}" aria-label="Logout">
            ${logoutIcon}
          </button>
        </li>
      `;

      this.#setupPushNotificationToggle();

      const logoutBtn = navList.querySelector('#logout-button');
      if (logoutBtn) {
        logoutBtn.addEventListener('click', () => {
          AuthModel.logout();
          NotificationHelper.clearSyncState();
          this.#isPushSubscribed = false;
          this.#updateNavigation();
          window.location.hash = '#/login';
        });
      }
    } else {
      navList.innerHTML = `
        <li><a href="#/login" class="${activeRoute === '/login' ? 'active' : ''}">Login</a></li>
        <li><a href="#/register" class="${activeRoute === '/register' ? 'active' : ''}">Register</a></li>
      `;
    }
  }

  #setupPwaInstallPrompt() {
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      this.#deferredInstallPrompt = event;
      this.#renderFloatingInstallButton();
    });

    window.addEventListener('appinstalled', () => {
      this.#deferredInstallPrompt = null;
      this.#renderFloatingInstallButton();
      this.#showToast('Submission App berhasil diinstal ke perangkat Anda!', 'success');
    });
  }

  #renderFloatingInstallButton() {
    let installBtn = document.querySelector('#install-app-button');

    if (!this.#deferredInstallPrompt) {
      if (installBtn) {
        installBtn.remove();
      }
      return;
    }

    if (!installBtn) {
      installBtn = document.createElement('button');
      installBtn.id = 'install-app-button';
      installBtn.className = 'floating-install-btn';
      installBtn.type = 'button';
      installBtn.setAttribute('aria-label', 'Install App');
      installBtn.innerHTML = `
        ${downloadIcon}
        <span class="floating-install-label" aria-hidden="true">Install App</span>
      `;
      document.body.appendChild(installBtn);

      installBtn.addEventListener('click', async () => {
        if (!this.#deferredInstallPrompt) return;
        installBtn.disabled = true;

        try {
          await this.#deferredInstallPrompt.prompt();
          const { outcome } = await this.#deferredInstallPrompt.userChoice;
          if (outcome === 'accepted') {
            this.#showToast('Menginstal aplikasi...', 'info');
          }
        } catch (error) {
          console.warn('Gagal menampilkan dialog instalasi PWA:', error);
        } finally {
          this.#deferredInstallPrompt = null;
          this.#renderFloatingInstallButton();
        }
      });
    }
  }

  #setupNetworkStatusIndicator() {
    const updateBanner = () => {
      let banner = document.querySelector('#offline-status-banner');
      if (!navigator.onLine) {
        if (!banner) {
          banner = document.createElement('div');
          banner.id = 'offline-status-banner';
          banner.className = 'offline-banner';
          banner.setAttribute('role', 'status');
          banner.setAttribute('aria-live', 'polite');
          banner.textContent =
            'Anda sedang offline — menampilkan tampilan aplikasi dan data cerita dari cache.';
          const header = document.querySelector('.app-header');
          if (header && header.parentNode) {
            header.parentNode.insertBefore(banner, header.nextSibling);
          }
        }
        banner.classList.remove('hidden');
      } else if (banner) {
        banner.classList.add('hidden');
      }
    };

    updateBanner();

    window.addEventListener('offline', () => {
      updateBanner();
      this.#showToast('Koneksi terputus. Beralih ke mode offline.', 'info');
    });

    window.addEventListener('online', () => {
      updateBanner();
      this.#showToast('Koneksi internet kembali terhubung.', 'success');
      this.#runAutoSync();
    });
  }

  async #runAutoSync() {
    if (!navigator.onLine || !AuthModel.isAuthenticated()) return;

    try {
      const result = await SyncManager.syncPendingStories();
      if (result.synced > 0) {
        this.#showToast(
          `${result.synced} cerita synced`,
          'success'
        );
      } else if (result.failed > 0) {
        this.#showToast(
          `${result.failed} cerita synced gagal. Cek menu Tersimpan.`,
          'danger'
        );
      }
    } catch (error) {
      console.warn('Auto-sync cerita offline gagal:', error);
    }
  }

  #renderPushButtonState(button, isSubscribed, isLoading = false) {
    if (!button) return;

    this.#isPushSubscribed = isSubscribed;
    button.disabled = isLoading;
    button.setAttribute('aria-pressed', String(isSubscribed));
    button.classList.toggle('is-subscribed', isSubscribed);
    button.classList.toggle('is-loading', isLoading);

    if (isLoading) {
      button.setAttribute('title', 'Memproses langganan notifikasi...');
      button.innerHTML = `
        <span class="btn-spinner" aria-hidden="true"></span>
        <span class="nav-push-label">Memproses...</span>
      `;
      return;
    }

    button.setAttribute(
      'title',
      isSubscribed ? 'Nonaktifkan Push Notification' : 'Aktifkan Push Notification'
    );
    button.innerHTML = `
      ${isSubscribed ? bellIcon : bellOffIcon}
      <span class="nav-push-label">${isSubscribed ? 'Notifikasi Aktif' : 'Aktifkan Notifikasi'}</span>
    `;
  }

  async #setupPushNotificationToggle() {
    const pushBtn = document.querySelector('#push-toggle-button');
    if (!pushBtn) return;

    if (!NotificationHelper.isSupported()) {
      pushBtn.disabled = true;
      pushBtn.setAttribute('title', 'Browser tidak mendukung Push Notification');
      pushBtn.innerHTML = `
        ${bellOffIcon}
        <span class="nav-push-label">Notifikasi Tidak Didukung</span>
      `;
      return;
    }

    const subscribed = await NotificationHelper.isSubscribed();
    const currentBtn = document.querySelector('#push-toggle-button');
    if (!currentBtn) return;
    this.#renderPushButtonState(currentBtn, subscribed);

    currentBtn.addEventListener('click', async () => {
      const wasSubscribed = this.#isPushSubscribed;
      this.#renderPushButtonState(currentBtn, wasSubscribed, true);

      try {
        if (wasSubscribed) {
          await NotificationHelper.unsubscribe();
          this.#renderPushButtonState(currentBtn, false, false);
          this.#showToast('Push notification berhasil dinonaktifkan.', 'info');
        } else {
          await NotificationHelper.subscribe();
          this.#renderPushButtonState(currentBtn, true, false);
          this.#showToast('Berhasil berlangganan push notification!', 'success');
        }
      } catch (error) {
        console.error('Gagal mengubah status push notification:', error);
        const latestSubscribed = await NotificationHelper.isSubscribed();
        this.#renderPushButtonState(currentBtn, latestSubscribed, false);
        this.#showToast(
          error.message || 'Gagal memperbarui status langganan notifikasi.',
          'danger'
        );
      }
    });
  }

  #showToast(message, variant = 'info') {
    let toast = document.querySelector('#app-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'app-toast';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      document.body.appendChild(toast);
    }

    toast.className = `app-toast app-toast-${variant} show`;
    toast.textContent = message;

    clearTimeout(this.#toastTimer);
    this.#toastTimer = setTimeout(() => {
      toast.classList.remove('show');
    }, 3500);
  }

  async renderPage() {
    if (this.#navigationDrawer) {
      this.#navigationDrawer.classList.remove('open');
    }
    if (this.#drawerButton) {
      this.#drawerButton.setAttribute('aria-expanded', 'false');
      this.#drawerButton.setAttribute('aria-label', 'Buka menu navigasi');
    }
    const overlay = document.querySelector('#drawer-overlay');
    if (overlay) {
      overlay.classList.remove('open');
    }

    const isAuthenticated = AuthModel.isAuthenticated();
    const url = getActiveRoute();

    if (!isAuthenticated && url !== '/login' && url !== '/register') {
      window.location.hash = '#/login';
      return;
    }

    if (isAuthenticated && (url === '/login' || url === '/register')) {
      window.location.hash = '#/';
      return;
    }

    const page = routes[url] || (isAuthenticated ? routes['/'] : routes['/login']);

    this.#updateNavigation();

    if (document.startViewTransition) {
      const transition = document.startViewTransition(async () => {
        await this.#renderPageContent(page);
      });
      await transition.finished;
    } else {
      await this.#renderWithFallbackTransition(page);
    }
  }

  async #renderPageContent(page) {
    if (this.#currentPage && typeof this.#currentPage.destroy === 'function') {
      try {
        this.#currentPage.destroy();
      } catch (error) {
        console.warn('Error during page destroy:', error);
      }
    }
    this.#currentPage = page;
    this.#content.innerHTML = await page.render();
    if (typeof page.afterRender === 'function') {
      await page.afterRender();
    }
  }

  async #renderWithFallbackTransition(page) {
    this.#content.classList.add('page-transition-exit');
    await new Promise((resolve) => setTimeout(resolve, 150));

    await this.#renderPageContent(page);

    this.#content.classList.remove('page-transition-exit');
    this.#content.classList.add('page-transition-enter');

    setTimeout(() => {
      this.#content.classList.remove('page-transition-enter');
    }, 250);
  }
}

export default App;
