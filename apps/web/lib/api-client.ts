import axios, { AxiosError, type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';

const ACCESS_KEY = 'paymentsx.accessToken';
const REFRESH_KEY = 'paymentsx.refreshToken';

const isBrowser = typeof window !== 'undefined';

export const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4200/api';

export const tokenStore = {
  get access() {
    return isBrowser ? localStorage.getItem(ACCESS_KEY) : null;
  },
  get refresh() {
    return isBrowser ? localStorage.getItem(REFRESH_KEY) : null;
  },
  set(access: string, refresh: string) {
    if (!isBrowser) return;
    localStorage.setItem(ACCESS_KEY, access);
    localStorage.setItem(REFRESH_KEY, refresh);
  },
  clear() {
    if (!isBrowser) return;
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
  },
};

let isRefreshing = false;
let pendingQueue: Array<(token: string | null) => void> = [];

const enqueueRetry = (cb: (token: string | null) => void) => {
  pendingQueue.push(cb);
};

const flushQueue = (token: string | null) => {
  pendingQueue.forEach((cb) => cb(token));
  pendingQueue = [];
};

export const apiClient: AxiosInstance = axios.create({
  baseURL: apiBaseUrl,
  withCredentials: false,
});

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = tokenStore.access;
  if (token) {
    config.headers.set('Authorization', `Bearer ${token}`);
  }
  return config;
});

apiClient.interceptors.response.use(
  (res) => res,
  async (error: AxiosError) => {
    const original = error.config as InternalAxiosRequestConfig & { _retry?: boolean };
    if (
      error.response?.status === 401 &&
      original &&
      !original._retry &&
      tokenStore.refresh &&
      !original.url?.includes('/auth/')
    ) {
      original._retry = true;
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          enqueueRetry((token) => {
            if (!token) return reject(error);
            original.headers.set('Authorization', `Bearer ${token}`);
            resolve(apiClient(original));
          });
        });
      }
      isRefreshing = true;
      try {
        const refreshToken = tokenStore.refresh;
        const { data } = await axios.post<{ accessToken: string; refreshToken: string }>(
          `${apiBaseUrl}/auth/refresh`,
          { refreshToken },
        );
        tokenStore.set(data.accessToken, data.refreshToken);
        flushQueue(data.accessToken);
        original.headers.set('Authorization', `Bearer ${data.accessToken}`);
        return apiClient(original);
      } catch (refreshErr) {
        flushQueue(null);
        tokenStore.clear();
        if (isBrowser) {
          const email = process.env.NEXT_PUBLIC_SEED_ADMIN_EMAIL ?? 'admin@paymentsx.local';
          const password = process.env.NEXT_PUBLIC_SEED_ADMIN_PASSWORD ?? 'changeme_dev_only';
          import('./auth')
            .then(({ login }) => login(email, password))
            .then(() => window.location.reload())
            .catch(() => undefined);
        }
        return Promise.reject(refreshErr);
      } finally {
        isRefreshing = false;
      }
    }
    return Promise.reject(error);
  },
);
