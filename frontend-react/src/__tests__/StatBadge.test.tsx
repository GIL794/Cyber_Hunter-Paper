import React from 'react';
import { render, screen } from '@testing-library/react';
import StatBadge from '../components/ui/StatBadge';

describe('StatBadge', () => {
  test('renders label and value', () => {
    render(<StatBadge label="Score" value="42" />);
    expect(screen.getByText('Score')).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();
  });

  test('renders icon when provided', () => {
    render(
      <StatBadge icon={<span data-testid="icon">★</span>} label="Stars" value="5" />
    );
    expect(screen.getByTestId('icon')).toBeInTheDocument();
  });

  test('does not render icon when not provided', () => {
    const { container } = render(<StatBadge label="HP" value="100" />);
    const iconEl = container.querySelector('[class*="icon"]');
    expect(iconEl).toBeNull();
  });

  test('applies variant class', () => {
    const { container } = render(
      <StatBadge label="Level" value="3" variant="magenta" />
    );
    const badge = container.firstChild as Element;
    expect(badge?.className).toContain('magenta');
  });
});
