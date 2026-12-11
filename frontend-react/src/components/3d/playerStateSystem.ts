/**
 * Real gameplay state for Open World
 * Tracks player health, resources, objective progress
 */

export interface PlayerState {
    health: number;           // 0-100, depletes in danger zones
    firewall: number;         // 0-100, defensive resource
    bandwidth: number;        // 0-100, ability to hack
    objectivesCompleted: number;
    dataCollected: number;    // Key objective metric
}

export interface OpenWorldObjective {
    id: string;
    targetSystemId: string;
    dataRequired: number;
    dataCollected: number;
    isComplete: boolean;
    threatLevel: 'safe' | 'caution' | 'danger' | 'critical';
}

type ThreatLevel = 'safe' | 'caution' | 'danger' | 'critical';
type SentinelBehavior = 'follow' | 'alert' | 'guard' | 'retreat' | 'attack';

export const INITIAL_PLAYER_STATE: PlayerState = {
    health: 100,
    firewall: 80,
    bandwidth: 100,
    objectivesCompleted: 0,
    dataCollected: 0,
};

/**
 * Apply threat zone damage to player state over time
 */
export function applyThreatDamage(
    state: PlayerState,
    threatLevel: ThreatLevel,
    deltaSeconds: number
): PlayerState {
    const damagePerSecond = {
        safe: 0,
        caution: 1,
        danger: 3,
        critical: 8,
    };

    const damage = damagePerSecond[threatLevel] * deltaSeconds;

    return {
        ...state,
        health: Math.max(0, state.health - damage),
    };
}

/**
 * Player recovers slowly in safe zones
 */
export function applyZoneRecovery(
    state: PlayerState,
    threatLevel: ThreatLevel,
    deltaSeconds: number
): PlayerState {
    if (threatLevel !== 'safe') return state;

    return {
        ...state,
        health: Math.min(100, state.health + 2 * deltaSeconds),
        firewall: Math.min(100, state.firewall + 2.5 * deltaSeconds),
        bandwidth: Math.min(100, state.bandwidth + 1.5 * deltaSeconds),
    };
}

/**
 * Resource drain during active hacking
 */
export function applyHackingCost(state: PlayerState, threatLevel: 'safe' | 'caution' | 'danger' | 'critical'): PlayerState {
    const bandwidthCost = {
        safe: 5,
        caution: 8,
        danger: 12,
        critical: 20,
    };

    const firewallCost = threatLevel === 'critical' ? 5 : threatLevel === 'danger' ? 3 : 0;

    return {
        ...state,
        bandwidth: Math.max(0, state.bandwidth - bandwidthCost[threatLevel]),
        firewall: Math.max(0, state.firewall - firewallCost),
    };
}

/**
 * Sentinel defensive support reduces effective threat by tier + behavior.
 * Returns adjusted threat level that should be used for damage calculations.
 */
export function getMitigatedThreatLevel(
    threatLevel: ThreatLevel,
    sentinelTier: number,
    behavior: SentinelBehavior
): ThreatLevel {
    if (threatLevel === 'safe') return 'safe';

    const tierMitigationSteps = sentinelTier >= 3 ? 2 : sentinelTier >= 2 ? 1 : 0;
    const behaviorMitigationSteps = behavior === 'guard' || behavior === 'retreat' ? 1 : 0;
    const totalMitigation = Math.min(2, tierMitigationSteps + behaviorMitigationSteps);

    const levels: ThreatLevel[] = ['safe', 'caution', 'danger', 'critical'];
    const currentIndex = levels.indexOf(threatLevel);
    const nextIndex = Math.max(0, currentIndex - totalMitigation);
    return levels[nextIndex];
}

/**
 * Gain experience and data from objectives
 */
export function completeObjective(state: PlayerState, threat: 'safe' | 'caution' | 'danger' | 'critical', dataAmount: number): PlayerState {
    return {
        ...state,
        objectivesCompleted: state.objectivesCompleted + 1,
        dataCollected: state.dataCollected + dataAmount,
    };
}

/**
 * Calculate player status for UI display
 */
export function getPlayerStatus(state: PlayerState): string {
    if (state.health < 20) return 'CRITICAL';
    if (state.health < 50) return 'WARNING';
    if (state.bandwidth < 30 || state.firewall < 25) return 'DEPLETED';
    return 'OPERATIONAL';
}
