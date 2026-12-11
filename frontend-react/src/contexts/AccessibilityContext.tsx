/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import useReducedMotion from '../hooks/useReducedMotion';
import type { AccessibilitySettings } from '../types';

const STORAGE_KEY = 'cyber_hunter_low_fx';

interface AccessibilityContextValue {
  lowFx: boolean;
  setLowFx: (value: boolean) => void;
  reducedMotion: boolean;
  settings: AccessibilitySettings;
}

const AccessibilityContext = createContext<AccessibilityContextValue | null>(null);

interface AccessibilityProviderProps {
  children: React.ReactNode;
}

export function AccessibilityProvider({ children }: AccessibilityProviderProps): JSX.Element {
  const reducedMotion = useReducedMotion();
  const [lowFx, setLowFxState] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored !== null) return stored === 'true';
    try {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-low-fx', lowFx ? 'true' : 'false');
  }, [lowFx]);

  const setLowFx = (value: boolean) => {
    setLowFxState(value);
    if (typeof window !== 'undefined') localStorage.setItem(STORAGE_KEY, String(value));
  };

  const value = useMemo(
    () => ({
      lowFx,
      setLowFx,
      reducedMotion,
      settings: { lowFx, reducedMotion },
    }),
    [lowFx, reducedMotion]
  );

  return (
    <AccessibilityContext.Provider value={value}>
      {children}
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility(): AccessibilityContextValue {
  const context = useContext(AccessibilityContext);
  if (!context) {
    throw new Error('useAccessibility must be used within AccessibilityProvider');
  }
  return context;
}
