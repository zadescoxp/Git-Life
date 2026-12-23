import { CABINETS, CASINO, GAME_NAMES, GANGWAY, indoors, MACHINES, placeName, POKER_TABLES, TABLE, TABLES, STOOL_HEIGHT, type ClientMessage, type PlayerState } from '@commit-city/shared';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { MathUtils, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { REEL } from '../casino/reels';
import { cityUniforms } from '../gfx/uniforms';
import type { Passersby } from '../mock/passersby';
import { connection } from '../net/connection';
import { behind, spotOf, type Presence } from '../net/presence';
import { doors } from '../sim/doors';
import { input, type Intent } from '../sim/input';
import type { CityPhysics } from '../sim/physics';
import { useLive, type Seat } from '../state/live';
import { SCREEN_AT } from '../world/arcade';
import { angleDelta, LOCAL_ID, players } from '../state/players';
import { stickers } from '../state/stickers';
import { useUi } from '../state/ui';
import { FRAME } from './order';

const STILL: Intent = { forward: 0, strafe: 0, run: false, jump: false };
const SIT_REACH = 1.7;

/** Steps the world, then places the camera. Nothing here draws. */
export function Game({ physics, passersby, presence }: { physics: CityPhysics; passersby: Passersby; presence: Presence }) {
  const canvas = useThree((s) => s.gl.domElement);
  useEffect(() => input.attach(canvas), [canvas]);
  const slow = useRef(0);

  // Leaving the start screen is when you arrive, as far as everyone else can tell.
  useEffect(() => {
    const go = () => useUi.getState().started && connection.open(useUi.getState().character);
    go();
    return useUi.subscribe((now, before) => {
      if (now.started !== before.started) go();
      if (now.character !== before.character) connection.wear(now.character);
    });
  }, []);
  // The server decides who sits where. Getting up puts you a step behind the stool.
  useEffect(() => useLive.subscribe(({ seat }, before) => {
    if (seat === before.seat) return;
    if (seat) physics.settle();
    const spot = spotOf((seat ?? before.seat)!);
    const at = seat ? spot : behind(spot);
    physics.teleport(at.x, at.z, spot.yaw);
    input.look.yaw = spot.yaw;
  }), [physics]);

  // So does the server decide who is on the ship.
  useEffect(() => useLive.subscribe(({ aboard }, before) => {
    if (aboard === before.aboard) return;
    physics.settle();
    physics.aboard = aboard;
    const [at, yaw] = aboard ? [GANGWAY.deck, Math.PI] : [GANGWAY.quay, 0];
    physics.teleport(at.x, at.z, yaw);
    input.look.yaw = yaw;
  }), [physics]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    cityUniforms.uTime.value += dt;
    const { character, started } = useUi.getState();
    players.entries.get(LOCAL_ID)!.profile.character = character;
    const { seat, offer } = useLive.getState();
    const intent = input.read();
    if (seat) {
      if (intent.grab) connection.send({ t: 'leave' });
      physics.update(dt, STILL, input.look.yaw);
      players.set(LOCAL_ID, { ...spotOf(seat), y: 0, speed: 0, grounded: true, seat: STOOL_HEIGHT });
    } else {
      if (intent.grab && useLive.getState().asking) {
        intent.grab = false;
        useLive.setState({ asking: null });
      } else if (intent.grab && offer && !physics.held && !physics.flopped) {
        intent.grab = false;
        if (offer.gate) useLive.setState({ asking: offer.gate });
        else connection.send(take(offer.seat));
      }
      const me = physics.update(dt, intent, input.look.yaw);
      players.set(LOCAL_ID, me);
      if (started) connection.move(me);
    }
    passersby.update(dt);
    presence.update(dt);
    players.ease(dt, LOCAL_ID);
    doors.update(dt);

    slow.current -= dt;
    if (slow.current <= 0) {
      slow.current = 0.2;
      const me = players.entries.get(LOCAL_ID)!.state;
      useUi.getState().setPlace(placeName(me.x, me.z));
      const next = seat || physics.flopped ? null : gateBy(me) ?? nearestSeat(me);
      // Every seat at a table has the same label, so compare the seats themselves.
      const offer = useLive.getState().offer;
      if (next?.label !== offer?.label || JSON.stringify(next?.seat) !== JSON.stringify(offer?.seat)) useLive.setState({ offer: next, ...(next?.gate ? {} : { asking: null }) });
      useUi.getState().setHands(seat ? null : next && !physics.held ? next.label : physics.hint(), stickers.next);
    }
  }, FRAME.simulate);

  useTheCamera(physics);
  return null;
}

type Offer = ReturnType<typeof useLive.getState>['offer'];
const take = (seat: Seat): ClientMessage =>
  seat.kind === 'machine' ? { t: 'machine', machine: seat.machine } : seat.kind === 'arcade' ? { t: 'cabinet', cabinet: seat.cabinet } : { t: 'sit', table: seat.table, seat: seat.seat };

/** The ship's gate, when you are standing at it. */
function gateBy(me: PlayerState): Offer {
  const { aboard, status } = useLive.getState();
  const at = aboard ? GANGWAY.deck : GANGWAY.quay;
  if (status !== 'on' || Math.hypot(me.x - at.x, me.z - at.z) > 2.2) return null;
  return aboard ? { gate: 'ashore', label: 'Go ashore' } : { gate: 'board', label: `Board the ship, ${CASINO.cruise.fare} chips` };
}

/** The closest free seat you could take from here. */
function nearestSeat(me: PlayerState): Offer {
  if (!indoors(me.x, me.z)) return null;
  const { tables, poker, machines, cabinets, status } = useLive.getState();
  if (status !== 'on') return null;
  let best: Offer = null;
  let reach = SIT_REACH;
  const consider = (seat: Seat, label: string) => {
    const at = spotOf(seat);
    const d = Math.hypot(at.x - me.x, at.z - me.z);
    if (d < reach) [best, reach] = [{ seat, label }, d];
  };
  for (const t of TABLES) tables[t.id]?.seats.forEach((s, i) => !s && consider({ kind: 'table', table: t.id, seat: i }, `Sit at ${t.name}, blackjack ${t.min} to ${t.max}`));
  for (const t of POKER_TABLES) poker[t.id]?.seats.forEach((s, i) => !s && consider({ kind: 'poker', table: t.id, seat: i }, `Sit at ${t.name}, poker with ${t.saved ? 'saved' : 'practice'} chips, blinds ${t.small} and ${t.big}`));
  for (const m of MACHINES) if (machines[m.id] && !machines[m.id]!.player) consider({ kind: 'machine', machine: m.id }, `Play slot machine ${m.id + 1}`);
  for (const c of CABINETS) if (cabinets[c.id] && !cabinets[c.id]!.player) consider({ kind: 'arcade', cabinet: c.id }, `Play ${GAME_NAMES[c.game]}, ${CASINO.arcade.price} chips a go`);
  return best;
}

const smoothed = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

/** Where the camera goes for somebody sitting down. Close in it is what they see; pulled back, it shows them too. */
function seatedView(seat: Seat, wide: boolean, position: Vector3, target: Vector3) {
  const at = spotOf(seat);
  const [fx, fz] = [Math.sin(at.yaw), Math.cos(at.yaw)];
  const { yaw, pitch, back } = input.glance;
  if (seat.kind === 'poker') {
    // High enough to see everybody's cards and faces, with the shared cards above the panel.
    const table = POKER_TABLES.find((t) => t.id === seat.table)!;
    const [dx, dz] = [table.x - at.x, table.z - at.z];
    const far = Math.hypot(dx, dz);
    const away = 0.5 + back * 1.9 + (wide ? 0 : 0.6) + Math.max(0, 1.9 - far) * 0.6;
    position.set(at.x - (dx / far) * away, 2.78 + back * 0.4, at.z - (dz / far) * away);
    target.set(at.x + dx * 0.88, TABLE.height, at.z + dz * 0.88);
  } else if (seat.kind === 'table') {
    const away = 0.25 + back * 2.4 + (wide ? 0 : 0.6);
    position.set(at.x - fx * away, 2.22 + back * 0.5, at.z - fz * away);
    const table = TABLES.find((t) => t.id === seat.table)!;
    target.set(at.x + (table.x - at.x) * 0.46, TABLE.height, at.z + (table.z - at.z) * 0.46);
  } else if (seat.kind === 'arcade') {
    // The whole screen, above the panel.
    const away = -0.38 - back * 1.9 - (wide ? 0 : 0.7);
    position.set(at.x + fx * away, SCREEN_AT.y + 0.12 + back * 0.4, at.z + fz * away);
    target.set(at.x + fx * 1.2, SCREEN_AT.y - 0.2, at.z + fz * 1.2);
  } else {
    const away = 0.34 + back * 2.1 + (wide ? 0 : 0.6);
    position.set(at.x - fx * away, 1.6 + back * 0.6, at.z - fz * away);
    // Aimed low, so the reels sit above the panel.
    target.set(at.x + fx * 0.9, REEL.y - 0.24, at.z + fz * 0.9);
  }
  const look = target.sub(position);
  const flat = Math.hypot(look.x, look.z);
  const [a, b] = [Math.atan2(look.x, look.z) + yaw, Math.atan2(look.y, flat) - pitch];
  target.set(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)).add(position);
}

function useTheCamera(physics: CityPhysics) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const rig = useMemo(() => ({
    focus: new Vector3(), ready: false, reach: 3.9, fov: 46, side: -0.95, yaw: Math.PI, pitch: 0.16, dir: new Vector3(), at: new Vector3(), target: new Vector3(),
    // A move between two views. The camera leaves from wherever it was, even halfway through the last move.
    view: 'walking', t: 1, from: new Vector3(), turn: new Quaternion(), aim: new Quaternion(), last: new Vector3(), lastTurn: new Quaternion(),
  }), []);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const me = players.entries.get(LOCAL_ID)!.state;
    const look = input.look;
    const started = useUi.getState().started;
    const { seat } = useLive.getState();
    const now = performance.now() / 1000;

    // Drift back behind the player once they've been walking for a while without steering the view.
    if (started && me.speed > 1 && now - input.lastLook > 1.6) {
      const off = angleDelta(look.yaw, me.yaw);
      if (Math.abs(off) < 2.2) look.yaw += off * smoothed(0.9, dt);
    }
    const quick = smoothed(22, dt);
    rig.yaw += angleDelta(rig.yaw, look.yaw) * quick;
    rig.pitch += (look.pitch - rig.pitch) * quick;

    const targetY = me.y + 1.52;
    if (!rig.ready) {
      rig.focus.set(me.x, targetY, me.z);
      rig.ready = true;
    }
    // Follow tightly along the ground, but let steps and jumps through more softly.
    const k = smoothed(20, dt);
    rig.focus.x += (me.x - rig.focus.x) * k;
    rig.focus.z += (me.z - rig.focus.z) * k;
    rig.focus.y += (targetY - rig.focus.y) * smoothed(9, dt);
    if (rig.focus.distanceToSquared(rig.at.set(me.x, targetY, me.z)) > 36) rig.focus.set(me.x, targetY, me.z);

    const cp = Math.cos(rig.pitch);
    rig.dir.set(-Math.sin(rig.yaw) * cp, Math.sin(rig.pitch), -Math.cos(rig.yaw) * cp);
    // On the start screen the camera comes in close, to show off whoever you picked. Indoors it stays closer too.
    const wanted = started ? Math.min(look.distance, indoors(me.x, me.z) ? 4.8 : 12) : 3.9;
    const clear = physics.clearDistance(rig.focus, rig.dir, wanted);
    // Pull in at once so a wall never cuts across the view; ease back out.
    rig.reach = clear < rig.reach ? clear : rig.reach + (clear - rig.reach) * smoothed(4, dt);
    camera.position.copy(rig.focus).addScaledVector(rig.dir, rig.reach);
    camera.position.y = Math.max(camera.position.y, 0.3);

    // Slightly over the shoulder, so the player doesn't cover what they're walking towards.
    // On the start screen it moves right over, so the title has the left half to itself.
    const wide = camera.aspect > 1.15;
    rig.side += ((started ? 0.38 : wide ? -0.95 : 0) - rig.side) * smoothed(4, dt);
    const shoulder = rig.side * Math.min(1, rig.reach / 4);
    camera.position.x += -Math.cos(rig.yaw) * shoulder;
    camera.position.z += Math.sin(rig.yaw) * shoulder;
    camera.lookAt(rig.focus.x - Math.cos(rig.yaw) * shoulder, rig.focus.y + (started ? 0.25 : 0.1), rig.focus.z + Math.sin(rig.yaw) * shoulder);
    if (seat) {
      seatedView(seat, wide, camera.position, rig.target);
      camera.lookAt(rig.target);
    }

    const fov = seat ? (seat.kind === 'poker' ? 60 : 54) : (started ? 55 : 46) + MathUtils.smoothstep(me.speed, 3.6, 7.4) * 6;
    rig.fov += (fov - rig.fov) * smoothed(5, dt);
    if (Math.abs(camera.fov - rig.fov) > 0.01) {
      camera.fov = rig.fov;
      camera.updateProjectionMatrix();
    }

    const view = seat ? `${seat.kind}` : 'walking';
    if (view !== rig.view) {
      rig.view = view;
      rig.from.copy(rig.last);
      rig.turn.copy(rig.lastTurn);
      rig.t = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0;
    }
    if (rig.t < 1) {
      rig.t = Math.min(1, rig.t + dt / 0.9);
      const e = MathUtils.smootherstep(rig.t, 0, 1);
      camera.position.lerpVectors(rig.from, camera.position, e);
      camera.quaternion.copy(rig.aim.copy(rig.turn).slerp(camera.quaternion, e));
    }
    rig.last.copy(camera.position);
    rig.lastTurn.copy(camera.quaternion);
    camera.updateMatrixWorld();
    camera.getWorldDirection(rig.at);
    // Aim from beside your own head, so you can never hit yourself.
    physics.aim = {
      from: { x: camera.position.x + rig.at.x * rig.reach, y: camera.position.y + rig.at.y * rig.reach, z: camera.position.z + rig.at.z * rig.reach },
      dir: { x: rig.at.x, y: rig.at.y, z: rig.at.z },
    };
  }, FRAME.camera);
}
