import { CABINETS, SCREEN } from '@commit-city/shared';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { CanvasTexture, Mesh, MeshBasicMaterial, NearestFilter, PlaneGeometry, SRGBColorSpace } from 'three';
import { arcade } from '../arcade/live';
import { paintScreen } from '../arcade/paint';
import { crowd } from '../sim/crowd';
import { effects } from '../sim/effects';
import { onLive, useLive } from '../state/live';
import { SCREEN_AT } from '../world/arcade';
import { FRAME } from './order';

/** Screens further away than this hold still. */
const NEAR = 15;

/** The six arcade screens. Each is a small painting, done again whenever its game moves on. */
export function ArcadeScreens() {
  const screens = useMemo(() => {
    const glass = new PlaneGeometry(SCREEN_AT.w, SCREEN_AT.h).rotateX(-SCREEN_AT.lean).translate(0, SCREEN_AT.y, SCREEN_AT.z);
    return CABINETS.map((c) => {
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [SCREEN.w, SCREEN.h];
      const g = canvas.getContext('2d')!;
      const texture = new CanvasTexture(canvas);
      texture.colorSpace = SRGBColorSpace;
      texture.magFilter = NearestFilter;
      texture.generateMipmaps = true;
      texture.anisotropy = 4;
      const mesh = new Mesh(glass, new MeshBasicMaterial({ map: texture }));
      mesh.position.set(c.x, 0, c.z);
      mesh.rotation.y = c.yaw;
      mesh.updateMatrixWorld();
      mesh.matrixAutoUpdate = false;
      return { mesh, texture, g, wait: 0, saved: 0, drawn: false };
    });
  }, []);

  useEffect(() => {
    const stop = arcade.listen();
    const cheer = onLive((m) => {
      if (m.t !== 'scored' || m.prize === 0) return;
      const c = CABINETS[m.cabinet]!;
      const [fx, fz] = [Math.sin(c.yaw), Math.cos(c.yaw)];
      effects.add({ kind: 'confetti', x: c.x + fx * 0.4, y: 2.5, z: c.z + fz * 0.4, dx: fx * 2, dy: 2.6, dz: fz * 2, count: 16 + Math.min(50, m.prize) });
      const person = crowd.people.get(m.id);
      if (person) person.motion.slapping = 0;
    });
    return () => {
      stop();
      cheer();
      for (const { mesh, texture } of screens) {
        texture.dispose();
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    };
  }, [screens]);

  useFrame(({ camera, clock }, dt) => {
    const { seat, cabinets } = useLive.getState();
    screens.forEach((s, id) => {
      const c = CABINETS[id]!;
      const mine = seat?.kind === 'arcade' && seat.cabinet === id;
      const [dx, dz] = [camera.position.x - c.x, camera.position.z - c.z];
      const far = Math.hypot(dx, dz);
      // From behind there is nothing to see.
      s.mesh.visible = far < 45 && dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw) > 0;
      s.saved += dt;
      s.wait -= dt;
      if (!mine && s.drawn && (!s.mesh.visible || far > NEAR || s.wait > 0)) return;
      const sim = arcade.update(id, s.saved);
      const demo = arcade.screens[id]!.no === null;
      paintScreen(s.g, sim, clock.elapsedTime, { demo, last: cabinets[id]?.last });
      s.texture.needsUpdate = true;
      Object.assign(s, { saved: 0, wait: mine ? 0 : 1 / 24, drawn: true });
    });
  }, FRAME.world);

  return <>{screens.map((s) => <primitive key={s.mesh.uuid} object={s.mesh} />)}</>;
}
