import { Matrix4, Quaternion, Vector3 } from 'three';
import { BONE, COAT_ANGLES, COAT_COLUMNS, COAT_ROWS, coatBone, skirtPoint, TAIL_LINKS, type Rig } from '../characters/skeleton';

/** Points per tail, and per column of the coat counting the pinned one at the waist. */
const LINKS = TAIL_LINKS + 1;
const ROWS = COAT_ROWS + 1;
const COLUMNS = COAT_COLUMNS * 2;
const COAT_POINTS = COLUMNS * ROWS;
/** Room for the thickness of the coat, its lining and its folds. */
const THICKNESS = 0.042;
const GRAVITY = 11;
/** How fast the coat drifts back to its cut, by row. Heavy cloth keeps some shape near the waist. */
const SHAPE = [0, 9, 3.2, 1.6, 1.2] as const;

const ONE = new Vector3(1, 1, 1);
const p0 = new Vector3();
const p1 = new Vector3();
const rest = new Vector3();
const side = new Vector3();
const down = new Vector3();
const face = new Vector3();
const held = new Vector3();
const scale = new Vector3();
const spin = new Quaternion();
const base = new Quaternion();
const basis = new Matrix4();

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const node = (column: number, row: number) => (column * ROWS + row) * 3;

/** A limb the cloth cannot enter: a rod that gets thinner towards one end. */
type Limb = { from: number; to: number; r0: number; r1: number; ax: number; ay: number; az: number; dx: number; dy: number; dz: number; inv: number };

/** An orthonormal frame on the cloth: across, down and out. */
function frame(out: Matrix4, across: Vector3, along: Vector3) {
  face.crossVectors(along, across).normalize();
  across.crossVectors(face, along).normalize();
  return out.makeBasis(across, along, face);
}

/**
 * Coats, scarves and hats. Nothing here is animated: every point is a small weight that falls, drags
 * in the air and is held to its neighbours, so cloth lags, swings and opens because the body moved.
 * The coat is a net, and legs push on the cloth between its points as well as on the points.
 */
export class Cloth {
  private coat = new Float32Array(COAT_POINTS * 3);
  private coatWas = new Float32Array(COAT_POINTS * 3);
  private cut = new Float32Array(COAT_POINTS * 3);
  private outward = new Float32Array(COLUMNS * 3);
  private away = new Float32Array(COLUMNS * 3);
  private long = new Float32Array(COAT_POINTS);
  private wide = new Float32Array(COAT_POINTS);
  private restFrame: Matrix4[] = [];
  private limbs: Limb[];

  private tail = new Float32Array(2 * LINKS * 3);
  private tailWas = new Float32Array(2 * LINKS * 3);
  private tailLong = new Float32Array(2 * LINKS);
  private tailRest: Vector3[][] = [];
  private ready = false;
  private speed = 0;
  private last = new Vector3();

  constructor(private rig: Rig) {
    const hips = rig.pivot[BONE.hips]!;
    for (let c = 0; c < COLUMNS; c++) {
      const sign = c < COAT_COLUMNS ? 1 : -1;
      const angle = sign * COAT_ANGLES[c % COAT_COLUMNS]!;
      for (let r = 0; r < ROWS; r++) {
        const p = skirtPoint(rig, angle, r / COAT_ROWS);
        for (const k of [0, 1, 2] as const) this.cut[node(c, r) + k] = p[k] - hips[k];
      }
      // Legs push the front edges apart and the vent open, not straight ahead.
      const open = c % COAT_COLUMNS;
      const lean = sign * (open === 0 ? 1.05 : open === 1 ? 1.2 : open === COAT_COLUMNS - 1 ? 2.5 : COAT_ANGLES[open]!);
      this.outward[c * 3] = Math.sin(lean);
      this.outward[c * 3 + 2] = Math.cos(lean);
    }
    const gap = (i: number, j: number) => Math.hypot(this.cut[i]! - this.cut[j]!, this.cut[i + 1]! - this.cut[j + 1]!, this.cut[i + 2]! - this.cut[j + 2]!);
    for (let c = 0; c < COLUMNS; c++) {
      for (let r = 0; r < ROWS; r++) {
        if (r > 0) this.long[node(c, r) / 3] = gap(node(c, r), node(c, r - 1));
        if (c % COAT_COLUMNS > 0) this.wide[node(c, r) / 3] = gap(node(c, r), node(c - 1, r));
        if (r > 0) this.restFrame.push(this.frameAt(this.cut, c, r, new Matrix4()).clone().transpose());
      }
    }
    const l = rig.frame.leg;
    const limb = (from: number, to: number, r0: number, r1: number): Limb => ({ from, to, r0: r0 + THICKNESS, r1: r1 + THICKNESS, ax: 0, ay: 0, az: 0, dx: 0, dy: 0, dz: 0, inv: 0 });
    this.limbs = [
      limb(BONE.thighL, BONE.shinL, l * 1.22, l * 0.96), limb(BONE.thighR, BONE.shinR, l * 1.22, l * 0.96),
      limb(BONE.shinL, BONE.footL, l * 0.98, l * 0.84), limb(BONE.shinR, BONE.footR, l * 0.98, l * 0.84),
      // To the toe, which kicks up behind you at a run.
      limb(BONE.footL, -1, 0.05, 0.04), limb(BONE.footR, -1, 0.05, 0.04),
    ];

    for (const first of [BONE.tailA, BONE.tailB]) {
      const joints = Array.from({ length: TAIL_LINKS }, (_, k) => new Vector3(...rig.pivot[first + k]!));
      const end = joints[TAIL_LINKS - 1]!;
      joints.push(end.clone().add(end.clone().sub(joints[TAIL_LINKS - 2]!)));
      const t = this.tailRest.push(joints) - 1;
      for (let k = 1; k < LINKS; k++) this.tailLong[t * LINKS + k] = joints[k]!.distanceTo(joints[k - 1]!);
    }
  }

  reset() {
    this.ready = false;
  }

  /** `passes` trades accuracy for time: fewer will do for someone across the square. */
  step(world: readonly Matrix4[], dt: number, time: number, wind: { x: number; z: number }, passes: number) {
    const steps = this.ready ? Math.min(4, Math.max(1, Math.ceil(dt * 60 - 0.2))) : 1;
    const h = Math.min(dt / steps, 1 / 45);
    p0.setFromMatrixPosition(world[BONE.hips]!);
    const moved = this.ready && dt > 0 ? Math.min(9, p0.distanceTo(this.last) / dt) : 0;
    this.speed += (moved - this.speed) * Math.min(1, dt * 8);
    this.last.copy(p0);
    this.place(world);
    for (let i = 0; i < steps; i++) {
      this.coatStep(world[BONE.hips]!, h, time + i * h, wind, passes);
      this.tailStep(world, h, time, wind);
      this.ready = true;
    }
    this.coatBones(world);
    this.tailBones(world);
  }

  /** Moves the limbs and the outward directions to where the body is now. */
  private place(world: readonly Matrix4[]) {
    for (const l of this.limbs) {
      p0.setFromMatrixPosition(world[l.from]!);
      if (l.to < 0) p1.set(0, -0.04, 0.17).applyMatrix4(world[l.from]!);
      else p1.setFromMatrixPosition(world[l.to]!);
      [l.ax, l.ay, l.az] = [p0.x, p0.y, p0.z];
      [l.dx, l.dy, l.dz] = [p1.x - p0.x, p1.y - p0.y, p1.z - p0.z];
      l.inv = 1 / Math.max(1e-6, l.dx * l.dx + l.dy * l.dy + l.dz * l.dz);
    }
    const e = world[BONE.hips]!.elements;
    for (let c = 0; c < COLUMNS; c++) {
      const [x, z] = [this.outward[c * 3]!, this.outward[c * 3 + 2]!];
      this.away[c * 3] = e[0]! * x + e[8]! * z;
      this.away[c * 3 + 1] = e[1]! * x + e[9]! * z;
      this.away[c * 3 + 2] = e[2]! * x + e[10]! * z;
    }
  }

  private coatStep(hips: Matrix4, h: number, time: number, wind: { x: number; z: number }, passes: number) {
    const { coat: at, coatWas: was, cut, away } = this;
    const e = hips.elements;
    const flutter = 0.5 + this.speed * 1.1;
    for (let c = 0; c < COLUMNS; c++) {
      const nx = away[c * 3]!;
      const ny = away[c * 3 + 1]!;
      const nz = away[c * 3 + 2]!;
      for (let r = 0; r < ROWS; r++) {
        const i = node(c, r);
        const cx = cut[i]!;
        const cy = cut[i + 1]!;
        const cz = cut[i + 2]!;
        const rx = e[0]! * cx + e[4]! * cy + e[8]! * cz + e[12]!;
        const ry = e[1]! * cx + e[5]! * cy + e[9]! * cz + e[13]!;
        const rz = e[2]! * cx + e[6]! * cy + e[10]! * cz + e[14]!;
        if (r === 0 || !this.ready) {
          at[i] = was[i] = rx;
          at[i + 1] = was[i + 1] = ry;
          at[i + 2] = was[i + 2] = rz;
          continue;
        }
        const x = at[i]!;
        const y = at[i + 1]!;
        const z = at[i + 2]!;
        // Air pushes on the flat of the cloth much harder than along it. Ripples run down the coat.
        let vx = x - was[i]!;
        let vy = y - was[i + 1]!;
        let vz = z - was[i + 2]!;
        const ripple = Math.sin(time * (3 + this.speed * 1.5) - r * 1.5 + c * 1.9) * flutter * h * h * (r / COAT_ROWS);
        const flat = (vx - wind.x * h * 0.35) * nx + vy * ny + (vz - wind.z * h * 0.35) * nz;
        const drag = flat * (1 - Math.exp(-2.1 * h)) - ripple;
        const keep = Math.exp(-0.9 * h);
        vx = vx * keep - nx * drag;
        vy = vy * keep - ny * drag;
        vz = vz * keep - nz * drag;
        was[i] = x;
        was[i + 1] = y;
        was[i + 2] = z;
        const hold = 1 - Math.exp(-SHAPE[r]! * h);
        at[i] = x + vx + (rx - x) * hold;
        at[i + 1] = y + vy - GRAVITY * h * h + (ry - y) * hold;
        at[i + 2] = z + vz + (rz - z) * hold;
      }
    }

    for (let pass = 0; pass < passes; pass++) {
      for (let c = 0; c < COLUMNS; c++) {
        const inner = c % COAT_COLUMNS > 0;
        for (let r = 1; r < ROWS; r++) {
          const i = node(c, r);
          this.link(i, i - 3, this.long[i / 3]!, 0.94, 1, r === 1 ? 1 : 0.65);
          // Sideways the cloth can bunch up, and has a little fullness to give.
          if (inner) this.link(i, node(c - 1, r), this.wide[i / 3]!, 0.55, 1.12, 0.5);
        }
      }
      // The vent is sewn shut above the middle.
      for (const r of [1, 2]) this.link(node(COAT_COLUMNS - 1, r), node(COLUMNS - 1, r), 0.008, 0, 1, 0.5);
      // Legs have the last word, so what is drawn never cuts through them.
      this.collide();
    }
    for (let c = 0; c < COLUMNS; c++) for (let r = 1; r < ROWS; r++) if (at[node(c, r) + 1]! < 0.03) at[node(c, r) + 1] = 0.03;
  }

  /** Holds two points between `low` and `high` times their distance apart. `share` is how much `i` moves. */
  private link(i: number, j: number, length: number, low: number, high: number, share: number) {
    const at = this.coat;
    const dx = at[i]! - at[j]!;
    const dy = at[i + 1]! - at[j + 1]!;
    const dz = at[i + 2]! - at[j + 2]!;
    const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
    const want = l > length * high ? length * high : l < length * low ? length * low : l;
    if (want === l) return;
    const f = (want - l) / l;
    at[i]! += dx * f * share;
    at[i + 1]! += dy * f * share;
    at[i + 2]! += dz * f * share;
    at[j]! -= dx * f * (1 - share);
    at[j + 1]! -= dy * f * (1 - share);
    at[j + 2]! -= dz * f * (1 - share);
  }

  /** Points first, then the cloth halfway along each thread, then the middle of each square. */
  private collide() {
    for (const l of this.limbs) {
      // Only cloth near a leg needs the full test.
      const mx = l.ax + l.dx / 2;
      const my = l.ay + l.dy / 2;
      const mz = l.az + l.dz / 2;
      const near = (Math.sqrt(1 / l.inv) / 2 + l.r0 + 0.15) ** 2;
      for (let c = 0; c < COLUMNS; c++) {
        const inner = c % COAT_COLUMNS > 0;
        for (let r = 1; r < ROWS; r++) {
          const i = node(c, r);
          const x = this.coat[i]! - mx;
          const y = this.coat[i + 1]! - my;
          const z = this.coat[i + 2]! - mz;
          if (x * x + y * y + z * z > near) continue;
          this.clear(l, c, i, i, i, i, 1);
          const j = i - ROWS * 3;
          if (inner) this.clear(l, c, i, j, i, j, 2);
          // Just below the belt the coat is cut to clear the hips, and pushing there would puff it out.
          if (r === 1) continue;
          this.clear(l, c, i, i - 3, i, i - 3, 2);
          if (inner) this.clear(l, c, i, j, i - 3, j - 3, 4);
        }
      }
    }
  }

  /** Pushes the middle of one, two or four points out of a limb by moving those points. */
  private clear(l: Limb, column: number, a: number, b: number, c: number, d: number, count: 1 | 2 | 4) {
    const at = this.coat;
    const x = (at[a]! + at[b]! + at[c]! + at[d]!) / 4 - l.ax;
    const y = (at[a + 1]! + at[b + 1]! + at[c + 1]! + at[d + 1]!) / 4 - l.ay;
    const z = (at[a + 2]! + at[b + 2]! + at[c + 2]! + at[d + 2]!) / 4 - l.az;
    const t = clamp01((x * l.dx + y * l.dy + z * l.dz) * l.inv);
    const px = x - l.dx * t;
    const py = y - l.dy * t;
    const pz = z - l.dz * t;
    const r = l.r0 + (l.r1 - l.r0) * t;
    const dd = px * px + py * py + pz * pz;
    if (dd >= r * r) return;
    // Leave on the side the cloth belongs on, even if the leg has swung most of the way through.
    const ox = this.away[column * 3]!;
    const oy = this.away[column * 3 + 1]!;
    const oz = this.away[column * 3 + 2]!;
    const along = (ox * l.dx + oy * l.dy + oz * l.dz) * l.inv;
    const lean = 0.6 / (Math.sqrt(dd) || 1e-6);
    let ex = ox - l.dx * along + px * lean;
    let ey = oy - l.dy * along + py * lean;
    let ez = oz - l.dz * along + pz * lean;
    const el = 1 / (Math.sqrt(ex * ex + ey * ey + ez * ez) || 1e-6);
    ex *= el;
    ey *= el;
    ez *= el;
    const m = px * ex + py * ey + pz * ez;
    const deep = Math.sqrt(Math.max(0, m * m + r * r - dd)) - m;
    const push = Math.min(deep, 0.2);
    this.shift(a, ex * push, ey * push, ez * push);
    if (count > 1) this.shift(b, ex * push, ey * push, ez * push);
    if (count > 2) {
      this.shift(c, ex * push, ey * push, ez * push);
      this.shift(d, ex * push, ey * push, ez * push);
    }
  }

  private shift(i: number, x: number, y: number, z: number) {
    const { coat: at, coatWas: was } = this;
    at[i]! += x;
    at[i + 1]! += y;
    at[i + 2]! += z;
    // The leg carries the cloth with it instead of batting it away.
    was[i]! += x * 0.45;
    was[i + 1]! += y * 0.45;
    was[i + 2]! += z * 0.45;
  }

  private frameAt(at: Float32Array, c: number, r: number, out: Matrix4) {
    const k = c % COAT_COLUMNS;
    const [l, n] = [node(k > 0 ? c - 1 : c, r), node(k < COAT_COLUMNS - 1 ? c + 1 : c, r)];
    const [u, d] = [node(c, r - 1), node(c, Math.min(COAT_ROWS, r + 1))];
    side.set(at[n]! - at[l]!, at[n + 1]! - at[l + 1]!, at[n + 2]! - at[l + 2]!);
    down.set(at[d]! - at[u]!, at[d + 1]! - at[u + 1]!, at[d + 2]! - at[u + 2]!).normalize();
    return frame(out, side, down);
  }

  private coatBones(world: readonly Matrix4[]) {
    for (let c = 0; c < COLUMNS; c++) {
      for (let r = 1; r < ROWS; r++) {
        const bone = world[coatBone(c < COAT_COLUMNS ? 0 : 1, c % COAT_COLUMNS, r)] as Matrix4;
        const i = node(c, r);
        bone.multiplyMatrices(this.frameAt(this.coat, c, r, basis), this.restFrame[c * COAT_ROWS + r - 1]!);
        bone.setPosition(this.coat[i]!, this.coat[i + 1]!, this.coat[i + 2]!);
      }
    }
  }

  private tailStep(world: readonly Matrix4[], h: number, time: number, wind: { x: number; z: number }) {
    const { tail: at, tailWas: was } = this;
    for (let t = 0; t < 2; t++) {
      const bone = t === 0 ? BONE.head : BONE.chest;
      const pivot = this.rig.pivot[bone]!;
      const gust = 0.6 + 0.4 * Math.sin(time * 2.1 + t * 1.7) + 0.35 * Math.sin(time * 5.3 + t * 2.9);
      for (let k = 0; k < LINKS; k++) {
        const i = (t * LINKS + k) * 3;
        rest.copy(this.tailRest[t]![k]!);
        rest.set(rest.x - pivot[0], rest.y - pivot[1], rest.z - pivot[2]).applyMatrix4(world[bone]!);
        if (k === 0 || !this.ready) {
          rest.toArray(at, i);
          rest.toArray(was, i);
          continue;
        }
        const keep = Math.exp(-1.7 * h);
        const push = 2.4 * gust * h * h;
        const hold = 1 - Math.exp(-(t === 0 ? 14 : 3) * h);
        for (const [a, force] of [[0, wind.x * push], [1, -GRAVITY * h * h], [2, wind.z * push]] as const) {
          const v = at[i + a]!;
          const next = v + (v - was[i + a]!) * keep + force;
          was[i + a] = v;
          at[i + a] = next + (rest.getComponent(a) - next) * hold;
        }
      }
      for (let pass = 0; pass < 3; pass++) {
        for (let k = 1; k < LINKS; k++) {
          const i = (t * LINKS + k) * 3;
          this.offBack(i, world);
          const j = i - 3;
          const [dx, dy, dz] = [at[i]! - at[j]!, at[i + 1]! - at[j + 1]!, at[i + 2]! - at[j + 2]!];
          const l = Math.hypot(dx, dy, dz) || 1;
          const f = (this.tailLong[t * LINKS + k]! - l) / l;
          const share = k === 1 ? 0 : 0.35;
          [dx, dy, dz].forEach((d, a) => {
            at[i + a]! += d * f * (1 - share);
            at[j + a]! -= d * f * share;
          });
          if (at[i + 1]! < 0.03) at[i + 1] = 0.03;
        }
      }
    }
  }

  /** Keeps a scarf or hat outside the body. */
  private offBack(i: number, world: readonly Matrix4[]) {
    const at = this.tail;
    const radius = this.rig.frame.chest * 0.92;
    p0.setFromMatrixPosition(world[BONE.spine]!);
    p1.setFromMatrixPosition(world[BONE.neck]!).sub(p0);
    rest.fromArray(at, i).sub(p0);
    rest.addScaledVector(p1, -clamp01(rest.dot(p1) / p1.lengthSq()));
    const d = rest.length();
    if (d >= radius || d < 1e-5) return;
    const k = (radius - d) / d;
    at[i]! += rest.x * k;
    at[i + 1]! += rest.y * k;
    at[i + 2]! += rest.z * k;
  }

  private tailBones(world: readonly Matrix4[]) {
    for (let t = 0; t < 2; t++) {
      world[t === 0 ? BONE.head : BONE.chest]!.decompose(held, base, scale);
      for (let k = 0; k < TAIL_LINKS; k++) {
        const i = (t * LINKS + k) * 3;
        p0.fromArray(this.tail, i);
        p1.fromArray(this.tail, i + 3).sub(p0).normalize();
        rest.copy(this.tailRest[t]![k + 1]!).sub(this.tailRest[t]![k]!).normalize().applyQuaternion(base);
        // Carry the parent's turn, then swing from where the link would hang to where it is.
        spin.setFromUnitVectors(rest, p1).multiply(base);
        (world[(t === 0 ? BONE.tailA : BONE.tailB) + k] as Matrix4).compose(p0, spin, ONE);
      }
    }
  }
}
