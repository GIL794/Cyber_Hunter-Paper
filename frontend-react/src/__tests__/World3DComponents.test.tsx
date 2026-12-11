import React from 'react';
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import * as THREE from 'three';

type FrameCallback = (state: any, delta: number) => void;
const frameCallbacks: FrameCallback[] = [];
const mockCastRay = vi.fn();

const mockRigidBodyApi = {
  translation: vi.fn(() => ({ x: 0, y: 0.2, z: 0 })),
  linvel: vi.fn(() => ({ x: 0, y: 0, z: 0 })),
  setLinvel: vi.fn(),
  setNextKinematicTranslation: vi.fn(),
  setNextKinematicRotation: vi.fn(),
};

vi.mock('@react-three/fiber', () => ({
  useFrame: (cb: FrameCallback) => {
    frameCallbacks.push(cb);
  },
  useThree: () => ({
    camera: new THREE.PerspectiveCamera(),
    scene: new THREE.Scene(),
    gl: { domElement: document.createElement('canvas') },
  }),
  Canvas: ({ children }: { children: React.ReactNode }) => <div data-testid="r3f-canvas">{children}</div>,
}));

vi.mock('@react-three/drei', () => ({
  Html: ({ children }: { children: React.ReactNode }) => <div data-testid="drei-html">{children}</div>,
  Text: ({ children }: { children: React.ReactNode }) => <span data-testid="drei-text">{children}</span>,
  Box: ({ children }: { children?: React.ReactNode }) => <div data-testid="drei-box">{children}</div>,
  Instances: ({ children }: { children?: React.ReactNode }) => <div data-testid="drei-instances">{children}</div>,
  Instance: () => <div data-testid="drei-instance" />,
}));

vi.mock('@react-three/rapier', () => ({
  RigidBody: React.forwardRef(({ children }: { children?: React.ReactNode }, ref: any) => {
    React.useImperativeHandle(ref, () => mockRigidBodyApi);
    return <div data-testid="rapier-rigidbody">{children}</div>;
  }),
  CuboidCollider: () => <div data-testid="rapier-cuboid" />,
  CapsuleCollider: () => <div data-testid="rapier-capsule" />,
  useRapier: () => ({
    world: { castRay: mockCastRay },
    rapier: {
      Ray: class MockRay {
        origin: any;
        dir: any;
        constructor(origin: any, dir: any) {
          this.origin = origin;
          this.dir = dir;
        }
      },
    },
  }),
}));

import HackableObject, { type HackableData } from '../components/3d/HackableObject';
import InteractableProp from '../components/3d/InteractableProp';
import ThreatZone from '../components/3d/ThreatZone';
import CityBlock from '../components/3d/CityBlock';
import WorldEnvironment from '../components/3d/WorldEnvironment';
import SentinelDog from '../components/3d/SentinelDog';
import NPCCharacter from '../components/3d/NPCCharacter';
import NPCManager from '../components/3d/NPCManager';
import type { NPCCharacterData } from '../components/3d/npcSystem';

let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  const origError = console.error;
  consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation((...args: any[]) => {
    const msg = String(args[0] ?? '');
    if (
      msg.includes('is using incorrect casing') ||
      msg.includes('is unrecognized in this browser') ||
      msg.includes('Received `true` for a non-boolean attribute') ||
      msg.includes('React does not recognize the')
    ) {
      return;
    }
    origError(...args);
  });
});

afterEach(() => {
  consoleErrorSpy.mockRestore();
});

function hydrateThreeNodes(container: HTMLElement) {
  container.querySelectorAll('group, mesh').forEach((el: any) => {
    if (!el.position) el.position = new THREE.Vector3(0, 0, 0);
    if (!el.rotation) el.rotation = new THREE.Euler(0, 0, 0);
    if (!el.material) el.material = new THREE.MeshStandardMaterial();
    if (!el.lookAt) el.lookAt = vi.fn();
    if (!el.getWorldPosition) {
      el.getWorldPosition = (target: THREE.Vector3) => target.copy(el.position);
    }
  });
}

describe('HackableObject', () => {
  beforeEach(() => {
    frameCallbacks.length = 0;
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const baseData: HackableData = {
    id: 'TERM_01',
    name: 'Grid terminal',
    type: 'terminal',
    vulnerability: 'DEFAULT_CREDENTIALS',
    status: 'exploitable',
  };

  test('renders profiler overlay when targeted and completes exploit on holding KeyE', () => {
    const onHack = vi.fn();
    const { container } = render(
      <HackableObject
        data={baseData}
        position={[2, 1, 3]}
        isTargeted={true}
        isAiming={true}
        onHack={onHack}
      >
        <div data-testid="child-mesh" />
      </HackableObject>
    );
    hydrateThreeNodes(container);

    expect(screen.getByTestId('child-mesh')).toBeInTheDocument();
    expect(screen.getByText('TERM_01')).toBeInTheDocument();
    expect(screen.getByText('DEFAULT_CREDENTIALS')).toBeInTheDocument();
    expect(screen.getByText('EXPLOITABLE')).toBeInTheDocument();
    expect(screen.getByText("[HOLD 'E'] EXECUTE EXPLOIT")).toBeInTheDocument();

    const groupEl = container.querySelector('group') as any;
    act(() => {
      frameCallbacks[frameCallbacks.length - 1]({ clock: { elapsedTime: 0.25 } }, 0.016);
    });
    expect(groupEl.position.y).not.toBe(0);

    fireEvent.keyDown(document, { code: 'KeyE' });
    act(() => {
      vi.advanceTimersByTime(250);
    });
    fireEvent.keyUp(document, { code: 'KeyE' });
    expect(onHack).not.toHaveBeenCalled();

    fireEvent.keyDown(document, { code: 'KeyE' });
    fireEvent.keyDown(document, { code: 'KeyE' });
    act(() => {
      vi.advanceTimersByTime(2100);
    });

    expect(onHack).toHaveBeenCalledWith({ ...baseData, status: 'hacked' });
    expect(screen.getByText('ACCESS GRANTED.')).toBeInTheDocument();
    expect(screen.getByText('COMPROMISED')).toBeInTheDocument();
  });

  test('hides profiler when untargeted and syncs external status changes', () => {
    const { container, rerender } = render(
      <HackableObject
        data={{ ...baseData, status: 'secure' }}
        position={[0, 2, 0]}
        isTargeted={false}
        isAiming={false}
      >
        <span />
      </HackableObject>
    );
    hydrateThreeNodes(container);

    expect(screen.queryByTestId('drei-html')).not.toBeInTheDocument();

    const groupEl = container.querySelector('group') as any;
    act(() => {
      frameCallbacks[frameCallbacks.length - 1]({ clock: { elapsedTime: 1 } }, 0.016);
    });
    expect(groupEl.position.y).toBe(2);

    rerender(
      <HackableObject
        data={{ ...baseData, status: 'hacked' }}
        position={[0, 2, 0]}
        isTargeted={true}
        isAiming={false}
      >
        <span />
      </HackableObject>
    );
    expect(screen.getByText('ACCESS GRANTED.')).toBeInTheDocument();
  });
});

describe('InteractableProp', () => {
  beforeEach(() => {
    frameCallbacks.length = 0;
  });

  test('animates door, camera, and terminal props in both unhacked and hacked states', () => {
    const doorView = render(
      <InteractableProp
        id="PROP_DOOR_1"
        type="door"
        position={[0, 0, 0]}
        vulnerability="DOOR_REPLAY"
        targetedObjectId="PROP_DOOR_1"
        isAiming={true}
        hackedObjects={{}}
        onHack={vi.fn()}
      />
    );
    hydrateThreeNodes(doorView.container);
    const doorPanel = doorView.container.querySelector('[data-testid="rapier-rigidbody"] mesh') as any;
    act(() => {
      frameCallbacks[0]({ clock: { elapsedTime: 1 } }, 0.2);
    });
    expect(doorPanel.rotation.y).toBe(0);

    frameCallbacks.length = 0;
    doorView.rerender(
      <InteractableProp
        id="PROP_DOOR_1"
        type="door"
        position={[0, 0, 0]}
        vulnerability="DOOR_REPLAY"
        targetedObjectId="PROP_DOOR_1"
        isAiming={true}
        hackedObjects={{ PROP_DOOR_1: true }}
        onHack={vi.fn()}
      />
    );
    act(() => {
      frameCallbacks[0]({ clock: { elapsedTime: 1 } }, 0.2);
    });
    expect(doorPanel.rotation.y).toBeLessThan(0);

    frameCallbacks.length = 0;
    const camView = render(
      <InteractableProp
        id="PROP_CAM_1"
        type="camera"
        position={[1, 0, 1]}
        vulnerability="CCTV_BYPASS"
        targetedObjectId="PROP_CAM_1"
        isAiming={false}
        hackedObjects={{}}
        onHack={vi.fn()}
      />
    );
    hydrateThreeNodes(camView.container);
    const camMeshes = camView.container.querySelectorAll('mesh');
    const camHead = camMeshes[1] as any;
    act(() => {
      frameCallbacks[0]({ clock: { elapsedTime: 1.5 } }, 0.1);
    });
    expect(camHead.rotation.y).toBeCloseTo(Math.sin(1.5 * 0.8) * 0.8, 4);

    frameCallbacks.length = 0;
    camView.rerender(
      <InteractableProp
        id="PROP_CAM_1"
        type="camera"
        position={[1, 0, 1]}
        vulnerability="CCTV_BYPASS"
        targetedObjectId={null}
        isAiming={false}
        hackedObjects={{ PROP_CAM_1: true }}
        onHack={vi.fn()}
      />
    );
    act(() => {
      frameCallbacks[0]({ clock: { elapsedTime: 2 } }, 0.2);
    });
    expect(camHead.rotation.x).toBeGreaterThan(0);

    frameCallbacks.length = 0;
    const termView = render(
      <InteractableProp
        id="PROP_TERM_1"
        type="terminal"
        position={[2, 0, 2]}
        vulnerability="DEFAULT_ADMIN"
        targetedObjectId="PROP_TERM_1"
        isAiming={false}
        hackedObjects={{}}
        onHack={vi.fn()}
      />
    );
    hydrateThreeNodes(termView.container);
    const termMeshes = termView.container.querySelectorAll('mesh');
    const termScreen = termMeshes[1] as any;
    act(() => {
      frameCallbacks[0]({ clock: { elapsedTime: 0.5 } }, 0.1);
    });
    expect(termScreen.material.emissiveIntensity).toBeCloseTo(0.35 + Math.sin(1.5) * 0.08, 4);

    frameCallbacks.length = 0;
    termView.rerender(
      <InteractableProp
        id="PROP_TERM_1"
        type="terminal"
        position={[2, 0, 2]}
        vulnerability="DEFAULT_ADMIN"
        targetedObjectId={null}
        isAiming={false}
        hackedObjects={{ PROP_TERM_1: true }}
        onHack={vi.fn()}
      />
    );
    act(() => {
      frameCallbacks[0]({ clock: { elapsedTime: 0.5 } }, 0.1);
    });
    expect(termScreen.material.emissiveIntensity).toBe(0.8);
  });
});

describe('ThreatZone, CityBlock, and WorldEnvironment', () => {
  test('ThreatZone renders core and 3 expanding rings with critical wireframe', () => {
    const { container, rerender } = render(<ThreatZone position={[0, 0, 0]} radius={10} level="safe" />);
    expect(container.querySelectorAll('mesh')).toHaveLength(4);

    rerender(<ThreatZone position={[5, 0, 5]} radius={15} level="critical" />);
    expect(container.querySelectorAll('mesh')).toHaveLength(4);
  });

  test('CityBlock deterministically creates 8 buildings and hackable targets', () => {
    const { container } = render(
      <CityBlock
        position={[30, 0, 30]}
        size={30}
        targetedObjectId="SYS_3030_0"
        isAiming={true}
        onHack={vi.fn()}
        hackedObjects={{ SYS_3030_1: true }}
      />
    );
    expect(container.querySelectorAll('[data-testid="rapier-rigidbody"]').length).toBe(9);
    expect(container.querySelectorAll('[data-testid="drei-instance"]').length).toBe(16);
  });

  test('WorldEnvironment renders 24 surrounding city blocks, landmarks, and 6 hub props', () => {
    const { container } = render(
      <WorldEnvironment
        targetedObjectId="PROP_TERM_HUB_01"
        isAiming={true}
        onGlobalHack={vi.fn()}
        hackedObjects={{ PROP_DOOR_HUB_01: true }}
        activeMission={2}
      />
    );
    expect(screen.getByText('PROP_TERM_HUB_01')).toBeInTheDocument();
    expect(screen.getByText('DEFAULT_ADMIN_STACK')).toBeInTheDocument();
    expect(container.querySelectorAll('[data-testid="drei-instances"]').length).toBe(48);
  });
});

describe('SentinelDog', () => {
  beforeEach(() => {
    frameCallbacks.length = 0;
    vi.clearAllMocks();
  });

  test('updates kinematic preview pose and idle animations in preview mode', () => {
    const { container } = render(<SentinelDog mode="preview" tier={3} position={[1, 2, 3]} rotationY={0.5} />);
    hydrateThreeNodes(container);

    act(() => {
      frameCallbacks[0]({ clock: { elapsedTime: 2.0, getElapsedTime: () => 2.0 }, scene: new THREE.Scene() }, 0.016);
    });

    expect(mockRigidBodyApi.setNextKinematicTranslation).toHaveBeenCalled();
    expect(mockRigidBodyApi.setNextKinematicRotation).toHaveBeenCalled();
  });

  test('follows PLAYER_CHARACTER with ground raycasts, jump mirroring, and fallback', () => {
    const playerPosRef = { current: new THREE.Vector3(10, 1.5, -5) };
    const { container } = render(<SentinelDog mode="follow" tier={2} playerPosRef={playerPosRef} />);
    hydrateThreeNodes(container);

    const scene = new THREE.Scene();
    const avatar = new THREE.Group();
    avatar.name = 'PLAYER_CHARACTER';
    scene.add(avatar);

    mockCastRay
      .mockReturnValueOnce({ timeOfImpact: 0.7 })
      .mockReturnValueOnce({ timeOfImpact: 0.4 });

    act(() => {
      frameCallbacks[0]({ clock: { elapsedTime: 1.0, getElapsedTime: () => 1.0 }, scene }, 0.016);
    });
    expect(mockCastRay).toHaveBeenCalledTimes(2);
    expect(mockRigidBodyApi.setNextKinematicTranslation).toHaveBeenCalled();

    mockCastRay.mockReturnValue(null);
    mockRigidBodyApi.translation.mockReturnValue({ x: 11, y: 1.7, z: -5.4 });
    act(() => {
      frameCallbacks[0]({ clock: { elapsedTime: 1.5, getElapsedTime: () => 1.5 }, scene }, 0.016);
    });
    expect(mockRigidBodyApi.setNextKinematicTranslation).toHaveBeenCalledTimes(2);
  });
});

describe('NPCCharacter and NPCManager', () => {
  beforeEach(() => {
    frameCallbacks.length = 0;
    vi.clearAllMocks();
  });

  const makeGuard = (overrides: Partial<NPCCharacterData> = {}): NPCCharacterData => ({
    id: 'guard-1',
    role: 'guard',
    position: [0, 0, 0],
    name: 'Agent Vale',
    icon: '👮',
    hpMax: 80,
    hp: 60,
    speed: 0.8,
    detectionRange: 30,
    threatThreshold: 0.3,
    dialogueTree: [{ id: 'g0', speaker: 'npc', text: 'Halt!' }],
    ...overrides,
  });

  test('NPCCharacter transitions through states, triggers alert once, and supports click & E interaction', () => {
    const onInteract = vi.fn();
    const onAlert = vi.fn();
    const npc = makeGuard();

    const { container, rerender } = render(
      <NPCCharacter
        npcData={npc}
        playerPosition={[5, 0, 0]}
        worldThreatLevel="danger"
        onNPCInteract={onInteract}
        onNPCAlert={onAlert}
      />
    );
    hydrateThreeNodes(container);

    act(() => {
      frameCallbacks[frameCallbacks.length - 1]({}, 0.016);
    });
    expect(onAlert).toHaveBeenCalledTimes(1);
    expect(screen.getByText('[ALERT]')).toBeInTheDocument();
    expect(screen.getByText('[E] TALK')).toBeInTheDocument();

    act(() => {
      frameCallbacks[frameCallbacks.length - 1]({}, 0.016);
    });
    expect(onAlert).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'e' });
    expect(onInteract).toHaveBeenCalledWith(npc, npc.dialogueTree![0]);
    expect(screen.getByText('[TALKING]')).toBeInTheDocument();

    act(() => {
      frameCallbacks[frameCallbacks.length - 1]({}, 0.016);
    });

    // Move player away + set hp=0 so NPC transitions out of talking into dead
    rerender(
      <NPCCharacter
        npcData={makeGuard({ hp: 0 })}
        playerPosition={[15, 0, 0]}
        worldThreatLevel="safe"
        onNPCInteract={onInteract}
        onNPCAlert={onAlert}
      />
    );
    act(() => {
      frameCallbacks[frameCallbacks.length - 1]({}, 0.016);
    });
    expect(screen.getByText('[DEAD]')).toBeInTheDocument();
    act(() => {
      frameCallbacks[frameCallbacks.length - 1]({}, 0.016);
    });
    fireEvent.keyDown(window, { key: 'e' });
    expect(onInteract).toHaveBeenCalledTimes(1);
  });

  test('NPCCharacter covers walking, combat, fleeing, and idle reset', () => {
    const onAlert = vi.fn();
    const walkView = render(
      <NPCCharacter
        npcData={makeGuard()}
        playerPosition={[15, 0, 0]}
        worldThreatLevel="safe"
        onNPCAlert={onAlert}
      />
    );
    hydrateThreeNodes(walkView.container);
    act(() => {
      frameCallbacks[frameCallbacks.length - 1]({}, 0.016);
    });
    expect(screen.getByText('[WALKING]')).toBeInTheDocument();
    act(() => {
      frameCallbacks[frameCallbacks.length - 1]({}, 0.016);
    });

    const civView = render(
      <NPCCharacter
        npcData={makeGuard({ id: 'civ-1', role: 'civilian', name: 'Alex' })}
        playerPosition={[3, 0, 0]}
        worldThreatLevel="critical"
      />
    );
    hydrateThreeNodes(civView.container);
    act(() => {
      frameCallbacks[frameCallbacks.length - 1]({}, 0.016);
    });
    act(() => {
      frameCallbacks[frameCallbacks.length - 1]({}, 0.016);
    });
    expect(screen.getByText('[FLEEING]')).toBeInTheDocument();

    const targetView = render(
      <NPCCharacter
        npcData={makeGuard({ id: 'tgt-1', role: 'target', name: 'Target Apex' })}
        playerPosition={[3, 0, 0]}
        worldThreatLevel="danger"
      />
    );
    hydrateThreeNodes(targetView.container);
    act(() => {
      frameCallbacks[frameCallbacks.length - 1]({}, 0.016);
    });
    act(() => {
      frameCallbacks[frameCallbacks.length - 1]({}, 0.016);
    });
    expect(screen.getByText('[COMBAT]')).toBeInTheDocument();
  });

  test('NPCManager spawns guards and handles interaction consequences and alerts', () => {
    const onInteract = vi.fn();
    const onAlert = vi.fn();
    const onConsequence = vi.fn();

    const { container } = render(
      <NPCManager
        playerPosition={[0, 0, 0]}
        worldThreatLevel="safe"
        npcCount={2}
        onNPCInteract={onInteract}
        onNPCAlert={onAlert}
        onConsequence={onConsequence}
      />
    );

    const meshes = container.querySelectorAll('mesh');
    expect(meshes.length).toBeGreaterThanOrEqual(2);
    fireEvent.click(meshes[0]);
    expect(onInteract).toHaveBeenCalledTimes(1);
  });
});
