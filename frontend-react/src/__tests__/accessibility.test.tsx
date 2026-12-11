/**
 * Accessibility tests using jest-axe (axe-core).
 */
import React from 'react';
import Landing from '../components/Landing';
import Auth from '../components/Auth';
import * as ui from '../components/ui';
import AIDisclosure from '../components/AIDisclosure';
import { renderWithProviders as render } from './test-utils';
import { axe, toHaveNoViolations } from 'jest-axe';
import { MemoryRouter } from 'react-router-dom';

expect.extend(toHaveNoViolations);

/** Type-safe assertion for axe results (jest-axe matcher may not be in Jest typings in all configs). */
function expectNoViolations(results: import('axe-core').AxeResults): void {
  (expect(results) as unknown as { toHaveNoViolations(): void }).toHaveNoViolations();
}

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u1', username: 'tester', role: 'user', profile: {} },
    isAuthenticated: true,
  }),
  AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('../contexts/GameContext', () => ({
  useGame: () => ({
    avatar: { name: 'Agent', level: 3 },
    levelUp: null,
    dismissLevelUp: vi.fn(),
    sentinelTier: 1,
  }),
  GameProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('../api', () => ({
  __esModule: true,
  default: {
    get: vi.fn().mockResolvedValue([]),
    post: vi.fn().mockResolvedValue({}),
    put: vi.fn().mockResolvedValue({}),
  },
}));

beforeAll(() => {
  window.scrollTo = vi.fn();
});

describe('Accessibility – Landing Page', () => {

  it('has no WCAG AA violations', async () => {
    const { container } = render(<MemoryRouter><Landing /></MemoryRouter>);
    const results = await axe(container);
    expectNoViolations(results);
  });
});

describe('Accessibility – Auth Page', () => {

  it('has no WCAG AA violations', async () => {
    const { container } = render(<MemoryRouter><Auth /></MemoryRouter>);
    const results = await axe(container);
    expectNoViolations(results);
  });
});

describe('Accessibility – HUD Primitives', () => {
  const HudFrame = ui.HudFrame;
  const NeonButton = ui.NeonButton;
  const StatBadge = ui.StatBadge;
  const XPBar = ui.XPBar;

  it('HudFrame has no violations', async () => {
    const { container } = render(
      <HudFrame title="Test Frame"><p>Content</p></HudFrame>
    );
    const results = await axe(container);
    expectNoViolations(results);
  });

  it('NeonButton has no violations', async () => {
    const { container } = render(
      <NeonButton onClick={() => { }}>Click me</NeonButton>
    );
    const results = await axe(container);
    expectNoViolations(results);
  });

  it('StatBadge has no violations', async () => {
    const { container } = render(<StatBadge label="XP" value={42} />);
    const results = await axe(container);
    expectNoViolations(results);
  });

  it('XPBar has no violations', async () => {
    const { container } = render(<XPBar current={50} max={100} level={2} />);
    const results = await axe(container);
    expectNoViolations(results);
  });
});

describe('Accessibility – AIDisclosure', () => {

  it('has no WCAG AA violations', async () => {
    const { container } = render(
      <AIDisclosure isOpen={true} onClose={() => { }} />
    );
    const results = await axe(container);
    expectNoViolations(results);
  });
});
