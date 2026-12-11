import React from 'react';
import { render, screen, act } from '@testing-library/react';
import TerminalText from '../components/ui/TerminalText';

describe('TerminalText', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('renders prefix immediately', () => {
    render(<TerminalText text="Hello" prefix="> " speed={30} />);
    expect(screen.getByText('>')).toBeInTheDocument();
  });

  test('types out text character by character', () => {
    render(<TerminalText text="Hi" speed={100} showCursor={false} prefix="" />);

    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(screen.getByText('H')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(screen.getByText('Hi')).toBeInTheDocument();
  });

  test('calls onComplete after typing finishes', () => {
    const onComplete = vi.fn();
    render(
      <TerminalText text="AB" speed={50} onComplete={onComplete} prefix="" showCursor={false} />
    );

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  test('respects delay before starting', () => {
    render(<TerminalText text="X" speed={50} delay={200} prefix="" showCursor={false} />);

    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(screen.queryByText('X')).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(screen.getByText('X')).toBeInTheDocument();
  });
});
