/**
 * NPC System: Shared types and utilities
 * Supports role-based NPC spawning, dialogue trees, and dynamic reactions
 */

export type NPCRole = 'guard' | 'civilian' | 'informant' | 'target' | 'vendor' | 'hacker';
export type NPCState = 'idle' | 'walking' | 'alert' | 'combat' | 'fleeing' | 'talking' | 'dead';
export type DialogueAction = 'greet' | 'warn' | 'demand' | 'offer_quest' | 'gossip' | 'flee';

export interface NPCCharacterData {
  id: string;
  role: NPCRole;
  position: [number, number, number];
  name: string;
  icon?: string; // emoji or Unicode character
  hpMax: number;
  hp: number;
  speed: number;
  detectionRange: number;
  threatThreshold: number; // When does this NPC become hostile?
  dialogueTree?: DialogueNode[];
  inventory?: { itemId: string; value: number }[];
  faction?: string; // 'security' | 'underground' | 'corporate' | 'independent'
  isAlerted?: boolean;
  lastSpokeToPlayerId?: boolean;
}

export interface DialogueNode {
  id: string;
  speaker: 'npc' | 'player';
  text: string;
  nextNodeId?: string;
  choices?: DialogueChoice[];
  action?: DialogueAction;
  delayMs?: number;
  consequence?: NPCConsequence; // Node-level consequence (for auto-progression)
}

export interface DialogueChoice {
  id: string;
  label: string;
  nextNodeId?: string;
  consequence?: NPCConsequence;
}

export interface NPCConsequence {
  changeReputation?: number;
  triggerAlert?: boolean;
  grantReward?: { xp: number; item?: string };
  changeState?: NPCState;
  spawnAllies?: number;
}

/** NPC role templates with default stats */
export const NPC_ROLE_DEFAULTS: Record<NPCRole, Partial<NPCCharacterData>> = {
  guard: {
    icon: '👮',
    hpMax: 80,
    speed: 0.8,
    detectionRange: 30,
    threatThreshold: 0.3, // Quick to react
    faction: 'security',
  },
  civilian: {
    icon: '👤',
    hpMax: 50,
    speed: 0.4,
    detectionRange: 15,
    threatThreshold: 0.6, // Less aggressive
    faction: 'independent',
  },
  informant: {
    icon: '🔍',
    hpMax: 60,
    speed: 0.6,
    detectionRange: 20,
    threatThreshold: 0.4,
    faction: 'underground',
  },
  target: {
    icon: '🎯',
    hpMax: 70,
    speed: 0.5,
    detectionRange: 25,
    threatThreshold: 0.2,
    faction: 'corporate',
  },
  vendor: {
    icon: '💼',
    hpMax: 40,
    speed: 0.2,
    detectionRange: 8,
    threatThreshold: 0.8, // Very passive
    faction: 'independent',
  },
  hacker: {
    icon: '⌨️',
    hpMax: 55,
    speed: 0.5,
    detectionRange: 18,
    threatThreshold: 0.5,
    faction: 'underground',
  },
};

/**
 * Determine if NPC can see player based on distance and threat level
 */
export function canNPCDetectPlayer(
  npcPos: [number, number, number],
  playerPos: [number, number, number],
  worldThreatLevel: 'safe' | 'caution' | 'danger' | 'critical',
  npc: Partial<NPCCharacterData>
): boolean {
  const distance = Math.hypot(
    npcPos[0] - playerPos[0],
    npcPos[2] - playerPos[2]
  );

  // Threat level multiplier: more danger = NPC sees better
  const threatMultiplier = {
    safe: 1.0,
    caution: 1.2,
    danger: 1.5,
    critical: 2.0,
  }[worldThreatLevel] || 1.0;

  const detectionRangeAdjusted = (npc.detectionRange ?? 20) * threatMultiplier;
  return distance <= detectionRangeAdjusted;
}

/**
 * Get default dialogue tree for NPC role
 */
export function getDefaultDialogueForRole(role: NPCRole, npcName: string): DialogueNode[] {
  const dialogues: Record<NPCRole, DialogueNode[]> = {
    guard: [
      {
        id: 'guard-0',
        speaker: 'npc',
        text: `${npcName}: Halt! State your business here.`,
        action: 'warn',
        choices: [
          { id: 'choice-1', label: '[BRIBE] Offer credits', nextNodeId: 'guard-bribe' },
          { id: 'choice-2', label: '[HACK] Fake credentials', nextNodeId: 'guard-hack' },
          { id: 'choice-3', label: '[FLEE] Run away', nextNodeId: 'guard-flee' },
        ],
      },
      {
        id: 'guard-bribe',
        speaker: 'player',
        text: 'Player: How about we forget this happened?',
        nextNodeId: 'guard-bribe-result',
      },
      {
        id: 'guard-bribe-result',
        speaker: 'npc',
        text: `${npcName}: Deal. Get out of here.`,
        action: 'greet',
        consequence: { changeReputation: 10 },
      },
      {
        id: 'guard-hack',
        speaker: 'player',
        text: 'Player: *Spoof ID* I am authorized.',
        nextNodeId: 'guard-hack-result',
      },
      {
        id: 'guard-hack-result',
        speaker: 'npc',
        text: `${npcName}: Credentials verified. Pass.`,
        action: 'greet',
      },
      {
        id: 'guard-flee',
        speaker: 'npc',
        text: `${npcName}: STOP!`,
        consequence: { triggerAlert: true, spawnAllies: 1 },
      },
    ],
    civilian: [
      {
        id: 'civ-0',
        speaker: 'npc',
        text: `${npcName}: Oh... you look rough. Need something?`,
        action: 'greet',
        choices: [
          { id: 'choice-1', label: 'Ask for intel', nextNodeId: 'civ-intel' },
          { id: 'choice-2', label: 'Ignore and leave', nextNodeId: 'civ-bye' },
          { id: 'choice-3', label: '[INTIMIDATE] Give me info', nextNodeId: 'civ-scared' },
        ],
      },
      {
        id: 'civ-intel',
        speaker: 'player',
        text: 'Player: Know anything useful?',
        nextNodeId: 'civ-intel-result',
      },
      {
        id: 'civ-intel-result',
        speaker: 'npc',
        text: `${npcName}: Eh, heard the feds are looking for someone like you. Be careful.`,
        action: 'gossip',
      },
      {
        id: 'civ-scared',
        speaker: 'npc',
        text: `${npcName}: Okay, okay! I don't know much...`,
        consequence: { changeReputation: -5 },
      },
      {
        id: 'civ-bye',
        speaker: 'player',
        text: 'Player: Later.',
      },
    ],
    informant: [
      {
        id: 'info-0',
        speaker: 'npc',
        text: `${npcName}: Ah, new face. Got something for you if the price is right.`,
        action: 'offer_quest',
        choices: [
          { id: 'choice-1', label: 'Hear them out', nextNodeId: 'info-quest' },
          { id: 'choice-2', label: 'Not interested', nextNodeId: 'info-bye' },
        ],
      },
      {
        id: 'info-quest',
        speaker: 'npc',
        text: `${npcName}: There's a data cache in the east sector. Bring it to me, get 500 credits.`,
        action: 'offer_quest',
        consequence: { changeReputation: 5 },
      },
      {
        id: 'info-bye',
        speaker: 'player',
        text: 'Player: Maybe later.',
      },
    ],
    target: [
      {
        id: 'target-0',
        speaker: 'npc',
        text: `${npcName}: You... you're one of THEM.`,
        action: 'demand',
      },
    ],
    vendor: [
      {
        id: 'vendor-0',
        speaker: 'npc',
        text: `${npcName}: Hey there. Looking to upgrade? I got the goods.`,
        action: 'greet',
      },
    ],
    hacker: [
      {
        id: 'hacker-0',
        speaker: 'npc',
        text: `${npcName}: Netrunner, eh? Impressive tech you're packing.`,
        action: 'greet',
        choices: [
          { id: 'choice-1', label: 'Trade tips', nextNodeId: 'hacker-tips' },
          { id: 'choice-2', label: 'Walk away', nextNodeId: 'hacker-bye' },
        ],
      },
      {
        id: 'hacker-tips',
        speaker: 'npc',
        text: `${npcName}: Here's a tip: the new firewall on 5th Street has a known exploit. Good luck.`,
        consequence: { changeReputation: 10 },
      },
      {
        id: 'hacker-bye',
        speaker: 'player',
        text: 'Player: See you around.',
      },
    ],
  };

  return dialogues[role] || [];
}

/**
 * Calculate NPC reaction to world threat level and player proximity
 */
export function getNPCReaction(
  npc: NPCCharacterData,
  worldThreatLevel: 'safe' | 'caution' | 'danger' | 'critical',
  playerProximity: 'close' | 'medium' | 'far'
): NPCState {
  if (npc.hp <= 0) return 'dead';

  const threatValue = {
    safe: 0,
    caution: 0.4,
    danger: 0.7,
    critical: 1.0,
  }[worldThreatLevel] || 0;

  const proximityValue = {
    close: 0.8,
    medium: 0.4,
    far: 0.1,
  }[playerProximity];

  const totalThreat = threatValue + proximityValue;

  if (npc.role === 'guard') {
    if (totalThreat > 0.6) return 'alert';
    if (totalThreat > 0.3) return 'walking';
    return 'idle';
  }

  if (npc.role === 'civilian') {
    if (totalThreat > 0.8) return 'fleeing';
    if (totalThreat > 0.4) return 'alert';
    return 'idle';
  }

  if (npc.role === 'target' && totalThreat > 0.5) {
    return 'combat';
  }

  return 'idle';
}
