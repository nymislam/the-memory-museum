'use client';
import type { FurnitureItem } from '@/lib/palace/layout';
import { FLAME, GOLD, GOLD_SOFT, STONE, VELVET } from './materials';

function Bench({ item }: { item: FurnitureItem }) {
  const { len, width } = item;
  const buttons = Math.max(2, Math.round(len / 0.5));
  return (
    <group position={[item.x, 0, item.z]} rotation={[0, item.ry, 0]}>
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => (
        <mesh key={`${sx}${sz}`} position={[sx * (width / 2 - 0.08), 0.15, sz * (len / 2 - 0.1)]} material={GOLD}>
          <cylinderGeometry args={[0.035, 0.025, 0.3, 8]} />
        </mesh>
      ))}
      <mesh position={[0, 0.33, 0]} material={GOLD_SOFT} castShadow>
        <boxGeometry args={[width, 0.08, len]} />
      </mesh>
      <mesh position={[0, 0.44, 0]} material={VELVET} castShadow receiveShadow>
        <boxGeometry args={[width - 0.04, 0.14, len - 0.04]} />
      </mesh>
      {Array.from({ length: buttons }, (_, i) => (
        <mesh key={i} position={[0, 0.515, -len / 2 + (len / (buttons + 1)) * (i + 1)]} material={GOLD}>
          <sphereGeometry args={[0.018, 8, 8]} />
        </mesh>
      ))}
    </group>
  );
}

function Table({ item }: { item: FurnitureItem }) {
  return (
    <group position={[item.x, 0, item.z]} rotation={[0, item.ry, 0]}>
      <mesh position={[0, 0.02, 0]} material={GOLD}><cylinderGeometry args={[0.26, 0.3, 0.04, 24]} /></mesh>
      <mesh position={[0, 0.38, 0]} material={GOLD}><cylinderGeometry args={[0.04, 0.06, 0.7, 12]} /></mesh>
      <mesh position={[0, 0.75, 0]} material={STONE} castShadow receiveShadow><cylinderGeometry args={[0.5, 0.5, 0.04, 32]} /></mesh>
      <mesh position={[0, 0.77, 0]} rotation={[Math.PI / 2, 0, 0]} material={GOLD}><torusGeometry args={[0.5, 0.012, 6, 40]} /></mesh>
      {/* candle and a single rose */}
      <mesh position={[-0.08, 0.84, -0.05]} material={STONE}><cylinderGeometry args={[0.022, 0.026, 0.14, 10]} /></mesh>
      <mesh position={[-0.08, 0.93, -0.05]} scale={[0.8, 1.4, 0.8]} material={FLAME}><sphereGeometry args={[0.02, 8, 8]} /></mesh>
      <mesh position={[0.14, 0.83, 0.06]} material={GOLD}><cylinderGeometry args={[0.03, 0.04, 0.12, 12]} /></mesh>
      <mesh position={[0.14, 0.95, 0.06]}>
        <sphereGeometry args={[0.04, 12, 10]} />
        <meshStandardMaterial color="#A3203A" roughness={0.6} />
      </mesh>
    </group>
  );
}

function Chair({ item }: { item: FurnitureItem }) {
  return (
    <group position={[item.x, 0, item.z]} rotation={[0, item.ry, 0]}>
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => (
        <mesh key={`${sx}${sz}`} position={[sx * 0.19, 0.21, sz * 0.19]} material={GOLD}>
          <cylinderGeometry args={[0.02, 0.016, 0.42, 8]} />
        </mesh>
      ))}
      <mesh position={[0, 0.44, 0]} material={VELVET} castShadow><boxGeometry args={[0.46, 0.08, 0.46]} /></mesh>
      <mesh position={[0, 0.76, -0.21]} material={GOLD} castShadow><boxGeometry args={[0.46, 0.56, 0.04]} /></mesh>
      <mesh position={[0, 0.74, -0.185]} material={VELVET}><boxGeometry args={[0.36, 0.42, 0.02]} /></mesh>
    </group>
  );
}

/** Velvet museum benches and tables for two: places to sit together. */
export function Furniture({ items }: { items: FurnitureItem[] }) {
  return (
    <group>
      {items.map((it, i) =>
        it.type === 'bench' ? <Bench key={i} item={it} /> : it.type === 'table' ? <Table key={i} item={it} /> : <Chair key={i} item={it} />,
      )}
    </group>
  );
}
