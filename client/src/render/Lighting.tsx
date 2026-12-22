import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Color, DirectionalLight, Object3D, Vector3 } from 'three';
import { cityUniforms } from '../gfx/uniforms';
import { LOCAL_ID, players } from '../state/players';
import type { Theme } from '../theme/types';
import { MOON_DIRECTION } from './constants';
import { FRAME } from './order';

/** The only real lights: the moon, which casts shadows, and the sky. Every lamp is baked. */
export function Lighting({ theme, shadowSize, shadowRange }: { theme: Theme; shadowSize: number; shadowRange: number }) {
  const light = useRef<DirectionalLight>(null);
  const target = useMemo(() => new Object3D(), []);
  const direction = useMemo(() => new Vector3(...MOON_DIRECTION).normalize(), []);
  const axes = useMemo(() => {
    const right = new Vector3(0, 1, 0).cross(direction).normalize();
    return { right, up: direction.clone().cross(right).normalize(), at: new Vector3(), look: new Vector3() };
  }, [direction]);

  useMemo(() => {
    const u = cityUniforms;
    u.uSkyZenith.value.set(theme.sky.zenith);
    u.uSkyMid.value.set(theme.sky.mid);
    u.uSkyHorizon.value.set(theme.sky.horizon);
    u.uSkyGlow.value.set(theme.sky.glow);
    u.uGlowDir.value.set(...theme.sky.glowDirection).normalize();
    u.uFogDensity.value = theme.fogDensity;
    u.uSnow.value = theme.ground.snow;
    u.uSnowColor.value = new Color(theme.ground.snowColor);
    u.uGrassColor.value = new Color(theme.ground.grassColor);
  }, [theme]);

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
    // Aim a little ahead of the camera, and move in whole shadow texels so edges don't crawl.
    camera.getWorldDirection(axes.look);
    axes.look.y = 0;
    axes.at.set(me.x, 0, me.z).addScaledVector(axes.look.normalize(), shadowRange * 0.45);
    const texel = (shadowRange * 2) / shadowSize;
    const r = axes.at.dot(axes.right);
    const u = axes.at.dot(axes.up);
    axes.at.addScaledVector(axes.right, Math.round(r / texel) * texel - r).addScaledVector(axes.up, Math.round(u / texel) * texel - u);
    target.position.copy(axes.at);
    target.updateMatrixWorld();
    l.position.copy(axes.at).addScaledVector(direction, 130);
  }, FRAME.world);

  return (
    <>
      <hemisphereLight args={[theme.ambient.sky, theme.ambient.ground, theme.ambient.intensity]} />
      <directionalLight ref={light} castShadow target={target} color={theme.moon.color} intensity={theme.moon.intensity} />
      <primitive object={target} />
    </>
  );
}
