import React from 'react';
import { RigidBody } from '@react-three/rapier';
import { Box } from '@react-three/drei';
import { HackableData } from './HackableObject';
import CityBlock from './CityBlock';
import InteractableProp, { type InteractablePropType } from './InteractableProp';
import { getMissionWorldPosition } from './missionNodes';
import ThreatZone from './ThreatZone';
import { calculateThreatLevel } from './threatUtils';

const CITY_GRID_RANGE = 2;
const BLOCK_SIZE = 30; // Size of each city block

interface WorldEnvironmentProps {
    targetedObjectId: string | null;
    isAiming: boolean;
    onGlobalHack: (data: HackableData) => void;
    hackedObjects: Record<string, boolean>;
    activeMission: number;
}

export default function WorldEnvironment({ targetedObjectId, isAiming, onGlobalHack, hackedObjects, activeMission }: WorldEnvironmentProps): JSX.Element {

    const blocks = [];
    for (let x = -CITY_GRID_RANGE; x <= CITY_GRID_RANGE; x++) {
        for (let z = -CITY_GRID_RANGE; z <= CITY_GRID_RANGE; z++) {
            // Clear a center plaza space for spawn
            if (x === 0 && z === 0) continue;

            blocks.push(
                <CityBlock
                    key={`${x}-${z}`}
                    position={[x * BLOCK_SIZE, 0, z * BLOCK_SIZE]}
                    size={BLOCK_SIZE}
                    targetedObjectId={targetedObjectId}
                    isAiming={isAiming}
                    onHack={onGlobalHack}
                    hackedObjects={hackedObjects}
                />
            );
        }
    }

    const interactableProps: Array<{
        id: string;
        type: InteractablePropType;
        position: [number, number, number];
        rotationY?: number;
        vulnerability: string;
    }> = [
        {
            id: 'PROP_DOOR_HUB_01',
            type: 'door',
            position: [-4.2, 0, -9.1],
            rotationY: Math.PI * 0.5,
            vulnerability: 'DOOR_FIRMWARE_REPLAY',
        },
        {
            id: 'PROP_DOOR_HUB_02',
            type: 'door',
            position: [4.4, 0, -8.8],
            rotationY: -Math.PI * 0.5,
            vulnerability: 'RFID_CLONE_CHAIN',
        },
        {
            id: 'PROP_CAM_RING_01',
            type: 'camera',
            position: [-8.4, 0, -3.2],
            rotationY: 0.4,
            vulnerability: 'CCTV_FEED_OVERRIDE',
        },
        {
            id: 'PROP_CAM_RING_02',
            type: 'camera',
            position: [8.2, 0, -3.8],
            rotationY: -0.5,
            vulnerability: 'LENS_CONTROL_BUFFER',
        },
        {
            id: 'PROP_TERM_HUB_01',
            type: 'terminal',
            position: [-2.3, 0, -12.4],
            rotationY: 0,
            vulnerability: 'DEFAULT_ADMIN_STACK',
        },
        {
            id: 'PROP_TERM_HUB_02',
            type: 'terminal',
            position: [2.6, 0, -12.1],
            rotationY: Math.PI,
            vulnerability: 'LEGACY_PATCH_GAP',
        },
    ];

    return (
        <group>
            {/* Global GroundPlane (Asphalt) */}
            <RigidBody type="fixed" colliders="cuboid" position={[0, -0.5, 0]}>
                <Box name="WALKABLE_SURFACE" args={[(CITY_GRID_RANGE * 2 + 2) * BLOCK_SIZE, 1, (CITY_GRID_RANGE * 2 + 2) * BLOCK_SIZE]} receiveShadow>
                    <meshStandardMaterial color="#16243a" emissive="#071020" emissiveIntensity={0.22} roughness={0.7} metalness={0.2} />
                </Box>
            </RigidBody>

            {/* Mission objective beacon */}
            <group position={getMissionWorldPosition(activeMission)}>
                {/* Threat zone indicator */}
                <ThreatZone 
                    position={[0, 0, 0]} 
                    radius={18} 
                    level={calculateThreatLevel(getMissionWorldPosition(activeMission)[0], getMissionWorldPosition(activeMission)[2])} 
                />
                
                <mesh position={[0, 5.2, 0]}>
                    <cylinderGeometry args={[0.12, 0.32, 10.2, 12]} />
                    <meshBasicMaterial color="#00f0ff" transparent opacity={0.33} />
                </mesh>
                <mesh position={[0, 0.65, 0]}>
                    <torusGeometry args={[1.2, 0.08, 8, 28]} />
                    <meshBasicMaterial color="#00f0ff" />
                </mesh>
                <pointLight color="#00f0ff" intensity={1.5} distance={14} position={[0, 1.1, 0]} />
            </group>

            {/* Arterial lane strips for street readability */}
            {[-1, 0, 1].map((lane) => (
                <group key={`lane-x-${lane}`} position={[lane * BLOCK_SIZE, 0.04, 0]}>
                    <mesh rotation={[-Math.PI / 2, 0, 0]}>
                        <planeGeometry args={[1.6, (CITY_GRID_RANGE * 2 + 2) * BLOCK_SIZE]} />
                        <meshBasicMaterial color="#00f0ff" transparent opacity={0.22} />
                    </mesh>
                </group>
            ))}

            {[-1, 0, 1].map((lane) => (
                <group key={`lane-z-${lane}`} position={[0, 0.04, lane * BLOCK_SIZE]}>
                    <mesh rotation={[-Math.PI / 2, 0, Math.PI / 2]}>
                        <planeGeometry args={[1.4, (CITY_GRID_RANGE * 2 + 2) * BLOCK_SIZE]} />
                        <meshBasicMaterial color="#ff00e5" transparent opacity={0.14} />
                    </mesh>
                </group>
            ))}

            {/* Spawn-adjacent landmarks for immediate visual orientation */}
            {[
                [-6, 1.2, -10],
                [7, 1.1, -11],
                [-9, 1.35, -2],
                [9, 1.25, -3],
                [0, 1, -14],
            ].map((landmark, index) => (
                <RigidBody key={`landmark-${index}`} type="fixed" colliders="cuboid" position={[landmark[0], landmark[1], landmark[2]] as [number, number, number]}>
                    <mesh castShadow receiveShadow>
                        <boxGeometry args={[1.4, 2.2 + (index % 2) * 0.8, 1.4]} />
                        <meshStandardMaterial color="#152033" emissive="#00f0ff" emissiveIntensity={0.22} roughness={0.48} metalness={0.35} />
                    </mesh>
                </RigidBody>
            ))}

            {/* Cyber Grid Base below the blocks for aesthetic alignment */}
            <gridHelper args={[(CITY_GRID_RANGE * 2) * BLOCK_SIZE, CITY_GRID_RANGE * 4, '#00f0ff', '#111122']} position={[0, 0.01, 0]} />

            {/* Center Plaza Spawner Decorations */}
            <RigidBody type="fixed" colliders="cuboid" position={[0, 0.4, 0]}>
                <Box name="WALKABLE_SURFACE" args={[10, 0.8, 10]} receiveShadow>
                    <meshStandardMaterial color="#12172b" metalness={0.5} roughness={0.35} />
                </Box>
            </RigidBody>

            <mesh position={[0, 1.1, 0]}>
                <torusGeometry args={[4.2, 0.12, 12, 40]} />
                <meshBasicMaterial color="#00f0ff" transparent opacity={0.55} />
            </mesh>

            {/* Curated interactive environmental props around spawn and route */}
            {interactableProps.map((prop) => (
                <InteractableProp
                    key={prop.id}
                    id={prop.id}
                    type={prop.type}
                    position={prop.position}
                    rotationY={prop.rotationY}
                    vulnerability={prop.vulnerability}
                    targetedObjectId={targetedObjectId}
                    isAiming={isAiming}
                    hackedObjects={hackedObjects}
                    onHack={onGlobalHack}
                />
            ))}

            {/* City Blocks Generation */}
            {blocks}
        </group>
    );
}
