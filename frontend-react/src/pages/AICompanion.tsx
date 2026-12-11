import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useHotkey } from '@tanstack/react-hotkeys';
import { useAuth } from '../contexts/AuthContext';
import { useGame } from '../contexts/GameContext';
import { useAICompanion } from '../hooks/useAICompanion';
import { HudFrame, NeonButton, TerminalText, SentinelEvolutionOverlay, RouteState } from '../components/ui';
import BinaryRain from '../components/ui/BinaryRain';
import SentinelSkillTree from '../components/SentinelSkillTree';
import SentinelDogPreview from '../components/3d/SentinelDogPreview';
import api from '../api';
import { queryKeys } from '../queryKeys';
import { getSentinelTier } from '../utils/gameUtils';
import { scenarioToMissionIntel } from '../utils/missionIntelUtils';
import styles from './AICompanion.module.css';

const MAX_CHARS = 500;

interface ScenarioRecommendationResponse {
  scenario?: Record<string, unknown>;
  reason?: string;
}

interface ProgressEntry {
  overall_progress?: number;
  timestamp?: string;
  [key: string]: unknown;
}

interface RecommendedAnalytics {
  overall_progress?: number;
  decision_accuracy?: number;
  hints_used?: number;
  bloom_mastery?: Record<string, number>;
  data_state?: string;
  recommendation_trace?: {
    reason_codes?: string[];
  };
  [key: string]: unknown;
}

function toUkEnglish(text: string): string {
  return text
    .replace(/personalized/gi, 'personalised')
    .replace(/behavior/gi, 'behaviour')
    .replace(/optimize/gi, 'optimise')
    .replace(/analyze/gi, 'analyse')
    .replace(/judgment/gi, 'judgement');
}

function formatPercentage(value: number | null): string {
  if (value == null || Number.isNaN(value) || !Number.isFinite(value)) return 'N/A';
  return `${Math.round(value)}%`;
}

function formatNumber(value: number | null, precision = 1): string {
  if (value == null || Number.isNaN(value) || !Number.isFinite(value)) return 'N/A';
  return Number(value.toFixed(precision)).toString();
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') {
    const cleaned = value.replace('%', '').trim();
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function toProgressPercent(value: unknown): number {
  const numeric = toFiniteNumber(value);
  if (numeric == null) return 0;
  if (numeric > 0 && numeric <= 1) return numeric * 100;
  return numeric;
}

function isCompletedProgressEntry(entry: ProgressEntry): boolean {
  const status = String((entry as Record<string, unknown>)?.status ?? '').toLowerCase();
  const progressValue = toProgressPercent((entry as Record<string, unknown>)?.overall_progress);
  return status === 'completed' || status === 'success' || progressValue >= 100;
}

export default function AICompanion(): JSX.Element {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const {
    currentXP,
    pendingTierUpgrade,
    reloadGameData,
  } = useGame();

  const userId = (user as Record<string, unknown>)?.user_id || (user as Record<string, unknown>)?.id;
  const { companion, messages, loading, error, sendMessage, reloadCompanion } = useAICompanion(userId as string);
  const [inputMessage, setInputMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [systemMessages, setSystemMessages] = useState<{ sender: string; text: string; ts: number | null }[]>([]);

  const [showEvolution, setShowEvolution] = useState(false);
  const evolutionShown = React.useRef(false);
  const chatInputRef = React.useRef<HTMLInputElement | null>(null);
  const acknowledgeUpgradeMutation = useMutation({
    mutationFn: () => api.post('/api/ai-companion/me/acknowledge-upgrade'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.companion(userId as string) });
      queryClient.invalidateQueries({ queryKey: queryKeys.companionStats(userId as string) });
    },
  });

  React.useEffect(() => {
    if (pendingTierUpgrade && !evolutionShown.current) {
      setShowEvolution(true);
      evolutionShown.current = true;
    }
  }, [pendingTierUpgrade]);

  React.useEffect(() => {
    if (reloadGameData) {
      void reloadGameData();
    }
  }, [reloadGameData]);

  const handleDismissEvolution = async (): Promise<void> => {
    setShowEvolution(false);
    try {
      await acknowledgeUpgradeMutation.mutateAsync();
      if (reloadGameData) reloadGameData();
    } catch (e) {
      console.error('Failed to ack sentinel upgrade', e);
    }
  };

  const flatMessages = [
    { sender: 'system', text: '— Secure channel established —', ts: null as number | null },
    ...(messages as { user_message: string; companion_response: string; timestamp?: number | Date }[]).flatMap((msg) => {
      const ts = typeof msg.timestamp === 'number' ? msg.timestamp : (msg.timestamp instanceof Date ? msg.timestamp.getTime() : Date.now());
      return [
        { sender: 'user' as const, text: msg.user_message, ts },
        { sender: 'sentinel' as const, text: msg.companion_response, ts },
      ];
    }),
    ...systemMessages,
  ];

  const { data: recommendationData = null } = useQuery({
    queryKey: ['scenarioRecommendation', String(userId ?? '')],
    enabled: !!userId,
    queryFn: async () => {
      const response = await api.get<ScenarioRecommendationResponse | null>('/api/scenarios/recommend');
      return response ?? { scenario: undefined, reason: '' };
    },
    staleTime: 2 * 60 * 1000,
  });

  const recommendedScenario = (recommendationData?.scenario as Record<string, unknown> | undefined) ?? null;
  const recommendationReason = toUkEnglish(recommendationData?.reason ?? 'Adaptive recommendation based on your progress.');
  const recommendedScenarioId = String(recommendedScenario?.scenario_id ?? recommendedScenario?._id ?? '');

  const { data: recommendedAnalytics = null } = useQuery({
    queryKey: queryKeys.analytics(userId as string, recommendedScenarioId),
    enabled: !!userId && recommendedScenarioId.length > 0,
    queryFn: () => api.get<RecommendedAnalytics>(`/api/analytics/me/${recommendedScenarioId}`),
    staleTime: 2 * 60 * 1000,
  });

  const { data: progressList = [] } = useQuery({
    queryKey: queryKeys.progress(userId as string),
    enabled: !!userId,
    queryFn: async () => {
      const res = await api.get<ProgressEntry[] | { data?: ProgressEntry[] }>('/api/progress/me');
      return Array.isArray(res) ? res : (res?.data ?? []);
    },
    staleTime: 2 * 60 * 1000,
  });

  const { data: scenarios = [] } = useQuery({
    queryKey: queryKeys.scenarios(),
    queryFn: async () => {
      const response = await api.get<unknown[] | null>('/api/scenarios/');
      return Array.isArray(response) ? response : [];
    },
    staleTime: 10 * 60 * 1000,
  });

  const { data: operativeProfile = null } = useQuery({
    queryKey: queryKeys.userMe(String(userId ?? '')),
    enabled: !!userId,
    queryFn: () => api.get<Record<string, unknown>>('/api/users/me'),
    staleTime: 60 * 1000,
  });

  const scenarioIds = useMemo(
    () => (scenarios as Record<string, unknown>[])
      .map((scenario) => String(scenario?.scenario_id ?? scenario?._id ?? ''))
      .filter((id) => id.length > 0),
    [scenarios]
  );

  const scenarioIdsKey = useMemo(() => scenarioIds.join(','), [scenarioIds]);

  const { data: analyticsMap = {} } = useQuery({
    queryKey: queryKeys.analyticsMap(userId as string, scenarioIdsKey),
    enabled: !!userId && scenarioIds.length > 0,
    queryFn: async () => {
      const entries: Record<string, RecommendedAnalytics | null> = {};
      await Promise.all(
        scenarioIds.map(async (scenarioId) => {
          try {
            const analytics = await api.get<RecommendedAnalytics>(`/api/analytics/me/${scenarioId}`);
            entries[scenarioId] = analytics;
          } catch {
            entries[scenarioId] = null;
          }
        })
      );
      return entries;
    },
    staleTime: 2 * 60 * 1000,
  });

  const handleSendMessage = async (): Promise<void> => {
    if (!inputMessage.trim() || sending || inputMessage.length > MAX_CHARS) return;

    setSending(true);
    try {
      await sendMessage(inputMessage, { location: 'companion_page' });
      setInputMessage('');
    } catch (error: unknown) {
      if (((error as Record<string, unknown>)?.response as Record<string, unknown>)?.status === 429) {
        setSystemMessages((prev) => [
          ...prev,
          { sender: 'system', text: 'Transmission rate exceeded. Wait a moment.', ts: Date.now() },
        ]);
      } else {
        console.error('Failed to send message:', error);
      }
    } finally {
      setSending(false);
    }
  };
  useHotkey('Enter', () => {
    if (!sending) {
      void handleSendMessage();
    }
  }, { enabled: true, target: chatInputRef });

  if (loading) {
    return (
      <div className={`${styles.companionPage} route-content-container route-content-fill`}>
        <RouteState title="LOADING" message="Initializing sentinel link..." />
      </div>
    );
  }

  if (!companion) {
    return (
      <div className={`${styles.companionPage} route-content-container route-content-fill`}>
        <RouteState
          title="SENTINEL LINK"
          message={error || 'Your AI sentinel has not been initialized.'}
          actions={(
            <>
              <NeonButton variant="cyan" onClick={reloadCompanion}>Retry Link</NeonButton>
              <NeonButton onClick={() => navigate('/')}>Return to HUB</NeonButton>
            </>
          )}
        />
      </div>
    );
  }

  const comp = companion as Record<string, unknown>;
  const stats = (comp.stats as Record<string, unknown> | undefined) ?? {};
  const personality = (comp.personality as Record<string, unknown> | undefined) ?? {};
  const levelRaw = stats.level;
  const level = typeof levelRaw === 'number' ? levelRaw : null;
  const levelForTier = level ?? 1;
  const tierInfo = getSentinelTier(levelForTier);
  const previousTierInfo = getSentinelTier(Math.max(1, levelForTier - 1));
  const mood = ((comp.personality as Record<string, unknown>)?.mood as string || 'neutral').toLowerCase();
  const moodClass = mood === 'curious' ? styles.moodCurious : mood === 'alert' ? styles.moodAlert : styles.moodNeutral;
  const bondRaw = stats.bond_level;
  const bondLevel = typeof bondRaw === 'number' ? bondRaw : null;
  const bondPct = bondLevel == null ? 0 : Math.max(0, Math.min(100, (bondLevel / 10) * 100));
  const tierClass = tierInfo.tier === 3 ? styles.tier3 : tierInfo.tier === 2 ? styles.tier2 : styles.tier1;
  const missionIntel = scenarioToMissionIntel(recommendedScenario);
  const recommendedDifficulty = String(recommendedScenario?.difficulty ?? '').toLowerCase();
  const recommendedDifficultyLabel =
    recommendedDifficulty === 'beginner'
      ? 'NOVICE'
      : recommendedDifficulty === 'intermediate'
        ? 'OPERATIVE'
        : 'SENTINEL';
  const recommendedMinutes = Number(recommendedScenario?.estimated_duration ?? 15);
  const sentinelXP =
    toFiniteNumber(stats.experience_points)
    ?? toFiniteNumber(stats.xp)
    ?? toFiniteNumber(stats.current_xp)
    ?? toFiniteNumber(stats.total_xp)
    ?? toFiniteNumber(stats.experience)
    ?? toFiniteNumber((comp as Record<string, unknown>).xp);

  const xpCandidates = [
    toFiniteNumber(currentXP),
    toFiniteNumber((user as Record<string, unknown>)?.xp),
    toFiniteNumber(((user as Record<string, unknown>)?.game_stats as Record<string, unknown> | undefined)?.experience_points),
    toFiniteNumber((operativeProfile as Record<string, unknown> | null)?.xp),
    toFiniteNumber((((operativeProfile as Record<string, unknown> | null)?.game_stats as Record<string, unknown> | undefined)?.experience_points)),
  ].filter((value): value is number => value != null);
  const operativeXP = xpCandidates.length > 0 ? Math.max(...xpCandidates) : 0;
  const operativeLevel = Math.max(1, Math.floor(operativeXP / 100) + 1);
  const nextLevelCeilingXP = Math.max(100, operativeLevel * 100);
  const progressBandPct = Math.max(0, Math.min(100, (operativeXP / nextLevelCeilingXP) * 100));
  const remainingToNextLevel = Math.max(0, nextLevelCeilingXP - operativeXP);

  const completedProgressScenarioIds = new Set(
    (progressList as ProgressEntry[])
      .filter((entry) => isCompletedProgressEntry(entry))
      .map((entry) => String((entry as Record<string, unknown>)?.scenario_id ?? ''))
      .filter((id) => id.length > 0)
  );
  const sessionsCompleted = completedProgressScenarioIds.size;
  const completedScenarios = scenarioIds.filter(
    (scenarioId) => toProgressPercent((analyticsMap as Record<string, RecommendedAnalytics | null>)[scenarioId]?.overall_progress) >= 100
  ).length;
  const effectiveCompletedCount = Math.max(sessionsCompleted, completedScenarios);
  const analyticsEntries = Object.values(analyticsMap as Record<string, RecommendedAnalytics | null>);
  const observedAnalytics = analyticsEntries.filter((entry): entry is RecommendedAnalytics => !!entry);
  const completionDenominator = Math.max(observedAnalytics.length, scenarioIds.length, 1);
  const completionRateValue = (effectiveCompletedCount / completionDenominator) * 100;
  const completionRate = completionRateValue == null ? 0 : Math.round(completionRateValue);
  const completionRateText = formatPercentage(completionRateValue);
  const latestCompletionTs = (progressList as ProgressEntry[])
    .filter((p) => isCompletedProgressEntry(p) && p?.timestamp)
    .map((p) => new Date(String(p.timestamp)).getTime())
    .filter((value) => !Number.isNaN(value))
    .sort((a, b) => b - a)[0];
  const returnedWithin7Days = typeof latestCompletionTs === 'number' && (Date.now() - latestCompletionTs < 7 * 86400000);

  const activeDays7d = new Set(
    (progressList as ProgressEntry[])
      .filter((entry) => entry?.timestamp)
      .map((entry) => new Date(String(entry.timestamp)).toISOString().slice(0, 10))
      .filter((dateText) => Date.now() - new Date(dateText).getTime() < 7 * 86400000)
  ).size;

  const decisionAccuracy = Number((recommendedAnalytics as RecommendedAnalytics | null)?.decision_accuracy ?? 0);
  const hintsUsed = Number((recommendedAnalytics as RecommendedAnalytics | null)?.hints_used ?? 0);
  const analyticsState = String((recommendedAnalytics as RecommendedAnalytics | null)?.data_state ?? 'insufficient_data');
  const reasonCodes = Array.isArray((recommendedAnalytics as RecommendedAnalytics | null)?.recommendation_trace?.reason_codes)
    ? ((recommendedAnalytics as RecommendedAnalytics).recommendation_trace?.reason_codes ?? []).slice(0, 3)
    : [];

  const coachingMode = String(personality?.coaching_mode ?? 'guided_questions').replace(/_/g, ' ');
  const interactionStyle = String(personality?.interaction_style ?? 'supportive').replace(/_/g, ' ');
  const learnedSkills = Array.isArray(stats.skills_learned) ? stats.skills_learned.length : 0;
  const favouriteScenarioCount = Array.isArray(stats.favorite_scenarios) ? stats.favorite_scenarios.length : 0;

  const sufficientAnalytics = Object.values(analyticsMap as Record<string, RecommendedAnalytics | null>).filter(
    (entry): entry is RecommendedAnalytics => !!entry && entry.data_state === 'sufficient_data'
  );
  const evidenceCoverage = observedAnalytics.length;
  const evidenceStrong = sufficientAnalytics.length >= 2;
  const evidenceModerate = sufficientAnalytics.length === 1;

  const avgDecisionAccuracy = sufficientAnalytics.length > 0
    ? Math.round(
      sufficientAnalytics.reduce((sum, entry) => sum + Number(entry.decision_accuracy ?? 0), 0) / sufficientAnalytics.length
    )
    : decisionAccuracy;

  const avgHintsUsed = sufficientAnalytics.length > 0
    ? Number(
      (
        sufficientAnalytics.reduce((sum, entry) => sum + Number(entry.hints_used ?? 0), 0) / sufficientAnalytics.length
      ).toFixed(1)
    )
    : hintsUsed;
  const avgDecisionAccuracyText = !evidenceModerate && !evidenceStrong ? 'N/A' : formatPercentage(avgDecisionAccuracy);
  const avgHintsUsedText = !evidenceModerate && !evidenceStrong ? 'N/A' : formatNumber(avgHintsUsed);

  const bloomKeys: Array<'remember' | 'understand' | 'apply' | 'analyze' | 'evaluate'> = [
    'remember',
    'understand',
    'apply',
    'analyze',
    'evaluate',
  ];

  const bloomAverages = bloomKeys.map((key) => {
    const values = sufficientAnalytics
      .map((entry) => Number(entry.bloom_mastery?.[key] ?? 0))
      .filter((value) => value > 0);
    const avg = values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
    return { key, avg };
  });

  const weakestBloom = bloomAverages.reduce((lowest, current) => {
    if (lowest.avg === 0 && current.avg === 0) return lowest;
    if (lowest.avg === 0) return current;
    if (current.avg === 0) return lowest;
    return current.avg < lowest.avg ? current : lowest;
  }, bloomAverages[0]);

  const aimsAccuracyPass = avgDecisionAccuracy >= 70;
  const aimsCompletionPass = completionRate >= 80;
  const aimsHintPass = avgDecisionAccuracy >= 70 && avgHintsUsed <= 3;
  const aimsRetentionPass = returnedWithin7Days || activeDays7d >= 2;

  const aimsAccuracyState: 'PASS' | 'GAP' | 'N/A' = !evidenceStrong ? 'N/A' : (aimsAccuracyPass ? 'PASS' : 'GAP');
  const aimsCompletionState: 'PASS' | 'GAP' | 'N/A' = evidenceCoverage === 0 ? 'N/A' : (aimsCompletionPass ? 'PASS' : 'GAP');
  const aimsHintsState: 'PASS' | 'GAP' | 'N/A' = !evidenceStrong ? 'N/A' : (aimsHintPass ? 'PASS' : 'GAP');
  const aimsRetentionState: 'PASS' | 'GAP' | 'N/A' = (progressList as ProgressEntry[]).length === 0 ? 'N/A' : (aimsRetentionPass ? 'PASS' : 'GAP');

  const statusClass = (state: 'PASS' | 'GAP' | 'N/A'): string => {
    if (state === 'PASS') return styles.loopActive;
    if (state === 'GAP') return styles.loopWarn;
    return styles.loopNeutral;
  };

  const sentinelActionPlan = [
    !evidenceStrong
      ? `Increase evidence quality: complete ${evidenceCoverage === 0 ? '2' : '1'} additional mission${evidenceCoverage === 0 ? 's' : ''} to unlock high-confidence adaptive guidance.`
      : null,
    aimsCompletionState === 'GAP'
      ? `Push completion rate to 80%+ (currently ${completionRateText}) by finishing 1 recommended mission this cycle.`
      : null,
    aimsAccuracyState === 'GAP' ? `Raise decision accuracy above 70% (currently ${avgDecisionAccuracy}%) with deliberate answer review before submitting.` : null,
    aimsHintsState === 'GAP' ? `Reduce hint dependence (average ${avgHintsUsed}) while preserving accuracy to strengthen autonomous judgement.` : null,
    aimsRetentionState === 'GAP' ? 'Recover cyber-fitness momentum: return within 7 days and maintain at least 2 active learning days.' : null,
    weakestBloom.avg > 0
      ? `Target Bloom focus: ${toUkEnglish(String(weakestBloom.key).toUpperCase())} (${Math.round(weakestBloom.avg * 100)}% mastery) via the next recommended mission.`
      : 'Generate more evidence: complete another mission to unlock stronger adaptive targeting.',
  ].filter((item): item is string => Boolean(item)).slice(0, 3);

  const handleLaunchRecommended = (): void => {
    if (!recommendedScenarioId) return;
    navigate(`/play/${recommendedScenarioId}`);
  };

  return (
    <div className={`${styles.companionPage} route-content-container route-content-fill`} style={{ fontSize: '14px' }}>
      <div className={styles.companionBackground}>
        <BinaryRain
            density={0.8}
            speed={1.2}
            opacity={0.85}
            color="cyan"
        />
      </div>
      <AnimatePresence>
        {showEvolution && (
          <SentinelEvolutionOverlay
            newTier={tierInfo}
            oldTier={previousTierInfo}
            onDismiss={handleDismissEvolution}
          />
        )}
      </AnimatePresence>

      <h1 
        className={styles.sentinelTitle}
        data-text="SENTINEL INTERFACE"
      >
        SENTINEL INTERFACE
      </h1>

      <div className={styles.container}>
        <div className={styles.leftColumn}>
          {/* Left: Sentinel Profile */}
          <HudFrame title="SENTINEL PROFILE" variant="magenta" className={styles.profilePanelWrapper}>
            <div className={styles.profilePanel}>
            <motion.div
              className={styles.avatarVisual}
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{
                scale: 1,
                opacity: 1,
                y: [0, -10, 0]
              }}
              transition={{
                duration: 0.4,
                y: {
                  duration: 2,
                  repeat: Infinity,
                  ease: "easeInOut"
                }
              }}
            >
              <div 
                className={`${styles.companionRig} ${tierClass}`}
                style={{
                  width: '140px',
                  height: '140px',
                  borderRadius: '50%',
                  overflow: 'hidden',
                  border: '2px solid rgba(0,229,255,0.4)',
                  boxShadow: '0 0 16px rgba(0,229,255,0.2)',
                  margin: '0 auto',
                  background: 'transparent'
                }}
              >
                <SentinelDogPreview tier={tierInfo.tier} className={styles.sentinelPreview} />
                {/* Glow ring for tier 2/3 */}
                {tierInfo.tier === 2 && <div className={styles.glowCyan} />}
                {tierInfo.tier === 3 && <div className={styles.glowMagenta} />}
                {/* Particle effect for tier 3 */}
                {tierInfo.tier === 3 && <div className={styles.particleEffect} />}
                <span className={styles.levelBadge}>LV.{level ?? '--'}</span>
              </div>
            </motion.div>

            <div className={styles.companionName}>
              {personality?.name as string || 'Sentinel'}
            </div>
            <div className={`${styles.companionMood} ${moodClass}`}>{personality?.mood as string || 'Neutral'}</div>
            <div className={styles.tierDisplay}>{tierInfo.label}</div>

            <div className={styles.bondWrap}>
              <span className={styles.bondLabel} style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.88)' }}>BOND LINK</span>
              <div className={styles.progressTrack}>
                <div className={styles.progressFill} style={{ width: `${bondPct}%` }} />
              </div>
              <span className={styles.bondValue} style={{ fontSize: '0.9rem', fontWeight: 700 }}>{bondLevel == null ? '--' : `${bondLevel}/10`}</span>
            </div>

            <div className={styles.capabilitiesList}>
              <p style={{ fontSize: '0.85rem', color: 'rgba(255,255,255,0.88)' }}>CAPABILITIES:</p>
              <ul>
                <li style={{ fontSize: '0.82rem', color: 'rgba(255,255,255,0.88)' }}>Hints</li>
                <li style={{ fontSize: '0.82rem', color: 'rgba(255,255,255,0.88)' }}>Explanations</li>
                <li style={{ fontSize: '0.82rem', color: 'rgba(255,255,255,0.88)' }}>Mission Tips</li>
                <li style={{ fontSize: '0.82rem', color: 'rgba(255,255,255,0.88)' }}>Threat Analysis</li>
              </ul>
            </div>

            <div className={styles.statsGrid}>
              <div className={styles.statItem}>
                <span className={styles.statLabel} style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.88)' }}>Level</span>
                <span className={styles.statValue} style={{ fontSize: '0.9rem', fontWeight: 700 }}>{level ?? '--'}</span>
              </div>
              <div className={styles.statItem}>
                <span className={styles.statLabel} style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.88)' }}>Bond</span>
                <span className={styles.statValue} style={{ fontSize: '0.9rem', fontWeight: 700 }}>{bondLevel == null ? '--' : `${bondLevel}/10`}</span>
              </div>
              <div className={styles.statItem}>
                <span className={styles.statLabel} style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.88)' }}>XP</span>
                <span className={styles.statValue} style={{ fontSize: '0.9rem', fontWeight: 700 }}>{sentinelXP == null ? '--' : sentinelXP}</span>
              </div>
            </div>
            <hr className={styles.profileDivider} />
            <div className={styles.subSectionTitle}>
              ⬡ NEURAL CAPABILITIES
            </div>
              <SentinelSkillTree sentinelLevel={levelForTier} />
            </div>
          </HudFrame>
        </div>

        <div className={styles.rightColumn}>
          <HudFrame title="AIMS ALIGNMENT CONSOLE" variant="cyan" className={styles.recentAdaptations}>
            <div className={styles.briefingGrid}>
              <div className={styles.briefingCard}>
                <div className={styles.briefingHeading}>COACHING PROFILE</div>
                <div className={styles.briefingRow} style={{ fontSize: '0.82rem' }}>
                  <span style={{ color: 'rgba(255,255,255,0.88)' }}>Mode</span>
                  <span className={styles.briefingValue} style={{ fontSize: '0.9rem', fontWeight: 700 }}>{coachingMode}</span>
                </div>
                <div className={styles.briefingRow} style={{ fontSize: '0.82rem' }}>
                  <span style={{ color: 'rgba(255,255,255,0.88)' }}>Style</span>
                  <span className={styles.briefingValue} style={{ fontSize: '0.9rem', fontWeight: 700 }}>{interactionStyle}</span>
                </div>
                <div className={styles.briefingRow} style={{ fontSize: '0.82rem' }}>
                  <span style={{ color: 'rgba(255,255,255,0.88)' }}>Skills Learned</span>
                  <span className={styles.briefingValue} style={{ fontSize: '0.9rem', fontWeight: 700 }}>{learnedSkills}</span>
                </div>
                <div className={styles.briefingRow} style={{ fontSize: '0.82rem' }}>
                  <span style={{ color: 'rgba(255,255,255,0.88)' }}>Preferred Missions</span>
                  <span className={styles.briefingValue} style={{ fontSize: '0.9rem', fontWeight: 700 }}>{favouriteScenarioCount}</span>
                </div>
              </div>

              <div className={styles.briefingCard}>
                <div className={styles.briefingHeading}>LEARNING LOOP SIGNALS</div>
                <div className={styles.briefingRow} style={{ fontSize: '0.82rem' }}>
                  <span style={{ color: 'rgba(255,255,255,0.88)' }}>Completed Missions</span>
                  <span className={styles.briefingValue} style={{ fontSize: '0.9rem', fontWeight: 700 }}>{sessionsCompleted}</span>
                </div>
                <div className={styles.briefingRow} style={{ fontSize: '0.82rem' }}>
                  <span style={{ color: 'rgba(255,255,255,0.88)' }}>Completion Rate</span>
                  <span className={styles.briefingValue} style={{ fontSize: '0.9rem', fontWeight: 700 }}>{completionRateText}</span>
                </div>
                <div className={styles.briefingRow} style={{ fontSize: '0.82rem' }}>
                  <span style={{ color: 'rgba(255,255,255,0.88)' }}>7-Day Return</span>
                  <span className={returnedWithin7Days ? styles.loopActive : styles.loopWarn} style={{ fontSize: '0.9rem', fontWeight: 700 }}>
                    {returnedWithin7Days ? 'ACTIVE' : 'INACTIVE'}
                  </span>
                </div>
                <div className={styles.briefingRow} style={{ fontSize: '0.82rem' }}>
                  <span style={{ color: 'rgba(255,255,255,0.88)' }}>Avg Decision Accuracy</span>
                  <span className={styles.briefingValue} style={{ fontSize: '0.9rem', fontWeight: 700 }}>{avgDecisionAccuracyText}</span>
                </div>
                <div className={styles.briefingRow} style={{ fontSize: '0.82rem' }}>
                  <span style={{ color: 'rgba(255,255,255,0.88)' }}>Average Hints Used</span>
                  <span className={styles.briefingValue} style={{ fontSize: '0.9rem', fontWeight: 700 }}>{avgHintsUsedText}</span>
                </div>
                <div className={styles.briefingRow} style={{ fontSize: '0.82rem' }}>
                  <span style={{ color: 'rgba(255,255,255,0.88)' }}>Evidence Samples</span>
                  <span className={styles.briefingValue} style={{ fontSize: '0.9rem', fontWeight: 700 }}>{sufficientAnalytics.length}</span>
                </div>
              </div>

              <div className={`${styles.briefingCard} ${styles.aimsCard}`}>
                <div className={styles.briefingHeading}>KPI GATE STATUS</div>
                <div className={styles.briefingRow} style={{ fontSize: '0.82rem' }}>
                  <span style={{ color: 'rgba(255,255,255,0.88)' }}>Accuracy ≥ 70%</span>
                  <span className={statusClass(aimsAccuracyState)} style={{ fontSize: '0.9rem', fontWeight: 700 }}>{aimsAccuracyState}</span>
                </div>
                <div className={styles.briefingRow} style={{ fontSize: '0.82rem' }}>
                  <span style={{ color: 'rgba(255,255,255,0.88)' }}>Completion ≥ 80%</span>
                  <span className={statusClass(aimsCompletionState)} style={{ fontSize: '0.9rem', fontWeight: 700 }}>{aimsCompletionState}</span>
                </div>
                <div className={styles.briefingRow} style={{ fontSize: '0.82rem' }}>
                  <span style={{ color: 'rgba(255,255,255,0.88)' }}>Hints Efficiency</span>
                  <span className={statusClass(aimsHintsState)} style={{ fontSize: '0.9rem', fontWeight: 700 }}>{aimsHintsState}</span>
                </div>
                <div className={styles.briefingRow} style={{ fontSize: '0.82rem' }}>
                  <span style={{ color: 'rgba(255,255,255,0.88)' }}>Retention Signal</span>
                  <span className={statusClass(aimsRetentionState)} style={{ fontSize: '0.9rem', fontWeight: 700 }}>{aimsRetentionState}</span>
                </div>
              </div>

              <div className={styles.progressBand}>
                <div className={styles.progressBandHeader}>
                  <span style={{ fontSize: '0.78rem' }}>OPERATIVE PROGRESSION</span>
                  <span style={{ fontSize: '0.9rem', fontWeight: 700 }}>LV {operativeLevel}</span>
                </div>
                <div className={styles.progressBandTrack}>
                  <div
                    className={styles.progressBandFill}
                    style={{ width: `${progressBandPct}%` }}
                  />
                </div>
                <div className={styles.progressBandMeta} style={{ fontSize: '0.85rem', color: 'rgba(255,255,255,0.88)' }}>
                  <span>{operativeXP} / {nextLevelCeilingXP} XP</span>
                  <span>{remainingToNextLevel} XP to next level</span>
                </div>
              </div>

              <div className={styles.directivePanel}>
                <div className={styles.directiveTitle}>SENTINEL ACTION PLAN</div>
                <ul className={styles.directiveList}>
                  {sentinelActionPlan.map((directive) => (
                    <li key={directive} className={styles.directiveItem} style={{ fontSize: '0.82rem', lineHeight: '1.6', color: 'rgba(255,255,255,0.88)' }}>{directive}</li>
                  ))}
                </ul>
              </div>
            </div>
          </HudFrame>

          <HudFrame title="NEXT BEST MISSION" variant="green" className={styles.nextMissionFrame}>
            {recommendedScenario ? (
              <div className={styles.nextMissionContent}>
                <div className={styles.nextMissionTop}>
                  <div>
                    <h3 className={styles.nextMissionTitle}>{String(recommendedScenario.title ?? 'Suggested mission')}</h3>
                    <p className={styles.nextMissionReason} style={{ fontSize: '0.82rem', color: 'rgba(255,255,255,0.88)' }}>{recommendationReason}</p>
                  </div>
                  <div className={styles.nextMissionMeta}>
                    <span className={styles.nextMissionBadge}>{recommendedDifficultyLabel}</span>
                    <span className={styles.nextMissionBadge}>~{recommendedMinutes} min</span>
                    <span className={styles.nextMissionBadge}>{analyticsState === 'sufficient_data' ? 'DATA-RICH' : 'COLD-START'}</span>
                  </div>
                </div>

                {missionIntel && (
                  <div className={styles.intelBlock}>
                    <div className={styles.intelLabel} style={{ fontSize: '0.85rem', color: 'rgba(255,255,255,0.88)' }}>MISSION INTEL</div>
                    <p className={styles.intelDescription} style={{ fontSize: '0.82rem', color: 'rgba(255,255,255,0.88)' }}>{missionIntel.description ?? 'Mission generated to reinforce your weakest cybersecurity patterns.'}</p>
                    <div className={styles.intelTags}>
                      {(missionIntel.learningTags ?? []).slice(0, 4).map((tag) => (
                        <span key={tag} className={styles.intelTag}>{String(tag).toUpperCase().replace(/\s+/g, '_')}</span>
                      ))}
                    </div>
                  </div>
                )}

                {reasonCodes.length > 0 && (
                  <div className={styles.traceRow}>
                    <span className={styles.traceLabel} style={{ fontSize: '0.85rem', color: 'rgba(255,255,255,0.88)' }}>RECOMMENDATION TRACE</span>
                    <div className={styles.traceTags}>
                      {reasonCodes.map((code) => (
                        <span key={code} className={styles.traceTag}>{toUkEnglish(String(code).replace(/_/g, ' '))}</span>
                      ))}
                    </div>
                  </div>
                )}

                <div className={styles.nextMissionActions}>
                  <NeonButton variant="cyan" onClick={handleLaunchRecommended}>
                    LAUNCH RECOMMENDED MISSION
                  </NeonButton>
                  <NeonButton variant="ghost" onClick={() => navigate('/analytics')}>
                    OPEN ANALYTICS
                  </NeonButton>
                </div>
              </div>
            ) : (
              <div className={styles.recentAdaptationsText}>
                Sentinel is building enough evidence to propose your next mission. Complete a mission to activate adaptive recommendation.
              </div>
            )}
          </HudFrame>

          {/* Right: Chat Terminal */}
          <HudFrame title="COMMUNICATION TERMINAL" className={styles.chatFrame}>
            <div className={styles.chatPanel}>
              <div className={styles.chatHeader}>
                <h3>CONVERSATION LOG</h3>
                <NeonButton variant="ghost" size="sm" onClick={reloadCompanion}>
                  REFRESH
                </NeonButton>
              </div>

              <div className={`${styles.chatMessages} ${flatMessages.length > 1 ? styles.chatMessagesFilled : ''}`}>
                {flatMessages.length <= 1 ? (
                  <div className={styles.emptyChat}>[ SECURE CHANNEL OPEN - AWAITING INPUT ]</div>
                ) : (
                  flatMessages.map((m, idx) => {
                    const timeStr = m.ts ? new Date(m.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : null;
                    if (m.sender === 'system') {
                      return (
                        <div key={idx} className={styles.msgSystem}>
                          <em>{m.text}</em>
                          {timeStr && <span className={styles.msgTime}>{timeStr}</span>}
                        </div>
                      );
                    }
                    if (m.sender === 'user') {
                      return (
                        <div key={idx} className={styles.msgUser}>
                          <span className={`${styles.msgLabel} ${styles.msgLabelUser}`}>&gt;</span>
                          <span className={styles.msgBody}>{m.text}</span>
                          {timeStr && <span className={styles.msgTime}>{timeStr}</span>}
                        </div>
                      );
                    }
                    return (
                      <div key={idx} className={styles.msgSentinel}>
                        <span className={`${styles.msgLabel} ${styles.msgLabelSentinel}`}>{String(personality?.name as string || 'CyberPal')}:</span>
                        <span className={styles.msgSentinelBody}>
                          <TerminalText text={m.text || ''} speed={15} showCursor={false} />
                        </span>
                        {timeStr && <span className={styles.msgTime}>{timeStr}</span>}
                      </div>
                    );
                  })
                )}
              </div>

              <div className={styles.chatInputWrap}>
                <span className={styles.promptPrefix}>&gt;</span>
                <input
                  ref={chatInputRef}
                  type="text"
                  value={inputMessage}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setInputMessage(e.target.value.slice(0, MAX_CHARS))}
                  placeholder="Enter message..."
                  disabled={sending}
                  className={styles.chatInput}
                  maxLength={MAX_CHARS}
                />
                <span className={`${styles.charCount} ${inputMessage.length > MAX_CHARS * 0.9 ? styles.warn : ''}`}>
                  {inputMessage.length}/{MAX_CHARS}
                </span>
                <NeonButton
                  size="sm"
                  variant="cyan"
                  className={styles.chatSendBtn}
                  onClick={handleSendMessage}
                  disabled={sending || !inputMessage.trim()}
                >
                  {sending ? '...' : 'SEND'}
                </NeonButton>
              </div>
            </div>
          </HudFrame>
        </div>
      </div>

    </div>
  );
}
