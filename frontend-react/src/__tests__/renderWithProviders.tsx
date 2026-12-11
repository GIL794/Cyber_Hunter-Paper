import React from 'react';
import { render, RenderOptions } from '@testing-library/react';
import { ThemeProvider } from '../contexts/ThemeContext';
import { AccessibilityProvider } from '../contexts/AccessibilityContext';
import { AuthProvider } from '../contexts/AuthContext';
import { GameProvider } from '../contexts/GameContext';

export function renderWithProviders(
  ui: React.ReactElement,
  options?: Omit<RenderOptions, 'wrapper'>
): ReturnType<typeof render> {
  return render(
    <ThemeProvider>
      <AccessibilityProvider>
        <AuthProvider>
          <GameProvider>{ui}</GameProvider>
        </AuthProvider>
      </AccessibilityProvider>
    </ThemeProvider>,
    options
  );
}

describe('renderWithProviders', () => {
  it('exports renderWithProviders helper', () => {
    expect(typeof renderWithProviders).toBe('function');
  });
});
