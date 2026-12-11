import type { SentinelTier } from '../types';

/**
 * Derive user level from experience points.
 * User level progression: level = floor(xp / 100) + 1
 */
export function levelFromXP(xp: number): number {
  const xpValue = typeof xp === 'number' ? xp : 0;
  return Math.floor(xpValue / 100) + 1;
}

/**
 * Derive sentinel tier from companion or user level.
 */
export function getSentinelTier(level: number): SentinelTier {
  const lvl = typeof level === 'number' ? level : 1;
  if (lvl >= 8) {
    return {
      tier: 3,
      label: 'TIER 3 — ADVANCED',
      color: 'var(--neon-yellow)',
      description:
        'Advanced neural capabilities online. Visor active. Expert-level analysis and MITRE ATT&CK framework integration enabled.',
    };
  }
  if (lvl >= 4) {
    return {
      tier: 2,
      label: 'TIER 2 — ENHANCED',
      color: 'var(--neon-magenta)',
      description:
        'Enhanced threat analysis unlocked. Antenna uplink active. Technical depth and real-world incident references enabled.',
    };
  }
  return {
    tier: 1,
    label: 'TIER 1 — INITIALISED',
    color: 'var(--neon-cyan)',
    description:
      'Basic threat detection active. Hints and guided explanations available.',
  };
}

/**
 * Calculate XP required for the next level.
 */
export function getXPToNextLevel(xp: number): number {
  const xpValue = typeof xp === 'number' ? xp : 0;
  return 100 - (xpValue % 100);
}
