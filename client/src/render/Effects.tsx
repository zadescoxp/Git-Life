import { Bloom, EffectComposer, Noise, ToneMapping, Vignette } from '@react-three/postprocessing';
import { BlendFunction, ToneMappingMode } from 'postprocessing';
import { HalfFloatType } from 'three';

/** Bloom is what turns coloured dots into lights, so it stays on at every quality level. */
export function Effects({ msaa }: { msaa: number }) {
  return (
    <EffectComposer key={msaa} multisampling={msaa} frameBufferType={HalfFloatType}>
      <Bloom mipmapBlur luminanceThreshold={0.7} luminanceSmoothing={0.3} intensity={1.15} radius={0.78} levels={msaa > 0 ? 7 : 6} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette offset={0.28} darkness={0.55} />
      <Noise premultiply blendFunction={BlendFunction.ADD} opacity={0.12} />
    </EffectComposer>
  );
}
