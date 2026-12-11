import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { HudFrame } from './index';
import type { LootItem } from '../../types';
import styles from './LootOverlay.module.css';

interface LootOverlayProps {
  item: LootItem;
  onClose: () => void;
}

export default function LootOverlay({ item, onClose }: LootOverlayProps): JSX.Element {
  const [show, setShow] = useState(true);

  const handleClose = () => {
    setShow(false);
    setTimeout(onClose, 300);
  };

  useEffect(() => {
    const timer = setTimeout(handleClose, 2500);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on mount to auto-close
  }, []);

  const isDuplicate = (item as { is_duplicate?: boolean })?.is_duplicate ?? false;
  const rarity = (item as { rarity?: string })?.rarity ?? 'common';
  const rarityColor: Record<string, string> = {
    common: 'var(--text-secondary)',
    rare: 'var(--neon-cyan)',
    epic: 'var(--neon-magenta)',
    legendary: 'var(--neon-yellow)',
  };
  const color = rarityColor[rarity] ?? rarityColor.common;

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className={styles.overlay}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={handleClose}
        >
          <div className={styles.container}>
            <HudFrame title="LOOT ACQUIRED" variant="yellow">
              <div className={styles.content}>
                <motion.div
                  className={styles.iconContainer}
                  style={{ borderColor: color, boxShadow: `0 0 20px ${color}` }}
                  initial={{ scale: 0, rotate: -180 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', damping: 12 }}
                >
                  <span className={styles.emoji}>{(item as { emoji?: string })?.emoji ?? '🎁'}</span>
                </motion.div>

                <span className={styles.itemName} style={{ color }}>
                  {item?.name ?? 'Unknown Item'}
                </span>

                <div className={styles.badge} style={{ backgroundColor: color }}>
                  {(item as { rarity?: string })?.rarity?.toUpperCase() ?? 'COMMON'}
                </div>

                <p className={styles.lore}>
                  {(item as { lore_text?: string; description?: string })?.lore_text ??
                    (item as { description?: string })?.description ??
                    'A mysterious artifact.'}
                </p>

                {isDuplicate && (
                  <div className={styles.duplicate}>
                    <p>ALREADY OWNED</p>
                    <p className={styles.credits}>
                      Converted to +{(item as { credits_value?: number })?.credits_value ?? 50} CREDITS
                    </p>
                  </div>
                )}

                <div className={styles.tapHint}>Tap to dismiss</div>
              </div>
            </HudFrame>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
