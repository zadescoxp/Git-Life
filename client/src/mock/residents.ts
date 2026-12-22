import { createRng, generatePlots, SKYSCRAPER, type HomeTier, type Plot } from '@commit-city/shared';

/** A plot with whoever lives there. Phase 3 replaces this file with rows from the server. */
export type Resident = {
  plot: Plot;
  owner: string | null;
  tier: HomeTier | null;
  /** Storeys, for skyscrapers. Yours comes from the server; these are made up. */
  floors: number;
  isMe: boolean;
};

// Chance of each home by row, centre first. The remainder of each list is an empty plot.
const MIX: [HomeTier, number][][] = [
  [['smallHouse', 0.3], ['largeHouse', 0.45], ['apartment', 0.17]],
  [['skyscraper', 0.34], ['apartment', 0.36], ['largeHouse', 0.24]],
  [['skyscraper', 0.13], ['apartment', 0.27], ['largeHouse', 0.3], ['smallHouse', 0.24]],
  [['smallHouse', 0.45], ['cabin', 0.27], ['largeHouse', 0.14]],
  [['cabin', 0.36], ['mudHut', 0.32], ['smallHouse', 0.14]],
];

const FIRST = ['frosty', 'maple', 'pixel', 'cobalt', 'juniper', 'tiny', 'velvet', 'brisk', 'lunar', 'mossy', 'copper', 'quiet'];
const SECOND = ['otter', 'badger', 'wren', 'fox', 'heron', 'lynx', 'moth', 'finch', 'stoat', 'elk', 'newt', 'robin'];

export function mockResidents(): Resident[] {
  const plots = generatePlots();
  const rng = createRng(77);
  const mine = plots.filter((p) => p.row === 4 && p.sector === 0)[1]!;
  return plots.map((plot, i) => {
    if (plot.id === mine.id) return { plot, owner: 'you', tier: 'mudHut', floors: 0, isMe: true };
    let roll = rng.next();
    let tier: HomeTier | null = null;
    for (const [candidate, chance] of MIX[plot.row]!) {
      roll -= chance;
      if (roll < 0) {
        tier = candidate;
        break;
      }
    }
    // Keep the skyline low straight behind the tree, so it stands out against the sky on arrival.
    if (plot.z < 0 && Math.abs(plot.x) < 34 && (tier === 'skyscraper' || (tier === 'apartment' && plot.row < 2))) tier = 'largeHouse';
    // "demo-" keeps these from looking like real GitHub accounts.
    const owner = tier ? `demo-${FIRST[i % 12]}-${SECOND[Math.floor(i / 12 + i * 5) % 12]}` : null;
    const floors = tier === 'skyscraper' ? rng.int(SKYSCRAPER.minFloors, plot.row === 1 ? SKYSCRAPER.maxFloors : 17) : 0;
    return { plot, owner, tier, floors, isMe: false };
  });
}
