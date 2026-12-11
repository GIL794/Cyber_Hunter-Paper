import React, { useMemo } from 'react';
import { getThreatColor, getThreatGlow, type ThreatLevel } from './threatUtils';

interface ThreatZoneProps {
    position: [number, number, number];
    radius: number;
    level: ThreatLevel;
}

export default function ThreatZone({ position, radius, level }: ThreatZoneProps): JSX.Element {
    const color = getThreatColor(level);
    const glowIntensity = getThreatGlow(level);

    // Create expanding rings visualization
    const rings = useMemo(() => {
        return [
            { scale: 1, opacity: glowIntensity * 0.5 },
            { scale: 1.4, opacity: glowIntensity * 0.3 },
            { scale: 1.8, opacity: glowIntensity * 0.15 },
        ];
    }, [glowIntensity]);

    return (
        <group position={position}>
            {/* Core indicator */}
            <mesh position={[0, 0.1, 0]}>
                <cylinderGeometry args={[radius * 0.15, radius * 0.15, 0.1, 16]} />
                <meshBasicMaterial color={color} transparent opacity={glowIntensity} />
            </mesh>

            {/* Expanding threat rings */}
            {rings.map((ring, i) => (
                <mesh key={i} position={[0, 0.08, 0]}>
                    <cylinderGeometry args={[radius * ring.scale, radius * ring.scale, 0.05, 32]} />
                    <meshBasicMaterial 
                        color={color} 
                        transparent 
                        opacity={ring.opacity}
                        wireframe={level === 'critical'}
                    />
                </mesh>
            ))}
        </group>
    );
}
