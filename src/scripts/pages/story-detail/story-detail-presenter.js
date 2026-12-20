class StoryDetailPresenter {
  #view;
  #model;
  #storyId;

  constructor({ view, model, storyId }) {
    this.#view = view;
    this.#model = model;
    this.#storyId = storyId;
  }

  async init() {
    if (!this.#storyId) {
      this.#view.showError('ID cerita tidak ditemukan pada URL.');
      return;
    }

    this.#view.showLoading();

    try {
      const story = await this.#model.getStoryDetail(this.#storyId);
      this.#view.renderStoryDetail(story);
    } catch (error) {
      console.error('Gagal memuat detail cerita:', error);
      this.#view.showError(
        error.message || 'Gagal memuat detail cerita. Silakan coba kembali.'
      );
    } finally {
      this.#view.hideLoading();
    }
  }
}

export default StoryDetailPresenter;
