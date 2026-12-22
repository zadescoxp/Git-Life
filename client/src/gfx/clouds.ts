import { createRng, type Rng } from '@commit-city/shared';
import { CanvasTexture, LinearFilter, RepeatWrapping } from 'three';

/** The strip of sky the painting covers, from the horizon up, in radians. */
export const CLOUD_TOP = 1.05;

/**
 * Paints a ring of big cumulus once at start-up. Red holds the tone (shade, middle, lit) and the
 * sky shader colours it, so the same clouds serve day and night.
 */
export function paintClouds(): CanvasTexture {
  const W = 4096;
  const H = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d')!;
  const rng = createRng(1984);
  const TONES = ['rgb(128,0,0)', 'rgb(255,0,0)'] as const;

  const disc = (x: number, y: number, r: number, tone: string) => {
    g.fillStyle = tone;
    for (const wrap of [-W, 0, W]) {
      if (x + wrap < -r || x + wrap > W + r) continue;
      g.beginPath();
      g.arc(x + wrap, y, r, 0, Math.PI * 2);
      g.fill();
    }
  };
  /**
   * A puff lit from up and to the left. `sun` runs from 0 on the cloud's dark side to 1 on its bright
   * side, so the whole cloud has one big shadow instead of every puff looking the same.
   */
  const puff = (x: number, y: number, r: number, sun: number) => {
    const tone = (k: number) => {
      const v = Math.round(Math.min(1, Math.max(0, sun * 0.95 + k)) * 5) * 51;
      return `rgb(${v},0,0)`;
    };
    disc(x, y, r, tone(-0.26));
    disc(x - r * 0.1, y - r * 0.12, r * 0.88, tone(0));
    disc(x - r * 0.24, y - r * 0.28, r * 0.62, tone(0.22));
  };

  const tower = (cx: number, base: number, width: number, height: number, r: Rng) => {
    const puffs: [number, number, number][] = [];
    const n = Math.round(width * height / 1500);
    // Two or three billowing columns that lean on each other.
    const columns = Array.from({ length: r.int(2, 4) }, (_, i) => ({ at: r.range(-0.32, 0.32), top: i === 0 ? 1 : r.range(0.4, 0.8), wide: r.range(0.2, 0.34) }));
    for (let i = 0; i < n; i++) {
      const c = r.pick(columns);
      const t = r.next() ** 1.25 * c.top;
      const spread = c.wide * (1.25 - t * 0.75) + Math.max(0, 0.2 - t) * 1.4;
      const x = cx + (c.at * (1 - t * 0.5) + (r.next() + r.next() - 1) * spread) * width;
      puffs.push([x, base - t * height, width * r.range(0.04, 0.15) * (1.15 - t * 0.35)]);
    }
    // Small puffs round the outline first, big smooth ones over the middle.
    puffs.sort((a, b) => a[1] - b[1]);
    for (const [x, y, s] of puffs) {
      const sun = 0.62 - ((x - cx) / width) * 1.15 + ((base - y) / height) * 0.45 - 0.2;
      for (let k = 0; k < 4; k++) {
        const a = r.range(Math.PI * 0.95, Math.PI * 2.05);
        const q = s * r.range(0.25, 0.5);
        puff(x + Math.cos(a) * s * 0.9, y + Math.sin(a) * s * 0.9, q, sun + 0.12);
      }
      puff(x, y, s, sun);
    }
    // Cut the bottom into flat strata, as summer clouds are.
    g.save();
    g.globalCompositeOperation = 'destination-out';
    for (const wrap of [-W, 0, W]) {
      g.fillRect(cx - width + wrap, base + 4, width * 2, height * 0.3);
      for (let k = 0; k < 7; k++) {
        const y = base - k * k * 1.6 - 2;
        g.fillRect(cx + r.range(-0.8, 0.4) * width + wrap, y, width * r.range(0.2, 0.5), r.range(1.5, 4));
      }
    }
    g.restore();
  };
  const streak = (cx: number, y: number, length: number) => {
    for (let i = 0; i < 6; i++) {
      g.fillStyle = TONES[rng.int(0, 1)]!;
      const l = length * rng.range(0.25, 1);
      const x = cx + rng.range(-0.4, 0.4) * length;
      for (const wrap of [-W, 0, W]) {
        g.beginPath();
        g.ellipse(x + wrap, y + i * 5 - 14, l / 2, rng.range(1.5, 4), 0, 0, Math.PI * 2);
        g.fill();
      }
    }
  };

  for (let i = 0; i < 26; i++) streak(rng.range(0, W), H - rng.range(90, 470), rng.range(120, 420));
  // A far bank along the horizon, then the giants in front of it.
  for (let i = 0; i < 24; i++) tower((i / 24) * W + rng.range(-50, 50), H - rng.range(46, 80), rng.range(130, 250), rng.range(60, 150), rng);
  const giants: [number, number, number][] = [[0.06, 520, 560], [0.2, 380, 330], [0.335, 560, 640], [0.47, 360, 300], [0.6, 600, 600], [0.735, 560, 720], [0.88, 420, 400]];
  for (const [at, width, height] of giants) tower(at * W, H - rng.range(70, 110), width, height, rng);

  const t = new CanvasTexture(canvas);
  t.wrapS = RepeatWrapping;
  t.minFilter = LinearFilter;
  t.magFilter = LinearFilter;
  t.generateMipmaps = false;
  return t;
}
