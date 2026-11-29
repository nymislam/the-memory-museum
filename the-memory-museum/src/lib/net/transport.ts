import { ACTION_KINDS, type ActionKind, type AvatarConfig } from '../types';
import { getSupabase } from '../supabase/client';

/** One player's replicated state. Sent ~12 times a second, interpolated on arrival. */
export interface PlayerState {
  id: string;
  name: string;
  avatar: AvatarConfig;
  x: number;
  y: number;
  z: number;
  ry: number;
  moving: boolean;
  room: number;
  action: ActionKind;
}

/** Where a couple activity takes place: the midpoint between two visitors and the line joining them. */
export interface Anchor { x: number; z: number; a: number }

/** Couple activities are proposed and accepted, never imposed on the other person. */
export interface ActEvent {
  type: 'invite' | 'accept' | 'decline' | 'cancel' | 'end';
  from: string;
  to: string;
  kind: ActionKind;
  anchor?: Anchor;
}

export type NetStatus = 'connecting' | 'connected' | 'reconnecting' | 'offline';

export interface TransportHandlers {
  onState: (state: PlayerState) => void;
  onLeave: (id: string) => void;
  onStatus: (status: NetStatus) => void;
  onEvent: (event: ActEvent) => void;
}

export interface Transport {
  send: (state: PlayerState) => void;
  sendEvent: (event: ActEvent) => void;
  close: () => void;
}

const validState = (s: unknown): s is PlayerState => {
  const p = s as PlayerState;
  if (!p || typeof p.id !== 'string' || p.id.length > 80 || ![p.x, p.y, p.z, p.ry].every(Number.isFinite) || typeof p.avatar !== 'object') return false;
  if (!ACTION_KINDS.includes(p.action)) p.action = 'none';
  return true;
};

const EVENT_TYPES = ['invite', 'accept', 'decline', 'cancel', 'end'];
const validEvent = (e: unknown): e is ActEvent => {
  const v = e as ActEvent;
  return !!v && EVENT_TYPES.includes(v.type) && typeof v.from === 'string' && typeof v.to === 'string'
    && v.from.length < 80 && v.to.length < 80 && ACTION_KINDS.includes(v.kind)
    && (v.anchor === undefined || [v.anchor.x, v.anchor.z, v.anchor.a].every(Number.isFinite));
};

/**
 * Real multiplayer across devices: a private Supabase Realtime channel per museum.
 * Realtime Authorization (see the SQL migration) only lets museum members join.
 */
export function createSupabaseTransport(museumId: string, selfId: string, h: TransportHandlers): Transport {
  const sb = getSupabase();
  h.onStatus('connecting');
  const channel = sb.channel(`museum:${museumId}`, {
    config: { private: true, broadcast: { self: false, ack: false }, presence: { key: selfId } },
  });
  channel
    .on('broadcast', { event: 'state' }, ({ payload }) => { if (validState(payload) && payload.id !== selfId) h.onState(payload); })
    .on('broadcast', { event: 'act' }, ({ payload }) => { if (validEvent(payload) && payload.to === selfId) h.onEvent(payload); })
    .on('presence', { event: 'leave' }, ({ key }) => { if (key !== selfId) h.onLeave(key); })
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') { h.onStatus('connected'); void channel.track({ at: Date.now() }); }
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') h.onStatus('reconnecting');
      else if (status === 'CLOSED') h.onStatus('offline');
    });
  return {
    send: (state) => { void channel.send({ type: 'broadcast', event: 'state', payload: state }); },
    sendEvent: (event) => { void channel.send({ type: 'broadcast', event: 'act', payload: event }); },
    close: () => { void sb.removeChannel(channel); },
  };
}

/**
 * Demo transport: links tabs of the same browser with BroadcastChannel, so the
 * two-visitor experience can be tried before a backend is connected.
 */
export function createLocalTransport(museumId: string, selfId: string, h: TransportHandlers): Transport {
  let bc: BroadcastChannel;
  try {
    bc = new BroadcastChannel(`memory-museum:${museumId}`);
  } catch {
    // Unsupported, or refused in a sandboxed frame: explore alone.
    h.onStatus('offline');
    return { send: () => {}, sendEvent: () => {}, close: () => {} };
  }
  bc.onmessage = (e) => {
    const msg = e.data as { type: string; state?: PlayerState; id?: string; event?: ActEvent };
    if (msg.type === 'state' && validState(msg.state) && msg.state.id !== selfId) h.onState(msg.state);
    if (msg.type === 'leave' && msg.id && msg.id !== selfId) h.onLeave(msg.id);
    if (msg.type === 'act' && validEvent(msg.event) && msg.event.to === selfId) h.onEvent(msg.event);
  };
  const leave = () => bc.postMessage({ type: 'leave', id: selfId });
  window.addEventListener('pagehide', leave);
  h.onStatus('connected');
  return {
    send: (state) => bc.postMessage({ type: 'state', state }),
    sendEvent: (event) => bc.postMessage({ type: 'act', event }),
    close: () => { leave(); window.removeEventListener('pagehide', leave); bc.close(); },
  };
}
