import React from 'react';
import { render, screen } from '@testing-library/react';
import XPBar from '../components/ui/XPBar';

describe('XPBar', () => {
  test('renders level and XP values', () => {
    render(<XPBar current={450} max={1000} level={3} />);
    expect(screen.getByText(/LVL 3/)).toBeInTheDocument();
    expect(screen.getByText(/450\/1000 XP/)).toBeInTheDocument();
  });

  test('calculates fill width correctly', () => {
    const { container } = render(<XPBar current={500} max={1000} level={5} />);
    const fill = container.querySelector('[class*="fill"]') as HTMLElement;
    expect(fill?.style.width).toBe('50%');
  });

  test('handles zero max without division error', () => {
    render(<XPBar current={0} max={0} level={1} />);
    expect(screen.getByText(/LVL 1/)).toBeInTheDocument();
  });
});
