import Database, { STORE_NAMES } from './database.js';

class OfflineStoryModel {
  static async getAllPending() {
    const items = await Database.getAll(STORE_NAMES.PENDING_STORIES);
    return items.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  }

  static async addPendingStory({ description, photo, lat, lon }) {
    if (!description || !description.trim()) {
      throw new Error('Deskripsi wajib diisi.');
    }

    if (!photo) {
      throw new Error('Foto wajib diisi.');
    }

    const localId = `offline-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const record = {
      localId,
      description: description.trim(),
      photoBlob: photo,
      photoName: photo.name || `offline-story-${Date.now()}.jpg`,
      photoType: photo.type || 'image/jpeg',
      lat: lat !== undefined && lat !== null && lat !== '' ? Number(lat) : null,
      lon: lon !== undefined && lon !== null && lon !== '' ? Number(lon) : null,
      createdAt: new Date().toISOString(),
      syncStatus: 'pending',
      lastError: null,
    };

    await Database.put(STORE_NAMES.PENDING_STORIES, record);
    return record;
  }

  static async updatePendingStory(record) {
    if (!record || !record.localId) return;
    await Database.put(STORE_NAMES.PENDING_STORIES, record);
  }

  static async deletePendingStory(localId) {
    if (!localId) return;
    await Database.delete(STORE_NAMES.PENDING_STORIES, localId);
  }

  static async getPendingCount() {
    const items = await this.getAllPending();
    return items.length;
  }
}

export default OfflineStoryModel;
