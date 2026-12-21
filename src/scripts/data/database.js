const DATABASE_NAME = 'submission-story-db';
const DATABASE_VERSION = 1;

export const STORE_NAMES = {
  SAVED_STORIES: 'saved_stories',
  PENDING_STORIES: 'pending_stories',
};

let dbPromise = null;

function openDatabase() {
  if (!('indexedDB' in window)) {
    return Promise.reject(new Error('Browser ini tidak mendukung IndexedDB.'));
  }

  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DATABASE_NAME, DATABASE_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      if (!db.objectStoreNames.contains(STORE_NAMES.SAVED_STORIES)) {
        const savedStore = db.createObjectStore(STORE_NAMES.SAVED_STORIES, {
          keyPath: 'id',
        });
        savedStore.createIndex('savedAt', 'savedAt', { unique: false });
        savedStore.createIndex('createdAt', 'createdAt', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORE_NAMES.PENDING_STORIES)) {
        const pendingStore = db.createObjectStore(STORE_NAMES.PENDING_STORIES, {
          keyPath: 'localId',
        });
        pendingStore.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error || new Error('Gagal membuka IndexedDB.'));
    };
  });

  return dbPromise;
}

function runTransaction(storeName, mode, operation) {
  return openDatabase().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        let result;

        try {
          const request = operation(store);
          if (request) {
            request.onsuccess = () => {
              result = request.result;
            };
          }
        } catch (err) {
          reject(err);
          return;
        }

        tx.oncomplete = () => resolve(result);
        tx.onerror = () => reject(tx.error || new Error('Transaksi IndexedDB gagal.'));
        tx.onabort = () => reject(tx.error || new Error('Transaksi IndexedDB dibatalkan.'));
      })
  );
}

const Database = {
  getAll(storeName) {
    return runTransaction(storeName, 'readonly', (store) => store.getAll()).then(
      (items) => items || []
    );
  },

  get(storeName, key) {
    if (!key) return Promise.resolve(null);
    return runTransaction(storeName, 'readonly', (store) => store.get(key));
  },

  put(storeName, value) {
    return runTransaction(storeName, 'readwrite', (store) => store.put(value));
  },

  delete(storeName, key) {
    if (!key) return Promise.resolve();
    return runTransaction(storeName, 'readwrite', (store) => store.delete(key));
  },

  clear(storeName) {
    return runTransaction(storeName, 'readwrite', (store) => store.clear());
  },
};

export default Database;
