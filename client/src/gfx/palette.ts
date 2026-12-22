/** One palette for the whole city. Everything warm is a light or painted wood; everything else is cold. */
export const PALETTE = {
  snow: '#dfe8ff',
  snowShade: '#b7c8f2',

  mud: '#8c5d40',
  mudDark: '#6c4430',
  thatch: '#b88d4c',
  thatchDark: '#94703a',
  log: '#8a5735',
  logLight: '#a56c42',
  logEnd: '#d1a06a',
  woodDark: '#4a2f23',
  wood: '#7a4e33',
  stone: '#7c839c',
  stoneDark: '#565d78',
  trim: '#f1ead9',
  roofSlate: '#3b4568',
  roofRed: '#7d3038',
  metal: '#2c3350',
  brass: '#e0a83e',
  concrete: '#a4acc6',
  glass: '#22335f',

  pine: '#1b5a42',
  pineDark: '#123d33',
  pineLight: '#2a7552',

  red: '#c4323a',
  green: '#2c7a55',
  gold: '#f0b64a',
  blue: '#4a78d8',
  cream: '#fff1d6',
  carrot: '#ee8434',
  coal: '#1b1d2c',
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

/** Painted walls for the homes that take a tint. */
export const WALL_TINTS = {
  smallHouse: ['#c9584c', '#e3b45f', '#5d8bb8', '#d9d2c4', '#6f9f85', '#c98663'],
  largeHouse: ['#d8cfc0', '#5a7fae', '#b2564f', '#7c9a86', '#dcab6b'],
  apartment: ['#a8584a', '#b97a5a', '#8d5f6e', '#c09a78'],
  skyscraper: ['#7f8db8', '#9a90b0', '#6f86a8', '#a89a98'],
} as const;
