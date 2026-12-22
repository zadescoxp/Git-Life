import { distanceToRoad, CITY } from '@commit-city/shared';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial,
  PlaneGeometry, Quaternion, Sphere, Vector3,
} from 'three';
import { cameraFrustum } from '../gfx/instances';
import { avatarDepthMaterial, avatarMaterial } from '../gfx/materials';
import { LOCAL_ID, players } from '../state/players';
import { buildAvatar } from '../world/avatar';
import { cityUniforms } from '../gfx/uniforms';
import { FRAME } from './order';

const MAX_PLAYERS = 64;
const PRINTS = 260;
/** Past this, people use the simpler model and stop casting shadows. */
const NEAR_DISTANCE = 16;
const VIEW_DISTANCE = 130;
/** When a wall pushes the camera this close to you, your own model gets out of the way. */
const HIDE_SELF = 1.1;
const UP = new Vector3(0, 1, 0);
const color = new Color();

const packed = new Map<string, number>();
/** A CSS colour as one number, which is how the shader takes it. */
function pack(css: string): number {
  let value = packed.get(css);
  if (value === undefined) packed.set(css, (value = color.set(css).getHex()));
  return value;
}

type Motion = { phase: number; go: number; air: number; clock: number };

function instanced(size: number, count = MAX_PLAYERS) {
  const a = new InstancedBufferAttribute(new Float32Array(count * size), size);
  a.setUsage(DynamicDrawUsage);
  return a;
}

/** Draws every player in one call. Poses are worked out here from speed alone, then done on the GPU. */
export function Avatars({ footprints }: { footprints: boolean }) {
  const rig = useMemo(() => {
    const levels = (['near', 'far'] as const).map((detail) => {
      const geometry = buildAvatar(detail);
      const attributes = { aAnim: instanced(4), aInst: instanced(4), aLook: instanced(4) };
      for (const [name, attribute] of Object.entries(attributes)) geometry.setAttribute(name, attribute);
      const mesh = new InstancedMesh(geometry, avatarMaterial, MAX_PLAYERS);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.customDepthMaterial = avatarDepthMaterial;
      mesh.castShadow = detail === 'near';
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.count = 0;
      return { mesh, attributes };
    });
    return { levels, motion: new Map<string, Motion>() };
  }, []);

  const prints = useMemo(() => {
    const geometry = new PlaneGeometry(0.17, 0.36).rotateX(-Math.PI / 2);
    const born = instanced(1, PRINTS);
    (born.array as Float32Array).fill(-1000);
    geometry.setAttribute('aBorn', born);
    const material = new MeshBasicMaterial({ color: '#31406f', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = cityUniforms.uTime;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aBorn; varying float vAge; varying vec2 vP; uniform float uTime;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAge = uTime - aBorn; vP = position.xz / vec2(0.085, 0.18);');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vAge; varying vec2 vP;')
        .replace(
          '#include <opaque_fragment>',
          `float sole = 1.0 - smoothstep(0.6, 1.0, length(vP * vec2(1.0 + 0.35 * step(vP.y, 0.0), 1.0)));
           diffuseColor.a = sole * 0.5 * (1.0 - smoothstep(14.0, 24.0, vAge));
           #include <opaque_fragment>`,
        );
    };
    const mesh = new InstancedMesh(geometry, material, PRINTS);
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    return { mesh, born, next: 0, lastStep: 0 };
  }, []);

  useEffect(() => () => {
    for (const { mesh } of rig.levels) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
    prints.mesh.geometry.dispose();
    prints.mesh.material.dispose();
    prints.mesh.dispose();
  }, [rig, prints]);

  const tmp = useMemo(() => ({ m: new Matrix4(), q: new Quaternion(), p: new Vector3(), s: new Vector3(1, 1, 1), sphere: new Sphere(new Vector3(), 1.4) }), []);

  useFrame(({ camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const { levels, motion } = rig;
    const frustum = cameraFrustum(camera);
    const counts = [0, 0];
    let order = 0;
    for (const [id, { profile, state }] of players.entries) {
      order += 1;
      let m = motion.get(id);
      if (!m) motion.set(id, (m = { phase: order * 1.7, go: 0, air: 0, clock: order * 3.1 }));
      const go = state.speed < 0.15 ? 0 : Math.min(1, state.speed < 3.4 ? (state.speed / 3.4) * 0.5 : 0.5 + ((state.speed - 3.4) / 4) * 0.5);
      m.go += (go - m.go) * (1 - Math.exp(-10 * dt));
      m.air += ((state.grounded ? 0 : 1) - m.air) * (1 - Math.exp(-(state.grounded ? 18 : 10) * dt));
      const strideLength = 1.15 + m.go * 1.75;
      m.phase += (state.speed / strideLength) * Math.PI * dt;
      m.clock += dt;

      tmp.q.setFromAxisAngle(UP, state.yaw);
      tmp.sphere.center.set(state.x, state.y + 0.9, state.z);
      const distance = tmp.sphere.center.distanceTo(camera.position);
      const li = distance < NEAR_DISTANCE ? 0 : 1;
      const slot = counts[li]!;
      const inTheWay = id === LOCAL_ID && distance < HIDE_SELF;
      if (!inTheWay && distance < VIEW_DISTANCE && slot < MAX_PLAYERS && frustum.intersectsSphere(tmp.sphere)) {
        const { mesh, attributes } = levels[li]!;
        counts[li] = slot + 1;
        mesh.setMatrixAt(slot, tmp.m.compose(tmp.p.set(state.x, state.y, state.z), tmp.q, tmp.s));
        attributes.aAnim.setXYZW(slot, m.phase, m.go, m.air, m.clock);
        const { look } = profile;
        attributes.aLook.setXYZW(slot, pack(look.coat), pack(look.accent), pack(look.trousers), pack(look.skin));
        attributes.aInst.setXYZW(slot, pack(look.hair), 1, -1, 1);
      }

      if (id === LOCAL_ID && footprints) {
        const step = Math.floor(m.phase / Math.PI);
        if (step !== prints.lastStep) {
          prints.lastStep = step;
          const inSnow = Math.hypot(state.x, state.z) > CITY.squareRadius && distanceToRoad(state.x, state.z) > 1.7;
          if (inSnow && state.grounded && m.go > 0.1 && state.y < 0.1) {
            const side = step % 2 === 0 ? 0.13 : -0.13;
            tmp.p.set(state.x + Math.cos(state.yaw) * side, 0.025, state.z - Math.sin(state.yaw) * side);
            tmp.m.compose(tmp.p, tmp.q, tmp.s);
            prints.mesh.setMatrixAt(prints.next, tmp.m);
            prints.born.setX(prints.next, cityUniforms.uTime.value);
            prints.mesh.instanceMatrix.needsUpdate = true;
            prints.born.needsUpdate = true;
            prints.next = (prints.next + 1) % PRINTS;
          }
        }
      }
    }
    levels.forEach(({ mesh, attributes }, li) => {
      mesh.count = counts[li]!;
      mesh.visible = mesh.count > 0;
      for (const attribute of [mesh.instanceMatrix, ...Object.values(attributes)]) {
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0, mesh.count * attribute.itemSize);
        attribute.needsUpdate = true;
      }
    });
    for (const id of motion.keys()) if (!players.entries.has(id)) motion.delete(id);
  }, FRAME.world);

  return (
    <>
      {rig.levels.map(({ mesh }) => <primitive key={mesh.uuid} object={mesh} />)}
      {footprints && <primitive object={prints.mesh} />}
    </>
  );
}
