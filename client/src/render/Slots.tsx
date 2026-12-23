import { MACHINES } from '@commit-city/shared';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { Matrix4 } from 'three';
import { buildReel, REEL, restAngle } from '../casino/reels';
import { LooseSet } from '../gfx/loose';
import { printMaterial } from '../gfx/materials';
import { crowd } from '../sim/crowd';
import { effects } from '../sim/effects';
import { LOCAL_ID } from '../state/players';
import { onLive, useLive } from '../state/live';
import { LEVER, lever } from '../world/interior';
import { FRAME } from './order';

/** Seconds after the lever that each reel comes to rest. */
export const REST = [1.05, 1.5, 1.95] as const;

type Machine = { from: number[]; to: number[]; at: number; paid: number; bet: number; cheered: boolean };
const m = new Matrix4();
const machineAt = MACHINES.map((x) => new Matrix4().makeRotationY(x.yaw).setPosition(x.x, 0, x.z));

/** The reels and levers of every slot machine. The server has already chosen where they stop. */
export function Slots() {
  const sets = useMemo(() => ({
    reels: [0, 1, 2].map((i) => new LooseSet(buildReel(i), MACHINES.length, { material: printMaterial })),
    lever: new LooseSet(lever(), MACHINES.length, { shadow: true }),
  }), []);
  const state = useMemo(() => ({ time: 0, machines: MACHINES.map((): Machine => ({ from: [0, 0, 0], to: [0, 0, 0], at: -10, paid: 0, bet: 1, cheered: true })) }), []);

  useEffect(() => {
    const rest = (id: number, stops: number[]) => {
      const x = state.machines[id]!;
      x.from = stops.map(restAngle);
      x.to = [...x.from];
    };
    for (const x of Object.values(useLive.getState().machines)) rest(x.id, x.stops);
    const stop = onLive((message) => {
      if (message.t === 'welcome') message.machines.forEach((x) => rest(x.id, x.stops));
      if (message.t !== 'spun') return;
      const x = state.machines[message.machine]!;
      x.from = x.to.map((a) => a % (Math.PI * 2));
      x.to = message.stops.map((k, i) => {
        const forward = (((restAngle(k) - x.from[i]!) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        return x.from[i]! + forward + Math.PI * 2 * (3 + i);
      });
      Object.assign(x, { at: state.time, paid: message.paid, bet: message.bet, cheered: false });
      const person = crowd.people.get(message.id === useLive.getState().me ? LOCAL_ID : message.id);
      if (person) person.motion.slapping = 0;
    });
    return () => {
      stop();
      for (const set of [...sets.reels, sets.lever]) set.dispose();
    };
  }, [sets, state]);

  useFrame(({ camera }, rawDt) => {
    state.time += Math.min(rawDt, 0.1);
    for (const set of sets.reels) set.begin();
    sets.lever.begin();
    state.machines.forEach((x, id) => {
      const info = MACHINES[id]!;
      const t = state.time - x.at;
      if (!x.cheered && t > REST[2] + 0.1) {
        x.cheered = true;
        // Paper goes everywhere for anything worth shouting about.
        const [fx, fz] = [Math.sin(info.yaw), Math.cos(info.yaw)];
        if (x.paid >= x.bet * 10) effects.add({ kind: 'confetti', x: info.x + fx * 0.5, y: 2.4, z: info.z + fz * 0.5, dx: fx * 2, dy: 3, dz: fz * 2, count: Math.min(90, 20 + (x.paid / x.bet) * 0.5) });
      }
      if (Math.hypot(camera.position.x - info.x, camera.position.z - info.z) > 26) return;
      for (let i = 0; i < 3; i++) {
        const k = Math.min(1, Math.max(0, t / REST[i]!));
        // Up to speed at once, then a long slow-down with a small bounce into place.
        const e = k >= 1 ? 1 : 1 - (1 - k) ** 2.4 + Math.sin(k * Math.PI) * 0.012;
        const angle = x.from[i]! + (x.to[i]! - x.from[i]!) * e;
        m.makeRotationX(angle).setPosition((i - 1) * REEL.gap, REEL.y, REEL.z - REEL.radius);
        sets.reels[i]!.push(m.premultiply(machineAt[id]!), '#ffffff', 0, 0);
      }
      const pull = t < 0.7 ? Math.sin(Math.min(1, t / 0.7) * Math.PI) : 0;
      m.makeRotationX(pull * 1.15).setPosition(LEVER.x, LEVER.y, LEVER.z);
      sets.lever.push(m.premultiply(machineAt[id]!), '#ffffff', id);
    });
    for (const set of sets.reels) set.end();
    sets.lever.end();
  }, FRAME.world);

  return <>{[...sets.reels, sets.lever].map((set) => <primitive key={set.mesh.uuid} object={set.mesh} />)}</>;
}
