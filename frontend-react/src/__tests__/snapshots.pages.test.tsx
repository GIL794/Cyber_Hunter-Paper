/**
 * Snapshot characterisation tests for page-level components.
 * Uses mocks for router, contexts, and API to isolate rendering.
 */
import React from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

// ---------- Mock modules ----------
vi.mock('../api', () => ({
  __esModule: true,
  default: {
    get: vi.fn(() => Promise.resolve({})),
    post: vi.fn(() => Promise.resolve({})),
    put: vi.fn(() => Promise.resolve({})),
    delete: vi.fn(() => Promise.resolve({})),
    defaults: { headers: { common: {} } },
  },
}));

vi.mock('recharts', () => {
  return {
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div data-testid="responsive-container">{children}</div>,
    BarChart: ({ children }: { children: React.ReactNode }) => <div data-testid="bar-chart">{children}</div>,
    Bar: () => <div data-testid="bar" />,
    XAxis: () => <div data-testid="x-axis" />,
    YAxis: () => <div data-testid="y-axis" />,
    Tooltip: () => <div data-testid="tooltip" />,
    CartesianGrid: () => <div data-testid="grid" />,
    Legend: () => <div data-testid="legend" />,
  };
});

// Mock context hooks
const mockAuth = {
  user: null,
  token: null,
  loading: false,
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
};

const mockGame = {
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
};

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => mockAuth,
  AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('../contexts/GameContext', () => ({
  useGame: () => mockGame,
  GameProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

// Components under test
import AvatarViewer from '../components/AvatarViewer';
import MissionLoadingScreen from '../components/MissionLoadingScreen';
import AIDisclosure from '../components/AIDisclosure';
import Auth from '../components/Auth';
import Landing from '../components/Landing';

// ---------- Helpers ----------
const Wrapper = ({ children }: { children: React.ReactNode }) => (
  <MemoryRouter>{children}</MemoryRouter>
);

// ---------- Simple components ----------
describe('AvatarViewer snapshot', () => {
  it('renders default', () => {
    const { container } = render(<AvatarViewer />);
    expect(container.firstChild).toMatchSnapshot();
  });
});

describe('MissionLoadingScreen snapshot', () => {
  it('renders loading animation', () => {
    const { container } = render(<MissionLoadingScreen isGlobal={true} />);
    expect(container.firstChild).toMatchSnapshot();
  });
});

describe('AIDisclosure snapshot', () => {
  beforeAll(() => {
    const modalRoot = document.createElement('div');
    modalRoot.id = 'modal-root';
    document.body.appendChild(modalRoot);
  });

  it('renders when open', () => {
    const { baseElement } = render(
      <AIDisclosure isOpen={true} onClose={() => { }} />
    );
    expect(baseElement).toMatchSnapshot();
  });
});

// ---------- Auth ----------
describe('Auth snapshot', () => {
  it('login form', () => {
    const { container } = render(
      <Wrapper>
        <Auth />
      </Wrapper>
    );
    expect(container.firstChild).toMatchSnapshot();
  });
});

// ---------- Landing ----------
describe('Landing snapshot', () => {
  it('renders hero section', () => {
    const { container } = render(
      <Wrapper>
        <Landing />
      </Wrapper>
    );
    expect(container.firstChild).toMatchSnapshot();
  });
});
