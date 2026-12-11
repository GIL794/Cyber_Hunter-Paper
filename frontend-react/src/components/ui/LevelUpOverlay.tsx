import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import useReducedMotion from '../../hooks/useReducedMotion';
import { levelUpEntry } from '../../utils/motionPresets';
import type { SentinelTier } from '../../types';
import styles from './LevelUpOverlay.module.css';

interface LevelUpOverlayProps {
  newLevel: number;
  oldLevel: number;
  sentinelTier?: SentinelTier | null;
  onDismiss: () => void;
}

export default function LevelUpOverlay({
  newLevel,
  oldLevel,
  sentinelTier,
  onDismiss,
}: LevelUpOverlayProps): JSX.Element {
  const [visible, setVisible] = useState(true);
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    const timer = setTimeout(() => {
      setVisible(false);
      onDismiss();
    }, 3000);
    return () => clearTimeout(timer);
  }, [onDismiss]);

  const handleClick = () => {
    setVisible(false);
    onDismiss();
  };

  const animationProps = shouldReduceMotion
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
        transition: { duration: 0.3 },
      }
    : levelUpEntry;

  const showTierUpgrade = sentinelTier && sentinelTier.tier > 1;
  const tierClass = sentinelTier?.tier === 3 ? styles.tierUpgradeMagenta : styles.tierUpgradeCyan;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className={styles.overlay}
          {...animationProps}
          onClick={handleClick}
          role="alert"
          aria-live="assertive"
        >
          <h1 className={`${styles.heading} glitch-text`} data-text="LEVEL UP">
            LEVEL UP
          </h1>
          <span className={styles.level}>LEVEL {newLevel}</span>
          <p className={styles.tierText}>LEVEL {oldLevel} → LEVEL {newLevel}</p>
          {showTierUpgrade && (
            <div className={`${styles.tierUpgrade} ${tierClass}`}>
              SENTINEL UPGRADED → {sentinelTier!.label}
            </div>
          )}
          <span className={styles.dismiss}>click to dismiss</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
