import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ChapterCompleteOverlay from '../components/ChapterCompleteOverlay';
import InspectionPanel from '../components/InspectionPanel';

describe('InspectionPanel', () => {
  const object = {
    name: 'Mail headers',
    evidence: { type: 'email', from: 'sender@example.test', spf: 'Fail' },
    options: [
      { text: 'Review the authentication results', correct: true },
      { text: 'Ignore authentication', correct: false, explanation: 'Check the failed SPF result.' },
    ],
    points: 25,
  };

  it('shows the evidence and records an incorrect assessment only once', () => {
    const onAction = vi.fn();
    const onClose = vi.fn();
    render(<InspectionPanel object={object} onAction={onAction} onClose={onClose} />);

    expect(screen.getByText('sender@example.test')).toBeInTheDocument();
    expect(screen.getByText('Fail')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /ignore authentication/i }));
    expect(screen.getByText(/check the failed SPF result/i)).toBeInTheDocument();
    expect(onAction).toHaveBeenCalledWith(1, false, 25);
    const correct = screen.getByRole('button', { name: /review the authentication/i });
    expect(correct).toBeDisabled();
    fireEvent.click(correct);
    expect(onAction).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: /close/i }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it.each([
    [{ type: 'filesystem', listing: 'audit-record.txt' }, 'audit-record.txt'],
    [{ type: 'terminal', output: 'Integrity check: pass' }, 'Integrity check: pass'],
    [{ type: 'npc', dialogue: 'The report is ready.' }, 'The report is ready.'],
    [{ type: 'other' }, 'Unknown evidence type'],
  ])('renders evidence %# and rewards a correct assessment', (evidence, text) => {
    const onAction = vi.fn();
    render(<InspectionPanel object={{ ...object, evidence }} onAction={onAction} onClose={vi.fn()} />);
    expect(screen.getByText(text)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /review the authentication/i }));
    expect(onAction).toHaveBeenCalledWith(0, true, 25);
    expect(screen.getByText(/correct.*25 pts/i)).toBeInTheDocument();
  });
});

describe('ChapterCompleteOverlay', () => {
  afterEach(() => vi.useRealTimers());

  it('shows the earned score and advances when its timer expires', () => {
    vi.useFakeTimers();
    const onContinue = vi.fn();
    render(<ChapterCompleteOverlay score={25} flavourText="Evidence secured" onContinue={onContinue} />);
    expect(screen.getByText('25')).toBeInTheDocument();
    expect(screen.getByText('Evidence secured')).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(2999));
    expect(onContinue).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onContinue).toHaveBeenCalledOnce();
  });

  it('supports manual advancement and clears the pending timer on unmount', () => {
    vi.useFakeTimers();
    const onContinue = vi.fn();
    const { unmount } = render(
      <ChapterCompleteOverlay score={25} flavourText="Evidence secured" onContinue={onContinue} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(onContinue).toHaveBeenCalledOnce();
    unmount();
    act(() => vi.advanceTimersByTime(3000));
    expect(onContinue).toHaveBeenCalledOnce();
  });
});
