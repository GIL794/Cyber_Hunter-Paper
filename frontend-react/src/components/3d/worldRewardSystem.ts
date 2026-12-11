import { ThreatLevel } from './threatUtils';

export interface WorldReward {
    xp: number;
    name: string;
    bonus?: boolean;
}

/**
 * Calculate XP reward for hacking a target based on threat level
 * Higher threat = better rewards for player progression
 */
export function getHackReward(threatLevel: ThreatLevel, demoCount: number, isFirstHack: boolean): WorldReward {
    let baseXp = 10;
    
    switch (threatLevel) {
        case 'critical': baseXp = 50; break;
        case 'danger': baseXp = 35; break;
        case 'caution': baseXp = 20; break;
        case 'safe': baseXp = 10; break;
    }
    
    // Bonus for first hack in session
    let xp = baseXp;
    let bonus = false;
    
    if (isFirstHack) {
        xp = Math.floor(baseXp * 1.5);
        bonus = true;
    } else if (demoCount > 2) {
        // Slight reduction for spam clicking
        xp = Math.max(Math.floor(baseXp * 0.7), 5);
    }
    
    return {
        xp,
        name: `EXPLOIT [${threatLevel.toUpperCase()}]`,
        bonus,
    };
}

/**
 * Calculate XP for mission completion
 */
export function getMissionCompleteReward(threatLevel: ThreatLevel, timeSeconds: number): WorldReward {
    let baseXp = 100;
    
    switch (threatLevel) {
        case 'critical': baseXp = 300; break;
        case 'danger': baseXp = 200; break;
        case 'caution': baseXp = 150; break;
        case 'safe': baseXp = 100; break;
    }
    
    // Time bonus (faster = more XP, cap at 2x)
    const timeMultiplier = Math.min(2, Math.max(0.5, 300 / timeSeconds));
    const xp = Math.floor(baseXp * timeMultiplier);
    
    return {
        xp,
        name: `MISSION_COMPLETE [${threatLevel.toUpperCase()}]`,
        bonus: timeMultiplier > 1.3,
    };
}

/**
 * Calculate milestone/level progress
 */
export function calculateLevelProgress(currentXp: number, levelUpThreshold: number): { progress: number; isLevelUp: boolean } {
    const progress = (currentXp % levelUpThreshold) / levelUpThreshold;
    const isLevelUp = currentXp % levelUpThreshold === 0 && currentXp > 0;
    
    return { progress: Math.min(progress, 1), isLevelUp };
}
