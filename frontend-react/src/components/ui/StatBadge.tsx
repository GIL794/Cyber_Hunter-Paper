import React, { memo } from 'react';
import styles from './StatBadge.module.css';

const VARIANT_MAP: Record<string, string> = {
  magenta: styles.magenta,
  yellow: styles.yellow,
  green: styles.green,
  cyan: '',
};

interface StatBadgeProps {
  icon?: React.ReactNode | null;
  label: string;
  value: string | number;
  variant?: 'cyan' | 'magenta' | 'yellow' | 'green';
}

function StatBadge({
  icon = null,
  label,
  value,
  variant = 'cyan',
}: StatBadgeProps): JSX.Element {
  const variantClass = VARIANT_MAP[variant] ?? '';
  let displayValue = value;
  let valueClass = styles.value;
  let locked = false;
  if (value === undefined || value === null || value === '--') {
    displayValue = '--';
    valueClass = styles.valueLocked;
    locked = true;
  } else if (value === 0 || value === '0') {
    valueClass = styles.valueZero;
  }
  return (
    <div
      className={`${styles.badge} ${styles.borderBottom} ${variantClass} ${locked ? styles.locked : ''}`.trim()}
      aria-label={`${label}: ${displayValue}`}
    >
      {icon && (
        <span className={styles.icon} aria-hidden="true">
          {icon}
        </span>
      )}
      <span className={styles.label}>{label}</span>
      <span className={valueClass}>{displayValue}</span>
    </div>
  );
}

export default memo(StatBadge);
