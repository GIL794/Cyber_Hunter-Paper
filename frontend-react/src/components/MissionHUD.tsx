import React, { useEffect, useState } from 'react';
import styles from './MissionHUD.module.css';

function ChapterNodes({
  chapterIndex,
  totalChapters,
}: {
  chapterIndex: number;
  totalChapters: number;
}): JSX.Element {
  return (
    <div className={styles.chapterNodes}>
      {Array.from({ length: totalChapters }).map((_, i) => (
        <span
          key={i}
          className={
            i < chapterIndex ? styles.nodeDone : i === chapterIndex ? styles.nodeActive : styles.nodePending
          }
        />
      ))}
    </div>
  );
}

function ScoreBadge({ score }: { score: number }): JSX.Element {
  return <div className={styles.scoreBadge}>SCORE: {score}</div>;
}

function ObjectiveBox({
  objective,
  index,
  total,
}: {
  objective: string;
  index: number;
  total: number;
}): JSX.Element {
  return (
    <div className={styles.objectiveBox}>
      <span className={styles.objectiveLabel}>
        ▶ OBJECTIVE {index + 1} / {total}: {objective}
      </span>
    </div>
  );
}

function SentinelWidget({
  tier,
  intel,
  expanded,
  onOpenChat,
  onDismiss,
}: {
  tier: string;
  intel: string | null;
  expanded: boolean;
  onOpenChat: () => void;
  onDismiss: () => void;
}): JSX.Element {
  useEffect(() => {
    if (expanded && intel) {
      const timer = setTimeout(() => {
        onDismiss();
      }, 6000);
      return () => clearTimeout(timer);
    }
  }, [expanded, intel, onDismiss]);

  return (
    <div className={styles.sentinelWidget}>
      <div className={styles.sentinelCollapsed}>
        <span className={styles.dogBotIcon}>🐕‍🦺</span>
        <span className={styles.tierLabel}>{tier}</span>
        <span className={styles.pulseDot} />
      </div>
      {expanded && intel && (
        <div className={styles.sentinelBubble}>
          <div className={styles.intelText}>{intel}</div>
          <button type="button" className={styles.chatBtn} onClick={onOpenChat}>OPEN CHAT</button>
          <button type="button" className={styles.dismissBtn} onClick={onDismiss}>DISMISS</button>
        </div>
      )}
    </div>
  );
}

export interface MissionHUDProps {
  objective: string;
  chapterIndex: number;
  totalChapters: number;
  score: number;
  sentinelTier: string;
  sentinelIntel: string | null;
  onOpenChat: () => void;
  onDismissSentinel: () => void;
}

export default function MissionHUD({
  objective,
  chapterIndex,
  totalChapters,
  score,
  sentinelTier,
  sentinelIntel,
  onOpenChat,
  onDismissSentinel,
}: MissionHUDProps): JSX.Element {
  const [manualExpanded, setManualExpanded] = useState(false);
  const sentinelExpanded = Boolean(sentinelIntel) || manualExpanded;

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.code === 'Tab') {
        e.preventDefault();
        setManualExpanded((exp) => !exp);
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, []);

  return (
    <div className={styles.hudWrap}>
      <div className={styles.topLeft}>
        <ObjectiveBox objective={objective} index={chapterIndex} total={totalChapters} />
      </div>
      <div className={styles.topRight}>
        <ChapterNodes chapterIndex={chapterIndex} totalChapters={totalChapters} />
        <ScoreBadge score={score} />
      </div>
      <div className={styles.bottomRight}>
        <SentinelWidget
          tier={sentinelTier}
          intel={sentinelIntel}
          expanded={sentinelExpanded}
          onOpenChat={onOpenChat}
          onDismiss={() => {
            setManualExpanded(false);
            onDismissSentinel();
          }}
        />
      </div>
      <div className={styles.bottomLeft}>WASD: MOVE · MOUSE: LOOK · E: INTERACT · TAB: SENTINEL · ESC: PAUSE</div>
      <div className={styles.crosshair} />
    </div>
  );
}
