import { CASINO, CLAW, GAME_NAMES, METEOR, SCREEN, TICKS, type AnySim, type Claw, type GameId, type Meteor, type Tower, type ToyId } from '@commit-city/shared';

type G = CanvasRenderingContext2D;
const { w: W, h: H } = SCREEN;

/** Capitals and figures three dots wide and five high. Each letter is its five rows, as three-bit numbers. */
const GLYPHS: Record<string, string> = {
  A: '25755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', G: '34553', H: '55755', I: '72227', J: '11152', K: '55655', L: '44447', M: '57755', N: '65555', O: '25552', P: '65644', Q: '25563', R: '65655', S: '34216', T: '72222', U: '55557', V: '55552', W: '55775', X: '55255', Y: '55222', Z: '71247',
  0: '75557', 1: '26227', 2: '61247', 3: '61216', 4: '55711', 5: '74616', 6: '34757', 7: '71122', 8: '75757', 9: '75716', '-': '00700', '+': '02720', '.': '00002', '!': '22202', "'": '22000', ':': '02020', ' ': '00000',
};

/** Dotty lettering. `align` 0 starts at x, 0.5 is centred on it and 1 ends there. */
export function dots(g: G, words: string, x: number, y: number, color: string, size = 1, align = 0) {
  x = Math.round(x - (words.length * 4 - 1) * size * align);
  g.fillStyle = color;
  for (const c of words.toUpperCase()) {
    const glyph = GLYPHS[c] ?? GLYPHS['-']!;
    for (let row = 0; row < 5; row++) for (let col = 0; col < 3; col++) if (Number(glyph[row]) & (4 >> col)) g.fillRect(x + col * size, y + row * size, size, size);
    x += 4 * size;
  }
}
const shaded = (g: G, words: string, x: number, y: number, color: string, size: number, align = 0.5) => {
  dots(g, words, x + size / 2 + 0.5, y + size / 2 + 0.5, '#1c1838', size, align);
  dots(g, words, x, y, color, size, align);
};

const PAPERS = [['#e0312f', '#ffe04a'], ['#1f8f63', '#fff3dc'], ['#3a78e8', '#ffffff'], ['#ff7fae', '#7a1236'], ['#ffc233', '#e0312f'], ['#7a4fe0', '#7fe8d8'], ['#1fa59a', '#ffe04a']] as const;
const rect = (g: G, color: string, x: number, y: number, w: number, h: number) => {
  g.fillStyle = color;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};
const stars = (g: G, n: number, drift: number) => {
  for (let i = 0; i < n; i++) rect(g, i % 3 ? '#6a63b8' : '#fff6e8', (i * 61) % W, ((i * 47 + drift * (1 + (i % 3))) % (H + 4)) - 2, 1, i % 3 === 2 ? 2 : 1);
};

function parcel(g: G, x: number, y: number, w: number, h: number, no: number) {
  const [paper, ribbon] = PAPERS[no % PAPERS.length]!;
  rect(g, '#1c1838', x, y, w, h);
  if (w < 3) return;
  rect(g, paper, x + 1, y + 1, w - 2, h - 2);
  rect(g, ribbon, x + w / 2 - 2, y + 1, Math.min(4, w - 2), h - 2);
  rect(g, '#ffffff55', x + 1, y + 1, w - 2, 2);
}

function paintTower(g: G, s: Tower) {
  const FLOOR = 12;
  const lift = Math.max(0, s.pile.length - 7) * FLOOR;
  // The sky gets darker the higher you build.
  const up = Math.min(1, s.pile.length / 34);
  ['#ff9a6b', '#e8527a', '#8a3a9a', '#33307a'].forEach((c, i) => rect(g, c, 0, H - ((4 - i) * H) / 4 + up * 100, W, H));
  if (up > 0.2) rect(g, `rgb(18 16 58 / ${((up - 0.2) * 1.1).toFixed(2)})`, 0, 0, W, H);
  stars(g, 24, 0);
  // Rooftops at the bottom.
  for (let i = 0; i < 8; i++) rect(g, '#241a5e', i * 21 - 4, H - 26 - ((i * 7) % 17) + lift * 0.5, 19, 80);
  const top = (floor: number) => H - 14 - floor * FLOOR + lift;
  rect(g, '#f6f3ff', 0, top(0) + FLOOR, W, 40);
  s.pile.forEach((p, floor) => top(floor) < H && parcel(g, p.x, top(floor), p.w, FLOOR, p.no));
  if (s.scrap) {
    const t = s.tick - s.scrap.tick;
    if (t < 60) parcel(g, s.scrap.x, top(s.scrap.floor) + 0.06 * t * t, s.scrap.w, FLOOR, s.scrap.no);
  }
  if (!s.over) {
    parcel(g, s.parcel.x, top(s.pile.length) - 5, s.parcel.w, FLOOR, s.parcel.no);
    rect(g, '#fff6e8', s.parcel.x + s.parcel.w / 2, 0, 1, top(s.pile.length) - 5);
  }
  if (s.streak > 0) shaded(g, `PERFECT ${s.streak > 1 ? `+${s.streak}` : ''}`.trim(), W / 2, 40, '#ffe04a', 2);
}

function meteorite(g: G, x: number, y: number, r: number) {
  // A dotty ball: rows of the right width.
  const ball = (color: string, size: number, dx = 0, dy = 0) => {
    for (let j = -size; j <= size; j++) {
      const half = Math.round(Math.sqrt(size * size - j * j));
      rect(g, color, x + dx - half, y + dy + j, half * 2 + 1, 1);
    }
  };
  for (const [i, c] of ['#ff8a2a', '#ffe04a', '#ff5a9a'].entries()) rect(g, c, x - r + 1 + i * (r * 0.66), y - r * 2.4 - i * 2, Math.max(1, r * 0.5), r * 2);
  ball('#1c1838', r + 1);
  ball('#b9a4d8', r);
  ball('#8a76b4', Math.round(r * 0.5), Math.round(r * 0.3), Math.round(r * 0.3));
}

function present(g: G, x: number, y: number, r: number, no: number) {
  parcel(g, x - r, y - r + 2, r * 2, r * 2 - 2, no);
  rect(g, PAPERS[no % PAPERS.length]![1], x - 3, y - r, 6, 2);
}

function paintMeteor(g: G, s: Meteor) {
  rect(g, '#12103a', 0, 0, W, H);
  rect(g, '#1d1857', 0, 90, W, 60);
  rect(g, '#2a2070', 0, 150, W, 50);
  stars(g, 46, s.tick * 0.35);
  for (const f of s.falling) f.gift ? present(g, f.x, f.y, f.r, f.no) : meteorite(g, Math.round(f.x), Math.round(f.y), f.r);
  if (!s.safe || s.tick % 10 < 6) {
    const [x, y] = [Math.round(s.x), METEOR.y];
    rect(g, s.tick % 6 < 3 ? '#ffe04a' : '#ff8a2a', x - 2, y + 8, 4, 4 + (s.tick % 4));
    for (const [c, grow] of [['#1c1838', 1], ['#ffe04a', 0]] as const) for (let j = 0; j < 14; j++) rect(g, c, x - (1 + j * 0.42) - grow - (j > 9 ? 2 : 0), y - 6 + j - grow, (1 + j * 0.42) * 2 + grow * 2 + (j > 9 ? 4 : 0), 1 + grow);
    rect(g, '#3a78e8', x - 2, y - 1, 4, 5);
    rect(g, '#e0312f', x - 8 - s.lean, y + 6, 3, 4);
    rect(g, '#e0312f', x + 5 - s.lean, y + 6, 3, 4);
  }
  for (let i = 0; i < METEOR.lives; i++) rect(g, i < s.lives ? '#ff4b6e' : '#3b3470', W - 9 - i * 9, 18, 6, 5);
}

const TOY_ART: Record<ToyId, (g: G, x: number, y: number) => void> = {
  bear(g, x, y) {
    for (const s of [-1, 1]) rect(g, '#8a4a2a', x + s * 5 - 2, y - 16, 4, 4);
    rect(g, '#b0683a', x - 6, y - 14, 12, 9);
    rect(g, '#b0683a', x - 5, y - 5, 10, 5);
    rect(g, '#f0c89a', x - 3, y - 9, 6, 4);
    for (const s of [-1, 1]) rect(g, '#1c1838', x + s * 3 - 1, y - 11, 2, 2);
  },
  robot(g, x, y) {
    rect(g, '#ffe04a', x - 1, y - 18, 2, 3);
    rect(g, '#7fa8ff', x - 6, y - 15, 12, 8);
    rect(g, '#1c1838', x - 4, y - 13, 8, 4);
    rect(g, '#3fe07c', x - 3, y - 12, 2, 2);
    rect(g, '#3fe07c', x + 1, y - 12, 2, 2);
    rect(g, '#4a6fd8', x - 5, y - 6, 10, 6);
  },
  duck(g, x, y) {
    rect(g, '#ffe04a', x - 6, y - 7, 11, 7);
    rect(g, '#ffe04a', x - 1, y - 13, 7, 7);
    rect(g, '#ff8a2a', x + 6, y - 10, 3, 3);
    rect(g, '#1c1838', x + 3, y - 11, 2, 2);
    rect(g, '#e8b020', x - 4, y - 5, 5, 2);
  },
  star(g, x, y) {
    rect(g, '#ffffff', x - 1, y - 15, 3, 15);
    rect(g, '#ffffff', x - 7, y - 10, 15, 4);
    rect(g, '#fff27a', x - 4, y - 12, 9, 9);
    rect(g, '#1c1838', x - 2, y - 9, 1, 2);
    rect(g, '#1c1838', x + 2, y - 9, 1, 2);
  },
  coal(g, x, y) {
    rect(g, '#0d0a1f', x - 6, y - 8, 13, 8);
    rect(g, '#0d0a1f', x - 4, y - 11, 8, 4);
    rect(g, '#4a4470', x - 3, y - 9, 3, 2);
    rect(g, '#4a4470', x + 2, y - 5, 2, 2);
  },
};

function paintClaw(g: G, s: Claw) {
  rect(g, '#0b4f63', 0, 0, W, H);
  for (let i = 0; i < 10; i++) rect(g, '#0d5f74', i * 32 - 16 + ((i % 2) * 16), 30, 16, H);
  rect(g, '#ffc233', 0, 26, W, 4);
  CLAW.belts.forEach((y, belt) => {
    rect(g, '#1c1838', 0, y, W, 10);
    rect(g, '#e8527a', 0, y, W, 2);
    const run = Math.floor(s.tick * 0.7) % 12;
    for (let x = -12; x < W + 12; x += 12) rect(g, '#5b5376', belt ? x - run + 12 : x + run, y + 5, 6, 2);
  });
  for (const t of s.toys) TOY_ART[t.kind](g, Math.round(t.x), CLAW.belts[t.belt]!);
  const [x, y] = [Math.round(s.x), Math.round(s.y)];
  // A faint line down, so you can aim.
  if (s.state === 'moving') for (let j = y + 14; j < H; j += 6) rect(g, '#7fe8d8', x, j, 1, 2);
  rect(g, '#dfe6ff', x - 1, 28, 2, y - 28);
  rect(g, '#e0312f', x - 6, 24, 12, 7);
  if (s.caught) TOY_ART[s.caught](g, x, y + 20);
  const open = s.state === 'moving' || (s.state === 'down' && !s.caught) ? 7 : 5;
  rect(g, '#dfe6ff', x - 5, y, 10, 4);
  for (const side of [-1, 1]) {
    rect(g, '#dfe6ff', x + side * open - 1, y + 3, 3, 8);
    rect(g, '#dfe6ff', x + side * (open - 2) - 1, y + 10, 3, 3);
  }
  if (s.got && s.tick - s.got.tick < 50) shaded(g, `${s.got.points > 0 ? '+' : ''}${s.got.points}`, Math.min(W - 22, Math.max(22, s.got.x)), 46 - (s.tick - s.got.tick) * 0.15, s.got.points > 0 ? '#ffe04a' : '#ff9a8a', 2);
  dots(g, `TIME ${Math.min(CLAW.time / TICKS, Math.ceil(s.left / TICKS))}`, W - 4, 17, s.left < 10 * TICKS ? '#ff9a8a' : '#fff6e8', 1, 1);
}

export type Marks = { /** Nobody is playing: this is only to show what the game is. */ demo?: boolean; /** The last score made here, while nobody plays. */ last?: { name: string; score: number } | null };

/** Draws one moment of a game on a cabinet's screen. */
export function paintScreen(g: G, sim: AnySim, time: number, { demo = false, last = null }: Marks = {}) {
  g.imageSmoothingEnabled = false;
  if (sim.game === 'tower') paintTower(g, sim);
  else if (sim.game === 'meteor') paintMeteor(g, sim);
  else paintClaw(g, sim);
  rect(g, 'rgb(13 10 31 / 0.72)', 0, 0, W, 14);
  dots(g, demo ? GAME_NAMES[sim.game] : 'SCORE', 4, 4, '#7fe8d8');
  if (!demo) shaded(g, String(sim.score), W - 4, 2, '#ffe04a', 2, 1);
  if (demo) {
    rect(g, 'rgb(13 10 31 / 0.72)', 0, H - 34, W, 34);
    if (Math.floor(time * 1.6) % 3) shaded(g, `${CASINO.arcade.price} CHIPS A GO`, W / 2, H - 28, '#fff6e8', 2);
    dots(g, last ? `LAST: ${last.name.slice(0, 18)} ${last.score}` : HOW[sim.game], W / 2, H - 11, '#ffc233', 1, 0.5);
  } else if (sim.tick < 50) shaded(g, 'GET READY', W / 2, 88, '#fff6e8', 3);
  else if (sim.over) {
    rect(g, 'rgb(13 10 31 / 0.66)', 0, 76, W, 44);
    shaded(g, 'GAME OVER', W / 2, 84, '#ff9a8a', 3);
    dots(g, `${sim.score} POINTS`, W / 2, 107, '#fff6e8', 1, 0.5);
  }
}

export const HOW: Record<GameId, string> = { tower: 'DROP EACH GIFT ON THE LAST', meteor: 'DODGE ROCKS - CATCH GIFTS', claw: 'LINE UP - DROP - NO COAL' };
