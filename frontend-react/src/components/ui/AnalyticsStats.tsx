import React from 'react';

export interface AnalyticsStatsProps {
  riskProfile: string;
  decisionStyle: string;
  tacticalDepth: string;
  perseverance: string;
}

const AnalyticsStats: React.FC<AnalyticsStatsProps> = ({ riskProfile, decisionStyle, tacticalDepth, perseverance }) => (
  <div style={{ padding: '8px 0', color: '#ff0', fontSize: '1em' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
      <span>Risk Profile</span>
      <span>{riskProfile}</span>
    </div>
    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
      <span>Decision Style</span>
      <span>{decisionStyle}</span>
    </div>
    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
      <span>Tactical Depth</span>
      <span>{tacticalDepth}</span>
    </div>
    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
      <span>Perseverance</span>
      <span>{perseverance}</span>
    </div>
  </div>
);

export default AnalyticsStats;
