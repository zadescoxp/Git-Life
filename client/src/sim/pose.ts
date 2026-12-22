import { Matrix4, Quaternion, Vector3 } from 'three';
import { BONE, BONE_COUNT, CHAIN_LINKS, COAT_CHAINS, PARENT, type Rig } from '../characters/skeleton';

/** Everything the animation needs to know about one moment. All weights run 0 to 1. */
export type Motion = {
  /** Radians. Each half turn is one step. */
  phase: number;
  /** 0 standing, 0.5 walking, 1 running. */
  go: number;
  air: number;
  /** Upwards speed, for telling a jump from a fall. */
  rise: number;
  /** Leaning into speeding up or braking, and into turns. */
  lean: number;
  bank: number;
  /** Knees bending after a landing. */
  squash: number;
  /** Seconds into a throw, or -1. */
  throwing: number;
  carrying: number;
  /** Seconds into slapping a sticker on, or -1. */
  slapping: number;
  /** Standing for a portrait. */
  posing: number;
  clock: number;
};

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const smooth = (a: number, b: number, t: number) => {
  const k = clamp01((t - a) / (b - a));
  return k * k * (3 - 2 * k);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
const q = new Quaternion();
const m = new Matrix4();
const v = new Vector3();
const ONE = new Vector3(1, 1, 1);

/** Turns about Y, then X, then Z. */
function turn(out: Quaternion, x: number, y = 0, z = 0) {
  out.setFromAxisAngle(Y, y);
  out.multiply(q.setFromAxisAngle(X, x));
  if (z !== 0) out.multiply(q.setFromAxisAngle(Z, z));
}

export class Pose {
  /** Where each bone is in the world. */
  readonly world = Array.from({ length: BONE_COUNT }, () => new Matrix4());
  private local = Array.from({ length: BONE.coat }, () => new Quaternion());

  constructor(readonly rig: Rig) {}

  /**
   * Poses the body from speed and events. The hips are then dropped until the lower foot rests on
   * the ground, so feet never float or sink whatever the legs are doing.
   */
  animate(root: Matrix4, a: Motion) {
    const { local } = this;
    const w = smooth(0, 0.4, a.go);
    const r = smooth(0.5, 1, a.go);
    const ground = 1 - a.air;
    const s = Math.sin(a.phase);
    const c = Math.cos(a.phase);
    const breath = Math.sin(a.clock * 1.7);
    const idle = (1 - w) * ground;

    const stride = mix(0.46, 0.92, r) * w * ground;
    const squat = a.squash * 0.75;
    const leg = (side: 1 | -1, thigh: number, shin: number, foot: number) => {
      const swing = s * side;
      const lift = Math.max(0, c * side);
      // Forward is negative. Runners carry their knees further forward than back.
      let t = -stride * swing - r * 0.2 * ground - squat;
      let k = (mix(0.1, 0.26, r) + mix(0.85, 1.65, r) * lift ** 1.4) * w * ground + 0.05 + squat * 1.9;
      const tuck = side > 0 ? 1 : 0.35;
      const jumpT = mix(-0.35, -0.95 * tuck, clamp01(a.rise * 0.18 + 0.4));
      t = mix(t, jumpT, a.air);
      k = mix(k, 0.35 + 1.2 * tuck * clamp01(a.rise * 0.15 + 0.5), a.air);
      // Standing: weight on one leg, the other knee loose.
      if (side < 0) {
        t -= idle * 0.12;
        k += idle * 0.2;
      }
      turn(local[thigh]!, t, side * (0.1 * idle + 0.03), side * (0.05 + 0.05 * idle + a.posing * 0.05));
      turn(local[shin]!, k);
      turn(local[foot]!, mix(-(t + k) * 0.72 + w * 0.22 * Math.max(0, -swing) * ground, 0.5, a.air));
      const [h, n, f] = [this.rig.pivot[thigh]!, this.rig.pivot[shin]!, this.rig.pivot[foot]!];
      return (h[1] - n[1]) * Math.cos(t) + (n[1] - f[1]) * Math.cos(t + k);
    };
    const reachL = leg(1, BONE.thighL, BONE.shinL, BONE.footL);
    const reachR = leg(-1, BONE.thighR, BONE.shinR, BONE.footR);
    const straight = this.rig.pivot[BONE.thighL]![1] - this.rig.pivot[BONE.footL]![1];
    const bounce = r * 0.055 * Math.abs(c) * ground;
    const drop = Math.max(reachL, reachR) - straight + bounce;

    const twist = s * mix(0.1, 0.2, r) * w * ground;
    const lean = mix(0.03, 0.2, r) * w + a.lean * 0.3 + a.squash * 0.35 + a.air * 0.06;
    turn(local[BONE.hips]!, lean * 0.35, -twist * 0.8, idle * 0.045 + a.bank * 0.35);
    turn(local[BONE.spine]!, lean * 0.4 + breath * 0.008 - idle * 0.02, twist * 0.6, -idle * 0.05 + a.bank * 0.25);
    turn(local[BONE.chest]!, lean * 0.4 + breath * 0.012 - idle * 0.035, twist * 1.1, -idle * 0.02 + a.bank * 0.15);
    turn(local[BONE.neck]!, -lean * 0.45 + 0.05, -twist * 0.5);
    turn(local[BONE.head]!, -lean * 0.5 + Math.sin(a.clock * 0.43) * 0.05 * idle, -twist * 0.4 + (Math.sin(a.clock * 0.29) * 0.28 + Math.sin(a.clock * 0.71) * 0.1) * idle * (1 - a.posing * 0.7), idle * 0.03);

    const arm = (side: 1 | -1, upper: number, fore: number, hand: number) => {
      const swing = -s * side;
      let x = -mix(0.42, 0.95, r) * swing * w + r * 0.28 + idle * 0.06;
      let out = 0.06 + 0.05 * idle + r * 0.1 + breath * 0.008;
      let bend = -(0.16 + 0.16 * w + r * 1.35 + Math.max(0, swing) * 0.3 * w);
      let inward = 0;
      x = mix(x, mix(0.5, -0.35, clamp01(a.rise * 0.12 + 0.5)) * (side > 0 ? 1 : 0.7), a.air);
      out = mix(out, mix(1.25, 0.6, clamp01(a.rise * 0.12 + 0.5)), a.air);
      bend = mix(bend, -0.55, a.air);
      if (side > 0) {
        // Portrait: one hand on the hip.
        const p = a.posing;
        x = mix(x, 0.32, p);
        out = mix(out, 0.72, p);
        bend = mix(bend, -0.4, p);
        inward = mix(0, -1.45, p);
      }
      x = mix(x, -0.95, a.carrying);
      out = mix(out, 0.12, a.carrying);
      bend = mix(bend, -0.62, a.carrying);
      if (side < 0 && a.throwing >= 0) {
        // Wind up behind the ear, then whip over the top.
        const t = a.throwing;
        const wind = smooth(0, 0.1, t) * (1 - smooth(0.12, 0.2, t));
        const whip = smooth(0.12, 0.2, t) * (1 - smooth(0.26, 0.5, t));
        const on = Math.min(1, wind + whip);
        x = mix(x, wind > whip ? -2.35 : -1.05, on);
        out = mix(out, 0.45, on);
        bend = mix(bend, wind > whip ? -1.7 : -0.12, on);
      }
      if (side < 0 && a.slapping >= 0) {
        const on = smooth(0, 0.09, a.slapping) * (1 - smooth(0.2, 0.42, a.slapping));
        x = mix(x, -1.5, on);
        bend = mix(bend, -0.1, on);
      }
      turn(local[upper]!, x, 0, side * out);
      turn(local[fore]!, bend, side * inward * 0.25, side * inward);
      turn(local[hand]!, -0.05 * w, 0, side * -0.06);
    };
    arm(1, BONE.armL, BONE.foreL, BONE.handL);
    arm(-1, BONE.armR, BONE.foreR, BONE.handR);

    const { pivot } = this.rig;
    for (let i = 0; i < BONE.coat; i++) {
      const at = pivot[i]!;
      const parent = PARENT[i]!;
      if (parent < 0) {
        v.set(at[0] + idle * 0.018, at[1] + drop * ground, at[2]);
        this.world[i]!.multiplyMatrices(root, m.compose(v, local[i]!, ONE));
      } else {
        const from = pivot[parent]!;
        v.set(at[0] - from[0], at[1] - from[1], at[2] - from[2]);
        this.world[i]!.multiplyMatrices(this.world[parent]!, m.compose(v, local[i]!, ONE));
      }
    }
  }
}

const CHAINS = COAT_CHAINS + 2;
const NODES = CHAIN_LINKS + 1;
const p0 = new Vector3();
const p1 = new Vector3();
const p2 = new Vector3();
const rest = new Vector3();
const held = new Vector3();
const spin = new Quaternion();
const base = new Quaternion();
const scale = new Vector3();

/**
 * Coat, scarf and hat physics: chains of points in world space, pinned at the top. Nothing here is
 * animated. They lag, swing and flap because the body moved and they have weight.
 */
export class Cloth {
  private at = new Float32Array(CHAINS * NODES * 3);
  private was = new Float32Array(CHAINS * NODES * 3);
  private length = new Float32Array(CHAINS * NODES);
  private ends: Vector3[][] = [];
  private ready = false;

  constructor(private rig: Rig) {
    for (let c = 0; c < CHAINS; c++) {
      const first = BONE.coat + c * CHAIN_LINKS;
      const joints = Array.from({ length: CHAIN_LINKS }, (_, k) => new Vector3(...rig.pivot[first + k]!));
      const last = joints[CHAIN_LINKS - 1]!;
      joints.push(last.clone().add(last.clone().sub(joints[CHAIN_LINKS - 2]!)));
      this.ends.push(joints);
      for (let k = 1; k < NODES; k++) this.length[c * NODES + k] = joints[k]!.distanceTo(joints[k - 1]!);
    }
  }

  reset() {
    this.ready = false;
  }

  private anchor(c: number) {
    return c < COAT_CHAINS ? BONE.hips : c === COAT_CHAINS ? BONE.head : BONE.chest;
  }

  step(world: readonly Matrix4[], dt: number, time: number, wind: { x: number; z: number }) {
    const { at, was } = this;
    const steps = this.ready ? Math.min(4, Math.max(1, Math.ceil(dt * 60 - 0.2))) : 1;
    const h = Math.min(dt / steps, 1 / 45);
    for (let step = 0; step < steps; step++) {
      for (let c = 0; c < CHAINS; c++) {
        const bone = this.anchor(c);
        const pivot = this.rig.pivot[bone]!;
        const coat = c < COAT_CHAINS;
        const gust = 0.6 + 0.4 * Math.sin(time * 2.1 + c * 1.7) + 0.35 * Math.sin(time * 5.3 + c * 2.9);
        for (let k = 0; k < NODES; k++) {
          const i = (c * NODES + k) * 3;
          rest.copy(this.ends[c]![k]!);
          rest.x -= pivot[0];
          rest.y -= pivot[1];
          rest.z -= pivot[2];
          rest.applyMatrix4(world[bone]!);
          if (k === 0 || !this.ready) {
            at[i] = was[i] = rest.x;
            at[i + 1] = was[i + 1] = rest.y;
            at[i + 2] = was[i + 2] = rest.z;
            continue;
          }
          // Air drags light cloth back towards still air, which is what makes a coat trail.
          const keep = Math.exp(-(coat ? 2.6 : 1.7) * h);
          const [x, y, z] = [at[i]!, at[i + 1]!, at[i + 2]!];
          const push = (coat ? 0.8 : 2.4) * gust * h * h;
          at[i] = x + (x - was[i]!) * keep + wind.x * push;
          at[i + 1] = y + (y - was[i + 1]!) * keep - 11 * h * h;
          at[i + 2] = z + (z - was[i + 2]!) * keep + wind.z * push;
          was[i] = x;
          was[i + 1] = y;
          was[i + 2] = z;
          // Stiff cloth remembers its cut a little, most of all near the seam.
          const hold = 1 - Math.exp(-(coat ? [0, 26, 9, 5][k]! : c === COAT_CHAINS ? 14 : 3) * h);
          at[i]! += (rest.x - at[i]!) * hold;
          at[i + 1]! += (rest.y - at[i + 1]!) * hold;
          at[i + 2]! += (rest.z - at[i + 2]!) * hold;
        }
        for (let pass = 0; pass < 3; pass++) {
          for (let k = 1; k < NODES; k++) {
            const i = (c * NODES + k) * 3;
            if (coat) {
              this.pushOut(i, world, BONE.thighL, BONE.shinL, this.rig.frame.leg * 1.35);
              this.pushOut(i, world, BONE.thighR, BONE.shinR, this.rig.frame.leg * 1.35);
              this.pushOut(i, world, BONE.shinL, BONE.footL, this.rig.frame.leg * 1.15);
              this.pushOut(i, world, BONE.shinR, BONE.footR, this.rig.frame.leg * 1.15);
            } else this.pushOut(i, world, BONE.spine, BONE.neck, this.rig.frame.chest * 0.92);
            const j = i - 3;
            const dx = at[i]! - at[j]!;
            const dy = at[i + 1]! - at[j + 1]!;
            const dz = at[i + 2]! - at[j + 2]!;
            const l = Math.hypot(dx, dy, dz) || 1;
            const f = (this.length[c * NODES + k]! - l) / l;
            const share = k === 1 ? 0 : 0.35;
            at[i]! += dx * f * (1 - share);
            at[i + 1]! += dy * f * (1 - share);
            at[i + 2]! += dz * f * (1 - share);
            at[j]! -= dx * f * share;
            at[j + 1]! -= dy * f * share;
            at[j + 2]! -= dz * f * share;
            if (at[i + 1]! < 0.03) at[i + 1] = 0.03;
          }
        }
      }
      this.ready = true;
    }
    this.toBones(world);
  }

  /** Keeps a point outside a limb. */
  private pushOut(i: number, world: readonly Matrix4[], from: number, to: number, radius: number) {
    p0.setFromMatrixPosition(world[from]!);
    p1.setFromMatrixPosition(world[to]!).sub(p0);
    p2.set(this.at[i]!, this.at[i + 1]!, this.at[i + 2]!).sub(p0);
    const t = clamp01(p2.dot(p1) / p1.lengthSq());
    p2.addScaledVector(p1, -t);
    const d = p2.length();
    if (d >= radius || d < 1e-5) return;
    const k = (radius - d) / d;
    this.at[i]! += p2.x * k;
    this.at[i + 1]! += p2.y * k;
    this.at[i + 2]! += p2.z * k;
  }

  private toBones(world: readonly Matrix4[]) {
    for (let c = 0; c < CHAINS; c++) {
      world[this.anchor(c)]!.decompose(held, base, scale);
      for (let k = 0; k < CHAIN_LINKS; k++) {
        const i = (c * NODES + k) * 3;
        p0.set(this.at[i]!, this.at[i + 1]!, this.at[i + 2]!);
        p1.set(this.at[i + 3]!, this.at[i + 4]!, this.at[i + 5]!).sub(p0).normalize();
        rest.copy(this.ends[c]![k + 1]!).sub(this.ends[c]![k]!).normalize().applyQuaternion(base);
        // Carry the parent's turn, then swing from where the link would hang to where it is.
        spin.setFromUnitVectors(rest, p1).multiply(base);
        (world[BONE.coat + c * CHAIN_LINKS + k] as Matrix4).compose(p0, spin, ONE);
      }
    }
  }
}
