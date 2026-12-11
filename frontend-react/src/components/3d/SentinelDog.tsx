import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { RigidBody, useRapier } from '@react-three/rapier';
import * as THREE from 'three';

interface SentinelDogProps {
    playerPos?: THREE.Vector3;
    playerPosRef?: React.RefObject<THREE.Vector3>;
    tier?: number;
    accentColor?: string;
    mode?: 'follow' | 'preview';
    position?: [number, number, number];
    rotationY?: number;
}

export default function SentinelDog({
    playerPos,
    playerPosRef,
    tier = 1,
    accentColor,
    mode = 'follow',
    position = [0, 0, 0],
    rotationY = 0,
}: SentinelDogProps): JSX.Element {
    const group = useRef<THREE.Group>(null);
    const rigidBodyRef = useRef<any>(null);
    const head = useRef<THREE.Group>(null);
    const body = useRef<THREE.Mesh>(null);
    const sentinelPosRef = useRef(new THREE.Vector3());
    const { world, rapier } = useRapier();

    const tierColor = tier === 3 ? '#ff00ff' : tier === 2 ? '#ffff00' : '#00f0ff';
    const color = accentColor ?? tierColor;
    const previewMode = mode === 'preview';
    const bodyBaseColour = previewMode ? '#162436' : '#0A0A15';
    const detailBaseColour = previewMode ? '#0f1725' : '#05050A';

    useFrame((_state) => {
        const sentinelApi = rigidBodyRef.current;
        if (!sentinelApi) return;

        const trackedPlayerPos = playerPosRef?.current ?? playerPos;

        // --- PREVIEW MODE ---
        if (mode === 'preview' || !trackedPlayerPos) {
            const time = _state.clock.elapsedTime;
            const previewTargetPos = new THREE.Vector3(position[0], position[1], position[2]);
            const rotationAdjustment = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotationY);
            
            sentinelApi.setNextKinematicTranslation(previewTargetPos);
            sentinelApi.setNextKinematicRotation(rotationAdjustment);
            
            if (head.current) {
                head.current.rotation.y = Math.sin(time * 0.65) * 0.22;
            }
            if (body.current) {
                body.current.position.y = 0.2 + Math.sin(time * 2) * 0.02;
            }
            return;
        }

        // --- FOLLOW MODE ---
        const avatar = _state.scene.getObjectByName('PLAYER_CHARACTER');
        if (!avatar) return;

        // 1. Maintain formation (1.2 units Right, 0.4 units Back)
        const avatarQuat = avatar.getWorldQuaternion(new THREE.Quaternion());
        // --- PHYSICS GROUND TRUTH ---
        // We use the player's raw RigidBody translation (playerPosRef) instead of 
        // mesh.getWorldPosition() to avoid Y-offsets introduced by the player's model hierarchy.
        const avatarPos = playerPosRef?.current?.clone() || new THREE.Vector3();
        
        // Calculate formation offset (1.2 units right, 0.4 units back)
        const formationOffset = new THREE.Vector3(1.2, 0, -0.4).applyQuaternion(avatarQuat);
        const targetPos = avatarPos.clone().add(formationOffset);
        
        // --- VERTICAL STABILIZATION & JUMP MIRRORING ---
        // Ray 1: Find ground under the Sentinel (for snapping)
        const rayOrigin = { x: targetPos.x, y: avatarPos.y + 0.7, z: targetPos.z };
        const ray = new rapier.Ray(rayOrigin, { x: 0, y: -1, z: 0 });
        const hit = world.castRay(ray, 1.5, true, undefined, undefined, sentinelApi);
        
        // Ray 2: Find ground under the Player (to track relative jump height)
        const playerRay = new rapier.Ray({ x: avatarPos.x, y: avatarPos.y + 0.7, z: avatarPos.z }, { x: 0, y: -1, z: 0 });
        const playerHit = world.castRay(playerRay, 2.0, true, undefined, undefined, sentinelApi);
        
        let jumpLift = 0;
        if (playerHit) {
            const pGroundY = (avatarPos.y + 0.7) - playerHit.timeOfImpact;
            jumpLift = Math.max(0, avatarPos.y - pGroundY);
        }

        if (hit) {
            const groundY = rayOrigin.y - hit.timeOfImpact;
            targetPos.y = groundY + 0.2 + jumpLift;
        } else {
            // Fallback: stay at player level
            targetPos.y = avatarPos.y + 0.2;
        }

        // 2. Resolve Rotation
        const targetQuat = avatarQuat.clone();

        // --- DYNAMIC HOPPING & SMOOTHING ---
        const distanceToTarget = targetPos.distanceTo(sentinelPosRef.current);
        const walkIntensity = Math.min(1.0, distanceToTarget * 2.0);
        const walkTime = _state.clock.getElapsedTime();
        
        const hop = Math.abs(Math.sin(walkTime * 12)) * 0.15 * walkIntensity;
        targetPos.y += hop;

        const currentTranslation = sentinelApi.translation();
        
        // If we are way too far (spawning or teleporting), snap instantly to avoid 'sliding through' the player
        const isFar = distanceToTarget > 3.0;
        
        const smoothedPos = {
            x: isFar ? targetPos.x : THREE.MathUtils.lerp(currentTranslation.x, targetPos.x, 0.4),
            y: isFar ? targetPos.y : THREE.MathUtils.lerp(currentTranslation.y, targetPos.y, 0.6),
            z: isFar ? targetPos.z : THREE.MathUtils.lerp(currentTranslation.z, targetPos.z, 0.4)
        };
        sentinelPosRef.current.set(smoothedPos.x, smoothedPos.y, smoothedPos.z);

        // 4. Update Physics Body
        sentinelApi.setNextKinematicTranslation(smoothedPos);
        sentinelApi.setNextKinematicRotation(targetQuat);

        // 4. Procedural Animations (Head bobbing / idling)
        const time = _state.clock.elapsedTime;

        if (head.current) {
            head.current.rotation.y = Math.sin(time * 0.5) * 0.15;
            head.current.rotation.x = Math.sin(time * 0.3) * 0.05;
        }
        if (body.current) {
            body.current.position.y = 0.2 + Math.sin(time * 4) * 0.015;
        }
    });

    return (
        <RigidBody 
            ref={rigidBodyRef}
            type="kinematicPosition"
            position={position}
            colliders="cuboid"
            lockRotations
        >
            <group ref={group}>
                {/* Main Body */}
                <mesh ref={body} castShadow position={[0, 0.2, 0]}>
                    <boxGeometry args={[0.3, 0.25, 0.6]} />
                    <meshStandardMaterial color={bodyBaseColour} roughness={0.28} metalness={0.7} />
                    
                    {/* Glowing side panels */}
                    <mesh position={[0.16, 0, 0]}>
                        <boxGeometry args={[0.02, 0.12, 0.4]} />
                        <meshBasicMaterial color={color} />
                    </mesh>
                    <mesh position={[-0.16, 0, 0]}>
                        <boxGeometry args={[0.02, 0.12, 0.4]} />
                        <meshBasicMaterial color={color} />
                    </mesh>
                </mesh>

                {/* Head Complex */}
                <group ref={head} position={[0, 0.4, 0.35]}>
                    <mesh castShadow>
                        <boxGeometry args={[0.2, 0.2, 0.25]} />
                        <meshStandardMaterial color={bodyBaseColour} />
                    </mesh>
                    {/* Glowing Visor */}
                    <mesh position={[0, 0.05, 0.13]}>
                        <boxGeometry args={[0.15, 0.05, 0.02]} />
                        <meshBasicMaterial color={color} />
                        <pointLight distance={1} intensity={0.5} color={color} />
                    </mesh>
                    {/* Antennae */}
                    <mesh position={[0.08, 0.12, -0.05]}>
                        <boxGeometry args={[0.02, 0.15, 0.02]} />
                        <meshStandardMaterial color={detailBaseColour} />
                    </mesh>
                    <mesh position={[-0.08, 0.12, -0.05]}>
                        <boxGeometry args={[0.02, 0.15, 0.02]} />
                        <meshStandardMaterial color={detailBaseColour} />
                    </mesh>
                </group>

                {/* Legs */}
                <mesh position={[0.12, 0, 0.2]} castShadow>
                    <cylinderGeometry args={[0.03, 0.03, 0.4]} />
                    <meshStandardMaterial color={detailBaseColour} />
                </mesh>
                <mesh position={[-0.12, 0, 0.2]} castShadow>
                    <cylinderGeometry args={[0.03, 0.03, 0.4]} />
                    <meshStandardMaterial color={detailBaseColour} />
                </mesh>
                <mesh position={[0.12, 0, -0.2]} castShadow>
                    <cylinderGeometry args={[0.03, 0.03, 0.4]} />
                    <meshStandardMaterial color={detailBaseColour} />
                </mesh>
                <mesh position={[-0.12, 0, -0.2]} castShadow>
                    <cylinderGeometry args={[0.03, 0.03, 0.4]} />
                    <meshStandardMaterial color={detailBaseColour} />
                </mesh>

                {/* Tail / Sensor */}
                <mesh position={[0, 0.35, -0.32]} rotation={[Math.PI / 4, 0, 0]}>
                    <cylinderGeometry args={[0.01, 0.02, 0.25]} />
                    <meshStandardMaterial color={detailBaseColour} />
                </mesh>
            </group>
        </RigidBody>
    );
}
