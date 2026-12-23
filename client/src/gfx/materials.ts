import { PLACE } from '@commit-city/shared';
import { MeshDepthMaterial, MeshLambertMaterial, type WebGLProgramParametersWithUniforms } from 'three';
import {
  COLOR_STAGE, FOG_STAGE, FRAGMENT_PARS, GROUND_PARS, LIGHT_STAGE, NORMAL_STAGE, RIG_GLSL,
  VERTEX_DECORATION, VERTEX_PARS,
} from './shaders';
import { cityUniforms } from './uniforms';

type Variant = 'city' | 'ground' | 'avatar' | 'sticker' | 'print';

const f = (n: number) => n.toFixed(5);

const { room, loop, round } = PLACE;
const GROUND_DEFINES = `
#define ROOM vec4(${f(room.x)}, ${f(room.z)}, ${f(room.hx)}, ${f(room.hz)})
#define LOOP vec4(${f(loop.x)}, ${f(loop.z)}, ${f(loop.hx)}, ${f(loop.hz)})
#define LOOP_CORNER ${f(loop.corner)}
#define ROUND vec3(${f(round.x)}, ${f(round.z)}, ${f(round.radius)})
#define ROAD_HALF ${f(PLACE.roadHalf)}
#define PAVEMENT ${f(PLACE.pavement)}
`;
const DEFINES: Record<Variant, string> = {
  city: '', ground: `#define GROUND\n${GROUND_DEFINES}`, avatar: '#define AVATAR\n', sticker: '#define STICKER\n', print: '#define PRINTED\n',
};

function patchVertex(shader: WebGLProgramParametersWithUniforms, variant: Variant, depth: boolean) {
  const defines = `${variant === 'ground' ? '' : DEFINES[variant]}${depth ? '#define DEPTH_PASS\n' : ''}`;
  let v = shader.vertexShader;
  v = v.replace('#include <common>', `#include <common>\n${defines}${VERTEX_PARS}${variant === 'avatar' ? RIG_GLSL : ''}`);
  if (variant === 'avatar') {
    // Lit pass has already read the normal by the time the position is set, so rig both together.
    if (!depth) {
      v = v.replace(
        '#include <beginnormal_vertex>',
        'vec3 objectNormal = normal; vec3 rigged = position; rig(rigged, objectNormal);',
      );
      v = v.replace('#include <begin_vertex>', 'vec3 transformed = rigged;');
      v = v.replace('#include <color_vertex>', '#include <color_vertex>\nvFaceUv = uv; vFace = aMat.z;');
    } else {
      v = v.replace(
        '#include <begin_vertex>',
        'vec3 rigNormal = normal; vec3 transformed = position; rig(transformed, rigNormal);',
      );
    }
  } else {
    v = v.replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX_DECORATION}`);
  }
  if (variant === 'sticker') v = v.replace('#include <color_vertex>', '#include <color_vertex>\nvSticker = uv;');
  // Instances choose their part of the sheet, such as which card. The rest of the model stays put.
  if (variant === 'print') {
    v = v.replace('#include <color_vertex>', `#include <color_vertex>
      vSticker = uv;
      #ifdef USE_INSTANCING
        vSticker += aInst.xy * step(0.5, aMat.z);
      #endif`);
  }
  if (!depth) {
    v = v.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vMat = aMat;
      #ifdef USE_INSTANCING
        vInst = aInst;
        #ifdef AVATAR
          vTintColor = vec3(1.0);
        #else
          vTintColor = aTint;
        #endif
        vWPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
      #else
        vInst = vec4(0.0, 1.0, -1.0, 1.0);
        vTintColor = vec3(1.0);
        vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      #endif
      vWNormal = normalize((vec4(transformedNormal, 0.0) * viewMatrix).xyz);`,
    );
  }
  shader.vertexShader = v;
}

function createMaterial(variant: Variant): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, cityUniforms);
    patchVertex(shader, variant, false);
    const defines = DEFINES[variant];
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${defines}${FRAGMENT_PARS}${variant === 'ground' ? GROUND_PARS : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${COLOR_STAGE}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${NORMAL_STAGE}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${LIGHT_STAGE}`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>\n${FOG_STAGE}`);
  };
  material.customProgramCacheKey = () => `city-${variant}`;
  return material;
}

function createDepthMaterial(variant: Variant): MeshDepthMaterial {
  const material = new MeshDepthMaterial();
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, cityUniforms);
    patchVertex(shader, variant, true);
  };
  material.customProgramCacheKey = () => `city-depth-${variant}`;
  return material;
}

export const cityMaterial = createMaterial('city');
export const groundMaterial = createMaterial('ground');
export const avatarMaterial = createMaterial('avatar');
export const stickerMaterial = createMaterial('sticker');
stickerMaterial.polygonOffset = true;
stickerMaterial.polygonOffsetFactor = -2;
stickerMaterial.polygonOffsetUnits = -2;
export const printMaterial = createMaterial('print');
export const cityDepthMaterial = createDepthMaterial('city');
export const avatarDepthMaterial = createDepthMaterial('avatar');
