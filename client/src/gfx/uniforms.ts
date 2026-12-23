import { PLACE, SHIP } from '@commit-city/shared';
import { Color, DataTexture, HalfFloatType, RGBAFormat, Vector3, Vector4, type Texture } from 'three';

function blankTexture(): Texture {
  const t = new DataTexture(new Uint16Array(4), 1, 1, RGBAFormat, HalfFloatType);
  t.needsUpdate = true;
  return t;
}

/** Shared by every material, so one write updates the whole city. The active theme sets the look. */
export const cityUniforms = {
  uTime: { value: 0 },
  /** 0 = no settled snow, 1 = full cover. */
  uSnow: { value: 1 },
  uSnowColor: { value: new Color('#dfe8ff') },
  uGrassColor: { value: new Color('#39543f') },
  /** Lamp, window and tree light baked onto the ground plan. RGB colour, A height it reaches. */
  uLightMap: { value: blankTexture() },
  /** RG direction to the light, B contact shadow. */
  uLightDir: { value: blankTexture() },
  uLightSize: { value: 230 },
  uLightGain: { value: 1 },
  uNoise: { value: blankTexture() },
  uSkyZenith: { value: new Color() },
  uSkyMid: { value: new Color() },
  uSkyHorizon: { value: new Color() },
  uSkyGlow: { value: new Color() },
  uGlowDir: { value: new Vector3(0, 0, -1) },
  uFogDensity: { value: 0.006 },
  /** Bone matrices for every character on screen, and all their painted faces. */
  uBones: { value: blankTexture() },
  uFaces: { value: blankTexture() },
  uStickers: { value: blankTexture() },
  /** Colour of surfaces in the light and out of it. Two flat tones do all the shading. */
  uLight: { value: new Color() },
  uShade: { value: new Color() },
  /** Playing cards, reels, felt and signs. */
  uPrint: { value: blankTexture() },
  /** The casino's inside: middle and half size on the ground, and how high it goes. It has its own light. */
  uRoom: { value: new Vector4(PLACE.room.x, PLACE.room.z, PLACE.room.hx + 0.3, PLACE.room.hz + 0.3) },
  /** The same for the ship's salon. */
  uSalon: { value: new Vector4(SHIP.salon.x, SHIP.salon.z, SHIP.salon.hx + 0.2, SHIP.salon.hz + 0.2) },
  uSalonTop: { value: SHIP.salon.height + 0.15 },
  uRoomTop: { value: PLACE.room.height + 0.4 },
  uRoomLight: { value: new Color().setRGB(1.12, 0.98, 0.84) },
  uRoomShade: { value: new Color().setRGB(0.55, 0.37, 0.5) },
  /** 0 by day, 1 by night. */
  uNight: { value: 0 },
  uClouds: { value: blankTexture() },
  uCloudLit: { value: new Color() },
  uCloudMid: { value: new Color() },
  uCloudShade: { value: new Color() },
  uWaterDeep: { value: new Color() },
  uWaterShallow: { value: new Color() },
  uDiscDir: { value: new Vector3(-0.2, 0.3, -1).normalize() },
  /** Size of one printed dot in device pixels, so the print looks the same on every screen. */
  uDot: { value: 5 },
};

export type CityUniforms = typeof cityUniforms;
