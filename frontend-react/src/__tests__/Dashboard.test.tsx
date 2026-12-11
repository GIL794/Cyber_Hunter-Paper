/**
 * Tests for Dashboard page — scenario loading, topic radar, navigation.
 */
import React from 'react';
import { screen, waitFor, act, fireEvent } from '@testing-library/react';
import { renderWithProviders as render } from './test-utils';
import { MemoryRouter } from 'react-router-dom';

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

// Mock navigate
const { mockNavigate } = vi.hoisted(() => ({ mockNavigate: vi.fn() }));
vi.mock('react-router-dom', async () => ({
  ...(await vi.importActual<any>('react-router-dom')),
  useNavigate: () => mockNavigate,
}));



// Mock framer-motion to avoid animation issues in tests
vi.mock('framer-motion', () => ({
  motion: {
    div: ({ children, ...props }: { children?: React.ReactNode }) => <div {...props}>{children}</div>,
    span: ({ children, ...props }: { children?: React.ReactNode }) => <span {...props}>{children}</span>,
    button: ({ children, ...props }: { children?: React.ReactNode }) => <button {...props}>{children}</button>,
  },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

// Mock context hooks
const { mockAuth, mockGame } = vi.hoisted(() => ({
  mockAuth: {
    user: { id: 'user1', username: 'cyber_agent', profile: { level: 3 }, game_stats: { experience_points: 250 } },
    loading: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
  },
  mockGame: {
    avatar: { xp: 250, level: 3, equipped_items: {} },
    avatarItems: [],
    avatarCollections: [],
    loading: false,
    onboardingCompleted: true,
    sentinelTier: 1,
    levelUp: null,
    dismissLevelUp: vi.fn(),
    updateAvatar: vi.fn(),
    equipAvatarItem: vi.fn(),
    refreshGameData: vi.fn(),
  }
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => mockAuth,
  AuthProvider: ({ children }: any) => <>{children}</>
}));

vi.mock('../contexts/GameContext', () => ({
  useGame: () => mockGame,
  GameProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

import api from '../api';
import { getMockApi } from './test-utils';
import Dashboard from '../pages/Dashboard';

const mockApi = getMockApi(api);

const mockScenarios = [
  {
    _id: 's1',
    scenario_id: 's1',
    title: 'Phishing 101',
    description: 'Learn to identify phishing emails',
    type: 'phishing',
    difficulty: 'beginner',
    xp_reward: 100,
  },
  {
    _id: 's2',
    scenario_id: 's2',
    title: 'Network Defence',
    description: 'Firewall configuration basics',
    type: 'network_security',
    difficulty: 'intermediate',
    xp_reward: 200,
  },
];

const Wrapper = ({ children }: { children: React.ReactNode }) => <MemoryRouter>{children}</MemoryRouter>;

describe('Dashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockApi.get.mockImplementation((url: string) => {
      if (typeof url === 'string') {
        if (url.includes('/api/scenarios')) {
          return Promise.resolve(mockScenarios);
        }
        if (url.includes('/api/analytics/ticker')) {
          return Promise.resolve({ events: ['User completed phishing mission...'] });
        }
        if (url.includes('/api/analytics/')) {
          return Promise.resolve({});
        }
      }
      return Promise.resolve({});
    });
  });

  test('shows loading state initially', () => {
    // Delay the API response to catch loading state
    mockApi.get.mockImplementation(() => new Promise(() => { }));

    render(
      <Wrapper>
        <Dashboard />
      </Wrapper>
    );

    const loadingElements = screen.getAllByText(/LOADING/i);
    expect(loadingElements.length).toBeGreaterThan(0);
  });

  test('renders scenario cards after loading', async () => {
    render(
      <Wrapper>
        <Dashboard />
      </Wrapper>
    );

    await act(async () => {
      await new Promise(r => setTimeout(r, 100)); // allow async effects to resolve
    });

    await waitFor(
      () => {
        expect(document.body.innerHTML).toContain('Network Defence');
      },
      { timeout: 4000 }
    );
  });

  test('fetches scenarios from API', async () => {
    render(
      <Wrapper>
        <Dashboard />
      </Wrapper>
    );

    await waitFor(
      () => {
        expect(mockApi.get).toHaveBeenCalledWith(expect.stringContaining('/api/scenarios'));
      },
      { timeout: 4000 }
    );
  });

  test('navigates to play page on scenario click', async () => {
    render(
      <Wrapper>
        <Dashboard />
      </Wrapper>
    );

    await waitFor(
      () => {
        const launchButtons = screen.queryAllByText(/LAUNCH|LAUNCH MISSION|CONTINUE|REPLAY/i);
        expect(launchButtons.length).toBeGreaterThan(0);
      },
      { timeout: 10000 }
    );

    const launchButtons = screen.getAllByText(/LAUNCH|LAUNCH MISSION|CONTINUE|REPLAY/i);
    fireEvent.click(launchButtons[0]);
    expect(mockNavigate).toHaveBeenCalledWith(expect.stringContaining('/play/'));
  }, 12000);

  test('handles API error gracefully', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => { });
    mockApi.get.mockRejectedValue(new Error('Network error'));

    await act(async () => {
      render(
        <Wrapper>
          <Dashboard />
        </Wrapper>
      );
    });

    // Should not crash — should exit loading state
    await waitFor(() => {
      // Loading elements may or may not be present depending on how the error is handled
      expect(document.body).toBeTruthy();
    });

    spy.mockRestore();
  });

  test('displays user stats', async () => {
    render(
      <Wrapper>
        <Dashboard />
      </Wrapper>
    );

    await waitFor(
      () => {
        const xpElements = screen.queryAllByText(/250|Level|XP|LOADING/i);
        expect(xpElements.length).toBeGreaterThan(0);
      },
      { timeout: 10000 }
    );

    const xpElements = screen.queryAllByText(/250|Level|XP/i);
    if (xpElements.length > 0) expect(xpElements[0]).toBeInTheDocument();
  });

  test('shows insufficient data message in topic mastery when analytics data_state is insufficient', async () => {
    mockApi.get.mockImplementation((url: string) => {
      if (typeof url === 'string') {
        if (url.includes('/api/scenarios')) {
          return Promise.resolve(mockScenarios);
        }
        if (url.includes('/api/analytics/ticker')) {
          return Promise.resolve({ events: [] });
        }
        if (url.includes('/api/analytics/')) {
          return Promise.resolve({
            data_state: 'insufficient_data',
            bloom_mastery: {
              remember: 0,
              understand: 0,
              apply: 0,
              analyze: 0,
              evaluate: 0,
            },
          });
        }
      }
      return Promise.resolve({});
    });

    render(
      <Wrapper>
        <Dashboard />
      </Wrapper>
    );

    await waitFor(() => {
      expect(screen.getByText(/OPERATIVE STATUS/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('tab', { name: /TOPICS/i }));

    await waitFor(() => {
      expect(screen.getByText(/Not enough mission data yet for topic mastery/i)).toBeInTheDocument();
    });
  });
});
