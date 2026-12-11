/**
 * NPCManager: Orchestrates NPC spawning, lifecycle, and interactions in Open World
 * Integrates NPCs with threat system, dialogue, and player consequences
 */

import React, { useCallback, useState } from 'react';
import {
  NPCCharacterData,
  NPCRole,
  NPC_ROLE_DEFAULTS,
  getDefaultDialogueForRole,
  DialogueNode,
  NPCConsequence,
} from './npcSystem';
import NPCCharacter from './NPCCharacter';

interface NPCManagerProps {
  playerPosition: [number, number, number];
  worldThreatLevel: 'safe' | 'caution' | 'danger' | 'critical';
  npcCount?: number;
  onNPCInteract?: (npc: NPCCharacterData, dialogue: DialogueNode) => void;
  onNPCAlert?: (npc: NPCCharacterData) => void;
  onConsequence?: (c: NPCConsequence) => void;
}

// NPC name pool for generation
const NPC_NAMES: Record<NPCRole, string[]> = {
  guard: ['Agent Vale', 'Officer Stark', 'Sentinel 7', 'Patrol Chief'],
  civilian: ['Alex', 'Jordan', 'Riley', 'Casey', 'Morgan'],
  informant: ['Whisper', 'Silver', 'Echo', 'Ghost'],
  target: ['Target Apex', 'Subject Zero', 'The Operative'],
  vendor: ['Tech Dealer', 'Merchant X', 'Supply Runner'],
  hacker: ['Cipher', 'Phantom', 'Null', 'Breach'],
};

/**
 * Generate random NPC with role and starter data
 */
function generateNPC(id: string, role?: NPCRole): NPCCharacterData {
  const selectedRole = role || (Object.keys(NPC_ROLE_DEFAULTS)[Math.floor(Math.random() * 6)] as NPCRole);
  const defaults = NPC_ROLE_DEFAULTS[selectedRole];
  const names = NPC_NAMES[selectedRole];
  const name = names[Math.floor(Math.random() * names.length)];

  const position: [number, number, number] = [
    (Math.random() - 0.5) * 150,
    0,
    (Math.random() - 0.5) * 150,
  ];

  return {
    id,
    role: selectedRole,
    position,
    name,
    icon: defaults.icon || '👤',
    hpMax: defaults.hpMax || 50,
    hp: defaults.hpMax || 50,
    speed: defaults.speed || 0.5,
    detectionRange: defaults.detectionRange || 20,
    threatThreshold: defaults.threatThreshold || 0.5,
    faction: defaults.faction,
    dialogueTree: getDefaultDialogueForRole(selectedRole, name),
    inventory: [],
    isAlerted: false,
  };
}

function createInitialNPCs(npcCount: number): NPCCharacterData[] {
  // Only spawn guards (remove all other roles)
  const guards = Math.max(1, npcCount);
  const generated: NPCCharacterData[] = [];
  let id = 0;
  for (let i = 0; i < guards; i++) {
    generated.push(generateNPC(`npc-${id++}`, 'guard'));
  }
  return generated;
}

export const NPCManager: React.FC<NPCManagerProps> = ({
  playerPosition,
  worldThreatLevel,
  npcCount = 8,
  onNPCInteract,
  onNPCAlert,
  onConsequence,
}) => {
  const [npcs, setNpcs] = useState<NPCCharacterData[]>(() => createInitialNPCs(npcCount));

  const applyConsequence = useCallback((npc: NPCCharacterData, consequence?: NPCConsequence) => {
    if (!consequence) return;

    onConsequence?.(consequence);

    if (consequence.triggerAlert && npc.role === 'guard') {
      onNPCAlert?.(npc);
    }

    if (consequence.spawnAllies && consequence.spawnAllies > 0) {
      const newNPCs = Array.from({ length: consequence.spawnAllies }).map((_, index) =>
        generateNPC(`npc-summon-${Date.now()}-${index}`, 'guard')
      );
      setNpcs((prev) => [...prev, ...newNPCs]);
    }
  }, [onConsequence, onNPCAlert]);

  // Handle NPC interaction
  const handleNPCInteract = useCallback(
    (npc: NPCCharacterData, currentDialogueNode: DialogueNode) => {
      onNPCInteract?.(npc, currentDialogueNode);
      applyConsequence(npc, currentDialogueNode.consequence);
    },
    [onNPCInteract, applyConsequence]
  );

  // Handle NPC alert (threat escalation)
  const handleNPCAlert = useCallback(
    (npc: NPCCharacterData) => {
      // If alert NPC is guard, increase world threat
      if (npc.role === 'guard') {
        onNPCAlert?.(npc);
      }
    },
    [onNPCAlert]
  );

  return (
    <>
      {/* Render all NPCs */}
      {npcs.map((npc) => (
        <NPCCharacter
          key={npc.id}
          npcData={npc}
          playerPosition={playerPosition}
          worldThreatLevel={worldThreatLevel}
          onNPCInteract={handleNPCInteract}
          onNPCAlert={handleNPCAlert}
        />
      ))}

      {/* Debug: Show NPC count */}
      {/* <text position={[0, 20, 0]} fontSize={0.5} color={0xffff00}>
        NPCs: {npcs.length}
      </text> */}
    </>
  );
};

export default NPCManager;
