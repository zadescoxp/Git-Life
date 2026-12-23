/** One palette for the whole city. Everything warm is a light or painted wood; everything else is cold. */
export const PALETTE = {
  snow: '#f6f3ff',
  snowShade: '#cfd0f5',

  woodDark: '#6d3626',
  wood: '#b0613a',
  stone: '#b9b2d0',
  stoneDark: '#7d77a3',
  trim: '#fff3dc',
  metal: '#2b2a55',
  brass: '#f6b83c',
  concrete: '#f0dccb',
  glass: '#2f5fc0',

  ivory: '#ffeccb',
  ivoryShade: '#eec99c',
  copper: '#46b79c',
  copperDark: '#2c8a7c',
  burgundy: '#7d1238',
  midnight: '#241a5e',
  velvet: '#c01f3c',
  mahogany: '#6b2418',
  tan: '#c8763f',

  pine: '#1f7f62',
  pineDark: '#145c50',
  pineLight: '#36a27a',

  red: '#e0312f',
  green: '#1f8f63',
  gold: '#ffc233',
  blue: '#3a78e8',
  cream: '#fff0d0',
  carrot: '#ff8a2a',
  coal: '#1c1838',
} as const;

export const LIGHT = {
  /** Lamp and window light: tungsten orange, not yellow. */
  warm: '#ffb25e',
  window: '#ffc070',
  lamp: '#ffae55',
  bulbRed: '#ff4b3e',
  bulbGreen: '#3fe07c',
  bulbBlue: '#4f9bff',
  bulbGold: '#ffc55a',
} as const;

/** Painted fronts for the houses on the hill. */
export const HOUSE_TINTS = ['#ffb199', '#ffd9a0', '#ffc2cf', '#fff0d0', '#ffcf7a', '#f7a98f', '#bfe3dc'] as const;
