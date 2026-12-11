import React from 'react';

interface IconBoltProps {
  size?: number;
  color?: string;
  className?: string;
}

export default function IconBolt({
  size = 24,
  color = 'currentColor',
  className = '',
}: IconBoltProps): JSX.Element {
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
    >
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
    </svg>
  );
}
