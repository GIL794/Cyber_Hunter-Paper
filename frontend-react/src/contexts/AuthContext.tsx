/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../api';
import { getAccessToken, setAccessToken } from '../authToken';
import { queryKeys } from '../queryKeys';
import type { User } from '../types';

type RefreshReply = { access_token: string };

let pendingRefresh: Promise<RefreshReply> | undefined;

function refreshAccess(): Promise<RefreshReply> {
  const request = async () => api.post<RefreshReply>('/api/auth/refresh');
  const lockedRequest = async () => navigator.locks
    ? await navigator.locks.request('cyber-hunter-refresh', request)
    : await request();

  pendingRefresh ??= lockedRequest().finally(() => { pendingRefresh = undefined; });
  return pendingRefresh;
}

/** Decode a JWT and return the exp claim (ms epoch), or null if unreadable. */
function getTokenExpiry(token: string): number | null {
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    return typeof payload.exp === 'number' ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<{ access_token: string; user_id: number }>;
  register: (username: string, email: string, password: string) => Promise<{ access_token: string; user_id: number }>;
  logout: () => void;
  refreshUser: () => Promise<User | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

interface AuthProviderProps {
  children: React.ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps): JSX.Element {
  const queryClient = useQueryClient();
  const [tokenInfo, setTokenInfo] = useState(() => ({ token: getAccessToken() }));
  const [restoring, setRestoring] = useState(() => !getAccessToken());

  useEffect(() => {
    localStorage.removeItem('token');
    if (getAccessToken()) return;
    let cancelled = false;
    void refreshAccess().then((reply) => {
      if (!cancelled && reply?.access_token && !getAccessToken()) {
        setAccessToken(reply.access_token);
        setTokenInfo({ token: reply.access_token });
      }
    }).catch(() => undefined).finally(() => {
      if (!cancelled) setRestoring(false);
    });
    return () => { cancelled = true; };
  }, []);

  const { data: user = null, isLoading, refetch } = useQuery({
    queryKey: queryKeys.authUser('me'),
    enabled: !!tokenInfo.token,
    queryFn: async () => {
      try {
        const userData = await api.get<User>('/api/users/me');
        return userData;
      } catch (error) {
        console.error('Auth check failed:', error);
        setAccessToken(null);
        setTokenInfo({ token: null });
        return null;
      }
    }
  });

  const loading = restoring || (!!tokenInfo.token && isLoading);

  const logout = useCallback(() => {
    setAccessToken(null);
    void (pendingRefresh?.catch(() => undefined) ?? Promise.resolve())
      .then(() => api.post('/api/auth/logout'))
      .catch(() => undefined);
    setTokenInfo({ token: null });
    queryClient.removeQueries({ queryKey: ['authUser'] });
  }, [queryClient]);

  // --- Proactive token refresh ------------------------------------------------
  // Reads the exp from the current JWT, then sets a timer to refresh at 80% of
  // the remaining lifetime. A refreshed access token stays in memory.
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleRefresh = useCallback((token: string) => {
    if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);

    const expiry = getTokenExpiry(token);
    if (!expiry) return;

    const now = Date.now();
    const remaining = expiry - now;           // ms until expiry
    if (remaining <= 0) return;               // already expired

    const delay = Math.max(remaining * 0.8, 5_000); // fire at 80%, min 5 s

    refreshTimerRef.current = setTimeout(async () => {
      try {
        const res = await refreshAccess();
        if (getAccessToken() !== token) return;
        setAccessToken(res.access_token);
        setTokenInfo((prev) => ({ ...prev, token: res.access_token }));
      } catch {
        // Token has already expired or user was deactivated — log out cleanly
        logout();
      }
    }, delay);
  }, [logout]);

  // Kick off (or cancel) the timer whenever the stored token changes
  useEffect(() => {
    if (tokenInfo.token) {
      scheduleRefresh(tokenInfo.token);
    } else {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    }
    return () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    };
  }, [tokenInfo.token, scheduleRefresh]);
  // ---------------------------------------------------------------------------

  const loginMutation = useMutation({
    mutationFn: ({ username, password }: { username: string; password: string }) =>
      api.post<{ access_token: string; user_id: number }>('/api/auth/login', { username, password }),
    onSuccess: (response) => {
      setAccessToken(response.access_token);
      setTokenInfo({ token: response.access_token });
    },
  });

  const registerMutation = useMutation({
    mutationFn: ({ username, email, password }: { username: string; email: string; password: string }) =>
      api.post<{ access_token: string; user_id: number }>('/api/auth/register', { username, email, password }),
    onSuccess: (response) => {
      setAccessToken(response.access_token);
      setTokenInfo({ token: response.access_token });
    },
  });

  const login = useCallback(
    (username: string, password: string) => loginMutation.mutateAsync({ username, password }),
    [loginMutation]
  );

  const register = useCallback(
    (username: string, email: string, password: string) => registerMutation.mutateAsync({ username, email, password }),
    [registerMutation]
  );

  const refreshUser = useCallback(async (): Promise<User | null> => {
    const res = await refetch();
    return res.data ?? null;
  }, [refetch]);

  const value = useMemo(
    () => ({
      user,
      loading,
      login,
      register,
      logout,
      refreshUser,
    }),
    [user, loading, login, register, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
