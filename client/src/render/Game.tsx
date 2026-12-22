import { streetAt, HOME_NAMES, worldToPlot } from '@commit-city/shared';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { cityUniforms } from '../gfx/uniforms';
import type { PresenceSource } from '../mock/townsfolk';
import type { Resident } from '../mock/residents';
import { input } from '../sim/input';
import type { PlayerPhysics } from '../sim/physics';
import { angleDelta, LOCAL_ID, players } from '../state/players';
import { useUi, type NearbyHome } from '../state/ui';
import { FRAME } from './order';

/** Steps the world, then places the camera. Nothing here draws. */
export function Game({ physics, presence, residents }: { physics: PlayerPhysics; presence: PresenceSource; residents: readonly Resident[] }) {
  const canvas = useThree((s) => s.gl.domElement);
  useEffect(() => input.attach(canvas), [canvas]);
  const place = useRef(0);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    cityUniforms.uTime.value += dt;
    players.set(LOCAL_ID, physics.update(dt, input.read(), input.look.yaw));
    presence.update(dt);
    players.ease(dt, LOCAL_ID);

    place.current -= dt;
    if (place.current <= 0) {
      place.current = 0.25;
      const me = players.entries.get(LOCAL_ID)!.state;
      useUi.getState().setPlace(streetAt(me.x, me.z), nearbyHome(residents, me.x, me.z));
    }
  }, FRAME.simulate);

  useFollowCamera(physics);
  return null;
}

function nearbyHome(residents: readonly Resident[], x: number, z: number): NearbyHome {
  for (const r of residents) {
    if (Math.abs(r.plot.x - x) > 14 || Math.abs(r.plot.z - z) > 14) continue;
    const p = worldToPlot(r.plot, x, z);
    if (Math.abs(p.x) > r.plot.width / 2 || Math.abs(p.z) > r.plot.depth / 2 + 2.2) continue;
    const address = r.plot.address;
    if (r.isMe) return { address, title: 'Your mud hut', detail: 'Every skyscraper started like this.' };
    if (!r.tier) return { address, title: 'Empty plot', detail: 'Plots go on sale in Phase 3.' };
    const floors = r.tier === 'skyscraper' ? `, ${r.floors + 3} floors` : '';
    return { address, title: `${HOME_NAMES[r.tier]}${floors}`, detail: `Home of ${r.owner}` };
  }
  return null;
}

function useFollowCamera(physics: PlayerPhysics) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const rig = useMemo(() => ({
    focus: new Vector3(), ready: false, reach: 6, fov: 55, yaw: Math.PI, pitch: 0.16, dir: new Vector3(), at: new Vector3(),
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

    const targetY = me.y + 1.42;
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
    const clear = physics.clearDistance(rig.focus, rig.dir, look.distance);
    // Pull in at once so a wall never cuts across the view; ease back out.
    rig.reach = clear < rig.reach ? clear : rig.reach + (clear - rig.reach) * (1 - Math.exp(-4 * dt));
    camera.position.copy(rig.focus).addScaledVector(rig.dir, rig.reach);
    camera.position.y = Math.max(camera.position.y, 0.3);

    // Slightly over the shoulder, so the player doesn't cover what they're walking towards.
    const shoulder = 0.35 * Math.min(1, rig.reach / 4);
    camera.position.x += -Math.cos(rig.yaw) * shoulder;
    camera.position.z += Math.sin(rig.yaw) * shoulder;
    camera.lookAt(rig.focus.x - Math.cos(rig.yaw) * shoulder, rig.focus.y + 0.25, rig.focus.z + Math.sin(rig.yaw) * shoulder);

    const fov = 55 + MathUtils.smoothstep(me.speed, 3.6, 7.4) * 6;
    rig.fov += (fov - rig.fov) * (1 - Math.exp(-5 * dt));
    if (Math.abs(camera.fov - rig.fov) > 0.01) {
      camera.fov = rig.fov;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
  }, FRAME.camera);
}
