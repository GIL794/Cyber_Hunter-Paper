import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import LevelUpOverlay from '../components/ui/LevelUpOverlay';
import { expect, describe, test, beforeEach, afterEach, vi } from 'vitest';

describe('LevelUpOverlay', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  test('renders level number', () => {
    render(<LevelUpOverlay newLevel={5} oldLevel={4} onDismiss={() => {}} />);
    const levelTexts = screen.getAllByText(/LEVEL 5/);
    expect(levelTexts.length).toBeGreaterThan(0);
    expect(levelTexts[0]).toBeInTheDocument();
  });

  test('renders LEVEL UP heading', () => {
    render(<LevelUpOverlay newLevel={3} oldLevel={2} onDismiss={() => {}} />);
    expect(screen.getByText('LEVEL UP')).toBeInTheDocument();
  });

  test('auto-dismisses after 3s', () => {
    const onDismiss = vi.fn();
    render(<LevelUpOverlay newLevel={2} oldLevel={1} onDismiss={onDismiss} />);

    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  test('dismisses on click', () => {
    const onDismiss = vi.fn();
    render(<LevelUpOverlay newLevel={4} oldLevel={3} onDismiss={onDismiss} />);

    const overlay = screen.getByText('LEVEL UP').closest('[class*="overlay"]');
    if (overlay) {
      fireEvent.click(overlay);
      expect(onDismiss).toHaveBeenCalled();
    }
  });
});
