export const HOME_TIERS = [
  'mudHut',
  'cabin',
  'smallHouse',
  'largeHouse',
  'apartment',
  'skyscraper',
] as const;

export type HomeTier = (typeof HOME_TIERS)[number];

export const HOME_NAMES: Record<HomeTier, string> = {
  mudHut: 'Mud hut',
  cabin: 'Wooden cabin',
  smallHouse: 'Small house',
  largeHouse: 'Large house',
  apartment: 'Apartment block',
  skyscraper: 'Skyscraper',
};

/** Box or upright cylinder. Positions are local to the home; +Z is the street side. */
export type Collider = {
  shape: 'box' | 'cylinder';
  x: number;
  z: number;
  /** Bottom of the shape. */
  y: number;
  /** Half width, or radius for a cylinder. */
  hx: number;
  /** Half depth. Ignored for a cylinder. */
  hz: number;
  height: number;
  yaw?: number;
};

export const SKYSCRAPER = { baseHeight: 6.4, floorHeight: 3.2, minFloors: 10, maxFloors: 26 };
/** The lobby and the crown, on top of the repeated storeys, when telling people how tall a tower is. */
export const SKYSCRAPER_EXTRA_FLOORS = 3;
export const APARTMENT_FLOORS = 5;

const box = (hx: number, height: number, hz: number, x = 0, z = 0, y = 0): Collider => ({
  shape: 'box', x, y, z, hx, hz, height,
});

/** Solid parts of each home. The skyscraper's height depends on its floor count. */
export function homeColliders(tier: HomeTier, floors: number): Collider[] {
  switch (tier) {
    case 'mudHut':
      return [{ shape: 'cylinder', x: 0, y: 0, z: 0, hx: 2.75, hz: 2.75, height: 3.6 }];
    case 'cabin':
      return [box(3.7, 4.6, 3.1), box(3.7, 0.3, 0.9, 0, 3.9)];
    case 'smallHouse':
      return [box(4.05, 5.4, 3.55), box(1.3, 0.3, 0.8, 0, 4.3)];
    case 'largeHouse':
      return [box(5.05, 8, 3.8, 0, -0.6), box(1.95, 8, 1.2, -2.6, 4.1), box(2.6, 0.3, 1.1, 2.2, 4.1)];
    case 'apartment':
      return [box(6.05, APARTMENT_FLOORS * 3 + 2, 5.05)];
    case 'skyscraper':
      return [box(6.05, SKYSCRAPER.baseHeight + floors * SKYSCRAPER.floorHeight, 6.05)];
  }
}
