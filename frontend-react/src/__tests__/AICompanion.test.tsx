/**
 * Tests for AICompanion page component.
 */
import React from 'react';
import { screen } from '@testing-library/react';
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

// Mock framer-motion
vi.mock('framer-motion', () => ({
  motion: {
    div: ({ children, ...props }: { children?: React.ReactNode }) => <div {...props}>{children}</div>,
    span: ({ children, ...props }: { children?: React.ReactNode }) => <span {...props}>{children}</span>,
    button: ({ children, ...props }: { children?: React.ReactNode }) => <button {...props}>{children}</button>,
  },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

// Mock auth context
const { mockAuth } = vi.hoisted(() => ({
  mockAuth: {
    user: { id: 'user1', username: 'cyber_agent' },
    loading: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
  }
}));

vi.mock('../contexts/AuthContext', () => {
  return {
    useAuth: () => mockAuth,
    AuthProvider: ({ children }: { children: React.ReactNode }) => React.createElement(React.Fragment, null, children),
  };
});

// Mock GameContext (AICompanion page uses useGame)
vi.mock('../contexts/GameContext', () => {
  return {
    useGame: () => ({
      setLootEarned: vi.fn(),
      lootEarned: null,
      updateScenarioProgress: vi.fn(),
    }),
    GameProvider: ({ children }: { children: React.ReactNode }) => React.createElement(React.Fragment, null, children),
  };
});

// Mock useAICompanion hook with controllable state
const { mockSendMessage, mockHookReturnObj } = vi.hoisted(() => {
  const sendMsg = vi.fn();
  return {
    mockSendMessage: sendMsg,
    mockHookReturnObj: {
      companion: null,
      messages: [],
      loading: true,
      sendMessage: sendMsg,
      reloadCompanion: vi.fn(),
    }
  };
});
let mockHookReturn = mockHookReturnObj;

vi.mock('../hooks/useAICompanion', () => ({
  useAICompanion: () => mockHookReturn,
}));

import AICompanion from '../pages/AICompanion';

const Wrapper = ({ children }: { children: React.ReactNode }) => <MemoryRouter>{children}</MemoryRouter>;

describe('AICompanion page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHookReturn = {
      companion: null,
      messages: [],
      loading: true,
      sendMessage: mockSendMessage,
      reloadCompanion: vi.fn(),
    };
  });

  test('shows loading state when companion is loading', () => {
    render(
      <Wrapper>
        <AICompanion />
      </Wrapper>
    );

    const loadingElements = screen.queryAllByText(/LOADING|Initializing/i);
    expect(loadingElements.length).toBeGreaterThan(0);
  });

  test('renders companion chat when loaded', () => {
    mockHookReturn = {
      companion: {
        name: 'Sentinel',
        stats: { level: 5, xp: 200 },
      },
      messages: [
        {
          user_message: 'What is phishing?',
          companion_response: 'Phishing is a social engineering technique.',
        },
      ],
      loading: false,
      sendMessage: mockSendMessage,
      reloadCompanion: vi.fn(),
    } as any;

    render(
      <Wrapper>
        <AICompanion />
      </Wrapper>
    );

    // Should show companion name or chat messages
    const elements = screen.queryAllByText(/Sentinel|phishing|social engineering/i);
    expect(elements.length).toBeGreaterThan(0);
  });

  test('renders message input area when loaded', () => {
    mockHookReturn = {
      companion: { name: 'Sentinel', stats: { level: 1 } },
      messages: [],
      loading: false,
      sendMessage: mockSendMessage,
      reloadCompanion: vi.fn(),
    } as any;

    render(
      <Wrapper>
        <AICompanion />
      </Wrapper>
    );

    // Should have an input or textarea for messages
    const input = screen.queryByPlaceholderText(/message|type|ask|send/i)
      || screen.queryByRole('textbox');
    expect(input).toBeTruthy();
  });

  test('displays companion level/tier info', () => {
    mockHookReturn = {
      companion: { name: 'Sentinel', stats: { level: 5, xp: 200 } },
      messages: [],
      loading: false,
      sendMessage: mockSendMessage,
      reloadCompanion: vi.fn(),
    } as any;

    render(
      <Wrapper>
        <AICompanion />
      </Wrapper>
    );

    // Level 5 = Tier 2 (ANALYST)
    const tierElements = screen.queryAllByText(/TIER|ANALYST|LEVEL|LVL/i);
    expect(tierElements.length).toBeGreaterThan(0);
  });
});
