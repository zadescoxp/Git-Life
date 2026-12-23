import { beside, GANGWAY, halfBeam, SHIP, type Spot } from '@commit-city/shared';
import { BufferAttribute, BufferGeometry, Shape, ShapeGeometry } from 'three';
import { AREA } from '../casino/print';
import { GeoBuilder, MODE, type PartOptions } from '../gfx/geo';
import type { InstanceItem } from '../gfx/instances';
import { LIGHT, PALETTE as P } from '../gfx/palette';
import type { SceneParts, SetSpec } from '../theme/types';
import { bulbText, pane, wallPanels } from './architecture';
import { fitOut, join, panel, planter, sofa, theBar } from './interior';

const { salon, wall, doorHalf, bow, stern, beam } = SHIP;
const [HX, HZ, TOP] = [salon.hx, salon.hz, salon.height];
const bare: PartOptions = { mode: MODE.bare };
const chrome: PartOptions = { mode: MODE.chrome };
const lampOf = (glow: number): PartOptions => ({ mode: MODE.lamp, glow });

// Its own livery: white over midnight blue, a teal stripe, and striped funnels with a ringed planet.
const WHITE = '#fff6e8';
const HULL = '#1b2a6b';
const TEAL = '#1fa59a';
const TEAK = '#d08a4e';
const ROOF = TOP + 0.1;
/** The big openings in the salon's walls: [from, to] along the ship. The south side has slot machines instead. */
const WINDOWS = Array.from({ length: 7 }, (_, i) => [-16.5 + i * 5 - 0.1, -16.5 + i * 5 + 3.1] as const);
const SILL = 0.95;
const HEAD = 3.5;
/** Where the gangway comes aboard, along the ship. */
const GAP = GANGWAY.half + 0.15;
export const SHIP_BARTENDER: Spot = { x: SHIP.x + 16.95, z: SHIP.z + 0.8, yaw: -Math.PI / 2 };
export const TICKET_OFFICER: Spot = { x: SHIP.x + 2.5, z: GANGWAY.gate + 1.1, yaw: -0.5 };

/** The deck's outline at one height. The bow leans forward as it rises. */
function rim(n: number, height: number, inset = 0): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    // Closer together at the ends, where it curves.
    const t = (1 - Math.cos((i / n) * Math.PI)) / 2;
    const u = -bow + t * (bow + stern);
    const lean = Math.max(0, (-20 - u) / (bow - 20)) ** 2 * height * 1.5;
    out.push([u - lean, Math.max(0, halfBeam(u) - inset - Math.max(0, -height) * 0.35)]);
  }
  return out;
}

function hull(b: GeoBuilder, near: boolean) {
  const n = near ? 56 : 26;
  const bands: [number, number, string][] = [[-2.4, -1.15, HULL], [-1.15, 0.12, HULL], [0.12, 0.34, TEAL], [0.34, 1.0, WHITE]];
  for (const [y0, y1, color] of bands) {
    const [low, high] = [rim(n, y0), rim(n, y1)];
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
      const [a, c, d, e] = [low[i]!, low[i + 1]!, high[i + 1]!, high[i]!];
      // The way in from the gangway.
      const [u0, u1] = [a[0], c[0]];
      const quad = (p0: [number, number], p1: [number, number], p2: [number, number], p3: [number, number]) => {
        const v = [[p0[0], y0, s * p0[1]], [p1[0], y0, s * p1[1]], [p2[0], y1, s * p2[1]], [p3[0], y1, s * p3[1]]] as const;
        const turn = s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
        b.tris(turn.flatMap((k) => [...v[k]!]), color, bare);
        // The inside of the bulwark.
        if (y1 > 0.2) b.tris([...turn].reverse().flatMap((k) => [v[k]![0], v[k]![1], v[k]![2] - s * 0.14]), color === TEAL ? WHITE : color, bare);
      };
      if (s > 0 && y1 > 0.12 && u1 > -GAP && u0 < GAP) {
        if (u0 < -GAP) quad(a, [-GAP, beam], [-GAP, beam], e);
        if (u1 > GAP) quad([GAP, beam], c, d, [GAP, beam]);
        continue;
      }
      quad(a, c, d, e);
    }
    // The flat stern.
    const [a, d] = [low.at(-1)!, high.at(-1)!];
    b.tris([a[0], y0, a[1], a[0], y0, -a[1], d[0], y1, -d[1], a[0], y0, a[1], d[0], y1, -d[1], d[0], y1, d[1]], color, bare);
    if (y1 > 0.2) b.tris([a[0] - 0.14, y0, -a[1], a[0] - 0.14, y0, a[1], d[0] - 0.14, y1, d[1], a[0] - 0.14, y0, -a[1], d[0] - 0.14, y1, d[1], d[0] - 0.14, y1, -d[1]], WHITE, bare);
  }
  // A varnished rail on top, and portholes along the side.
  const top = rim(n, 1, 0.06);
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
    const [p, q] = [top[i]!, top[i + 1]!];
    const [u, v] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    if (s > 0 && Math.abs(u) < GAP + 0.6) continue;
    b.boxAt(Math.hypot(q[0] - p[0], q[1] - p[1]) + 0.04, 0.09, 0.26, u, 1.03, s * v, P.wood, { ...bare, rot: [0, -Math.atan2(s * (q[1] - p[1]), q[0] - p[0]), 0] });
  }
  for (const s of [-1, 1]) b.boxAt(0.12, 1.1, 0.3, s * GAP, 0.55, beam - 0.06, P.brass, chrome);
  b.boxAt(0.26, 0.09, halfBeam(stern) * 2, stern, 1.03, 0, P.wood, bare);
  if (near) for (const s of [-1, 1]) for (let i = 0; i < 15; i++) {
    const u = -13.6 + i * 2.5;
    if (s > 0 && Math.abs(u) < 2) continue;
    b.cyl(0.27, 0.27, 0.05, 14, u, -0.5, s * (halfBeam(u) - 0.16), P.brass, { ...bare, rot: [Math.PI / 2, 0, 0] });
    b.cyl(0.19, 0.19, 0.07, 14, u, -0.5, s * (halfBeam(u) - 0.16), LIGHT.window, { ...lampOf(1.1), rot: [Math.PI / 2, 0, 0] });
  }
}

/** Teak planks from bow to stern. */
function deck(b: GeoBuilder, near: boolean) {
  const outline = rim(48, 0);
  const shape = new Shape();
  outline.forEach(([u, v], i) => (i ? shape.lineTo(u, -v) : shape.moveTo(u, -v)));
  for (const [u, v] of [...outline].reverse()) shape.lineTo(u, v);
  b.add(new ShapeGeometry(shape).rotateX(-Math.PI / 2), 0, 0, 0, TEAK, bare);
  if (!near) return;
  for (let v = -10.5; v <= 10.5; v += 0.5) {
    const inside = outline.filter(([, half]) => half > Math.abs(v) + 0.1);
    const [u0, u1] = [inside[0]![0], inside.at(-1)![0]];
    const line = (x0: number, x1: number) => b.tris([x0, 0.006, v + 0.014, x1, 0.006, v + 0.014, x1, 0.006, v - 0.014, x0, 0.006, v + 0.014, x1, 0.006, v - 0.014, x0, 0.006, v - 0.014], '#8a4f2c', bare);
    if (Math.abs(v) < HZ + wall) {
      line(u0, -HX - wall);
      line(HX + wall, u1);
    } else line(u0, u1);
  }
}

/** The salon's outside walls, with real openings in them. */
function walls(b: GeoBuilder) {
  const out = HZ + wall / 2;
  // North: a row of picture windows.
  let from = -HX - wall;
  for (const [w0, w1] of [...WINDOWS, [HX + wall, HX + wall] as const]) {
    b.box(w0 - from, ROOF, wall, (w0 + from) / 2, 0, -out, WHITE, bare);
    if (w1 > w0) {
      const [w, x] = [w1 - w0, (w0 + w1) / 2];
      b.box(w, SILL, wall, x, 0, -out, WHITE, bare);
      b.box(w, ROOF - HEAD, wall, x, HEAD, -out, WHITE, bare);
      b.box(w, 0.08, wall + 0.12, x, SILL, -out, P.brass, bare);
      b.box(w, 0.08, wall + 0.12, x, HEAD - 0.08, -out, P.brass, bare);
      for (const s of [-1, 1]) b.box(0.08, HEAD - SILL, wall + 0.12, x + s * (w / 2 - 0.04), SILL, -out, P.brass, bare);
      b.box(0.05, HEAD - SILL, 0.05, x, SILL, -out, P.brass, bare);
    }
    from = w1;
  }
  for (const s of [-1, 1]) {
    b.box(wall, ROOF, HZ * 2, s * (HX + wall / 2), 0, 0, WHITE, bare);
    const [x0, x1] = [doorHalf, HX + wall];
    b.box(x1 - x0, ROOF, wall, (s * (x0 + x1)) / 2, 0, out, WHITE, bare);
    // The south side is lined with slot machines, so its windows are only lamps behind glass.
    for (const x of [4.2, 14.6, 17.4]) pane(b, true, s * x, 1.2, HZ + wall, 0, 1.5, 1.4, { arched: true, frame: P.brass, glass: LIGHT.window, glow: 0.9, sill: false });
    b.boxAt(0.18, HEAD, wall + 0.2, s * (doorHalf + 0.06), HEAD / 2, out, P.brass, chrome);
    for (const x of [-15, -5, 5, 15]) pane(b, false, s * (HX + wall), 1.2, x * 0.4, (s * Math.PI) / 2, 1.4, 1.4, { frame: P.brass, glass: LIGHT.window, glow: 0.9, sill: false });
  }
  b.box(doorHalf * 2, ROOF - HEAD, wall, 0, HEAD, out, WHITE, bare);
  bulbText(b, 'CASINO', 0, 3.72, HZ + wall + 0.08, 0.72, LIGHT.bulbGold, 3.2);
}

function tiers(b: GeoBuilder, near: boolean) {
  // The roof of the salon is the next deck up, and shades the promenade.
  const [rx, rz] = [HX + 1.8, beam - 0.75];
  b.box(rx * 2, 0.32, rz * 2, 0, ROOF, 0, WHITE);
  b.box(rx * 2 + 0.1, 0.12, rz * 2 + 0.1, 0, ROOF + 0.08, 0, TEAL, bare);
  for (const s of [-1, 1]) for (let i = 0; i < 11; i++) {
    const x = -19.5 + i * 3.9;
    if (s > 0 && Math.abs(x) < 1.5) continue;
    b.cyl(0.07, 0.07, ROOF, 8, x, 0, s * (rz - 0.35), WHITE, bare);
    if (near && i < 10) for (let k = 1; k < 6; k++) b.octa(0.07, x + k * 0.65, ROOF - 0.12 - Math.sin((k / 6) * Math.PI) * 0.3, s * (rz - 0.35), [LIGHT.bulbGold, LIGHT.bulbRed, LIGHT.bulbGreen, LIGHT.bulbBlue][k % 4]!, { mode: MODE.bulb, glow: 3, id: k + i * 7 });
  }
  const railing = (hx: number, hz: number, y: number) => {
    for (const s of [-1, 1]) {
      for (const h of near ? [0.35, 0.65, 0.95] : [0.95]) {
        b.box(hx * 2, 0.045, 0.045, 0, y + h, s * hz, h > 0.9 ? P.wood : WHITE, bare);
        b.box(0.045, 0.045, hz * 2, s * hx, y + h, 0, h > 0.9 ? P.wood : WHITE, bare);
      }
      if (near) for (let i = 0; i <= hx; i++) b.box(0.05, 0.95, 0.05, -hx + i * 2, y, s * hz, WHITE, bare);
    }
  };
  let y = ROOF + 0.32;
  railing(rx - 0.15, rz - 0.15, y);
  // Lifeboats hang along the second deck.
  for (const s of [-1, 1]) for (const x of [-13.5, -5.5, 5.5, 13.5]) {
    b.ball(1, x, y + 0.75, s * (rz - 0.75), P.carrot, bare, [1.75, 0.62, 0.62], 12);
    b.box(3.3, 0.16, 1.1, x, y + 0.72, s * (rz - 0.75), WHITE);
    for (const k of [-1, 1]) b.boxAt(0.09, 1.7, 0.09, x + k * 1.45, y + 0.85, s * (rz - 1.45), WHITE, bare);
  }
  const block = (x0: number, x1: number, hz: number, h: number, step: number, glass = LIGHT.window) => {
    const [w, x] = [x1 - x0, (x0 + x1) / 2];
    b.box(w, h, hz * 2, x, y, 0, WHITE, bare);
    b.box(w + 1, 0.24, hz * 2 + 1, x, y + h, 0, WHITE);
    b.box(w + 1.04, 0.09, hz * 2 + 1.04, x, y + h + 0.05, 0, TEAL, bare);
    const n = Math.floor((w - 1) / step);
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) pane(b, near, x + (i - (n - 1) / 2) * step, y + 0.75, s * hz, s > 0 ? 0 : Math.PI, step * 0.52, h * 0.42, { frame: P.brass, glass, glow: 1, sill: false, bars: false });
    y += h + 0.24;
  };
  block(-15.5, 14, 6.4, 2.5, 2);
  if (near) railing(13, 5.6, y);
  block(-12.5, 6, 4.6, 2.3, 1.8);
  // The bridge looks out over the bow from under a long visor.
  const bridge = y - 2.54;
  b.box(3.4, 2.3, 11, -13.3, bridge, 0, WHITE, bare);
  b.box(4, 0.2, 11.8, -13.5, bridge + 2.3, 0, TEAL);
  for (let i = 0; i < 8; i++) pane(b, near, -15, bridge + 1.05, -4.6 + i * 1.32, -Math.PI / 2, 1.12, 0.75, { frame: HULL, glass: '#8fd8ff', glow: 0.8, sill: false, bars: false });

  // Two raked funnels, striped like sticks of rock.
  for (const x of [-4.5, 2.6]) {
    const [seg, h, lean] = [near ? 22 : 12, 5.2, 0.24];
    const colors = [P.red, WHITE, P.red, WHITE, P.red, HULL];
    colors.forEach((c, i) => b.add(funnelRing(1.45, h / colors.length, seg), x + (i + 0.5) * (h / colors.length) * lean, y + ((i + 0.5) * h) / colors.length, 0, c, bare, [1.25, 1, 0.85]));
    b.add(funnelRing(1.2, 0.1, seg), x + h * lean, y + h + 0.02, 0, P.coal, bare, [1.25, 1, 0.85]);
    for (const s of [-1, 1]) {
      const [cx, cy] = [x + h * 0.52 * lean, y + h * 0.52];
      b.cyl(0.98, 0.98, 0.08, 24, cx, cy, s * 1.27, HULL, { ...bare, rot: [Math.PI / 2, 0, 0] });
      b.cyl(0.55, 0.55, 0.12, 20, cx, cy, s * 1.28, P.gold, { ...bare, rot: [Math.PI / 2, 0, 0] });
      b.boxAt(1.7, 0.16, 0.14, cx, cy, s * 1.3, '#ff7fae', { ...bare, rot: [0, 0, 0.35] });
    }
  }
  // A mast, dressed with lights to both ends of the ship.
  b.cyl(0.07, 0.13, 5.4, 8, -10.6, y, 0, WHITE, bare);
  b.box(0.1, 0.1, 3, -10.6, y + 3.8, 0, WHITE, bare);
  b.ball(0.16, -10.6, y + 5.5, 0, LIGHT.bulbRed, { mode: MODE.bulb, glow: 3, id: 2 }, undefined, 8);
  const peak: [number, number] = [-10.6, y + 5.2];
  for (const [ex, ey] of [[-bow + 0.5, 1.9], [stern - 0.6, 1.9]] as const) {
    b.cyl(0.05, 0.07, 1.9, 6, ex, 0, 0, WHITE, bare);
    const long = Math.hypot(ex - peak[0], ey - peak[1]);
    const n = Math.round(long / 1.1);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      b.octa(0.1, peak[0] + (ex - peak[0]) * t, peak[1] + (ey - peak[1]) * t - Math.sin(t * Math.PI) * 1.2, 0, [LIGHT.bulbGold, LIGHT.bulbRed, LIGHT.bulbGold, LIGHT.bulbBlue][i % 4]!, { mode: MODE.bulb, glow: 3.4, id: i });
    }
  }
}

function funnelRing(r: number, h: number, seg: number): BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const lean = 0.24 / 1.25;
  for (let i = 0; i < seg; i++) {
    const [a, c] = [(i / seg) * Math.PI * 2, ((i + 1) / seg) * Math.PI * 2];
    const at = (t: number, y: number) => [Math.cos(t) * r + y * lean, y, -Math.sin(t) * r];
    pos.push(...at(a, -h / 2), ...at(c, -h / 2), ...at(c, h / 2), ...at(a, -h / 2), ...at(c, h / 2), ...at(a, h / 2));
    for (const t of [a, c, c, a, c, a]) nor.push(Math.cos(t), 0, -Math.sin(t));
    pos.push(h / 2 * lean, h / 2, 0, ...at(a, h / 2), ...at(c, h / 2));
    nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  return g;
}

const POOL = { x: 26.4, z: 0, hx: 3, hz: 3.6 } as const;
const CHAIRS = [-1, 1].flatMap((s) => [22.6, 24.7, 26.8].map((x) => ({ x, z: s * 6.4, yaw: s > 0 ? Math.PI : 0 })));

/** What stands about on the open decks. */
function furniture(b: GeoBuilder) {
  const { x, z, hx, hz } = POOL;
  for (const s of [-1, 1]) {
    b.box(hx * 2 + 0.8, 0.45, 0.4, x, 0, z + s * (hz + 0.2), WHITE, bare);
    b.box(0.4, 0.45, hz * 2, x + s * (hx + 0.2), 0, z, WHITE, bare);
    b.box(hx * 2 + 0.9, 0.06, 0.5, x, 0.45, z + s * (hz + 0.2), TEAL, bare);
    b.box(0.5, 0.06, hz * 2, x + s * (hx + 0.2), 0.45, z, TEAL, bare);
    for (const d of [-0.22, 0.22]) b.torus(0.32, 0.03, x + d - hx - 0.1, 0.62, z + s * 1.6, P.trim, chrome, 12, 5);
  }
  b.box(hx * 2, 0.36, hz * 2, x, 0, z, '#3fd0e8', lampOf(0.42));
  for (let i = 0; i < 9; i++) b.boxAt(0.9, 0.01, 0.07, x - 2.2 + ((i * 1.7) % 4.4), 0.37, z - 3 + i * 0.75, '#d8fbff', lampOf(0.7));
  b.torus(0.42, 0.13, x + 0.8, 0.42, z - 1.4, '#ff7fae', { ...bare, rot: [Math.PI / 2, 0, 0] }, 18, 8);
  for (const c of CHAIRS) b.group([c.x, 0, c.z], c.yaw, () => {
    for (let i = 0; i < 7; i++) b.box(0.66, 0.05, 0.19, 0, 0.32, -0.55 + i * 0.2, i % 2 ? WHITE : P.red, bare);
    for (let i = 0; i < 4; i++) b.boxAt(0.66, 0.05, 0.19, 0, 0.42 + i * 0.15, -0.7 - i * 0.12, i % 2 ? P.red : WHITE, { ...bare, rot: [0.9, 0, 0] });
    for (const s of [-1, 1]) for (const k of [-0.5, 0.6]) b.box(0.05, 0.33, 0.05, s * 0.3, 0, k, P.wood, bare);
  });
  // The foredeck: a winch, bollards and coiled rope.
  b.cyl(0.5, 0.6, 0.5, 14, -28.5, 0, 0, HULL, bare);
  b.cyl(0.3, 0.3, 0.45, 14, -28.5, 0.5, 0, P.brass, chrome);
  for (const s of [-1, 1]) {
    for (const u of [-25.5, -31]) for (const k of [-0.3, 0.3]) {
      b.cyl(0.16, 0.16, 0.45, 10, u + k, 0, s * (halfBeam(u) - 1.4), HULL, bare);
      b.cyl(0.22, 0.22, 0.08, 10, u + k, 0.45, s * (halfBeam(u) - 1.4), P.brass, bare);
    }
    for (let i = 0; i < 4; i++) b.torus(0.5 - i * 0.07, 0.05, -22.5, 0.06 + i * 0.07, s * 6, '#e8cf9a', { ...bare, rot: [Math.PI / 2, 0, 0] }, 16, 6);
  }
}

/** The way aboard, with its gate, its lit arch and the ticket desk. World coordinates less the ship's x. */
function gangway() {
  const b = new GeoBuilder();
  const { gate, half } = GANGWAY;
  const to = SHIP.z + beam;
  const long = gate + 0.6 - to;
  const mid = (gate + 0.6 + to) / 2;
  b.box(half * 2 + 0.2, 0.16, long, 0, -0.15, mid, P.wood, bare);
  b.box(half * 2 - 0.5, 0.012, long, 0, 0.01, mid, P.velvet, bare);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const z = to + 0.4 + (i * (long - 1.2)) / 4;
      b.cyl(0.045, 0.05, 1.05, 8, s * half, 0, z, P.brass, chrome);
      b.ball(0.08, s * half, 1.1, z, LIGHT.bulbGold, { mode: MODE.bulb, glow: 2.6, id: i }, undefined, 8);
    }
    for (const y of [0.5, 0.95]) b.box(0.05, 0.05, long - 1, s * half, y, mid, P.velvet, bare);
    // The arch.
    b.box(0.34, 3.5, 0.34, s * 3.1, 0, gate, WHITE, bare);
    b.box(0.5, 0.3, 0.5, s * 3.1, 0, gate, TEAL, bare);
    for (let i = 0; i < 6; i++) b.boxAt(0.36, 0.2, 0.36, s * 3.1, 0.6 + i * 0.5, gate, P.red, bare);
    b.ball(0.24, s * 3.1, 4.75, gate, P.gold, chrome, undefined, 10);
    // Railings either side of the gate, up to the old ones.
    b.box(4.6 - half - 0.1, 0.16, 0.42, (s * (4.6 + half + 0.1)) / 2, 0, gate + 0.2, P.ivory);
    b.box(4.6 - half - 0.1, 0.14, 0.4, (s * (4.6 + half + 0.1)) / 2, 0.82, gate + 0.2, P.ivory);
    b.box(4.6 - half - 0.1, 0.7, 0.16, (s * (4.6 + half + 0.1)) / 2, 0.15, gate + 0.2, P.ivoryShade, bare);
    b.box(0.4, 1.2, 0.5, s * (half + 0.1), 0, gate + 0.2, P.ivory);
    b.ball(0.2, s * (half + 0.1), 1.38, gate + 0.2, P.brass, chrome, undefined, 10);
    // Two leaves of the gate, always shut: the officer lets you through.
    for (let i = 0; i < 5; i++) b.box(0.05, 0.92, 0.05, s * (0.12 + i * 0.2), 0.08, gate + 0.1, P.brass, chrome);
    for (const y of [0.12, 0.94]) b.box(half - 0.06, 0.06, 0.07, (s * half) / 2, y, gate + 0.1, P.brass, chrome);
  }
  b.box(6.6, 1.15, 0.3, 0, 3.45, gate, HULL, bare);
  for (const y of [3.4, 4.58]) b.box(6.7, 0.08, 0.36, 0, y, gate, P.brass, bare);
  bulbText(b, 'MERRY MERGE', 0, 3.74, gate + 0.2, 0.58, LIGHT.bulbGold, 3.4);
  // The desk.
  b.group([4.6, 0, gate + 1.35], -0.12, () => {
    b.box(1.9, 1.02, 0.7, 0, 0, 0, HULL, bare);
    b.box(2.1, 0.08, 0.86, 0, 1.02, 0, P.wood, bare);
    for (const s of [-1, 1]) b.box(0.08, 1.3, 0.08, s * 0.95, 1.1, -0.2, P.brass, chrome);
    b.box(2.2, 1.5, 0.08, 0, 1.35, -0.24, P.brass, bare);
    for (let i = 0; i < 8; i++) b.box(0.28, 0.09, 0.8, -0.98 + i * 0.28, 2.9, 0.1, i % 2 ? WHITE : P.red);
  });
  return b.build();
}

/** The salon from the inside: panelling, a painted ceiling and a carpet, all in sea colours. */
function room() {
  const b = new GeoBuilder();
  const wallpaper = '#0b4f63';
  const strip = (x0: number, x1: number, z: number, yaw: number, y0: number, y1: number) => b.group([0, 0, 0], yaw, () => b.box(x1 - x0, y1 - y0, 0.05, (x0 + x1) / 2, y0, -z + 0.025, wallpaper, bare));
  // North, round the windows.
  strip(-HX, HX, HZ, 0, HEAD, TOP);
  let from = -HX;
  for (const [w0, w1] of [...WINDOWS, [HX, HX] as const]) {
    if (w0 > from) strip(from, w0, HZ, 0, 0, HEAD);
    from = w1;
  }
  b.group([0, 0, 0], 0, () => wallPanels(b, -HX, HX, -HZ + 0.07, SILL - 0.12, WHITE, P.brass));
  b.group([0, 0, 0], Math.PI, () => {
    for (const s of [-1, 1]) {
      const [x0, x1] = s < 0 ? [-HX, -doorHalf] : [doorHalf, HX];
      b.box(x1 - x0, TOP, 0.05, (x0 + x1) / 2, 0, -HZ + 0.025, wallpaper, bare);
      wallPanels(b, x0, x1, -HZ + 0.08, SILL, WHITE, P.brass);
      for (const x of [4.2, 14.6, 17.4]) pane(b, true, s * x, 1.6, -HZ + 0.06, 0, 1.3, 1.1, { arched: true, frame: P.brass, glass: '#4f9bff', glow: 0.6, sill: false });
    }
    b.box(doorHalf * 2, TOP - HEAD, 0.05, 0, HEAD, -HZ + 0.025, wallpaper, bare);
  });
  for (const s of [-1, 1]) b.group([0, 0, 0], (s * Math.PI) / 2, () => {
    b.box(HZ * 2, TOP, 0.05, 0, 0, -HX + 0.025, wallpaper, bare);
    wallPanels(b, -HZ, HZ, -HX + 0.08, SILL, WHITE, P.brass);
    b.box(HZ * 2, 0.24, 0.24, 0, TOP - 0.42, -HX + 0.12, P.brass, bare);
  });
  for (const s of [-1, 1]) {
    b.box(HX * 2, 0.24, 0.24, 0, TOP - 0.42, s * (HZ - 0.12), P.brass, bare);
    for (let i = 0; i < 40; i++) b.octa(0.055, -HX + 0.4 + i * 0.98, TOP - 0.5, s * (HZ - 0.3), i % 2 ? '#7fe8d8' : LIGHT.bulbGold, lampOf(2.6));
  }

  // The carpet: rings like ripples, on deep blue, with a gold border.
  const flat = (x0: number, z0: number, x1: number, z1: number, y: number, color: string) => b.tris([x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z1, x1, y, z0, x0, y, z0], color, bare);
  flat(-HX, -HZ, HX, HZ, 0.012, '#f0dcc0');
  flat(-HX + 0.8, -HZ + 0.8, HX - 0.8, HZ - 1.9, 0.016, P.gold);
  flat(-HX + 0.95, -HZ + 0.95, HX - 0.95, HZ - 2.05, 0.02, '#14306b');
  const ring = (x: number, z: number, r: number, w: number, y: number, color: string) => {
    for (let i = 0; i < 20; i++) {
      const [a, c] = [(i / 20) * Math.PI * 2, ((i + 1) / 20) * Math.PI * 2];
      const at = (t: number, q: number) => [x + Math.cos(t) * q, y, z - Math.sin(t) * q];
      b.tris([...at(a, r - w), ...at(a, r), ...at(c, r), ...at(a, r - w), ...at(c, r), ...at(c, r - w)], color, bare);
    }
  };
  for (let i = 0; i < 9; i++) for (let k = 0; k < 3; k++) {
    const [x, z] = [-15.6 + i * 3.9, -5 + k * 4.05 + (i % 2 ? 0.9 : -0.6)];
    if (Math.abs(z) > 6) continue;
    ring(x, z, 1.25, 0.16, 0.024, '#1fa59a');
    ring(x, z, 0.85, 0.12, 0.024, '#3f6fd8');
    ring(x, z, 0.45, 0.45, 0.024, i % 2 ? '#c01f3c' : P.gold);
  }
  flat(-1.2, 1.4, 1.2, HZ, 0.028, P.velvet);
  for (const s of [-1, 1]) flat(s * 1.05 - 0.05, 1.4, s * 1.05 + 0.05, HZ, 0.032, P.gold);

  // Lamps like ships' wheels.
  for (const x of LAMPS) b.group([x, TOP - 1.05, -1], 0, () => {
    b.cyl(0.03, 0.03, 1, 6, 0, 0, 0, P.brass, bare);
    b.torus(1, 0.06, 0, 0, 0, P.brass, { ...chrome, rot: [Math.PI / 2, 0, 0] }, 28, 6);
    b.torus(0.4, 0.045, 0, 0, 0, P.brass, { ...chrome, rot: [Math.PI / 2, 0, 0] }, 18, 6);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      b.boxAt(1.3, 0.05, 0.05, Math.cos(a) * 0.65, 0, -Math.sin(a) * 0.65, P.wood, { ...bare, rot: [0, a, 0] });
      b.ball(0.12, Math.cos(a) * 1, -0.14, -Math.sin(a) * 1, LIGHT.warm, lampOf(2.6), undefined, 8);
    }
    b.ball(0.2, 0, -0.14, 0, '#ffd48a', lampOf(1.6), undefined, 10);
  });

  b.group([BAR_X, 0, 0], -Math.PI / 2, () => theBar(b, 4));
  for (const s of [-1, 1]) {
    sofa(b, -18.3, s * 2.6, Math.PI / 2, TEAL);
    planter(b, -18.2, s * 6.9);
    planter(b, 18.2, s * 6.9);
  }
  b.cyl(0.62, 0.62, 0.06, 18, -16.6, 0.46, 0, P.wood, bare);
  b.cyl(0.08, 0.3, 0.46, 10, -16.6, 0, 0, P.brass, chrome);
  return b.build();
}
const LAMPS = [-11.5, 0, 11.5];
const BAR_X = 15.7;

function ceiling() {
  const b = new GeoBuilder();
  b.tris([-HX, TOP, HZ, -HX, TOP, -HZ, HX, TOP, -HZ, -HX, TOP, HZ, HX, TOP, -HZ, HX, TOP, HZ], '#0d2350', bare);
  for (let i = -3; i <= 3; i++) b.box(0.28, 0.24, HZ * 2, i * 5.2, TOP - 0.24, 0, WHITE, bare);
  for (const z of [-4, 0, 4]) b.box(HX * 2, 0.16, 0.24, 0, TOP - 0.16, z, WHITE, bare);
  for (let i = 0; i < 70; i++) b.octa(i % 6 ? 0.04 : 0.075, (((i * 0.618034) % 1) * 2 - 1) * HX, TOP - 0.05, (((i * 0.754878 + 0.37) % 1) * 2 - 1) * HZ, i % 3 ? '#bff4ff' : '#ffd27a', { ...lampOf(1.6), id: i });
  return b.build();
}

/** The ship, the way aboard and the casino inside it. */
export function ship(): SceneParts {
  const parts: SceneParts = { sets: [], lights: [], occluders: [], colliders: [], props: [], stickers: [] };
  const origin: InstanceItem[] = [{ x: SHIP.x, z: SHIP.z }];
  const add = (name: string, items: InstanceItem[], levels: SetSpec['levels'], zone: SetSpec['zone'], print = false) => parts.sets.push({ name, items, levels, zone, print });

  const outside = (near: boolean) => {
    const b = new GeoBuilder();
    hull(b, near);
    deck(b, near);
    walls(b);
    tiers(b, near);
    if (near) furniture(b);
    return b.build();
  };
  add('ship', origin, [{ geometries: [outside(true)], maxDistance: 62, castShadow: true }, { geometries: [outside(false)], maxDistance: 1000, castShadow: true }], 'outside');
  add('gangway', [{ x: SHIP.x, z: 0 }], [{ geometries: [gangway()], maxDistance: 160, castShadow: true }], 'outside');
  add('ship-signs', origin, [{ geometries: [join([panel(AREA.hull, 9, 0, ROOF + 2.55, 6.46), panel(AREA.hull, 9, 0, ROOF + 2.55, -6.46, Math.PI)])], maxDistance: 400 }], 'outside', true);
  add('ticket-sign', [{ x: SHIP.x + 4.6, z: GANGWAY.gate + 1.35, yaw: -0.12 }], [{ geometries: [panel(AREA.ticket, 2.05, 0, 2.1, -0.19)], maxDistance: 60 }], 'outside', true);
  add('salon', origin, [{ geometries: [room()], maxDistance: 400, castShadow: true }], 'salon');
  add('salon-ceiling', origin, [{ geometries: [ceiling()], maxDistance: 400 }], 'salon');
  add('salon-signs', origin, [{ geometries: [join([
    panel(AREA.shipBar, 4, HX - 0.35, 4.05, 0, -Math.PI / 2),
    panel(AREA.poster[0]!, 1.1, -HX + 0.12, 2.6, 0, Math.PI / 2),
    ...[-1, 1].map((s) => panel(AREA.poster[s > 0 ? 1 : 0]!, 1.05, s * 5.7, 2.5, HZ - 0.12, Math.PI)),
  ])], maxDistance: 400 }], 'salon', true);
  fitOut(parts, 'salon');
  const stools = [-3, -1.6, 0.2, 1.8, 3.2].map((z) => ({ x: SHIP.x + BAR_X - 1.15, z: SHIP.z + z }));
  parts.sets.find((s) => s.name === 'salon-stools')!.items.push(...stools);

  // Light.
  for (const x of LAMPS) parts.lights.push({ x: SHIP.x + x, z: SHIP.z - 1, radius: 8.5, reach: 4.4, color: '#ffb45e', strength: 0.8 });
  for (const s of [-1, 1]) parts.lights.push({ x: SHIP.x + s * 6, z: SHIP.z + 5.6, radius: 6, reach: 3.4, color: '#4fb0ff', strength: 0.35 }, { x: SHIP.x + 14.6, z: SHIP.z + s * 2.2, radius: 5, reach: 3.2, color: '#ff9a4d', strength: 0.55 });
  parts.lights.push({ x: SHIP.x - 16.4, z: SHIP.z, radius: 6, reach: 3.4, color: '#ff7f5a', strength: 0.5 });
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) parts.lights.push({ x: SHIP.x - 17.5 + i * 7, z: SHIP.z + s * 9.8, radius: 5.4, reach: 4, color: LIGHT.window, strength: 0.85 });
  for (const x of [-24, -31, 22, 30]) parts.lights.push({ x: SHIP.x + x, z: SHIP.z, radius: 9, reach: 5, color: LIGHT.warm, strength: 0.7 });
  parts.lights.push({ x: SHIP.x + POOL.x, z: SHIP.z, radius: 7, reach: 3, color: '#3fd0e8', strength: 0.7 });
  parts.lights.push({ x: GANGWAY.x, z: GANGWAY.gate + 2.6, radius: 8, reach: 4.6, color: LIGHT.lamp, strength: 1.5 }, { x: GANGWAY.x, z: GANGWAY.gate - 3, radius: 6, reach: 4, color: LIGHT.lamp, strength: 0.9 });

  // Solid things. The rails are looked after by the physics, which never lets anyone past them.
  const solid = (x: number, z: number, hx: number, hz: number, height: number, y = 0, blocksCamera = false) => parts.colliders.push({ shape: 'box', x: SHIP.x + x, y, z: SHIP.z + z, hx, hz, height, blocksCamera });
  const out = HZ + wall / 2;
  solid(0, -out, HX + wall, wall / 2, ROOF, 0, true);
  for (const s of [-1, 1]) {
    solid(s * (HX + wall / 2), 0, wall / 2, HZ, ROOF, 0, true);
    solid((s * (HX + wall + doorHalf)) / 2, out, (HX + wall - doorHalf) / 2, wall / 2, ROOF, 0, true);
    solid(-18.3, s * 2.6, 0.5, 1.4, 0.55);
    for (const x of [-18.2, 18.2]) parts.colliders.push({ shape: 'cylinder', x: SHIP.x + x, y: 0, z: SHIP.z + s * 6.9, hx: 0.42, hz: 0, height: 0.8 });
    // Bulwarks, for things that roll and people who are thrown. Good enough along the straight sides.
    for (const [x, hx] of s > 0 ? [[-8.6, 7.2], [11.6, 10.2]] as const : [[3.9, 18]] as const) solid(x, s * (beam - 0.05), hx, 0.12, 1.05);
  }
  solid(0, out, doorHalf, wall / 2, ROOF - HEAD, HEAD, true);
  solid(0, 0, HX + 1.8, beam - 0.75, 0.6, ROOF - 0.05, true);
  solid(BAR_X, 0, 0.45, 4.1, 1.1);
  solid(BAR_X + 2.75, 0, 0.35, 4, 4);
  for (const s of [-1, 1]) solid(BAR_X + 1.4, s * 4.05, 1.4, 0.1, 1.1);
  parts.colliders.push({ shape: 'cylinder', x: SHIP.x - 16.6, y: 0, z: SHIP.z, hx: 0.6, hz: 0, height: 0.52 });
  solid(POOL.x, POOL.z, POOL.hx + 0.4, POOL.hz + 0.4, 0.5);
  parts.colliders.push({ shape: 'cylinder', x: SHIP.x - 28.5, y: 0, z: SHIP.z, hx: 0.55, hz: 0, height: 0.95 });
  for (const c of CHAIRS) solid(c.x, c.z, 0.36, 0.75, 0.36);
  parts.colliders.push({ shape: 'box', x: SHIP.x + 4.6, y: 0, z: GANGWAY.gate + 1.35, hx: 1, hz: 0.38, height: 3, yaw: -0.12 });
  for (const s of [-1, 1]) parts.colliders.push({ shape: 'box', x: GANGWAY.x + s * 3.1, y: 0, z: GANGWAY.gate, hx: 0.2, hz: 0.2, height: 4.6 });
  parts.occluders.push({ x: SHIP.x + BAR_X, z: SHIP.z, yaw: 0, hx: 0.4, hz: 4 }, { x: SHIP.x, z: SHIP.z, yaw: 0, hx: HX, hz: HZ, strength: 0.5 }, { ...beside({ x: SHIP.x + 4.6, z: GANGWAY.gate + 1.35, yaw: -0.12 }, 0, 0), yaw: -0.12, hx: 0.95, hz: 0.35 });
  return parts;
}
