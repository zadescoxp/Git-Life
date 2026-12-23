import { PLACE } from '@commit-city/shared';
import { GeoBuilder, MODE, type PartOptions } from '../gfx/geo';
import { LIGHT, PALETTE as P } from '../gfx/palette';
import type { WorldCollider } from '../theme/types';
import type { BakedLight, Occluder } from '../gfx/bake';
import { bulbText, column, cornice, dome, lathe, mansard, pane, wallLamp } from './architecture';

const { room, wall, doorHalf } = PLACE;
const HX = room.hx + wall;
const HZ = room.hz + wall;
export const DOOR_HEIGHT = 4.1;
const bare: PartOptions = { mode: MODE.bare };
const bulb = (b: GeoBuilder, x: number, y: number, z: number, color: string = LIGHT.warm, r = 0.055) => b.octa(r, x, y, z, color, { mode: MODE.lamp, glow: 3.2 });

/**
 * The Grand Commit, from outside. Its own design, in the manner of the great Riviera casinos: two
 * towers either side of an arched front, copper domes, green roofs and a glass canopy. Local +Z is
 * the front, and the origin is the middle of the room inside.
 */
export function casinoShell(near: boolean) {
  const b = new GeoBuilder();
  const [wallColor, trim] = [P.ivory, P.ivoryShade];
  const wing = 9.4;
  const pav = { hw: 8.6, h: 13.2, z: HZ };

  // Walls, with a hole for the door.
  b.box(HX * 2, wing, wall, 0, 0, -HZ + wall / 2, wallColor);
  for (const s of [-1, 1]) {
    b.box(wall, wing, HZ * 2, s * (HX - wall / 2), 0, 0, wallColor);
    b.box(HX - doorHalf, wing, wall, s * (doorHalf + (HX - doorHalf) / 2), 0, HZ - wall / 2, wallColor);
  }
  b.box(doorHalf * 2, wing - DOOR_HEIGHT, wall, 0, DOOR_HEIGHT, HZ - wall / 2, wallColor);
  b.box(HX * 2, 0.3, HZ * 2, 0, wing - 0.3, 0, wallColor, bare);
  // Stone footing and the band between the floors.
  for (const s of [-1, 1]) {
    b.box(HX - doorHalf - 0.3, 0.9, 0.16, s * (doorHalf + 0.3 + (HX - doorHalf - 0.3) / 2), 0, HZ + 0.08, trim);
    b.box(0.16, 0.9, HZ * 2, s * (HX + 0.08), 0, 0, trim);
    b.box(0.2, 0.3, HZ * 2, s * (HX + 0.1), 4.9, 0, trim);
  }
  b.box(HX * 2 + 0.3, 0.3, 0.2, 0, 4.9, -HZ - 0.1, trim);
  cornice(b, HX * 2, HZ * 2, wing, 0, P.trim);
  mansard(b, HX * 2 + 0.2, HZ * 2 + 0.2, wing + 0.5, 0, 3, 2.1, P.copperDark);

  // The middle of the front stands taller, over the hall.
  b.box(pav.hw * 2, pav.h - wing, 7, 0, wing, HZ - 3.5 + 0.35, wallColor);
  b.box(pav.hw * 2, 4.6, 0.35, 0, 4.9, HZ + 0.17, wallColor);
  cornice(b, pav.hw * 2, 7.2, pav.h, HZ - 3.15, P.trim, 1.1);
  b.box(pav.hw * 2 - 1, 1.1, 6, 0, pav.h + 0.5, HZ - 3.4, trim);

  // Big dome over the tables, behind the front.
  b.cyl(7.3, 7.5, 1.5, 24, 0, wing + 3.1, -3.5, P.ivory, bare);
  b.cyl(6.7, 6.9, 1.7, 24, 0, wing + 4.6, -3.5, trim, bare);
  dome(b, 0, wing + 6.3, -3.5, 6.7, 5.4, P.copper, near ? 28 : 14);
  if (near) for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * Math.PI * 2;
    pane(b, false, Math.sin(a) * 6.82, wing + 4.85, -3.5 + Math.cos(a) * 6.82, a, 0.9, 0.7, { arched: true, glow: 2 });
  }

  // Towers.
  for (const s of [-1, 1]) b.group([s * (pav.hw + 2.25), 0, HZ - 1.75], 0, () => {
    const w = 4.5;
    b.box(w, 14.6, w, 0, 0, 0, wallColor);
    b.box(w + 0.3, 0.9, w + 0.3, 0, 0, 0, trim);
    b.box(w + 0.35, 0.3, w + 0.35, 0, 4.9, 0, trim);
    cornice(b, w, w, 14.6, 0, P.trim);
    // The open room at the top, where you can see right through.
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(0.85, 3.4, 0.85, x * 1.6, 15.1, z * 1.6, wallColor);
    b.box(3.4, 0.2, 3.4, 0, 15.1, 0, trim, bare);
    b.ball(0.5, 0, 16.2, 0, LIGHT.lamp, { mode: MODE.lamp, glow: 1.6 }, undefined, 10);
    cornice(b, w - 0.4, w - 0.4, 18.3, 0, P.trim, 0.9);
    dome(b, 0, 18.7, 0, 1.95, 2.5, P.copper, near ? 18 : 10);
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      b.cone(0.26, 1.2, 6, x * 1.9, 18.7, z * 1.9, P.copperDark);
      if (near) b.ball(0.12, x * 1.9, 20, z * 1.9, P.brass, { mode: MODE.chrome }, undefined, 6);
    }
    for (const yaw of [0, s * Math.PI / 2]) b.group([0, 0, 0], yaw, () => {
      pane(b, near, 0, 1.5, w / 2 + 0.02, 0, 1.25, 1.9, { arched: true });
      pane(b, near, 0, 6, w / 2 + 0.02, 0, 1.35, 2.2, { arched: true, balcony: near });
      pane(b, near, 0, 10.7, w / 2 + 0.02, 0, 1.1, 1.6, { arched: true });
      // A clock face high on each tower.
      b.cyl(0.62, 0.62, 0.12, near ? 20 : 10, 0, 13.7, w / 2 + 0.02, P.trim, { ...bare, rot: [Math.PI / 2, 0, 0] });
      b.boxAt(0.06, 0.42, 0.03, 0, 13.86, w / 2 + 0.11, P.coal, bare);
      b.boxAt(0.3, 0.06, 0.03, 0.13, 13.7, w / 2 + 0.11, P.coal, bare);
    });
  });

  // Three great arches above the way in, with coloured tiles between them.
  for (const x of [-5.1, 0, 5.1]) {
    pane(b, near, x, 6.15, HZ + 0.38, 0, 3, 3.3, { arched: true, glow: 2.1, frame: P.trim });
    if (near) for (const y of [7.2, 8.4]) b.box(3, 0.08, 0.06, x, y, HZ + 0.47, P.trim, bare);
  }
  for (const x of [-7.65, -2.55, 2.55, 7.65]) {
    b.box(0.72, 7.6, 0.4, x, 5.2, HZ + 0.4, P.trim);
    b.box(1, 0.36, 0.6, x, 12.55, HZ + 0.4, P.brass, bare);
    if (near) {
      for (let i = 0; i < 6; i++) b.boxAt(0.34, 0.34, 0.06, x, 6.3 + i * 1.05, HZ + 0.62, i % 2 ? '#1fa59a' : '#e8527a', { ...bare, rot: [0, 0, Math.PI / 4] });
      lathe(b, [[0.12, 0], [0.3, 0.25], [0.34, 0.6], [0.16, 0.8], [0.24, 0.95], [0.02, 1.35]], x, pav.h + 0.55, HZ + 0.1, P.ivory, 8);
    }
  }

  // Name in lights.
  b.box(8.6, 1.9, 0.3, 0, pav.h + 0.7, HZ + 0.12, P.burgundy, bare);
  for (const [w, h, y] of [[9, 0.16, pav.h + 0.6], [9, 0.16, pav.h + 2.55]] as const) b.box(w, h, 0.44, 0, y, HZ + 0.12, P.brass, bare);
  for (const s of [-1, 1]) b.box(0.16, 1.95, 0.44, s * 4.42, pav.h + 0.66, HZ + 0.12, P.brass, bare);
  if (near) bulbText(b, 'CASINO', 0, pav.h + 0.98, HZ + 0.32, 1.3, LIGHT.bulbGold, 3.8);
  else b.box(6.9, 1.1, 0.04, 0, pav.h + 1.05, HZ + 0.3, LIGHT.bulbGold, { mode: MODE.lamp, glow: 1.6 });

  // Glass canopy on slim columns.
  const canopy = { hw: 5.4, z: HZ + 3.9, y: 4.35 };
  for (const s of [-1, 1]) for (const x of [2.7, 5.1]) column(b, s * x, canopy.z - 0.3, canopy.y, 0.17, P.trim, P.brass, near ? 12 : 6);
  b.box(canopy.hw * 2, 0.3, 0.14, 0, canopy.y, canopy.z, P.copperDark, bare);
  for (const s of [-1, 1]) b.box(0.14, 0.3, 3.9, s * canopy.hw, canopy.y, HZ + 1.95, P.copperDark, bare);
  b.tris([-canopy.hw, canopy.y + 0.3, canopy.z, canopy.hw, canopy.y + 0.3, canopy.z, canopy.hw, canopy.y + 1.1, HZ, -canopy.hw, canopy.y + 0.3, canopy.z, canopy.hw, canopy.y + 1.1, HZ, -canopy.hw, canopy.y + 1.1, HZ], P.glass, { mode: MODE.window, glow: 0.7, id: b.newId() });
  b.tris([canopy.hw, canopy.y + 0.28, canopy.z, -canopy.hw, canopy.y + 0.28, canopy.z, canopy.hw, canopy.y + 1.05, HZ, canopy.hw, canopy.y + 1.05, HZ, -canopy.hw, canopy.y + 0.28, canopy.z, -canopy.hw, canopy.y + 1.05, HZ], P.ivory, bare);
  if (near) {
    for (let i = 0; i <= 9; i++) b.boxAt(0.06, 0.06, 4, -canopy.hw + (i / 9) * canopy.hw * 2, canopy.y + 0.72, HZ + 1.95, P.copperDark, { ...bare, rot: [0.2, 0, 0] });
    for (let i = 0; i <= 22; i++) bulb(b, -canopy.hw + (i / 22) * canopy.hw * 2, canopy.y + 0.02, canopy.z + 0.1);
    // Scalloped edge.
    for (let i = 0; i < 18; i++) b.cone(0.28, 0.34, 4, -canopy.hw + ((i + 0.5) / 18) * canopy.hw * 2, canopy.y - 0.15, canopy.z, P.brass, { ...bare, rot: [Math.PI, 0, 0] });
  }

  // Door frame.
  for (const s of [-1, 1]) b.box(0.34, DOOR_HEIGHT + 0.2, wall + 0.3, s * (doorHalf + 0.17), 0, HZ - wall / 2, P.brass, bare);
  b.box(doorHalf * 2 + 1, 0.4, wall + 0.34, 0, DOOR_HEIGHT, HZ - wall / 2, P.brass, bare);

  // Windows along the wings, the sides and the back.
  const bays = (count: number, from: number, to: number, z: number) => {
    for (let i = 0; i < count; i++) {
      const x = from + ((i + 0.5) / count) * (to - from);
      pane(b, near, x, 1.35, z, 0, 1.35, 2, { arched: true });
      pane(b, near, x, 5.9, z, 0, 1.3, 2.1, { balcony: near, shutter: P.copperDark });
    }
  };
  for (const s of [-1, 1]) {
    const [a, c] = s < 0 ? [-HX + 0.4, -pav.hw - 4.7] : [pav.hw + 4.7, HX - 0.4];
    bays(3, a, c, HZ + 0.02);
    b.group([0, 0, 0], (s * Math.PI) / 2, () => bays(8, -HZ + 0.6, HZ - 4.8, HX + 0.02));
    // Round windows in the green roof.
    const y = wing + 1.45;
    for (let i = 0; i < 7; i++) b.group([s * (HX - 0.75), y, -HZ + 3 + i * 3.6], (s * Math.PI) / 2, () => dormer(b, near));
    for (let i = 0; i < 2; i++) b.group([s * (HX - 2.7 - i * 3.4), y, HZ - 0.75], 0, () => dormer(b, near));
  }
  b.group([0, 0, 0], Math.PI, () => {
    bays(9, -HX + 0.8, HX - 0.8, HZ + 0.02);
    for (let i = 0; i < 6; i++) b.group([-HX + 4 + i * 6.8, wing + 1.45, HZ - 0.75], 0, () => dormer(b, near));
  });
  if (near) for (const s of [-1, 1]) for (const x of [2.7, 8.6, 13.2, 20.6]) wallLamp(b, s * x, 3.1, HZ + (x < 8 ? 0.02 : x < 13 ? 0.52 : 0.02));
  return b.build();
}

function dormer(b: GeoBuilder, near: boolean) {
  b.box(1.5, 1.5, 1.2, 0, -0.9, -0.2, P.ivory);
  b.cyl(0.52, 0.52, 0.1, near ? 14 : 8, 0, -0.1, 0.42, P.trim, { ...bare, rot: [Math.PI / 2, 0, 0] });
  b.cyl(0.4, 0.4, 0.12, near ? 14 : 8, 0, -0.1, 0.44, P.glass, { mode: MODE.window, glow: 1.5, id: b.newId(), rot: [Math.PI / 2, 0, 0] });
  b.boxAt(1.8, 0.16, 1.5, 0, 0.66, -0.15, P.copper, bare);
}

/** Rope between two posts, along X. */
export function ropePost() {
  const b = new GeoBuilder();
  b.cyl(0.17, 0.2, 0.06, 12, 0, 0, 0, P.brass, { mode: MODE.chrome });
  b.cyl(0.03, 0.03, 0.9, 8, 0, 0.05, 0, P.brass, { mode: MODE.chrome });
  b.ball(0.065, 0, 0.98, 0, P.brass, { mode: MODE.chrome }, undefined, 8);
  for (let i = 0; i < 8; i++) {
    const [t0, t1] = [i / 8, (i + 1) / 8];
    const y = (t: number) => 0.86 - Math.sin(t * Math.PI) * 0.2;
    const [dx, dy] = [1.9 / 8, y(t1) - y(t0)];
    b.boxAt(Math.hypot(dx, dy) + 0.02, 0.055, 0.055, (t0 + t1) * 0.95, (y(t0) + y(t1)) / 2, 0, P.velvet, { ...bare, rot: [0, 0, Math.atan2(dy, dx)] });
  }
  return b.build();
}

/** One of the two sliding doors: brass frame, frosted glass, a star. Its inner edge is at x = 0. */
export function doorLeaf() {
  const b = new GeoBuilder();
  const w = doorHalf;
  b.box(w, DOOR_HEIGHT, 0.1, w / 2, 0, 0, P.mahogany, bare);
  for (const z of [0.055, -0.055]) b.boxAt(w - 0.5, DOOR_HEIGHT - 1.1, 0.02, w / 2, DOOR_HEIGHT / 2 + 0.2, z, P.glass, { mode: MODE.window, glow: 1.4, id: 3 });
  for (const s of [-1, 1]) {
    b.boxAt(0.06, 1.5, 0.09, 0.14, 1.7, s * 0.1, P.brass, { mode: MODE.chrome });
    b.boxAt(w - 0.3, 0.3, 0.02, w / 2, 0.24, s * 0.06, P.brass, bare);
    for (const y of [1.35, 2.7]) b.boxAt(w - 0.5, 0.06, 0.03, w / 2, y, s * 0.07, P.brass, bare);
  }
  return b.build();
}

/** Walls, ceiling and canopy columns, in world coordinates. */
export function casinoColliders(): WorldCollider[] {
  const out: WorldCollider[] = [];
  const box = (x: number, z: number, hx: number, hz: number, height: number, y = 0) => out.push({ shape: 'box', x: room.x + x, z: room.z + z, y, hx, hz, height, blocksCamera: true });
  const top = 9.4;
  box(0, -HZ + wall / 2, HX, wall / 2, top);
  for (const s of [-1, 1]) {
    box(s * (HX - wall / 2), 0, wall / 2, HZ, top);
    box(s * (doorHalf + (HX - doorHalf) / 2), HZ - wall / 2, (HX - doorHalf) / 2, wall / 2, top);
    for (const x of [2.7, 5.1]) out.push({ shape: 'cylinder', x: room.x + s * x, y: 0, z: room.z + HZ + 3.6, hx: 0.26, hz: 0, height: 4.3 });
    box(s * 10.85, HZ - 1.75, 2.3, 2.3, 19);
  }
  box(0, HZ - wall / 2, doorHalf, wall / 2, top - DOOR_HEIGHT, DOOR_HEIGHT);
  box(0, 0, HX, HZ, 1.5, room.height);
  return out;
}

export function casinoLights(): { lights: BakedLight[]; occluders: Occluder[] } {
  const front = room.z + HZ;
  const lights: BakedLight[] = [
    { x: 0, z: front + 2.4, radius: 9, reach: 4.4, color: LIGHT.lamp, strength: 1.9 },
    { x: 0, z: front + 1, radius: 17, reach: 13, color: '#ff9a4a', strength: 0.7 },
  ];
  for (const s of [-1, 1]) {
    lights.push({ x: s * 10.9, z: front + 1, radius: 7, reach: 10, color: LIGHT.window, strength: 0.9 }, { x: s * 17, z: front + 1, radius: 8, reach: 5, color: LIGHT.window, strength: 0.9 });
    for (let i = 0; i < 4; i++) lights.push({ x: s * (HX + 1), z: room.z - HZ + 5 + i * 7.5, radius: 7, reach: 5, color: LIGHT.window, strength: 0.75 });
  }
  for (let i = 0; i < 5; i++) lights.push({ x: -16 + i * 8, z: room.z - HZ - 1, radius: 7, reach: 5, color: LIGHT.window, strength: 0.75 });
  return { lights, occluders: [{ x: room.x, z: room.z, yaw: 0, hx: HX, hz: HZ, strength: 0.5 }] };
}
