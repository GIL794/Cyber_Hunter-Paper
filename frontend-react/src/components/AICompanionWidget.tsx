import React from 'react';
import './AICompanionWidget.css';

interface UserStats {
  xp?: number;
  strengths?: string[];
  weaknesses?: string[];
}

interface MissionOutcome {
  summary?: string;
}

interface AICompanionWidgetProps {
  userStats?: UserStats;
  missionOutcome?: MissionOutcome;
  npcLevel?: number;
}

export default function AICompanionWidget({
  userStats = { xp: 0, strengths: [], weaknesses: [] },
  missionOutcome = { summary: '—' },
  npcLevel = 1,
}: AICompanionWidgetProps): JSX.Element {
  const strengths = userStats.strengths ?? [];
  const weaknesses = userStats.weaknesses ?? [];

  return (
    <div className={`ai-companion-widget npc-tier-${npcLevel}`}>
      <div className="npc-avatar">
        <img src={`/assets/npc/npc-tier-${npcLevel}.png`} alt="AI Companion" />
      </div>
      <div className="npc-info">
        <h3>AI Companion</h3>
        <p>Level: {npcLevel}</p>
        <p>XP: {userStats.xp ?? 0}</p>
        <p>Last Mission: {missionOutcome.summary ?? '—'}</p>
        <p>Strengths: {strengths.join(', ')}</p>
        <p>Weaknesses: {weaknesses.join(', ')}</p>
      </div>
      <div className="npc-actions">
        <button type="button">Get Hint</button>
        <button type="button">Debrief</button>
        <button type="button">Suggest Next Mission</button>
      </div>
    </div>
  );
}
