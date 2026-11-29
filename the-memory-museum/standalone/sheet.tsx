import { createRoot } from 'react-dom/client';
import { useEffect, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { Avatar, newMotion } from '@/components/museum/Avatar';
import { DEMO_AVATARS } from '@/lib/data/demo';

// Test harness: both characters from front, side and back, like a turnaround sheet.
function Figure({ i, ry, x, y = -0.9 }: { i: number; ry: number; x: number; y?: number }) {
  const m = useRef(newMotion());
  useEffect(() => { m.current.moving = false; }, []);
  return <group position={[x, y, 0]} rotation={[0, ry, 0]}><Avatar config={DEMO_AVATARS[i]} motion={m} shadows={false} /></group>;
}
function Sheet() {
  const zoom = new URLSearchParams(location.search).get('zoom');
  return (
    <Canvas style={{ width: '100vw', height: '100vh', background: '#EFE6DC' }} camera={zoom ? { fov: 18, position: [0, 0, 1.6] } : { fov: 30, position: [0, 0, 6.2] }}>
      <ambientLight intensity={1.2} />
      <directionalLight position={[2, 4, 5]} intensity={2.4} />
      <directionalLight position={[-3, 2, -2]} intensity={0.7} />
      {zoom ? <Figure i={Number(zoom)} ry={0} x={0} y={-1.7} /> : (
        <>
          {[0, Math.PI / 2, Math.PI].map((ry, k) => <Figure key={`m${k}`} i={1} ry={ry} x={-2.4 + k * 0.9} />)}
          {[0, Math.PI / 2, Math.PI].map((ry, k) => <Figure key={`f${k}`} i={0} ry={ry} x={0.6 + k * 0.9} />)}
        </>
      )}
    </Canvas>
  );
}
createRoot(document.getElementById('root')!).render(<Sheet />);
