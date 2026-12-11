/**
 * Integration tests for critical user flows.
 * These test entire workflows rather than single components.
 */
import React from 'react';
import { screen, waitFor, fireEvent, act } from '@testing-library/react';
import { renderWithProviders as render } from './test-utils';
import AICompanionPage from '../pages/AICompanion';
import Customise from '../pages/Customise';
import { MemoryRouter } from 'react-router-dom';

// ---------- Mock API ----------
vi.mock('../api', () => ({
  __esModule: true,
  default: {
    get: vi.fn(() => Promise.resolve({})),
    post: vi.fn(() => Promise.resolve({})),
    put: vi.fn(() => Promise.resolve({})),
    delete: vi.fn(() => Promise.resolve({})),
  },
}));

vi.mock('recharts', () => {
  return {
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    BarChart: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    Bar: () => <div />,
    XAxis: () => <div />,
    YAxis: () => <div />,
    Tooltip: () => <div />,
    CartesianGrid: () => <div />,
    Legend: () => <div />,
  };
});

// Mock context hooks
const mockAuthState: {
  user: { id: string; username: string } | null;
  token: string | null;
  loading: boolean;
  login: any;
  register: any;
  logout: any;
  mockNavigate?: any;
  mockContextLogin?: any;
  mockContextLogout?: any;
} = {
  user: null,
  token: null,
  loading: false,
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
};

const mockGameState = {
  avatar: { equipped_items: {} },
  avatarItems: [],
  avatarCollections: [],
  loading: false,
  onboardingCompleted: true,
  sentinelTier: 1,
  levelUp: null,
  dismissLevelUp: vi.fn(),
  updateAvatar: vi.fn(),
  equipAvatarItem: vi.fn(),
  reloadGameData: vi.fn(),
  mockUpdateAvatar: vi.fn(),
  mockRecordAction: vi.fn(),
  mockStartScenario: vi.fn(),
  mockSubmitAction: vi.fn(),
} as {
  avatar: { equipped_items?: Record<string, string> };
  avatarItems: Array<{ item_id: string; name: string; slot: string; rarity: string }>;
  avatarCollections: unknown[];
  loading: boolean;
  onboardingCompleted: boolean;
  sentinelTier: number;
  levelUp: null;
  dismissLevelUp: any;
  updateAvatar: any;
  equipAvatarItem: any;
  reloadGameData: any;
};

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => mockAuthState,
  AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('../contexts/GameContext', () => ({
  useGame: () => mockGameState,
  GameProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

import api from '../api';
import { getMockApi } from './test-utils';
import Auth from '../components/Auth';

const mockApi = getMockApi(api);

// ---------- Helpers ----------
const Wrapper = ({ children }: { children: React.ReactNode }) => (
  <MemoryRouter>{children}</MemoryRouter>
);

// ============================
// 1. Authentication flow
// ============================
describe('Auth flow', () => {
  beforeEach(() => vi.clearAllMocks());

  it('displays login form by default', () => {
    render(
      <Wrapper>
        <Auth />
      </Wrapper>
    );

    expect(screen.getByPlaceholderText(/enter your handle/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/min 8 characters/i)).toBeInTheDocument();
  });

  it('calls login on submit', async () => {
    render(
      <Wrapper>
        <Auth />
      </Wrapper>
    );

    fireEvent.change(screen.getByPlaceholderText(/enter your handle/i), {
      target: { value: 'agent47' },
    });
    fireEvent.change(screen.getByPlaceholderText(/min 8 characters/i), {
      target: { value: 'secret123' },
    });

    const submitBtn = screen.getByText(/▶ LOGIN/);
    await act(async () => {
      fireEvent.click(submitBtn);
    });

    expect(mockAuthState.login).toHaveBeenCalledWith('agent47', 'secret123');
  });

  it('switches to register form', () => {
    render(
      <Wrapper>
        <Auth />
      </Wrapper>
    );

    // Click the REGISTER tab
    const tabs = screen.getAllByText(/REGISTER/i);
    fireEvent.click(tabs[0]); // The tab button

    // Should now see an email field
    expect(screen.getByPlaceholderText(/enter your email/i)).toBeInTheDocument();
  });
});

// ============================
// 3. AI Companion page flow
// ============================
describe('AI Companion page flow', () => {
  beforeEach(() => vi.clearAllMocks());

  it('AI Companion page loads companion profile and interface', async () => {
    // Set user to active
    mockAuthState.user = { id: 'user1', username: 'cyber_agent' };

    // Mock user settings and companion data
    mockApi.get.mockResolvedValue({
      id: "comp1",
      personality: { name: 'SENTINEL', mood: 'READY' },
      stats: { level: 2, bond_level: 1, experience_points: 150 },
    });



    render(
      <Wrapper>
        <AICompanionPage />
      </Wrapper>
    );

    // Should show profile and terminal
    await waitFor(() => {
      expect(screen.getByText('SENTINEL')).toBeInTheDocument();
      expect(screen.getByText(/TIER 1/i)).toBeInTheDocument();
    });

    mockAuthState.user = null; // Clean up
  });
});

// ============================
// 4. Avatar customisation flow
// ============================
describe('Avatar customisation flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Override mock game state for this describe block
    mockGameState.avatar = { equipped_items: { head: 'helmet_01' } };
    mockGameState.avatarItems = [
      { item_id: 'helmet_01', name: 'Cyber Helmet', slot: 'head', rarity: 'rare' },
      { item_id: 'visor_01', name: 'HUD Visor', slot: 'head', rarity: 'common' },
    ];
  });

  it('Customise page renders avatar section and inventory', async () => {


    render(
      <Wrapper>
        <Customise />
      </Wrapper>
    );

    // Should show inventory items
    await waitFor(() => {
      const matches = screen.getAllByText(/Cyber Helmet|inventory|avatar/i);
      expect(matches.length).toBeGreaterThan(0);
    });
  });
});
