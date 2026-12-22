import { useMemo } from 'react';
import { BackSide, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { HASH_GLSL, SKY_GLSL } from '../gfx/shaders';
import { cityUniforms } from '../gfx/uniforms';
import { MOON_DIRECTION } from './constants';

/** Gradient, stars and moon. Fog reads the same gradient, so distance melts into the sky exactly. */
export function Sky({ stars }: { stars: number }) {
  const { geometry, material } = useMemo(() => {
    const material = new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      depthTest: false,
      uniforms: { ...cityUniforms, uMoonDir: { value: new Vector3(...MOON_DIRECTION).normalize() }, uStars: { value: stars } },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
          gl_Position = p.xyww;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vDir;
        uniform vec3 uMoonDir;
        uniform float uStars;
        uniform float uTime;
        uniform sampler2D uNoise;
        ${SKY_GLSL}
        ${HASH_GLSL}
        void main() {
          vec3 d = normalize(vDir);
          vec3 c = skyGradient(d);
          // Thin cloud, lit from below by the city.
          vec2 uv = d.xz / (abs(d.y) + 0.18);
          float cloud = texture2D(uNoise, uv * 0.11 + uTime * 0.0006).r * 0.65 + texture2D(uNoise, uv * 0.31 - uTime * 0.0009).r * 0.35;
          cloud = smoothstep(0.48, 0.85, cloud) * smoothstep(0.02, 0.22, d.y);
          c = mix(c, uSkyHorizon * 0.95 + vec3(0.03, 0.02, 0.03), cloud * 0.5);
          // Stars on a cube grid, so they don't bunch up overhead.
          vec3 a = abs(d);
          float m = max(a.x, max(a.y, a.z));
          vec2 face = a.x == m ? d.yz / a.x : (a.y == m ? d.xz / a.y : d.xy / a.z);
          float side = a.x == m ? 1.0 : (a.y == m ? 2.0 : 3.0);
          vec2 cell = floor(face * 58.0);
          float h = hash2(cell + side * 17.0 + step(0.0, d.x + d.y + d.z) * 31.0);
          vec2 q = fract(face * 58.0) - 0.5 - (vec2(hash2(cell + 3.0), hash2(cell + 9.0)) - 0.5) * 0.7;
          float star = step(0.93, h) * smoothstep(0.075, 0.0, length(q));
          star *= 0.55 + 0.45 * sin(uTime * (1.0 + h * 3.0) + h * 400.0);
          c += vec3(0.8, 0.88, 1.0) * star * smoothstep(0.08, 0.4, d.y) * (1.0 - cloud) * uStars * 0.9;
          float moon = dot(d, uMoonDir);
          float disc = smoothstep(0.99925, 0.9994, moon);
          float craters = texture2D(uNoise, d.xy * 7.0).r;
          c = mix(c, vec3(1.15, 1.2, 1.35) * (0.78 + craters * 0.3), disc);
          c += vec3(0.22, 0.3, 0.52) * (pow(max(moon, 0.0), 260.0) * 0.55 + pow(max(moon, 0.0), 24.0) * 0.13);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    return { geometry: new SphereGeometry(1, 32, 20), material };
  }, [stars]);
  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={-10} />;
}
