import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  MathUtils,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  SphereGeometry,
  Vector3,
  type Material,
} from 'three';
import { motion } from '../../motion/state';
import { damp, smooth } from './heroRigs';
import { compileLit } from '../compile';
import { slabGeometry } from './slab';
import type { EngineContext, FrameInput, Tier, WorldPart } from '../types';

/**
 * The About page's product, put together from the ground up: five plates, each a small working model
 * of one kind of work (servers, a workflow, a processor, a web app, two phones). Scroll picks how far
 * the build has come; the plate itself lands in its own time. A thread runs up one corner through
 * every plate, and once the last one is on, a request travels down it and back, waking each layer.
 *
 * It follows the same pinned-chapter state as the skills cube (motion.skill, skillIn, skillOut); the
 * two never share a page. The words live in the page, in components/Product.astro.
 *
 * Plates are modelled facing +z and laid on their backs as one group, so "up" in here is z.
 */

const CAM_Z = 11;
const N = 5;
const SIZE = 2.6;
const THICK = 0.12;
const GAP = 0.98; // between plates while the stack is being built
const TIGHT = 1.02; // between plates once it is whole
const ROOM = 0.62; // extra room over the plate being looked at
const PITCH = 0.56;
const YAW = -0.66;
const VIA = SIZE / 2 - 0.2; // where the thread passes, in from the front corner
const WARM = 1.6; // seconds after the page opens before anything is built

const PLATE = new Color('#1d1f24');
const BLOCK = new Color('#343942');
const DEEP = new Color('#101215');
const STEEL = new Color('#9aa0a8');
const INK = new Color('#ecebe7');
const MUTE = new Color('#6b7280');
const GOLD = new Color('#a87a30');
const AMBER = new Color('#ffb224');

/** Gathers slabs into one coloured geometry, so a whole plate with everything on it is one draw. */
class Kit {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly col: number[] = [];
  private readonly idx: number[] = [];

  /** A slab standing on height z: centre x and y, width, height, depth, corner radius. */
  slab(c: Color, x: number, y: number, z: number, w: number, h: number, d: number, corner = 0.03, bevel = 0.008): void {
    const g = slabGeometry(w, h, d, Math.min(corner, w / 2, h / 2), Math.min(bevel, d / 2), corner > 0.08 ? 7 : 3, bevel > 0.01 ? 2 : 1);
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const at = this.pos.length / 3;
    for (let i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z + d / 2);
      this.nor.push(n.getX(i), n.getY(i), n.getZ(i));
      this.col.push(c.r, c.g, c.b);
    }
    const index = g.getIndex()!;
    for (let i = 0; i < index.count; i++) this.idx.push(at + index.getX(i));
    g.dispose();
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    return g;
  }
}

/** Places one instance by position and scale, straight into the buffer. */
function put(m: InstancedMesh, i: number, x: number, y: number, z: number, sx: number, sy: number, sz: number): void {
  const a = m.instanceMatrix.array;
  const o = i * 16;
  a[o] = sx;
  a[o + 5] = sy;
  a[o + 10] = sz;
  a[o + 12] = x;
  a[o + 13] = y;
  a[o + 14] = z;
  a[o + 15] = 1;
  m.instanceMatrix.needsUpdate = true;
}

function tint(m: InstancedMesh, i: number, a: Color, b: Color, v: number): void {
  const c = m.instanceColor!;
  c.setXYZ(i, a.r + (b.r - a.r) * v, a.g + (b.g - a.g) * v, a.b + (b.b - a.b) * v);
  c.needsUpdate = true;
}

/** A route of straight runs. `at` writes the point a share u of the way along it into `out`. */
function route(points: Array<[number, number]>): (u: number, out: Vector3) => void {
  const n = points.length;
  const xs = new Float32Array(points.map((p) => p[0]));
  const ys = new Float32Array(points.map((p) => p[1]));
  const ls = new Float32Array(n);
  for (let i = 1; i < n; i++) ls[i] = ls[i - 1]! + Math.hypot(xs[i]! - xs[i - 1]!, ys[i]! - ys[i - 1]!);
  const total = ls[n - 1]!;
  return (u, out) => {
    const d = Math.min(1, Math.max(0, u)) * total;
    let i = 1;
    while (i < n - 1 && ls[i]! < d) i++;
    const k = (d - ls[i - 1]!) / Math.max(1e-5, ls[i]! - ls[i - 1]!);
    out.x = xs[i - 1]! + (xs[i]! - xs[i - 1]!) * k;
    out.y = ys[i - 1]! + (ys[i]! - ys[i - 1]!) * k;
  };
}

interface Layer {
  group: Group;
  /** The plate and everything fixed to it. Its colour is turned down while another layer is in front. */
  mat: MeshPhysicalMaterial;
  rim: Mesh;
  tick(t: number, dt: number, live: number): void;
  /** 0 = waiting above, 1 = landed. */
  on: number;
  live: number;
  /** Set when the request passes, then fades. */
  flash: number;
  hover: number;
  light: number;
  z: number;
}

export class ProductStack implements WorldPart {
  private readonly ctx: EngineContext;
  private readonly tier: Tier;
  private readonly root = new Group();
  private readonly spin = new Group();
  private readonly lay = new Group();
  private readonly light = new DirectionalLight('#ffffff', 1.5);
  private readonly geometries: BufferGeometry[] = [];
  private readonly materials: Material[] = [];
  private readonly layers: Layer[] = [];
  private thread!: Mesh;
  private bead!: Mesh;
  private built = false;
  private ready = false;
  private stage: HTMLElement | null = null;
  private pin: HTMLElement | null = null;
  private layout = -1;
  private viewW = 1;
  private viewH = 1;
  private px = 0;
  private py = 0;
  private boxW = 1;
  private boxH = 1;
  private centre = 0;
  private span = 4.35;
  private zoom = 1;
  private yaw = YAW;
  private pitch = PITCH;
  private tiltX = 0;
  private tiltY = 0;
  private lean = 0;
  private enter = 0;
  private clock = 0;
  private beadZ = 0;
  private wasShown = false;
  private hovered = -1;

  private readonly inv = new Matrix4();
  private readonly from = new Vector3();
  private readonly dir = new Vector3();
  private readonly spot = new Vector3();

  constructor(ctx: EngineContext, tier: Tier) {
    this.ctx = ctx;
    this.tier = tier;
    this.lay.rotation.x = -Math.PI / 2;
    this.spin.add(this.lay);
    this.light.position.set(-3.2, 7.5, 5.5);
    if (tier === 1) {
      ctx.renderer.shadowMap.enabled = true;
      this.light.castShadow = true;
      this.light.shadow.mapSize.set(1024, 1024);
      this.light.shadow.bias = -0.0006;
      this.light.shadow.normalBias = 0.02;
      this.light.shadow.radius = 3;
    }
    this.root.add(this.spin, this.light, this.light.target);
    this.root.visible = false;
    ctx.scene.add(this.root);
  }

  setTier(): void {}

  resize(width: number, height: number): void {
    this.viewW = width;
    this.viewH = height;
    this.layout = -1;
  }

  mount(doc: Document): void {
    this.stage = doc.querySelector<HTMLElement>('[data-product-stage]');
    this.pin = this.stage?.closest<HTMLElement>('[data-skills-pin]') ?? null;
    this.layout = -1;
    this.wasShown = false;
    this.ctx.invalidate();
  }

  unmount(): void {
    this.stage = null;
    this.pin = null;
    this.root.visible = false;
  }

  // ---------- building ----------

  private lacquer(color: string | Color, colours = false): MeshPhysicalMaterial {
    const m = new MeshPhysicalMaterial({
      color,
      vertexColors: colours,
      roughness: 0.46,
      clearcoat: 0.55,
      clearcoatRoughness: 0.26,
      envMap: this.ctx.scene.environment,
      envMapIntensity: 0.62,
    });
    this.materials.push(m);
    return m;
  }

  private own<T extends BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  /** Moving or changing parts of one plate: the same small slab many times over. */
  private many(g: BufferGeometry, count: number, mat: Material, into: Group, c: Color): InstancedMesh {
    const m = new InstancedMesh(this.own(g), mat, count);
    m.instanceMatrix.setUsage(DynamicDrawUsage);
    m.frustumCulled = false;
    for (let i = 0; i < count; i++) {
      m.setColorAt(i, c);
      put(m, i, 0, 0, 0, 0, 0, 0);
    }
    into.add(m);
    return m;
  }

  private build(): void {
    this.built = true;
    const moving = this.lacquer('#ffffff');
    const accent = this.lacquer(AMBER);
    const rimGeo = this.own(slabGeometry(SIZE + 0.05, SIZE + 0.05, 0.035, 0.2, 0.008, 7, 1));

    const layer = (fill: (kit: Kit, group: Group) => Layer['tick']): void => {
      const group = new Group();
      const kit = new Kit();
      kit.slab(PLATE, 0, 0, -THICK, SIZE, SIZE, THICK, 0.18, 0.024);
      // The collar the thread runs through.
      kit.slab(GOLD, VIA, -VIA, 0, 0.17, 0.17, 0.03, 0.085);
      const tick = fill(kit, group);
      const mat = this.lacquer('#ffffff', true);
      const mesh = new Mesh(this.own(kit.build()), mat);
      const rim = new Mesh(rimGeo, accent);
      rim.position.z = -THICK / 2 - 0.0175;
      group.add(mesh, rim);
      if (this.tier === 1) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
      this.lay.add(group);
      this.layers.push({ group, mat, rim, tick, on: 0, live: 0, flash: 0, hover: 0, light: 0, z: 0 });
    };

    // ---------- 0 Cloud: nine servers, each with its own load ----------
    layer((kit, group) => {
      const tall = [0.46, 0.34, 0.52, 0.3, 0.58, 0.4, 0.38, 0.3, 0.44];
      for (let i = 0; i < 9; i++) {
        const x = ((i % 3) - 1) * 0.72 - 0.06;
        const y = (1 - Math.floor(i / 3)) * 0.72 + 0.06;
        const h = tall[i]!;
        kit.slab(BLOCK, x, y, 0, 0.54, 0.54, h, 0.05, 0.02);
        for (let v = 0; v < 3; v++) kit.slab(DEEP, x - 0.06, y + 0.12 - v * 0.09, h, 0.3, 0.035, 0.006, 0.015, 0.002);
        for (let d = 0.09; d < h - 0.05; d += 0.11) kit.slab(DEEP, x - 0.02, y - 0.272, d, 0.4, 0.012, 0.045, 0.004, 0.002);
      }
      const lamps = this.many(slabGeometry(0.075, 0.075, 0.03, 0.037, 0.008, 5, 1), 9, moving, group, BLOCK);
      const load = new Float32Array(9);
      return (t, dt, live) => {
        for (let i = 0; i < 9; i++) {
          // Work arrives at one server after another, and the lamp stays warm for a while.
          const turn = (t * 3.1 + i * 3.7) % 9;
          load[i] = turn < 1 ? 1 : damp(load[i]!, 0, 2.2, dt);
          const x = ((i % 3) - 1) * 0.72 - 0.06;
          const y = (1 - Math.floor(i / 3)) * 0.72 + 0.06;
          put(lamps, i, x + 0.18, y - 0.17, tall[i]! + 0.015, 1, 1, 1);
          tint(lamps, i, MUTE, AMBER, load[i]! * live);
        }
      };
    });

    // ---------- 1 Automation: one event sets off two jobs, and both report back ----------
    layer((kit, group) => {
      const spots: Array<[number, number]> = [[-0.84, 0.1], [-0.04, 0.72], [-0.04, -0.52], [0.8, 0.1]];
      const run = (x0: number, y0: number, x1: number, y1: number): void =>
        kit.slab(STEEL, (x0 + x1) / 2, (y0 + y1) / 2, 0, Math.abs(x1 - x0) + 0.035, Math.abs(y1 - y0) + 0.035, 0.022, 0.017, 0.004);
      for (const s of [1, 2]) {
        const y = spots[s]![1];
        run(-0.6, 0.1, -0.44, 0.1);
        run(-0.44, 0.1, -0.44, y);
        run(-0.44, y, -0.3, y);
        run(0.22, y, 0.38, y);
        run(0.38, y, 0.38, 0.1);
        run(0.38, 0.1, 0.6, 0.1);
      }
      for (const [i, s] of spots.entries()) {
        kit.slab(BLOCK, s[0], s[1], 0, 0.52, 0.42, 0.2, 0.07, 0.02);
        kit.slab(INK, s[0] + 0.05, s[1] + 0.07, 0.2, 0.24, 0.04, 0.008, 0.02, 0.003);
        kit.slab(MUTE, s[0] + 0.02 - (i % 2) * 0.02, s[1] - 0.03, 0.2, 0.18, 0.032, 0.008, 0.016, 0.003);
      }
      const lamps = this.many(slabGeometry(0.07, 0.07, 0.02, 0.035, 0.006, 5, 1), 4, moving, group, BLOCK);
      const beads = this.many(new SphereGeometry(0.05, 14, 10), 2, moving, group, AMBER);
      const ways = [1, 2].map((s) => {
        const y = spots[s]![1];
        return route([[-0.6, 0.1], [-0.44, 0.1], [-0.44, y], [-0.3, y], [0.22, y], [0.38, y], [0.38, 0.1], [0.6, 0.1]]);
      });
      const heat = new Float32Array(4);
      return (t, dt, live) => {
        const u = ((t * 0.42) % 1) * 1.25;
        const near = u < 0.08 ? 0 : u > 0.36 && u < 0.56 ? 1 : u > 0.94 && u < 1.1 ? 3 : -1;
        for (let i = 0; i < 4; i++) {
          const lit = near === i || (near === 1 && i === 2);
          heat[i] = lit ? 1 : damp(heat[i]!, 0, 3, dt);
          put(lamps, i, spots[i]![0] - 0.17, spots[i]![1] + 0.07, 0.21, 1, 1, 1);
          tint(lamps, i, MUTE, AMBER, heat[i]! * live);
        }
        for (let i = 0; i < 2; i++) {
          ways[i]!(u, this.spot);
          // Inside a block the bead is out of sight: the block has it.
          const s = u > 1 || (u > 0.4 && u < 0.53) ? 0 : live;
          put(beads, i, this.spot.x, this.spot.y, 0.05, s, s, s);
        }
      };
    });

    // ---------- 2 AI systems: a processor with its memory beside it ----------
    layer((kit, group) => {
      const S = 6;
      kit.slab(BLOCK, 0, 0.06, 0, 1.18, 1.18, 0.13, 0.07, 0.024);
      kit.slab(STEEL, 0, 0.06, 0.13, 0.78, 0.78, 0.04, 0.04, 0.012);
      kit.slab(DEEP, 0, 0.06, 0.17, 0.71, 0.71, 0.012, 0.03, 0.004);
      for (const side of [-1, 1]) {
        for (let i = 0; i < 9; i++) {
          const a = (i - 4) * 0.118;
          kit.slab(GOLD, side * 0.64, 0.06 + a, 0, 0.14, 0.045, 0.035, 0.01, 0.004);
          kit.slab(GOLD, a, 0.06 + side * 0.64, 0, 0.045, 0.14, 0.035, 0.01, 0.004);
          if (i % 2 === 0) kit.slab(GOLD, side * 0.78, 0.06 + a, 0, 0.16, 0.016, 0.01, 0.006, 0.003);
        }
        for (let i = 0; i < 3; i++) kit.slab(BLOCK, side * 1.0, 0.06 + (i - 1) * 0.4, 0, 0.26, 0.3, 0.09, 0.03, 0.012);
      }
      const cells = this.many(slabGeometry(0.094, 0.094, 0.05, 0.016, 0.008, 3, 1), S * S, moving, group, DEEP);
      const heat = new Float32Array(S * S);
      return (t, dt, live) => {
        for (let i = 0; i < heat.length; i++) {
          const x = i % S;
          const y = Math.floor(i / S);
          const wave = Math.max(0, Math.sin(x * 0.9 - t * 3) * Math.cos(y * 1.1 + t * 1.7 + x * 0.4));
          heat[i] = damp(heat[i]!, wave * live, 8, dt);
          const h = heat[i]!;
          put(cells, i, (x - 2.5) * 0.112, 0.06 + (2.5 - y) * 0.112, 0.19 + h * 0.07, 1, 1, 1);
          tint(cells, i, BLOCK, AMBER, h);
        }
      };
    });

    // ---------- 3 Full-stack SaaS: a dashboard whose figures stand up off the page ----------
    layer((kit, group) => {
      kit.slab(STEEL, 0, 0.08, 0, 2.2, 1.86, 0.05, 0.09, 0.014);
      kit.slab(DEEP, 0, 0.08, 0.05, 2.13, 1.79, 0.012, 0.07, 0.004);
      const z = 0.062;
      for (let i = 0; i < 3; i++) kit.slab(i ? MUTE : AMBER, -0.97 + i * 0.09, 0.88, z, 0.05, 0.05, 0.014, 0.025, 0.004);
      kit.slab(BLOCK, 0.1, 0.88, z, 0.8, 0.07, 0.014, 0.035, 0.004);
      kit.slab(BLOCK, -0.79, -0.03, z, 0.42, 1.46, 0.024, 0.04, 0.006);
      for (let i = 0; i < 5; i++) kit.slab(i === 1 ? INK : MUTE, -0.8 + (i % 2) * 0.02, 0.54 - i * 0.17, z + 0.024, 0.26 - (i % 2) * 0.05, 0.04, 0.01, 0.02, 0.003);
      kit.slab(INK, -0.17, 0.62, z, 0.6, 0.075, 0.014, 0.025, 0.004);
      kit.slab(MUTE, -0.25, 0.5, z, 0.44, 0.045, 0.012, 0.02, 0.004);
      for (let i = 0; i < 3; i++) {
        kit.slab(BLOCK, 0.24, -0.33 - i * 0.18, z, 1.42, 0.13, 0.024, 0.03, 0.006);
        kit.slab(INK, -0.24, -0.33 - i * 0.18, z + 0.024, 0.3 - i * 0.04, 0.035, 0.008, 0.016, 0.003);
        kit.slab(MUTE, 0.34, -0.33 - i * 0.18, z + 0.024, 0.34, 0.03, 0.008, 0.015, 0.003);
      }
      const bars = this.many(slabGeometry(0.13, 0.13, 1, 0.025, 0.01, 3, 1), 7, moving, group, BLOCK);
      const button = this.many(slabGeometry(0.34, 0.12, 0.05, 0.06, 0.014, 6, 2), 1, moving, group, AMBER);
      const high = new Float32Array(7);
      return (t, dt, live) => {
        const beat = Math.floor(t / 1.7);
        for (let i = 0; i < 7; i++) {
          const s = Math.sin((beat * 7 + i) * 12.9898) * 43758.5453;
          const want = 0.12 + (0.1 + i * 0.045 + (s - Math.floor(s)) * 0.16) * live;
          high[i] = damp(high[i]!, want, 6, dt);
          put(bars, i, -0.38 + i * 0.205, 0.12, z + high[i]! / 2, 1, 1, high[i]!);
          tint(bars, i, i === 6 ? AMBER : STEEL, AMBER, 0);
        }
        const press = Math.max(0, Math.sin(((t % 1.7) / 0.35) * Math.PI)) * ((t % 1.7) < 0.35 ? live : 0);
        put(button, 0, 0.75, 0.62, z + 0.025 - press * 0.02, 1, 1, 1);
      };
    });

    // ---------- 4 Mobile: one app on two phones ----------
    layer((kit, group) => {
      const at = [-0.56, 0.42];
      for (let k = 0; k < 2; k++) {
        const x = at[k]!;
        kit.slab(STEEL, x, 0.06, 0, 0.88, 1.86, 0.1, k ? 0.1 : 0.16, 0.03);
        kit.slab(DEEP, x, 0.06, 0.1, 0.81, 1.79, 0.01, k ? 0.075 : 0.135, 0.004);
        kit.slab(BLOCK, x, 0.87, 0.11, k ? 0.06 : 0.22, 0.05, 0.01, 0.025, 0.003);
        kit.slab(INK, x - 0.11, 0.7, 0.11, 0.42, 0.07, 0.012, 0.025, 0.004);
        kit.slab(MUTE, x - 0.16, 0.59, 0.11, 0.32, 0.04, 0.01, 0.02, 0.003);
        for (let i = 0; i < 4; i++) kit.slab(i ? MUTE : INK, x + (i - 1.5) * 0.18, -0.73, 0.11, 0.07, 0.07, 0.01, 0.02, 0.003);
      }
      const cards = this.many(slabGeometry(0.68, 0.23, 0.03, 0.05, 0.01, 5, 1), 6, moving, group, BLOCK);
      const button = this.many(slabGeometry(0.68, 0.15, 0.05, 0.07, 0.014, 6, 2), 2, moving, group, AMBER);
      const lift = new Float32Array(6);
      return (t, dt, live) => {
        for (let k = 0; k < 2; k++) {
          // The two phones run the same thing, a breath apart.
          const c = (t - k * 0.16) % 3.2;
          for (let i = 0; i < 3; i++) {
            const j = k * 3 + i;
            const up = c > 0.2 + i * 0.22 && c < 1.0 + i * 0.22 ? live : 0;
            lift[j] = damp(lift[j]!, up, 9, dt);
            put(cards, j, at[k]!, 0.38 - i * 0.28, 0.125 + lift[j]! * 0.14, 1, 1, 1);
            tint(cards, j, BLOCK, INK, 0.12 + lift[j]! * 0.75);
          }
          const press = c > 2.1 && c < 2.45 ? Math.sin(((c - 2.1) / 0.35) * Math.PI) * live : 0;
          put(button, k, at[k]!, -0.52, 0.135 - press * 0.028, 1 - press * 0.05, 1 - press * 0.05, 1);
        }
      };
    });

    this.thread = new Mesh(this.own(new CylinderGeometry(0.016, 0.016, 1, 10)), accent);
    this.thread.rotation.x = Math.PI / 2;
    this.thread.position.set(VIA, -VIA, 0);
    this.bead = new Mesh(this.own(new SphereGeometry(0.065, 18, 14)), accent);
    this.bead.position.set(VIA, -VIA, 0);
    this.lay.add(this.thread, this.bead);

    void compileLit(this.ctx, this.root).then(() => {
      this.ready = true;
      this.ctx.invalidate();
    });
  }

  // ---------- the frame ----------

  private measure(): void {
    if (!this.stage || !this.pin) return;
    const s = this.stage.getBoundingClientRect();
    const p = this.pin.getBoundingClientRect();
    this.px = s.left + s.width / 2;
    this.py = s.top - p.top + s.height / 2;
    this.boxW = s.width;
    this.boxH = s.height;
  }

  update(input: FrameInput): boolean {
    if (this.stage && !this.built && !input.reducedMotion && (input.time - motion.mountedAt > WARM || input.scroll > this.viewH * 0.5)) this.build();
    const active = this.stage !== null && this.ready && !input.reducedMotion && motion.skillIn > 0.02 && motion.skillOut < 0.98;
    this.root.visible = active;
    if (!active) {
      const changed = this.wasShown;
      this.wasShown = false;
      return changed;
    }
    if (this.layout !== motion.layout) {
      this.layout = motion.layout;
      this.measure();
    }
    const first = !this.wasShown;
    this.wasShown = true;
    const dt = first ? 10 : input.dt;
    const t = input.time;
    const step = motion.skill;
    const whole = step >= N;
    this.enter = damp(this.enter, motion.skillIn, 9, dt);
    this.lean = damp(this.lean, motion.skillLean, 4, dt);
    const near = input.pointerInside && motion.skillIn > 0.9 && motion.skillOut < 0.1;
    this.tiltX = damp(this.tiltX, near ? -input.pointerY * 0.08 : 0, 4, dt);
    this.tiltY = damp(this.tiltY, near ? input.pointerX * 0.16 : 0, 4, dt);
    if (near && input.pointerMoved) this.hovered = this.pick(input);
    else if (!near) this.hovered = -1;

    // ---- where each plate belongs ----
    const front = whole ? this.hovered : step;
    const gap = whole ? TIGHT : GAP;
    let z = 0;
    let top = 0;
    for (let i = 0; i < N; i++) {
      const l = this.layers[i]!;
      const landed = i <= step ? 1 : 0;
      l.on = damp(l.on, landed, landed ? 5.5 : 7, dt);
      l.z = damp(l.z, z, 6, dt);
      l.hover = damp(l.hover, i === this.hovered ? 1 : 0, 9, dt);
      l.live = damp(l.live, i === front || (whole && this.hovered < 0) ? 1 : 0, 5, dt);
      l.flash = damp(l.flash, 0, 2.4, dt);
      // The plate in front is fully lit; the ones under it step back.
      l.light = damp(l.light, i === front ? 1 : whole && front < 0 ? 0.82 + l.flash * 0.3 : 0.42, 5, dt);
      l.mat.color.setScalar(l.light);
      const p = smooth(l.on);
      l.group.visible = l.on > 0.01;
      l.group.position.set(0, l.hover * -0.12, l.z + (1 - p) * 1.5);
      l.group.scale.setScalar(Math.max(0.001, smooth(l.on * 1.5)));
      l.group.rotation.z = (1 - p) * 0.7;
      const rim = Math.max(i === front ? l.on : 0, l.flash);
      l.rim.visible = rim > 0.02;
      l.rim.scale.set(0.975 + 0.025 * smooth(rim), 0.975 + 0.025 * smooth(rim), 1);
      if (l.group.visible) l.tick(t, Math.min(dt, 0.1), l.live);
      if (i <= step) top = l.z;
      z += gap + (i === front && i < N - 1 ? ROOM : 0);
    }

    // ---- the thread and the request on it ----
    this.clock = whole ? this.clock + Math.min(dt, 0.1) : 0;
    const reach = Math.max(0.2, top + 0.24);
    this.thread.scale.y = reach + THICK;
    this.thread.position.z = (reach - THICK) / 2;
    const before = this.beadZ;
    if (whole) {
      // Down to the ground, a pause, and back up.
      const c = this.clock % 5;
      const u = c < 2 ? 1 - smooth(c / 2) : c < 2.5 ? 0 : c < 4.5 ? smooth((c - 2.5) / 2) : 1;
      this.beadZ = damp(this.beadZ, u * reach, 14, dt);
    } else this.beadZ = damp(this.beadZ, top + 0.05, 5, dt);
    for (let i = 0; i < N; i++) {
      const l = this.layers[i]!;
      if ((before - l.z) * (this.beadZ - l.z) < 0 && !first) l.flash = 1;
    }
    this.bead.position.z = this.beadZ;

    // ---- the view: close to the plate that is landing, then back to take in the whole ----
    const tall = this.layers[N - 1]!.z;
    this.centre = damp(this.centre, whole ? tall / 2 : this.layers[step]!.z * 0.86 + 0.16, 4, dt);
    this.zoom = damp(this.zoom, whole ? (front < 0 ? 0.96 : 0.86) : step < 1 ? 1.5 : 1.34, 3.6, dt);
    this.yaw = damp(this.yaw, YAW + (whole ? 0.5 : step * 0.1), 3.2, dt);
    const wpp = (2 * Math.tan(MathUtils.degToRad(this.ctx.camera.fov / 2)) * CAM_Z) / Math.max(1, this.viewH);
    this.pitch = damp(this.pitch, PITCH + (whole ? 0.08 : 0), 3.2, dt);
    // Close up the plate may use the whole width of the stage, and never more.
    // A phone has little width, so there one plate uses the page margins too, and the whole stack does not.
    this.span = damp(this.span, this.viewW < 900 ? (whole ? 4.7 : 3.8) : 4.35, 3.6, dt);
    const scale = Math.min(((this.boxH * wpp) / 5.9) * this.zoom, (this.boxW * wpp) / this.span);
    const pitch = this.pitch + this.tiltX;
    const y = this.py + (1 - motion.skillIn - motion.skillOut) * motion.view;
    this.root.position.set((this.px - this.viewW / 2) * wpp, (this.viewH / 2 - y) * wpp - this.centre * Math.cos(pitch) * scale, 0);
    this.spin.rotation.set(pitch, this.yaw + this.tiltY + this.lean * 0.16 - (1 - smooth(this.enter)) * 0.8, 0);
    this.spin.scale.setScalar(scale);
    if (this.light.castShadow) {
      const cam = this.light.shadow.camera;
      const r = scale * 3.6;
      if (Math.abs(cam.right - r) > 0.05) {
        cam.left = cam.bottom = -r;
        cam.right = cam.top = r;
        cam.near = 1;
        cam.far = 24;
        cam.updateProjectionMatrix();
      }
    }
    return true;
  }

  /** The topmost landed plate under the pointer, or -1. */
  private pick(input: FrameInput): number {
    this.inv.copy(this.lay.matrixWorld).invert();
    this.from.setFromMatrixPosition(this.ctx.camera.matrixWorld);
    this.dir.set(input.pointerX, input.pointerY, 0.5).unproject(this.ctx.camera).sub(this.from);
    this.from.applyMatrix4(this.inv);
    this.dir.transformDirection(this.inv);
    for (let i = Math.min(N - 1, motion.skill); i >= 0; i--) {
      const k = (this.layers[i]!.z - this.from.z) / this.dir.z;
      const x = this.from.x + this.dir.x * k;
      const y = this.from.y + this.dir.y * k;
      if (k > 0 && Math.abs(x) < SIZE / 2 && Math.abs(y) < SIZE / 2) return i;
    }
    return -1;
  }

  dispose(): void {
    this.ctx.scene.remove(this.root);
    for (const l of this.layers) l.group.traverse((o) => o instanceof InstancedMesh && o.dispose());
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    this.light.dispose();
    this.geometries.length = 0;
    this.materials.length = 0;
    this.layers.length = 0;
  }
}
