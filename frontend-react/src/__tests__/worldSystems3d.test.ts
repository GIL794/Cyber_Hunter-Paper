import { describe, test, expect } from 'vitest';
import {
  NPC_ROLE_DEFAULTS,
  canNPCDetectPlayer,
  getDefaultDialogueForRole,
  getNPCReaction,
  type NPCCharacterData,
  type NPCRole,
} from '../components/3d/npcSystem';
import {
  getSentinelBehavior,
  getBehaviorColor,
  getBehaviorAnimSpeed,
  getSentinelTone,
  type SentinelBehavior,
} from '../components/3d/sentinelBehaviorSystem';
import {
  getThreatColor,
  getThreatGlow,
  calculateThreatLevel,
  getSentinelThreatLevel,
  type ThreatLevel,
} from '../components/3d/threatUtils';
import {
  getHackReward,
  getMissionCompleteReward,
  calculateLevelProgress,
} from '../components/3d/worldRewardSystem';
import {
  missionWorldPositions,
  getMissionWorldPosition,
} from '../components/3d/missionNodes';

function makeNpc(overrides: Partial<NPCCharacterData> = {}): NPCCharacterData {
  return {
    id: 'npc-1',
    role: 'guard',
    position: [0, 0, 0],
    name: 'Agent Vale',
    hpMax: 80,
    hp: 80,
    speed: 0.8,
    detectionRange: 30,
    threatThreshold: 0.3,
    ...overrides,
  };
}

describe('npcSystem', () => {
  test('defines defaults for all six NPC roles', () => {
    const roles: NPCRole[] = ['guard', 'civilian', 'informant', 'target', 'vendor', 'hacker'];
    for (const role of roles) {
      expect(NPC_ROLE_DEFAULTS[role].hpMax).toBeGreaterThan(0);
      expect(NPC_ROLE_DEFAULTS[role].detectionRange).toBeGreaterThan(0);
    }
  });

  test('canNPCDetectPlayer scales range with world threat level and respects default range', () => {
    expect(canNPCDetectPlayer([0, 0, 0], [20, 0, 0], 'safe', {})).toBe(true);
    expect(canNPCDetectPlayer([0, 0, 0], [21, 0, 0], 'safe', {})).toBe(false);
    // Caution multiplier 1.2 => 20 * 1.2 = 24
    expect(canNPCDetectPlayer([0, 0, 0], [23, 0, 0], 'caution', {})).toBe(true);
    // Danger multiplier 1.5 => 10 * 1.5 = 15
    expect(canNPCDetectPlayer([0, 0, 0], [15, 0, 0], 'danger', { detectionRange: 10 })).toBe(true);
    expect(canNPCDetectPlayer([0, 0, 0], [16, 0, 0], 'danger', { detectionRange: 10 })).toBe(false);
    // Critical multiplier 2.0 => 10 * 2.0 = 20
    expect(canNPCDetectPlayer([0, 0, 0], [20, 0, 0], 'critical', { detectionRange: 10 })).toBe(true);
  });

  test('getDefaultDialogueForRole returns populated trees for each role and empty for unknown', () => {
    const roles: NPCRole[] = ['guard', 'civilian', 'informant', 'target', 'vendor', 'hacker'];
    for (const role of roles) {
      const tree = getDefaultDialogueForRole(role, 'Cipher');
      expect(tree.length).toBeGreaterThan(0);
      expect(tree[0].text).toContain('Cipher');
    }
    expect(getDefaultDialogueForRole('unknown' as NPCRole, 'Ghost')).toEqual([]);
  });

  test('getNPCReaction handles dead, guard, civilian, target, and passive roles', () => {
    expect(getNPCReaction(makeNpc({ hp: 0 }), 'safe', 'far')).toBe('dead');

    // Guard thresholds: > 0.6 alert, > 0.3 walking, else idle
    expect(getNPCReaction(makeNpc({ role: 'guard' }), 'safe', 'far')).toBe('idle');
    expect(getNPCReaction(makeNpc({ role: 'guard' }), 'safe', 'medium')).toBe('walking');
    expect(getNPCReaction(makeNpc({ role: 'guard' }), 'danger', 'far')).toBe('alert');
    expect(getNPCReaction(makeNpc({ role: 'guard' }), 'caution', 'medium')).toBe('alert');

    // Civilian thresholds: > 0.8 fleeing, > 0.4 alert, else idle
    expect(getNPCReaction(makeNpc({ role: 'civilian' }), 'safe', 'far')).toBe('idle');
    expect(getNPCReaction(makeNpc({ role: 'civilian' }), 'caution', 'far')).toBe('alert');
    expect(getNPCReaction(makeNpc({ role: 'civilian' }), 'critical', 'far')).toBe('fleeing');

    // Target threshold: > 0.5 combat, else idle
    expect(getNPCReaction(makeNpc({ role: 'target' }), 'safe', 'far')).toBe('idle');
    expect(getNPCReaction(makeNpc({ role: 'target' }), 'danger', 'far')).toBe('combat');

    // Other roles remain idle
    expect(getNPCReaction(makeNpc({ role: 'vendor' }), 'critical', 'close')).toBe('idle');
  });
});

describe('sentinelBehaviorSystem', () => {
  test('getSentinelBehavior chooses retreat, attack, guard, alert, and follow appropriately', () => {
    expect(getSentinelBehavior('critical', 1, 8, 50, 2)).toBe('retreat');
    expect(getSentinelBehavior('danger', 3, 4, 50, 2)).toBe('attack');
    expect(getSentinelBehavior('safe', 1, 1, 10, 0.2)).toBe('guard');
    expect(getSentinelBehavior('danger', 1, 8, 50, 2)).toBe('alert');
    expect(getSentinelBehavior('critical', 3, 4, 50, 2)).toBe('alert');
    expect(getSentinelBehavior('safe', 1, 1, 35, 3)).toBe('follow');
  });

  test('getBehaviorColor maps each behavior and falls back to baseColor', () => {
    expect(getBehaviorColor('attack', '#00f0ff')).toBe('#ff0040');
    expect(getBehaviorColor('guard', '#00f0ff')).toBe('#ffff00');
    expect(getBehaviorColor('alert', '#00f0ff')).toBe('#ff8800');
    expect(getBehaviorColor('retreat', '#00f0ff')).toBe('#ff00e5');
    expect(getBehaviorColor('follow', '#123456')).toBe('#123456');
  });

  test('getBehaviorAnimSpeed returns pace multiplier for each behavior', () => {
    expect(getBehaviorAnimSpeed('attack')).toBe(1.8);
    expect(getBehaviorAnimSpeed('alert')).toBe(1.3);
    expect(getBehaviorAnimSpeed('guard')).toBe(0.8);
    expect(getBehaviorAnimSpeed('retreat')).toBe(2.0);
    expect(getBehaviorAnimSpeed('follow')).toBe(1.0);
  });

  test('getSentinelTone returns tone based on threat level and behavior', () => {
    expect(getSentinelTone('critical', 'alert')).toBe('urgent');
    expect(getSentinelTone('danger', 'retreat')).toBe('concerned');
    expect(getSentinelTone('danger', 'attack')).toBe('aggressive');
    expect(getSentinelTone('caution', 'guard')).toBe('supportive');
    expect(getSentinelTone('safe', 'follow' as SentinelBehavior)).toBe('neutral');
  });
});

describe('threatUtils', () => {
  test('getThreatColor and getThreatGlow cover all levels and default fallback', () => {
    expect(getThreatColor('safe')).toBe('#00ff66');
    expect(getThreatColor('caution')).toBe('#ffff00');
    expect(getThreatColor('danger')).toBe('#ff8800');
    expect(getThreatColor('critical')).toBe('#ff0040');
    expect(getThreatColor('other' as ThreatLevel)).toBe('#00f0ff');

    expect(getThreatGlow('safe')).toBe(0.12);
    expect(getThreatGlow('caution')).toBe(0.18);
    expect(getThreatGlow('danger')).toBe(0.24);
    expect(getThreatGlow('critical')).toBe(0.32);
    expect(getThreatGlow('other' as ThreatLevel)).toBe(0.16);
  });

  test('calculateThreatLevel maps concentric distances from origin', () => {
    expect(calculateThreatLevel(0, 0)).toBe('safe');
    expect(calculateThreatLevel(30, 0)).toBe('caution');
    expect(calculateThreatLevel(0, 60)).toBe('danger');
    expect(calculateThreatLevel(60, 60)).toBe('critical');
  });

  test('getSentinelThreatLevel scales with sentinel tier vs player level', () => {
    expect(getSentinelThreatLevel(16, 1)).toBe('safe'); // 1 - 4 = -3
    expect(getSentinelThreatLevel(8, 2)).toBe('caution'); // 2 - 2 = 0
    expect(getSentinelThreatLevel(4, 2)).toBe('danger'); // 2 - 1 = 1
    expect(getSentinelThreatLevel(1, 3)).toBe('critical'); // 3 - 0 = 3
  });
});

describe('worldRewardSystem', () => {
  test('getHackReward calculates base, first-hack bonus, and repeat decay', () => {
    expect(getHackReward('safe', 1, false)).toEqual({ xp: 10, name: 'EXPLOIT [SAFE]', bonus: false });
    expect(getHackReward('caution', 1, true)).toEqual({ xp: 30, name: 'EXPLOIT [CAUTION]', bonus: true });
    expect(getHackReward('danger', 3, false)).toEqual({ xp: 24, name: 'EXPLOIT [DANGER]', bonus: false });
    expect(getHackReward('critical', 1, true)).toEqual({ xp: 75, name: 'EXPLOIT [CRITICAL]', bonus: true });
    // Spam decay floor
    expect(getHackReward('safe', 5, false).xp).toBe(7);
  });

  test('getMissionCompleteReward applies time multiplier bounds and bonus flag', () => {
    const fast = getMissionCompleteReward('critical', 60); // 300/60=5 => capped at 2
    expect(fast).toEqual({ xp: 600, name: 'MISSION_COMPLETE [CRITICAL]', bonus: true });

    const normal = getMissionCompleteReward('danger', 300); // multiplier 1
    expect(normal).toEqual({ xp: 200, name: 'MISSION_COMPLETE [DANGER]', bonus: false });

    const slow = getMissionCompleteReward('caution', 1000); // floor 0.5
    expect(slow).toEqual({ xp: 75, name: 'MISSION_COMPLETE [CAUTION]', bonus: false });

    const safe = getMissionCompleteReward('safe', 200); // multiplier 1.5
    expect(safe).toEqual({ xp: 150, name: 'MISSION_COMPLETE [SAFE]', bonus: true });
  });

  test('calculateLevelProgress tracks progress ratio and exact level-up boundaries', () => {
    expect(calculateLevelProgress(0, 100)).toEqual({ progress: 0, isLevelUp: false });
    expect(calculateLevelProgress(45, 100)).toEqual({ progress: 0.45, isLevelUp: false });
    expect(calculateLevelProgress(200, 100)).toEqual({ progress: 0, isLevelUp: true });
  });
});

describe('missionNodes', () => {
  test('getMissionWorldPosition returns configured coordinates or defaults to mission 1', () => {
    expect(getMissionWorldPosition(1)).toEqual(missionWorldPositions[1]);
    expect(getMissionWorldPosition(4)).toEqual([44, 0, 22]);
    expect(getMissionWorldPosition(999)).toEqual(missionWorldPositions[1]);
  });
});
