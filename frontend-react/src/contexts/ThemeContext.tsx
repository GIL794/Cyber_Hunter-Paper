/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import type { ThemeId } from '../types';

interface ThemeContextValue {
  theme: ThemeId;
  setTheme: (theme: ThemeId) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

interface ThemeProviderProps {
  children: React.ReactNode;
}

function applyThemeVariables(themeId: ThemeId): void {
  const root = document.documentElement;

  if (themeId === 'cyberpunk_2077') {
    root.style.setProperty('--hud-primary', '#FCEE0A');
    root.style.setProperty('--hud-secondary', '#00F0FF');
    root.style.setProperty('--hud-bg', 'rgba(10, 10, 15, 0.95)');
    root.style.setProperty('--hud-alert', '#FF003C');
    root.style.setProperty('--hud-font', '"Rajdhani", sans-serif');
  } else if (themeId === 'hud_default') {
    root.style.setProperty('--hud-primary', '#00ffff');
    root.style.setProperty('--hud-secondary', '#0088ff');
    root.style.setProperty('--hud-bg', 'rgba(10, 15, 30, 0.9)');
    root.style.setProperty('--hud-alert', '#ff3333');
    root.style.setProperty('--hud-font', '"Rajdhani", sans-serif');
  } else if (themeId === 'hud_red_alert') {
    root.style.setProperty('--hud-primary', '#ff3333');
    root.style.setProperty('--hud-secondary', '#ffaa00');
    root.style.setProperty('--hud-bg', 'rgba(30, 10, 10, 0.9)');
    root.style.setProperty('--hud-alert', '#ffffff');
    root.style.setProperty('--hud-font', '"Share Tech Mono", monospace');
  } else if (themeId === 'hud_matrix_green') {
    root.style.setProperty('--hud-primary', '#00ff00');
    root.style.setProperty('--hud-secondary', '#008800');
    root.style.setProperty('--hud-bg', 'rgba(5, 20, 5, 0.9)');
    root.style.setProperty('--hud-alert', '#ffff00');
    root.style.setProperty('--hud-font', '"VT323", monospace');
  }
}

export function ThemeProvider({ children }: ThemeProviderProps): JSX.Element {
  const [theme, setTheme] = useState<ThemeId>(() => {
    return (localStorage.getItem('theme') as ThemeId) || 'cyberpunk_2077';
  });

  useEffect(() => {
    localStorage.setItem('theme', theme);
    document.documentElement.setAttribute('data-theme', theme);
    applyThemeVariables(theme);
  }, [theme]);

  const value = useMemo(() => ({ theme, setTheme }), [theme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return context;
}
