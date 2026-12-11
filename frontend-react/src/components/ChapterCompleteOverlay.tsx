import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import styles from './ChapterCompleteOverlay.module.css';

interface ChapterCompleteOverlayProps {
  score: number;
  flavourText: string;
  onContinue: () => void;
}

export default function ChapterCompleteOverlay({
  score,
  flavourText,
  onContinue,
}: ChapterCompleteOverlayProps): JSX.Element {
  useEffect(() => {
    const timer = setTimeout(() => {
      onContinue();
    }, 3000);
    return () => clearTimeout(timer);
  }, [onContinue]);

  return (
    <AnimatePresence>
      <motion.div
        className={styles.overlayWrap}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.5 }}
      >
        <div className={styles.heading}>CHAPTER COMPLETE</div>
        <div className={styles.scoreLine}>
          Score gained: <span className={styles.score}>{score}</span>
        </div>
        <div className={styles.flavour}>{flavourText}</div>
        <button type="button" className={styles.continueBtn} onClick={onContinue}>
          ▶ CONTINUE
        </button>
      </motion.div>
    </AnimatePresence>
  );
}
