import { CHARACTER_IDS, distanceToRoad, indoors, onCruise } from '@commit-city/shared';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  DataTexture, DynamicDrawUsage, FloatType, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial,
  NearestFilter, PlaneGeometry, Quaternion, RGBAFormat, Sphere, Vector3,
} from 'three';
import { buildCharacter, MODEL_DETAIL } from '../characters/model';
import { ROSTER, rosterIndex } from '../characters/roster';
import { BONE_COUNT } from '../characters/skeleton';
import { cameraFrustum } from '../gfx/instances';
import { avatarDepthMaterial, avatarMaterial } from '../gfx/materials';
import { cityUniforms } from '../gfx/uniforms';
import { crowd } from '../sim/crowd';
import { effects } from '../sim/effects';
import type { CityPhysics } from '../sim/physics';
import { input } from '../sim/input';
import { LOCAL_ID, players } from '../state/players';
import { useUi } from '../state/ui';

import { FRAME } from './order';
import { OVER_INK } from './Weather';

const MAX_PEOPLE = 96;
const WIDTH = BONE_COUNT * 3;
const PRINTS = 260;
/** Where each model hands over to the simpler one. */
const NEAR = 9;
const MID = 26;
const VIEW_DISTANCE = 140;
/** When a wall pushes the camera this close to you, your own model gets out of the way. */
const HIDE_SELF = 1.1;
/** Sitting down you look out of your own eyes, until you pull the view back. */
const HIDE_SEATED = 2.4;
const UP = new Vector3(0, 1, 0);

function dynamic(size: number, count: number) {
  return new InstancedBufferAttribute(new Float32Array(count * size), size).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
}

/** Draws every character. Poses, cloth and ragdolls are worked out in `sim`, then skinned on the GPU. */
export function Avatars({ physics, footprints, distance }: { physics: CityPhysics; footprints: boolean; distance: number }) {
  const rig = useMemo(() => {
    const bones = new Float32Array(WIDTH * MAX_PEOPLE * 4);
    const texture = new DataTexture(bones, WIDTH, MAX_PEOPLE, RGBAFormat, FloatType);
    texture.minFilter = texture.magFilter = NearestFilter;
    const models = CHARACTER_IDS.map((id) => {
      const character = ROSTER[rosterIndex(id)]!;
      return MODEL_DETAIL.map((detail, level) => {
        const geometry = buildCharacter(character, detail);
        const data = dynamic(4, MAX_PEOPLE);
        geometry.setAttribute('aInst', data);
        const mesh = new InstancedMesh(geometry, avatarMaterial, MAX_PEOPLE);
        for (let i = 0; i < MAX_PEOPLE; i++) mesh.setMatrixAt(i, new Matrix4());
        mesh.customDepthMaterial = avatarDepthMaterial;
        mesh.castShadow = level < 2;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        mesh.count = 0;
        mesh.visible = false;
        return { mesh, data };
      });
    });
    return { bones, texture, models, owed: new Map<string, number>(), frame: 0 };
  }, []);

  const prints = useMemo(() => {
    const geometry = new PlaneGeometry(0.15, 0.34).rotateX(-Math.PI / 2);
    const born = dynamic(1, PRINTS);
    (born.array as Float32Array).fill(-1000);
    geometry.setAttribute('aBorn', born);
    const material = new MeshBasicMaterial({ color: '#7d7fc4', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, ...OVER_INK });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = cityUniforms.uTime;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aBorn; varying float vAge; varying vec2 vP; uniform float uTime;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAge = uTime - aBorn; vP = position.xz / vec2(0.075, 0.17);');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vAge; varying vec2 vP;')
        .replace(
          '#include <opaque_fragment>',
          `float sole = 1.0 - smoothstep(0.86, 0.96, length(vP * vec2(1.0 + 0.35 * step(vP.y, 0.0), 1.0)));
           diffuseColor.a = sole * 0.6 * (1.0 - smoothstep(16.0, 24.0, vAge));
           #include <opaque_fragment>`,
        );
    };
    const mesh = new InstancedMesh(geometry, material, PRINTS);
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    return { mesh, born, next: 0, steps: 0 };
  }, []);

  useEffect(() => {
    cityUniforms.uBones.value = rig.texture;
    return () => {
      rig.texture.dispose();
      for (const { mesh } of rig.models.flat()) {
        mesh.geometry.dispose();
        mesh.dispose();
      }
      prints.mesh.geometry.dispose();
      prints.mesh.material.dispose();
      prints.mesh.dispose();
    };
  }, [rig, prints]);

  const tmp = useMemo(() => ({ m: new Matrix4(), q: new Quaternion(), p: new Vector3(), s: new Vector3(1, 1, 1), sphere: new Sphere(new Vector3(), 1.6), wind: { x: 0, z: 0 } }), []);

  useFrame(({ camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const { models, bones, owed } = rig;
    const frustum = cameraFrustum(camera);
    const time = cityUniforms.uTime.value;
    // A light wind that swings round and comes in gusts.
    const gust = 0.6 + 0.4 * Math.sin(time * 0.37) + 0.5 * Math.max(0, Math.sin(time * 0.9 + 1.3));
    const calm = indoors(camera.position.x, camera.position.z) ? 0.12 : 1;
    tmp.wind.x = Math.cos(time * 0.07 + 0.8) * gust * 1.6 * calm;
    tmp.wind.z = Math.sin(time * 0.07 + 0.8) * gust * 1.6 * calm;
    for (const m of models.flat()) m.mesh.count = 0;
    const waiting = !useUi.getState().started;
    rig.frame += 1;
    let row = 0;

    for (const [id, entry] of players.entries) {
      const { state, profile } = entry;
      const me = id === LOCAL_ID;
      const person = crowd.get(id, profile.character);
      tmp.sphere.center.set(state.x, state.y + 0.95, state.z);
      const away = tmp.sphere.center.distanceTo(camera.position);
      const saved = (owed.get(id) ?? 0) + dt;
      const inView = away < VIEW_DISTANCE * distance && frustum.intersectsSphere(tmp.sphere);
      // Far away or behind you, people only need moving now and then.
      const every = me || person.ragdoll ? 1 : !inView ? 6 : away > 45 ? 3 : away > MID ? 2 : 1;
      if (every === 1 || (rig.frame + row) % every === 0) {
        person.update(entry, saved, physics.alpha, tmp.wind, { carrying: me && physics.held !== null, posing: me && waiting, far: !me && away > 14 });
        owed.set(id, 0);
      } else owed.set(id, saved);

      if (row < MAX_PEOPLE && inView && !(me && away < (state.seat !== undefined && input.glance.back < 0.2 ? HIDE_SEATED : HIDE_SELF))) {
        person.write(bones, row, WIDTH);
        const level = away < NEAR * distance || (me && away < 14) ? 0 : away < MID * distance ? 1 : 2;
        const { mesh, data } = models[CHARACTER_IDS.indexOf(profile.character)]![level]!;
        data.setXYZW(mesh.count, row, 1, -1, 1);
        mesh.count += 1;
        row += 1;
      }
      if (me && footprints) print(person, state);
    }

    if (row > 0) rig.texture.needsUpdate = true;
    for (const { mesh, data } of models.flat()) {
      mesh.visible = mesh.count > 0;
      if (mesh.visible) data.needsUpdate = true;
    }
    crowd.prune((id) => players.entries.has(id));
  }, FRAME.world);

  function print(person: ReturnType<typeof crowd.get>, state: { x: number; y: number; z: number; yaw: number; grounded: boolean; speed: number }) {
    if (person.steps === prints.steps) return;
    prints.steps = person.steps;
    if (person.ragdoll || !state.grounded || state.speed < 0.6 || state.y > 0.1) return;
    if (indoors(state.x, state.z) || onCruise(state.x, state.z) || distanceToRoad(state.x, state.z) < 2.8) return;
    const side = person.steps % 2 === 0 ? 0.11 : -0.11;
    const [fx, fz] = [Math.sin(state.yaw), Math.cos(state.yaw)];
    tmp.p.set(state.x + fz * side, 0.025, state.z - fx * side);
    tmp.m.compose(tmp.p, tmp.q.setFromAxisAngle(UP, state.yaw), tmp.s);
    prints.mesh.setMatrixAt(prints.next, tmp.m);
    prints.born.setX(prints.next, cityUniforms.uTime.value);
    prints.mesh.instanceMatrix.needsUpdate = true;
    prints.born.needsUpdate = true;
    prints.next = (prints.next + 1) % PRINTS;
    if (state.speed > 5) effects.add({ kind: 'snow', x: tmp.p.x, y: 0.06, z: tmp.p.z, dx: -fx * 1.4, dy: 1.5, dz: -fz * 1.4, count: 3 });
  }

  return (
    <>
      {rig.models.flat().map(({ mesh }) => <primitive key={mesh.uuid} object={mesh} />)}
      {footprints && <primitive object={prints.mesh} />}
    </>
  );
}
