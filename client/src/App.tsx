import type { PlayerState } from '@commit-city/shared';
import { Canvas } from '@react-three/fiber';
import { Component, Suspense, use, useMemo, type ReactNode } from 'react';
import { NoToneMapping, PCFShadowMap } from 'three';
import { bakeLightMaps, bakeNoise } from './gfx/bake';
import { paintClouds } from './gfx/clouds';
import { paintArt } from './characters/art';
import { ROSTER } from './characters/roster';
import { cityUniforms } from './gfx/uniforms';
import { mockResidents, type Resident } from './mock/residents';
import { MockTownsfolk } from './mock/townsfolk';
import { Avatars } from './render/Avatars';
import { City } from './render/City';
import { Effects } from './render/Effects';
import { Game } from './render/Game';
import { Ground } from './render/Ground';
import { Lighting } from './render/Lighting';
import { Props } from './render/Props';
import { Sea } from './render/Sea';
import { Sky } from './render/Sky';
import { StatsProbe } from './render/StatsProbe';
import { ChimneySmoke, Halo, Snowfall } from './render/Weather';
import { crowd } from './sim/crowd';
import { input } from './sim/input';
import { CityPhysics } from './sim/physics';
import { LOCAL_ID, players } from './state/players';
import { stickers } from './state/stickers';
import { QUALITY, useUi } from './state/ui';
import { activeTheme } from './theme';
import type { Theme } from './theme/types';
import { paintStickers } from './toys/stickers';
import { Hud } from './ui/Hud';
import { buildScene, type CityScene } from './world/scene';

/** On Mainline Avenue with the tree behind you, facing the camera until you set off. */
const SPAWN: PlayerState = { x: 0.6, y: 0, z: 36, yaw: 0.25, speed: 0, grounded: true };

type World = { theme: Theme; residents: Resident[]; scene: CityScene; physics: CityPhysics; presence: MockTownsfolk };

async function createWorld(): Promise<World> {
  const theme = activeTheme();
  const residents = mockResidents();
  const scene = buildScene(residents, theme);
  bakeNoise();
  bakeLightMaps(scene.lights, scene.occluders);
  // The lettering has to be there before anything is painted with it.
  await document.fonts.load('24px Chango').catch(() => []);
  cityUniforms.uClouds.value = paintClouds();
  cityUniforms.uFaces.value = paintArt(ROSTER.map((c) => c.art));
  cityUniforms.uStickers.value = paintStickers();
  stickers.open(scene.stickers);
  const physics = await CityPhysics.create(scene.colliders, SPAWN, scene.props, theme.ground.snow);
  physics.connect(players, crowd);
  players.join({ id: LOCAL_ID, username: 'you', character: useUi.getState().character }, SPAWN);
  const presence = new MockTownsfolk(physics, crowd);
  presence.start(players);
  // Only used by the automated checks: jump around, and read the counters.
  Object.assign(window, { __city: { physics, players, input, crowd, stickers, ui: useUi } });
  return { theme, residents, scene, physics, presence };
}

let worldPromise: Promise<World> | null = null;
const loadWorld = () => (worldPromise ??= createWorld());

export function App() {
  return (
    <ErrorScreen>
      <Suspense fallback={<div className="notice"><p>Clearing the snow off the roads</p></div>}>
        <Loaded />
      </Suspense>
    </ErrorScreen>
  );
}

function Loaded() {
  const world = use(loadWorld());
  const quality = useUi((s) => s.quality);
  const q = QUALITY[quality];
  const dpr = useMemo<[number, number]>(() => [1, q.maxDpr], [q.maxDpr]);
  return (
    <>
      <Canvas
        dpr={dpr}
        shadows={{ type: PCFShadowMap }}
        flat
        gl={{ antialias: false, stencil: false, powerPreference: 'high-performance', toneMapping: NoToneMapping }}
        camera={{ fov: 55, near: 0.15, far: 900, position: [0.6, 3, 47] }}
      >
        <StatsProbe />
        <Game physics={world.physics} presence={world.presence} residents={world.residents} />
        <Lighting theme={world.theme} shadowSize={q.shadowSize} shadowRange={q.shadowRange} />
        <Sky />
        <Ground />
        <Sea />
        <City sets={world.scene.sets} distance={q.distance} shadowRange={q.shadowRange} />
        <Avatars physics={world.physics} footprints={world.theme.ground.snow > 0} distance={q.distance} />
        <Props physics={world.physics} distance={q.distance} />
        {world.theme.halos.map((h, i) => <Halo key={i} {...h} />)}
        {q.smoke && <ChimneySmoke sources={world.scene.smoke} />}
        {world.theme.snowfall && <Snowfall count={q.snowflakes} />}
        <Effects msaa={q.msaa} />
      </Canvas>
      <Hud residents={world.residents} greeting={world.theme.greeting} />
    </>
  );
}

class ErrorScreen extends Component<{ children: ReactNode }, { message: string | null }> {
  override state = { message: null as string | null };
  static getDerivedStateFromError(error: unknown) {
    return { message: error instanceof Error ? error.message : String(error) };
  }
  override render() {
    if (this.state.message === null) return this.props.children;
    return (
      <div className="notice">
        <p>The city couldn't start: {this.state.message}. Check that hardware acceleration is turned on in your browser, then reload.</p>
      </div>
    );
  }
}
