type Vec = { x: number; y: number; z: number };
type Turn = Vec & { w: number };

export type Sticker = {
  /** Which picture. */
  art: number;
  x: number;
  y: number;
  z: number;
  /** The way the surface faces. */
  nx: number;
  ny: number;
  nz: number;
  spin: number;
  size: number;
  /** Stuck to something that moves. Position and normal are then relative to it. */
  prop?: number;
};

export const STICKER_COUNT = 16;
const LIMIT = 240;
const KEY = 'commit-casino:stickers';

function unturn(v: Vec, q: Turn): Vec {
  // Rotates by the inverse of q.
  const [ux, uy, uz] = [-q.x, -q.y, -q.z];
  const cx = uy * v.z - uz * v.y;
  const cy = uz * v.x - ux * v.z;
  const cz = ux * v.y - uy * v.x;
  return {
    x: v.x + 2 * (q.w * cx + uy * cz - uz * cy),
    y: v.y + 2 * (q.w * cy + uz * cx - ux * cz),
    z: v.z + 2 * (q.w * cz + ux * cy - uy * cx),
  };
}

/** Stickers on walls stay between visits, in this browser. Phase 4 moves them to the server. */
export class StickerBook {
  list: Sticker[] = [];
  version = 0;
  /** The next one on the roll. */
  next = 0;
  private own: Sticker[] = [];

  /** `preset` are the ones already in town. */
  open(preset: readonly Sticker[]) {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
      if (Array.isArray(saved)) this.own = saved.filter(isSticker).slice(-LIMIT);
    } catch {
      this.own = [];
    }
    this.next = this.own.length % STICKER_COUNT;
    this.list = [...preset, ...this.own];
    this.version += 1;
  }

  slap(at: { x: number; y: number; z: number; nx: number; ny: number; nz: number }, on: { id: number; p: Vec; q: Turn } | null) {
    const s: Sticker = { ...at, art: this.next, spin: (((this.next * 7) % 11) - 5) * 0.07, size: on ? 0.26 : 0.46 };
    if (on) {
      const p = unturn({ x: at.x - on.p.x, y: at.y - on.p.y, z: at.z - on.p.z }, on.q);
      const n = unturn({ x: at.nx, y: at.ny, z: at.nz }, on.q);
      Object.assign(s, { ...p, nx: n.x, ny: n.y, nz: n.z, prop: on.id });
    }
    this.next = (this.next + 1) % STICKER_COUNT;
    this.list.push(s);
    this.version += 1;
    if (on) return;
    this.own.push(s);
    if (this.own.length > LIMIT) {
      const gone = this.own.shift()!;
      this.list.splice(this.list.indexOf(gone), 1);
    }
    try {
      localStorage.setItem(KEY, JSON.stringify(this.own));
    } catch {
      // They still show for now.
    }
  }
}

function isSticker(v: unknown): v is Sticker {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  return ['art', 'x', 'y', 'z', 'nx', 'ny', 'nz', 'spin', 'size'].every((k) => Number.isFinite(o[k])) && (o.art as number) >= 0 && (o.art as number) < STICKER_COUNT;
}

export const stickers = new StickerBook();
