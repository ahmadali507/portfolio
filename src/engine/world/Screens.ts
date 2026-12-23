import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  Group,
  ImageBitmapLoader,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  Plane,
  PlaneGeometry,
  Raycaster,
  ShaderMaterial,
  SRGBColorSpace,
  Texture,
  Vector2,
  Vector3,
  Vector4,
  type BufferGeometry,
} from 'three';
import { motion } from '../../motion/state';
import type { ScreenData } from '../../lib/screens';
import { SCREEN_FRAG, SCREEN_VERT } from '../shaders/screen';
import { drawFlow } from './flowArt';
import { slabGeometry } from './slab';
import type { EngineContext, FrameInput, Tier, WorldPart } from '../types';

const { damp, clamp } = MathUtils;

/**
 * The project screens: a deck of metal-edged glass panels, one per screen of the project in front.
 *
 * Each panel keeps the same time. It stands lit in full, so the reader sees what the product is; the
 * view moves in and a light closes on the one part worth looking at; it holds; then the panel drops
 * and goes to the back of the deck while the next one steps forward. The clock starts when a project
 * arrives, never before, so nobody lands in the middle of it. While the pointer is on the front
 * panel the clock stops, the light follows the pointer, and the screen does not change.
 *
 * On the home page the deck follows the pinned work section and changes with the project in front.
 * On a case study it stands in the page at the cover.
 */

const CAM_Z = 11;
const W = 2.05; // the face, in deck units; its height is 1
const RIM = 0.036;
const DEPTH = 0.06;

/** Seconds of each beat. */
const FULL = 1.5;
const MOVE = 1.15;
const HOLD = 2.5;
const SWAP = 1.15;
const ARRIVE = 1.15;
const LEAVE = 0.55;
/** One whole turn of a panel, for the progress marks in the page. */
const BEAT = FULL + MOVE + HOLD + SWAP;

const inOut = (t: number): number => {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
const outExpo = (t: number): number => (t >= 1 ? 1 : t <= 0 ? 0 : 1 - Math.pow(2, -10 * t));
const inCubic = (t: number): number => {
  const x = clamp(t, 0, 1);
  return x * x * x;
};

interface Picture {
  texture: Texture | null;
  bitmap: ImageBitmap | null;
  uploaded: boolean;
  dead: boolean;
}

interface Panel {
  group: Group;
  face: ShaderMaterial;
  data: ScreenData | null;
  picture: Picture | null;
  /** View that frames this panel's region: centre and zoom on the face. */
  vx: number;
  vy: number;
  zoom: number;
}

class Deck {
  readonly group = new Group();
  readonly panels: Panel[] = [];
  /** Panels from front to back. */
  readonly order: number[] = [0, 1, 2];
  project = -1;
  count = 0;
  /** Seconds since the front panel settled, and seconds into a swap, or -1. */
  clock = 0;
  swap = -1;
  arrive = 0;
  leave = -1;
  dir = 1;
}

export class Screens implements WorldPart {
  private readonly ctx: EngineContext;
  private readonly root = new Group();
  private readonly decks: Deck[] = [new Deck(), new Deck()];
  private front = 0;
  private readonly geometries: BufferGeometry[] = [];
  private readonly metal: MeshPhysicalMaterial;
  private readonly glass: MeshPhysicalMaterial;
  private readonly pictures = new Map<ScreenData, Picture>();
  private readonly loader = new ImageBitmapLoader();
  private readonly blank = new Texture();

  private projects: ScreenData[][] = [];
  private stage: HTMLElement | null = null;
  private pin: HTMLElement | null = null;
  private cap: HTMLElement | null = null;
  private capLabel: HTMLElement | null = null;
  private capCount: HTMLElement | null = null;
  private capMarks: HTMLElement[] = [];
  private near = false;
  private watcher: IntersectionObserver | null = null;
  private live = false;
  private started = false;

  private layout = -1;
  private viewW = 1;
  private viewH = 1;
  private px = 0;
  private py = 0;
  private boxW = 1;
  private boxH = 1;
  private tiltX = 0;
  private tiltY = 0;
  private lean = 0;
  private hover = 0;
  private held = false;
  private wasShown = false;

  private readonly spot = new Vector2(0.5, 0.5);
  private readonly aim = new Vector2(0.5, 0.5);
  private readonly ndc = new Vector2();
  private readonly ray = new Raycaster();
  private readonly plane = new Plane(new Vector3(0, 0, 1), -DEPTH / 2);
  private readonly hit = new Vector3();
  private readonly inv = new Matrix4();

  constructor(ctx: EngineContext, tier: Tier) {
    this.ctx = ctx;
    this.loader.setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', ...(tier === 1 ? {} : { resizeWidth: 1024, resizeQuality: 'high' }) });

    this.metal = new MeshPhysicalMaterial({ color: '#8f949b', metalness: 1, roughness: 0.28 });
    // The glass adds only what it reflects, so the picture under it keeps its own colours.
    this.glass = new MeshPhysicalMaterial({
      color: '#000000',
      roughness: 0.16,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      envMap: ctx.scene.environment,
      envMapIntensity: 0.55,
    });
    const body = slabGeometry(W + RIM, 1 + RIM, DEPTH, 0.075, 0.018, tier === 1 ? 8 : 5, 3);
    const face = new PlaneGeometry(W, 1);
    this.geometries.push(body, face);

    const accent = new Color('#ffb224');
    for (const deck of this.decks) {
      for (let i = 0; i < 3; i++) {
        const material = new ShaderMaterial({
          vertexShader: SCREEN_VERT,
          fragmentShader: SCREEN_FRAG,
          transparent: true,
          toneMapped: false,
          uniforms: {
            uMap: { value: this.blank },
            uReady: { value: 0 },
            uCover: { value: new Vector4(0, 0, 1, 1) },
            uView: { value: new Vector3(0.5, 0.5, 1) },
            uFocus: { value: new Vector4(0.5, 0.5, 0.2, 0.2) },
            uSpot: { value: 0 },
            uPointer: { value: new Vector3(0.5, 0.5, 0) },
            uLit: { value: 1 },
            uAspect: { value: W },
            uAccent: { value: accent },
          },
        });
        const group = new Group();
        const screen = new Mesh(face, material);
        screen.position.z = DEPTH / 2 + 0.001;
        screen.renderOrder = 1;
        const pane = new Mesh(face, this.glass);
        pane.position.z = DEPTH / 2 + 0.004;
        pane.renderOrder = 2;
        group.add(new Mesh(body, this.metal), screen, pane);
        deck.group.add(group);
        deck.panels.push({ group, face: material, data: null, picture: null, vx: 0.5, vy: 0.5, zoom: 1 });
      }
      deck.group.visible = false;
      this.root.add(deck.group);
    }
    this.root.visible = false;
    ctx.scene.add(this.root);
    void ctx.renderer.compileAsync(this.root, ctx.camera, ctx.scene).catch(() => undefined);
  }

  setTier(): void {}

  resize(width: number, height: number): void {
    this.viewW = width;
    this.viewH = height;
    this.layout = -1;
  }

  mount(doc: Document): void {
    this.unmount();
    const hosts = Array.from(doc.querySelectorAll<HTMLElement>('[data-screens]')).filter((el) => el !== doc.documentElement);
    const first = hosts[0];
    if (!first) return;
    this.projects = hosts.map((el) => {
      try {
        return (JSON.parse(el.dataset.screens ?? '[]') as ScreenData[]).slice(0, 3);
      } catch {
        return [];
      }
    });
    this.stage = first.closest<HTMLElement>('[data-screens-stage]') ?? first;
    this.pin = this.stage.closest<HTMLElement>('[data-screens-pin]');
    this.cap = doc.querySelector<HTMLElement>('[data-screens-cap]');
    this.capLabel = this.cap?.querySelector<HTMLElement>('[data-cap-label]') ?? null;
    this.capCount = this.cap?.querySelector<HTMLElement>('[data-cap-count]') ?? null;
    this.capMarks = this.cap ? Array.from(this.cap.querySelectorAll<HTMLElement>('[data-cap-mark]')) : [];
    this.cap?.style.setProperty('--beat', `${BEAT}s`);
    // Pictures load a screen and a half before they are needed.
    this.watcher = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) this.near = true;
      },
      { rootMargin: '150% 0px' },
    );
    this.watcher.observe(this.stage);
    this.layout = -1;
    this.setLive(!motion.reduced);
    this.ctx.invalidate();
  }

  unmount(): void {
    this.watcher?.disconnect();
    this.watcher = null;
    this.stage = null;
    this.pin = null;
    this.cap = null;
    this.capLabel = null;
    this.capCount = null;
    this.capMarks = [];
    this.near = false;
    this.started = false;
    this.root.visible = false;
    for (const d of this.decks) this.clear(d);
    for (const p of this.pictures.values()) this.free(p);
    this.pictures.clear();
    this.projects = [];
    this.setLive(false);
  }

  /** Tells the page whether the panels stand in for its stills. */
  private setLive(on: boolean): void {
    if (this.live === on) return;
    this.live = on;
    if (on) document.documentElement.dataset.panels = 'live';
    else delete document.documentElement.dataset.panels;
  }

  // ---------- pictures ----------

  private free(p: Picture): void {
    p.dead = true;
    p.texture?.dispose();
    p.bitmap?.close();
    p.texture = null;
    p.bitmap = null;
  }

  private request(data: ScreenData): Picture {
    const known = this.pictures.get(data);
    if (known) return known;
    const made: Picture = { texture: null, bitmap: null, uploaded: false, dead: false };
    this.pictures.set(data, made);
    const finish = (texture: Texture): void => {
      texture.colorSpace = SRGBColorSpace;
      texture.minFilter = LinearMipmapLinearFilter;
      texture.magFilter = LinearFilter;
      texture.anisotropy = Math.min(8, this.ctx.renderer.capabilities.getMaxAnisotropy());
      texture.needsUpdate = true;
      made.texture = texture;
      this.ctx.invalidate();
    };
    if (data.flow) {
      void drawFlow(data.flow).then((canvas) => {
        if (!made.dead) finish(new CanvasTexture(canvas));
      });
    } else {
      this.loader
        .loadAsync(data.src)
        .then((bitmap) => {
          if (made.dead) {
            bitmap.close();
            return;
          }
          made.bitmap = bitmap;
          const texture = new Texture(bitmap);
          texture.flipY = false;
          finish(texture);
        })
        .catch(() => undefined);
    }
    return made;
  }

  /** Keeps the pictures of the project in front and its neighbours, and lets the rest go. */
  private stock(project: number): void {
    for (let i = Math.max(0, project - 1); i <= Math.min(this.projects.length - 1, project + 1); i++) {
      for (const s of this.projects[i]!) this.request(s);
    }
    for (const [data, pic] of this.pictures) {
      const owner = this.projects.findIndex((list) => list.includes(data));
      const used = this.decks.some((d) => d.project === owner);
      if (Math.abs(owner - project) > 1 && !used) {
        this.free(pic);
        this.pictures.delete(data);
      }
    }
  }

  /** Sends at most one picture a frame to the GPU, so an upload never costs two frames in a row. */
  private upload(): boolean {
    for (const pic of this.pictures.values()) {
      if (pic.texture && !pic.uploaded) {
        this.ctx.renderer.initTexture(pic.texture);
        pic.uploaded = true;
        return true;
      }
    }
    return false;
  }

  // ---------- decks ----------

  private clear(d: Deck): void {
    d.project = -1;
    d.count = 0;
    d.group.visible = false;
    for (const p of d.panels) {
      p.data = null;
      p.picture = null;
      p.face.uniforms.uMap!.value = this.blank;
      p.face.uniforms.uReady!.value = 0;
    }
  }

  private deal(d: Deck, project: number, dir: number): void {
    this.clear(d);
    const list = this.projects[project] ?? [];
    d.project = project;
    d.count = list.length;
    d.clock = 0;
    d.swap = -1;
    d.arrive = 0;
    d.leave = -1;
    d.dir = dir;
    d.group.visible = d.count > 0;
    this.stock(project);
    for (let i = 0; i < 3; i++) {
      d.order[i] = i;
      const panel = d.panels[i]!;
      const data = list[i];
      panel.group.visible = Boolean(data);
      if (!data) continue;
      panel.data = data;
      panel.picture = this.request(data);
      this.frame(panel, data);
    }
    this.caption(d, 0);
  }

  /** Fits a picture to the face, and works out the view that shows its region well. */
  private frame(panel: Panel, data: ScreenData): void {
    const u = panel.face.uniforms;
    const cover = u.uCover!.value as Vector4;
    const focus = u.uFocus!.value as Vector4;
    const [fx, fy, fw, fh] = data.focus;
    const shape = data.width / data.height;
    const w = Math.min(1, W / shape);
    const h = Math.min(1, shape / W);
    // A picture of another shape is cut toward its region, never away from it.
    const x = clamp(fx + fw / 2 - w / 2, 0, 1 - w);
    const y = h < 0.97 ? clamp(fy + fh / 2 - h / 2, 0, 1 - h) : 0;
    cover.set(x, y, w, h);
    focus.set((fx + fw / 2 - x) / w, (fy + fh / 2 - y) / h, fw / 2 / w, fh / 2 / h);
    const zoom = clamp(Math.min(0.66 / (focus.z * 2), 0.72 / (focus.w * 2)), 1.06, 1.5);
    panel.zoom = zoom;
    panel.vx = clamp(focus.x, 0.5 / zoom, 1 - 0.5 / zoom);
    panel.vy = clamp(focus.y, 0.5 / zoom, 1 - 0.5 / zoom);
  }

  /** The caption under the deck: which screen this is. Written only when it changes. */
  private caption(d: Deck, index: number): void {
    const panel = d.panels[d.order[index] ?? 0];
    if (!this.cap || !panel?.data) return;
    const at = this.projects[d.project]!.indexOf(panel.data);
    if (this.capLabel) this.capLabel.textContent = panel.data.label;
    if (this.capCount) this.capCount.textContent = `${at + 1} / ${d.count}`;
    for (let i = 0; i < this.capMarks.length; i++) {
      const mark = this.capMarks[i]!;
      mark.hidden = i >= d.count || d.count < 2;
      if (i === at) mark.dataset.on = '';
      else delete mark.dataset.on;
    }
  }

  private measure(scroll: number): void {
    if (!this.stage) return;
    const s = this.stage.getBoundingClientRect();
    const top = this.pin ? this.pin.getBoundingClientRect().top : -scroll;
    this.px = s.left + s.width / 2;
    this.py = s.top - top + s.height / 2;
    this.boxW = s.width;
    this.boxH = s.height;
  }

  update(input: FrameInput): boolean {
    const rm = input.reducedMotion;
    if (this.stage && this.live === rm) this.setLive(!rm);
    const busy = this.near && !rm && this.stage !== null ? this.upload() : false;
    if (this.near && !this.started && this.pictures.size === 0 && !rm) this.stock(this.pin ? motion.workActive : 0);

    if (this.layout !== motion.layout) {
      this.layout = motion.layout;
      this.measure(input.scroll);
    }
    // Where the middle of the stage is on screen, in CSS pixels.
    const y = this.pin ? this.py + (1 - motion.workIn - motion.workOut) * motion.view : this.py - input.scroll;
    const reach = this.boxH * 0.5 + 40;
    const shown = this.stage !== null && !rm && y > -reach && y < this.viewH + reach;
    this.root.visible = shown;
    if (!shown) {
      const changed = this.wasShown;
      this.wasShown = false;
      return changed || busy;
    }
    this.wasShown = true;
    const dt = input.dt;

    // The deck is dealt once the stage is properly in view, so its first beat is seen.
    const ready = this.pin ? motion.workIn > 0.6 : y < this.viewH * 1.15;
    if (!this.started) {
      if (!ready) return busy;
      this.started = true;
      this.deal(this.decks[this.front]!, this.pin ? motion.workActive : 0, 1);
      this.decks[this.front]!.arrive = 0;
    } else if (this.pin && motion.workIn < 0.25) {
      // Back above the section: the deck is dealt again on the next visit.
      this.started = false;
      for (const d of this.decks) this.clear(d);
      return true;
    }

    const now = this.decks[this.front]!;
    if (this.pin && now.project !== motion.workActive) {
      const dir = motion.workActive > now.project ? 1 : -1;
      now.leave = 0;
      now.dir = dir;
      this.front = 1 - this.front;
      this.deal(this.decks[this.front]!, motion.workActive, dir);
      // The new deck waits for the old one to clear the stage, so the two never cross.
      this.decks[this.front]!.arrive = -LEAVE * 0.62;
    }
    const deck = this.decks[this.front]!;

    // ---- pointer ----
    const inside = input.pointerInside && deck.arrive > 0.7;
    this.tiltX = damp(this.tiltX, inside ? -input.pointerY * 0.075 : 0, 4, dt);
    this.tiltY = damp(this.tiltY, inside ? input.pointerX * 0.13 : 0, 4, dt);
    this.lean = damp(this.lean, this.pin ? clamp(motion.workPos - motion.workActive, -0.5, 0.5) : clamp((y / this.viewH - 0.5) * 0.8, -0.5, 0.5), 5, dt);
    const over = inside && deck.swap < 0 && deck.count > 0 && this.touch(input, deck);
    if (over !== this.held) {
      this.held = over;
      if (this.cap) {
        if (over) this.cap.dataset.held = '';
        else delete this.cap.dataset.held;
      }
      if (over && this.hover < 0.05) this.spot.copy(this.aim);
    }
    this.hover = damp(this.hover, over ? 1 : 0, 6, dt);
    this.spot.x = damp(this.spot.x, this.aim.x, 11, dt);
    this.spot.y = damp(this.spot.y, this.aim.y, 11, dt);

    // ---- place on the page ----
    const wpp = (2 * Math.tan(MathUtils.degToRad(this.ctx.camera.fov / 2)) * CAM_Z) / Math.max(1, this.viewH);
    const portrait = this.viewW < 900;
    // The front panel takes most of the stage; the rest is room for the ones behind it.
    const fill = this.pin ? 0.87 : 0.8;
    const scale = Math.min((this.boxW * fill) / W, this.boxH * (fill + 0.01)) * wpp;
    this.root.position.set((this.px - this.viewW / 2) * wpp, (this.viewH / 2 - y) * wpp, 0);
    this.root.scale.setScalar(scale);
    this.root.rotation.set(0.05 + this.tiltX, (portrait ? -0.2 : -0.36) + this.tiltY + this.lean * 0.16, 0);

    for (const d of this.decks) if (d.project >= 0) this.play(d, dt, d === deck);
    return true;
  }

  /** Is the pointer on the front panel? Leaves its place on the face in aim. */
  private touch(input: FrameInput, d: Deck): boolean {
    const front = d.panels[d.order[0]!]!;
    this.ndc.set(input.pointerX, input.pointerY);
    this.ray.setFromCamera(this.ndc, this.ctx.camera);
    this.inv.copy(front.group.matrixWorld).invert();
    this.ray.ray.applyMatrix4(this.inv);
    if (!this.ray.ray.intersectPlane(this.plane, this.hit)) return false;
    const u = this.hit.x / W + 0.5;
    const v = 0.5 - this.hit.y;
    if (u < 0 || u > 1 || v < 0 || v > 1) return false;
    this.aim.set(u, v);
    return true;
  }

  /** Advances one deck and poses its panels. */
  private play(d: Deck, dt: number, current: boolean): void {
    const n = d.count;
    if (d.leave >= 0) {
      d.leave += dt / LEAVE;
      if (d.leave >= 1.15) {
        this.clear(d);
        return;
      }
    }
    if (d.arrive < 1.4) d.arrive += dt / ARRIVE;
    const held = current && this.held;
    if (d.leave < 0 && d.arrive > 0.8) {
      if (d.swap >= 0) {
        const before = d.swap;
        d.swap += dt / SWAP;
        if (before < 0.4 && d.swap >= 0.4) this.caption(d, 1);
        if (d.swap >= 1) {
          const first = d.order[0]!;
          for (let i = 0; i < n - 1; i++) d.order[i] = d.order[i + 1]!;
          d.order[n - 1] = first;
          d.swap = -1;
          d.clock = 0;
        }
      } else if (!held) {
        d.clock += dt;
        if (d.clock > FULL + MOVE + HOLD) {
          if (n > 1) d.swap = 0;
          else if (d.clock > FULL + MOVE * 2 + HOLD) d.clock = 0;
        }
      }
    }

    const u = d.swap >= 0 ? d.swap : 0;
    for (let i = 0; i < n; i++) {
      const panel = d.panels[d.order[i]!]!;
      const g = panel.group;
      const isFront = i === 0;

      // The slot this panel stands in, from the front; it steps forward as the deck turns over.
      let slot = i;
      let drop = 0;
      let tip = 0;
      let z = -slot * 0.42;
      if (d.swap >= 0) {
        if (isFront) {
          // Down past the lower edge, back under the deck, and up into the last place.
          const down = inOut(u / 0.52);
          const rise = inOut((u - 0.46) / 0.54);
          drop = down * 1.28 * (1 - rise);
          tip = Math.sin(Math.PI * clamp(u / 0.9, 0, 1)) * 0.5;
          slot = (n - 1) * inOut((u - 0.3) / 0.5);
          z = -slot * 0.42 - Math.sin(Math.PI * clamp((u - 0.3) / 0.7, 0, 1)) * 0.25;
        } else {
          slot = i - inOut((u - 0.16 - i * 0.05) / 0.72);
          z = -slot * 0.42;
        }
      }

      // Arriving, the panels stand up one after another; leaving, they go the way the page went.
      const a = outExpo((d.arrive - i * 0.09) / 1);
      const l = d.leave >= 0 ? inCubic(d.leave - i * 0.05) : 0;
      const off = 1 - a;
      g.visible = a > 0;
      const spread = (n - 1) / 2;
      g.position.set(
        (slot - spread) * 0.1,
        (slot - spread) * 0.115 - drop - d.dir * off * 2.2 + d.dir * l * 2.1,
        z - off * 1.1 + l * 0.9,
      );
      g.rotation.set(tip + d.dir * off * 0.85 - d.dir * l * 0.55, off * -0.5, 0);

      // ---- the light on the face ----
      const f = panel.face.uniforms;
      const pic = panel.picture;
      if (pic?.uploaded && pic.texture) {
        f.uMap!.value = pic.texture;
        f.uReady!.value = damp(f.uReady!.value as number, 1, 7, dt);
      }
      let k = 0;
      if (isFront) {
        k = inOut((d.clock - FULL) / MOVE);
        if (d.swap >= 0) k *= 1 - inOut(u / 0.4);
        else if (n === 1) k *= 1 - inOut((d.clock - FULL - MOVE - HOLD) / MOVE);
      }
      const h = isFront && current ? this.hover : 0;
      const push = k * (1 - h);
      const zoom = 1 + (panel.zoom - 1) * push;
      (f.uView!.value as Vector3).set(
        clamp(0.5 + (panel.vx - 0.5) * push, 0.5 / zoom, 1 - 0.5 / zoom),
        clamp(0.5 + (panel.vy - 0.5) * push, 0.5 / zoom, 1 - 0.5 / zoom),
        zoom,
      );
      f.uSpot!.value = Math.max(push * 0.9, h * 0.85);
      (f.uPointer!.value as Vector3).set(this.spot.x, this.spot.y, h);
      f.uLit!.value = (1 - 0.62 * clamp(slot, 0, 1)) * (0.25 + 0.75 * a);
    }
  }

  dispose(): void {
    this.unmount();
    this.ctx.scene.remove(this.root);
    for (const g of this.geometries) g.dispose();
    for (const d of this.decks) for (const p of d.panels) p.face.dispose();
    this.metal.dispose();
    this.glass.dispose();
    this.blank.dispose();
  }
}
