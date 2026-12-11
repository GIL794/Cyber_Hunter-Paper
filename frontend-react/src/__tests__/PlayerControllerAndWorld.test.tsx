import React from 'react';
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as THREE from 'three';

type FrameCallback = (state: any, delta: number) => void;
const frameCallbacks: FrameCallback[] = [];

const mockPlaySound = vi.fn();
vi.mock('../audio/AudioManager', () => ({
  playSound: (...args: any[]) => mockPlaySound(...args),
}));

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('../contexts/GameContext', () => ({
  useGame: () => ({ currentLevel: 5 }),
}));

const mockCanvasElement = document.createElement('canvas');
mockCanvasElement.requestPointerLock = vi.fn();
const mockSetClearColor = vi.fn();
const mockScene = new THREE.Scene();
const mockCamera = new THREE.PerspectiveCamera();

const mockRigidBodyApi = {
  translation: vi.fn(() => ({ x: 0, y: 0.1, z: 0 })),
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
    camera: mockCamera,
    scene: mockScene,
    gl: { domElement: mockCanvasElement },
  }),
  Canvas: ({ children, onCreated }: { children: React.ReactNode; onCreated?: (state: any) => void }) => {
    React.useEffect(() => {
      onCreated?.({
        gl: {
          domElement: mockCanvasElement,
          setClearColor: mockSetClearColor,
        },
      });
    }, [onCreated]);
    return <div data-testid="r3f-canvas">{children}</div>;
  },
}));

vi.mock('@react-three/drei', () => ({
  Line: ({ points }: { points: any }) => <div data-testid="drei-line" data-points={JSON.stringify(points)} />,
  Sky: () => <div data-testid="drei-sky" />,
  Box: ({ children }: { children?: React.ReactNode }) => <div data-testid="drei-box">{children}</div>,
  Html: ({ children }: { children?: React.ReactNode }) => <div data-testid="drei-html">{children}</div>,
  Instances: ({ children }: { children?: React.ReactNode }) => <div data-testid="drei-instances">{children}</div>,
  Instance: () => <div data-testid="drei-instance" />,
  useProgress: () => ({ active: false, progress: 100 }),
}));

vi.mock('@react-three/rapier', () => ({
  Physics: ({ children }: { children: React.ReactNode }) => <div data-testid="rapier-physics">{children}</div>,
  RigidBody: React.forwardRef(({ children }: { children?: React.ReactNode }, ref: any) => {
    React.useImperativeHandle(ref, () => mockRigidBodyApi);
    return <div data-testid="rapier-rigidbody">{children}</div>;
  }),
  CapsuleCollider: () => <div data-testid="rapier-capsule" />,
  CuboidCollider: () => <div data-testid="rapier-cuboid" />,
  useRapier: () => ({
    world: { castRay: vi.fn(() => null) },
    rapier: { Ray: class { constructor(public o: any, public d: any) {} } },
  }),
}));

import PlayerController from '../components/3d/PlayerController';
import OpenWorldCanvas from '../components/3d/OpenWorldCanvas';

// WorldEnvironment has its own scene tests. Keep these HUD and control tests focused.
vi.mock('../components/3d/WorldEnvironment', () => ({ default: () => null }));

function hydrateThreeNodes(container: HTMLElement) {
  container.querySelectorAll('group, mesh').forEach((el: any) => {
    if (!el.position) el.position = new THREE.Vector3(0, 0, 0);
    if (!el.rotation) el.rotation = new THREE.Euler(0, 0, 0);
    if (!el.material) el.material = new THREE.MeshStandardMaterial();
    if (!el.getWorldPosition) {
      el.getWorldPosition = (target: THREE.Vector3) => target.set(1, 1.5, 2);
    }
  });
}

describe('PlayerController', () => {
  beforeEach(() => {
    frameCallbacks.length = 0;
    vi.clearAllMocks();
    mockRigidBodyApi.translation.mockReturnValue({ x: 0, y: 0.1, z: 0 });
    mockRigidBodyApi.linvel.mockReturnValue({ x: 0, y: 0, z: 0 });
    Object.defineProperty(document, 'pointerLockElement', {
      configurable: true,
      value: null,
    });
  });

  test('handles movement keys, jump, sprint, firing sound, and mouse aiming raycast', () => {
    const onTargetChange = vi.fn();
    const onAimChange = vi.fn();
    const onPositionChange = vi.fn();

    const hackableGroup = new THREE.Group();
    hackableGroup.userData = { isHackable: true, id: 'SYS_TARGET_9' };
    hackableGroup.position.set(0, 1, -5);
    const childMesh = new THREE.Mesh();
    hackableGroup.add(childMesh);

    const intersectSpy = vi
      .spyOn(THREE.Raycaster.prototype, 'intersectObjects')
      .mockReturnValue([{ object: childMesh, distance: 5, point: new THREE.Vector3(0, 1, -5) } as any]);

    const { container } = render(
      <PlayerController
        controlsEnabled={true}
        onTargetChange={onTargetChange}
        onAimChange={onAimChange}
        onPositionChange={onPositionChange}
      />
    );
    hydrateThreeNodes(container);

    // Firing keys play sound
    fireEvent.keyDown(document, { code: 'KeyE' });
    fireEvent.mouseDown(mockCanvasElement, { button: 0 });
    expect(mockPlaySound).toHaveBeenCalledWith('zap');
    expect(mockPlaySound).toHaveBeenCalledTimes(2);

    // Right click when pointer not locked requests pointer lock
    fireEvent.mouseDown(mockCanvasElement, { button: 2 });
    expect(mockCanvasElement.requestPointerLock).toHaveBeenCalledTimes(1);

    // Lock pointer and enter aiming + move mouse
    Object.defineProperty(document, 'pointerLockElement', {
      configurable: true,
      value: mockCanvasElement,
    });
    fireEvent.mouseDown(mockCanvasElement, { button: 2 });
    expect(onAimChange).toHaveBeenLastCalledWith(true);

    fireEvent.mouseMove(document, { movementX: 50, movementY: 20 });
    const ctxEv = new MouseEvent('contextmenu', { cancelable: true });
    mockCanvasElement.dispatchEvent(ctxEv);
    expect(ctxEv.defaultPrevented).toBe(true);

    // Move forward + sprint + jump
    fireEvent.keyDown(document, { code: 'KeyW' });
    fireEvent.keyDown(document, { code: 'ShiftLeft' });
    fireEvent.keyDown(document, { code: 'Space' });

    act(() => {
      frameCallbacks[frameCallbacks.length - 1]({ clock: { elapsedTime: 0.1 } }, 0.1);
    });

    expect(onPositionChange).toHaveBeenCalled();
    expect(onTargetChange).toHaveBeenCalledWith('SYS_TARGET_9');
    expect(mockRigidBodyApi.setLinvel).toHaveBeenCalledWith(
      expect.objectContaining({ y: 7 }),
      true
    );
    expect(screen.getByTestId('drei-line')).toBeInTheDocument();

    // Release aim -> clears target
    fireEvent.mouseUp(mockCanvasElement, { button: 2 });
    expect(onAimChange).toHaveBeenLastCalledWith(false);
    act(() => {
      frameCallbacks[frameCallbacks.length - 1]({ clock: { elapsedTime: 0.2 } }, 0.1);
    });
    expect(onTargetChange).toHaveBeenLastCalledWith(null);

    // Release movement keys & test pointerlockchange
    fireEvent.keyUp(document, { code: 'KeyW' });
    fireEvent.keyUp(document, { code: 'KeyS' });
    fireEvent.keyUp(document, { code: 'KeyA' });
    fireEvent.keyUp(document, { code: 'KeyD' });
    fireEvent.keyUp(document, { code: 'ShiftLeft' });
    fireEvent.keyUp(document, { code: 'Space' });
    Object.defineProperty(document, 'pointerLockElement', { configurable: true, value: null });
    fireEvent(document, new Event('pointerlockchange'));

    intersectSpy.mockRestore();
  });

  test('zeroes horizontal velocity and ignores keys when controlsEnabled is false', () => {
    const { container } = render(<PlayerController controlsEnabled={false} />);
    hydrateThreeNodes(container);

    fireEvent.keyDown(document, { code: 'KeyW' });
    fireEvent.keyDown(document, { code: 'KeyE' });
    expect(mockPlaySound).not.toHaveBeenCalled();

    act(() => {
      frameCallbacks[frameCallbacks.length - 1]({ clock: { elapsedTime: 0.1 } }, 0.05);
    });
    expect(mockRigidBodyApi.setLinvel).toHaveBeenCalledWith({ x: 0, y: 0, z: 0 }, true);
  });
});

describe('OpenWorldCanvas', () => {
  beforeEach(() => {
    frameCallbacks.length = 0;
    vi.clearAllMocks();
    vi.useFakeTimers();
    (document as any).exitPointerLock = vi.fn();
    Object.defineProperty(document, 'pointerLockElement', {
      configurable: true,
      value: null,
    });
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb: FrameRequestCallback) => {
      cb(16);
      return 1;
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function renderWorld() {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <OpenWorldCanvas />
        </MemoryRouter>
      </QueryClientProvider>
    );
  }

  test('initializes HUD, toggles pause menu with P/Escape, and engages pointer lock', () => {
    renderWorld();

    expect(mockSetClearColor).toHaveBeenCalledWith('#030814');
    expect(screen.getByLabelText('Open world operation status')).toBeInTheDocument();
    expect(screen.getByText('HEALTH')).toBeInTheDocument();
    expect(screen.getByText('SAFE')).toBeInTheDocument();

    // Engage controls calls requestPointerLock
    fireEvent.click(screen.getByRole('button', { name: 'ENGAGE CONTROLS' }));
    expect(mockCanvasElement.requestPointerLock).toHaveBeenCalled();

    // Press P to open pause menu
    fireEvent.keyDown(window, { key: 'p' });
    expect(screen.getByRole('dialog', { name: /operation pause menu/i })).toBeInTheDocument();

    // Equip different tool
    fireEvent.click(screen.getByRole('button', { name: 'Firewall Spike' }));
    expect(screen.getByText('Firewall Spike', { selector: 'span' })).toBeInTheDocument();

    // Press Escape to close pause menu
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: /operation pause menu/i })).not.toBeInTheDocument();
  });

  test('applies critical zone threat damage until system failure and supports operation restart', () => {
    // Place player far in critical perimeter (> 80 units from origin)
    mockRigidBodyApi.translation.mockReturnValue({ x: 95, y: 0.1, z: 95 });
    const { container } = renderWorld();
    hydrateThreeNodes(container);

    // Run PlayerController useFrame so playerXZ updates to critical zone
    act(() => {
      for (const cb of frameCallbacks) {
        cb({ clock: { elapsedTime: 0.5, getElapsedTime: () => 0.5 }, scene: mockScene }, 0.05);
      }
    });

    expect(screen.getByText('CRITICAL')).toBeInTheDocument();

    // Advance timers enough to deplete health (tier 2 mitigates critical -> danger => 3 dps * 0.5s = 1.5/tick)
    act(() => {
      vi.advanceTimersByTime(40000);
    });

    expect(screen.getByText(/SYSTEMS CRITICAL/i)).toBeInTheDocument();

    // Restart operation resets state back to operational HUD
    mockRigidBodyApi.translation.mockReturnValue({ x: 0, y: 0.1, z: 0 });
    fireEvent.click(screen.getByRole('button', { name: 'RESTART OPERATION' }));
    expect(screen.queryByText(/SYSTEMS CRITICAL/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Open world operation status')).toBeInTheDocument();
  });
});
