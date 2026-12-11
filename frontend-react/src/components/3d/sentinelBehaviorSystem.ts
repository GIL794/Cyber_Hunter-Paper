import { ThreatLevel } from './threatUtils';

export type SentinelBehavior = 'follow' | 'alert' | 'guard' | 'retreat' | 'attack';

/**
 * Determine Sentinel behavior based on threat level and context
 * Gives the companion AI meaningful reactions to danger
 */
export function getSentinelBehavior(
    threatLevel: ThreatLevel,
    sentinelTier: number,
    playerTier: number,
    distanceToBeacon: number,
    playerVelocity: number
): SentinelBehavior {
    const tierGap = sentinelTier - Math.floor(playerTier / 4);
    
    // High threat + weak Sentinel = retreat toward safe zone
    if (threatLevel === 'critical' && tierGap <= 0) {
        return 'retreat';
    }
    
    // Under attack + strong Sentinel = engage
    if (threatLevel === 'danger' && tierGap > 0) {
        return 'attack';
    }
    
    // Moving quickly toward objective = guard the player's hack
    if (playerVelocity < 0.5 && distanceToBeacon < 20) {
        return 'guard';
    }
    
    // In danger zone = heightened alert
    if (threatLevel === 'danger' || threatLevel === 'critical') {
        return 'alert';
    }
    
    // Default: follow player
    return 'follow';
}

/**
 * Get Sentinel color based on behavior state
 * Provides visual feedback about companion status
 */
export function getBehaviorColor(behavior: SentinelBehavior, baseColor: string): string {
    switch (behavior) {
        case 'attack': return '#ff0040';    // Red - aggressive
        case 'guard': return '#ffff00';     // Yellow - alert
        case 'alert': return '#ff8800';     // Orange - cautious
        case 'retreat': return '#ff00e5';   // Magenta - defensive
        case 'follow':
        default: return baseColor;          // Cyan - neutral
    }
}

/**
 * Get Sentinel animation pace multiplier based on behavior
 */
export function getBehaviorAnimSpeed(behavior: SentinelBehavior): number {
    switch (behavior) {
        case 'attack': return 1.8;          // Fast and aggressive
        case 'alert': return 1.3;           // Heightened
        case 'guard': return 0.8;           // Calm and steady
        case 'retreat': return 2.0;         // Flee speed
        case 'follow':
        default: return 1.0;                // Normal
    }
}

/**
 * Get Sentinel speaking tone based on threat
 */
export function getSentinelTone(threatLevel: ThreatLevel, behavior: SentinelBehavior): string {
    if (behavior === 'alert' || behavior === 'retreat') {
        return threatLevel === 'critical' ? 'urgent' : 'concerned';
    }
    if (behavior === 'attack') {
        return 'aggressive';
    }
    if (behavior === 'guard') {
        return 'supportive';
    }
    return 'neutral';
}
