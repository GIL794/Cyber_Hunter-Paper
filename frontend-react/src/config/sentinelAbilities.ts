import type { SentinelAbility } from '../types';

export const sentinelAbilities: SentinelAbility[] = [
  { id: 'basic_scan', tier: 1, icon: '⚡', name: 'Basic Scan', description: 'Identifies phishing indicators and basic threats.', unlockLevel: 1 },
  { id: 'pattern_match', tier: 1, icon: '🔍', name: 'Pattern Match', description: 'Recognises social engineering tactics and suspicious patterns.', unlockLevel: 2 },
  { id: 'alert_mode', tier: 1, icon: '🚨', name: 'Alert Mode', description: 'Activates alert mode for critical threats.', unlockLevel: 3 },
  { id: 'deep_scan', tier: 2, icon: '🧠', name: 'Deep Scan', description: 'Performs deep analysis of evidence and decisions.', unlockLevel: 4 },
  { id: 'threat_predict', tier: 2, icon: '📡', name: 'Threat Predict', description: 'Predicts emerging threats using real-world CVE context.', unlockLevel: 5 },
  { id: 'behav_analysis', tier: 2, icon: '🔬', name: 'Behav. Analysis', description: 'Analyses behaviour for adaptive coaching.', unlockLevel: 7 },
  { id: 'counter_hack', tier: 3, icon: '⚔️', name: 'Counter Hack', description: 'Enables countermeasures against advanced attacks.', unlockLevel: 8 },
  { id: 'zero_day_intel', tier: 3, icon: '💀', name: 'Zero-Day Intel', description: 'Unlocks zero-day intelligence and advanced narrative endings.', unlockLevel: 9 },
  { id: 'neural_link', tier: 3, icon: '🔗', name: 'Neural Link', description: 'Personalised mission recommendations and neural integration.', unlockLevel: 10 },
];
