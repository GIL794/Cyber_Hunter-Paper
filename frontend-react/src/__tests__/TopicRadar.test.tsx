import React from 'react';
import { render } from '@testing-library/react';
import TopicRadar from '../components/ui/TopicRadar';

const sampleData = [
  { topic: 'phishing', label: 'phishing', value: 80 },
  { topic: 'passwords', label: 'passwords', value: 60 },
  { topic: 'social_engineering', label: 'social_engineering', value: 45 },
  { topic: 'privacy', label: 'privacy', value: 70 },
  { topic: 'network_security', label: 'network_security', value: 55 },
];

describe('TopicRadar', () => {
  test('renders SVG element', () => {
    const { container } = render(<TopicRadar data={sampleData} />);
    expect(container.querySelector('svg')).toBeTruthy();
  });

  test('renders correct number of data points', () => {
    const { container } = render(<TopicRadar data={sampleData} />);
    const circles = container.querySelectorAll('circle');
    expect(circles.length).toBe(sampleData.length);
  });

  test('renders topic labels', () => {
    const { container } = render(<TopicRadar data={sampleData} />);
    const labels = container.querySelectorAll('text');
    expect(labels.length).toBe(sampleData.length);
    expect(labels[0]?.textContent).toBe('phishing');
  });

  test('renders grid polygons', () => {
    const { container } = render(<TopicRadar data={sampleData} />);
    const polygons = container.querySelectorAll('polygon');
    expect(polygons.length).toBe(4);
  });

  test('renders axis lines', () => {
    const { container } = render(<TopicRadar data={sampleData} />);
    const lines = container.querySelectorAll('line');
    expect(lines.length).toBe(sampleData.length);
  });

  test('respects custom size', () => {
    const { container } = render(<TopicRadar data={sampleData} size={300} />);
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('width')).toBe('300');
    expect(svg?.getAttribute('height')).toBe('300');
  });
});
