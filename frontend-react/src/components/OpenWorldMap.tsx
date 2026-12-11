import React from 'react';
import './OpenWorldMap.css';

const missions = [
  { id: 1, name: 'Core Exchange', location: { x: 15, y: 24 }, status: 'available', zone: 'DOWNTOWN', threat: 'SAFE', availableMissions: 2 },
  { id: 2, name: 'Transit Relay', location: { x: 46, y: 37 }, status: 'locked', zone: 'INDUSTRIAL', threat: 'ACTIVE THREAT', availableMissions: 0 },
  { id: 3, name: 'Data Vault Axis', location: { x: 36, y: 66 }, status: 'available', zone: 'FINANCIAL', threat: 'SAFE', availableMissions: 1 },
  { id: 4, name: 'West Grid Node', location: { x: 71, y: 28 }, status: 'locked', zone: 'RESIDENTIAL', threat: 'BREACH', availableMissions: 0 },
  { id: 5, name: 'Signal Spine', location: { x: 24, y: 58 }, status: 'available', zone: 'HARBOUR', threat: 'SAFE', availableMissions: 3 },
];

interface OpenWorldMapProps {
  onSelectMission: (missionId: number) => void;
  hackedCount?: number;
  targetLocked?: boolean;
  sentinelTier?: number;
}

export default function OpenWorldMap({
  hackedCount = 0,
  targetLocked = false,
  sentinelTier = 1,
}: OpenWorldMapProps): JSX.Element {
  return (
    <div className="open-world-map" role="region" aria-label="Open world tactical map">
      <div className="map-header">
        <h3 className="map-title"><span className="bracket">[</span> // NETWORK TOPOLOGY <span className="bracket">]</span></h3>
        <span className={`link-status ${targetLocked ? 'locked' : 'idle'}`}>
          {targetLocked ? 'TARGET LOCKED' : 'LINK ACTIVE'}
        </span>
      </div>

      <div className="node-list">
        {missions.map((m) => (
          <div key={m.id} className="node-row">
            <span className={`node-dot ${m.status === 'available' ? 'online' : 'restricted'}`} />
            <span className="node-name">{m.name.toUpperCase()}</span>
            <span className="district-badge">{m.zone}</span>
            {m.availableMissions > 0 && (
              <span className="number-badge">{m.availableMissions}</span>
            )}
          </div>
        ))}
      </div>

      <div className="map-status-row">
        <span>BREACHES: <span className={`breach-value ${hackedCount > 0 ? 'active' : ''}`}>{hackedCount}</span></span>
        <span className="sentinel-badge">SENTINEL T{sentinelTier}</span>
      </div>

      <div className="map-legend">
        <div className="legend-item"><span className="legend-dot-online">●</span> Online Node</div>
        <div className="legend-item"><span className="legend-dot-restricted">●</span> Restricted</div>
      </div>
    </div>
  );
}
