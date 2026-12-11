import React, { useEffect } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import SentinelDog from './SentinelDog';
import styles from './SentinelDogPreview.module.css';

interface SentinelDogPreviewProps {
  tier?: number;
  className?: string;
}

function CameraSetup() {
  const { camera } = useThree();
  useEffect(() => {
    // Pull the camera back along the Z-axis and lower the Y-axis slightly 
    // to get a good isometric/front-facing view instead of a top-down view.
    camera.position.set(0, 2.5, 5.5);
    camera.lookAt(0, 0.5, 0);
    camera.updateProjectionMatrix();
  }, [camera]);
  return null;
}

export default function SentinelDogPreview({
  tier = 1,
  className = '',
}: SentinelDogPreviewProps): JSX.Element {
  const glowColor = tier === 3 ? '#ff00ff' : tier === 2 ? '#ffe066' : '#00f0ff';

  return (
    <div className={`${styles.preview} ${className}`.trim()} aria-label="Sentinel 3D preview">
      <Canvas
        dpr={[1, 2]}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        camera={{ position: [0, 4.05, 2.3], fov: 45 }}
      >
        <CameraSetup />
        <ambientLight intensity={2.0} />
        <directionalLight position={[3.2, 4.4, 4.2]} intensity={2.35} color="#d7ecff" />
        <pointLight position={[-2.4, 2.6, 2]} intensity={6.2} color={glowColor} />
        <pointLight position={[0.6, 1.6, 1.6]} intensity={2.6} color="#31557f" />
        <pointLight position={[0, -1.0, 1.3]} intensity={2.6} color="#1b3558" />
        <Physics gravity={[0, 0, 0]}>
          <group position={[0, -0.42, 0]} scale={3.35}>
            <SentinelDog tier={tier} mode="preview" position={[0, 0, 0]} rotationY={0.7} />
          </group>
        </Physics>
      </Canvas>
    </div>
  );
}