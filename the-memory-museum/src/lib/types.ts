/** Shared domain types. The 3D layer only ever sees these — never raw database rows. */

export type RoomKind = 'entrance' | 'first_memories' | 'love' | 'journey' | 'final' | 'custom';
export type PlanId = 'free' | 'starter' | 'premium' | 'luxury' | 'custom';
export type PetKind = 'cat' | 'dog' | 'rabbit' | 'parrot' | 'fox';
/** Things a visitor can do. dance, hug and kiss are done together with the partner. */
export type ActionKind = 'none' | 'dance' | 'hug' | 'kiss' | 'heart' | 'wave' | 'sit';
export const ACTION_KINDS: ActionKind[] = ['none', 'dance', 'hug', 'kiss', 'heart', 'wave', 'sit'];
export type MuseumStatus = 'draft' | 'published';
/** Visual style of the museum: the gold palace, or a bright minimal gallery. */
export type ThemeId = 'palace' | 'modern';

export interface AvatarConfig {
  skin: string;
  hair: string;
  hairStyle: 'short' | 'long' | 'bun' | 'covered' | 'none';
  /** sweater: knit sweater and wide jeans · skirt: knit sweater and long pleated skirt */
  outfit: 'sweater' | 'skirt' | 'suit' | 'dress' | 'coat';
  outfitColor: string;
  /** Trousers or skirt. */
  bottomColor: string;
  accentColor: string;
  /** Height multiplier, 0.9 – 1.1 */
  height: number;
  /** Companion animal. Which kinds are available depends on the package. */
  pet: PetKind | 'none';
  petColor: string;
}

export interface RoomData {
  id: string;
  kind: RoomKind;
  title: string;
  subtitle: string;
  position: number;
  width: number;
  depth: number;
  height: number;
  wallColor: string;
}

export interface MemoryData {
  id: string;
  roomId: string;
  title: string;
  caption: string;
  message: string;
  date: string | null;
  position: number;
  kind: 'photo' | 'video';
  /** Short-lived signed URL (or a demo data URL). Never a public bucket URL. */
  imageUrl: string | null;
  videoUrl: string | null;
  width: number;
  height: number;
}

export interface MuseumData {
  id: string;
  slug: string;
  name: string;
  status: MuseumStatus;
  plan: PlanId;
  partnerOne: string;
  partnerTwo: string;
  anniversary: string | null;
  welcomeMessage: string;
  finalMessage: string;
  musicUrl: string | null;
  musicVolume: number;
  theme: ThemeId;
  rooms: RoomData[];
  memories: MemoryData[];
}

export interface Visitor {
  id: string;
  name: string;
  avatar: AvatarConfig;
}

export const DEFAULT_AVATAR: AvatarConfig = {
  skin: '#F3CEAE',
  hair: '#2B1D14',
  hairStyle: 'short',
  outfit: 'sweater',
  outfitColor: '#5B78A6',
  bottomColor: '#5E5E62',
  accentColor: '#C6A36B',
  height: 1,
  pet: 'none',
  petColor: '#C8975A',
};
