class SavedPresenter {
  #view;
  #savedModel;
  #offlineModel;
  #syncManager;
  #allSaved = [];
  #allPending = [];
  #searchQuery = '';
  #locationFilter = 'all';
  #sortBy = 'saved-desc';

  constructor({ view, savedModel, offlineModel, syncManager }) {
    this.#view = view;
    this.#savedModel = savedModel;
    this.#offlineModel = offlineModel;
    this.#syncManager = syncManager;
  }

  async init() {
    this.#view.showLoading();

    try {
      await this.refreshData();
      this.#bindEvents();
    } catch (error) {
      console.error('Gagal memuat data IndexedDB:', error);
      this.#view.showError(
        error.message || 'Gagal memuat data IndexedDB.'
      );
    } finally {
      this.#view.hideLoading();
    }
  }

  async refreshData() {
    const [saved, pending] = await Promise.all([
      this.#savedModel.getAllSaved(),
      this.#offlineModel.getAllPending(),
    ]);

    this.#allSaved = Array.isArray(saved) ? saved : [];
    this.#allPending = Array.isArray(pending) ? pending : [];

    this.#view.renderPendingStories(this.#allPending);
    this.#applySavedFilters();
  }

  #bindEvents() {
    this.#view.bindSearch((query) => {
      this.#searchQuery = (query || '').trim().toLowerCase();
      this.#applySavedFilters();
    });

    this.#view.bindFilterLocation((filterType) => {
      this.#locationFilter = filterType || 'all';
      this.#applySavedFilters();
    });

    this.#view.bindSort((sortType) => {
      this.#sortBy = sortType || 'saved-desc';
      this.#applySavedFilters();
    });

    this.#view.bindResetFilters(() => {
      this.#searchQuery = '';
      this.#locationFilter = 'all';
      this.#sortBy = 'saved-desc';
      this.#view.resetFilterControls();
      this.#applySavedFilters();
    });

    this.#view.bindDeleteSaved(async (storyId) => {
      await this.#savedModel.deleteStory(storyId);
      await this.refreshData();
      this.#view.showFeedback('Berhasil menghapus cerita.', 'info');
    });

    this.#view.bindClearAllSaved(async () => {
      await this.#savedModel.clearAll();
      await this.refreshData();
      this.#view.showFeedback('Seluruh cerita tersimpan berhasil dihapus.', 'info');
    });

    this.#view.bindDeletePending(async (localId) => {
      await this.#offlineModel.deletePendingStory(localId);
      await this.refreshData();
      this.#view.showFeedback('Antrean cerita offline dihapus.', 'info');
    });

    this.#view.bindSyncPending(async () => {
      if (!navigator.onLine) {
        this.#view.showFeedback(
          'Perangkat masih offline. Sinkronisasi akan berjalan otomatis saat online.',
          'danger'
        );
        return;
      }

      this.#view.setSyncLoading(true);
      try {
        const result = await this.#syncManager.syncPendingStories();
        await this.refreshData();

        if (result.synced > 0 && result.failed === 0) {
          this.#view.showFeedback(
            `${result.synced} cerita berhasil auto-synced`,
            'success'
          );
        } else if (result.synced > 0 && result.failed > 0) {
          this.#view.showFeedback(
            `${result.synced} cerita auto-synced, ${result.failed} gagal dikirim.`,
            'danger'
          );
        } else if (result.failed > 0) {
          this.#view.showFeedback(
            `${result.failed} cerita gagal auto-synced`,
            'danger'
          );
        } else {
          this.#view.showFeedback('Tidak ada antrean cerita untuk disinkronkan.', 'info');
        }
      } finally {
        this.#view.setSyncLoading(false);
      }
    });
  }

  #applySavedFilters() {
    let filtered = [...this.#allSaved];

    if (this.#searchQuery) {
      filtered = filtered.filter((story) => {
        const name = (story.name || '').toLowerCase();
        const desc = (story.description || '').toLowerCase();
        return name.includes(this.#searchQuery) || desc.includes(this.#searchQuery);
      });
    }

    if (this.#locationFilter === 'with-location') {
      filtered = filtered.filter((story) => story.lat != null && story.lon != null);
    } else if (this.#locationFilter === 'without-location') {
      filtered = filtered.filter((story) => story.lat == null || story.lon == null);
    }

    filtered.sort((a, b) => {
      switch (this.#sortBy) {
        case 'saved-asc':
          return new Date(a.savedAt || 0) - new Date(b.savedAt || 0);
        case 'created-desc':
          return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
        case 'created-asc':
          return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
        case 'name-asc':
          return (a.name || '').localeCompare(b.name || '', 'id');
        case 'name-desc':
          return (b.name || '').localeCompare(a.name || '', 'id');
        case 'saved-desc':
        default:
          return new Date(b.savedAt || 0) - new Date(a.savedAt || 0);
      }
    });

    this.#view.renderSavedStories(filtered, this.#allSaved.length);
  }
}

export default SavedPresenter;
