/**
 * IntroSequence: narrative intro between scenario select and gameplay.
 * Restyled with CSS Modules and HUD design tokens.
 */
import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import api from '../api';
import { queryKeys } from '../queryKeys';
import { HudFrame, TerminalText } from './ui';
import styles from './IntroSequence.module.css';

interface IntroSequenceProps {
  scenarioId?: string;
  scenarioTitle?: string;
  scenarioDescription?: string;
  scenarioType?: string;
  scenarioDifficulty?: string;
  learningObjectives?: string[];
  onComplete?: () => void;
  onSkip?: () => void;
  userId?: string;
}

interface IntroData {
  nodes?: Array<{ id?: string; text?: string; character?: { name?: string; role?: string }; choices?: IntroChoice[]; dialogue?: Array<{ speaker?: string; text?: string }> }>;
  visual_theme?: { background?: string };
}

interface IntroChoice {
  id: string;
  label?: string;
  next?: string;
  skill_check?: { difficulty: number; skill: string; skill_id?: string };
  rewards?: { xp?: number };
}

interface RollResult { roll: number; success: boolean }
interface XpGain { id: number; amount: number; x: number; y: number }
interface BgmNodes { osc1: OscillatorNode; osc2: OscillatorNode; lfo: OscillatorNode; bgmGain?: GainNode }
type CompanionState = { stats?: { level?: number }; recent_changes?: Record<string, unknown>; personality?: { name?: string } } | null;
type AvatarState = { equipped?: Record<string, string> } | null;

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}

export default function IntroSequence({ scenarioId, scenarioTitle, scenarioDescription, scenarioType, scenarioDifficulty, learningObjectives, onComplete, onSkip, userId }: IntroSequenceProps): JSX.Element | null {
  const queryClient = useQueryClient();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [muted, setMuted] = useState(() => localStorage.getItem('introMuted') === 'true');
  const [volume, setVolume] = useState(0.5);
  const [isExiting, setIsExiting] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const bgmRef = useRef<BgmNodes | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const [hasSeen, setHasSeen] = useState(false);
  const skipRequestedRef = useRef(false);

  // ── Data queries ──────────────────────────────────────────────────────────

  const { data: introData, isLoading: loading } = useQuery({
    queryKey: queryKeys.intro(scenarioId),
    enabled: !!scenarioId,
    queryFn: () => api.get<{ intro?: IntroData }>(`/api/scenarios/${scenarioId}/intro`),
  });

  const intro: IntroData | null = introData?.intro ?? null;

  const { data: companionData } = useQuery({
    queryKey: queryKeys.companion(userId),
    enabled: !!userId,
    queryFn: () => api.get<CompanionState>('/api/ai-companion/me'),
  });

  const { data: avatarData } = useQuery({
    queryKey: queryKeys.avatar(userId),
    enabled: !!userId,
    queryFn: () => api.get<AvatarState>('/api/avatars/me'),
  });

  const companion = companionData ?? null;
  const avatar = avatarData ?? null;

  // ── Mutations ─────────────────────────────────────────────────────────────

  const introStartMutation = useMutation({
    mutationFn: () => api.post(`/api/scenarios/${scenarioId}/intro/start`),
  });

  const introChoiceMutation = useMutation({
    mutationFn: (data: { node_id?: string; choice_id: string }) =>
      api.post(`/api/scenarios/${scenarioId}/intro/choice`, data),
  });

  const skillCheckMutation = useMutation({
    mutationFn: (data: Record<string, unknown>) => api.post('/api/skills/intro-check', data),
  });

  const introSkipMutation = useMutation({
    mutationFn: () => api.post(`/api/scenarios/${scenarioId}/intro/skip`),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.intro(scenarioId) });
    },
  });

  const introCompleteMutation = useMutation({
    mutationFn: () => api.post(`/api/scenarios/${scenarioId}/intro/complete`),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.intro(scenarioId) });
    },
  });

  // ── Side effects ──────────────────────────────────────────────────────────

  // Fire intro/start once intro data is loaded
  useEffect(() => {
    if (!loading && intro) {
      introStartMutation.mutate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  // Track "has seen" from localStorage
  useEffect(() => {
    const seen = localStorage.getItem(`introSeen:${scenarioId}`) === 'true';
    setHasSeen(seen);
  }, [scenarioId]);

  // Audio System
  const initAudio = (): void => {
    if (audioCtxRef.current) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const mainGain = ctx.createGain();
    mainGain.connect(ctx.destination);
    mainGain.gain.value = muted ? 0 : volume;
    audioCtxRef.current = ctx;
    gainRef.current = mainGain;
  };

  const playSound = (type: string): void => {
    if (muted || !audioCtxRef.current || !gainRef.current) return;
    const ctx = audioCtxRef.current;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(gainRef.current);

    if (type === 'type') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(800 + Math.random() * 200, t);
      gain.gain.setValueAtTime(0.02, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      osc.start(t);
      osc.stop(t + 0.05);
    } else if (type === 'interact') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1200, t);
      osc.frequency.exponentialRampToValueAtTime(1800, t + 0.1);
      gain.gain.setValueAtTime(0.1, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      osc.start(t);
      osc.stop(t + 0.1);
    } else if (type === 'transition') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(100, t);
      osc.frequency.exponentialRampToValueAtTime(800, t + 0.3);
      gain.gain.setValueAtTime(0.1, t);
      gain.gain.linearRampToValueAtTime(0, t + 0.3);
      osc.start(t);
      osc.stop(t + 0.3);
    }
  };

  const startBGM = (): void => {
    if (!audioCtxRef.current) initAudio();
    if (bgmRef.current || !audioCtxRef.current) return;
    const ctx = audioCtxRef.current;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const bgmGain = ctx.createGain();

    osc1.type = 'sawtooth';
    osc1.frequency.value = 40;
    osc2.type = 'sine';
    osc2.frequency.value = 41;

    filter.type = 'lowpass';
    filter.frequency.value = 200;

    lfo.frequency.value = 0.1;
    lfoGain.gain.value = 100;

    bgmGain.gain.value = 0.2;

    osc1.connect(filter);
    osc2.connect(filter);
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    filter.connect(bgmGain);
    if (gainRef.current) bgmGain.connect(gainRef.current);

    osc1.start();
    osc2.start();
    lfo.start();

    bgmRef.current = { osc1, osc2, lfo, bgmGain };
  };

  useEffect(() => {
    if (!muted && !loading) {
      const start = () => {
        initAudio();
        startBGM();
        document.removeEventListener('click', start);
      };
      document.addEventListener('click', start);
      return () => document.removeEventListener('click', start);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [muted, loading]);

  useEffect(() => {
    if (gainRef.current) {
      gainRef.current.gain.setTargetAtTime(muted ? 0 : volume, audioCtxRef.current?.currentTime || 0, 0.1);
    }
  }, [volume, muted]);

  useEffect(() => {
    return () => {
      const bgm = bgmRef.current;
      if (bgm) {
        bgm.osc1.stop();
        bgm.osc2.stop();
        bgm.lfo.stop();
      }
      if (audioCtxRef.current) {
        audioCtxRef.current.close();
        audioCtxRef.current = null;
      }
    };
  }, []);

  const nodes = useMemo((): IntroData['nodes'] => {
    if (!intro?.nodes) return [];
    return intro.nodes;
  }, [intro]);

  // When intro data is missing or empty, skip to gameplay once
  const nodesLength = (nodes ?? []).length;
  useEffect(() => {
    if (loading) return;
    if (!intro || nodesLength === 0) {
      if (!skipRequestedRef.current && onSkip) {
        skipRequestedRef.current = true;
        onSkip();
      }
    }
  }, [loading, intro, nodesLength, onSkip]);

  const currentNode = (nodes ?? [])[currentIndex];

  const [isRolling, setIsRolling] = useState(false);
  const [rollResult, setRollResult] = useState<RollResult | null>(null);
  const [xpGains, setXpGains] = useState<XpGain[]>([]);
  const [riskState, setRiskState] = useState<'low' | 'medium' | 'high' | null>(null);

  const missionObjectives = useMemo(() => {
    if (!Array.isArray(learningObjectives)) return [];
    return learningObjectives.slice(0, 3);
  }, [learningObjectives]);

  const companionFlavor = useMemo(() => {
    if (!companion || !currentNode?.character || currentNode.character.role !== 'AI Companion') return '';
    const level = companion.stats?.level ?? 1;
    const recent = companion.recent_changes ?? {};
    let tone = '';
    if (level <= 3) tone = 'Subsystems stabilising after initial engagements.';
    else if (level <= 7) tone = 'Operating in combat-ready configuration.';
    else tone = 'Running in overclocked advisory mode.';

    const skill = recent.last_skill_learned as string | undefined;
    const outcome = recent.last_mission_outcome;
    let recap = '';
    if (outcome === 'heroic_success') {
      recap = 'Last operation logged as flawless defense.';
    } else if (outcome === 'successful_run') {
      recap = 'Last operation logged as successful containment.';
    } else if (outcome === 'unstable_outcome') {
      recap = 'Last operation marked as unstable; recalibrating safeguards.';
    } else if (outcome === 'critical_failure') {
      recap = 'Last operation flagged as critical incident; tightening protocols.';
    }

    let gearComment = '';
    if (avatar?.equipped) {
      if (avatar.equipped.torso === 'torso_corpo_suit') {
        gearComment = " Corporate disguise active.";
      } else if (avatar.equipped.torso === 'torso_bomber_neon') {
        gearComment = " High-vis patterns loaded.";
      } else if (avatar.equipped.weapon_primary === 'weapon_data_knife') {
        gearComment = " Data knife interface synced.";
      } else if (avatar.equipped.gadget === 'gadget_spider_bot') {
        gearComment = " Spider bot unit online.";
      } else if (avatar.equipped.head === 'head_oni_mask') {
        gearComment = " Demon protocols engaged.";
      }
    }

    if (skill && recap) {
      return `Sentinel: Lv.${level}. ${tone} ${recap} Uplifted module: ${String(skill).replace('_', ' ')}.${gearComment}`;
    }
    if (skill) {
      return `Sentinel: Lv.${level}. ${tone} Uplifted module: ${String(skill).replace('_', ' ')}.${gearComment}`;
    }
    if (recap) {
      return `Sentinel: Lv.${level}. ${tone} ${recap}${gearComment}`;
    }
    return `Sentinel: Lv.${level}. ${tone}${gearComment}`;
  }, [companion, currentNode, avatar]);

  const handleChoice = async (choice: IntroChoice): Promise<void> => {
    let roll: number | null = null;
    let success: boolean | null = null;
    const hasSkillCheck = !!choice.skill_check;
    const xpAmount = choice.rewards?.xp || 0;

    if (hasSkillCheck) {
      setIsRolling(true);
      playSound('type');
      await new Promise(resolve => setTimeout(resolve, 800));

      roll = Math.floor(Math.random() * 20) + 1;
      success = choice.skill_check ? roll + 5 >= choice.skill_check.difficulty : false;

      setRollResult({ roll, success });
      playSound(success ? 'interact' : 'transition');

      await new Promise(resolve => setTimeout(resolve, 1000));
      setIsRolling(false);
      setRollResult(null);
    } else {
      playSound('interact');
    }

    if (xpAmount > 0) {
      const rect = document.getElementById(`choice-${choice.id}`)?.getBoundingClientRect();
      if (rect) {
        const newXp = {
          id: Date.now(),
          amount: xpAmount,
          x: rect.left + rect.width / 2,
          y: rect.top
        };
        setXpGains(prev => [...prev, newXp]);
        setTimeout(() => {
          setXpGains(prev => prev.filter((x: XpGain) => x.id !== newXp.id));
        }, 1000);
      }
    }

    if (hasSkillCheck && choice.skill_check) {
      if (choice.skill_check.difficulty <= 10) {
        setRiskState('low');
      } else if (choice.skill_check.difficulty <= 17) {
        setRiskState('medium');
      } else {
        setRiskState('high');
      }
    }

    // Fire-and-forget mutations (errors silently ignored per original behaviour)
    introChoiceMutation.mutate({ node_id: currentNode?.id, choice_id: choice.id });

    if (hasSkillCheck && userId && choice.skill_check) {
      skillCheckMutation.mutate({
        scenario_id: scenarioId,
        node_id: currentNode?.id,
        choice_id: choice.id,
        skill_name: choice.skill_check.skill,
        difficulty: choice.skill_check.difficulty,
        success,
        roll_total: roll != null ? roll + 5 : 0,
        xp_awarded: xpAmount,
        skill_id: choice.skill_check?.skill_id,
      });
    }

    const nextId = choice?.next;
    const nodeList = nodes ?? [];
    const nextIndex = nodeList.findIndex((n: { id?: string }) => n.id === nextId);
    if (nextIndex >= 0) {
      if (!hasSkillCheck) playSound('transition');
      setCurrentIndex(nextIndex);
    } else {
      handleComplete();
    }
  };

  const handleSkip = async () => {
    introSkipMutation.mutate();
    localStorage.setItem(`introSeen:${scenarioId}`, 'true');
    onSkip?.();
  };

  const handleComplete = async () => {
    playSound('transition');
    setIsExiting(true);
    introCompleteMutation.mutate();
    localStorage.setItem(`introSeen:${scenarioId}`, 'true');
    setTimeout(() => {
      onComplete?.();
    }, 1000);
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const playTypeSound = useCallback(() => playSound('type'), [muted, volume]);
  void playTypeSound;

  if (loading) {
    return (
      <div className={styles.introSequence}>
        <div className={styles.introLoading}>Initializing mission briefing...</div>
      </div>
    );
  }

  if (!intro || !nodes || nodes.length === 0) {
    return null;
  }

  const introBg = intro.visual_theme?.background ?? '#0b0f2a';
  return (
    <div className={styles.introSequence} style={{ background: introBg }}>
      {isExiting && <div className={styles.exitOverlay} />}
      {isRolling && (
        <div className={styles.diceOverlay}>
          {rollResult ? (
            <div className={styles.rollingResult}>
              <div style={{ fontSize: '3rem', color: rollResult.success ? '#00ffcc' : '#ff0066' }}>
                {rollResult.roll + 5}
              </div>
              <div>{rollResult.success ? 'SUCCESS' : 'FAILURE'}</div>
            </div>
          ) : (
            <div className={styles.rollingText}>ROLLING...</div>
          )}
        </div>
      )}
      {xpGains.map((xp: XpGain) => (
        <div
          key={xp.id}
          className={styles.xpGain}
          style={{ left: xp.x, top: xp.y }}
        >
          +{xp.amount} XP
        </div>
      ))}

      <div className={styles.controls}>
        <button
          className={`${styles.skipBtn} ${hasSeen ? styles.skipBtnProminent : ''}`}
          onClick={handleSkip}
          aria-label="Skip Intro"
        >
          {hasSeen ? 'Skip Intro (Seen)' : 'Skip Intro'}
        </button>
        <div className={styles.audioControls}>
          <label className={styles.audioToggle}>
            <input type="checkbox" checked={!muted} onChange={(e) => {
              const newMuted = !e.target.checked;
              setMuted(newMuted);
              localStorage.setItem('introMuted', String(newMuted));
            }} />
            <span>{muted ? '🔇 Audio Off' : '🔊 Audio On'}</span>
          </label>
          {!muted && (
            <input
              type="range"
              min="0"
              max="1"
              step="0.1"
              value={volume}
              onChange={(e) => setVolume(parseFloat(e.target.value))}
              className={styles.volumeSlider}
              aria-label="Volume"
            />
          )}
        </div>
      </div>

      <div className={styles.missionTitle}>
        {scenarioType && <div className={styles.missionType}>MISSION TYPE: {scenarioType}</div>}
        {scenarioDifficulty && (
          <div className={styles.missionDifficulty} aria-label="Threat level">
            THREAT LEVEL: {String(scenarioDifficulty).toUpperCase()}
          </div>
        )}
        <h1 className={isExiting ? 'glitch-text' : undefined} data-text={scenarioTitle}>{scenarioTitle}</h1>
        <p className={styles.missionDesc}>{scenarioDescription}</p>
      </div>

      {missionObjectives.length > 0 && (
        <HudFrame title="MISSION OBJECTIVES" variant="magenta">
          <div className={styles.objectivesPanel}>
            <ul className={styles.objectivesList}>
              {missionObjectives.map((obj, idx) => (
                <li key={idx}>{obj}</li>
              ))}
            </ul>
          </div>
        </HudFrame>
      )}

      <AnimatePresence mode="wait">
        <motion.div
          key={currentNode?.id}
          className={styles.narrativeNode}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
          transition={{ duration: 0.4 }}
        >
          {currentNode?.character && (
            <div className={styles.characterHeader}>
              <div className={styles.characterPortrait} aria-hidden="true" />
              <div className={styles.characterMeta}>
                <div className={styles.characterName}>
                  {currentNode.character.name}
                  {currentNode.character.role === 'AI Companion' && companion && (
                    <span className={styles.companionBadge}> Lv.{companion.stats?.level ?? 1}</span>
                  )}
                </div>
                <div className={styles.characterRole}>{currentNode.character.role}{companion?.personality?.name ? ` · ${companion.personality.name}` : ''}</div>
              </div>
            </div>
          )}

          {companionFlavor && (
            <TerminalText text={companionFlavor} speed={25} showCursor={false} variant="cyan" prefix="" />
          )}

          <TerminalText text={currentNode?.text || ''} speed={30} showCursor={false} variant="green" prefix="> " />

          {currentNode && Array.isArray(currentNode.dialogue) && currentNode.dialogue.length > 0 && (
            <div className={styles.dialogueBlock} role="log" aria-live="polite">
              {currentNode.dialogue.map((line: { speaker?: string; text?: string }, idx: number) => (
                <TerminalText key={idx} text={`${line.speaker}: ${line.text}`} speed={25} showCursor={false} variant="cyan" prefix="" />
              ))}
            </div>
          )}

          <div className={styles.choices} role="group" aria-label="Narrative choices">
            {((currentNode?.choices) ?? []).map((choice: IntroChoice, idx: number) => (
              <motion.button
                key={choice.id}
                id={`choice-${choice.id}`}
                className={styles.choiceBtn}
                onClick={() => handleChoice(choice)}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.96 }}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: idx * 0.1 }}
              >
                {choice.skill_check && (
                  <span className={styles.skillCheckTag}>
                    [{choice.skill_check.skill} Check]
                  </span>
                )}
                {choice.label ?? choice.id}
              </motion.button>
            ))}
          </div>

          {(currentNode?.choices || []).length === 0 && (
            <div className={styles.continueContainer}>
              <motion.button
                className={styles.continueBtn}
                onClick={handleComplete}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.96 }}
                aria-label="Begin Mission"
              >
                Begin Mission →
              </motion.button>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      <div className={styles.introHud}>
        <div>
          <div className={styles.hudTitle}>Network Snapshot</div>
          <div className={styles.hudNodes}>
            <div className={`${styles.hudNode} ${styles.active}`}>Inbox</div>
            <div className={styles.hudLink} />
            <div className={styles.hudNode}>Gateway</div>
            <div className={styles.hudLink} />
            <div className={styles.hudNode}>C2 Node</div>
          </div>
        </div>
        <div>
          <div className={styles.hudTitle}>Detection Risk</div>
          <div className={`${styles.hudRiskBar} ${riskState === 'high' ? styles.riskHigh : riskState === 'medium' ? styles.riskMedium : styles.riskLow}`}>
            <div className={styles.hudRiskFill} />
          </div>
          <div className={styles.hudRiskLabel}>
            {riskState === 'high' && 'High – aggressive trace route.'}
            {riskState === 'medium' && 'Medium – balanced analysis.'}
            {(!riskState || riskState === 'low') && 'Low – cautious intel gathering.'}
          </div>
        </div>
      </div>
    </div>
  );
}

/* TypewriterText replaced by shared TerminalText from ./ui */
