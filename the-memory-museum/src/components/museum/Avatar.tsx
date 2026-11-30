'use client';
import { Component, Suspense, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import { useGLTF } from '@react-three/drei';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { ActionKind, AvatarConfig } from '@/lib/types';
import { Blush, OutlineContext, Toon } from './toon';
import { denimTexture, knitTexture } from './textures';

/** Mutable animation input, read every frame without re-rendering. */
export interface Motion {
  moving: boolean;
  speed: number;
  action: ActionKind;
  actionStart: number;
  /** Which side of a couple activity this character is on (-1, 0 or 1). */
  side: number;
}
export const newMotion = (): Motion => ({ moving: false, speed: 3.1, action: 'none', actionStart: 0, side: 0 });

const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

interface Pose {
  thighL: number; thighR: number; kneeL: number; kneeR: number;
  armLx: number; armLz: number; armRx: number; armRz: number;
  bodyY: number; lean: number; sway: number; headX: number; headZ: number; skirt: number;
  /** Whole-body turn (a twirl). Applied directly, never smoothed. */
  spin: number;
}
const POSE_KEYS: (keyof Pose)[] = ['thighL', 'thighR', 'kneeL', 'kneeR', 'armLx', 'armLz', 'armRx', 'armRz', 'bodyY', 'lean', 'sway', 'headX', 'headZ', 'skirt'];
const rest = (): Pose => ({ thighL: 0, thighR: 0, kneeL: 0.04, kneeR: 0.04, armLx: 0, armLz: -0.07, armRx: 0, armRz: 0.07, bodyY: 0, lean: 0, sway: 0, headX: 0, headZ: 0, skirt: 1, spin: 0 });

/** Hip height. Seats are at 0.48 m, so sitting lowers the body by this much. */
const HIP = 0.86;

/**
 * Procedural poses. Rotation conventions: negative x swings a limb forward;
 * positive z moves the left arm inward, negative z the right arm inward.
 */
function targetPose(m: Motion, phase: number, walk: number, clock: number): Pose {
  const p = rest();
  const t = (performance.now() - m.actionStart) / 1000;
  const lead = m.side <= 0; // -1 or solo
  // A little hop when a gesture starts.
  const hop = t < 0.4 ? Math.sin((t / 0.4) * Math.PI) * 0.07 : 0;
  switch (m.action) {
    case 'sit': {
      // perched on the bench, feet swinging
      const swing = Math.sin(t * 2.2) * 0.28;
      p.thighL = p.thighR = -1.5;
      p.kneeL = 1.4 + swing; p.kneeR = 1.4 - swing;
      p.bodyY = 0.48 - HIP + Math.sin(clock * 1.6) * 0.004;
      p.armLx = p.armRx = -0.7;
      p.armLz = 0.25; p.armRz = -0.25;
      p.skirt = 0.7;
      p.headZ = Math.sin(t * 0.7) * 0.1;
      p.headX = Math.sin(t * 0.5) * 0.05;
      break;
    }
    case 'dance': {
      // a slow waltz: step-touch, sway, and every few bars a twirl under a raised hand
      const s = Math.sin(t * 3.2);
      p.thighL = s * 0.28; p.thighR = -s * 0.28;
      p.kneeL = Math.max(0, -s) * 0.55 + 0.05; p.kneeR = Math.max(0, s) * 0.55 + 0.05;
      p.armLx = -1.35; p.armLz = 0.35;
      p.armRx = -1.0; p.armRz = -0.55;
      p.sway = Math.sin(t * 1.6) * 0.09;
      p.bodyY = Math.abs(Math.cos(t * 3.2)) * 0.04;
      p.headZ = Math.sin(t * 1.6) * 0.14;
      const bar = t % 5;
      if (bar > 3 && bar < 4.2) {
        if (lead) { p.armRx = -2.7; p.armRz = 0.1; } // hand raised for the twirl
        else { p.spin = smooth((bar - 3) / 1.1) * Math.PI * 2; p.armRx = -2.8; p.armRz = -0.1; p.armLx = -0.3; p.armLz = -0.6; }
      }
      break;
    }
    case 'hug': {
      // a warm, swaying embrace
      p.armLx = -1.45; p.armLz = 0.85;
      p.armRx = -1.45; p.armRz = -0.85;
      p.sway = Math.sin(t * 1.4) * 0.07;
      p.lean = 0.04; p.headX = 0.12; p.headZ = 0.24 * (lead ? 1 : -1);
      if (!lead) { p.bodyY = 0.03; p.thighL = 0.25; p.kneeL = 1.0; }
      break;
    }
    case 'kiss': {
      // lean in slowly; one foot lifts
      const e = smooth(t / 0.8);
      if (lead) { p.armLx = p.armRx = -1.05; p.armLz = 0.5; p.armRz = -0.5; }
      else { p.armLx = p.armRx = -2.1; p.armLz = 0.55; p.armRz = -0.55; p.thighR = 0.35 * e; p.kneeR = 1.25 * e; p.bodyY = 0.025 * e; }
      p.lean = 0.045 * e; p.headX = 0.1 * e; p.headZ = 0.2 * e * (lead ? 1 : -1);
      break;
    }
    case 'heart':
      // hands brought together in front of the chest, shaping a heart
      p.armLx = p.armRx = -1.9;
      p.armLz = 0.75; p.armRz = -0.75;
      p.headZ = Math.sin(t * 2.2) * 0.14;
      p.bodyY = hop + (t > 0.4 ? Math.abs(Math.sin(t * 2.4)) * 0.02 : 0);
      p.sway = Math.sin(t * 2.2) * 0.04;
      break;
    case 'wave':
      p.armRz = 2.55 + Math.sin(t * 10) * 0.35;
      p.armRx = -0.25;
      p.armLz = -0.2;
      p.headZ = -0.12;
      p.sway = Math.sin(t * 5) * 0.035;
      p.bodyY = hop;
      break;
    default: {
      // a bouncy chibi walk: lean into the stride, swing the arms
      const swing = Math.sin(phase) * 0.5 * walk;
      p.thighL = swing; p.thighR = -swing;
      p.kneeL = Math.max(0, Math.sin(phase + 1.3)) * 0.6 * walk + 0.04;
      p.kneeR = Math.max(0, Math.sin(phase + 1.3 + Math.PI)) * 0.6 * walk + 0.04;
      p.armLx = -swing * 0.8; p.armRx = swing * 0.8;
      p.armLz = -0.07 - 0.05 * walk; p.armRz = 0.07 + 0.05 * walk;
      p.lean = 0.05 * walk * Math.min(1.4, m.speed / 3);
      p.sway = Math.sin(phase) * 0.035 * walk;
      p.bodyY = Math.sin(clock * 1.6) * 0.006 * (1 - walk) + Math.abs(Math.cos(phase)) * 0.03 * walk;
      p.headZ = -Math.sin(phase) * 0.05 * walk;
      // idle: an occasional look around
      p.headX += Math.sin(clock * 0.4) * 0.04 * (1 - walk);
      p.headZ += Math.sin(clock * 0.27) * 0.06 * (1 - walk);
    }
  }
  return p;
}

/* ------------------------------------------------------------------ hearts */

const HEART_GEO = (() => {
  const s = new THREE.Shape();
  s.moveTo(0, -0.5);
  s.bezierCurveTo(-0.1, -0.35, -0.6, -0.1, -0.5, 0.2);
  s.bezierCurveTo(-0.42, 0.48, -0.08, 0.52, 0, 0.25);
  s.bezierCurveTo(0.08, 0.52, 0.42, 0.48, 0.5, 0.2);
  s.bezierCurveTo(0.6, -0.1, 0.1, -0.35, 0, -0.5);
  return new THREE.ShapeGeometry(s, 10);
})();
const HEART_MAT = new THREE.MeshBasicMaterial({ color: '#E0526B', transparent: true, opacity: 0.95, toneMapped: false, side: THREE.DoubleSide, depthWrite: false });
const HEART_ACTIONS: ActionKind[] = ['kiss', 'heart', 'hug'];

/** Small hearts rising above a character during tender moments. Always face the camera. */
function Hearts({ motion }: { motion: RefObject<Motion> }) {
  const group = useRef<THREE.Group>(null);
  const meshes = useRef<(THREE.Mesh | null)[]>([]);
  const q = useMemo(() => new THREE.Quaternion(), []);
  useFrame(({ camera }) => {
    const g = group.current;
    const m = motion.current;
    if (!g || !m) return;
    const on = HEART_ACTIONS.includes(m.action);
    g.visible = on;
    if (!on) return;
    g.parent?.getWorldQuaternion(q);
    g.quaternion.copy(q.invert().multiply(camera.quaternion));
    const t = (performance.now() - m.actionStart) / 1000;
    const count = m.action === 'heart' ? 5 : m.action === 'kiss' ? 4 : 2;
    meshes.current.forEach((mesh, i) => {
      if (!mesh) return;
      mesh.visible = i < count;
      const life = (t * 0.5 + i / count) % 1;
      mesh.position.set(Math.sin(i * 2.1 + t * 1.3) * 0.3, life * 0.85, 0);
      mesh.scale.setScalar(Math.max(0.001, (m.action === 'heart' ? 0.14 : 0.11) * Math.sin(life * Math.PI)));
    });
  });
  return (
    <>
    <BigHeart motion={motion} />
    <group ref={group} position={[0, 1.95, 0]} visible={false}>
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} ref={(el) => { meshes.current[i] = el; }} geometry={HEART_GEO} material={HEART_MAT} />
      ))}
    </group>
    </>
  );
}

const BIG_HEART_MAT = new THREE.MeshStandardMaterial({ color: '#E8506A', emissive: '#C0304A', emissiveIntensity: 0.5, roughness: 0.35 });
const BIG_HEART_GEO = new THREE.ExtrudeGeometry(
  (() => {
    const s = new THREE.Shape();
    s.moveTo(0, -0.5);
    s.bezierCurveTo(-0.1, -0.35, -0.6, -0.1, -0.5, 0.2);
    s.bezierCurveTo(-0.42, 0.48, -0.08, 0.52, 0, 0.25);
    s.bezierCurveTo(0.08, 0.52, 0.42, 0.48, 0.5, 0.2);
    s.bezierCurveTo(0.6, -0.1, 0.1, -0.35, 0, -0.5);
    return s;
  })(),
  { depth: 0.12, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 3, curveSegments: 12 },
);

/** A plump heart that pops up between the hands and beats. */
function BigHeart({ motion }: { motion: RefObject<Motion> }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const m = motion.current;
    const mesh = ref.current;
    if (!m || !mesh) return;
    const on = m.action === 'heart';
    mesh.visible = on;
    if (!on) return;
    const t = (performance.now() - m.actionStart) / 1000;
    const grow = smooth(t / 0.35);
    const beat = 1 + Math.max(0, Math.sin(t * 9)) * 0.12;
    mesh.scale.setScalar(0.17 * grow * beat);
    mesh.position.y = 1.3 + grow * 0.1;
  });
  return <mesh ref={ref} geometry={BIG_HEART_GEO} material={BIG_HEART_MAT} position={[0, 1.3, 0.3]} visible={false} />;
}

/* ---------------------------------------------------------------- the face */

const EYES_CLOSED: ActionKind[] = ['kiss', 'hug', 'heart'];
const EYE_WHITE = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.35 });
const PUPIL = new THREE.MeshStandardMaterial({ color: '#1A0E08', roughness: 0.15 });
const SHINE = new THREE.MeshBasicMaterial({ color: '#FFFFFF', toneMapped: false });
const LASH = new THREE.MeshBasicMaterial({ color: '#2A170E' });

/** Big glossy anime eye: almond white, warm brown iris, pupil, two catch-lights and a dark upper lash line. */
function AnimeEye({ x, iris }: { x: number; iris: string }) {
  const s = Math.sign(x);
  return (
    <group position={[x, 0, 0.118]} rotation={[0, s * 0.32, 0]}>
      <mesh scale={[1.12, 1.12, 0.35]} material={EYE_WHITE}>
        <sphereGeometry args={[0.03, 18, 14]} />
      </mesh>
      <mesh position={[0, -0.003, 0.008]} scale={[1, 1.12, 0.35]}>
        <sphereGeometry args={[0.0275, 18, 14]} />
        <meshStandardMaterial color={iris} roughness={0.2} />
      </mesh>
      <mesh position={[0, -0.003, 0.013]} scale={[1, 1.15, 0.3]} material={PUPIL}>
        <sphereGeometry args={[0.0125, 12, 10]} />
      </mesh>
      <mesh position={[-s * 0.008, 0.012, 0.017]} material={SHINE}>
        <sphereGeometry args={[0.0065, 8, 6]} />
      </mesh>
      <mesh position={[s * 0.006, -0.012, 0.016]} material={SHINE}>
        <sphereGeometry args={[0.0032, 6, 6]} />
      </mesh>
      {/* upper lash line */}
      <mesh position={[0, 0.006, 0.006]} rotation={[0, 0, Math.PI * 0.08 * s]} scale={[1, 1.25, 1]} material={LASH}>
        <torusGeometry args={[0.03, 0.0045, 6, 18, Math.PI]} />
      </mesh>
      <mesh position={[s * 0.03, 0.026, 0.004]} rotation={[0, 0, -s * 0.5]} material={LASH}>
        <capsuleGeometry args={[0.003, 0.012, 3, 6]} />
      </mesh>
    </group>
  );
}

function Face({ config, motion }: { config: AvatarConfig; motion: RefObject<Motion> }) {
  const eyes = useRef<THREE.Group>(null);
  const smile = useRef<THREE.Mesh>(null);
  const nextBlink = useRef(2 + Math.random() * 3);
  useFrame((state) => {
    const m = motion.current;
    const t = state.clock.elapsedTime;
    if (t > nextBlink.current + 0.13) nextBlink.current = t + 2.5 + Math.random() * 3.5;
    const blinking = t > nextBlink.current;
    const closed = m ? EYES_CLOSED.includes(m.action) : false;
    if (eyes.current) eyes.current.scale.y = closed ? 0.14 : blinking ? 0.12 : 1;
    const happy = m && (m.action === 'dance' || m.action === 'heart' || m.action === 'wave');
    if (smile.current) smile.current.scale.set(happy ? 1.3 : 1, happy ? 1.4 : 1, 1);
  });
  const brow = config.hairStyle === 'none' || config.hairStyle === 'covered' ? '#4A2E1C' : config.hair;
  const skinShade = new THREE.Color(config.skin).multiplyScalar(0.88).getStyle();
  return (
    <group>
      <group ref={eyes} position={[0, 0.125, 0]}>
        <AnimeEye x={-0.05} iris="#6B3F22" />
        <AnimeEye x={0.05} iris="#6B3F22" />
      </group>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.052, 0.178, 0.122]} rotation={[0, s * 0.3, s * -0.12 + Math.PI / 2]}>
          <capsuleGeometry args={[0.0045, 0.032, 3, 6]} />
          <Toon color={brow} />
        </mesh>
      ))}
      <mesh position={[0, 0.09, 0.136]} scale={[0.8, 1, 0.7]}>
        <sphereGeometry args={[0.009, 8, 6]} />
        <Toon color={skinShade} />
      </mesh>
      <mesh ref={smile} position={[0, 0.055, 0.112]} rotation={[-0.4, 0, Math.PI]}>
        <torusGeometry args={[0.016, 0.0035, 6, 14, Math.PI]} />
        <meshBasicMaterial color="#9A4A3E" />
      </mesh>
      <Blush r={0.02} position={[-0.075, 0.085, 0.098]} />
      <Blush r={0.02} position={[0.075, 0.085, 0.098]} />
    </group>
  );
}

/* ------------------------------------------------------------------- hair */

const HC = 0.14; // head centre above the neck pivot
const HR = 0.135; // head radius

/** A tapered hair clump: round at the root (y = 0), pointed at the tip (y = 1). */
const CLUMP_GEO = (() => {
  const pts: THREE.Vector2[] = [new THREE.Vector2(0.001, 0)]; // closed root
  for (let i = 1; i <= 14; i++) {
    const y = i / 14;
    const r = 0.5 * Math.pow(Math.sin(Math.min(1, y * 1.6 + 0.15) * Math.PI * 0.5), 0.6) * Math.pow(1 - y, 0.75);
    pts.push(new THREE.Vector2(Math.max(0.001, r), y));
  }
  const g = new THREE.LatheGeometry(pts, 14);
  g.computeVertexNormals();
  return g;
})();

/** One anime hair clump. scale = [width, length, thickness]; rotation points the tip. */
function Clump({ p, r, sc, color }: { p: [number, number, number]; r: [number, number, number]; sc: [number, number, number]; color: string }) {
  return (
    <mesh geometry={CLUMP_GEO} position={p} rotation={r} scale={sc} castShadow>
      <Toon color={color} />
    </mesh>
  );
}

/** One wavy lock of long hair, as a tube along a gentle S-curve. */
function Lock({ from, length, waves, color, r = 0.03, out = 0 }: { from: [number, number, number]; length: number; waves: number; color: string; r?: number; out?: number }) {
  const geo = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    const dir = new THREE.Vector2(from[0], from[2]).normalize();
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const wave = Math.sin(t * Math.PI * waves) * 0.025 * t;
      const spread = out * t;
      pts.push(new THREE.Vector3(
        from[0] + dir.x * (spread + wave),
        from[1] - t * length,
        from[2] + dir.y * (spread + wave) + Math.cos(t * Math.PI * waves) * 0.012 * t,
      ));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    return new THREE.TubeGeometry(curve, 32, r, 8, false);
  }, [from, length, waves, r, out]);
  return (
    <mesh geometry={geo} castShadow>
      <Toon color={color} />
    </mesh>
  );
}

function Hair({ config }: { config: AvatarConfig }) {
  const c = config.hair;
  const dark = new THREE.Color(c).multiplyScalar(0.8).getStyle();
  if (config.hairStyle === 'none') return null;
  if (config.hairStyle === 'covered') {
    return (
      <group>
        <mesh position={[0, HC, -0.004]}>
          <sphereGeometry args={[HR + 0.012, 32, 24, Math.PI / 2 + 0.9, Math.PI * 2 - 1.8, 0, Math.PI * 0.8]} />
          <Toon color={config.accentColor} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, HC, -0.004]}>
          <sphereGeometry args={[HR + 0.012, 32, 10, 0, Math.PI * 2, 0, Math.PI * 0.3]} />
          <Toon color={config.accentColor} />
        </mesh>
        <mesh position={[0, -0.03, -0.01]} scale={[1, 1, 0.8]}>
          <cylinderGeometry args={[0.08, 0.2, 0.16, 24, 1, true]} />
          <Toon color={config.accentColor} side={THREE.DoubleSide} />
        </mesh>
      </group>
    );
  }
  const long = config.hairStyle === 'long' || config.hairStyle === 'bun';
  return (
    <group>
      {/* crown and back */}
      <mesh position={[0, HC + 0.012, -0.008]} scale={[1.04, 1, 1.03]}>
        <sphereGeometry args={[HR + 0.012, 36, 16, 0, Math.PI * 2, 0, Math.PI * 0.42]} />
        <Toon color={c} />
      </mesh>
      <mesh position={[0, HC, -0.012]} scale={[1.04, 1, 1.03]}>
        <sphereGeometry args={[HR + 0.012, 36, 22, Math.PI * 0.82, Math.PI * 1.36, 0, Math.PI * 0.64]} />
        <Toon color={c} side={THREE.DoubleSide} />
      </mesh>
      {long ? (
        <>
          {/* curtain fringe parted in the middle, sweeping down to the sides */}
          {[-1, 1].map((sd) => (
            <group key={sd}>
              <Clump color={c} p={[sd * 0.025, HC + 0.13, 0.08]} r={[Math.PI - 0.55, 0, sd * 0.75]} sc={[0.075, 0.13, 0.03]} />
              <Clump color={dark} p={[sd * 0.06, HC + 0.12, 0.085]} r={[Math.PI - 0.5, 0, sd * 0.45]} sc={[0.06, 0.12, 0.028]} />
              <Clump color={c} p={[sd * 0.105, HC + 0.08, 0.08]} r={[Math.PI - 0.2, 0, sd * 0.15]} sc={[0.06, 0.2, 0.035]} />
              <Clump color={c} p={[sd * 0.128, HC + 0.04, 0.04]} r={[Math.PI - 0.08, 0, sd * 0.1]} sc={[0.07, 0.26, 0.05]} />
            </group>
          ))}
          {/* the main fall of hair down the back */}
          <mesh position={[0, HC - 0.27, -0.075]} scale={[1.05, 1, 0.45]} castShadow>
            <capsuleGeometry args={[0.15, 0.38, 8, 20]} />
            <Toon color={c} />
          </mesh>
          {/* wavy locks over it and over the shoulders */}
          {Array.from({ length: 9 }, (_, i) => {
            const a = Math.PI * (0.55 + (i / 8) * 0.9);
            return (
              <Lock key={i} color={i % 3 === 0 ? dark : c} waves={2.4 + (i % 3) * 0.4} length={0.6 + (i % 2) * 0.07} r={0.045}
                from={[Math.cos(a) * 0.13, HC - 0.03, -Math.abs(Math.sin(a)) * 0.1 - 0.02]} out={0.06} />
            );
          })}
          {[-1, 1].map((sd) => (
            <group key={sd}>
              <Lock color={c} waves={2.2} length={0.5} r={0.04} from={[sd * 0.13, HC + 0.0, 0.03]} out={0.05} />
              <Lock color={dark} waves={2.7} length={0.42} r={0.032} from={[sd * 0.12, HC + 0.02, 0.06]} out={0.03} />
            </group>
          ))}
          {config.hairStyle === 'bun' && (
            <mesh position={[0, HC + 0.12, -0.1]}>
              <sphereGeometry args={[0.055, 16, 12]} />
              <Toon color={c} />
            </mesh>
          )}
        </>
      ) : (
        <>
          {/* tousled anime hair: a fringe of pointed clumps over the forehead, loose layers on top */}
          {([
            [-0.085, 0.12, 0.085, 0.12, 0.42], [-0.045, 0.13, 0.1, 0.16, 0.16], [0.0, 0.132, 0.104, 0.18, -0.04],
            [0.045, 0.128, 0.1, 0.16, -0.26], [0.088, 0.115, 0.082, 0.12, -0.52],
          ] as const).map(([x, y, z, fwd, rz], i) => (
            <Clump key={`f${i}`} color={i % 2 ? dark : c} p={[x, HC + y, z]} r={[Math.PI - fwd, 0, rz]} sc={[0.075, 0.12 + (i % 2) * 0.02, 0.035]} />
          ))}
          {/* sides, over the ears */}
          {[-1, 1].map((sd) => (
            <group key={sd}>
              <Clump color={c} p={[sd * 0.12, HC + 0.08, 0.03]} r={[Math.PI - 0.1, 0, sd * 0.2]} sc={[0.07, 0.15, 0.04]} />
              <Clump color={dark} p={[sd * 0.125, HC + 0.06, -0.03]} r={[Math.PI + 0.1, 0, sd * 0.24]} sc={[0.075, 0.16, 0.045]} />
            </group>
          ))}
          {/* top layers swept back over the crown, roots tucked into the hair */}
          {([
            [0, 0.12, 0.07, -1.72, 0, 0.1], [-0.065, 0.11, 0.05, -1.75, 0.3, 0.09], [0.065, 0.11, 0.05, -1.75, -0.3, 0.09],
            [-0.03, 0.13, 0.0, -1.95, 0.15, 0.09], [0.04, 0.13, -0.01, -2.0, -0.2, 0.09], [-0.09, 0.09, -0.02, -2.15, 0.55, 0.08],
            [0.09, 0.09, -0.03, -2.2, -0.55, 0.08],
          ] as const).map(([x, y, z, rx, rz, w], i) => (
            <Clump key={`t${i}`} color={i % 3 === 1 ? dark : c} p={[x, HC + y, z]} r={[rx, 0, rz]} sc={[w, 0.16, 0.05]} />
          ))}
          {/* nape */}
          {[-0.06, 0, 0.06].map((x, i) => (
            <Clump key={`n${i}`} color={i === 1 ? dark : c} p={[x, HC + 0.03, -0.11]} r={[Math.PI + 0.35, 0, x * 3]} sc={[0.075, 0.13, 0.04]} />
          ))}
        </>
      )}
    </group>
  );
}

/* ---------------------------------------------------------------- clothing */

function useClothMaps() {
  return useMemo(() => {
    const knit = knitTexture().clone();
    knit.repeat.set(3, 3);
    knit.needsUpdate = true;
    const denim = denimTexture().clone();
    denim.repeat.set(2, 3);
    denim.needsUpdate = true;
    return { knit, denim };
  }, []);
}

/** A long pleated skirt: a flared cylinder with folds pressed into it. */
function useSkirtGeometry() {
  return useMemo(() => {
    const g = new THREE.CylinderGeometry(0.165, 0.34, 0.62, 64, 6, true);
    const pos = g.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const t = (0.31 - v.y) / 0.62; // 0 at the waist, 1 at the hem
      const a = Math.atan2(v.z, v.x);
      const fold = 1 + Math.sin(a * 22) * 0.035 * (0.3 + t);
      pos.setXYZ(i, v.x * fold, v.y, v.z * fold);
    }
    g.computeVertexNormals();
    return g;
  }, []);
}

/* ------------------------------------------------------------------ avatar */

interface Props {
  config: AvatarConfig;
  motion: RefObject<Motion>;
  shadows?: boolean;
  /** Ink outlines. Off by default. */
  outlines?: boolean;
}

/**
 * A soft anime-style 3D character built from primitives and driven entirely by
 * an AvatarConfig record: big glossy eyes that blink, a small smile, rosy cheeks,
 * fluffy or long wavy hair, a knit sweater with wide jeans or a long pleated
 * skirt, and white sneakers. Walking, idle and every activity are procedural,
 * so no rigged model has to be downloaded. A GLB character can replace this
 * component later without touching the controllers or the network code.
 */
function PrimitiveAvatar({ config, motion, shadows = true, outlines = false }: Props) {
  const thighL = useRef<THREE.Group>(null);
  const thighR = useRef<THREE.Group>(null);
  const kneeL = useRef<THREE.Group>(null);
  const kneeR = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const skirt = useRef<THREE.Group>(null);
  const phase = useRef(0);
  const walk = useRef(0);
  const cur = useRef<Pose>(rest());
  const maps = useClothMaps();
  const skirtGeo = useSkirtGeometry();

  useFrame((state, rawDt) => {
    const m = motion.current;
    if (!m) return;
    const dt = Math.min(rawDt, 0.05);
    walk.current += ((m.moving && m.action === 'none' ? 1 : 0) - walk.current) * Math.min(1, dt * 8);
    phase.current += dt * (m.moving ? 7 * Math.max(0.6, m.speed / 3) : 0);
    const tgt = targetPose(m, phase.current, walk.current, state.clock.elapsedTime);
    const k = 1 - Math.exp(-dt * (m.action === 'none' ? 22 : 9));
    const c = cur.current;
    for (const key of POSE_KEYS) c[key] += (tgt[key] - c[key]) * k;

    thighL.current?.rotation.set(c.thighL, 0, 0);
    thighR.current?.rotation.set(c.thighR, 0, 0);
    kneeL.current?.rotation.set(c.kneeL, 0, 0);
    kneeR.current?.rotation.set(c.kneeR, 0, 0);
    armL.current?.rotation.set(c.armLx, 0, c.armLz);
    armR.current?.rotation.set(c.armRx, 0, c.armRz);
    c.spin = tgt.spin;
    if (body.current) { body.current.position.y = c.bodyY; body.current.rotation.set(c.lean, c.spin, c.sway); }
    head.current?.rotation.set(c.headX, 0, c.headZ);
    const flare = 1 + (1 - c.skirt) * 0.35;
    skirt.current?.scale.set(flare, c.skirt, flare);
  });

  const o = config.outfit;
  const casual = o === 'sweater' || o === 'skirt';
  const longSkirt = o === 'skirt' || o === 'dress';
  const cast = shadows;
  const top = config.outfitColor;
  const bottom = o === 'sweater' ? config.bottomColor : o === 'suit' ? top : o === 'coat' ? '#3A2E28' : config.bottomColor;
  const legColor = longSkirt ? config.skin : bottom;
  const shoe = casual ? '#F4F1EC' : '#3A2418';
  const cuff = new THREE.Color(top).multiplyScalar(0.9).getStyle();
  const cloth = (color: string, map?: THREE.Texture) => <meshStandardMaterial color={color} map={map} roughness={0.95} metalness={0} />;
  const knit = casual ? maps.knit : undefined;
  const wideLegs = o === 'sweater';

  return (
    <OutlineContext.Provider value={outlines}>
      <group scale={config.height}>
        <group ref={body}>
          {/* legs: hip → thigh → knee → shin → sneaker */}
          {([[-0.085, thighL, kneeL], [0.085, thighR, kneeR]] as const).map(([x, thigh, knee]) => (
            <group key={x} ref={thigh} position={[x, HIP, 0]}>
              <mesh position={[0, wideLegs ? -0.17 : -0.2, 0]} castShadow={cast}>
                {wideLegs ? <cylinderGeometry args={[0.088, 0.082, 0.5, 16]} /> : <capsuleGeometry args={[0.068, 0.3, 4, 12]} />}
                {cloth(legColor, wideLegs ? maps.denim : undefined)}
              </mesh>
              <group ref={knee} position={[0, -0.42, 0]}>
                <mesh position={[0, -0.19, 0]} castShadow={cast}>
                  {wideLegs ? <cylinderGeometry args={[0.08, 0.09, 0.4, 16]} /> : <capsuleGeometry args={[0.055, 0.3, 4, 12]} />}
                  {cloth(legColor, wideLegs ? maps.denim : undefined)}
                </mesh>
                {/* sneaker: rounded body and a pale sole */}
                <mesh position={[0, -0.39, 0.035]} scale={[0.072, 0.05, 0.13]} castShadow={cast}>
                  <sphereGeometry args={[1, 18, 12]} />
                  <Toon color={shoe} />
                </mesh>
                <mesh position={[0, -0.428, 0.035]} scale={[0.076, 0.016, 0.135]}>
                  <sphereGeometry args={[1, 18, 8]} />
                  <Toon color={casual ? '#E6E0D6' : '#1E140E'} />
                </mesh>
              </group>
            </group>
          ))}

          {/* top of the jeans, under the sweater */}
          {wideLegs && (
            <mesh position={[0, 0.92, 0]} scale={[1, 1, 0.75]}>
              <cylinderGeometry args={[0.15, 0.165, 0.14, 20]} />
              {cloth(bottom, maps.denim)}
            </mesh>
          )}
          {/* hips under a skirt or coat */}
          {!wideLegs && (
            <mesh position={[0, HIP + 0.06, 0]} scale={[0.92, 1, 0.72]}>
              <capsuleGeometry args={[0.13, 0.04, 6, 16]} />
              {cloth(longSkirt ? config.bottomColor : bottom)}
            </mesh>
          )}

          {longSkirt && (
            <group ref={skirt} position={[0, 0.98, 0]}>
              {o === 'skirt' ? (
                <mesh geometry={skirtGeo} position={[0, -0.31, 0]} castShadow={cast}>
                  <meshStandardMaterial color={config.bottomColor} roughness={0.9} side={THREE.DoubleSide} />
                </mesh>
              ) : (
                <mesh position={[0, -0.42, 0]} castShadow={cast}>
                  <cylinderGeometry args={[0.17, 0.4, 0.84, 32, 1, true]} />
                  <meshStandardMaterial color={top} roughness={0.8} side={THREE.DoubleSide} />
                </mesh>
              )}
            </group>
          )}
          {o === 'coat' && (
            <mesh position={[0, 0.78, 0]} scale={[1, 1, 0.85]} castShadow={cast}>
              <cylinderGeometry args={[0.19, 0.25, 0.46, 24, 1, true]} />
              <meshStandardMaterial color={top} roughness={0.8} side={THREE.DoubleSide} />
            </mesh>
          )}

          {/* torso: an oversized knit sweater with a ribbed hem and collar */}
          <mesh position={[0, 1.19, 0]} scale={[1, 1, 0.72]} castShadow={cast}>
            <capsuleGeometry args={[0.155, 0.29, 10, 22]} />
            {cloth(top, knit)}
          </mesh>
          {casual && (
            <>
              <mesh position={[0, 0.975, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 0.76, 1]}>
                <torusGeometry args={[0.15, 0.03, 10, 32]} />
                {cloth(cuff, maps.knit)}
              </mesh>
              <mesh position={[0, 1.415, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 0.82, 1]}>
                <torusGeometry args={[0.068, 0.018, 8, 24]} />
                {cloth(cuff, maps.knit)}
              </mesh>
            </>
          )}
          {o === 'suit' && [1.24, 1.14, 1.04].map((y) => (
            <mesh key={y} position={[0, y, 0.13]}>
              <sphereGeometry args={[0.011, 8, 6]} />
              <meshStandardMaterial color={config.accentColor} metalness={0.7} roughness={0.3} />
            </mesh>
          ))}
          {o === 'dress' && (
            <mesh position={[0, 0.98, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 0.8, 1]}>
              <torusGeometry args={[0.165, 0.016, 8, 32]} />
              <meshStandardMaterial color={config.accentColor} metalness={0.65} roughness={0.32} />
            </mesh>
          )}

          {/* arms: roomy sleeves with ribbed cuffs, small hands */}
          {([[-0.178, armL], [0.178, armR]] as const).map(([x, ref]) => (
            <group key={x} ref={ref} position={[x, 1.34, 0]}>
              <mesh position={[0, -0.02, 0]}>
                <sphereGeometry args={[0.06, 14, 12]} />
                {cloth(top, knit)}
              </mesh>
              <mesh position={[0, -0.26, 0]} castShadow={cast}>
                <capsuleGeometry args={[casual ? 0.058 : 0.05, 0.4, 6, 14]} />
                {cloth(top, knit)}
              </mesh>
              {casual && (
                <mesh position={[0, -0.5, 0]}>
                  <cylinderGeometry args={[0.046, 0.044, 0.06, 14]} />
                  {cloth(cuff, maps.knit)}
                </mesh>
              )}
              <mesh position={[0, -0.565, 0.005]} scale={[0.85, 1.1, 0.7]}>
                <sphereGeometry args={[0.042, 14, 12]} />
                <Toon color={config.skin} />
              </mesh>
            </group>
          ))}

          {/* neck and head */}
          <mesh position={[0, 1.44, 0]}>
            <cylinderGeometry args={[0.042, 0.048, 0.1, 14]} />
            <Toon color={config.skin} />
          </mesh>
          <group ref={head} position={[0, 1.47, 0]} scale={1.08}>
            <mesh position={[0, HC - 0.005, 0]} scale={[0.94, 1.08, 1]} castShadow={cast}>
              <sphereGeometry args={[HR, 36, 28]} />
              <Toon color={config.skin} />
            </mesh>
            {[-1, 1].map((s) => (
              <mesh key={s} position={[s * 0.13, HC - 0.005, 0.0]} scale={[0.45, 1, 0.8]}>
                <sphereGeometry args={[0.03, 12, 10]} />
                <Toon color={config.skin} />
              </mesh>
            ))}
            <group position={[0, HC - 0.14, 0]}>
              <Face config={config} motion={motion} />
            </group>
            <Hair config={config} />
          </group>
        </group>
        <Hearts motion={motion} />
      </group>
    </OutlineContext.Provider>
  );
}

/* ------------------------------------------------------- Blender characters */

/** Where the Blender-made GLB characters live (the standalone demo serves them relatively). */
type ModelKind = 'boy' | 'girl';
const MODEL_BASE = process.env.NEXT_PUBLIC_MODEL_BASE || '/models/';
const MODEL_EXT = process.env.NEXT_PUBLIC_MODEL_EXT || '.glb';
/** The standalone demo can ship the models inline (as data URLs) where binary files can't be served. */
const modelUrl = (kind: ModelKind) =>
  (typeof window !== 'undefined' && (window as unknown as { __MUSEUM_MODELS?: Record<string, string> }).__MUSEUM_MODELS?.[kind]) ||
  `${MODEL_BASE}${kind}${MODEL_EXT}`;
const BASE_HAIR: Record<ModelKind, string> = { boy: '#553420', girl: '#6B4029' };

/** Which hand-modelled character fits this config, if any. */
export function modelFor(c: AvatarConfig): ModelKind | null {
  if (c.outfit === 'sweater' && c.hairStyle === 'short') return 'boy';
  if (c.outfit === 'skirt' && (c.hairStyle === 'long' || c.hairStyle === 'bun')) return 'girl';
  return null;
}

const JOINTS = ['Torso', 'Head', 'ArmL', 'ArmR', 'ThighL', 'ThighR', 'ShinL', 'ShinR', 'Skirt'] as const;
type Joint = (typeof JOINTS)[number];

function useCharacter(kind: ModelKind, config: AvatarConfig, shadows: boolean) {
  const { scene } = useGLTF(modelUrl(kind));
  const maps = useClothMaps();
  return useMemo(() => {
    const root = scene.clone(true);
    const joints = {} as Record<Joint, THREE.Object3D | undefined>;
    for (const j of JOINTS) joints[j] = root.getObjectByName(j) ?? undefined;
    const ratio = (() => {
      const a = new THREE.Color(config.hair), b = new THREE.Color(BASE_HAIR[kind]);
      return new THREE.Color(Math.min(3, a.r / b.r), Math.min(3, a.g / b.g), Math.min(3, a.b / b.b));
    })();
    let face: THREE.Mesh | null = null;
    let faceClosed: THREE.Mesh | null = null;
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const src = mesh.material as THREE.MeshStandardMaterial;
      const name = src.name;
      // Plain matte materials (no sheen/specular extensions) keep it light on phones.
      const m = new THREE.MeshStandardMaterial({
        name, color: src.color.clone(), map: src.map, roughness: Math.max(0.55, src.roughness), metalness: 0,
        vertexColors: !!mesh.geometry.attributes.color, side: src.side, transparent: src.transparent,
      });
      switch (name) {
        case 'Sweater': m.color.set(config.outfitColor); m.map = maps.knit; m.roughness = 0.95; break;
        case 'Jeans': m.color.set(config.bottomColor).multiplyScalar(1.5); m.map = maps.denim; m.roughness = 0.95; break;
        case 'Skirt': m.color.set(config.bottomColor); m.roughness = 0.9; break;
        case 'Skin': m.color.set(config.skin); break;
        case 'Hair': m.color.copy(ratio); m.roughness = 0.6; break;
        case 'Scalp': m.color.set(config.hair).multiplyScalar(0.45); break;
        case 'Face': case 'FaceClosed':
          m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2;
          m.roughness = 0.65;
          break;
      }
      mesh.material = m;
      mesh.castShadow = shadows && name !== 'Face' && name !== 'FaceClosed';
      if (name === 'Face') face = mesh;
      if (name === 'FaceClosed') faceClosed = mesh;
    });
    if (faceClosed) (faceClosed as THREE.Mesh).visible = false;
    return { root, joints, face: face as THREE.Mesh | null, faceClosed: faceClosed as THREE.Mesh | null };
  }, [scene, kind, config.outfitColor, config.bottomColor, config.skin, config.hair, shadows, maps]);
}

/** The Blender-made anime character, driven by the same procedural poses as the primitive one. */
function ModelAvatar({ kind, config, motion, shadows = true }: Props & { kind: ModelKind }) {
  const { root, joints, face, faceClosed } = useCharacter(kind, config, shadows);
  const phase = useRef(0);
  const walk = useRef(0);
  const cur = useRef<Pose>(rest());
  const nextBlink = useRef(2 + Math.random() * 3);

  useFrame((state, rawDt) => {
    const m = motion.current;
    if (!m) return;
    const dt = Math.min(rawDt, 0.05);
    walk.current += ((m.moving && m.action === 'none' ? 1 : 0) - walk.current) * Math.min(1, dt * 8);
    phase.current += dt * (m.moving ? 7 * Math.max(0.6, m.speed / 3) : 0);
    const tgt = targetPose(m, phase.current, walk.current, state.clock.elapsedTime);
    const k = 1 - Math.exp(-dt * (m.action === 'none' ? 22 : 9));
    const c = cur.current;
    for (const key of POSE_KEYS) c[key] += (tgt[key] - c[key]) * k;
    c.spin = tgt.spin;
    const j = joints;
    j.ThighL?.rotation.set(c.thighL, 0, 0);
    j.ThighR?.rotation.set(c.thighR, 0, 0);
    j.ShinL?.rotation.set(c.kneeL, 0, 0);
    j.ShinR?.rotation.set(c.kneeR, 0, 0);
    j.ArmL?.rotation.set(c.armLx, 0, c.armLz);
    j.ArmR?.rotation.set(c.armRx, 0, c.armRz);
    if (j.Torso) { j.Torso.position.y = c.bodyY; j.Torso.rotation.set(c.lean, c.spin, c.sway); }
    j.Head?.rotation.set(c.headX, 0, c.headZ);
    const flare = 1 + (1 - c.skirt) * 0.35;
    j.Skirt?.scale.set(flare, c.skirt, flare);
    // blinking, and eyes closed for tender moments
    const t = state.clock.elapsedTime;
    if (t > nextBlink.current + 0.13) nextBlink.current = t + 2.5 + Math.random() * 3.5;
    const closed = EYES_CLOSED.includes(m.action) || t > nextBlink.current;
    if (face) face.visible = !closed;
    if (faceClosed) faceClosed.visible = closed;
  });

  return (
    <group scale={config.height}>
      <primitive object={root} />
      <Hearts motion={motion} />
    </group>
  );
}

/* ------------------------------------------- Higgsfield rigged characters */

/** The textured, rigged versions made with Higgsfield from the reference sheet. Their clothes are baked
 *  into the texture, so they are used for the signature look; other colours use the Blender models. */
const SIGNATURE: Record<ModelKind, { outfit: string; bottom: string }> = {
  boy: { outfit: '#5D7BA8', bottom: '#5F5E61' },
  girl: { outfit: '#D98A92', bottom: '#EEE5D2' },
};
const near = (a: string, b: string, tol = 0.16) => {
  const x = new THREE.Color(a), y = new THREE.Color(b);
  return Math.abs(x.r - y.r) + Math.abs(x.g - y.g) + Math.abs(x.b - y.b) < tol * 3;
};
export const isSignatureLook = (c: AvatarConfig, kind: ModelKind) => near(c.outfitColor, SIGNATURE[kind].outfit) && near(c.bottomColor, SIGNATURE[kind].bottom);
/** Rigged models ship once their files are in public/models (or inlined by the demo). */
const RIGGED_ENV = (process.env.NEXT_PUBLIC_RIGGED || 'boy').split(',').map((k) => k.trim());
const hasRig = (kind: ModelKind) => typeof window === 'undefined'
  ? false
  : (window as unknown as { __MUSEUM_MODELS?: Record<string, string> }).__MUSEUM_MODELS
    ? !!(window as unknown as { __MUSEUM_MODELS: Record<string, string> }).__MUSEUM_MODELS[`${kind}_rig`]
    : RIGGED_ENV.includes(kind);
const riggedUrl = (kind: ModelKind) =>
  (typeof window !== 'undefined' && (window as unknown as { __MUSEUM_MODELS?: Record<string, string> }).__MUSEUM_MODELS?.[`${kind}_rig`]) ||
  `${MODEL_BASE}${kind}_rig${MODEL_EXT}`;

type RigJoint = 'thighL' | 'thighR' | 'kneeL' | 'kneeR' | 'armL' | 'armR' | 'head' | 'neck' | 'spine';
interface Rig {
  root: THREE.Object3D;
  bones: Partial<Record<RigJoint, { bone: THREE.Bone; restWorld: THREE.Quaternion; parentRestInv: THREE.Quaternion; fix: THREE.Quaternion }>>;
}

/**
 * Prepares a cloned rig for procedural posing. Each joint's pose is given in character
 * space (like the jointed models), and turned into the bone's local rotation as
 *   local = parentRest⁻¹ · delta · rest
 * which keeps every bone's rest orientation and needs no knowledge of the rig's bone axes.
 */
function prepareRig(scene: THREE.Object3D, shadows: boolean): Rig {
  const root = cloneSkinned(scene);
  root.updateMatrixWorld(true);
  const rootInv = new THREE.Quaternion();
  root.getWorldQuaternion(rootInv).invert();
  const worldQ = (o: THREE.Object3D) => rootInv.clone().multiply(o.getWorldQuaternion(new THREE.Quaternion()));
  const worldP = (o: THREE.Object3D) => root.worldToLocal(o.getWorldPosition(new THREE.Vector3()));
  const byName = (n: string) => root.getObjectByName(n) as THREE.Bone | undefined;
  const bones: Rig['bones'] = {};
  const add = (j: RigJoint, b: THREE.Bone | undefined, fix = new THREE.Quaternion()) => {
    if (!b || !b.parent) return;
    bones[j] = { bone: b, restWorld: worldQ(b), parentRestInv: worldQ(b.parent).invert(), fix };
  };
  // Our "L" limb is the one on the -x side (the character's right).
  const side = (l: string, r: string) => {
    const a = byName(l), b = byName(r);
    if (!a || !b) return [a, b] as const;
    return worldP(a).x < worldP(b).x ? ([a, b] as const) : ([b, a] as const);
  };
  const [upL, upR] = side('LeftUpLeg', 'RightUpLeg');
  const [legL, legR] = side('LeftLeg', 'RightLeg');
  const [armL, armR] = side('LeftArm', 'RightArm');
  add('thighL', upL); add('thighR', upR); add('kneeL', legL); add('kneeR', legR);
  // The rig stands in an A-pose; turn each arm so it hangs straight down at rest.
  for (const [j, arm] of [['armL', armL], ['armR', armR]] as const) {
    const fore = arm?.children.find((c) => (c as THREE.Bone).isBone);
    if (!arm || !fore) continue;
    const dir = worldP(fore).sub(worldP(arm)).normalize();
    add(j, arm, new THREE.Quaternion().setFromUnitVectors(dir, new THREE.Vector3(0, -1, 0)));
  }
  add('head', byName('Head')); add('neck', byName('neck') ?? byName('Neck')); add('spine', byName('Spine02') ?? byName('Spine1'));
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = shadows;
    m.frustumCulled = false;   // skinned bounds don't follow the pose
    const src = m.material as THREE.MeshStandardMaterial;
    m.material = new THREE.MeshStandardMaterial({ map: src.map, color: '#ffffff', roughness: 0.8, metalness: 0 });
  });
  return { root, bones };
}

const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
function poseBone(rig: Rig, j: RigJoint, x: number, y: number, z: number) {
  const b = rig.bones[j];
  if (!b) return;
  _q.setFromEuler(_e.set(x, y, z));
  b.bone.quaternion.copy(b.parentRestInv).multiply(_q).multiply(b.fix).multiply(b.restWorld);
}

/** The Higgsfield character, driven by the same procedural poses as the others. */
function RiggedAvatar({ kind, config, motion, shadows = true }: Props & { kind: ModelKind }) {
  const { scene } = useGLTF(riggedUrl(kind));
  const rig = useMemo(() => prepareRig(scene, shadows), [scene, shadows]);
  const body = useRef<THREE.Group>(null);
  const phase = useRef(0);
  const walk = useRef(0);
  const cur = useRef<Pose>(rest());

  useFrame((state, rawDt) => {
    const m = motion.current;
    if (!m) return;
    const dt = Math.min(rawDt, 0.05);
    walk.current += ((m.moving && m.action === 'none' ? 1 : 0) - walk.current) * Math.min(1, dt * 8);
    phase.current += dt * (m.moving ? 7 * Math.max(0.6, m.speed / 3) : 0);
    const tgt = targetPose(m, phase.current, walk.current, state.clock.elapsedTime);
    const k = 1 - Math.exp(-dt * (m.action === 'none' ? 22 : 9));
    const c = cur.current;
    for (const key of POSE_KEYS) c[key] += (tgt[key] - c[key]) * k;
    c.spin = tgt.spin;
    poseBone(rig, 'thighL', c.thighL, 0, 0);
    poseBone(rig, 'thighR', c.thighR, 0, 0);
    poseBone(rig, 'kneeL', c.kneeL, 0, 0);
    poseBone(rig, 'kneeR', c.kneeR, 0, 0);
    poseBone(rig, 'armL', c.armLx, 0, c.armLz);
    poseBone(rig, 'armR', c.armRx, 0, c.armRz);
    poseBone(rig, 'head', c.headX * 0.7, 0, c.headZ * 0.7);
    poseBone(rig, 'neck', c.headX * 0.3, 0, c.headZ * 0.3);
    if (body.current) { body.current.position.y = c.bodyY; body.current.rotation.set(c.lean, c.spin, c.sway); }
  });

  return (
    <group scale={config.height}>
      <group ref={body}><primitive object={rig.root} /></group>
      <Hearts motion={motion} />
    </group>
  );
}

/** Falls back to the primitive character if a model fails to load. */
class ModelBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { console.warn('[avatar] model failed, using the simple character', e); }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

/**
 * A visitor's character. The default couple (sweater + short hair, skirt + long hair) use the
 * hand-modelled Blender characters; other looks use the primitive character, which also stands in
 * while a model downloads.
 */
export function Avatar(props: Props) {
  const kind = modelFor(props.config);
  if (!kind) return <PrimitiveAvatar {...props} />;
  const fallback = <PrimitiveAvatar {...props} />;
  const jointed = (
    <ModelBoundary fallback={fallback}>
      <Suspense fallback={fallback}>
        <ModelAvatar kind={kind} {...props} />
      </Suspense>
    </ModelBoundary>
  );
  if (!hasRig(kind) || !isSignatureLook(props.config, kind)) return jointed;
  return (
    <ModelBoundary fallback={jointed}>
      <Suspense fallback={jointed}>
        <RiggedAvatar kind={kind} {...props} />
      </Suspense>
    </ModelBoundary>
  );
}

if (typeof window !== 'undefined') {
  useGLTF.preload(modelUrl('boy'));
  useGLTF.preload(modelUrl('girl'));
  for (const k of ['boy', 'girl'] as const) if (hasRig(k)) useGLTF.preload(riggedUrl(k));
}
