import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { IconDogBot } from './icons';
import type { SentinelTier } from '../../types';
import styles from './SentinelEvolutionOverlay.module.css';

const PHASE_1_DURATION = 2000;
const AUTO_DISMISS_DELAY = 3500;

interface SentinelEvolutionOverlayProps {
  newTier: SentinelTier;
  oldTier: SentinelTier;
  onDismiss: () => void;
}

export default function SentinelEvolutionOverlay({
  newTier,
  oldTier,
  onDismiss,
}: SentinelEvolutionOverlayProps): JSX.Element {
  const [phase, setPhase] = useState(1);

  useEffect(() => {
    const timer1 = setTimeout(() => setPhase(2), PHASE_1_DURATION);
    const timer2 = setTimeout(onDismiss, AUTO_DISMISS_DELAY);
    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
    };
  }, [onDismiss]);

  const oldAccessories = {
    showAntenna: oldTier.tier >= 2,
    showVisor: oldTier.tier >= 3,
  };

  const newAccessories = {
    showAntenna: newTier.tier >= 2,
    showVisor: newTier.tier >= 3,
  };

  return (
    <motion.div
      className={styles.overlay}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onDismiss}
    >
      <motion.div
        className={styles.flash}
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 1, 0] }}
        transition={{ duration: 1.5, times: [0, 0.2, 1] }}
      />
      <motion.div
        className={styles.glow}
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: [0, 2], opacity: [0, 0.6, 0] }}
        transition={{ duration: 1.5 }}
        style={{ backgroundColor: newTier.color }}
      />
      <div className={styles.dogContainer}>
        <AnimatePresence>
          {phase === 1 && (
            <motion.div
              key="old-dog"
              style={{ position: 'absolute', opacity: 0.5, filter: 'grayscale(100%)' }}
              initial={{ opacity: 0.5, scale: 1 }}
              animate={{ opacity: 0, scale: 0.8 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1 }}
            >
              <IconDogBot size={200} color={oldTier.color} {...oldAccessories} />
            </motion.div>
          )}
        </AnimatePresence>
        <motion.div
          key="new-dog"
          style={{ position: 'absolute' }}
          initial={{ opacity: 0, scale: 1.2, filter: 'brightness(2)' }}
          animate={{ opacity: 1, scale: 1, filter: 'brightness(1)' }}
          transition={{ delay: 0.5, duration: 1 }}
        >
          <IconDogBot size={240} color={newTier.color} {...newAccessories} />
        </motion.div>
      </div>
      <AnimatePresence>
        {phase === 2 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring' }}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              zIndex: 10001,
            }}
          >
            <h2 className={styles.glitchText} style={{ color: newTier.color }}>
              SENTINEL UPGRADED
            </h2>
            <div className={styles.tierLabel}>{newTier.label}</div>
            <p className={styles.subText}>{newTier.description}</p>
          </motion.div>
        )}
      </AnimatePresence>
      <div className={styles.dismissHint}>Tap to skip</div>
    </motion.div>
  );
}
