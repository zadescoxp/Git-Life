import { insideCasino } from '@commit-city/shared';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Color, DirectionalLight, Object3D, Vector3 } from 'three';
import { cityUniforms } from '../gfx/uniforms';
import { LOCAL_ID, players } from '../state/players';
import { useUi } from '../state/ui';
import type { Theme } from '../theme/types';
import { MOON_DIRECTION, ROOM_DIRECTION } from './constants';
import { FRAME } from './order';

/** Returns a function that sets every colour of the hour, from 0 (day) to 1 (night). */
function hourMixer({ day, night }: Theme) {
  const u = cityUniforms;
  const [from, to] = [new Color(), new Color()];
  return (t: number) => {
    const blend = (target: { value: Color }, a: string, b: string) => target.value.copy(from.set(a)).lerp(to.set(b), t);
    blend(u.uSkyZenith, day.sky.zenith, night.sky.zenith);
    blend(u.uSkyMid, day.sky.mid, night.sky.mid);
    blend(u.uSkyHorizon, day.sky.horizon, night.sky.horizon);
    blend(u.uSkyGlow, day.sky.glow, night.sky.glow);
    blend(u.uCloudLit, day.cloud.lit, night.cloud.lit);
    blend(u.uCloudMid, day.cloud.mid, night.cloud.mid);
    blend(u.uCloudShade, day.cloud.shade, night.cloud.shade);
    blend(u.uWaterDeep, day.water.deep, night.water.deep);
    blend(u.uWaterShallow, day.water.shallow, night.water.shallow);
    u.uLight.value.setRGB(...day.light).lerp(to.setRGB(...night.light), t);
    u.uShade.value.setRGB(...day.shade).lerp(to.setRGB(...night.shade), t);
    u.uLightGain.value = day.lamps + (night.lamps - day.lamps) * t;
    u.uFogDensity.value = day.fogDensity + (night.fogDensity - day.fogDensity) * t;
    u.uGlowDir.value.copy(u.uDiscDir.value).setY(0).normalize();
    u.uNight.value = t;
  };
}

function aim(towards: [number, number, number]) {
  const direction = new Vector3(...towards).normalize();
  const right = new Vector3(0, 1, 0).cross(direction).normalize();
  return { direction, right, up: direction.clone().cross(right).normalize() };
}

/** One real light, which only decides what is lit and what is in shadow. The shader picks the colours. */
export function Lighting({ theme, shadowSize, shadowRange }: { theme: Theme; shadowSize: number; shadowRange: number }) {
  const light = useRef<DirectionalLight>(null);
  const target = useMemo(() => new Object3D(), []);
  // Outdoors there is one low light in the sky. Indoors it comes from above.
  const [sky, ceiling, at, look] = useMemo(() => [aim(MOON_DIRECTION), aim(ROOM_DIRECTION), new Vector3(), new Vector3()], []);

  useMemo(() => {
    const u = cityUniforms;
    u.uSnow.value = theme.ground.snow;
    u.uSnowColor.value.set(theme.ground.snowColor);
    u.uGrassColor.value.set(theme.ground.grassColor);
  }, [theme]);

  // Day and night are two sets of numbers, so changing over is a blend.
  const mix = useMemo(() => hourMixer(theme), [theme]);
  const night = useRef(useUi.getState().hour === 'night' ? 1 : 0);
  useMemo(() => mix(night.current), [mix]);
  useFrame((_, dt) => {
    const want = useUi.getState().hour === 'night' ? 1 : 0;
    if (night.current === want) return;
    const step = Math.min(dt, 0.1) / 2.2;
    night.current = want > night.current ? Math.min(want, night.current + step) : Math.max(want, night.current - step);
    mix(night.current * night.current * (3 - 2 * night.current));
  }, FRAME.world);

  useEffect(() => {
    const l = light.current!;
    const cam = l.shadow.camera;
    cam.left = cam.bottom = -shadowRange;
    cam.right = cam.top = shadowRange;
    cam.near = 1;
    cam.far = 260;
    cam.updateProjectionMatrix();
    l.shadow.mapSize.set(shadowSize, shadowSize);
    l.shadow.bias = -0.0006;
    l.shadow.normalBias = 0.05;
    l.shadow.radius = 2.2;
    l.shadow.map?.dispose();
    l.shadow.map = null;
  }, [shadowSize, shadowRange]);

  useFrame(({ camera }) => {
    const me = players.entries.get(LOCAL_ID)?.state;
    const l = light.current;
    if (!me || !l) return;
    const { direction, right, up } = insideCasino(camera.position.x, camera.position.z) ? ceiling : sky;
    // Aim a little ahead of the camera, and move in whole shadow texels so edges don't crawl.
    camera.getWorldDirection(look);
    look.y = 0;
    at.set(me.x, 0, me.z).addScaledVector(look.normalize(), shadowRange * 0.45);
    const texel = (shadowRange * 2) / shadowSize;
    const r = at.dot(right);
    const u = at.dot(up);
    at.addScaledVector(right, Math.round(r / texel) * texel - r).addScaledVector(up, Math.round(u / texel) * texel - u);
    target.position.copy(at);
    target.updateMatrixWorld();
    l.position.copy(at).addScaledVector(direction, 130);
  }, FRAME.world);

  return (
    <>
      <directionalLight ref={light} castShadow target={target} intensity={Math.PI} />
      <primitive object={target} />
    </>
  );
}
