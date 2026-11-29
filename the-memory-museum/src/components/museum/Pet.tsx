'use client';
import { useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { PetKind } from '@/lib/types';
import { angleLerp, floorHeightAt, isBlocked } from '@/lib/palace/layout';
import { actors, world } from '@/lib/store';
import { Blush, Eye, Ink, OutlineContext, Toon } from './toon';

export interface PetMotion { moving: boolean; sitting: boolean; hop: boolean; speed: number }
export const newPetMotion = (): PetMotion => ({ moving: false, sitting: false, hop: false, speed: 2 });

const DARK = '#1C120C';
const WHITE = '#FFF8EE';

interface Spec { r: number; l: number; leg: number; head: number; ear: 'point' | 'big' | 'flop'; tail: number; tailLen: number; tailUp: number }
const QUADRUPED: Record<'cat' | 'dog' | 'fox', Spec> = {
  cat: { r: 0.085, l: 0.12, leg: 0.09, head: 0.115, ear: 'point', tail: 0.034, tailLen: 0.2, tailUp: -0.35 },
  dog: { r: 0.105, l: 0.15, leg: 0.11, head: 0.13, ear: 'flop', tail: 0.03, tailLen: 0.13, tailUp: -0.45 },
  fox: { r: 0.09, l: 0.15, leg: 0.1, head: 0.115, ear: 'big', tail: 0.07, tailLen: 0.2, tailUp: -1.7 },
};

function shade(hex: string, f: number) {
  const c = new THREE.Color(hex);
  return '#' + (f > 1 ? c.lerp(new THREE.Color('#FFFFFF'), f - 1) : c.multiplyScalar(f)).getHexString();
}

interface Parts {
  root: RefObject<THREE.Group | null>;
  legs: RefObject<(THREE.Group | null)[]>;
  tail: RefObject<THREE.Group | null>;
  head: RefObject<THREE.Group | null>;
  wings: RefObject<(THREE.Group | null)[]>;
}

/** Big cartoon eyes, a little smile and pink cheeks on a head of radius h. */
function PetFace({ h, iris = '#3B2416' }: { h: number; iris?: string }) {
  return (
    <>
      <Eye r={h * 0.26} iris={iris} position={[-h * 0.38, h * 0.12, h * 0.8]} />
      <Eye r={h * 0.26} iris={iris} position={[h * 0.38, h * 0.12, h * 0.8]} />
      <Blush r={h * 0.15} position={[-h * 0.58, -h * 0.22, h * 0.72]} />
      <Blush r={h * 0.15} position={[h * 0.58, -h * 0.22, h * 0.72]} />
    </>
  );
}

function Quadruped({ kind, color, parts }: { kind: 'cat' | 'dog' | 'fox'; color: string; parts: Parts }) {
  const s = QUADRUPED[kind];
  const by = s.leg + s.r * 0.8;
  const h = s.head;
  const light = kind === 'dog' ? shade(color, 1.35) : WHITE;
  return (
    <>
      <mesh position={[0, by, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <capsuleGeometry args={[s.r, s.l, 6, 16]} />
        <Toon color={color} /><Ink thickness={0.008} />
      </mesh>
      <mesh position={[0, by - s.r * 0.2, s.l * 0.3]} scale={[0.85, 0.8, 0.8]}>
        <sphereGeometry args={[s.r, 14, 12]} />
        <Toon color={light} />
      </mesh>
      {[[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sz], i) => (
        <group key={i} ref={(el) => { parts.legs.current[i] = el; }} position={[sx * s.r * 0.55, by, sz * s.l * 0.42]}>
          <mesh position={[0, -by / 2 + s.r * 0.12, 0]} castShadow>
            <capsuleGeometry args={[s.r * 0.32, by - s.r * 0.5, 4, 10]} />
            <Toon color={color} /><Ink thickness={0.006} />
          </mesh>
          <mesh position={[0, -by + s.r * 0.25, s.r * 0.08]} scale={[1, 0.75, 1.15]}>
            <sphereGeometry args={[s.r * 0.36, 10, 8]} />
            <Toon color={light} />
          </mesh>
        </group>
      ))}
      <group ref={parts.head} position={[0, by + s.r * 0.95 + h * 0.25, s.l / 2 + s.r * 0.55]}>
        <mesh castShadow scale={[1.05, 0.95, 0.95]}>
          <sphereGeometry args={[h, 24, 18]} />
          <Toon color={color} /><Ink thickness={0.008} />
        </mesh>
        {s.ear !== 'flop'
          ? [-1, 1].map((e) => (
            <group key={e} position={[e * h * 0.58, h * 0.72, -h * 0.05]} rotation={[0, 0, -e * 0.32]}>
              <mesh>
                <coneGeometry args={s.ear === 'big' ? [h * 0.42, h * 0.95, 12] : [h * 0.38, h * 0.7, 12]} />
                <Toon color={color} /><Ink thickness={0.006} />
              </mesh>
              <mesh position={[0, -h * 0.08, h * 0.12]} scale={[0.6, 0.65, 0.4]}>
                <coneGeometry args={s.ear === 'big' ? [h * 0.42, h * 0.95, 12] : [h * 0.38, h * 0.7, 12]} />
                <Toon color="#F2A8A8" />
              </mesh>
            </group>
          ))
          : [-1, 1].map((e) => (
            <mesh key={e} position={[e * h * 0.92, -h * 0.05, -h * 0.05]} rotation={[0, 0, e * 0.35]} scale={[0.42, 1, 0.75]}>
              <sphereGeometry args={[h * 0.55, 14, 10]} />
              <Toon color={shade(color, 0.72)} /><Ink thickness={0.008} />
            </mesh>
          ))}
        {/* muzzle and nose */}
        <mesh position={[0, -h * 0.32, h * (kind === 'cat' ? 0.78 : 0.75)]} scale={kind === 'cat' ? [1.2, 0.75, 0.6] : kind === 'fox' ? [0.9, 0.7, 1.3] : [1.15, 0.85, 1]}>
          <sphereGeometry args={[h * (kind === 'cat' ? 0.3 : 0.4), 14, 10]} />
          <Toon color={light} />
        </mesh>
        <mesh position={[0, -h * (kind === 'cat' ? 0.2 : 0.16), h * (kind === 'cat' ? 0.97 : kind === 'fox' ? 1.25 : 1.12)]} scale={[1.3, 0.9, 1]}>
          <sphereGeometry args={[h * (kind === 'cat' ? 0.08 : 0.12), 10, 8]} />
          <Toon color={kind === 'cat' ? '#E58A9A' : DARK} />
        </mesh>
        <PetFace h={h} />
        {kind === 'cat' && [-1, 1].map((e) => [-0.12, 0, 0.12].map((tilt) => (
          <mesh key={`${e}${tilt}`} position={[e * h * 0.52, -h * 0.28 + tilt * h * 0.4, h * 0.82]} rotation={[0, e * 0.35, Math.PI / 2 + e * tilt]}>
            <cylinderGeometry args={[0.0018, 0.0018, h * 0.55, 4]} />
            <meshBasicMaterial color="#3B2416" />
          </mesh>
        )))}
      </group>
      <group ref={parts.tail} position={[0, by + s.r * 0.35, -(s.l / 2 + s.r * 0.65)]} rotation={[s.tailUp, 0, 0]}>
        <mesh position={[0, s.tailLen / 2, 0]} castShadow>
          <capsuleGeometry args={[s.tail, s.tailLen, 6, 10]} />
          <Toon color={color} /><Ink thickness={0.006} />
        </mesh>
        {kind !== 'dog' && (
          <mesh position={[0, s.tailLen + s.tail * 0.4, 0]}>
            <sphereGeometry args={[s.tail * 1.08, 12, 10]} />
            <Toon color={kind === 'fox' ? WHITE : shade(color, 1.35)} />
          </mesh>
        )}
      </group>
    </>
  );
}

function Rabbit({ color, parts }: { color: string; parts: Parts }) {
  const inner = '#F2A8A8';
  return (
    <>
      <mesh position={[0, 0.1, -0.01]} scale={[0.95, 0.88, 1.08]} castShadow>
        <sphereGeometry args={[0.105, 20, 16]} />
        <Toon color={color} /><Ink thickness={0.008} />
      </mesh>
      <group ref={parts.head} position={[0, 0.22, 0.07]}>
        <mesh castShadow scale={[1.05, 0.95, 0.95]}>
          <sphereGeometry args={[0.1, 20, 16]} />
          <Toon color={color} /><Ink thickness={0.008} />
        </mesh>
        {[-1, 1].map((e, i) => (
          <group key={e} ref={(el) => { parts.wings.current[i] = el; }} position={[e * 0.045, 0.07, -0.01]}>
            <group rotation={[-0.15, 0, -e * 0.16]}>
              <mesh position={[0, 0.1, 0]} scale={[1, 1, 0.6]}>
                <capsuleGeometry args={[0.032, 0.14, 4, 10]} />
                <Toon color={color} /><Ink thickness={0.006} />
              </mesh>
              <mesh position={[0, 0.1, 0.014]} scale={[0.55, 0.85, 0.3]}>
                <capsuleGeometry args={[0.032, 0.14, 4, 10]} />
                <Toon color={inner} />
              </mesh>
            </group>
          </group>
        ))}
        <mesh position={[0, -0.025, 0.094]}>
          <sphereGeometry args={[0.013, 8, 8]} />
          <Toon color="#E58A9A" />
        </mesh>
        <PetFace h={0.1} />
      </group>
      <mesh position={[0, 0.12, -0.115]}>
        <sphereGeometry args={[0.042, 12, 10]} />
        <Toon color={WHITE} /><Ink thickness={0.005} />
      </mesh>
      {[-1, 1].map((e) => (
        <mesh key={e} position={[e * 0.06, 0.025, 0.0]} scale={[0.8, 0.55, 1.4]}>
          <sphereGeometry args={[0.04, 10, 8]} />
          <Toon color={color} /><Ink thickness={0.005} />
        </mesh>
      ))}
    </>
  );
}

function Parrot({ color, parts }: { color: string; parts: Parts }) {
  const wing = shade(color, 0.72);
  return (
    <>
      <mesh rotation={[0.3, 0, 0]} scale={[1, 1.1, 1]} castShadow>
        <capsuleGeometry args={[0.042, 0.06, 6, 12]} />
        <Toon color={color} /><Ink thickness={0.005} />
      </mesh>
      <mesh position={[0, -0.01, 0.025]} scale={[0.8, 1, 0.6]}>
        <sphereGeometry args={[0.036, 10, 8]} />
        <Toon color={shade(color, 1.3)} />
      </mesh>
      <group ref={parts.head} position={[0, 0.075, 0.015]}>
        <mesh>
          <sphereGeometry args={[0.05, 16, 12]} />
          <Toon color={color} /><Ink thickness={0.005} />
        </mesh>
        <mesh position={[0, -0.012, 0.05]} rotation={[Math.PI / 2 + 0.75, 0, 0]}>
          <coneGeometry args={[0.018, 0.04, 10]} />
          <Toon color="#F2B24B" />
        </mesh>
        <PetFace h={0.05} />
      </group>
      {[-1, 1].map((e, i) => (
        <group key={e} ref={(el) => { parts.wings.current[i] = el; }} position={[e * 0.035, 0.02, -0.005]}>
          <mesh position={[e * 0.06, 0, 0]} scale={[1, 0.25, 0.6]}>
            <sphereGeometry args={[0.065, 12, 8]} />
            <Toon color={wing} /><Ink thickness={0.004} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, -0.055, -0.07]} rotation={[-0.7, 0, 0]} scale={[1, 0.25, 1]}>
        <coneGeometry args={[0.028, 0.13, 8]} />
        <Toon color="#D6453B" />
      </mesh>
    </>
  );
}

/** A small companion animal, drawn from primitives and animated procedurally. */
export function PetModel({ kind, color, motion, outlines = false }: { kind: PetKind; color: string; motion: RefObject<PetMotion>; outlines?: boolean }) {
  const parts: Parts = {
    root: useRef<THREE.Group>(null),
    legs: useRef<(THREE.Group | null)[]>([]),
    tail: useRef<THREE.Group>(null),
    head: useRef<THREE.Group>(null),
    wings: useRef<(THREE.Group | null)[]>([]),
  };
  const phase = useRef(0);
  const lie = useRef(0);

  useFrame((state, rawDt) => {
    const m = motion.current;
    const root = parts.root.current;
    if (!m || !root) return;
    const dt = Math.min(rawDt, 0.05);
    const clock = state.clock.elapsedTime;
    phase.current += dt * (m.moving ? 11 * Math.min(1.6, Math.max(0.6, m.speed / 2)) : 0);
    lie.current += ((m.sitting && !m.moving ? 1 : 0) - lie.current) * Math.min(1, dt * 5);
    const hop = m.hop && !m.moving ? Math.abs(Math.sin(clock * 7)) * 0.06 : 0;

    if (kind === 'parrot') {
      const flying = !m.sitting || m.moving;
      parts.wings.current.forEach((w, i) => {
        if (!w) return;
        const s = i === 0 ? 1 : -1;
        w.rotation.z = flying ? s * Math.sin(clock * 22) * 0.85 : s * 1.25;
      });
      root.position.y = flying ? Math.sin(clock * 3) * 0.02 : 0;
      return;
    }
    if (kind === 'rabbit') {
      root.position.y = m.moving ? Math.abs(Math.sin(phase.current * 0.75)) * 0.1 : hop;
      parts.wings.current.forEach((ear, i) => { if (ear) ear.rotation.x = Math.sin(clock * 2 + i) * 0.08; });
      return;
    }
    const spec = QUADRUPED[kind];
    parts.legs.current.forEach((leg, i) => {
      if (!leg) return;
      const front = i < 2;
      const walkSwing = m.moving ? Math.sin(phase.current + (i % 2 ? Math.PI : 0) + (front ? 0 : Math.PI)) * 0.6 : 0;
      leg.rotation.x = walkSwing * (1 - lie.current) + (front ? -1.4 : 1.4) * lie.current;
    });
    root.position.y = -spec.leg * 0.85 * lie.current + hop;
    if (parts.tail.current) {
      const wag = kind === 'dog' ? (m.hop ? 22 : 14) : 3;
      parts.tail.current.rotation.z = Math.sin(clock * wag) * (kind === 'dog' ? 0.6 : 0.25);
    }
    if (parts.head.current) parts.head.current.rotation.x = Math.sin(clock * 1.3) * 0.06 - lie.current * 0.1;
  });

  return (
    <OutlineContext.Provider value={outlines}>
      <group ref={parts.root} scale={kind === 'parrot' ? 1 : 1.15}>
        {kind === 'rabbit' ? <Rabbit color={color} parts={parts} />
          : kind === 'parrot' ? <Parrot color={color} parts={parts} />
          : <Quadruped kind={kind} color={color} parts={parts} />}
      </group>
    </OutlineContext.Provider>
  );
}

/**
 * A pet that follows its owner around the palace: trotting at their side,
 * lying down when they sit or embrace, hopping when they dance. The parrot
 * perches on its owner's shoulder whenever they stand still.
 */
export function Pet({ ownerId, kind, color, outlines = false }: { ownerId: string; kind: PetKind; color: string; outlines?: boolean }) {
  const group = useRef<THREE.Group>(null);
  const motion = useRef(newPetMotion());
  const pos = useRef(new THREE.Vector3());
  const ry = useRef(0);
  const placed = useRef(false);
  const stuck = useRef(0);
  const still = useRef(0);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const g = group.current;
    const o = actors.get(ownerId);
    const layout = world.layout;
    if (!g) return;
    if (!o || !layout) { g.visible = false; return; }
    g.visible = true;

    const fx = Math.sin(o.ry), fz = Math.cos(o.ry), rx = Math.cos(o.ry), rz = -Math.sin(o.ry);
    const fly = kind === 'parrot';
    const p = pos.current;
    let tx: number, tz: number, ty = 0;
    let perch = false;
    if (fly) {
      perch = !o.moving && o.action !== 'dance';
      const side = perch ? 0.22 : 0.55;
      tx = o.x + rx * side;
      tz = o.z + rz * side;
      ty = o.y + (perch ? 1.43 : 2.0) * o.h + (perch ? 0 : Math.sin(performance.now() / 400) * 0.06) - (o.action === 'sit' ? 0.4 * o.h : 0);
    } else {
      const back = o.action === 'sit' ? 0.3 : -0.3;
      tx = o.x - rx * 0.6 + fx * back;
      tz = o.z - rz * 0.6 + fz * back;
    }
    if (!placed.current) { p.set(tx, ty, tz); placed.current = true; }

    const dx = tx - p.x, dz = tz - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 7 || stuck.current > 1) { p.set(tx, fly ? ty : 0, tz); stuck.current = 0; }
    const moving = dist > (fly ? 0.04 : 0.2);
    if (moving) {
      const speed = Math.min(fly ? 6 : 4.6, (fly ? 2 : 0.8) + dist * 3);
      const step = Math.min(dist, speed * dt);
      const ox = p.x, oz = p.z;
      const nx = p.x + (dx / dist) * step, nz = p.z + (dz / dist) * step;
      if (fly || !isBlocked(layout, nx, p.z, 0.15)) p.x = nx;
      if (fly || !isBlocked(layout, p.x, nz, 0.15)) p.z = nz;
      stuck.current = Math.hypot(p.x - ox, p.z - oz) < step * 0.2 && dist > 0.6 ? stuck.current + dt : 0;
      if (!(fly && perch && dist < 0.3)) ry.current = angleLerp(ry.current, Math.atan2(dx, dz), Math.min(1, dt * 8));
      motion.current.speed = speed;
    } else {
      ry.current = angleLerp(ry.current, o.ry, Math.min(1, dt * 3));
    }
    if (fly) p.y += (ty - p.y) * Math.min(1, dt * 6);
    else p.y = floorHeightAt(layout, p.x, p.z);

    still.current = moving || o.moving ? 0 : still.current + dt;
    g.position.copy(p);
    g.rotation.y = ry.current;
    const m = motion.current;
    m.moving = moving && dist > 0.12;
    m.hop = o.action === 'dance' || o.action === 'heart';
    m.sitting = fly
      ? perch && dist < 0.15
      : o.action === 'sit' || o.action === 'hug' || o.action === 'kiss' || still.current > 5;
  });

  return (
    <group ref={group}>
      <PetModel kind={kind} color={color} motion={motion} outlines={outlines} />
    </group>
  );
}
