import { BufferAttribute, BufferGeometry, Color } from 'three';

export type V3 = [number, number, number];
/** Bone index and share. The shares are normalised, and only the four largest are kept. */
export type Weights = [number, number][];

export type Finish = {
  /** Light given off, for piping and emblems. */
  glow?: number;
  /** 0 matte cloth, 1 polished leather or metal. */
  gloss?: number;
};

type Point = { p: V3; color?: Color; uv?: [number, number]; face?: number };

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
export const smooth = (a: number, b: number, t: number) => {
  const k = clamp01((t - a) / (b - a));
  return k * k * (3 - 2 * k);
};
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Smooth curve through [position, value] stops. */
export function curve(stops: readonly (readonly [number, number])[], t: number): number {
  if (t <= stops[0]![0]) return stops[0]![1];
  const last = stops[stops.length - 1]!;
  if (t >= last[0]) return last[1];
  let i = 0;
  while (stops[i + 1]![0] < t) i++;
  const [x0, y0] = stops[Math.max(0, i - 1)]!;
  const [x1, y1] = stops[i]!;
  const [x2, y2] = stops[i + 1]!;
  const [x3, y3] = stops[Math.min(stops.length - 1, i + 2)]!;
  const m1 = x2 === x0 ? 0 : (y2 - y0) / (x2 - x0);
  const m2 = x3 === x1 ? 0 : (y3 - y1) / (x3 - x1);
  const h = x2 - x1;
  const s = (t - x1) / h;
  return (
    (2 * s ** 3 - 3 * s ** 2 + 1) * y1 + (s ** 3 - 2 * s ** 2 + s) * h * m1 +
    (-2 * s ** 3 + 3 * s ** 2) * y2 + (s ** 3 - s ** 2) * h * m2
  );
}

/** Weights that hand over from one bone to the next along a line. */
export function handover(stops: readonly (readonly [number, number])[], t: number): Weights {
  if (t <= stops[0]![0]) return [[stops[0]![1], 1]];
  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, b0] = stops[i]!;
    const [t1, b1] = stops[i + 1]!;
    if (t > t1) continue;
    const k = smooth(t0, t1, t);
    return b0 === b1 ? [[b0, 1]] : [[b0, 1 - k], [b1, k]];
  }
  return [[stops[stops.length - 1]![1], 1]];
}

/**
 * Collects smooth skinned surfaces. Every part is a function of (u, v), so lower detail levels come
 * from sampling the same function more coarsely.
 */
export class SkinBuilder {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private uv: number[] = [];
  private mat: number[] = [];
  private bone: number[] = [];
  private weight: number[] = [];
  private index: number[] = [];

  /** `detail` scales every surface's divisions: 1 up close, less further away. */
  constructor(readonly detail: number) {}

  divisions(n: number, least = 3) {
    return Math.max(least, Math.round(n * this.detail));
  }

  /**
   * `closed` joins the u edges into a tube. Tubes turn themselves the right way out; open sheets
   * face du x dv, or the other way with `flip`.
   */
  surface(
    o: { nu: number; nv: number; closed?: boolean; flip?: boolean; caps?: boolean; minU?: number; minV?: number; color: string | Color } & Finish,
    at: (u: number, v: number) => V3 | Point,
    weigh: (p: V3, u: number, v: number) => Weights,
  ) {
    const nu = this.divisions(o.nu, o.minU ?? (o.closed ? 4 : 1));
    const nv = this.divisions(o.nv, o.minV ?? 1);
    const base = this.pos.length / 3;
    const plain = new Color(o.color);
    const pts: V3[] = [];
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const u = i / nu;
        const v = j / nv;
        const made = at(o.closed && i === nu ? 0 : u, v);
        const point: Point = Array.isArray(made) ? { p: made } : made;
        pts.push(point.p);
        this.pos.push(...point.p);
        const c = point.color ?? plain;
        this.col.push(c.r, c.g, c.b);
        this.uv.push(...(point.uv ?? [0, 0]));
        this.mat.push(o.glow ?? 0, o.gloss ?? 0.12, point.face ?? 0, 0);
        this.pushWeights(weigh(point.p, u, v));
      }
    }
    const w = nu + 1;
    const quads: number[] = [];
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const a = j * w + i;
        quads.push(a, a + 1, a + w + 1, a, a + w + 1, a + w);
      }
    }
    if (o.caps) {
      for (const row of [0, nv]) {
        for (let i = 1; i < nu - 1; i++) {
          const a = row * w;
          if (row === 0) quads.push(a, a + i + 1, a + i);
          else quads.push(a, a + i, a + i + 1);
        }
      }
    }
    let turn = o.flip ?? false;
    if (o.closed) {
      let volume = 0;
      const c: V3 = [0, 0, 0];
      for (const p of pts) for (const k of [0, 1, 2] as const) c[k] += p[k] / pts.length;
      for (let i = 0; i < quads.length; i += 3) {
        const [p, q, r] = [pts[quads[i]!]!, pts[quads[i + 1]!]!, pts[quads[i + 2]!]!];
        const [ax, ay, az] = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
        const [bx, by, bz] = [q[0] - c[0], q[1] - c[1], q[2] - c[2]];
        const [cx, cy, cz] = [r[0] - c[0], r[1] - c[1], r[2] - c[2]];
        volume += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
      }
      turn = volume < 0;
    }
    if (turn) for (let i = 0; i < quads.length; i += 3) [quads[i + 1], quads[i + 2]] = [quads[i + 2]!, quads[i + 1]!];

    const n = new Float32Array(pts.length * 3);
    for (let i = 0; i < quads.length; i += 3) {
      const [a, b, c] = [quads[i]!, quads[i + 1]!, quads[i + 2]!];
      const [p, q, r] = [pts[a]!, pts[b]!, pts[c]!];
      const e: V3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
      const f: V3 = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
      const x = e[1] * f[2] - e[2] * f[1];
      const y = e[2] * f[0] - e[0] * f[2];
      const z = e[0] * f[1] - e[1] * f[0];
      for (const k of [a, b, c]) {
        n[k * 3]! += x;
        n[k * 3 + 1]! += y;
        n[k * 3 + 2]! += z;
      }
    }
    if (o.closed) {
      for (let j = 0; j <= nv; j++) {
        for (const k of [0, 1, 2]) {
          const a = (j * w) * 3 + k;
          const b = (j * w + nu) * 3 + k;
          n[a] = n[b] = n[a]! + n[b]!;
        }
      }
    }
    for (let i = 0; i < pts.length; i++) {
      const l = Math.hypot(n[i * 3]!, n[i * 3 + 1]!, n[i * 3 + 2]!) || 1;
      this.nor.push(n[i * 3]! / l, n[i * 3 + 1]! / l, n[i * 3 + 2]! / l);
    }
    for (const q of quads) this.index.push(base + q);
  }

  /** Tube along a path, with an oval cross-section. `across` is roughly the wide direction. */
  tube(
    o: { seg: number; steps: number; color: string | Color; tip?: string | Color; across?: V3; power?: number; caps?: boolean } & Finish,
    path: readonly { p: V3; a: number; b?: number }[],
    weigh: (p: V3, u: number, v: number) => Weights,
  ) {
    const n = path.length - 1;
    const coordinate = (k: 0 | 1 | 2) => path.map(({ p }, i) => [i / n, p[k]] as const);
    const [xs, ys, zs] = [coordinate(0), coordinate(1), coordinate(2)];
    const wide = path.map((s, i) => [i / n, s.a] as const);
    const deep = path.map((s, i) => [i / n, s.b ?? s.a] as const);
    const across = o.across ?? [1, 0, 0];
    const from = new Color(o.color);
    const to = new Color(o.tip ?? o.color);
    this.surface(
      { nu: o.seg, nv: o.steps, closed: true, caps: o.caps ?? true, color: from, glow: o.glow, gloss: o.gloss, minU: Math.min(o.seg, 5), minV: Math.min(o.steps, n) },
      (u, v) => {
        const c: V3 = [curve(xs, v), curve(ys, v), curve(zs, v)];
        const e = 0.02;
        const [v0, v1] = [Math.max(0, v - e), Math.min(1, v + e)];
        const d = unit([curve(xs, v1) - curve(xs, v0), curve(ys, v1) - curve(ys, v0), curve(zs, v1) - curve(zs, v0)]);
        const side = unit(cross(cross(d, across), d));
        const up = cross(d, side);
        const angle = u * Math.PI * 2;
        const k = 2 / (o.power ?? 2);
        const ca = Math.cos(angle);
        const sa = Math.sin(angle);
        const x = Math.sign(ca) * Math.abs(ca) ** k * Math.max(0.0005, curve(wide, v));
        const y = Math.sign(sa) * Math.abs(sa) ** k * Math.max(0.0005, curve(deep, v));
        return {
          p: [c[0] + side[0] * x + up[0] * y, c[1] + side[1] * x + up[1] * y, c[2] + side[2] * x + up[2] * y],
          color: from.clone().lerp(to, v),
        };
      },
      weigh,
    );
  }

  ball(o: { color: string | Color; seg?: number } & Finish, c: V3, r: V3, weigh: (p: V3) => Weights) {
    this.surface(
      { nu: o.seg ?? 12, nv: Math.round((o.seg ?? 12) * 0.7), closed: true, color: o.color, glow: o.glow, gloss: o.gloss, minU: 5, minV: 3 },
      (u, v) => {
        const a = u * Math.PI * 2;
        const b = v * Math.PI;
        return [c[0] + Math.sin(b) * Math.sin(a) * r[0], c[1] - Math.cos(b) * r[1], c[2] + Math.sin(b) * Math.cos(a) * r[2]];
      },
      weigh,
    );
  }

  /** Box with softened corners, for buckles, soles and straps. */
  block(o: { color: string | Color; turn?: number } & Finish, c: V3, half: V3, weigh: (p: V3) => Weights) {
    const [s, k] = [Math.sin(o.turn ?? 0), Math.cos(o.turn ?? 0)];
    const color = new Color(o.color);
    for (const axis of [0, 1, 2] as const) {
      for (const sign of [-1, 1] as const) {
        const base = this.pos.length / 3;
        const [i, j] = [(axis + 1) % 3, (axis + 2) % 3] as [0 | 1 | 2, 0 | 1 | 2];
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
          const q: V3 = [0, 0, 0];
          q[axis] = sign * half[axis];
          q[i] = a * sign * half[i];
          q[j] = b * half[j];
          const nrm: V3 = [0, 0, 0];
          nrm[axis] = sign;
          const p: V3 = [c[0] + q[0] * k + q[2] * s, c[1] + q[1], c[2] - q[0] * s + q[2] * k];
          this.pos.push(...p);
          this.nor.push(nrm[0] * k + nrm[2] * s, nrm[1], -nrm[0] * s + nrm[2] * k);
          this.col.push(color.r, color.g, color.b);
          this.uv.push(0, 0);
          this.mat.push(o.glow ?? 0, o.gloss ?? 0.12, 0, 0);
          this.pushWeights(weigh(p));
        }
        this.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }
  }

  private pushWeights(weights: Weights) {
    const top = weights.filter(([, w]) => w > 0.001).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = top.reduce((s, [, w]) => s + w, 0);
    for (let k = 0; k < 4; k++) {
      this.bone.push(top[k]?.[0] ?? 0);
      this.weight.push(top[k] ? top[k]![1] / sum : 0);
    }
  }

  get triangles() {
    return this.index.length / 3;
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    const set = (name: string, data: number[], size: number) => g.setAttribute(name, new BufferAttribute(new Float32Array(data), size));
    set('position', this.pos, 3);
    set('normal', this.nor, 3);
    set('color', this.col, 3);
    set('uv', this.uv, 2);
    set('aMat', this.mat, 4);
    set('aBone', this.bone, 4);
    set('aWeight', this.weight, 4);
    g.setIndex(this.index);
    return g;
  }
}

export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
