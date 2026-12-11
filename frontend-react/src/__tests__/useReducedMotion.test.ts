/**
 * Tests for useReducedMotion hook.
 */
import { renderHook, act } from '@testing-library/react';
import useReducedMotion from '../hooks/useReducedMotion';

describe('useReducedMotion', () => {
  let listeners: ((e: MediaQueryListEvent) => void)[];
  let mockMatchMedia: any;

  beforeEach(() => {
    listeners = [];
    mockMatchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: (_event: string, handler: (e: MediaQueryListEvent) => void) => {
        listeners.push(handler);
      },
      removeEventListener: (_event: string, handler: (e: MediaQueryListEvent) => void) => {
        listeners = listeners.filter((l) => l !== handler);
      },
    }));
    window.matchMedia = mockMatchMedia as unknown as typeof window.matchMedia;
  });

  test('returns false when motion is not reduced', () => {
    const { result } = renderHook(() => useReducedMotion());
    expect(result.current).toBe(false);
  });

  test('returns true when prefers-reduced-motion matches', () => {
    mockMatchMedia.mockImplementation((query: string) => ({
      matches: true,
      media: query,
      addEventListener: (_event: string, handler: (e: MediaQueryListEvent) => void) => {
        listeners.push(handler);
      },
      removeEventListener: vi.fn(),
    }));

    const { result } = renderHook(() => useReducedMotion());
    expect(result.current).toBe(true);
  });

  test('queries correct media string', () => {
    renderHook(() => useReducedMotion());
    expect(mockMatchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
  });

  test('updates when media query changes', () => {
    const { result } = renderHook(() => useReducedMotion());
    expect(result.current).toBe(false);

    act(() => {
      listeners.forEach((handler) => handler({ matches: true } as MediaQueryListEvent));
    });

    expect(result.current).toBe(true);
  });

  test('cleans up event listener on unmount', () => {
    const removeListener = vi.fn();
    mockMatchMedia.mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: (_event: string, handler: (e: MediaQueryListEvent) => void) => {
        listeners.push(handler);
      },
      removeEventListener: removeListener,
    }));

    const { unmount } = renderHook(() => useReducedMotion());
    unmount();

    expect(removeListener).toHaveBeenCalledWith('change', expect.any(Function));
  });
});
