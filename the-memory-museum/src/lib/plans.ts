import type { AvatarConfig, PetKind, PlanId, ThemeId } from './types';

/** Proposed packages. Prices are initial proposals to validate before launch. */
export const CURRENCY = '$';

export interface Plan {
  id: PlanId;
  name: string;
  price: string;
  tagline: string;
  maxPhotos: number;
  maxRooms: number;
  /** Video memories can be uploaded. */
  video: boolean;
  /** Background music can be uploaded. */
  music: boolean;
  /** Pets the couple can bring along. */
  pets: PetKind[];
  /** Visitors are invited to buy a $2 coffee when they leave. */
  coffeePrompt: boolean;
  /** Museum styles the package includes; the first is the default. */
  themes: ThemeId[];
  features: string[];
}

export const ALL_PETS: PetKind[] = ['cat', 'dog', 'rabbit', 'parrot', 'fox'];
export const PET_LABEL: Record<PetKind, string> = { cat: 'Cat', dog: 'Dog', rabbit: 'Rabbit', parrot: 'Parrot', fox: 'Fox' };

export const PLANS: Plan[] = [
  {
    id: 'free', name: 'Free Museum', price: 'Free', tagline: 'Try it together',
    maxPhotos: 5, maxRooms: 2, video: false, music: false, pets: [], coffeePrompt: true, themes: ['modern'],
    features: ['Modern White gallery', 'Entrance and cinema room', 'Up to 5 photographs', 'Dance, hug, kiss and sit together', 'Visit together, or with your partner’s avatar'],
  },
  {
    id: 'starter', name: 'Starter Museum', price: `${CURRENCY}5`, tagline: 'A first private gallery',
    maxPhotos: 20, maxRooms: 3, video: false, music: false, pets: ['cat', 'dog'], coffeePrompt: false, themes: ['modern'],
    features: ['Modern White gallery, three rooms', 'Up to 20 photographs', 'A cat or a dog at your side', 'Personal messages on every memory'],
  },
  {
    id: 'premium', name: 'Premium Museum', price: `${CURRENCY}9`, tagline: 'The full palace experience',
    maxPhotos: 60, maxRooms: 5, video: true, music: true, pets: ['cat', 'dog', 'rabbit'], coffeePrompt: false, themes: ['palace', 'modern'],
    features: ['The gold palace or Modern White', 'All five galleries', 'Up to 60 photographs', 'Video memories', 'Background music', 'Cat, dog or rabbit'],
  },
  {
    id: 'luxury', name: 'Luxury Museum', price: `${CURRENCY}19`, tagline: 'Every detail, considered',
    maxPhotos: 150, maxRooms: 8, video: true, music: true, pets: ['cat', 'dog', 'rabbit', 'parrot'], coffeePrompt: false, themes: ['palace', 'modern'],
    features: ['Up to 8 rooms', 'Up to 150 photographs and videos', 'A parrot that perches on your shoulder', 'Everything in Premium'],
  },
  {
    id: 'custom', name: 'Custom Museum', price: `${CURRENCY}39+`, tagline: 'Designed for one couple only',
    maxPhotos: 500, maxRooms: 16, video: true, music: true, pets: ALL_PETS, coffeePrompt: false, themes: ['palace', 'modern'],
    features: ['Bespoke museum design', 'Every pet, including the fox', 'Advanced character customisation', 'Made with you by LAUGNA DIGITALE'],
  },
];

export const planById = (id: PlanId): Plan => PLANS.find((p) => p.id === id) ?? PLANS[0];

/** Name of the cheapest package that includes a pet. */
export const petPlanName = (k: PetKind) => PLANS.find((p) => p.pets.includes(k))?.name ?? 'Custom Museum';

/** Removes a pet the museum's package does not include. */
export function sanitizeAvatar(avatar: AvatarConfig, plan: PlanId): AvatarConfig {
  return avatar.pet !== 'none' && planById(plan).pets.includes(avatar.pet) ? avatar : { ...avatar, pet: 'none' };
}

export const THEME_LABEL: Record<ThemeId, string> = { palace: 'Royal Palace', modern: 'Modern White' };

/** The museum's style, limited to what its package includes. */
export const themeFor = (theme: ThemeId | null | undefined, plan: PlanId): ThemeId => {
  const allowed = planById(plan).themes;
  return theme && allowed.includes(theme) ? theme : allowed[0];
};
