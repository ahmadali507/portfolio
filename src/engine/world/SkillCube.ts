import {
  BatchedMesh,
  CanvasTexture,
  DirectionalLight,
  Euler,
  Group,
  InstancedMesh,
  MathUtils,
  Matrix4,
  MeshPhysicalMaterial,
  Plane,
  Quaternion,
  Raycaster,
  SRGBColorSpace,
  Vector2,
  Vector3,
  type BufferGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { motion } from '../../motion/state';
import { compileLit } from '../compile';
import { slabGeometry } from './slab';
import type { EngineContext, FrameInput, Tier, WorldPart } from '../types';

const { damp, clamp, smoothstep } = MathUtils;

/**
 * The skills cube: twenty-seven dark blocks carrying lacquered plates, nine to a face, each plate
 * printed with one technology; the one in the middle is amber. A role is a face. When the role changes the three rows turn a quarter
 * one after another, the way a puzzle cube is worked, so the names of one role are carried away row
 * by row and the next set arrives from the side.
 *
 * The turn is a spring in time, not a scrub of the scroll: scroll only chooses the role, so the cube
 * always comes to rest square and never stops halfway. Between turns it leans a little with the
 * scroll and the pointer, and the plate under the pointer slides out toward the reader.
 *
 * There are four sides and five roles, so the fifth shares a side with the first. Only the plates
 * within two turns of the front are shown, and the swap happens round the back.
 */

const CAM_Z = 11;
const FACE = 0.4925; // half a block
const LIFT = 0.018; // how far a plate's middle stands off the block
const TURN = Math.PI / 2;
const REST_YAW = -0.6;
const REST_PITCH = 0.36;
const HALF = 1.53; // half the outer width of the closed cube, in blocks
const STIFF = 46;
const DAMPING = 11;
const STAGGER = 0.1;
const WARM = 2.5; // seconds after the page opens before the cube is built
const CELL = 1 / 3;
const PLATE = '#25272b';
const INK = '#f6f4ef';
const ACCENT = '#ffb224';

interface Plate {
  id: number;
  /** Role printed on it, or -1 for a blank on the top or the bottom. */
  role: number;
  layer: number;
  /** The block it sits on, in the cube's own frame before any turn. */
  bx: number;
  bz: number;
  /** Outward direction in the same frame; y is the top and the bottom. */
  nx: number;
  ny: number;
  nz: number;
  yaw: number;
  pitch: number;
  shown: boolean;
}

export class SkillCube implements WorldPart {
  private readonly ctx: EngineContext;
  private readonly tier: Tier;
  private readonly root = new Group();
  private readonly cube = new Group();
  private readonly light = new DirectionalLight('#fff4e2', 2.2);
  private readonly geometries: BufferGeometry[] = [];
  private readonly body: MeshPhysicalMaterial;
  private readonly plateMat: MeshPhysicalMaterial;
  private readonly blocks: InstancedMesh;
  private plates: BatchedMesh | null = null;
  private readonly plateList: Plate[] = [];
  private atlas: CanvasTexture | null = null;
  private roles = 0;
  private faces: string[][] = [];
  /** True once the names are printed and the programs compiled; the cube is not drawn before. */
  private ready = false;

  private stage: HTMLElement | null = null;
  private pin: HTMLElement | null = null;
  private layout = -1;
  private viewW = 1;
  private viewH = 1;
  private px = 0;
  private py = 0;
  private scale = 1;

  /** Row angles in quarter turns, their speeds, their goals, and the wait before each sets off. */
  private readonly angle = new Float32Array(3);
  private readonly speed = new Float32Array(3);
  private readonly goal = new Float32Array(3);
  private readonly wait = new Float32Array(3);
  private readonly push = new Float32Array(9);
  private role = 0;
  private lean = 0;
  private tiltX = 0;
  private tiltY = 0;
  private open = 0;
  private enter = 0;
  private hovered = -1;
  private wasShown = false;

  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly qp = new Quaternion();
  private readonly p = new Vector3();
  private readonly one = new Vector3(1, 1, 1);
  private readonly up = new Vector3(0, 1, 0);
  private readonly right = new Vector3(1, 0, 0);
  private readonly ndc = new Vector2();
  private readonly ray = new Raycaster();
  private readonly face = new Plane(new Vector3(0, 0, 1), -1.55);
  private readonly hit = new Vector3();
  private readonly inv = new Matrix4();
  private readonly turn = new Euler();

  constructor(ctx: EngineContext, tier: Tier) {
    this.ctx = ctx;
    this.tier = tier;
    const seg = tier === 1 ? 3 : 2;

    this.body = new MeshPhysicalMaterial({
      color: '#17181b',
      roughness: 0.34,
      metalness: 0.35,
      clearcoat: 1,
      clearcoatRoughness: 0.18,
    });
    // The plates take a softer share of the room than the blocks: the top is seen at a low angle, where
    // a full reflection of the ceiling light turns it white.
    this.plateMat = new MeshPhysicalMaterial({
      color: '#ffffff',
      roughness: 0.5,
      clearcoat: 0.4,
      clearcoatRoughness: 0.3,
      envMap: ctx.scene.environment,
      envMapIntensity: 0.76,
    });

    const block = new RoundedBoxGeometry(FACE * 2, FACE * 2, FACE * 2, seg, 0.085);
    this.geometries.push(block);
    this.blocks = new InstancedMesh(block, this.body, 27);
    this.blocks.frustumCulled = false;
    this.cube.add(this.blocks);

    this.light.position.set(-4.2, 6.4, 7.5);
    if (tier === 1) {
      // One shadow light: a turning row drops its shadow across the rows beside it.
      ctx.renderer.shadowMap.enabled = true;
      this.light.castShadow = true;
      this.light.shadow.mapSize.set(1024, 1024);
      this.light.shadow.bias = -0.0006;
      this.light.shadow.normalBias = 0.02;
      this.light.shadow.radius = 3;
      this.blocks.castShadow = true;
      this.blocks.receiveShadow = true;
    }
    this.root.add(this.cube, this.light, this.light.target);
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
    this.stage = doc.querySelector<HTMLElement>('[data-cube-stage]');
    this.pin = this.stage?.closest<HTMLElement>('[data-skills-pin]') ?? null;
    this.layout = -1;
    if (!this.stage) return;
    const faces = JSON.parse(this.stage.dataset.tiles ?? '[]') as string[][];
    if (!faces.length) {
      this.stage = null;
      return;
    }
    this.faces = faces;
    doc.documentElement.dataset.cube = 'live';
    this.snap();
    this.ctx.invalidate();
  }

  unmount(): void {
    this.stage = null;
    this.pin = null;
    this.root.visible = false;
    delete document.documentElement.dataset.cube;
  }

  /** Plates, one batch: every printed plate has its own corner of the atlas, the blanks share one. */
  private build(faces: string[][]): void {
    this.roles = faces.length;
    const cornerSeg = this.tier === 1 ? 5 : 3;
    const base = slabGeometry(0.85, 0.85, 0.075, 0.1, 0.022, cornerSeg, this.tier === 1 ? 3 : 2);
    const verts = base.getAttribute('position').count;
    const tris = base.getIndex()!.count;
    const kinds = this.roles * 9 + 1;
    const total = this.roles * 9 + 18;
    const batch = new BatchedMesh(total, verts * kinds, tris * kinds, this.plateMat);
    batch.perObjectFrustumCulled = false;
    batch.sortObjects = false;
    batch.frustumCulled = false;

    // The atlas: three by three tiles per role, roles laid out three across and two down. The last
    // block holds no role and stays blank for the top and the bottom.
    const cols = 3;
    const rows = 2;
    const add = (role: number, cell: number): number => {
      const g = base.clone();
      const uv = g.getAttribute('uv');
      const slot = role < 0 ? 5 : role;
      const c = cell % 3;
      const r = Math.floor(cell / 3);
      for (let i = 0; i < uv.count; i++) {
        // Kept a hair inside the tile, so the rolled edge never picks up its neighbour's colour.
        const x = 0.012 + uv.getX(i) * 0.976;
        const y = 0.012 + uv.getY(i) * 0.976;
        const u = ((slot % cols) + (c + x) * CELL) / cols;
        const v = 1 - (Math.floor(slot / cols) + (r + 1 - y) * CELL) / rows;
        uv.setXY(i, u, v);
      }
      const id = batch.addGeometry(g);
      g.dispose();
      return id;
    };

    for (let role = 0; role < this.roles; role++) {
      const side = role % 4;
      const yaw = side * TURN;
      const s = Math.round(Math.sin(yaw));
      const k = Math.round(Math.cos(yaw));
      for (let cell = 0; cell < 9; cell++) {
        const id = batch.addInstance(add(role, cell));
        const c = (cell % 3) - 1;
        this.plateList.push({
          id,
          role,
          layer: Math.floor(cell / 3),
          bx: c * k + s,
          bz: k - c * s,
          nx: s,
          ny: 0,
          nz: k,
          yaw,
          pitch: 0,
          shown: true,
        });
      }
    }
    const blank = add(-1, 4);
    for (let i = 0; i < 18; i++) {
      const top = i < 9;
      const j = i % 9;
      const id = batch.addInstance(blank);
      this.plateList.push({
        id,
        role: -1,
        layer: top ? 0 : 2,
        bx: (j % 3) - 1,
        bz: Math.floor(j / 3) - 1,
        nx: 0,
        ny: top ? 1 : -1,
        nz: 0,
        yaw: 0,
        pitch: top ? -TURN : TURN,
        shown: true,
      });
    }
    base.dispose();
    if (this.tier === 1) {
      batch.castShadow = true;
      batch.receiveShadow = true;
    }
    this.plates = batch;
    this.cube.add(batch);
    this.pose();

    void this.print(faces, cols, rows);
  }

  /** Prints the names. Waits for the site's own face, so a fallback font is never printed. */
  private async print(faces: string[][], cols: number, rows: number): Promise<void> {
    const tile = this.tier === 1 ? 320 : 176;
    const canvas = document.createElement('canvas');
    canvas.width = tile * 3 * cols;
    canvas.height = tile * 3 * rows;
    const g = canvas.getContext('2d');
    if (!g) return;
    const px = Math.round(tile * 0.148);
    const font = `700 ${px}px "Public Sans"`;
    await document.fonts.load(font).catch(() => undefined);
    g.fillStyle = PLATE;
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.font = font;
    g.textBaseline = 'alphabetic';
    if ('letterSpacing' in g) g.letterSpacing = `${(-px * 0.022).toFixed(2)}px`;
    const pad = tile * 0.115;
    faces.forEach((names, role) => {
      names.forEach((name, cell) => {
        const x = ((role % cols) * 3 + (cell % 3)) * tile;
        const y = (Math.floor(role / cols) * 3 + Math.floor(cell / 3)) * tile;
        const lines = name.split('\n');
        // The middle plate of every face is the role's signature tool, in the accent.
        const key = cell === 4;
        if (key) {
          g.fillStyle = ACCENT;
          g.fillRect(x, y, tile, tile);
        }
        g.fillStyle = key ? '#0b0b0c' : INK;
        lines.forEach((line, i) => {
          // Set at one size on every tile; only a name too long for its tile is drawn smaller.
          g.font = font;
          const wide = g.measureText(line).width;
          const room = tile - pad * 2;
          if (wide > room) g.font = `700 ${Math.floor((px * room) / wide)}px "Public Sans"`;
          g.fillText(line, x + pad, y + tile - pad - (lines.length - 1 - i) * px * 1.12 - px * 0.12);
        });
      });
    });
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = Math.min(8, this.ctx.renderer.capabilities.getMaxAnisotropy());
    this.atlas = tex;
    this.plateMat.map = tex;
    this.plateMat.needsUpdate = true;
    this.ctx.renderer.initTexture(tex);
    // Asked for before anything compiles: the answer waits for every program queued ahead of it.
    this.ctx.renderer.extensions.has('WEBGL_multi_draw');
    await compileLit(this.ctx, this.root);
    this.ready = true;
    this.ctx.invalidate();
  }

  /** Puts every row at the current role with no travel, for a page that opens part way down. */
  private snap(): void {
    this.role = motion.skill;
    for (let l = 0; l < 3; l++) {
      this.angle[l] = this.role;
      this.goal[l] = this.role;
      this.speed[l] = 0;
      this.wait[l] = 0;
    }
    this.enter = motion.skillIn;
  }

  private measure(): void {
    if (!this.stage || !this.pin) return;
    const s = this.stage.getBoundingClientRect();
    const p = this.pin.getBoundingClientRect();
    const fill = this.viewW < 900 ? 0.95 : 0.92;
    this.fit(s.left + s.width / 2, s.top - p.top + s.height / 2, s.width * fill, s.height * fill);
  }

  /**
   * Sizes and places the cube so that its outline on screen, in perspective and at the rest angle,
   * sits in the middle of the stage. Centring the cube itself is not enough: the corner nearest the
   * camera hangs well below its middle and runs off a short window.
   */
  private fit(midX: number, midY: number, width: number, height: number): void {
    const wpp = this.worldPerPixel();
    this.turn.set(REST_PITCH, REST_YAW, 0);
    this.q.setFromEuler(this.turn);
    this.px = midX;
    this.py = midY;
    this.scale = (Math.min(width, height) * wpp) / 4.7;
    // Moving and scaling change the perspective a little, so this settles over a few rounds.
    for (let round = 0; round < 5; round++) {
      let l = Infinity;
      let r = -Infinity;
      let t = Infinity;
      let b = -Infinity;
      for (let i = 0; i < 8; i++) {
        this.p.set(i & 1 ? HALF : -HALF, i & 2 ? HALF : -HALF, i & 4 ? HALF : -HALF).multiplyScalar(this.scale).applyQuaternion(this.q);
        const near = CAM_Z / (CAM_Z - this.p.z) / wpp;
        const x = this.viewW / 2 + ((this.px - this.viewW / 2) * wpp + this.p.x) * near;
        const y = this.viewH / 2 - ((this.viewH / 2 - this.py) * wpp + this.p.y) * near;
        l = Math.min(l, x);
        r = Math.max(r, x);
        t = Math.min(t, y);
        b = Math.max(b, y);
      }
      this.scale *= Math.min(width / (r - l), height / (b - t));
      this.px += midX - (l + r) / 2;
      this.py += midY - (t + b) / 2;
    }
  }

  private worldPerPixel(): number {
    return (2 * Math.tan(MathUtils.degToRad(this.ctx.camera.fov / 2)) * CAM_Z) / Math.max(1, this.viewH);
  }

  update(input: FrameInput): boolean {
    // Built after the hero has had the GPU to itself, or as soon as the reader heads down the page.
    if (this.stage && !this.plates && !input.reducedMotion && (input.time - motion.mountedAt > WARM || input.scroll > this.viewH * 0.4))
      this.build(this.faces);
    const active =
      this.stage !== null && this.ready && !input.reducedMotion && motion.skillIn > 0.02 && motion.skillOut < 0.98;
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
    if (first) this.snap();
    this.wasShown = true;
    const dt = input.dt;

    // ---- the turn ----
    if (motion.skill !== this.role) {
      const down = motion.skill > this.role;
      this.role = motion.skill;
      // Forward turns start at the top row and run down; backward turns run up.
      for (let l = 0; l < 3; l++) this.wait[l] = (down ? l : 2 - l) * STAGGER;
    }
    let moving = first;
    let travel = 0;
    for (let l = 0; l < 3; l++) {
      if (this.wait[l]! > 0) this.wait[l] = this.wait[l]! - dt;
      else this.goal[l] = this.role;
      const off = this.goal[l]! - this.angle[l]!;
      const acc = off * STIFF - this.speed[l]! * DAMPING;
      this.speed[l] = this.speed[l]! + acc * dt;
      this.angle[l] = this.angle[l]! + this.speed[l]! * dt;
      const left = Math.abs(this.role - this.angle[l]!);
      travel = Math.max(travel, left);
      if (left < 2e-4 && Math.abs(this.speed[l]!) < 2e-3) this.angle[l] = this.role;
      else moving = true;
    }

    // ---- entrance, lean, and tilt ----
    const inT = motion.skillIn;
    const enterBefore = this.enter;
    this.enter = damp(this.enter, inT, 9, dt);
    // Rows ease apart a little while they turn, so their edges clear each other.
    const openBefore = this.open;
    this.open = damp(this.open, Math.min(1, travel * 1.6), 9, dt);
    const leanBefore = this.lean;
    this.lean = damp(this.lean, motion.skillLean, 4, dt);
    const near = input.pointerInside && motion.skillOut < 0.1 && inT > 0.9;
    const tx = this.tiltX;
    const ty = this.tiltY;
    this.tiltX = damp(this.tiltX, near ? -input.pointerY * 0.1 : 0, 4, dt);
    this.tiltY = damp(this.tiltY, near ? input.pointerX * 0.17 : 0, 4, dt);
    if (
      Math.abs(this.enter - enterBefore) > 1e-5 ||
      Math.abs(this.open - openBefore) > 1e-5 ||
      Math.abs(this.lean - leanBefore) > 1e-5 ||
      Math.abs(this.tiltX - tx) + Math.abs(this.tiltY - ty) > 1e-5
    )
      moving = true;

    const wpp = this.worldPerPixel();
    const y = this.py + (1 - motion.skillIn - motion.skillOut) * motion.view;
    const scale = this.scale;
    // The blocks start apart and close up as the section arrives; less so where there is less room.
    const apart = (1 - smoothstep(this.enter, 0.3, 1)) * (this.viewW < 900 ? 0.45 : 0.7);
    this.root.position.set((this.px - this.viewW / 2) * wpp, (this.viewH / 2 - y) * wpp, 0);
    this.cube.scale.setScalar(scale);
    this.cube.rotation.set(
      REST_PITCH + this.tiltX + apart * 0.5,
      REST_YAW + this.tiltY - this.lean * 0.2 - apart * 0.9,
      0,
    );
    if (this.light.castShadow) {
      const cam = this.light.shadow.camera;
      const r = scale * 3.4;
      if (Math.abs(cam.right - r) > 1e-3) {
        cam.left = cam.bottom = -r;
        cam.right = cam.top = r;
        cam.near = 1;
        cam.far = 22;
        cam.updateProjectionMatrix();
      }
    }

    // ---- the plate under the pointer, or the one named in the list ----
    let want = motion.skillHover;
    if (near && travel < 0.05) {
      if (input.pointerMoved || moving) this.hovered = this.pick(input);
      if (this.hovered >= 0) want = this.hovered;
    } else {
      this.hovered = -1;
      if (travel >= 0.05) want = -1;
    }
    for (let i = 0; i < 9; i++) {
      const t = i === want ? 1 : 0;
      const v = damp(this.push[i]!, t, t ? 14 : 8, dt);
      if (Math.abs(v - this.push[i]!) > 1e-5) moving = true;
      this.push[i] = Math.abs(v - t) < 1e-4 ? t : v;
    }

    if (moving) this.pose(apart);
    return moving;
  }

  private pick(input: FrameInput): number {
    this.ndc.set(input.pointerX, input.pointerY);
    this.ray.setFromCamera(this.ndc, this.ctx.camera);
    this.cube.updateWorldMatrix(true, false);
    this.inv.copy(this.cube.matrixWorld).invert();
    this.ray.ray.applyMatrix4(this.inv);
    if (!this.ray.ray.intersectPlane(this.face, this.hit)) return -1;
    const c = Math.floor(this.hit.x + 1.5);
    const r = Math.floor(1.5 - this.hit.y);
    return c < 0 || c > 2 || r < 0 || r > 2 ? -1 : r * 3 + c;
  }

  /** Writes every matrix from the row angles. No allocation: one scratch matrix is reused. */
  private pose(apart = 0): void {
    const spread = 1 + apart * 0.5;
    const rise = 1 + this.open * 0.055 + apart * 0.75;
    for (let l = 0; l < 3; l++) {
      const a = -(this.angle[l]! + apart * (l === 1 ? 0.42 : -0.3)) * TURN;
      const s = Math.sin(a);
      const c = Math.cos(a);
      this.q.setFromAxisAngle(this.up, a);
      for (let i = 0; i < 9; i++) {
        this.place((i % 3) - 1, Math.floor(i / 3) - 1, l, s, c, spread, rise);
        this.m.compose(this.p, this.q, this.one);
        this.blocks.setMatrixAt(l * 9 + i, this.m);
      }
    }
    this.blocks.instanceMatrix.needsUpdate = true;

    const plates = this.plates;
    if (!plates) return;
    for (let i = 0; i < this.plateList.length; i++) {
      const pl = this.plateList[i]!;
      const at = this.angle[pl.layer]!;
      if (pl.role >= 0) {
        // Of the roles that share a side, the nearer one to the front is on it. After the last role
        // the second one stands in on the side, so the cube never shows a blank face.
        const d = pl.role - at;
        const again = pl.role + 4 >= this.roles && d + 4 <= 2;
        const shown = (d > -2 && d <= 2) || again;
        if (shown !== pl.shown) {
          pl.shown = shown;
          plates.setVisibleAt(pl.id, shown);
        }
        if (!shown) continue;
      }
      const a = -(at + apart * (pl.layer === 1 ? 0.42 : -0.3)) * TURN;
      const s = Math.sin(a);
      const c = Math.cos(a);
      this.place(pl.bx, pl.bz, pl.layer, s, c, spread, rise);
      const off = FACE + LIFT;
      this.p.x += (pl.nx * c + pl.nz * s) * off;
      this.p.z += (pl.nz * c - pl.nx * s) * off;
      this.p.y += pl.ny * off;
      this.q.setFromAxisAngle(this.up, a + pl.yaw);
      if (pl.pitch) this.q.multiply(this.qp.setFromAxisAngle(this.right, pl.pitch));
      this.m.compose(this.p, this.q, this.one);
      plates.setMatrixAt(pl.id, this.m);
    }
  }

  /** Where the block at (bx, bz) in row l sits now, with the push of the plate in front of it. */
  private place(bx: number, bz: number, l: number, s: number, c: number, spread: number, rise: number): void {
    const x = bx * c + bz * s;
    const z = bz * c - bx * s;
    this.p.set(x * spread, (1 - l) * rise, z * spread);
    if (z > 0.8) this.p.z += this.push[l * 3 + clamp(Math.round(x) + 1, 0, 2)]! * 0.2;
  }

  dispose(): void {
    this.ctx.scene.remove(this.root);
    for (const g of this.geometries) g.dispose();
    this.blocks.dispose();
    this.plates?.dispose();
    this.body.dispose();
    this.plateMat.dispose();
    this.atlas?.dispose();
    this.light.dispose();
  }
}
