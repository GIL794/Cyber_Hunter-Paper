import { playSound } from '../../audio/AudioManager';
import React, { useRef, useState, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CapsuleCollider, RigidBody, RapierRigidBody } from '@react-three/rapier';
import { Line } from '@react-three/drei';
import * as THREE from 'three';

const WALK_SPEED = 5;
const RUN_SPEED = 9;
const JUMP_FORCE = 7;
const LERP_SPEED = 10;

interface PlayerControllerProps {
    onTargetChange?: (targetId: string | null) => void; // Tell canvas what we're looking at
    onAimChange?: (aiming: boolean) => void;
    onPositionChange?: (pos: THREE.Vector3) => void;
    controlsEnabled?: boolean;
}

export default function PlayerController({ onTargetChange, onAimChange, onPositionChange, controlsEnabled = true }: PlayerControllerProps): JSX.Element {
    const rigidBodyRef = useRef<RapierRigidBody>(null);
    const { camera, scene, gl } = useThree();

    // States
    const [movement, setMovement] = useState({ forward: false, backward: false, left: false, right: false });
    const [running, setRunning] = useState(false);
    const [aiming, setAiming] = useState(false); // "Focus / Hack mode"
    const [jump, setJump] = useState(false);

    // Targeting
    const raycaster = useRef(new THREE.Raycaster());
    const centerScreen = new THREE.Vector2(0, 0);
    const [targetedObjectId, setTargetedObjectId] = useState<string | null>(null);
    const [targetedPosition, setTargetedPosition] = useState<THREE.Vector3 | null>(null);
    const raycastCooldown = useRef(0);

    // Camera & Logic refs
    const euler = useRef(new THREE.Euler(0, 0, 0, 'YXZ'));
    const currentCameraPos = useRef(new THREE.Vector3());
    const targetCameraPos = useRef(new THREE.Vector3());
    const playerPosition = useRef(new THREE.Vector3(0, 0.1, 0));
    const avatarGroup = useRef<THREE.Group>(null);

    // Procedural Animation Refs
    const avatarBodyRef = useRef<THREE.Mesh>(null);
    const avatarHeadRef = useRef<THREE.Group>(null);
    const smartphoneRef = useRef<THREE.Mesh>(null);
    const walkTime = useRef(0);
    const phoneWorldPos = useRef(new THREE.Vector3());
    const [lineStartPoint, setLineStartPoint] = useState<[number, number, number]>([0, 0, 0]);

    useEffect(() => {
        const canvas = gl.domElement;

        const handleKeyDown = (e: KeyboardEvent) => {
            if (!controlsEnabled) return;
            switch (e.code) {
                case 'KeyW': setMovement((m) => ({ ...m, forward: true })); break;
                case 'KeyS': setMovement((m) => ({ ...m, backward: true })); break;
                case 'KeyA': setMovement((m) => ({ ...m, left: true })); break;
                case 'KeyD': setMovement((m) => ({ ...m, right: true })); break;
                case 'ShiftLeft': setRunning(true); break;
                case 'Space': setJump(true); break;
                // Fire weapon with 'E' key
                case 'KeyE':
                    playSound('zap');
                    break;
            }
        };

        const handleKeyUp = (e: KeyboardEvent) => {
            if (!controlsEnabled) return;
            switch (e.code) {
                case 'KeyW': setMovement((m) => ({ ...m, forward: false })); break;
                case 'KeyS': setMovement((m) => ({ ...m, backward: false })); break;
                case 'KeyA': setMovement((m) => ({ ...m, left: false })); break;
                case 'KeyD': setMovement((m) => ({ ...m, right: false })); break;
                case 'ShiftLeft': setRunning(false); break;
                case 'Space': setJump(false); break;
            }
        };

        const handleMouseDown = (e: MouseEvent) => {
            if (!controlsEnabled) return;
            // Left mouse button (0) fires weapon
            if (e.button === 0) {
                playSound('zap');
            }
            if (e.button !== 2) return;

            if (document.pointerLockElement === canvas) {
                setAiming(true);
                return;
            }

            canvas.requestPointerLock();
        };

        const handleMouseUp = (e: MouseEvent) => {
            if (e.button === 2) setAiming(false);
        };

        const handleMouseMove = (e: MouseEvent) => {
            if (!controlsEnabled) return;
            if (document.pointerLockElement === canvas) {
                euler.current.y -= e.movementX * 0.002;
                euler.current.x -= e.movementY * 0.002;
                euler.current.x = Math.max(-Math.PI / 3, Math.min(Math.PI / 3, euler.current.x));
            }
        };

        const handleContextMenu = (e: MouseEvent) => {
            e.preventDefault();
        };

        const handlePointerLockChange = () => {
            if (document.pointerLockElement !== canvas) {
                setAiming(false);
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        document.addEventListener('keyup', handleKeyUp);
        canvas.addEventListener('mousedown', handleMouseDown);
        canvas.addEventListener('mouseup', handleMouseUp);
        canvas.addEventListener('contextmenu', handleContextMenu);
        document.addEventListener('mousemove', handleMouseMove);
        document.addEventListener('pointerlockchange', handlePointerLockChange);

        return () => {
            document.removeEventListener('keydown', handleKeyDown);
            document.removeEventListener('keyup', handleKeyUp);
            canvas.removeEventListener('mousedown', handleMouseDown);
            canvas.removeEventListener('mouseup', handleMouseUp);
            canvas.removeEventListener('contextmenu', handleContextMenu);
            document.removeEventListener('mousemove', handleMouseMove);
            document.removeEventListener('pointerlockchange', handlePointerLockChange);
        };
    }, [gl, controlsEnabled]);

    useEffect(() => {
        // Controls are disabled, input handlers will not fire
        // No need to manually reset state as handlers are inactive
    }, [controlsEnabled]);

    useEffect(() => {
        onAimChange?.(aiming);
    }, [aiming, onAimChange]);

    useFrame((state, delta) => {
        if (!rigidBodyRef.current || !avatarGroup.current) return;

        // Update internal playerPosition ref for camera and logic
        const t = rigidBodyRef.current.translation();
        playerPosition.current.set(t.x, t.y, t.z);
        if (onPositionChange) onPositionChange(playerPosition.current);

        if (!controlsEnabled) {
            const linvel = rigidBodyRef.current.linvel();
            rigidBodyRef.current.setLinvel({ x: 0, y: Math.max(-20, linvel.y), z: 0 }, true);
        }

        // 1. Calculate ideal camera offset (Third Person)
        const idealOffset = aiming ? new THREE.Vector3(0.8, 1.8, 2.0) : new THREE.Vector3(0, 2.5, 4.5);
        idealOffset.applyEuler(euler.current);
        targetCameraPos.current.copy(playerPosition.current).add(idealOffset);

        // Lerp camera position
        currentCameraPos.current.lerp(targetCameraPos.current, LERP_SPEED * delta);
        camera.position.copy(currentCameraPos.current);

        // Look target
        const lookAtOrigin = new THREE.Vector3(0, 1.5, -5).applyEuler(euler.current).add(playerPosition.current);
        camera.lookAt(lookAtOrigin);

        // 2. Perform profiling raycast only while aiming and at a lower frequency
        raycastCooldown.current -= delta;
        if (aiming && raycastCooldown.current <= 0) {
            raycastCooldown.current = 0.06; // ~16Hz raycast instead of every frame
            raycaster.current.setFromCamera(centerScreen, camera);
            const intersects = raycaster.current.intersectObjects(scene.children, true);

            let foundTarget: string | null = null;
            let foundPos: THREE.Vector3 | null = null;

            // Find the first intersecting object that has userData.isHackable
            for (let i = 0; i < Math.min(intersects.length, 5); i++) {
                let object: THREE.Object3D | null = intersects[i].object;
                while (object) {
                    if (object.userData && object.userData.isHackable) {
                        foundTarget = object.userData.id;
                        foundPos = new THREE.Vector3();
                        object.getWorldPosition(foundPos);
                        break;
                    }
                    object = object.parent;
                }
                if (foundTarget) break;
            }

            if (foundTarget !== targetedObjectId) {
                setTargetedObjectId(foundTarget);
                if (onTargetChange) onTargetChange(foundTarget);
            }

            if (foundTarget && foundPos) {
                setTargetedPosition((prev) => {
                    if (!prev || prev.distanceToSquared(foundPos as THREE.Vector3) > 0.04) {
                        return foundPos;
                    }
                    return prev;
                });
            } else if (targetedPosition !== null) {
                setTargetedPosition(null);
            }
        } else if (!aiming && (targetedObjectId !== null || targetedPosition !== null)) {
            setTargetedObjectId(null);
            if (onTargetChange) onTargetChange(null);
            setTargetedPosition(null);
        }

        // 3. Movement Calculations
        const currentSpeed = controlsEnabled ? (aiming ? WALK_SPEED * 0.4 : (running ? RUN_SPEED : WALK_SPEED)) : 0;
        const direction = new THREE.Vector3();
        const frontVector = new THREE.Vector3(0, 0, (movement.backward ? 1 : 0) - (movement.forward ? 1 : 0));
        const sideVector = new THREE.Vector3((movement.left ? 1 : 0) - (movement.right ? 1 : 0), 0, 0);

        const yawEuler = new THREE.Euler(0, euler.current.y, 0, 'YXZ');
        direction
            .subVectors(frontVector, sideVector)
            .normalize()
            .multiplyScalar(currentSpeed)
            .applyEuler(yawEuler);

        const isMoving = direction.lengthSq() > 0.1;

        // 4. Procedural Character Animations
        // Only apply bobbing to avatar mesh/group, not root group or rigid body
        if (controlsEnabled && aiming) {
            avatarGroup.current.rotation.y = avatarGroup.current.rotation.y + ((euler.current.y + Math.PI) - avatarGroup.current.rotation.y) * (15 * delta);

            // Raise arm to hold phone when aiming
            if (smartphoneRef.current) {
                // Manual Lerp for XYZ
                const t = 10 * delta;
                smartphoneRef.current.position.x += (0.4 - smartphoneRef.current.position.x) * t;
                smartphoneRef.current.position.y += (1.5 - smartphoneRef.current.position.y) * t;
                smartphoneRef.current.position.z += (0.4 - smartphoneRef.current.position.z) * t;
                smartphoneRef.current.rotation.set(0.2, -0.4, 0);
            }
            // Head looks down aim vector
            if (avatarHeadRef.current) {
                avatarHeadRef.current.rotation.x = avatarHeadRef.current.rotation.x + (euler.current.x - avatarHeadRef.current.rotation.x) * (10 * delta);
            }
        } else {
            if (isMoving) {
                const targetRotation = Math.atan2(direction.x, direction.z);
                // Compute shortest angle
                let diff = targetRotation - avatarGroup.current.rotation.y;
                while (diff < -Math.PI) diff += Math.PI * 2;
                while (diff > Math.PI) diff -= Math.PI * 2;
                avatarGroup.current.rotation.y += diff * 10 * delta;
            }

            // Lower arm normally
            if (smartphoneRef.current) {
                // Manual Lerp for XYZ
                const t = 5 * delta;
                smartphoneRef.current.position.x += (0.3 - smartphoneRef.current.position.x) * t;
                smartphoneRef.current.position.y += (1.0 - smartphoneRef.current.position.y) * t;
                smartphoneRef.current.position.z += (0.2 - smartphoneRef.current.position.z) * t;
                smartphoneRef.current.rotation.set(0.4, -0.2, 0);
            }
            if (avatarHeadRef.current) {
                avatarHeadRef.current.rotation.x = avatarHeadRef.current.rotation.x + (0 - avatarHeadRef.current.rotation.x) * (5 * delta);
            }
        }

        // Walking bobbing (only on avatarGroup, not root)
        if (isMoving) {
            walkTime.current += delta * (running ? 15 : 10);
            const bob = Math.abs(Math.sin(walkTime.current)) * 0.1;
            avatarGroup.current.position.y = bob;
        } else {
            walkTime.current = 0;
            avatarGroup.current.position.y = 0; // Clamp to zero, no lerp
        }

        // Apply linear velocity
        const linvel = rigidBodyRef.current.linvel();
        if (jump && Math.abs(linvel.y) < 0.1) {
            rigidBodyRef.current.setLinvel({ x: direction.x, y: JUMP_FORCE, z: direction.z }, true);
            setJump(false);
        } else {
            rigidBodyRef.current.setLinvel({ x: direction.x, y: Math.max(-20, linvel.y), z: direction.z }, true);
        }

        if (smartphoneRef.current) {
            smartphoneRef.current.getWorldPosition(phoneWorldPos.current);
        } else {
            phoneWorldPos.current.copy(playerPosition.current);
        }

        const nextLineStart: [number, number, number] = [
            phoneWorldPos.current.x,
            phoneWorldPos.current.y,
            phoneWorldPos.current.z
        ];
        if (
            Math.abs(lineStartPoint[0] - nextLineStart[0]) > 0.01 ||
            Math.abs(lineStartPoint[1] - nextLineStart[1]) > 0.01 ||
            Math.abs(lineStartPoint[2] - nextLineStart[2]) > 0.01
        ) {
            setLineStartPoint(nextLineStart);
        }
    });

    return (
        <>
            <RigidBody
                ref={rigidBodyRef}
                colliders={false}
                mass={2}
                type="dynamic"
                position={[0, 0.1, 0]}
                enabledRotations={[false, false, false]}
                friction={0}
            >
                <CapsuleCollider args={[0.7, 0.4]} position={[0, 1.1, 0]} />

                {/* Procedural Stylized Avatar Mesh */}
                <group ref={avatarGroup} position={[0, 0, 0]} rotation={[0, Math.PI, 0]} name="PLAYER_CHARACTER">
                    {/* Head (hoodie shape) */}
                    <group ref={avatarHeadRef} position={[0, 1.7, 0]}>
                        <mesh castShadow>
                            <boxGeometry args={[0.3, 0.35, 0.35]} />
                            <meshStandardMaterial color="#0A0A10" roughness={0.9} />
                        </mesh>
                        {/* Neon Visor/Mask */}
                        <mesh position={[0, 0.02, 0.18]}>
                            <planeGeometry args={[0.22, 0.1]} />
                            <meshBasicMaterial color="#00f0ff" opacity={1} transparent />
                        </mesh>
                    </group>

                    {/* Body Coat */}
                    <mesh ref={avatarBodyRef} position={[0, 1.1, 0]} castShadow>
                        <cylinderGeometry args={[0.25, 0.35, 0.9, 8]} />
                        <meshStandardMaterial color="#11111A" roughness={0.8} />
                    </mesh>

                    {/* Legs */}
                    <mesh position={[-0.15, 0.3, 0]} castShadow>
                        <boxGeometry args={[0.15, 0.6, 0.15]} />
                        <meshStandardMaterial color="#0b0b12" />
                    </mesh>
                    <mesh position={[0.15, 0.3, 0]} castShadow>
                        <boxGeometry args={[0.15, 0.6, 0.15]} />
                        <meshStandardMaterial color="#0b0b12" />
                    </mesh>

                    {/* Smartphone device glowing in hand */}
                    <mesh ref={smartphoneRef} castShadow>
                        <boxGeometry args={[0.08, 0.15, 0.02]} />
                        <meshBasicMaterial color="#00f0ff" />
                        <pointLight distance={1.5} intensity={0.5} color="#00f0ff" />
                    </mesh>
                </group>
            </RigidBody>

            {/* Visual Data Tether rendering locally on the client between phone and target */}
            {aiming && targetedObjectId && targetedPosition && (
                <Line
                    points={[lineStartPoint, targetedPosition]}
                    color="#00f0ff"
                    lineWidth={2}
                    transparent
                    opacity={0.6}
                    dashed={true}
                    dashScale={50}
                    dashSize={2}
                />
            )}
        </>
    );
}
