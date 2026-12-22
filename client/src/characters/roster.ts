import type { CharacterId } from '@commit-city/shared';
import type { ArtLook } from './art';
import { looseEnds, type Headwear, type Scarf } from './headwear';
import type { HeadLook } from './helmet';
import type { Outfit } from './outfit';
import { buildRig, type Frame, type Rig } from './skeleton';

export type Character = {
  id: CharacterId;
  name: string;
  /** Shown under the name on the character screen. */
  line: string;
  /** Two colours for the character's card. */
  card: [string, string];
  frame: Frame;
  head: HeadLook;
  headwear: Headwear;
  scarf?: Scarf;
  outfit: Outfit;
  art: ArtLook;
};

const WHITE = '#fff6e8';
const NIGHT = '#17132f';

/**
 * Six visitors from the ringed planet, here for their first Christmas. Original designs: ranger-show
 * helmets and suits underneath, eighties street clothes on top.
 */
export const ROSTER: readonly Character[] = [
  {
    id: 'zuno', name: 'Zuno', line: 'Landed the ship on a snowman. Says it was on purpose.', card: ['#e0312f', '#ffc233'],
    frame: { height: 1.9, shoulder: 0.2, chest: 0.172, waist: 0.138, hip: 0.162, arm: 0.0555, leg: 0.08, neck: 0.056 },
    head: { kind: 'helmet', color: '#e8322f', skin: '#58c7a4', jaw: 1, crest: 'none', crestColor: '#ffc233' },
    headwear: { kind: 'cap', color: '#2447b8', brim: '#ffc233', backwards: true },
    scarf: { color: WHITE, stripe: '#1f8f63' },
    outfit: { coat: '#d92b2e', coatShade: '#a01a2c', lining: '#ffc233', trim: '#2447b8', accent: '#ffe08a', glowing: 0.5, collar: 'stand', hem: 0.36, belt: NIGHT, buckle: '#ffc233', shirt: '#e8322f', turtleneck: true, trousers: '#e8322f', boots: WHITE, bootHeight: 0.72, sole: NIGHT, gloves: WHITE, epaulettes: true, bust: 0 },
    art: { face: 'wing', eyes: '#ffe04a', chest: 'bolt', back: 'planet', colors: ['#e8322f', '#ffc233', WHITE], patch: ['#ff9a4d', '#ffd98a', '#e8527a', '#5fe0e8'] },
  },
  {
    id: 'vexa', name: 'Vexa', line: 'Built her own spikes. Tops every tree she stands next to.', card: ['#17132f', '#e0312f'],
    frame: { height: 1.82, shoulder: 0.168, chest: 0.145, waist: 0.111, hip: 0.156, arm: 0.0435, leg: 0.074, neck: 0.045 },
    head: { kind: 'helmet', color: '#ffffff', skin: '#c9d6ff', chrome: true, jaw: 0.72, crest: 'starburst', crestColor: '#ffffff' },
    headwear: { kind: 'none' },
    scarf: { color: '#e0212a', stripe: WHITE },
    outfit: { coat: '#1d1938', coatShade: '#0d0a1f', lining: '#e0212a', trim: '#e0212a', accent: '#ff4a4a', glowing: 1, collar: 'stand', hem: 0.27, belt: '#e0212a', buckle: '#f2f6ff', shirt: '#2a2450', turtleneck: true, trousers: '#2a2450', boots: '#1d1938', bootHeight: 0.94, sole: '#e0212a', gloves: '#e0212a', epaulettes: true, bust: 1 },
    art: { face: 'razor', eyes: '#ff3b3b', chest: 'spine', back: 'burst', colors: ['#2a2450', '#e0212a', '#dfe6f4'], patch: ['#e0212a', '#f2f6ff', '#9ff0dc', WHITE] },
  },
  {
    id: 'orbo', name: 'Orbo', line: 'Came for the presents. Stayed for the gingerbread.', card: ['#ffc233', '#1fa59a'],
    frame: { height: 1.96, shoulder: 0.217, chest: 0.193, waist: 0.163, hip: 0.177, arm: 0.0625, leg: 0.088, neck: 0.062 },
    head: { kind: 'alien', color: '#7ed957', skin: '#7ed957', jaw: 1.5, crest: 'none', crestColor: '#ffc233' },
    headwear: { kind: 'beanie', color: '#e0312f', stripe: WHITE, pom: '#ffc233' },
    outfit: { coat: '#ffbf2e', coatShade: '#e08a1e', lining: '#1fa59a', trim: '#1fa59a', accent: '#e8527a', glowing: 0.2, collar: 'hood', hem: 0.83, belt: '#1fa59a', buckle: WHITE, shirt: '#1fa59a', turtleneck: true, trousers: '#3a4fb0', boots: WHITE, bootHeight: 0.34, sole: '#e0312f', gloves: WHITE, epaulettes: false, bust: 0 },
    art: { face: 'grin', eyes: '#7af0ff', chest: 'sunrise', back: 'cassette', colors: ['#1fa59a', '#ff8a3d', '#ffd98a'], patch: ['#e8527a', WHITE, '#1fa59a', '#ff8a3d'] },
  },
  {
    id: 'lumi', name: 'Lumi', line: 'Picks up every radio station on Earth. Only likes the carols.', card: ['#ff7fae', '#3fd0d8'],
    frame: { height: 1.79, shoulder: 0.165, chest: 0.144, waist: 0.113, hip: 0.158, arm: 0.0445, leg: 0.075, neck: 0.045 },
    head: { kind: 'helmet', color: '#ff8fb8', skin: '#ffd06a', jaw: 0.94, crest: 'antennae', crestColor: '#ffe04a' },
    headwear: { kind: 'cap', color: WHITE, brim: '#3fc6d0', backwards: false },
    outfit: { coat: '#fbf3ff', coatShade: '#d3c4ee', lining: '#ff7fae', trim: '#3fc6d0', accent: '#ff5f9e', glowing: 0.4, collar: 'stand', hem: 0.34, belt: '#3fc6d0', buckle: '#ffe04a', shirt: '#ff8fb8', turtleneck: true, trousers: '#ff8fb8', boots: '#3fc6d0', bootHeight: 0.86, sole: WHITE, gloves: '#3fc6d0', epaulettes: false, bust: 0.9 },
    art: { face: 'smile', eyes: '#8dfff0', chest: 'hoops', back: 'sunset', colors: ['#ff8fb8', '#3fc6d0', WHITE], patch: ['#ffd24a', '#ff8a3d', '#ff4f8b', '#1f8f63'] },
  },
  {
    id: 'korr', name: 'Korr', line: 'Everyone thinks he pulls the sleigh. He has stopped arguing.', card: ['#1f8f63', '#ffd98a'],
    frame: { height: 1.94, shoulder: 0.212, chest: 0.186, waist: 0.15, hip: 0.17, arm: 0.0605, leg: 0.085, neck: 0.06 },
    head: { kind: 'helmet', color: '#1f8f63', skin: '#c08457', jaw: 1.06, crest: 'horns', crestColor: '#ffd98a' },
    headwear: { kind: 'none' },
    outfit: { coat: '#1f7f5c', coatShade: '#125441', lining: '#ff8a3d', trim: '#ffe6c4', accent: '#ffd24a', glowing: 0.4, collar: 'fur', hem: 0.4, belt: '#8a4a2a', buckle: '#ffd24a', shirt: '#26a874', turtleneck: true, trousers: '#26a874', boots: '#8a4a2a', bootHeight: 0.64, sole: NIGHT, gloves: '#ffe6c4', epaulettes: false, bust: 0 },
    art: { face: 'tee', eyes: '#ffb52e', chest: 'arrow', back: 'reindeer', colors: ['#26a874', '#ff8a3d', '#ffe6c4'], patch: ['#ffd98a', '#8a4a2a', '#d98a5b', '#e0312f'] },
  },
  {
    id: 'pixa', name: 'Pixa', line: 'Traded a warp coil for a hat. Best deal of her life.', card: ['#7a4fe0', '#ff8a3d'],
    frame: { height: 1.78, shoulder: 0.166, chest: 0.146, waist: 0.115, hip: 0.162, arm: 0.045, leg: 0.077, neck: 0.045 },
    head: { kind: 'alien', color: '#b48cf2', skin: '#b48cf2', jaw: 1.15, crest: 'ears', crestColor: '#ff8fc8' },
    headwear: { kind: 'santa', color: '#e0212a', fur: WHITE },
    scarf: { color: '#ff8a3d', stripe: '#ffe04a' },
    outfit: { coat: '#5a3cc4', coatShade: '#3a2590', lining: '#ff8a3d', trim: '#3a2590', accent: '#ffe04a', glowing: 0.5, collar: 'hood', hem: 0.33, belt: '#ff8a3d', buckle: WHITE, shirt: '#2f6ae0', turtleneck: true, trousers: '#2f6ae0', boots: WHITE, bootHeight: 0.84, sole: '#ff8a3d', gloves: WHITE, epaulettes: false, bust: 1 },
    art: { face: 'lashes', eyes: '#ffe04a', chest: 'comet', back: 'saucer', colors: ['#2f6ae0', '#ff8a3d', WHITE], patch: ['#ff8fc8', '#e0312f', '#ffe04a', '#aef5d0'] },
  },
];

export const characterById = (id: CharacterId) => ROSTER.find((c) => c.id === id) ?? ROSTER[0]!;
export const rosterIndex = (id: CharacterId) => Math.max(0, ROSTER.findIndex((c) => c.id === id));

const rigs = new Map<CharacterId, Rig>();
export function rigFor(id: CharacterId): Rig {
  let rig = rigs.get(id);
  if (!rig) {
    const c = characterById(id);
    rigs.set(id, (rig = buildRig(c.frame, c.outfit.hem, looseEnds(c.frame.height, c.headwear, c.scarf))));
  }
  return rig;
}
