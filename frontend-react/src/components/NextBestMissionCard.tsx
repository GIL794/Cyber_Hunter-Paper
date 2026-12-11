import React, { useState, useEffect } from 'react';
import api from '../api';
import { HudFrame, NeonButton } from './ui';
import { scenarioToMissionIntel } from '../utils/missionIntelUtils';
import MissionIntel from './MissionIntel';
import styles from './NextBestMissionCard.module.css';

interface RecommendationResponse {
  scenario: Record<string, unknown>;
  reason?: string;
}

export interface NextBestMissionCardProps {
  className?: string;
  onSelectMission?: (scenario: Record<string, unknown>) => void;
  showMissionIntel?: boolean;
}

export default function NextBestMissionCard({
  className = '',
  onSelectMission,
  showMissionIntel = true,
}: NextBestMissionCardProps): JSX.Element | null {
  const [recommendation, setRecommendation] = useState<{
    scenario: Record<string, unknown>;
    reason: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchRecommendation = async () => {
      try {
        setLoading(true);
        const res = await api.get<RecommendationResponse>('/api/scenarios/recommend');
        if (res && res.scenario) {
          setRecommendation({
            scenario: res.scenario,
            reason: res.reason || 'Personalized based on your learning progress',
          });
        }
      } catch (err) {
        // Recommendation endpoint not critical; fail silently
        console.debug('Could not fetch recommendation:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchRecommendation();
  }, []);

  if (!recommendation || loading) {
    return null;
  }

  const { scenario, reason } = recommendation;
  const difficulty = String(scenario.difficulty || 'intermediate').toLowerCase();
  const difficultyLabel = difficulty === 'beginner' ? 'BEGINNER' : difficulty === 'advanced' ? 'ADVANCED' : 'INTERMEDIATE';
  const estimatedMinutes = Number(scenario.estimated_duration || 15);
  const missionIntel = scenarioToMissionIntel(scenario);

  const handleLaunchMission = () => {
    if (onSelectMission) {
      onSelectMission(scenario);
    }
  };

  return (
    <div className={`${styles.container} ${className}`}>
      <HudFrame title="PERSONALIZED NEXT MISSION" variant="cyan" className={styles.card}>
        <div className={styles.content}>
          <div className={styles.titleSection}>
            <h3 className={styles.missionTitle}>{String(scenario.title || 'Unknown Mission')}</h3>
            <p className={styles.reason}>{reason}</p>
          </div>

          <div className={styles.metaRow}>
            <span className={styles.difficulty}>{difficultyLabel}</span>
            <span className={styles.duration}>~{estimatedMinutes} min</span>
          </div>

          <div className={styles.actions}>
            <NeonButton
              variant="cyan"
              onClick={handleLaunchMission}
              className={styles.launchBtn}
            >
              LAUNCH MISSION
            </NeonButton>
          </div>
        </div>
      </HudFrame>

      {showMissionIntel && missionIntel && (
        <div className={styles.intelSection}>
          <MissionIntel {...missionIntel} />
        </div>
      )}
    </div>
  );
}
