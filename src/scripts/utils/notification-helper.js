import CONFIG from '../config.js';
import {
  getAuthToken,
  subscribePushNotification,
  unsubscribePushNotification,
} from '../data/api.js';

const PUSH_SYNCED_TOKEN_KEY = 'PUSH_NOTIFICATION_SYNCED_TOKEN';

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

const NotificationHelper = {
  isSupported() {
    return (
      'serviceWorker' in navigator &&
      'PushManager' in window &&
      'Notification' in window
    );
  },

  getPermissionState() {
    if (!('Notification' in window)) {
      return 'unsupported';
    }
    return Notification.permission;
  },

  clearSyncState() {
    localStorage.removeItem(PUSH_SYNCED_TOKEN_KEY);
  },

  async registerServiceWorker() {
    if (!('serviceWorker' in navigator)) {
      return null;
    }

    const registration = await navigator.serviceWorker.register('./sw.js');
    await navigator.serviceWorker.ready;
    return registration;
  },

  async getSubscription() {
    if (!this.isSupported()) {
      return null;
    }

    const registration = await this.registerServiceWorker();
    if (!registration) {
      return null;
    }

    return registration.pushManager.getSubscription();
  },

  async isSubscribed() {
    try {
      if (Notification.permission !== 'granted') {
        return false;
      }

      const subscription = await this.getSubscription();
      if (!subscription) {
        this.clearSyncState();
        return false;
      }

      const activeToken = await getAuthToken();
      const syncedToken = localStorage.getItem(PUSH_SYNCED_TOKEN_KEY);
      if (!syncedToken || syncedToken !== activeToken) {
        return false;
      }

      return true;
    } catch (error) {
      console.warn('Gagal memeriksa status langganan push notification:', error);
      return false;
    }
  },

  async subscribe() {
    if (!this.isSupported()) {
      throw new Error('Browser ini tidak mendukung Web Push Notification.');
    }

    if (Notification.permission === 'denied') {
      throw new Error(
        'Izin notifikasi diblokir. Aktifkan izin notifikasi pada pengaturan browser Anda.'
      );
    }

    if (Notification.permission === 'default') {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        throw new Error('Izin notifikasi tidak diberikan oleh pengguna.');
      }
    }

    const registration = await this.registerServiceWorker();
    let subscription = await registration.pushManager.getSubscription();
    let createdNewSubscription = false;

    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(CONFIG.VAPID_PUBLIC_KEY),
      });
      createdNewSubscription = true;
    }

    const { endpoint, keys } = subscription.toJSON();

    try {
      await subscribePushNotification({ endpoint, keys });
      const activeToken = await getAuthToken();
      if (activeToken) {
        localStorage.setItem(PUSH_SYNCED_TOKEN_KEY, activeToken);
      }
    } catch (error) {
      if (createdNewSubscription) {
        await subscription.unsubscribe().catch(() => { });
      }
      throw error;
    }

    return subscription;
  },

  async unsubscribe() {
    if (!this.isSupported()) {
      throw new Error('Browser ini tidak mendukung Web Push Notification.');
    }

    const subscription = await this.getSubscription();
    if (!subscription) {
      this.clearSyncState();
      return false;
    }

    const { endpoint } = subscription.toJSON();
    await unsubscribePushNotification({ endpoint });
    await subscription.unsubscribe();
    this.clearSyncState();
    return true;
  },
};

export default NotificationHelper;
