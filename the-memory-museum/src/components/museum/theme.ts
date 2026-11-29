import { BRONZE, GOLD, GOLD_SOFT, STONE, VELVET } from './materials';
import type { ThemeId } from '@/lib/types';

/** How each theme looks. The palace is warm gold and marble; Modern White is a bright, minimal gallery. */
export interface ThemeLook {
  id: ThemeId;
  background: string;
  fog: string;
  ambient: [string, number];
  hemi: [string, string, number];
  sun: string;
  env: { top: string; side: string; back: string; base: string };
  floor: string;
  /** Wall colour for a room; dark rooms (the final room) stay dark. */
  wall: (roomColor: string, dark: boolean) => string;
  sign: [string, string];      // [on light walls, on dark walls]
  title: [string, string];     // entrance names: [small text, large text]
  lamp: string;
}

export const THEME_LOOKS: Record<ThemeId, ThemeLook> = {
  palace: {
    id: 'palace', background: '#17130F', fog: '#241A12',
    ambient: ['#FFF1DC', 0.22], hemi: ['#FFF4E0', '#6A4E34', 0.3], sun: '#FFE9C7',
    env: { top: '#FFE2B0', side: '#FFF6E6', back: '#C6A36B', base: '#3a2c1e' },
    floor: '#e2d8c8',
    wall: (c) => c,
    sign: ['#8A6A3C', '#E6CFA0'], title: ['#8A6A3C', '#B08A52'],
    lamp: '#FFE6C4',
  },
  modern: {
    id: 'modern', background: '#CFCAC3', fog: '#E4E0DA',
    ambient: ['#FFFFFF', 0.5], hemi: ['#FFFFFF', '#B9B2A8', 0.55], sun: '#FFFFFF',
    env: { top: '#FFFFFF', side: '#F4F2EE', back: '#E8E4DE', base: '#D8D4CE' },
    floor: '#EFECE7',
    wall: (_c, dark) => (dark ? '#2E2D2B' : '#F6F4F0'),
    sign: ['#55514C', '#E9E5DF'], title: ['#77716A', '#3A3733'],
    lamp: '#FFF8EE',
  },
};

const PALACE_MATS = {
  GOLD: { color: '#C6A36B', metalness: 1, roughness: 0.28 },
  GOLD_SOFT: { color: '#B8935A', metalness: 0.9, roughness: 0.45 },
  BRONZE: { color: '#4A3525', metalness: 0.55, roughness: 0.5 },
  STONE: { color: '#F1E8D8', metalness: 0, roughness: 0.38 },
  VELVET: { color: '#6B1F2A', metalness: 0, roughness: 0.85 },
};
const MODERN_MATS: typeof PALACE_MATS = {
  GOLD: { color: '#2A2927', metalness: 0.1, roughness: 0.55 },     // slim black trims and frames
  GOLD_SOFT: { color: '#B48C64', metalness: 0, roughness: 0.6 },   // light oak
  BRONZE: { color: '#E2DED8', metalness: 0, roughness: 0.7 },      // pale skirting
  STONE: { color: '#FAF9F7', metalness: 0, roughness: 0.5 },       // white plinths and tops
  VELVET: { color: '#D9CFC2', metalness: 0, roughness: 0.9 },      // linen cushions
};

/**
 * The shared materials are single instances used across the scene, so a theme
 * simply re-tints them; only one museum is on screen at a time.
 */
export function applyTheme(id: ThemeId) {
  const mats = id === 'modern' ? MODERN_MATS : PALACE_MATS;
  const targets = { GOLD, GOLD_SOFT, BRONZE, STONE, VELVET };
  for (const k of Object.keys(targets) as (keyof typeof targets)[]) {
    const m = targets[k];
    m.color.set(mats[k].color);
    m.metalness = mats[k].metalness;
    m.roughness = mats[k].roughness;
  }
  return THEME_LOOKS[id];
}
