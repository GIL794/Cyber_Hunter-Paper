import {
  INITIAL_PLAYER_STATE,
  applyThreatDamage,
  applyZoneRecovery,
  applyHackingCost,
  getMitigatedThreatLevel,
  completeObjective,
  getPlayerStatus,
} from '../components/3d/playerStateSystem';

describe('playerStateSystem', () => {
  test('applies critical threat damage over time', () => {
    const result = applyThreatDamage(INITIAL_PLAYER_STATE, 'critical', 0.5);
    expect(result.health).toBe(96);
  });

  test('does not reduce health below zero', () => {
    const lowState = { ...INITIAL_PLAYER_STATE, health: 1 };
    const result = applyThreatDamage(lowState, 'critical', 1);
    expect(result.health).toBe(0);
  });

  test('recovers in safe zone only', () => {
    const damaged = { ...INITIAL_PLAYER_STATE, health: 60, firewall: 50, bandwidth: 40 };
    const safeResult = applyZoneRecovery(damaged, 'safe', 2);
    expect(safeResult.health).toBe(64);
    expect(safeResult.firewall).toBe(55);
    expect(safeResult.bandwidth).toBe(43);

    const dangerResult = applyZoneRecovery(damaged, 'danger', 2);
    expect(dangerResult).toEqual(damaged);
  });

  test('applies hacking resource costs by threat', () => {
    const state = { ...INITIAL_PLAYER_STATE, firewall: 80, bandwidth: 100 };
    const result = applyHackingCost(state, 'critical');
    expect(result.bandwidth).toBe(80);
    expect(result.firewall).toBe(75);

    const danger = applyHackingCost(state, 'danger');
    expect(danger.bandwidth).toBe(88);
    expect(danger.firewall).toBe(77);

    const safe = applyHackingCost(state, 'safe');
    expect(safe.bandwidth).toBe(95);
    expect(safe.firewall).toBe(80);
  });

  test('mitigates threat with sentinel tier and behavior', () => {
    expect(getMitigatedThreatLevel('safe', 3, 'guard')).toBe('safe');
    expect(getMitigatedThreatLevel('critical', 1, 'follow')).toBe('critical');
    expect(getMitigatedThreatLevel('critical', 2, 'guard')).toBe('caution');
    expect(getMitigatedThreatLevel('danger', 3, 'retreat')).toBe('safe');
  });

  test('completeObjective increments objectivesCompleted and dataCollected', () => {
    const updated = completeObjective(INITIAL_PLAYER_STATE, 'danger', 15);
    expect(updated.objectivesCompleted).toBe(1);
    expect(updated.dataCollected).toBe(15);
  });

  test('getPlayerStatus reflects health and resource thresholds', () => {
    expect(getPlayerStatus({ ...INITIAL_PLAYER_STATE, health: 15 })).toBe('CRITICAL');
    expect(getPlayerStatus({ ...INITIAL_PLAYER_STATE, health: 40 })).toBe('WARNING');
    expect(getPlayerStatus({ ...INITIAL_PLAYER_STATE, bandwidth: 20 })).toBe('DEPLETED');
    expect(getPlayerStatus({ ...INITIAL_PLAYER_STATE, firewall: 10 })).toBe('DEPLETED');
    expect(getPlayerStatus(INITIAL_PLAYER_STATE)).toBe('OPERATIONAL');
  });
});
