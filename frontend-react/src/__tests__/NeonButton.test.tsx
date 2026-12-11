import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import NeonButton from '../components/ui/NeonButton';

describe('NeonButton', () => {
  test('renders button text', () => {
    render(<NeonButton onClick={() => {}}>LAUNCH</NeonButton>);
    expect(screen.getByText('LAUNCH')).toBeInTheDocument();
  });

  test('calls onClick when clicked', () => {
    const handleClick = vi.fn();
    render(<NeonButton onClick={handleClick}>CLICK ME</NeonButton>);
    fireEvent.click(screen.getByText('CLICK ME'));
    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  test('does not call onClick when disabled', () => {
    const handleClick = vi.fn();
    render(<NeonButton onClick={handleClick} disabled>DISABLED</NeonButton>);
    fireEvent.click(screen.getByText('DISABLED'));
    expect(handleClick).not.toHaveBeenCalled();
  });

  test('shows loading state', () => {
    const { container } = render(
      <NeonButton onClick={() => {}} loading>LOADING</NeonButton>
    );
    const spinner = container.querySelector('[class*="spinner"]');
    expect(spinner).toBeInTheDocument();
  });

  test('applies size class', () => {
    const { container } = render(
      <NeonButton onClick={() => {}} size="lg">BIG BUTTON</NeonButton>
    );
    const btn = container.firstChild;
    expect(btn).toHaveProperty('className');
    expect((btn as Element).className).toContain('lg');
  });
});
