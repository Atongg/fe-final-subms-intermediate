import Database, { STORE_NAMES } from './database.js';

class SavedStoryModel {
  static async getAllSaved() {
    const items = await Database.getAll(STORE_NAMES.SAVED_STORIES);
    return items.sort((a, b) => new Date(b.savedAt || 0) - new Date(a.savedAt || 0));
  }

  static async getSavedById(id) {
    if (!id) return null;
    return await Database.get(STORE_NAMES.SAVED_STORIES, id);
  }

  static async isSaved(id) {
    const item = await this.getSavedById(id);
    return Boolean(item);
  }

  static async getSavedIds() {
    const items = await Database.getAll(STORE_NAMES.SAVED_STORIES);
    return new Set(items.map((item) => item.id));
  }

  static async saveStory(story) {
    if (!story || !story.id) {
      throw new Error('Gagal menyimpan story');
    }

    const record = {
      id: story.id,
      name: story.name || 'Tanpa Nama',
      description: story.description || '',
      photoUrl: story.photoUrl || '',
      createdAt: story.createdAt || new Date().toISOString(),
      lat: story.lat ?? null,
      lon: story.lon ?? null,
      savedAt: new Date().toISOString(),
    };

    await Database.put(STORE_NAMES.SAVED_STORIES, record);
    return record;
  }

  static async deleteStory(id) {
    if (!id) return;
    await Database.delete(STORE_NAMES.SAVED_STORIES, id);
  }

  static async clearAll() {
    await Database.clear(STORE_NAMES.SAVED_STORIES);
  }
}

export default SavedStoryModel;
