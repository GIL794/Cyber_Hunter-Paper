import React, { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { queryKeys } from '../queryKeys';
import api from '../api';
import AnalyticsDashboard from '../components/AnalyticsDashboard';
import MissionIntel, { scenarioToMissionIntel } from '../components/MissionIntel';
import NextBestMissionCard from '../components/NextBestMissionCard';
import BinaryRain from '../components/ui/BinaryRain';
import { HudFrame, NeonButton, RouteState } from '../components/ui';
import styles from './AnalyticsPage.module.css';

/**
 * Standalone Analytics page at /analytics.
 * Resolves current user and scenario list, then shows AnalyticsDashboard
 * with optional scenario selector using authenticated me-scoped analytics.
 */
export default function AnalyticsPage(): JSX.Element {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [selectedScenarioId, setSelectedScenarioId] = useState<string | null>(null);
  const pageRain = (
    <BinaryRain
      density={0.8}
      speed={1.2}
      opacity={0.85}
      color="cyan"
    />
  );

  // Single query — shares cache with Dashboard (same key)
  const { data: scenarios = [], isLoading: loading } = useQuery({
    queryKey: queryKeys.scenarios(),
    enabled: !!user,
    queryFn: async () => {
      const res = await api.get<unknown[] | { data?: unknown[] }>('/api/scenarios/');
      const list = Array.isArray(res) ? res : (res as { data?: unknown[] })?.data ?? [];
      return (Array.isArray(list) ? list : []) as Array<Record<string, unknown>>;
    },
  });

  // Auto-select first scenario when list loads
  useEffect(() => {
    if (scenarios.length > 0 && !selectedScenarioId) {
      const firstId = (scenarios[0].scenario_id as string) ?? (scenarios[0]._id as string) ?? null;
      setSelectedScenarioId(firstId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenarios]);

  const selectedScenario = selectedScenarioId
    ? scenarios.find((scenario) => {
      const sid = (scenario.scenario_id as string) ?? (scenario._id as string) ?? null;
      return sid === selectedScenarioId;
    })
    : null;

  const selectedScenarioIntel = selectedScenario ? scenarioToMissionIntel(selectedScenario) : null;

  const handleLaunchRecommendedMission = (scenario: Record<string, unknown>) => {
    const scenarioId = (scenario.scenario_id as string) ?? (scenario._id as string) ?? null;
    if (scenarioId) {
      navigate(`/play/${scenarioId}`);
    }
  };

  if (loading) {
    return (
      <div className={`${styles.wrap} route-content-container route-content-fill`}>
        {pageRain}
        <RouteState title="ANALYTICS" message="Loading..." />
      </div>
    );
  }

  if (!user) {
    return (
      <div className={`${styles.wrap} route-content-container route-content-fill`}>
        {pageRain}
        <RouteState
          title="ANALYTICS"
          message="Please log in to view your analytics."
          actions={(
            <NeonButton variant="cyan" onClick={() => navigate('/')}>
              Go to Dashboard
            </NeonButton>
          )}
        />
      </div>
    );
  }

  if (scenarios.length === 0) {
    return (
      <div className={`${styles.wrap} route-content-container route-content-fill`}>
        {pageRain}
        <RouteState
          title="ANALYTICS"
          message="Complete a mission to see your operative analytics."
          actions={(
            <NeonButton variant="cyan" onClick={() => navigate('/')}>
              Go to Dashboard
            </NeonButton>
          )}
        />
      </div>
    );
  }

  return (
    <div className={`${styles.wrap} route-content-container route-content-fill`}>
      {pageRain}
      {scenarios.length > 1 && (
        <div className={styles.selectorRow}>
          <HudFrame title="SELECT MISSION" className={styles.selectorFrame}>
            <select
              className={styles.select}
              value={selectedScenarioId ?? ''}
              onChange={(e) => setSelectedScenarioId(e.target.value || null)}
              aria-label="Select scenario for analytics"
            >
              {scenarios.map((s) => {
                const sid = (s.scenario_id ?? s._id) as string;
                const title = (s.title ?? sid) as string;
                return (
                  <option key={sid} value={sid}>
                    {title}
                  </option>
                );
              })}
            </select>
          </HudFrame>
        </div>
      )}
      {selectedScenarioIntel && (
        <div className={styles.intelSection}>
          <MissionIntel {...selectedScenarioIntel} />
        </div>
      )}
      {selectedScenarioId && (
        <AnalyticsDashboard scenarioId={selectedScenarioId} />
      )}
      <div className={styles.recommendationSection}>
        <NextBestMissionCard
          showMissionIntel={false}
          onSelectMission={handleLaunchRecommendedMission}
        />
      </div>
    </div>
  );
}
