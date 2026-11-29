'use client';
import { useEffect, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import type { AvatarConfig } from '@/lib/types';
import { Avatar, newMotion } from '@/components/museum/Avatar';
import { PetModel, newPetMotion } from '@/components/museum/Pet';

export type PreviewPose = 'walk' | 'idle' | 'wave' | 'heart' | 'dance';

function Turntable({ config, pose }: { config: AvatarConfig; pose: PreviewPose }) {
  const g = useRef<THREE.Group>(null);
  const motion = useRef(newMotion());
  const pet = useRef(newPetMotion());

  useEffect(() => {
    const m = motion.current;
    m.moving = pose === 'walk';
    m.action = pose === 'walk' || pose === 'idle' ? 'none' : pose;
    m.actionStart = performance.now();
    pet.current.moving = pose === 'walk';
    pet.current.hop = pose === 'dance' || pose === 'heart';
    pet.current.sitting = pose === 'idle';
  }, [pose]);

  useFrame((_, dt) => { if (g.current) g.current.rotation.y += dt * 0.5; });
  return (
    <group ref={g} position={[0, -0.95, 0]}>
      <Avatar config={config} motion={motion} shadows={false} />
      {config.pet !== 'none' && (
        <group position={config.pet === 'parrot' ? [0.22 * config.height, 1.43 * config.height, 0] : [0.5, 0, 0.2]}>
          <PetModel kind={config.pet} color={config.petColor} motion={pet} />
        </group>
      )}
    </group>
  );
}

/** Live 3D preview used by the avatar customiser. */
export default function AvatarPreview({ config, pose }: { config: AvatarConfig; pose: PreviewPose }) {
  return (
    <Canvas dpr={[1, 1.75]} camera={{ fov: 30, position: [0, 0.15, 4.2] }}>
      <ambientLight intensity={1.1} color="#FFF1DC" />
      <directionalLight position={[3, 5, 4]} intensity={2.2} color="#FFE8C8" />
      <directionalLight position={[-4, 2, -3]} intensity={0.8} color="#C6A36B" />
      <Turntable config={config} pose={pose} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.95, 0]}>
        <circleGeometry args={[1.1, 48]} />
        <meshStandardMaterial color="#D8C9B5" roughness={0.4} />
      </mesh>
    </Canvas>
  );
}
