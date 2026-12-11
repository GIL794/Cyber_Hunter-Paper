import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClientWrapper } from './test-utils';

let mockUser: { role?: string; handle?: string } | null = null;
const mockLogout = vi.fn();

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ user: mockUser, logout: mockLogout }),
}));

vi.mock('../contexts/GameContext', () => ({
  useGame: () => ({
    avatar: { name: 'Agent', level: 5 },
    sentinelTier: { tier: 1, label: 'BRONZE' },
  }),
}));

import { AccessibilityProvider } from '../contexts/AccessibilityContext';
import Navigation from '../components/Navigation';

const renderNav = (user: { role?: string; handle?: string } | null) => {
  mockUser = user;
  return render(
    <QueryClientWrapper>
      <MemoryRouter>
        <AccessibilityProvider>
          <Navigation />
        </AccessibilityProvider>
      </MemoryRouter>
    </QueryClientWrapper>
  );
};

const renderNavAtRoute = (user: { role?: string; handle?: string } | null, path: string) => {
  mockUser = user;
  return render(
    <QueryClientWrapper>
      <MemoryRouter initialEntries={[path]}>
        <AccessibilityProvider>
          <Navigation />
        </AccessibilityProvider>
      </MemoryRouter>
    </QueryClientWrapper>
  );
};

describe('Navigation', () => {
  test('shows admin link for admin users', () => {
    renderNav({ role: 'admin', handle: 'AdminUser' });
    expect(screen.getByText(/ADMIN/)).toBeInTheDocument();
  });

  test('hides admin link for regular users', () => {
    renderNav({ role: 'user', handle: 'RegularUser' });
    expect(screen.queryByText(/ADMIN/)).not.toBeInTheDocument();
  });

  test('displays user handle', () => {
    renderNav({ role: 'user', handle: 'NexusAgent' });
    // Use a more specific selector: look for the handle in the main nav status area only
    const status = screen.getByRole('status', { name: /Session status/i });
    expect(within(status).getByText(/Agent/)).toBeInTheDocument();
  });

  test('renders all navigation links', () => {
    renderNav({ role: 'user', handle: 'TestUser' });
    expect(screen.getByRole('link', { name: 'HUB' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'SENTINEL' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'AVATAR' })).toBeInTheDocument();
  });

  test('sets aria-current for active route link', () => {
    renderNavAtRoute({ role: 'user', handle: 'TestUser' }, '/analytics');
    expect(screen.getByRole('link', { name: 'ANALYTICS' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'HUB' })).not.toHaveAttribute('aria-current', 'page');
  });

  test('opens and closes mobile menu with menu controls', async () => {
    const user = userEvent.setup();
    renderNavAtRoute({ role: 'user', handle: 'TestUser' }, '/');

    await user.click(screen.getByRole('button', { name: /open menu/i }));
    const mobileDialog = screen.getByRole('dialog', { name: /mobile navigation menu/i });
    expect(mobileDialog).toBeInTheDocument();

    await user.click(within(mobileDialog).getByRole('button', { name: /close menu/i }));
    expect(screen.queryByRole('dialog', { name: /mobile navigation menu/i })).not.toBeInTheDocument();
  });
});
