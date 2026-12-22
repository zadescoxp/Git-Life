import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace } from 'three';
import { INK, oval, paintBack, shape, star, text, type BackArt, type G } from '../characters/art';
import { STICKER_COUNT } from '../state/stickers';

export const STICKER_GRID = 4;
const CELL = 320;
const DIE_CUT = 11;

const old = (back: BackArt, patch: [string, string, string, string]) => (g: G) => paintBack(g, back, patch);

/** Sixteen stickers off an imaginary 1987 roll. All drawn here; none belong to a real brand. */
const ART: ((g: G) => void)[] = [
  old('planet', ['#ff9a4d', '#ffd98a', '#e8527a', '#5fe0e8']),
  function radStar(g) {
    ['#e8527a', '#ff8a3d', '#ffe04a', '#3fd0d8'].forEach((c, i) => {
      g.strokeStyle = c;
      g.lineWidth = 13;
      g.beginPath();
      g.arc(-6, -46, 96 - i * 13, Math.PI * 0.3, Math.PI * 0.86);
      g.stroke();
    });
    star(g, 24, 12, 58, INK);
    star(g, 24, 12, 49, '#ffe04a');
    text(g, 'RAD', 24, 8, 25, '#e0312f');
  },
  old('cassette', ['#e8527a', '#fff6e8', '#1fa59a', '#ff8a3d']),
  function coolYule(g) {
    shape(g, [[-94, 38], [94, 58], [88, -38], [-88, -58]], INK);
    shape(g, [[-86, 31], [86, 50], [81, -31], [-81, -50]], '#1f8f63');
    for (let i = -4; i < 5; i++) shape(g, [[i * 20 - 6, 36 + i * 2], [i * 20 + 4, 37 + i * 2], [i * 20 - 2, 46 + i * 2], [i * 20 - 10, 45 + i * 2]], '#fff6e8');
    g.save();
    g.rotate(0.1);
    text(g, 'COOL', 0, 17, 37, '#ffe04a');
    text(g, 'YULE', 0, -20, 37, '#fff6e8');
    g.restore();
  },
  old('saucer', ['#ff8fc8', '#e0312f', '#ffe04a', '#aef5d0']),
  function gingerbread(g) {
    const body = (grow: number, fill: string) => {
      oval(g, 0, 52, 33 + grow, 32 + grow, fill);
      oval(g, 0, -8, 32 + grow, 42 + grow, fill);
      for (const s of [-1, 1]) {
        oval(g, s * 46, 12, 32 + grow, 15 + grow, fill, s * 0.3);
        oval(g, s * 25, -60, 17 + grow, 32 + grow, fill, s * 0.35);
      }
    };
    body(6, INK);
    body(0, '#c9793a');
    for (const s of [-1, 1]) {
      oval(g, s * 13, 58, 8, 10, '#ffffff');
      oval(g, s * 11, 56, 4.5, 5.5, INK);
      g.strokeStyle = '#fff6e8';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(s * 58, 30); g.lineTo(s * 65, 4);
      g.moveTo(s * 16, -72); g.lineTo(s * 40, -80);
      g.stroke();
    }
    g.strokeStyle = '#fff6e8';
    g.beginPath();
    g.arc(0, 42, 13, Math.PI * 1.1, Math.PI * 1.9);
    g.stroke();
    for (const [y, c] of [[10, '#e0312f'], [-10, '#ffe04a'], [-30, '#3fd0d8']] as const) oval(g, 0, y, 6, 6, c);
  },
  old('sunset', ['#ffd24a', '#ff8a3d', '#ff4f8b', '#1f8f63']),
  function smellsOfPine(g) {
    oval(g, 0, 0, 84, 84, INK);
    oval(g, 0, 0, 78, 78, '#fff6e8');
    oval(g, 0, 0, 56, 56, '#aef5d0');
    for (let i = 0; i < 3; i++) shape(g, [[-36 + i * 8, -34 + i * 23], [0, 8 + i * 23], [36 - i * 8, -34 + i * 23]], i % 2 ? '#26a874' : '#1f8f63');
    g.fillStyle = '#8a4a2a';
    g.fillRect(-6, -46, 12, 13);
    for (const s of [-1, 1]) oval(g, s * 9, -16, 4, 6, INK);
    for (const [words, top] of [['SCRATCH ME', true], ['I SMELL OF PINE', false]] as const) {
      const span = words.length * 0.165;
      [...words].forEach((c, i) => {
        const k = (i + 0.5) / words.length - 0.5;
        const a = top ? Math.PI / 2 - k * span : -Math.PI / 2 + k * span;
        g.save();
        g.translate(Math.cos(a) * 67, Math.sin(a) * 67);
        g.rotate(top ? a - Math.PI / 2 : a + Math.PI / 2);
        text(g, c, 0, 0, 14, '#e0312f');
        g.restore();
      });
    }
  },
  old('reindeer', ['#ffd98a', '#8a4a2a', '#d98a5b', '#e0312f']),
  function bolt(g) {
    shape(g, [[28, 98], [-58, -10], [-14, -6], [-34, -98], [62, 20], [16, 18], [58, 98]], INK);
    shape(g, [[26, 90], [-42, -1], [-4, 2], [-20, -70], [46, 12], [6, 10], [44, 90]], '#ffe04a');
    shape(g, [[26, 90], [-42, -1], [-28, 0], [34, 90]], '#ffffff');
  },
  function skate(g) {
    shape(g, [[-46, 82], [16, 82], [18, 22], [66, 6], [78, -40], [-50, -40]], INK);
    shape(g, [[-39, 75], [9, 75], [12, 17], [60, 1], [70, -33], [-43, -33]], '#fff6e8');
    g.fillStyle = '#e8527a';
    g.fillRect(-39, 56, 49, 13);
    shape(g, [[-43, -14], [66, -14], [70, -27], [-43, -27]], '#3fd0d8');
    for (let i = 0; i < 3; i++) shape(g, [[0, 38 - i * 12], [16, 42 - i * 12], [16, 37 - i * 12], [0, 33 - i * 12]], '#ffc233');
    g.fillStyle = INK;
    g.fillRect(-52, -52, 132, 12);
    for (const x of [-30, 50]) {
      oval(g, x, -68, 22, 22, INK);
      oval(g, x, -68, 16, 16, '#ff8a3d');
      oval(g, x, -68, 6, 6, '#fff6e8');
    }
  },
  function toEarth(g) {
    shape(g, [[-94, 48], [58, 48], [94, 0], [58, -48], [-94, -48]], INK);
    shape(g, [[-87, 41], [55, 41], [85, 0], [55, -41], [-87, -41]], '#fff6e8');
    oval(g, 60, 0, 9, 9, INK);
    g.fillStyle = '#e0312f';
    g.fillRect(-87, 14, 130, 5);
    text(g, 'TO: EARTH', -20, 28, 18, INK);
    text(g, 'LOVE,', -24, -2, 18, '#1f8f63');
    text(g, 'SPACE', -20, -24, 25, '#e0312f');
  },
  old('burst', ['#e0212a', '#f2f6ff', '#9ff0dc', '#ffffff']),
  function boombox(g) {
    g.fillStyle = INK;
    g.fillRect(-92, -58, 184, 98);
    g.strokeStyle = INK;
    g.lineWidth = 13;
    g.strokeRect(-62, 34, 124, 30);
    g.fillStyle = '#7a4fe0';
    g.fillRect(-85, -51, 170, 84);
    g.fillStyle = '#ffe04a';
    g.fillRect(-85, 18, 170, 9);
    for (const s of [-1, 1]) {
      oval(g, s * 49, -14, 32, 32, INK);
      oval(g, s * 49, -14, 24, 24, '#e8edf7');
      oval(g, s * 49, -14, 11, 11, '#e8527a');
    }
    g.fillStyle = INK;
    g.fillRect(-15, -26, 30, 26);
    g.fillStyle = '#3fd0d8';
    g.fillRect(-10, -21, 20, 16);
    for (const [x, y] of [[-96, 64], [92, 74]] as const) star(g, x * 0.86, y, 14, '#ff8a3d', 4, 0.3);
  },
  function snowman(g) {
    oval(g, 0, -34, 60, 56, INK);
    oval(g, 0, -34, 53, 49, '#f6f3ff');
    oval(g, 0, 34, 46, 44, INK);
    oval(g, 0, 34, 39, 37, '#f6f3ff');
    for (const s of [-1, 1]) {
      // Googly, looking at nothing in particular.
      oval(g, s * 15, 42, 14, 14, INK);
      oval(g, s * 15, 42, 11, 11, '#ffffff');
      oval(g, s * 15 + 3, 42 - s * 4, 5.5, 5.5, INK);
    }
    shape(g, [[-4, 32], [4, 27], [38, 18]], '#ff8a2a');
    shape(g, [[-48, 2], [48, 2], [46, -14], [-46, -14]], '#e0312f');
    shape(g, [[16, -10], [38, -10], [42, -50], [22, -50]], '#e0312f');
    shape(g, [[-40, 70], [40, 70], [40, 62], [-40, 62]], INK);
    shape(g, [[-27, 98], [27, 98], [27, 68], [-27, 68]], INK);
  },
  function pizza(g) {
    shape(g, [[-74, 62], [74, 62], [4, -92]], INK);
    shape(g, [[-60, 48], [60, 48], [4, -76]], '#ffd24a');
    g.lineWidth = 22;
    g.strokeStyle = INK;
    g.beginPath();
    g.moveTo(-70, 60); g.quadraticCurveTo(0, 78, 70, 60);
    g.stroke();
    g.lineWidth = 12;
    g.strokeStyle = '#d98a3a';
    g.stroke();
    for (const [x, y, r] of [[-26, 30, 13], [22, 28, 14], [0, -6, 12], [6, -44, 8]] as const) oval(g, x, y, r, r, '#e0312f');
    for (const s of [-1, 1]) oval(g, s * 13 - 2, 12, 5, 7, INK);
    for (const [x, y] of [[-40, 44], [4, 40], [24, 4]] as const) star(g, x, y, 7, '#1f8f63', 4, 0.5);
  },
];

/** Every sticker with a white die-cut edge. */
export function paintStickers(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = CELL * STICKER_GRID;
  const g = canvas.getContext('2d')!;
  const one = document.createElement('canvas');
  one.width = one.height = CELL;
  const p = one.getContext('2d')!;
  for (let i = 0; i < STICKER_COUNT; i++) {
    p.setTransform(1, 0, 0, 1, 0, 0);
    p.globalCompositeOperation = 'source-over';
    p.clearRect(0, 0, CELL, CELL);
    p.translate(CELL / 2, CELL / 2);
    p.scale(CELL / 232, -CELL / 232);
    p.lineJoin = p.lineCap = 'round';
    ART[i]!(p);
    const x = (i % STICKER_GRID) * CELL;
    const y = Math.floor(i / STICKER_GRID) * CELL;
    // The edge is the picture's own silhouette in white, stamped in a ring.
    const edge = document.createElement('canvas');
    edge.width = edge.height = CELL;
    const e = edge.getContext('2d')!;
    for (let k = 0; k < 24; k++) e.drawImage(one, Math.cos((k / 24) * Math.PI * 2) * DIE_CUT, Math.sin((k / 24) * Math.PI * 2) * DIE_CUT);
    e.globalCompositeOperation = 'source-in';
    e.fillStyle = '#ffffff';
    e.fillRect(0, 0, CELL, CELL);
    g.drawImage(edge, x, y);
    g.drawImage(one, x, y);
  }
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.anisotropy = 8;
  stickerSheet = canvas;
  return t;
}

/** Kept so the interface can show the next sticker on the roll. */
export let stickerSheet: HTMLCanvasElement | null = null;
