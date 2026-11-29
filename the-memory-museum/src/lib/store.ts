import { create } from 'zustand';
import type { ActionKind, AvatarConfig, MemoryData } from './types';
import type { ActEvent, Anchor, NetStatus, PlayerState } from './net/transport';
import type { PalaceLayout } from './palace/layout';

export interface PeerInfo { id: string; name: string; avatar: AvatarConfig; room: number }
export interface NearPartner { id: string; name: string; remote: boolean }
export interface Invite { peer: string; name: string; kind: ActionKind; anchor: Anchor; at: number }

interface ExperienceState {
  roomIndex: number;
  nearby: MemoryData | null;
  open: MemoryData | null;
  peers: Record<string, PeerInfo>;
  netStatus: NetStatus;
  onDais: boolean;
  quality: 'high' | 'low';
  localPartner: boolean;
  /** Someone close enough for a couple activity. */
  nearPartner: NearPartner | null;
  /** A free bench or chair is within reach. */
  nearSeat: boolean;
  myAction: ActionKind;
  /** A couple activity the other visitor proposed to me. */
  incoming: Invite | null;
  /** A couple activity I proposed and am waiting on. */
  outgoing: Invite | null;
  toast: string | null;
  /** In a solo visit, the partner's avatar walks alongside. */
  companionOn: boolean;
  set: (patch: Partial<ExperienceState>) => void;
  upsertPeer: (s: PlayerState) => void;
  removePeer: (id: string) => void;
  reset: () => void;
}

export const useExperience = create<ExperienceState>((set, get) => ({
  roomIndex: 0,
  nearby: null,
  open: null,
  peers: {},
  netStatus: 'offline',
  onDais: false,
  quality: 'high',
  localPartner: false,
  nearPartner: null,
  nearSeat: false,
  myAction: 'none',
  incoming: null,
  outgoing: null,
  toast: null,
  companionOn: true,
  set: (patch) => set(patch),
  upsertPeer: (s) => {
    const cur = get().peers[s.id];
    // Keep the avatar object stable unless it really changed, to avoid re-rendering.
    const avatar = cur && JSON.stringify(cur.avatar) === JSON.stringify(s.avatar) ? cur.avatar : s.avatar;
    if (cur && cur.room === s.room && cur.name === s.name && cur.avatar === avatar) return;
    set({ peers: { ...get().peers, [s.id]: { id: s.id, name: s.name, avatar, room: s.room } } });
  },
  removePeer: (id) => {
    if (!get().peers[id]) return;
    const peers = { ...get().peers };
    delete peers[id];
    set({ peers });
  },
  reset: () => set({
    roomIndex: 0, nearby: null, open: null, peers: {}, onDais: false, localPartner: false,
    nearPartner: null, nearSeat: false, myAction: 'none', incoming: null, outgoing: null, toast: null,
  }),
}));

/**
 * Per-frame data lives outside React so 60 fps updates never trigger a render.
 */
export interface PeerTarget { x: number; y: number; z: number; ry: number; moving: boolean; action: ActionKind; lastSeen: number }
export const peerTargets = new Map<string, PeerTarget>();

export const input = {
  keys: new Set<string>(),
  /** Joystick vector, x = strafe right, y = forward. */
  stick: { x: 0, y: 0 },
  yaw: 0,
  pitch: 0.22,
  interact: false,
};

/** Where an activity holds a character: a seat, or one side of a couple's anchor. */
export interface Pin {
  ax: number;
  az: number;
  a: number;
  /** -1 / +1: the two sides of a couple activity. 0: a seat. */
  side: -1 | 0 | 1;
  d: number;
  kind: ActionKind;
  /** Index into layout.seats, or -1. */
  seat: number;
}

/** Every character on this device (own, companion, test partner, remote peers). Pets follow these. */
export interface Actor {
  id: string;
  name: string;
  /** Avatar height multiplier. */
  h: number;
  x: number;
  y: number;
  z: number;
  ry: number;
  moving: boolean;
  action: ActionKind;
  actionStart: number;
  pin: Pin | null;
  /** The character this one is doing a couple activity with. */
  partner: string | null;
  /** Controlled by another device. */
  remote: boolean;
  /** Blocks other characters. The companion steps aside instead. */
  solid: boolean;
  returnX: number;
  returnZ: number;
}

export const actors = new Map<string, Actor>();

export function makeActor(a: Pick<Actor, 'id' | 'name' | 'h' | 'x' | 'z' | 'ry' | 'remote' | 'solid'>): Actor {
  return { ...a, y: 0, moving: false, action: 'none', actionStart: 0, pin: null, partner: null, returnX: a.x, returnZ: a.z };
}

/** The palace and the local visitor, for code that runs outside React components. */
export const world: { layout: PalaceLayout | null; selfId: string } = { layout: null, selfId: '' };

/** Sends couple-activity messages to the other device, when connected. */
export const net: { send?: (event: ActEvent) => void } = {};

// Exposed for automated browser tests and debugging in the console.
if (typeof window !== 'undefined') Object.assign(window as object, { __museumActors: actors, __museumStore: useExperience, __museumInput: input });
