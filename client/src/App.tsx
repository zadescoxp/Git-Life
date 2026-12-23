import { Canvas } from '@react-three/fiber';
import { Component, Suspense, use, useMemo, type ReactNode } from 'react';
import { NoToneMapping, PCFShadowMap } from 'three';
import { arcade } from './arcade/live';
import { bakeLightMaps, bakeNoise } from './gfx/bake';
import { paintClouds } from './gfx/clouds';
import { paintArt } from './characters/art';
import { ROSTER } from './characters/roster';
import { cityUniforms } from './gfx/uniforms';
import { paintPrint } from './casino/print';
import { Passersby } from './mock/passersby';
import { Presence, spotOf } from './net/presence';
import { ArcadeScreens } from './render/Arcade';
import { Avatars } from './render/Avatars';
import { Boards } from './render/Boards';
import { City } from './render/City';
import { Doors } from './render/Doors';
import { Effects } from './render/Effects';
import { Game } from './render/Game';
import { Ground } from './render/Ground';
import { Lighting } from './render/Lighting';
import { Props } from './render/Props';
import { Sea } from './render/Sea';
import { Sky } from './render/Sky';
import { Slots } from './render/Slots';
import { StatsProbe } from './render/StatsProbe';
import { Tables } from './render/Tables';
import { Fountain, Halo, Snowfall } from './render/Weather';
import { crowd } from './sim/crowd';
import { input } from './sim/input';
import { CityPhysics } from './sim/physics';
import { useLive } from './state/live';
import { LOCAL_ID, players } from './state/players';
import { useLeaders } from './state/leaders';
import { usePreview } from './state/preview';
import { stickers } from './state/stickers';
import { QUALITY, useUi } from './state/ui';
import { activeTheme } from './theme';
import type { SceneParts, Theme } from './theme/types';
import { paintStickers } from './toys/stickers';
import { Hud } from './ui/Hud';
import { Labels } from './ui/Labels';
import { buildScene } from './world/scene';
import { SPAWN } from './world/square';
import { PLACE } from '@commit-city/shared';

type World = { theme: Theme; scene: SceneParts; physics: CityPhysics; passersby: Passersby; presence: Presence };

async function createWorld(): Promise<World> {
  const theme = activeTheme();
  const scene = buildScene(theme);
  bakeNoise();
  bakeLightMaps(scene.lights, scene.occluders);
  // The lettering has to be there before anything is painted with it.
  await Promise.all([document.fonts.load('24px Chango'), document.fonts.load('24px "Overpass Variable"')]).catch(() => []);
  cityUniforms.uClouds.value = paintClouds();
  cityUniforms.uFaces.value = paintArt(ROSTER.map((c) => c.art));
  cityUniforms.uStickers.value = paintStickers();
  cityUniforms.uPrint.value = paintPrint();
  stickers.open(scene.stickers);
  const physics = await CityPhysics.create(scene.colliders, SPAWN, scene.props, theme.ground.snow);
  physics.connect(players, crowd);
  players.join({ id: LOCAL_ID, username: 'you', character: useUi.getState().character }, SPAWN);
  const passersby = new Passersby(physics, crowd);
  passersby.start(players);
  const presence = new Presence(players);
  // Only used by the automated checks: jump around, and read the counters.
  Object.assign(window, { __city: { physics, players, input, crowd, stickers, ui: useUi, preview: usePreview, live: useLive, leaders: useLeaders, arcade, spotOf } });
  return { theme, scene, physics, passersby, presence };
}

let worldPromise: Promise<World> | null = null;
const loadWorld = () => (worldPromise ??= createWorld());

export function App() {
  return (
    <ErrorScreen>
      <Suspense fallback={<div className="notice"><p>Shuffling the cards</p></div>}>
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
        camera={{ fov: 55, near: 0.15, far: 900, position: [0.6, 3, 17] }}
      >
        <StatsProbe />
        <Game physics={world.physics} passersby={world.passersby} presence={world.presence} />
        <Lighting theme={world.theme} shadowSize={q.shadowSize} shadowRange={q.shadowRange} />
        <Sky />
        <Ground />
        <Sea />
        <City sets={world.scene.sets} distance={q.distance} shadowRange={q.shadowRange} />
        <Doors />
        <Tables />
        <Slots />
        <ArcadeScreens />
        <Boards />
        <Labels />
        <Avatars physics={world.physics} footprints={world.theme.ground.snow > 0} distance={q.distance} />
        <Props physics={world.physics} distance={q.distance} />
        {world.theme.halos.map((h, i) => <Halo key={i} {...h} />)}
        <Fountain x={PLACE.round.x} z={PLACE.round.z} count={q.water} />
        {world.theme.snowfall && <Snowfall count={q.snowflakes} />}
        <Effects msaa={q.msaa} />
      </Canvas>
      <Hud greeting={world.theme.greeting} />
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
        <p>The game couldn't start: {this.state.message}. Check that hardware acceleration is turned on in your browser, then reload.</p>
      </div>
    );
  }
}
