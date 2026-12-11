// Type and constant definitions restored after imports
interface Scenario {
  scenario_id?: string;
  _id?: string;
  title?: string;
  type?: string;
  difficulty?: string;
  estimated_duration?: number;
  [key: string]: unknown;
}

interface Avatar {
  appearance?: { preset?: string };
  name?: string;
  level?: number;
  items?: unknown[];
  cyber_stats?: Record<string, string | number>;
  [key: string]: unknown;
}

const BADGES = [
  { id: 'complete', emoji: '🏆', label: 'Complete' },
  { id: 'speed', emoji: '⚡', label: 'Speed Demon' },
  { id: 'no_hints', emoji: '🎯', label: 'No Hints' },
  { id: 'perfect', emoji: '💯', label: 'Perfect' },
  { id: 'excellence', emoji: '🧠', label: 'Excellence' },
  { id: 'judgment', emoji: '⚖️', label: 'Judgment' },
];

/** Fallback mission for the hub when API list is empty so missions section is never blank */
const DEFAULT_HUB_SCENARIO: Record<string, unknown> = {
  _id: 'phishing_email_investigation_2026',
  scenario_id: 'phishing_email_investigation_2026',
  title: 'Phishing Email Investigation',
  type: 'phishing',
  description: 'Investigate a suspicious email and identify threat vectors.',
};
import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { playMusic } from '../audio/AudioManager';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useGame } from '../contexts/GameContext';
import { useAuth } from '../contexts/AuthContext';
import { HudFrame, NeonButton, XPBar, StatBadge, TopicRadar, ProgressRing } from '../components/ui';
import ScenarioHub from '../components/ScenarioHub';
import MissionMap from '../components/MissionMap';
import { scenarioToMissionIntel } from '../utils/missionIntelUtils';
import SentinelSkillTree from '../components/SentinelSkillTree';
import AvatarStats from '../components/AvatarStats';
import Leaderboard from '../components/Leaderboard';
import BinaryRain from '../components/ui/BinaryRain';
import api from '../api';
import { queryKeys } from '../queryKeys';
import styles from './Dashboard.module.css';

export default function Dashboard(): JSX.Element {
  // Play background music on mount
  useEffect(() => {
    playMusic();
    return () => {
      // Optionally stop music on unmount
      // stopMusic();
    };
  }, []);

  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflowY = html.style.overflowY;
    const prevHtmlHeight = html.style.height;
    const prevBodyOverflowY = body.style.overflowY;
    const prevBodyHeight = body.style.height;

    html.style.overflowY = 'auto';
    html.style.height = 'auto';
    body.style.overflowY = 'auto';
    body.style.height = 'auto';

    return () => {
      html.style.overflowY = prevHtmlOverflowY;
      html.style.height = prevHtmlHeight;
      body.style.overflowY = prevBodyOverflowY;
      body.style.height = prevBodyHeight;
    };
  }, []);

  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const {
    avatar,
    currentLevel,
    currentXP,
    loading: _gameLoading
  } = useGame();
  const { user } = useAuth();
  const [imgFailed, setImgFailed] = useState(false);
  const avatarUrl = (avatar as Avatar)?.appearance?.preset ? `/avatars/${((avatar as Avatar)?.appearance as any)?.preset}.png` : null;
  const username = (user as Record<string, unknown>)?.username ?? (avatar as Avatar)?.name ?? 'Agent';
  void _gameLoading;
  const _unlockedSkills = ((avatar as Record<string, unknown>)?.stats as Record<string, unknown>)?.skills_learned as unknown[] || ((user as Record<string, unknown>)?.profile as Record<string, unknown>)?.skills_learned as unknown[] || [];
  void _unlockedSkills;
  const userId = String((user as Record<string, unknown>)?.user_id || (user as Record<string, unknown>)?.id || localStorage.getItem('userId') || '');
  const userLevel = currentLevel || ((user as Record<string, unknown>)?.profile as Record<string, unknown>)?.level || (avatar as Record<string, unknown>)?.level || 1;
  const userXP = Number(currentXP ?? 0);
  const levelProgressMax = Number(currentLevel ?? 1) * 100;

  const { data: scenarios = [], isLoading: loadingScenarios } = useQuery({
    queryKey: queryKeys.scenarios(),
    queryFn: async () => {
      let scenarioList: unknown[] = [];
      try {
        const scenarioRes = await api.get<unknown[] | { data?: unknown[] }>('/api/scenarios/');
        const list = Array.isArray(scenarioRes) ? scenarioRes : (scenarioRes as { data?: unknown[] })?.data ?? [];
        if (Array.isArray(list) && list.length > 0) {
          scenarioList = list;
        }
      } catch (err) {
        console.warn('Scenario list unavailable, falling back to default id.', err);
      }
      if (scenarioList.length === 0) {
        try {
          const fallbackRes = await api.get<unknown | { data?: unknown }>('/api/scenarios/phishing_email_investigation_2026');
          const fallback = Array.isArray(fallbackRes) ? fallbackRes[0] : (fallbackRes as { data?: unknown })?.data ?? fallbackRes;
          scenarioList = fallback != null ? [fallback] : [];
        } catch (err) {
          console.error('Failed to load fallback scenario:', err);
        }
      }
      if (scenarioList.length === 0) {
        scenarioList = [DEFAULT_HUB_SCENARIO];
      }
      return scenarioList;
    }
  });

  const { data: analyticsMap = {}, isLoading: loadingAnalytics } = useQuery({
    queryKey: queryKeys.analyticsMap(userId, scenarios.map(s => (s as any)._id || (s as any).scenario_id).join(',')),
    enabled: !!userId && scenarios.length > 0,
    queryFn: async () => {
      const entries: Record<string, unknown> = {};
      await Promise.all(
        scenarios.map(async (s: unknown) => {
          const sid = (s as Record<string, unknown>)?.scenario_id || (s as Record<string, unknown>)?._id;
          if (!sid) return;
          try {
            const a = await api.get<Record<string, unknown> | { data?: unknown }>(`/api/analytics/${userId}/${sid}`);
            entries[sid as string] = (a && typeof a === 'object' && 'data' in a ? (a as { data?: unknown }).data : a) ?? a ?? {};
          } catch {
            entries[sid as string] = null;
          }
        })
      );
      return entries;
    }
  });

  const { data: progressList = [] } = useQuery({
    queryKey: queryKeys.progress(userId),
    enabled: !!userId,
    queryFn: async () => {
      const res = await api.get<unknown[] | { data?: unknown[] }>(`/api/progress/${userId}`);
      return Array.isArray(res) ? res : (res as { data?: unknown[] })?.data ?? [];
    }
  });

  const { data: tickerItems = [
    'PACKETS SCANNED: 12,847',
    'THREATS NEUTRALISED: 42',
    'UPTIME: 99.7%',
    'ACTIVE OPERATIVES: 128',
    'INTEL STREAMS: ONLINE',
    'SECTOR: ALPHA-7',
  ] } = useQuery({
    queryKey: queryKeys.ticker('dashboard'),
    queryFn: async () => {
      const res = await api.get<{ events?: string[] }>('/api/analytics/ticker');
      return res?.events && res.events.length > 0 ? res.events : undefined;
    },
    refetchInterval: 30000,
  });

  const loading = loadingScenarios || loadingAnalytics;

  // Derived state from queries
  const sessionsCompleted = useMemo(() => {
    return progressList.filter((p: unknown) => Number((p as Record<string, unknown>)?.overall_progress) === 100).length;
  }, [progressList]);

  // For demonstration, use a fixed value for returnedWithin7Days
  const returnedWithin7Days = false;

  const getScenarioStatus = useCallback((scenario: Record<string, unknown>): string => {
    if (scenario._status) return scenario._status as string;
    const sid = String(scenario?.scenario_id ?? scenario?._id ?? '');
    const a = sid ? (analyticsMap[sid] as Record<string, unknown> | undefined) : undefined;
    if (Number(a?.overall_progress) === 100) return 'completed';
    if (Number(a?.overall_progress || 0) > 0) return 'progress';
    return 'available';
  }, [analyticsMap]);

  const launchMission = (scenarioOrId: Record<string, unknown> | string): void => {
    const sid = typeof scenarioOrId === 'string' ? scenarioOrId : String(scenarioOrId?.scenario_id ?? scenarioOrId?._id ?? '');
    navigate(`/play/${sid}`);
  };

  const [radarTab, setRadarTab] = useState<string>('bloom'); // 'bloom' | 'topics'

  const recommendedScenario = useMemo(() => {
    return (scenarios as Scenario[]).find((s) => getScenarioStatus(s as Record<string, unknown>) !== 'completed');
  }, [scenarios, getScenarioStatus]);

  const filteredScenarios = useMemo(() => {
    const recommendedSid = recommendedScenario?.scenario_id || recommendedScenario?._id;
    return (scenarios as Scenario[]).filter(s => {
      const sid = s.scenario_id || s._id;
      return sid !== recommendedSid;
    });
  }, [scenarios, recommendedScenario]);

  const topicData = useMemo(() => {
    const defaults = [
      { topic: 'phishing', label: 'Phishing', value: 0 },
      { topic: 'passwords', label: 'Passwords', value: 0 },
      { topic: 'social_engineering', label: 'Social Eng.', value: 0 },
      { topic: 'privacy', label: 'Privacy', value: 0 },
      { topic: 'network_security', label: 'Network', value: 0 },
    ];
    function getTopicKey(type: string): string | null {
      const t = (type || '').toLowerCase();
      if (t.includes('phishing')) return 'phishing';
      if (t.includes('password')) return 'passwords';
      if (t.includes('social')) return 'social_engineering';
      if (t.includes('privacy')) return 'privacy';
      if (t.includes('network')) return 'network_security';
      return null;
    }
    const topicMastery: Record<string, number[]> = {
      phishing: [],
      passwords: [],
      social_engineering: [],
      privacy: [],
      network_security: [],
    };
    scenarios.forEach((s: unknown) => {
      const rec = s as Record<string, unknown>;
      const topicKey = getTopicKey(String(rec?.type ?? rec?.topic ?? ''));
      const sid = String(rec?.scenario_id ?? rec?._id ?? '');
      const analytics = sid ? (analyticsMap[sid] as Record<string, unknown> | undefined) : undefined;
      if (topicKey && analytics && analytics.bloom_mastery) {
        const masteryValues = Object.values(analytics.bloom_mastery as Record<string, number>);
        if (masteryValues.length > 0) {
          const avg = masteryValues.reduce((a, b) => a + b, 0) / masteryValues.length;
          if (topicMastery[topicKey]) {
            topicMastery[topicKey].push(avg);
          }
        }
      }
    });
    return defaults.map((d) => {
      const arr = topicMastery[d.topic] || [];
      const avg = arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
      return { ...d, value: Math.round(avg) };
    });
  }, [scenarios, analyticsMap]);

  const firstScenarioId = scenarios.length ? ((scenarios[0] as Record<string, unknown>)?.scenario_id ?? (scenarios[0] as Record<string, unknown>)?._id) as string | undefined : undefined;
  const primaryAnalytics = firstScenarioId ? analyticsMap[firstScenarioId] ?? null : null;

  const bloomMastery = (primaryAnalytics as Record<string, unknown>)?.bloom_mastery as Record<string, number> | undefined;
  const bloomData = bloomMastery ? [
    { topic: 'remember', label: 'REMEMBER', value: (bloomMastery.remember ?? 0) },
    { topic: 'understand', label: 'UNDERSTAND', value: (bloomMastery.understand ?? 0) },
    { topic: 'apply', label: 'APPLY', value: (bloomMastery.apply ?? 0) },
    { topic: 'analyze', label: 'ANALYZE', value: (bloomMastery.analyze ?? 0) },
    { topic: 'evaluate', label: 'EVALUATE', value: (bloomMastery.evaluate ?? 0) },
    { topic: 'create', label: 'CREATE', value: (bloomMastery.create ?? 0) },
  ] : [];

  const weakestBloom = bloomData.length
    ? bloomData.reduce((min, d) => d.value <= min.value ? d : min, bloomData[0])
    : null;

  const weakestTopic = topicData.length
    ? topicData.reduce((min, d) => d.value <= min.value ? d : min, topicData[0])
    : null;

  const recommendationReason = weakestTopic
    ? `Focus area: ${String(weakestTopic.label).toLowerCase()}. Build mastery.`
    : weakestBloom
      ? `Your weakest Bloom level is ${weakestBloom.topic}. This mission helps.`
      : 'Recommended next based on your progress.';
  const difficultyLabel =
    recommendedScenario?.difficulty === 'beginner'
      ? 'NOVICE'
      : recommendedScenario?.difficulty === 'intermediate'
        ? 'OPERATIVE'
        : 'SENTINEL';
  const estimatedMinutes = Number(recommendedScenario?.estimated_duration ?? 15);

  // Data Fragments logic
  const avatarItems = (avatar as Record<string, unknown>)?.items as unknown[] || [];
  const fragmentItems = avatarItems.filter((i: unknown) => (i as Record<string, unknown>)?.type === 'data_fragment');
  const ownedFragments = fragmentItems.filter((i: unknown) => (i as Record<string, unknown>)?.owned);
  const lockedFragments = fragmentItems.filter((i: unknown) => !(i as Record<string, unknown>)?.owned);
  const totalFragments = fragmentItems.length || 6;

  const handleRadarTabKeyDown = useCallback((e: React.KeyboardEvent<HTMLButtonElement>, tab: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      setRadarTab(tab);
    }
  }, []);

  // --- Loading check after all hooks/variables ---
  const earnedBadges = useMemo(() => {
    const badges: string[] = [];
    if (primaryAnalytics) {
      if (Number((primaryAnalytics as Record<string, unknown>)?.overall_progress) === 100) badges.push('complete');
      if (Number((primaryAnalytics as Record<string, unknown>)?.decision_accuracy || 0) >= 90) badges.push('excellence');
      if (Number((primaryAnalytics as Record<string, unknown>)?.hints_used ?? 999) === 0) badges.push('no_hints');
    }
    return badges;
  }, [primaryAnalytics]);

  if (loading) {
    return (
      <div className={styles.dashboard}>
        <div className={styles.dashboardBackground}>
          <BinaryRain
            density={0.8}
            speed={1.2}
            opacity={0.85}
            color="cyan"
          />
        </div>
        <HudFrame title="LOADING">
          <p style={{ color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
            Loading operative data...
          </p>
        </HudFrame>
      </div>
    );
  }

  return (
    <div className={styles.dashboard}>
      <div className={styles.dashboardBackground}>
        <BinaryRain
          density={0.8}
          speed={1.2}
          opacity={0.85}
          color="cyan"
        />
      </div>
        {/* Left: Compact, sticky, vertical stack */}
        <aside className={styles.operativeCol} aria-label="User profile and stats" role="complementary">
          <div className={styles.leftColScrollArea}>
            <HudFrame title="OPERATIVE STATUS" className={styles.leftHudFrame}>
              <div className={styles.operativeStatusInner}>
                <div className={styles.avatarContainer}>
                  {avatarUrl && !imgFailed ? (
                    <img 
                      src={avatarUrl} 
                      alt="User avatar" 
                      onError={() => setImgFailed(true)} 
                      style={{ width: 72, height: 72, borderRadius: '50%', objectFit: 'cover', display: 'block', margin: '0 auto' }}
                    />
                  ) : (
                    <div style={{
                      width: 72, height: 72, borderRadius: '50%',
                      border: '2px solid rgba(0,229,255,0.4)',
                      background: 'rgba(0,229,255,0.08)',
                      color: '#00e5ff', fontSize: '1.6rem', fontWeight: 700,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      margin: '0 auto',
                      textShadow: '0 0 10px rgba(0,229,255,0.9)'
                    }}>
                      {(username && typeof username === 'string' ? username.charAt(0) : '?').toUpperCase()}
                    </div>
                  )}
                </div>
                <div className={styles.handleName}>
                  {String((avatar as Avatar)?.name ?? (user as Record<string, unknown>)?.username ?? 'Agent')}
                </div>
                <div className={styles.avatarStatsTitleRow}>
                  <StatBadge label="LVL" value={typeof userLevel === 'number' ? userLevel : Number(userLevel) || 0} />
                  <span className={styles.xpLabel}>
                    {userXP} / {levelProgressMax} XP
                  </span>
                </div>
                <XPBar current={userXP} max={levelProgressMax} level={Number(userLevel)} showLabel={false} />
              </div>
            </HudFrame>
            <HudFrame title="SKILL TREE" className={styles.leftHudFrame}>
              <React.Suspense fallback={<div>Loading skill tree...</div>}>
                <SentinelSkillTree sentinelLevel={Number(((avatar as Record<string, unknown>)?.cyber_stats as Record<string, unknown>)?.level) || currentLevel || 1} />
              </React.Suspense>
            </HudFrame>
            <HudFrame title="STATS" className={styles.leftHudFrame}>
              <React.Suspense fallback={<div>Loading avatar stats...</div>}>
                <AvatarStats stats={((avatar as Record<string, unknown>)?.cyber_stats as Record<string, string | number>) ?? {}} />
              </React.Suspense>
            </HudFrame>
            <HudFrame title="MASTERY" variant="magenta" className={styles.leftHudFrame}>
              <div className={styles.masteryTabRow} role="tablist" aria-label="Mastery tabs">
                <button
                  type="button"
                  className={radarTab === 'bloom' ? styles.activeTab : styles.inactiveTab}
                  role="tab"
                  aria-selected={radarTab === 'bloom'}
                  tabIndex={0}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setRadarTab('bloom');
                  }}
                  onFocus={(e) => e.stopPropagation()}
                  onKeyDown={e => handleRadarTabKeyDown(e, 'bloom')}
                >
                  BLOOM'S
                </button>
                <button
                  type="button"
                  className={radarTab === 'topics' ? styles.activeTab : styles.inactiveTab}
                  role="tab"
                  aria-selected={radarTab === 'topics'}
                  tabIndex={0}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setRadarTab('topics');
                  }}
                  onFocus={(e) => e.stopPropagation()}
                  onKeyDown={e => handleRadarTabKeyDown(e, 'topics')}
                >
                  TOPICS
                </button>
              </div>
              <div className={styles.radarWrap}>
                <TopicRadar
                  data={radarTab === 'topics' ? topicData : undefined}
                  bloom_mastery={radarTab === 'bloom' ? ((primaryAnalytics as Record<string, unknown>)?.bloom_mastery as Record<string, number> | undefined) ?? undefined : undefined}
                  size={180}
                />
              </div>
              {radarTab === 'bloom' && !(primaryAnalytics as Record<string, unknown>)?.bloom_mastery && (
                <div className={styles.radarEmpty}>
                  Complete missions to reveal your threat profile.
                </div>
              )}
              {radarTab === 'topics' && (
                (primaryAnalytics as Record<string, unknown>)?.data_state === 'insufficient_data' ? (
                  <div className={styles.radarEmpty}>
                    Not enough mission data yet for topic mastery.
                  </div>
                ) : !primaryAnalytics ? (
                  <div className={styles.radarEmpty}>
                    No topic data available.
                  </div>
                ) : null
              )}
            </HudFrame>
            <HudFrame title="CYBER FITNESS" variant="cyan" className={styles.leftHudFrame}>
              <div className={styles.fitnessTopRow}>
                <span className={styles.fitnessLabel}>MISSIONS COMPLETE</span>
                <span className={styles.fitnessCompletedCount}>{sessionsCompleted}</span>
              </div>
              <div className={styles.fitnessMiddleRow}>
                <div className={styles.fitnessRingWrapper}>
                  <ProgressRing percentage={Math.min(100, (Number(sessionsCompleted) || 0) * 20)} size={64} label="FITNESS" />
                </div>
                <div className={styles.fitnessWarning}>
                  {returnedWithin7Days ? (
                    <span className={styles.fitnessWarningActive}>✓ ACTIVE</span>
                  ) : (
                    <span className={styles.fitnessWarningInactive}>⚠ INACTIVE</span>
                  )}
                </div>
              </div>
              <button
                type="button"
                className={styles.trainNowBtn}
                onClick={() => recommendedScenario ? launchMission(recommendedScenario) : navigate('/')}
              >
                TRAIN NOW
              </button>
            </HudFrame>
            <HudFrame title="ACHIEVEMENTS" variant="yellow" className={styles.leftHudFrame}>
              <div className={styles.badgeGrid}>
                {BADGES.map((b) => (
                  <div
                    key={b.id}
                    className={`${styles.badge} ${!earnedBadges.includes(b.id) ? styles.badgeLocked : ''}`}
                    title={b.label}
                  >
                    <span>{earnedBadges.includes(b.id) ? b.emoji : '🔒'}</span>
                  </div>
                ))}
              </div>
              <div className={styles.badgeCountRow}>
                <span>BADGES EARNED</span>
                <span className={styles.badgeCountNumber}>{earnedBadges.length} / {BADGES.length}</span>
              </div>
            </HudFrame>
            <HudFrame title="DATA FRAGMENTS" variant="yellow" className={styles.leftHudFrame}>
              <div className={styles.fragmentGrid}>
                {ownedFragments.map((f: unknown) => (
                  <div key={(f as Record<string, unknown>).id as string} className={styles.fragmentCard}>
                    <div className={styles.fragmentName}>{(f as Record<string, unknown>).name as string}</div>
                    <div className={styles.fragmentLore}>{(f as Record<string, unknown>).lore_text as string}</div>
                  </div>
                ))}
                {lockedFragments.map((f: unknown, idx: number) => {
                  const lockedId = (f as Record<string, unknown>).id as string | undefined;
                  return (
                    <div key={lockedId ? `locked-${lockedId}` : `locked-idx-${idx}`} className={styles.fragmentCardLocked}>
                      <div className={styles.fragmentName}>🔒 CLASSIFIED</div>
                      <div className={styles.fragmentLore}>Unlock via gameplay</div>
                    </div>
                  );
                })}
              </div>
              <div className={styles.fragmentCountRow}>
                <span>FRAGMENTS RECOVERED</span>
                <span className={styles.fragmentCountNumber}>{ownedFragments.length} / {totalFragments}</span>
              </div>
              <div className={styles.fragmentProgressBar}>
                {Array.from({ length: totalFragments }).map((_, i) => (
                  <div key={i} className={`${styles.fragmentSegment} ${i < ownedFragments.length ? styles.fragmentSegmentRecovered : ''}`} />
                ))}
              </div>
            </HudFrame>
            <HudFrame title="LEADERBOARD" className={styles.leftHudFrame}>
              <Leaderboard />
            </HudFrame>
          </div>
        </aside>

        {/* Right: Main content, wider, scrollable */}
        <main className={styles.missionCol} aria-label="Mission content" role="main">
          <div className={styles.rightColContentWrap}>
            <section className={styles.hubSection} aria-labelledby="hub-missions-heading">
              <HudFrame title="[ / OPERATION MAP · CITY GRID / ]" className={styles.mapFrame}>
                <MissionMap
                  scenarios={scenarios as Record<string, unknown>[]}
                  getStatus={getScenarioStatus}
                  onLaunch={launchMission}
                />
              </HudFrame>

              {recommendedScenario && (
                <HudFrame 
                  title="[ FEATURED MISSION ]" 
                  variant="cyan" 
                  className={styles.nextMissionCard}
                  titleClassName={styles.featuredMissionTitle}
                >
                  <div className={styles.featuredContent}>
                    <div className={styles.featuredLeft}>
                      <div className={styles.nextMissionTitle}>{String(recommendedScenario.title)}</div>
                      <div className={styles.nextMissionReason}>{recommendationReason}</div>
                      <div className={styles.nextMissionMeta}>
                        <span className={styles.nextMissionDiff}>{difficultyLabel}</span>
                        <span className={styles.nextMissionTime}>~{estimatedMinutes} min</span>
                      </div>
                      <NeonButton
                        variant="cyan"
                        size="sm"
                        onClick={() => launchMission(recommendedScenario)}
                        className={styles.nextMissionBtn}
                      >
                        LAUNCH MISSION
                      </NeonButton>
                    </div>
                    <div className={styles.featuredRight}>
                      {(() => {
                        const intel = scenarioToMissionIntel(recommendedScenario);
                        return intel ? (
                          <div className={styles.intelMini}>
                            <div className={styles.intelHeader}>MISSION INTEL</div>
                            <div className={styles.intelBody}>{intel.description}</div>
                            <div className={styles.intelTags}>
                              {intel.learningTags && intel.learningTags.map((tag, i) => (
                                <span key={i} className={styles.intelTag}>{tag}</span>
                              ))}
                              <span className={styles.intelTag}>{intel.difficultyLabel}</span>
                            </div>
                          </div>
                        ) : null;
                      })()}
                    </div>
                  </div>
                </HudFrame>
              )}
              <h2 id="hub-missions-heading" className={styles.hubSectionTitle}>MISSIONS</h2>
              <ScenarioHub
                scenarios={filteredScenarios}
                analyticsMap={analyticsMap}
                onLaunch={launchMission}
                onHover={(id) => {
                  queryClient.prefetchQuery({
                    queryKey: queryKeys.scenario(id),
                    queryFn: () => api.get(`/api/scenarios/${id}`)
                  });
                }}
                tickerItems={tickerItems}
              />
            </section>
          </div>
        </main>
    </div>
  );
}
