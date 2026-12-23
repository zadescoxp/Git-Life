import type { CharacterId } from '@commit-city/shared';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { BONE } from '../characters/skeleton';
import { rigFor } from '../characters/roster';
import { angleDelta, type PlayerEntry } from '../state/players';
import { Cloth } from './cloth';
import { Pose, type Motion } from './pose';
import type { Ragdoll } from './ragdoll';

const UP = new Vector3(0, 1, 0);
const ONE = new Vector3(1, 1, 1);
const q = new Quaternion();
const q2 = new Quaternion();
const p = new Vector3();
const p2 = new Vector3();
const s = new Vector3();
const root = new Matrix4();
const GET_UP = 0.6;

/** One person's body: the pose, the clothes, and a ragdoll when they have been knocked over. */
export class Person {
  readonly pose: Pose;
  readonly motion: Motion;
  ragdoll: Ragdoll | null = null;
  private cloth: Cloth;
  private last = new Vector3(NaN);
  private lastYaw = 0;
  private speed = 0;
  private lying: { p: Vector3; q: Quaternion }[] | null = null;
  private rising = 0;
  private squashSpeed = 0;
  private wasAir = false;
  /** Downward speed just before touching down. */
  private falling = 0;
  /** Counts steps, for footprints. */
  steps = 0;
  /** Set for one frame when they land hard. */
  landed = 0;

  constructor(readonly character: CharacterId, seed: number) {
    const rig = rigFor(character);
    this.pose = new Pose(rig);
    this.cloth = new Cloth(rig);
    this.motion = { phase: seed * 1.7, go: 0, air: 0, rise: 0, lean: 0, bank: 0, squash: 0, throwing: -1, carrying: 0, slapping: -1, posing: 0, sitting: 0, seat: 0, clock: seed * 3.1 };
  }

  /** Keep the current shape, so getting up starts from how they fell. */
  releaseRagdoll() {
    this.ragdoll?.dispose();
    this.ragdoll = null;
    this.lying = this.pose.world.slice(0, BONE.tailA).map((m) => {
      const at = { p: new Vector3(), q: new Quaternion() };
      m.decompose(at.p, at.q, s);
      return at;
    });
    this.rising = 0;
  }

  update({ state }: PlayerEntry, dt: number, alpha: number, wind: { x: number; z: number }, o: { carrying: boolean; posing: boolean; far?: boolean }) {
    const m = this.motion;
    const ease = (rate: number) => 1 - Math.exp(-rate * dt);
    m.clock += dt;
    this.landed = 0;

    if (this.ragdoll) {
      this.ragdoll.write(this.pose.world, alpha);
      this.cloth.step(this.pose.world, dt, m.clock, wind, o.far ? 2 : 5);
      this.last.set(state.x, state.y, state.z);
      return;
    }

    const jumped = this.last.distanceToSquared(p.set(state.x, state.y, state.z)) > 4;
    if (Number.isNaN(this.last.x) || jumped) {
      this.cloth.reset();
      this.last.copy(p);
      this.lastYaw = state.yaw;
    }
    const go = state.speed < 0.15 ? 0 : Math.min(1, state.speed < 3.4 ? (state.speed / 3.4) * 0.5 : 0.5 + ((state.speed - 3.4) / 4) * 0.5);
    m.go += (go - m.go) * ease(10);
    m.air += ((state.grounded ? 0 : 1) - m.air) * ease(state.grounded ? 20 : 12);
    const rise = dt > 0 ? (state.y - this.last.y) / dt : 0;
    m.rise += (rise - m.rise) * ease(20);
    if (!state.grounded) this.falling = Math.min(this.falling, rise);
    else if (this.wasAir) {
      this.landed = Math.max(0, -this.falling);
      this.squashSpeed += Math.min(9, this.landed * 1.05);
      this.falling = 0;
    }
    this.wasAir = !state.grounded;
    // A damped spring takes the landing.
    this.squashSpeed += (-190 * m.squash - 17 * this.squashSpeed) * Math.min(dt, 1 / 30);
    m.squash = Math.min(0.9, Math.max(-0.1, m.squash + this.squashSpeed * Math.min(dt, 1 / 30)));

    const push = dt > 0 ? (state.speed - this.speed) / dt : 0;
    m.lean += (Math.max(-0.8, Math.min(0.8, push * 0.035)) - m.lean) * ease(7);
    const turning = dt > 0 ? angleDelta(this.lastYaw, state.yaw) / dt : 0;
    m.bank += (Math.max(-0.5, Math.min(0.5, -turning * state.speed * 0.018)) - m.bank) * ease(7);
    this.speed = state.speed;
    this.lastYaw = state.yaw;
    this.last.set(state.x, state.y, state.z);

    const before = Math.floor(m.phase / Math.PI);
    m.phase += (state.speed / (1.2 + m.go * 1.95)) * Math.PI * dt;
    this.steps += Math.floor(m.phase / Math.PI) - before;
    m.carrying += ((o.carrying ? 1 : 0) - m.carrying) * ease(12);
    // Nobody slides on to a stool from a standstill half a room away.
    if (state.seat !== undefined) m.seat = state.seat;
    m.sitting = jumped ? (state.seat === undefined ? 0 : 1) : m.sitting + ((state.seat === undefined ? 0 : 1) - m.sitting) * ease(7);
    m.posing += ((o.posing ? 1 : 0) - m.posing) * ease(5);
    if (m.throwing >= 0) m.throwing = m.throwing > 0.5 ? -1 : m.throwing + dt;
    if (m.slapping >= 0) m.slapping = m.slapping > 0.45 ? -1 : m.slapping + dt;

    root.compose(p.set(state.x, state.y, state.z), q.setFromAxisAngle(UP, state.yaw), ONE);
    this.pose.animate(root, m);
    if (this.lying) {
      this.rising += dt / GET_UP;
      const k = Math.min(1, this.rising);
      const t = k * k * (3 - 2 * k);
      this.lying.forEach((from, i) => {
        const bone = this.pose.world[i]!;
        bone.decompose(p, q, s);
        bone.compose(p2.lerpVectors(from.p, p, t), q2.slerpQuaternions(from.q, q, t), ONE);
      });
      if (k >= 1) this.lying = null;
    }
    this.cloth.step(this.pose.world, dt, m.clock, wind, o.far ? 2 : 5);
  }

  /** Writes every bone, 3 texels each, ready for the shader. */
  write(out: Float32Array, row: number, width: number) {
    const { pivot } = this.pose.rig;
    this.pose.world.forEach((bone, i) => {
      const e = bone.elements;
      const [x, y, z] = pivot[i]!;
      const o = row * width * 4 + i * 12;
      for (let r = 0; r < 3; r++) {
        const [a, b, c, d] = [e[r]!, e[r + 4]!, e[r + 8]!, e[r + 12]!];
        out[o + r * 4] = a;
        out[o + r * 4 + 1] = b;
        out[o + r * 4 + 2] = c;
        out[o + r * 4 + 3] = d - a * x - b * y - c * z;
      }
    });
  }
}

/** Everyone's bodies. The physics knocks them over; the renderer draws them. */
export class Crowd {
  readonly people = new Map<string, Person>();
  private count = 0;

  get(id: string, character: CharacterId): Person {
    let person = this.people.get(id);
    if (!person || person.character !== character) {
      person?.ragdoll?.dispose();
      this.people.set(id, (person = new Person(character, (this.count += 1))));
    }
    return person;
  }

  prune(has: (id: string) => boolean) {
    for (const [id, person] of this.people) {
      if (has(id)) continue;
      person.ragdoll?.dispose();
      this.people.delete(id);
    }
  }
}

export const crowd = new Crowd();
