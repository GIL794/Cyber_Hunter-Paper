import React from 'react';
import { render, screen } from '@testing-library/react';
import ProgressRing from '../components/ui/ProgressRing';

describe('ProgressRing', () => {
  test('renders SVG element', () => {
    const { container } = render(<ProgressRing percentage={75} />);
    expect(container.querySelector('svg')).toBeInTheDocument();
  });

  test('displays label when provided', () => {
    render(<ProgressRing percentage={50} label="50%" />);
    expect(screen.getByText('50%')).toBeInTheDocument();
  });

  test('applies correct size', () => {
    const { container } = render(<ProgressRing percentage={80} size={120} />);
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('width')).toBe('120');
    expect(svg?.getAttribute('height')).toBe('120');
  });

  test('handles 0 percentage', () => {
    const { container } = render(<ProgressRing percentage={0} />);
    expect(container.querySelector('svg')).toBeInTheDocument();
  });

  test('handles 100 percentage', () => {
    render(<ProgressRing percentage={100} label="100%" />);
    expect(screen.getByText('100%')).toBeInTheDocument();
  });
});
