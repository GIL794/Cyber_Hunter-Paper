import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import MissionLoadingScreen from '../components/MissionLoadingScreen';
import MissionEnvironment from '../components/MissionEnvironment';
import MissionHUD from '../components/MissionHUD';
import InspectionPanel from '../components/InspectionPanel';
import ChapterCompleteOverlay from '../components/ChapterCompleteOverlay';
import { useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { useHotkey } from '@tanstack/react-hotkeys';
import useReducedMotion from '../hooks/useReducedMotion';
import { useAICompanion } from '../hooks/useAICompanion';
import api from '../api';
import { queryKeys } from '../queryKeys';
import { useGame } from '../contexts/GameContext';
import { useAuth } from '../contexts/AuthContext';
import { getSentinelTier } from '../utils/gameUtils';
import ScenarioSummary from '../components/ScenarioSummary';
import MissionIntel, { scenarioToMissionIntel } from '../components/MissionIntel';
import IntroSequence from '../components/IntroSequence';
import ScenarioQuiz from '../components/ScenarioQuiz';
import BinaryRain from '../components/ui/BinaryRain';
import { NeonButton, XPBar, StatBadge, TerminalText, RouteState } from '../components/ui';
import { outcomeNarratives } from '../config/outcomeNarratives';
import styles from './PlayScenario.module.css';

/** Normalize evidence items so each has a stable `id` (supports both `id` and `item_id` for playability). */
function normalizeEvidenceItems(
  items: Record<string, unknown>[] | undefined
): { id: string;[key: string]: unknown }[] {
  if (!Array.isArray(items) || items.length === 0) return [];
  return items.map((item, i) => {
    const rec = item as Record<string, unknown>;
    const id = rec.id ?? rec.item_id ?? `ev_${i}`;
    return { ...rec, id: String(id) } as { id: string;[key: string]: unknown };
  });
}

export default function PlayScenario(): JSX.Element {
  // Flow 2: 3D mission phase state
  const queryClient = useQueryClient();
  const [missionPhase, setMissionPhase] = useState<string>('pre'); // 'loading' | '3d' | 'complete'
  const [loadProgress, setLoadProgress] = useState(0);
  const [currentObjective, setCurrentObjective] = useState('');
  const [sentinelIntel, setSentinelIntel] = useState<string | null>(null);
  const [inspectedObject, setInspectedObject] = useState<unknown>(null);
  const { scenarioId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const userId = user?.user_id || user?.id;
  const { companion } = useAICompanion(userId);
  const { updateScenarioProgress } = useGame();
  const shouldReduceMotion = useReducedMotion();
  const pageRain = (
    <BinaryRain
      density={0.8}
      speed={1.2}
      opacity={0.85}
      color="cyan"
    />
  );

  const { data: scenarioRes, isLoading: loading } = useQuery({
    queryKey: queryKeys.scenario(scenarioId),
    enabled: !!scenarioId,
    queryFn: () => api.get<Record<string, unknown> | { data?: Record<string, unknown> }>(`/api/scenarios/${scenarioId}`)
  });

  const scenario = useMemo(() => {
    if (!scenarioRes) return null;
    return (typeof scenarioRes === 'object' && 'data' in scenarioRes ? (scenarioRes as any).data : scenarioRes) as Record<string, unknown>;
  }, [scenarioRes]);

  const sessionId = scenario?.session_id != null ? String(scenario.session_id) : null;

  const [completed, setCompleted] = useState(false);
  const [results, setResults] = useState<Record<string, unknown> | null>(null);
  const [introCompleted, setIntroCompleted] = useState(false);
  const [quizCompleted, setQuizCompleted] = useState(false);
  const [quizScore, setQuizScore] = useState<number | null>(null);
  const [hardMode, setHardMode] = useState(false);
  const [outcome, setOutcome] = useState<string | null>(null);
  const _startTime = useRef<number | null>(null);
  const missionStartTime = useRef<number | null>(null);
  const [missionStartTimeValue, setMissionStartTimeValue] = useState<number | undefined>(undefined);
  const currentTimeMsRef = useRef<number>(0);
  void _startTime;

  // Game state
  const [currentChapter, setCurrentChapter] = useState(0);
  const [score, setScore] = useState(0);
  // scoreRef mirrors score but is always up-to-date inside closures (avoids stale closure in advanceChapter)
  const scoreRef = useRef(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ correct: boolean; explanation: string } | null>(null);
  const [hintsUsed, setHintsUsed] = useState(0);
  const hintsUsedRef = useRef(0);
  const [hintText, setHintText] = useState('');
  const [shaking, _setShaking] = useState(false);
  void _setShaking;

  // Remove local loot state; use GameContext
  const { setLootEarned, lootEarned } = useGame();

  // ...existing code...

  // Side panel state
  const [activeTab, setActiveTab] = useState('evidence');
  const [expandedEvidence, setExpandedEvidence] = useState<number | null>(null);
  const [chatMessages, setChatMessages] = useState<{ sender: string; text: string }[]>([
    { sender: 'system', text: '— Secure channel established —' },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [narrativeComplete, setNarrativeComplete] = useState(false);
  const [redFlash, _setRedFlash] = useState(false);
  void _setRedFlash;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 1023);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const consecutiveCorrectRef = useRef(0);
  const adaptationToastShownRef = useRef(false);
  const companionStats = (companion as Record<string, unknown>)?.stats as Record<string, unknown> | undefined;
  const companionTierInfo = getSentinelTier(Number(companionStats?.level) || 1);
  const sentinelPrefix = companionTierInfo.tier === 3 ? 'OVERWATCH' : companionTierInfo.tier === 2 ? 'ANALYST' : 'SENTINEL';
  const recordChoiceMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => api.post(`/api/progress/me/${scenarioId}/record-choice`, payload),
  });
  const completeScenarioMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => api.post<{ loot_earned?: unknown[]; data?: { loot_earned?: unknown[] } }>(`/api/progress/me/${scenarioId}/complete`, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['analyticsMap', String(userId ?? 'me')] });
      queryClient.invalidateQueries({ queryKey: queryKeys.progress(userId) });
    },
  });
  const hintMutation = useMutation({
    mutationFn: () => api.post(`/api/scenarios/${scenarioId}/hint`, {}),
  });
  const chatInteractMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => api.post('/api/ai-companion/me/interact', payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.companion(userId) });
    },
  });

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 1023);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (scenario?.recommended_difficulty === 'increase') {
      const hardModeTimer = window.setTimeout(() => {
        setHardMode(true);
      }, 0);
      toast('Adapting difficulty to OVERWATCH tier based on your performance.', {
        icon: '⚠️',
        style: { border: '1px solid var(--neon-magenta)', color: 'var(--neon-magenta)' },
        duration: 5000
      });
      return () => window.clearTimeout(hardModeTimer);
    }
  }, [scenario]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const replay = params.get('replay') === 'true';
    void replay;
    const resetTimer = window.setTimeout(() => {
      setIntroCompleted(false);
      setMissionPhase('pre');
      setLoadProgress(0);
      setCurrentObjective('');
      setSentinelIntel(null);
      setInspectedObject(null);
    }, 0);

    return () => window.clearTimeout(resetTimer);

  }, [scenarioId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  useEffect(() => {
    currentTimeMsRef.current = Date.now();
    const tick = window.setInterval(() => {
      currentTimeMsRef.current = Date.now();
    }, 1000);
    return () => window.clearInterval(tick);
  }, []);

  useEffect(() => {
    if (missionPhase === '3d' && !missionStartTime.current) {
      const startTime = currentTimeMsRef.current || Date.now();
      missionStartTime.current = startTime;
      const startTimeTimer = window.setTimeout(() => {
        setMissionStartTimeValue(startTime);
      }, 0);
      return () => window.clearTimeout(startTimeTimer);
    }
  }, [missionPhase]);

  const handleOptionSelect = async (option: Record<string, unknown>, idx: number): Promise<void> => {
    if (selectedOption !== null) return;
    setSelectedOption(idx);
    const isCorrect = option.correct === true;
    const points = isCorrect ? 30 : 0;
    setFeedback({
      correct: isCorrect,
      explanation: String(option.explanation ?? (isCorrect ? 'Correct.' : 'Incorrect.'))
    });
    if (isCorrect) {
      consecutiveCorrectRef.current += 1;
      if (consecutiveCorrectRef.current >= 3 && !adaptationToastShownRef.current) {
        adaptationToastShownRef.current = true;
        toast.success('Difficulty increased based on your last 3 correct responses.');
      }
    } else {
      consecutiveCorrectRef.current = 0;
    }
    try {
      await recordChoiceMutation.mutateAsync({
        choice_text: option.text || option.id || `opt_${idx}`,
        points_awarded: points,
        is_correct: isCorrect,
        session_id: sessionId,
        hard_mode: hardMode
      });
    } catch { /* ignore */ }
    if (isCorrect) {
      const newScore = (scoreRef.current || 0) + points;
      scoreRef.current = newScore;
      setScore(newScore);
    }
  };

  const advanceChapter = async () => {
    // Use scoreRef.current for the up-to-date score (avoids stale closure)
    const liveScore = scoreRef.current;
    // Checkpoint resume
    localStorage.setItem(`checkpoint:${scenarioId}`, JSON.stringify({
      chapterIndex: currentChapter,
      score: liveScore,
      hintsUsed: hintsUsedRef.current,
      inspectedObjects: inspectedObject
    }));
    if (currentChapter + 1 >= totalChapters) {
      // Complete scenario
      const nowMs = currentTimeMsRef.current || missionStartTime.current || 0;
      const total_3d_time = missionStartTime.current ? Math.round((nowMs - missionStartTime.current) / 1000) : 0;
      // Outcome logic
      const decision_accuracy = totalChapters > 0 ? (liveScore / (totalChapters * 30)) * 100 : 0;
      let outcomeCode = 'COMPROMISED';
      if (decision_accuracy >= 90 && hintsUsedRef.current === 0) outcomeCode = 'GHOST_PROTOCOL';
      else if (decision_accuracy < 70) outcomeCode = 'BURNED';
      setOutcome(outcomeCode);
      const completionResults = {
        score: liveScore,
        total_chapters: totalChapters,
        chapters_completed: totalChapters,
        hints_used: hintsUsed,
        total_duration: total_3d_time,
        decision_accuracy,
        hard_mode: hardMode,
        outcome: outcomeCode,
        total_3d_time
      };
      try {
        const res = await completeScenarioMutation.mutateAsync(completionResults);
        const earned = res?.loot_earned ?? (res as { data?: { loot_earned?: unknown[] } })?.data?.loot_earned;
        if (earned && earned.length > 0) {
          const lootItem = earned[0] as Record<string, unknown>;
          setLootEarned({
            item_id: lootItem.item_id ?? lootItem.id,
            name: String(lootItem.item_name ?? lootItem.name ?? ''),
            slot: String(lootItem.slot ?? ''),
            rarity: String(lootItem.rarity ?? 'common'),
            description: String(lootItem.lore_text ?? lootItem.description ?? ''),
          });
        }
        queryClient.invalidateQueries({ queryKey: ['analyticsMap', String(userId ?? 'me')] });
        queryClient.invalidateQueries({ queryKey: queryKeys.progress(userId) });
      } catch (err) {
        console.warn('Completion API warning:', err);
      }
      updateScenarioProgress();
      setResults(completionResults);
      setCompleted(true);
      // Clear checkpoint
      localStorage.removeItem(`checkpoint:${scenarioId}`);
    } else {
      setNarrativeComplete(false);
      setCurrentChapter((c) => c + 1);
      setSelectedOption(null);
      setFeedback(null);
    }
  };

  // Hint request wiring
  const requestHint = async (): Promise<void> => {
    try {
      const res = await hintMutation.mutateAsync();
      const hintRes = (res as { data?: { hint?: string }; hint?: string });
      setHintText(hintRes?.hint ?? hintRes?.data?.hint ?? 'No hint available.');
      setHintsUsed((h) => {
        const newHints = h + 1;
        hintsUsedRef.current = newHints;
        return newHints;
      });
    } catch {
      setHintText('Hint unavailable at this time.');
    }
  };

  const sendChat = async () => {
    if (!chatInput.trim() || chatLoading) return;
    const msg = chatInput.trim();
    setChatInput('');
    setChatMessages((prev) => [...prev, { sender: 'user', text: msg }]);
    setChatLoading(true);

    try {
      const res = await chatInteractMutation.mutateAsync({
        message: msg,
        scenario_id: scenarioId,
        context: { source: 'play' },
      });
      setChatMessages((prev) => [
        ...prev,
        { sender: 'sentinel', text: (res as { response?: string; data?: { response?: string } })?.response ?? (res as { data?: { response?: string } })?.data?.response ?? 'No response.' },
      ]);
    } catch {
      setChatMessages((prev) => [
        ...prev,
        { sender: 'system', text: 'Transmission failed. Try again.' },
      ]);
    }
    setChatLoading(false);
  };
  useHotkey('Enter', () => {
    if (!chatLoading) {
      void sendChat();
    }
  }, { enabled: true, target: chatInputRef });

  const handleRestart = () => {

    setIntroCompleted(false);
    setCompleted(false);
    setResults(null);
    setCurrentChapter(0);
    setScore(0);
    setSelectedOption(null);
    setFeedback(null);
    setHintsUsed(0);
    setHintText('');
  };

  // --- LOADING ---
  const handleQuizComplete = async (score: number): Promise<void> => {
    setQuizScore(score);
    const finalResults = {
      ...results,
      quiz_score: score
    };

    // Resend completion with quiz score
    try {
      await completeScenarioMutation.mutateAsync(finalResults);
      setResults(finalResults);
    } catch { /* ignore */ }

    setQuizCompleted(true);
  };

  // Instead of blocking overlays, show a minimal inline loader for mission data fetch
  if (loading) {
    return (
      <div className={`route-content-container route-content-fill ${styles.loadingScreen}`}>
        {pageRain}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
          <span className={styles.inlineLoader}>
            <span className={styles.loaderSpinner} />
            Loading mission data...
          </span>
        </div>
      </div>
    );
  }
  // Remove missionPhase === 'loading' full-screen overlay; use a subtle progress bar or animation if needed
  // Optionally, you can add a small progress bar at the top of the mission area if loadProgress < 100
  // Example:
  // {loadProgress < 100 && <div className={styles.progressBar} style={{ width: `${loadProgress}%` }} />}
  const chaptersEarly = (scenario?.chapters ?? []) as Record<string, unknown>[];
  const chapterFor3d = chaptersEarly[currentChapter] as Record<string, unknown> | undefined;
  const evidenceItems3d = normalizeEvidenceItems(
    (chapterFor3d?.evidence_items ?? []) as Record<string, unknown>[]
  );
  if (missionPhase === '3d') {
    return (
      <MissionEnvironment
        evidenceItems={evidenceItems3d.length > 0 ? evidenceItems3d : undefined}
        onEscapePress={() => setMissionPhase('paused')}
        missionStartTime={missionStartTimeValue}
      />
    );
  }
  if (!scenario) {
    return (
      <div className={`route-content-container route-content-fill ${styles.loadingScreen}`}>
        {pageRain}
        <RouteState
          title="MISSION"
          message="Failed to load scenario"
          actions={<NeonButton variant="cyan" onClick={() => navigate('/')}>Return to HUB</NeonButton>}
        />
      </div>
    );
  }
  if (completed && results) {
    const quizData = scenario?.quiz as Array<any> | undefined;
    if (!quizCompleted && Array.isArray(quizData) && quizData.length > 0) {
      return (
        <div className={`route-content-container route-content-fill ${styles.loadingScreen}`}>
          {pageRain}
          <ScenarioQuiz
            title="MISSION ASSESSMENT"
            questions={quizData}
            onComplete={handleQuizComplete}
          />
        </div>
      );
    }

    return (
      <div className={`route-content-container route-content-fill ${styles.loadingScreen}`}>
        {pageRain}
        {(!lootEarned) && (
          <ScenarioSummary
            scenarioId={String(scenarioId ?? '')}
            results={{ ...results, quiz_score: quizScore, hard_mode: hardMode, outcome } as Record<string, unknown>}
            outcomeNarratives={outcomeNarratives}
            onRestart={handleRestart}
          />
        )}
      </div>
    );
  }
  if (!introCompleted) {
    return (
      <div className={`route-content-container route-content-fill ${styles.loadingScreen}`}>
        {pageRain}
        <IntroSequence
          scenarioId={scenarioId}
          scenarioTitle={String(scenario?.title ?? '')}
          scenarioDescription={String(scenario?.description ?? '')}
          scenarioType={String(scenario?.type ?? '')}
          scenarioDifficulty={String(scenario?.difficulty ?? '')}
          learningObjectives={(scenario?.learning_objectives as string[] | undefined) ?? undefined}
          userId={String(user?.user_id ?? user?.id ?? '')}
          onComplete={() => {
            localStorage.setItem(`introSeen:${scenarioId}`, 'true');
            setIntroCompleted(true);
            missionStartTime.current = Date.now();
          }}
          onSkip={() => {
            localStorage.setItem(`introSeen:${scenarioId}`, 'true');
            setIntroCompleted(true);
          }}
        />
      </div>
    );
  }

  // --- MAIN GAME ---
  const chapters = (scenario?.chapters ?? []) as Record<string, unknown>[];
  const totalChapters = chapters.length;
  const chapter = chapters[currentChapter] as Record<string, unknown> | undefined;
  const options = ((chapter?.decision_point as Record<string, unknown>)?.options ?? chapter?.options ?? []) as Record<string, unknown>[];
  const narrative = String(chapter?.narrative ?? chapter?.content ?? (chapter as Record<string, unknown>)?.text ?? 'Proceed with your investigation...');
  const evidence = normalizeEvidenceItems(
    (chapter?.evidence ?? chapter?.evidence_items ?? scenario?.evidence_items ?? []) as Record<string, unknown>[]
  );

  // Hide Hints tab if hardMode
  const showHintsTab = !hardMode;

  const missionIntel = scenario ? scenarioToMissionIntel(scenario) : null;

  return (
    <div className={`route-content-container route-content-fill ${styles.playScreen} ${shaking ? styles.shaking : ''}`}>
      {pageRain}
      {redFlash && <div className={styles.redFlashOverlay} />}
      {missionIntel && (
        <div className={styles.missionIntelWrap}>
          <MissionIntel {...missionIntel} />
        </div>
      )}
      {/* HUD Top Bar */}
      <div className={styles.hudBar}>
        <div className={styles.hudLeft}>
          <button className={styles.backBtn} onClick={() => navigate('/')}>
            ← HUB
          </button>
          <span className={styles.hudTitle}>{String(scenario?.title ?? '')}</span>
          <span className={styles.hudChapter}>CH {currentChapter + 1}/{totalChapters}</span>
        </div>
        <div className={styles.hudCenter}>
          <XPBar current={score} max={totalChapters * 30} level={companionTierInfo.tier} size="sm" />
        </div>
        <div className={styles.hudRight}>
          <StatBadge label="SCORE" value={score} />
          <button
            className={`${styles.hudIconBtn} ${activeTab === 'evidence' ? styles.hudIconBtnActive : ''}`}
            onClick={() => {
              setActiveTab('evidence');
              if (window.innerWidth <= 1023) setDrawerOpen(true);
            }}
            title="Evidence"
          >
            🔍
          </button>
          {showHintsTab && (
            <button
              className={`${styles.hudIconBtn} ${activeTab === 'hints' ? styles.hudIconBtnActive : ''}`}
              onClick={() => {
                setActiveTab('hints');
                if (window.innerWidth <= 1023) setDrawerOpen(true);
              }}
              title="Hints"
            >
              💡
            </button>
          )}
          <button
            className={`${styles.hudIconBtn} ${activeTab === 'sentinel' ? styles.hudIconBtnActive : ''}`}
            onClick={() => {
              setActiveTab('sentinel');
              if (window.innerWidth <= 1023) setDrawerOpen(true);
            }}
            title="Sentinel"
          >
            🤖
          </button>
        </div>
      </div>

      {/* Main Area */}
      <div className={styles.mainArea}>
        {/* Narrative Terminal */}
        <div className={styles.narrativePanel}>
          <div className={styles.terminalChrome}>
            <span className={`${styles.chromeDot} ${styles.chromeDotRed}`} />
            <span className={`${styles.chromeDot} ${styles.chromeDotYellow}`} />
            <span className={`${styles.chromeDot} ${styles.chromeDotGreen}`} />
            <span className={styles.chromeTitle}>
              {String(chapter?.title ?? `CHAPTER ${currentChapter + 1}`)}
            </span>
          </div>
          <div className={styles.terminalBody}>
            <button className={styles.skipLink} onClick={() => setNarrativeComplete(true)}>SKIP ▶</button>
            <div className={styles.systemLine}>
              &gt; Accessing encrypted channel...
            </div>
            <TerminalText
              text={narrative}
              speed={20}
              variant="default"
              onComplete={() => setNarrativeComplete(true)}
              key={currentChapter}
            />

            {/* Decision Point */}
            <AnimatePresence>
              {narrativeComplete && options.length > 0 && (
                <motion.div
                  className={styles.decisionBlock}
                  initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3 }}
                >
                  <div className={styles.decisionHeader}>
                    {String(
                      (chapter?.decision_point as { prompt?: string; question?: string } | undefined)?.question ??
                      (chapter?.decision_point as { prompt?: string } | undefined)?.prompt ??
                      'CHOOSE YOUR ACTION'
                    )}
                  </div>
                  <div className={styles.keyHint}>
                    {options.map((_, idx) => (
                      <kbd key={idx + 1} className={styles.keyChip}>{idx + 1}</kbd>
                    ))}
                    <span className={styles.keyHintText}>pick option &nbsp;·&nbsp;</span>
                    <kbd className={styles.keyChip}>N</kbd>
                    <span className={styles.keyHintText}>next chapter</span>
                  </div>
                  {options.map((opt, idx) => {
                    const letters = ['A', 'B', 'C', 'D', 'E'];
                    let cardClass = styles.optionCard;
                    if (selectedOption === idx) {
                      cardClass += ` ${feedback?.correct ? styles.optionCorrect : styles.optionIncorrect
                        }`;
                    }
                    if (selectedOption !== null) {
                      cardClass += ` ${styles.optionDisabled}`;
                    }
                    if (selectedOption !== null && selectedOption !== idx) {
                      cardClass += ` ${styles.optionMuted}`;
                    }
                    return (
                      <div
                        key={idx}
                        className={cardClass}
                        onClick={() => handleOptionSelect(opt, idx)}
                      >
                        <span className={styles.optionLetter}>{letters[idx]}</span>
                        <span className={styles.optionText}>{String((opt as Record<string, unknown>).text ?? '')}</span>
                      </div>
                    );
                  })}

                  {/* Feedback */}
                  {feedback && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                    >
                      <div className={feedback.correct ? styles.feedbackCorrect : styles.feedbackIncorrect}>
                        {feedback.correct ? '✓ CORRECT' : '✗ INCORRECT'}
                      </div>
                      <div className={styles.explanation}>{String(feedback.explanation ?? '')}</div>
                      <div className={`${styles.actionBar} ${styles.actionBarSpaced}`}>
                        <NeonButton variant="cyan" size="sm" onClick={advanceChapter}>
                          {currentChapter + 1 >= totalChapters ? '▶ COMPLETE MISSION' : '▶ NEXT CHAPTER'}
                        </NeonButton>
                      </div>
                    </motion.div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Side Panel */}
        <motion.div
          className={`${styles.sidePanel} ${drawerOpen ? styles.sidePanelOpen : ''}`}
          initial={isMobile ? { x: '100%' } : false}
          animate={isMobile ? { x: drawerOpen ? 0 : '100%' } : { x: 0 }}
          transition={{ type: 'tween', duration: 0.3 }}
        >
          <button className={styles.drawerClose} onClick={() => setDrawerOpen(false)}>✕</button>
          <div className={styles.sideTabs}>
            {['evidence', 'sentinel', 'hints'].map((tab) => (
              <button
                key={tab}
                className={`${styles.sideTab} ${activeTab === tab ? styles.sideTabActive : ''}`}
                onClick={() => setActiveTab(tab)}
              >
                {tab === 'evidence' ? '🔍 Evidence' : tab === 'sentinel' ? '🤖 Sentinel' : '💡 Hints'}
              </button>
            ))}
          </div>

          <div className={styles.sideContent}>
            {/* Evidence Tab */}
            {activeTab === 'evidence' && (
              <div>
                {evidence.length === 0 ? (
                  <p className={styles.smallSecondaryText}>
                    No evidence collected yet.
                  </p>
                ) : (
                  evidence.map((ev, idx) => (
                    <div key={idx} className={styles.evidenceItem}>
                      <div
                        className={styles.evidenceHeader}
                        onClick={() => setExpandedEvidence(expandedEvidence === idx ? null : idx)}
                      >
                        <span className={styles.evidenceNew} />
                        <span className={styles.evidenceTitle}>{String((ev as Record<string, unknown>).title ?? (ev as Record<string, unknown>).name ?? `Evidence ${idx + 1}`)}</span>
                        <span className={styles.evidenceHint}>
                          {expandedEvidence === idx ? '▲' : '▼'}
                        </span>
                      </div>
                      {expandedEvidence === idx && (
                        <motion.div
                          className={styles.evidenceBody}
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          transition={{ duration: 0.2 }}
                        >
                          {String((ev as Record<string, unknown>).content ?? (ev as Record<string, unknown>).text ?? (ev as Record<string, unknown>).analysis_text ?? (ev as Record<string, unknown>).description ?? 'Examine this evidence carefully.')}
                        </motion.div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Sentinel Tab */}
            {activeTab === 'sentinel' && (
              <div className={styles.chatFlexContainer}>
                <div className={styles.sentinelStatusHeader}>
                  <div className={styles.sentinelIdentity}>
                    <span className={styles.statusDot} />
                    <span className={styles.sentinelName}>{String(((companion as Record<string, unknown>)?.personality as Record<string, unknown> | undefined)?.name ?? 'Sentinel')}</span>
                    <span className={styles.sentinelTier}>{companionTierInfo.label}</span>
                  </div>
                  <span className={`${styles.sentinelSync} ${chatLoading ? styles.processing : ''}`}>
                    {chatLoading ? 'PROCESSING...' : 'SYNCED'}
                  </span>
                </div>
                <div className={styles.chatMessages}>
                  {chatMessages.map((m, i) => (
                    <div
                      key={i}
                      className={
                        m.sender === 'user'
                          ? styles.msgUser
                          : m.sender === 'sentinel'
                            ? styles.msgSentinel
                            : ''
                      }
                    >
                      <div
                        className={`${styles.msgLabel} ${m.sender === 'sentinel'
                          ? styles.msgLabelSentinel
                          : m.sender === 'user'
                            ? styles.msgLabelUser
                            : ''
                          }`}
                      >
                        {m.sender === 'sentinel'
                          ? `> ${sentinelPrefix}:`
                          : m.sender === 'user'
                            ? '> YOU:'
                            : ''}
                      </div>
                      <div className={styles.msgBody}>{m.text}</div>
                    </div>
                  ))}
                  <div ref={chatEndRef} />
                </div>
                <div className={styles.chatInput}>
                  <span className={styles.chatPrompt}>&gt;</span>
                  <input
                    ref={chatInputRef}
                    className={styles.chatField}
                    value={chatInput}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setChatInput(e.target.value)}
                    placeholder="Type your message..."
                    maxLength={500}
                    disabled={chatLoading}
                  />
                  <NeonButton variant="cyan" size="sm" onClick={sendChat} disabled={chatLoading}>
                    {chatLoading ? '...' : 'SEND'}
                  </NeonButton>
                </div>
              </div>
            )}

            {/* Hints Tab */}
            {activeTab === 'hints' && (
              <div className={styles.hintsContainer}>
                <div className={styles.evidenceHeader}>
                  <span className={styles.evidenceTitle}>TACTICAL SUPPORT</span>
                </div>
                {!hintText ? (
                  <div className={`${styles.evidenceBody} ${styles.hintRequestBody}`}>
                    <p className={styles.smallSecondaryText}>Request a hint if you are stuck. Note that using hints will reduce your final score.</p>
                    <NeonButton variant="cyan" onClick={requestHint}>REQUEST HINT</NeonButton>
                  </div>
                ) : (
                  <div className={`${styles.evidenceBody} ${styles.hintResponseBody}`}>
                    <p className={styles.secondaryText}>{hintText}</p>
                    <div className={styles.hintResponseActions}>
                      <NeonButton variant="outline" size="sm" onClick={requestHint}>REQUEST ANOTHER</NeonButton>
                    </div>
                  </div>
                )}
              </div>
            )}
            {/* --- 3D MISSION PHASE --- */}
            {missionPhase === 'loading' && (
              <MissionLoadingScreen
                missionName={String(scenario?.title ?? '')}
                threatLevel={String(scenario?.difficulty ?? 'LOW')}
                progress={loadProgress}
              />
            )}
            {missionPhase === '3d' && (
              <>
                <MissionEnvironment
                  onInteract={(objectId) => setInspectedObject(objectId)}
                  sentinelIntel={sentinelIntel}
                />
                <MissionHUD
                  objective={currentObjective}
                  chapterIndex={currentChapter}
                  totalChapters={totalChapters}
                  score={score}
                  sentinelTier={companionTierInfo.label}
                  sentinelIntel={sentinelIntel}
                  onOpenChat={() => setSentinelIntel('Sentinel chat opened.')}
                  onDismissSentinel={() => setSentinelIntel(null)}
                />
                {inspectedObject && (() => {
                  const inspectedEvidence = evidence.find((e) => e.id === inspectedObject) ?? {};
                  const dp = chapter?.decision_point as { options?: { text: string; correct: boolean; explanation?: string }[] } | undefined;
                  return (
                    <InspectionPanel
                      object={{
                        name: String((inspectedEvidence as Record<string, unknown>).name ?? inspectedObject),
                        evidence: { type: 'generic', ...(inspectedEvidence as Record<string, unknown>) },
                        options: (dp?.options ?? []) as { text: string; correct: boolean; explanation?: string }[],
                        points: 30
                      }}
                      onClose={() => setInspectedObject(null)}
                      onAction={(optionIndex, isCorrect) => {
                        handleOptionSelect(
                          ((chapter?.decision_point as { options?: Record<string, unknown>[] })?.options ?? [])[optionIndex] as Record<string, unknown>,
                          optionIndex
                        );
                        if (isCorrect) setCurrentObjective('Objective complete!');
                      }}
                    />
                  );
                })()}
                {/* Chapter complete overlay */}
                {feedback?.correct && (
                  <ChapterCompleteOverlay
                    score={score}
                    flavourText={String(chapter?.flavour ?? 'Extraction successful.')}
                    onContinue={() => advanceChapter()}
                  />
                )}
              </>
            )}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
