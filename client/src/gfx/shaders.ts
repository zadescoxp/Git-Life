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

/** Printed dots, and chrome the way airbrush posters painted it: hard bands either side of a black horizon. */
export const PRINT_GLSL = /* glsl */ `
float printDots() {
  vec2 p = mat2(0.7071, -0.7071, 0.7071, 0.7071) * gl_FragCoord.xy / uDot;
  return length(fract(p) - 0.5) * 1.414;
}
vec3 chromeColor(vec3 r, vec3 tint) {
  float h = r.y + sin(r.x * 5.0 + r.z * 3.0) * 0.07;
  vec3 mint = vec3(0.72, 0.96, 0.88);
  vec3 c = vec3(0.02, 0.03, 0.05);
  c = mix(c, vec3(0.93, 0.97, 0.86), smoothstep(-0.62, -0.58, h) * (1.0 - smoothstep(-0.27, -0.24, h)));
  c = mix(c, mint * 0.36, smoothstep(-0.26, -0.23, h) * (1.0 - smoothstep(-0.13, -0.11, h)));
  c = mix(c, mint, smoothstep(0.10, 0.12, h));
  c = mix(c, vec3(1.0), smoothstep(0.26, 0.30, h));
  c = mix(c, vec3(0.03, 0.05, 0.08), smoothstep(0.62, 0.65, h) * (1.0 - smoothstep(0.82, 0.85, h)));
  return c * tint;
}
`;

export const VERTEX_PARS = /* glsl */ `
attribute vec4 aMat;
uniform float uTime;
varying vec4 vMat;
varying vec4 vInst;
varying vec3 vTintColor;
varying vec3 vWPos;
varying vec3 vWNormal;
#ifdef STICKER
  varying vec2 vSticker;
#endif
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
 * Skins characters from one shared texture: a row per person, three texels per bone. Everyone using
 * the same character model is drawn in one call. aInst.x is the row.
 */
export const RIG_GLSL = /* glsl */ `
attribute vec4 aBone;
attribute vec4 aWeight;
uniform highp sampler2D uBones;
varying vec2 vFaceUv;
varying float vFace;
void addBone(float bone, float weight, inout vec4 x, inout vec4 y, inout vec4 z) {
  if (weight <= 0.0) return;
  ivec2 at = ivec2(int(bone + 0.5) * 3, int(aInst.x + 0.5));
  x += texelFetch(uBones, at, 0) * weight;
  y += texelFetch(uBones, at + ivec2(1, 0), 0) * weight;
  z += texelFetch(uBones, at + ivec2(2, 0), 0) * weight;
}
void rig(inout vec3 p, inout vec3 n) {
  vec4 x = vec4(0.0); vec4 y = vec4(0.0); vec4 z = vec4(0.0);
  addBone(aBone.x, aWeight.x, x, y, z);
  addBone(aBone.y, aWeight.y, x, y, z);
  addBone(aBone.z, aWeight.z, x, y, z);
  addBone(aBone.w, aWeight.w, x, y, z);
  vec4 q = vec4(p, 1.0);
  p = vec3(dot(x, q), dot(y, q), dot(z, q));
  n = normalize(vec3(dot(x.xyz, n), dot(y.xyz, n), dot(z.xyz, n)));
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
uniform vec3 uLight;
uniform vec3 uShade;
uniform float uNight;
uniform float uDot;
varying vec4 vMat;
varying vec4 vInst;
varying vec3 vTintColor;
varying vec3 vWPos;
varying vec3 vWNormal;
#ifdef STICKER
  uniform sampler2D uStickers;
  varying vec2 vSticker;
#endif
#ifdef AVATAR
  uniform sampler2D uFaces;
  varying vec2 vFaceUv;
  varying float vFace;
#endif
${SKY_GLSL}
${HASH_GLSL}
bool isMode(float m) { return abs(vMat.w - m) < 0.5; }
${PRINT_GLSL}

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
  vec3 asphalt = vec3(0.13, 0.12, 0.24);
  float tyre = 1.0 - smoothstep(0.18, 0.55, abs(abs(laneD - 2.0) - 0.8));
  // Tracks from both streets would clash in the middle of a junction, so it is just trampled.
  float junction = 1.0 - smoothstep(4.0, 9.0, max(ring, avenue));
  tyre *= 1.0 - junction;
  float roadSnow = smoothstep(0.52, 0.56, nMid.r * 0.6 + nHi.r * 0.4 + smoothstep(2.9, 4.2, laneD) * 0.4 + (1.0 - tyre) * 0.12 - tyre * 0.24);

  // Paving slabs.
  float slabA = abs(fract(lengthwise / 0.8) - 0.5) - 0.5;
  float slabB = abs(fract((laneD - ROAD_HALF) / 0.66) - 0.5) - 0.5;
  float fade = 1.0 - smoothstep(10.0, 30.0, distance(cameraPosition, vWPos));
  float joints = max(lineAA(slabA, 0.018), lineAA(slabB, 0.02)) * fade;
  float slabTone = hash2(vec2(floor(lengthwise / 0.8), floor((laneD - ROAD_HALF) / 0.66)));
  vec3 paving = vec3(0.62, 0.42, 0.40) * (0.88 + step(0.6, slabTone) * 0.16) * (1.0 - joints * 0.45);
  float paveSnow = smoothstep(0.60, 0.63, nMid.r * 0.6 + nHi.r * 0.45 + smoothstep(5.0, 6.0, d) * 0.35);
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
  vec3 cobble = mix(vec3(0.72, 0.36, 0.27), vec3(0.93, 0.80, 0.62), min(band, 1.0));
  cobble *= (0.86 + step(0.55, stoneTone) * 0.14) * (1.0 - gaps * 0.55);
  float squareSnow = smoothstep(0.60, 0.63, nMid.r * 0.55 + nHi.r * 0.42 + gaps * 0.12 + smoothstep(21.0, 25.0, r) * 0.05);

  vec3 snow = uSnowColor * (0.96 + step(0.56, nLow.r * 0.7 + nMid.r * 0.3) * 0.04);
  vec3 lawn = uGrassColor * (0.7 + nMid.g * 0.5);
  vec3 base = mix(lawn, snow, uSnow);
  vec3 packed = snow * vec3(0.9, 0.92, 0.98);

  vec3 c = base;
  float roadCover = roadSnow * 0.8 * uSnow;
  float paveCover = paveSnow * 0.9 * uSnow;
  float squareCover = squareSnow * 0.85 * uSnow;
  c = mix(c, mix(paving, packed, paveCover), gPave * step(d + wobble * uSnow, STREET_HALF + 0.1));
  c = mix(c, vec3(0.9, 0.86, 0.8), kerb * gPave * (1.0 - roadSnow * 0.7 * uSnow));
  c = mix(c, mix(asphalt, packed * 0.94, roadCover), gRoad);
  c = mix(c, mix(cobble, packed, squareCover), gSquare);
  gSnowAmount = mix(1.0, roadCover, gRoad);
  gSnowAmount = mix(gSnowAmount, paveCover, gPave);
  gSnowAmount = mix(gSnowAmount, squareCover, gSquare) * uSnow;

  bump = vec3(nMid.b - 0.5, 0.0, nMid.a - 0.5) * 0.55 + vec3(nHi.b - 0.5, 0.0, nHi.a - 0.5) * 0.4;
  bump *= mix(0.2, 0.45, gSnowAmount);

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
  #ifdef AVATAR
    if (vFace > 0.01) {
      vec4 paint = texture2D(uFaces, vFaceUv);
      diffuseColor.rgb = mix(diffuseColor.rgb, paint.rgb, paint.a * vFace);
    }
  #elif defined(STICKER)
    float art = floor(vInst.x + 0.5);
    vec2 sheet = (vec2(mod(art, 4.0), 3.0 - floor(art / 4.0)) + vSticker) / 4.0;
    vec4 paint = texture2D(uStickers, sheet);
    if (paint.a < 0.5) discard;
    // Prism foil: bands of rainbow that slide as you walk past.
    vec3 look = normalize(cameraPosition - vWPos);
    float slide = dot(vSticker, vec2(1.1, 0.7)) * 2.0 + dot(look, vec3(2.4, 1.6, 2.4));
    vec3 foil = 0.5 + 0.5 * cos(6.2831853 * (slide + vec3(0.0, 0.33, 0.67)));
    float foiled = step(0.5, fract(art * 0.5)) * smoothstep(0.35, 0.8, dot(paint.rgb, vec3(0.33)));
    diffuseColor.rgb = mix(paint.rgb, paint.rgb * (0.55 + foil * 0.75), foiled * 0.7);
  #else
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vTintColor, clamp(vMat.y, 0.0, 1.0));
    if (vMat.w < 0.5) {
      float n = texture2D(uNoise, vWPos.xz / 5.0).r - 0.5;
      float cover = uSnow * smoothstep(0.7, 0.73, wn.y + n * 0.3);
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
  // The sun is set up so that this comes out as 1 in full light and 0 in shadow.
  float base = dot(diffuseColor.rgb, vec3(1.0));
  float sun = base > 0.0005 ? dot(reflectedLight.directDiffuse, vec3(1.0)) / base : 0.0;
  float dots = printDots();
  float band = smoothstep(0.0, 0.14, smoothstep(0.03, 0.36, sun) * 1.12 - dots * 0.86 - 0.04);

  vec2 luv = vWPos.xz / uLightSize + 0.5;
  vec4 lm = texture2D(uLightMap, luv);
  vec4 ld = texture2D(uLightDir, luv);
  float above = max(vWPos.y, 0.0);
  float fall = exp(-pow(above / max(lm.a, 0.5), 2.0) * 0.9);
  float facing = clamp(0.42 + 0.68 * dot(wn, vec3(ld.x, 0.62, ld.y)), 0.06, 1.2);
  vec3 lamp = lm.rgb * facing * fall * uLightGain;
  // Lamplight falls off in printed steps instead of a smooth glow.
  float level = max(lamp.r, max(lamp.g, lamp.b));
  float steps = 3.2;
  float at = level * steps;
  float stepped = (floor(at) + smoothstep(0.0, 0.16, fract(at) - dots * 0.8)) / steps;
  lamp *= level > 0.001 ? mix(stepped, level, 0.3) / level : 0.0;

  float contact = 1.0 - ld.b * exp(-above * 1.1) * 0.55;
  vec3 shade = uShade * (0.9 + 0.16 * wn.y) * contact;
  vec3 tone = mix(shade, uLight, band) + lamp;
  reflectedLight.directDiffuse = diffuseColor.rgb * tone;
  reflectedLight.indirectDiffuse = vec3(0.0);

  #ifndef GROUND
    #ifdef AVATAR
      float gloss = vMat.y;
      totalEmissiveRadiance += diffuseColor.rgb * vMat.x * mix(0.55, 1.0, uNight);
      // A thin lit edge lifts people off whatever is behind them.
      float edge = step(0.72, 1.0 - clamp(dot(wn, toEye), 0.0, 1.0)) * step(-0.1, wn.y);
      reflectedLight.directDiffuse += (uLight * 0.16 + lamp * 0.4) * edge * (0.25 + diffuseColor.rgb);
    #else
      float gloss = isMode(7.0) ? 1.0 : 0.0;
    #endif
    if (gloss > 0.9) {
      reflectedLight.directDiffuse = chromeColor(reflect(-toEye, wn), diffuseColor.rgb) * (mix(uShade, uLight, 0.75) + lamp * 0.8);
    } else if (gloss > 0.4) {
      // One hard highlight, as if it had been left unprinted.
      vec3 h = normalize(toEye + normalize(vec3(-0.62, 0.72, 0.34)));
      reflectedLight.directDiffuse += (uLight + lamp) * smoothstep(0.955, 0.965, dot(wn, h)) * gloss * 0.7;
    }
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
    float lit = step(1.0 - vInst.w, h) * uNight;
    vec3 glow = mix(vec3(1.0, 0.34, 0.06), vec3(1.0, 0.55, 0.16), h2) * vMat.x * (0.5 + 0.4 * h2);
    // By day the glass holds the sky, cut by a diagonal streak.
    vec3 glass = skyGradient(reflect(-toEye, wn)) * mix(0.62, 0.5, uNight);
    float streak = step(0.8, fract((vWPos.x + vWPos.z) * 0.32 + vWPos.y * 0.42));
    glass += vec3(0.2, 0.24, 0.26) * streak * (1.0 - uNight);
    reflectedLight.directDiffuse *= 0.12;
    totalEmissiveRadiance += mix(glass, glow, lit);
  } else if (isMode(2.0)) {
    totalEmissiveRadiance += diffuseColor.rgb * mix(min(vMat.x, 0.35), vMat.x, uNight);
  } else if (isMode(3.0)) {
    float h = hash1(id * 2.17 + seed);
    float slow = 0.72 + 0.28 * sin(uTime * (0.8 + h * 1.6) + h * 60.0);
    float spark = h > 0.72 ? 0.35 + 0.9 * pow(0.5 + 0.5 * sin(uTime * (1.6 + h * 2.4) + h * 90.0), 3.0) : 1.0;
    totalEmissiveRadiance += bulbColor(diffuseColor.rgb, vInst.z, id) * vMat.x * slow * spark * mix(0.34, 1.0, uNight);
  } else if (isMode(6.0)) {
    totalEmissiveRadiance += vec3(1.0, 0.08, 0.05) * vMat.x * (0.25 + 0.75 * step(0.3, sin(uTime * 1.6 + seed)));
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
  // Alpha is free in this buffer, so it carries a code for "which surface is this". The ink pass
  // draws a line wherever the code jumps: at creases, and between differently painted parts.
  gl_FragColor.a = 1.0 + dot(diffuseColor.rgb, vec3(0.45, 0.75, 0.3)) + dot(wn, vec3(0.41, 0.63, 0.29)) * 0.6;
}
`;
