import type { MemoryData, MuseumData, RoomData } from '../types';

/**
 * Turns database-driven room + memory records into palace geometry.
 * Nothing here knows about a particular couple: add a room or a memory in the
 * dashboard and the palace grows a gallery or a frame on the next load.
 *
 * Plan: a central spine runs from the Grand Entrance (at the origin, heading
 * towards -Z) to the Final Memory Room. Middle galleries take turns being a
 * spine gallery or a wing opening off its left or right wall, so with five
 * rooms the visitor crosses the First Memories Gallery and can turn left into
 * the Love Gallery, right into the Journey Gallery, or walk on to the end.
 *
 * Every room and corridor is built in its own local frame — interior
 * x ∈ [-width/2, width/2], z ∈ [-depth, 0], entered through the wall at z = 0 —
 * and placed in the palace by a transform (offset plus a quarter-turn).
 * Colliders, seats and frame positions are converted to world space here, so
 * movement code only ever sees world coordinates.
 */

export const WALL_T = 0.4;
export const CORRIDOR_LEN = 7;
export const CORRIDOR_W = 4.6;
export const CORRIDOR_H = 4.8;
export const DOOR_W = 3.2;
export const DOOR_H = 3.7;
export const FRAME_SPACING = 3.8;
export const FRAME_Y = 2.15;
export const PLAYER_RADIUS = 0.36;
/** Half-width of the wall kept clear around a side door (no frames). */
const SIDE_GAP = DOOR_W / 2 + 1.3;

export interface AABB {
  minX: number; maxX: number; minZ: number; maxZ: number;
  /** When set, only blocks points above this height (door lintels vs. the camera). */
  minY?: number;
  /** When set, the camera may pass above this height (furniture). Characters are always blocked. */
  maxY?: number;
}

/** Placement of a room or corridor: its local origin and its turn about the vertical axis. */
export interface Xform { px: number; pz: number; rot: number }

export interface FurnitureItem { type: 'bench' | 'table' | 'chair'; x: number; z: number; ry: number; len: number; width: number }

/** A place to sit, in world space. ry is the direction the sitter faces. */
export interface Seat { x: number; z: number; ry: number }

export interface HeightZone { minX: number; maxX: number; minZ: number; maxZ: number; height: number }

export interface FrameSlot {
  /** Local to the room. */
  position: [number, number, number];
  rotationY: number;
  maxW: number;
  maxH: number;
}

export interface PlacedMemory { memory: MemoryData; slot: FrameSlot }

/** A doorway in a side wall leading to a wing. */
export interface SideDoor { side: -1 | 1; z: number; to: number }

export interface RoomLayout {
  room: RoomData;
  index: number;
  width: number;
  depth: number;
  height: number;
  xf: Xform;
  /** Local: the entrance wall is at z = 0 and the far wall at z = -depth. */
  zFront: number;
  zBack: number;
  hasFrontDoor: boolean;
  hasBackDoor: boolean;
  sideDoors: SideDoor[];
  /** Room reached through the front door, and through the back door. */
  prev: number | null;
  next: number | null;
  columns: [number, number][];
  chandeliers: [number, number, number][];
  frames: PlacedMemory[];
  dais: { width: number; depth: number; steps: number; stepH: number } | null;
  /** The cinema screen on the final room's back wall (local space; y is its centre). */
  screen: { width: number; height: number; y: number; z: number } | null;
  /** World-space interior, for "which room am I in". */
  bounds: AABB;
}

export interface CorridorLayout { index: number; xf: Xform; len: number }

export interface PalaceLayout {
  rooms: RoomLayout[];
  corridors: CorridorLayout[];
  colliders: AABB[];
  heightZones: HeightZone[];
  bounds: AABB;
  spawns: [number, number][];
  furniture: FurnitureItem[];
  seats: Seat[];
  /** World positions of every frame, for "which memory is near me". */
  frameSpots: { memory: MemoryData; x: number; z: number }[];
}

const DAIS = { width: 9, depth: 4.2, steps: 3, stepH: 0.14, run: 0.55 };
/** Distance from the dais to the back of the cinema seating area. */
const CINEMA_VIEW = 6.5;

/* ------------------------------------------------------------- transforms */

const IDENTITY: Xform = { px: 0, pz: 0, rot: 0 };

export function toWorld(t: Xform, x: number, z: number): [number, number] {
  // Rotations are quarter-turns, so round away floating-point noise.
  const c = Math.round(Math.cos(t.rot)), s = Math.round(Math.sin(t.rot));
  return [t.px + x * c + z * s, t.pz - x * s + z * c];
}

function boxToWorld(t: Xform, b: AABB): AABB {
  const pts = [toWorld(t, b.minX, b.minZ), toWorld(t, b.maxX, b.minZ), toWorld(t, b.minX, b.maxZ), toWorld(t, b.maxX, b.maxZ)];
  return {
    minX: Math.min(...pts.map((p) => p[0])), maxX: Math.max(...pts.map((p) => p[0])),
    minZ: Math.min(...pts.map((p) => p[1])), maxZ: Math.max(...pts.map((p) => p[1])),
    minY: b.minY, maxY: b.maxY,
  };
}

/** World direction of a piece's local "forward" (-z). */
function forward(t: Xform): [number, number] {
  return [-Math.round(Math.sin(t.rot)), -Math.round(Math.cos(t.rot))];
}

/* --------------------------------------------------------------- the plan */

interface Plan { spine: number[]; wings: Map<number, { left?: number; right?: number }> }

function planPalace(n: number): Plan {
  const wings = new Map<number, { left?: number; right?: number }>();
  if (n <= 3) return { spine: Array.from({ length: n }, (_, i) => i), wings };
  const spine = [0];
  let i = 1;
  while (i <= n - 2) {
    const hub = i++;
    spine.push(hub);
    const w: { left?: number; right?: number } = {};
    if (i <= n - 2) w.left = i++;
    if (i <= n - 2) w.right = i++;
    wings.set(hub, w);
  }
  spine.push(n - 1);
  return { spine, wings };
}

/** Even positions for `count` items along one or more wall intervals ([start, end] with start > end). */
function distribute(intervals: [number, number][], count: number): { z: number; seg: number }[] {
  const lens = intervals.map(([a, b]) => Math.max(0, a - b));
  const total = lens.reduce((s, l) => s + l, 0);
  if (count <= 0) return [];
  // A wall too short to spread frames along still gets them, at its start.
  if (total <= 0) return Array.from({ length: count }, () => ({ z: intervals[0][0], seg: 0 }));
  const out: { z: number; seg: number }[] = [];
  const step = total / count;
  for (let k = 0; k < count; k++) {
    let d = (k + 0.5) * step;
    let seg = 0;
    while (seg < lens.length - 1 && d > lens[seg]) { d -= lens[seg]; seg++; }
    out.push({ z: intervals[seg][0] - d, seg });
  }
  return out;
}

/* ------------------------------------------------------------------ build */

export function buildPalaceLayout(museum: Pick<MuseumData, 'rooms' | 'memories'> & { theme?: MuseumData['theme'] }): PalaceLayout {
  /** The Modern White gallery has no columns. */
  const withColumns = museum.theme !== 'modern';
  const rooms = [...museum.rooms].sort((a, b) => a.position - b.position);
  const n = rooms.length;
  const plan = planPalace(n);

  const colliders: AABB[] = [];
  const heightZones: HeightZone[] = [];
  const corridors: CorridorLayout[] = [];
  const furniture: FurnitureItem[] = [];
  const seats: Seat[] = [];
  const frameSpots: PalaceLayout['frameSpots'] = [];
  const layouts: RoomLayout[] = new Array(n);

  // Who connects to whom.
  const prevOf = new Map<number, number>();
  const nextOf = new Map<number, number>();
  plan.spine.forEach((r, k) => {
    if (k > 0) prevOf.set(r, plan.spine[k - 1]);
    if (k < plan.spine.length - 1) nextOf.set(r, plan.spine[k + 1]);
  });
  for (const [hub, w] of plan.wings) {
    if (w.left !== undefined) prevOf.set(w.left, hub);
    if (w.right !== undefined) prevOf.set(w.right, hub);
  }
  const finalIndex = n > 1 ? n - 1 : -1;

  /** Builds one room in local space, then places it with `xf`. */
  const buildRoom = (index: number, xf: Xform): RoomLayout => {
    const room = rooms[index];
    const isFinal = index === finalIndex;
    const isWing = !plan.spine.includes(index);
    const deadEnd = isFinal || isWing;
    const wings = plan.wings.get(index);
    const doorSides: (-1 | 1)[] = [];
    if (wings?.left !== undefined) doorSides.push(-1);
    if (wings?.right !== undefined) doorSides.push(1);

    const memories = museum.memories.filter((m) => m.roomId === room.id).sort((a, b) => a.position - b.position);
    const width = clamp(room.width, 8, isWing ? 18 : 30);
    const height = clamp(room.height, 4.5, 12);
    const hw = width / 2;

    // Dead-end rooms hang their first memory on the far wall.
    // (the final room's back wall holds the cinema screen instead)
    const backSlots = deadEnd && !isFinal && memories.length > 0 ? 1 : 0;
    const perSide = Math.max(1, Math.ceil(Math.max(0, memories.length - backSlots) / 2));
    const reserved = isFinal ? DAIS.depth + CINEMA_VIEW : 0;
    const gap = doorSides.length ? SIDE_GAP * 2 : 0;
    const depth = Math.max(clamp(room.depth, 8, 60), 7 + reserved + gap + (perSide - 1) * FRAME_SPACING);
    const zFront = 0, zBack = -depth, zMid = -depth / 2;
    const doorZ = zMid;

    // --- frame slots along the side walls, leaving room for side doors -----
    const usableFront = zFront - 2.75;
    const usableBack = zBack + 2.75 + reserved;
    const sideSpots = (side: -1 | 1) => {
      const intervals: [number, number][] = doorSides.includes(side)
        ? [[usableFront, doorZ + SIDE_GAP], [doorZ - SIDE_GAP, usableBack]]
        : [[usableFront, usableBack]];
      return { intervals, spots: distribute(intervals, perSide) };
    };
    const left = sideSpots(-1);
    const right = sideSpots(1);
    const step = (sd: ReturnType<typeof sideSpots>) => {
      const total = sd.intervals.reduce((s, [a, b]) => s + Math.max(0, a - b), 0);
      return total / perSide;
    };
    const slotW = Math.min(2.5, Math.max(1.4, Math.min(step(left), step(right)) - 1.3));

    const slots: FrameSlot[] = [];
    if (backSlots) {
      const top = isFinal ? DAIS.steps * DAIS.stepH + 0.25 : 0;
      slots.push({ position: [0, FRAME_Y + top, zBack + 0.06], rotationY: 0, maxW: isFinal ? 3.2 : 2.8, maxH: isFinal ? 2.5 : 2.2 });
    }
    for (let k = 0; k < perSide; k++) {
      slots.push({ position: [-hw + 0.06, FRAME_Y, left.spots[k].z], rotationY: Math.PI / 2, maxW: slotW, maxH: 1.9 });
      slots.push({ position: [hw - 0.06, FRAME_Y, right.spots[k].z], rotationY: -Math.PI / 2, maxW: slotW, maxH: 1.9 });
    }
    const frames: PlacedMemory[] = memories.slice(0, slots.length).map((memory, i) => ({ memory, slot: slots[i] }));

    // --- local colliders ---------------------------------------------------
    const local: AABB[] = [];
    const columns: [number, number][] = [];
    for (const side of [-1, 1] as const) {
      const sd = side < 0 ? left : right;
      const zs = [zFront - 0.9, zBack + 0.9];
      for (let k = 0; k < sd.spots.length - 1; k++) {
        if (sd.spots[k].seg === sd.spots[k + 1].seg) zs.push((sd.spots[k].z + sd.spots[k + 1].z) / 2);
      }
      if (doorSides.includes(side)) zs.push(doorZ + DOOR_W / 2 + 0.6, doorZ - DOOR_W / 2 - 0.6);
      for (const z of withColumns ? zs : []) {
        const x = side * (hw - 0.55);
        columns.push([x, z]);
        local.push({ minX: x - 0.42, maxX: x + 0.42, minZ: z - 0.42, maxZ: z + 0.42 });
      }
    }
    // side walls (split around a side door)
    for (const side of [-1, 1] as const) {
      const x0 = side < 0 ? -hw - WALL_T : hw;
      const x1 = side < 0 ? -hw : hw + WALL_T;
      if (doorSides.includes(side)) {
        local.push({ minX: x0, maxX: x1, minZ: doorZ + DOOR_W / 2, maxZ: zFront + WALL_T });
        local.push({ minX: x0, maxX: x1, minZ: zBack - WALL_T, maxZ: doorZ - DOOR_W / 2 });
        local.push({ minX: x0, maxX: x1, minZ: doorZ - DOOR_W / 2, maxZ: doorZ + DOOR_W / 2, minY: DOOR_H - DOOR_W / 2 });
      } else {
        local.push({ minX: x0, maxX: x1, minZ: zBack - WALL_T, maxZ: zFront + WALL_T });
      }
    }
    const hasFrontDoor = index > 0;
    const hasBackDoor = nextOf.has(index);
    const crossWall = (zMin: number, open: boolean) => {
      if (!open) { local.push({ minX: -hw - WALL_T, maxX: hw + WALL_T, minZ: zMin, maxZ: zMin + WALL_T }); return; }
      local.push({ minX: -hw - WALL_T, maxX: -DOOR_W / 2, minZ: zMin, maxZ: zMin + WALL_T });
      local.push({ minX: DOOR_W / 2, maxX: hw + WALL_T, minZ: zMin, maxZ: zMin + WALL_T });
      local.push({ minX: -DOOR_W / 2, maxX: DOOR_W / 2, minZ: zMin, maxZ: zMin + WALL_T, minY: DOOR_H - DOOR_W / 2 });
    };
    crossWall(zFront, hasFrontDoor);
    crossWall(zBack - WALL_T, hasBackDoor);

    // --- chandeliers ----------------------------------------------------------
    const nCh = depth > 20 ? 2 : 1;
    const chandeliers: [number, number, number][] = [];
    for (let c = 0; c < nCh; c++) chandeliers.push([0, height - 0.5, zFront - (depth * (c + 1)) / (nCh + 1)]);

    // --- the dais (walkable ornamental steps) in the final room -------------
    let dais: RoomLayout['dais'] = null;
    if (isFinal) {
      const dw = Math.min(DAIS.width, width - 3);
      dais = { width: dw, depth: DAIS.depth, steps: DAIS.steps, stepH: DAIS.stepH };
      for (let s = 0; s < DAIS.steps; s++) {
        const zone = boxToWorld(xf, {
          minX: -dw / 2 + s * DAIS.run, maxX: dw / 2 - s * DAIS.run,
          minZ: zBack, maxZ: zBack + DAIS.depth - s * DAIS.run,
        });
        heightZones.push({ ...zone, height: (s + 1) * DAIS.stepH });
      }
    }

    // --- the cinema screen above the dais in the final room ---------------------
    let screen: RoomLayout['screen'] = null;
    if (isFinal) {
      const sw = Math.min(7.2, width - 3);
      const sh = Math.min(sw * 9 / 16, height - DAIS.steps * DAIS.stepH - 1.6);
      const bottom = DAIS.steps * DAIS.stepH + 0.75;
      screen = { width: sh * 16 / 9, height: sh, y: bottom + sh / 2, z: zBack + 0.1 };
    }

    // --- somewhere to sit -------------------------------------------------------
    const addBench = (x: number, z: number, len: number, face: -1 | 0 | 1) => {
      const w = face === 0 ? 0.8 : 0.55;
      const [wx, wz] = toWorld(xf, x, z);
      furniture.push({ type: 'bench', x: wx, z: wz, ry: xf.rot, len, width: w });
      local.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - len / 2, maxZ: z + len / 2, maxY: 0.6 });
      for (const dz of [-len / 4, len / 4]) {
        const list: [number, number, number][] = face === 0
          ? [[x + 0.2, z + dz, Math.PI / 2], [x - 0.2, z + dz, -Math.PI / 2]]
          : [[x + face * 0.04, z + dz, (face * Math.PI) / 2]];
        for (const [sx, sz, ry] of list) {
          const [px, pz] = toWorld(xf, sx, sz);
          seats.push({ x: px, z: pz, ry: ry + xf.rot });
        }
      }
    };
    /** A two-seat bench across the room, facing the back wall (the cinema screen). */
    const addLoveseat = (x: number, z: number) => {
      const len = 1.9, w = 0.62;
      const [wx, wz] = toWorld(xf, x, z);
      furniture.push({ type: 'bench', x: wx, z: wz, ry: xf.rot + Math.PI / 2, len, width: w });
      local.push({ minX: x - len / 2, maxX: x + len / 2, minZ: z - w / 2, maxZ: z + w / 2, maxY: 0.6 });
      for (const dx of [-0.45, 0.45]) {
        const [px, pz] = toWorld(xf, x + dx, z - 0.04);
        seats.push({ x: px, z: pz, ry: Math.PI + xf.rot });
      }
    };
    const addTable = (x: number, z: number) => {
      const [wx, wz] = toWorld(xf, x, z);
      furniture.push({ type: 'table', x: wx, z: wz, ry: xf.rot, len: 1, width: 1 });
      local.push({ minX: x - 0.5, maxX: x + 0.5, minZ: z - 0.5, maxZ: z + 0.5, maxY: 0.95 });
      for (const s of [-1, 1]) {
        const cx = x + s * 0.85;
        const ry = (-s * Math.PI) / 2;
        const [px, pz] = toWorld(xf, cx, z);
        furniture.push({ type: 'chair', x: px, z: pz, ry: ry + xf.rot, len: 0.5, width: 0.5 });
        local.push({ minX: cx - 0.26, maxX: cx + 0.26, minZ: z - 0.26, maxZ: z + 0.26, maxY: 1.05 });
        const [qx, qz] = toWorld(xf, cx - s * 0.03, z);
        seats.push({ x: qx, z: qz, ry: ry + xf.rot });
      }
    };
    if (index === 0 && n > 1) {
      for (const side of [-1, 1] as const) addBench(side * (hw - 2.1), zMid, 2.2, (-side) as -1 | 1);
    } else if (isFinal) {
      addLoveseat(0, zBack + DAIS.depth + CINEMA_VIEW - 1.2);
    } else if (doorSides.length) {
      // keep the crossing between the side doors clear
      addBench(0, Math.max(zMid + SIDE_GAP + 1.5, -depth / 4), 2.4, 0);
    } else if (index > 0) {
      if (room.kind === 'love') addTable(0, zMid);
      else addBench(0, zMid, 2.4, 0);
    }

    for (const c of local) colliders.push(boxToWorld(xf, c));
    for (const f of frames) {
      const [x, z] = toWorld(xf, f.slot.position[0], f.slot.position[2]);
      frameSpots.push({ memory: f.memory, x, z });
    }

    const sideDoors: SideDoor[] = [];
    if (wings?.left !== undefined) sideDoors.push({ side: -1, z: doorZ, to: wings.left });
    if (wings?.right !== undefined) sideDoors.push({ side: 1, z: doorZ, to: wings.right });

    return {
      room, index, width, depth, height, xf, zFront, zBack, hasFrontDoor, hasBackDoor, sideDoors,
      prev: prevOf.get(index) ?? null, next: nextOf.get(index) ?? null,
      columns, chandeliers, frames, dais, screen,
      bounds: boxToWorld(xf, { minX: -hw, maxX: hw, minZ: zBack, maxZ: zFront }),
    };
  };

  /** A corridor running from `xf` along its local -z for `len` metres. */
  const addCorridor = (index: number, xf: Xform, len: number) => {
    corridors.push({ index, xf, len });
    const cw = CORRIDOR_W / 2;
    colliders.push(boxToWorld(xf, { minX: -cw - WALL_T, maxX: -cw, minZ: -len, maxZ: 0 }));
    colliders.push(boxToWorld(xf, { minX: cw, maxX: cw + WALL_T, minZ: -len, maxZ: 0 }));
  };
  const corridorLen = CORRIDOR_LEN - 2 * WALL_T;

  // --- the spine ----------------------------------------------------------------
  let cursor = 0;
  plan.spine.forEach((index, k) => {
    const xf: Xform = { px: 0, pz: cursor, rot: 0 };
    const r = buildRoom(index, xf);
    layouts[index] = r;
    if (k < plan.spine.length - 1) {
      addCorridor(index, { px: 0, pz: cursor - r.depth - WALL_T, rot: 0 }, corridorLen);
      cursor -= r.depth + CORRIDOR_LEN;
    }
  });

  // --- wings, through the side walls of spine galleries -------------------------
  for (const [hub, w] of plan.wings) {
    const h = layouts[hub];
    for (const [side, wingIndex] of [[-1, w.left], [1, w.right]] as const) {
      if (wingIndex === undefined) continue;
      const [ox, oz] = toWorld(h.xf, side * (h.width / 2 + WALL_T), -h.depth / 2);
      const rot = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      const cxf: Xform = { px: ox, pz: oz, rot };
      addCorridor(hub, cxf, corridorLen);
      const [fx, fz] = forward(cxf);
      layouts[wingIndex] = buildRoom(wingIndex, { px: ox + fx * (corridorLen + WALL_T), pz: oz + fz * (corridorLen + WALL_T), rot });
    }
  }

  // --- overall floor bounds ----------------------------------------------------
  const boxes = [
    ...layouts.map((r) => r.bounds),
    ...corridors.map((c) => boxToWorld(c.xf, { minX: -CORRIDOR_W / 2, maxX: CORRIDOR_W / 2, minZ: -c.len, maxZ: 0 })),
  ];
  const bounds: AABB = boxes.length
    ? {
      minX: Math.min(...boxes.map((b) => b.minX)) - 1, maxX: Math.max(...boxes.map((b) => b.maxX)) + 1,
      minZ: Math.min(...boxes.map((b) => b.minZ)) - 1, maxZ: Math.max(...boxes.map((b) => b.maxZ)) + 1,
    }
    : { minX: -10, maxX: 10, minZ: -10, maxZ: 1 };

  return {
    rooms: layouts,
    corridors,
    colliders,
    heightZones,
    bounds,
    spawns: roomSpawnPoints(layouts[0]?.xf ?? IDENTITY),
    furniture,
    seats,
    frameSpots,
  };
}

function roomSpawnPoints(xf: Xform): [number, number][] {
  return [toWorld(xf, -0.9, -5.5), toWorld(xf, 0.9, -5.5)];
}

/** Two spawn points just inside a room's entrance, and the camera yaw that looks into it. */
export function roomSpawn(layout: PalaceLayout, index: number): { points: [number, number][]; yaw: number } | null {
  const r = layout.rooms[index];
  if (!r) return null;
  return { points: roomSpawnPoints(r.xf), yaw: r.xf.rot };
}

function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));
}

/** Index of the room containing the point, or -1 when in a corridor. */
export function roomIndexAt(layout: PalaceLayout, x: number, z: number): number {
  const m = WALL_T;
  for (const r of layout.rooms) {
    const b = r.bounds;
    if (x >= b.minX - m && x <= b.maxX + m && z >= b.minZ - m && z <= b.maxZ + m) return r.index;
  }
  return -1;
}

export function ceilingAt(layout: PalaceLayout, x: number, z: number): number {
  const i = roomIndexAt(layout, x, z);
  return i >= 0 ? layout.rooms[i].height : CORRIDOR_H;
}

export function floorHeightAt(layout: PalaceLayout, x: number, z: number): number {
  let h = 0;
  for (const zone of layout.heightZones) {
    if (x >= zone.minX && x <= zone.maxX && z >= zone.minZ && z <= zone.maxZ) h = Math.max(h, zone.height);
  }
  return h;
}

/** Circle-vs-walls test used by the player controller. */
export function isBlocked(layout: PalaceLayout, x: number, z: number, radius = PLAYER_RADIUS): boolean {
  for (const c of layout.colliders) {
    if (c.minY !== undefined) continue;
    if (x > c.minX - radius && x < c.maxX + radius && z > c.minZ - radius && z < c.maxZ + radius) return true;
  }
  return false;
}

/** Point test used to keep the camera inside the architecture. */
export function isCameraBlocked(layout: PalaceLayout, x: number, y: number, z: number): boolean {
  const m = 0.25;
  for (const c of layout.colliders) {
    if (c.minY !== undefined && y < c.minY - m) continue;
    if (c.maxY !== undefined && y > c.maxY + m) continue;
    if (x > c.minX - m && x < c.maxX + m && z > c.minZ - m && z < c.maxZ + m) return true;
  }
  return y > ceilingAt(layout, x, z) - 0.35;
}

/** Interpolates between two angles along the shortest way round. */
export function angleLerp(a: number, b: number, t: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
