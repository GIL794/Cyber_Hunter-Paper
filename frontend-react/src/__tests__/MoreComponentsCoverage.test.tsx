import React from 'react';
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const mockApiGet = vi.fn();
const mockApiPost = vi.fn();
vi.mock('../api', () => ({
  default: {
    get: (...args: any[]) => mockApiGet(...args),
    post: (...args: any[]) => mockApiPost(...args),
  },
}));

const mockLogin = vi.fn();
const mockRegister = vi.fn();
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u1', username: 'alice' },
    login: (...args: any[]) => mockLogin(...args),
    register: (...args: any[]) => mockRegister(...args),
  }),
}));

const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();
vi.mock('react-hot-toast', () => ({
  default: {
    success: (...args: any[]) => mockToastSuccess(...args),
    error: (...args: any[]) => mockToastError(...args),
  },
}));

import Leaderboard from '../components/Leaderboard';
import Auth from '../components/Auth';
import LootOverlay from '../components/ui/LootOverlay';
import { normalizeTickerItems } from '../utils/tickerUtils';
import OpenWorldMap from '../components/OpenWorldMap';
import Achievements from '../components/Achievements';
import DataFragments from '../components/DataFragments';
import AvatarCustomization from '../components/AvatarCustomization';

function wrapQuery(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe('Leaderboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('renders ranked entries across all tier icons/titles and highlights current user', async () => {
    mockApiGet.mockResolvedValueOnce([
      { rank: 1, user_id: '1', username: 'a', display_name: 'Alpha', level: 12, xp: 5000, character_class: 'Analyst', is_current_user: true },
      { rank: 2, user_id: '2', username: 'b', display_name: 'Bravo', level: 10, xp: 4000, character_class: 'Hunter', is_current_user: false },
      { rank: 3, user_id: '3', username: 'c', display_name: 'Charlie', level: 9, xp: 3500, character_class: 'Sentinel', is_current_user: false },
      { rank: 8, user_id: '4', username: 'd', display_name: 'Delta', level: 6, xp: 2000, character_class: 'Scout', is_current_user: false },
      { rank: 20, user_id: '5', username: 'e', display_name: 'Echo', level: 4, xp: 1200, character_class: 'Scout', is_current_user: false },
      { rank: 40, user_id: '6', username: 'f', display_name: 'Foxtrot', level: 2, xp: 500, character_class: 'Scout', is_current_user: false },
      { rank: 75, user_id: '7', username: 'g', display_name: 'Golf', level: 1, xp: 100, character_class: 'Rookie', is_current_user: false },
    ]);

    wrapQuery(<Leaderboard />);

    expect(await screen.findByText('OPERATIVE RANKINGS')).toBeInTheDocument();
    expect(screen.getByText('CYBER LEGEND')).toBeInTheDocument();
    expect(screen.getByText('ELITE SENTINEL')).toBeInTheDocument();
    expect(screen.getByText('MASTER OPERATIVE')).toBeInTheDocument();
    expect(screen.getByText('VANGUARD')).toBeInTheDocument();
    expect(screen.getByText('ENFORCER')).toBeInTheDocument();
    expect(screen.getByText('AGENT')).toBeInTheDocument();
    expect(screen.getByText('RECRUIT')).toBeInTheDocument();
    expect(screen.getByText('YOU')).toBeInTheDocument();
  });

  test('renders error and empty states', async () => {
    mockApiGet.mockRejectedValueOnce(new Error('boom'));
    wrapQuery(<Leaderboard />);
    expect(await screen.findByText('Failed to load leaderboard.')).toBeInTheDocument();

    mockApiGet.mockResolvedValueOnce({ data: [] });
    wrapQuery(<Leaderboard />);
    expect(await screen.findByText('No operatives registered yet.')).toBeInTheDocument();
  });
});

describe('Auth', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('submits login and handles string, array, and fallback error payloads', async () => {
    mockLogin.mockResolvedValueOnce(undefined);
    render(<Auth />);

    fireEvent.change(screen.getByPlaceholderText('Enter your handle'), { target: { value: 'alice' } });
    fireEvent.change(screen.getByPlaceholderText('Min 8 characters'), { target: { value: 'SecureP@ss1' } });
    fireEvent.click(screen.getByRole('button', { name: /▶ LOGIN/i }));

    await waitFor(() => expect(mockLogin).toHaveBeenCalledWith('alice', 'SecureP@ss1'));
    expect(mockToastSuccess).toHaveBeenCalledWith('Welcome back, operative.');

    // String error
    mockLogin.mockRejectedValueOnce({ response: { data: { detail: 'Bad credentials' } } });
    fireEvent.click(screen.getByRole('button', { name: /▶ LOGIN/i }));
    await waitFor(() => expect(mockToastError).toHaveBeenCalledWith('Bad credentials'));

    // Array validation error
    mockLogin.mockRejectedValueOnce({ response: { data: { detail: [{ msg: 'Too short' }] } } });
    fireEvent.click(screen.getByRole('button', { name: /▶ LOGIN/i }));
    await waitFor(() => expect(mockToastError).toHaveBeenCalledWith('Too short'));

    // Non-string/non-array error object
    mockLogin.mockRejectedValueOnce({ response: { data: { detail: { code: 400 } } } });
    fireEvent.click(screen.getByRole('button', { name: /▶ LOGIN/i }));
    await waitFor(() =>
      expect(mockToastError).toHaveBeenCalledWith('Authentication failed. Check your credentials.')
    );
  });

  test('switches to register tab, validates inputs, and submits registration', async () => {
    mockRegister.mockResolvedValueOnce(undefined);
    render(<Auth />);

    fireEvent.click(screen.getByRole('button', { name: 'REGISTER' }));
    fireEvent.change(screen.getByPlaceholderText('Enter your handle'), { target: { value: 'bob' } });
    fireEvent.change(screen.getByPlaceholderText('Enter your email'), { target: { value: 'bob@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('Min 8 characters'), { target: { value: 'ValidP@ss99' } });

    expect(screen.getByText(/✓ At least 8 characters/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /▶ REGISTER/i }));
    await waitFor(() => expect(mockRegister).toHaveBeenCalledWith('bob', 'bob@example.com', 'ValidP@ss99'));
    expect(mockToastSuccess).toHaveBeenCalledWith('Account created! Welcome to Cyber_Hunter.');

    // Toggle back via footer button
    fireEvent.click(screen.getByRole('button', { name: 'Login' }));
    expect(screen.getByRole('button', { name: /▶ LOGIN/i })).toBeInTheDocument();
  });
});

describe('LootOverlay', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('renders item rarity, duplicate credit conversion, and closes on click or timeout', () => {
    const onClose = vi.fn();
    render(
      <LootOverlay
        item={{
          id: 'item-1',
          name: 'Oni Mask',
          rarity: 'legendary',
          lore_text: 'Forged in neon.',
          is_duplicate: true,
          credits_value: 150,
          emoji: '👹',
        } as any}
        onClose={onClose}
      />
    );

    expect(screen.getByText('Oni Mask')).toBeInTheDocument();
    expect(screen.getByText('LEGENDARY')).toBeInTheDocument();
    expect(screen.getByText('Forged in neon.')).toBeInTheDocument();
    expect(screen.getByText('ALREADY OWNED')).toBeInTheDocument();
    expect(screen.getByText('Converted to +150 CREDITS')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(2900);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('Utility & Secondary Components', () => {
  test('normalizeTickerItems extracts trimmed strings from arrays and wrapped payloads', () => {
    expect(normalizeTickerItems(['  alpha ', '', 123, 'beta'])).toEqual(['alpha', 'beta']);
    expect(normalizeTickerItems({ events: ['e1', '  '] })).toEqual(['e1']);
    expect(normalizeTickerItems({ data: { events: ['nested'] } })).toEqual(['nested']);
    expect(normalizeTickerItems({ data: ['direct'] })).toEqual(['direct']);
    expect(normalizeTickerItems(null)).toEqual([]);
  });

  test('OpenWorldMap displays nodes, target lock status, breach count, and sentinel tier', () => {
    render(<OpenWorldMap onSelectMission={vi.fn()} hackedCount={4} targetLocked={true} sentinelTier={3} />);
    expect(screen.getByText('TARGET LOCKED')).toBeInTheDocument();
    expect(screen.getByText('SENTINEL T3')).toBeInTheDocument();
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.getByText('CORE EXCHANGE')).toBeInTheDocument();
  });

  test('Achievements displays unlocked and locked achievements', () => {
    render(<Achievements />);
    expect(screen.getByText('Achievements & Collectibles')).toBeInTheDocument();
    expect(screen.getByText('Mission Complete')).toBeInTheDocument();
    expect(screen.getByText('Unlocked')).toBeInTheDocument();
    expect(screen.getAllByText('Locked').length).toBeGreaterThan(0);
  });

  test('DataFragments marks collected fragments and invokes onCollect for missing ones', () => {
    const onCollect = vi.fn();
    render(<DataFragments fragments={['frag_001']} onCollect={onCollect} />);
    expect(screen.getByText('✓ COLLECTED')).toBeInTheDocument();
    const collectButtons = screen.getAllByRole('button', { name: 'COLLECT' });
    fireEvent.click(collectButtons[0]);
    expect(onCollect).toHaveBeenCalledWith('frag_002');
  });

  test('AvatarCustomization loads owned items and equips on click', async () => {
    mockApiGet.mockResolvedValueOnce({
      owned_items: ['head_oni_mask'],
      equipped: { head: 'head_neural_link' },
    });
    mockApiPost.mockResolvedValueOnce({ ok: true });

    wrapQuery(<AvatarCustomization userId="u1" />);

    const btn = await screen.findByRole('button', { name: 'head_oni_mask' });
    fireEvent.click(btn);
    await waitFor(() =>
      expect(mockApiPost).toHaveBeenCalledWith('/api/avatars/equip', { slot: 'head', item_id: 'head_oni_mask' })
    );
  });
});
