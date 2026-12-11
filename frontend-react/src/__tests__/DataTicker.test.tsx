import React from 'react';
import { render, screen } from '@testing-library/react';
import DataTicker from '../components/ui/DataTicker';

describe('DataTicker', () => {
  test('renders nothing when items is empty', () => {
    const { container } = render(<DataTicker items={[]} />);
    expect(container.firstChild).toBeNull();
  });

  test('renders nothing when items is undefined', () => {
    const { container } = render(<DataTicker items={undefined as unknown as string[]} />);
    expect(container.firstChild).toBeNull();
  });

  test('renders items text', () => {
    render(<DataTicker items={['Alpha', 'Bravo', 'Charlie']} />);
    const alphaElements = screen.getAllByText('Alpha');
    expect(alphaElements.length).toBeGreaterThanOrEqual(2);
  });

  test('renders separator between items', () => {
    render(<DataTicker items={['A', 'B']} separator=" | " />);
    const separators = screen.getAllByText('|', { exact: false });
    expect(separators.length).toBeGreaterThan(0);
  });

  test('applies custom speed via CSS variable', () => {
    const { container } = render(
      <DataTicker items={['X']} speed={20} />
    );
    const track = container.querySelector('[class*="track"]') as HTMLElement;
    expect(track?.style.getPropertyValue('--ticker-speed')).toBe('20s');
  });
});
