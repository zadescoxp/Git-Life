import { Color, DataTexture, HalfFloatType, RGBAFormat, Vector3, type Texture } from 'three';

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
  uLightSize: { value: 380 },
  uLightGain: { value: 1 },
  uNoise: { value: blankTexture() },
  uSkyZenith: { value: new Color() },
  uSkyMid: { value: new Color() },
  uSkyHorizon: { value: new Color() },
  uSkyGlow: { value: new Color() },
  uGlowDir: { value: new Vector3(0, 0, -1) },
  uFogDensity: { value: 0.006 },
  uRim: { value: new Color('#6f8fe0') },
};

export type CityUniforms = typeof cityUniforms;
