// Vitest setup (referenced by vite.config.ts: test.setupFiles = './src/setupTests.ts').
// Runs once before every test file in the jsdom environment.
import '@testing-library/jest-dom/vitest'; // adds toBeInTheDocument(), toHaveTextContent(), ...
import React from 'react';
import { expect, afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import { toHaveNoViolations } from 'jest-axe';

expect.extend(toHaveNoViolations as unknown as Record<string, never>);

// Unmount rendered trees and reset mocks between tests so they stay independent.
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

// jsdom does not implement these browser APIs; components and hooks (useReducedMotion, 3D canvas, layout code) call them.
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  configurable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

vi.mock('framer-motion', async () => {
  const ActualMotion = await vi.importActual<any>('framer-motion');

  const createMockComponent = (tag: string) => {
    return React.forwardRef((props: Record<string, unknown>, ref: React.Ref<unknown>) => {
      return React.createElement(tag, { ...props, ref });
    });
  };

  const tags = [
    'div', 'span', 'button', 'p', 'section', 'nav', 'header', 'footer', 'li', 'ul',
    'h1', 'h2', 'h3', 'svg', 'path', 'circle', 'line',
  ];
  const motion: Record<string, React.ElementType> = {};
  tags.forEach((tag) => {
    motion[tag] = createMockComponent(tag);
  });

  return {
    ...ActualMotion,
    motion,
    AnimatePresence: ({ children }: { children: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    useReducedMotion: () => false,
  };
});

HTMLCanvasElement.prototype.getContext = vi.fn();

class NoopObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() { return []; }
}

Object.defineProperty(window, 'ResizeObserver', {
  writable: true,
  configurable: true,
  value: NoopObserver,
});

Object.defineProperty(globalThis, 'ResizeObserver', {
  writable: true,
  configurable: true,
  value: NoopObserver,
});

if (!('IntersectionObserver' in globalThis)) {
  (globalThis as any).IntersectionObserver = NoopObserver;
}

window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => undefined;
}
