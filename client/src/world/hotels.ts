import { GeoBuilder, MODE, type PartOptions } from '../gfx/geo';
import { LIGHT, PALETTE as P } from '../gfx/palette';
import { awning, bulbText, column, cornice, dome, mansard, pane, wallLamp } from './architecture';

const bare: PartOptions = { mode: MODE.bare };

export const HOTEL = { hw: 18, hz: 8, h: 14.6 } as const;
/** Hôtel Aurore: five floors, flags and a corner dome. Local +Z is the front. */
export function hotel(near: boolean) {
  const b = new GeoBuilder();
  const { hw, hz, h } = HOTEL;
  const wallColor = '#ffe0c4';
  b.box(hw * 2, h, hz * 2, 0, 0, 0, wallColor);
  b.box(hw * 2 + 0.3, 4.1, hz * 2 + 0.3, 0, 0, 0, P.ivory);
  b.box(hw * 2 + 0.6, 0.3, hz * 2 + 0.6, 0, 4.1, 0, P.trim);
  cornice(b, hw * 2, hz * 2, h, 0, P.trim, 1.1);
  mansard(b, hw * 2 + 0.2, hz * 2 + 0.2, h + 0.55, 0, 3.4, 1.9, '#4a5aa8');
  // A centre bay that steps forward, and a round corner tower.
  b.box(9, h + 1.6, 1.2, 0, 0, hz + 0.5, P.ivory);
  cornice(b, 9, 1.4, h + 1.6, hz + 0.5, P.trim);
  for (const s of [-1, 1]) b.group([s * hw, 0, hz - 0.6], 0, () => {
    b.cyl(2.5, 2.5, h + 0.6, near ? 18 : 10, 0, 0, 0, P.ivory, { smooth: near });
    b.cyl(2.8, 2.8, 0.4, near ? 18 : 10, 0, h + 0.6, 0, P.trim);
    dome(b, 0, h + 1, 0, 2.5, 3.1, P.copper, near ? 18 : 10);
    for (let f = 0; f < 4; f++) pane(b, near, 0, 5.1 + f * 2.45, 2.5, 0, 1.05, 1.5, { arched: f === 3 });
    for (let f = 0; f < 4; f++) pane(b, false, s * 2.5, 5.1 + f * 2.45, 0, (s * Math.PI) / 2, 1.05, 1.5);
  });
  const faces: [number, number, number, number][] = [[0, hz, hw, 11], [Math.PI / 2, hw, hz, 4], [-Math.PI / 2, hw, hz, 4], [Math.PI, hz, hw, 9]];
  for (const [yaw, depth, half, n] of faces) b.group([0, 0, 0], yaw, () => {
    for (let i = 0; i < n; i++) {
      const x = -half + 2.9 + (i / (n - 1)) * (half * 2 - 5.8);
      const out = yaw === 0 && Math.abs(x) < 4.6 ? 1.1 : 0;
      if (yaw === 0 && Math.abs(x) < 3 && out) continue;
      for (let f = 0; f < 4; f++) pane(b, near && yaw === 0, x, 5 + f * 2.45, depth + out + 0.02, 0, 1.05, 1.55, { balcony: yaw === 0 && (f === 0 || f === 2), sill: f % 2 === 1 });
      if (yaw === 0 && !out) {
        pane(b, near, x, 0.5, depth + 0.17, 0, 1.7, 2.1, { arched: true, glow: 2 });
        awning(b, 2.1, x, 3.55, depth + 0.2, 1.1, ['#e8527a', '#fff3dc']);
      }
      if (i % 2) {
        b.box(1.3, 1.5, 1, x, h + 0.7, depth - 0.7, P.ivory);
        pane(b, false, x, h + 0.95, depth - 0.18, 0, 0.7, 0.9);
      }
    }
  });
  for (const x of [-2.4, 0, 2.4]) for (let f = 0; f < 4; f++) pane(b, near, x, 5 + f * 2.45, hz + 1.12, 0, 1.2, f === 3 ? 1.5 : 1.6, { arched: f === 3, balcony: f === 1 });
  // Porch.
  for (const x of [-3.6, -1.7, 1.7, 3.6]) column(b, x, hz + 3.1, 4, 0.24, P.ivory, P.brass, near ? 12 : 6);
  b.box(8.8, 0.45, 3, 0, 4, hz + 2.3, P.trim);
  b.box(8.9, 0.12, 3.1, 0, 4.02, hz + 2.3, P.brass, bare);
  b.box(2.4, 3.1, 0.2, 0, 0, hz + 1.1, P.brass, bare);
  pane(b, false, 0, 0.15, hz + 1.2, 0, 2, 2.6, { glow: 2.2, frame: P.brass });
  if (near) {
    bulbText(b, 'HOTEL AURORE', 0, h + 2.7, hz + 0.6, 1.15, '#ff9ac4', 3);
    b.box(11.3, 0.12, 0.3, 0, h + 2.45, hz + 0.6, P.metal, bare);
    for (const s of [-1, 1]) {
      wallLamp(b, s * 2, 2.6, hz + 1.12);
      b.cyl(0.05, 0.05, 3.4, 6, s * 4, h + 2.1, hz + 0.3, P.trim, bare);
      b.boxAt(1.4, 0.8, 0.03, s * 4 + 0.72, h + 5, hz + 0.3, s < 0 ? P.velvet : '#1fa59a', bare);
    }
  } else b.box(10.6, 0.9, 0.05, 0, h + 2.8, hz + 0.6, '#ff9ac4', { mode: MODE.lamp, glow: 1.3 });
  return b.build();
}

export const CAFE = { hw: 14, hz: 6, h: 7.4 } as const;
/** Café Satellite: a long glass front, striped awnings, and a ringed planet on the roof. */
export function cafe(near: boolean) {
  const b = new GeoBuilder();
  const { hw, hz, h } = CAFE;
  b.box(hw * 2, h, hz * 2, 0, 0, 0, '#ffd1b0');
  b.box(hw * 2 + 0.3, 0.7, hz * 2 + 0.3, 0, 0, 0, '#c98a6a');
  cornice(b, hw * 2, hz * 2, h, 0, P.trim);
  mansard(b, hw * 2 + 0.2, hz * 2 + 0.2, h + 0.5, 0, 2.2, 1.8, P.copperDark);
  for (let i = 0; i < 8; i++) {
    const x = -hw + 2 + (i / 7) * (hw * 2 - 4);
    pane(b, near, x, 0.75, hz + 0.02, 0, 2.3, 1.9, { arched: false, glow: 2.1 });
    awning(b, 2.8, x, 3.5, hz + 0.05, 1.9, i % 2 ? ['#1f8f63', '#fff3dc'] : ['#ffc233', '#fff3dc']);
    pane(b, near, x, 4.6, hz + 0.02, 0, 1.2, 1.7, { arched: true, balcony: near && i % 2 === 0 });
    pane(b, false, x, 4.6, -hz - 0.02, Math.PI, 1.2, 1.7);
  }
  for (const s of [-1, 1]) for (const z of [-3, 1, 4]) for (const y of [1, 4.6]) pane(b, false, s * (hw + 0.02), y, z, (s * Math.PI) / 2, 1.2, 1.7);
  // The satellite itself.
  b.cyl(0.9, 1.3, 1.6, near ? 12 : 8, 0, h + 2.4, 0, P.ivory);
  b.ball(1.8, 0, h + 5.7, 0, '#ff9a4d', { mode: MODE.chrome }, undefined, near ? 20 : 10);
  for (const [r, c] of [[2.6, '#ffe04a'], [3.05, '#3fd0d8']] as const) b.torus(r, 0.13, 0, h + 5.7, 0, c, { mode: MODE.lamp, glow: 1.7, rot: [Math.PI / 2 + 0.35, 0.2, 0] }, near ? 36 : 14, 5);
  return b.build();
}

export function cafeTable() {
  const b = new GeoBuilder();
  b.cyl(0.42, 0.42, 0.04, 14, 0, 0.74, 0, P.trim, bare);
  b.cyl(0.04, 0.22, 0.74, 8, 0, 0, 0, P.metal);
  b.cyl(0.035, 0.035, 2.3, 6, 0, 0.7, 0, P.trim, bare);
  for (let i = 0; i < 8; i++) {
    const [a0, a1] = [(i / 8) * Math.PI * 2, ((i + 1) / 8) * Math.PI * 2];
    const p = (a: number) => [Math.sin(a) * 1.35, 2.35, Math.cos(a) * 1.35] as const;
    const [u, v] = [p(a0), p(a1)];
    const c = i % 2 ? P.trim : P.red;
    b.tris([...u, ...v, 0, 2.95, 0], c);
    b.tris([...v, ...u, 0, 2.9, 0], c, bare);
  }
  for (const s of [-1, 1]) {
    b.cyl(0.2, 0.2, 0.05, 10, s * 0.75, 0.45, 0, P.tan, bare);
    for (const x of [-0.13, 0.13]) for (const z of [-0.13, 0.13]) b.box(0.03, 0.45, 0.03, s * 0.75 + x, 0, z, P.metal, bare);
    b.boxAt(0.04, 0.4, 0.34, s * 0.95, 0.72, 0, P.tan, bare);
  }
  return b.build();
}

export const HOUSE = { w: 8.4, d: 9, floor: 2.9 } as const;
/** A tall narrow house with shutters and a tiled roof. The hills are stacked with them. */
export function townhouse(near: boolean, floors: number) {
  const b = new GeoBuilder();
  const { w, d, floor } = HOUSE;
  const h = floors * floor + 0.6;
  b.box(w, h, d, 0, 0, 0, '#ffffff', { tint: 1 });
  b.box(w + 0.2, 0.7, d + 0.2, 0, 0, 0, P.ivoryShade);
  cornice(b, w, d, h, 0, P.trim, 0.7);
  mansard(b, w + 0.7, d + 0.7, h + 0.34, 0, 1.5, 2.6, '#d9654a');
  const shutters = ['#2c8a7c', '#3f6fc0', '#1f8f63'];
  for (const yaw of near ? [0, Math.PI / 2, -Math.PI / 2] : [0]) b.group([0, 0, 0], yaw, () => {
    const face = yaw === 0 ? d / 2 : w / 2;
    for (let f = 0; f < floors; f++) for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 2.5;
      const y = 0.95 + f * floor;
      if (f === 0 && i === 1 && yaw === 0) {
        b.box(1.3, 2.3, 0.12, 0, 0, face, P.mahogany, bare);
        b.box(1.6, 0.16, 0.3, 0, 2.3, face, P.trim);
        continue;
      }
      pane(b, false, x, y, face + 0.02, 0, 0.95, 1.4, { balcony: near && yaw === 0 && i === 1 && f > 0, shutter: shutters[(floors + f) % 3] });
    }
  });
  if (near) {
    b.box(0.7, 1.7, 0.7, -2.2, h + 1.2, -1.4, P.ivoryShade);
    awning(b, 2.2, -2.5, 2.75, d / 2 + 0.03, 0.9, ['#3a78e8', '#fff3dc']);
  }
  return b.build();
}

/** Tall palm with a slight lean. Bulbs climb the trunk when the theme puts decorations up. */
export function palm(detail: 'near' | 'far', seed: number) {
  const b = new GeoBuilder();
  const near = detail === 'near';
  const h = 6.4;
  const lean = 0.5 + (seed % 3) * 0.25;
  const n = near ? 9 : 3;
  const at = (t: number) => [Math.sin(t * 1.4) * lean * t, t * h, 0] as const;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = at(i / n);
    const [x1, y1] = at((i + 1) / n);
    const r = 0.27 - (i / n) * 0.1;
    b.cyl(r * (near ? 1.12 : 1), r * 0.88, Math.hypot(x1 - x0, y1 - y0) + 0.05, near ? 9 : 5, (x0 + x1) / 2, (y0 + y1) / 2, 0, i % 2 ? '#b0744a' : '#96603e', { ...bare, rot: [0, 0, -Math.atan2(x1 - x0, y1 - y0)] });
  }
  const [tx, ty] = at(1);
  b.ball(0.42, tx, ty, 0, '#8a5a38', bare, [1, 0.8, 1], 8);
  const fronds = near ? 15 : 8;
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * Math.PI * 2 + (i % 2) * 0.2;
    const up = i % 3 === 0 ? 1.15 : i % 3 === 1 ? 0.6 : 0.1;
    const len = 2.7 - up * 0.3;
    const steps = near ? 6 : 3;
    const p = (t: number, side: number) => {
      const r = t * len;
      const y = ty + 0.2 + up * r * 0.62 - (r * r) * 0.27;
      const wide = Math.sin(Math.min(1, t * 1.15 + 0.12) * Math.PI) * 0.42 + 0.02;
      return [tx + Math.sin(a) * r + Math.cos(a) * side * wide, y - Math.abs(side) * wide * 0.55, Math.cos(a) * r - Math.sin(a) * side * wide] as const;
    };
    for (let k = 0; k < steps; k++) for (const s of [-1, 1]) {
      const [q0, q1, e0, e1] = [p(k / steps, 0), p((k + 1) / steps, 0), p(k / steps, s), p((k + 1) / steps, s)];
      const c = k % 2 ? P.pineLight : P.pine;
      const face = [...q0, ...e0, ...q1, ...e0, ...e1, ...q1];
      const back = [...q1, ...e0, ...q0, ...q1, ...e1, ...e0];
      b.tris(s > 0 ? face : back, c, i % 3 ? bare : {});
      b.tris(s > 0 ? back : face, P.pineDark, bare);
    }
  }
  if (near) for (let i = 0; i < 40; i++) {
    const t = 0.06 + (i / 40) * 0.88;
    const [x, y] = at(t);
    const a = i * 0.95;
    b.octa(0.05, x + Math.sin(a) * 0.29, y, Math.cos(a) * 0.29, LIGHT.warm, { mode: MODE.bulb, glow: 3.2, id: i });
  }
  return b.build();
}

/** Round basin with a raised rim. The middle is left for whatever the theme puts there. */
export const FOUNTAIN = { inner: 5.1, outer: 8.3 } as const;
export function fountain() {
  const b = new GeoBuilder();
  const { inner, outer } = FOUNTAIN;
  const n = 48;
  for (const [r, w, h] of [[outer, 0.5, 0.52], [inner, 0.36, 0.66]] as const) for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2;
    const len = 2 * (r + w / 2) * Math.tan(Math.PI / n) + 0.01;
    b.boxAt(len, h, w, Math.sin(a) * r, h / 2, Math.cos(a) * r, P.ivory, { ...bare, rot: [0, a, 0] });
    b.boxAt(len * 1.02, 0.1, w + 0.16, Math.sin(a) * r, h + 0.04, Math.cos(a) * r, P.trim, { ...bare, rot: [0, a, 0] });
  }
  for (let i = 0; i < n; i++) {
    const [a0, a1] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
    const p = (a: number, r: number) => [Math.sin(a) * r, 0.36, Math.cos(a) * r] as const;
    b.tris([...p(a0, inner), ...p(a0, outer), ...p(a1, outer), ...p(a0, inner), ...p(a1, outer), ...p(a1, inner)], i % 2 ? '#2fb0c0' : '#38bccb', bare);
    if (i % 4 === 0) b.ball(0.13, Math.sin(a0) * 7.7, 0.42, Math.cos(a0) * 7.7, '#bff4ff', { mode: MODE.lamp, glow: 1.9 }, undefined, 6);
  }
  return b.build();
}

/** What stands in the fountain when nobody is celebrating anything: a chrome planet. */
export function planet() {
  const b = new GeoBuilder();
  b.cyl(1.2, 2.2, 1.6, 20, 0, 0.3, 0, P.ivory, bare);
  b.ball(2.6, 0, 4.4, 0, '#ffffff', { mode: MODE.chrome }, undefined, 32);
  b.torus(3.9, 0.16, 0, 4.4, 0, P.brass, { mode: MODE.chrome, rot: [Math.PI / 2 + 0.4, 0.2, 0] }, 48, 8);
  return b.build();
}
