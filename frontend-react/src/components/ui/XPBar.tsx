import React, { memo } from 'react';
import styles from './XPBar.module.css';

interface XPBarProps {
  current: number;
  max: number;
  level: number;
  labelCurrent?: number;
  labelMax?: number;
  showLabel?: boolean;
  showLevelLabel?: boolean;
  animated?: boolean;
  size?: 'sm' | 'md';
}

function XPBar({
  current,
  max,
  level,
  labelCurrent,
  labelMax,
  showLabel = true,
  showLevelLabel = true,
  animated = true,
  size = 'md',
}: XPBarProps): JSX.Element {
  const pct = max > 0 ? Math.min((current / max) * 100, 100) : 0;
  const labelCurrentValue = typeof labelCurrent === 'number' ? labelCurrent : current;
  const labelMaxValue = typeof labelMax === 'number' ? labelMax : max;
  const trackClass = size === 'sm' ? styles.trackSm : styles.trackMd;
  const fillClass = animated ? `${styles.fill} ${styles.fillAnimated}` : styles.fill;

  return (
    <div className={styles.wrapper}>
      {showLabel && (
        <div className={styles.label}>
          {showLevelLabel ? <span>LVL {level}</span> : <span aria-hidden="true" />}
          <span>
            {labelCurrentValue}/{labelMaxValue} XP
          </span>
        </div>
      )}
      <div
        className={`${styles.track} ${trackClass}`}
        role="progressbar"
        aria-valuenow={current}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-label={`Level ${level} experience: ${current} of ${max} XP`}
      >
        <div className={fillClass} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export default memo(XPBar);
