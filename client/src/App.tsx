import type { PlayerState } from '@commit-city/shared';
import { Canvas } from '@react-three/fiber';
import { Component, Suspense, use, useMemo, type ReactNode } from 'react';
import { NoToneMapping, PCFShadowMap } from 'three';
import { bakeLightMaps, bakeNoise } from './gfx/bake';
import { mockResidents, type Resident } from './mock/residents';
import { MockTownsfolk } from './mock/townsfolk';
import { Avatars } from './render/Avatars';
import { City } from './render/City';
import { Effects } from './render/Effects';
import { Game } from './render/Game';
import { Ground } from './render/Ground';
import { Lighting } from './render/Lighting';
import { Sky } from './render/Sky';
import { StatsProbe } from './render/StatsProbe';
import { ChimneySmoke, Halo, Snowfall } from './render/Weather';
import { input } from './sim/input';
import { PlayerPhysics } from './sim/physics';
import { LOCAL_ID, players } from './state/players';
import { QUALITY, useUi } from './state/ui';
import { activeTheme } from './theme';
import type { Theme } from './theme/types';
import { Hud } from './ui/Hud';
import { buildScene, type CityScene } from './world/scene';

/** On Mainline Avenue, looking up at the tree. */
const SPAWN: PlayerState = { x: 0.6, y: 0, z: 40, yaw: Math.PI, speed: 0, grounded: true };

type World = { theme: Theme; residents: Resident[]; scene: CityScene; physics: PlayerPhysics; presence: MockTownsfolk };

async function createWorld(): Promise<World> {
  const theme = activeTheme();
  const residents = mockResidents();
  const scene = buildScene(residents, theme);
  bakeNoise();
  bakeLightMaps(scene.lights, scene.occluders);
  const physics = await PlayerPhysics.create(scene.colliders, SPAWN);
  players.join(
    { id: LOCAL_ID, username: 'you', look: { coat: '#c8343c', accent: '#f0c75e', trousers: '#2b3a66', skin: '#e8b48c', hair: '#4a2c1d' } },
    SPAWN,
  );
  const presence = new MockTownsfolk();
  presence.start(players);
  // Only used by the automated checks: jump around, and read the counters.
  Object.assign(window, { __city: { physics, players, input, ui: useUi } });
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
        <Sky stars={world.theme.sky.stars} />
        <Ground />
        <City sets={world.scene.sets} distance={q.distance} shadowRange={q.shadowRange} />
        <Avatars footprints={world.theme.ground.snow > 0} />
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
