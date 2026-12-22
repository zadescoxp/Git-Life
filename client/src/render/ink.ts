import { Effect, EffectAttribute } from 'postprocessing';
import { Uniform } from 'three';

/**
 * Ink lines. Silhouettes come from depth: the raw depth value changes in a straight line across any
 * flat surface, however steeply you see it, so its second difference is zero there and only real
 * edges are left. Creases and paint boundaries come from the surface code in the alpha channel.
 */
export class InkEffect extends Effect {
  constructor(width: number) {
    super(
      'InkEffect',
      /* glsl */ `
      uniform float uWidth;
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
        vec2 o = texelSize * uWidth;
        float dl = readDepth(uv - vec2(o.x, 0.0));
        float dr = readDepth(uv + vec2(o.x, 0.0));
        float dd = readDepth(uv - vec2(0.0, o.y));
        float du = readDepth(uv + vec2(0.0, o.y));
        float nearest = min(depth, min(min(dl, dr), min(dd, du)));
        float z = cameraNear * cameraFar / (cameraFar - nearest * (cameraFar - cameraNear));
        float bend = max(abs(dl + dr - 2.0 * depth), abs(dd + du - 2.0 * depth)) * z / cameraNear;
        float outline = smoothstep(0.025, 0.06, bend) * (1.0 - smoothstep(170.0, 420.0, z) * 0.75);

        float cl = texture2D(inputBuffer, uv - vec2(o.x, 0.0)).a;
        float cr = texture2D(inputBuffer, uv + vec2(o.x, 0.0)).a;
        float cd = texture2D(inputBuffer, uv - vec2(0.0, o.y)).a;
        float cu = texture2D(inputBuffer, uv + vec2(0.0, o.y)).a;
        float jump = max(abs(cl - cr), abs(cd - cu));
        // Small detail drops out with distance, or far streets would turn into a scribble.
        float detail = smoothstep(0.13, 0.24, jump) * (1.0 - smoothstep(22.0, 75.0, z)) * 0.85;

        float ink = max(outline, detail);
        vec3 line = inputColor.rgb * 0.14 + vec3(0.012, 0.01, 0.035);
        outputColor = vec4(mix(inputColor.rgb, line, ink), 1.0);
      }`,
      { attributes: EffectAttribute.DEPTH, uniforms: new Map([['uWidth', new Uniform(width)]]) },
    );
  }
}

/** The printed page: paper grain, a touch of ink spread at the edges and slightly lifted blacks. */
export class PrintEffect extends Effect {
  constructor() {
    super(
      'PrintEffect',
      /* glsl */ `
      float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec2 px = floor(uv * resolution / 1.5);
        float g = grain(px + floor(mod(time * 10.0, 64.0)) * 7.0) - 0.5;
        float paper = grain(px * 0.5 + 40.0) - 0.5;
        vec3 c = inputColor.rgb;
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        c += (g * 0.022 + paper * 0.012) * (0.35 + 0.65 * (1.0 - l));
        c = c * 0.975 + vec3(0.016, 0.01, 0.022);
        float edge = smoothstep(0.42, 0.86, length(uv - 0.5));
        c *= 1.0 - edge * 0.2;
        outputColor = vec4(c, 1.0);
      }`,
    );
  }
}
