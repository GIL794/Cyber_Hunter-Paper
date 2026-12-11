/**
 * Tests for useAICompanion hook — loading, sending messages.
 */
import { renderHook, act, waitFor } from '@testing-library/react';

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

import api from '../api';
import { getMockApi, QueryClientWrapper } from './test-utils';
import { useAICompanion } from '../hooks/useAICompanion';

const mockApi = getMockApi(api);

describe('useAICompanion', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('loads companion data on mount when userId is provided', async () => {
    const companionData = {
      name: 'Sentinel',
      stats: { level: 3, xp: 150 },
      conversation_history: [
        { user_message: 'hello', companion_response: 'hi there' },
      ],
    };
    mockApi.get.mockResolvedValueOnce(companionData);

    const { result } = renderHook(() => useAICompanion('user1'), { wrapper: QueryClientWrapper });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.companion).toEqual(companionData);
    expect(result.current.messages).toHaveLength(1);
    expect(mockApi.get).toHaveBeenCalledWith('/api/ai-companion/me');
  });

  test('does not load when userId is falsy', async () => {
    const { result } = renderHook(() => useAICompanion(null), { wrapper: QueryClientWrapper });

    // Loading is false because enabled is false (TanStack Query behavior)
    expect(result.current.loading).toBe(false);
    expect(mockApi.get).not.toHaveBeenCalled();
  });

  test('handles load error gracefully', async () => {
    mockApi.get.mockRejectedValueOnce(new Error('Network error'));
    const spy = vi.spyOn(console, 'error').mockImplementation(() => { });

    const { result } = renderHook(() => useAICompanion('user1'), { wrapper: QueryClientWrapper });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.companion).toBeNull();
    expect(result.current.messages).toEqual([]);
    spy.mockRestore();
  });

  test('sendMessage posts to API and appends to messages', async () => {
    const companionData = {
      name: 'Sentinel',
      stats: { level: 3 },
      conversation_history: [],
    };
    mockApi.get.mockResolvedValueOnce(companionData);

    const apiResponse = {
      response: 'Phishing is a social engineering attack.',
      companion_gained_xp: false,
    };
    mockApi.post.mockResolvedValueOnce(apiResponse);

    const { result } = renderHook(() => useAICompanion('user1'), { wrapper: QueryClientWrapper });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      await result.current.sendMessage('What is phishing?');
    });

    expect(mockApi.post).toHaveBeenCalledWith('/api/ai-companion/me/interact', {
      message: 'What is phishing?',
      context: {},
    });

    expect(result.current.messages).toHaveLength(1);
    expect(result.current.messages[0].user_message).toBe('What is phishing?');
    expect(result.current.messages[0].companion_response).toBe(
      'Phishing is a social engineering attack.'
    );
  });

  test('sendMessage reloads companion when XP gained', async () => {
    const companionData = {
      name: 'Sentinel',
      stats: { level: 3 },
      conversation_history: [],
    };
    mockApi.get
      .mockResolvedValueOnce(companionData) // initial load
      .mockResolvedValueOnce({ ...companionData, stats: { level: 4 } }); // reload after XP

    const apiResponse = {
      response: 'Good question!',
      companion_gained_xp: true,
    };
    mockApi.post.mockResolvedValueOnce(apiResponse);

    const { result } = renderHook(() => useAICompanion('user1'), { wrapper: QueryClientWrapper });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      await result.current.sendMessage('Teach me about encryption');
    });

    // Should have called get twice — once for initial load, once for reload
    expect(mockApi.get).toHaveBeenCalledTimes(2);
  });

  test('sendMessage does nothing for empty strings', async () => {
    const companionData = {
      name: 'Sentinel',
      stats: { level: 1 },
      conversation_history: [],
    };
    mockApi.get.mockResolvedValueOnce(companionData);

    const { result } = renderHook(() => useAICompanion('user1'), { wrapper: QueryClientWrapper });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      const response = await result.current.sendMessage('   ');
      expect(response).toBeUndefined();
    });

    expect(mockApi.post).not.toHaveBeenCalled();
  });

  test('sendMessage throws on API error', async () => {
    const companionData = {
      name: 'Sentinel',
      stats: { level: 1 },
      conversation_history: [],
    };
    mockApi.get.mockResolvedValueOnce(companionData);
    mockApi.post.mockRejectedValueOnce(new Error('Server error'));

    const spy = vi.spyOn(console, 'error').mockImplementation(() => { });
    const { result } = renderHook(() => useAICompanion('user1'), { wrapper: QueryClientWrapper });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await expect(
      act(async () => {
        await result.current.sendMessage('hello');
      })
    ).rejects.toThrow('Server error');

    spy.mockRestore();
  });

  test('reloadCompanion manually reloads data', async () => {
    const companionData1 = { name: 'S1', conversation_history: [] };
    const companionData2 = { name: 'S2', conversation_history: [] };
    mockApi.get.mockResolvedValueOnce(companionData1);

    const { result } = renderHook(() => useAICompanion('user1'), { wrapper: QueryClientWrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.companion?.name).toBe('S1');

    mockApi.get.mockResolvedValueOnce(companionData2);
    // Use the reloadCompanion exported from the hook
    await act(async () => {
      await result.current.reloadCompanion();
    });
    expect(result.current.companion?.name).toBe('S2');
  });

  test('setMessages on mount handles null history', async () => {
    mockApi.get.mockResolvedValueOnce({ name: 'S1' }); // no history field
    const { result } = renderHook(() => useAICompanion('user1'), { wrapper: QueryClientWrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.messages).toEqual([]);
  });
});
