'use client';
import { createContext, useContext } from 'react';
import * as THREE from 'three';
import { Outlines } from '@react-three/drei';

/**
 * Shared look for characters and pets: a soft, matte clay-toy finish
 * (as in the chibi reference sheet), with optional ink outlines.
 */
export const TOON_GRADIENT = (() => {
  const data = new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
})();

export const INK = '#2A1A10';

/** Whether ink outlines are drawn (switched off on the light quality setting). */
export const OutlineContext = createContext(false);

/** Soft matte "vinyl toy" material. */
export function Toon({ color, side, transparent, opacity }: { color: string; side?: THREE.Side; transparent?: boolean; opacity?: number }) {
  return <meshStandardMaterial color={color} roughness={0.62} metalness={0} side={side} transparent={transparent} opacity={opacity} envMapIntensity={0.6} />;
}

/** Ink outline, only drawn where an OutlineContext asks for it. */
export function Ink({ thickness = 0.012 }: { thickness?: number }) {
  const on = useContext(OutlineContext);
  return on ? <Outlines thickness={thickness} color={INK} /> : null;
}

const WHITE_MAT = new THREE.MeshBasicMaterial({ color: '#FFFFFF', toneMapped: false });
const PUPIL_MAT = new THREE.MeshStandardMaterial({ color: '#160D08', roughness: 0.15 });
const WHITE_EYE_MAT = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.3 });

/** A big shiny cartoon eye: white, iris and two catch-lights. Faces +z. */
export function Eye({ r, iris = '#3B2416', position }: { r: number; iris?: string; position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh scale={[1, 1.18, 0.5]} material={WHITE_EYE_MAT}>
        <sphereGeometry args={[r, 16, 12]} />
      </mesh>
      <mesh position={[0, -r * 0.08, r * 0.3]} scale={[1, 1.1, 0.45]}>
        <sphereGeometry args={[r * 0.68, 14, 10]} />
        <meshStandardMaterial color={iris} roughness={0.2} />
      </mesh>
      <mesh position={[0, -r * 0.1, r * 0.42]} scale={[1, 1.1, 0.4]} material={PUPIL_MAT}>
        <sphereGeometry args={[r * 0.4, 12, 8]} />
      </mesh>
      <mesh position={[-r * 0.25, r * 0.28, r * 0.55]} material={WHITE_MAT}>
        <sphereGeometry args={[r * 0.2, 8, 6]} />
      </mesh>
      <mesh position={[r * 0.22, -r * 0.3, r * 0.52]} material={WHITE_MAT}>
        <sphereGeometry args={[r * 0.1, 6, 6]} />
      </mesh>
    </group>
  );
}

const BLUSH_MAT = new THREE.MeshBasicMaterial({ color: '#F28B8B', transparent: true, opacity: 0.55, depthWrite: false });

/** Rosy cheek. */
export function Blush({ r, position }: { r: number; position: [number, number, number] }) {
  return (
    <mesh position={position} scale={[1.3, 0.8, 0.25]} material={BLUSH_MAT}>
      <sphereGeometry args={[r, 12, 8]} />
    </mesh>
  );
}
