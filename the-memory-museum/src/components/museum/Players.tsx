'use client';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Billboard } from '@react-three/drei';
import * as THREE from 'three';
import {
  angleLerp, floorHeightAt, isBlocked, isCameraBlocked, roomIndexAt, PLAYER_RADIUS, type PalaceLayout,
} from '@/lib/palace/layout';
import type { Visitor } from '@/lib/types';
import type { PlayerState, Transport } from '@/lib/net/transport';
import { actors, input, makeActor, peerTargets, useExperience, type Actor, type PeerInfo } from '@/lib/store';
import {
  DURATION, SEAT_RANGE, applySit, applySolo, endAction, findFreeSeat, findPartner, pinPose, releaseActor,
} from '@/lib/actions';
import { Avatar, newMotion, type Motion } from './Avatar';
import { Label } from './Label';

const WALK = 2.9;
const STROLL_FAST = 4.4;
const CAM_DIST = 4.6;
const SEND_MS = 80;
const IDLE_SEND_MS = 600;

const SCHEMES = {
  wasd: { f: 'KeyW', b: 'KeyS', l: 'KeyA', r: 'KeyD' },
  arrows: { f: 'ArrowUp', b: 'ArrowDown', l: 'ArrowLeft', r: 'ArrowRight' },
} as const;

const round = (n: number) => Math.round(n * 1000) / 1000;

/** True when the step would walk into another solid character (but lets overlapping characters separate). */
function hitsBody(selfId: string, nx: number, nz: number, ox: number, oz: number) {
  const min = PLAYER_RADIUS * 2;
  for (const b of actors.values()) {
    if (b.id === selfId || !b.solid || b.partner === selfId) continue;
    const next = Math.hypot(b.x - nx, b.z - nz);
    if (next < min && next < Math.hypot(b.x - ox, b.z - oz)) return true;
  }
  return false;
}

/** Ends activities that have run their course. */
function expire(a: Actor, now: number) {
  if (a.action !== 'none' && DURATION[a.action] > 0 && now - a.actionStart > DURATION[a.action]) endAction(a.id);
}

/** Moves a pinned character smoothly into its activity position. */
function followPin(a: Actor, now: number, dt: number) {
  if (!a.pin) return;
  const t = pinPose(a.pin, now, a.actionStart);
  const k = 1 - Math.exp(-dt * 8);
  a.x += (t.x - a.x) * k;
  a.z += (t.z - a.z) * k;
  a.ry = angleLerp(a.ry, t.ry, k);
}

function syncMotion(motion: RefObject<Motion>, a: Actor) {
  const m = motion.current;
  if (!m) return;
  m.moving = a.moving;
  m.action = a.action;
  m.actionStart = a.actionStart;
  m.side = a.pin?.side ?? 0;
}

function NameTag({ name, height }: { name: string; height: number }) {
  return (
    <Billboard position={[0, 2.0 * height, 0]}>
      <Label lines={[{ text: name, size: 110, color: '#F3EBDD', weight: 600 }]} width={1.3} />
    </Billboard>
  );
}

/* ------------------------------------------------------------ local player */

interface LocalProps {
  layout: PalaceLayout;
  visitor: Visitor;
  spawn: [number, number];
  scheme: keyof typeof SCHEMES;
  /** The primary player owns the camera, the joystick, the HUD and the network. */
  primary: boolean;
  transport?: RefObject<Transport | null>;
  shadows: boolean;
}

export function LocalPlayer({ layout, visitor, spawn, scheme, primary, transport, shadows }: LocalProps) {
  const id = visitor.id;
  const group = useRef<THREE.Group>(null);
  const motion = useRef(newMotion());
  const lastSend = useRef(0);
  const tick = useRef(0);
  const camDist = useRef(CAM_DIST);
  const vel = useRef({ x: 0, z: 0 });
  const camPos = useRef<THREE.Vector3 | null>(null);
  const { camera, scene } = useThree();

  const frames = layout.frameSpots;
  const finalRoom = layout.rooms[layout.rooms.length - 1];

  useEffect(() => {
    actors.set(id, makeActor({ id, name: visitor.name, h: visitor.avatar.height, x: spawn[0], z: spawn[1], ry: Math.PI, remote: false, solid: true }));
    return () => releaseActor(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, spawn]);

  useFrame((_, rawDt) => {
    const a = actors.get(id);
    if (!a) return;
    a.name = visitor.name;
    a.h = visitor.avatar.height;
    const dt = Math.min(rawDt, 0.1);
    const now = performance.now();
    const keys = SCHEMES[scheme];
    const paused = primary && useExperience.getState().open !== null;
    expire(a, now);

    // --- intent -----------------------------------------------------------
    let f = 0, r = 0;
    if (!paused) {
      if (input.keys.has(keys.f)) f += 1;
      if (input.keys.has(keys.b)) f -= 1;
      if (input.keys.has(keys.r)) r += 1;
      if (input.keys.has(keys.l)) r -= 1;
      if (primary) { f += input.stick.y; r += input.stick.x; }
    }
    const mag = Math.hypot(f, r);
    const wantsMove = mag > 0.12;
    // Walking away ends any activity (and gets up from a seat).
    if (wantsMove && a.action !== 'none') endAction(id);

    let moving = false;
    const v = vel.current;
    if (a.pin) {
      followPin(a, now, dt);
      v.x = 0; v.z = 0;
    } else {
      // Ease into and out of the walk instead of starting and stopping dead.
      let tx = 0, tz = 0;
      if (wantsMove) {
        const scale = Math.min(1, mag) / mag;
        const yaw = input.yaw;
        const dx = (f * -Math.sin(yaw) + r * Math.cos(yaw)) * scale;
        const dz = (f * -Math.cos(yaw) - r * Math.sin(yaw)) * scale;
        const fast = primary && (input.keys.has('ShiftLeft') || input.keys.has('ShiftRight') || Math.hypot(input.stick.x, input.stick.y) > 0.95);
        const speed = fast ? STROLL_FAST : WALK;
        tx = dx * speed; tz = dz * speed;
        a.ry = angleLerp(a.ry, Math.atan2(dx, dz), Math.min(1, dt * 11));
      }
      const k = 1 - Math.exp(-dt * (wantsMove ? 9 : 12));
      v.x += (tx - v.x) * k;
      v.z += (tz - v.z) * k;
      const speedNow = Math.hypot(v.x, v.z);
      if (speedNow > 0.02) {
        // Slide along walls by moving one axis at a time. If a character is ever
        // caught inside something, let them walk out of it.
        const stuck = isBlocked(layout, a.x, a.z);
        const nx = a.x + v.x * dt;
        if (stuck || (!isBlocked(layout, nx, a.z) && !hitsBody(id, nx, a.z, a.x, a.z))) a.x = nx; else v.x *= 0.3;
        const nz = a.z + v.z * dt;
        if (stuck || (!isBlocked(layout, a.x, nz) && !hitsBody(id, a.x, nz, a.x, a.z))) a.z = nz; else v.z *= 0.3;
      } else { v.x = 0; v.z = 0; }
      moving = speedNow > 0.35;
      motion.current.speed = speedNow;
    }
    a.moving = moving;
    a.y += (floorHeightAt(layout, a.x, a.z) - a.y) * Math.min(1, dt * 12);
    syncMotion(motion, a);
    if (group.current) {
      group.current.position.set(a.x, a.y, a.z);
      group.current.rotation.y = a.ry;
    }
    if (!primary) return;

    // --- third-person camera, kept inside the walls ------------------------
    const head = a.y + (a.action === 'sit' ? 1.22 : 1.55) * visitor.avatar.height;
    const cp = Math.cos(input.pitch), sp = Math.sin(input.pitch);
    const ox = Math.sin(input.yaw) * cp, oz = Math.cos(input.yaw) * cp;
    let allowed = CAM_DIST;
    for (let i = 1; i <= 14; i++) {
      const t = (CAM_DIST * i) / 14;
      if (isCameraBlocked(layout, a.x + ox * t, head + 0.25 + sp * t, a.z + oz * t)) { allowed = Math.max(0.5, t - CAM_DIST / 14); break; }
    }
    camDist.current += (allowed - camDist.current) * Math.min(1, dt * (allowed < camDist.current ? 18 : 4));
    const d = camDist.current;
    // A softly damped follow camera.
    const target = new THREE.Vector3(a.x + ox * d, head + 0.25 + sp * d, a.z + oz * d);
    if (!camPos.current) camPos.current = target.clone();
    camPos.current.lerp(target, 1 - Math.exp(-dt * 14));
    camera.position.copy(camPos.current);
    camera.lookAt(a.x, head, a.z);

    // The shadow-casting light travels with the visitor so one small map covers the palace.
    const sun = scene.getObjectByName('sun') as THREE.DirectionalLight | undefined;
    if (sun) {
      sun.position.set(a.x + 3, 11, a.z + 5);
      sun.target.position.set(a.x, 0, a.z);
      sun.target.updateMatrixWorld();
    }

    // --- awareness: room, nearby frame, partner and seats -------------------
    tick.current++;
    const store = useExperience.getState();
    if (tick.current % 6 === 0) {
      const patch: Parameters<typeof store.set>[0] = {};
      const room = roomIndexAt(layout, a.x, a.z);
      if (room >= 0 && room !== store.roomIndex) patch.roomIndex = room;
      let best: (typeof frames)[number] | null = null;
      let bestD = 3.4;
      for (const fr of frames) {
        const dist = Math.hypot(fr.x - a.x, fr.z - a.z);
        if (dist < bestD) { bestD = dist; best = fr; }
      }
      const nearby = a.action === 'none' ? best?.memory ?? null : null;
      if (nearby?.id !== store.nearby?.id) patch.nearby = nearby;
      const onDais = Boolean(finalRoom?.dais) && a.y > 0.25;
      if (onDais !== store.onDais) patch.onDais = onDais;
      const partner = a.partner ? null : findPartner(id);
      if (partner?.id !== store.nearPartner?.id || partner?.name !== store.nearPartner?.name) patch.nearPartner = partner;
      const nearSeat = a.action === 'sit' || findFreeSeat(a.x, a.z, SEAT_RANGE) >= 0;
      if (nearSeat !== store.nearSeat) patch.nearSeat = nearSeat;
      if (a.action !== store.myAction) patch.myAction = a.action;
      if (Object.keys(patch).length) store.set(patch);
    }

    // --- replication --------------------------------------------------------
    const active = moving || a.pin !== null;
    if (transport?.current && now - lastSend.current > (active ? SEND_MS : IDLE_SEND_MS)) {
      lastSend.current = now;
      const state: PlayerState = {
        id, name: visitor.name, avatar: visitor.avatar,
        x: round(a.x), y: round(a.y), z: round(a.z), ry: round(a.ry),
        moving, room: Math.max(0, roomIndexAt(layout, a.x, a.z)), action: a.action,
      };
      transport.current.send(state);
    }
  });

  return (
    <group ref={group} position={[spawn[0], 0, spawn[1]]} rotation={[0, Math.PI, 0]}>
      <Avatar config={visitor.avatar} motion={motion} shadows={shadows} />
      {!primary && <NameTag name={visitor.name} height={visitor.avatar.height} />}
    </group>
  );
}

/* --------------------------------------------------------------- companion */

/**
 * For a solo visit: the partner's avatar walks beside the visitor, sits down
 * with them, joins their gestures, and dances, hugs or kisses when asked.
 */
export function Companion({ layout, visitor, ownerId, shadows }: { layout: PalaceLayout; visitor: Visitor; ownerId: string; shadows: boolean }) {
  const id = visitor.id;
  const group = useRef<THREE.Group>(null);
  const motion = useRef(newMotion());
  const stuck = useRef(0);

  useEffect(() => {
    const o = actors.get(ownerId);
    actors.set(id, makeActor({
      id, name: visitor.name, h: visitor.avatar.height,
      x: (o?.x ?? 0) + 1.1, z: (o?.z ?? 0) + 0.4, ry: o?.ry ?? Math.PI, remote: false, solid: false,
    }));
    return () => releaseActor(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, ownerId]);

  useFrame((_, rawDt) => {
    const a = actors.get(id);
    const o = actors.get(ownerId);
    if (!a || !o) return;
    a.name = visitor.name;
    const dt = Math.min(rawDt, 0.1);
    const now = performance.now();
    expire(a, now);

    // Join small gestures, and sit down nearby when the visitor sits.
    if (a.action === 'none' && (o.action === 'heart' || o.action === 'wave') && now - o.actionStart < 350) applySolo(id, o.action);
    if (o.action === 'sit' && a.action === 'none') {
      const seat = findFreeSeat(o.x, o.z, 3.5);
      if (seat >= 0) applySit(id, seat);
    } else if (a.action === 'sit' && o.action !== 'sit') {
      endAction(id);
    }

    let moving = false;
    if (a.pin) {
      followPin(a, now, dt);
    } else {
      const fx = Math.sin(o.ry), fz = Math.cos(o.ry), rx = Math.cos(o.ry), rz = -Math.sin(o.ry);
      let tx = o.x + rx * 0.85 - fx * 0.45;
      let tz = o.z + rz * 0.85 - fz * 0.45;
      if (isBlocked(layout, tx, tz)) { tx = o.x - fx * 0.9; tz = o.z - fz * 0.9; }
      const dx = tx - a.x, dz = tz - a.z;
      const dist = Math.hypot(dx, dz);
      if (Math.hypot(o.x - a.x, o.z - a.z) > 9 || stuck.current > 1.2) {
        if (!isBlocked(layout, tx, tz)) { a.x = tx; a.z = tz; } else { a.x = o.x; a.z = o.z; }
        stuck.current = 0;
      } else if (dist > 0.3) {
        moving = true;
        const speed = Math.min(STROLL_FAST, Math.max(1.2, dist * 2.4));
        motion.current.speed = speed;
        const step = Math.min(dist, speed * dt);
        const ox = a.x, oz = a.z;
        const inside = isBlocked(layout, a.x, a.z);
        const nx = a.x + (dx / dist) * step, nz = a.z + (dz / dist) * step;
        if (inside || !isBlocked(layout, nx, a.z)) a.x = nx;
        if (inside || !isBlocked(layout, a.x, nz)) a.z = nz;
        stuck.current = Math.hypot(a.x - ox, a.z - oz) < step * 0.3 ? stuck.current + dt : 0;
        a.ry = angleLerp(a.ry, Math.atan2(dx, dz), Math.min(1, dt * 8));
      } else {
        a.ry = angleLerp(a.ry, o.ry, Math.min(1, dt * 3));
      }
    }
    a.moving = moving;
    a.y += (floorHeightAt(layout, a.x, a.z) - a.y) * Math.min(1, dt * 12);
    syncMotion(motion, a);
    if (group.current) {
      group.current.position.set(a.x, a.y, a.z);
      group.current.rotation.y = a.ry;
    }
  });

  return (
    <group ref={group}>
      <Avatar config={visitor.avatar} motion={motion} shadows={shadows} />
      <NameTag name={visitor.name} height={visitor.avatar.height} />
    </group>
  );
}

/* ------------------------------------------------------------ remote peers */

const angleTo = angleLerp;

export function RemotePlayer({ peer, shadows }: { peer: PeerInfo; shadows: boolean }) {
  const group = useRef<THREE.Group>(null);
  const motion = useRef(newMotion());
  const started = useRef(false);
  const lastAction = useRef(motion.current.action);

  useEffect(() => {
    actors.set(peer.id, makeActor({ id: peer.id, name: peer.name, h: peer.avatar.height, x: 0, z: 0, ry: 0, remote: true, solid: true }));
    return () => releaseActor(peer.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peer.id]);

  useFrame((_, dt) => {
    const t = peerTargets.get(peer.id);
    const g = group.current;
    const a = actors.get(peer.id);
    if (!t || !g || !a) return;
    if (!started.current) {
      g.position.set(t.x, t.y, t.z);
      g.rotation.y = t.ry;
      started.current = true;
    }
    // Exponential smoothing toward the newest snapshot hides the 12 Hz send rate.
    const k = 1 - Math.exp(-dt * 11);
    const dx = t.x - g.position.x, dz = t.z - g.position.z;
    if (Math.hypot(dx, dz) > 6) g.position.set(t.x, t.y, t.z); // teleport after a long stall
    else { g.position.x += dx * k; g.position.z += dz * k; g.position.y += (t.y - g.position.y) * k; }
    g.rotation.y = angleTo(g.rotation.y, t.ry, k);

    if (t.action !== lastAction.current) { lastAction.current = t.action; motion.current.actionStart = performance.now(); }
    motion.current.action = t.action;
    motion.current.moving = t.action === 'none' && (t.moving || Math.hypot(dx, dz) > 0.08);
    a.name = peer.name;
    a.h = peer.avatar.height;
    a.x = g.position.x; a.y = g.position.y; a.z = g.position.z; a.ry = g.rotation.y;
    a.action = t.action;
    a.actionStart = motion.current.actionStart;
    a.moving = motion.current.moving;
  });

  return (
    <group ref={group}>
      <Avatar config={peer.avatar} motion={motion} shadows={shadows} />
      <NameTag name={peer.name} height={peer.avatar.height} />
    </group>
  );
}
