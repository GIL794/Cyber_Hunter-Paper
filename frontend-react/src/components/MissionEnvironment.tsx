import React, { useEffect, useRef, useState } from 'react';

import {
  WebGLRenderer,
  PerspectiveCamera,
  Scene,
  AmbientLight,
  PointLight,
  GridHelper,
  Mesh,
  BoxGeometry,
  PlaneGeometry,
  CylinderGeometry,
  RingGeometry,
  MeshStandardMaterial,
  Color,
  FogExp2,
  BufferGeometry,
  BufferAttribute,
  PointsMaterial,
  Points,
  Vector3,
  DoubleSide,
  Group,
  SphereGeometry,
} from 'three';
import BinaryRain from './ui/BinaryRain';
import styles from './MissionEnvironment.module.css';

interface EvidenceItem {
  id: string;
  [key: string]: unknown;
}

interface MissionEnvironmentProps {
  evidenceItems?: EvidenceItem[];
  onEscapePress?: () => void;
  missionStartTime?: number;
  onInteract?: (objectId: string) => void;
  sentinelIntel?: string | null;
}

interface EnvObject {
  id: string;
  mesh: Mesh;
  position: Vector3;
  ring?: Mesh;
}

export default function MissionEnvironment({
  evidenceItems = [],
  onEscapePress,
  onInteract,
}: MissionEnvironmentProps): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<WebGLRenderer | null>(null);
  const cameraRef = useRef<PerspectiveCamera | null>(null);
  const sceneRef = useRef<Scene | null>(null);
  const objectsRef = useRef<EnvObject[]>([]);
  const particlesRef = useRef<Points | null>(null);
  const moveFlags = useRef({ forward: false, back: false, left: false, right: false });
  const yaw = useRef(0);
  const pitch = useRef(0);
  const animationId = useRef<number | undefined>(undefined);
  const interactInfo = useRef<{ objectId: string; name: string } | null>(null);
  const cyanLightRef = useRef<PointLight | null>(null);
  const magentaLightRef = useRef<PointLight | null>(null);
  const [interactLabel, setInteractLabel] = useState<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const width = canvas.clientWidth || 960;
    const height = canvas.clientHeight || 540;

    /* ---- Renderer ---- */
    const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setClearColor(0x020308, 0.4); // Semi-transparent to show BinaryRain behind it
    rendererRef.current = renderer;

    /* ---- Camera ---- */
    const camera = new PerspectiveCamera(75, width / height, 0.1, 100);
    camera.position.set(0, 1.6, 4);
    cameraRef.current = camera;

    /* ---- Scene ---- */
    const scene = new Scene();
    scene.fog = new FogExp2(0x020308, 0.055);
    sceneRef.current = scene;

    /* ---- Lights ---- */
    scene.add(new AmbientLight(0x050510, 0.8));

    const cyanLight = new PointLight(0x00ffd0, 3, 12);
    cyanLight.position.set(-3, 3, -3);
    scene.add(cyanLight);
    cyanLightRef.current = cyanLight;

    const magentaLight = new PointLight(0xff00cc, 2, 10);
    magentaLight.position.set(3, 2, 2);
    scene.add(magentaLight);
    magentaLightRef.current = magentaLight;

    const greenLight = new PointLight(0x00ff80, 1.5, 8);
    greenLight.position.set(0, 4, -5);
    scene.add(greenLight);

    /* ---- Grid floor ---- */
    const gridHelper = new GridHelper(24, 24, 0x00ffd0, 0x111111);
    const gridMaterial = gridHelper.material as unknown as { transparent: boolean; opacity: number };
    gridMaterial.transparent = true;
    gridMaterial.opacity = 0.4;
    scene.add(gridHelper);

    /* ---- Desk ---- */
    const deskMat = new MeshStandardMaterial({ color: 0x0d0d18, roughness: 0.4, metalness: 0.6 });
    const desk = new Mesh(new BoxGeometry(2.4, 0.05, 1), deskMat);
    desk.position.set(0, 1, -2.5);
    scene.add(desk);

    /* ---- Monitor ---- */
    const monitorMat = new MeshStandardMaterial({
      color: 0x0a0a1a,
      emissive: new Color(0x00ffd0),
      emissiveIntensity: 0.6,
    });
    const monitor = new Mesh(new BoxGeometry(0.9, 0.55, 0.05), monitorMat);
    monitor.position.set(0, 1.45, -2.55);
    scene.add(monitor);

    const standMat = new MeshStandardMaterial({ color: 0x111122, metalness: 0.8 });
    const stand = new Mesh(new CylinderGeometry(0.06, 0.12, 0.3, 8), standMat);
    stand.position.set(0, 1.15, -2.55);
    scene.add(stand);

    /* ---- Back wall + neon floor strip ---- */
    const wallMat = new MeshStandardMaterial({ color: 0x080812, roughness: 0.9 });
    const backWall = new Mesh(new PlaneGeometry(16, 5), wallMat);
    backWall.position.set(0, 2.5, -8);
    scene.add(backWall);

    const stripMat = new MeshStandardMaterial({
      color: 0x00ffd0,
      emissive: new Color(0x00ffd0),
      emissiveIntensity: 1,
    });
    const strip = new Mesh(new BoxGeometry(16, 0.04, 0.04), stripMat);
    strip.position.set(0, 0.02, -7.95);
    scene.add(strip);

    /* ---- Avatar Silhouette ---- */
    const avatarGroup = new Group();
    avatarGroup.position.set(-1.5, 0, -1);
    const bodyMat = new MeshStandardMaterial({ color: 0x00ffcc, emissive: 0x00ffcc, emissiveIntensity: 0.2, wireframe: true });
    const head = new Mesh(new SphereGeometry(0.2, 16, 16), bodyMat);
    head.position.y = 1.4;
    const body = new Mesh(new CylinderGeometry(0.25, 0.2, 0.7, 16), bodyMat);
    body.position.y = 0.95;
    avatarGroup.add(head);
    avatarGroup.add(body);
    scene.add(avatarGroup);

    /* ---- Sentinel Dog Silhouette ---- */
    const dogGroup = new Group();
    dogGroup.position.set(-2.2, 0, -1.2);
    // Sentinel is looking slightly towards the user
    dogGroup.rotation.y = Math.PI / 4;
    const dogMat = new MeshStandardMaterial({ color: 0xff00ff, emissive: 0xff00ff, emissiveIntensity: 0.3, wireframe: true });
    const dogBody = new Mesh(new BoxGeometry(0.3, 0.4, 0.6), dogMat);
    dogBody.position.y = 0.4;
    const dogHead = new Mesh(new BoxGeometry(0.25, 0.25, 0.3), dogMat);
    dogHead.position.set(0, 0.65, 0.35);
    dogGroup.add(dogBody);
    dogGroup.add(dogHead);
    scene.add(dogGroup);

    /* ---- Evidence objects + hologram rings ---- */
    const envObjects: EnvObject[] = [
      { id: 'monitor', mesh: monitor, position: monitor.position.clone() },
      { id: 'desk', mesh: desk, position: desk.position.clone() },
    ];

    const HUES = [0x00ffd0, 0xff00cc, 0xffcc00];
    evidenceItems.slice(0, 3).forEach((item, i) => {
      const hue = HUES[i] ?? HUES[0];
      const eMat = new MeshStandardMaterial({
        color: 0x111122,
        emissive: new Color(hue),
        emissiveIntensity: 0.4,
      });
      const eMesh = new Mesh(new BoxGeometry(0.28, 0.28, 0.28), eMat);
      eMesh.position.set(-1.2 + i * 1.2, 1.1, -2.4);
      scene.add(eMesh);

      const rMat = new MeshStandardMaterial({
        color: hue,
        emissive: new Color(hue),
        emissiveIntensity: 1,
        side: DoubleSide,
        transparent: true,
        opacity: 0.7,
      });
      const ring = new Mesh(new RingGeometry(0.26, 0.30, 32), rMat);
      ring.position.set(eMesh.position.x, eMesh.position.y + 0.6, eMesh.position.z);
      scene.add(ring);

      envObjects.push({ id: item.id, mesh: eMesh, position: eMesh.position.clone(), ring });
    });
    objectsRef.current = envObjects;

    /* ---- Particle data stream ---- */
    const COUNT = 60;
    const pos = new Float32Array(COUNT * 3);
    for (let i = 0; i < COUNT; i++) {
      pos[i * 3 + 0] = (Math.random() - 0.5) * 12;
      pos[i * 3 + 1] = Math.random() * 4;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 12;
    }
    const pGeo = new BufferGeometry();
    pGeo.setAttribute('position', new BufferAttribute(pos, 3));
    const pMat = new PointsMaterial({ color: 0x00ffd0, size: 0.04, transparent: true, opacity: 0.55 });
    const parts = new Points(pGeo, pMat);
    scene.add(parts);
    particlesRef.current = parts;

    /* ---- Controls ---- */
    const handleClick = (): void => { canvas.requestPointerLock(); };
    canvas.addEventListener('click', handleClick);

    const handleMouseMove = (e: MouseEvent): void => {
      if (document.pointerLockElement === canvas) {
        yaw.current += e.movementX * 0.002;
        pitch.current = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, pitch.current + e.movementY * 0.002));
      }
    };
    document.addEventListener('mousemove', handleMouseMove);

    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.code === 'KeyW') moveFlags.current.forward = true;
      if (e.code === 'KeyS') moveFlags.current.back = true;
      if (e.code === 'KeyA') moveFlags.current.left = true;
      if (e.code === 'KeyD') moveFlags.current.right = true;
      if (e.code === 'KeyE' && interactInfo.current && onInteract) onInteract(interactInfo.current.objectId);
      if (e.code === 'Escape') { document.exitPointerLock(); onEscapePress?.(); }
    };
    const handleKeyUp = (e: KeyboardEvent): void => {
      if (e.code === 'KeyW') moveFlags.current.forward = false;
      if (e.code === 'KeyS') moveFlags.current.back = false;
      if (e.code === 'KeyA') moveFlags.current.left = false;
      if (e.code === 'KeyD') moveFlags.current.right = false;
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('keyup', handleKeyUp);

    const handleResize = (): void => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    /* ---- Animation loop ---- */
    let last = performance.now();
    let t = 0;

    function animate(): void {
      const now = performance.now();
      const delta = (now - last) / 1000;
      last = now;
      t += delta;

      // Movement
      const dir = new Vector3();
      if (moveFlags.current.forward) dir.z -= 1;
      if (moveFlags.current.back) dir.z += 1;
      if (moveFlags.current.left) dir.x -= 1;
      if (moveFlags.current.right) dir.x += 1;
      dir.normalize();
      const move = new Vector3(
        dir.x * Math.cos(yaw.current) - dir.z * Math.sin(yaw.current),
        0,
        dir.x * Math.sin(yaw.current) + dir.z * Math.cos(yaw.current),
      );
      camera.position.addScaledVector(move, 3 * delta);
      camera.position.y = 1.6;
      camera.rotation.order = 'YXZ';
      camera.rotation.set(pitch.current, yaw.current, 0);

      // Drift particles
      const positions = (parts.geometry.attributes['position'] as BufferAttribute).array as Float32Array;
      for (let i = 0; i < COUNT; i++) {
        positions[i * 3 + 1] += 0.008;
        if (positions[i * 3 + 1] > 4.5) positions[i * 3 + 1] = 0;
      }
      (parts.geometry.attributes['position'] as BufferAttribute).needsUpdate = true;

      // Animate rings
      objectsRef.current.forEach((obj) => {
        if (obj.ring) {
          obj.ring.rotation.z = t * 1.2;
          obj.ring.position.y = obj.mesh.position.y + 0.6 + Math.sin(t * 1.8) * 0.04;
        }
      });

      // Proximity labels
      let newLabel: string | null = null;
      interactInfo.current = null;
      objectsRef.current.forEach((obj) => {
        const dist = camera.position.distanceTo(obj.position);
        const mat = obj.mesh.material as MeshStandardMaterial;
        if (dist < 2.2) {
          mat.emissiveIntensity = 0.85 + Math.sin(t * 4) * 0.15;
          interactInfo.current = { objectId: obj.id, name: obj.id };
          newLabel = obj.id;
        } else {
          mat.emissiveIntensity = obj.ring ? 0.4 : obj.id === 'monitor' ? 0.6 : 0;
        }
      });

      // Pulse neon lights
      if (cyanLightRef.current) cyanLightRef.current.intensity = 2.5 + Math.sin(t * 0.8) * 0.5;
      if (magentaLightRef.current) magentaLightRef.current.intensity = 1.8 + Math.sin(t * 1.1 + 1) * 0.4;

      setInteractLabel(newLabel);
      renderer.render(scene, camera);
      animationId.current = requestAnimationFrame(animate);
    }
    animate();

    return () => {
      if (animationId.current !== undefined) cancelAnimationFrame(animationId.current);
      renderer.dispose();
      window.removeEventListener('resize', handleResize);
      canvas.removeEventListener('click', handleClick);
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('keyup', handleKeyUp);
    };
  }, [onInteract, onEscapePress, evidenceItems]);

  return (
    <div className={styles.envWrap}>
      <BinaryRain
        density={0.8}
        speed={1.2}
        opacity={0.85}
        color="cyan"
      />
      <canvas ref={canvasRef} className={styles.envCanvas} />
      <div className={styles.crtOverlay} />
      <div className={styles.vignette} />
      <div className={styles.controls}>WASD MOVE · MOUSE LOOK · E INSPECT · ESC PAUSE</div>
      {interactLabel && (
        <div className={styles.interactPrompt}>
          <span className={styles.interactKey}>[E]</span>
          INSPECT {interactLabel.toUpperCase()}
        </div>
      )}
    </div>
  );
}
