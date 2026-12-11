import React, { useMemo } from 'react';
import { RigidBody, CuboidCollider } from '@react-three/rapier';
import { Instances, Instance } from '@react-three/drei';
import HackableObject, { HackableData } from './HackableObject';

interface CityBlockProps {
    position: [number, number, number];
    size: number;
    targetedObjectId: string | null;
    isAiming: boolean;
    onHack: (data: HackableData) => void;
    hackedObjects: Record<string, boolean>;
}

function deterministicUnit(seed: number): number {
    const value = Math.sin(seed) * 10000;
    return value - Math.floor(value);
}

export default function CityBlock({ position, size, targetedObjectId, isAiming, onHack, hackedObjects }: CityBlockProps): JSX.Element {

    // Procedural Building Generation for this block
    const { buildings, hackables } = useMemo(() => {
        const b: Array<{ position: [number, number, number]; scale: [number, number, number] }> = [];
        const h: Array<{ data: HackableData; position: [number, number, number] }> = [];

        const lane = size / 4.2;
        const offsets = [
            [-lane, -lane], [0, -lane], [lane, -lane],
            [-lane, 0], [lane, 0],
            [-lane, lane], [0, lane], [lane, lane],
        ];

        offsets.forEach((off, i) => {
            // Skyscaper Height Variation
            const height = 8 + deterministicUnit(position[0] * 17.13 + position[2] * 31.7 + size * 9.11 + i * 2.97) * 28;
            const widthScale = 0.55 + deterministicUnit(position[0] * 6.9 + position[2] * 4.4 + i * 1.7) * 0.5;
            const depthScale = 0.55 + deterministicUnit(position[0] * 2.6 + position[2] * 5.3 + i * 2.4) * 0.48;
            const bPos: [number, number, number] = [position[0] + off[0], height / 2, position[2] + off[1]];
            b.push({
                position: bPos,
                scale: [size / 4.2 * widthScale, height, size / 4.2 * depthScale] as [number, number, number]
            });

            // 1 in 2 chance to have a hackable terminal or streetlight at the base of this building
            const hasHackable = deterministicUnit(position[0] * 11.41 + position[2] * 6.19 + i * 13.37 + size * 3.5) > 0.42;
            if (hasHackable) {
                const type = deterministicUnit(position[0] * 4.21 + position[2] * 5.03 + i * 7.09 + size * 1.13) > 0.5 ? 'camera' : 'terminal';
                const vuln = type === 'camera' ? 'CVE-2024-CCTV-BYPASS' : 'DEFAULT_CREDENTIALS';
                h.push({
                    data: {
                        id: `SYS_${Math.abs(position[0])}${Math.abs(position[2])}_${i}`,
                        name: `Grid ${type}`,
                        type,
                        vulnerability: vuln,
                        status: 'secure'
                    } as HackableData,
                    position: [bPos[0] + size / 10, 1, bPos[2] + size / 10] as [number, number, number]
                });
            }
        });

        return { buildings: b, hackables: h };
    }, [position, size]);

    return (
        <group>
            {/* Block Ground (Sidewalk) */}
            <RigidBody type="fixed" colliders="cuboid" position={[position[0], 0.1, position[2]]}>
                <mesh receiveShadow>
                    <boxGeometry args={[size - 2, 0.2, size - 2]} />
                    <meshStandardMaterial color="#23283f" roughness={0.82} metalness={0.08} />
                </mesh>
            </RigidBody>

            {/* Individual Building Colliders */}
            {buildings.map((b, i) => (
                <RigidBody key={`building-physics-${i}`} type="fixed" colliders={false} position={b.position}>
                    <CuboidCollider args={[b.scale[0] / 2, b.scale[1] / 2, b.scale[2] / 2]} />
                </RigidBody>
            ))}

            {/* Batched Visual Instances */}
            <group>
                <Instances range={buildings.length} receiveShadow>
                    <boxGeometry args={[1, 1, 1]} />
                    {/* Neon-lit window simulation material */}
                    <meshStandardMaterial
                        color="#16223a"
                        metalness={0.9}
                        roughness={0.2}
                        emissive="#00f0ff"
                        emissiveIntensity={0.28}
                    />
                    {buildings.map((b, i) => (
                        <Instance key={`build-${i}`} position={b.position} scale={b.scale} />
                    ))}
                </Instances>
            </group>

            {/* Building Neon Accent Strips */}
            <Instances range={buildings.length}>
                <boxGeometry args={[1.02, 1, 1.02]} />
                <meshBasicMaterial color="#ff00e5" wireframe transparent opacity={0.28} />
                {buildings.map((b, i) => (
                    <Instance key={`neon-${i}`} position={[b.position[0], b.position[1] + b.scale[1] / 2, b.position[2]]} scale={[b.scale[0], 0.8, b.scale[2]]} />
                ))}
            </Instances>

            {/* Hackables */}
            {hackables.map((h) => {
                const isHacked = hackedObjects[h.data.id];
                const isTargeted = targetedObjectId === h.data.id;

                return (
                    <HackableObject
                        key={h.data.id}
                        data={h.data}
                        position={h.position}
                        onHack={onHack}
                        isTargeted={isTargeted}
                        isAiming={isAiming}
                    >
                        <mesh receiveShadow>
                            <boxGeometry args={h.data.type === 'camera' ? [0.4, 0.6, 0.4] : [0.6, 1.2, 0.6]} />
                            <meshStandardMaterial color="#2d2d3a" metalness={0.9} />

                            {/* Internal neon light based on status */}
                            <mesh position={[0, h.data.type === 'camera' ? 0.35 : 0.65, 0]}>
                                <boxGeometry args={[0.2, 0.1, 0.2]} />
                                <meshBasicMaterial color={isHacked ? "#00ff66" : (isTargeted ? "#ff0040" : "#00f0ff")} />
                            </mesh>
                        </mesh>
                    </HackableObject>
                );
            })}
        </group>
    );
}
