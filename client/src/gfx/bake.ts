import { createRng, inSalon, insideCasino } from '@commit-city/shared';
import {
  Color, DataTexture, DataUtils, HalfFloatType, LinearFilter, LinearMipmapLinearFilter,
  RepeatWrapping, RGBAFormat, UnsignedByteType,
} from 'three';
import { cityUniforms } from './uniforms';

/** A pretend light. It costs nothing per frame because it is baked into the light map. */
export type BakedLight = {
  x: number;
  z: number;
  radius: number;
  /** Height the glow climbs up walls, in metres. */
  reach: number;
  color: string;
  strength: number;
};

/** Something solid that should darken the ground around it. */
export type Occluder = {
  x: number;
  z: number;
  yaw: number;
  hx: number;
  hz: number;
  round?: boolean;
  strength?: number;
};

const SIZE = 1024;
/** Which walls a point is inside, if any. */
const roomAt = (x: number, z: number) => (insideCasino(x, z) ? 1 : inSalon(x, z) ? 2 : 0);

/**
 * Splats every lamp, window and string light onto a top-down map that all materials sample. The
 * town gets hundreds of coloured lights for the price of two texture reads.
 */
export function bakeLightMaps(lights: readonly BakedLight[], occluders: readonly Occluder[]) {
  const world = cityUniforms.uLightSize.value;
  const texel = world / SIZE;
  const n = SIZE * SIZE;
  const rgb = new Float32Array(n * 3);
  const dir = new Float32Array(n * 2);
  const reach = new Float32Array(n);
  const total = new Float32Array(n);
  const shade = new Float32Array(n);
  const color = new Color();
  const toTexel = (v: number) => (v / world + 0.5) * SIZE - 0.5;

  for (const light of lights) {
    color.set(light.color);
    const cx = toTexel(light.x);
    const cz = toTexel(light.z);
    const rt = light.radius / texel;
    const core = light.radius * 0.3;
    const room = roomAt(light.x, light.z);
    for (let j = Math.max(0, Math.floor(cz - rt)); j <= Math.min(SIZE - 1, cz + rt); j++) {
      for (let i = Math.max(0, Math.floor(cx - rt)); i <= Math.min(SIZE - 1, cx + rt); i++) {
        const dx = (cx - i) * texel;
        const dz = (cz - j) * texel;
        const d = Math.hypot(dx, dz);
        // Walls stop light: nothing indoors shines out, and nothing outdoors shines in.
        if (d >= light.radius || roomAt((i + 0.5) * texel - world / 2, (j + 0.5) * texel - world / 2) !== room) continue;
        const window = (1 - (d / light.radius) ** 2) ** 2;
        const s = (light.strength * window) / (1 + (d / core) ** 2);
        const k = j * SIZE + i;
        rgb[k * 3]! += color.r * s;
        rgb[k * 3 + 1]! += color.g * s;
        rgb[k * 3 + 2]! += color.b * s;
        const inv = s / Math.max(d, 1);
        dir[k * 2]! += dx * inv;
        dir[k * 2 + 1]! += dz * inv;
        reach[k]! += light.reach * s;
        total[k]! += s;
      }
    }
  }

  const spread = 1.6;
  for (const o of occluders) {
    const ext = Math.hypot(o.hx, o.hz) + spread;
    const cos = Math.cos(o.yaw);
    const sin = Math.sin(o.yaw);
    const cx = toTexel(o.x);
    const cz = toTexel(o.z);
    const rt = ext / texel;
    for (let j = Math.max(0, Math.floor(cz - rt)); j <= Math.min(SIZE - 1, cz + rt); j++) {
      for (let i = Math.max(0, Math.floor(cx - rt)); i <= Math.min(SIZE - 1, cx + rt); i++) {
        const dx = (i - cx) * texel;
        const dz = (j - cz) * texel;
        let d: number;
        if (o.round) d = Math.hypot(dx, dz) - o.hx;
        else {
          const lx = Math.abs(dx * cos - dz * sin) - o.hx;
          const lz = Math.abs(dx * sin + dz * cos) - o.hz;
          d = Math.hypot(Math.max(lx, 0), Math.max(lz, 0));
        }
        const s = (o.strength ?? 0.7) * Math.max(0, 1 - Math.max(d, 0) / spread) ** 2;
        const k = j * SIZE + i;
        shade[k] = Math.max(shade[k]!, s);
      }
    }
  }

  const half = DataUtils.toHalfFloat;
  const a = new Uint16Array(n * 4);
  const b = new Uint16Array(n * 4);
  for (let k = 0; k < n; k++) {
    const t = Math.max(total[k]!, 1e-4);
    a[k * 4] = half(rgb[k * 3]!);
    a[k * 4 + 1] = half(rgb[k * 3 + 1]!);
    a[k * 4 + 2] = half(rgb[k * 3 + 2]!);
    a[k * 4 + 3] = half(reach[k]! / t);
    b[k * 4] = half(dir[k * 2]! / t);
    b[k * 4 + 1] = half(dir[k * 2 + 1]! / t);
    b[k * 4 + 2] = half(shade[k]!);
    b[k * 4 + 3] = half(1);
  }
  const upload = (data: Uint16Array<ArrayBuffer>) => {
    const tex = new DataTexture(data, SIZE, SIZE, RGBAFormat, HalfFloatType);
    tex.minFilter = LinearFilter;
    tex.magFilter = LinearFilter;
    tex.needsUpdate = true;
    return tex;
  };
  cityUniforms.uLightMap.value.dispose();
  cityUniforms.uLightDir.value.dispose();
  cityUniforms.uLightMap.value = upload(a);
  cityUniforms.uLightDir.value = upload(b);
}

/** Tiling noise: R broad, G fine, BA slope of R. Mipmaps keep distant ground from shimmering. */
export function bakeNoise() {
  const size = 256;
  const rng = createRng(7);
  const lattice = (cells: number) => {
    const values = Float32Array.from({ length: cells * cells }, () => rng.next());
    return (u: number, v: number) => {
      const x = u * cells;
      const y = v * cells;
      const xi = Math.floor(x);
      const yi = Math.floor(y);
      const fx = x - xi;
      const fy = y - yi;
      const sx = fx * fx * (3 - 2 * fx);
      const sy = fy * fy * (3 - 2 * fy);
      const at = (i: number, j: number) => values[(j % cells) * cells + (i % cells)]!;
      const top = at(xi, yi) * (1 - sx) + at(xi + 1, yi) * sx;
      const bottom = at(xi, yi + 1) * (1 - sx) + at(xi + 1, yi + 1) * sx;
      return top * (1 - sy) + bottom * sy;
    };
  };
  const layers = [4, 8, 16, 32].map(lattice);
  const fine = [32, 64, 128].map(lattice);
  const broad = new Float32Array(size * size);
  const detail = new Float32Array(size * size);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const u = i / size;
      const v = j / size;
      let sum = 0;
      layers.forEach((l, o) => (sum += l(u, v) * [0.45, 0.28, 0.17, 0.1][o]!));
      broad[j * size + i] = Math.min(1, Math.max(0, (sum - 0.5) * 1.7 + 0.5));
      let small = 0;
      fine.forEach((l, o) => (small += l(u, v) * [0.4, 0.35, 0.25][o]!));
      detail[j * size + i] = Math.min(1, Math.max(0, (small - 0.5) * 1.5 + 0.5));
    }
  }
  const data = new Uint8Array(size * size * 4);
  const wrap = (v: number) => (v + size) % size;
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const k = j * size + i;
      const gx = broad[j * size + wrap(i - 1)]! - broad[j * size + wrap(i + 1)]!;
      const gy = broad[wrap(j - 1) * size + i]! - broad[wrap(j + 1) * size + i]!;
      data[k * 4] = broad[k]! * 255;
      data[k * 4 + 1] = detail[k]! * 255;
      data[k * 4 + 2] = Math.min(255, Math.max(0, (0.5 + gx * 5) * 255));
      data[k * 4 + 3] = Math.min(255, Math.max(0, (0.5 + gy * 5) * 255));
    }
  }
  const tex = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  cityUniforms.uNoise.value.dispose();
  cityUniforms.uNoise.value = tex;
}
