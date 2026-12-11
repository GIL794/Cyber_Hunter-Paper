/**
 * NPCCharacter: Individual NPC actor for Open World
 * Handles spawning, movement, state, dialogue, and threat reactions
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import {
  NPCCharacterData,
  NPCState,
  DialogueNode,
  getNPCReaction,
  canNPCDetectPlayer,
} from './npcSystem';

interface NPCCharacterProps {
  npcData: NPCCharacterData;
  playerPosition: [number, number, number];
  worldThreatLevel: 'safe' | 'caution' | 'danger' | 'critical';
  onNPCInteract?: (npc: NPCCharacterData, currentDialogueNode: DialogueNode) => void;
  onNPCAlert?: (npc: NPCCharacterData) => void;
}

export const NPCCharacter: React.FC<NPCCharacterProps> = ({
  npcData,
  playerPosition,
  worldThreatLevel,
  onNPCInteract,
  onNPCAlert,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Mesh>(null);
  const [state, setState] = useState<NPCState>('idle');
  const [isInteractable, setIsInteractable] = useState(false);
  const [walkTarget, setWalkTarget] = useState<[number, number, number] | null>(null);
  const hasAlertedRef = useRef(false);
  const velocityRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const targetPositionRef = useRef(new THREE.Vector3(...npcData.position));
  const timeAccumRef = useRef(0);
  const initialDialogue: DialogueNode | null = npcData.dialogueTree?.[0] ?? null;

  // Animation loop: update position and movement
  useFrame(() => {
    if (!groupRef.current || !bodyRef.current) return;

    const FLOOR_Y = 0.1;
    const currentPos = groupRef.current.position;
    timeAccumRef.current += 1;

    // Always keep NPC on the ground
    currentPos.y = FLOOR_Y;

    const distanceToPlayer = Math.hypot(
      playerPosition[0] - currentPos.x,
      playerPosition[2] - currentPos.z
    );
    const proximity: 'close' | 'medium' | 'far' = distanceToPlayer < 10 ? 'close' : distanceToPlayer < 25 ? 'medium' : 'far';
    const newState = getNPCReaction(npcData, worldThreatLevel, proximity);

    if (!(state === 'talking' && proximity === 'close') && state !== newState) {
      setState(newState);
    }

    const detected = canNPCDetectPlayer(
      [currentPos.x, currentPos.y, currentPos.z],
      playerPosition,
      worldThreatLevel,
      npcData
    );

    if (detected && (newState === 'alert' || newState === 'combat') && !hasAlertedRef.current) {
      onNPCAlert?.(npcData);
      hasAlertedRef.current = true;
    }

    if (!detected && newState === 'idle') {
      hasAlertedRef.current = false;
    }

    if (newState === 'walking' && (!walkTarget || Math.random() < 0.01)) {
      const angle = Math.random() * Math.PI * 2;
      const distance = 15 + Math.random() * 20;
      setWalkTarget([
        currentPos.x + Math.cos(angle) * distance,
        FLOOR_Y,
        currentPos.z + Math.sin(angle) * distance,
      ]);
    }

    // State-based movement
    switch (state) {
      case 'idle': {
        // Slight idle sway
        bodyRef.current.rotation.y = Math.sin(timeAccumRef.current * 0.005) * 0.1;
        break;
      }

      case 'walking': {
        if (walkTarget) {
          targetPositionRef.current.set(...walkTarget);
          // Only move in X/Z, keep Y at floor
          const dirToTarget = new THREE.Vector3()
            .subVectors(targetPositionRef.current, currentPos)
            .setY(0)
            .normalize();

          // Lerp for smooth following
          velocityRef.current.lerp(
            dirToTarget.multiplyScalar(npcData.speed),
            0.15
          );

          currentPos.x += velocityRef.current.x;
          currentPos.z += velocityRef.current.z;
          currentPos.y = FLOOR_Y;

          // Face direction of movement
          bodyRef.current.lookAt(new THREE.Vector3(targetPositionRef.current.x, FLOOR_Y, targetPositionRef.current.z));
        }
        break;
      }

      case 'alert': {
        // Fast turning, alert posture
        bodyRef.current.rotation.y = Math.sin(timeAccumRef.current * 0.02) * 0.3;
        // Move toward player
        const toPlayer = new THREE.Vector3(
          playerPosition[0] - currentPos.x,
          0,
          playerPosition[2] - currentPos.z
        ).normalize();
        velocityRef.current.lerp(toPlayer.multiplyScalar(npcData.speed * 1.5), 0.18);
        currentPos.x += velocityRef.current.x;
        currentPos.z += velocityRef.current.z;
        currentPos.y = FLOOR_Y;
        break;
      }

      case 'combat': {
        // Aggressive approach
        const combatToPlayer = new THREE.Vector3(
          playerPosition[0] - currentPos.x,
          0,
          playerPosition[2] - currentPos.z
        ).normalize();
        velocityRef.current.copy(combatToPlayer.multiplyScalar(npcData.speed * 2));
        currentPos.x += velocityRef.current.x;
        currentPos.z += velocityRef.current.z;
        currentPos.y = FLOOR_Y;
        bodyRef.current.lookAt(
          new THREE.Vector3(playerPosition[0], FLOOR_Y, playerPosition[2])
        );
        break;
      }

      case 'fleeing': {
        // Panic movement away
        const awayFromPlayer = new THREE.Vector3(
          currentPos.x - playerPosition[0],
          0,
          currentPos.z - playerPosition[2]
        ).normalize();
        velocityRef.current.lerp(awayFromPlayer.multiplyScalar(npcData.speed * 2), 0.22);
        currentPos.x += velocityRef.current.x;
        currentPos.z += velocityRef.current.z;
        currentPos.y = FLOOR_Y;
        bodyRef.current.lookAt(
          currentPos.clone().add(awayFromPlayer.setY(0))
        );
        break;
      }

      case 'talking': {
        // Stop and face player
        velocityRef.current.lerp(new THREE.Vector3(0, 0, 0), 0.1);
        currentPos.y = FLOOR_Y;
        bodyRef.current.lookAt(
          new THREE.Vector3(playerPosition[0], FLOOR_Y, playerPosition[2])
        );
        break;
      }

      case 'dead': {
        // Physics for ragdoll approximation
        velocityRef.current.y -= 0.02; // gravity
        currentPos.add(velocityRef.current);
        currentPos.y = FLOOR_Y; // Clamp to ground
        bodyRef.current.rotation.z += velocityRef.current.length() * 0.01;
        break;
      }
    }

    // Clamp to world bounds (simple collision)
    currentPos.x = Math.max(-100, Math.min(100, currentPos.x));
    currentPos.z = Math.max(-100, Math.min(100, currentPos.z));
    currentPos.y = FLOOR_Y;

    const nextInteractable = distanceToPlayer < 10;
    setIsInteractable((previous) => (previous === nextInteractable ? previous : nextInteractable));
  });

  // Interaction handler
  const handleInteraction = useCallback(() => {
    if (state === 'dead' || state === 'combat') return;

    setState('talking');
    if (onNPCInteract && initialDialogue) {
      onNPCInteract(npcData, initialDialogue);
    }
  }, [state, npcData, onNPCInteract, initialDialogue]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'e') return;
      if (!isInteractable) return;
      if (state === 'dead' || state === 'combat') return;
      handleInteraction();
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isInteractable, state, handleInteraction]);

  // Render NPC with HTML label overlay
  return (
    <group ref={groupRef} position={npcData.position}>
      {/* NPC Body - Simplified as capsule */}
      <mesh ref={bodyRef} onClick={handleInteraction}>
        <capsuleGeometry args={[0.4, 1.2, 4, 8]} />
        <meshStandardMaterial
          color={
            state === 'dead'
              ? 0x333333
              : state === 'alert'
              ? 0xff6b6b
              : state === 'combat'
              ? 0xff0000
              : state === 'walking'
              ? 0xffaa00
              : 0x4a90e2
          }
          emissive={state === 'alert' ? 0xff6b6b : 0x000000}
          emissiveIntensity={state === 'alert' ? 0.5 : 0}
        />
      </mesh>

      {/* Health bar above NPC */}
      {npcData.hp < npcData.hpMax && (
        <mesh position={[0, 1.6, 0]}>
          <planeGeometry args={[0.8, 0.1]} />
          <meshBasicMaterial color={0x333333} />
        </mesh>
      )}

      {npcData.hp > 0 && (
        <mesh position={[0, 1.6, 0.01]}>
          <planeGeometry args={[(0.8 * npcData.hp) / npcData.hpMax, 0.08]} />
          <meshBasicMaterial
            color={npcData.hp > npcData.hpMax * 0.3 ? 0x00dd00 : 0xff6b6b}
          />
        </mesh>
      )}

      {/* Name label */}
      <Text
        position={[0, 1.9, 0]}
        fontSize={0.4}
        color="#ffffff"
        anchorX="center"
        anchorY="bottom"
      >
        {npcData.icon} {npcData.name}
      </Text>

      {/* State indicator */}
      <Text
        position={[0, 1.4, 0]}
        fontSize={0.2}
        color={
          state === 'dead'
            ? '#999999'
            : state === 'alert'
            ? '#ff6b6b'
            : state === 'combat'
            ? '#ff0000'
            : state === 'talking'
            ? '#ffff00'
            : '#aaaaaa'
        }
        anchorX="center"
      >
        [{state.toUpperCase()}]
      </Text>

      {/* Interaction prompt when close */}
      {isInteractable && state !== 'dead' && state !== 'combat' && (
        <Text
          position={[0, -0.8, 0]}
          fontSize={0.25}
          color="#00ff00"
          anchorX="center"
        >
          [E] TALK
        </Text>
      )}
    </group>
  );
};

export default NPCCharacter;
