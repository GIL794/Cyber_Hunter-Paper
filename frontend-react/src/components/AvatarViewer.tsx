import React from 'react';
import styles from './AvatarViewer.module.css';

interface AvatarViewerProps {
  avatar?: Record<string, unknown> | null;
  items?: unknown[];
  companionData?: unknown;
  layoutMode?: string;
}

function AvatarViewer({ avatar, items, companionData: _companionData, layoutMode: _layoutMode }: AvatarViewerProps): JSX.Element {
  void _companionData;
  void _layoutMode;
  // Show full avatar with wearables when we have avatar and either a name or equipped items to display
  const equipped = (items || []) as Record<string, unknown>[];
  const hasEquipped = equipped.length > 0;
  const hasName = !!(avatar?.name as string);
  const showSilhouetteOnly = !avatar || (!hasName && !hasEquipped);

  return (
    <div className={styles.avatarViewer}>
      <svg viewBox="0 0 200 380" className={styles.avatarSvg}>
        <defs>
          <filter id="gl3" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="2" result="blur" />
            <feColorMatrix in="blur" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" result="glow" />
            <feMerge>
              <feMergeNode in="glow" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        {/* Avatar silhouette */}
        {showSilhouetteOnly ? (
          <g>
            <path d={HEAD_PATH} className={styles.silhouette} />
            <path d={TORSO_PATH} className={styles.silhouette} />
            <path d={LEFT_THIGH_PATH} className={styles.silhouette} />
            <path d={RIGHT_THIGH_PATH} className={styles.silhouette} />
            <path d={LEFT_SHIN_PATH} className={styles.silhouette} />
            <path d={RIGHT_SHIN_PATH} className={styles.silhouette} />
            <path d={LEFT_BOOT_PATH} className={styles.silhouette} />
            <path d={RIGHT_BOOT_PATH} className={styles.silhouette} />
            <path d={LEFT_FOREARM_PATH} className={styles.silhouette} />
            <path d={RIGHT_FOREARM_PATH} className={styles.silhouette} />
          </g>
        ) : (
          <g>
            {/* Render equipped items as overlays */}
            {equipped.map((item, idx) => (
              <React.Fragment key={idx}>
                {item.slot === 'head' && <path d={HEAD_PATH} className={(styles as Record<string, string>)[item.rarity as string] || styles.equipped} />}
                {item.slot === 'torso' && <path d={TORSO_PATH} className={(styles as Record<string, string>)[item.rarity as string] || styles.equipped} />}
                {item.slot === 'legs' && <path d={LEFT_THIGH_PATH} className={(styles as Record<string, string>)[item.rarity as string] || styles.equipped} />}
                {item.slot === 'legs' && <path d={RIGHT_THIGH_PATH} className={(styles as Record<string, string>)[item.rarity as string] || styles.equipped} />}
                {item.slot === 'feet' && <path d={LEFT_BOOT_PATH} className={(styles as Record<string, string>)[item.rarity as string] || styles.equipped} />}
                {item.slot === 'feet' && <path d={RIGHT_BOOT_PATH} className={(styles as Record<string, string>)[item.rarity as string] || styles.equipped} />}
              </React.Fragment>
            ))}
            {/* Always show silhouette base */}
            <path d={HEAD_PATH} className={styles.silhouette} />
            <path d={TORSO_PATH} className={styles.silhouette} />
            <path d={LEFT_THIGH_PATH} className={styles.silhouette} />
            <path d={RIGHT_THIGH_PATH} className={styles.silhouette} />
            <path d={LEFT_SHIN_PATH} className={styles.silhouette} />
            <path d={RIGHT_SHIN_PATH} className={styles.silhouette} />
            <path d={LEFT_BOOT_PATH} className={styles.silhouette} />
            <path d={RIGHT_BOOT_PATH} className={styles.silhouette} />
            <path d={LEFT_FOREARM_PATH} className={styles.silhouette} />
            <path d={RIGHT_FOREARM_PATH} className={styles.silhouette} />
          </g>
        )}
      </svg>
      <div className={styles.ticker}>SYS.SCAN // HUD LINK // SLOT MAP ACTIVE</div>
      <div className={styles.glitch} />
      <div className={styles.hudBot}>◈ GEAR {equipped.length}/7</div>
    </div>
  );
}

export default AvatarViewer;

const HEAD_PATH = [
  'M78 10 L84 4 L116 4 L122 10 L122 34 L116 42 L84 42 L78 34 Z',
  'M90 42 L90 56 L110 56 L110 42',
].join(' ');

const TORSO_PATH = [
  'M58 56 L78 48 L122 48 L142 56',
  'L158 82 L164 112 L166 150 L154 156',
  'L144 130 L140 96 L130 82 L130 162',
  'L122 174 L78 174 L70 162 L70 82',
  'L60 96 L56 130 L46 156 L34 150',
  'L36 112 L42 82 L58 56 Z',
].join(' ');

const LEFT_THIGH_PATH = [
  'M68 174 L98 174 L94 244 L64 244 Z',
].join(' ');

const RIGHT_THIGH_PATH = [
  'M102 174 L132 174 L136 244 L106 244 Z',
].join(' ');

const LEFT_SHIN_PATH = [
  'M64 244 L94 244 L92 320 L62 320 Z',
].join(' ');

const RIGHT_SHIN_PATH = [
  'M106 244 L136 244 L140 320 L110 320 Z',
].join(' ');

const LEFT_BOOT_PATH = [
  'M60 320 L94 320 L102 346 L74 356 L50 350 L56 334 Z',
].join(' ');

const RIGHT_BOOT_PATH = [
  'M110 320 L144 320 L154 334 L160 350 L136 356 L108 346 Z',
].join(' ');

const LEFT_FOREARM_PATH = [
  'M54 96 L46 114 L40 136 L42 146 L48 146 L52 132 L56 110 Z',
].join(' ');

const RIGHT_FOREARM_PATH = [
  'M144 96 L152 114 L158 136 L156 146 L150 146 L146 132 L142 110 Z',
].join(' ');
