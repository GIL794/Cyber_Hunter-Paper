/* eslint-disable react-refresh/only-export-components */
import React from 'react';
import { HudFrame } from './ui';
import type { MissionIntel as MissionIntelType } from '../types';
import styles from './MissionIntel.module.css';
import { scenarioToMissionIntel } from '../utils/missionIntelUtils';

export type { MissionIntelType as MissionIntelProps };
export { scenarioToMissionIntel };

export default function MissionIntel({
  title,
  description,
  learningTags = [],
  difficultyLabel,
}: MissionIntelType): JSX.Element {
  return (
    <HudFrame title="MISSION INTEL" variant="cyan" ariaLabel="Mission intel">
      <div className={styles.panel}>
        <h3 className={styles.missionTitle}>{title}</h3>
        {description && <p className={styles.description}>{description}</p>}
        {learningTags.length > 0 && (
          <div className={styles.tags} role="list" aria-label="Learning focus">
            {learningTags.map((tag) => (
              <span key={tag} className={styles.tag} role="listitem">
                {String(tag).toUpperCase().replace(/\s+/g, '_')}
              </span>
            ))}
          </div>
        )}
        {difficultyLabel && (
          <div className={styles.difficulty}>
            <span className={styles.difficultyLabel}>DIFFICULTY</span>
            <span className={styles.difficultyBadge}>{difficultyLabel}</span>
          </div>
        )}
      </div>
    </HudFrame>
  );
}
