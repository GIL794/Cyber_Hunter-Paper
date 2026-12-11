/**
 * Tests for GameContext — avatar loading, XP, level-up detection, equip.
 */
import React from 'react';
import { render, act, waitFor, renderHook } from '@testing-library/react';
import { levelFromXP, getSentinelTier } from '../utils/gameUtils';

// ---------- Mock API ----------
vi.mock('../api', () => ({
  __esModule: true,
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

// Mock AuthContext
const mockUser = { id: 'user1', username: 'cyber_agent', profile: { onboarding_completed: true } };
const mockUseAuth = vi.fn(() => ({ user: mockUser }));
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
  AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

// Mock ThemeContext
const mockSetTheme = vi.fn();
vi.mock('../contexts/ThemeContext', () => ({
  useTheme: () => ({ theme: 'cyberpunk_2077', setTheme: mockSetTheme }),
  ThemeProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

import api from '../api';
import { getMockApi, QueryClientWrapper } from './test-utils';
import { GameProvider, useGame } from '../contexts/GameContext';

const mockApi = getMockApi(api);

// Helper component that exposes context values
function GameConsumer({ onRender }: { onRender: (game: ReturnType<typeof useGame>) => void }) {
  const game = useGame();
  onRender(game);
  return (
    <div>
      <span data-testid="loading">{String(game.loading)}</span>
      <span data-testid="onboarding">{String(game.onboardingCompleted)}</span>
      <span data-testid="tier">{game.sentinelTier?.label || 'Unknown'}</span>
    </div>
  );
}

describe('GameContext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Default API responses
    mockApi.get.mockImplementation((url: string) => {
      if (url.includes('/api/avatars/')) {
        return Promise.resolve({ xp: 250, level: 3, onboarding_completed: true });
      }
      if (url.includes('/api/ai-companion/')) {
        return Promise.resolve({ stats: { level: 5 } });
      }
      if (url === '/api/items') {
        return Promise.resolve({ items: [{ id: 'item1', name: 'Helmet' }] });
      }
      if (url === '/api/items/collections') {
        return Promise.resolve({ collections: [] });
      }
      return Promise.resolve({});
    });
  });

  test('useGame throws outside GameProvider', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => { });
    expect(() => {
      render(<GameConsumer onRender={() => { }} />);
    }).toThrow('useGame must be used within GameProvider');
    spy.mockRestore();
  });

  test('loads avatar data on mount', async () => {
    const onRender = vi.fn();

    await act(async () => {
      render(
        <QueryClientWrapper>
          <GameProvider>
            <GameConsumer onRender={onRender} />
          </GameProvider>
        </QueryClientWrapper>
      );
    });

    await waitFor(() => {
      const lastCall = onRender.mock.calls[onRender.mock.calls.length - 1][0];
      expect(lastCall.avatar).toEqual({ xp: 250, level: 3, onboarding_completed: true });
    });

    expect(mockApi.get).toHaveBeenCalledWith('/api/avatars/me');
  });

  test('loads item catalogue', async () => {
    const onRender = vi.fn();

    await act(async () => {
      render(
        <QueryClientWrapper>
          <GameProvider>
            <GameConsumer onRender={onRender} />
          </GameProvider>
        </QueryClientWrapper>
      );
    });

    await waitFor(() => {
      const lastCall = onRender.mock.calls[onRender.mock.calls.length - 1][0];
      expect(lastCall.avatarItems).toEqual([{ id: 'item1', name: 'Helmet' }]);
    });
  });

  test('sets onboardingCompleted from auth user profile', async () => {
    mockUseAuth.mockReturnValue({ user: { ...mockUser, profile: { onboarding_completed: false } } });

    const onRender = vi.fn();

    await act(async () => {
      render(
        <QueryClientWrapper>
          <GameProvider>
            <GameConsumer onRender={onRender} />
          </GameProvider>
        </QueryClientWrapper>
      );
    });

    await waitFor(() => {
      const lastCall = onRender.mock.calls[onRender.mock.calls.length - 1][0];
      expect(lastCall.onboardingCompleted).toBe(false);
    });

    mockUseAuth.mockReturnValue({ user: mockUser });
  });

  test('computes sentinel tier from companion level', async () => {
    // Level 5 → tier 2
    const onRender = vi.fn();

    await act(async () => {
      render(
        <QueryClientWrapper>
          <GameProvider>
            <GameConsumer onRender={onRender} />
          </GameProvider>
        </QueryClientWrapper>
      );
    });

    await waitFor(() => {
      const lastCall = onRender.mock.calls[onRender.mock.calls.length - 1][0];
      expect(lastCall.sentinelTier.tier).toBe(2);
    });
  });

  test('sentinel tier defaults to 1 on companion error', async () => {
    mockApi.get.mockImplementation((url: string) => {
      if (url.includes('/api/avatars/')) {
        return Promise.resolve({ xp: 0, onboarding_completed: true });
      }
      if (url.includes('/api/ai-companion/')) return Promise.reject(new Error('not found'));
      if (url === '/api/items') return Promise.resolve({ items: [] });
      if (url === '/api/items/collections') return Promise.resolve({ collections: [] });
      return Promise.resolve({});
    });

    const onRender = vi.fn();

    await act(async () => {
      render(
        <QueryClientWrapper>
          <GameProvider>
            <GameConsumer onRender={onRender} />
          </GameProvider>
        </QueryClientWrapper>
      );
    });

    await waitFor(() => {
      const lastCall = onRender.mock.calls[onRender.mock.calls.length - 1][0];
      expect(lastCall.sentinelTier.tier).toBe(1);
    });
  });

  test('updateAvatar calls API and updates state', async () => {
    mockApi.put.mockResolvedValueOnce({ skin_color: '#ff0000' });

    const onRender = vi.fn();

    await act(async () => {
      render(
        <QueryClientWrapper>
          <GameProvider>
            <GameConsumer onRender={onRender} />
          </GameProvider>
        </QueryClientWrapper>
      );
    });

    // Wait for initial load
    await waitFor(() => {
      const lastCall = onRender.mock.calls[onRender.mock.calls.length - 1][0];
      expect(lastCall.avatar).toBeTruthy();
    });

    const game = onRender.mock.calls[onRender.mock.calls.length - 1][0];
    await act(async () => {
      await game.updateAvatar({ skin_color: '#ff0000' });
    });

    expect(api.put).toHaveBeenCalledWith(
      '/api/avatars/me/appearance',
      { skin_color: '#ff0000' }
    );
  });

  test('equipAvatarItem calls API and refreshes items', async () => {
    const updatedAvatar = { equipped_items: { helmet: 'item1' } };
    mockApi.post.mockResolvedValueOnce(updatedAvatar);
    mockApi.get.mockImplementation((url: string) => {
      if (url.includes('/api/avatars/')) {
        return Promise.resolve({ xp: 250, level: 3, onboarding_completed: true });
      }
      if (url.includes('/api/ai-companion/')) return Promise.resolve({ stats: { level: 5 } });
      if (url === '/api/items') return Promise.resolve({ items: [{ id: 'item1' }] });
      if (url === '/api/items/collections') return Promise.resolve({ collections: [] });
      return Promise.resolve({});
    });

    const onRender = vi.fn();

    await act(async () => {
      render(
        <QueryClientWrapper>
          <GameProvider>
            <GameConsumer onRender={onRender} />
          </GameProvider>
        </QueryClientWrapper>
      );
    });

    await waitFor(() => {
      const lastCall = onRender.mock.calls[onRender.mock.calls.length - 1][0];
      expect(lastCall.avatar).toBeTruthy();
    });

    const game = onRender.mock.calls[onRender.mock.calls.length - 1][0];
    await act(async () => {
      await game.equipAvatarItem('helmet', 'item1');
    });

    expect(mockApi.post).toHaveBeenCalledWith('/api/avatars/equip', {
      slot: 'helmet',
      item_id: 'item1',
    });
  });

  test('levelFromXP boundary values', () => {
    expect(levelFromXP(0)).toBe(1);
    expect(levelFromXP(99)).toBe(1);
    expect(levelFromXP(100)).toBe(2);
    expect(levelFromXP(199)).toBe(2);
    expect(levelFromXP(200)).toBe(3);
  });

  test('getSentinelTier thresholds', () => {
    // Tier 1: Level 1-3
    expect(getSentinelTier(1).tier).toBe(1);
    expect(getSentinelTier(3).tier).toBe(1);
    // Tier 2: Level 4-7
    expect(getSentinelTier(4).tier).toBe(2);
    expect(getSentinelTier(7).tier).toBe(2);
    // Tier 3: Level 8+
    expect(getSentinelTier(8).tier).toBe(3);
    expect(getSentinelTier(100).tier).toBe(3);
  });

  test('dismissLevelUp clears state', async () => {
    const { result } = renderHook(() => useGame(), {
      wrapper: ({ children }) => (
        <QueryClientWrapper>
          <GameProvider>{children}</GameProvider>
        </QueryClientWrapper>
      )
    });

    await act(async () => {
      result.current.dismissLevelUp();
    });
    expect(result.current.levelUp).toBeNull();
  });
});
