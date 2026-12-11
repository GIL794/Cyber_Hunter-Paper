/**
 * Tests for AuthContext — login, register, logout, token persistence.
 */
import React from 'react';
import { act, waitFor } from '@testing-library/react';
import { renderWithProviders as render } from './test-utils';

vi.mock('../api', () => ({
  __esModule: true,
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

import api from '../api';
import { getAccessToken, setAccessToken } from '../authToken';
import { AuthProvider, useAuth } from '../contexts/AuthContext';

const mockApi = api as unknown as { get: any; post: any; put: any; delete: any };

function AuthConsumer({ onRender }: { onRender: (auth: ReturnType<typeof useAuth>) => void }) {
  const auth = useAuth();
  onRender(auth);
  return (
    <div>
      <span data-testid="user">{auth.user ? auth.user.username : 'none'}</span>
      <span data-testid="loading">{String(auth.loading)}</span>
    </div>
  );
}

describe('AuthContext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    setAccessToken(null);
    mockApi.post.mockReset().mockRejectedValue(new Error('No refresh cookie'));
  });

  test('provides default state (no user, loading then false)', async () => {
    const onRender = vi.fn();

    await act(async () => {
      render(
        <AuthProvider>
          <AuthConsumer onRender={onRender} />
        </AuthProvider>
      );
    });

    const lastCall = onRender.mock.calls[onRender.mock.calls.length - 1][0];
    expect(lastCall.user).toBeNull();
    expect(lastCall.loading).toBe(false);
  });

  test('useAuth throws outside AuthProvider', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => { });
    expect(() => {
      render(<AuthConsumer onRender={() => { }} />);
    }).toThrow('useAuth must be used within AuthProvider');
    spy.mockRestore();
  });

  test('checkAuth restores user from the refresh cookie', async () => {
    const mockUser = { id: '123', username: 'agent47' };
    mockApi.post.mockResolvedValueOnce({ access_token: 'valid-jwt' });
    mockApi.get.mockResolvedValueOnce(mockUser);

    const onRender = vi.fn();

    await act(async () => {
      render(
        <AuthProvider>
          <AuthConsumer onRender={onRender} />
        </AuthProvider>
      );
    });

    await waitFor(() => {
      const lastCall = onRender.mock.calls[onRender.mock.calls.length - 1][0];
      expect(lastCall.user).toEqual(mockUser);
    });

    expect(mockApi.get).toHaveBeenCalledWith('/api/users/me');
  });

  test('checkAuth clears token on API error', async () => {
    mockApi.post.mockResolvedValueOnce({ access_token: 'expired-jwt' });
    mockApi.get.mockRejectedValueOnce(new Error('401'));

    const onRender = vi.fn();

    await act(async () => {
      render(
        <AuthProvider>
          <AuthConsumer onRender={onRender} />
        </AuthProvider>
      );
    });

    await waitFor(() => {
      expect(getAccessToken()).toBeNull();
      expect(localStorage.getItem('token')).toBeNull();
    });
  });

  test('login stores token and fetches user', async () => {
    const loginResponse = { access_token: 'new-jwt', user_id: 'u1' };
    const userData = { id: 'u1', username: 'testuser' };

    mockApi.get.mockResolvedValueOnce(userData);

    const onRender = vi.fn();

    await act(async () => {
      render(
        <AuthProvider>
          <AuthConsumer onRender={onRender} />
        </AuthProvider>
      );
    });

    const auth = onRender.mock.calls[onRender.mock.calls.length - 1][0];
    await act(async () => {
      mockApi.post.mockResolvedValueOnce(loginResponse);
      await auth.login('testuser', 'password123');
    });

    expect(localStorage.getItem('token')).toBeNull();
    expect(getAccessToken()).toBe('new-jwt');
    expect(mockApi.post).toHaveBeenCalledWith('/api/auth/login', {
      username: 'testuser',
      password: 'password123',
    });
  });

  test('register stores token and fetches user', async () => {
    const regResponse = { access_token: 'reg-jwt', user_id: 'u2' };
    const userData = { id: 'u2', username: 'newuser' };

    mockApi.get.mockResolvedValueOnce(userData);

    const onRender = vi.fn();

    await act(async () => {
      render(
        <AuthProvider>
          <AuthConsumer onRender={onRender} />
        </AuthProvider>
      );
    });

    const auth = onRender.mock.calls[onRender.mock.calls.length - 1][0];
    await act(async () => {
      mockApi.post.mockResolvedValueOnce(regResponse);
      await auth.register('newuser', 'new@test.com', 'password123');
    });

    expect(localStorage.getItem('token')).toBeNull();
    expect(getAccessToken()).toBe('reg-jwt');
    expect(mockApi.post).toHaveBeenCalledWith('/api/auth/register', {
      username: 'newuser',
      email: 'new@test.com',
      password: 'password123',
    });
  });

  test('logout revokes the server session and clears the memory token', async () => {
    const mockUser = { id: '123', username: 'agent47' };
    mockApi.post.mockResolvedValueOnce({ access_token: 'valid-jwt' });
    mockApi.get.mockResolvedValueOnce(mockUser);

    const onRender = vi.fn();

    await act(async () => {
      render(
        <AuthProvider>
          <AuthConsumer onRender={onRender} />
        </AuthProvider>
      );
    });

    await waitFor(() => {
      const lastCall = onRender.mock.calls[onRender.mock.calls.length - 1][0];
      expect(lastCall.user).toEqual(mockUser);
    });

    const auth = onRender.mock.calls[onRender.mock.calls.length - 1][0];
    act(() => {
      mockApi.post.mockResolvedValueOnce(undefined);
      auth.logout();
    });

    await waitFor(() => {
      expect(getAccessToken()).toBeNull();
      expect(mockApi.post).toHaveBeenCalledWith('/api/auth/logout');
      expect(localStorage.getItem('token')).toBeNull();
    });
  });

  test('login rethrows API errors', async () => {

    const onRender = vi.fn();

    await act(async () => {
      render(
        <AuthProvider>
          <AuthConsumer onRender={onRender} />
        </AuthProvider>
      );
    });

    const auth = onRender.mock.calls[onRender.mock.calls.length - 1][0];
    mockApi.post.mockRejectedValueOnce(new Error('Invalid credentials'));
    await expect(auth.login('bad', 'creds')).rejects.toThrow('Invalid credentials');
  });
});
