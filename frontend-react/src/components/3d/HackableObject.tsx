import React, { useState, useRef, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import styles from './HackableObject.module.css';

export interface HackableData {
    id: string;
    name: string;
    type: 'camera' | 'door' | 'terminal' | 'server';
    vulnerability: string;
    status: 'secure' | 'exploitable' | 'hacked';
}

declare global {
    interface Window {
        webkitAudioContext?: typeof AudioContext;
    }
}

interface HackableObjectProps {
    data: HackableData;
    position: [number, number, number];
    children: React.ReactNode;
    onHack?: (data: HackableData) => void;
    isTargeted?: boolean;
    isAiming?: boolean;
}

export default function HackableObject({ data, position, children, onHack, isTargeted = false, isAiming = false }: HackableObjectProps): JSX.Element {
    const [hackingProgress, setHackingProgress] = useState(0);
    const [hacked, setHacked] = useState(data.status === 'hacked');
    const groupRef = useRef<THREE.Group>(null);
    const hackIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const isHoldingHackRef = useRef(false);
    

    const [previousStatus, setPreviousStatus] = useState(data.status);
    if (data.status !== previousStatus) {
        setPreviousStatus(data.status);
        setHacked(data.status === 'hacked');
    }

    // Custom hook to listen to global "hack" trigger events
    useEffect(() => {
        if (!isTargeted || !isAiming || hacked) return;

        const handleKeyDown = (e: KeyboardEvent) => {
            // If player is aiming (right click) and presses E, start hacking
            if (e.code === 'KeyE' && isTargeted && isAiming) {
                if (isHoldingHackRef.current) return;
                isHoldingHackRef.current = true;

                if (hackIntervalRef.current) {
                    clearInterval(hackIntervalRef.current);
                }
                hackIntervalRef.current = setInterval(() => {
                    setHackingProgress(p => {
                        const next = p + 2.5; // 40 ticks = 100%
                        if (next >= 100) {
                            if (hackIntervalRef.current) {
                                clearInterval(hackIntervalRef.current);
                                hackIntervalRef.current = null;
                            }
                            setHacked(true);
                            if (onHack) onHack({ ...data, status: 'hacked' });
                            return 100;
                        }
                        return next;
                    });
                }, 50);
            }
        };

        const handleKeyUp = (e: KeyboardEvent) => {
            if (e.code === 'KeyE') {
                isHoldingHackRef.current = false;
                if (hackIntervalRef.current) {
                    clearInterval(hackIntervalRef.current);
                    hackIntervalRef.current = null;
                }
                if (!hacked) setHackingProgress(0);
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        document.addEventListener('keyup', handleKeyUp);

        return () => {
            isHoldingHackRef.current = false;
            if (hackIntervalRef.current) {
                clearInterval(hackIntervalRef.current);
                hackIntervalRef.current = null;
            }
            document.removeEventListener('keydown', handleKeyDown);
            document.removeEventListener('keyup', handleKeyUp);
        };
    }, [isTargeted, isAiming, hacked, data, onHack]);

    const displayProgress = !isTargeted && !hacked ? 0 : hackingProgress;

    useFrame((state) => {
        if (groupRef.current && isTargeted) {
            groupRef.current.position.y = position[1] + Math.sin(state.clock.elapsedTime * 6) * 0.03;
        } else if (groupRef.current) {
            groupRef.current.position.y = position[1];
        }
    });

    const getStatusColor = () => {
        if (hacked) return '#00ff66';
        if (data.status === 'exploitable') return '#f5ff00';
        return '#ff0040';
    };
    const statusColor = getStatusColor();

    return (
        <group
            ref={groupRef}
            position={position}
            // Add user data so the Raycaster can identify it
            userData={{ isHackable: true, id: data.id }}
        >
            {children}

            {isTargeted && (
                <mesh>
                    <boxGeometry args={[1.2, 1.2, 1.2]} />
                    <meshBasicMaterial color={getStatusColor()} wireframe transparent opacity={0.6} />
                </mesh>
            )}

            {isTargeted && (
                <Html position={[0, 1.5, 0]} center className={styles.hudAnchor}>
                    <div
                        className={styles.profilerPanel}
                        style={{ '--status-color': statusColor } as React.CSSProperties}
                    >
                        <div className={styles.profilerHeader}>
                            <span>&gt; PROFILER</span>
                            <span>[{data.type.toUpperCase()}]</span>
                        </div>
                        <div className={styles.metaRow}>ID: <span className={styles.idValue}>{data.id}</span></div>
                        <div className={styles.metaRow}>VULN: <span className={styles.vulnValue}>{data.vulnerability}</span></div>
                        <div className={styles.metaRowWide}>STATUS: <span className={styles.statusValue}>{hacked ? 'COMPROMISED' : data.status.toUpperCase()}</span></div>

                        {!hacked && (
                            <div className={styles.hackSection}>
                                <div className={styles.hackHint}>[HOLD 'E'] EXECUTE EXPLOIT</div>
                                <div className={styles.progressTrack}>
                                    <div
                                        className={styles.progressFill}
                                        style={{ '--hack-progress': `${displayProgress}%` } as React.CSSProperties}
                                    />
                                </div>
                            </div>
                        )}

                        {hacked && (
                            <div className={styles.accessGranted}>
                                ACCESS GRANTED.
                            </div>
                        )}
                    </div>
                </Html>
            )}
        </group>
    );
}
