import { CABINETS, GAME_NAMES, GAMES, insideCasino, PLACE, type Leader, type Leaders } from '@commit-city/shared';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { useAccount } from '../state/account';
import { loadLeaders, useLeaders } from '../state/leaders';
import { BOARD } from '../world/interior';
import { FRAME } from './order';

const [W, H] = [1024, 460];
const ROWS = 5;
const AGAIN = 30;
const number = new Intl.NumberFormat('en');
type G = CanvasRenderingContext2D;

function column(g: G, title: string, list: readonly Leader[], x: number, w: number, me: string | undefined) {
  g.textAlign = 'left';
  g.fillStyle = '#7fe8d8';
  g.font = '34px Chango, sans-serif';
  g.fillText(title, x, 138, w);
  if (list.length === 0) {
    g.fillStyle = '#b9b2d0';
    g.font = '600 28px "Overpass Variable", sans-serif';
    g.fillText('Nobody yet', x, 196);
  }
  list.slice(0, ROWS).forEach((l, i) => {
    const y = 196 + i * 54;
    if (l.name === me) {
      g.fillStyle = '#c01f3c';
      g.fillRect(x - 10, y - 36, w + 20, 48);
    }
    g.fillStyle = i === 0 ? '#ffe04a' : '#fff6e8';
    g.font = '700 32px "Overpass Variable", sans-serif';
    g.textAlign = 'right';
    const value = number.format(l.value);
    g.fillText(value, x + w, y);
    const room = w - g.measureText(value).width - 58;
    g.textAlign = 'left';
    g.fillText(String(i + 1), x, y);
    g.fillText(l.name, x + 34, y, room);
  });
}

function board(g: G, title: string, columns: [string, readonly Leader[]][], me: string | undefined) {
  g.fillStyle = '#17123f';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#7d1238';
  g.fillRect(0, 0, W, 84);
  g.fillStyle = '#ffe04a';
  g.font = '50px Chango, sans-serif';
  g.textAlign = 'center';
  g.fillText(title, W / 2, 60, W - 60);
  const w = (W - 60 - (columns.length - 1) * 50) / columns.length;
  columns.forEach(([name, list], i) => column(g, name, list, 30 + i * (w + 50), w, me));
}

/** What the two boards say. They hang over the arcade, one on each side of the room. */
const FACES: ((g: G, l: Leaders, me: string | undefined) => void)[] = [
  (g, l, me) => board(g, 'High rollers', [['Most chips', l.chips], ['Won this week', l.won]], me),
  (g, l, me) => board(g, 'Arcade, this week', GAMES.map((game) => [GAME_NAMES[game], l.arcade[game].week]), me),
];

export function Boards() {
  const boards = useMemo(() => [-1, 1].map((side) => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [W, H];
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    const mesh = new Mesh(new PlaneGeometry(BOARD.w, (BOARD.w * H) / W), new MeshBasicMaterial({ map: texture }));
    const z = CABINETS.filter((c) => Math.sign(c.x) === side).reduce((sum, c) => sum + c.z / 3, 0);
    mesh.position.set(side * (PLACE.room.hx - BOARD.out), BOARD.y, z);
    mesh.rotation.y = (-side * Math.PI) / 2;
    mesh.updateMatrixWorld();
    mesh.matrixAutoUpdate = false;
    return { mesh, texture, g: canvas.getContext('2d')! };
  }), []);

  useEffect(() => {
    const paint = () => {
      const { leaders } = useLeaders.getState();
      const nobody = { week: [], ever: [] };
      const shown = leaders ?? { since: '', chips: [], won: [], arcade: { tower: nobody, meteor: nobody, claw: nobody } };
      boards.forEach((b, i) => {
        FACES[i]!(b.g, shown, useAccount.getState().account?.username);
        b.texture.needsUpdate = true;
      });
    };
    paint();
    const stops = [useLeaders.subscribe((now, before) => now.leaders !== before.leaders && paint()), useAccount.subscribe(paint)];
    return () => {
      stops.forEach((stop) => stop());
      for (const { mesh, texture } of boards) {
        texture.dispose();
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    };
  }, [boards]);

  // Only worth asking about while somebody is in the room to read them.
  const next = useRef(0);
  useFrame(({ camera }, dt) => {
    const here = insideCasino(camera.position.x, camera.position.z);
    for (const { mesh } of boards) mesh.visible = here;
    next.current -= dt;
    if (!here || next.current > 0) return;
    next.current = AGAIN;
    void loadLeaders();
  }, FRAME.world);

  return <>{boards.map((b) => <primitive key={b.mesh.uuid} object={b.mesh} />)}</>;
}
