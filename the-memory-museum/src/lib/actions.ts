import { isBlocked } from './palace/layout';
import { actors, net, useExperience, world, type Actor } from './store';
import type { ActionKind } from './types';
import type { Anchor } from './net/transport';

/**
 * Activities. Solo ones (heart hands, wave, sit) just play; couple ones
 * (dance, hug, kiss) place both characters facing each other around a shared anchor.
 * With the companion or the test partner they start at once; with a real person on
 * another device they are proposed first and only start when accepted.
 */

export const isCouple = (k: ActionKind) => k === 'dance' || k === 'hug' || k === 'kiss';

/** Milliseconds an activity lasts. 0: until the visitor moves or presses again. */
export const DURATION: Record<ActionKind, number> = { none: 0, dance: 0, hug: 4500, kiss: 3800, heart: 3400, wave: 2600, sit: 0 };

/** How far apart the two characters stand. */
const DISTANCE: Partial<Record<ActionKind, number>> = { dance: 0.85, hug: 0.46, kiss: 0.38 };

export const COUPLE_RANGE = 2.6;
export const SEAT_RANGE = 1.5;

export function anchorBetween(a: Actor, b: Actor): Anchor {
  return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, a: Math.atan2(b.x - a.x, b.z - a.z) };
}

/** Where a pinned character should stand and face right now. Dancing couples turn slowly. */
export function pinPose(pin: NonNullable<Actor['pin']>, now: number, start: number) {
  let a = pin.a;
  if (pin.kind === 'dance') a += ((now - start) / 1000) * 0.7;
  if (pin.side === 0) return { x: pin.ax, z: pin.az, ry: a };
  const half = (pin.d / 2) * pin.side;
  return { x: pin.ax + Math.sin(a) * half, z: pin.az + Math.cos(a) * half, ry: pin.side < 0 ? a : a + Math.PI };
}

function clear(a: Actor) {
  a.action = 'none';
  a.pin = null;
  a.partner = null;
}

/** Gets up from a seat onto a free spot beside it. */
function standUp(a: Actor) {
  const pin = a.pin;
  clear(a);
  const layout = world.layout;
  if (!pin || pin.seat < 0 || !layout) return;
  const fx = Math.sin(pin.a), fz = Math.cos(pin.a);
  const options: [number, number][] = [[-fx, -fz], [fz, -fx], [-fz, fx], [fx, fz]];
  for (const [dx, dz] of options) {
    for (const r of [0.65, 0.95]) {
      const x = pin.ax + dx * r, z = pin.az + dz * r;
      if (!isBlocked(layout, x, z)) { a.x = x; a.z = z; return; }
    }
  }
  a.x = a.returnX;
  a.z = a.returnZ;
}

export function applyCouple(id: string, partnerId: string, kind: ActionKind, anchor: Anchor, side: -1 | 1) {
  const a = actors.get(id);
  if (!a) return;
  if (a.action === 'sit') standUp(a);
  a.action = kind;
  a.actionStart = performance.now();
  a.partner = partnerId;
  a.pin = { ax: anchor.x, az: anchor.z, a: anchor.a, side, d: DISTANCE[kind] ?? 0.6, kind, seat: -1 };
}

export function applySolo(id: string, kind: ActionKind) {
  const a = actors.get(id);
  if (!a) return;
  if (a.action === 'sit') standUp(a);
  clear(a);
  a.action = kind;
  a.actionStart = performance.now();
}

export function applySit(id: string, seat: number) {
  const a = actors.get(id);
  const s = world.layout?.seats[seat];
  if (!a || !s) return;
  a.returnX = a.x;
  a.returnZ = a.z;
  clear(a);
  a.action = 'sit';
  a.actionStart = performance.now();
  a.pin = { ax: s.x, az: s.z, a: s.ry, side: 0, d: 0, kind: 'sit', seat };
}

/** Ends this character's activity without telling anyone (used when the other side ended it). */
export function clearLocal(id: string) {
  const a = actors.get(id);
  if (!a) return;
  if (a.action === 'sit') standUp(a); else clear(a);
}

/** Ends an activity for this character and, for couple activities, for the partner too. */
export function endAction(id: string) {
  const a = actors.get(id);
  if (!a || a.action === 'none') return;
  const partnerId = a.partner;
  clearLocal(id);
  if (!partnerId) return;
  const p = actors.get(partnerId);
  if (p && !p.remote) { if (p.partner === id) clear(p); }
  else net.send?.({ type: 'end', from: id, to: partnerId, kind: 'none' });
}

/** Called when a character leaves the scene. */
export function releaseActor(id: string) {
  for (const a of actors.values()) if (a.partner === id && !a.remote) clear(a);
  actors.delete(id);
}

export function seatTaken(index: number): boolean {
  const s = world.layout?.seats[index];
  if (!s) return true;
  for (const a of actors.values()) {
    if (a.pin?.seat === index) return true;
    if (a.remote && a.action === 'sit' && Math.hypot(a.x - s.x, a.z - s.z) < 0.35) return true;
  }
  return false;
}

/** Nearest free seat within range, or -1. */
export function findFreeSeat(x: number, z: number, range: number): number {
  const seats = world.layout?.seats ?? [];
  let best = -1;
  let bestD = range;
  seats.forEach((s, i) => {
    const d = Math.hypot(s.x - x, s.z - z);
    if (d < bestD && !seatTaken(i)) { bestD = d; best = i; }
  });
  return best;
}

/** The nearest character who is close enough and not busy with someone else. */
export function findPartner(selfId: string): { id: string; name: string; remote: boolean } | null {
  const me = actors.get(selfId);
  if (!me) return null;
  let best: Actor | null = null;
  let bestD = COUPLE_RANGE;
  for (const a of actors.values()) {
    if (a.id === selfId || (a.partner && a.partner !== selfId)) continue;
    const d = Math.hypot(a.x - me.x, a.z - me.z);
    if (d < bestD) { bestD = d; best = a; }
  }
  return best ? { id: best.id, name: best.name, remote: best.remote } : null;
}

const NEED_PARTNER = 'Walk a little closer to each other first.';

/** Runs an activity for the local visitor. Returns a short hint when it cannot start. */
export function requestAction(kind: ActionKind): string | null {
  const me = actors.get(world.selfId);
  if (!me) return null;
  const store = useExperience.getState();

  if (kind === 'sit') {
    if (me.action === 'sit') { endAction(me.id); return null; }
    const seat = findFreeSeat(me.x, me.z, SEAT_RANGE);
    if (seat < 0) return 'Walk up to a bench or a chair to sit down.';
    if (me.action !== 'none') endAction(me.id);
    applySit(me.id, seat);
    return null;
  }
  if (me.action === kind) { endAction(me.id); return null; }
  if (!isCouple(kind)) {
    if (me.action !== 'none') endAction(me.id);
    applySolo(me.id, kind);
    return null;
  }

  const found = findPartner(me.id);
  if (!found) return NEED_PARTNER;
  const partner = actors.get(found.id);
  if (!partner) return NEED_PARTNER;
  if (me.action !== 'none') endAction(me.id);
  if (found.remote) {
    const anchor = anchorBetween(me, partner);
    net.send?.({ type: 'invite', from: me.id, to: partner.id, kind, anchor });
    store.set({ outgoing: { peer: partner.id, name: partner.name, kind, anchor, at: Date.now() } });
    return null;
  }
  if (partner.action !== 'none') endAction(partner.id);
  const anchor = anchorBetween(me, partner);
  applyCouple(me.id, partner.id, kind, anchor, -1);
  applyCouple(partner.id, me.id, kind, anchor, 1);
  return null;
}
