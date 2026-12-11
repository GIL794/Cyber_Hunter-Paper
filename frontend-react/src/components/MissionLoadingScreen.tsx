import React, { useState, useEffect } from 'react';
import { DataTicker } from './ui';
import BinaryRain from './ui/BinaryRain';
import styles from './MissionLoadingScreen.module.css';

interface MissionLoadingScreenProps {
  missionName?: string;
  threatLevel?: string;
  progress?: number;
  isGlobal?: boolean;
  backendStatus?: 'checking' | 'online' | 'offline';
}

const SENTINEL_BRIEFINGS: Record<string, string> = {
  phishing: 'Operative, we have detected a sophisticated phishing campaign targeting the target network. Proceed with caution — one wrong click could compromise the entire operation.',
  password: 'Intel suggests weak credential hygiene across the target organisation. Your objective: identify and exploit authentication weaknesses before the adversary does.',
  social_engineering: 'This mission requires social manipulation. The target has been identified. Extract sensitive data through conversation — no trace, no suspicion.',
  network: 'Network anomalies detected on the target infrastructure. Analyse traffic patterns and neutralise the intrusion vector before critical data exfiltrates.',
  default: 'Mission parameters loaded. All systems nominal. Remember your training, Operative — one mistake can compromise everything.',
};

const cheatsheet = 'WASD: MOVE · MOUSE: LOOK · E: INSPECT · ESC: PAUSE';

function getThreatClass(level: string): string {
  const normalized = (level || '').toLowerCase();
  if (normalized.includes('critical')) return styles.threatCritical;
  if (normalized.includes('high') || normalized.includes('advanced') || normalized.includes('expert')) return styles.threatHigh;
  if (normalized.includes('medium') || normalized.includes('intermediate')) return styles.threatMedium;
  return styles.threatLow;
}

function getBriefing(missionName: string, isGlobal: boolean): string {
  if (isGlobal) return "Initializing secure uplink to Cyber Hunter Hub. Parsing agent metrics and loading dynamic 3D operative assets. Standby for deployment vector.";
  const lower = missionName.toLowerCase();
  if (lower.includes('phishing') || lower.includes('email')) return SENTINEL_BRIEFINGS.phishing;
  if (lower.includes('password')) return SENTINEL_BRIEFINGS.password;
  if (lower.includes('social')) return SENTINEL_BRIEFINGS.social_engineering;
  if (lower.includes('network')) return SENTINEL_BRIEFINGS.network;
  return SENTINEL_BRIEFINGS.default;
}

export default function MissionLoadingScreen({
  missionName = '',
  threatLevel = 'LOW',
  progress = 0,
  isGlobal = false,
  backendStatus = 'checking',
}: MissionLoadingScreenProps): JSX.Element {
  const [displayedText, setDisplayedText] = useState('');
  const briefing = getBriefing(missionName, isGlobal);

  // Typewriter effect for the briefing text
  useEffect(() => {
    setDisplayedText('');
    let idx = 0;
    const interval = setInterval(() => {
      if (idx >= briefing.length) { clearInterval(interval); return; }
      setDisplayedText(briefing.slice(0, idx + 1));
      idx++;
    }, 18);
    return () => clearInterval(interval);
  }, [briefing]);

  const threatDisplayLabel =
    threatLevel.toUpperCase() === 'BEGINNER' ? 'LOW' :
      threatLevel.toUpperCase() === 'INTERMEDIATE' ? 'MEDIUM' :
        threatLevel.toUpperCase() === 'ADVANCED' ? 'HIGH' :
          threatLevel.toUpperCase() === 'EXPERT' ? 'CRITICAL' :
            threatLevel.toUpperCase();

  return (
    <div className={styles.loadingWrap}>
      <BinaryRain
        density={0.8}
        speed={1.2}
        opacity={0.85}
        color="cyan"
      />

      <div className={styles.header}>
        <DataTicker
          items={
            isGlobal
              ? ['UPLINK ESTABLISHED', 'SYNCING AGENT PROFILE...', 'LOADING ASSETS', 'SECURE CHANNEL ACTIVE']
              : ['UPLINK ESTABLISHED', 'ENCRYPTED CHANNEL SECURED', 'SATELLITE HANDSHAKE OK', 'DOWNLOADING DOSSIER...']
          }
        />
        <div className={styles.intelBadge}>[{isGlobal ? 'SYSTEM UPLINK' : 'CLASSIFIED INTEL'}]</div>
        <span className={styles.missionLabel}>▸ {isGlobal ? 'SYSTEM INITIALIZATION' : 'MISSION BRIEFING'}</span>
        <span className={styles.mission}>{isGlobal ? 'LOADING FRONTEND ASSETS' : (missionName || 'CLASSIFIED')}</span>
        {isGlobal && (
          <span
            className={`${styles.linkStatus} ${
              backendStatus === 'online'
                ? styles.linkOnline
                : backendStatus === 'offline'
                  ? styles.linkOffline
                  : styles.linkChecking
            }`}
          >
            API LINK: {backendStatus.toUpperCase()}
          </span>
        )}
        {!isGlobal && (
          <span className={`${styles.threatBadge} ${getThreatClass(threatLevel)}`}>
            ⚡ THREAT: {threatDisplayLabel}
          </span>
        )}
      </div>

      <div className={styles.briefing}>
        <span className={styles.briefingLabel}>&gt; SENTINEL AI BRIEFING</span>
        {displayedText}
        <span className={styles.cursor}>█</span>
      </div>

      <div className={styles.cheatsheet}>{cheatsheet}</div>

      <div className={styles.progressBarWrap}>
        <div className={styles.progressTrack}>
          <div className={styles.progressBar} style={{ width: `${Math.max(2, progress)}%` }} />
        </div>
        <span className={styles.progressLabel}>[LOADING {progress}%]</span>
      </div>
    </div>
  );
}
