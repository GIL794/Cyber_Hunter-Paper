import React from 'react';

export interface CompanionStatsProps {
  companionLevel: number;
  companionXP: number;
  bondLevel: number;
  tier: number;
}

const CompanionStats: React.FC<CompanionStatsProps> = ({ companionLevel, companionXP, bondLevel, tier }) => (
  <div style={{ padding: '8px 0', color: '#0ff', fontSize: '1em' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
      <span>Companion Level</span>
      <span>{companionLevel}</span>
    </div>
    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
      <span>Companion XP</span>
      <span>{companionXP}</span>
    </div>
    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
      <span>Bond Level</span>
      <span>{bondLevel}</span>
    </div>
    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
      <span>Tier</span>
      <span>{tier}</span>
    </div>
  </div>
);

export default CompanionStats;
