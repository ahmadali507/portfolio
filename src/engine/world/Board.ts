import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  DynamicDrawUsage,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedMesh,
  LinearMipmapLinearFilter,
  MathUtils,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  NoColorSpace,
  Path,
  Raycaster,
  ShaderMaterial,
  Shape,
  Vector2,
  Vector3,
  type BufferGeometry,
} from 'three';
import { motion } from '../../motion/state';
import { flapFragment, flapVertex } from '../shaders/flaps';
import type { EngineContext, FrameInput, Tier, WorldPart } from '../types';
import { slabGeometry } from './slab';

const { damp, degToRad, smoothstep } = MathUtils;

/**
 * A split-flap board, the kind that once hung in every station. It hangs from the header on two rods
 * and says something useful on each page that has it: the project names on the work index, the time in
 * Islamabad on the contact page, the next stop on the missing page, and on the estimate page the
 * estimate itself, which it carries down into the summary as the reader scrolls.
 *
 * The page owns the words. `[data-board]` marks the place and holds the lines ("ONE|TWO|THREE", with
 * "//" between pages of lines); the board watches that attribute, so any script can write to it.
 * `[data-board-say]` on a link puts its text on the accent line while the link is pointed at.
 * `[data-board-dock]` inside a sticky `[data-board-panel]` is where the board lands.
 *
 * Every letter turns through the letters before it, as the real ones do. Brushing the board with the
 * pointer ruffles the flaps under it. The board is a picture of words that are also in the page.
 */

const COLS = 13;
const ROWS = 5;
const CELLS = COLS * ROWS;
/** Letters in the order the drum carries them. */
const DRUM = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789$.-+:/?&,';
const GRID_X = 8;
const GRID_Y = 6;

// One cell, its pitch, and the case around the window, in board units.
const W = 0.71;
const H = 1.02;
const PX = 0.76;
const PY = 1.08;
const RIM = 0.36;
const WIN_X = (COLS * PX + 0.08) / 2;
const WIN_Y = (ROWS * PY + 0.08) / 2;
const OUT_X = WIN_X + RIM;
const OUT_Y = WIN_Y + RIM;
/** Width over height of the whole board. The places kept for it in the pages use the same ratio. */
export const BOARD_RATIO = OUT_X / OUT_Y;
const DEEP = 0.62;
const SEAT = -0.27;
const ROD_X = OUT_X * 0.62;

const CAM_Z = 11;
/** Seconds one flap takes on the way past, and the one that stays. */
const PASS = 0.058;
const LAND = 0.17;
/** Seconds a page of lines is held before the next. */
const HOLD = 4.6;

/** Joins parts of one cell and marks which leaf each vertex belongs to. */
function leaves(parts: BufferGeometry[]): InstancedBufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const leaf: number[] = [];
  const index: number[] = [];
  parts.forEach((g, k) => {
    const base = pos.length / 3;
    pos.push(...(g.attributes.position!.array as Float32Array));
    nor.push(...(g.attributes.normal!.array as Float32Array));
    for (let i = 0; i < g.attributes.position!.count; i++) leaf.push(k);
    for (const i of g.index!.array) index.push(base + i);
    g.dispose();
  });
  const out = new InstancedBufferGeometry();
  out.setAttribute('position', new Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  out.setAttribute('aLeaf', new Float32BufferAttribute(leaf, 1));
  out.setIndex(index);
  out.instanceCount = CELLS;
  return out;
}

function roundRect<T extends Path>(s: T, x: number, y: number, r: number): T {
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y).absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x, y - r).absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  s.lineTo(-x + r, y).absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-x, -y + r).absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

export class Board implements WorldPart {
  private readonly ctx: EngineContext;
  private readonly root = new Group();
  private readonly body = new Group();
  private readonly geometries: BufferGeometry[] = [];
  private readonly flaps: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly flip: InstancedBufferAttribute;
  private readonly rods: InstancedMesh;
  private readonly metal: InstancedMesh;
  private readonly lacquer: MeshPhysicalMaterial;
  private readonly well: MeshPhysicalMaterial;
  private readonly steel: MeshPhysicalMaterial;
  private readonly glyphs: CanvasTexture;
  private ready = false;
  /** True between two pages, while there is nothing to hang from: the board stays as it is. */
  private away = false;

  // Page bindings.
  private slot: HTMLElement | null = null;
  private dock: HTMLElement | null = null;
  private off: AbortController | null = null;
  private watch: MutationObserver | null = null;
  private pages: string[][] = [];
  private page = 0;
  private accent = ROWS - 1;
  private said: string | null = null;
  private held = 0;
  private clock = '';
  private clockAt = 0;

  // Where the board belongs, measured once per layout, in CSS pixels.
  private layout = -1;
  private viewW = 1;
  private viewH = 1;
  private bar = 56;
  private hx = 0;
  private hy = 0;
  private hw = 1;
  private dx = 0;
  private dy = 0;
  private dw = 0;
  private panelTop = 0;
  private panelStick = 0;
  private panelEnd = 0;

  // Motion.
  private wasShown = false;
  private x = 0;
  private y = 0;
  private w = 1;
  /** What is left of the way from the last page's place, and of the drop from the header. */
  private gx = 0;
  private gy = 0;
  private gw = 0;
  private drop = 1;
  private dropV = 0;
  private sx = 0;
  private sxv = 0;
  private sz = 0;
  private szv = 0;
  private tiltX = 0;
  private tiltY = 0;
  private scroll = -1;

  // Per cell: the letter it should show, flips left to it, seconds until it starts, and progress.
  private readonly goal = new Uint8Array(CELLS);
  private readonly left = new Uint8Array(CELLS);
  private readonly wait = new Float32Array(CELLS);
  private readonly t = new Float32Array(CELLS);
  private readonly rnd = new Float32Array(CELLS);
  private turning = false;

  private readonly ndc = new Vector2();
  private readonly ray = new Raycaster();
  private readonly inv = new Matrix4();
  private lastX = NaN;
  private lastY = NaN;
  private over = false;

  constructor(ctx: EngineContext, tier: Tier) {
    this.ctx = ctx;
    const fine = tier === 1;
    const own = <T extends BufferGeometry>(g: T): T => (this.geometries.push(g), g);

    // ---- flaps ----
    const half = H / 2 - 0.007;
    const leaf = (side: number): BufferGeometry =>
      slabGeometry(W, half, 0.03, 0.07, 0.012, fine ? 3 : 2, 1).translate(0, side * (half / 2 + 0.007), 0);
    const cell = own(leaves([leaf(1), leaf(-1), leaf(1)]));
    const place = new Float32Array(CELLS * 3);
    for (let i = 0; i < CELLS; i++) {
      const v = Math.sin(i * 91.7 + 4.1) * 43758.5453;
      this.rnd[i] = v - Math.floor(v);
      place[i * 3] = ((i % COLS) - (COLS - 1) / 2) * PX;
      place[i * 3 + 1] = ((ROWS - 1) / 2 - Math.floor(i / COLS)) * PY;
      place[i * 3 + 2] = this.rnd[i]!;
    }
    this.flip = new InstancedBufferAttribute(new Float32Array(CELLS * 4), 4);
    this.flip.setUsage(DynamicDrawUsage);
    cell.setAttribute('aCell', new InstancedBufferAttribute(place, 3));
    cell.setAttribute('aFlip', this.flip);
    this.glyphs = this.drawGlyphs(fine ? 112 : 80);
    this.flaps = new Mesh(
      cell,
      new ShaderMaterial({
        vertexShader: flapVertex,
        fragmentShader: flapFragment,
        toneMapped: false,
        uniforms: {
          uGlyphs: { value: this.glyphs },
          uGrid: { value: new Vector2(GRID_X, GRID_Y) },
          uSize: { value: new Vector2(W, H) },
          uWindow: { value: new Vector2(WIN_X, WIN_Y) },
        },
      }),
    );
    // The instances are spread out by an attribute, so the bounds of one cell say nothing.
    this.flaps.frustumCulled = false;
    this.flaps.position.z = SEAT;

    // ---- the case ----
    this.lacquer = new MeshPhysicalMaterial({ color: '#0d0e10', roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.1 });
    this.well = new MeshPhysicalMaterial({ color: '#08090a', roughness: 0.6, clearcoat: 0.3, clearcoatRoughness: 0.4 });
    this.steel = new MeshPhysicalMaterial({ color: '#c3c7cc', roughness: 0.28, metalness: 1 });
    const outline = roundRect(new Shape(), OUT_X, OUT_Y, 0.34);
    outline.holes.push(roundRect(new Path(), WIN_X, WIN_Y, 0.1));
    const bevel = 0.075;
    const rim = own(
      new ExtrudeGeometry(outline, {
        depth: DEEP - bevel * 2,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelOffset: -bevel,
        bevelSegments: fine ? 4 : 2,
        curveSegments: fine ? 10 : 5,
      }).translate(0, 0, bevel - DEEP),
    );
    const back = new Mesh(own(new BoxGeometry(WIN_X * 2 + 0.1, WIN_Y * 2 + 0.1, 0.08)), this.well);
    back.position.z = SEAT - 0.12;

    // Axle ends between the flaps, a screw in each corner, and the two clamps the rods run into.
    const joints = (COLS + 1) * ROWS;
    const metal = (this.metal = new InstancedMesh(own(new CylinderGeometry(1, 1, 1, fine ? 14 : 8)), this.steel, joints + 6));
    const m = new Matrix4();
    const turn = new Matrix4();
    const long = new Vector3();
    const set = (i: number, x: number, y: number, z: number, r: number, len: number): void => {
      metal.setMatrixAt(i, m.makeTranslation(x, y, z).multiply(turn).scale(long.set(r, len, r)));
    };
    turn.makeRotationZ(Math.PI / 2);
    for (let i = 0; i < joints; i++) set(i, ((i % (COLS + 1)) - COLS / 2) * PX, ((ROWS - 1) / 2 - Math.floor(i / (COLS + 1))) * PY, SEAT + 0.01, 0.045, 0.04);
    turn.makeRotationX(Math.PI / 2);
    for (let i = 0; i < 4; i++) set(joints + i, (i % 2 ? 1 : -1) * (OUT_X - 0.2), (i < 2 ? 1 : -1) * (OUT_Y - 0.2), 0, 0.062, 0.03);
    turn.identity();
    for (let i = 0; i < 2; i++) set(joints + 4 + i, (i ? 1 : -1) * ROD_X, OUT_Y + 0.05, -DEEP / 2, 0.13, 0.2);

    this.body.add(new Mesh(rim, this.lacquer), back, metal, this.flaps);
    this.rods = new InstancedMesh(own(new CylinderGeometry(1, 1, 1, 8)), this.steel, 2);
    this.rods.instanceMatrix.setUsage(DynamicDrawUsage);
    this.rods.frustumCulled = false;
    this.root.add(this.body, this.rods);
    this.root.visible = false;
    ctx.scene.add(this.root);

    motion.compiling++;
    void ctx.renderer
      .compileAsync(this.root, ctx.camera, ctx.scene)
      .catch(() => undefined)
      .then(() => {
        motion.compiling--;
        this.ready = true;
        // CSS keeps a bay for the board in the estimate summary only once there is a board to land in it.
        document.documentElement.toggleAttribute('data-board-live', this.slot !== null);
        ctx.invalidate();
      });
  }

  /** The drum's letters on one sheet, white on black, once the site's font has loaded. */
  private drawGlyphs(w: number): CanvasTexture {
    const h = Math.round((w * H) / W);
    const canvas = document.createElement('canvas');
    canvas.width = w * GRID_X;
    canvas.height = h * GRID_Y;
    const g = canvas.getContext('2d')!;
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = NoColorSpace;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.anisotropy = 8;
    const px = Math.round(h * 0.84);
    const font = `700 ${px}px "Public Sans"`;
    const draw = (): void => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.fillStyle = '#fff';
      g.font = font;
      g.textAlign = 'center';
      const tall = g.measureText('H').actualBoundingBoxAscent;
      [...DRUM].forEach((ch, i) => {
        const wide = g.measureText(ch).width;
        g.save();
        g.translate(((i % GRID_X) + 0.5) * w, (Math.floor(i / GRID_X) + 0.5) * h + tall / 2);
        // The widest letters are cut narrower, as they are on the real drums.
        g.scale(Math.min(1, (w * 0.86) / Math.max(1, wide)), 1);
        g.fillText(ch, 0, 0);
        g.restore();
      });
      texture.needsUpdate = true;
      this.ctx.invalidate();
    };
    void document.fonts.load(font).then(draw, draw);
    return texture;
  }

  setTier(): void {}

  resize(width: number, height: number): void {
    this.viewW = width;
    this.viewH = height;
    this.layout = -1;
  }

  // ---------- the page ----------

  mount(doc: Document): void {
    this.away = false;
    this.slot = doc.querySelector<HTMLElement>('[data-board]');
    this.dock = doc.querySelector<HTMLElement>('[data-board-dock]');
    this.layout = -1;
    this.said = null;
    doc.documentElement.toggleAttribute('data-board-live', this.ready && this.slot !== null);
    if (!this.slot) return;
    this.accent = Number(this.slot.dataset.boardAccent ?? ROWS - 1);
    // From a page that also has the board it stays up and turns over to the new words.
    if (!this.wasShown) {
      this.drop = 1;
      this.dropV = 0;
    }
    this.off = new AbortController();
    const on = { signal: this.off.signal };
    const say = (e: Event): void => {
      const from = (e.target as Element | null)?.closest?.<HTMLElement>('[data-board-say]');
      const text = from?.dataset.boardSay ?? null;
      if (text === this.said) return;
      this.said = text;
      this.write();
    };
    doc.addEventListener('pointerover', say, on);
    doc.addEventListener('focusin', say, on);
    this.watch = new MutationObserver(() => this.read());
    this.watch.observe(this.slot, { attributeFilter: ['data-board'] });
    this.read();
  }

  unmount(): void {
    this.off?.abort();
    this.watch?.disconnect();
    this.away = this.slot !== null;
    this.slot = null;
    this.dock = null;
  }

  private read(): void {
    this.pages = (this.slot?.dataset.board ?? '').split('//').map((p) => p.split('|'));
    this.page = 0;
    this.held = 0;
    this.write();
  }

  /** Sends every cell to the letter it should show now. Runs on a change of words, never per frame. */
  private write(): void {
    const lines = this.pages[this.page] ?? [];
    for (let i = 0; i < CELLS; i++) {
      const row = Math.floor(i / COLS);
      const col = i % COLS;
      const line = row === this.accent && this.said !== null ? this.said : (lines[row] ?? '');
      const ch = line.replace('{clock}', this.clock).toUpperCase().charAt(col) || ' ';
      const to = Math.max(0, DRUM.indexOf(ch));
      this.flip.array[i * 4 + 3] = row === this.accent ? 1 : 0;
      if (to === this.goal[i]) continue;
      this.goal[i] = to;
      if (motion.reduced) {
        this.left[i] = 0;
        this.t[i] = 0;
        this.flip.array[i * 4] = to;
        this.flip.array[i * 4 + 1] = to;
        this.flip.array[i * 4 + 2] = 0;
        continue;
      }
      this.send(i, 3 + Math.floor(this.rnd[i]! * 4), col * 0.024 + row * 0.055 + this.rnd[i]! * 0.05);
    }
    this.flip.needsUpdate = true;
    this.turning = true;
    this.ctx.invalidate();
  }

  /** Starts a cell on its way, or lengthens the way of one that is already turning. */
  private send(i: number, flips: number, wait: number): void {
    if (this.left[i]! > 0) {
      this.left[i] = Math.max(this.left[i]!, 3);
      return;
    }
    this.left[i] = flips;
    this.wait[i] = wait;
    this.t[i] = 0;
    this.flip.array[i * 4 + 1] = this.nextOf(i);
    this.turning = true;
  }

  /** The letter the flap now falling brings: the goal when it is the last one, else one before it. */
  private nextOf(i: number): number {
    const back = this.left[i]! - 1;
    return (this.goal[i]! - back + DRUM.length) % DRUM.length;
  }

  private turn(dt: number): void {
    const a = this.flip.array;
    let busy = false;
    for (let i = 0; i < CELLS; i++) {
      if (!this.left[i]) continue;
      busy = true;
      if (this.wait[i]! > 0) {
        this.wait[i] = this.wait[i]! - dt;
        continue;
      }
      const last = this.left[i] === 1;
      let t = this.t[i]! + dt / (last ? LAND : PASS);
      if (t >= 1) {
        a[i * 4] = a[i * 4 + 1]!;
        this.left[i] = this.left[i]! - 1;
        t = this.left[i] ? Math.min(t - 1, 0.5) : 0;
        if (this.left[i]) a[i * 4 + 1] = this.nextOf(i);
      }
      this.t[i] = t;
      // It falls under its own weight; the one that stays knocks once against the stop.
      let angle = Math.PI * (0.35 * t + 0.65 * t * t);
      if (this.left[i] === 1) {
        const f = t / 0.62;
        angle = f < 1 ? Math.PI * f * f : Math.PI - 0.2 * Math.sin(((f - 1) / 0.6129) * Math.PI);
      }
      a[i * 4 + 2] = angle;
    }
    this.flip.needsUpdate = true;
    this.turning = busy;
  }

  // ---------- where it hangs ----------

  /** The only layout reads, once per layout and never in between. */
  private measure(scroll: number): void {
    this.layout = motion.layout;
    const r = this.slot!.getBoundingClientRect();
    this.bar = document.querySelector<HTMLElement>('[data-header]')?.offsetHeight ?? 56;
    this.hx = r.left + r.width / 2;
    this.hy = r.top + scroll + r.height / 2;
    this.hw = r.width;
    this.dw = 0;
    const panel = this.dock?.closest<HTMLElement>('[data-board-panel]');
    const rail = panel?.parentElement;
    if (!this.dock || !panel || !rail) return;
    const css = getComputedStyle(panel);
    if (css.position !== 'sticky') return;
    const d = this.dock.getBoundingClientRect();
    const b = rail.getBoundingClientRect();
    const pad = getComputedStyle(rail);
    this.dw = d.width;
    this.dx = d.left + d.width / 2;
    this.dy = d.top + d.height / 2 - panel.getBoundingClientRect().top;
    this.panelStick = parseFloat(css.top) || 0;
    this.panelTop = b.top + scroll + (parseFloat(pad.paddingTop) || 0);
    this.panelEnd = b.bottom + scroll - (parseFloat(pad.paddingBottom) || 0) - panel.offsetHeight;
  }

  /** Works out the resting place for this scroll offset. Returns how far the board is docked, 0..1. */
  private settle(scroll: number): number {
    // Without a dock it is wound up a little faster than the page moves, so it never covers a line of text.
    let x = this.hx;
    let y = this.hy - scroll * 1.15;
    let w = this.hw;
    let p = 0;
    if (this.dw) {
      p = smoothstep(scroll, 0, Math.max(1, this.panelTop - this.panelStick));
      const top = Math.min(Math.max(this.panelTop - scroll, this.panelStick), this.panelEnd - scroll);
      x += (this.dx - x) * p;
      y = this.hy + (top + this.dy - this.hy) * p;
      w += (this.dw - w) * p;
    }
    this.x = x;
    this.y = y;
    this.w = w;
    return p;
  }

  update(input: FrameInput): boolean {
    if (this.away) return false;
    if (!this.slot || !this.ready) {
      const changed = this.root.visible;
      this.root.visible = false;
      this.wasShown = false;
      return changed;
    }
    const rm = input.reducedMotion;
    const dt = input.dt;
    let moving = false;

    if (this.layout !== motion.layout) {
      const { x, y, w } = this;
      this.measure(input.scroll);
      this.settle(input.scroll);
      // Carry on from where it hung on the page before.
      if (this.wasShown && !rm) {
        this.gx = x + this.gx - this.x;
        this.gy = y + this.gy - this.y;
        this.gw = w + this.gw - this.w;
      }
      moving = true;
    }
    if (this.scroll !== input.scroll) {
      this.scroll = input.scroll;
      moving = true;
    }
    const docked = this.settle(input.scroll);
    const keep = rm ? 0 : Math.exp(-6 * dt);
    this.gx *= keep;
    this.gy *= keep;
    this.gw *= keep;
    if (Math.abs(this.gx) + Math.abs(this.gy) + Math.abs(this.gw) > 0.05) moving = true;

    // ---- the clock, looked at once a second ----
    if (input.time - this.clockAt > 1 || !this.clock) {
      this.clockAt = input.time;
      const min = Math.floor(Date.now() / 60000) + 300; // Islamabad is five hours ahead, all year.
      const now = `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
      if (now !== this.clock) {
        this.clock = now;
        this.write();
      }
    }

    // ---- let down from the header ----
    if (rm) {
      this.drop = 0;
      this.dropV = 0;
    } else if (this.drop !== 0 || this.dropV !== 0) {
      this.dropV += (-this.drop * 46 - this.dropV * 9.5) * dt;
      this.drop += this.dropV * dt;
      if (Math.abs(this.drop) < 2e-4 && Math.abs(this.dropV) < 2e-3) this.drop = this.dropV = 0;
      moving = true;
    }

    const w = this.w + this.gw;
    const h = w / BOARD_RATIO;
    const x = this.x + this.gx;
    const y = this.y + this.gy - this.drop * (this.y + h * 0.6);
    const shown = y + h / 2 > 0 && y - h / 2 < this.viewH;
    if (!shown) {
      const changed = this.wasShown;
      this.root.visible = false;
      this.wasShown = false;
      return changed;
    }
    moving ||= !this.root.visible;
    this.root.visible = true;
    this.wasShown = true;

    // ---- pages of lines ----
    if (this.pages.length > 1 && !rm && !this.over && !this.turning) {
      this.held += dt;
      if (this.held > HOLD) {
        this.held = 0;
        this.page = (this.page + 1) % this.pages.length;
        this.write();
      }
    }
    if (this.turning) {
      this.turn(dt);
      moving = true;
    }

    // ---- it swings with the scroll, and leans with the pointer ----
    if (rm) this.sx = this.sz = this.tiltX = this.tiltY = 0;
    else {
      const push = MathUtils.clamp(input.velocity, -60, 60);
      this.sxv += (-this.sx * 52 - this.sxv * 3.6 - push * 0.045) * dt;
      this.sx += this.sxv * dt;
      this.szv += (-this.sz * 44 - this.szv * 2.6) * dt;
      this.sz += this.szv * dt;
      const inside = input.pointerInside;
      const ax = this.tiltX;
      const ay = this.tiltY;
      this.tiltX = damp(ax, inside ? -input.pointerY * 0.07 : 0, 3.5, dt);
      this.tiltY = damp(ay, inside ? input.pointerX * 0.13 : 0, 3.5, dt);
      if (
        Math.abs(this.sx) + Math.abs(this.sz) + (Math.abs(this.sxv) + Math.abs(this.szv)) * 0.1 > 4e-4 ||
        Math.abs(this.tiltX - ax) + Math.abs(this.tiltY - ay) > 2e-5
      )
        moving = true;
    }
    if (!moving && !input.pointerMoved && !input.tapped) return false;

    // ---- place it ----
    const wpp = (2 * Math.tan(degToRad(this.ctx.camera.fov / 2)) * CAM_Z) / Math.max(1, this.viewH);
    const free = 1 - docked;
    const scale = (w * wpp) / (OUT_X * 2);
    const yaw = -0.36 * free * (this.viewW < this.viewH ? 0.55 : 1) + this.tiltY * (0.35 + 0.65 * free);
    this.root.position.set((x - this.viewW / 2) * wpp, (this.viewH / 2 - this.bar) * wpp, 0);
    this.root.rotation.set(this.sx * free, 0, this.sz * (0.3 + 0.7 * free));
    const drop = -(y - this.bar) * wpp;
    this.body.position.set(0, drop, 0);
    this.body.rotation.set(0.05 * free + this.tiltX * (0.35 + 0.65 * free) + this.sx * 0.6 * free, yaw, 0);
    this.body.scale.setScalar(scale);
    const top = drop + (OUT_Y + 0.1) * scale;
    const over = 60 * wpp; // The rods end behind the glass of the header.
    const len = Math.max(0.0001, over - top);
    // Once the board sits in the summary it needs no rods, and they would cross the label above it.
    const thick = Math.max(0.00001, 0.045 * scale * (1 - smoothstep(docked, 0.7, 1)));
    for (let i = 0; i < 2; i++) {
      const a = (i ? 1 : -1) * ROD_X * scale;
      const back = (-DEEP / 2) * scale;
      const e = this.rods.instanceMatrix.array;
      const o = i * 16;
      e[o] = thick;
      e[o + 5] = len;
      e[o + 10] = thick;
      e[o + 12] = a * Math.cos(yaw) + back * Math.sin(yaw);
      e[o + 13] = top + len / 2;
      e[o + 14] = -a * Math.sin(yaw) + back * Math.cos(yaw);
      e[o + 15] = 1;
    }
    this.rods.instanceMatrix.needsUpdate = true;

    if (!rm && (input.pointerMoved || input.tapped)) this.brush(input);
    return true;
  }

  /** Ruffles the flaps between where the pointer was and where it is. */
  private brush(input: FrameInput): void {
    this.root.updateMatrixWorld();
    this.ndc.set(input.pointerX, input.pointerY);
    this.ray.setFromCamera(this.ndc, this.ctx.camera);
    const ray = this.ray.ray.applyMatrix4(this.inv.copy(this.flaps.matrixWorld).invert());
    const k = -ray.origin.z / ray.direction.z;
    const px = ray.origin.x + ray.direction.x * k;
    const py = ray.origin.y + ray.direction.y * k;
    const inside = (input.pointerInside || input.tapped) && Math.abs(px) < WIN_X && Math.abs(py) < WIN_Y;
    if (input.tapped && inside) {
      // A tap sends a wave out through the whole board.
      for (let i = 0; i < CELLS; i++) {
        const cx = ((i % COLS) - (COLS - 1) / 2) * PX - px;
        const cy = ((ROWS - 1) / 2 - Math.floor(i / COLS)) * PY - py;
        this.send(i, 4, Math.sqrt(cx * cx + cy * cy) * 0.07);
      }
      this.szv += px * 0.02;
    } else if (inside) {
      const fromX = this.over ? this.lastX : px;
      const fromY = this.over ? this.lastY : py;
      const steps = Math.min(12, 1 + Math.ceil(Math.max(Math.abs(px - fromX) / PX, Math.abs(py - fromY) / PY) * 2));
      for (let s = 1; s <= steps; s++) {
        const col = Math.floor((fromX + ((px - fromX) * s) / steps) / PX + COLS / 2);
        const row = Math.floor(ROWS / 2 - (fromY + ((py - fromY) * s) / steps) / PY);
        if (col < 0 || col >= COLS || row < 0 || row >= ROWS) continue;
        const i = row * COLS + col;
        if (!this.left[i]) this.send(i, 3, 0);
      }
      if (this.over) this.szv += MathUtils.clamp(px - fromX, -1, 1) * 0.035;
    }
    this.over = inside && !input.tapped;
    this.lastX = px;
    this.lastY = py;
  }

  dispose(): void {
    this.unmount();
    delete document.documentElement.dataset.boardLive;
    this.ctx.scene.remove(this.root);
    for (const g of this.geometries) g.dispose();
    this.rods.dispose();
    this.metal.dispose();
    this.flaps.material.dispose();
    this.lacquer.dispose();
    this.well.dispose();
    this.steel.dispose();
    this.glyphs.dispose();
  }
}
