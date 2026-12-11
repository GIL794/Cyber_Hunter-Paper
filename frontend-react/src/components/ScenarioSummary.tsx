import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import AnalyticsDashboard from './AnalyticsDashboard';
import { HudFrame, NeonButton, TerminalText, ProgressRing } from './ui';
import styles from './ScenarioSummary.module.css';

// --- Step 8c: Post-quiz questions per topic ---
// Moved to PlayScenario.js for consolidated flow
/* Static styles extracted to avoid per-render allocation */

const ALL_BADGES = [
  { id: 'complete', emoji: '🏆', label: 'Complete' },
  { id: 'speed', emoji: '⚡', label: 'Speed' },
  { id: 'no_hints', emoji: '🎯', label: 'No Hints' },
  { id: 'perfect', emoji: '💯', label: 'Perfect' },
  { id: 'excellence', emoji: '🧠', label: 'Excellence' },
  { id: 'judgment', emoji: '⚖️', label: 'Judgment' },
];

function useCountUp(target: number, duration = 1000, delay = 0): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const timeoutId: ReturnType<typeof setTimeout> = setTimeout(() => {
      const startTime = Date.now();
      const step = () => {
        const elapsed = Date.now() - startTime;
        const progress = Math.min(elapsed / duration, 1);
        setCount(Math.round(progress * target));
        if (progress < 1) rafId = requestAnimationFrame(step);
      };
      rafId = requestAnimationFrame(step);
    }, delay);
    let rafId: number | undefined;
    return () => {
      clearTimeout(timeoutId);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [target, duration, delay]);
  return count;
}

interface ScenarioResults {
  outcome?: string;
  final_score?: number;
  accuracy_score?: number;
  total_duration?: number;
  no_hints_used?: boolean;
  hints_used?: number;
  all_evidence_found?: boolean;
  score?: number;
  decision_accuracy?: number;
  chapters_completed?: number;
  total_chapters?: number;
  post_quiz_score?: number | null;
  pre_quiz_score?: number | null;
  [key: string]: unknown;
}

interface ScenarioSummaryProps {
  scenarioId?: string;
  results?: ScenarioResults;
  onRestart?: () => void;
  outcomeNarratives?: Record<string, unknown>;
}

export default function ScenarioSummary({ scenarioId, results, onRestart }: ScenarioSummaryProps): JSX.Element {
  // Branching outcome rendering
  let outcomeBlock = null;
  if (results?.outcome) {
    // Static import for outcomeNarratives
    const outcomeNarratives = {
      ghost_protocol: {
        code: 'ghost_protocol',
        title: 'GHOST PROTOCOL',
        flavour: 'Flawless extraction. No trace left.'
      },
      compromised: {
        code: 'compromised',
        title: 'COMPROMISED',
        flavour: 'Partial success. Loose ends remain.'
      },
      burned: {
        code: 'burned',
        title: 'BURNED — REVIEW REQUIRED',
        flavour: 'Mission failed. Regroup and retry.'
      }
    };
    const outcomeKey = (results.outcome as string || '').toLowerCase() as keyof typeof outcomeNarratives;
    const n = outcomeNarratives[outcomeKey] as { title?: string; flavour?: string } | undefined;
    outcomeBlock = n ? (
      <div className={styles.outcomeBlock}>
        <div className={styles.outcomeTitle}>{n.title}</div>
        <div className={styles.outcomeFlavour}>{n.flavour}</div>
      </div>
    ) : null;
  }
  const navigate = useNavigate();
  const [showAnalytics, setShowAnalytics] = useState(false);

  const {
    final_score = 0,
    accuracy_score = 0,
    total_duration = 0,
    no_hints_used = false,
    hints_used: hints_used_count = 0,
    score = 0,
    decision_accuracy = 0,
    chapters_completed = 0,
    post_quiz_score,
    pre_quiz_score
  } = (results || {}) as ScenarioResults;

  // Learning uplift calculation
  let deltaMsg: React.ReactNode = null;
  const post = post_quiz_score ?? 0;
  const pre = pre_quiz_score ?? 0;
  if (post_quiz_score != null && pre_quiz_score != null) {
    const delta = post - pre;
    deltaMsg = (
      <HudFrame title="LEARNING UPLIFT" variant="yellow">
        <div>
          Your knowledge improved by <b>{delta > 0 ? '+' : ''}{delta}%</b>!
        </div>
      </HudFrame>
    );
  }

  const rawTotalScore = Number(final_score > 0 ? final_score : (score ?? 0));
  // Derive accuracy from API if available, else compute from score (30pts/chapter × N chapters)
  const chaptersN = Number(chapters_completed) || 5;
  const maxPossible = chaptersN * 30;
  const derivedAccuracy = maxPossible > 0 ? Math.min(100, Math.round((rawTotalScore / maxPossible) * 100)) : 0;
  const accuracy = (accuracy_score > 0 ? Number(accuracy_score) : decision_accuracy > 0 ? Number(decision_accuracy) : derivedAccuracy);

  const totalScore = rawTotalScore;
  const hintsUsed = Number(hints_used_count ?? (no_hints_used ? 0 : 0));

  // success = scored any points OR outcome is not a failure code
  const outcomeStr = ((results?.outcome as string) || '').toUpperCase();
  const success = totalScore > 0 || (outcomeStr !== 'BURNED' && outcomeStr !== 'COMPROMISED' && outcomeStr !== '');
  const duration = Number(total_duration ?? 0);
  const timeBonus = duration < 600 ? 25 : duration < 900 ? 10 : 0;
  const hintPenalty = hintsUsed * 5;
  const netScore = totalScore + timeBonus - hintPenalty;

  // Outcome wrapper class
  const outcomeClass =
    outcomeStr === 'GHOST_PROTOCOL' ? styles.outcomeGhost :
      outcomeStr === 'BURNED' ? styles.outcomeBurned :
        outcomeStr === 'COMPROMISED' ? styles.outcomeCompromised : '';

  const animatedBase = useCountUp(totalScore, 1000, 2300);
  const animatedBonus = useCountUp(timeBonus, 500, 3100);
  const animatedPenalty = useCountUp(hintPenalty, 500, 3500);
  const animatedNet = useCountUp(netScore, 800, 3900);

  const formatTime = (s: number): string => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${String(sec).padStart(2, '0')}`;
  };

  // Earned badges
  const earned: string[] = [];
  if (success) earned.push('complete');
  if (duration > 0 && duration < 600) earned.push('speed');
  if (no_hints_used || hintsUsed === 0) earned.push('no_hints');
  if (accuracy >= 100) earned.push('perfect');
  if (accuracy >= 90) earned.push('excellence');
  if (accuracy >= 80) earned.push('judgment');

  const chapters = Number(chapters_completed ?? 0);
  const bloomPeak =
    chapters >= 5 ? 'Evaluate' :
      chapters >= 4 ? 'Analyze' :
        chapters >= 3 ? 'Apply' :
          chapters >= 2 ? 'Understand' : 'Remember';

  return (
    <div className={styles.summaryPage}>
      <div className={styles.summaryInner}>
        {deltaMsg}
        {outcomeBlock}
        {/* Typing intro */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5 }}
        >
          <TerminalText
            text="Mission debrief incoming... Decrypting results..."
            speed={20}
            variant="cyan"
          />
        </motion.div>

        {/* Main frame */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 1.5 }}
        >
          <HudFrame title="MISSION COMPLETE" className={outcomeClass}>
            {/* Header */}
            <motion.h2
              className={`${styles.headerTitle} ${success ? styles.headerSuccess : styles.headerFail} glitch-text`}
              data-text={success ? '★ MISSION ACCOMPLISHED ★' : '✗ MISSION FAILED — REVIEW REQUIRED'}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 2.0, duration: 0.3 }}
            >
              {success ? '★ MISSION ACCOMPLISHED ★' : '✗ MISSION FAILED — REVIEW REQUIRED'}
            </motion.h2>
            <p className={styles.headerSub}>
              {success ? 'Threat assessment complete. Well done, operative.' : 'Additional training recommended.'}
            </p>

            {/* Score + Performance */}
            <motion.div
              className={styles.statsRow}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 2.3 }}
            >
              <HudFrame title="SCORE BREAKDOWN" variant="cyan">
                <div className={styles.scoreBreakdown}>
                  <div className={styles.scoreLine}>
                    <span>Base Score</span>
                    <span className={styles.scoreVal}>{animatedBase}</span>
                  </div>
                  <div className={styles.scoreLine}>
                    <span>Time Bonus</span>
                    <span className={styles.scoreVal}>+{animatedBonus}</span>
                  </div>
                  <div className={styles.scoreLine}>
                    <span>Hint Penalty</span>
                    <span className={styles.scorePenalty}>-{animatedPenalty}</span>
                  </div>
                  <hr className={styles.scoreDivider} />
                  <div className={styles.scoreTotal}>
                    <span>TOTAL</span>
                    <span>{animatedNet}</span>
                  </div>
                </div>
              </HudFrame>

              <HudFrame title="PERFORMANCE" variant="magenta">
                <div className={styles.perfList}>
                  <div className={styles.perfItem}>
                    <div className={styles.ringWrapper}>
                      <ProgressRing percentage={Math.round(Number(accuracy))} size={80} label="Accuracy" />
                      <span className={styles.accuracyPct}>{Math.round(Number(accuracy))}%</span>
                    </div>
                  </div>

                  <div className={styles.perfItem}>
                    <span className={styles.perfLabel}>Avg Time/Ch</span>
                    <span className={styles.perfValue}>
                      {chapters > 0 ? formatTime(Math.round(duration / chapters)) : '--'}
                    </span>
                  </div>
                  <div className={styles.perfItem}>
                    <span className={styles.perfLabel}>Hints Used</span>
                    <span className={styles.perfValue}>{hintsUsed}</span>
                  </div>
                  <div className={styles.perfItem}>
                    <span className={styles.perfLabel}>Bloom's Peak</span>
                    <span className={styles.perfValue}>{bloomPeak}</span>
                  </div>
                </div>
              </HudFrame>
            </motion.div>

            {/* Badges */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 3.5 }}
            >
              <HudFrame title="BADGES EARNED" variant="yellow">
                <div className={styles.badgeRow}>
                  {ALL_BADGES.map((b: { id: string; emoji: string; label: string }, i: number) => {
                    const isEarned = earned.includes(b.id);
                    return (
                      <motion.div
                        key={b.id}
                        className={`${styles.badgeItem} ${!isEarned ? styles.badgeLocked : styles.badgeEarned}`}
                        style={isEarned ? ({ '--dx': `${(i - 2) * 18}px`, '--dy': `${-Math.abs(i - 2.5) * 16 - 12}px` } as React.CSSProperties & Record<string, string>) : undefined}
                        initial={isEarned ? { scale: 0, rotate: -10 } : { opacity: 0 }}
                        animate={isEarned ? { scale: 1, rotate: 0 } : { opacity: 1 }}
                        transition={{
                          delay: 4.0 + i * 0.2,
                          type: isEarned ? 'spring' : 'tween',
                          stiffness: 200,
                        }}
                      >
                        {isEarned ? b.emoji : '🔒'}
                        <span className={styles.badgeLabel}>{b.label}</span>
                      </motion.div>
                    );
                  })}
                </div>
              </HudFrame>
            </motion.div>

            {/* Actions */}
            <motion.div
              className={styles.actions}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 5.5 }}
            >
              <NeonButton variant="cyan" onClick={() => navigate('/')}>
                ◀ RETURN TO HUB
              </NeonButton>
              {onRestart && (
                <NeonButton variant="yellow" onClick={onRestart}>
                  ▶ REPLAY MISSION
                </NeonButton>
              )}
              <NeonButton variant="magenta" onClick={() => setShowAnalytics(!showAnalytics)}>
                {showAnalytics ? 'HIDE ANALYTICS' : 'VIEW ANALYTICS'}
              </NeonButton>
            </motion.div>
          </HudFrame>
        </motion.div>

        {/* Analytics expandable */}
        {showAnalytics && (
          <motion.div
            className={styles.analyticsWrap}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            transition={{ duration: 0.5 }}
          >
            <AnalyticsDashboard scenarioId={scenarioId} />
          </motion.div>
        )}
      </div>
    </div>
  );
}
