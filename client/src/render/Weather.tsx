import { createRng } from '@commit-city/shared';
import { useEffect, useMemo } from 'react';
import { AddEquation, BufferAttribute, BufferGeometry, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, SrcAlphaFactor, ZeroFactor } from 'three';
import { cityUniforms } from '../gfx/uniforms';

/** Leaves alpha alone, because the ink pass keeps its surface codes there. */
export const OVER_INK = {
  blending: CustomBlending, blendEquation: AddEquation, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
} as const;

/** Flakes live in a box that wraps round the camera, and are lit by the same map as the streets. */
export function Snowfall({ count }: { count: number }) {
  const { geometry, material } = useMemo(() => {
    const rng = createRng(3);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(Float32Array.from({ length: count * 3 }, () => rng.next()), 3));
    geometry.setAttribute('aSeed', new BufferAttribute(Float32Array.from({ length: count }, () => rng.next()), 1));
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      ...OVER_INK,
      uniforms: { ...cityUniforms },
      vertexShader: /* glsl */ `
        attribute float aSeed;
        uniform float uTime;
        uniform sampler2D uLightMap;
        uniform float uLightSize;
        uniform float uNight;
        uniform vec4 uRoom;
        uniform float uRoomTop;
        uniform vec4 uSalon;
        uniform float uSalonTop;
        varying float vAlpha;
        varying vec3 vLight;
        void main() {
          vec3 box = vec3(46.0, 24.0, 46.0);
          vec3 p = position * box;
          float fall = 1.1 + aSeed * 1.3;
          p.y -= uTime * fall;
          p.x += uTime * 0.55 + sin(uTime * (0.5 + aSeed) + aSeed * 40.0) * 0.7;
          p.z += uTime * 0.25 + cos(uTime * (0.4 + aSeed * 0.8) + aSeed * 70.0) * 0.7;
          vec3 origin = cameraPosition - box * 0.5;
          vec3 w = mod(p - origin, box) + origin;
          vec4 mv = viewMatrix * vec4(w, 1.0);
          gl_Position = projectionMatrix * mv;
          float d = -mv.z;
          float size = (0.028 + aSeed * 0.035);
          float px = size * projectionMatrix[1][1] * 520.0 / max(d, 0.1);
          gl_PointSize = clamp(px, 1.2, 15.0);
          vec4 lm = texture2D(uLightMap, w.xz / uLightSize + 0.5);
          vLight = mix(vec3(1.0), vec3(0.55, 0.66, 1.0) + lm.rgb * exp(-pow(max(w.y, 0.0) / max(lm.a, 0.5), 2.0) * 0.6) * 0.7, uNight);
          vAlpha = smoothstep(0.5, 2.5, d) * (1.0 - smoothstep(15.0, 23.0, d)) * smoothstep(-0.1, 0.4, w.y) * 0.85;
          // It doesn't snow indoors.
          vec2 toWall = abs(w.xz - uRoom.xy) - uRoom.zw - 1.0;
          vAlpha *= max(step(0.0, max(toWall.x, toWall.y)), step(uRoomTop + 2.0, w.y));
          toWall = abs(w.xz - uSalon.xy) - uSalon.zw - vec2(0.4, 2.4);
          vAlpha *= max(step(0.0, max(toWall.x, toWall.y)), step(uSalonTop + 6.0, w.y));
        }`,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        varying vec3 vLight;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.38, d) * vAlpha;
          if (a < 0.01) discard;
          gl_FragColor = vec4(vLight, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    return { geometry, material };
  }, [count]);
  useEffect(() => () => {
    geometry.dispose();
    material.dispose();
  }, [geometry, material]);
  return <points geometry={geometry} material={material} frustumCulled={false} renderOrder={5} />;
}

/** Water thrown up in a ring round the fountain. Every drop follows its own arc, worked out on the GPU. */
export function Fountain({ x, z, count }: { x: number; z: number; count: number }) {
  const { geometry, material } = useMemo(() => {
    const rng = createRng(11);
    const jets = 24;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(Float32Array.from({ length: count * 3 }, (_, i) => (i % 3 === 0 ? Math.floor(i / 3) % jets : rng.next())), 3));
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      ...OVER_INK,
      uniforms: { ...cityUniforms },
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying float vAlpha;
        void main() {
          float life = fract(uTime * 0.62 + position.y);
          float a = (position.x + 0.5) / ${jets.toFixed(1)} * 6.2831853;
          float swell = 0.8 + 0.2 * sin(uTime * 0.7 + a * 3.0);
          float r = mix(7.9, 5.9, life) + (position.z - 0.5) * 0.22 * life;
          float h = 0.4 + life * (1.0 - life) * 8.4 * swell;
          vec3 w = vec3(sin(a + (position.z - 0.5) * 0.03) * r, h, cos(a + (position.z - 0.5) * 0.03) * r);
          vec4 mv = modelViewMatrix * vec4(w, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp((0.05 + position.z * 0.05) * projectionMatrix[1][1] * 520.0 / max(-mv.z, 0.1), 1.0, 14.0);
          vAlpha = 0.9 * (1.0 - smoothstep(50.0, 90.0, -mv.z));
        }`,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        uniform float uNight;
        void main() {
          if (length(gl_PointCoord - 0.5) > 0.5 || vAlpha < 0.01) discard;
          gl_FragColor = vec4(mix(vec3(0.86, 0.98, 1.0), vec3(0.45, 0.75, 1.0), uNight), vAlpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    return { geometry, material };
  }, [count]);
  useEffect(() => () => {
    geometry.dispose();
    material.dispose();
  }, [geometry, material]);
  return <points position={[x, 0, z]} geometry={geometry} material={material} frustumCulled={false} renderOrder={4} />;
}

/** A wide, faint halo round the big light sources, standing in for light scattered by the snow. */
export function Halo({ x, y, z, size, color, strength }: { x: number; y: number; z: number; size: number; color: [number, number, number]; strength: number }) {
  const { geometry, material } = useMemo(() => {
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      ...OVER_INK,
      blendDst: OneFactor,
      uniforms: { uNight: cityUniforms.uNight, uSize: { value: size }, uColor: { value: color }, uStrength: { value: strength } },
      vertexShader: /* glsl */ `
        uniform float uSize;
        varying vec2 vP;
        void main() {
          vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          mv.xy += position.xy * uSize;
          vP = position.xy * 2.0;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uStrength;
        uniform float uNight;
        varying vec2 vP;
        void main() {
          float r = length(vP);
          float a = pow(max(0.0, 1.0 - r), 2.4) * uStrength * uNight;
          gl_FragColor = vec4(uColor * a, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    return { geometry: new PlaneGeometry(1, 1), material };
  }, [size, color, strength]);
  return <mesh position={[x, y, z]} geometry={geometry} material={material} frustumCulled={false} renderOrder={3} />;
}
