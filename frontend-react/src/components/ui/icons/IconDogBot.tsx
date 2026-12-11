import React from 'react';

interface IconDogBotProps {
  size?: number;
  color?: string;
  className?: string;
  showAntenna?: boolean;
  showVisor?: boolean;
}

const IconDogBot = ({
  size = 24,
  color = 'currentColor',
  className = '',
  showAntenna = false,
  showVisor = false,
}: IconDogBotProps): JSX.Element => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    style={{ position: 'relative', zIndex: 1 }}
  >
    <path d="M7 10l2-2h6l2 2v2l-2 2H9l-2-2v-2z" />
    <path d="M6 7l1 1" />
    <path d="M17 7l-1 1" />
    <circle cx="10" cy="11" r="0.5" fill={color} />
    <circle cx="14" cy="11" r="0.5" fill={color} />
    <path d="M9 14v4h6v-4" />
    <path d="M10 18v2" />
    <path d="M14 18v2" />
    <path d="M7 15l-1-1" />
    <path d="M12 8V6" />
    <circle cx="12" cy="5" r="1" fill={color} />
    {showAntenna && (
      <g>
        <path d="M12 3V1" stroke="#00FFFF" strokeWidth="1.5" />
        <circle cx="12" cy="0.5" r="0.7" fill="#00FFFF" />
      </g>
    )}
    {showVisor && (
      <g>
        <rect x="9" y="8.5" width="6" height="2" rx="1" fill="#FF00FF" fillOpacity="0.5" stroke="#FF00FF" strokeWidth="0.5" />
        <ellipse cx="12" cy="9.5" rx="3.2" ry="1.2" fill="#FF00FF" fillOpacity="0.18" />
      </g>
    )}
  </svg>
);

export default IconDogBot;
