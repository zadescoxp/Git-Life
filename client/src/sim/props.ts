import RAPIER from '@dimforge/rapier3d-compat';
import { createRng } from '@commit-city/shared';
import { isGift, PROPS, TOYS, type PropInfo, type PropKind, type PropSpec } from '../toys/catalog';
import { effects } from './effects';
import { groups, LAYER } from './layers';

export type Vec = { x: number; y: number; z: number };
type Turn = { x: number; y: number; z: number; w: number };

export type Prop = {
  id: number;
  kind: PropKind;
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  scale: number;
  tint: string;
  mass: number;
  /** The last two physics steps, so the renderer can blend between them. */
  from: { p: Vec; q: Turn };
  to: { p: Vec; q: Turn };
  /** False once it has come to rest, so nothing has to redraw it. */
  moving: boolean;
  /** Speed going into this step, before anything it hit slowed it down. */
  speed: Vec;
  /** Spawned during play, so it can be tidied away again. */
  loose: boolean;
  age: number;
  thrownBy: string | null;
};

const MAX_LOOSE = 48;
/** How hard a knock splits a present, in metres a second. */
const BURST = 7.6;
const PAPER = ['#e0312f', '#ffc233', '#1f8f63', '#3a78e8', '#ff7fae'];

export class PropField {
  readonly list: Prop[] = [];
  /** Goes up when something is added or removed. */
  version = 0;
  private nextId = 1;
  private rng = createRng(1985);

  constructor(private world: RAPIER.World) {}

  add(spec: PropSpec, loose = false): Prop {
    const info: PropInfo = PROPS[spec.kind];
    const s = spec.scale ?? 1;
    const yaw = spec.yaw ?? 0;
    const ballistic = spec.kind === 'snowball';
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(spec.x, spec.y, spec.z)
        .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
        .setAngularDamping(info.spinDrag).setLinearDamping(0.05).setCcdEnabled(loose).setSleeping(!loose),
    );
    const { shape } = info;
    const desc = shape.type === 'box' ? RAPIER.ColliderDesc.cuboid(shape.hx * s, shape.hy * s, shape.hz * s)
      : shape.type === 'ball' ? RAPIER.ColliderDesc.ball(shape.r * s)
        : RAPIER.ColliderDesc.cylinder(shape.hy * s, shape.r * s);
    const mass = info.mass * s ** 2;
    const collider = this.world.createCollider(desc.setMass(mass).setFriction(info.friction).setRestitution(info.bounce).setCollisionGroups(this.layers(mass, ballistic)), body);
    const p = { x: spec.x, y: spec.y, z: spec.z };
    const q = body.rotation();
    const prop: Prop = {
      id: this.nextId++, kind: spec.kind, body, collider, scale: s, tint: spec.tint ?? '#ffffff', mass,
      from: { p: { ...p }, q: { ...q } }, to: { p: { ...p }, q: { ...q } },
      moving: loose, speed: { x: 0, y: 0, z: 0 }, loose, age: 0, thrownBy: null,
    };
    this.list.push(prop);
    this.version += 1;
    return prop;
  }

  /** Heavy things block you until you lean on them. Light ones just get kicked. */
  layers(mass: number, snowball = false) {
    const member = snowball ? LAYER.shot : LAYER.prop | (mass > 5.5 ? LAYER.heavy : 0);
    return groups(member, snowball ? LAYER.solid | LAYER.prop | LAYER.person | LAYER.shot : 0xffff);
  }

  remove(prop: Prop) {
    const i = this.list.indexOf(prop);
    if (i < 0) return;
    this.list.splice(i, 1);
    this.world.removeRigidBody(prop.body);
    this.version += 1;
  }

  byCollider(collider: RAPIER.Collider): Prop | undefined {
    return this.list.find((p) => p.collider.handle === collider.handle);
  }

  before() {
    for (const p of this.list) if (p.moving) p.speed = p.body.linvel();
  }

  /** Reads the new positions, then breaks whatever was hit hard enough to break. */
  after(dt: number, held: Prop | null) {
    const broken: Prop[] = [];
    let loose = 0;
    for (const p of this.list) {
      if (p.loose) loose += 1;
      p.from = p.to;
      if (p.body.isSleeping()) {
        p.moving = false;
        continue;
      }
      p.moving = true;
      p.age += dt;
      const t = p.body.translation();
      p.to = { p: { x: t.x, y: t.y, z: t.z }, q: p.body.rotation() };
      if (p === held) continue;
      const v = p.body.linvel();
      const knock = Math.hypot(v.x - p.speed.x, v.y - p.speed.y, v.z - p.speed.z);
      if (p.kind === 'snowball' ? knock > 1.2 || p.age > 5 : (isGift(p.kind) && knock > BURST) || t.y < -20) broken.push(p);
    }
    for (const p of broken) this.burst(p);
    if (loose > MAX_LOOSE) {
      const old = this.list.find((p) => p.loose && !p.moving && p !== held);
      if (old) this.remove(old);
    }
  }

  /** Snowballs go up in powder. Presents split open and something from 1989 falls out. */
  burst(prop: Prop) {
    const { x, y, z } = prop.to.p;
    const v = prop.speed;
    this.remove(prop);
    if (prop.kind === 'snowball') {
      effects.add({ kind: 'snow', x, y, z, dx: -v.x * 0.12, dy: 2, dz: -v.z * 0.12, count: 12 });
      return;
    }
    if (!isGift(prop.kind)) return;
    effects.add({ kind: 'confetti', x, y, z, dx: v.x * 0.2, dy: 5, dz: v.z * 0.2, count: 34, tint: prop.tint });
    const n = prop.scale > 0.95 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const toy = this.add({ kind: this.rng.pick(TOYS), x: x + (i - (n - 1) / 2) * 0.35, y: y + 0.25, z, yaw: this.rng.range(0, 6), tint: this.rng.pick(PAPER) }, true);
      toy.body.setLinvel({ x: v.x * 0.25 + this.rng.range(-1.5, 1.5), y: this.rng.range(4, 6), z: v.z * 0.25 + this.rng.range(-1.5, 1.5) }, true);
      toy.body.setAngvel({ x: this.rng.range(-7, 7), y: this.rng.range(-7, 7), z: this.rng.range(-7, 7) }, true);
    }
  }
}
