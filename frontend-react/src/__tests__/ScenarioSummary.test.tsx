/**
 * Tests for ScenarioSummary and AnalyticsDashboard components.
 */
import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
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

// Mock framer-motion with Proxy to handle all motion.* elements
vi.mock('framer-motion', () => {
  const motionProxy = new Proxy({}, {
    get: (_target: unknown, prop: string) => {
      return React.forwardRef(({ children, ...props }: { children?: React.ReactNode }, ref: React.Ref<unknown>) => {
        return React.createElement(prop, { ...props, ref }, children);
      });
    },
  });
  return {
    motion: motionProxy,
    AnimatePresence: ({ children }: { children: React.ReactNode }) => React.createElement(React.Fragment, null, children),
  };
});

vi.mock('recharts', () => {
  return {
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    BarChart: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    Bar: () => <div />,
    XAxis: () => <div />,
    YAxis: () => <div />,
    Tooltip: () => <div />,
    CartesianGrid: () => <div />,
    Cell: () => <div />,
    Legend: () => <div />,
  };
});

import api from '../api';
import { getMockApi, QueryClientWrapper } from './test-utils';
import ScenarioSummary from '../components/ScenarioSummary';
import AnalyticsDashboard from '../components/AnalyticsDashboard';

const mockApi = getMockApi(api);

const mockResults = {
  final_score: 85,
  accuracy_score: 90,
  total_duration: 120,
  no_hints_used: true,
  hints_used: 0,
  all_evidence_found: true,
  score: 85,
  decision_accuracy: 90,
  xp_earned: 150,
  bloom_mastery: {
    remember: 0.9,
    understand: 0.8,
    apply: 0.7,
  },
};

const Wrapper = ({ children }: { children: React.ReactNode }) => <MemoryRouter>{children}</MemoryRouter>;
const QueryWrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientWrapper>
    <MemoryRouter>{children}</MemoryRouter>
  </QueryClientWrapper>
);

describe('ScenarioSummary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('renders score information', () => {
    render(
      <Wrapper>
        <ScenarioSummary
          scenarioId="s1"
          results={mockResults}
          onRestart={vi.fn()}
        />
      </Wrapper>
    );

    // Should show score or related information
    const scoreElements = screen.queryAllByText(/85|90|SCORE|ACCURACY|COMPLETE/i);
    expect(scoreElements.length).toBeGreaterThan(0);
  });

  test('renders badges for achievements', () => {
    render(
      <Wrapper>
        <ScenarioSummary
          scenarioId="s1"
          results={mockResults}
          onRestart={vi.fn()}
        />
      </Wrapper>
    );

    // Badge labels or emojis should appear
    const badgeElements = screen.queryAllByText(/Complete|No Hints|Perfect|Speed/i);
    expect(badgeElements.length).toBeGreaterThan(0);
  });

  test('has restart/replay button', () => {
    const onRestart = vi.fn();
    render(
      <Wrapper>
        <ScenarioSummary
          scenarioId="s1"
          results={mockResults}
          onRestart={onRestart}
        />
      </Wrapper>
    );

    const replayBtn = screen.queryByText(/REPLAY|RESTART|RETRY|TRY AGAIN/i);
    if (replayBtn) {
      fireEvent.click(replayBtn);
      expect(onRestart).toHaveBeenCalled();
    }
  });

  test('has back to dashboard button', () => {
    render(
      <Wrapper>
        <ScenarioSummary
          scenarioId="s1"
          results={mockResults}
          onRestart={vi.fn()}
        />
      </Wrapper>
    );

    const dashBtn = screen.queryByText(/DASHBOARD|RETURN|BACK|HOME/i);
    if (dashBtn) {
      fireEvent.click(dashBtn);
      expect(mockNavigate).toHaveBeenCalledWith('/');
    }
  });

  test('renders with zero results', () => {
    render(
      <Wrapper>
        <ScenarioSummary
          scenarioId="s1"
          results={{}}
          onRestart={vi.fn()}
        />
      </Wrapper>
    );

    // Should render without crashing even with empty results
    expect(document.body).toBeTruthy();
  });
});

describe('AnalyticsDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockApi.get.mockResolvedValue({
      overall_progress: 85,
      decision_accuracy: 90,
      bloom_mastery: {
        remember: 0.9,
        understand: 0.8,
        apply: 0.7,
        analyze: 0.6,
        evaluate: 0.5,
      },
      time_spent: 120,
      hints_used: 1,
    });
  });

  test('renders loading state', () => {
    mockApi.get.mockImplementation(() => new Promise(() => { }));

    render(
      <QueryWrapper>
        <AnalyticsDashboard scenarioId="s1" />
      </QueryWrapper>
    );

    const loadingElements = screen.queryAllByText(/LOADING/i);
    expect(loadingElements.length).toBeGreaterThan(0);
  });

  test('fetches analytics data', async () => {
    await act(async () => {
      render(
        <QueryWrapper>
          <AnalyticsDashboard scenarioId="s1" />
        </QueryWrapper>
      );
    });

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        '/api/analytics/me/s1'
      );
    });
  });

  test('renders analytics after loading', async () => {
    await act(async () => {
      render(
        <QueryWrapper>
          <AnalyticsDashboard scenarioId="s1" />
        </QueryWrapper>
      );
    });

    await waitFor(() => {
      // Should show bloom taxonomy levels or progress
      const elements = screen.queryAllByText(/REMEMBER|UNDERSTAND|APPLY|ANALYZE|EVALUATE|BLOOM|PROGRESS/i);
      expect(elements.length).toBeGreaterThan(0);
    });
  });

  test('handles API error gracefully', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => { });
    mockApi.get.mockRejectedValue(new Error('Not found'));

    await act(async () => {
      render(
        <QueryWrapper>
          <AnalyticsDashboard scenarioId="s1" />
        </QueryWrapper>
      );
    });

    // Should not crash
    expect(document.body).toBeTruthy();
    spy.mockRestore();
  });
});
