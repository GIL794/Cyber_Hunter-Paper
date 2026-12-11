import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import api from '../api';
import { queryKeys } from '../queryKeys';
import { HudFrame, ProgressRing, TopicRadar } from './ui';
import styles from './AnalyticsDashboard.module.css';

const BarChart = React.lazy(() => import('recharts').then(mod => ({ default: mod.BarChart })));
const Bar = React.lazy(() =>
  import('recharts').then(mod => ({ default: mod.Bar as unknown as React.ComponentType<any> }))
);
const XAxis = React.lazy(() => import('recharts').then(mod => ({ default: mod.XAxis })));
const YAxis = React.lazy(() => import('recharts').then(mod => ({ default: mod.YAxis })));
const Tooltip = React.lazy(() => import('recharts').then(mod => ({ default: mod.Tooltip })));
const ResponsiveContainer = React.lazy(() => import('recharts').then(mod => ({ default: mod.ResponsiveContainer })));
const Cell = React.lazy(() => import('recharts').then(mod => ({ default: mod.Cell })));

const BLOOM_LEVELS = [
  { key: 'remember', label: 'REMEMBER', cls: 'bloomRemember' },
  { key: 'understand', label: 'UNDERSTAND', cls: 'bloomUnderstand' },
  { key: 'apply', label: 'APPLY', cls: 'bloomApply' },
  { key: 'analyze', label: 'ANALYZE', cls: 'bloomAnalyze' },
  { key: 'evaluate', label: 'EVALUATE', cls: 'bloomEvaluate' },
  { key: 'create', label: 'CREATE', cls: 'bloomCreate' },
];

const BLOOM_COLORS: Record<string, string> = {
  remember: 'var(--neon-green)',
  understand: 'var(--neon-cyan)',
  apply: 'var(--neon-yellow)',
  analyze: 'var(--neon-magenta)',
  evaluate: 'var(--neon-orange)',
  create: 'var(--neon-red)',
};

interface AnalyticsDashboardProps {
  scenarioId?: string;
}

export default function AnalyticsDashboard({ scenarioId }: AnalyticsDashboardProps): JSX.Element {
  const { data: analytics = null, isLoading: loading } = useQuery({
    queryKey: queryKeys.analytics('me', scenarioId),
    enabled: !!scenarioId,
    queryFn: () => api.get<Record<string, unknown>>(`/api/analytics/me/${scenarioId}`),
  });

  const { data: scenarios = [] } = useQuery({
    queryKey: queryKeys.scenarios(),
    queryFn: async () => {
      const response = await api.get<unknown[] | null>('/api/scenarios/');
      return Array.isArray(response) ? (response as Record<string, unknown>[]) : [];
    },
    staleTime: 10 * 60 * 1000,
  });

  const scenarioIds = React.useMemo(
    () => (scenarios as Record<string, unknown>[])
      .map((scenario) => String(scenario?.scenario_id ?? scenario?._id ?? ''))
      .filter((id) => id.length > 0),
    [scenarios]
  );

  const scenarioIdsKey = React.useMemo(() => scenarioIds.join(','), [scenarioIds]);

  const { data: analyticsMap = {} } = useQuery({
    queryKey: queryKeys.analyticsMap('me', scenarioIdsKey),
    enabled: scenarioIds.length > 0,
    queryFn: async () => {
      const entries: Record<string, Record<string, unknown> | null> = {};
      await Promise.all(
        scenarioIds.map(async (id) => {
          try {
            entries[id] = await api.get<Record<string, unknown>>(`/api/analytics/me/${id}`);
          } catch {
            entries[id] = null;
          }
        })
      );
      return entries;
    },
    staleTime: 2 * 60 * 1000,
  });

  if (loading) {
    return (
      <div className={styles.loadingWrap}>
        <HudFrame title="LOADING">
          <p className="route-state-message">
            Decrypting analytics data...
          </p>
        </HudFrame>
      </div>
    );
  }

  if (!scenarioId) {
    return (
      <div className={styles.emptyWrap}>
        Select a mission to view analytics.
      </div>
    );
  }

  if (!analytics) {
    return (
      <div className={styles.emptyWrap}>
        Complete a mission to see your operative analytics.
      </div>
    );
  }

  const decision_accuracy = (analytics.decision_accuracy as number) ?? 0;
  const score_breakdown = (analytics.score_breakdown as Record<string, unknown>) ?? {};
  const bloom_mastery = (analytics.bloom_mastery as Record<string, number>) ?? {};
  const performance_trend = (analytics.performance_trend as Array<{ score: number }>) ?? [];
  void ((analytics.hints_used as number) ?? 0);

  const totalScore = (score_breakdown?.total_score as number) || 0;
  const highestBloom = Object.entries(bloom_mastery).reduce(
    (best, [k, v]) => (v > best.val ? { key: k, val: v } : best),
    { key: 'remember', val: 0 }
  );

  const BLOOM_TO_MISSION: Record<string, string> = {
    remember: 'Phishing Awareness',
    understand: 'Password Security',
    apply: 'Social Engineering Defence',
    analyze: 'Privacy & Data Protection',
    evaluate: 'Network Security Fundamentals',
  };

  const bloomEntries = Object.entries(bloom_mastery);
  const weakestBloomKey = bloomEntries.length
    ? bloomEntries.sort(([, a], [, b]) => a - b)[0][0]
    : 'remember';
  const selectedScenarioTitle = String(
    (scenarios as Record<string, unknown>[]).find((s) => String(s?.scenario_id ?? s?._id ?? '') === scenarioId)?.title ?? ''
  );
  const completedIds = new Set(
    Object.entries(analyticsMap as Record<string, Record<string, unknown> | null>)
      .filter(([, entry]) => Number(entry?.overall_progress ?? 0) >= 100)
      .map(([id]) => id)
  );
  const completedCount = completedIds.size;
  const totalCount = Math.max(scenarioIds.length, 1);
  const completionRatio = completedCount / totalCount;

  const uncompletedScenarios = (scenarios as Record<string, unknown>[]).filter((scenario) => {
    const sid = String(scenario?.scenario_id ?? scenario?._id ?? '');
    if (!sid) return false;
    const entry = (analyticsMap as Record<string, Record<string, unknown> | null>)[sid];
    return Number(entry?.overall_progress ?? 0) < 100;
  });

  const preferredMissionHint = (BLOOM_TO_MISSION[weakestBloomKey] || 'Phishing Awareness').toLowerCase();
  const preferredScenario = uncompletedScenarios.find((scenario) => {
    const title = String(scenario?.title ?? '').toLowerCase();
    return preferredMissionHint.split(' ').some((token) => token.length > 3 && title.includes(token));
  });

  const fallbackScenario = uncompletedScenarios.find((scenario) => {
    const title = String(scenario?.title ?? '');
    return !selectedScenarioTitle || title.toLowerCase() !== selectedScenarioTitle.toLowerCase();
  });

  const recommendedMission = String(preferredScenario?.title ?? fallbackScenario?.title ?? BLOOM_TO_MISSION[weakestBloomKey] ?? 'Phishing Awareness');
  const recommendedReason = `Your weakest area is ${weakestBloomKey.charAt(0).toUpperCase() + weakestBloomKey.slice(1)}. This mission targets it directly.`;

  const topicData = [
    { topic: 'REMEMBER', label: 'REMEMBER', value: (bloom_mastery.remember || 0) },
    { topic: 'UNDERSTAND', label: 'UNDERSTAND', value: (bloom_mastery.understand || 0) },
    { topic: 'APPLY', label: 'APPLY', value: (bloom_mastery.apply || 0) },
    { topic: 'ANALYZE', label: 'ANALYZE', value: (bloom_mastery.analyze || 0) },
    { topic: 'EVALUATE', label: 'EVALUATE', value: (bloom_mastery.evaluate || 0) },
    { topic: 'CREATE', label: 'CREATE', value: (bloom_mastery.create || 0) },
  ];

  return (
    <div className={styles.analyticsPage}>
      <HudFrame title="OPERATIVE ANALYTICS">
        <div className={styles.summaryRow}>
          {[
            { label: 'MISSIONS COMPLETE', value: `${completedCount}/${totalCount}`, ring: true, pct: completionRatio },
            { label: 'ACCURACY', value: `${decision_accuracy}%`, ring: true, pct: decision_accuracy },
            { label: 'TOTAL SCORE', value: totalScore },
            { label: 'BLOOM PEAK', value: highestBloom.key.charAt(0).toUpperCase() + highestBloom.key.slice(1) },
          ].map((s, i) => (
            <motion.div
              key={s.label}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
            >
              <HudFrame className={styles.statCard}>
                {s.ring ? (
                  <ProgressRing
                    percentage={s.label === 'MISSIONS COMPLETE' ? (Number(s.pct || 0) * 100) : Number(s.pct || 0)}
                    size={64}
                    variant="cyan"
                  />
                ) : null}
                <div className={styles.statValue}>{s.value}</div>
                <div className={styles.statLabel}>{s.label}</div>
              </HudFrame>
            </motion.div>
          ))}
        </div>

        <HudFrame title="BLOOM'S TAXONOMY MASTERY" variant="magenta" className={styles.bloomSection}>
          {BLOOM_LEVELS.map((bl, i) => {
            const val = Math.round((bloom_mastery[bl.key] || 0));
            return (
              <div key={bl.key} className={styles.bloomBar}>
                <span className={styles.bloomLabel}>{bl.label}</span>
                <div className={styles.bloomTrack}>
                  <motion.div
                    className={`${styles.bloomFill} ${styles[bl.cls]}`}
                    initial={{ width: 0 }}
                    animate={{ width: `${val}%` }}
                    transition={{ duration: 1, delay: 0.3 + i * 0.1 }}
                  />
                </div>
                <span className={styles.bloomPct}>{val}%</span>
              </div>
            );
          })}
        </HudFrame>

        <HudFrame title="CHAPTER PERFORMANCE" variant="cyan" className={styles.chapterSection}>
          {performance_trend && performance_trend.length > 0 ? (
              <React.Suspense fallback={<div>Loading chart...</div>}>
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart
                    data={performance_trend.map((pt, i) => ({
                      name: `Ch ${i + 1}`,
                      score: pt.score,
                      fill: Object.values(BLOOM_COLORS)[i] || 'var(--neon-cyan)',
                    }))}
                    margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
                  >
                    <XAxis dataKey="name" stroke="var(--text-secondary)" tick={{ fontSize: 11 }} />
                    <YAxis stroke="var(--text-secondary)" tick={{ fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{ background: 'var(--bg-primary)', border: '1px solid var(--border-dim)', fontFamily: 'var(--font-mono)' }}
                      labelStyle={{ color: 'var(--text-primary)' }}
                    />
                    <Bar dataKey="score" radius={[4, 4, 0, 0]}>
                      {performance_trend.map((_, i) => (
                        <Cell key={i} fill={Object.values(BLOOM_COLORS)[i] || 'var(--neon-cyan)'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </React.Suspense>
          ) : (
            <div className={styles.chapterEmpty}>[ NO CHAPTER DATA RECORDED ]</div>
          )}
        </HudFrame>

        <div className={styles.bottomRow}>
          <HudFrame title="TOPIC RADAR" variant="cyan">
            <div className={styles.radarCenter}>
              <TopicRadar data={topicData} size={180} />
            </div>
          </HudFrame>

          <HudFrame title="LEARNING PATH" variant="magenta">
            <div className={styles.learningPath}>
              <div className={styles.pathTitle}>
                Recommended Next: {recommendedMission}
              </div>
              <div className={styles.pathReason}>
                {recommendedReason}
              </div>
            </div>
          </HudFrame>
        </div>
      </HudFrame>
    </div>
  );
}
