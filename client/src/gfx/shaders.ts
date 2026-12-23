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
#if defined(STICKER) || defined(PRINTED)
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
uniform vec4 uRoom;
uniform float uRoomTop;
uniform vec4 uSalon;
uniform float uSalonTop;
uniform vec3 uRoomLight;
uniform vec3 uRoomShade;
/** 1 inside either casino. */
float gIndoors;
/** 1 whenever the lights should be on. */
float gNight;
#ifdef STICKER
  uniform sampler2D uStickers;
  varying vec2 vSticker;
#endif
#ifdef PRINTED
  uniform sampler2D uPrint;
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
float gSnowAmount;

float lineAA(float d, float w) {
  float f = max(fwidth(d), 0.0001);
  return 1.0 - smoothstep(w - f, w + f, abs(d));
}
float fillAA(float d) {
  float f = max(fwidth(d), 0.0001);
  return 1.0 - smoothstep(-f, f, d);
}
float loopDistance(vec2 p) {
  vec2 q = abs(p - LOOP.xy) - LOOP.zw + LOOP_CORNER;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - LOOP_CORNER;
}

/** The carpet: planets, stars and squiggles on midnight blue, the way casinos did it in 1986. */
vec3 carpet(vec2 p) {
  vec2 q = p / 1.5;
  vec2 cell = floor(q);
  vec2 f = fract(q) - 0.5;
  float h = hash2(cell + 3.0);
  float turn = hash2(cell + 9.0) * 6.283;
  f = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * (f + (vec2(hash2(cell), hash2(cell + 5.0)) - 0.5) * 0.24);
  float checker = mod(cell.x + cell.y, 2.0);
  vec3 c = mix(vec3(0.115, 0.045, 0.27), vec3(0.15, 0.05, 0.30), checker);
  vec3 pink = vec3(0.95, 0.16, 0.36);
  vec3 gold = vec3(1.0, 0.56, 0.1);
  vec3 teal = vec3(0.06, 0.55, 0.56);
  float r = length(f);
  if (h < 0.3) {
    c = mix(c, h < 0.15 ? gold : pink, fillAA(r - 0.15));
    float ring = abs(length(f * vec2(1.0, 3.2)) - 0.31) - 0.035;
    c = mix(c, teal, fillAA(ring) * (1.0 - fillAA(r - 0.15) * step(0.0, f.y)));
  } else if (h < 0.55) {
    float a = atan(f.y, f.x);
    float star = r * (1.0 + 0.45 * cos(a * 5.0)) - 0.13;
    c = mix(c, h < 0.42 ? gold : teal, fillAA(star));
  } else if (h < 0.8) {
    float wave = max(abs(f.y - sin(f.x * 17.0) * 0.07) - 0.026, abs(f.x) - 0.3);
    c = mix(c, h < 0.68 ? pink : gold, fillAA(wave));
  } else {
    float tri = max(abs(f.x) * 0.866 + f.y * 0.5, -f.y) - 0.09;
    c = mix(c, h < 0.9 ? teal : pink, fillAA(tri));
  }
  vec2 g = fract(p / 0.375) - 0.5;
  c = mix(c, gold * 0.8, fillAA(length(g) - 0.035) * step(0.62, hash2(floor(p / 0.375))));
  return c;
}

vec3 roomFloor(vec2 p, float fade) {
  vec2 l = p - ROOM.xy;
  vec2 toWall = ROOM.zw - abs(l);
  float edge = min(toWall.x, toWall.y);
  vec3 c = carpet(p);
  // A marble border, in checks, runs round the walls and under the slot machines.
  vec2 tile = p / 0.75;
  float light = mod(floor(tile.x) + floor(tile.y), 2.0);
  float vein = smoothstep(0.02, 0.0, abs(texture2D(uNoise, p / 4.0).r - 0.5)) * 0.12;
  vec3 marble = mix(vec3(0.16, 0.10, 0.22), vec3(0.93, 0.83, 0.72), light);
  marble += mix(vein, -vein, light);
  vec2 gap = abs(fract(tile) - 0.5) - 0.5;
  marble *= 1.0 - max(lineAA(gap.x, 0.012), lineAA(gap.y, 0.012)) * 0.5 * fade;
  c = mix(c, marble, fillAA(edge - 1.95));
  c = mix(c, vec3(0.86, 0.5, 0.14), lineAA(edge - 2.05, 0.09));
  // The red runner in from the door.
  float runner = max(abs(l.x) - 1.7, -(l.y - ROOM.w + 9.5));
  c = mix(c, vec3(0.70, 0.035, 0.06), fillAA(runner));
  c = mix(c, vec3(0.95, 0.6, 0.18), lineAA(runner + 0.2, 0.07));
  return c;
}

/** Roads, pavements and the square are drawn from the same numbers the shared layout uses. */
vec3 groundColor(vec2 p, out vec3 bump) {
  vec4 nLow = texture2D(uNoise, p / 61.0);
  vec4 nMid = texture2D(uNoise, p / 13.0);
  vec4 nHi = texture2D(uNoise, p / 3.1);
  float fade = 1.0 - smoothstep(14.0, 42.0, distance(cameraPosition, vWPos));
  bump = vec3(0.0);
  gSnowAmount = 0.0;
  if (gIndoors > 0.5) return roomFloor(p, fade);

  float loopAt = loopDistance(p);
  vec2 fromRound = p - ROUND.xy;
  float r = length(fromRound);
  float ring = r - ROUND.z;
  float south = max(abs(p.x), ROUND.y + ROUND.z - p.y);
  float across = max(abs(p.y - LOOP.y - LOOP.w), LOOP.z - LOOP_CORNER - abs(p.x));
  float laneD = min(min(abs(loopAt), abs(ring)), min(south, across));
  float d = laneD - ROAD_HALF;
  float wobble = (nMid.r - 0.5) * 1.2 + (nHi.r - 0.5) * 0.4;

  float edge = max(fwidth(d), 0.02);
  float road = 1.0 - smoothstep(-edge, edge, d);
  float terrace = step(-66.4, p.y) * step(p.y, LOOP.y - LOOP.w) * step(abs(p.x), 46.0);
  float court = step(loopAt, 0.0);
  float island = step(ring, 0.0) * (1.0 - court);
  float plaza = step(r, 46.0) * step(0.0, ring) * step(5.0, p.y) * step(abs(p.x), 44.6) * step(p.y, 57.0);
  float garden = island * step(9.8, r) * step(r, 13.4) * step(0.62, abs(sin(atan(fromRound.y, fromRound.x) * 2.0)));
  float paved = max(max(court, island), max(terrace, plaza));
  paved = max(paved, 1.0 - smoothstep(PAVEMENT - 0.15, PAVEMENT + 0.15, d));
  paved *= 1.0 - garden;

  // Asphalt with a racing line: this is a town that closes its streets once a year.
  vec3 asphalt = vec3(0.13, 0.12, 0.24) * (0.94 + nHi.g * 0.12);
  float dash = step(0.5, fract((abs(loopAt) < abs(ring) ? p.x + p.y : atan(fromRound.y, fromRound.x) * ROUND.z) / 3.4));
  asphalt = mix(asphalt, vec3(0.9, 0.86, 0.8), lineAA(laneD, 0.07) * dash * 0.8);
  float roadSnow = smoothstep(0.55, 0.6, nMid.r * 0.6 + nHi.r * 0.4 + smoothstep(ROAD_HALF - 1.1, ROAD_HALF + 0.2, laneD) * 0.35);

  // Pale stone, laid in squares, or in rings round the fountain.
  bool rings = r < ROUND.z + 25.0 && p.y > 5.0;
  float course = floor(r / 0.9);
  float count = max(8.0, floor(6.2831853 * (course + 0.5)));
  vec2 slab = rings ? vec2(atan(fromRound.y, fromRound.x) / 6.2831853 * count + mod(course, 2.0) * 0.5, r / 0.9) : p / 1.2;
  vec2 joint = (abs(fract(slab) - 0.5) - 0.5) * (rings ? vec2(1.0, 0.9) : vec2(1.2));
  float tone = hash2(floor(slab));
  vec3 stone = mix(vec3(0.98, 0.80, 0.60), vec3(0.93, 0.68, 0.52), step(0.55, tone)) * (0.92 + step(0.8, tone) * 0.08);
  float band = rings ? step(abs(r - 16.1), 0.45) + step(abs(r - 28.0), 0.45) + step(abs(r - 37.0), 0.45) : step(abs(d - 2.2), 0.3);
  stone = mix(stone, vec3(0.62, 0.28, 0.33), min(band, 1.0) * 0.85);
  stone *= 1.0 - max(lineAA(joint.x, 0.022), lineAA(joint.y, 0.022)) * fade * 0.42;
  float kerb = smoothstep(0.0, 0.05, d) * (1.0 - smoothstep(0.3, 0.35, d));
  // Red and white kerbs on the outside of the bends.
  float painted = step(LOOP.z - LOOP_CORNER, abs(p.x)) * step(abs(loopAt), ROAD_HALF + 0.6);
  vec3 kerbColor = mix(vec3(0.95, 0.9, 0.82), vec3(0.85, 0.07, 0.07), painted * step(0.5, fract((p.x + p.y) / 2.2)));

  // The runner carries on out of the door to the kerb.
  float runner = max(abs(p.x) - 1.7, max(p.y - 1.0, ROOM.y + ROOM.w - p.y));

  vec3 snow = uSnowColor * (0.96 + step(0.56, nLow.r * 0.7 + nMid.r * 0.3) * 0.04);
  vec3 lawn = uGrassColor * (0.7 + nMid.g * 0.5);
  vec3 c = mix(lawn, snow, uSnow);
  vec3 packed = snow * vec3(0.9, 0.92, 0.98);
  // Swept, mostly. Snow is left in drifts where nobody walks.
  float stoneSnow = smoothstep(0.63, 0.67, nMid.r * 0.6 + nHi.r * 0.42 + nLow.r * 0.12) * 0.9 * uSnow;
  float roadCover = roadSnow * 0.8 * uSnow;
  c = mix(c, mix(stone, packed, stoneSnow), paved * step(d + wobble * uSnow * (1.0 - max(max(court, island), max(terrace, plaza))), PAVEMENT + 0.1));
  c = mix(c, kerbColor, kerb * paved * (1.0 - roadSnow * 0.6 * uSnow));
  c = mix(c, mix(asphalt, packed * 0.94, roadCover), road);
  c = mix(c, vec3(0.70, 0.035, 0.06), fillAA(runner));
  c = mix(c, vec3(0.95, 0.6, 0.18), lineAA(runner + 0.2, 0.07));
  gSnowAmount = mix(mix(mix(1.0, stoneSnow, paved), roadCover, road), 0.0, fillAA(runner)) * uSnow;

  bump = vec3(nMid.b - 0.5, 0.0, nMid.a - 0.5) * 0.55 + vec3(nHi.b - 0.5, 0.0, nHi.a - 0.5) * 0.4;
  bump *= mix(0.12, 0.45, gSnowAmount);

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
{
  vec2 toWall = abs(vWPos.xz - uRoom.xy) - uRoom.zw;
  gIndoors = step(max(toWall.x, toWall.y), 0.0) * step(vWPos.y, uRoomTop);
  toWall = abs(vWPos.xz - uSalon.xy) - uSalon.zw;
  gIndoors = max(gIndoors, step(max(toWall.x, toWall.y), 0.0) * step(vWPos.y, uSalonTop));
  gNight = max(uNight, gIndoors);
}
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
  #elif defined(PRINTED)
    vec4 paint = texture2D(uPrint, vSticker);
    if (paint.a < 0.5) discard;
    diffuseColor.rgb = paint.rgb;
  #else
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vTintColor, clamp(vMat.y, 0.0, 1.0));
    if (vMat.w < 0.5) {
      float n = texture2D(uNoise, vWPos.xz / 5.0).r - 0.5;
      float cover = uSnow * (1.0 - gIndoors) * smoothstep(0.7, 0.73, wn.y + n * 0.3);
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
  vec3 lamp = lm.rgb * facing * fall * mix(uLightGain, 0.8, gIndoors);
  // Lamplight falls off in printed steps instead of a smooth glow.
  float level = max(lamp.r, max(lamp.g, lamp.b));
  float steps = 3.2;
  float at = level * steps;
  float stepped = (floor(at) + smoothstep(0.0, 0.16, fract(at) - dots * 0.8)) / steps;
  lamp *= level > 0.001 ? mix(stepped, level, 0.3) / level : 0.0;

  float contact = 1.0 - ld.b * exp(-above * 1.1) * 0.55;
  vec3 bright = mix(uLight, uRoomLight, gIndoors);
  vec3 dim = mix(uShade, uRoomShade, gIndoors);
  vec3 shade = dim * (0.9 + 0.16 * wn.y) * contact;
  vec3 tone = mix(shade, bright, band) + lamp;
  reflectedLight.directDiffuse = diffuseColor.rgb * tone;
  reflectedLight.indirectDiffuse = vec3(0.0);

  #ifndef GROUND
    #ifdef AVATAR
      float gloss = vMat.y;
      totalEmissiveRadiance += diffuseColor.rgb * vMat.x * mix(0.55, 1.0, gNight);
      // A thin lit edge lifts people off whatever is behind them.
      float edge = step(0.72, 1.0 - clamp(dot(wn, toEye), 0.0, 1.0)) * step(-0.1, wn.y);
      reflectedLight.directDiffuse += (bright * 0.16 + lamp * 0.4) * edge * (0.25 + diffuseColor.rgb);
    #else
      float gloss = isMode(7.0) ? 1.0 : isMode(8.0) ? 0.5 : 0.0;
    #endif
    if (gloss > 0.9) {
      reflectedLight.directDiffuse = chromeColor(reflect(-toEye, wn), diffuseColor.rgb) * (mix(dim, bright, 0.75) + lamp * 0.8);
    } else if (gloss > 0.4 && isMode(8.0)) {
      // Car paint: the colour, with a hard-edged sky lying along the curves.
      vec3 shine = chromeColor(reflect(-toEye, wn), vec3(1.0)) * mix(dim, bright, 0.8);
      float grazing = pow(1.0 - clamp(dot(wn, toEye), 0.0, 1.0), 2.0);
      reflectedLight.directDiffuse += shine * (0.1 + 0.4 * grazing) + (bright + lamp) * smoothstep(0.965, 0.975, dot(wn, normalize(toEye + normalize(vec3(-0.62, 0.72, 0.34))))) * 0.8;
    } else if (gloss > 0.4) {
      // One hard highlight, as if it had been left unprinted.
      vec3 h = normalize(toEye + normalize(vec3(-0.62, 0.72, 0.34)));
      reflectedLight.directDiffuse += (bright + lamp) * smoothstep(0.955, 0.965, dot(wn, h)) * gloss * 0.7;
    }
  #endif
}
#if !defined(GROUND) && !defined(AVATAR) && !defined(PRINTED)
{
  // Interpolation leaves tiny errors that would make the hashes flicker, so snap back to integers.
  float id = floor(vMat.z + 0.5);
  float seed = floor(vInst.x + 0.5);
  if (isMode(1.0)) {
    float h = hash1(id * 1.37 + seed);
    float h2 = hash1(id * 3.11 + seed * 1.7);
    float lit = step(1.0 - vInst.w, h) * gNight;
    vec3 glow = mix(vec3(1.0, 0.34, 0.06), vec3(1.0, 0.55, 0.16), h2) * vMat.x * (0.5 + 0.4 * h2);
    // By day the glass holds the sky, cut by a diagonal streak.
    vec3 glass = skyGradient(reflect(-toEye, wn)) * mix(0.62, 0.5, gNight);
    float streak = step(0.8, fract((vWPos.x + vWPos.z) * 0.32 + vWPos.y * 0.42));
    glass += vec3(0.2, 0.24, 0.26) * streak * (1.0 - gNight);
    reflectedLight.directDiffuse *= 0.12;
    totalEmissiveRadiance += mix(glass, glow, lit);
  } else if (isMode(2.0)) {
    totalEmissiveRadiance += diffuseColor.rgb * mix(min(vMat.x, 0.35), vMat.x, gNight);
  } else if (isMode(3.0)) {
    float h = hash1(id * 2.17 + seed);
    float slow = 0.72 + 0.28 * sin(uTime * (0.8 + h * 1.6) + h * 60.0);
    float spark = h > 0.72 ? 0.35 + 0.9 * pow(0.5 + 0.5 * sin(uTime * (1.6 + h * 2.4) + h * 90.0), 3.0) : 1.0;
    totalEmissiveRadiance += bulbColor(diffuseColor.rgb, vInst.z, id) * vMat.x * slow * spark * mix(0.34, 1.0, gNight);
  } else if (isMode(6.0)) {
    totalEmissiveRadiance += vec3(1.0, 0.08, 0.05) * vMat.x * (0.25 + 0.75 * step(0.3, sin(uTime * 1.6 + seed)));
  }
}
#endif
`;

export const FOG_STAGE = /* glsl */ `
{
  vec3 toPoint = vWPos - cameraPosition;
  float dist = length(toPoint);
  vec3 dir = toPoint / max(dist, 0.001);
  float amount = (1.0 - exp(-pow(dist * uFogDensity, 1.55))) * (1.0 - gIndoors);
  float mist = (1.0 - exp(-dist * 0.010)) * exp(-max(vWPos.y, 0.0) * 0.16) * 0.28 * (1.0 - gIndoors);
  vec3 haze = skyGradient(vec3(dir.x, max(dir.y, 0.0) * 0.6 + 0.015, dir.z));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, haze, clamp(max(amount, mist), 0.0, 1.0));
  // Alpha is free in this buffer, so it carries a code for "which surface is this". The ink pass
  // draws a line wherever the code jumps: at creases, and between differently painted parts.
  gl_FragColor.a = 1.0 + dot(diffuseColor.rgb, vec3(0.45, 0.75, 0.3)) + dot(wn, vec3(0.41, 0.63, 0.29)) * 0.6;
}
`;
