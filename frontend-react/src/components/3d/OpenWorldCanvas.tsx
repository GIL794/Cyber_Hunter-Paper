import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import { Sky, useProgress } from '@react-three/drei';
import * as THREE from 'three';
import { useNavigate } from 'react-router-dom';
import PlayerController from './PlayerController';
import SentinelDog from './SentinelDog';
import WorldEnvironment from './WorldEnvironment';
import PauseMenu from './PauseMenu';
import NPCDialogueUI from './NPCDialogueUI';
import type { NPCCharacterData, DialogueChoice, DialogueNode, NPCConsequence } from './npcSystem';
import { useGame } from '../../contexts/GameContext';
import OpenWorldMap from '../OpenWorldMap';
import { getMissionWorldPosition } from './missionNodes';
import { calculateThreatLevel } from './threatUtils';
import { getSentinelBehavior, type SentinelBehavior } from './sentinelBehaviorSystem';
import { INITIAL_PLAYER_STATE, applyThreatDamage, applyZoneRecovery, getMitigatedThreatLevel, type PlayerState } from './playerStateSystem';
import styles from './OpenWorldCanvas.module.css';

const DATA_OBJECTIVE_GB = 50;
const PHISHING_SCENARIO_ID = 'phishing_email_investigation_2026';

/**
 * Internal controller to handle Sentinel Dog following logic
 */
function CompanionController({ playerPosRef, tier }: { playerPosRef: React.RefObject<THREE.Vector3>, tier: number }) {
    const spawnPos = useMemo<[number, number, number]>(() => {
        // Capture the spawn position once. SentinelDog follows the live ref in its frame callback.
        // eslint-disable-next-line react-hooks/refs
        const p = playerPosRef.current;
        // eslint-disable-next-line react-hooks/refs
        return p ? [p.x + 2.5, p.y + 0.5, p.z + 1.5] : [2.5, 0.5, 1.5];
    }, [playerPosRef]);

    return (
        <SentinelDog 
            mode="follow"
            playerPosRef={playerPosRef}
            tier={tier} 
            accentColor="#00f0ff"
            position={spawnPos}
        />
    );
}

export default function OpenWorldCanvas(): JSX.Element {
    const navigate = useNavigate();
    const [hudWarning, setHudWarning] = useState<string | null>(null);
    const [sceneReady, setSceneReady] = useState(false);
    const [pointerLocked, setPointerLocked] = useState(false);
    const [isAiming, setIsAiming] = useState(false);
    const [activeMission, setActiveMission] = useState<number>(1);
    const { active, progress } = useProgress();

    const [targetedObjectId, setTargetedObjectId] = useState<string | null>(null);
    const [hackedObjects, setHackedObjects] = useState<Record<string, boolean>>({});
    const [playerXZ, setPlayerXZ] = useState<{ x: number; z: number }>({ x: 0, z: 0 });
    const [playerVelocity, setPlayerVelocity] = useState(0);
    const worldThreatLevel = useMemo(
        () => calculateThreatLevel(playerXZ.x, playerXZ.z),
        [playerXZ.x, playerXZ.z],
    );
    const [playerState, setPlayerState] = useState<PlayerState>(INITIAL_PLAYER_STATE);
    const [isPaused, setIsPaused] = useState(false);
    const [equippedTool, setEquippedTool] = useState('Pulse Exploit');
    const [inventoryItems] = useState<string[]>([]);
    const [guardAlertStage, setGuardAlertStage] = useState<'calm' | 'suspicious' | 'alert' | 'combat' | 'lockdown'>('calm');
    const [chaseActive, setChaseActive] = useState(false);
    const [escapeTimer, setEscapeTimer] = useState(0);
    const [activeDialogue, setActiveDialogue] = useState<{
        npc: NPCCharacterData;
        dialogueTree: DialogueNode[];
        currentNode: DialogueNode;
    } | null>(null);
    const playerPosRef = useRef(new THREE.Vector3());
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const hudWarningTimeoutRef = useRef<number | null>(null);
    const scenarioLaunchLockRef = useRef(false);

    const { currentLevel } = useGame();
    
    // REDIRECT LOGIC: Any exploration or mission selection goes to Phishing Scenario
    const handleGlobalHack = () => {
        navigate(`/play/${PHISHING_SCENARIO_ID}`);
    };

    const handleMissionSelect = () => {
        navigate(`/play/${PHISHING_SCENARIO_ID}`);
    };

    const sentinelTier = currentLevel >= 8 ? 3 : currentLevel >= 4 ? 2 : 1;
    const missionComplete = playerState.dataCollected >= DATA_OBJECTIVE_GB;
    const isOperationLocked = playerState.health <= 0 || missionComplete;
    const isDialogueOpen = Boolean(activeDialogue);
    const sentinelBehavior = useMemo<SentinelBehavior>(() => {
        const missionPos = getMissionWorldPosition(activeMission);
        const distToBeacon = Math.hypot(playerXZ.x - missionPos[0], playerXZ.z - missionPos[2]);
        return getSentinelBehavior(worldThreatLevel, sentinelTier, currentLevel, distToBeacon, playerVelocity);
    }, [activeMission, currentLevel, playerVelocity, playerXZ.x, playerXZ.z, sentinelTier, worldThreatLevel]);

    useEffect(() => {
        const handlePointerLockChange = () => {
            setPointerLocked(document.pointerLockElement === canvasRef.current);
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key.toLowerCase() === 'p' && !isOperationLocked) {
                setIsPaused((prev) => {
                    const next = !prev;
                    if (next && document.pointerLockElement === canvasRef.current) {
                        document.exitPointerLock();
                    }
                    return next;
                });
            }

            if (event.key === 'Escape') {
                setIsPaused(false);
            }
        };

        document.addEventListener('pointerlockchange', handlePointerLockChange);
        window.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('pointerlockchange', handlePointerLockChange);
            window.removeEventListener('keydown', handleKeyDown);
            if (hudWarningTimeoutRef.current !== null) {
                window.clearTimeout(hudWarningTimeoutRef.current);
            }
        };
    }, [isOperationLocked]);

    const handleNPCConsequence = (consequence: NPCConsequence) => {
        if (consequence.grantReward) {
            setHudWarning(`SOCIAL PAYOUT : +${consequence.grantReward.xp}XP`);
            if (hudWarningTimeoutRef.current !== null) {
                window.clearTimeout(hudWarningTimeoutRef.current);
            }
            hudWarningTimeoutRef.current = window.setTimeout(() => setHudWarning(null), 2500);

            setPlayerState((prev) => ({
                ...prev,
                dataCollected: prev.dataCollected + Math.max(1, Math.round(consequence.grantReward?.xp ? consequence.grantReward.xp / 100 : 1)),
            }));
        }

        if (consequence.changeReputation && consequence.changeReputation < 0) {
            setGuardAlertStage('alert');
        }

        if (consequence.triggerAlert) {
            setChaseActive(true);
            setEscapeTimer(20);
            setGuardAlertStage('combat');
        }
    };

    const handleDialogueChoice = (choice: DialogueChoice, consequence?: NPCConsequence) => {
        if (consequence) {
            handleNPCConsequence(consequence);
        }

        if (!activeDialogue) return;

        if (choice.nextNodeId) {
            const nextNode = activeDialogue.dialogueTree.find((node) => node.id === choice.nextNodeId) ?? null;
            if (nextNode) {
                setActiveDialogue((prev) => (prev ? { ...prev, currentNode: nextNode } : prev));
                return;
            }
        }

        setActiveDialogue(null);
    };

    const handleDialogueNodeChange = (nextNode: DialogueNode | null) => {
        if (!nextNode) {
            setActiveDialogue(null);
            return;
        }

        setActiveDialogue((prev) => (prev ? { ...prev, currentNode: nextNode } : prev));
    };

    const hackedCount = Object.keys(hackedObjects).length;

    useEffect(() => {
        if (isPaused || isDialogueOpen) return;

        const interval = window.setInterval(() => {
            if (isOperationLocked) return;
            const threat = worldThreatLevel;
            setPlayerState(prevState => {
                const mitigatedThreat = getMitigatedThreatLevel(threat, sentinelTier, sentinelBehavior);
                let newState = applyThreatDamage(prevState, mitigatedThreat, 0.5);
                newState = applyZoneRecovery(newState, threat, 0.5);

                if (chaseActive && (guardAlertStage === 'combat' || guardAlertStage === 'lockdown')) {
                    newState = applyThreatDamage(newState, 'danger', 0.2);
                }

                return newState;
            });
        }, 500);

        return () => window.clearInterval(interval);
    }, [worldThreatLevel, sentinelTier, sentinelBehavior, isOperationLocked, chaseActive, guardAlertStage, isPaused, isDialogueOpen]);

    useEffect(() => {
        if (!chaseActive || isOperationLocked) return;

        const interval = window.setInterval(() => {
            const canEscapeProgress = worldThreatLevel === 'safe' || worldThreatLevel === 'caution';
            if (!canEscapeProgress) return;

            setEscapeTimer((prev) => {
                const next = Math.max(0, prev - 1);
                if (next === 0) {
                    setChaseActive(false);
                    setGuardAlertStage('suspicious');
                    setHudWarning('PURSUIT BROKEN : SIGNAL LOST');
                    if (hudWarningTimeoutRef.current !== null) {
                        window.clearTimeout(hudWarningTimeoutRef.current);
                    }
                    hudWarningTimeoutRef.current = window.setTimeout(() => setHudWarning(null), 2400);
                }
                return next;
            });
        }, 1000);

        return () => window.clearInterval(interval);
    }, [chaseActive, worldThreatLevel, isOperationLocked]);

    const showLoadingOverlay = active || !sceneReady;
    const handleRestartOperation = () => {
        if (document.pointerLockElement === canvasRef.current) {
            document.exitPointerLock();
        }
        scenarioLaunchLockRef.current = false;
        setPlayerState(INITIAL_PLAYER_STATE);
        setHackedObjects({});
        setTargetedObjectId(null);
        setHudWarning(null);
        setActiveMission(1);
        setIsPaused(false);
        setChaseActive(false);
        setEscapeTimer(0);
        setGuardAlertStage('calm');
        setActiveDialogue(null);
    };

    return (
        <div className={styles.canvasContainer}>
            <Canvas
                shadows
                dpr={[1, 1.15]}
                gl={{ antialias: false, powerPreference: 'low-power' }}
                camera={{ position: [0, 3.4, 8.2], fov: 72 }}
                onCreated={({ gl }) => {
                    canvasRef.current = gl.domElement;
                    gl.setClearColor('#030814');
                    requestAnimationFrame(() => setSceneReady(true));
                }}
            >
                <ambientLight intensity={0.45} />
                <hemisphereLight
                    color="#5bc7ff"
                    groundColor="#04060e"
                    intensity={0.6}
                />
                <directionalLight
                    castShadow
                    position={[20, 50, -20]}
                    intensity={1.08}
                    shadow-mapSize={[1024, 1024]}
                    shadow-camera-left={-60}
                    shadow-camera-right={60}
                    shadow-camera-top={60}
                    shadow-camera-bottom={-60}
                    color="#8a9cff"
                />
                <directionalLight
                    position={[-24, 28, 18]}
                    intensity={0.5}
                    color="#00f0ff"
                />
                <pointLight position={[0, 6, 0]} intensity={1.4} distance={56} color="#00f0ff" />
                <fog args={['#040913', 18, 260]} attach="fog" />
                <Sky sunPosition={[70, 22, -90]} turbidity={0.32} rayleigh={0.58} />

                <Suspense fallback={null}>
                    <Physics gravity={[0, -15, 0]}>
                        <WorldEnvironment
                            targetedObjectId={targetedObjectId}
                            isAiming={isAiming}
                            onGlobalHack={handleGlobalHack}
                            hackedObjects={hackedObjects}
                            activeMission={activeMission}
                        />
                        <PlayerController
                            controlsEnabled={!isOperationLocked && !isPaused && !isDialogueOpen && pointerLocked}
                            onTargetChange={(id) => setTargetedObjectId(id)}
                            onAimChange={setIsAiming}
                            onPositionChange={(pos) => {
                                playerPosRef.current.copy(pos);
                                setPlayerXZ((prev) => {
                                    const vel = Math.hypot(pos.x - prev.x, pos.z - prev.z);
                                    setPlayerVelocity(vel);
                                    if (Math.abs(prev.x - pos.x) < 0.25 && Math.abs(prev.z - pos.z) < 0.25) {
                                        return prev;
                                    }
                                    return { x: pos.x, z: pos.z };
                                });
                            }}
                        />
                        <CompanionController 
                            playerPosRef={playerPosRef} 
                            tier={sentinelTier} 
                        />
                    </Physics>
                </Suspense>
            </Canvas>

            {showLoadingOverlay && (
                <div className={styles.loadingOverlay}>
                    <div className={styles.loadingSpinner} />
                    <div className={styles.loadingTitle}>INITIALIZING OPEN WORLD...</div>
                    <div className={styles.loadingSubtitle}>Rendering city sectors and systems</div>
                    <div className={styles.loadingProgress}>{Math.round(progress)}%</div>
                </div>
            )}

            {playerState.health <= 0 && (
                <div className={styles.loadingOverlay}>
                    <div className={styles.statusTitleCritical}>⚠ SYSTEMS CRITICAL ⚠</div>
                    <div className={styles.statusBody}>Your agent suffered catastrophic system failure in hostile territory.</div>
                    <div className={styles.statusStat}>Data Exfiltrated: {playerState.dataCollected} GB</div>
                    <div className={styles.statusStatCompact}>Targets Hacked: {hackedCount}</div>
                    <button onClick={handleRestartOperation} className={`${styles.statusButton} ${styles.statusButtonCritical}`}>RESTART OPERATION</button>
                </div>
            )}

            {missionComplete && playerState.health > 0 && (
                <div className={styles.loadingOverlay}>
                    <div className={styles.statusTitleSuccess}>✓ DATA OBJECTIVE COMPLETE ✓</div>
                    <div className={styles.statusBody}>Operation successful. You reached the exfiltration target.</div>
                    <div className={styles.statusStat}>Data Exfiltrated: {playerState.dataCollected} / {DATA_OBJECTIVE_GB} GB</div>
                    <div className={styles.statusStatCompact}>Targets Hacked: {hackedCount}</div>
                    <button onClick={handleRestartOperation} className={`${styles.statusButton} ${styles.statusButtonSuccess}`}>START NEW OPERATION</button>
                </div>
            )}

            {!showLoadingOverlay && !isOperationLocked && (
                <>
                    <section className={`${styles.worldOpsOverlay} ${playerState.health < 30 ? styles.criticalHealth : ''}`} aria-label="Open world operation status">
                        <div className={styles.overlayHeader}>
                            <span className={styles.bracket}>[</span> // OPERATIVE STATUS <span className={styles.bracket}>]</span>
                        </div>
                        <div className={styles.overlayRow}>
                            <span className={styles.overlayLabel}>HEALTH</span>
                            <div className={styles.progressBar}>
                                <div className={styles.barTrack}>
                                    <div className={`${styles.barFill} ${styles.healthBar}`} style={{ width: `${playerState.health}%` }} />
                                </div>
                                <span className={styles.percentageText}>{Math.ceil(playerState.health)}%</span>
                            </div>
                        </div>
                        <div className={styles.overlayRow}>
                            <span className={styles.overlayLabel}>FIREWALL</span>
                            <div className={styles.progressBar}>
                                <div className={styles.barTrack}>
                                    <div className={`${styles.barFill} ${styles.firewallBar}`} style={{ width: `${playerState.firewall}%` }} />
                                </div>
                                <span className={styles.percentageText}>{Math.ceil(playerState.firewall)}%</span>
                            </div>
                        </div>
                        <div className={styles.overlayRow}>
                            <span className={styles.overlayLabel}>BANDWIDTH</span>
                            <div className={styles.progressBar}>
                                <div className={styles.barTrack}>
                                    <div className={`${styles.barFill} ${styles.bandwidthBar}`} style={{ width: `${playerState.bandwidth}%` }} />
                                </div>
                                <span className={styles.percentageText}>{Math.ceil(playerState.bandwidth)}%</span>
                            </div>
                        </div>
                        <div className={styles.overlayRow}>
                            <span className={styles.overlayLabel}>DATA COLLECTED</span>
                            <span className={`${styles.overlayValue} ${styles.valueNeutral}`}>{playerState.dataCollected} GB</span>
                        </div>
                        <div className={styles.overlayRow}>
                            <span className={styles.overlayLabel}>ZONE THREAT</span>
                            <span className={`${styles.overlayValue} ${worldThreatLevel === 'safe' ? styles.valueSafe : worldThreatLevel === 'caution' ? styles.valueSuspicious : styles.valueAlert}`}>{worldThreatLevel.toUpperCase()}</span>
                        </div>
                        <div className={styles.overlayRow}>
                            <span className={styles.overlayLabel}>SENTINEL MODE</span>
                            <span className={`${styles.overlayValue} ${styles.valueSafe}`}>{sentinelBehavior.toUpperCase()}</span>
                        </div>
                        <div className={styles.overlayRow}>
                            <span className={styles.overlayLabel}>GUARD ALERT</span>
                            <span className={`${styles.overlayValue} ${guardAlertStage === 'calm' ? styles.valueSafe : guardAlertStage === 'suspicious' ? styles.valueSuspicious : styles.valueAlert}`}>{guardAlertStage.toUpperCase()}</span>
                        </div>
                        {chaseActive && (
                            <div className={styles.overlayRow}>
                                <span className={styles.overlayLabel}>ESCAPE WINDOW</span>
                                <span className={`${styles.overlayValue} ${styles.valueAlert}`}>{escapeTimer}s</span>
                            </div>
                        )}
                    </section>
                    <section className={styles.tacticalOverlay} aria-label="Tactical map and mission routing">
                        <OpenWorldMap onSelectMission={handleMissionSelect} hackedCount={hackedCount} targetLocked={Boolean(targetedObjectId)} sentinelTier={sentinelTier} />
                    </section>
                    {!pointerLocked && (
                        <button type="button" className={styles.engageControlsButton} onClick={() => canvasRef.current?.requestPointerLock()}>ENGAGE CONTROLS</button>
                    )}
                </>
            )}

            <div className={styles.crosshair}>
                <div className={targetedObjectId ? styles.crosshairDotTargeted : styles.crosshairDot} />
            </div>

            {hudWarning && <div className={styles.hudWarning}>{hudWarning}</div>}

            {chaseActive && !isOperationLocked && (
                <div className={styles.chaseBanner}>GUARD PURSUIT ACTIVE · HOLD LOW THREAT TO EVASION ({escapeTimer}s)</div>
            )}

            <PauseMenu
                isOpen={isPaused && !isOperationLocked}
                health={playerState.health}
                firewall={playerState.firewall}
                bandwidth={playerState.bandwidth}
                dataCollected={playerState.dataCollected}
                equippedTool={equippedTool}
                inventoryItems={inventoryItems}
                onClose={() => setIsPaused(false)}
                onEquipTool={setEquippedTool}
            />

            <NPCDialogueUI
                isOpen={Boolean(activeDialogue)}
                npc={activeDialogue?.npc ?? null}
                currentNode={activeDialogue?.currentNode ?? null}
                dialogueTree={activeDialogue?.dialogueTree ?? []}
                onNodeChange={handleDialogueNodeChange}
                onClose={() => setActiveDialogue(null)}
                onChoiceSelected={handleDialogueChoice}
                onDialogueEnd={() => setActiveDialogue(null)}
            />

            <div className={styles.scanlines} />

            <div className={styles.controlsOverlay}>
                <div className={styles.osHeader}><span className={styles.bracket}>[</span> CYBEROS v9.4 // OPERATIONS INPUT <span className={styles.bracket}>]</span></div>
                <div><span className={styles.keyBind}>WASD</span> NAVIGATE</div>
                <div><span className={styles.keyBind}>MOUSE</span> CAMERA VECTOR</div>
                <div><span className={styles.keyBind}>RIGHT CLICK (HOLD)</span> PROFILE TARGETS</div>
                <div><span className={styles.keyBind}>E (HOLD)</span> EXECUTE EXPLOIT</div>
                <div><span className={styles.keyBind}>SHIFT</span> SPRINT</div>
                <div><span className={styles.keyBind}>SPACE</span> EVADE / JUMP</div>
                <div><span className={styles.keyBind}>P</span> PAUSE + LOADOUT</div>
                <div><span className={styles.keyBind}>ESC</span> RELEASE CURSOR</div>
            </div>
        </div>
    );
}
