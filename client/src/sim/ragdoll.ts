import RAPIER from '@dimforge/rapier3d-compat';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { BONE, type Rig } from '../characters/skeleton';

type Part = { bone: number; parent: number; to: number; radius: number; mass: number; hinge?: [number, number] };

/** Eleven bodies joined at the real joints. Knees and elbows only bend the way they should. */
const PARTS: readonly Part[] = [
  { bone: BONE.hips, parent: -1, to: BONE.spine, radius: 0.135, mass: 14 },
  { bone: BONE.chest, parent: 0, to: BONE.neck, radius: 0.15, mass: 18 },
  { bone: BONE.head, parent: 1, to: -1, radius: 0.125, mass: 5 },
  { bone: BONE.armL, parent: 1, to: BONE.foreL, radius: 0.055, mass: 3 },
  { bone: BONE.foreL, parent: 3, to: BONE.handL, radius: 0.05, mass: 2.4, hinge: [-2.3, 0.02] },
  { bone: BONE.armR, parent: 1, to: BONE.foreR, radius: 0.055, mass: 3 },
  { bone: BONE.foreR, parent: 5, to: BONE.handR, radius: 0.05, mass: 2.4, hinge: [-2.3, 0.02] },
  { bone: BONE.thighL, parent: 0, to: BONE.shinL, radius: 0.08, mass: 8 },
  { bone: BONE.shinL, parent: 7, to: BONE.footL, radius: 0.06, mass: 5, hinge: [-0.02, 2.3] },
  { bone: BONE.thighR, parent: 0, to: BONE.shinR, radius: 0.08, mass: 8 },
  { bone: BONE.shinR, parent: 9, to: BONE.footR, radius: 0.06, mass: 5, hinge: [-0.02, 2.3] },
];

/** Bones without a body of their own ride on the nearest one that has. */
const FOLLOWS: readonly [number, number][] = [
  [BONE.spine, 0], [BONE.neck, 1], [BONE.handL, 4], [BONE.handR, 6], [BONE.footL, 8], [BONE.footR, 10],
];

const pos = new Vector3();
const rot = new Quaternion();
const one = new Vector3();
const UP = new Vector3(0, 1, 0);
const ONE = new Vector3(1, 1, 1);

export class Ragdoll {
  age = 0;
  private bodies: RAPIER.RigidBody[] = [];
  private from: { p: Vector3; q: Quaternion }[] = [];
  private to: { p: Vector3; q: Quaternion }[] = [];

  constructor(private world: RAPIER.World, private rig: Rig, pose: readonly Matrix4[], velocity: { x: number; y: number; z: number }, groups: number) {
    PARTS.forEach((part, i) => {
      pose[part.bone]!.decompose(pos, rot, one);
      const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic().setTranslation(pos.x, Math.max(pos.y, part.radius + 0.02), pos.z).setRotation(rot)
          .setLinvel(velocity.x, velocity.y, velocity.z).setLinearDamping(0.15).setAngularDamping(1.6).setCcdEnabled(i < 3),
      );
      const a = rig.pivot[part.bone]!;
      const b = part.to < 0 ? [a[0], a[1] + 0.2, a[2]] as const : rig.pivot[part.to]!;
      const along = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const length = along.length();
      const turn = new Quaternion().setFromUnitVectors(UP, along.clone().normalize());
      world.createCollider(
        RAPIER.ColliderDesc.capsule(Math.max(0.01, length / 2 - part.radius * 0.5), part.radius)
          .setTranslation(along.x / 2, along.y / 2, along.z / 2).setRotation(turn)
          .setMass(part.mass).setFriction(0.7).setRestitution(0.1).setCollisionGroups(groups),
        body,
      );
      this.bodies.push(body);
      if (part.parent >= 0) {
        const p = rig.pivot[PARTS[part.parent]!.bone]!;
        const anchor = { x: a[0] - p[0], y: a[1] - p[1], z: a[2] - p[2] };
        const none = { x: 0, y: 0, z: 0 };
        const joint = world.createImpulseJoint(
          part.hinge ? RAPIER.JointData.revolute(anchor, none, { x: 1, y: 0, z: 0 }) : RAPIER.JointData.spherical(anchor, none),
          this.bodies[part.parent]!, body, true,
        );
        joint.setContactsEnabled(false);
        // Rapier 0.21 drops hinge limits given up front, so they are set on the finished joint.
        if (part.hinge) (joint as RAPIER.RevoluteImpulseJoint).setLimits(...part.hinge);
        else {
          // Muscle tone. Without it people fold up like string. Rapier hands ball joints back as its
          // generic type, which has the motors but not the method, so it is borrowed here.
          const motor = RAPIER.SphericalImpulseJoint.prototype.configureMotorPosition;
          const [stiff, damp] = part.bone === BONE.chest || part.bone === BONE.head ? [90, 9] : [12, 2.4];
          for (const axis of [RAPIER.JointAxis.AngX, RAPIER.JointAxis.AngY, RAPIER.JointAxis.AngZ]) motor.call(joint as RAPIER.SphericalImpulseJoint, axis, 0, stiff, damp);
        }
      }
      const here = { p: pos.clone(), q: rot.clone() };
      this.from.push(here);
      this.to.push({ p: here.p.clone(), q: here.q.clone() });
    });
  }

  /** Hits the chest hardest, so people go over instead of sliding. */
  push(x: number, y: number, z: number) {
    this.bodies[1]!.applyImpulse({ x: x * 34, y: y * 34, z: z * 34 }, true);
    this.bodies[2]!.applyImpulse({ x: x * 6, y: y * 6, z: z * 6 }, true);
    this.bodies[0]!.applyImpulse({ x: x * 10, y: y * 18, z: z * 10 }, true);
  }

  /** Call after every physics step. */
  record(dt: number) {
    this.age += dt;
    this.bodies.forEach((b, i) => {
      const [f, t] = [this.from[i]!, this.to[i]!];
      f.p.copy(t.p);
      f.q.copy(t.q);
      t.p.copy(b.translation() as Vector3);
      t.q.copy(b.rotation() as Quaternion);
    });
  }

  get hips() {
    return this.to[0]!.p;
  }

  get speed() {
    const v = this.bodies[0]!.linvel();
    return Math.hypot(v.x, v.y, v.z);
  }

  /** Writes the bones, blended between the last two steps so 60 Hz physics is smooth on any screen. */
  write(world: Matrix4[], alpha: number) {
    PARTS.forEach((part, i) => {
      pos.lerpVectors(this.from[i]!.p, this.to[i]!.p, alpha);
      rot.slerpQuaternions(this.from[i]!.q, this.to[i]!.q, alpha);
      world[part.bone]!.compose(pos, rot, ONE);
    });
    for (const [bone, part] of FOLLOWS) {
      const a = this.rig.pivot[PARTS[part]!.bone]!;
      const b = this.rig.pivot[bone]!;
      world[PARTS[part]!.bone]!.decompose(pos, rot, one);
      one.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).applyQuaternion(rot).add(pos);
      world[bone]!.compose(one, rot, ONE);
    }
  }

  dispose() {
    for (const b of this.bodies) this.world.removeRigidBody(b);
    this.bodies = [];
  }
}
