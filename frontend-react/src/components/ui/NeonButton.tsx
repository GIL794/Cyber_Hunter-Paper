import React from 'react';
import Spinner from './Spinner';
import styles from './NeonButton.module.css';

const SIZE_MAP: Record<string, string> = { sm: styles.sm, md: styles.md, lg: styles.lg };
const VARIANT_MAP: Record<string, string> = {
  magenta: styles.magenta,
  yellow: styles.yellow,
  outline: styles.outline,
  cyan: '',
  ghost: styles.outline || '',
};

interface NeonButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'cyan' | 'magenta' | 'yellow' | 'outline' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  glitch?: boolean;
  loading?: boolean;
  children?: React.ReactNode;
}

export default function NeonButton({
  variant = 'cyan',
  size = 'md',
  glitch = false,
  loading = false,
  disabled = false,
  onClick,
  children,
  className = '',
  ...rest
}: NeonButtonProps): JSX.Element {
  const classes = [
    styles.btn,
    SIZE_MAP[size] ?? styles.md,
    VARIANT_MAP[variant] ?? '',
    glitch ? styles.glitch : '',
    disabled || loading ? styles.disabled : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      className={classes}
      onClick={onClick}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? <Spinner size="sm" color="currentColor" /> : children}
    </button>
  );
}
