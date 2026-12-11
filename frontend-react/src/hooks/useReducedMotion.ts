import { useEffect, useState } from 'react';

/**
 * Returns true when the user prefers reduced motion.
 */
export default function useReducedMotion(): boolean {
  const [reducedMotion, setReducedMotion] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    try {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;

    try {
      const query = window.matchMedia('(prefers-reduced-motion: reduce)');
      if (!query) return;

      const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);

      if (query.addEventListener) {
        query.addEventListener('change', handler);
        return () => query.removeEventListener('change', handler);
      }
      if ('addListener' in query) {
        query.addListener(handler);
        return () => query.removeListener(handler);
      }
    } catch (e) {
      console.warn('matchMedia failed', e);
    }
  }, []);

  return reducedMotion;
}
