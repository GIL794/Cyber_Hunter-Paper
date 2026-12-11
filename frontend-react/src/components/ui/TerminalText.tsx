import React, { useState, useEffect, useRef, memo } from 'react';
import styles from './TerminalText.module.css';

const VARIANT_MAP: Record<string, string> = {
  green: styles.green,
  cyan: styles.cyan,
  default: styles.default,
};

interface TerminalTextProps {
  text?: string;
  speed?: number;
  delay?: number;
  onComplete?: (() => void) | null;
  showCursor?: boolean;
  variant?: 'green' | 'cyan' | 'default';
  prefix?: string;
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}

function TerminalText({
  text: textProp,
  speed = 30,
  delay = 0,
  onComplete = null,
  showCursor = true,
  variant = 'green',
  prefix = '> ',
  className = '',
  style,
  children,
}: TerminalTextProps): JSX.Element {
  const text = textProp ?? (typeof children === 'string' ? children : '');
  const [displayed, setDisplayed] = useState('');
  const [done, setDone] = useState(false);
  const indexRef = useRef(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    indexRef.current = 0;
    const resetTimer = setTimeout(() => {
      setDisplayed('');
      setDone(false);
    }, 0);
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    timeoutRef.current = setTimeout(() => {
      intervalRef.current = setInterval(() => {
        indexRef.current += 1;
        if (indexRef.current >= text.length) {
          setDisplayed(text);
          setDone(true);
          if (intervalRef.current) {
            clearInterval(intervalRef.current);
            intervalRef.current = null;
          }
          onCompleteRef.current?.();
        } else {
          setDisplayed(text.slice(0, indexRef.current));
        }
      }, speed);
    }, delay);

    return () => {
      clearTimeout(resetTimer);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [text, speed, delay]);

  const variantClass = VARIANT_MAP[variant] ?? VARIANT_MAP.default;

  return (
    <span className={`${styles.wrapper} ${variantClass} ${className}`.trim()} style={style}>
      <span className={styles.prefix}>{prefix}</span>
      {displayed || (text ? null : children)}
      {showCursor && !done && text && <span className={styles.cursor}>█</span>}
    </span>
  );
}

export default memo(TerminalText);
