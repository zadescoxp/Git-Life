import { CABINETS, doorOf, machineSpot, MACHINES, POKER_TABLES, pokerSpot, seatSpot, STOOL_HEIGHT, TABLES, wayTo, type CharacterId, type PlayerState, type Spot } from '@commit-city/shared';
import { angleDelta, type PlayerStore } from '../state/players';
import { onLive, useLive, type Seat } from '../state/live';

type Sitter = { id: string; name: string; character: CharacterId; bot: boolean; spot: Spot };
/** A computer player on the way to a seat, or on the way out. */
type Walk = { points: { x: number; z: number }[]; seat: Spot | null };

const PACE = 3;

export const spotOf = (seat: Seat): Spot =>
  seat.kind === 'poker' ? pokerSpot(POKER_TABLES.find((t) => t.id === seat.table)!, seat.seat)
  : seat.kind === 'machine' ? machineSpot(MACHINES[seat.machine]!)
  : seat.kind === 'arcade' ? machineSpot(CABINETS[seat.cabinet]!) : seatSpot(TABLES.find((t) => t.id === seat.table)!, seat.seat);
/** A step back from a seat, where you stand after getting up. */
export const behind = (s: Spot, far = 0.85) => ({ x: s.x - Math.sin(s.yaw) * far, z: s.z - Math.cos(s.yaw) * far });

/** Puts everyone the server knows about into the world: walking about, or on the seat they hold. */
export class Presence {
  private walks = new Map<string, Walk>();
  private known = new Set<string>();
  private stale = true;
  private settled = false;

  constructor(private readonly store: PlayerStore) {
    useLive.subscribe((now, before) => {
      if (now.people !== before.people || now.tables !== before.tables || now.poker !== before.poker || now.machines !== before.machines || now.cabinets !== before.cabinets || now.status !== before.status) this.stale = true;
      if (now.status !== before.status && now.status !== 'on') this.settled = false;
    });
    onLive((m) => {
      if (m.t !== 'moves') return;
      for (const [id, x, y, z, yaw, speed, grounded] of m.list) if (id !== useLive.getState().me) store.receive(id, { x, y, z, yaw, speed, grounded: grounded === 1 });
    });
  }

  update(dt: number) {
    if (this.stale) this.sync();
    for (const [id, walk] of this.walks) this.step(id, walk, dt);
  }

  private sync() {
    this.stale = false;
    const { me, people, tables, poker, machines, cabinets, status } = useLive.getState();
    const seated = new Map<string, Sitter>();
    if (status === 'on') {
      for (const t of TABLES) tables[t.id]?.seats.forEach((s, i) => s && seated.set(s.id, { ...s, spot: seatSpot(t, i) }));
      for (const t of POKER_TABLES) poker[t.id]?.seats.forEach((s, i) => s && seated.set(s.id, { ...s, spot: pokerSpot(t, i) }));
      for (const m of Object.values(machines)) if (m.player) seated.set(m.player.id, { ...m.player, spot: machineSpot(MACHINES[m.id]!) });
      for (const c of Object.values(cabinets)) if (c.player) seated.set(c.player.id, { ...c.player, spot: machineSpot(CABINETS[c.id]!) });
    }
    if (me) seated.delete(me);
    const present = new Set<string>();

    for (const [id, s] of seated) {
      present.add(id);
      const state: PlayerState = { ...s.spot, y: 0, speed: 0, grounded: true, seat: STOOL_HEIGHT };
      if (!this.store.entries.has(id)) {
        const late = s.bot && this.settled;
        this.store.join({ id, username: s.name, character: s.character, bot: s.bot }, late ? { ...doorOf(s.spot).inside, y: 0, yaw: Math.PI, speed: PACE, grounded: true } : state);
        if (late) this.walks.set(id, { points: wayTo(s.spot), seat: s.spot });
      } else if (!this.walks.has(id)) this.store.receive(id, state);
    }
    for (const p of Object.values(people)) {
      if (seated.has(p.id) || p.id === me || status !== 'on') continue;
      present.add(p.id);
      const entry = this.store.entries.get(p.id);
      if (!entry) this.store.join({ id: p.id, username: p.name, character: p.character, bot: p.bot }, p.at);
      else {
        entry.profile.character = p.character;
        if (entry.target.seat !== undefined) this.store.receive(p.id, { ...entry.target, ...behind(entry.target), seat: undefined });
      }
    }
    for (const id of this.known) {
      if (present.has(id)) continue;
      const entry = this.store.entries.get(id);
      // Computer players walk out. People who close the page are simply gone.
      if (entry?.profile.bot && status === 'on') {
        if (this.walks.get(id)?.seat !== null) this.walks.set(id, { points: [...wayTo(entry.state).reverse(), doorOf(entry.state).outside], seat: null });
      } else {
        this.walks.delete(id);
        this.store.leave(id);
      }
    }
    this.known = present;
    if (status === 'on') this.settled = true;
  }

  private step(id: string, walk: Walk, dt: number) {
    const entry = this.store.entries.get(id);
    const next = walk.points[0];
    if (!entry || !next) {
      this.walks.delete(id);
      if (!entry) return;
      if (walk.seat) this.store.receive(id, { ...walk.seat, y: 0, speed: 0, grounded: true, seat: STOOL_HEIGHT });
      else this.store.leave(id);
      return;
    }
    const { target } = entry;
    const [dx, dz] = [next.x - target.x, next.z - target.z];
    const d = Math.hypot(dx, dz);
    if (d < 0.25) {
      walk.points.shift();
      return;
    }
    const go = Math.min(d, PACE * dt);
    this.store.receive(id, {
      x: target.x + (dx / d) * go, y: 0, z: target.z + (dz / d) * go, speed: PACE, grounded: true,
      yaw: target.yaw + angleDelta(target.yaw, Math.atan2(dx, dz)) * (1 - Math.exp(-7 * dt)),
    });
  }
}
