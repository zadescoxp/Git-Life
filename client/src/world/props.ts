import { createRng } from '@commit-city/shared';
import { BufferAttribute, BufferGeometry, Color } from 'three';
import { GeoBuilder, MODE } from '../gfx/geo';
import { LIGHT, PALETTE as P } from '../gfx/palette';

const build = (fn: (b: GeoBuilder) => void) => {
  const b = new GeoBuilder();
  fn(b);
  return b.build();
};

export const LAMP_HEIGHT = 4.1;

export function lampPost(detail: boolean) {
  return build((b) => {
    const s = detail ? 8 : 5;
    b.cyl(0.2, 0.26, 0.35, s, 0, 0, 0, P.metal);
    b.cyl(0.055, 0.09, 3.3, s, 0, 0.35, 0, P.metal);
    if (detail) {
      b.cyl(0.13, 0.13, 0.1, 8, 0, 1.1, 0, P.metal);
      b.cyl(0.13, 0.08, 0.16, 8, 0, 3.5, 0, P.metal);
      b.box(0.62, 0.05, 0.05, 0, 3.32, 0, P.metal);
    }
    b.cyl(0.24, 0.15, 0.52, 6, 0, 3.68, 0, LIGHT.lamp, { mode: MODE.lamp, glow: 2.6 });
    b.cone(0.34, 0.28, 6, 0, 4.2, 0, P.metal);
    if (detail) {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        b.boxAt(0.03, 0.54, 0.03, Math.sin(a) * 0.205, 3.94, Math.cos(a) * 0.205, P.metal, { rot: [Math.cos(a) * 0.17, 0, -Math.sin(a) * 0.17] });
      }
      b.ico(0.06, 0, 0, 4.52, 0, P.metal);
    }
  });
}

/**
 * One tier of branches: a cone whose rim is pulled into drooping points, dark near the trunk and
 * frosted at the tips when `frost` is above zero.
 */
export function branchTier(radius: number, height: number, points: number, droop: number, seed: number, frost: number): BufferGeometry {
  const rng = createRng(seed);
  const pos: number[] = [];
  const col: number[] = [];
  const dark = new Color(P.pineDark);
  const mid = new Color(P.pine);
  const light = new Color(P.pineLight);
  const white = new Color(P.snow);
  const rim: { x: number; y: number; z: number; tip: boolean }[] = [];
  const n = points * 2;
  for (let i = 0; i < n; i++) {
    const tip = i % 2 === 0;
    const a = ((i + rng.range(-0.18, 0.18)) / n) * Math.PI * 2;
    const r = radius * (tip ? rng.range(0.94, 1.08) : rng.range(0.7, 0.78));
    rim.push({ x: Math.sin(a) * r, y: tip ? -droop * rng.range(0.8, 1.25) : droop * 0.35, z: Math.cos(a) * r, tip });
  }
  const c = new Color();
  const push = (x: number, y: number, z: number, color: Color) => {
    pos.push(x, y, z);
    col.push(color.r, color.g, color.b);
  };
  for (let i = 0; i < n; i++) {
    const p = rim[i]!;
    const q = rim[(i + 1) % n]!;
    const shade = rng.range(0.85, 1.15);
    // Mid ring at 55% gives the bough a bend instead of one flat face.
    const m = (v: typeof p) => ({ x: v.x * 0.52, y: height * 0.4, z: v.z * 0.52 });
    const pm = m(p);
    const qm = m(q);
    const upper = c.copy(mid).multiplyScalar(shade).clone();
    const lower = c.copy(light).lerp(white, frost * 0.25).multiplyScalar(shade).clone();
    const tipColor = c.copy(light).lerp(white, frost).multiplyScalar(shade).clone();
    push(0, height, 0, upper); push(pm.x, pm.y, pm.z, upper); push(qm.x, qm.y, qm.z, upper);
    push(pm.x, pm.y, pm.z, lower); push(p.x, p.y, p.z, p.tip ? tipColor : lower); push(q.x, q.y, q.z, q.tip ? tipColor : lower);
    push(pm.x, pm.y, pm.z, lower); push(q.x, q.y, q.z, q.tip ? tipColor : lower); push(qm.x, qm.y, qm.z, lower);
    // Underside.
    push(0, height * 0.25, 0, dark); push(q.x, q.y, q.z, dark); push(p.x, p.y, p.z, dark);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  g.computeVertexNormals();
  return g;
}

/** Pine about 6 m tall. `frost` comes from the theme. */
export function pine(detail: 'near' | 'mid' | 'far', seed: number, frost: number) {
  return build((b) => {
    const tiers = detail === 'far' ? 2 : 4;
    const points = detail === 'near' ? 9 : detail === 'mid' ? 6 : 4;
    if (detail !== 'far') b.cyl(0.13, 0.2, 1.1, 6, 0, 0, 0, P.woodDark);
    for (let i = 0; i < tiers; i++) {
      const t = i / tiers;
      const r = 1.75 * (1 - t * 0.78);
      const h = detail === 'far' ? 3.4 : 2.05 - t * 0.25;
      const y = 0.95 + t * 4.35;
      b.add(branchTier(r, h, points, 0.28 * (1 - t * 0.4), seed + i, frost), 0, y, 0, P.pine, { mode: frost > 0 ? MODE.solid : MODE.bare, rot: [0, i * 1.1 + seed, 0] });
    }
    // Lights that only show on decorated trees.
    if (detail === 'near') {
      const n = 46;
      for (let i = 0; i < n; i++) {
        const t = i / n;
        const a = t * Math.PI * 2 * 5.5;
        const y = 1.05 + t * 4.7;
        const r = 1.62 * (1 - t * 0.9) + 0.06;
        b.octa(0.055, Math.sin(a) * r, y, Math.cos(a) * r, LIGHT.warm, { mode: MODE.bulb, glow: 3.2, id: i });
      }
    }
  });
}

/** Picket fence round a plot, open at the front for the path, plus the path and a letterbox. */
export function yard(width: number, depth: number) {
  return build((b) => {
    const hw = width / 2 - 0.3;
    const hd = depth / 2 - 0.4;
    const gate = 1.25;
    const run = (x0: number, z0: number, x1: number, z1: number) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const yaw = Math.atan2(-(z1 - z0), x1 - x0);
      b.group([x0, 0, z0], yaw, () => {
        for (const y of [0.3, 0.62]) b.box(len, 0.07, 0.05, len / 2, y, 0, P.trim, {});
        const n = Math.floor(len / 0.42);
        for (let i = 0; i <= n; i++) {
          const x = (i / n) * len;
          b.box(i === 0 || i === n ? 0.14 : 0.1, i === 0 || i === n ? 1 : 0.84, 0.06, x, 0, 0.04, P.trim, {});
        }
      });
    };
    run(-hw, hd, -gate, hd);
    run(gate, hd, hw, hd);
    run(-hw, -hd, -hw, hd);
    run(hw, -hd, hw, hd);
    const rng = createRng(5);
    for (let i = 0; i < 7; i++) {
      const z = hd + 0.5 - i * 0.78;
      b.cyl(0.52, 0.56, 0.06, 7, rng.range(-0.14, 0.14), 0, z, i % 2 ? P.stone : P.stoneDark, { mode: MODE.bare });
    }
    b.box(0.09, 1.05, 0.09, gate + 0.45, 0, hd + 0.35, P.woodDark);
    b.box(0.26, 0.24, 0.42, gate + 0.45, 1.05, hd + 0.35, P.red);
  });
}

/** Marks an empty plot: corner stakes with rope, and a board with a coin on it. */
export function forSaleSign(width: number, depth: number) {
  return build((b) => {
    const hw = width / 2 - 0.6;
    const hd = depth / 2 - 0.6;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      b.cyl(0.07, 0.09, 0.8, 5, sx * hw, 0, sz * hd, P.logLight);
      b.cyl(0.08, 0.08, 0.14, 5, sx * hw, 0.66, sz * hd, P.red, { mode: MODE.bare });
    }
    for (const s of [-1, 1]) {
      b.box(hw * 2, 0.03, 0.03, 0, 0.6, s * hd, P.logEnd, { mode: MODE.bare });
      b.box(0.03, 0.03, hd * 2, s * hw, 0.6, 0, P.logEnd, { mode: MODE.bare });
    }
    b.group([0, 0, hd - 0.8], 0, () => {
      for (const s of [-1, 1]) b.box(0.12, 1.9, 0.12, s * 0.75, 0, 0, P.woodDark);
      b.box(1.8, 1, 0.1, 0, 0.85, 0.05, P.wood, {});
      b.box(1.62, 0.82, 0.04, 0, 0.94, 0.11, P.cream, { mode: MODE.bare });
      b.cyl(0.27, 0.27, 0.05, 14, 0, 1.35, 0.15, P.gold, { rot: [Math.PI / 2, 0, 0], mode: MODE.bare });
      b.cyl(0.19, 0.19, 0.07, 14, 0, 1.35, 0.15, P.brass, { rot: [Math.PI / 2, 0, 0], mode: MODE.bare });
    });
  });
}

export function bench() {
  return build((b) => {
    for (const s of [-1, 1]) {
      b.box(0.07, 0.45, 0.5, s * 0.72, 0, 0, P.metal);
      b.boxAt(0.07, 0.6, 0.07, s * 0.72, 0.72, -0.24, P.metal, { rot: [-0.2, 0, 0] });
    }
    for (let i = 0; i < 3; i++) b.box(1.7, 0.05, 0.13, 0, 0.45, -0.15 + i * 0.16, P.wood);
    for (let i = 0; i < 2; i++) b.boxAt(1.7, 0.13, 0.05, 0, 0.7 + i * 0.2, -0.24 - i * 0.04, P.wood, { rot: [-0.2, 0, 0] });
  });
}
