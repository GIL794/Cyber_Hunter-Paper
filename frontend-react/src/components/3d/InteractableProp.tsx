import React, { useMemo, useRef } from 'react';
import { RigidBody } from '@react-three/rapier';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import HackableObject, { HackableData } from './HackableObject';

export type InteractablePropType = 'door' | 'camera' | 'terminal';

interface InteractablePropProps {
    id: string;
    type: InteractablePropType;
    position: [number, number, number];
    rotationY?: number;
    vulnerability: string;
    targetedObjectId: string | null;
    isAiming: boolean;
    hackedObjects: Record<string, boolean>;
    onHack: (data: HackableData) => void;
}

function getTypeColor(type: InteractablePropType): string {
    switch (type) {
        case 'door':
            return '#7bc8ff';
        case 'camera':
            return '#ff7bd6';
        case 'terminal':
            return '#67f7b8';
        default:
            return '#00f0ff';
    }
}

export default function InteractableProp({
    id,
    type,
    position,
    rotationY = 0,
    vulnerability,
    targetedObjectId,
    isAiming,
    hackedObjects,
    onHack,
}: InteractablePropProps): JSX.Element {
    const isTargeted = targetedObjectId === id;
    const isHacked = Boolean(hackedObjects[id]);
    const groupRef = useRef<THREE.Group>(null);
    const doorPanelRef = useRef<THREE.Mesh>(null);
    const camHeadRef = useRef<THREE.Mesh>(null);
    const terminalScreenRef = useRef<THREE.Mesh>(null);

    const hackableData: HackableData = useMemo(
        () => ({
            id,
            name: `World ${type}`,
            type,
            vulnerability,
            status: isHacked ? 'hacked' : 'exploitable',
        }),
        [id, type, vulnerability, isHacked]
    );

    useFrame((state, delta) => {
        if (!groupRef.current) return;

        if (type === 'door' && doorPanelRef.current) {
            const targetRotation = isHacked ? -Math.PI / 2 : 0;
            doorPanelRef.current.rotation.y = THREE.MathUtils.lerp(doorPanelRef.current.rotation.y, targetRotation, Math.min(1, delta * 3));
        }

        if (type === 'camera' && camHeadRef.current) {
            if (isHacked) {
                camHeadRef.current.rotation.x = THREE.MathUtils.lerp(camHeadRef.current.rotation.x, 0.65, Math.min(1, delta * 2));
            } else {
                camHeadRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.8) * 0.8;
            }
        }

        if (type === 'terminal' && terminalScreenRef.current) {
            const pulse = 0.35 + Math.sin(state.clock.elapsedTime * 3) * 0.08;
            const emissiveIntensity = isHacked ? 0.8 : pulse;
            const material = terminalScreenRef.current.material as THREE.MeshStandardMaterial;
            material.emissiveIntensity = emissiveIntensity;
        }
    });

    return (
        <group ref={groupRef} position={position} rotation={[0, rotationY, 0]}>
            <HackableObject
                data={hackableData}
                position={[0, 0, 0]}
                onHack={onHack}
                isTargeted={isTargeted}
                isAiming={isAiming}
            >
                <group>
                    {type === 'door' && (
                        <>
                            <RigidBody type="fixed" colliders="cuboid" position={[0, 1.2, 0]}>
                                <mesh ref={doorPanelRef} castShadow receiveShadow>
                                    <boxGeometry args={[1.6, 2.4, 0.16]} />
                                    <meshStandardMaterial
                                        color={isHacked ? '#2e4f46' : '#24364d'}
                                        emissive={isHacked ? '#67f7b8' : '#0b1b2d'}
                                        emissiveIntensity={isHacked ? 0.28 : 0.12}
                                        metalness={0.72}
                                        roughness={0.35}
                                    />
                                </mesh>
                            </RigidBody>
                            <mesh position={[0.54, 1.2, 0.1]}>
                                <boxGeometry args={[0.16, 0.22, 0.08]} />
                                <meshBasicMaterial color={isHacked ? '#67f7b8' : '#ff5e7d'} />
                            </mesh>
                        </>
                    )}

                    {type === 'camera' && (
                        <>
                            <mesh position={[0, 1.35, 0]} castShadow>
                                <cylinderGeometry args={[0.08, 0.08, 0.8, 10]} />
                                <meshStandardMaterial color="#293447" metalness={0.84} roughness={0.3} />
                            </mesh>
                            <mesh ref={camHeadRef} position={[0, 1.7, 0.2]} castShadow>
                                <boxGeometry args={[0.45, 0.24, 0.35]} />
                                <meshStandardMaterial
                                    color="#1f2a3c"
                                    emissive={isHacked ? '#67f7b8' : '#ff7bd6'}
                                    emissiveIntensity={isHacked ? 0.3 : 0.22}
                                    metalness={0.82}
                                    roughness={0.28}
                                />
                            </mesh>
                            <mesh position={[0, 1.7, 0.4]}>
                                <sphereGeometry args={[0.08, 10, 10]} />
                                <meshBasicMaterial color={isHacked ? '#67f7b8' : '#ff2f6d'} />
                            </mesh>
                        </>
                    )}

                    {type === 'terminal' && (
                        <>
                            <RigidBody type="fixed" colliders="cuboid" position={[0, 0.7, 0]}>
                                <mesh castShadow receiveShadow>
                                    <boxGeometry args={[0.95, 1.4, 0.62]} />
                                    <meshStandardMaterial color="#223249" metalness={0.62} roughness={0.38} />
                                </mesh>
                            </RigidBody>
                            <mesh ref={terminalScreenRef} position={[0, 0.92, 0.33]}>
                                <planeGeometry args={[0.62, 0.78]} />
                                <meshStandardMaterial
                                    color={isHacked ? '#9fffd8' : '#8bd6ff'}
                                    emissive={isHacked ? '#67f7b8' : '#00f0ff'}
                                    emissiveIntensity={isHacked ? 0.8 : 0.4}
                                    metalness={0.2}
                                    roughness={0.1}
                                />
                            </mesh>
                        </>
                    )}

                    {isTargeted && !isHacked && (
                        <pointLight color={getTypeColor(type)} intensity={0.8} distance={6} position={[0, 1.2, 0]} />
                    )}

                    {isHacked && (
                        <pointLight color="#67f7b8" intensity={1.1} distance={8} position={[0, 1.1, 0]} />
                    )}
                </group>
            </HackableObject>
        </group>
    );
}
