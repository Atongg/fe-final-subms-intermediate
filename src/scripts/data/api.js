import CONFIG from '../config.js';

const ENDPOINTS = {
  REGISTER: `${CONFIG.BASE_URL}/register`,
  LOGIN: `${CONFIG.BASE_URL}/login`,
  STORIES: `${CONFIG.BASE_URL}/stories`,
  STORY_DETAIL: (id) => `${CONFIG.BASE_URL}/stories/${encodeURIComponent(id)}`,
  SUBSCRIBE: `${CONFIG.BASE_URL}/notifications/subscribe`,
  UNSUBSCRIBE: `${CONFIG.BASE_URL}/notifications/subscribe`,
};

const STORY_API_TOKEN_KEY = 'STORY_API_GUEST_TOKEN';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const DEFAULT_STORY_TOKEN =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiJ1c2VyLUtnaTNGcF90SFhFeDdWQ2kiLCJpYXQiOjE3OTUwNzMyMjV9.pwyfQi4ooNWchSwcCFf5SP7e0YEhxH4sAgNj0KCHzHg';

async function parseJsonResponse(response) {
  try {
    return await response.json();
  } catch {
    throw new Error(`Server failed (HTTP ${response.status}).`);
  }
}

export async function register({ name, email, password }) {
  if (!name || !email || !password) {
    throw new Error('Semua data (nama, email, password) wajib diisi.');
  }

  if (!EMAIL_REGEX.test(email)) {
    throw new Error(
      'Format email tidak valid. Masukkan format email yang benar (contoh: nama@email.com).'
    );
  }

  if (password.length < 8) {
    throw new Error('Password minimal 8 karakter.');
  }

  let response;
  try {
    response = await fetch(ENDPOINTS.REGISTER, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: name.trim(),
        email: email.trim(),
        password,
      }),
    });
  } catch (netError) {
    throw new Error(`Gagal menghubungi server API: ${netError.message || 'Koneksi terputus.'}`);
  }

  const responseJson = await parseJsonResponse(response);

  if (!response.ok || responseJson.error) {
    throw new Error(responseJson.message || 'Registrasi gagal. Silakan coba kembali.');
  }

  return responseJson;
}

export async function login({ email, password }) {
  if (!email || !password) {
    throw new Error('Email dan password wajib diisi.');
  }

  if (!EMAIL_REGEX.test(email)) {
    throw new Error(
      'Format email tidak valid. Masukkan format email yang benar (contoh: nama@email.com).'
    );
  }

  let response;
  try {
    response = await fetch(ENDPOINTS.LOGIN, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: email.trim(),
        password,
      }),
    });
  } catch (netError) {
    throw new Error(`Gagal menghubungi server API: ${netError.message || 'Koneksi terputus.'}`);
  }

  const responseJson = await parseJsonResponse(response);

  if (!response.ok || responseJson.error) {
    throw new Error(
      responseJson.message || 'Login gagal. Periksa kembali email dan password Anda.'
    );
  }

  const loginResult = responseJson.loginResult || {};
  const token = loginResult.token || responseJson.token;

  if (!token) {
    throw new Error('Token autentikasi tidak ditemukan pada respons server.');
  }

  return {
    error: false,
    message: responseJson.message || 'Login berhasil!',
    token,
    user: {
      userId: loginResult.userId,
      name: loginResult.name || email.trim(),
      email: email.trim(),
    },
  };
}

async function getStoryApiToken() {
  const cachedToken = localStorage.getItem(STORY_API_TOKEN_KEY);
  if (cachedToken) {
    return cachedToken;
  }

  try {
    const response = await fetch(ENDPOINTS.LOGIN, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'dicoding_guest_app@gmail.com',
        password: 'password123',
      }),
    });

    const responseJson = await response.json();
    const token = responseJson.loginResult?.token || responseJson.token;
    if (token) {
      localStorage.setItem(STORY_API_TOKEN_KEY, token);
      return token;
    }
  } catch (err) {
    console.warn('Gagal login guest ke Story API, menggunakan default token:', err.message);
  }

  return DEFAULT_STORY_TOKEN;
}

export async function getAuthToken() {
  const userToken = localStorage.getItem('AUTH_ACCESS_TOKEN');
  if (userToken && userToken.startsWith('ey')) {
    return userToken;
  }
  return getStoryApiToken();
}

export async function getData({ location = 1 } = {}) {
  const token = await getAuthToken();
  const headers = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const url = new URL(ENDPOINTS.STORIES);
  if (location !== undefined) {
    url.searchParams.set('location', String(location));
  }

  const response = await fetch(url.toString(), { headers });
  const responseJson = await parseJsonResponse(response);

  if (!response.ok || responseJson.error) {
    throw new Error(responseJson.message || 'Gagal memuat data dari API.');
  }

  return responseJson.listStory || responseJson.data || [];
}

export async function getStoryDetail(id) {
  if (!id) {
    throw new Error('ID cerita tidak valid.');
  }

  const token = await getAuthToken();
  const headers = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(ENDPOINTS.STORY_DETAIL(id), { headers });
  } catch (netError) {
    throw new Error(`Gagal menghubungi server API: ${netError.message || 'Koneksi terputus.'}`);
  }

  const responseJson = await parseJsonResponse(response);

  if (!response.ok || responseJson.error) {
    throw new Error(responseJson.message || 'Gagal memuat detail cerita.');
  }

  if (!responseJson.story) {
    throw new Error('Data detail cerita tidak ditemukan.');
  }

  return responseJson.story;
}

export async function addStory({ description, photo, lat, lon }) {
  if (!description || !description.trim()) {
    throw new Error('Deskripsi cerita wajib diisi.');
  }

  if (!photo) {
    throw new Error('Foto cerita wajib disertakan (pilih file atau ambil dari kamera).');
  }

  const formData = new FormData();
  formData.append('description', description.trim());
  formData.append('photo', photo);

  if (lat !== undefined && lat !== null && lat !== '') {
    formData.append('lat', String(lat));
  }
  if (lon !== undefined && lon !== null && lon !== '') {
    formData.append('lon', String(lon));
  }

  const token = await getAuthToken();
  const headers = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(ENDPOINTS.STORIES, {
      method: 'POST',
      headers,
      body: formData,
    });
  } catch (netError) {
    const offlineError = new Error(
      `Gagal menghubungi server API: ${netError.message || 'Koneksi terputus.'}`
    );
    offlineError.isNetworkError = true;
    throw offlineError;
  }

  if (response.status === 401) {
    console.warn(
      'POST /stories failed 401'
    );
    try {
      response = await fetch(`${CONFIG.BASE_URL}/stories/guest`, {
        method: 'POST',
        body: formData,
      });
    } catch {
      // Biarkan respons awal diproses
    }
  }

  const responseJson = await parseJsonResponse(response);

  if (!response.ok || responseJson.error) {
    throw new Error(responseJson.message || 'Gagal menambahkan cerita baru ke server.');
  }

  return responseJson;
}

export async function subscribePushNotification({ endpoint, keys: { p256dh, auth } }) {
  const token = await getAuthToken();

  let response;
  try {
    response = await fetch(ENDPOINTS.SUBSCRIBE, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        endpoint,
        keys: { p256dh, auth },
      }),
    });
  } catch (netError) {
    throw new Error(`Gagal menghubungi server API: ${netError.message || 'Koneksi terputus.'}`);
  }

  const responseJson = await parseJsonResponse(response);

  if (!response.ok || responseJson.error) {
    throw new Error(responseJson.message || 'Gagal mendaftarkan langganan push notification.');
  }

  return responseJson;
}

export async function unsubscribePushNotification({ endpoint }) {
  const token = await getAuthToken();

  let response;
  try {
    response = await fetch(ENDPOINTS.UNSUBSCRIBE, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ endpoint }),
    });
  } catch (netError) {
    throw new Error(`Gagal menghubungi server API: ${netError.message || 'Koneksi terputus.'}`);
  }

  const responseJson = await parseJsonResponse(response);

  if (!response.ok || responseJson.error) {
    throw new Error(responseJson.message || 'Gagal membatalkan langganan push notification.');
  }

  return responseJson;
}
