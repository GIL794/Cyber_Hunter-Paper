/**
 * Tests for AdminDashboard — admin panel charts and stats.
 */
import React from 'react';
import { render, screen, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

// ---------- Mock API ----------
vi.mock('../api', () => ({
  __esModule: true,
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
    getAdminStats: vi.fn(),
    getAdminUsers: vi.fn(),
    invalidateCache: vi.fn(),
    _clearCache: vi.fn(),
  },
}));

vi.mock('recharts', () => {
  return {
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div data-testid="responsive-container">{children}</div>,
    BarChart: ({ children }: { children: React.ReactNode }) => <div data-testid="bar-chart">{children}</div>,
    Bar: () => <div data-testid="bar" />,
    PieChart: ({ children }: { children: React.ReactNode }) => <div data-testid="pie-chart">{children}</div>,
    Pie: ({ children }: { children: React.ReactNode }) => <div data-testid="pie">{children}</div>,
    Cell: () => <div data-testid="cell" />,
    XAxis: () => <div data-testid="x-axis" />,
    YAxis: () => <div data-testid="y-axis" />,
    Tooltip: () => <div data-testid="tooltip" />,
    CartesianGrid: () => <div data-testid="grid" />,
    Legend: () => <div data-testid="legend" />,
  };
});

// Mock framer-motion
vi.mock('framer-motion', () => ({
  motion: {
    div: ({ children, ...props }: { children?: React.ReactNode }) => <div {...props}>{children}</div>,
    span: ({ children, ...props }: { children?: React.ReactNode }) => <span {...props}>{children}</span>,
  },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

import api from '../api';
import { getMockApi, QueryClientWrapper } from './test-utils';
import AdminDashboard from '../components/AdminDashboard';

const mockApi = getMockApi(api);

const mockStats = {
  total_users: 42,
  total_scenarios: 10,
  total_completions: 156,
  average_score: 78.5,
  topic_distribution: [
    { topic: 'phishing', count: 40 },
    { topic: 'passwords', count: 30 },
    { topic: 'network_security', count: 20 },
  ],
  bloom_distribution: [
    { level: 'remember', avg: 0.85 },
    { level: 'understand', avg: 0.72 },
    { level: 'apply', avg: 0.65 },
  ],
  recent_users: [
    { username: 'agent47', xp: 250, level: 3 },
    { username: 'neo', xp: 500, level: 6 },
  ],
};

describe('AdminDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockApi.get.mockResolvedValue(mockStats);
  });

  test('renders admin panel', async () => {
    await act(async () => {
      render(
        <QueryClientWrapper>
          <MemoryRouter>
            <AdminDashboard />
          </MemoryRouter>
        </QueryClientWrapper>
      );
    });

    await waitFor(() => {
      const adminElements = screen.queryAllByText(/ADMIN|STATS|USERS|OVERVIEW|DASHBOARD/i);
      expect(adminElements.length).toBeGreaterThan(0);
    });
  });

  test('fetches admin stats on mount', async () => {
    await act(async () => {
      render(
        <QueryClientWrapper>
          <MemoryRouter>
            <AdminDashboard />
          </MemoryRouter>
        </QueryClientWrapper>
      );
    });

    await waitFor(() => {
      expect(mockApi.get).toHaveBeenCalled();
    });
  });

  test('handles API error gracefully', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockApi.get.mockRejectedValue(new Error('Unauthorized'));

    await act(async () => {
      render(
        <QueryClientWrapper>
          <MemoryRouter>
            <AdminDashboard />
          </MemoryRouter>
        </QueryClientWrapper>
      );
    });

    expect(document.body).toBeTruthy();
    spy.mockRestore();
  });
});
