import React from 'react';

interface IconTargetProps {
  size?: number;
  color?: string;
  className?: string;
}

export default function IconTarget({
  size = 24,
  color = 'currentColor',
  className = '',
}: IconTargetProps): JSX.Element {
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
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="12" r="6" />
      <circle cx="12" cy="12" r="2" />
    </svg>
  );
}
