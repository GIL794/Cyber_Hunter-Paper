import React from 'react';
import styles from './HudFrame.module.css';

const VARIANT_MAP: Record<string, string> = {
  cyan: '',
  magenta: styles.variantMagenta,
  yellow: styles.variantYellow,
  green: styles.variantGreen,
};

interface HudFrameProps {
  title?: string | null;
  variant?: 'cyan' | 'magenta' | 'yellow' | 'green';
  glow?: boolean;
  className?: string;
  titleClassName?: string;
  ariaLabel?: string | null;
  children: React.ReactNode;
}

export default function HudFrame({
  title = null,
  variant = 'cyan',
  glow = false,
  className = '',
  titleClassName = '',
  ariaLabel = null,
  children,
}: HudFrameProps): JSX.Element {
  const variantClass = VARIANT_MAP[variant] ?? '';
  const glowClass = glow ? styles.glow : '';

  return (
    <div
      className={`${styles.frame} ${variantClass} ${glowClass} ${className}`.trim()}
      role="region"
      aria-label={ariaLabel ?? title ?? undefined}
    >
      <div className={styles.frameBtm} />
      {title && <span className={`${styles.title} ${titleClassName}`}>{title}</span>}
      <div className={styles.frameInner}>{children}</div>
    </div>
  );
}
