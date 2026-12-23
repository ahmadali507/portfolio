import { Euler, Group, MathUtils, Vector3, type BufferGeometry, type Material } from 'three';
import { motion } from '../../motion/state';
import { HeroGrid } from './HeroGrid';
import { backOut, buildRigs, damp, smooth, type Beat, type Rig } from './heroRigs';
import type { EngineContext, FrameInput, Tier, WorldPart } from '../types';

/**
 * The home hero's 3D: one object at a time, floating beside the name on a grid of cells. There is
 * one object per role in the typed line, and each is a small working machine (heroRigs.ts). When
 * the typed role changes, the object on screen shrinks away with a turn and the next one grows in
 * its place and starts its work from the beginning. It turns slowly and leans toward the pointer.
 *
 * The About page opens on the same machines: there the reader chooses which one is out, and the words
 * of the paragraph that opens with it are its keystrokes (motion/about.ts).
 *
 * The world canvas normally sits above the page. While the hero is in view this part lowers it
 * beneath the page content (the hero has no background of its own), and raises it again as the work
 * section arrives and the object has sunk away. On the About page it stays beneath for the whole page.
 * Holds still under reduced motion.
 */

const CAM_Z = 11;
/** Seconds a finished machine is taken to have run, for the still picture under reduced motion. */
const SETTLED = 30;

interface Item extends Rig {
  /** Rest position: x and y as fractions of the visible half extents at that depth, z in world units. */
  fx: number;
  fy: number;
  z: number;
  size: number;
  rest: Euler;
  phase: number;
  lift: number;
  /** Seconds since its role came forward. */
  age: number;
}

// Placement: [fx, fy, z, size]. Wide screens put the object in the right half, beside the copy.
const WIDE: Array<[number, number, number, number]> = [
  [0.49, 0.02, -0.6, 2.05], // code
  [0.5, 0.02, -0.6, 2.2], // chip
  [0.5, 0.02, -0.6, 2.3], // web and phone
  [0.5, 0.02, -0.6, 2.35], // cloud
  [0.5, -0.12, -0.6, 2.2], // laptop
  [0.5, 0.02, -0.6, 1.95], // gears
];
// Tall screens: the object sits in the band between the header and the name.
const TALL: Array<[number, number, number, number]> = [
  [-0.03, 0.5, -1, 1.12],
  [-0.03, 0.5, -1, 1.15],
  [-0.03, 0.5, -1, 1.25],
  [-0.03, 0.49, -1, 1.25],
  [-0.03, 0.45, -1, 1.15],
  [-0.03, 0.5, -1, 0.98],
];


export class HeroField implements WorldPart {
  private readonly ctx: EngineContext;
  private readonly group = new Group();
  private readonly items: Item[] = [];
  private readonly geometries: BufferGeometry[] = [];
  private readonly materials: Material[] = [];
  private host: HTMLElement | null = null;
  private under = false;
  private aspect = 1;
  private viewH = 1;
  private tiltX = 0;
  private tiltY = 0;
  private hide = 1;
  private wasShown = false;
  private compiled = false;
  private readyAt = -1;
  /** True on tall screens, where the object sits above the name and not beside it. */
  private solo = false;
  private readonly v = new Vector3();
  private readonly grid: HeroGrid;
  private hero: HTMLElement | null = null;
  private heroH = 1;
  private layout = -1;
  private viewW = 1;
  private gridOn = false;
  private readonly beat: Beat = { k: 0, dt: 0, t: 0, n: 0, quiet: SETTLED, key: '' };
  private role = 0;
  private keySeq = 0;

  constructor(ctx: EngineContext, tier: Tier) {
    this.ctx = ctx;
    const rigs = buildRigs(
      {
        geo: (g) => (this.geometries.push(g), g),
        mat: (m) => (this.materials.push(m), m),
      },
      tier === 1 ? 2 : 1,
    );
    const rests = [0.05, 0.1, 0.06, 0.08, 0.42, 0.08];
    rigs.forEach((rig, i) => {
      this.items.push({ ...rig, fx: 0, fy: 0, z: 0, size: 1, rest: new Euler(rests[i], i === 5 ? -0.5 : -0.38, 0), phase: i * 1.37, lift: 0, age: 0 });
      this.group.add(rig.obj);
    });
    this.grid = new HeroGrid('#ffb224');
    ctx.scene.add(this.grid.mesh);
    this.group.visible = false;
    ctx.scene.add(this.group);
    // Compile the programs off the main thread where the GPU allows it, so the first hero frames do
    // not stall the typed line; the objects rise in once they are ready.
    ctx.renderer
      .compileAsync(this.group, ctx.camera, ctx.scene)
      .then(() => {
        this.compiled = true;
        ctx.invalidate();
      })
      .catch(() => {
        this.compiled = true;
      });
  }

  setTier(): void {}

  resize(width: number, height: number): void {
    this.aspect = width / Math.max(1, height);
    this.viewW = width;
    this.viewH = height;
    this.grid.resize(width, height, this.ctx.renderer.getPixelRatio());
    this.solo = this.aspect < 0.9;
    const layout = this.solo ? TALL : WIDE;
    // Squarer windows leave less room beside the copy, so the object gives way.
    const fit = this.solo ? 1 : Math.min(1, this.aspect / 1.55);
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i]!;
      const p = layout[i]!;
      it.fx = p[0];
      it.fy = p[1];
      it.z = p[2];
      it.size = p[3] * fit;
    }
  }

  mount(doc: Document): void {
    this.host = doc.getElementById('world');
    this.hero = doc.querySelector<HTMLElement>('[data-hero]');
    this.layout = -1;
    this.ctx.invalidate();
  }

  unmount(): void {
    this.hero = null;
    this.grid.mesh.visible = false;
    this.setUnder(false);
  }

  private setUnder(on: boolean): void {
    if (on === this.under) return;
    this.under = on;
    if (!this.host) return;
    if (on) this.host.dataset.under = '';
    else delete this.host.dataset.under;
  }

  update(input: FrameInput): boolean {
    const rm = input.reducedMotion;
    const dt = input.dt;
    const t = input.time;
    const home = motion.page === 'home';
    const about = motion.page === 'about';
    // Sink the object away as the work section rises, then hand the canvas back above the page.
    const goal = home
      ? smooth((motion.workIn - 0.12) / 0.3)
      : about
        ? smooth((input.scroll / this.heroH - 0.3) / 0.5)
        : 1;
    this.hide = rm ? goal : damp(this.hide, goal, 6, dt);
    if (this.compiled && this.readyAt < 0) this.readyAt = t;
    // Below the hero the canvas returns above the page: the skills cube and the project screens need it.
    const under = about || (home && input.scroll < this.viewH * 1.45);
    this.setUnder(under);

    // The grid belongs to the hero, and shows only while the canvas sits beneath the page.
    // Read once per layout, never in a frame that has nothing to do with one.
    if (this.layout !== motion.layout) {
      this.layout = motion.layout;
      this.heroH = this.hero ? this.hero.offsetHeight : this.viewH;
    }
    const heroH = this.heroH;
    const gridOn = under && input.scroll < heroH;
    this.grid.mesh.visible = gridOn;
    if (gridOn) {
      const inside = !rm && input.pointerInside;
      this.grid.update(
        t,
        dt,
        input.scroll,
        heroH,
        1,
        rm ? 99 : t - motion.mountedAt,
        rm,
        inside ? (input.pointerX * 0.5 + 0.5) * this.viewW : -1,
        inside ? (0.5 - input.pointerY * 0.5) * this.viewH : -1,
      );
    }
    const gridChanged = gridOn !== this.gridOn;
    this.gridOn = gridOn;

    const shown = (home || about) && this.compiled && this.hide < 0.999 && input.scroll < this.viewH * 1.4;
    this.group.visible = shown;
    if (!shown) {
      const changed = this.wasShown || gridChanged;
      this.wasShown = false;
      return changed || gridOn;
    }
    this.wasShown = true;

    const tanH = Math.tan(MathUtils.degToRad(this.ctx.camera.fov / 2));
    const worldPerPx = (2 * tanH * CAM_Z) / Math.max(1, this.viewH);
    // Rise in after the page mounts and the programs are ready, whichever is later.
    const since = t - Math.max(motion.mountedAt, this.readyAt);
    const appear = rm ? 1 : backOut((since - 0.3) / 1.2);
    const pointerOn = !rm && input.pointerInside;
    this.tiltX = rm ? 0 : damp(this.tiltX, pointerOn ? -input.pointerY * 0.26 : 0, 3, dt);
    this.tiltY = rm ? 0 : damp(this.tiltY, pointerOn ? input.pointerX * 0.42 : 0, 3, dt);
    this.group.rotation.set(0, 0, 0);
    // The object leaves a little slower than the page, so it reads as hanging in front of the grid.
    this.group.position.y = input.scroll * worldPerPx * 0.82;

    // What the typed line did since the last frame, for the machines it drives.
    const beat = this.beat;
    if (this.role !== motion.role) {
      this.role = motion.role;
      beat.n = 0;
      beat.quiet = SETTLED;
      this.items[this.role]!.age = 0;
    }
    beat.key = '';
    if (this.keySeq !== motion.keySeq) {
      this.keySeq = motion.keySeq;
      beat.key = motion.key;
      if (motion.key !== '\b') {
        beat.n++;
        beat.quiet = 0;
      }
    } else beat.quiet += dt;
    // A step this long settles every damped part at once, so a still picture is a finished one.
    beat.dt = rm ? SETTLED : dt;
    beat.t = rm ? 0 : t;

    const sink = this.hide;
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i]!;
      const o = it.obj;
      const active = i === motion.role ? 1 : 0;
      it.lift = rm ? active : damp(it.lift, active, 5, dt);
      // The outgoing object shrinks away before the next one grows in its place.
      const show = smooth(Math.max(0, it.lift * 2 - 1));

      const depth = it.z - sink * 3;
      const halfH = (CAM_Z - depth) * tanH;
      const bob = rm ? 0 : Math.sin(t * 0.8 + it.phase) * 0.1;
      this.v.set(it.fx * halfH * this.aspect, it.fy * halfH + bob - sink * 1.5, depth);
      o.position.copy(this.v);

      const sway = rm ? 0 : Math.sin(t * 0.32 + it.phase) * 0.16;
      o.rotation.set(
        it.rest.x + this.tiltX + (rm ? 0 : Math.sin(t * 0.5 + it.phase) * 0.05),
        it.rest.y + this.tiltY + sway + (1 - show) * -1.4,
        0,
      );
      const s = it.size * Math.max(0.0001, appear * show) * (1 - sink * 0.6);
      o.visible = s > 0.002;
      o.scale.setScalar(s);
      if (!o.visible) continue;
      it.age += dt;
      beat.k = rm ? SETTLED : it.age;
      it.tick(beat);
    }
    return true;
  }

  dispose(): void {
    this.setUnder(false);
    this.grid.dispose();
    this.ctx.scene.remove(this.group);
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    this.geometries.length = 0;
    this.materials.length = 0;
  }
}
