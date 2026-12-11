import axios from 'axios';
import { apiBaseUrl, getAccessToken, setAccessToken } from './authToken';


const apiClient = axios.create({
  baseURL: apiBaseUrl,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use(
  (config) => {
    const token = getAccessToken();
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

(apiClient.interceptors.response.use as (fulfilled: (r: { data: unknown }) => unknown, rejected?: (err: unknown) => unknown) => number)(
  (response: { data: unknown }) => response.data,
  (error: unknown) => {
    if ((error as { response?: { status?: number } })?.response?.status === 401) {
      setAccessToken(null);
      _cache.clear();
      _inflight.clear();
    }
    return Promise.reject(error);
  }
);

const GET_CACHE_TTL = 30_000;
const _cache = new Map<string, { data: unknown; ts: number }>();
const _inflight = new Map<string, Promise<unknown>>();

function cachedGet(url: string, opts?: { params?: Record<string, unknown>; signal?: AbortSignal }): Promise<unknown> {
  const token = getAccessToken();
  const key = JSON.stringify([token, url, opts?.params]);
  const hit = _cache.get(key);
  if (hit && Date.now() - hit.ts < GET_CACHE_TTL) {
    return Promise.resolve(hit.data);
  }

  if (_inflight.has(key)) return _inflight.get(key)!;

  const promise = (apiClient.get(url, opts) as Promise<unknown>)
    .then((data: unknown) => {
      _cache.set(key, { data, ts: Date.now() });
      return data;
    });

  // Intercept the promise to clean up _inflight
  const cleanupPromise = promise.finally(() => {
    if (_inflight.get(key) === cleanupPromise) {
      _inflight.delete(key);
    }
  });

  // If the request specifically gets aborted via AbortSignal, we must forcefully remove it 
  // from inflight synchronously to prevent the next request from catching the doomed promise.
  if (opts?.signal) {
    opts.signal.addEventListener('abort', () => {
      if (_inflight.get(key) === cleanupPromise) {
        _inflight.delete(key);
      }
    });
  }

  _inflight.set(key, cleanupPromise);
  return cleanupPromise;
}

function invalidateCache(prefix: string): void {
  for (const key of _cache.keys()) {
    const [, url] = JSON.parse(key) as [string | null, string];
    if (url.startsWith(prefix)) _cache.delete(key);
  }
}

export interface ApiClientWithCache {
  get: (url: string, opts?: { params?: Record<string, unknown>; signal?: AbortSignal }) => Promise<unknown>;
  post: (url: string, data?: unknown) => Promise<unknown>;
  put: (url: string, data?: unknown) => Promise<unknown>;
  delete: (url: string) => Promise<unknown>;
  getAdminStats: () => Promise<unknown>;
  getAdminUsers: (page?: number, limit?: number) => Promise<unknown>;
  updateOnboarding: (data: unknown) => Promise<unknown>;
  invalidateCache: (prefix: string) => void;
  _clearCache: () => void;
}

const apiExport: ApiClientWithCache = {
  get: (url, opts) => cachedGet(url, opts as { params?: Record<string, unknown>; signal?: AbortSignal } | undefined),
  post: (url, data) => {
    invalidateCache(url);
    return apiClient.post(url, data).then((r: unknown) => r) as Promise<unknown>;
  },
  put: (url, data) => {
    invalidateCache(url);
    return apiClient.put(url, data).then((r: unknown) => r) as Promise<unknown>;
  },
  delete: (url) => {
    invalidateCache(url);
    return apiClient.delete(url).then((r: unknown) => r) as Promise<unknown>;
  },
  getAdminStats: () => cachedGet('/api/admin/stats'),
  getAdminUsers: (page = 1, limit = 20) =>
    apiClient.get('/api/admin/users', { params: { page, limit } }).then((r: unknown) => r) as Promise<unknown>,
  updateOnboarding: (data) => apiClient.put('/api/users/me', data).then((r: unknown) => r) as Promise<unknown>,
  invalidateCache,
  _clearCache: () => {
    _cache.clear();
    _inflight.clear();
  },
};

export default apiExport;
