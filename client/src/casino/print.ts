import { CASINO, DECK, GAME_NAMES, GAMES, POKER, POKER_TABLES, SHIP, TABLES, type Card, type GameId, type SlotSymbol } from '@commit-city/shared';
import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace, type BufferGeometry } from 'three';
import { INK, oval, shape, star, text, type G } from '../characters/art';

/** Everything the casino has printed: cards, reel symbols, table felt and signs, on one sheet. */
const W = 4096;
const H = 3072;
type Area = { x: number; y: number; w: number; h: number };
const CARD = { w: 156, h: 218 };
const SYMBOL = 200;
export const SYMBOLS = Object.keys(CASINO.slots.pays) as SlotSymbol[];

export const AREA = {
  card: { x: 0, y: 0, w: CARD.w, h: CARD.h },
  back: { x: 0, y: CARD.h * 4, w: CARD.w, h: CARD.h },
  /** A felt for every blackjack table, each with its own name and limits. */
  felt: TABLES.map((_, i) => (i < 3 ? { x: 2064 + (i % 2) * 1008, y: Math.floor(i / 2) * 664, w: 1000, h: 656 } : { x: (i - 3) * 1008, y: 2056, w: 1000, h: 656 })),
  poker: { x: 3072, y: 1546, w: 1000, h: 500 },
  pokerName: POKER_TABLES.map((_, i) => ({ x: 2064 + (i % 3) * 330, y: 1690 + Math.floor(i / 3) * 112, w: 320, h: 104 })),
  button: { x: 1640, y: 880, w: 200, h: 200 },
  symbols: { x: 200, y: CARD.h * 4, w: SYMBOL, h: SYMBOL },
  pays: { x: 0, y: 1120, w: 700, h: 560 },
  topper: { x: 720, y: 1120, w: 700, h: 250 },
  rules: { x: 1440, y: 1120, w: 560, h: 800 },
  bar: { x: 3072, y: 664, w: 1000, h: 250 },
  poster: [0, 1].map((i) => ({ x: 3072 + i * 420, y: 940, w: 400, h: 600 })),
  belly: { x: 720, y: 1390, w: 700, h: 300 },
  sign: { x: 2064, y: 1340, w: 980, h: 330 },
  /** What goes on the arcade cabinets: the lit name on top, and the picture down the sides. */
  marquee: GAMES.map((_, i) => ({ x: 2024 + i * 690, y: 2056, w: 680, h: 170 })),
  side: GAMES.map((_, i) => ({ x: 2024 + i * 410, y: 2240, w: 400, h: 600 })),
  ticket: { x: 3260, y: 2240, w: 640, h: 420 },
  hull: { x: 0, y: 2720, w: 1400, h: 170 },
  shipBar: { x: 0, y: 2898, w: 700, h: 170 },
} as const satisfies Record<string, Area | Area[]>;

const SUIT = { S: INK, H: '#d8202f', D: '#d8202f', C: INK } as const;

/** How far to slide the sheet from the first card to this one. */
export function cardShift(card: Card): [number, number] {
  const i = DECK.indexOf(card);
  return [((i % 13) * CARD.w) / W, (-Math.floor(i / 13) * CARD.h) / H];
}

export function cardArea(card: Card): Area {
  const i = DECK.indexOf(card);
  return { x: (i % 13) * CARD.w, y: Math.floor(i / 13) * CARD.h, ...CARD };
}

/** Points a flat rectangle's corners (0 to 1) at an area of the sheet. */
export function onto(geometry: BufferGeometry, area: Area, inset = 1): BufferGeometry {
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (area.x + inset + uv.getX(i) * (area.w - inset * 2)) / W, 1 - (area.y + inset + (1 - uv.getY(i)) * (area.h - inset * 2)) / H);
  }
  return geometry;
}

export const symbolArea = (s: SlotSymbol): Area => ({ ...AREA.symbols, x: AREA.symbols.x + SYMBOLS.indexOf(s) * SYMBOL });

function suit(g: G, kind: string, x: number, y: number, r: number, fill: string) {
  g.save();
  g.translate(x, y);
  g.scale(r, r);
  g.fillStyle = fill;
  g.beginPath();
  if (kind === 'D') shape(g, [[0, 1.15], [0.78, 0], [0, -1.15], [-0.78, 0]], fill);
  else if (kind === 'H' || kind === 'S') {
    if (kind === 'S') g.scale(1, -1);
    g.moveTo(0, -1);
    g.bezierCurveTo(-1.5, 0.05, -0.95, 1.15, -0.45, 0.95);
    g.quadraticCurveTo(-0.12, 0.85, 0, 0.45);
    g.quadraticCurveTo(0.12, 0.85, 0.45, 0.95);
    g.bezierCurveTo(0.95, 1.15, 1.5, 0.05, 0, -1);
    g.fill();
    if (kind === 'S') shape(g, [[-0.4, 1.1], [0.4, 1.1], [0.08, 0.2], [-0.08, 0.2]], fill);
  } else {
    for (const [cx, cy] of [[0, 0.5], [-0.5, -0.22], [0.5, -0.22]] as const) oval(g, cx, cy, 0.48, 0.48, fill);
    shape(g, [[-0.4, -1.05], [0.4, -1.05], [0.1, 0.1], [-0.1, 0.1]], fill);
  }
  g.restore();
}

function rounded(g: G, x: number, y: number, w: number, h: number, r: number, fill?: string, line?: [string, number]) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  if (fill) {
    g.fillStyle = fill;
    g.fill();
  }
  if (line) {
    [g.strokeStyle, g.lineWidth] = line;
    g.stroke();
  }
}

/** Kings, queens and jacks are visitors too: a helmet, a visor, and the hat that goes with the job. */
function court(g: G, rank: string, kind: string) {
  const color = SUIT[kind as 'S'];
  const [suitUp, trim] = { S: ['#3a3f9e', '#7fd8ff'], H: ['#e8527a', '#ffd98a'], D: ['#ff8a3d', '#ffe04a'], C: ['#1f8f63', '#aef5d0'] }[kind as 'S'] as [string, string];
  const half = () => {
    shape(g, [[-50, 0], [50, 0], [46, 26], [26, 38], [-26, 38], [-46, 26]], suitUp);
    shape(g, [[-9, 0], [9, 0], [22, 38], [8, 38], [0, 20], [-8, 38], [-22, 38]], trim);
    oval(g, 0, 58, 29, 31, INK);
    oval(g, 0, 58, 25, 27, suitUp);
    shape(g, [[-24, 64], [24, 64], [21, 47], [0, 42], [-21, 47]], INK);
    shape(g, [[-19, 61], [-4, 61], [-10, 51], [-18, 52]], trim);
    if (rank === 'K') {
      shape(g, [[-25, 76], [25, 76], [30, 100], [14, 88], [0, 106], [-14, 88], [-30, 100]], INK);
      shape(g, [[-20, 79], [20, 79], [24, 93], [13, 84], [0, 99], [-13, 84], [-24, 93]], '#ffc233');
    } else if (rank === 'Q') {
      for (const s of [-1, 1]) oval(g, s * 29, 60, 9, 15, '#ffc233');
      star(g, 0, 91, 17, INK);
      star(g, 0, 91, 12, '#ffc233');
    } else {
      shape(g, [[-27, 74], [27, 74], [22, 92], [-20, 94]], INK);
      shape(g, [[-22, 78], [22, 78], [18, 89], [-17, 90]], '#e0312f');
      shape(g, [[10, 70], [42, 72], [40, 78], [10, 79]], INK);
    }
  };
  g.save();
  g.beginPath();
  g.rect(-52, -82, 104, 164);
  g.fillStyle = '#ffe9c2';
  g.fill();
  g.clip();
  g.scale(0.82, 0.82);
  half();
  g.rotate(Math.PI);
  half();
  g.restore();
  g.strokeStyle = color;
  g.lineWidth = 3;
  g.strokeRect(-52, -82, 104, 164);
  suit(g, kind, -39, 66, 10, color);
  suit(g, kind, 39, -66, 10, color);
}

const PIPS: Record<string, [number, number][]> = {
  2: [[0, 58], [0, -58]], 3: [[0, 58], [0, 0], [0, -58]], 4: [[-28, 58], [28, 58], [-28, -58], [28, -58]],
  5: [[-28, 58], [28, 58], [0, 0], [-28, -58], [28, -58]], 6: [[-28, 58], [28, 58], [-28, 0], [28, 0], [-28, -58], [28, -58]],
  7: [[-28, 58], [28, 58], [0, 29], [-28, 0], [28, 0], [-28, -58], [28, -58]], 8: [[-28, 58], [28, 58], [0, 29], [-28, 0], [28, 0], [0, -29], [-28, -58], [28, -58]],
  9: [[-28, 60], [28, 60], [-28, 20], [28, 20], [0, 0], [-28, -20], [28, -20], [-28, -60], [28, -60]],
  T: [[-28, 60], [28, 60], [0, 40], [-28, 20], [28, 20], [-28, -20], [28, -20], [0, -40], [-28, -60], [28, -60]],
};

function paintCard(g: G, card: Card) {
  const [rank, kind] = [card[0]!, card[1]!];
  const color = SUIT[kind as 'S'];
  rounded(g, -75, -106, 150, 212, 15, '#fffaf0', [INK, 4]);
  if ('JQK'.includes(rank)) {
    g.save();
    g.translate(7, 0);
    g.scale(0.96, 1);
    court(g, rank, kind);
    g.restore();
  } else if (rank === 'A') suit(g, kind, 6, -4, 42, color);
  else for (const [x, y] of PIPS[rank]!) suit(g, kind, x * 0.86 + 10, y * 1.12, 13.5, color);
  // Big corner numbers: these get read from across a table.
  for (let turn = 0; turn < 2; turn++) {
    g.fillStyle = '#fffaf0';
    g.fillRect(-72, 34, 34, 66);
    text(g, rank === 'T' ? '10' : rank, -53, 82, rank === 'T' ? 27 : 38, color);
    suit(g, kind, -53, 51, 10, color);
    g.rotate(Math.PI);
  }
}

function paintBack(g: G) {
  rounded(g, -75, -106, 150, 212, 15, '#fffaf0', [INK, 4]);
  rounded(g, -65, -96, 130, 192, 9, '#241a5e', ['#c01f3c', 5]);
  g.save();
  g.beginPath();
  g.roundRect(-60, -91, 120, 182, 6);
  g.clip();
  for (let i = -6; i < 7; i++) for (let j = -8; j < 9; j++) if ((i + j) % 2 === 0) star(g, i * 17, j * 17, 5, i % 3 ? '#c01f3c' : '#ffc233', 4, 0.4);
  oval(g, 0, 0, 41, 41, INK);
  oval(g, 0, 0, 34, 34, '#ffc233');
  oval(g, 0, 0, 58, 14, INK, 0.4);
  oval(g, 0, 0, 51, 8, '#ff7fae', 0.4);
  g.beginPath();
  g.ellipse(0, 0, 34, 34, 0, 0.4, 0.4 + Math.PI);
  g.fillStyle = '#ffc233';
  g.fill();
  g.restore();
}

export const SYMBOL_ART: Record<SlotSymbol, (g: G) => void> = {
  seven(g) {
    const seven = [[-62, 72], [66, 72], [66, 40], [8, -76], [-36, -76], [16, 32], [-30, 32], [-34, 18], [-62, 18]] as [number, number][];
    g.save();
    g.translate(7, -7);
    shape(g, seven, INK);
    g.restore();
    shape(g, seven, '#e0312f');
    shape(g, [[-52, 62], [56, 62], [56, 52], [-52, 52]], '#ff9a8a');
    g.strokeStyle = INK;
    g.lineWidth = 7;
    g.lineJoin = 'round';
    g.beginPath();
    seven.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.stroke();
  },
  planet(g) {
    oval(g, 0, 0, 54, 54, INK);
    oval(g, 0, 0, 47, 47, '#7a4fe0');
    oval(g, -14, 16, 24, 20, '#b79bff');
    oval(g, 0, -4, 88, 24, INK, 0.35);
    oval(g, 0, -4, 80, 16, '#3fd0d8', 0.35);
    oval(g, 0, 0, 52, 8, INK, 0.35);
    g.save();
    g.rotate(0.35);
    g.beginPath();
    g.rect(-60, -1, 120, 70);
    g.clip();
    g.rotate(-0.35);
    oval(g, 0, 0, 47, 47, '#7a4fe0');
    oval(g, -14, 16, 24, 20, '#b79bff');
    g.restore();
  },
  bell(g) {
    const bell = (grow: number, fill: string) => {
      g.fillStyle = fill;
      g.beginPath();
      g.moveTo(-62 - grow, -42 - grow);
      g.quadraticCurveTo(-40 - grow, -20, -38 - grow, 20);
      g.quadraticCurveTo(-34, 68 + grow, 0, 68 + grow);
      g.quadraticCurveTo(34, 68 + grow, 38 + grow, 20);
      g.quadraticCurveTo(40 + grow, -20, 62 + grow, -42 - grow);
      g.closePath();
      g.fill();
    };
    oval(g, 0, -56, 21, 19, INK);
    oval(g, 0, -56, 14, 12, '#e0312f');
    bell(7, INK);
    bell(0, '#ffc233');
    shape(g, [[-26, 26], [-14, 44], [-18, -20], [-32, -22]], '#fff3b0');
    shape(g, [[-50, -28], [50, -28], [56, -38], [-56, -38]], '#e88a1c');
  },
  cherry(g) {
    g.lineCap = 'round';
    for (const [w, c] of [[17, INK], [8, '#1f8f63']] as const) {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(-34, -20);
      g.quadraticCurveTo(-24, 40, 16, 66);
      g.quadraticCurveTo(30, 30, 34, -14);
      g.stroke();
    }
    shape(g, [[10, 74], [60, 78], [70, 52], [34, 50]], INK);
    shape(g, [[20, 68], [56, 71], [62, 57], [36, 56]], '#36a27a');
    for (const [x, y] of [[-36, -34], [36, -30]] as const) {
      oval(g, x, y, 36, 34, INK);
      oval(g, x, y, 29, 27, '#e0312f');
      oval(g, x - 10, y + 10, 8, 7, '#ffd9d0');
    }
  },
  star(g) {
    star(g, 0, -4, 82, INK);
    star(g, 0, -4, 68, '#ffe04a');
    star(g, -6, 2, 30, '#fff9d0');
  },
  gift(g) {
    rounded(g, -58, -66, 116, 100, 8, '#1fa59a', [INK, 8]);
    rounded(g, -66, 14, 132, 34, 8, '#3fd0c0', [INK, 8]);
    g.fillStyle = '#ffc233';
    g.fillRect(-13, -62, 26, 106);
    for (const s of [-1, 1]) {
      oval(g, s * 27, 62, 29, 17, INK, s * 0.45);
      oval(g, s * 27, 62, 21, 10, '#ffc233', s * 0.45);
    }
  },
  cane(g) {
    g.lineCap = 'round';
    const path = () => {
      g.beginPath();
      g.moveTo(26, -70);
      g.lineTo(26, 26);
      g.arc(-6, 26, 32, 0, Math.PI);
      g.stroke();
    };
    for (const [w, c] of [[42, INK], [29, '#fff6e8']] as const) {
      g.strokeStyle = c;
      g.lineWidth = w;
      path();
    }
    g.lineCap = 'butt';
    g.setLineDash([15, 15]);
    g.strokeStyle = '#e0312f';
    g.lineWidth = 29;
    path();
    g.setLineDash([]);
  },
};

/** Lettering bent round an arc that opens downwards, for table felt. */
function arcText(g: G, words: string, cx: number, cy: number, r: number, size: number, fill: string, spacing = 1) {
  g.save();
  g.translate(cx, cy);
  g.font = `${size}px Chango, "Overpass Variable", sans-serif`;
  g.fillStyle = fill;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const widths = [...words].map((c) => (g.measureText(c).width * spacing) / r);
  let a = widths.reduce((s, w) => s + w, 0) / 2;
  [...words].forEach((c, i) => {
    const mid = a - widths[i]! / 2;
    g.save();
    g.rotate(mid);
    g.fillText(c, 0, r);
    g.restore();
    a -= widths[i]!;
  });
  g.restore();
}

/** The felt covers local x -1.62..1.62 and z -0.42..1.704. The arc's middle is the table's middle. */
export const FELT = { x: 1.62, back: -0.42, front: 1.704 } as const;
const FELTS = [['#0f7a5c', '#0a5a48'], ['#8c1233', '#650b2a'], ['#33209a', '#22146e'], ['#0d6a86', '#094a63'], ['#4d1256', '#360a40']] as const;

function paintFelt(g: G, index: number, { w }: Area) {
  const table = TABLES[index]!;
  const px = w / (FELT.x * 2);
  const [cx, cy] = [w / 2, -FELT.back * px];
  const [color, dark] = FELTS[index % FELTS.length]!;
  const gold = '#ffd27a';
  g.fillStyle = color;
  g.fillRect(0, 0, w, 700);
  for (let i = 0; i < 40; i++) for (let j = 0; j < 27; j++) if ((i + j) % 2 === 0) {
    g.fillStyle = dark;
    g.globalAlpha = 0.22;
    g.fillRect(i * 25, j * 25, 25, 25);
  }
  g.globalAlpha = 1;
  g.strokeStyle = gold;
  g.lineWidth = 4;
  for (const r of [0.58, 0.8]) {
    g.beginPath();
    g.arc(cx, cy, r * px, 0.42, Math.PI - 0.42);
    g.stroke();
  }
  arcText(g, 'BLACKJACK PAYS 3 TO 2', cx, cy, 0.69 * px, 38, gold, 1.12);
  arcText(g, 'DEALER STANDS ON ALL 17s', cx, cy, 0.87 * px, 18, '#fff3dc', 1.25);
  rounded(g, cx - 250, 34, 500, 96, 14, undefined, [gold, 3]);
  g.save();
  g.translate(cx, 82);
  g.scale(1, -1);
  text(g, table.name.toUpperCase(), 0, 0, 44, gold);
  text(g, `${table.min}`, -180, 0, 32, '#fff3dc');
  text(g, `${table.max}`, 180, 0, 32, '#fff3dc');
  text(g, 'MIN', -180, 28, 13, gold);
  text(g, 'MAX', 180, 28, 13, gold);
  g.restore();
  for (const a of [-1.12, -0.56, 0, 0.56, 1.12]) {
    const [x, y] = [cx + Math.sin(a) * 1.36 * px, cy + Math.cos(a) * 1.36 * px];
    g.lineWidth = 6;
    g.beginPath();
    g.arc(x, y, 0.15 * px, 0, Math.PI * 2);
    g.stroke();
    star(g, x, y, 22, dark, 4, 0.4);
  }
}

/** The whole oval of a poker table, seen from above with the dealer at the top. */
function paintPoker(g: G, { w, h }: Area) {
  const [px, pz] = [w / (POKER.hx * 2), h / (POKER.hz * 2)];
  const gold = '#ffd27a';
  g.fillStyle = '#13406b';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#0c2c50';
  g.globalAlpha = 0.35;
  for (let i = 0; i < 40; i++) for (let j = 0; j < 20; j++) if ((i + j) % 2 === 0) g.fillRect(i * 25, j * 25, 25, 25);
  g.globalAlpha = 1;
  g.save();
  g.translate(w / 2, h / 2);
  g.strokeStyle = gold;
  for (const [out, width] of [[0.6, 5], [0.57, 2]] as const) {
    g.lineWidth = width;
    g.beginPath();
    g.ellipse(0, 0, POKER.hx * out * px, POKER.hz * out * pz, 0, 0, Math.PI * 2);
    g.stroke();
  }
  // Places for the five shared cards.
  for (let i = -2; i <= 2; i++) rounded(g, i * 0.225 * px - 0.107 * px, -0.12 * pz - 0.147 * pz, 0.214 * px, 0.294 * pz, 9, undefined, ['#ffffff66', 3]);
  g.scale(1, -1);
  text(g, "TEXAS HOLD'EM", 0, 0.4 * pz, 33, gold);
  for (const x of [-1, 1]) star(g, x * 0.71 * px, 0.12 * pz, 22, gold, 4, 0.4);
  g.restore();
}

function paintButton(g: G, { w }: Area) {
  g.fillStyle = '#fff6e8';
  g.fillRect(0, 0, w, w);
  g.save();
  g.translate(w / 2, w / 2);
  g.scale(1, -1);
  g.strokeStyle = '#c01f3c';
  g.lineWidth = 12;
  g.beginPath();
  g.arc(0, 0, 84, 0, Math.PI * 2);
  g.stroke();
  text(g, 'DEALER', 0, -4, 38, INK);
  star(g, 0, 40, 14, '#c01f3c');
  star(g, 0, -46, 14, '#c01f3c');
  g.restore();
}

function paintPays(g: G, { w, h }: Area) {
  g.fillStyle = '#241a5e';
  g.fillRect(0, 0, w, h);
  rounded(g, 10, 10, w - 20, h - 20, 22, undefined, ['#ffc233', 7]);
  g.save();
  g.translate(w / 2, h / 2);
  g.scale(1, -1);
  text(g, 'WIN × YOUR BET', 0, 238, 40, '#ffe04a');
  SYMBOLS.forEach((s, i) => {
    const [col, row] = i < 1 ? [0, 0] : [(i - 1) % 2, Math.floor((i - 1) / 2) + 1];
    const y = 170 - row * 82;
    const x = i < 1 ? -120 : col * 325 - 285;
    for (let k = 0; k < 3; k++) {
      g.save();
      g.translate(x + k * 50, y);
      g.scale(0.29, 0.29);
      SYMBOL_ART[s](g);
      g.restore();
    }
    text(g, String(CASINO.slots.pays[s]), x + 185, y, 44, '#fff6e8');
  });
  const { cherries } = CASINO.slots;
  [1, 2].forEach((n) => {
    const x = -240 + (n - 1) * 320;
    for (let k = 0; k < n; k++) {
      g.save();
      g.translate(x + k * 50, -170);
      g.scale(0.29, 0.29);
      SYMBOL_ART.cherry(g);
      g.restore();
    }
    text(g, String(cherries[n]), x + n * 50 + 20, -170, 44, '#fff6e8');
  });
  text(g, 'MIDDLE ROW ONLY', 0, -240, 24, '#7fe8d8');
  g.restore();
}

function sign(g: G, { w, h }: Area, words: string, size: number, back: string, face: string, block: string) {
  g.fillStyle = back;
  g.fillRect(0, 0, w, h);
  rounded(g, 12, 12, w - 24, h - 24, 26, undefined, ['#ffc233', 9]);
  g.save();
  g.translate(w / 2, h / 2 + 6);
  g.scale(1, -1);
  // Long names shrink to fit inside the border.
  g.font = `${size}px Chango, "Overpass Variable", sans-serif`;
  size *= Math.min(1, (w - 84) / g.measureText(words).width);
  for (let i = 9; i > 0; i--) text(g, words, i, -i, size, block);
  text(g, words, 0, 0, size, face);
  g.restore();
}

function paintPoster(g: G, index: number, { w, h }: Area) {
  const [top, bottom] = index ? ['#1fa59a', '#241a5e'] : ['#e8527a', '#4a1470'];
  g.fillStyle = bottom!;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9; i++) {
    g.fillStyle = top!;
    g.globalAlpha = 1 - i / 9;
    g.fillRect(0, (i * h) / 13, w, h / 13 - i * 2.4);
  }
  g.globalAlpha = 1;
  oval(g, w / 2, h * 0.44, 118, 118, INK);
  oval(g, w / 2, h * 0.44, 108, 108, '#ffc233');
  g.save();
  g.translate(w / 2, h * 0.44);
  g.scale(1.1, -1.1);
  SYMBOL_ART[index ? 'planet' : 'seven'](g);
  g.restore();
  g.save();
  g.translate(w / 2, h * 0.8);
  g.scale(1, -1);
  const [a, b, c] = index ? ['EVERY PLANET', 'WELCOME', 'SMART HATS PREFERRED'] : ['LUCKY', 'SEVENS', 'ALL NIGHT, EVERY NIGHT'];
  text(g, a!, 0, 34, index ? 38 : 60, '#fff6e8');
  text(g, b!, 0, -20, 60, '#ffe04a');
  text(g, c!, 0, -74, 21, '#fff6e8');
  g.restore();
  rounded(g, 6, 6, w - 12, h - 12, 6, undefined, ['#fff3dc', 12]);
}

function paintRules(g: G, { w, h }: Area) {
  g.fillStyle = '#fff3dc';
  g.fillRect(0, 0, w, h);
  rounded(g, 14, 14, w - 28, h - 28, 14, undefined, ['#c01f3c', 9]);
  g.save();
  g.translate(w / 2, 90);
  g.scale(1, -1);
  text(g, 'HOUSE RULES', 0, 0, 52, '#c01f3c');
  const { blackjack: b } = CASINO;
  const lines = [`${b.decks} decks, shuffled often`, `Blackjack pays ${b.blackjackPays.join(' to ')}`, `Dealer stands on every ${b.dealerStandsOn}`, 'Double on any two cards', `Split up to ${b.maxHands} hands`, 'Split aces get one card', 'No bets after the deal', 'The dealer is always right'];
  lines.forEach((line, i) => text(g, line, 0, -95 - i * 72, 33, INK, '"Overpass Variable", sans-serif'));
  g.restore();
}

const CABINET_ART: Record<GameId, { back: [string, string]; face: string; block: string }> = {
  tower: { back: ['#e0312f', '#7a1236'], face: '#ffe04a', block: '#1c1838' },
  meteor: { back: ['#7a4fe0', '#12103a'], face: '#fff6e8', block: '#e0312f' },
  claw: { back: ['#1fa59a', '#0b3f6b'], face: '#ffe04a', block: '#7a1236' },
};

function parcel(g: G, x: number, y: number, w: number, h: number, paper: string, ribbon: string) {
  rounded(g, x, y, w, h, 4, paper, [INK, 6]);
  g.fillStyle = ribbon;
  g.fillRect(x + w / 2 - w * 0.07, y + 3, w * 0.14, h - 6);
}

function rock(g: G, x: number, y: number, r: number) {
  // Three streaks behind it, then the rock.
  for (const [o, c] of [[-0.5, '#ff8a2a'], [0, '#ffe04a'], [0.5, '#ff5a9a']] as const) {
    g.strokeStyle = c;
    g.lineWidth = r * 0.42;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x + o * r, y - o * r);
    g.lineTo(x + o * r + r * 2.6, y - o * r - r * 2.6);
    g.stroke();
  }
  oval(g, x, y, r + 6, r + 6, INK);
  oval(g, x, y, r, r, '#b9a4d8');
  oval(g, x - r * 0.3, y - r * 0.25, r * 0.26, r * 0.22, '#7d6aa6');
  oval(g, x + r * 0.32, y + r * 0.3, r * 0.2, r * 0.17, '#7d6aa6');
}

function grabber(g: G, x: number, y: number, r: number) {
  g.lineJoin = g.lineCap = 'round';
  for (const [line, width] of [[INK, 26], ['#dfe6ff', 13]] as const) {
    g.strokeStyle = line;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, y);
    for (const s of [-1, 1]) {
      g.moveTo(x, y);
      g.lineTo(x + s * r, y + r * 0.7);
      g.lineTo(x + s * r * 0.45, y + r * 1.7);
    }
    g.stroke();
  }
  oval(g, x, y, r * 0.42, r * 0.42, INK);
  oval(g, x, y, r * 0.28, r * 0.28, '#e0312f');
}

function shades(g: G, w: number, h: number, [from, to]: [string, string], bands: number) {
  g.fillStyle = to;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < bands; i++) {
    g.fillStyle = from;
    g.globalAlpha = 1 - i / bands;
    g.fillRect(0, (i * h) / bands, w, h / bands + 1);
  }
  g.globalAlpha = 1;
}

/** The lit name over an arcade cabinet. */
function paintMarquee(g: G, game: GameId, { w, h }: Area) {
  const { back, face, block } = CABINET_ART[game];
  shades(g, w, h, back, 7);
  for (let i = 0; i < 26; i++) star(g, (i * 157) % w, (i * 71) % h, 3 + (i % 3) * 2, '#ffffff88', 4, 0.3);
  g.save();
  g.translate(w / 2, h / 2 + 6);
  g.scale(1, -1);
  const name = GAME_NAMES[game].toUpperCase();
  for (let i = 9; i > 0; i--) text(g, name, i, -i, 82, block);
  text(g, name, 0, 0, 82, face);
  g.restore();
  rounded(g, 5, 5, w - 10, h - 10, 12, undefined, [INK, 10]);
}

function paintSide(g: G, game: GameId, { w, h }: Area) {
  shades(g, w, h, CABINET_ART[game].back, 10);
  for (let i = 0; i < 40; i++) star(g, (i * 157) % w, (i * 97) % h, 4 + (i % 3) * 3, '#ffffff66', 4, 0.3);
  if (game === 'tower') {
    const papers = ['#1f8f63', '#ffc233', '#3a78e8', '#ff7fae', '#7a4fe0', '#fff3dc'];
    papers.forEach((c, i) => parcel(g, 80 + ((i * 53) % 46) + i * 7, 490 - i * 74, 250 - i * 27, 74, c, i % 2 ? '#e0312f' : '#fff6e8'));
  } else if (game === 'meteor') {
    rock(g, 120, 190, 54);
    rock(g, 265, 330, 36);
    rock(g, 90, 420, 24);
    shape(g, [[200, 420], [255, 545], [200, 515], [145, 545]], INK);
    shape(g, [[200, 440], [240, 528], [200, 503], [160, 528]], '#ffe04a');
    shape(g, [[180, 545], [220, 545], [200, 596]], '#ff8a2a');
  } else {
    grabber(g, 200, 210, 82);
    star(g, 200, 372, 84, INK);
    star(g, 200, 372, 66, '#ffc233');
    for (const x of [165, 235]) oval(g, x, 364, 7, 11, INK);
    for (const [x, c] of [[75, '#ff7fae'], [325, '#3fd0d8']] as const) {
      oval(g, x, 520, 58, 58, INK);
      oval(g, x, 520, 50, 50, c);
      for (const s of [-1, 1]) oval(g, x + s * 17, 508, 6, 9, INK);
    }
  }
  rounded(g, 5, 5, w - 10, h - 10, 8, undefined, [INK, 10]);
}

function paintTicket(g: G, { w, h }: Area) {
  g.fillStyle = '#fff3dc';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#0d6a86';
  g.fillRect(0, 0, w, 128);
  rounded(g, 10, 10, w - 20, h - 20, 16, undefined, ['#c01f3c', 10]);
  g.save();
  g.translate(w / 2, 0);
  g.scale(1, -1);
  text(g, SHIP.name.toUpperCase(), 0, -72, 46, '#ffe04a');
  text(g, `${CASINO.cruise.fare} CHIPS`, 0, -206, 84, '#c01f3c');
  text(g, 'one ticket, all night', 0, -288, 38, INK, '"Overpass Variable", sans-serif');
  text(g, 'It ends when you go ashore', 0, -344, 34, INK, '"Overpass Variable", sans-serif');
  g.restore();
}

/** The name along the bow. The rest of it is the colour of the hull. */
function paintHull(g: G, { w, h }: Area) {
  g.fillStyle = '#fff6e8';
  g.fillRect(0, 0, w, h);
  g.save();
  g.translate(w / 2, h / 2 + 8);
  g.scale(1, -1);
  text(g, SHIP.name.toUpperCase(), 0, 0, 104, '#0b3f6b');
  g.restore();
}

export function paintPrint(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d')!;
  const centred = (a: Area, scale: number, paint: (g: G) => void) => {
    g.save();
    g.translate(a.x + a.w / 2, a.y + a.h / 2);
    g.scale(scale, -scale);
    paint(g);
    g.restore();
  };
  const placed = (a: Area, paint: (g: G) => void) => {
    g.save();
    g.beginPath();
    g.rect(a.x, a.y, a.w, a.h);
    g.clip();
    g.translate(a.x, a.y);
    paint(g);
    g.restore();
  };
  DECK.forEach((card, i) => centred({ x: (i % 13) * CARD.w, y: Math.floor(i / 13) * CARD.h, ...CARD }, 1, (c) => paintCard(c, card)));
  centred(AREA.back, 1, paintBack);
  for (const s of SYMBOLS) {
    const a = symbolArea(s);
    placed(a, (c) => {
      const shade = c.createLinearGradient(0, 0, 0, SYMBOL);
      shade.addColorStop(0, '#fff3dc');
      shade.addColorStop(0.5, '#ffffff');
      shade.addColorStop(1, '#fff3dc');
      c.fillStyle = shade;
      c.fillRect(0, 0, SYMBOL, SYMBOL);
    });
    centred(a, 0.92, SYMBOL_ART[s]);
  }
  AREA.felt.forEach((a, i) => placed(a, (c) => paintFelt(c, i, a)));
  placed(AREA.poker, (c) => paintPoker(c, AREA.poker));
  placed(AREA.button, (c) => paintButton(c, AREA.button));
  AREA.pokerName.forEach((a, i) => placed(a, (c) => sign(c, a, POKER_TABLES[i]!.name.toUpperCase(), 62, POKER_TABLES[i]!.saved ? '#8c1233' : '#1f6f63', '#ffe04a', INK)));
  placed(AREA.pays, (c) => paintPays(c, AREA.pays));
  placed(AREA.topper, (c) => sign(c, AREA.topper, 'ROCKET REELS', 78, '#c01f3c', '#ffe04a', INK));
  placed(AREA.belly, (c) => sign(c, AREA.belly, 'LUCKY 7', 100, '#1fa59a', '#fff6e8', INK));
  placed(AREA.bar, (c) => sign(c, AREA.bar, 'ZERO-G BAR', 92, '#241a5e', '#ff9ac4', '#7a1c5a'));
  placed(AREA.sign, (c) => sign(c, AREA.sign, 'CAFÉ SATELLITE', 96, '#1f8f63', '#fff6e8', INK));
  GAMES.forEach((game, i) => {
    placed(AREA.marquee[i]!, (c) => paintMarquee(c, game, AREA.marquee[i]!));
    placed(AREA.side[i]!, (c) => paintSide(c, game, AREA.side[i]!));
  });
  placed(AREA.ticket, (c) => paintTicket(c, AREA.ticket));
  placed(AREA.hull, (c) => paintHull(c, AREA.hull));
  placed(AREA.shipBar, (c) => sign(c, AREA.shipBar, 'THE BILGE', 84, '#0b4f63', '#ffe04a', INK));
  placed(AREA.rules, (c) => paintRules(c, AREA.rules));
  AREA.poster.forEach((a, i) => placed(a, (c) => paintPoster(c, i, a)));
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.anisotropy = 8;
  printSheet = canvas;
  return t;
}

/** Kept so the interface can show the same cards and symbols. */
export let printSheet: HTMLCanvasElement | null = null;
