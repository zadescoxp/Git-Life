import RAPIER from '@dimforge/rapier3d-compat';
import { distanceToRoad, GANGWAY, indoors, keepAboard, PLACE, type PlayerState } from '@commit-city/shared';
import { angleDelta, LOCAL_ID, type PlayerStore } from '../state/players';
import { stickers } from '../state/stickers';
import type { WorldCollider } from '../theme/types';
import { isGift, PROP_NAMES, type PropSpec } from '../toys/catalog';
import type { Crowd, Person } from './crowd';
import { effects } from './effects';
import type { Intent } from './input';
import { groups, LAYER } from './layers';
import { PropField, type Prop, type Vec } from './props';
import { Ragdoll } from './ragdoll';

const STEP = 1 / 60;
/** Loose things fall at this rate. People fall faster, because floaty jumps feel bad. */
const GRAVITY = -15;
const BODY_GRAVITY = -22;
const WALK = 3.4;
const RUN = 7.4;
const JUMP = 7.6;
const RADIUS = 0.32;
const HALF_HEIGHT = 0.6;
/** Capsule centre above the feet. The skin width keeps the feet from sinking or floating. */
const CENTRE = RADIUS + HALF_HEIGHT;
const REACH = 1.9;
const THROW_SPEED = 19;
/** Seconds from the start of a throw to letting go. */
const RELEASE = 0.15;
/** Running into someone faster than this bowls them over. */
const TACKLE = 5.4;
const FLOP_MIN = 0.9;
/** Any more people on the floor than this and a slow laptop would feel it. */
const MAX_DOWN = 6;

type Folk = { body: RAPIER.RigidBody; collider: RAPIER.Collider; down: boolean; pushed: number };
export type Aim = { from: Vec; dir: Vec };

/**
 * Everything that moves by force: you, the passers-by, every present, toy and snowman. It takes
 * intent, returns a PlayerState, and never touches rendering.
 */
export class CityPhysics {
  readonly props: PropField;
  /** What you are carrying. */
  held: Prop | null = null;
  /** How far between the last two steps this frame falls. The renderer blends with it. */
  alpha = 0;
  aim: Aim = { from: { x: 0, y: 1.5, z: 0 }, dir: { x: 0, y: 0, z: -1 } };
  /** On the ship. The rails keep you there, and the gate keeps everybody else out. */
  aboard = false;
  private world: RAPIER.World;
  private body: RAPIER.RigidBody;
  private collider: RAPIER.Collider;
  private controller: RAPIER.KinematicCharacterController;
  private probe = new RAPIER.Ball(0.24);
  private accumulator = 0;
  private velocity = { x: 0, y: 0, z: 0 };
  private yaw: number;
  private grounded = true;
  private airTime = 0;
  private jumpHeld = false;
  private jumpBuffer = 0;
  private previous: Vec;
  private current: Vec;
  private folk = new Map<string, Folk>();
  private crowd: Crowd | null = null;
  private store: PlayerStore | null = null;
  private throwIn = -1;
  private flopping = false;

  private constructor(colliders: readonly WorldCollider[], spawn: PlayerState, props: readonly PropSpec[], private snow: number) {
    this.world = new RAPIER.World({ x: 0, y: GRAVITY, z: 0 });
    this.world.timestep = STEP;
    this.world.createCollider(
      new RAPIER.ColliderDesc(new RAPIER.HalfSpace({ x: 0, y: 1, z: 0 })).setFriction(snow > 0 ? 0.45 : 0.8).setCollisionGroups(groups(LAYER.solid | LAYER.camera, 0xffff)),
    );
    for (const c of colliders) {
      const half = c.height / 2;
      const desc = c.shape === 'box' ? RAPIER.ColliderDesc.cuboid(c.hx, half, c.hz) : RAPIER.ColliderDesc.cylinder(half, c.hx);
      const yaw = c.yaw ?? 0;
      desc
        .setTranslation(c.x, c.y + half, c.z)
        .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
        .setCollisionGroups(groups(LAYER.solid | (c.blocksCamera ? LAYER.camera : 0), 0xffff));
      this.world.createCollider(desc);
    }
    this.props = new PropField(this.world);
    for (const p of props) this.props.add(p);
    this.body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(spawn.x, spawn.y + CENTRE, spawn.z));
    this.collider = this.world.createCollider(RAPIER.ColliderDesc.capsule(HALF_HEIGHT, RADIUS).setCollisionGroups(groups(LAYER.player, LAYER.solid | LAYER.prop)), this.body);
    this.controller = this.world.createCharacterController(0.02);
    this.controller.enableAutostep(0.36, 0.2, false);
    this.controller.enableSnapToGround(0.3);
    this.controller.setMaxSlopeClimbAngle(0.9);
    this.controller.setApplyImpulsesToDynamicBodies(true);
    this.controller.setCharacterMass(85);
    this.yaw = spawn.yaw;
    this.previous = { x: spawn.x, y: spawn.y + CENTRE, z: spawn.z };
    this.current = { ...this.previous };
    this.world.step();
  }

  static async create(colliders: readonly WorldCollider[], spawn: PlayerState, props: readonly PropSpec[] = [], snow = 0) {
    await RAPIER.init();
    return new CityPhysics(colliders, spawn, props, snow);
  }

  /** Gives the physics everyone else, so they can be bumped into and knocked over. */
  connect(store: PlayerStore, crowd: Crowd) {
    this.store = store;
    this.crowd = crowd;
  }

  teleport(x: number, z: number, yaw = this.yaw, y = 0) {
    this.current = { x, y: y + CENTRE + 0.02, z };
    this.previous = { ...this.current };
    this.velocity = { x: 0, y: 0, z: 0 };
    this.yaw = yaw;
    this.body.setTranslation(this.current, true);
  }

  /** Puts down what you hold and gets up off the floor, ready to take a seat. */
  settle() {
    this.drop();
    this.throwIn = -1;
    this.velocity = { x: 0, y: 0, z: 0 };
  }

  get flopped() {
    return this.flopping;
  }

  isDown(id: string) {
    return id === LOCAL_ID ? this.flopping : this.folk.get(id)?.down ?? false;
  }

  /** Runs as many fixed steps as `dt` covers, then blends between the last two for smooth motion. */
  update(dt: number, intent: Intent, lookYaw: number): PlayerState {
    if (intent.jump && !this.jumpHeld) this.jumpBuffer = 0.14;
    this.jumpHeld = intent.jump;
    this.act(intent);
    this.syncFolk();
    this.accumulator = Math.min(this.accumulator + dt, STEP * 6);
    while (this.accumulator >= STEP) {
      this.accumulator -= STEP;
      this.previous = { ...this.current };
      this.fixedStep(intent, lookYaw);
    }
    const t = (this.alpha = this.accumulator / STEP);
    const mix = (a: number, b: number) => a + (b - a) * t;
    return {
      x: mix(this.previous.x, this.current.x),
      y: mix(this.previous.y, this.current.y) - CENTRE - 0.02,
      z: mix(this.previous.z, this.current.z),
      yaw: this.yaw,
      speed: this.flopping ? 0 : Math.hypot(this.velocity.x, this.velocity.z),
      grounded: this.flopping || this.grounded,
    };
  }

  private act(intent: Intent) {
    const me = this.crowd?.people.get(LOCAL_ID);
    if (intent.flop) {
      if (this.flopping) this.getUp();
      else if (me) this.flop(me, { x: Math.sin(this.yaw) * 2.2, y: 2.6, z: Math.cos(this.yaw) * 2.2 });
    }
    if (this.flopping) return;
    if (intent.grab) {
      if (this.held) this.drop();
      else this.held = this.reachable();
      if (this.held) this.held.collider.setCollisionGroups(groups(LAYER.held, LAYER.solid | LAYER.prop | LAYER.person));
    }
    // No snow indoors, and nobody throws at the tables with empty hands.
    if (intent.throw && this.throwIn < 0 && (this.held || !indoors(this.current.x, this.current.z))) {
      this.throwIn = RELEASE;
      if (me) me.motion.throwing = 0;
      const d = this.aim.dir;
      this.yaw = Math.atan2(d.x, d.z);
    }
    if (intent.stick) {
      if (me) me.motion.slapping = 0;
      this.stick();
    }
  }

  /** The nearest thing in front of you that you could pick up. */
  reachable(): Prop | null {
    const [fx, fz] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    let best: Prop | null = null;
    let bestScore = Infinity;
    for (const p of this.props.list) {
      const dx = p.to.p.x - this.current.x;
      const dz = p.to.p.z - this.current.z;
      const d = Math.hypot(dx, dz);
      if (d > REACH || p.mass > 20 || p.kind === 'snowball' || p.to.p.y - this.current.y > 1.1) continue;
      const facing = (dx * fx + dz * fz) / (d || 1);
      if (facing < 0.25 && d > 0.7) continue;
      const score = d - facing * 0.6 - p.to.p.y * 0.2;
      if (score < bestScore) [best, bestScore] = [p, score];
    }
    return best;
  }

  /** What E would do right now, in words. */
  hint(): string | null {
    if (this.flopping) return null;
    if (this.held) return isGift(this.held.kind) ? 'Click to throw it. Throw it hard and it opens' : 'Click to throw it';
    const p = this.reachable();
    return p ? `Pick up the ${PROP_NAMES[p.kind]}` : null;
  }

  private drop() {
    const p = this.held;
    this.held = null;
    p?.collider.setCollisionGroups(this.props.layers(p.mass));
  }

  /** A throw that lands where the middle of the screen points, gravity included. */
  private launch() {
    const { from, dir } = this.aim;
    const ray = new RAPIER.Ray(from, dir);
    const hit = this.world.castRay(ray, 45, true, undefined, groups(LAYER.probe | LAYER.player, LAYER.solid | LAYER.prop | LAYER.person), this.collider);
    const far = Math.max(3, hit?.timeOfImpact ?? 45);
    const target = { x: from.x + dir.x * far, y: from.y + dir.y * far, z: from.z + dir.z * far };
    let p = this.held;
    if (p) this.drop();
    else {
      const side = { x: -Math.cos(this.yaw) * 0.3, z: Math.sin(this.yaw) * 0.3 };
      p = this.props.add({
        kind: 'snowball', x: this.current.x + side.x + Math.sin(this.yaw) * 0.35, y: this.current.y + 0.75, z: this.current.z + side.z + Math.cos(this.yaw) * 0.35,
      }, true);
    }
    p.thrownBy = LOCAL_ID;
    p.age = 0;
    const speed = p.kind === 'snowball' ? THROW_SPEED : Math.max(8, 17 - p.mass * 0.42);
    p.body.setLinvel(lob(p.body.translation(), target, speed), true);
    p.body.setAngvel({ x: dir.z * 6, y: 2, z: -dir.x * 6 }, true);
  }

  /** Passers-by use this to get their own back. */
  throwAt(by: string, from: Vec, target: Vec) {
    const p = this.props.add({ kind: 'snowball', ...from }, true);
    p.thrownBy = by;
    p.body.setLinvel(lob(from, target, THROW_SPEED * 0.8), true);
  }

  private stick() {
    const from = { x: this.current.x, y: this.current.y + 0.45, z: this.current.z };
    const d = this.aim.dir;
    const flat = Math.hypot(d.x, d.z) || 1;
    const dir = { x: d.x / flat, y: Math.max(-0.8, Math.min(0.5, d.y / flat)), z: d.z / flat };
    const l = Math.hypot(dir.x, dir.y, dir.z);
    const ray = new RAPIER.Ray(from, { x: dir.x / l, y: dir.y / l, z: dir.z / l });
    this.yaw = Math.atan2(d.x, d.z);
    const hit = this.world.castRayAndGetNormal(ray, 2.6, true, undefined, groups(LAYER.probe, LAYER.solid | LAYER.prop));
    if (!hit) return;
    const at = ray.pointAt(hit.timeOfImpact);
    const prop = this.props.byCollider(hit.collider);
    stickers.slap({ x: at.x, y: at.y, z: at.z, nx: hit.normal.x, ny: hit.normal.y, nz: hit.normal.z }, prop ? { id: prop.id, p: prop.to.p, q: prop.to.q } : null);
  }

  /** Go limp. Your body carries on with the speed it had. */
  private flop(me: Person, extra: Vec) {
    this.drop();
    this.throwIn = -1;
    this.flopping = true;
    const v = { x: this.velocity.x, y: Math.max(this.velocity.y, 0), z: this.velocity.z };
    me.ragdoll = new Ragdoll(this.world, me.pose.rig, me.pose.world, v, groups(LAYER.ragdoll, LAYER.solid | LAYER.prop));
    me.ragdoll.push(extra.x, extra.y, extra.z);
    this.body.setEnabled(false);
  }

  private getUp() {
    const me = this.crowd?.people.get(LOCAL_ID);
    if (!me?.ragdoll || me.ragdoll.age < FLOP_MIN) return;
    const at = this.standing(me.ragdoll.hips);
    me.releaseRagdoll();
    this.flopping = false;
    this.body.setEnabled(true);
    this.teleport(at.x, at.z, this.yaw, at.y);
  }

  /** The floor under a point. */
  private standing(p: Vec): Vec {
    const ray = new RAPIER.Ray({ x: p.x, y: p.y + 0.4, z: p.z }, { x: 0, y: -1, z: 0 });
    const hit = this.world.castRay(ray, 6, true, undefined, groups(LAYER.probe, LAYER.solid));
    return { x: p.x, y: hit ? Math.max(0, p.y + 0.4 - hit.timeOfImpact) : 0, z: p.z };
  }

  private syncFolk() {
    if (!this.store || !this.crowd) return;
    for (const [id, { state }] of this.store.entries) {
      if (id === LOCAL_ID) continue;
      let f = this.folk.get(id);
      if (!f) {
        const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(state.x, state.y + CENTRE, state.z));
        const collider = this.world.createCollider(RAPIER.ColliderDesc.capsule(HALF_HEIGHT, RADIUS).setCollisionGroups(groups(LAYER.person, LAYER.prop | LAYER.shot | LAYER.held | LAYER.player | LAYER.probe)), body);
        this.folk.set(id, (f = { body, collider, down: false, pushed: 0 }));
      }
      if (!f.down) f.body.setNextKinematicTranslation({ x: state.x, y: state.y + CENTRE, z: state.z });
    }
    for (const [id, f] of this.folk) {
      if (this.store.entries.has(id)) continue;
      this.world.removeRigidBody(f.body);
      this.folk.delete(id);
    }
  }

  /** Knocks a neighbour over. */
  knock(id: string, push: Vec) {
    const f = this.folk.get(id);
    const person = this.crowd?.people.get(id);
    const entry = this.store?.entries.get(id);
    if (!f || !person || !entry || f.down || entry.state.seat !== undefined) return;
    if ([...this.folk.values()].filter((o) => o.down).length >= MAX_DOWN) return;
    f.down = true;
    f.body.setEnabled(false);
    const { state } = entry;
    person.ragdoll = new Ragdoll(this.world, person.pose.rig, person.pose.world, { x: Math.sin(state.yaw) * state.speed, y: 0, z: Math.cos(state.yaw) * state.speed }, groups(LAYER.ragdoll, LAYER.solid | LAYER.prop));
    person.ragdoll.push(push.x, push.y, push.z);
  }

  private fixedStep(intent: Intent, lookYaw: number) {
    if (this.throwIn >= 0) {
      this.throwIn -= STEP;
      if (this.throwIn < 0) this.launch();
    }
    if (!this.flopping) this.walk(intent, lookYaw);
    if (this.held) this.carry(this.held);
    this.props.before();
    this.world.step();
    this.props.after(STEP, this.held);
    if (this.held && !this.props.list.includes(this.held)) this.held = null;
    this.hits();
    this.ragdolls();
  }

  private walk(intent: Intent, lookYaw: number) {
    const length = Math.hypot(intent.forward, intent.strafe);
    const heavy = this.held ? Math.max(0.55, 1 - this.held.mass * 0.022) : 1;
    const speed = length > 0 ? (intent.run ? RUN : WALK) * heavy : 0;
    const f = length > 0 ? intent.forward / length : 0;
    const s = length > 0 ? intent.strafe / length : 0;
    // Looking along +Z, your right hand is towards -X.
    const wantX = (Math.sin(lookYaw) * f - Math.cos(lookYaw) * s) * speed;
    const wantZ = (Math.cos(lookYaw) * f + Math.sin(lookYaw) * s) * speed;
    const grip = 1 - Math.exp(-this.gripAt(length > 0) * STEP);
    this.velocity.x += (wantX - this.velocity.x) * grip;
    this.velocity.z += (wantZ - this.velocity.z) * grip;
    if (length > 0) this.yaw += angleDelta(this.yaw, Math.atan2(wantX, wantZ)) * (1 - Math.exp(-12 * STEP));

    this.velocity.y = this.grounded && this.velocity.y <= 0 ? -1 : Math.max(this.velocity.y + BODY_GRAVITY * STEP, -30);
    this.jumpBuffer -= STEP;
    if (this.jumpBuffer > 0 && this.airTime < 0.12) {
      this.velocity.y = JUMP;
      this.jumpBuffer = 0;
      this.airTime = 1;
    }

    this.controller.computeColliderMovement(
      this.collider,
      { x: this.velocity.x * STEP, y: this.velocity.y * STEP, z: this.velocity.z * STEP },
      undefined,
      groups(LAYER.player, LAYER.solid | LAYER.heavy | LAYER.person),
      // People already down don't block, and neither does what you're holding.
      (c) => c.handle !== this.held?.collider.handle,
    );
    this.bump();
    const move = this.controller.computedMovement();
    const next = { x: this.current.x + move.x, y: this.current.y + move.y, z: this.current.z + move.z };

    if (this.aboard) Object.assign(next, keepAboard(next.x, next.z));
    else {
      const r = Math.hypot(next.x, next.z);
      if (r > PLACE.edge) {
        next.x *= PLACE.edge / r;
        next.z *= PLACE.edge / r;
      }
      // Jumping on the railing doesn't get you over it.
      next.z = Math.max(next.z, GANGWAY.gate + 0.4);
    }
    const wasGrounded = this.grounded;
    this.grounded = this.controller.computedGrounded() && this.velocity.y <= 0;
    if (this.grounded && !wasGrounded && this.velocity.y < -5 && this.snow > 0) {
      effects.add({ kind: 'snow', x: next.x, y: next.y - CENTRE + 0.05, z: next.z, dx: this.velocity.x * 0.2, dy: 1.6, dz: this.velocity.z * 0.2, count: 9 });
    }
    this.airTime = this.grounded ? 0 : this.airTime + STEP;
    // Walking into a wall should look like walking into a wall, not running on the spot.
    if (length > 0) {
      const actualX = (next.x - this.current.x) / STEP;
      const actualZ = (next.z - this.current.z) / STEP;
      if (Math.hypot(actualX, actualZ) < Math.hypot(this.velocity.x, this.velocity.z) * 0.8) {
        this.velocity.x = actualX;
        this.velocity.z = actualZ;
      }
    }
    if (this.velocity.y > 0 && move.y < this.velocity.y * STEP * 0.5) this.velocity.y = 0;
    this.current = next;
    this.body.setNextKinematicTranslation(next);
  }

  /** How quickly your feet can change your speed. Packed snow on the roads is slippery. */
  private gripAt(pushing: boolean): number {
    if (!this.grounded) return 2.2;
    const { x, z } = this.current;
    const road = this.snow > 0 && !indoors(x, z) && distanceToRoad(x, z) < 0.2;
    if (road) return pushing ? 5.5 : 3.6;
    return pushing ? 10 : 11;
  }

  private bump() {
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    if (speed < TACKLE) return;
    for (let i = 0; i < this.controller.numComputedCollisions(); i++) {
      const c = this.controller.computedCollision(i)?.collider;
      if (!c) continue;
      for (const [id, f] of this.folk) {
        if (f.collider.handle !== c.handle) continue;
        this.knock(id, { x: this.velocity.x * 0.8, y: 2.4, z: this.velocity.z * 0.8 });
        this.velocity.x *= 0.55;
        this.velocity.z *= 0.55;
      }
    }
  }

  /** Pulls what you hold towards your arms, so it still has weight and still bumps into things. */
  private carry(p: Prop) {
    const t = p.body.translation();
    const size = p.collider.halfExtents()?.z ?? 0.25;
    const out = 0.46 + size;
    const x = this.current.x + Math.sin(this.yaw) * out - t.x;
    const y = this.current.y + 0.32 - t.y;
    const z = this.current.z + Math.cos(this.yaw) * out - t.z;
    if (Math.hypot(x, y, z) > 2.6) {
      this.drop();
      return;
    }
    const k = 16;
    p.body.setLinvel({ x: x * k + this.velocity.x * 0.6, y: y * k, z: z * k + this.velocity.z * 0.6 }, true);
    const q = p.body.rotation();
    // Turn it upright and to face the way you face.
    const [hy, hw] = [Math.sin(this.yaw / 2), Math.cos(this.yaw / 2)];
    const e = { x: hw * -q.x + hy * -q.z, y: hy * q.w - hw * q.y, z: -hw * q.z + hy * q.x, w: hw * q.w + hy * q.y };
    const sign = e.w < 0 ? -20 : 20;
    p.body.setAngvel({ x: e.x * sign, y: e.y * sign, z: e.z * sign }, true);
  }

  /** Flying things that reached a person this step. */
  private hits() {
    if (!this.store) return;
    for (const p of [...this.props.list]) {
      if (!p.moving || p === this.held) continue;
      const v = p.speed;
      const speed = Math.hypot(v.x, v.y, v.z);
      const snowball = p.kind === 'snowball';
      if (speed < (snowball ? 6 : 5.5) || (!snowball && p.age > 3)) continue;
      const reach = RADIUS + (snowball ? 0.26 : 0.55);
      for (const [id, { state }] of this.store.entries) {
        if (id === p.thrownBy || this.isDown(id) || state.seat !== undefined) continue;
        const { x, y, z } = p.to.p;
        if (y < state.y || y > state.y + 2.1 || Math.hypot(x - state.x, z - state.z) > reach) continue;
        const k = Math.min(0.85, snowball ? 0.24 : 0.1 + p.mass * 0.09);
        if (id === LOCAL_ID) {
          this.velocity.x += v.x * k;
          this.velocity.z += v.z * k;
        } else this.knock(id, { x: v.x * k, y: 1.6, z: v.z * k });
        if (snowball) this.props.burst(p);
        break;
      }
    }
  }

  private ragdolls() {
    if (!this.crowd || !this.store) return;
    for (const [id, person] of this.crowd.people) {
      const doll = person.ragdoll;
      if (!doll) continue;
      doll.record(STEP);
      const h = doll.hips;
      const settled = doll.age > 1.6 && (doll.speed < 0.25 || doll.age > 6);
      if (id === LOCAL_ID) {
        this.current = { x: h.x, y: Math.max(h.y - 0.1, CENTRE * 0.6) + 0.02, z: h.z };
        this.velocity = { x: 0, y: 0, z: 0 };
        continue;
      }
      const f = this.folk.get(id);
      const entry = this.store.entries.get(id);
      if (!f || !entry || !settled) continue;
      const at = this.standing(h);
      Object.assign(entry.state, at, { speed: 0, grounded: true });
      Object.assign(entry.target, entry.state);
      person.releaseRagdoll();
      f.down = false;
      f.body.setEnabled(true);
      f.body.setTranslation({ x: at.x, y: at.y + CENTRE, z: at.z }, true);
    }
  }

  /** How far the camera can back away from `from` before it would enter a wall. */
  clearDistance(from: Vec, dir: Vec, wanted: number): number {
    const hit = this.world.castShape(from, { x: 0, y: 0, z: 0, w: 1 }, dir, this.probe, 0, wanted, true, undefined, groups(LAYER.probe, LAYER.camera));
    return hit ? Math.max(0.4, hit.time_of_impact) : wanted;
  }

  dispose() {
    this.world.free();
  }
}

/** Launch velocity that passes through `target` at about this speed. */
function lob(from: Vec, target: Vec, speed: number): Vec {
  const [x, y, z] = [target.x - from.x, target.y - from.y, target.z - from.z];
  const t = Math.max(0.05, Math.hypot(x, y, z) / speed);
  return { x: x / t, y: y / t - 0.5 * GRAVITY * Math.min(t, 1.6), z: z / t };
}
