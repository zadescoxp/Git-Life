import { Bloom, EffectComposer, ToneMapping } from '@react-three/postprocessing';
import { useThree } from '@react-three/fiber';
import { ToneMappingMode } from 'postprocessing';
import { useEffect, useMemo } from 'react';
import { HalfFloatType } from 'three';
import { cityUniforms } from '../gfx/uniforms';
import { InkEffect, PrintEffect } from './ink';

/** Line art first, then glow, then print. Only real lights are bright enough to bloom. */
export function Effects({ msaa }: { msaa: number }) {
  const dpr = useThree((s) => s.viewport.dpr);
  const ink = useMemo(() => new InkEffect(Math.max(0.75, dpr * 0.72)), [dpr]);
  const print = useMemo(() => new PrintEffect(), []);
  useEffect(() => () => ink.dispose(), [ink]);
  useEffect(() => () => print.dispose(), [print]);
  useEffect(() => {
    cityUniforms.uDot.value = Math.max(3.4, dpr * 3.4);
  }, [dpr]);
  return (
    <EffectComposer key={`${msaa}-${dpr}`} multisampling={msaa} frameBufferType={HalfFloatType}>
      <primitive object={ink} />
      <Bloom mipmapBlur luminanceThreshold={1.05} luminanceSmoothing={0.2} intensity={0.95} radius={0.72} levels={msaa > 0 ? 7 : 6} />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      <primitive object={print} />
    </EffectComposer>
  );
}
