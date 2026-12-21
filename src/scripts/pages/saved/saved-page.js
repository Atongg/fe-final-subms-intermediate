import SavedPresenter from './saved-presenter.js';
import SavedStoryModel from '../../data/saved-story-model.js';
import OfflineStoryModel from '../../data/offline-story-model.js';
import SyncManager from '../../utils/sync-manager.js';
import searchIcon from '@/assets/icons/search.svg?raw';
import chevronDownIcon from '@/assets/icons/chevron-down.svg?raw';
import trashIcon from '@/assets/icons/trash.svg?raw';
import refreshIcon from '@/assets/icons/refresh-cw.svg?raw';
import plusIcon from '@/assets/icons/plus.svg?raw';

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDate(dateString) {
  if (!dateString) return 'Waktu tidak diketahui';
  try {
    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) return dateString;
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return dateString;
  }
}

export default class SavedPage {
  #presenter = null;
  #objectUrls = [];
  #onStoriesSynced = () => {
    if (this.#presenter) {
      this.#presenter.refreshData();
    }
  };

  async render() {
    return `
      <section class="saved-section" aria-label="Halaman Cerita Tersimpan dan Antrean Offline">
        <div class="container py-4">
          <header class="home-header">
            <div class="home-header-content">
              <h1 class="page-title">Cerita Tersimpan &amp; Offline</h1>
              <p class="page-subtitle">
                Kelola cerita favorit yang tersimpan di IndexedDB serta pantau antrean cerita offline yang siap disinkronkan ke API.
              </p>
            </div>
            <div class="home-header-actions">
              <a href="#/add" class="btn btn-primary btn-sm">
                ${plusIcon}
                <span>Tambah Cerita</span>
              </a>
            </div>
          </header>

          <div id="saved-feedback" class="alert-container" role="status" aria-live="polite"></div>

          <div id="saved-loading" class="home-loading-state hidden">
            <div class="btn-spinner large-spinner" aria-hidden="true"></div>
            <p>Memuat data dari IndexedDB...</p>
          </div>

          <div id="saved-error" class="alert alert-danger hidden" role="alert"></div>

          <!-- SECTION 1: OFFLINE SYNC QUEUE -->
          <section class="pending-sync-card card-surface" aria-label="Antrean Sinkronisasi Cerita Offline">
            <div class="pending-sync-header">
              <div>
                <h2 class="stories-title">Antrean Cerita Offline</h2>
                <p class="pending-sync-subtitle" id="pending-count-text">
                  Cerita yang dibuat saat offline akan otomatis dikirim ke API saat koneksi kembali online.
                </p>
              </div>
              <button
                id="btn-sync-offline"
                class="btn btn-primary btn-sm"
                type="button"
                title="Sinkronkan antrean cerita offline ke server API"
              >
                ${refreshIcon}
                <span>Sinkronkan Sekarang</span>
              </button>
            </div>

            <div id="pending-empty" class="pending-empty-state hidden">
              <p>Tidak ada cerita offline yang menunggu sinkronisasi.</p>
            </div>

            <div id="pending-stories-list" class="pending-list"></div>
          </section>

          <!-- SECTION 2: SAVED STORIES (INDEXEDDB CRUD + FILTER/SORT/SEARCH) -->
          <section class="stories-section" aria-label="Daftar Cerita Tersimpan">
            <div class="stories-filter-bar card-surface saved-controls-bar" role="search" aria-label="Pencarian, Filter, dan Pengurutan Cerita Tersimpan">
              <div class="search-box">
                ${searchIcon}
                <label for="saved-search-input" class="visually-hidden">Cari cerita tersimpan</label>
                <input
                  type="search"
                  id="saved-search-input"
                  class="form-input search-input"
                  placeholder="Cari nama penulis atau deskripsi tersimpan..."
                  aria-label="Cari cerita tersimpan"
                />
              </div>

              <div class="saved-select-controls">
                <div class="filter-group">
                  <label for="saved-filter-location" class="filter-label">Filter:</label>
                  <div class="filter-select-wrapper">
                    <select id="saved-filter-location" class="form-select filter-select" aria-label="Filter cerita tersimpan berdasarkan lokasi">
                      <option value="all">Semua Cerita</option>
                      <option value="with-location">Dengan Lokasi</option>
                      <option value="without-location">Tanpa Lokasi</option>
                    </select>
                    ${chevronDownIcon}
                  </div>
                </div>

                <div class="filter-group">
                  <label for="saved-sort-select" class="filter-label">Urutkan:</label>
                  <div class="filter-select-wrapper">
                    <select id="saved-sort-select" class="form-select filter-select" aria-label="Urutkan cerita tersimpan">
                      <option value="saved-desc">Terbaru Disimpan</option>
                      <option value="saved-asc">Terlama Disimpan</option>
                      <option value="created-desc">Tanggal Cerita Terbaru</option>
                      <option value="created-asc">Tanggal Cerita Terlama</option>
                      <option value="name-asc">Nama Penulis (A-Z)</option>
                      <option value="name-desc">Nama Penulis (Z-A)</option>
                    </select>
                    ${chevronDownIcon}
                  </div>
                </div>
              </div>
            </div>

            <div class="stories-header">
              <h2 class="stories-title">Cerita Tersimpan</h2>
              <div class="saved-header-meta">
                <span id="saved-filtered-count" class="filtered-badge">0 cerita tersimpan</span>
                <button id="btn-clear-all-saved" class="btn btn-xs btn-outline-danger hidden" type="button">
                  ${trashIcon}
                  <span>Hapus Semua</span>
                </button>
              </div>
            </div>

            <div id="saved-empty" class="home-empty-state hidden">
              <span class="empty-emoji" aria-hidden="true">🔖</span>
              <h3 id="saved-empty-title">Belum Ada Cerita Tersimpan</h3>
              <p id="saved-empty-desc">Simpan cerita favorit dari Beranda atau Detail Cerita agar dapat dibaca kapan saja.</p>
              <button id="btn-reset-saved-filters" class="btn btn-primary btn-sm hidden" type="button">Reset Filter &amp; Pencarian</button>
              <a id="btn-browse-home" href="#/" class="btn btn-outline btn-sm">Jelajahi Cerita di Beranda</a>
            </div>

            <div id="saved-stories-grid" class="data-grid"></div>
          </section>
        </div>
      </section>
    `;
  }

  async afterRender() {
    this.#presenter = new SavedPresenter({
      view: this,
      savedModel: SavedStoryModel,
      offlineModel: OfflineStoryModel,
      syncManager: SyncManager,
    });

    window.addEventListener('stories-synced', this.#onStoriesSynced);
    await this.#presenter.init();
  }

  destroy() {
    window.removeEventListener('stories-synced', this.#onStoriesSynced);
    this.#revokeObjectUrls();
  }

  #revokeObjectUrls() {
    this.#objectUrls.forEach((url) => URL.revokeObjectURL(url));
    this.#objectUrls = [];
  }

  showLoading() {
    const loading = document.querySelector('#saved-loading');
    if (loading) loading.classList.remove('hidden');
  }

  hideLoading() {
    const loading = document.querySelector('#saved-loading');
    if (loading) loading.classList.add('hidden');
  }

  showError(message) {
    const errorEl = document.querySelector('#saved-error');
    if (errorEl) {
      errorEl.textContent = message;
      errorEl.classList.remove('hidden');
    }
  }

  showFeedback(message, variant = 'info') {
    const container = document.querySelector('#saved-feedback');
    if (!container) return;

    const alertClass =
      variant === 'success'
        ? 'alert-success'
        : variant === 'danger'
          ? 'alert-danger'
          : 'alert-info';

    container.innerHTML = `<div class="alert ${alertClass}"><span>${escapeHtml(message)}</span></div>`;
  }

  renderPendingStories(pendingStories) {
    this.#revokeObjectUrls();

    const listEl = document.querySelector('#pending-stories-list');
    const emptyEl = document.querySelector('#pending-empty');
    const countText = document.querySelector('#pending-count-text');
    const syncBtn = document.querySelector('#btn-sync-offline');
    if (!listEl) return;

    if (!pendingStories || pendingStories.length === 0) {
      listEl.innerHTML = '';
      if (emptyEl) emptyEl.classList.remove('hidden');
      if (countText) {
        countText.textContent =
          'Cerita yang dibuat saat offline akan otomatis dikirim ke API saat koneksi kembali online.';
      }
      if (syncBtn) syncBtn.disabled = true;
      return;
    }

    if (emptyEl) emptyEl.classList.add('hidden');
    if (syncBtn) syncBtn.disabled = false;
    if (countText) {
      countText.textContent = `${pendingStories.length} cerita offline menunggu sinkronisasi ke API.`;
    }

    listEl.innerHTML = pendingStories
      .map((item) => {
        const previewUrl = item.photoBlob ? URL.createObjectURL(item.photoBlob) : '';
        if (previewUrl) this.#objectUrls.push(previewUrl);

        const hasCoords = item.lat != null && item.lon != null;
        const isFailed = item.syncStatus === 'failed';

        return `
          <article class="pending-item-card">
            <div class="pending-item-thumb">
              ${
                previewUrl
                  ? `<img src="${previewUrl}" alt="Foto cerita offline" />`
                  : '<span aria-hidden="true">📷</span>'
              }
            </div>
            <div class="pending-item-body">
              <div class="pending-item-meta">
                <span class="pending-status-badge ${isFailed ? 'status-failed' : 'status-waiting'}">
                  ${isFailed ? 'Gagal Sinkron' : 'Menunggu Online'}
                </span>
                <time class="data-card-time" datetime="${escapeHtml(item.createdAt)}">
                  ${escapeHtml(formatDate(item.createdAt))}
                </time>
              </div>
              <p class="pending-item-desc">${escapeHtml(item.description)}</p>
              ${
                hasCoords
                  ? `<p class="pending-item-coords">📍 ${Number(item.lat).toFixed(4)}, ${Number(item.lon).toFixed(4)}</p>`
                  : ''
              }
              ${
                isFailed && item.lastError
                  ? `<p class="pending-item-error">${escapeHtml(item.lastError)}</p>`
                  : ''
              }
            </div>
            <div class="pending-item-actions">
              <button
                type="button"
                class="btn btn-xs btn-outline-danger btn-delete-pending"
                data-local-id="${escapeHtml(item.localId)}"
                aria-label="Hapus antrean cerita offline"
              >
                ${trashIcon}
                <span>Hapus</span>
              </button>
            </div>
          </article>
        `;
      })
      .join('');
  }

  renderSavedStories(stories, totalCount) {
    const grid = document.querySelector('#saved-stories-grid');
    const emptyEl = document.querySelector('#saved-empty');
    const emptyTitle = document.querySelector('#saved-empty-title');
    const emptyDesc = document.querySelector('#saved-empty-desc');
    const resetBtn = document.querySelector('#btn-reset-saved-filters');
    const countEl = document.querySelector('#saved-filtered-count');
    const clearAllBtn = document.querySelector('#btn-clear-all-saved');
    if (!grid) return;

    if (countEl) {
      countEl.textContent = `Menampilkan ${stories.length} dari ${totalCount} cerita tersimpan`;
    }

    if (clearAllBtn) {
      clearAllBtn.classList.toggle('hidden', totalCount === 0);
    }

    if (!stories || stories.length === 0) {
      grid.innerHTML = '';
      if (emptyEl) emptyEl.classList.remove('hidden');

      if (totalCount > 0) {
        if (emptyTitle) emptyTitle.textContent = 'Tidak Ada Cerita yang Cocok';
        if (emptyDesc) {
          emptyDesc.textContent =
            'Coba ubah kata kunci pencarian atau filter lokasi di atas.';
        }
        if (resetBtn) resetBtn.classList.remove('hidden');
      } else {
        if (emptyTitle) emptyTitle.textContent = 'Belum Ada Cerita Tersimpan';
        if (emptyDesc) {
          emptyDesc.textContent =
            'Simpan cerita favorit dari Beranda atau Detail Cerita agar dapat dibaca kapan saja.';
        }
        if (resetBtn) resetBtn.classList.add('hidden');
      }
      return;
    }

    if (emptyEl) emptyEl.classList.add('hidden');

    grid.innerHTML = stories
      .map((story) => {
        const hasLocation =
          story.lat != null &&
          story.lon != null &&
          !Number.isNaN(Number(story.lat)) &&
          !Number.isNaN(Number(story.lon));

        const lat = hasLocation ? Number(story.lat) : null;
        const lon = hasLocation ? Number(story.lon) : null;

        return `
          <article class="data-card story-card" data-id="${escapeHtml(story.id)}">
            <figure class="data-card-media">
              <img
                src="${escapeHtml(story.photoUrl)}"
                alt="Foto cerita oleh ${escapeHtml(story.name || 'Pengguna')}"
                class="data-card-img"
                loading="lazy"
                onerror="this.onerror=null; this.src='https://placehold.co/600x400/e2e8f0/475569?text=Foto+Cerita';"
              />
              <span class="card-badge ${hasLocation ? 'badge-location' : 'badge-muted'}">
                ${hasLocation ? `📍 ${lat.toFixed(4)}, ${lon.toFixed(4)}` : 'Tanpa Lokasi'}
              </span>
            </figure>

            <div class="data-card-body">
              <div class="data-card-header">
                <h3 class="data-card-title">${escapeHtml(story.name || 'Tanpa Nama')}</h3>
                <time class="data-card-time" datetime="${escapeHtml(story.createdAt)}">
                  📅 ${escapeHtml(formatDate(story.createdAt))}
                </time>
                <span class="saved-timestamp">
                  Disimpan: ${escapeHtml(formatDate(story.savedAt))}
                </span>
              </div>

              <p class="data-card-desc">${escapeHtml(story.description || 'Tidak ada deskripsi.')}</p>

              <div class="data-card-footer">
                <div class="card-footer-actions">
                  <a
                    href="#/stories/${escapeHtml(story.id)}"
                    class="btn btn-sm btn-outline"
                    aria-label="Lihat detail cerita ${escapeHtml(story.name)}"
                  >
                    Detail
                  </a>
                  <button
                    type="button"
                    class="btn btn-sm btn-outline-danger btn-delete-saved"
                    data-story-id="${escapeHtml(story.id)}"
                    aria-label="Hapus cerita ${escapeHtml(story.name)} dari tersimpan"
                  >
                    ${trashIcon}
                    <span>Hapus</span>
                  </button>
                </div>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  resetFilterControls() {
    const searchInput = document.querySelector('#saved-search-input');
    const filterSelect = document.querySelector('#saved-filter-location');
    const sortSelect = document.querySelector('#saved-sort-select');
    if (searchInput) searchInput.value = '';
    if (filterSelect) filterSelect.value = 'all';
    if (sortSelect) sortSelect.value = 'saved-desc';
  }

  setSyncLoading(isLoading) {
    const syncBtn = document.querySelector('#btn-sync-offline');
    if (!syncBtn) return;

    syncBtn.disabled = isLoading;
    const textSpan = syncBtn.querySelector('span');
    if (textSpan) {
      textSpan.textContent = isLoading ? 'Menyinkronkan...' : 'Sinkronkan Sekarang';
    }
  }

  bindSearch(callback) {
    const input = document.querySelector('#saved-search-input');
    if (!input) return;

    let timeoutId = null;
    input.addEventListener('input', (event) => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        callback(event.target.value);
      }, 200);
    });
  }

  bindFilterLocation(callback) {
    const select = document.querySelector('#saved-filter-location');
    if (select) {
      select.addEventListener('change', (event) => callback(event.target.value));
    }
  }

  bindSort(callback) {
    const select = document.querySelector('#saved-sort-select');
    if (select) {
      select.addEventListener('change', (event) => callback(event.target.value));
    }
  }

  bindResetFilters(callback) {
    const btn = document.querySelector('#btn-reset-saved-filters');
    if (btn) {
      btn.addEventListener('click', () => callback());
    }
  }

  bindClearAllSaved(callback) {
    const btn = document.querySelector('#btn-clear-all-saved');
    if (btn) {
      btn.addEventListener('click', () => callback());
    }
  }

  bindSyncPending(callback) {
    const btn = document.querySelector('#btn-sync-offline');
    if (btn) {
      btn.addEventListener('click', () => callback());
    }
  }

  bindDeleteSaved(callback) {
    const grid = document.querySelector('#saved-stories-grid');
    if (!grid) return;

    grid.addEventListener('click', (event) => {
      const btn = event.target.closest('.btn-delete-saved');
      if (btn) {
        const storyId = btn.getAttribute('data-story-id');
        if (storyId) callback(storyId);
      }
    });
  }

  bindDeletePending(callback) {
    const list = document.querySelector('#pending-stories-list');
    if (!list) return;

    list.addEventListener('click', (event) => {
      const btn = event.target.closest('.btn-delete-pending');
      if (btn) {
        const localId = btn.getAttribute('data-local-id');
        if (localId) callback(localId);
      }
    });
  }
}
