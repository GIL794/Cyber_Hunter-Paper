export type ThreatLevel = 'safe' | 'caution' | 'danger' | 'critical';

export function getThreatColor(level: ThreatLevel): string {
    switch (level) {
        case 'safe': return '#00ff66';
        case 'caution': return '#ffff00';
        case 'danger': return '#ff8800';
        case 'critical': return '#ff0040';
        default: return '#00f0ff';
    }
}

export function getThreatGlow(level: ThreatLevel): number {
    switch (level) {
        case 'safe': return 0.12;
        case 'caution': return 0.18;
        case 'danger': return 0.24;
        case 'critical': return 0.32;
        default: return 0.16;
    }
}

/**
 * Calculate threat level based on player position in world
 * Creates concentric threat zones from center
 */
export function calculateThreatLevel(playerX: number, playerZ: number): ThreatLevel {
    const distFromCenter = Math.hypot(playerX, playerZ);

    if (distFromCenter < 25) return 'safe';      // Central plaza
    if (distFromCenter < 50) return 'caution';   // Inner rings
    if (distFromCenter < 80) return 'danger';    // Outer edges
    return 'critical';                            // Perimeter
}

/**
 * Sentinel threat level based on player level and proximity
 * Used for in-mission difficulty scaling
 */
export function getSentinelThreatLevel(playerLevel: number, sentinelTier: number): ThreatLevel {
    const levelDifference = sentinelTier - Math.floor(playerLevel / 4);
    
    if (levelDifference <= -2) return 'safe';
    if (levelDifference <= 0) return 'caution';
    if (levelDifference === 1) return 'danger';
    return 'critical';
}
