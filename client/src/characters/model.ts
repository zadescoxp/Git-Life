import type { BufferGeometry } from 'three';
import { artCell } from './art';
import { buildHeadwear, buildScarf } from './headwear';
import { buildHead } from './helmet';
import { buildOutfit } from './outfit';
import { rigFor, rosterIndex, type Character } from './roster';
import { SkinBuilder } from './surface';

/** Close up, across the street, and far away. */
export const MODEL_DETAIL = [1, 0.5, 0.26] as const;

export function buildCharacter(c: Character, detail: number): BufferGeometry {
  const b = new SkinBuilder(detail);
  const rig = rigFor(c.id);
  const i = rosterIndex(c.id);
  buildHead(b, rig, c.head, artCell(i, 'face'));
  buildHeadwear(b, rig, c.head, c.headwear);
  buildOutfit(b, rig, c.outfit, { chest: artCell(i, 'chest'), back: artCell(i, 'back') });
  if (c.scarf) buildScarf(b, rig, c.scarf);
  return b.build();
}
