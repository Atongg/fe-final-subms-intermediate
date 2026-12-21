import leaflet from 'leaflet';
import StoryDetailPresenter from './story-detail-presenter.js';
import StoryModel from '../../data/story-model.js';
import SavedStoryModel from '../../data/saved-story-model.js';
import { parseActivePathname } from '../../routes/url-parser.js';
import markerPinActiveIcon from '@/assets/icons/marker-pin-active.svg?raw';
import bookmarkIcon from '@/assets/icons/bookmark.svg?raw';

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

function createMarkerIcon() {
  return leaflet.divIcon({
    className: 'map-marker-wrapper marker-is-active',
    html: `
      <div class="marker-pin pin-active">
        ${markerPinActiveIcon}
        <span class="marker-pulse-ring" aria-hidden="true"></span>
      </div>
    `,
    iconSize: [32, 42],
    iconAnchor: [16, 39],
    popupAnchor: [0, -39],
  });
}

export default class StoryDetailPage {
  #presenter = null;
  #map = null;

  async render() {
    return `
      <section class="story-detail-section" aria-label="Halaman Detail Cerita">
        <div class="container py-4">
          <header class="add-story-header">
            <div class="header-breadcrumb">
              <a href="#/" class="back-link">
                <span aria-hidden="true">&larr;</span> Kembali ke Beranda
              </a>
            </div>
            <div class="header-titles">
              <h1 class="page-title">Detail Cerita</h1>
            </div>
          </header>

          <div id="detail-loading" class="home-loading-state hidden">
            <div class="btn-spinner large-spinner" aria-hidden="true"></div>
            <p>Memuat detail cerita...</p>
          </div>

          <div id="detail-error" class="alert alert-danger hidden" role="alert"></div>

          <article id="story-detail-content" class="story-detail-card card-surface hidden"></article>
        </div>
      </section>
    `;
  }

  async afterRender() {
    const { id } = parseActivePathname();
    this.#presenter = new StoryDetailPresenter({
      view: this,
      model: StoryModel,
      savedModel: SavedStoryModel,
      storyId: id,
    });

    await this.#presenter.init();
  }

  destroy() {
    if (this.#map) {
      try {
        this.#map.remove();
      } catch (err) {
        console.warn('Gagal menghapus instance peta detail:', err);
      }
      this.#map = null;
    }
  }

  showLoading() {
    const loading = document.querySelector('#detail-loading');
    const error = document.querySelector('#detail-error');
    const content = document.querySelector('#story-detail-content');
    if (loading) loading.classList.remove('hidden');
    if (error) error.classList.add('hidden');
    if (content) content.classList.add('hidden');
  }

  hideLoading() {
    const loading = document.querySelector('#detail-loading');
    if (loading) loading.classList.add('hidden');
  }

  showError(message) {
    const errorEl = document.querySelector('#detail-error');
    if (errorEl) {
      errorEl.textContent = message;
      errorEl.classList.remove('hidden');
    }
  }

  renderStoryDetail(story, isSaved = false) {
    const container = document.querySelector('#story-detail-content');
    if (!container) return;

    const hasLocation =
      story.lat != null &&
      story.lon != null &&
      !Number.isNaN(Number(story.lat)) &&
      !Number.isNaN(Number(story.lon));

    const lat = hasLocation ? Number(story.lat) : null;
    const lon = hasLocation ? Number(story.lon) : null;

    container.innerHTML = `
      <figure class="story-detail-media">
        <img
          src="${escapeHtml(story.photoUrl)}"
          alt="Foto cerita oleh ${escapeHtml(story.name || 'Pengguna')}"
          class="story-detail-img"
          onerror="this.onerror=null; this.src='https://placehold.co/800x500/e2e8f0/475569?text=Foto+Cerita';"
        />
      </figure>

      <div class="story-detail-body">
        <div class="story-detail-meta">
          <div>
            <h2 class="story-detail-author">${escapeHtml(story.name || 'Tanpa Nama')}</h2>
            <time class="data-card-time" datetime="${escapeHtml(story.createdAt)}">
              📅 ${escapeHtml(formatDate(story.createdAt))}
            </time>
          </div>
          <div class="story-detail-actions">
            <span class="card-badge ${hasLocation ? 'badge-location' : 'badge-muted'}">
              ${hasLocation ? `📍 ${lat.toFixed(4)}, ${lon.toFixed(4)}` : 'Tanpa Lokasi'}
            </span>
            <button
              type="button"
              id="btn-detail-save-story"
              class="btn btn-sm btn-save-story ${isSaved ? 'is-saved' : 'btn-outline'}"
              aria-pressed="${String(isSaved)}"
            >
              ${bookmarkIcon}
              <span>${isSaved ? 'Tersimpan di IndexedDB' : 'Simpan Cerita'}</span>
            </button>
          </div>
        </div>

        <div class="story-detail-description-block">
          <h3 class="story-detail-section-title">Deskripsi Cerita</h3>
          <p class="story-detail-description">${escapeHtml(story.description || 'Tidak ada deskripsi.')}</p>
        </div>

        ${
          hasLocation
            ? `
              <div class="story-detail-map-block">
                <h3 class="story-detail-section-title">Lokasi Cerita pada Peta</h3>
                <div id="story-detail-map" class="digital-map detail-digital-map" role="region" aria-label="Peta Lokasi Cerita"></div>
              </div>
            `
            : ''
        }
      </div>
    `;

    container.classList.remove('hidden');

    if (hasLocation) {
      this.#initDetailMap(lat, lon, story.name || 'Cerita');
    }
  }

  bindToggleSave(callback) {
    const btn = document.querySelector('#btn-detail-save-story');
    if (btn) {
      btn.addEventListener('click', () => callback());
    }
  }

  updateSaveButtonState(isSaved) {
    const btn = document.querySelector('#btn-detail-save-story');
    if (!btn) return;
    btn.setAttribute('aria-pressed', String(isSaved));
    btn.classList.toggle('is-saved', isSaved);
    btn.classList.toggle('btn-outline', !isSaved);
    const label = btn.querySelector('span');
    if (label) {
      label.textContent = isSaved ? 'Tersimpan di IndexedDB' : 'Simpan Cerita';
    }
  }

  #initDetailMap(lat, lon, authorName) {
    this.destroy();

    const mapEl = document.querySelector('#story-detail-map');
    if (!mapEl) return;

    this.#map = leaflet.map('story-detail-map', {
      center: [lat, lon],
      zoom: 14,
      scrollWheelZoom: false,
    });

    leaflet
      .tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
      })
      .addTo(this.#map);

    leaflet
      .marker([lat, lon], { icon: createMarkerIcon() })
      .addTo(this.#map)
      .bindPopup(
        `<strong>${escapeHtml(authorName)}</strong><br/>Lat: ${lat.toFixed(4)}, Lon: ${lon.toFixed(4)}`
      )
      .openPopup();

    setTimeout(() => {
      if (this.#map) {
        this.#map.invalidateSize();
      }
    }, 200);
  }
}
