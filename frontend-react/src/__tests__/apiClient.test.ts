import { describe, test, expect, vi, beforeEach } from 'vitest';

const { requestHandlers, responseHandlers, mockAxiosInstance } = vi.hoisted(() => {
  const reqHandlers: Array<{ fulfilled: (cfg: any) => any; rejected: (err: any) => any }> = [];
  const resHandlers: Array<{ fulfilled: (res: any) => any; rejected: (err: any) => any }> = [];
  const instance = {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
    interceptors: {
      request: {
        use: vi.fn((fulfilled, rejected) => {
          reqHandlers.push({ fulfilled, rejected });
          return 0;
        }),
      },
      response: {
        use: vi.fn((fulfilled, rejected) => {
          resHandlers.push({ fulfilled, rejected });
          return 0;
        }),
      },
    },
  };
  return {
    requestHandlers: reqHandlers,
    responseHandlers: resHandlers,
    mockAxiosInstance: instance,
  };
});

vi.mock('axios', () => ({
  default: {
    create: vi.fn(() => mockAxiosInstance),
  },
}));

import apiClient from '../apiClient';
import { getAccessToken, setAccessToken } from '../authToken';

describe('apiClient', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiClient._clearCache();
    localStorage.clear();
    setAccessToken(null);
  });

  test('request interceptor attaches Bearer token when present and passes errors through', async () => {
    const { fulfilled, rejected } = requestHandlers[0];

    const noTok = fulfilled({ headers: {} });
    expect(noTok.headers.Authorization).toBeUndefined();

    setAccessToken('jwt-123');
    const withTok = fulfilled({ headers: {} });
    expect(withTok.headers.Authorization).toBe('Bearer jwt-123');

    await expect(rejected(new Error('req-fail'))).rejects.toThrow('req-fail');
  });

  test('response interceptor unwraps response.data and clears auth on 401', async () => {
    const { fulfilled, rejected } = responseHandlers[0];
    expect(fulfilled({ data: { ok: true } })).toEqual({ ok: true });

    setAccessToken('stale');

    const err401 = { response: { status: 401 } };
    await expect(rejected(err401)).rejects.toBe(err401);
    expect(localStorage.getItem('token')).toBeNull();
    expect(getAccessToken()).toBeNull();

    const err500 = { response: { status: 500 } };
    await expect(rejected(err500)).rejects.toBe(err500);
  });

  test('caches GET responses, deduplicates inflight requests, and handles AbortSignal', async () => {
    let resolvePending!: (val: unknown) => void;
    mockAxiosInstance.get.mockImplementationOnce(
      () => new Promise((res) => { resolvePending = res; })
    );

    const p1 = apiClient.get('/api/items');
    const p2 = apiClient.get('/api/items');
    expect(mockAxiosInstance.get).toHaveBeenCalledTimes(1);

    resolvePending([{ id: 1 }]);
    expect(await p1).toEqual([{ id: 1 }]);
    expect(await p2).toEqual([{ id: 1 }]);

    const cached = await apiClient.get('/api/items');
    expect(cached).toEqual([{ id: 1 }]);
    expect(mockAxiosInstance.get).toHaveBeenCalledTimes(1);

    const controller = new AbortController();
    mockAxiosInstance.get
      .mockImplementationOnce(() => new Promise(() => {}))
      .mockResolvedValueOnce({ fresh: true });

    void apiClient.get('/api/slow', { signal: controller.signal });
    controller.abort();
    const fresh = await apiClient.get('/api/slow');
    expect(fresh).toEqual({ fresh: true });
    expect(mockAxiosInstance.get).toHaveBeenCalledTimes(3);
  });

  test('post, put, delete invalidate cache prefix and helper methods forward correctly', async () => {
    mockAxiosInstance.get.mockResolvedValue({ count: 10 });
    mockAxiosInstance.post.mockResolvedValue({ created: true });
    mockAxiosInstance.put.mockResolvedValue({ updated: true });
    mockAxiosInstance.delete.mockResolvedValue({ deleted: true });

    await apiClient.get('/api/scenarios');
    expect(await apiClient.post('/api/scenarios', { title: 'A' })).toEqual({ created: true });
    await apiClient.get('/api/scenarios');
    expect(mockAxiosInstance.get).toHaveBeenCalledTimes(2);

    expect(await apiClient.put('/api/scenarios', { title: 'B' })).toEqual({ updated: true });
    expect(await apiClient.delete('/api/scenarios')).toEqual({ deleted: true });

    expect(await apiClient.getAdminStats()).toEqual({ count: 10 });
    expect(await apiClient.getAdminUsers(2, 50)).toEqual({ count: 10 });
    expect(mockAxiosInstance.get).toHaveBeenCalledWith('/api/admin/users', { params: { page: 2, limit: 50 } });

    expect(await apiClient.updateOnboarding({ familiarity_level: 'beginner' })).toEqual({ updated: true });
    expect(mockAxiosInstance.put).toHaveBeenCalledWith('/api/users/me', { familiarity_level: 'beginner' });
  });
});
