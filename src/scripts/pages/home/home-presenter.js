class HomePresenter {
  #view;
  #model;
  #savedModel;
  #allStories = [];
  #savedIds = new Set();
  #searchQuery = '';
  #locationFilter = 'all';
  #activeStoryId = null;

    constructor({ view, model, savedModel }) {
      this.#view = view;
      this.#model = model;
      this.#savedModel = savedModel;
    }

  async init() {
      this.#view.showLoading();

      try {
        const [stories, savedIds] = await Promise.all([
          this.#model.getItems({ location: 1 }),
          this.#savedModel ? this.#savedModel.getSavedIds() : Promise.resolve(new Set()),
        ]);
        this.#allStories = Array.isArray(stories) ? stories : [];
        this.#savedIds = savedIds;

        if (this.#allStories.length === 0) {
          this.#view.showEmptyState();
          this.#updateStats(0, 0);
          this.#bindEvents();
          return;
        }

        this.#view.renderStories(this.#allStories, this.#savedIds);

        const storiesWithLocation = this.#allStories.filter(
          (story) => story.lat != null && story.lon != null
        );

        this.#view.initMap(storiesWithLocation, (storyId) => {
          this.handleMarkerSelected(storyId);
        });

        this.#updateStats();

        this.#bindEvents();
      } catch (error) {
        console.error('Error saat inisialisasi halaman beranda:', error);
        this.#view.showError(
          error.message || 'Gagal memuat data dari server. Silakan coba kembali.'
        );
      } finally {
        this.#view.hideLoading();
      }
    }

  async reloadStories() {
      try {
        const [stories, savedIds] = await Promise.all([
          this.#model.getItems({ location: 1 }),
          this.#savedModel ? this.#savedModel.getSavedIds() : Promise.resolve(new Set()),
        ]);
        this.#allStories = Array.isArray(stories) ? stories : [];
        this.#savedIds = savedIds;
        this.#applyFilter();
      } catch (error) {
        console.warn('Gagal menyegarkan daftar cerita:', error);
      }
    }

    #bindEvents() {
      this.#view.bindSearch((query) => {
        this.#searchQuery = (query || '').trim().toLowerCase();
        this.#applyFilter();
      });

      this.#view.bindFilterLocation((filterType) => {
        this.#locationFilter = filterType;
        this.#applyFilter();
      });

      this.#view.bindFocusStoryOnMap((storyId) => {
        this.handleCardFocusOnMap(storyId);
      });

      this.#view.bindFocusStoryInList((storyId) => {
        this.handleMarkerSelected(storyId);
      });

      this.#view.bindResetMap(() => {
        this.#view.resetMapView();
      });

      this.#view.bindResetFilters(() => {
        this.#searchQuery = '';
        this.#locationFilter = 'all';
        this.#view.resetFilterControls();
        this.#applyFilter();
      });

      if (typeof this.#view.bindToggleSaveStory === 'function' && this.#savedModel) {
        this.#view.bindToggleSaveStory(async (storyId) => {
          await this.handleToggleSave(storyId);
        });
      }
    }

  async handleToggleSave(storyId) {
      const story = this.#allStories.find((item) => item.id === storyId);
      if (!story || !this.#savedModel) return;

      if (this.#savedIds.has(storyId)) {
        await this.#savedModel.deleteStory(storyId);
        this.#savedIds.delete(storyId);
        this.#view.updateSaveButtonState(storyId, false);
      } else {
        await this.#savedModel.saveStory(story);
        this.#savedIds.add(storyId);
        this.#view.updateSaveButtonState(storyId, true);
      }
    }

    #applyFilter() {
      let filtered = this.#allStories;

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

      this.#view.renderStories(filtered, this.#savedIds);

      const filteredMapped = filtered.filter((story) => story.lat != null && story.lon != null);
      this.#view.updateMarkers(filteredMapped);

      this.#updateStats(filtered.length, filteredMapped.length);

      if (this.#activeStoryId) {
        const stillVisible = filtered.some((s) => s.id === this.#activeStoryId);
        if (stillVisible) {
          this.#view.highlightCard(this.#activeStoryId);
          this.#view.setActiveMarker(this.#activeStoryId);
        } else {
          this.#activeStoryId = null;
        }
      }
    }

    #updateStats(filteredCount = null, filteredMappedCount = null) {
      const total = this.#allStories.length;
      const mapped = this.#allStories.filter((s) => s.lat != null && s.lon != null).length;

      this.#view.updateCounts({
        filteredTotal: filteredCount !== null ? filteredCount : total,
        filteredMapped: filteredMappedCount !== null ? filteredMappedCount : mapped,
      });
    }

    handleCardFocusOnMap(storyId) {
      this.#activeStoryId = storyId;
      this.#view.highlightCard(storyId);
      this.#view.focusStoryOnMap(storyId);
    }

    handleMarkerSelected(storyId) {
      this.#activeStoryId = storyId;
      this.#view.setActiveMarker(storyId);
      this.#view.highlightCard(storyId);
    }
  }

export default HomePresenter;
