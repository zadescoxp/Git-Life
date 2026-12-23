import {
  BufferGeometry, Color, DynamicDrawUsage, Frustum, Group, InstancedBufferAttribute, InstancedMesh,
  Matrix4, Quaternion, Sphere, Vector3, type Camera, type Material,
} from 'three';
import { cityDepthMaterial, cityMaterial } from './materials';

export type InstanceItem = {
  x: number;
  y?: number;
  z: number;
  yaw?: number;
  scale?: number | [number, number, number];
  tint?: string;
  /** Any number. Decides which windows are lit and how bulbs twinkle. */
  seed?: number;
  decorated?: boolean;
  /** String-light colours: 0 warm, 1 mixed, 2 red and cream, 3 ice, -1 as modelled. */
  scheme?: number;
  /** Share of windows that are lit. */
  lit?: number;
};

export type InstanceLevel = {
  geometries: BufferGeometry[];
  /** Shown up to this distance from the camera, scaled by the quality setting. */
  maxDistance: number;
  castShadow?: boolean;
};

type Prepared = { matrix: Matrix4; center: Vector3; radius: number; tint: Color; data: [number, number, number, number] };

type Level = {
  meshes: InstancedMesh[];
  matrix: InstancedBufferAttribute;
  tint: InstancedBufferAttribute;
  data: InstancedBufferAttribute;
  shown: Int32Array;
  count: number;
  maxDistance: number;
};

const scratch = { sphere: new Sphere(), matrix: new Matrix4(), frustum: new Frustum(), color: new Color() };

/**
 * All copies of one kind of object. Each frame it picks a detail level per copy, drops the ones off
 * screen, and only re-uploads when the visible set has changed.
 */
export class InstanceSet {
  readonly group = new Group();
  private items: Prepared[];
  private levels: Level[];
  private next: Int32Array[];
  private casters: InstancedMesh[] = [];

  constructor(name: string, items: readonly InstanceItem[], levels: readonly InstanceLevel[], material: Material = cityMaterial) {
    this.group.name = name;
    let bound = 0;
    let top = 0;
    for (const g of levels[0]!.geometries) {
      g.computeBoundingBox();
      const b = g.boundingBox!;
      bound = Math.max(bound, Math.hypot(Math.max(-b.min.x, b.max.x), Math.max(-b.min.z, b.max.z)));
      top = Math.max(top, b.max.y);
    }
    const q = new Quaternion();
    const up = new Vector3(0, 1, 0);
    this.items = items.map((it) => {
      const s = it.scale ?? 1;
      const sv = typeof s === 'number' ? new Vector3(s, s, s) : new Vector3(...s);
      const y = it.y ?? 0;
      const halfHeight = (top * sv.y) / 2;
      return {
        matrix: new Matrix4().compose(new Vector3(it.x, y, it.z), q.setFromAxisAngle(up, it.yaw ?? 0), sv),
        center: new Vector3(it.x, y + halfHeight, it.z),
        radius: Math.hypot(bound * Math.max(sv.x, sv.z), halfHeight),
        tint: new Color(it.tint ?? '#ffffff'),
        data: [it.seed ?? 0, it.decorated === false ? 0 : 1, it.scheme ?? -1, it.lit ?? 1],
      };
    });
    const n = Math.max(1, items.length);
    this.levels = levels.map((level) => {
      const matrix = dynamic(new Float32Array(n * 16), 16);
      const tint = dynamic(new Float32Array(n * 3), 3);
      const data = dynamic(new Float32Array(n * 4), 4);
      const meshes = level.geometries.map((geometry, part) => {
        // Share vertex data but not instance data, so one model can be used in several sets.
        const g = new BufferGeometry();
        for (const key of Object.keys(geometry.attributes)) g.setAttribute(key, geometry.getAttribute(key));
        g.setAttribute('aTint', tint);
        g.setAttribute('aInst', data);
        const mesh = new InstancedMesh(g, material, n);
        mesh.instanceMatrix = matrix;
        mesh.customDepthMaterial = cityDepthMaterial;
        // Overlays such as roof snow sit on the first model, so its shadow already covers theirs.
        mesh.castShadow = part === 0 && (level.castShadow ?? false);
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        mesh.count = 0;
        mesh.visible = false;
        if (mesh.castShadow) this.casters.push(mesh);
        this.group.add(mesh);
        return mesh;
      });
      return { meshes, matrix, tint, data, shown: new Int32Array(n), count: -1, maxDistance: level.maxDistance };
    });
    this.next = levels.map(() => new Int32Array(n));
  }

  /** `keepNear` keeps off-screen copies this close, because their shadows can still be on screen. */
  update(frustum: Frustum, eye: Vector3, distanceScale: number, keepNear: number) {
    const counts = this.levels.map(() => 0);
    this.items.forEach((item, index) => {
      const d = item.center.distanceTo(eye) - item.radius * 0.5;
      const levelIndex = this.levels.findIndex((l) => d <= l.maxDistance * distanceScale);
      if (levelIndex < 0) return;
      scratch.sphere.set(item.center, item.radius);
      if (d - item.radius > keepNear && !frustum.intersectsSphere(scratch.sphere)) return;
      this.next[levelIndex]![counts[levelIndex]!++] = index;
    });
    this.levels.forEach((level, li) => {
      const count = counts[li]!;
      const next = this.next[li]!;
      let same = count === level.count;
      for (let i = 0; same && i < count; i++) same = level.shown[i] === next[i];
      if (same) return;
      for (let i = 0; i < count; i++) {
        const item = this.items[next[i]!]!;
        level.shown[i] = next[i]!;
        item.matrix.toArray(level.matrix.array, i * 16);
        item.tint.toArray(level.tint.array, i * 3);
        level.data.array.set(item.data, i * 4);
      }
      level.count = count;
      for (const [attribute, size] of [[level.matrix, 16], [level.tint, 3], [level.data, 4]] as const) {
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0, count * size);
        attribute.needsUpdate = true;
      }
      for (const mesh of level.meshes) {
        mesh.count = count;
        mesh.visible = count > 0;
      }
    });
  }

  /** Turns shadows on or off for the parts that cast them at all. */
  shadows(on: boolean) {
    for (const mesh of this.casters) mesh.castShadow = on;
  }

  dispose() {
    for (const level of this.levels) {
      for (const mesh of level.meshes) {
        mesh.geometry.dispose();
        mesh.dispose();
      }
    }
  }
}

function dynamic(array: Float32Array, size: number) {
  const attribute = new InstancedBufferAttribute(array, size);
  attribute.setUsage(DynamicDrawUsage);
  return attribute;
}

export function cameraFrustum(camera: Camera): Frustum {
  scratch.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  return scratch.frustum.setFromProjectionMatrix(scratch.matrix);
}
