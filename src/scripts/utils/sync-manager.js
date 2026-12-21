import OfflineStoryModel from '../data/offline-story-model.js';
import StoryModel from '../data/story-model.js';

let isSyncing = false;

const SyncManager = {
  isRunning() {
    return isSyncing;
  },

  async syncPendingStories() {
    if (!navigator.onLine) {
      const remaining = await OfflineStoryModel.getPendingCount();
      return { synced: 0, failed: 0, remaining, skippedOffline: true };
    }

    if (isSyncing) {
      return { synced: 0, failed: 0, remaining: 0, alreadyRunning: true };
    }

    isSyncing = true;
    let synced = 0;
    let failed = 0;

    try {
      const pendingItems = await OfflineStoryModel.getAllPending();
      if (pendingItems.length === 0) {
        return { synced: 0, failed: 0, remaining: 0 };
      }

      const orderedItems = [...pendingItems].reverse();

      for (const item of orderedItems) {
        if (!navigator.onLine) {
          break;
        }

        try {
          const photoFile =
            item.photoBlob instanceof File
              ? item.photoBlob
              : new File([item.photoBlob], item.photoName || 'offline-story.jpg', {
                type: item.photoType || 'image/jpeg',
              });

          await StoryModel.addStory({
            description: item.description,
            photo: photoFile,
            lat: item.lat ?? undefined,
            lon: item.lon ?? undefined,
          });

          await OfflineStoryModel.deletePendingStory(item.localId);
          synced += 1;
        } catch (error) {
          failed += 1;
          await OfflineStoryModel.updatePendingStory({
            ...item,
            syncStatus: 'failed',
            lastError: error.message || 'Gagal synced cerita',
          });

          if (error.isNetworkError || !navigator.onLine) {
            break;
          }
        }
      }

      const remaining = await OfflineStoryModel.getPendingCount();
      if (synced > 0 || failed > 0) {
        window.dispatchEvent(
          new CustomEvent('stories-synced', {
            detail: { synced, failed, remaining },
          })
        );
      }

      return { synced, failed, remaining };
    } finally {
      isSyncing = false;
    }
  },
};

export default SyncManager;
