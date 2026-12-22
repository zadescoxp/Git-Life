import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace } from 'three';

export type G = CanvasRenderingContext2D;

export type FaceArt = 'wing' | 'razor' | 'smile' | 'tee' | 'grin' | 'lashes';
export type ChestArt = 'bolt' | 'spine' | 'sunrise' | 'hoops' | 'arrow' | 'comet';
export type BackArt = 'planet' | 'burst' | 'cassette' | 'sunset' | 'reindeer' | 'saucer';
export type ArtLook = {
  face: FaceArt;
  eyes: string;
  chest: ChestArt;
  back: BackArt;
  /** Suit colour, its accent, and the lightest tone. */
  colors: [string, string, string];
  /** Colours for the picture on the back of the coat. */
  patch: [string, string, string, string];
};

const COLUMNS = 6;
const ROWS = 3;
const CELL = 512;
export type ArtRow = 'face' | 'chest' | 'back';

export function artCell(index: number, row: ArtRow) {
  const w = 1 / COLUMNS;
  const h = 1 / ROWS;
  const r = row === 'face' ? 0 : row === 'chest' ? 1 : 2;
  return { u: index * w, v: 1 - (r + 1) * h, w, h };
}

/** Paints every visor, chest and back patch into one texture. Each cell runs -100..100, Y up. */
export function paintArt(looks: readonly ArtLook[]): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = CELL * COLUMNS;
  canvas.height = CELL * ROWS;
  const g = canvas.getContext('2d')!;
  looks.forEach((look, i) => {
    [() => FACE[look.face](g, look), () => chest(g, look), () => paintBack(g, look.back, look.patch)].forEach((paint, row) => {
      g.save();
      g.beginPath();
      g.rect(i * CELL, row * CELL, CELL, CELL);
      g.clip();
      g.translate((i + 0.5) * CELL, (row + 0.5) * CELL);
      g.scale(CELL / 200, -CELL / 200);
      g.lineJoin = 'round';
      g.lineCap = 'round';
      paint();
      g.restore();
    });
  });
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.anisotropy = 8;
  return t;
}

export const INK = '#0d0a1f';
export function shape(g: G, points: readonly (readonly [number, number])[], fill: string, mirror = false) {
  g.fillStyle = fill;
  for (const s of mirror ? [1, -1] : [1]) {
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x * s, y) : g.moveTo(x * s, y)));
    g.closePath();
    g.fill();
  }
}
export function oval(g: G, x: number, y: number, rx: number, ry: number, fill: string, turn = 0) {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  g.fill();
}

/** Dark glass with a pale rim and hard airbrush reflections. */
function visor(g: G, path: () => void, rim: string) {
  g.beginPath();
  path();
  g.closePath();
  g.fillStyle = INK;
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = '#24346f';
  g.fillRect(-100, -100, 200, 82);
  g.fillStyle = '#5fd0e8';
  g.beginPath();
  g.moveTo(-100, 60); g.lineTo(-58, 60); g.lineTo(-86, -40); g.lineTo(-120, -40);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.92)';
  for (const [x, w] of [[34, 9], [50, 3.5]] as const) {
    g.beginPath();
    g.moveTo(x, 80); g.lineTo(x + w, 80); g.lineTo(x + w - 34, -60); g.lineTo(x - 34, -60);
    g.fill();
  }
  g.restore();
  g.lineWidth = 4.5;
  g.strokeStyle = rim;
  g.beginPath();
  path();
  g.closePath();
  g.stroke();
}
function mouthplate(g: G, fill: string) {
  shape(g, [[-25, -46], [25, -46], [33, -62], [20, -90], [-20, -90], [-33, -62]], INK);
  shape(g, [[-22, -49], [22, -49], [28, -62], [17, -86], [-17, -86], [-28, -62]], fill);
  g.strokeStyle = INK;
  g.lineWidth = 2.6;
  for (const y of [-58, -66, -74]) {
    g.beginPath();
    g.moveTo(-15 + (y + 74) * -0.2, y);
    g.lineTo(15 - (y + 74) * -0.2, y);
    g.stroke();
  }
}

const FACE: Record<FaceArt, (g: G, l: ArtLook) => void> = {
  wing(g, l) {
    shape(g, [[-100, 64], [0, 26], [100, 64], [100, 100], [-100, 100]], l.colors[1]);
    visor(g, () => { g.moveTo(-84, 34); g.lineTo(0, 10); g.lineTo(84, 34); g.lineTo(70, -22); g.lineTo(24, -36); g.lineTo(0, -24); g.lineTo(-24, -36); g.lineTo(-70, -22); }, l.colors[2]);
    shape(g, [[16, -12], [62, 8], [54, -9], [20, -21]], l.eyes, true);
    mouthplate(g, '#dfe6f4');
  },
  razor(g, l) {
    // Mostly chrome, so only thin slashes are painted.
    shape(g, [[6, -8], [84, 30], [70, -4], [14, -30]], INK, true);
    shape(g, [[20, -10], [70, 15], [62, 1], [23, -17]], l.eyes, true);
    shape(g, [[0, 2], [5, -46], [0, -92], [-5, -46]], INK);
    shape(g, [[14, -52], [48, -40], [20, -70]], INK, true);
  },
  smile(g, l) {
    visor(g, () => {
      g.moveTo(-60, 44); g.bezierCurveTo(-30, 54, 30, 54, 60, 44); g.bezierCurveTo(88, 34, 86, -30, 62, -44); g.bezierCurveTo(30, -58, -30, -58, -62, -44); g.bezierCurveTo(-86, -30, -88, 34, -60, 44);
    }, l.colors[2]);
    g.strokeStyle = l.eyes;
    g.lineWidth = 9;
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(s * 32 - 15, -4); g.quadraticCurveTo(s * 32, 26, s * 32 + 15, -4);
      g.stroke();
    }
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(-12, -24); g.quadraticCurveTo(0, -38, 12, -24);
    g.stroke();
    shape(g, [[-14, -70], [14, -70], [9, -82], [-9, -82]], l.colors[1]);
  },
  tee(g, l) {
    visor(g, () => { g.moveTo(-82, 26); g.lineTo(82, 26); g.lineTo(74, -14); g.lineTo(15, -20); g.lineTo(11, -84); g.lineTo(-11, -84); g.lineTo(-15, -20); g.lineTo(-74, -14); }, l.colors[2]);
    shape(g, [[22, -7], [58, 0], [58, 12], [22, 9]], l.eyes, true);
    shape(g, [[26, -44], [62, -34], [48, -66], [26, -78]], l.colors[1], true);
    shape(g, [[-9, 40], [9, 40], [5, 100], [-5, 100]], l.colors[2]);
  },
  grin(g, l) {
    for (const s of [-1, 1]) {
      oval(g, s * 42, 0, 27, 33, INK, s * -0.32);
      oval(g, s * 47, 13, 8, 10, '#ffffff', s * -0.3);
      oval(g, s * 35, -13, 4.5, 5.5, l.eyes);
      oval(g, s * 58, -40, 13, 7, '#ff8f7a', s * 0.2);
    }
    g.strokeStyle = INK;
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(-27, -52); g.quadraticCurveTo(0, -78, 27, -52);
    g.stroke();
    shape(g, [[-9, -63], [1, -65], [0, -56], [-8, -55]], '#fff6e4');
    for (const [x, y, r] of [[-20, 50, 5], [-8, 60, 3.5], [16, 54, 4]] as const) oval(g, x, y, r, r, l.colors[1]);
  },
  lashes(g, l) {
    for (const s of [-1, 1]) {
      g.save();
      g.scale(s, 1);
      shape(g, [[12, -14], [22, 16], [48, 28], [74, 20], [92, 36], [82, 4], [62, -20], [34, -28]], INK);
      oval(g, 46, -1, 17, 20, l.eyes, -0.2);
      oval(g, 46, -1, 7, 12, INK, -0.1);
      oval(g, 53, 9, 6, 7, '#ffffff');
      g.restore();
      oval(g, s * 62, -40, 12, 6, '#ff7fae', s * 0.2);
    }
    shape(g, [[-15, -58], [-5, -52], [0, -55], [5, -52], [15, -58], [0, -69]], '#d62a6a');
    shape(g, [[0, 38], [7, 52], [0, 66], [-7, 52]], l.eyes);
  },
};

function chest(g: G, l: ArtLook) {
  const [suit, accent, light] = l.colors;
  g.fillStyle = suit;
  g.fillRect(-100, -100, 200, 200);
  switch (l.chest) {
    case 'bolt':
      shape(g, [[-100, 100], [100, 100], [100, 42], [0, 8], [-100, 42]], light);
      shape(g, [[12, 88], [-36, 4], [-8, 8], [-22, -66], [38, 26], [10, 22], [34, 88]], INK);
      shape(g, [[12, 80], [-26, 11], [0, 14], [-13, -44], [29, 20], [2, 16], [24, 80]], accent);
      break;
    case 'spine':
      shape(g, [[-100, 100], [-100, -10], [0, 40], [100, -10], [100, 100]], light);
      shape(g, [[-100, 100], [-100, 14], [0, 62], [100, 14], [100, 100]], suit);
      for (let i = 0; i < 4; i++) shape(g, [[-24 + i * 4, 28 - i * 32], [0, 14 - i * 32], [24 - i * 4, 28 - i * 32], [0, 2 - i * 32]], accent);
      break;
    case 'sunrise':
      for (let i = 0; i < 4; i++) oval(g, 0, -20, 88 - i * 20, 88 - i * 20, i % 2 ? light : accent);
      g.fillStyle = suit;
      g.fillRect(-100, -100, 200, 80);
      break;
    case 'hoops':
      g.fillStyle = light;
      g.fillRect(-100, 10, 200, 26);
      g.fillStyle = accent;
      g.fillRect(-100, 36, 200, 12);
      g.fillRect(-100, -4, 200, 14);
      oval(g, 0, 22, 27, 27, INK);
      oval(g, 0, 22, 23, 23, light);
      oval(g, 0, 22, 14, 14, accent);
      break;
    case 'arrow':
      for (let i = 0; i < 3; i++) shape(g, [[-100, 90 - i * 40], [0, 34 - i * 40], [100, 90 - i * 40], [100, 70 - i * 40], [0, 14 - i * 40], [-100, 70 - i * 40]], i === 1 ? accent : light);
      break;
    case 'comet':
      for (const [k, c] of [[0, accent], [1, light], [2, '#ffd24a']] as const) shape(g, [[-100, 46 - k * 15], [20, 18 - k * 9], [20, 9 - k * 9], [-100, 31 - k * 15]], c);
      star(g, 28, 6, 36, INK);
      star(g, 28, 6, 30, light);
  }
}

export function star(g: G, x: number, y: number, r: number, fill: string, points = 5, inner = 0.45) {
  shape(g, Array.from({ length: points * 2 }, (_, i) => {
    const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2;
    const k = i % 2 ? r * inner : r;
    return [x + Math.cos(a) * k, y + Math.sin(a) * k] as const;
  }), fill);
}

/** Big jacket-back pictures. You look at your own back all day, so it had better be good. */
export function paintBack(g: G, back: BackArt, [a, b, c, d]: ArtLook['patch']) {
  switch (back) {
    case 'planet': {
      oval(g, 0, 4, 62, 62, INK);
      oval(g, 0, 4, 57, 57, a);
      g.save();
      g.beginPath();
      g.arc(0, 4, 57, 0, Math.PI * 2);
      g.clip();
      for (const [y, h, f] of [[34, 10, b], [12, 14, c], [-16, 8, b], [-36, 14, c]] as const) { g.fillStyle = f; g.fillRect(-60, y, 120, h); }
      oval(g, 30, -18, 58, 60, 'rgba(13,10,31,0.28)');
      g.restore();
      for (const [w, f] of [[17, INK], [10, d]] as const) {
        g.strokeStyle = f;
        g.lineWidth = w;
        g.beginPath();
        g.ellipse(0, 0, 88, 20, 0.34, Math.PI * 0.94, Math.PI * 2.06);
        g.stroke();
      }
      star(g, -66, 66, 13, d, 4, 0.28);
      star(g, 68, -62, 10, d, 4, 0.28);
      break;
    }
    case 'burst': {
      oval(g, 0, 0, 74, 74, INK);
      oval(g, 0, 0, 69, 69, a);
      for (let y = -66; y < 0; y += 9) for (let x = -66; x < 70; x += 9) {
        const r = Math.min(4.4, -y * 0.07);
        if (Math.hypot(x, y) < 64) oval(g, x + (y % 18 ? 4.5 : 0), y, r, r, INK);
      }
      star(g, 0, 0, 96, INK, 8, 0.24);
      star(g, 0, 0, 86, b, 8, 0.19);
      star(g, 0, 0, 40, c, 4, 0.3);
      break;
    }
    case 'cassette': {
      g.fillStyle = INK;
      g.fillRect(-84, -56, 168, 112);
      g.fillStyle = a;
      g.fillRect(-79, -51, 158, 102);
      g.fillStyle = b;
      g.fillRect(-66, -20, 132, 62);
      g.fillStyle = c;
      g.fillRect(-66, 14, 132, 9);
      g.fillStyle = d;
      g.fillRect(-66, 5, 132, 9);
      g.fillStyle = INK;
      g.fillRect(-44, -13, 88, 32);
      for (const s of [-1, 1]) {
        oval(g, s * 25, 3, 13, 13, '#fff6e4');
        star(g, s * 25, 3, 10, INK, 6, 0.55);
      }
      shape(g, [[-46, -51], [46, -51], [38, -28], [-38, -28]], INK);
      text(g, 'XMAS MIX', 0, 31, 15, INK);
      break;
    }
    case 'sunset': {
      oval(g, 0, 10, 73, 73, INK);
      g.save();
      g.beginPath();
      g.arc(0, 10, 68, 0, Math.PI * 2);
      g.clip();
      [a, b, c].forEach((f, i) => { g.fillStyle = f; g.fillRect(-80, 80 - (i + 1) * 50, 160, 50); });
      g.fillStyle = INK;
      for (let i = 0; i < 5; i++) g.fillRect(-80, -52 + i * 15, 160, 6.5 - i * 1.1);
      g.restore();
      // A pine instead of a palm.
      for (let i = 0; i < 4; i++) shape(g, [[-32 + i * 7, -62 + i * 24], [0, -14 + i * 24], [32 - i * 7, -62 + i * 24]], INK);
      for (let i = 0; i < 4; i++) shape(g, [[-25 + i * 6, -58 + i * 24], [0, -20 + i * 24], [25 - i * 6, -58 + i * 24]], d);
      star(g, 0, 62, 13, '#ffe07a');
      break;
    }
    case 'reindeer': {
      shape(g, [[0, 92], [80, 46], [80, -46], [0, -92], [-80, -46], [-80, 46]], INK);
      shape(g, [[0, 84], [73, 42], [73, -42], [0, -84], [-73, -42], [-73, 42]], a);
      g.strokeStyle = b;
      g.lineWidth = 7;
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(s * 13, 18); g.lineTo(s * 32, 58); g.moveTo(s * 21, 35); g.lineTo(s * 47, 42); g.moveTo(s * 28, 50); g.lineTo(s * 17, 66);
        g.stroke();
      }
      shape(g, [[-24, 20], [24, 20], [30, 2], [15, -46], [0, -56], [-15, -46], [-30, 2]], INK);
      shape(g, [[-20, 16], [20, 16], [25, 1], [12, -42], [0, -50], [-12, -42], [-25, 1]], c);
      shape(g, [[6, 3], [19, 9], [15, -5]], INK, true);
      oval(g, 0, -40, 11, 10, d);
      break;
    }
    case 'saucer': {
      shape(g, [[-22, -6], [22, -6], [64, -88], [-64, -88]], INK);
      shape(g, [[-18, -8], [18, -8], [55, -83], [-55, -83]], d);
      g.fillStyle = a;
      g.fillRect(-19, -80, 38, 34);
      g.fillStyle = b;
      g.fillRect(-4, -80, 8, 34);
      g.fillRect(-19, -66, 38, 7);
      oval(g, 0, 26, 40, 40, INK);
      oval(g, 0, 26, 35, 35, '#bff4ff');
      oval(g, -12, 40, 9, 12, '#ffffff', 0.5);
      oval(g, 0, 10, 88, 26, INK);
      oval(g, 0, 12, 82, 20, a);
      oval(g, 0, 17, 58, 9, b);
      for (const x of [-56, -28, 0, 28, 56]) oval(g, x, 2 + Math.abs(x) * 0.07, 6, 5, c);
      shape(g, [[-22, 58], [24, 58], [34, 84], [2, 96]], INK);
      shape(g, [[-17, 62], [20, 62], [29, 82], [3, 91]], '#e0312f');
      oval(g, 32, 82, 8, 8, '#ffffff');
    }
  }
}

export function text(g: G, words: string, x: number, y: number, size: number, fill: string, font = 'Chango, "Overpass Variable", sans-serif') {
  g.save();
  g.translate(x, y);
  g.scale(1, -1);
  g.fillStyle = fill;
  g.font = `${size}px ${font}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(words, 0, 0);
  g.restore();
}
