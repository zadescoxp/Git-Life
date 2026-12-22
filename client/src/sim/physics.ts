import RAPIER from '@dimforge/rapier3d-compat';
import { CITY, type PlayerState } from '@commit-city/shared';
import { angleDelta } from '../state/players';
import type { WorldCollider } from '../theme/types';
import type { Intent } from './input';

const STEP = 1 / 60;
const GRAVITY = -22;
const WALK = 3.4;
const RUN = 7.4;
const JUMP = 7.6;
const RADIUS = 0.32;
const HALF_HEIGHT = 0.52;
/** Capsule centre above the feet. The skin width keeps the feet from sinking or floating. */
const CENTRE = RADIUS + HALF_HEIGHT;

const SOLID = 1;
const CAMERA_BLOCKER = 2;
const groups = (member: number, filter: number) => ((member << 16) | filter) >>> 0;

/** The local player's physics. It takes intent, returns a PlayerState, and never touches rendering. */
export class PlayerPhysics {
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
  private previous: { x: number; y: number; z: number };
  private current: { x: number; y: number; z: number };

  private constructor(colliders: readonly WorldCollider[], spawn: PlayerState) {
    this.world = new RAPIER.World({ x: 0, y: 0, z: 0 });
    this.world.timestep = STEP;
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(400, 1, 400).setTranslation(0, -1, 0).setCollisionGroups(groups(SOLID | CAMERA_BLOCKER, 0xffff)),
    );
    for (const c of colliders) {
      const half = c.height / 2;
      const desc = c.shape === 'box' ? RAPIER.ColliderDesc.cuboid(c.hx, half, c.hz) : RAPIER.ColliderDesc.cylinder(half, c.hx);
      const yaw = c.yaw ?? 0;
      desc
        .setTranslation(c.x, c.y + half, c.z)
        .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
        .setCollisionGroups(groups(SOLID | (c.blocksCamera ? CAMERA_BLOCKER : 0), 0xffff));
      this.world.createCollider(desc);
    }
    this.body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(spawn.x, spawn.y + CENTRE, spawn.z));
    this.collider = this.world.createCollider(RAPIER.ColliderDesc.capsule(HALF_HEIGHT, RADIUS).setCollisionGroups(groups(4, SOLID)), this.body);
    this.controller = this.world.createCharacterController(0.02);
    this.controller.enableAutostep(0.36, 0.2, false);
    this.controller.enableSnapToGround(0.3);
    this.controller.setMaxSlopeClimbAngle(0.9);
    this.yaw = spawn.yaw;
    this.previous = { x: spawn.x, y: spawn.y + CENTRE, z: spawn.z };
    this.current = { ...this.previous };
    this.world.step();
  }

  static async create(colliders: readonly WorldCollider[], spawn: PlayerState) {
    await RAPIER.init();
    return new PlayerPhysics(colliders, spawn);
  }

  teleport(x: number, z: number, yaw = this.yaw, y = 0) {
    this.current = { x, y: y + CENTRE + 0.02, z };
    this.previous = { ...this.current };
    this.velocity = { x: 0, y: 0, z: 0 };
    this.yaw = yaw;
    this.body.setTranslation(this.current, true);
  }

  /** Runs as many fixed steps as `dt` covers, then blends between the last two for smooth motion. */
  update(dt: number, intent: Intent, lookYaw: number): PlayerState {
    if (intent.jump && !this.jumpHeld) this.jumpBuffer = 0.14;
    this.jumpHeld = intent.jump;
    this.accumulator = Math.min(this.accumulator + dt, STEP * 6);
    while (this.accumulator >= STEP) {
      this.accumulator -= STEP;
      this.previous = { ...this.current };
      this.fixedStep(intent, lookYaw);
    }
    const t = this.accumulator / STEP;
    const mix = (a: number, b: number) => a + (b - a) * t;
    return {
      x: mix(this.previous.x, this.current.x),
      y: mix(this.previous.y, this.current.y) - CENTRE - 0.02,
      z: mix(this.previous.z, this.current.z),
      yaw: this.yaw,
      speed: Math.hypot(this.velocity.x, this.velocity.z),
      grounded: this.grounded,
    };
  }

  private fixedStep(intent: Intent, lookYaw: number) {
    const length = Math.hypot(intent.forward, intent.strafe);
    const speed = length > 0 ? (intent.run ? RUN : WALK) : 0;
    const f = length > 0 ? intent.forward / length : 0;
    const s = length > 0 ? intent.strafe / length : 0;
    // Looking along +Z, your right hand is towards -X.
    const wantX = (Math.sin(lookYaw) * f - Math.cos(lookYaw) * s) * speed;
    const wantZ = (Math.cos(lookYaw) * f + Math.sin(lookYaw) * s) * speed;
    const grip = 1 - Math.exp(-(this.grounded ? (length > 0 ? 11 : 14) : 3) * STEP);
    this.velocity.x += (wantX - this.velocity.x) * grip;
    this.velocity.z += (wantZ - this.velocity.z) * grip;
    if (length > 0) this.yaw += angleDelta(this.yaw, Math.atan2(wantX, wantZ)) * (1 - Math.exp(-12 * STEP));

    this.velocity.y = this.grounded && this.velocity.y <= 0 ? -1 : Math.max(this.velocity.y + GRAVITY * STEP, -30);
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
      groups(4, SOLID),
    );
    const move = this.controller.computedMovement();
    const next = { x: this.current.x + move.x, y: this.current.y + move.y, z: this.current.z + move.z };

    const r = Math.hypot(next.x, next.z);
    if (r > CITY.edgeRadius) {
      next.x *= CITY.edgeRadius / r;
      next.z *= CITY.edgeRadius / r;
    }
    this.grounded = this.controller.computedGrounded() && this.velocity.y <= 0;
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
    this.world.step();
  }

  /** How far the camera can back away from `from` before it would enter a wall. */
  clearDistance(from: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }, wanted: number): number {
    const hit = this.world.castShape(from, { x: 0, y: 0, z: 0, w: 1 }, dir, this.probe, 0, wanted, true, undefined, groups(8, CAMERA_BLOCKER));
    return hit ? Math.max(0.4, hit.time_of_impact) : wanted;
  }

  dispose() {
    this.world.free();
  }
}
