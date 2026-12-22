import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';

export type FrameStats = { fps: number; ms: number; calls: number; triangles: number };
export const frameStats: FrameStats = { fps: 0, ms: 0, calls: 0, triangles: 0 };

/** Counts the whole frame, including shadows and post-processing. */
export function StatsProbe() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const window_ = useRef({ frames: 0, since: performance.now() });
  useEffect(() => {
    gl.info.autoReset = false;
    Object.assign((window as unknown as { __city: object }).__city, { scene: () => scene });
    return () => {
      gl.info.autoReset = true;
    };
  }, [gl, scene]);
  useFrame(() => {
    frameStats.calls = gl.info.render.calls;
    frameStats.triangles = gl.info.render.triangles;
    gl.info.reset();
    const w = window_.current;
    w.frames += 1;
    const now = performance.now();
    if (now - w.since >= 500) {
      frameStats.fps = (w.frames * 1000) / (now - w.since);
      frameStats.ms = (now - w.since) / w.frames;
      w.frames = 0;
      w.since = now;
    }
  }, -100);
  return null;
}
