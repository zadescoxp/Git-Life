import { BufferAttribute, type BufferGeometry } from 'three';
import { GeoBuilder, MODE } from '../gfx/geo';
import { PALETTE as P } from '../gfx/palette';

/** Body parts the rig shader knows. Left is +X. */
const PART = { body: 0, head: 1, armL: 2, armR: 3, legL: 4, legR: 5, shinL: 6, shinR: 7, handL: 8, handR: 9, scarf: 10 };
/** Which of the player's colours a part takes. */
const SLOT = { own: 0, coat: 1, accent: 2, trousers: 3, skin: 4, hair: 5 };

const W = '#ffffff';

/** A 1.7 m townsperson in winter clothes, facing +Z. */
export function buildAvatar(detail: 'near' | 'far'): BufferGeometry {
  const near = detail === 'near';
  /** Fewer sides for people across the street. */
  const n = (sides: number) => (near ? sides : Math.max(4, Math.round(sides * 0.5)));
  const b = new GeoBuilder();
  const parts: number[] = [];
  const part = (id: number, build: () => void) => {
    const before = b.vertexCount;
    build();
    for (let i = before; i < b.vertexCount; i++) parts.push(id);
  };
  const t = (tint: number) => ({ tint, mode: MODE.bare });

  part(PART.body, () => {
    b.cyl(0.25, 0.36, 0.62, n(12), 0, 0.6, 0, W, { ...t(SLOT.coat), smooth: true });
    b.ball(0.25, 0, 1.2, 0, W, t(SLOT.coat), [1.12, 0.45, 0.95], n(12));
    b.cyl(0.365, 0.375, 0.08, n(12), 0, 0.58, 0, P.cream, { mode: MODE.bare, smooth: true });
    b.cyl(0.325, 0.33, 0.07, n(12), 0, 0.8, 0, P.woodDark, { mode: MODE.bare, smooth: true });
    b.box(0.09, 0.08, 0.04, 0, 0.795, 0.325, P.brass, { mode: MODE.bare });
    for (const y of [0.93, 1.05]) b.ball(0.022, 0, y, 0.3 - (y - 0.93) * 0.18, P.cream, { mode: MODE.bare }, undefined, n(6));
    // Scarf collar.
    b.torus(0.17, 0.075, 0, 1.25, 0.01, W, { ...t(SLOT.accent), rot: [Math.PI / 2, 0, 0] }, n(10), n(6));
  });
  part(PART.head, () => {
    b.ball(0.235, 0, 1.47, 0, W, t(SLOT.skin), [1, 1.02, 0.97], n(12));
    b.ball(0.243, 0, 1.5, -0.03, W, t(SLOT.hair), [1.02, 0.95, 0.96], n(11));
    b.ball(0.205, 0, 1.455, 0.055, W, t(SLOT.skin), [1, 0.92, 0.95], n(11));
    for (const s of [-1, 1]) {
      b.ball(0.028, s * 0.082, 1.47, 0.238, P.coal, { mode: MODE.bare }, [1, 1.35, 0.6], n(8));
      b.ball(0.036, s * 0.125, 1.405, 0.2, '#ee9c84', { mode: MODE.bare }, [1, 0.6, 0.35], n(8));
    }
    b.ball(0.03, 0, 1.425, 0.255, '#f0a184', { mode: MODE.bare }, undefined, n(8));
    // Bobble hat.
    b.ball(0.25, 0, 1.63, -0.012, W, t(SLOT.accent), [1, 0.66, 1], n(11));
    b.torus(0.232, 0.05, 0, 1.575, 0, P.cream, { mode: MODE.bare, rot: [Math.PI / 2 - 0.12, 0, 0] }, n(12), n(6));
    b.ball(0.085, 0, 1.815, -0.02, P.cream, { mode: MODE.bare }, undefined, n(9));
  });
  for (const s of [1, -1]) {
    part(s > 0 ? PART.armL : PART.armR, () => {
      b.ball(0.11, s * 0.3, 1.12, 0, W, t(SLOT.coat), undefined, n(9));
      b.cyl(0.1, 0.085, 0.27, n(9), s * 0.33, 0.86, 0, W, { ...t(SLOT.coat), smooth: true });
    });
    part(s > 0 ? PART.handL : PART.handR, () => {
      b.ball(0.088, s * 0.36, 0.87, 0, W, t(SLOT.coat), undefined, n(8));
      b.cyl(0.088, 0.09, 0.2, n(9), s * 0.36, 0.67, 0, W, { ...t(SLOT.coat), smooth: true });
      b.cyl(0.1, 0.1, 0.06, n(9), s * 0.36, 0.645, 0, P.cream, { mode: MODE.bare, smooth: true });
      b.ball(0.088, s * 0.36, 0.585, 0.01, W, t(SLOT.accent), [1, 1.1, 1.05], n(9));
      b.ball(0.035, s * 0.29, 0.605, 0.05, W, t(SLOT.accent), undefined, n(6));
    });
    part(s > 0 ? PART.legL : PART.legR, () => {
      b.cyl(0.13, 0.11, 0.34, n(9), s * 0.13, 0.36, 0, W, { ...t(SLOT.trousers), smooth: true });
    });
    part(s > 0 ? PART.shinL : PART.shinR, () => {
      b.ball(0.108, s * 0.13, 0.38, 0, W, t(SLOT.trousers), undefined, n(8));
      b.cyl(0.11, 0.115, 0.25, n(9), s * 0.13, 0.11, 0, P.woodDark, { mode: MODE.bare, smooth: true });
      b.cyl(0.128, 0.128, 0.06, n(9), s * 0.13, 0.33, 0, P.cream, { mode: MODE.bare, smooth: true });
      b.ball(0.12, s * 0.13, 0.075, 0.06, P.woodDark, { mode: MODE.bare }, [0.95, 0.66, 1.45], n(9));
    });
  }
  part(PART.scarf, () => {
    for (let i = 0; i < 5; i++) {
      b.boxAt(0.15, 0.13, 0.045, 0.09, 1.16 - i * 0.115, -0.285 - i * 0.02, W, t(SLOT.accent));
    }
    b.boxAt(0.15, 0.05, 0.047, 0.09, 1.16 - 5 * 0.105, -0.375, P.cream, { mode: MODE.bare });
  });

  const g = b.build();
  g.setAttribute('aPart', new BufferAttribute(Float32Array.from(parts), 1));
  return g;
}
