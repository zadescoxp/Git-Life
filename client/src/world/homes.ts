import { APARTMENT_FLOORS, SKYSCRAPER, type HomeTier } from '@commit-city/shared';
import type { BufferGeometry } from 'three';
import { GeoBuilder, MODE } from '../gfx/geo';
import { PALETTE as P } from '../gfx/palette';

export type Vec3 = [number, number, number];

export type Roof =
  | { kind: 'gable'; x: number; y: number; z: number; yaw: number; w: number; h: number; d: number; overhang: number; thickness: number }
  | { kind: 'cone'; y: number; r: number; h: number; seg: number }
  | { kind: 'flat'; x: number; y: number; z: number; w: number; d: number };

/** Where a theme can hang things. The models know nothing about any season. */
export type HomeFeatures = {
  roofs: Roof[];
  /** Straight runs for string lights. */
  eaves: [Vec3, Vec3][];
  doors: { x: number; y: number; z: number; r: number }[];
  chimneys: Vec3[];
  /** Pools of light the home throws on its surroundings. */
  glow: { x: number; z: number; radius: number; strength: number }[];
};

export type HomeModel = {
  near: BufferGeometry;
  far: BufferGeometry;
  features: HomeFeatures;
};

type Kind = Exclude<HomeTier, 'skyscraper'> | 'towerBase' | 'towerFloor' | 'towerCrown';

const gable = (x: number, y: number, z: number, yaw: number, w: number, h: number, d: number, overhang = 0.45, thickness = 0.2): Roof =>
  ({ kind: 'gable', x, y, z, yaw, w, h, d, overhang, thickness });

/** Both sloping edges and both gutters of a gable roof. */
function gableEaves(r: Extract<Roof, { kind: 'gable' }>): [Vec3, Vec3][] {
  const slope = Math.atan2(r.h, r.w / 2);
  const run = Math.hypot(r.w / 2, r.h) + r.overhang;
  const ex = Math.cos(slope) * run + 0.04;
  const ey = r.y + r.h - Math.sin(slope) * run;
  const ez = r.d / 2 + 0.05;
  const top = r.y + r.h + 0.05;
  const cos = Math.cos(r.yaw);
  const sin = Math.sin(r.yaw);
  const at = (x: number, y: number, z: number): Vec3 => [r.x + x * cos + z * sin, y, r.z - x * sin + z * cos];
  return [
    [at(-ex, ey, ez), at(0, top, ez)],
    [at(0, top, ez), at(ex, ey, ez)],
    [at(-ex, ey, -ez), at(-ex, ey, ez)],
    [at(ex, ey, -ez), at(ex, ey, ez)],
    [at(-ex, ey, -ez), at(0, top, -ez)],
    [at(0, top, -ez), at(ex, ey, -ez)],
  ];
}

const FEATURES: Record<Kind, HomeFeatures> = (() => {
  const cabinRoof = gable(0, 3, 0, Math.PI / 2, 6.2, 2.1, 8.3, 0.55);
  const cabinPorch = gable(0, 2.55, 3.55, 0, 2.4, 0.8, 1.7, 0.2, 0.14);
  const smallRoof = gable(0, 3.3, 0, 0, 8.1, 3.4, 7.9, 0.5);
  const smallPorch = gable(0, 2.55, 4.1, 0, 2.2, 0.8, 1.4, 0.2, 0.14);
  const largeMain = gable(0, 6, -0.6, Math.PI / 2, 7.6, 3, 11, 0.5);
  const largeWing = gable(-2.6, 6, 1.6, 0, 3.9, 2.5, 7.3, 0.4);
  const largePorch: Roof = { kind: 'flat', x: 2.2, y: 2.95, z: 4.1, w: 5.4, d: 2.4 };
  type G = Extract<Roof, { kind: 'gable' }>;
  const ah = APARTMENT_FLOORS * 3 + 1;
  return {
    mudHut: {
      roofs: [{ kind: 'cone', y: 2.05, r: 3.7, h: 2.7, seg: 14 }],
      eaves: Array.from({ length: 14 }, (_, i) => {
        const a = (i / 14) * Math.PI * 2;
        const b = ((i + 1) / 14) * Math.PI * 2;
        return [[Math.sin(a) * 3.72, 2.08, Math.cos(a) * 3.72], [Math.sin(b) * 3.72, 2.08, Math.cos(b) * 3.72]] as [Vec3, Vec3];
      }),
      doors: [{ x: 0, y: 1.25, z: 2.95, r: 0.24 }],
      chimneys: [[0, 4.8, 0]],
      glow: [{ x: 0, z: 3.4, radius: 5, strength: 0.9 }],
    },
    cabin: {
      roofs: [cabinRoof, cabinPorch],
      eaves: [...gableEaves(cabinRoof as G), ...gableEaves(cabinPorch as G).slice(0, 2)],
      doors: [{ x: 0, y: 1.75, z: 3.22, r: 0.26 }],
      chimneys: [[-2.5, 6, -1.2]],
      glow: [{ x: 0, z: 4.6, radius: 7, strength: 1.1 }],
    },
    smallHouse: {
      roofs: [smallRoof, smallPorch],
      eaves: [...gableEaves(smallRoof as G), ...gableEaves(smallPorch as G).slice(0, 2)],
      doors: [{ x: 0, y: 1.8, z: 3.66, r: 0.27 }],
      chimneys: [[2.3, 7.05, -1.4]],
      glow: [{ x: 0, z: 4.6, radius: 7.5, strength: 1.2 }, { x: 4.8, z: 0, radius: 4.5, strength: 0.6 }, { x: -4.8, z: 0, radius: 4.5, strength: 0.6 }],
    },
    largeHouse: {
      roofs: [largeMain, largeWing, largePorch],
      eaves: [
        ...gableEaves(largeMain as G),
        ...gableEaves(largeWing as G).slice(0, 2),
        [[-0.4, 2.98, 5.35], [4.95, 2.98, 5.35]],
        [[4.95, 2.98, 5.35], [4.95, 2.98, 3.2]],
      ],
      doors: [{ x: 1.4, y: 1.85, z: 3.32, r: 0.3 }],
      chimneys: [[3.9, 9.5, -1.6], [-3.6, 9.5, -2]],
      glow: [{ x: 2.2, z: 5, radius: 8.5, strength: 1.35 }, { x: -2.6, z: 6, radius: 7, strength: 1 }, { x: 5.8, z: -1, radius: 5, strength: 0.6 }],
    },
    apartment: {
      roofs: [{ kind: 'flat', x: 0, y: ah, z: 0, w: 11.7, d: 9.7 }, { kind: 'flat', x: 0, y: 3.35, z: 5.75, w: 4.2, d: 1.6 }],
      eaves: [
        [[-6.2, ah + 0.15, 5.25], [6.2, ah + 0.15, 5.25]],
        [[-6.2, ah + 0.15, -5.25], [-6.2, ah + 0.15, 5.25]],
        [[6.2, ah + 0.15, -5.25], [6.2, ah + 0.15, 5.25]],
        [[-2.1, 3.2, 6.6], [2.1, 3.2, 6.6]],
      ],
      doors: [{ x: 0, y: 2, z: 5.2, r: 0.34 }],
      chimneys: [[-3.8, ah + 2.2, -2.6]],
      glow: [{ x: 0, z: 6.4, radius: 10, strength: 1.7 }, { x: 7, z: 0, radius: 6, strength: 0.6 }, { x: -7, z: 0, radius: 6, strength: 0.6 }],
    },
    towerBase: {
      roofs: [{ kind: 'flat', x: 0, y: SKYSCRAPER.baseHeight, z: 5.6, w: 11.8, d: 0.7 }, { kind: 'flat', x: 0, y: 4, z: 6.9, w: 5, d: 1.6 }],
      eaves: [[[-6.1, SKYSCRAPER.baseHeight + 0.1, 6.15], [6.1, SKYSCRAPER.baseHeight + 0.1, 6.15]], [[-2.5, 3.8, 7.75], [2.5, 3.8, 7.75]]],
      doors: [{ x: 0, y: 2.7, z: 6.2, r: 0.5 }],
      chimneys: [],
      glow: [{ x: 0, z: 7.5, radius: 13, strength: 2.2 }, { x: 7.5, z: 0, radius: 7, strength: 0.9 }, { x: -7.5, z: 0, radius: 7, strength: 0.9 }],
    },
    towerFloor: { roofs: [], eaves: [], doors: [], chimneys: [], glow: [] },
    towerCrown: {
      roofs: [{ kind: 'flat', x: 0, y: 4.35, z: 0, w: 9.6, d: 9.6 }],
      eaves: [
        [[-5.6, 0.7, 5.6], [5.6, 0.7, 5.6]], [[-5.6, 0.7, -5.6], [5.6, 0.7, -5.6]],
        [[-5.6, 0.7, -5.6], [-5.6, 0.7, 5.6]], [[5.6, 0.7, -5.6], [5.6, 0.7, 5.6]],
      ],
      doors: [],
      chimneys: [],
      glow: [],
    },
  };
})();

/** One window: frame, glass, and close up a sill and glazing bars. Local +Z points outwards. */
function pane(b: GeoBuilder, detail: boolean, x: number, y: number, z: number, yaw: number, w: number, h: number, o: { frame?: string; bars?: boolean; shutter?: string; glow?: number } = {}) {
  const frame = o.frame ?? P.trim;
  b.group([x, y, z], yaw, () => {
    b.boxAt(w + 0.2, h + 0.2, 0.12, 0, 0, 0, frame, { mode: MODE.bare });
    const a = w / 2;
    const c = h / 2;
    b.tris([-a, -c, 0.07, a, -c, 0.07, a, c, 0.07, -a, -c, 0.07, a, c, 0.07, -a, c, 0.07], P.glass, {
      mode: MODE.window, glow: o.glow ?? 1.9, id: b.newId(),
    });
    if (!detail) return;
    if (o.bars !== false) {
      b.boxAt(0.06, h, 0.05, 0, 0, 0.08, frame, { mode: MODE.bare });
      b.boxAt(w, 0.06, 0.05, 0, h * 0.12, 0.08, frame, { mode: MODE.bare });
    }
    b.boxAt(w + 0.34, 0.09, 0.26, 0, -c - 0.12, 0.1, frame);
    if (o.shutter) {
      for (const s of [-1, 1]) b.boxAt(w * 0.42, h + 0.1, 0.07, s * (w * 0.73 + 0.08), 0, 0.03, o.shutter, { mode: MODE.bare });
    }
  });
}

function door(b: GeoBuilder, detail: boolean, x: number, z: number, w: number, h: number, color: string, frame: string = P.trim, y = 0) {
  b.box(w + 0.26, h + 0.14, 0.14, x, y, z, frame, { mode: MODE.bare });
  b.box(w, h, 0.12, x, y, z + 0.05, color, { mode: MODE.bare });
  if (!detail) return;
  b.boxAt(w * 0.6, h * 0.24, 0.05, x, y + h * 0.78, z + 0.11, P.glass, { mode: MODE.window, glow: 1.7, id: b.newId() });
  b.boxAt(w * 0.62, h * 0.34, 0.05, x, y + h * 0.33, z + 0.1, color, { mode: MODE.bare });
  b.ico(0.06, 0, x + w * 0.36, y + h * 0.48, z + 0.15, P.brass);
}

/** A small wall lantern beside a door. */
function lantern(b: GeoBuilder, x: number, y: number, z: number) {
  b.box(0.05, 0.05, 0.22, x, y + 0.24, z + 0.06, P.metal);
  b.box(0.16, 0.24, 0.16, x, y - 0.02, z + 0.16, LIGHT_COLOR, { mode: MODE.lamp, glow: 2.6 });
  b.cone(0.16, 0.12, 4, x, y + 0.22, z + 0.16, P.metal, {});
}
const LIGHT_COLOR = '#ffc070';

function chimney(b: GeoBuilder, x: number, z: number, y: number, top: number, w: number, color: string) {
  b.box(w, top - y, w, x, y, z, color);
  b.box(w + 0.18, 0.2, w + 0.18, x, top - 0.25, z, P.stoneDark);
  b.box(w * 0.55, 0.02, w * 0.55, x, top - 0.04, z, '#2a1210', { mode: MODE.bare });
}

function roofs(b: GeoBuilder, kind: Kind, color: string, tint = 0) {
  for (const r of FEATURES[kind].roofs) {
    if (r.kind !== 'gable') continue;
    b.group([r.x, 0, r.z], r.yaw, () => {
      b.gableRoof(r.w, r.h, r.d, r.y, 0, r.thickness, r.overhang, color, { tint });
    });
  }
}

const BUILD: Record<Kind, (b: GeoBuilder, detail: boolean) => void> = {
  mudHut(b, detail) {
    b.cyl(2.45, 2.8, 2.3, detail ? 14 : 9, 0, 0, 0, P.mud, { mode: MODE.bare });
    b.cyl(2.85, 2.95, 0.35, detail ? 14 : 9, 0, 0, 0, P.mudDark);
    b.cone(3.7, 2.7, detail ? 14 : 9, 0, 2.05, 0, P.thatch, {});
    if (detail) {
      b.cyl(3.55, 3.74, 0.22, 14, 0, 1.92, 0, P.thatchDark, { mode: MODE.bare });
      b.cyl(1.55, 1.95, 0.24, 14, 0, 3.4, 0, P.thatchDark);
      b.cyl(0.3, 0.55, 0.5, 8, 0, 4.45, 0, P.thatchDark);
      for (let i = 0; i < 9; i++) {
        const a = i * 0.7 + 0.45;
        b.cyl(0.07, 0.09, 0.9, 5, Math.sin(a) * 2.62, 2.05, Math.cos(a) * 2.62, P.logEnd, { rot: [Math.cos(a) * 1.5, 0, -Math.sin(a) * 1.5] });
      }
      // Firewood by the wall.
      for (let r = 0; r < 3; r++) {
        for (let i = 0; i < 4 - r; i++) {
          b.cyl(0.15, 0.15, 0.85, 7, 2.55 + 0.1, 0.16 + r * 0.27, 1.6 + (i + r * 0.5) * 0.31, i % 2 ? P.log : P.logLight, { rot: [0, 0, Math.PI / 2] });
        }
      }
      b.cyl(0.3, 0.22, 0.5, 8, -1.55, 0, 2.95, P.thatchDark);
      lantern(b, 0.85, 1.55, 2.55);
    }
    b.group([0, 0, 2.62], 0, () => door(b, detail, 0, 0, 1.05, 1.85, P.wood, P.woodDark));
    for (const a of [1.05, -1.05, 2.6, -2.6]) pane(b, detail, Math.sin(a) * 2.62, 1.35, Math.cos(a) * 2.62, a, 0.62, 0.62, { frame: P.woodDark });
  },

  cabin(b, detail) {
    b.box(7.7, 0.3, 6.5, 0, 0, 0, P.stoneDark);
    b.box(7, 3, 5.8, 0, 0, 0, P.log, { mode: MODE.bare });
    if (detail) {
      const n = 8;
      for (let i = 0; i < n; i++) {
        const y = 0.45 + i * 0.345;
        const tone = i % 2 ? P.log : P.logLight;
        for (const s of [-1, 1]) {
          b.cyl(0.18, 0.18, 7.7, 6, 0, y, s * 2.92, tone, { rot: [0, 0, Math.PI / 2], mode: MODE.bare });
          b.cyl(0.18, 0.18, 6.5, 6, s * 3.52, y - 0.17, 0, tone, { rot: [Math.PI / 2, 0, 0], mode: MODE.bare });
        }
      }
    }
    for (const s of [-1, 1]) {
      b.group([0, 0, 0], Math.PI / 2, () => b.gableWall(6.2, 2.1, 0.2, 3, s * 3.45, P.logLight, { mode: MODE.bare }));
      pane(b, detail, s * 3.68, 1.75, -0.2, (s * Math.PI) / 2, 1.1, 1, { frame: P.trim, shutter: P.green });
      pane(b, detail, s * 2.05, 1.75, 3.1, 0, 1.05, 1, { frame: P.trim, shutter: P.green });
      pane(b, detail, s * 1.7, 1.75, -3.1, Math.PI, 1, 0.9, { frame: P.trim });
      b.cyl(0.11, 0.13, 2.6, 6, s * 1.1, 0.3, 4.2, P.logLight);
    }
    door(b, detail, 0, 3.08, 1.1, 2.05, P.red, P.trim, 0.3);
    b.box(3.2, 0.3, 1.8, 0, 0, 3.9, P.wood);
    b.box(1.8, 0.15, 0.5, 0, 0, 5, P.wood);
    chimney(b, -2.5, -1.2, 2.5, 6, 0.95, P.stone);
    if (detail) lantern(b, 0.88, 2, 3.1);
    roofs(b, 'cabin', P.roofSlate);
  },

  smallHouse(b, detail) {
    b.box(8.3, 0.35, 7.3, 0, 0, 0, P.stone);
    b.box(7.9, 3.4, 6.9, 0, 0, 0, '#ffffff', { tint: 1, mode: MODE.bare });
    b.gableWall(8.1, 3.4, 6.9, 3.35, 0, '#ffffff', { tint: 1, mode: MODE.bare });
    if (detail) {
      for (let i = 0; i < 9; i++) b.box(7.98, 0.045, 6.98, 0, 0.55 + i * 0.32, 0, '#d9d9e4', { tint: 1, mode: MODE.bare });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.22, 3.3, 0.22, sx * 3.95, 0.2, sz * 3.45, P.trim, { mode: MODE.bare });
    }
    for (const s of [-1, 1]) {
      pane(b, detail, s * 2.4, 1.9, 3.5, 0, 1.25, 1.35, { shutter: P.roofSlate });
      pane(b, detail, s * 2.2, 1.9, -3.5, Math.PI, 1.2, 1.2);
      pane(b, detail, s * 3.99, 1.9, 1.5, (s * Math.PI) / 2, 1.1, 1.3);
      pane(b, detail, s * 3.99, 1.9, -1.5, (s * Math.PI) / 2, 1.1, 1.3);
      pane(b, detail, 0, 4.7, s * 3.5, s > 0 ? 0 : Math.PI, 1.05, 1.25);
      b.cyl(0.08, 0.08, 2.3, 6, s * 1, 0.3, 4.6, P.trim);
    }
    door(b, detail, 0, 3.5, 1.1, 2.1, P.green, P.trim, 0.3);
    b.box(2.6, 0.3, 1.6, 0, 0, 4.3, P.stone);
    b.box(1.8, 0.15, 0.5, 0, 0, 5.25, P.stone);
    chimney(b, 2.3, -1.4, 4, 7.05, 0.85, '#8a4a44');
    if (detail) lantern(b, 0.86, 2, 3.5);
    roofs(b, 'smallHouse', P.roofRed);
  },

  largeHouse(b, detail) {
    b.box(10.4, 0.4, 7.9, 0, 0, -0.6, P.stoneDark);
    b.box(10, 6, 7.4, 0, 0, -0.6, '#ffffff', { tint: 1, mode: MODE.bare });
    b.box(3.9, 6, 2.4, -2.6, 0, 4, '#ffffff', { tint: 1, mode: MODE.bare });
    b.gableWall(3.9, 2.5, 0.2, 6, 5.1, '#ffffff', { tint: 1, mode: MODE.bare });
    for (const s of [-1, 1]) {
      b.group([0, 0, -0.6], Math.PI / 2, () => b.gableWall(7.6, 3, 0.2, 6, s * 4.9, '#ffffff', { tint: 1, mode: MODE.bare }));
      for (const y of [1.85, 4.7]) for (const z of [-2.6, 1]) pane(b, detail, s * 5.04, y, z, (s * Math.PI) / 2, 1.15, 1.5);
      for (const y of [1.85, 4.7]) pane(b, detail, s * 2.8, y, -4.35, Math.PI, 1.3, 1.5);
      pane(b, detail, s * 5.04, 7.4, -0.6, (s * Math.PI) / 2, 0.9, 1.1);
    }
    b.box(10.12, 0.16, 7.52, 0, 3, -0.6, P.trim);
    b.box(4.02, 0.16, 2.5, -2.6, 3, 4, P.trim);
    if (detail) {
      for (const [x, z] of [[-5, 3.1], [5, 3.1], [5, -4.3], [-5, -4.3], [-4.55, 5.2], [-0.65, 5.2]] as const) {
        b.box(0.26, 5.9, 0.26, x, 0.1, z, P.trim, { mode: MODE.bare });
      }
    }
    // Bay window at the bottom of the wing.
    b.box(2.5, 2.5, 0.8, -2.6, 0.3, 5.45, P.trim, { mode: MODE.bare });
    b.box(2.8, 0.18, 1.05, -2.6, 2.8, 5.45, P.roofSlate);
    pane(b, detail, -2.6, 1.65, 5.87, 0, 1.9, 1.6, { glow: 2.2 });
    pane(b, detail, -2.6, 4.7, 5.23, 0, 1.7, 1.5);
    pane(b, detail, -2.6, 6.95, 5.23, 0, 0.8, 0.9);
    pane(b, detail, 3.6, 1.85, 3.13, 0, 1.2, 1.5);
    pane(b, detail, 1.2, 4.7, 3.13, 0, 1.2, 1.5);
    pane(b, detail, 3.6, 4.7, 3.13, 0, 1.2, 1.5);
    door(b, detail, 1.4, 3.13, 1.2, 2.25, P.roofSlate, P.trim, 0.3);
    // Porch.
    b.box(5.2, 0.3, 2.2, 2.2, 0, 4.2, P.stone);
    b.box(2, 0.15, 0.5, 1.4, 0, 5.5, P.stone);
    b.box(5.4, 0.22, 2.4, 2.2, 2.75, 4.1, P.trim);
    for (const x of [-0.2, 2.4, 4.7]) b.cyl(0.1, 0.13, 2.45, 8, x, 0.3, 5.1, P.trim);
    if (detail) {
      b.box(2.1, 0.08, 0.08, 3.55, 1.15, 5.1, P.trim);
      for (let i = 0; i < 6; i++) b.box(0.06, 0.85, 0.06, 2.7 + i * 0.34, 0.3, 5.1, P.trim);
      lantern(b, 2.35, 2.05, 3.13);
      // Dormers on the front slope.
    }
    for (const x of [1.3, 3.7]) {
      b.box(1.3, 1.5, 1.8, x, 6.5, 1.5, '#ffffff', { tint: 1, mode: MODE.bare });
      b.group([x, 0, 1.4], 0, () => {
        b.gableWall(1.3, 0.6, 1.8, 8, 0.1, '#ffffff', { tint: 1, mode: MODE.bare });
        b.gableRoof(1.3, 0.6, 2.3, 8, 0, 0.12, 0.2, P.roofSlate);
      });
      pane(b, detail, x, 7.3, 2.42, 0, 0.8, 1);
    }
    chimney(b, 3.9, -1.6, 7, 9.5, 0.9, '#7d4a48');
    chimney(b, -3.6, -2, 7, 9.5, 0.9, '#7d4a48');
    roofs(b, 'largeHouse', P.roofSlate);
  },

  apartment(b, detail) {
    const top = APARTMENT_FLOORS * 3 + 1;
    b.box(12, top, 10, 0, 0, 0, '#ffffff', { tint: 1, mode: MODE.bare });
    b.box(12.2, 0.7, 10.2, 0, 0, 0, P.stoneDark);
    b.box(12.25, 0.3, 10.25, 0, 3.6, 0, P.trim);
    b.box(12.5, 0.4, 10.5, 0, top - 0.5, 0, P.trim);
    for (const s of [-1, 1]) {
      b.box(12.3, 0.55, 0.3, 0, top - 0.1, s * 5, P.trim);
      b.box(0.3, 0.55, 10.3, s * 6, top - 0.1, 0, P.trim);
    }
    for (let floor = 0; floor < APARTMENT_FLOORS; floor++) {
      const y = floor === 0 ? 2.05 : floor * 3 + 2.35;
      for (let i = 0; i < 5; i++) {
        const x = -4.6 + i * 2.3;
        if (floor === 0 && i === 2) continue;
        if (floor === 0) pane(b, detail, x, y, 5.04, 0, 1.6, 1.9, { glow: 2.2 });
        else pane(b, detail, x, y, 5.04, 0, 1.1, 1.6);
        pane(b, false, x, y, -5.04, Math.PI, 1.1, 1.5);
      }
      for (let i = 0; i < 4; i++) {
        const z = -3.5 + i * 2.33;
        for (const s of [-1, 1]) pane(b, detail && floor < 2, s * 6.04, y, z, (s * Math.PI) / 2, 1.1, 1.5);
      }
      if (floor > 0 && detail) {
        // Balconies up the two outer columns.
        for (const x of [-4.6, 4.6]) {
          b.box(2, 0.14, 1.1, x, floor * 3 + 0.95, 5.55, P.stone);
          b.box(2, 0.07, 0.07, x, floor * 3 + 1.95, 6.05, P.metal);
          for (const s of [-1, 1]) b.box(0.07, 0.07, 1, x + s * 0.97, floor * 3 + 1.95, 5.55, P.metal);
          for (let k = 0; k < 7; k++) b.box(0.05, 0.9, 0.05, x - 0.93 + k * 0.31, floor * 3 + 1.05, 6.05, P.metal);
        }
      }
    }
    // Seaside deco: a shade over every row of windows, and a stepped crest with neon up both sides.
    for (let floor = 1; floor < APARTMENT_FLOORS; floor++) {
      b.box(12.7, 0.13, 10.7, 0, floor * 3 + 3.32, 0, P.trim, { mode: MODE.bare });
      if (detail) b.box(12.04, 0.12, 10.04, 0, floor * 3 + 1.12, 0, '#ffffff', { mode: MODE.bare });
    }
    for (const s of [-1, 1]) {
      b.box(0.4, top - 1.9, 0.6, s * 1.15, 3.4, 5.15, P.trim, { mode: MODE.bare });
      b.box(0.1, top - 2.4, 0.08, s * 1.15, 3.7, 5.5, s > 0 ? '#ff5f9e' : '#3fe0e8', { mode: MODE.lamp, glow: 1.9 });
    }
    for (let i = 0; i < 4; i++) b.box(5.4 - i * 1.25, 0.75, 0.6, 0, top + 0.3 + i * 0.7, 4.95, i % 2 ? P.trim : '#ffffff', { mode: MODE.bare, tint: i % 2 ? 0 : 1 });
    b.ball(0.5, 0, top + 3.55, 4.95, '#ffffff', { mode: MODE.chrome }, undefined, detail ? 16 : 8);
    door(b, detail, 0, 5.06, 1.9, 2.5, P.green, P.trim, 0.1);
    b.box(4.2, 0.25, 1.6, 0, 3.1, 5.75, P.red);
    if (detail) {
      lantern(b, -1.4, 2.1, 5.05);
      lantern(b, 1.4, 2.1, 5.05);
    }
    chimney(b, -3.8, -2.6, top, top + 2.2, 1.1, '#7d4a48');
    // Water tank.
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.14, 1.3, 0.14, 3.2 + sx * 0.8, top, -1.8 + sz * 0.8, P.metal);
    b.cyl(1.25, 1.25, 1.9, 10, 3.2, top + 1.3, -1.8, P.wood, { mode: MODE.bare });
    b.cone(1.45, 0.8, 10, 3.2, top + 3.2, -1.8, P.woodDark);
  },

  towerBase(b, detail) {
    const h = SKYSCRAPER.baseHeight;
    b.box(12, h, 12, 0, 0, 0, P.concrete, { tint: 0.7, mode: MODE.bare });
    b.box(12.3, 0.6, 12.3, 0, 0, 0, P.stoneDark);
    b.box(12.4, 0.45, 12.4, 0, h - 0.45, 0, P.trim);
    // Candy-striped plinth and a toy-block arch with an oversized keystone over the door.
    for (let i = 0; i < 4; i++) b.box(12.06, 0.36, 12.06, 0, 0.75 + i * 1.32, 0, '#ffffff', { tint: 0.35, mode: MODE.bare });
    halfDisc(b, 2.95, 0.5, 4.2, 6.1, 0, P.trim, detail);
    halfDisc(b, 2.3, 0.6, 4.2, 6.1, 0, '#e0312f', detail);
    halfDisc(b, 1.6, 0.7, 4.2, 6.1, 0, '#ffd06a', detail);
    b.box(0.9, 2.2, 0.95, 0, 5.4, 6.1, P.trim, { mode: MODE.bare });
    for (let i = 0; i < 4; i++) {
      const t = -4.35 + i * 2.9;
      for (let side = 0; side < 4; side++) {
        if (side === 0 && (i === 1 || i === 2)) continue;
        const a = (side * Math.PI) / 2;
        pane(b, detail, Math.sin(a) * 6.04 + Math.cos(a) * t, 3.1, Math.cos(a) * 6.04 - Math.sin(a) * t, a, 2, 4, { glow: 2.1, frame: P.metal });
      }
    }
    b.box(5, 4.4, 0.3, 0, 0, 6, P.trim, { mode: MODE.bare });
    b.boxAt(4.2, 3.6, 0.1, 0, 2, 6.14, '#ffb466', { mode: MODE.lamp, glow: 0.9 });
    for (const x of [-1.05, 0, 1.05]) b.box(0.1, 3.6, 0.1, x, 0.2, 6.2, P.brass);
    b.box(5.2, 0.35, 1.8, 0, 3.7, 6.9, P.metal);
    b.box(4.9, 0.1, 0.06, 0, 3.8, 7.8, '#ffc070', { mode: MODE.lamp, glow: 2.4 });
    for (const x of [-2.3, 2.3]) b.cyl(0.12, 0.12, 3.7, 8, x, 0, 7.6, P.brass);
  },

  towerFloor(b, detail) {
    const h = SKYSCRAPER.floorHeight;
    b.box(10.7, h, 10.7, 0, 0, 0, P.concrete, { tint: 1, mode: MODE.bare });
    b.box(11, 0.28, 11, 0, 0, 0, P.trim, { mode: MODE.bare, tint: 0.4 });
    const columns = 5;
    for (let side = 0; side < 4; side++) {
      const a = (side * Math.PI) / 2;
      for (let i = 0; i < columns; i++) {
        const t = (i - (columns - 1) / 2) * 2;
        pane(b, false, Math.sin(a) * 5.37 + Math.cos(a) * t, 1.75, Math.cos(a) * 5.37 - Math.sin(a) * t, a, 1.4, 2.1, { frame: P.metal, glow: 1.7 });
      }
      if (detail) {
        for (let i = 0; i <= columns; i++) {
          const t = (i - columns / 2) * 2;
          b.box(0.22, h, 0.22, Math.sin(a) * 5.42 + Math.cos(a) * t, 0, Math.cos(a) * 5.42 - Math.sin(a) * t, P.concrete, { tint: 1, mode: MODE.bare });
        }
      }
    }
  },

  /** The part you see from across town: a temple front on every side, steps, and a chrome ball. */
  towerCrown(b, detail) {
    b.box(11.2, 0.5, 11.2, 0, 0, 0, P.trim);
    b.box(9.6, 3.7, 9.6, 0, 0.5, 0, P.concrete, { tint: 1, mode: MODE.bare });
    b.box(10, 0.4, 10, 0, 4, 0, P.trim);
    for (let side = 0; side < 4; side++) {
      const a = (side * Math.PI) / 2;
      b.group([0, 0, 0], a, () => {
        for (const x of [-3.4, -1.15, 1.15, 3.4]) b.cyl(0.42, 0.42, 3.5, detail ? 10 : 6, x, 0.5, 4.9, P.trim, { mode: MODE.bare });
        for (const x of [-2.27, 0, 2.27]) pane(b, false, x, 2.2, 4.86, 0, 1.3, 2.5, { frame: P.metal, glow: 2.4 });
      });
      halfDisc(b, 4, 0.7, 4.4, 4.5, a, P.trim, detail);
      halfDisc(b, 3.2, 0.85, 4.4, 4.5, a, '#e0312f', detail);
      halfDisc(b, 2.2, 1, 4.4, 4.5, a, '#ffd06a', detail, { mode: MODE.lamp, glow: 1.5 });
      b.group([0, 0, 0], a, () => b.box(0.9, 2.4, 1.3, 0, 6.6, 4.5, P.trim, { mode: MODE.bare }));
    }
    for (let i = 0; i < 3; i++) b.box(6.4 - i * 1.7, 1.7, 6.4 - i * 1.7, 0, 4.4 + i * 1.7, 0, i % 2 ? P.trim : P.concrete, { tint: i % 2 ? 0 : 1 });
    b.cyl(0.3, 0.5, 1.6, 8, 0, 9.4, 0, P.trim, { mode: MODE.bare });
    b.ball(1.5, 0, 12.2, 0, '#ffffff', { mode: MODE.chrome }, undefined, detail ? 20 : 12);
    b.ico(0.32, 1, 0, 14, 0, P.red, { mode: MODE.beacon, glow: 5 });
  },
};

/** A half-round gable, flat side down, on the wall that faces `yaw`. */
function halfDisc(b: GeoBuilder, r: number, depth: number, y: number, z: number, yaw: number, color: string, detail: boolean, o: { mode: number; glow?: number } = { mode: MODE.bare }) {
  const n = detail ? 14 : 8;
  b.group([0, y, z], yaw, () => {
    const f = depth / 2;
    for (let i = 0; i < n; i++) {
      const [a0, a1] = [(i / n) * Math.PI, ((i + 1) / n) * Math.PI];
      const [x0, y0, x1, y1] = [Math.cos(a0) * r, Math.sin(a0) * r, Math.cos(a1) * r, Math.sin(a1) * r];
      b.tris([0, 0, f, x0, y0, f, x1, y1, f, 0, 0, -f, x1, y1, -f, x0, y0, -f], color, o);
      b.tris([x0, y0, f, x0, y0, -f, x1, y1, -f, x0, y0, f, x1, y1, -f, x1, y1, f], color, o);
    }
  });
}

export type HomeKind = Kind;
export const HOME_KINDS = Object.keys(BUILD) as Kind[];

export function buildHome(kind: Kind): HomeModel {
  const near = new GeoBuilder();
  BUILD[kind](near, true);
  const far = new GeoBuilder();
  BUILD[kind](far, false);
  return { near: near.build(), far: far.build(), features: FEATURES[kind] };
}

export const homeFeatures = (kind: Kind) => FEATURES[kind];
