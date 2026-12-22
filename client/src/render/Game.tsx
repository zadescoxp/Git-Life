import { streetAt, HOME_NAMES, plotToWorld, SKYSCRAPER_EXTRA_FLOORS, worldToPlot, type PlayerState, type Plot } from '@commit-city/shared';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { MathUtils, Matrix4, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { cityUniforms } from '../gfx/uniforms';
import type { PresenceSource } from '../mock/townsfolk';
import type { Resident } from '../mock/residents';
import { input } from '../sim/input';
import type { CityPhysics } from '../sim/physics';
import { angleDelta, LOCAL_ID, players } from '../state/players';
import { usePreview } from '../state/preview';
import { stickers } from '../state/stickers';
import { useUi, type NearbyHome } from '../state/ui';
import { FRAME } from './order';
import { DOORSTEP, plotShot } from './shots';

/** On Mainline Avenue with the tree behind you, facing the camera until you set off. */
export const SPAWN: PlayerState = { x: 0.6, y: 0, z: 36, yaw: 0.25, speed: 0, grounded: true };

/** Steps the world, then places the camera. Nothing here draws. */
type GameProps = { physics: CityPhysics; presence: PresenceSource; residents: readonly Resident[]; plot: Plot };

export function Game({ physics, presence, residents, plot }: GameProps) {
  const canvas = useThree((s) => s.gl.domElement);
  useEffect(() => input.attach(canvas), [canvas]);
  const place = useRef(0);

  // Looking someone up moves them to their own pavement. Going back returns them to the square.
  useEffect(() => usePreview.subscribe((now, before) => {
    const [found, was] = [now.lookup.phase === 'found', before.lookup.phase === 'found'];
    if (found === was || useUi.getState().started) return;
    const at = found ? { ...plotToWorld(plot, DOORSTEP.x, DOORSTEP.z), yaw: plot.yaw } : SPAWN;
    physics.teleport(at.x, at.z, at.yaw);
    input.look.yaw = found ? plot.yaw : Math.PI;
  }), [physics, plot]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    cityUniforms.uTime.value += dt;
    const mine = players.entries.get(LOCAL_ID)!;
    mine.profile.character = useUi.getState().character;
    players.set(LOCAL_ID, physics.update(dt, input.read(), input.look.yaw));
    presence.update(dt);
    players.ease(dt, LOCAL_ID);

    place.current -= dt;
    if (place.current <= 0) {
      place.current = 0.25;
      const me = players.entries.get(LOCAL_ID)!.state;
      useUi.getState().setPlace(streetAt(me.x, me.z), nearbyHome(residents, me.x, me.z));
      useUi.getState().setHands(physics.hint(), stickers.next);
    }
  }, FRAME.simulate);

  useCityCamera(physics, plot);
  return null;
}

function nearbyHome(residents: readonly Resident[], x: number, z: number): NearbyHome {
  for (const r of residents) {
    if (Math.abs(r.plot.x - x) > 14 || Math.abs(r.plot.z - z) > 14) continue;
    const p = worldToPlot(r.plot, x, z);
    if (Math.abs(p.x) > r.plot.width / 2 || Math.abs(p.z) > r.plot.depth / 2 + 2.2) continue;
    const address = r.plot.address;
    if (r.isMe) {
      const { lookup } = usePreview.getState();
      const detail = lookup.phase === 'found' ? `Previewing as ${lookup.preview.username}` : 'Every skyscraper started like this.';
      return { address, title: 'Your mud hut', detail };
    }
    if (!r.tier) return { address, title: 'Empty plot', detail: 'Plots go on sale in Phase 3.' };
    const floors = r.tier === 'skyscraper' ? `, ${r.floors + SKYSCRAPER_EXTRA_FLOORS} floors` : '';
    return { address, title: `${HOME_NAMES[r.tier]}${floors}`, detail: `Home of ${r.owner}` };
  }
  return null;
}

function useCityCamera(physics: CityPhysics, plot: Plot) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const rig = useMemo(() => ({
    focus: new Vector3(), ready: false, last: new Vector3(0.6, 3, 47), lastTurn: new Quaternion(), reach: 3.9, fov: 46, side: -0.95, yaw: Math.PI, pitch: 0.16, dir: new Vector3(), at: new Vector3(),
  }), []);
  // A move between two views. The camera leaves from wherever it was, even halfway through the last move.
  const flight = useMemo(() => ({
    view: 'square', t: 1, seconds: 1, lift: 0, from: new Vector3(), turn: new Quaternion(), shot: null as ReturnType<typeof plotShot> | null,
    look: new Matrix4(), aim: new Quaternion(),
  }), []);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const me = players.entries.get(LOCAL_ID)!.state;
    const look = input.look;
    const started = useUi.getState().started;
    const now = performance.now() / 1000;

    // Drift back behind the player once they've been walking for a while without steering the view.
    if (started && me.speed > 1 && now - input.lastLook > 1.6) {
      const behind = angleDelta(look.yaw, me.yaw);
      if (Math.abs(behind) < 2.2) look.yaw += behind * (1 - Math.exp(-0.9 * dt));
    }

    const quick = 1 - Math.exp(-22 * dt);
    rig.yaw += angleDelta(rig.yaw, look.yaw) * quick;
    rig.pitch += (look.pitch - rig.pitch) * quick;

    const targetY = me.y + 1.52;
    if (!rig.ready) {
      rig.focus.set(me.x, targetY, me.z);
      rig.ready = true;
    }
    // Follow tightly along the ground, but let steps and jumps through more softly.
    const k = 1 - Math.exp(-20 * dt);
    rig.focus.x += (me.x - rig.focus.x) * k;
    rig.focus.z += (me.z - rig.focus.z) * k;
    rig.focus.y += (targetY - rig.focus.y) * (1 - Math.exp(-9 * dt));
    if (rig.focus.distanceToSquared(rig.at.set(me.x, targetY, me.z)) > 36) rig.focus.set(me.x, targetY, me.z);

    const cp = Math.cos(rig.pitch);
    rig.dir.set(-Math.sin(rig.yaw) * cp, Math.sin(rig.pitch), -Math.cos(rig.yaw) * cp);
    // On the start screen the camera comes in close, to show off whoever you picked.
    const clear = physics.clearDistance(rig.focus, rig.dir, started ? look.distance : 3.9);
    // Pull in at once so a wall never cuts across the view; ease back out.
    rig.reach = clear < rig.reach ? clear : rig.reach + (clear - rig.reach) * (1 - Math.exp(-4 * dt));
    camera.position.copy(rig.focus).addScaledVector(rig.dir, rig.reach);
    camera.position.y = Math.max(camera.position.y, 0.3);

    // Slightly over the shoulder, so the player doesn't cover what they're walking towards.
    // On the start screen it moves right over, so the title has the left half to itself.
    rig.side += ((started ? 0.38 : wide(camera.aspect) ? -0.95 : 0) - rig.side) * (1 - Math.exp(-4 * dt));
    const shoulder = rig.side * Math.min(1, rig.reach / 4);
    camera.position.x += -Math.cos(rig.yaw) * shoulder;
    camera.position.z += Math.sin(rig.yaw) * shoulder;
    camera.lookAt(rig.focus.x - Math.cos(rig.yaw) * shoulder, rig.focus.y + (started ? 0.25 : -0.28), rig.focus.z + Math.sin(rig.yaw) * shoulder);

    const fov = (started ? 55 : 46) + MathUtils.smoothstep(me.speed, 3.6, 7.4) * 6;
    rig.fov += (fov - rig.fov) * (1 - Math.exp(-5 * dt));
    if (Math.abs(camera.fov - rig.fov) > 0.01) {
      camera.fov = rig.fov;
      camera.updateProjectionMatrix();
    }

    const { lookup, view: home } = usePreview.getState();
    const view = started ? 'playing' : lookup.phase === 'found' ? `plot-${home}-${lookup.preview.towerFloors}` : 'square';
    if (view !== flight.view) {
      flight.view = view;
      flight.shot = !started && lookup.phase === 'found' ? plotShot(plot, home === 'tower' ? lookup.preview.towerFloors : null, wide(camera.aspect), physics) : null;
      flight.from.copy(rig.last);
      flight.turn.copy(rig.lastTurn);
      const far = flight.from.distanceTo(flight.shot?.position ?? camera.position);
      flight.lift = far > 60 ? Math.min(36, far * 0.28) : 0;
      flight.seconds = far > 60 ? 2.2 : 1.1;
      flight.t = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0;
    }
    if (flight.shot) {
      camera.position.copy(flight.shot.position);
      camera.quaternion.setFromRotationMatrix(flight.look.lookAt(flight.shot.position, flight.shot.target, camera.up));
    }
    if (flight.t < 1) {
      flight.t = Math.min(1, flight.t + dt / flight.seconds);
      const e = MathUtils.smootherstep(flight.t, 0, 1);
      camera.position.lerpVectors(flight.from, camera.position, e);
      camera.position.y += Math.sin(Math.PI * e) * flight.lift;
      camera.quaternion.copy(flight.aim.copy(flight.turn).slerp(camera.quaternion, e));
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

const wide = (aspect: number) => aspect > 1.15;
