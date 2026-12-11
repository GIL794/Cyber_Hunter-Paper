import axios from 'axios';
import { apiBaseUrl, getAccessToken } from '../authToken';

const instance = axios.create({
  baseURL: apiBaseUrl,
  withCredentials: true,
});

instance.interceptors.request.use(
  (config) => {
    const token = getAccessToken();
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

(instance.interceptors.response.use as (onFulfilled: (r: unknown) => unknown) => void)(
  (response) => (response as { data: unknown }).data
);

export interface ApiClient {
  get<T = unknown>(url: string, config?: object): Promise<T>;
  post<T = unknown>(url: string, data?: unknown, config?: object): Promise<T>;
  put<T = unknown>(url: string, data?: unknown, config?: object): Promise<T>;
  delete<T = unknown>(url: string, config?: object): Promise<T>;
}

const api: ApiClient = instance as unknown as ApiClient;
export default api;
