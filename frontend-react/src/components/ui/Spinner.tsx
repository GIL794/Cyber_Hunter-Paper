import React from 'react';
import styles from './Spinner.module.css';

interface SpinnerProps {
  size?: 'sm' | 'md' | 'lg' | number;
  color?: string;
  className?: string;
  decorative?: boolean;
  ariaLabel?: string;
}

export default function Spinner({
  size = 'md',
  color = 'var(--neon-cyan)',
  className = '',
  decorative = false,
  ariaLabel = 'Loading',
}: SpinnerProps): JSX.Element {
  const sizeValue =
    typeof size === 'number' ? size : { sm: 24, md: 48, lg: 80 }[size] ?? 48;

  return (
    <div
      className={`${styles.spinnerContainer} ${className}`}
      style={{
        width: sizeValue,
        height: sizeValue,
        ['--spinner-color' as string]: color,
      }}
      role={decorative ? undefined : 'status'}
      aria-label={decorative ? undefined : ariaLabel}
      aria-hidden={decorative ? true : undefined}
    >
      <svg
        viewBox="0 0 100 100"
        className={styles.spinnerSvg}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <circle cx="50" cy="50" r="45" stroke="var(--spinner-color)" strokeWidth="2" strokeOpacity="0.2" />
        <line x1="50" y1="15" x2="50" y2="35" stroke="var(--spinner-color)" strokeWidth="4" strokeLinecap="round" />
        <line x1="50" y1="65" x2="50" y2="85" stroke="var(--spinner-color)" strokeWidth="4" strokeLinecap="round" />
        <line x1="15" y1="50" x2="35" y2="50" stroke="var(--spinner-color)" strokeWidth="4" strokeLinecap="round" />
        <line x1="65" y1="50" x2="85" y2="50" stroke="var(--spinner-color)" strokeWidth="4" strokeLinecap="round" />
        <path d="M50 5 L56 18 L50 24 L44 18 Z" fill="var(--spinner-color)" className={styles.pointer} />
        <circle cx="50" cy="50" r="8" fill="var(--spinner-color)" className={styles.centerDot} />
      </svg>
    </div>
  );
}
