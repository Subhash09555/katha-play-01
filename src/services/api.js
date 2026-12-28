/**
 * KathaPlay Frontend API Service
 * -----------------------------------------------------------------------------
 * Connects the React PWA directly to the Node.js + Express + MongoDB backend
 * using `import.meta.env.VITE_API_URL` and JWT `Authorization: Bearer <token>`.
 */

import { getFreshFirebaseIdToken, hasFirebaseCurrentUser, signOutFirebase } from './firebase';

const RAW_API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/+$/, '');
const API_BASE_URL = RAW_API_URL.endsWith('/api') ? RAW_API_URL : `${RAW_API_URL}/api`;
const TOKEN_STORAGE_KEY = 'kathaplay_jwt_token';
const USER_CACHE_KEY = 'kathaplay_user_cache';
const DEVICE_ID_STORAGE_KEY = 'kathaplay_device_id';
const WATCH_SYNC_INTERVAL_MS = 30000;
const lastHistorySyncMap = new Map();
let refreshPromise = null;

export function getDeviceId() {
  try {
    let id = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (!id) {
      id =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `kp_${crypto.randomUUID()}`
          : `kp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, id);
    }
    return id;
  } catch {
    return '';
  }
}

function getTodayISTDateString() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function createGuestUserState() {
  return {
    isAuthenticated: false,
    role: 'user',
    isVip: false,
    vipSince: null,
    vipExpiresAt: null,
    unlockedSeries: [],
    unlockedEpisodes: [],
    savedSeries: [],
    dailyAdUnlocksUsed: 0,
    dailyAdUnlocksRemaining: 999,
    dailyAdResetDate: getTodayISTDateString(),
    maxDailyAdUnlocks: 0,
    watchHistory: {},
  };
}

function getCachedUser() {
  try {
    const raw = window.localStorage.getItem(USER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? { ...parsed, isAuthenticated: true } : null;
  } catch {
    return null;
  }
}

function setCachedUser(user) {
  try {
    if (user) {
      window.localStorage.setItem(USER_CACHE_KEY, JSON.stringify(user));
    } else {
      window.localStorage.removeItem(USER_CACHE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getAuthToken() {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setAuthToken(token) {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted privacy modes
  }
}

export function logoutUser() {
  setAuthToken('');
  setCachedUser(null);
  lastHistorySyncMap.clear();
  signOutFirebase().catch(() => {});
}

async function silentRefreshSession() {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const idToken = await getFreshFirebaseIdToken(true);
      if (!idToken) return false;
      const res = await fetch(`${API_BASE_URL}/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });
      if (!res.ok) return false;
      const data = await res.json().catch(() => null);
      if (data?.token) {
        setAuthToken(data.token);
        if (data.user) setCachedUser({ ...data.user, isAuthenticated: true });
        return true;
      }
      return false;
    } catch {
      return false;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

async function apiRequest(path, options = {}, _isRetry = false) {
  let token = getAuthToken();

  // If localStorage JWT is missing/cleared but Firebase user is still signed in, silently mint a fresh JWT first
  if (
    !token &&
    !_isRetry &&
    path !== '/auth/google' &&
    path !== '/auth/login' &&
    path !== '/auth/register' &&
    hasFirebaseCurrentUser()
  ) {
    const refreshed = await silentRefreshSession();
    if (refreshed) {
      token = getAuthToken();
    }
  }

  const deviceId = getDeviceId();
  const headers = {
    'Content-Type': 'application/json',
    ...(deviceId ? { 'x-device-id': deviceId } : {}),
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  // On 401, attempt a silent Firebase token refresh + retry ONCE before giving up
  if (
    response.status === 401 &&
    !_isRetry &&
    path !== '/auth/google' &&
    path !== '/auth/login' &&
    path !== '/auth/register'
  ) {
    const refreshed = await silentRefreshSession();
    if (refreshed) {
      return apiRequest(path, options, true);
    }
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const err = new Error(data?.error || `Request failed (${response.status})`);
    err.status = response.status;
    err.data = data;
    throw err;
  }

  return data;
}

// -----------------------------------------------------------------------------
// Authentication API
// -----------------------------------------------------------------------------

export async function registerUser({ name, email, password }) {
  const data = await apiRequest('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name, email, password }),
  });
  if (data.token) setAuthToken(data.token);
  return {
    token: data.token,
    user: { ...data.user, isAuthenticated: true },
  };
}

export async function loginUser({ email, password }) {
  const data = await apiRequest('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  if (data.token) setAuthToken(data.token);
  return {
    token: data.token,
    user: { ...data.user, isAuthenticated: true },
  };
}

export async function loginWithGoogle(idToken) {
  const data = await apiRequest('/auth/google', {
    method: 'POST',
    body: JSON.stringify({ idToken }),
  });
  if (data.token) setAuthToken(data.token);
  return {
    token: data.token,
    user: { ...data.user, isAuthenticated: true },
  };
}

export async function getUserState() {
  const token = getAuthToken();
  if (!token && !hasFirebaseCurrentUser()) {
    return createGuestUserState();
  }
  try {
    const data = await apiRequest('/auth/me');
    const user = { ...data.user, isAuthenticated: true };
    setCachedUser(user);
    return user;
  } catch {
    // NEVER forcefully log out a user on 401, 429, 500, or network errors!
    const cached = getCachedUser();
    if (cached) return cached;
    return createGuestUserState();
  }
}

// -----------------------------------------------------------------------------
// Catalogue API
// -----------------------------------------------------------------------------

export async function getAllSeries() {
  const data = await apiRequest('/series');
  return Array.isArray(data?.series) ? data.series : [];
}

export async function getSeriesById(seriesId) {
  try {
    const data = await apiRequest(`/series/${encodeURIComponent(seriesId)}`);
    return data?.series || null;
  } catch (err) {
    if (err.status === 404) return null;
    throw err;
  }
}

// -----------------------------------------------------------------------------
// Playback & Entitlement API
// -----------------------------------------------------------------------------

// Pure client-side hint for UI badges; real enforcement happens on GET /api/episodes/:id/play
export function isEpisodeUnlocked(userState, seriesId, episode) {
  if (!episode) return false;
  if (episode.accessType === 'free') return true;
  if (episode.unlockedViaAd) {
    if (!episode.adUnlockExpiresAt || new Date(episode.adUnlockExpiresAt).getTime() > Date.now()) {
      return true;
    }
  }
  if (!userState) return false;
  if (userState.role === 'admin' || userState.role === 'editor') return true;
  if (userState.isVip) return true;
  if ((userState.unlockedSeries || []).includes(seriesId)) return true;
  if ((userState.unlockedEpisodes || []).includes(episode.id)) return true;
  return false;
}

export async function getEpisodePlaybackUrl(episodeId) {
  return apiRequest(`/episodes/${encodeURIComponent(episodeId)}/play`);
}

export async function unlockEpisodeWithAd(episodeId) {
  try {
    const data = await apiRequest(`/episodes/${encodeURIComponent(episodeId)}/ad-unlock`, {
      method: 'POST',
    });
    return {
      ok: Boolean(data.ok),
      user: { ...data.user, isAuthenticated: true },
    };
  } catch (err) {
    if (err.status === 429 && err.data?.user) {
      return {
        ok: false,
        reason: err.data.reason || 'DAILY_LIMIT_REACHED',
        user: { ...err.data.user, isAuthenticated: true },
      };
    }
    throw err;
  }
}

// -----------------------------------------------------------------------------
// Watch History & Watchlist API
// -----------------------------------------------------------------------------

export async function getWatchHistory() {
  if (!getAuthToken()) return [];
  const data = await apiRequest('/history');
  return Array.isArray(data?.history) ? data.history : [];
}

export async function saveWatchProgress(seriesId, episode, currentTime, duration, force = false) {
  const secs = Math.max(0, Math.round(Number(currentTime) || 0));
  const dur = Math.max(1, Math.round(Number(duration) || episode.durationSeconds || 240));
  const pct = Math.min(100, Math.max(2, Math.round((secs / dur) * 100)));

  // Always update local cache immediately for instant UI responsiveness (zero network lag)
  const cached = getCachedUser();
  let nextUserState = cached || createGuestUserState();
  if (getAuthToken() && cached) {
    nextUserState = {
      ...cached,
      watchHistory: {
        ...(cached.watchHistory || {}),
        [episode.id]: {
          seriesId,
          episodeId: episode.id,
          episodeNumber: episode.episodeNumber || 1,
          currentTime: secs,
          duration: dur,
          progressPercent: pct,
          updatedAt: new Date().toISOString(),
        },
      },
    };
    setCachedUser(nextUserState);
  }

  if (!getAuthToken()) {
    return createGuestUserState();
  }

  // Throttle backend MongoDB writes to once every 30s per episode (unless forced on pause/end)
  const now = Date.now();
  const lastSync = lastHistorySyncMap.get(episode.id) || 0;
  if (force || now - lastSync >= WATCH_SYNC_INTERVAL_MS) {
    lastHistorySyncMap.set(episode.id, now);
    apiRequest('/history', {
      method: 'POST',
      body: JSON.stringify({
        seriesId,
        episodeId: episode.id,
        progressSeconds: secs,
      }),
    }).catch(() => {
      // Transient failure will be retried on the next 30s interval or pause
    });
  }

  return nextUserState;
}

export async function toggleSavedSeries(seriesId) {
  if (!getAuthToken()) {
    throw new Error('Please log in to save series to your library.');
  }
  const data = await apiRequest('/auth/watchlist/toggle', {
    method: 'POST',
    body: JSON.stringify({ seriesId }),
  });
  return { ...data.user, isAuthenticated: true };
}

// -----------------------------------------------------------------------------
// Razorpay Payments API
// -----------------------------------------------------------------------------

export async function createPaymentOrder({ type, seriesId }) {
  return apiRequest('/payments/create-order', {
    method: 'POST',
    body: JSON.stringify({
      type,
      ...(seriesId ? { seriesId } : {}),
    }),
  });
}

export async function verifyPayment({ razorpay_order_id, razorpay_payment_id, razorpay_signature }) {
  const data = await apiRequest('/payments/verify', {
    method: 'POST',
    body: JSON.stringify({
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    }),
  });
  return {
    ...data,
    user: { ...data.user, isAuthenticated: true },
  };
}

export async function purchaseSeriesPass(seriesId) {
  return createPaymentOrder({ type: 'series_pass', seriesId });
}

export async function activateVipMembership() {
  return createPaymentOrder({ type: 'vip_monthly' });
}

export async function revokeVipForTesting() {
  return getUserState();
}

// -----------------------------------------------------------------------------
// Admin Dashboard API (requires Admin JWT)
// -----------------------------------------------------------------------------

export async function getAdminStats() {
  if (!getAuthToken()) {
    return {
      totalSeries: 0,
      totalEpisodes: 0,
      freeEpisodes: 0,
      lockedEpisodes: 0,
      activeVipUsers: 0,
      totalRevenue: 0,
      mockVipUsers: 0,
      mockRevenue: 0,
      adUnlocksToday: 0,
    };
  }
  try {
    const data = await apiRequest('/admin/stats');
    return data.stats;
  } catch {
    return {
      totalSeries: 0,
      totalEpisodes: 0,
      freeEpisodes: 0,
      lockedEpisodes: 0,
      activeVipUsers: 0,
      totalRevenue: 0,
      mockVipUsers: 0,
      mockRevenue: 0,
      adUnlocksToday: 0,
    };
  }
}

export async function createSeries(payload) {
  const data = await apiRequest('/admin/series', {
    method: 'POST',
    body: JSON.stringify({
      title: payload.title,
      description: payload.description,
      thumbnailUrl: payload.thumbnail,
      genre: payload.genres,
      seriesPassPrice: Number(payload.seriesPassPrice) || 29,
      dailyAdUnlockLimit: Math.max(0, Math.floor(Number(payload.dailyAdUnlockLimit) || 0)),
      hindiTagline: payload.hindiTagline,
    }),
  });
  const allSeries = await getAllSeries();
  return { series: data.series, allSeries };
}

export async function updateSeries(seriesId, payload) {
  const data = await apiRequest(`/admin/series/${encodeURIComponent(seriesId)}`, {
    method: 'PATCH',
    body: JSON.stringify({
      title: payload.title,
      tagline: payload.tagline,
      hindiTagline: payload.tagline,
      description: payload.description,
      posterUrl: payload.posterUrl,
      thumbnailUrl: payload.posterUrl,
      genres: payload.genres,
      passPrice: Number(payload.passPrice) || 29,
      seriesPassPrice: Number(payload.passPrice) || 29,
      dailyAdUnlockLimit:
        payload.dailyAdUnlockLimit !== undefined
          ? Math.max(0, Math.floor(Number(payload.dailyAdUnlockLimit) || 0))
          : undefined,
    }),
  });
  const allSeries = await getAllSeries();
  return { series: data.series, allSeries };
}

export async function getAdminMediaStatus() {
  try {
    return await apiRequest('/admin/media-status');
  } catch {
    return { r2Configured: false, imagekitConfigured: false };
  }
}

export async function getDraftEpisodes() {
  const data = await apiRequest('/admin/episodes/drafts');
  return Array.isArray(data?.drafts) ? data.drafts : [];
}

export async function updateEpisode(episodeId, payload) {
  const data = await apiRequest(`/admin/episodes/${encodeURIComponent(episodeId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  const allSeries = await getAllSeries();
  return { episode: data.episode, allSeries };
}

export async function getImageKitAuth() {
  return apiRequest('/admin/imagekit-auth');
}

/**
 * Direct browser upload to ImageKit:
 * 1. Fetches { token, expire, signature } from GET /api/admin/imagekit-auth
 * 2. Uploads directly to https://upload.imagekit.io/api/v1/files/upload via FormData
 * 3. Returns data.url
 */
export async function uploadThumbnailToImageKit(file, folder = '/kathaplay/thumbnails') {
  const publicKey = import.meta.env.VITE_IMAGEKIT_PUBLIC_KEY || '';
  if (!publicKey) {
    throw new Error(
      'Missing VITE_IMAGEKIT_PUBLIC_KEY in frontend .env. Add it and restart the dev server.'
    );
  }

  const { token, expire, signature } = await getImageKitAuth();

  const formData = new FormData();
  formData.append('file', file);
  formData.append('fileName', file.name || `thumbnail-${Date.now()}.jpg`);
  formData.append('publicKey', publicKey);
  formData.append('signature', signature);
  formData.append('expire', String(expire));
  formData.append('token', token);
  formData.append('folder', folder);

  const response = await fetch('https://upload.imagekit.io/api/v1/files/upload', {
    method: 'POST',
    body: formData,
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.message || data?.error || `ImageKit upload failed (${response.status}).`);
  }

  if (!data?.url) {
    throw new Error('ImageKit upload completed but did not return a file URL.');
  }

  return data.url;
}

export async function requestThumbnailUploadSignature(folder = 'kathaplay/thumbnails') {
  return apiRequest('/admin/upload-signature', {
    method: 'POST',
    body: JSON.stringify({ folder }),
  });
}

/**
 * Uploads an image file directly from the browser to Cloudinary (default)
 * or ImageKit using a server-signed upload payload, returning the final URL.
 */
export async function uploadThumbnailImage(file, folder = 'kathaplay/thumbnails') {
  const sig = await requestThumbnailUploadSignature(folder);
  const formData = new FormData();
  formData.append('file', file);

  if (sig.provider === 'cloudinary') {
    formData.append('api_key', sig.apiKey);
    formData.append('timestamp', String(sig.timestamp));
    formData.append('signature', sig.signature);
    formData.append('folder', sig.folder);
  } else {
    formData.append('fileName', file.name || `thumb-${Date.now()}.jpg`);
    formData.append('publicKey', sig.publicKey);
    formData.append('token', sig.token);
    formData.append('expire', String(sig.expire));
    formData.append('signature', sig.signature);
    formData.append('folder', sig.folder);
  }

  const response = await fetch(sig.uploadUrl, {
    method: 'POST',
    body: formData,
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error?.message || data?.message || 'Thumbnail upload failed.');
  }

  const finalUrl = data?.secure_url || data?.url;
  if (!finalUrl) {
    throw new Error('Upload succeeded but provider did not return a thumbnail URL.');
  }
  return finalUrl;
}

export async function requestR2UploadUrl({ seriesId, episodeNumber, fileName, contentType }) {
  return apiRequest('/admin/r2-upload-url', {
    method: 'POST',
    body: JSON.stringify({
      seriesId,
      episodeNumber,
      fileName,
      contentType: contentType || 'video/mp4',
    }),
  });
}

/**
 * Uploads an MP4 video File directly from the browser to Cloudflare R2
 * using a presigned PUT URL (bypassing the Express server completely).
 */
export function uploadVideoToR2({ uploadUrl, file, contentType, onProgress }) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);
    xhr.setRequestHeader('Content-Type', contentType || file.type || 'video/mp4');

    if (typeof onProgress === 'function' && xhr.upload) {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          onProgress(Math.round((event.loaded / event.total) * 100));
        }
      };
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(true);
      } else {
        reject(new Error(`Direct R2 upload failed with status ${xhr.status}. Check R2 CORS policy.`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error during direct R2 upload. Check R2 CORS policy.'));
    };

    xhr.send(file);
  });
}

export async function addEpisodeToSeries(payload) {
  const data = await apiRequest('/admin/episodes', {
    method: 'POST',
    body: JSON.stringify({
      seriesId: payload.seriesId,
      episodeNumber: payload.episodeNumber,
      title: payload.title,
      duration: payload.duration,
      durationSeconds: payload.durationSeconds,
      accessType: payload.accessType,
      videoSource: payload.videoSource,
      youtubeVideoId: payload.videoSource === 'youtube' ? payload.sourceValue : undefined,
      r2ObjectKey:
        payload.videoSource === 'r2' ? payload.r2ObjectKey || payload.sourceValue : undefined,
      motionData: payload.videoSource === 'motion' ? payload.motionData : undefined,
      thumbnailUrl: payload.thumbnailUrl || undefined,
      synopsis: payload.synopsis,
    }),
  });
  const allSeries = await getAllSeries();
  const updatedSeries = allSeries.find((s) => s.id === payload.seriesId) || null;
  return { episode: data.episode, series: updatedSeries, allSeries };
}

export async function resetPrototypeData() {
  const [series, user] = await Promise.all([getAllSeries(), getUserState()]);
  return { series, user };
}

// -----------------------------------------------------------------------------
// Admin-ONLY Team Management & Delete APIs
// -----------------------------------------------------------------------------

export async function deleteSeriesById(seriesId) {
  await apiRequest(`/admin/series/${encodeURIComponent(seriesId)}`, {
    method: 'DELETE',
  });
  return getAllSeries();
}

export async function deleteEpisodeById(episodeId) {
  return apiRequest(`/admin/episodes/${encodeURIComponent(episodeId)}`, {
    method: 'DELETE',
  });
}

export async function getAllowedEditors() {
  return apiRequest('/admin/editors');
}

export async function addAllowedEditor(email) {
  return apiRequest('/admin/editors', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function removeAllowedEditor(email) {
  return apiRequest(`/admin/editors/${encodeURIComponent(email)}`, {
    method: 'DELETE',
  });
}

// -----------------------------------------------------------------------------
// Monetization, Ads Config & Rewarded Chapter Unlock APIs
// -----------------------------------------------------------------------------

export async function getAdConfig() {
  try {
    const data = await apiRequest('/ads/config');
    return data?.config || null;
  } catch {
    return null;
  }
}

export async function updateAdConfig(payload) {
  const data = await apiRequest('/admin/ads/config', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return data?.config || null;
}

export async function unlockEpisodeViaAd(episodeId) {
  const deviceId = getDeviceId();
  return apiRequest(`/episodes/${encodeURIComponent(episodeId)}/unlock-via-ad`, {
    method: 'POST',
    body: JSON.stringify({ deviceId }),
  });
}

export async function recordEpisodeView(episodeId) {
  try {
    const deviceId = getDeviceId();
    return await apiRequest(`/episodes/${encodeURIComponent(episodeId)}/view`, {
      method: 'POST',
      body: JSON.stringify({ deviceId }),
    });
  } catch {
    return null;
  }
}

export async function getViewsAnalytics() {
  return apiRequest('/admin/analytics/views');
}

// -----------------------------------------------------------------------------
// Episode Comments APIs
// -----------------------------------------------------------------------------

export async function getEpisodeComments(episodeId) {
  return apiRequest(`/episodes/${encodeURIComponent(episodeId)}/comments`);
}

export async function postEpisodeComment(episodeId, text) {
  return apiRequest(`/episodes/${encodeURIComponent(episodeId)}/comments`, {
    method: 'POST',
    body: JSON.stringify({ text }),
  });
}

export async function toggleCommentLike(commentId) {
  return apiRequest(`/comments/${encodeURIComponent(commentId)}/like`, {
    method: 'POST',
  });
}

export async function deleteComment(commentId) {
  return apiRequest(`/comments/${encodeURIComponent(commentId)}`, {
    method: 'DELETE',
  });
}

export async function toggleCommentPin(commentId) {
  return apiRequest(`/comments/${encodeURIComponent(commentId)}/pin`, {
    method: 'PATCH',
  });
}
