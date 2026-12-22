/** Little bursts the physics asks for and the renderer draws: snow clods, confetti, torn paper. */
export type Burst = {
  kind: 'snow' | 'confetti';
  x: number;
  y: number;
  z: number;
  /** Which way most of it flies. */
  dx: number;
  dy: number;
  dz: number;
  count: number;
  tint?: string;
};

export class Effects {
  private queue: Burst[] = [];

  add(burst: Burst) {
    if (this.queue.length < 40) this.queue.push(burst);
  }

  /** Hands over everything since the last call. */
  take(): Burst[] {
    if (this.queue.length === 0) return this.queue;
    const out = this.queue;
    this.queue = [];
    return out;
  }
}

export const effects = new Effects();
