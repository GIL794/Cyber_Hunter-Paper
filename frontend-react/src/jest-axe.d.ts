declare module 'jest-axe' {
  import { runOnly } from 'axe-core';

  export function axe(
    element: Element | Document,
    options?: { runOnly?: runOnly }
  ): Promise<import('axe-core').AxeResults>;

  export const toHaveNoViolations: {
    toHaveNoViolations(results: import('axe-core').AxeResults): { message: () => string; pass: boolean };
  };
}

declare global {
  namespace jest {
    interface Matchers<R> {
      toHaveNoViolations(): R;
    }
  }
}
