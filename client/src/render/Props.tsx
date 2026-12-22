import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { BufferAttribute, Matrix4, PlaneGeometry, Quaternion, Sphere, Vector3 } from 'three';
import { cameraFrustum } from '../gfx/instances';
import { LooseSet } from '../gfx/loose';
import { stickerMaterial } from '../gfx/materials';
import { effects } from '../sim/effects';
import type { CityPhysics } from '../sim/physics';
import type { Prop } from '../sim/props';
import { stickers } from '../state/stickers';
import { PROP_KINDS, type PropKind } from '../toys/catalog';
import { buildProp, buildScrap } from '../toys/models';
import { FRAME } from './order';

const VIEW = 62;
const CAPACITY = 160;
const SCRAPS = 260;
const CONFETTI = ['#e0312f', '#ffe04a', '#3fd0d8', '#ff7fae', '#1f8f63', '#fff6e8'];

type Scrap = { p: Vector3; v: Vector3; spin: Vector3; q: Quaternion; life: number; size: number; tint: string; paper: boolean };

const one = new Vector3(1, 1, 1);
const p = new Vector3();
const q = new Quaternion();
const q2 = new Quaternion();
const s = new Vector3();
const n = new Vector3();
const X = new Vector3();
const Y = new Vector3();
const UP = new Vector3(0, 1, 0);
const m = new Matrix4();
const basis = new Matrix4();
const sphere = new Sphere();

/** Presents, toys and snowmen, drawn wherever the physics says they are. */
export function Props({ physics, distance }: { physics: CityPhysics; distance: number }) {
  const sets = useMemo(() => new Map<PropKind, LooseSet>(PROP_KINDS.map((k) => [k, new LooseSet(buildProp(k), CAPACITY, { shadow: k !== 'snowball' })])), []);
  const decals = useMemo(() => {
    const plane = new PlaneGeometry(1, 1);
    const count = plane.getAttribute('position').count;
    plane.setAttribute('color', new BufferAttribute(new Float32Array(count * 3).fill(1), 3));
    plane.setAttribute('aMat', new BufferAttribute(new Float32Array(Array.from({ length: count }, () => [0, 0, 0, 4]).flat()), 4));
    return new LooseSet(plane, 320, { material: stickerMaterial });
  }, []);
  const bits = useMemo(() => ({ paper: new LooseSet(buildScrap(true), SCRAPS), snow: new LooseSet(buildScrap(false), SCRAPS), list: [] as Scrap[] }), []);
  useEffect(() => () => {
    for (const set of [...sets.values(), decals, bits.paper, bits.snow]) set.dispose();
  }, [sets, decals, bits]);

  useFrame(({ camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const eye = camera.position;
    const frustum = cameraFrustum(camera);
    const place = (prop: Prop) => {
      const { from, to } = prop;
      if (!prop.moving) return m.compose(p.copy(to.p as Vector3), q.copy(to.q as Quaternion), s.setScalar(prop.scale));
      p.lerpVectors(from.p as Vector3, to.p as Vector3, physics.alpha);
      q.copy(from.q as Quaternion).slerp(q2.copy(to.q as Quaternion), physics.alpha);
      return m.compose(p, q, s.setScalar(prop.scale));
    };

    for (const set of sets.values()) set.begin();
    for (const prop of physics.props.list) {
      const at = prop.to.p;
      const away = Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z);
      if (away > VIEW * distance) continue;
      sphere.center.set(at.x, at.y, at.z);
      sphere.radius = prop.scale * 0.9;
      if (away > 14 && !frustum.intersectsSphere(sphere)) continue;
      sets.get(prop.kind)!.push(place(prop), prop.tint, prop.id);
    }
    for (const set of sets.values()) set.end();

    decals.begin();
    for (const k of stickers.list) {
      let moving: Prop | undefined;
      if (k.prop !== undefined) {
        moving = physics.props.list.find((x) => x.id === k.prop);
        if (!moving) continue;
      } else if (Math.hypot(k.x - eye.x, k.z - eye.z) > 45 * distance) continue;
      n.set(k.nx, k.ny, k.nz).normalize();
      X.crossVectors(Math.abs(n.y) > 0.95 ? X.set(0, 0, -1) : UP, n).normalize();
      Y.crossVectors(n, X);
      basis.makeBasis(X, Y, n);
      q.setFromRotationMatrix(basis).multiply(q2.setFromAxisAngle(UP.set(0, 0, 1), k.spin));
      UP.set(0, 1, 0);
      basis.compose(p.set(k.x + n.x * 0.014, k.y + n.y * 0.014, k.z + n.z * 0.014), q, s.setScalar(k.size));
      if (moving) basis.premultiply(place(moving));
      decals.push(basis, '#ffffff', k.art);
    }
    decals.end();

    for (const b of effects.take()) {
      const paper = b.kind === 'confetti';
      for (let i = 0; i < b.count && bits.list.length < SCRAPS; i++) {
        const spread = paper ? 3.2 : 1.7;
        const r = () => Math.random() * 2 - 1;
        bits.list.push({
          p: new Vector3(b.x + r() * 0.12, b.y + r() * 0.12, b.z + r() * 0.12),
          v: new Vector3(b.dx + r() * spread, b.dy * (0.5 + Math.random() * 0.8), b.dz + r() * spread),
          spin: new Vector3(r(), r(), r()).normalize(), q: new Quaternion().random(),
          life: paper ? 2.2 + Math.random() * 1.4 : 0.55 + Math.random() * 0.4,
          size: paper ? 0.8 + Math.random() * 0.8 : 0.6 + Math.random() * 1.3,
          tint: paper ? (i % 3 === 0 && b.tint ? b.tint : CONFETTI[i % CONFETTI.length]!) : '#ffffff', paper,
        });
      }
    }
    bits.paper.begin();
    bits.snow.begin();
    bits.list = bits.list.filter((c) => {
      c.life -= dt;
      if (c.life <= 0) return false;
      const flutter = c.paper ? Math.exp(-2.6 * dt) : Math.exp(-0.6 * dt);
      c.v.multiplyScalar(flutter);
      c.v.y -= (c.paper ? 5.5 : 12) * dt;
      c.p.addScaledVector(c.v, dt);
      if (c.p.y < 0.03) {
        c.p.y = 0.03;
        c.v.set(c.v.x * 0.5, 0, c.v.z * 0.5);
      } else c.q.multiply(q2.setFromAxisAngle(c.spin, dt * 9));
      const size = c.size * Math.min(1, c.life * 4);
      (c.paper ? bits.paper : bits.snow).push(m.compose(c.p, c.q, s.copy(one).multiplyScalar(size)), c.tint);
      return true;
    });
    bits.paper.end();
    bits.snow.end();
  }, FRAME.world);

  return (
    <>
      {[...sets.values(), decals, bits.paper, bits.snow].map((set) => <primitive key={set.mesh.uuid} object={set.mesh} />)}
    </>
  );
}
