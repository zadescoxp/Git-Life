import { useMemo } from 'react';
import { PlaneGeometry, ShaderMaterial } from 'three';
import { PRINT_GLSL, SKY_GLSL } from '../gfx/shaders';
import { cityUniforms } from '../gfx/uniforms';
import { SEA_LEVEL } from '../world/terrain';

/** Flat blue water with hard-edged sparkle and a white line where it meets the beach. */
export function Sea() {
  const { geometry, material } = useMemo(() => {
    const geometry = new PlaneGeometry(1500, 900, 1, 1).rotateX(-Math.PI / 2).translate(0, SEA_LEVEL, -560);
    const material = new ShaderMaterial({
      uniforms: { ...cityUniforms },
      vertexShader: /* glsl */ `
        varying vec3 vW;
        void main() {
          vW = position;
          gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vW;
        uniform float uTime;
        uniform float uNight;
        uniform float uDot;
        uniform float uFogDensity;
        uniform vec3 uDiscDir;
        uniform vec3 uWaterDeep;
        uniform vec3 uWaterShallow;
        uniform sampler2D uNoise;
        ${SKY_GLSL}
        ${PRINT_GLSL}
        void main() {
          vec3 toPoint = vW - cameraPosition;
          float dist = length(toPoint);
          float r = length(vW.xz);
          float swell = texture2D(uNoise, vW.xz / 90.0 + uTime * 0.002).r;
          float shore = smoothstep(290.0, 176.0, r + swell * 60.0 - 30.0);
          vec3 c = mix(uWaterDeep, uWaterShallow, step(0.5, shore) * 0.55 + step(0.86, shore) * 0.45);

          // Sparkle: thin dashes that stretch along the horizon.
          vec2 p = vec2(vW.x / 9.0, vW.z / 1.9);
          float n = texture2D(uNoise, p / 7.0 + vec2(uTime * 0.004, uTime * 0.013)).r;
          float m = texture2D(uNoise, p / 2.3 - vec2(uTime * 0.007, uTime * 0.01)).g;
          float dash = step(0.66, n * 0.55 + m * 0.5);
          c = mix(c, mix(vec3(0.75, 0.92, 1.0), vec3(0.3, 0.4, 0.9), uNight), dash * 0.75);

          // The red disc's reflection, broken into bars.
          vec2 toward = normalize(uDiscDir.xz);
          vec2 here = normalize(toPoint.xz);
          float across = abs(here.x * toward.y - here.y * toward.x);
          float path = smoothstep(0.30, 0.0, across) * step(0.0, dot(here, toward));
          c = mix(c, vec3(0.86, 0.04, 0.06), step(0.62, path * 0.75 + n * 0.3 + (m - 0.5) * 0.35) * uNight);

          float amount = 1.0 - exp(-pow(dist * uFogDensity * 0.55, 1.6));
          vec3 dir = toPoint / dist;
          c = mix(c, skyGradient(vec3(dir.x, 0.012, dir.z)), amount * 0.85);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    return { geometry, material };
  }, []);
  return <mesh geometry={geometry} material={material} frustumCulled={false} />;
}
