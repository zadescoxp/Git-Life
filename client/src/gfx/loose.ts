import { Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, type BufferGeometry, type Material, type Matrix4 } from 'three';
import { cityDepthMaterial, cityMaterial } from './materials';

const color = new Color();
const cache = new Map<string, Color>();
const toColor = (css: string) => {
  let c = cache.get(css);
  if (!c) cache.set(css, (c = color.set(css).clone()));
  return c;
};

/** Copies that move every frame. Fill it between `begin` and `end`; all of them share one draw call. */
export class LooseSet {
  readonly mesh: InstancedMesh;
  private tint: InstancedBufferAttribute;
  private data: InstancedBufferAttribute;
  private count = 0;

  constructor(geometry: BufferGeometry, private capacity: number, o: { material?: Material; shadow?: boolean } = {}) {
    this.tint = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
    this.data = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
    geometry.setAttribute('aTint', this.tint);
    geometry.setAttribute('aInst', this.data);
    this.mesh = new InstancedMesh(geometry, o.material ?? cityMaterial, capacity);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.customDepthMaterial = cityDepthMaterial;
    this.mesh.castShadow = o.shadow ?? false;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
  }

  begin() {
    this.count = 0;
  }

  push(matrix: Matrix4, tint: string, x = 0, y = 1, z = -1, w = 1) {
    if (this.count >= this.capacity) return;
    matrix.toArray(this.mesh.instanceMatrix.array, this.count * 16);
    toColor(tint).toArray(this.tint.array, this.count * 3);
    this.data.setXYZW(this.count, x, y, z, w);
    this.count += 1;
  }

  end() {
    this.mesh.count = this.count;
    this.mesh.visible = this.count > 0;
    for (const a of [this.mesh.instanceMatrix, this.tint, this.data]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.count * a.itemSize);
      a.needsUpdate = true;
    }
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.dispose();
  }
}
