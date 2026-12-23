import { BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, LatheGeometry, SphereGeometry, TorusGeometry, Vector2 } from 'three';
import { MODE, type GeoBuilder, type PartOptions } from '../gfx/geo';
import { LIGHT, PALETTE as P } from '../gfx/palette';

const bare: PartOptions = { mode: MODE.bare };

export type WindowLook = { arched?: boolean; /** A colour that shines by itself, day or night. */ glass?: string; frame?: string; bars?: boolean; shutter?: string; balcony?: boolean; glow?: number; sill?: boolean };

/** One window with everything round it. Local +Z points outwards, and `y` is the bottom of the glass. */
export function pane(b: GeoBuilder, detail: boolean, x: number, y: number, z: number, yaw: number, w: number, h: number, o: WindowLook = {}) {
  const frame = o.frame ?? P.trim;
  const [a, r] = [w / 2, o.arched ? w / 2 : 0];
  const id = b.newId();
  const glass: PartOptions = { mode: o.glass ? MODE.lamp : MODE.window, glow: o.glow ?? 1.7, id };
  b.group([x, y, z], yaw, () => {
    b.box(w + 0.24, h + 0.12, 0.1, 0, -0.06, 0, frame, bare);
    b.tris([-a, 0, 0.07, a, 0, 0.07, a, h, 0.07, -a, 0, 0.07, a, h, 0.07, -a, h, 0.07], o.glass ?? P.glass, glass);
    if (o.arched) {
      const n = detail ? 10 : 6;
      const fan: number[] = [];
      const rim: number[] = [];
      for (let i = 0; i < n; i++) {
        const [p, q] = [(i / n) * Math.PI, ((i + 1) / n) * Math.PI];
        fan.push(0, h, 0.07, Math.cos(p) * r, h + Math.sin(p) * r, 0.07, Math.cos(q) * r, h + Math.sin(q) * r, 0.07);
        rim.push(0, h, 0.05, Math.cos(p) * (r + 0.12), h + Math.sin(p) * (r + 0.12), 0.05, Math.cos(q) * (r + 0.12), h + Math.sin(q) * (r + 0.12), 0.05);
      }
      b.tris(rim, frame, bare);
      b.tris(fan, o.glass ?? P.glass, glass);
      b.box(0.24, 0.42, 0.18, 0, h + r - 0.02, 0.05, frame, bare);
    } else if (detail) b.box(w + 0.5, 0.16, 0.24, 0, h + 0.1, 0.08, frame);
    if (!detail) return;
    if (o.bars !== false) {
      b.box(0.07, h + r, 0.05, 0, 0, 0.08, frame, bare);
      b.box(w, 0.07, 0.05, 0, h * 0.62, 0.08, frame, bare);
    }
    if (o.sill !== false) b.box(w + 0.4, 0.1, 0.28, 0, -0.16, 0.1, frame);
    if (o.shutter) for (const s of [-1, 1]) b.box(w * 0.42, h, 0.06, s * (w * 0.74 + 0.08), 0, 0.03, o.shutter, bare);
    if (o.balcony) balcony(b, w + 0.9, 0);
  });
}

function balcony(b: GeoBuilder, w: number, y: number) {
  b.box(w, 0.14, 0.62, 0, y - 0.3, 0.32, P.ivoryShade);
  b.box(w, 0.05, 0.05, 0, y + 0.62, 0.6, P.metal, bare);
  const n = Math.round(w / 0.28);
  for (let i = 0; i <= n; i++) b.box(0.035, 0.78, 0.035, -w / 2 + (i / n) * w, y - 0.16, 0.6, P.metal, bare);
  for (const s of [-1, 1]) b.box(0.05, 0.05, 0.6, (s * w) / 2, y + 0.62, 0.3, P.metal, bare);
}

/** A band of mouldings round a box, deepest at the top. */
export function cornice(b: GeoBuilder, w: number, d: number, y: number, z: number, color: string, size = 1) {
  b.box(w + 0.3 * size, 0.18 * size, d + 0.3 * size, 0, y, z, color);
  b.box(w + 0.62 * size, 0.2 * size, d + 0.62 * size, 0, y + 0.18 * size, z, color);
  b.box(w + 0.95 * size, 0.14 * size, d + 0.95 * size, 0, y + 0.38 * size, z, color);
}

/** Four sloping sides and a flat top, the roof of every grand hotel. */
export function mansard(b: GeoBuilder, w: number, d: number, y: number, z: number, h: number, inset: number, color: string) {
  const [a, c] = [w / 2, d / 2];
  const [p, q] = [a - inset, c - inset];
  const side = (x0: number, z0: number, x1: number, z1: number, x2: number, z2: number, x3: number, z3: number) =>
    b.tris([x0, y, z + z0, x1, y, z + z1, x2, y + h, z + z2, x0, y, z + z0, x2, y + h, z + z2, x3, y + h, z + z3], color);
  side(-a, c, a, c, p, q, -p, q);
  side(a, -c, -a, -c, -p, -q, p, -q);
  side(a, c, a, -c, p, -q, p, q);
  side(-a, -c, -a, c, -p, q, -p, -q);
  b.box(p * 2 + 0.3, 0.2, q * 2 + 0.3, 0, y + h - 0.1, z, P.ivory);
}

export function dome(b: GeoBuilder, x: number, y: number, z: number, r: number, h: number, color: string, seg = 20) {
  b.add(new SphereGeometry(1, seg, 9, 0, Math.PI * 2, 0, Math.PI / 2), x, y, z, color, {}, [r, h, r]);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    b.group([x, y, z], a, () => b.add(new TorusGeometry(1, 0.03, 4, 9, Math.PI / 2), 0, 0, 0, P.brass, bare, [r * 1.01, h * 1.01, 2]));
  }
  b.cyl(r * 0.22, r * 0.28, r * 0.42, 10, x, y + h - 0.08, z, P.ivory);
  b.ball(r * 0.17, x, y + h + r * 0.5, z, P.brass, { mode: MODE.chrome }, undefined, 10);
  b.cyl(0.02, 0.06, r * 0.9, 5, x, y + h + r * 0.6, z, P.brass, bare);
}

/** Turned by a profile of [radius, height] pairs. */
export function lathe(b: GeoBuilder, profile: [number, number][], x: number, y: number, z: number, color: string, seg = 16, o: PartOptions = bare) {
  return b.add(new LatheGeometry(profile.map(([r, h]) => new Vector2(r, h)), seg), x, y, z, color, o);
}

export function column(b: GeoBuilder, x: number, z: number, h: number, r: number, color: string, trim: string, seg = 14, y = 0) {
  b.box(r * 2.9, 0.28, r * 2.9, x, y, z, trim, bare);
  lathe(b, [[r * 1.35, 0.28], [r * 1.35, 0.4], [r * 1.05, 0.5], [r, 0.62], [r * 0.86, h - 0.75], [r * 1.0, h - 0.68], [r * 0.9, h - 0.6], [r * 1.35, h - 0.28]], x, y, z, color, seg);
  b.box(r * 3, 0.28, r * 3, x, y + h - 0.28, z, trim, bare);
}

/** A stone railing along X, centred. */
export function balustrade(b: GeoBuilder, length: number, detail: boolean) {
  b.box(length, 0.16, 0.42, 0, 0, 0, P.ivory);
  b.box(length, 0.14, 0.4, 0, 0.82, 0, P.ivory);
  const n = Math.round(length / 0.42);
  if (detail) for (let i = 0; i < n; i++) lathe(b, [[0.07, 0], [0.1, 0.12], [0.12, 0.24], [0.06, 0.46], [0.09, 0.62], [0.07, 0.68]], -length / 2 + ((i + 0.5) / n) * length, 0.15, 0, P.ivoryShade, 6);
  else b.box(length, 0.7, 0.16, 0, 0.15, 0, P.ivoryShade, bare);
  for (const s of [-1, 1]) {
    b.box(0.5, 1.05, 0.5, (s * length) / 2, 0, 0, P.ivory);
    b.ball(0.22, (s * length) / 2, 1.24, 0, P.ivory, undefined, undefined, 8);
  }
}

/** Striped cloth over a shop front, sloping out towards +Z. */
export function awning(b: GeoBuilder, w: number, x: number, y: number, z: number, out: number, colors: [string, string]) {
  const n = Math.max(4, Math.round(w / 0.5));
  for (let i = 0; i < n; i++) {
    const [l, r] = [x - w / 2 + (i / n) * w, x - w / 2 + ((i + 1) / n) * w];
    const c = colors[i % 2]!;
    b.tris([l, y - out * 0.42, z + out, r, y - out * 0.42, z + out, r, y, z, l, y - out * 0.42, z + out, r, y, z, l, y, z], c);
    b.tris([l, y - out * 0.42 - 0.26, z + out, r, y - out * 0.42 - 0.26, z + out, r, y - out * 0.42, z + out, l, y - out * 0.42 - 0.26, z + out, r, y - out * 0.42, z + out, l, y - out * 0.42, z + out], c, bare);
    // Seen from under it as well.
    b.tris([r, y - out * 0.42, z + out, l, y - out * 0.42, z + out, r, y - 0.02, z, r, y - 0.02, z, l, y - out * 0.42, z + out, l, y - 0.02, z], c, bare);
  }
}

const FONT: Record<string, string> = {
  A: '01110100011000111111100011000110001', B: '11110100011000111110100011000111110', C: '01110100011000010000100001000101110', D: '11110100011000110001100011000111110',
  E: '11111100001000011110100001000011111', F: '11111100001000011110100001000010000', G: '01110100011000010111100011000101110', H: '10001100011000111111100011000110001',
  I: '11111001000010000100001000010011111', K: '10001100101010011000101001001010001', L: '10000100001000010000100001000011111', M: '10001110111010110101100011000110001',
  N: '10001110011010110011100011000110001', O: '01110100011000110001100011000101110', R: '11110100011000111110101001001010001', S: '01111100001000001110000010000111110',
  T: '11111001000010000100001000010000100', U: '10001100011000110001100011000101110', V: '10001100011000110001100010101000100', X: '10001100010101000100010101000110001', Y: '10001100010101000100001000010000100', ' ': '0'.repeat(35),
};

/** Marquee lettering made of bulbs, centred on x and standing on y. */
export function bulbText(b: GeoBuilder, text: string, x: number, y: number, z: number, height: number, color: string, glow = 3.4) {
  const step = height / 7;
  const wide = text.length * 6 * step - step;
  [...text].forEach((letter, i) => {
    const dots = FONT[letter];
    if (!dots) throw new Error(`no bulbs for ${letter}`);
    [...dots].forEach((on, k) => {
      if (on === '0') return;
      b.ico(step * 0.4, 0, x - wide / 2 + (i * 6 + (k % 5)) * step + step * 0.5, y + (6 - Math.floor(k / 5)) * step + step * 0.5, z, color, { mode: MODE.bulb, glow, id: b.newId() });
    });
  });
}

/** A wall lamp: bracket and glowing globe, standing out from a wall towards +Z. */
export function wallLamp(b: GeoBuilder, x: number, y: number, z: number, yaw = 0) {
  b.group([x, y, z], yaw, () => {
    b.box(0.14, 0.4, 0.06, 0, -0.2, 0.03, P.brass, bare);
    b.box(0.05, 0.05, 0.3, 0, -0.05, 0.16, P.brass, bare);
    b.ball(0.16, 0, 0.1, 0.32, LIGHT.lamp, { mode: MODE.lamp, glow: 2 }, undefined, 8);
  });
}

/** Skirting, panels and a rail along a wall, all facing +Z. */
export function wallPanels(b: GeoBuilder, x0: number, x1: number, z: number, h: number, wood: string, gold: string) {
  const w = x1 - x0;
  b.box(w, h, 0.08, (x0 + x1) / 2, 0, z, wood, bare);
  b.box(w, 0.1, 0.16, (x0 + x1) / 2, h, z, gold, bare);
  b.box(w, 0.26, 0.14, (x0 + x1) / 2, 0, z, P.coal, bare);
  const n = Math.max(1, Math.round(w / 1.3));
  for (let i = 0; i < n; i++) {
    const [cx, pw] = [x0 + ((i + 0.5) / n) * w, w / n - 0.32];
    for (const [bw, bh, bx, by] of [[pw, 0.035, 0, h * 0.86], [pw, 0.035, 0, h * 0.3], [0.035, h * 0.56, -pw / 2, h * 0.3], [0.035, h * 0.56, pw / 2, h * 0.3]] as const) b.box(bw, bh, 0.03, cx + bx, by, z + 0.05, gold, bare);
  }
}

/** A flat disc facing up. */
export const disc = (r: number, seg: number) => new CylinderGeometry(r, r, 0.02, seg);
export const slab = (w: number, h: number, d: number) => new BoxGeometry(w, h, d);

/** Pulls a flat outline through a series of cross-sections, joined into one smooth skin. */
export function loft(rows: [number, number, number][][]): BufferGeometry {
  const [n, m] = [rows.length, rows[0]!.length];
  const pos = rows.flat(2);
  const index: number[] = [];
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < m - 1; j++) {
    const a = i * m + j;
    index.push(a, a + 1, a + m, a + 1, a + m + 1, a + m);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
