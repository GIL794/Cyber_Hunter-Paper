import React, { useState, useRef, useEffect } from 'react';
import styles from './SentinelSkillTree.module.css';
import { sentinelAbilities } from '../config/sentinelAbilities';
import IconLightning from './icons/IconLightning';
import IconMagnifier from './icons/IconMagnifier';
import IconAlert from './icons/IconAlert';
import IconBrain from './icons/IconBrain';
import IconRadar from './icons/IconRadar';
import IconMicroscope from './icons/IconMicroscope';
import IconSword from './icons/IconSword';
import IconSkull from './icons/IconSkull';
import IconLink from './icons/IconLink';

const tierLabels = [
  { label: 'INITIALISED', colorClass: 't1', range: [1, 3] },
  { label: 'ENHANCED', colorClass: 't2', range: [4, 7] },
  { label: 'ADVANCED', colorClass: 't3', range: [8, 99] }
];

interface SentinelAbility {
  id: string;
  name: string;
  description: string;
  icon: string;
  iconComponent?: React.FC<React.SVGProps<SVGSVGElement>>;
  tier: number;
  unlockLevel: number;
}

interface SentinelSkillTreeProps {
  sentinelLevel?: number;
}

export default function SentinelSkillTree({ sentinelLevel = 1 }: SentinelSkillTreeProps): JSX.Element {
  const [hoveredAbility, setHoveredAbility] = useState<SentinelAbility | null>(null);
  const prevUnlocked = useRef<string[]>([]);

  // Group abilities by tier
  const abilitiesByTier = [
    sentinelAbilities.filter((a: SentinelAbility) => a.tier === 1),
    sentinelAbilities.filter((a: SentinelAbility) => a.tier === 2),
    sentinelAbilities.filter((a: SentinelAbility) => a.tier === 3)
  ];

  // Track pulse animation for newly unlocked (effect runs only when sentinelLevel changes)
  const [pulseIds, setPulseIds] = useState<string[]>([]);
  useEffect(() => {
    const unlockedIds = sentinelAbilities
      .filter((a: SentinelAbility) => sentinelLevel >= a.unlockLevel)
      .map((a: SentinelAbility) => a.id);
    const newlyUnlocked = unlockedIds.filter((id: string) => !prevUnlocked.current.includes(id));
    prevUnlocked.current = unlockedIds;
    if (newlyUnlocked.length > 0) {
      setPulseIds(newlyUnlocked);
      const timer = setTimeout(() => setPulseIds([]), 1200);
      return () => clearTimeout(timer);
    }
  }, [sentinelLevel]);

  // Determine active tier
  const activeTierIdx = tierLabels.findIndex(t => sentinelLevel >= t.range[0] && sentinelLevel <= t.range[1]);

  // Map ability id to icon component
  const iconMap: Record<string, React.FC<React.SVGProps<SVGSVGElement>>> = {
    basic_scan: IconLightning,
    pattern_match: IconMagnifier,
    alert_mode: IconAlert,
    deep_scan: IconBrain,
    threat_predict: IconRadar,
    behav_analysis: IconMicroscope,
    counter_hack: IconSword,
    zero_day_intel: IconSkull,
    neural_link: IconLink,
  };

  return (
    <div className={styles.skillTreeWrap}>
      {abilitiesByTier.map((tierAbilities: SentinelAbility[], tierIdx: number) => (
        <div key={tierIdx} className={styles.tierRow}>
          <div className={`${styles.tierLabel} ${styles[tierLabels[tierIdx].colorClass]}`}>{tierLabels[tierIdx].label}</div>
          <div className={tierIdx === activeTierIdx ? `${styles.tierBg} ${styles[tierLabels[tierIdx].colorClass]}` : `${styles.tierBg} ${styles[tierLabels[tierIdx].colorClass]}`}>
            <div className={styles.nodes}>
              {tierAbilities.map((ability: SentinelAbility, i: number) => {
                const unlocked = sentinelLevel >= ability.unlockLevel;
                const pulse = pulseIds.includes(ability.id);
                const Icon = iconMap[ability.id];
                return (
                  <React.Fragment key={ability.id}>
                    <div
                      className={`${styles.node} ${styles.nodeCircle} ${unlocked ? styles[`unlockedT${ability.tier}`] : styles.locked} ${pulse ? styles.pulse : ''}`}
                      onMouseEnter={() => setHoveredAbility(ability)}
                      onMouseLeave={() => setHoveredAbility(null)}
                      onClick={() => setHoveredAbility(ability)}
                    >
                      <span>{Icon ? <Icon style={{ fontSize: 24 }} /> : ability.icon}</span>
                    </div>
                    {i < tierAbilities.length - 1 && (
                      <div className={`${styles.connector} ${unlocked ? styles[`activeT${ability.tier}`] : ''}`}></div>
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        </div>
      ))}
      {hoveredAbility && (
        <div className={styles.tooltip}>
          <div className={styles.tooltipTitle}>
            {(() => {
              const Icon = iconMap[hoveredAbility.id];
              return Icon ? <Icon style={{ fontSize: 20, verticalAlign: 'middle' }} /> : hoveredAbility.icon;
            })()} {hoveredAbility.name}
          </div>
          <div className={styles.tooltipDesc}>{hoveredAbility.description}</div>
          <div className={styles.tooltipStatus}>
            {sentinelLevel >= hoveredAbility.unlockLevel
              ? `✓ ACTIVE — Unlocked at Level ${hoveredAbility.unlockLevel}`
              : `Reach Level ${hoveredAbility.unlockLevel} to unlock`}
          </div>
        </div>
      )}
    </div>
  );
}
