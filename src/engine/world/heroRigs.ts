import {
  BoxGeometry,
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  DynamicDrawUsage,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  MathUtils,
  Mesh,
  MeshPhysicalMaterial,
  Path,
  Shape,
  SphereGeometry,
  type BufferGeometry,
  type Material,
} from 'three';
import { slabGeometry } from './slab';

/**
 * The six objects of the home hero, one per role in the typed line. Each is a small machine that
 * does what the role does, and most of them are driven by the typed line itself: a letter typed
 * is a token written, a cell lit, or a key pressed. HeroField.ts stages them; this file only
 * builds them and moves their parts. Nothing in a tick allocates.
 */

/** What a rig is told every frame. One object, reused. */
export interface Beat {
  /** Seconds since this role came forward. */
  k: number;
  dt: number;
  t: number;
  /** Letters typed since the role came forward, and seconds since the last one. */
  n: number;
  quiet: number;
  /** The key struck in this frame, or an empty string. */
  key: string;
}

export interface Rig {
  obj: Group;
  tick(b: Beat): void;
}

export const smooth = (t: number): number => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};
export const backOut = (t: number): number => {
  const x = Math.min(1, Math.max(0, t)) - 1;
  return 1 + 2.2 * x * x * x + 1.2 * x * x;
};
export const damp = (a: number, b: number, l: number, dt: number): number => a + (b - a) * (1 - Math.exp(-l * dt));

/** A fixed scatter: the same index always gives the same value in 0..1. */
const scatter = (n: number): number => {
  const s = Math.sin(n * 127.1 + 3.7) * 43758.5453;
  return s - Math.floor(s);
};

const INK = new Color('#ecebe7');
const MUTE = new Color('#6b7280');
const DARK = new Color('#24272c');
const GOLD = new Color('#a87a30');
const AMBER = new Color('#ffb224');

/** Writes one instance as a position and a scale, straight into the buffer. */
function put(m: InstancedMesh, i: number, x: number, y: number, z: number, sx: number, sy = sx, sz = sx): void {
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

/** Colours one instance on the way from a to b. */
function tint(m: InstancedMesh, i: number, a: Color, b: Color, v: number): void {
  const c = m.instanceColor!;
  c.setXYZ(i, a.r + (b.r - a.r) * v, a.g + (b.g - a.g) * v, a.b + (b.b - a.b) * v);
  c.needsUpdate = true;
}

/** Tokens of text laid out once in lines: x (left edge), y, width, for each token. */
function setText(lines: number[], left: number, top: number, lead: number, unit: number): Float32Array {
  const out: number[] = [];
  lines.forEach((count, l) => {
    let x = left + (l % 3 === 0 ? 0 : unit * 0.9);
    for (let i = 0; i < count; i++) {
      const w = unit * (0.7 + scatter(l * 9 + i) * 0.9);
      out.push(x, top - l * lead, w);
      x += w + unit * 0.26;
    }
  });
  return new Float32Array(out);
}

export function buildRigs(own: { geo<T extends BufferGeometry>(g: T): T; mat<T extends Material>(m: T): T }, seg: number): Rig[] {
  const { geo, mat } = own;
  // Screens and what is on them take only a trace of the room (gloss): tilted toward the ceiling light,
  // a fully lacquered screen turns into a white mirror and hides its own picture.
  const lacquer = (color: string, roughness: number, metalness = 0, emissive = '#000000', gloss = 1): MeshPhysicalMaterial =>
    mat(new MeshPhysicalMaterial({ color, roughness, metalness, emissive, clearcoat: gloss, clearcoatRoughness: 0.06, specularIntensity: gloss }));
  const ceramic = lacquer('#ebe9e4', 0.32);
  const graphite = lacquer('#1c1e22', 0.42, 0.08, '#000000', 0.35);
  const steel = lacquer('#b9bdc3', 0.3, 1);
  const gold = lacquer('#e3b565', 0.42, 0.6);
  const accent = lacquer('#ffb224', 0.28);
  const glass = lacquer('#0a0b0d', 0.1, 0, '#08090b', 0.07);
  const panel = lacquer('#2b2f36', 0.45, 0, '#111317', 0.2);
  const slot = lacquer('#15181c', 0.5, 0, '#090a0c', 0.2);
  const ink = lacquer('#ecebe7', 0.4, 0, '#4a4a48', 0.3);
  const mute = lacquer('#6b7280', 0.45, 0, '#1b1e24', 0.3);
  // Coloured per instance: tokens, cells, traces, keys, lamps.
  const tinted = lacquer('#ffffff', 0.34, 0, '#000000', 0.3);

  const many = (g: BufferGeometry, count: number, into: Group, c = DARK): InstancedMesh => {
    const m = new InstancedMesh(geo(g), tinted, count);
    m.instanceMatrix.setUsage(DynamicDrawUsage);
    // The instances move and grow, so a bounding sphere taken once would be wrong later.
    m.frustumCulled = false;
    for (let i = 0; i < count; i++) {
      m.setColorAt(i, c);
      put(m, i, 0, 0, 0, 0);
    }
    into.add(m);
    return m;
  };
  const add = (into: Group, g: BufferGeometry, m: Material, x = 0, y = 0, z = 0): Mesh => {
    const mesh = new Mesh(geo(g), m);
    mesh.position.set(x, y, z);
    into.add(mesh);
    return mesh;
  };
  /** A piece of interface: a thin rounded slab. */
  const block = (into: Group, w: number, h: number, m: Material, x: number, y: number, z: number, corner = 0.03): Mesh =>
    add(into, slabGeometry(w, h, 0.018, Math.min(corner, w / 2, h / 2), 0.005, 4, 1), m, x, y, z);
  /** Five bars that grow from one baseline, the last in the accent. */
  const chart = (into: Group, x: number, y: number, z: number, step: number, high: number) => {
    const m = many(new BoxGeometry(1, 1, 1), 5, into, MUTE);
    m.setColorAt(4, AMBER);
    return (p: number): void => {
      for (let i = 0; i < 5; i++) {
        const h = high * (0.42 + 0.145 * i - (i === 2 ? 0.14 : 0)) * backOut((p - i * 0.12) / 0.6);
        put(m, i, x + i * step, y + h / 2, z, step * 0.58, Math.max(0.001, h), 0.02);
      }
    };
  };

  // ---------- 0 Software Engineer: brackets that open, take in the code being typed, and close on it ----------
  const code = (): Rig => {
    const obj = new Group();
    const arm = geo(new CapsuleGeometry(0.085, 0.495, 8 * seg, 8 * seg));
    const sides = [-1, 1].map((s) => {
      const side = new Group();
      for (const up of [-1, 1]) {
        const m = new Mesh(arm, ceramic);
        m.position.set(s * 0.53, up * 0.17, 0);
        m.rotation.z = Math.atan2(s * 0.36, up * 0.34);
        side.add(m);
      }
      obj.add(side);
      return side;
    });
    const slash = add(obj, new CapsuleGeometry(0.085, 0.8, 8 * seg, 8 * seg), accent);
    slash.rotation.z = -0.34;
    const text = setText([4, 3, 3, 4], -0.4, 0.27, 0.18, 0.14);
    const count = text.length / 3;
    const tokens = many(slabGeometry(1, 0.095, 0.1, 0.045, 0.03, 5, 3), count, obj, INK);
    for (let i = 0; i < count; i++) tint(tokens, i, i % 5 === 1 ? AMBER : i % 3 === 2 ? MUTE : INK, INK, 0);
    const v = new Float32Array(count);
    let open = 0;
    let kick = 0;
    return {
      obj,
      tick(b) {
        const writing = b.n > 0 && b.quiet < 0.5 ? 1 : 0;
        open = damp(open, writing, writing ? 11 : 7, b.dt);
        kick = b.key ? 1 : damp(kick, 0, 16, b.dt);
        for (let s = 0; s < 2; s++) sides[s]!.position.x = (s * 2 - 1) * (0.15 * open + 0.016 * kick);
        for (let i = 0; i < count; i++) {
          v[i] = damp(v[i]!, writing && i * 2 < b.n ? 1 : 0, writing ? 15 : 11, b.dt);
          const p = v[i]!;
          const w = text[i * 3 + 2]!;
          const x = (text[i * 3]! + w / 2) * (writing ? 1 : p);
          put(tokens, i, x, text[i * 3 + 1]!, (1 - p) * (writing ? 0.5 : 0), w * p, p, p);
        }
        // The slash stands up again out of the finished lines, with one turn.
        const up = smooth(1.25 - open * 1.6);
        slash.visible = up > 0.01;
        slash.scale.setScalar(Math.max(0.001, up));
        slash.rotation.y = (1 - up) * Math.PI;
      },
    };
  };

  // ---------- 1 AI & LLM Engineer: a processor whose cells attend to every token that comes in ----------
  const chip = (): Rig => {
    const obj = new Group();
    const SIDE = 8;
    const PER = 9;
    add(obj, slabGeometry(1.02, 1.02, 0.12, 0.07, 0.03, 6, 3), graphite);
    add(obj, slabGeometry(0.64, 0.64, 0.05, 0.03, 0.012, 4, 2), steel, 0, 0, 0.075);
    add(obj, slabGeometry(0.58, 0.58, 0.02, 0.02, 0.004, 4, 1), glass, 0, 0, 0.094);
    add(obj, new CylinderGeometry(0.022, 0.022, 0.012, 20), gold, -0.43, 0.43, 0.062).rotation.x = Math.PI / 2;
    // Pins and the traces that lead from them to the die, one of each per lane.
    const pins = new InstancedMesh(geo(new BoxGeometry(1, 1, 1)), gold, PER * 4);
    const traces = many(new BoxGeometry(1, 1, 1), PER * 4, obj, GOLD);
    for (let i = 0; i < PER * 4; i++) {
      const s = (i / PER) | 0;
      const along = ((i % PER) - (PER - 1) / 2) * 0.1;
      const dir = s < 2 ? 1 : -1;
      const flat = s % 2 === 0;
      put(pins, i, flat ? dir * 0.56 : along, flat ? along : dir * 0.56, -0.015, flat ? 0.13 : 0.046, flat ? 0.046 : 0.13, 0.03);
      const reach = Math.abs(along) > 0.31 ? 0 : 1;
      put(traces, i, flat ? dir * 0.405 : along, flat ? along : dir * 0.405, 0.062, reach * (flat ? 0.14 : 0.014), reach * (flat ? 0.014 : 0.14), 0.008);
    }
    pins.frustumCulled = false;
    obj.add(pins);
    const cells = many(slabGeometry(0.058, 0.058, 0.03, 0.01, 0.005, 3, 1), SIDE * SIDE, obj);
    const heat = new Float32Array(SIDE * SIDE);
    const lane = new Float32Array(PER * 4);
    let step = 0;
    return {
      obj,
      tick(b) {
        // One letter is one token: it lights its own column, and the earlier columns it attends to.
        if (b.key) {
          step++;
          const col = step % SIDE;
          for (let r = 0; r < SIDE; r++) {
            for (let c = 0; c < SIDE; c++) {
              const w = scatter(step * 31 + r * 8 + c);
              if (c === col ? w > 0.55 : w > 0.965) heat[r * SIDE + c] = 1;
            }
          }
          for (let i = 0; i < 5; i++) lane[(scatter(step * 7 + i) * PER * 4) | 0] = 1;
        }
        // Between lines it idles: a slow diagonal pass, so the die never looks dead.
        const idle = smooth((b.quiet - 0.4) / 0.8);
        for (let i = 0; i < heat.length; i++) {
          const x = i % SIDE;
          const y = (i / SIDE) | 0;
          const pass = Math.max(0, Math.sin((x + y) * 0.55 - b.t * 3.2) - 0.55) * 1.7 * (0.35 + scatter(i) * 0.65);
          heat[i] = damp(heat[i]!, pass * idle, heat[i]! > pass * idle ? 5 : 9, b.dt);
          const h = heat[i]!;
          put(cells, i, (x - 3.5) * 0.068, (3.5 - y) * 0.068, 0.115 + h * 0.05, 1);
          tint(cells, i, DARK, AMBER, h);
        }
        for (let i = 0; i < lane.length; i++) {
          lane[i] = damp(lane[i]!, 0, 5, b.dt);
          tint(traces, i, GOLD, INK, lane[i]!);
        }
      },
    };
  };

  // ---------- 2 Web & Mobile App Developer: one interface, laid out for a browser, then reflowed into a phone ----------
  const web = (): Rig => {
    const obj = new Group();
    const page = new Group();
    page.position.set(-0.1, 0.07, -0.08);
    obj.add(page);
    add(page, slabGeometry(1.36, 0.92, 0.05, 0.05, 0.014, 6, 3), steel);
    block(page, 1.31, 0.87, glass, 0, 0, 0.02, 0.035);
    const phone = new Group();
    phone.position.set(0.5, -0.12, 0.24);
    obj.add(phone);
    add(phone, slabGeometry(0.47, 0.96, 0.07, 0.085, 0.022, 8, 3), steel);
    block(phone, 0.435, 0.925, glass, 0, 0, 0.03, 0.07);
    block(phone, 0.12, 0.028, graphite, 0, 0.42, 0.044, 0.014);
      const parts: Array<[Mesh, number, number, number]> = [];
    const part = (into: Group, w: number, h: number, m: Material, x: number, y: number, at: number, corner?: number): Mesh => {
      const z = 0.048;
      const mesh = block(into, w, h, m, x, y, z, corner);
      parts.push([mesh, z, at, into === page ? 0.3 : 0.16]);
      return mesh;
    };
    for (let i = 0; i < 3; i++) part(page, 0.034, 0.034, i ? mute : accent, -0.6 + i * 0.055, 0.385, 0.15 + i * 0.05, 0.017);
    part(page, 0.44, 0.045, panel, 0, 0.385, 0.3, 0.022);
    part(page, 0.52, 0.07, ink, -0.34, 0.24, 0.45, 0.02);
    part(page, 0.38, 0.04, mute, -0.41, 0.15, 0.55, 0.015);
    part(page, 0.2, 0.08, accent, -0.5, 0.045, 0.75, 0.04);
    part(page, 0.36, 0.34, panel, 0.17, 0.12, 0.6);
    for (let i = 0; i < 3; i++) part(page, 0.32, 0.26, slot, -0.46 + i * 0.36, -0.26, 0.6 + i * 0.1);
    part(phone, 0.26, 0.042, ink, -0.05, 0.335, 1.55, 0.015);
    part(phone, 0.17, 0.028, mute, -0.095, 0.28, 1.65, 0.012);
    const button = part(phone, 0.36, 0.085, accent, 0, -0.36, 2.35, 0.042);
    const bars = chart(page, 0.05, -0.02, 0.065, 0.06, 0.24);
    // Three cards. They start as a row on the page and end as a column on the phone.
    const cards = [0, 1, 2].map(() => {
      const g = new Group();
      block(g, 0.32, 0.26, panel, 0, 0, 0, 0.03);
      block(g, 0.18, 0.04, ink, -0.03, 0.04, 0.014, 0.015);
      block(g, 0.12, 0.03, mute, -0.06, -0.04, 0.014, 0.012);
      obj.add(g);
      return g;
    });
    return {
      obj,
      tick(b) {
        for (const [m, z, at, from] of parts) {
          const p = smooth((b.k - at) / 0.4);
          m.visible = p > 0.01;
          m.scale.setScalar(Math.max(0.001, backOut((b.k - at) / 0.5)));
          m.position.z = z + (1 - p) * from;
        }
        bars(b.k - 0.9);
        for (let i = 0; i < 3; i++) {
          const g = cards[i]!;
          const p = backOut((b.k - 0.8 - i * 0.1) / 0.5);
          const go = smooth((b.k - 1.75 - i * 0.16) / 0.75);
          g.visible = p > 0.01;
          g.position.set(
            MathUtils.lerp(-0.56 + i * 0.36, 0.5, go),
            MathUtils.lerp(-0.19, 0.035 - i * 0.165, go),
            MathUtils.lerp(-0.008, 0.292, go) + Math.sin(go * Math.PI) * 0.34,
          );
          g.scale.set(p * MathUtils.lerp(1, 1.12, go), p * MathUtils.lerp(1, 0.56, go), 1);
        }
        // The button is pressed once, when the layout has settled.
        const press = Math.sin(Math.min(1, Math.max(0, (b.k - 3.2) / 0.32)) * Math.PI);
        button.position.z -= press * 0.012;
        button.scale.multiplyScalar(1 - press * 0.12);
      },
    };
  };

  // ---------- 3 Cloud Solutions Architect: servers scale out, one fails, traffic moves, it recovers ----------
  const cloud = (): Rig => {
    const obj = new Group();
    const top = new Group();
    top.position.y = 0.26;
    obj.add(top);
    const pearl = mat(new MeshPhysicalMaterial({ color: '#aeb4bd', roughness: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.45 }));
    add(top, new CapsuleGeometry(0.23, 0.7, 12 * seg, 16 * seg), pearl).rotation.z = Math.PI / 2;
    const ball = new SphereGeometry(1, 20 * seg, 14 * seg);
    const puffs = [
      [0.08, 0.17, -0.1, 0.31],
      [-0.24, 0.1, -0.03, 0.235],
      [0.35, 0.05, 0.03, 0.2],
    ].map(([x, y, z, r]) => {
      const m = add(top, ball, pearl, x, y, z);
      m.scale.setScalar(r!);
      return m;
    });
    const wire = geo(new CylinderGeometry(0.007, 0.007, 0.42, 8));
    const lamps = many(new BoxGeometry(0.03, 0.03, 0.012), 12, obj);
    const racks = [-1, 0, 1].map((s) => {
      const line = new Mesh(wire, steel);
      line.position.set(s * 0.4, -0.14, 0);
      obj.add(line);
      const g = new Group();
      add(g, slabGeometry(0.33, 0.3, 0.26, 0.035, 0.014, 4, 2), graphite);
      for (const y of [0.075, -0.025]) block(g, 0.27, 0.078, glass, 0, y, 0.126, 0.015);
      block(g, 0.27, 0.014, steel, 0, -0.105, 0.126, 0.006);
      obj.add(g);
      return g;
    });
    const BEADS = 5;
    const beads = many(new SphereGeometry(0.03, 14, 10), BEADS * 3, obj, INK);
    for (let i = 0; i < BEADS * 3; i++) tint(beads, i, i % 2 ? INK : AMBER, INK, 0);
    const well = new Float32Array(3).fill(1);
    return {
      obj,
      tick(b) {
        for (let i = 0; i < 3; i++) puffs[i]!.position.y = [0.17, 0.1, 0.05][i]! + Math.sin(b.t * 0.9 + i * 2) * 0.012;
        const failed = b.k > 2.5 && b.k < 3.7;
        for (let s = 0; s < 3; s++) {
          well[s] = damp(well[s]!, failed && s === 1 ? 0 : 1, 9, b.dt);
          const w = well[s]!;
          const p = backOut((b.k - 0.3 - (s === 1 ? 0 : 0.35 + s * 0.12)) / 0.55);
          const x = (s - 1) * 0.4;
          const y = -0.46 - (1 - w) * 0.07 - (1 - Math.min(1, p)) * 0.2;
          const g = racks[s]!;
          g.visible = p > 0.01;
          g.scale.setScalar(Math.max(0.001, p));
          g.position.set(x, y, 0);
          g.rotation.z = (1 - w) * -0.09;
          for (let i = 0; i < 4; i++) {
            const j = s * 4 + i;
            const on = w * (scatter(j * 13 + Math.floor(b.t * 7 + i * 0.37)) > 0.4 ? 1 : 0.25);
            put(lamps, j, x + (i < 2 ? -0.09 : -0.04), y + (i % 2 ? -0.025 : 0.075), 0.14, Math.max(0.001, p));
            tint(lamps, j, DARK, i < 2 ? AMBER : INK, on);
          }
          // Traffic. The two healthy servers take on the beads the failed one no longer gets.
          for (let i = 0; i < BEADS; i++) {
            const u = (b.t * 0.62 + i / BEADS + s * 0.13) % 1;
            const y0 = i % 2 ? u : 1 - u;
            const live = i < 3 ? w : 1 - well[1]!;
            put(beads, s * BEADS + i, x, -0.3 + y0 * 0.36, 0, Math.min(1, p) * live * smooth(u * 7) * smooth((1 - u) * 7));
          }
        }
      },
    };
  };

  // ---------- 4 Full-Stack SaaS Developer: a laptop that types what the line types, then runs it ----------
  const laptop = (): Rig => {
    const obj = new Group();
    const KEYS = '1234567890-&qwertyuiop+\basdfghjkl:;/zxcvbnm,.?!* ';
    add(obj, slabGeometry(1.36, 0.94, 0.055, 0.07, 0.018, 6, 3), steel).rotation.x = -Math.PI / 2;
    add(obj, slabGeometry(0.4, 0.23, 0.006, 0.02, 0.002, 4, 1), graphite, 0, 0.028, 0.31).rotation.x = -Math.PI / 2;
    const keys = many(new BoxGeometry(0.08, 0.02, 0.078), KEYS.length, obj);
    const press = new Float32Array(KEYS.length);
    const hinge = new Group();
    hinge.position.set(0, 0.025, -0.46);
    obj.add(hinge);
    add(hinge, slabGeometry(1.36, 0.88, 0.035, 0.05, 0.012, 6, 3), steel, 0, 0.44, 0);
    block(hinge, 1.29, 0.8, glass, 0, 0.45, 0.012, 0.03);
    for (let i = 0; i < 3; i++) block(hinge, 0.03, 0.03, i ? mute : accent, -0.58 + i * 0.05, 0.79, 0.025, 0.015);
    const text = setText([5, 6, 5, 4, 6, 5, 5], -0.58, 0.69, 0.09, 0.075);
    const count = text.length / 3;
    const tokens = many(slabGeometry(1, 0.042, 0.014, 0.018, 0.004, 3, 1), count, hinge, INK);
    for (let i = 0; i < count; i++) tint(tokens, i, i % 6 === 1 ? AMBER : i % 3 ? MUTE : INK, INK, 0);
    const v = new Float32Array(count);
    // The running app, beside the code.
    const app = new Group();
    app.position.set(0.33, 0.43, 0.03);
    hinge.add(app);
    block(app, 0.52, 0.62, panel, 0, 0, 0);
    block(app, 0.26, 0.05, ink, -0.09, 0.23, 0.016, 0.018);
    block(app, 0.42, 0.075, accent, 0, -0.225, 0.016, 0.037);
    const bars = chart(app, -0.17, -0.13, 0.02, 0.085, 0.28);
    let run = 0;
    let ran = 0;
    return {
      obj,
      tick(b) {
        hinge.rotation.x = MathUtils.lerp(1.5, -0.3, backOut((b.k - 0.12) / 0.8));
        const hit = b.key ? KEYS.indexOf(b.key.toLowerCase()) : -1;
        if (hit >= 0) press[hit] = 1;
        for (let i = 0; i < press.length; i++) {
          press[i] = damp(press[i]!, 0, 9, b.dt);
          const p = press[i]!;
          const bar = i === press.length - 1;
          put(keys, i, bar ? 0 : ((i % 12) - 5.5) * 0.095, 0.034 - p * 0.012, bar ? 0.072 : -0.31 + ((i / 12) | 0) * 0.095, bar ? 6 : 1, 1, 1);
          tint(keys, i, DARK, AMBER, Math.min(1, p * 1.3));
        }
        for (let i = 0; i < count; i++) {
          v[i] = damp(v[i]!, i < b.n ? 1 : 0, 18, b.dt);
          const p = v[i]!;
          const w = text[i * 3 + 2]!;
          put(tokens, i, text[i * 3]! + (w * p) / 2, text[i * 3 + 1]!, 0.028, w * p, p, p);
        }
        // Once the line is typed the app builds next to it.
        const go = b.n > 0 && b.quiet > 0.22;
        run = damp(run, go ? 1 : 0, 9, b.dt);
        ran = go ? ran + b.dt : 0;
        app.visible = run > 0.01;
        app.scale.setScalar(Math.max(0.001, run));
        app.position.z = 0.03 + (1 - run) * 0.4;
        bars(ran - 0.25);
      },
    };
  };

  // ---------- 5 Automation Engineer: a planetary gear set, one input driving everything round it ----------
  const gears = (): Rig => {
    const obj = new Group();
    const MODULE = 1.24 / 30;
    const SUN = 12;
    const PLANET = 9;
    const RING = SUN + PLANET * 2;
    const ORBIT = ((SUN + PLANET) * MODULE) / 2;
    /** The outline of a gear, or of the hole in a ring gear when the teeth point inward. */
    const outline = <T extends Path>(path: T, teeth: number, inward: number): T => {
      const r = (teeth * MODULE) / 2;
      const steps: Array<[number, number]> = [
        [-0.31, -1.15],
        [-0.13, 0.92],
        [0.13, 0.92],
        [0.31, -1.15],
      ];
      for (let i = 0; i < teeth; i++) {
        for (const [f, m] of steps) {
          const a = ((i + f) / teeth) * Math.PI * 2;
          const d = r + m * MODULE * inward;
          if (i === 0 && f < -0.3) path.moveTo(Math.cos(a) * d, Math.sin(a) * d);
          else path.lineTo(Math.cos(a) * d, Math.sin(a) * d);
        }
      }
      path.closePath();
      return path;
    };
    const cut = (shape: Shape, depth: number): BufferGeometry =>
      new ExtrudeGeometry(shape, { depth, bevelThickness: 0.012, bevelSize: 0.01, bevelOffset: -0.01, bevelSegments: seg, curveSegments: 24 * seg }).translate(0, 0, -depth / 2);
    const wheel = (teeth: number, bore: number, depth: number): BufferGeometry => {
      const shape = outline(new Shape(), teeth, 1);
      shape.holes.push(new Path().absarc(0, 0, bore, 0, Math.PI * 2, true));
      return cut(shape, depth);
    };
    const rim = new Shape().absarc(0, 0, 0.8, 0, Math.PI * 2, false);
    rim.holes.push(outline(new Path(), RING, -1));
    // A tooth of the ring sits half a pitch round, where the first planet has its gap.
    add(obj, cut(rim, 0.2), steel).rotation.z = Math.PI / RING;
    const sun = add(obj, wheel(SUN, 0.07, 0.2), accent);
    const hub = add(obj, new CylinderGeometry(0.068, 0.068, 0.27, 6), graphite);
    hub.rotation.x = Math.PI / 2;
    const carrier = new Group();
    obj.add(carrier);
    const planetGeo = geo(wheel(PLANET, 0.075, 0.17));
    const pin = geo(new CylinderGeometry(0.073, 0.073, 0.25, 24));
    const planets = [0, 1, 2].map((i) => {
      const at = (i / 3) * Math.PI * 2;
      const m = new Mesh(planetGeo, ceramic);
      m.position.set(Math.cos(at) * ORBIT, Math.sin(at) * ORBIT, 0);
      const p = new Mesh(pin, gold);
      p.position.copy(m.position);
      p.rotation.x = Math.PI / 2;
      const spoke = add(carrier, new BoxGeometry(ORBIT, 0.11, 0.035), graphite, m.position.x / 2, m.position.y / 2, -0.115);
      spoke.rotation.z = at;
      carrier.add(m, p);
      return m;
    });
    let turn = 0;
    let speed = 0;
    return {
      obj,
      tick(b) {
        // It spins up from rest, then holds one steady speed.
        speed = damp(b.k < 0.05 ? 0 : speed, 1.15, 1.6, b.dt);
        if (b.dt < 1) turn += speed * b.dt;
        sun.rotation.z = turn;
        hub.rotation.y = turn;
        const orbit = (turn * SUN) / (SUN + RING);
        carrier.rotation.z = orbit;
        for (let i = 0; i < 3; i++) {
          const at = orbit + (i / 3) * Math.PI * 2;
          // The planet's gap faces the tooth of the sun it touches; the carrier already turned it by orbit.
          planets[i]!.rotation.z = at + Math.PI + ((at - turn) * SUN) / PLANET - Math.PI / PLANET - orbit;
        }
      },
    };
  };

  return [code(), chip(), web(), cloud(), laptop(), gears()];
}
