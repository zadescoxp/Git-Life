import { CHARACTER_IDS, type CharacterId } from '@commit-city/shared';
import { create } from 'zustand';

export type Quality = 'low' | 'medium' | 'high';

export type QualitySettings = {
  /** Upper limit on device pixels per CSS pixel. */
  maxDpr: number;
  msaa: number;
  shadowSize: number;
  shadowRange: number;
  snowflakes: number;
  /** Multiplies every level-of-detail distance. */
  distance: number;
  smoke: boolean;
};

export const QUALITY: Record<Quality, QualitySettings> = {
  low: { maxDpr: 1, msaa: 0, shadowSize: 1024, shadowRange: 26, snowflakes: 2500, distance: 0.5, smoke: false },
  medium: { maxDpr: 1.25, msaa: 2, shadowSize: 1536, shadowRange: 36, snowflakes: 6000, distance: 0.75, smoke: true },
  high: { maxDpr: 1.6, msaa: 4, shadowSize: 2048, shadowRange: 46, snowflakes: 12000, distance: 1, smoke: true },
};

const STORAGE_KEY = 'commit-city:settings';
export type HourName = 'day' | 'night';
type Saved = { quality: Quality; showStats: boolean; hour: HourName; character: CharacterId };

function isQuality(v: unknown): v is Quality {
  return v === 'low' || v === 'medium' || v === 'high';
}

function load(): Saved {
  const asked = new URLSearchParams(window.location.search).get('quality');
  let saved: Partial<Saved> = {};
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Saved>;
  } catch {
    // Storage can be blocked or hold something odd. Defaults are fine.
  }
  return {
    quality: isQuality(asked) ? asked : isQuality(saved.quality) ? saved.quality : guessQuality(),
    showStats: saved.showStats ?? true,
    hour: saved.hour === 'night' ? 'night' : 'day',
    character: CHARACTER_IDS.find((id) => id === saved.character) ?? 'zuno',
  };
}

/** Apple silicon and discrete GPUs start on high; everything else on medium. */
function guessQuality(): Quality {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return 'low';
    const name = String(gl.getParameter(gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    if (/swiftshader|llvmpipe|software/i.test(name)) return 'low';
    return /apple|nvidia|geforce|rtx|radeon (rx|pro)/i.test(name) ? 'high' : 'medium';
  } catch {
    return 'medium';
  }
}

export type NearbyHome = { address: string; title: string; detail: string } | null;

type UiState = Saved & {
  started: boolean;
  settingsOpen: boolean;
  street: string;
  nearby: NearbyHome;
  /** What you could do with your hands right now. */
  hint: string | null;
  /** The next sticker on the roll. */
  sticker: number;
  setQuality(quality: Quality): void;
  setShowStats(show: boolean): void;
  setHour(hour: HourName): void;
  toggleHour(): void;
  setCharacter(character: CharacterId): void;
  start(): void;
  toggleSettings(open?: boolean): void;
  setPlace(street: string, nearby: NearbyHome): void;
  setHands(hint: string | null, sticker: number): void;
};

export const useUi = create<UiState>((set, get) => {
  const save = () => {
    try {
      const { quality, showStats, hour, character } = get();
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ quality, showStats, hour, character }));
    } catch {
      // Not being able to remember settings shouldn't stop the game.
    }
  };
  return {
    ...load(),
    started: false,
    settingsOpen: false,
    street: 'Mainline Avenue',
    nearby: null,
    hint: null,
    sticker: 0,
    setQuality: (quality) => {
      set({ quality });
      save();
    },
    setShowStats: (showStats) => {
      set({ showStats });
      save();
    },
    setHour: (hour) => {
      set({ hour });
      save();
    },
    toggleHour: () => get().setHour(get().hour === 'day' ? 'night' : 'day'),
    setCharacter: (character) => {
      set({ character });
      save();
    },
    start: () => set({ started: true }),
    toggleSettings: (open) => set((s) => ({ settingsOpen: open ?? !s.settingsOpen })),
    setPlace: (street, nearby) => {
      const s = get();
      if (s.street !== street || s.nearby?.address !== nearby?.address) set({ street, nearby });
    },
    setHands: (hint, sticker) => {
      if (get().hint !== hint || get().sticker !== sticker) set({ hint, sticker });
    },
  };
});
