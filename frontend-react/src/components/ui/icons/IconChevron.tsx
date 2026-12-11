import React from 'react';

interface IconChevronProps {
  size?: number;
  color?: string;
  className?: string;
  direction?: 'up' | 'right' | 'down' | 'left';
}

export default function IconChevron({
  size = 24,
  color = 'currentColor',
  className = '',
  direction = 'right',
}: IconChevronProps): JSX.Element {
  const rotations: Record<string, number> = { up: -90, right: 0, down: 90, left: 180 };
  const rotate = rotations[direction] ?? 0;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      style={{ transform: `rotate(${rotate}deg)` }}
    >
      <polyline points="9 6 15 12 9 18" />
    </svg>
  );
}
