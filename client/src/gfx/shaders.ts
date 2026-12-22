export const SKY_GLSL = /* glsl */ `
uniform vec3 uSkyZenith;
uniform vec3 uSkyMid;
uniform vec3 uSkyHorizon;
uniform vec3 uSkyGlow;
uniform vec3 uGlowDir;
vec3 skyGradient(vec3 d) {
  float h = max(d.y, 0.0);
  vec3 c = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.26, h));
  c = mix(c, uSkyZenith, smoothstep(0.12, 0.75, h));
  float toward = max(dot(normalize(vec3(d.x, 0.0001, d.z)), uGlowDir), 0.0);
  return mix(c, uSkyGlow, pow(toward, 2.0) * exp(-h * 5.0) * 0.8);
}
`;

export const HASH_GLSL = /* glsl */ `
float hash1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
`;

export const VERTEX_PARS = /* glsl */ `
attribute vec4 aMat;
uniform float uTime;
varying vec4 vMat;
varying vec4 vInst;
varying vec3 vTintColor;
varying vec3 vWPos;
varying vec3 vWNormal;
#ifdef USE_INSTANCING
  attribute vec4 aInst;
  #ifndef AVATAR
    attribute vec3 aTint;
  #endif
#endif
`;

/** Runs after `begin_vertex`: hides decorations and keeps far bulbs at least a pixel wide. */
export const VERTEX_DECORATION = /* glsl */ `
{
  float mode = aMat.w;
  #ifdef USE_INSTANCING
    if (aInst.y < 0.5 && (abs(mode - 3.0) < 0.5 || abs(mode - 5.0) < 0.5)) transformed = vec3(0.0, -5.0, 0.0);
  #endif
  if (abs(mode - 3.0) < 0.5) {
    #ifdef USE_INSTANCING
      vec3 wp = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
    #else
      vec3 wp = (modelMatrix * vec4(transformed, 1.0)).xyz;
    #endif
    #ifdef DEPTH_PASS
      transformed = vec3(0.0, -5.0, 0.0);
    #else
      transformed += normal * clamp(distance(wp, cameraPosition) * 0.0011 - 0.03, 0.0, 0.14);
    #endif
  }
}
`;

/**
 * Animates every character on the GPU from four numbers, so fifty players cost one draw call.
 * aAnim: x stride phase, y stride strength (0 idle, 0.5 walk, 1 run), z airborne, w idle clock.
 */
export const RIG_GLSL = /* glsl */ `
attribute float aPart;
attribute vec4 aAnim;
// Colours are packed as 0xRRGGBB, one per channel: coat, accent, trousers, skin. Hair is in aInst.x.
// WebGL only guarantees 16 vertex attributes, and an instance matrix already takes four.
attribute vec4 aLook;
vec3 unpackColor(float c) {
  return pow(vec3(floor(c / 65536.0), mod(floor(c / 256.0), 256.0), mod(c, 256.0)) / 255.0, vec3(2.2));
}
void turnX(inout vec3 p, inout vec3 n, vec3 pivot, float a) {
  float c = cos(a); float s = sin(a);
  p -= pivot;
  p = vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c) + pivot;
  n = vec3(n.x, n.y * c - n.z * s, n.y * s + n.z * c);
}
void turnZ(inout vec3 p, inout vec3 n, vec3 pivot, float a) {
  float c = cos(a); float s = sin(a);
  p -= pivot;
  p = vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z) + pivot;
  n = vec3(n.x * c - n.y * s, n.x * s + n.y * c, n.z);
}
bool isPart(float id) { return abs(aPart - id) < 0.5; }
void rig(inout vec3 p, inout vec3 n) {
  float ph = aAnim.x; float go = aAnim.y; float air = aAnim.z; float t = aAnim.w;
  float stride = smoothstep(0.0, 0.5, go) * mix(0.5, 0.85, smoothstep(0.5, 1.0, go));
  float ground = 1.0 - air;
  float breathe = sin(t * 1.7) * (1.0 - smoothstep(0.0, 0.3, go));

  bool left = isPart(2.0) || isPart(4.0) || isPart(6.0) || isPart(8.0);
  bool arm = isPart(2.0) || isPart(3.0) || isPart(8.0) || isPart(9.0);
  bool leg = isPart(4.0) || isPart(5.0) || isPart(6.0) || isPart(7.0);
  float sideSign = left ? 1.0 : -1.0;
  float lp = left ? ph : ph + 3.14159;

  if (leg) {
    vec3 hip = vec3(0.13 * sideSign, 0.68, 0.0);
    if (isPart(6.0) || isPart(7.0)) {
      float knee = max(0.0, cos(lp)) * stride * 1.7 * ground + air * (left ? 1.1 : 0.5) + stride * 0.15;
      turnX(p, n, vec3(hip.x, 0.38, 0.0), knee);
    }
    turnX(p, n, hip, -sin(lp) * stride * ground - air * (left ? 0.75 : -0.15));
  } else {
    if (arm) {
      vec3 shoulder = vec3(0.3 * sideSign, 1.12, 0.0);
      if (isPart(8.0) || isPart(9.0)) turnX(p, n, vec3(shoulder.x + 0.06 * sideSign, 0.87, 0.0), -0.2 - go * 1.15 - air * 0.4);
      turnX(p, n, shoulder, sin(lp) * stride * 0.95 * ground);
      turnZ(p, n, shoulder, sideSign * (0.12 + air * 0.9 + breathe * 0.02 + go * 0.05));
    }
    if (isPart(1.0)) {
      turnX(p, n, vec3(0.0, 1.22, 0.0), -go * 0.1 + breathe * 0.02);
      turnZ(p, n, vec3(0.0, 1.22, 0.0), sin(ph) * 0.03 * go);
    }
    if (isPart(10.0)) {
      float loose = clamp((1.2 - p.y) * 2.6, 0.0, 1.0);
      float lift = go * 1.15 + air * 0.8 + 0.06;
      turnX(p, n, vec3(0.0, 1.2, -0.17), lift + sin(t * 9.0 - loose * 3.0) * 0.16 * go * loose);
      p.x += sin(t * 7.0 - loose * 2.5) * 0.05 * loose * (go + 0.15);
    }
    if (isPart(0.0)) p.xz *= 1.0 + breathe * 0.008;
    turnZ(p, n, vec3(0.0, 0.68, 0.0), sin(ph) * 0.05 * go);
    turnX(p, n, vec3(0.0, 0.68, 0.0), go * go * 0.2 + go * 0.05);
    p.y += breathe * 0.006;
  }
  p.y += (abs(cos(ph)) * 0.085 - 0.05) * stride * ground;
}
vec3 rigColor(vec3 own) {
  float k = aMat.y;
  if (k > 4.5) return own * unpackColor(aInst.x);
  if (k > 3.5) return own * unpackColor(aLook.w);
  if (k > 2.5) return own * unpackColor(aLook.z);
  if (k > 1.5) return own * unpackColor(aLook.y);
  if (k > 0.5) return own * unpackColor(aLook.x);
  return own;
}
`;

export const FRAGMENT_PARS = /* glsl */ `
uniform float uTime;
uniform float uSnow;
uniform vec3 uSnowColor;
uniform vec3 uGrassColor;
uniform sampler2D uLightMap;
uniform sampler2D uLightDir;
uniform sampler2D uNoise;
uniform float uLightSize;
uniform float uLightGain;
uniform float uFogDensity;
uniform vec3 uRim;
varying vec4 vMat;
varying vec4 vInst;
varying vec3 vTintColor;
varying vec3 vWPos;
varying vec3 vWNormal;
${SKY_GLSL}
${HASH_GLSL}
bool isMode(float m) { return abs(vMat.w - m) < 0.5; }

vec3 bulbColor(vec3 own, float scheme, float id) {
  if (scheme < -0.5) return own;
  float k = floor(mod(id, 4.0) + 0.5);
  vec3 red = vec3(1.0, 0.09, 0.05);
  vec3 green = vec3(0.07, 0.8, 0.22);
  vec3 blue = vec3(0.1, 0.35, 1.0);
  vec3 gold = vec3(1.0, 0.55, 0.13);
  if (scheme < 0.5) return vec3(1.0, 0.62, 0.24);
  if (scheme < 1.5) return k < 0.5 ? red : k < 1.5 ? gold : k < 2.5 ? green : blue;
  if (scheme < 2.5) return k < 1.5 ? red : vec3(1.0, 0.72, 0.4);
  return vec3(0.55, 0.75, 1.0);
}
`;

export const GROUND_PARS = /* glsl */ `
float gRoad; float gPave; float gSquare; float gSnowAmount;

float lineAA(float d, float w) {
  float f = max(fwidth(d), 0.0001);
  return 1.0 - smoothstep(w - f, w + f, abs(d));
}

/** Roads, pavements and the square are drawn from the same numbers the city plan uses. */
vec3 groundColor(vec2 p, out vec3 bump) {
  float r = length(p);
  float a = atan(p.y, p.x);
  vec4 nLow = texture2D(uNoise, p / 61.0);
  vec4 nMid = texture2D(uNoise, p / 13.0);
  vec4 nHi = texture2D(uNoise, p / 3.1);
  float wobble = (nMid.r - 0.5) * 1.5 + (nHi.r - 0.5) * 0.5;

  float sector = 6.2831853 / AVENUES;
  float da = mod(a - AVENUE_OFFSET + sector * 0.5, sector) - sector * 0.5;
  float across = r * sin(da);
  float along = r * cos(da);
  float avenue = abs(across);
  avenue = max(avenue, AVENUE_START - r);
  avenue = max(avenue, r - AVENUE_END);

  float ringAt = r < 56.0 ? RING_A : (r < 106.0 ? RING_B : RING_C);
  float ringAcross = r - ringAt;
  float ring = abs(ringAcross);
  bool onRing = ring < avenue;
  float d = min(ring, avenue);
  float laneD = onRing ? ring : abs(across);
  float lengthwise = onRing ? a * ringAt : along;

  float edge = max(fwidth(d), 0.02);
  gRoad = 1.0 - smoothstep(ROAD_HALF - edge, ROAD_HALF + edge, d);
  gPave = (1.0 - smoothstep(STREET_HALF - 0.15, STREET_HALF + 0.15, d)) * (1.0 - gRoad);
  gSquare = 1.0 - smoothstep(SQUARE_R - edge, SQUARE_R + edge, r);
  gRoad *= 1.0 - gSquare;
  gPave = max(gPave, (1.0 - smoothstep(27.0 - edge, 27.0 + edge, r)) * (1.0 - gSquare)) * (1.0 - gRoad);

  // Asphalt, darker where tyres have worn the snow away.
  vec3 asphalt = vec3(0.075, 0.092, 0.155) * (0.75 + nHi.g * 0.55);
  float tyre = 1.0 - smoothstep(0.18, 0.55, abs(abs(laneD - 2.0) - 0.8));
  // Tracks from both streets would clash in the middle of a junction, so it is just trampled.
  float junction = 1.0 - smoothstep(4.0, 9.0, max(ring, avenue));
  tyre *= 1.0 - junction;
  float roadSnow = smoothstep(0.26, 0.74, nMid.r * 0.6 + nHi.r * 0.4 + smoothstep(2.9, 4.2, laneD) * 0.4 + (1.0 - tyre) * 0.12 - tyre * 0.24);

  // Paving slabs.
  float slabA = abs(fract(lengthwise / 0.8) - 0.5) - 0.5;
  float slabB = abs(fract((laneD - ROAD_HALF) / 0.66) - 0.5) - 0.5;
  float fade = 1.0 - smoothstep(10.0, 30.0, distance(cameraPosition, vWPos));
  float joints = max(lineAA(slabA, 0.018), lineAA(slabB, 0.02)) * fade;
  float slabTone = hash2(vec2(floor(lengthwise / 0.8), floor((laneD - ROAD_HALF) / 0.66)));
  vec3 paving = vec3(0.17, 0.19, 0.28) * (0.85 + slabTone * 0.3) * (1.0 - joints * 0.45);
  float paveSnow = smoothstep(0.42, 0.7, nMid.r * 0.6 + nHi.r * 0.45 + smoothstep(5.0, 6.0, d) * 0.35);
  float kerb = smoothstep(ROAD_HALF, ROAD_HALF + 0.05, d) * (1.0 - smoothstep(ROAD_HALF + 0.26, ROAD_HALF + 0.3, d));

  // Cobbles laid in circles round the tree, with two bands of lighter stone.
  float course = floor(r / 0.36);
  float count = max(6.0, floor(6.2831853 * (course + 0.5) * 0.36 / 0.46));
  float cell = a / 6.2831853 * count + mod(course, 2.0) * 0.5;
  float gapA = (abs(fract(cell) - 0.5) - 0.5) * 0.46;
  float gapB = (abs(fract(r / 0.36) - 0.5) - 0.5) * 0.36;
  float gaps = max(lineAA(gapA, 0.022), lineAA(gapB, 0.022)) * fade;
  float stoneTone = hash2(vec2(floor(cell), course));
  float band = step(abs(r - 18.6), 0.62) + step(abs(r - 24.2), 0.5);
  vec3 cobble = mix(vec3(0.13, 0.135, 0.21), vec3(0.30, 0.28, 0.33), min(band, 1.0));
  cobble *= (0.75 + stoneTone * 0.5) * (1.0 - gaps * 0.55);
  float squareSnow = smoothstep(0.50, 0.70, nMid.r * 0.55 + nHi.r * 0.42 + gaps * 0.12 + smoothstep(21.0, 25.0, r) * 0.05);

  vec3 snow = uSnowColor * (0.86 + nLow.r * 0.16 + (nHi.g - 0.5) * 0.06);
  vec3 lawn = uGrassColor * (0.7 + nMid.g * 0.5);
  vec3 base = mix(lawn, snow, uSnow);
  vec3 packed = snow * vec3(0.72, 0.77, 0.88);

  vec3 c = base;
  float roadCover = roadSnow * 0.8 * uSnow;
  float paveCover = paveSnow * 0.9 * uSnow;
  float squareCover = squareSnow * 0.85 * uSnow;
  c = mix(c, mix(paving, packed, paveCover), gPave * step(d + wobble * uSnow, STREET_HALF + 0.1));
  c = mix(c, vec3(0.27, 0.29, 0.4), kerb * gPave * (1.0 - roadSnow * 0.7 * uSnow));
  c = mix(c, mix(asphalt, packed * 0.88, roadCover), gRoad);
  c = mix(c, mix(cobble, packed, squareCover), gSquare);
  gSnowAmount = mix(1.0, roadCover, gRoad);
  gSnowAmount = mix(gSnowAmount, paveCover, gPave);
  gSnowAmount = mix(gSnowAmount, squareCover, gSquare) * uSnow;

  bump = vec3(nMid.b - 0.5, 0.0, nMid.a - 0.5) * 0.55 + vec3(nHi.b - 0.5, 0.0, nHi.a - 0.5) * 0.4;
  bump *= mix(0.35, 1.0, gSnowAmount);

  float near = 1.0 - smoothstep(6.0, 22.0, distance(cameraPosition, vWPos));
  if (near > 0.0 && gSnowAmount > 0.3) {
    vec2 g = floor(p * 26.0);
    float s = hash2(g);
    vec3 v = normalize(cameraPosition - vWPos);
    float flash = step(0.9965, s) * smoothstep(0.55, 1.0, sin(s * 900.0 + v.x * 34.0 + v.z * 41.0) * 0.5 + 0.5);
    c += vec3(0.8, 0.9, 1.2) * flash * near * 0.55;
  }
  return c;
}
`;

export const COLOR_STAGE = /* glsl */ `
#ifdef GROUND
  vec3 gBump;
  diffuseColor.rgb = groundColor(vWPos.xz, gBump);
  vec3 wn = normalize(vWNormal + gBump);
#else
  vec3 wn = normalize(vWNormal);
  #ifndef AVATAR
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vTintColor, clamp(vMat.y, 0.0, 1.0));
    if (vMat.w < 0.5) {
      float n = texture2D(uNoise, vWPos.xz / 5.0).r - 0.5;
      float cover = uSnow * smoothstep(0.62, 0.8, wn.y + n * 0.3);
      diffuseColor.rgb = mix(diffuseColor.rgb, uSnowColor * 0.95, cover);
    }
  #endif
#endif
`;

export const NORMAL_STAGE = /* glsl */ `
#ifdef GROUND
  normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
#endif
`;

export const LIGHT_STAGE = /* glsl */ `
vec3 toEye = normalize(cameraPosition - vWPos);
{
  vec2 luv = vWPos.xz / uLightSize + 0.5;
  vec4 lm = texture2D(uLightMap, luv);
  vec4 ld = texture2D(uLightDir, luv);
  float above = max(vWPos.y, 0.0);
  float reach = max(lm.a, 0.5);
  float fall = exp(-pow(above / reach, 2.0) * 0.9);
  float facing = clamp(0.42 + 0.68 * dot(wn, vec3(ld.x, 0.62, ld.y)), 0.06, 1.2);
  vec3 lamp = lm.rgb * facing * fall * uLightGain;
  float contact = 1.0 - ld.b * exp(-above * 1.1);
  reflectedLight.indirectDiffuse *= contact;
  reflectedLight.directDiffuse *= mix(1.0, contact, 0.5);
  reflectedLight.directDiffuse += diffuseColor.rgb * lamp;
  #ifdef GROUND
    // Trodden snow and wet stone pick up a soft streak from the lamps.
    vec3 h = normalize(toEye + normalize(vec3(ld.x, 0.35, ld.y)));
    float gloss = pow(max(dot(normalize(vec3(gBump.x * 0.5, 1.0, gBump.z * 0.5)), h), 0.0), 24.0);
    reflectedLight.directDiffuse += lamp * gloss * (1.0 - gSnowAmount) * 0.35;
  #endif
  float rim = pow(1.0 - clamp(dot(wn, toEye), 0.0, 1.0), 3.0);
  #ifndef GROUND
    reflectedLight.indirectDiffuse += uRim * rim * (0.10 + diffuseColor.rgb * 0.5) * 0.55 * smoothstep(-0.3, 0.5, wn.y + 0.2);
  #endif
}
#ifndef GROUND
#ifndef AVATAR
{
  // Interpolation leaves tiny errors that would make the hashes flicker, so snap back to integers.
  float id = floor(vMat.z + 0.5);
  float seed = floor(vInst.x + 0.5);
  if (isMode(1.0)) {
    float h = hash1(id * 1.37 + seed);
    float h2 = hash1(id * 3.11 + seed * 1.7);
    float lit = step(1.0 - vInst.w, h);
    vec3 glow = mix(vec3(1.0, 0.27, 0.045), vec3(1.0, 0.44, 0.12), h2) * vMat.x * (0.42 + 0.4 * h2);
    vec3 mirror = skyGradient(reflect(-toEye, wn)) * 0.75;
    float fres = 0.12 + 0.5 * pow(1.0 - clamp(dot(wn, toEye), 0.0, 1.0), 3.0);
    reflectedLight.directDiffuse *= mix(0.6, 0.15, lit);
    totalEmissiveRadiance += glow * lit + mirror * fres;
  } else if (isMode(2.0)) {
    totalEmissiveRadiance += diffuseColor.rgb * vMat.x;
  } else if (isMode(3.0)) {
    float h = hash1(id * 2.17 + seed);
    float slow = 0.72 + 0.28 * sin(uTime * (0.8 + h * 1.6) + h * 60.0);
    float spark = h > 0.72 ? 0.35 + 0.9 * pow(0.5 + 0.5 * sin(uTime * (1.6 + h * 2.4) + h * 90.0), 3.0) : 1.0;
    totalEmissiveRadiance += bulbColor(diffuseColor.rgb, vInst.z, id) * vMat.x * slow * spark;
  } else if (isMode(6.0)) {
    totalEmissiveRadiance += vec3(1.0, 0.08, 0.05) * vMat.x * (0.25 + 0.75 * smoothstep(0.2, 0.9, sin(uTime * 1.6 + seed)));
  }
}
#endif
#endif
`;

export const FOG_STAGE = /* glsl */ `
{
  vec3 toPoint = vWPos - cameraPosition;
  float dist = length(toPoint);
  vec3 dir = toPoint / max(dist, 0.001);
  float amount = 1.0 - exp(-pow(dist * uFogDensity, 1.55));
  float mist = (1.0 - exp(-dist * 0.010)) * exp(-max(vWPos.y, 0.0) * 0.16) * 0.28;
  vec3 haze = skyGradient(vec3(dir.x, max(dir.y, 0.0) * 0.6 + 0.015, dir.z));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, haze, clamp(max(amount, mist), 0.0, 1.0));
}
`;
