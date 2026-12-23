import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Euler,
  IcosahedronGeometry, Matrix3, Matrix4, OctahedronGeometry, Quaternion, SphereGeometry,
  TorusGeometry, Vector3,
} from 'three';

/** How the shared city shader treats a vertex. */
export const MODE = {
  solid: 0,
  /** Lit or dark per window and per building. */
  window: 1,
  /** Always lit. */
  lamp: 2,
  /** String light. Hidden on homes without decorations; colour comes from the building's scheme. */
  bulb: 3,
  /** A solid that never collects snow. */
  bare: 4,
  /** Solid decoration (wire, wreath). Hidden on homes without decorations. */
  decoration: 5,
  /** Red aircraft light on towers. */
  beacon: 6,
  /** Poster chrome, tinted by the vertex colour. */
  chrome: 7,
  /** Car paint: the colour with the sky lying along it. */
  paint: 8,
} as const;

export type PartOptions = {
  rot?: [number, number, number];
  mode?: number;
  /** Brightness for lit modes. */
  glow?: number;
  /** 0 keeps the vertex colour, 1 multiplies it by the instance tint. */
  tint?: number;
  /** Groups the vertices of one window or bulb so they switch and twinkle together. */
  id?: number;
};

const tmpColor = new Color();

/**
 * Collects simple parts into one geometry with the attributes the city shader reads. One finished
 * geometry is one draw call, however many parts went into it.
 */
export class GeoBuilder {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private mat: number[] = [];
  private stack: Matrix4[] = [new Matrix4()];
  private nextId = 1;

  newId() {
    this.nextId += 1;
    return this.nextId;
  }

  get vertexCount() {
    return this.pos.length / 3;
  }

  /** Runs `build` with everything it adds moved, turned and scaled. */
  group(position: [number, number, number], yaw: number, build: () => void, scale = 1) {
    const local = new Matrix4().compose(
      new Vector3(...position),
      new Quaternion().setFromEuler(new Euler(0, yaw, 0)),
      new Vector3(scale, scale, scale),
    );
    this.stack.push(this.stack[this.stack.length - 1]!.clone().multiply(local));
    build();
    this.stack.pop();
    return this;
  }

  add(geometry: BufferGeometry, x: number, y: number, z: number, color: string, o: PartOptions = {}, scale?: [number, number, number]) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const m = new Matrix4().compose(
      new Vector3(x, y, z),
      new Quaternion().setFromEuler(new Euler(...(o.rot ?? [0, 0, 0]))),
      new Vector3(...(scale ?? [1, 1, 1])),
    );
    m.premultiply(this.stack[this.stack.length - 1]!);
    const nm = new Matrix3().getNormalMatrix(m);
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const own = g.getAttribute('color');
    const c = tmpColor.set(color);
    const mode = o.mode ?? MODE.solid;
    const glow = o.glow ?? 0;
    const tint = o.tint ?? 0;
    const id = o.id ?? this.nextId;
    const v = new Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m);
      this.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
      this.nor.push(v.x, v.y, v.z);
      if (own) this.col.push(own.getX(i), own.getY(i), own.getZ(i));
      else this.col.push(c.r, c.g, c.b);
      this.mat.push(glow, tint, id, mode);
    }
    if (g !== geometry) g.dispose();
    geometry.dispose();
    return this;
  }

  /** Box standing on `y`. */
  box(w: number, h: number, d: number, x: number, y: number, z: number, color: string, o?: PartOptions) {
    return this.add(new BoxGeometry(w, h, d), x, y + h / 2, z, color, o);
  }

  /** Box centred on the point, for turned pieces. */
  boxAt(w: number, h: number, d: number, x: number, y: number, z: number, color: string, o?: PartOptions) {
    return this.add(new BoxGeometry(w, h, d), x, y, z, color, o);
  }

  /** Cylinder standing on `y`. Flat-shaded unless `smooth`. */
  cyl(rTop: number, rBottom: number, h: number, seg: number, x: number, y: number, z: number, color: string, o: PartOptions & { smooth?: boolean } = {}) {
    const g = new CylinderGeometry(rTop, rBottom, h, seg, 1);
    return this.add(o.smooth ? g : flat(g), x, o.rot ? y : y + h / 2, z, color, o);
  }

  cone(r: number, h: number, seg: number, x: number, y: number, z: number, color: string, o: PartOptions = {}) {
    return this.add(flat(new ConeGeometry(r, h, seg, 1)), x, o.rot ? y : y + h / 2, z, color, o);
  }

  ico(r: number, detail: number, x: number, y: number, z: number, color: string, o?: PartOptions, scale?: [number, number, number]) {
    return this.add(new IcosahedronGeometry(r, detail), x, y, z, color, o, scale);
  }

  /** Smooth ball. */
  ball(r: number, x: number, y: number, z: number, color: string, o?: PartOptions, scale?: [number, number, number], seg = 12) {
    return this.add(new SphereGeometry(r, seg, Math.max(5, Math.round(seg * 0.7))), x, y, z, color, o, scale);
  }

  octa(r: number, x: number, y: number, z: number, color: string, o?: PartOptions) {
    return this.add(new OctahedronGeometry(r, 0), x, y, z, color, o);
  }

  torus(r: number, tube: number, x: number, y: number, z: number, color: string, o?: PartOptions, seg = 14, tubeSeg = 6) {
    return this.add(new TorusGeometry(r, tube, tubeSeg, seg), x, y, z, color, o);
  }

  /** Free-form triangles, flat-shaded. */
  tris(points: number[], color: string, o?: PartOptions) {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
    g.computeVertexNormals();
    return this.add(g, 0, 0, 0, color, o);
  }

  /** Triangular wall that fills the end of a gable. Faces +Z and -Z. */
  gableWall(w: number, h: number, thickness: number, y: number, z: number, color: string, o?: PartOptions) {
    const a = w / 2;
    const f = z + thickness / 2;
    const b = z - thickness / 2;
    return this.tris([-a, y, f, a, y, f, 0, y + h, f, a, y, b, -a, y, b, 0, y + h, b], color, o);
  }

  /** Two roof slabs that meet at a ridge running along Z. `w` is the wall-to-wall width. */
  gableRoof(w: number, h: number, d: number, y: number, z: number, thickness: number, overhang: number, color: string, o?: PartOptions, lift = 0) {
    const slope = Math.atan2(h, w / 2);
    const length = Math.hypot(w / 2, h) + overhang;
    for (const side of [-1, 1]) {
      const along = length / 2 - 0.0;
      const cx = side * Math.cos(slope) * along;
      const cy = y + h - Math.sin(slope) * along;
      const nx = side * Math.sin(slope) * (thickness / 2 + lift);
      const ny = Math.cos(slope) * (thickness / 2 + lift);
      this.boxAt(length, thickness, d, cx + nx, cy + ny, z, color, { ...o, rot: [0, 0, -side * slope] });
    }
    return this;
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3));
    g.setAttribute('aMat', new BufferAttribute(new Float32Array(this.mat), 4));
    g.computeBoundingSphere();
    return g;
  }
}

function flat(g: BufferGeometry): BufferGeometry {
  const out = g.toNonIndexed();
  out.computeVertexNormals();
  g.dispose();
  return out;
}
