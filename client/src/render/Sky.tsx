import { useMemo } from 'react';
import { BackSide, ShaderMaterial, SphereGeometry } from 'three';
import { CLOUD_TOP } from '../gfx/clouds';
import { HASH_GLSL, SKY_GLSL } from '../gfx/shaders';
import { cityUniforms } from '../gfx/uniforms';

/** Poster sky: flat gradient, painted clouds, a ringed planet, and at night a huge red printed disc. */
export function Sky() {
  const { geometry, material } = useMemo(() => {
    const material = new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      depthTest: false,
      uniforms: { ...cityUniforms },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
          gl_Position = p.xyww;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vDir;
        uniform float uTime;
        uniform float uNight;
        uniform float uDot;
        uniform vec3 uDiscDir;
        uniform sampler2D uClouds;
        uniform vec3 uCloudLit;
        uniform vec3 uCloudMid;
        uniform vec3 uCloudShade;
        ${SKY_GLSL}
        ${HASH_GLSL}
        /** Where a direction lands on a flat card facing us, in units of the card's half-width. */
        vec2 card(vec3 d, vec3 to, float size) {
          vec3 r = normalize(cross(to, vec3(0.0, 1.0, 0.0)));
          vec3 u = cross(r, to);
          return dot(d, to) > 0.0 ? vec2(dot(d, r), dot(d, u)) / size : vec2(9.0);
        }
        void main() {
          vec3 d = normalize(vDir);
          vec3 c = skyGradient(d);
          float dots = length(fract(mat2(0.7071, -0.7071, 0.7071, 0.7071) * gl_FragCoord.xy / uDot) - 0.5) * 1.414;

          vec3 a = abs(d);
          float m = max(a.x, max(a.y, a.z));
          vec2 face = a.x == m ? d.yz / a.x : (a.y == m ? d.xz / a.y : d.xy / a.z);
          float side = a.x == m ? 1.0 : (a.y == m ? 2.0 : 3.0);
          vec2 cell = floor(face * 46.0);
          float h = hash2(cell + side * 17.0 + step(0.0, d.x + d.y + d.z) * 31.0);
          vec2 q = fract(face * 46.0) - 0.5;
          // Four-pointed sparkles, like the glints on airbrushed chrome.
          float glint = 0.012 / (abs(q.x) * abs(q.y) * 38.0 + dot(q, q) * 3.0 + 0.012);
          float star = step(0.94, h) * smoothstep(0.35, 0.75, glint) * (0.6 + 0.4 * sin(uTime * (1.0 + h * 3.0) + h * 400.0));
          c += vec3(1.0, 0.96, 0.86) * star * smoothstep(0.05, 0.3, d.y) * uNight;

          vec2 p = card(d, uDiscDir, 0.3);
          float r = length(p);
          float f = fwidth(r);
          vec3 red = mix(vec3(0.86, 0.03, 0.045), vec3(0.42, 0.0, 0.03), smoothstep(0.0, 0.12, (0.5 - p.y) * 0.62 - dots * 0.6 + 0.06));
          c = mix(c, red * 1.05, (1.0 - smoothstep(1.0 - f, 1.0 + f, r)) * uNight);

          // Home, for the visitors: pale by day, bright by night.
          vec3 homeDir = normalize(vec3(0.52, 0.5, -0.7));
          vec2 g = card(d, homeDir, 0.062);
          float tilt = 0.42;
          g = mat2(cos(tilt), -sin(tilt), sin(tilt), cos(tilt)) * g;
          float pr = length(g);
          float pf = fwidth(pr);
          float body = 1.0 - smoothstep(1.0 - pf, 1.0 + pf, pr);
          float ringR = length(vec2(g.x, g.y * 3.7));
          float ring = smoothstep(1.32, 1.36, ringR) * (1.0 - smoothstep(2.0, 2.04, ringR)) * (1.0 - smoothstep(1.62, 1.64, ringR) * (1.0 - smoothstep(1.7, 1.72, ringR)));
          ring *= max(1.0 - body, step(g.y, 0.0));
          float stripes = step(0.5, fract(g.y * 1.9 + 0.1));
          vec3 planet = mix(vec3(1.0, 0.62, 0.42), vec3(1.0, 0.83, 0.6), stripes);
          planet = mix(planet, vec3(0.62, 0.24, 0.45), step(0.35, dot(g, vec2(0.6, -0.5))));
          vec3 homeColor = mix(planet, vec3(1.0, 0.93, 0.8), ring);
          c = mix(c, mix(mix(c, homeColor, 0.42), homeColor, uNight), max(body, ring));

          vec2 uv = vec2(atan(d.z, d.x) / 6.2831853 + uTime * 0.00022, asin(clamp(d.y, -1.0, 1.0)) / ${CLOUD_TOP.toFixed(3)});
          // Explicit derivatives, because the angle jumps where the painting joins up.
          vec4 cloud = uv.y > 0.0 && uv.y < 1.0 ? textureLod(uClouds, uv, 0.0) : vec4(0.0);
          float tone = cloud.r / max(cloud.a, 0.01);
          vec3 cloudColor = tone < 0.5 ? mix(uCloudShade, uCloudMid, tone * 2.0) : mix(uCloudMid, uCloudLit, tone * 2.0 - 1.0);
          cloudColor = mix(cloudColor, uSkyHorizon, (1.0 - smoothstep(0.0, 0.3, d.y)) * 0.42);
          c = mix(c, cloudColor, cloud.a);

          gl_FragColor = vec4(c, 0.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    return { geometry: new SphereGeometry(1, 32, 20), material };
  }, []);
  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={-10} />;
}
