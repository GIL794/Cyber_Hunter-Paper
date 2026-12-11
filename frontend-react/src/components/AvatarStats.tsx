import React from 'react';
import styles from './AvatarStats.module.css';

const STAT_CONFIG = [
  { id: 'hacking', label: 'HACKING', desc: 'Offensive cyber capability.' },
  { id: 'stealth', label: 'STEALTH', desc: 'Ability to avoid detection.' },
  { id: 'firewall', label: 'FIREWALL', desc: 'Defensive posture.' },
  { id: 'social_eng', label: 'SOCIAL ENG', desc: 'Social engineering resistance.' },
  { id: 'recon', label: 'RECON', desc: 'Intelligence gathering speed.' },
];

interface AvatarStatsProps {
  stats?: Record<string, string | number>;
}

export default function AvatarStats({ stats = {} }: AvatarStatsProps): JSX.Element {
  return (
    <div className={styles.statsGrid}>
      {STAT_CONFIG.map((stat) => {
        const value = stats[stat.id] ?? 0;
        return (
          <div key={stat.id} className={styles.statBlock}>
            <div className={styles.statLeft}>
              <div className={styles.statName}>{stat.label}</div>
              <div className={styles.statDesc}>{stat.desc}</div>
            </div>
            <div className={styles.statValue}>
              {value}
            </div>
          </div>
        );
      })}
    </div>
  );
}
