import React from 'react';
import { renderWithProviders as render } from './test-utils';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import PageTransition from '../components/ui/PageTransition';

describe('PageTransition', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
  });
  test('renders children', () => {
    const { getByText } = render(
      <MemoryRouter>
        <PageTransition>
          <p>Wrapped Content</p>
        </PageTransition>
      </MemoryRouter>
    );
    expect(getByText('Wrapped Content')).toBeInTheDocument();
  });

  test('wraps content in a motion div', () => {
    const { container } = render(
      <MemoryRouter>
        <PageTransition>
          <p>Motion Test</p>
        </PageTransition>
      </MemoryRouter>
    );
    const wrapper = container.firstChild as HTMLElement;
    expect(wrapper?.tagName).toBe('DIV');
    expect(wrapper?.style?.opacity).toBeDefined();
  });

  test('renders different children on location change', () => {
    const { getByText, rerender } = render(
      <MemoryRouter initialEntries={['/a']}>
        <PageTransition>
          <p>Page A</p>
        </PageTransition>
      </MemoryRouter>
    );
    expect(getByText('Page A')).toBeInTheDocument();

    rerender(
      <MemoryRouter initialEntries={['/b']}>
        <PageTransition>
          <p>Page B</p>
        </PageTransition>
      </MemoryRouter>
    );
    expect(getByText('Page B')).toBeInTheDocument();
  });
});
