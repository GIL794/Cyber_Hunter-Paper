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

(apiClient.interceptors.response.use as (onFulfilled: (r: unknown) => unknown, onRejected?: (e: unknown) => unknown) => void)(
  (response) => (response as { data: unknown }).data,
  (error: unknown) => {
    if ((error as { response?: { status?: number } })?.response?.status === 401) {
      setAccessToken(null);
    }
    return Promise.reject(error);
  }
);

export interface Api {
  get<T = unknown>(url: string, opts?: { params?: Record<string, unknown>; signal?: AbortSignal }): Promise<T>;
  post<T = unknown>(url: string, data?: unknown): Promise<T>;
  put<T = unknown>(url: string, data?: unknown): Promise<T>;
  delete<T = unknown>(url: string): Promise<T>;
  getAdminStats(): Promise<unknown>;
  getAdminUsers(page?: number, page_size?: number): Promise<unknown>;
  updateOnboarding(data: unknown): Promise<unknown>;
  invalidateCache(prefix: string): void;
  _clearCache(): void;
}

const api = {
  get: <T = unknown>(url: string, opts?: { params?: Record<string, unknown>; signal?: AbortSignal }) =>
    apiClient.get(url, opts) as Promise<T>,
  post: <T = unknown>(url: string, data?: unknown) => apiClient.post(url, data) as Promise<T>,
  put: <T = unknown>(url: string, data?: unknown) => apiClient.put(url, data) as Promise<T>,
  delete: <T = unknown>(url: string) => apiClient.delete(url) as Promise<T>,
  getAdminStats: () => apiClient.get('/api/admin/stats') as Promise<unknown>,
  getAdminUsers: (page = 1, page_size = 20) =>
    apiClient.get('/api/admin/users', { params: { page, page_size } }) as Promise<unknown>,
  updateOnboarding: (data: unknown) => apiClient.put('/api/users/me', data) as Promise<unknown>,
  invalidateCache: () => {},
  _clearCache: () => {},
} as Api;

export default api;
