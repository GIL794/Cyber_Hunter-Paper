import React, { useEffect } from 'react';
import ReactDOM from 'react-dom';
import { useHotkey } from '@tanstack/react-hotkeys';
import { motion, AnimatePresence } from 'framer-motion';
import useReducedMotion from '../../hooks/useReducedMotion';
import HudFrame from './HudFrame';
import { modalEntry } from '../../utils/motionPresets';
import styles from './HudModal.module.css';

const SIZE_MAP: Record<string, string> = { sm: styles.sm, md: styles.md, lg: styles.lg };

interface HudModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  variant?: 'cyan' | 'magenta' | 'yellow' | 'green';
  size?: 'sm' | 'md' | 'lg';
  children?: React.ReactNode;
  ariaLabel?: string;
}

export default function HudModal({
  isOpen,
  onClose,
  title = '',
  variant = 'cyan',
  size = 'md',
  children,
  ariaLabel = '',
}: HudModalProps): React.ReactPortal | null {
  const shouldReduceMotion = useReducedMotion();

  const formattedAriaLabel =
    ariaLabel || (title ? `${title.toLowerCase().replace(/\s+/g, '_')}_modal` : 'modal_dialog');

  useHotkey('Escape', () => onClose(), { enabled: isOpen, preventDefault: true });

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return null;

  const animationProps = shouldReduceMotion
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
        transition: { duration: 0.2 },
      }
    : modalEntry;

  return ReactDOM.createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className={styles.backdrop}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className={`${styles.modal} ${SIZE_MAP[size] ?? styles.md}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
            aria-label={formattedAriaLabel}
            {...animationProps}
            onClick={(e: React.MouseEvent) => e.stopPropagation()}
          >
            <HudFrame variant={variant}>
              <div className={styles.header}>
                {title && (
                  <h2 id="modal-title" className={styles.title}>
                    {title}
                  </h2>
                )}
                <button className={styles.closeBtn} onClick={onClose} aria-label="Close modal">
                  ✕
                </button>
              </div>
              <div className={styles.body}>{children}</div>
            </HudFrame>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    modalRoot
  );
}
