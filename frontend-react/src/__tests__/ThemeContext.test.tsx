/**
 * Tests for ThemeContext — theme persistence, CSS variable application.
 */
import React from 'react';
import { render, screen, act } from '@testing-library/react';
import { ThemeProvider, useTheme } from '../contexts/ThemeContext';

function ThemeConsumer({ onRender }: { onRender: (ctx: ReturnType<typeof useTheme>) => void }) {
  const ctx = useTheme();
  onRender(ctx);
  return (
    <div>
      <span data-testid="theme">{ctx.theme}</span>
      <button data-testid="set-theme" onClick={() => ctx.setTheme('hud_matrix_green')}>
        Switch
      </button>
    </div>
  );
}

describe('ThemeContext', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.style.cssText = '';
  });

  test('defaults to cyberpunk_2077 theme', () => {
    const onRender = vi.fn();
    render(
      <ThemeProvider>
        <ThemeConsumer onRender={onRender} />
      </ThemeProvider>
    );

    expect(screen.getByTestId('theme').textContent).toBe('cyberpunk_2077');
  });

  test('persists theme to localStorage', () => {
    const onRender = vi.fn();
    render(
      <ThemeProvider>
        <ThemeConsumer onRender={onRender} />
      </ThemeProvider>
    );

    expect(localStorage.getItem('theme')).toBe('cyberpunk_2077');
  });

  test('restores theme from localStorage', () => {
    localStorage.setItem('theme', 'hud_red_alert');

    const onRender = vi.fn();
    render(
      <ThemeProvider>
        <ThemeConsumer onRender={onRender} />
      </ThemeProvider>
    );

    expect(screen.getByTestId('theme').textContent).toBe('hud_red_alert');
  });

  test('sets data-theme attribute on document', () => {
    const onRender = vi.fn();
    render(
      <ThemeProvider>
        <ThemeConsumer onRender={onRender} />
      </ThemeProvider>
    );

    expect(document.documentElement.getAttribute('data-theme')).toBe('cyberpunk_2077');
  });

  test('applies CSS variables for cyberpunk_2077', () => {
    const onRender = vi.fn();
    render(
      <ThemeProvider>
        <ThemeConsumer onRender={onRender} />
      </ThemeProvider>
    );

    const root = document.documentElement;
    expect(root.style.getPropertyValue('--hud-primary')).toBe('#FCEE0A');
    expect(root.style.getPropertyValue('--hud-secondary')).toBe('#00F0FF');
  });

  test('switching theme updates CSS variables', () => {
    const onRender = vi.fn();
    render(
      <ThemeProvider>
        <ThemeConsumer onRender={onRender} />
      </ThemeProvider>
    );

    act(() => {
      screen.getByTestId('set-theme').click();
    });

    const root = document.documentElement;
    expect(root.style.getPropertyValue('--hud-primary')).toBe('#00ff00');
    expect(localStorage.getItem('theme')).toBe('hud_matrix_green');
    expect(document.documentElement.getAttribute('data-theme')).toBe('hud_matrix_green');
  });

  test('setTheme updates the theme value', () => {
    const onRender = vi.fn();
    render(
      <ThemeProvider>
        <ThemeConsumer onRender={onRender} />
      </ThemeProvider>
    );

    act(() => {
      const ctx = onRender.mock.calls[onRender.mock.calls.length - 1][0];
      ctx.setTheme('hud_default');
    });

    expect(screen.getByTestId('theme').textContent).toBe('hud_default');
    expect(document.documentElement.style.getPropertyValue('--hud-primary')).toBe('#00ffff');
  });
});
