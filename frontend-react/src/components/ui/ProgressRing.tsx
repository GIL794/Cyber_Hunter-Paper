import React, { memo } from 'react';
import styles from './ProgressRing.module.css';

const VARIANT_CLASS: Record<string, string> = {
  magenta: styles.magenta,
  yellow: styles.yellow,
  green: styles.green,
  cyan: '',
};

interface ProgressRingProps {
  percentage?: number;
  percent?: number;
  value?: number;
  size?: number;
  strokeWidth?: number;
  variant?: 'cyan' | 'magenta' | 'yellow' | 'green';
  label?: string | null;
}

function ProgressRing({
  percentage: percentageProp,
  percent,
  value,
  size = 80,
  strokeWidth = 4,
  variant = 'cyan',
  label = null,
}: ProgressRingProps): JSX.Element {
  const raw = percentageProp ?? percent ?? value ?? 0;
  const percentage = Math.min(100, Math.max(0, Number(raw) || 0));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (percentage / 100) * circumference;
  const variantClass = VARIANT_CLASS[variant] ?? '';

  return (
    <div
      className={styles.wrapper}
      style={{ width: size, height: size }}
      role="progressbar"
      aria-valuenow={percentage}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label ? `${label} progress` : `${percentage}% progress`}
    >
      <svg className={styles.svg} width={size} height={size}>
        <circle
          className={styles.bgRing}
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={strokeWidth}
        />
        <circle
          className={`${styles.progressRing} ${variantClass}`.trim()}
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      {label && <span className={styles.label}>{label}</span>}
    </div>
  );
}

export default memo(ProgressRing);
