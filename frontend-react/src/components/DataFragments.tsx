import React from 'react';
import { HudFrame, NeonButton } from './ui';
import styles from './DataFragments.module.css';

const FRAGMENTS = [
  { id: 'frag_001', label: 'FIRST CONTACT', lore: 'Recovered on first mission completion.' },
  { id: 'frag_002', label: 'HARD WIRE', lore: 'Extracted under Hard Mode conditions.' },
  { id: 'frag_003', label: 'PRECISION', lore: 'Awarded for high-accuracy analysis.' },
  { id: 'frag_004', label: 'FLAWLESS', lore: 'Zero errors. Perfect extraction.' },
  { id: 'frag_005', label: 'GHOST RUN', lore: 'Mission cleared in under 6 minutes.' },
  { id: 'frag_006', label: 'DEEP COVER', lore: 'Third run. You know this place.' },
];

interface DataFragmentsProps {
  fragments?: string[];
  onCollect?: (id: string) => void;
}

export default function DataFragments({ fragments = [], onCollect }: DataFragmentsProps): JSX.Element {
  return (
    <HudFrame title="DATA FRAGMENTS" variant="yellow">
      <div className={styles.fragmentsGrid}>
        {FRAGMENTS.map((frag) => {
          const collected = fragments.includes(frag.id);
          return (
            <div
              key={frag.id}
              className={`${styles.fragmentBlock} ${collected ? styles.fragmentCollected : styles.fragmentMissing}`}
            >
              <span className={styles.fragmentLabel}>{frag.label}</span>
              <span className={styles.fragmentDesc}>{frag.lore}</span>
              {collected ? (
                <span className={styles.fragmentStatus}>✓ COLLECTED</span>
              ) : (
                <NeonButton variant="cyan" size="sm" onClick={() => onCollect?.(frag.id)}>
                  COLLECT
                </NeonButton>
              )}
            </div>
          );
        })}
      </div>
    </HudFrame>
  );
}
