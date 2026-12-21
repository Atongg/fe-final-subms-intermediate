class StoryDetailPresenter {
  #view;
  #model;
  #savedModel;
  #storyId;
  #story = null;
  #isSaved = false;

  constructor({ view, model, savedModel, storyId }) {
    this.#view = view;
    this.#model = model;
    this.#savedModel = savedModel;
    this.#storyId = storyId;
  }

  async init() {
    if (!this.#storyId) {
      this.#view.showError('ID cerita tidak ditemukan pada URL.');
      return;
    }

    this.#view.showLoading();

    try {
      let story;
      try {
        story = await this.#model.getStoryDetail(this.#storyId);
      } catch (apiError) {
        if (this.#savedModel) {
          const cachedSaved = await this.#savedModel.getSavedById(this.#storyId);
          if (cachedSaved) {
            story = cachedSaved;
          } else {
            throw apiError;
          }
        } else {
          throw apiError;
        }
      }

      this.#story = story;
      this.#isSaved = this.#savedModel ? await this.#savedModel.isSaved(this.#storyId) : false;

      this.#view.renderStoryDetail(story, this.#isSaved);
      this.#view.bindToggleSave(async () => {
        await this.handleToggleSave();
      });
    } catch (error) {
      console.error('Gagal memuat detail cerita:', error);
      this.#view.showError(
        error.message || 'Gagal memuat detail cerita. Silakan coba kembali.'
      );
    } finally {
      this.#view.hideLoading();
    }
  }

  async handleToggleSave() {
    if (!this.#story || !this.#savedModel) return;

    if (this.#isSaved) {
      await this.#savedModel.deleteStory(this.#story.id);
      this.#isSaved = false;
    } else {
      await this.#savedModel.saveStory(this.#story);
      this.#isSaved = true;
    }

    this.#view.updateSaveButtonState(this.#isSaved);
  }
}

export default StoryDetailPresenter;
