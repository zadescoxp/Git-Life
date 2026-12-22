import { createRng } from '@commit-city/shared';
import { useEffect, useMemo } from 'react';
import { AddEquation, BufferAttribute, BufferGeometry, InstancedBufferAttribute, CustomBlending, InstancedBufferGeometry, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, SrcAlphaFactor, ZeroFactor } from 'three';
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

/** Soft puffs from chimneys. One draw call for the whole city. */
export function ChimneySmoke({ sources }: { sources: readonly { x: number; y: number; z: number }[] }) {
  const { geometry, material } = useMemo(() => {
    const puffs = 7;
    const quad = new PlaneGeometry(1, 1);
    const geometry = new InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute('position', quad.getAttribute('position'));
    const n = sources.length * puffs;
    const origin = new Float32Array(n * 3);
    const offset = new Float32Array(n);
    sources.forEach((s, i) => {
      for (let k = 0; k < puffs; k++) {
        origin.set([s.x, s.y, s.z], (i * puffs + k) * 3);
        offset[i * puffs + k] = k / puffs + (i % 10) * 0.137;
      }
    });
    geometry.setAttribute('aOrigin', new InstancedBufferAttribute(origin, 3));
    geometry.setAttribute('aOffset', new InstancedBufferAttribute(offset, 1));
    geometry.instanceCount = n;
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      ...OVER_INK,
      uniforms: { ...cityUniforms },
      vertexShader: /* glsl */ `
        attribute vec3 aOrigin;
        attribute float aOffset;
        uniform float uTime;
        varying vec2 vUv2;
        varying float vLife;
        void main() {
          float life = fract(uTime * 0.085 + aOffset);
          float size = 0.45 + life * 2.6;
          vec3 c = aOrigin + vec3(life * life * 3.4 + sin(uTime * 0.7 + aOffset * 20.0) * 0.25 * life, life * 5.2, life * 1.5);
          vec4 mv = viewMatrix * vec4(c, 1.0);
          if (-mv.z > 130.0) mv.z = 10.0;
          mv.xy += position.xy * size;
          gl_Position = projectionMatrix * mv;
          vUv2 = position.xy * 2.0;
          vLife = life;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv2;
        varying float vLife;
        uniform vec3 uCloudLit;
        uniform vec3 uCloudMid;
        void main() {
          float r = length(vUv2);
          float a = step(r, 1.0 - vLife * 0.35) * smoothstep(0.0, 0.08, vLife) * (1.0 - smoothstep(0.55, 1.0, vLife)) * 0.82;
          if (a < 0.004) discard;
          vec3 c = mix(uCloudMid, uCloudLit, step(0.1, dot(vUv2, vec2(-0.55, 0.8)) + 0.35 - r * 0.3));
          gl_FragColor = vec4(c, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    return { geometry, material };
  }, [sources]);
  useEffect(() => () => {
    geometry.dispose();
    material.dispose();
  }, [geometry, material]);
  if (sources.length === 0) return null;
  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={4} />;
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
