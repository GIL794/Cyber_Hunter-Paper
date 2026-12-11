import React from 'react';
import { render, screen } from '@testing-library/react';
import HudFrame from '../components/ui/HudFrame';

describe('HudFrame', () => {
  test('renders children content', () => {
    render(<HudFrame><p>Test Content</p></HudFrame>);
    expect(screen.getByText('Test Content')).toBeInTheDocument();
  });

  test('renders title when provided', () => {
    render(<HudFrame title="MISSION BOARD"><p>Content</p></HudFrame>);
    expect(screen.getByText('MISSION BOARD')).toBeInTheDocument();
  });

  test('does not render title when not provided', () => {
    const { container } = render(<HudFrame><p>Content</p></HudFrame>);
    const titleElement = container.querySelector('[class*="title"]');
    expect(titleElement).toBeNull();
  });

  test('applies variant class', () => {
    const { container } = render(
      <HudFrame variant="magenta"><p>Content</p></HudFrame>
    );
    const frame = container.firstChild as Element;
    expect(frame?.className).toContain('Magenta');
  });

  test('applies glow class when prop is true', () => {
    const { container } = render(
      <HudFrame glow><p>Content</p></HudFrame>
    );
    const frame = container.firstChild as Element;
    expect(frame?.className).toContain('glow');
  });
});
