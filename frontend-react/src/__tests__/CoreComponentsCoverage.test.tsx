import React from 'react';
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const mockApiGet = vi.fn();
vi.mock('../api', () => ({
  default: {
    get: (...args: any[]) => mockApiGet(...args),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

let mockAuthUser: any = { id: 'u1', username: 'alice' };
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ user: mockAuthUser }),
}));

vi.mock('../components/AnalyticsDashboard', () => ({
  default: ({ scenarioId }: { scenarioId: string }) => (
    <div data-testid="analytics-dashboard">Dashboard for {scenarioId}</div>
  ),
}));

import ScenarioQuiz, { type QuizQuestionItem } from '../components/ScenarioQuiz';
import MissionHUD from '../components/MissionHUD';
import NextBestMissionCard from '../components/NextBestMissionCard';
import AnalyticsPage from '../pages/AnalyticsPage';

describe('ScenarioQuiz', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('runs custom quiz flow, computes score, displays explanations, and invokes onComplete', () => {
    const onComplete = vi.fn();
    const questions: QuizQuestionItem[] = [
      {
        id: 1,
        text: 'What protects credentials in transit?',
        explanation: 'TLS encrypts traffic.',
        options: [
          { id: 'a', text: 'Plaintext HTTP', correct: false, explanation: 'Unencrypted.' },
          { id: 'b', text: 'HTTPS / TLS', correct: true, explanation: 'Encrypted transport.' },
        ],
      },
      {
        id: 2,
        text: 'Best defence against credential stuffing?',
        explanation: 'MFA blocks stolen passwords.',
        options: [
          { id: 'a', text: 'Shared passwords', correct: false },
          { id: 'b', text: 'Multi-factor authentication', correct: true },
        ],
      },
    ];

    render(<ScenarioQuiz title="PRE-CHECK" questions={questions} onComplete={onComplete} />);

    expect(screen.getByText('What protects credentials in transit?')).toBeInTheDocument();
    expect(screen.getByText('100%')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Plaintext HTTP/i }));
    expect(screen.getByText('✗ INCORRECT')).toBeInTheDocument();
    expect(screen.getByText('Unencrypted.')).toBeInTheDocument();
    expect(screen.getByText('0%')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /NEXT QUESTION/i }));
    expect(screen.getByText('Best defence against credential stuffing?')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Multi-factor authentication/i }));
    expect(screen.getByText('✓ CORRECT')).toBeInTheDocument();
    expect(screen.getByText('MFA blocks stolen passwords.')).toBeInTheDocument();
    expect(screen.getByText('50%')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /COMPLETE ASSESSMENT/i }));
    expect(screen.getByText('ASSESSMENT COMPLETE')).toBeInTheDocument();
    expect(screen.getByText('50%')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1900);
    });
    expect(onComplete).toHaveBeenCalledWith(50);
  });

  test('falls back to DEMO_QUESTIONS when no questions are supplied', () => {
    render(<ScenarioQuiz />);
    expect(screen.getByText(/common indicator of a phishing email/i)).toBeInTheDocument();
  });
});

describe('MissionHUD', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('displays objective, score, chapter nodes, sentinel intel, Tab toggle, and auto-dismiss', () => {
    const onOpenChat = vi.fn();
    const onDismissSentinel = vi.fn();

    render(
      <MissionHUD
        objective="Inspect email headers"
        chapterIndex={1}
        totalChapters={3}
        score={250}
        sentinelTier="TIER 2"
        sentinelIntel="Check SPF and DKIM alignment."
        onOpenChat={onOpenChat}
        onDismissSentinel={onDismissSentinel}
      />
    );

    expect(screen.getByText(/OBJECTIVE 2 \/ 3: Inspect email headers/i)).toBeInTheDocument();
    expect(screen.getByText('SCORE: 250')).toBeInTheDocument();
    expect(screen.getByText('TIER 2')).toBeInTheDocument();
    expect(screen.getByText('Check SPF and DKIM alignment.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'OPEN CHAT' }));
    expect(onOpenChat).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'DISMISS' }));
    expect(onDismissSentinel).toHaveBeenCalledTimes(1);

    const tabEv = new KeyboardEvent('keydown', { code: 'Tab', cancelable: true });
    document.dispatchEvent(tabEv);
    expect(tabEv.defaultPrevented).toBe(true);

    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(onDismissSentinel).toHaveBeenCalledTimes(2);
  });
});

describe('NextBestMissionCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('loads recommendation, renders metadata and mission intel, and launches mission', async () => {
    const onSelect = vi.fn();
    const scenario = {
      _id: 'phish_1',
      title: 'Executive Phishing Drill',
      difficulty: 'advanced',
      estimated_duration: 20,
      category: 'phishing',
      description: 'Investigate BEC campaign.',
    };
    mockApiGet.mockResolvedValueOnce({
      scenario,
      reason: 'Targets your weakest domain',
    });

    render(<NextBestMissionCard onSelectMission={onSelect} showMissionIntel={true} />);

    const titles = await screen.findAllByText('Executive Phishing Drill');
    expect(titles.length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('ADVANCED')).toBeInTheDocument();
    expect(screen.getByText('~20 min')).toBeInTheDocument();
    expect(screen.getByText('Targets your weakest domain')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'LAUNCH MISSION' }));
    expect(onSelect).toHaveBeenCalledWith(scenario);
  });

  test('renders nothing on recommendation API failure', async () => {
    const debugSpy = vi.spyOn(console, 'debug').mockImplementation(() => {});
    mockApiGet.mockRejectedValueOnce(new Error('offline'));

    const { container } = render(<NextBestMissionCard />);
    await waitFor(() => expect(mockApiGet).toHaveBeenCalled());
    expect(container.firstChild).toBeNull();
    debugSpy.mockRestore();
  });
});

describe('AnalyticsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthUser = { id: 'u1', username: 'alice' };
  });

  function renderPage() {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <AnalyticsPage />
        </MemoryRouter>
      </QueryClientProvider>
    );
  }

  test('prompts login when unauthenticated', () => {
    mockAuthUser = null;
    renderPage();
    expect(screen.getByText('Please log in to view your analytics.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Go to Dashboard' }));
    expect(mockNavigate).toHaveBeenCalledWith('/');
  });

  test('shows empty state when no scenarios are returned', async () => {
    mockApiGet.mockResolvedValueOnce([]);
    renderPage();
    expect(await screen.findByText('Complete a mission to see your operative analytics.')).toBeInTheDocument();
  });

  test('renders scenario selector, dashboard, and launches recommended mission', async () => {
    mockApiGet.mockImplementation((url: string) => {
      if (url === '/api/scenarios/') {
        return Promise.resolve([
          { scenario_id: 's1', title: 'Phishing 101', difficulty: 'beginner' },
          { scenario_id: 's2', title: 'Ransomware Response', difficulty: 'intermediate' },
        ]);
      }
      if (url === '/api/scenarios/recommend') {
        return Promise.resolve({
          scenario: { scenario_id: 's2', title: 'Ransomware Response', difficulty: 'beginner' },
          reason: 'Recommended next',
        });
      }
      return Promise.resolve({});
    });

    renderPage();

    expect(await screen.findByTestId('analytics-dashboard')).toHaveTextContent('Dashboard for s1');
    const select = screen.getByLabelText('Select scenario for analytics');
    fireEvent.change(select, { target: { value: 's2' } });
    expect(screen.getByTestId('analytics-dashboard')).toHaveTextContent('Dashboard for s2');

    const launchBtn = await screen.findByRole('button', { name: 'LAUNCH MISSION' });
    fireEvent.click(launchBtn);
    expect(mockNavigate).toHaveBeenCalledWith('/play/s2');
  });
});
