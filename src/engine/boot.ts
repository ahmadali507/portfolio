import { Engine } from './Engine';
import type { MotionCore } from '../motion/core';
import type { Tier, WorldPart } from './types';

declare global {
  interface Window {
    /** Read-only counters for scripts/measure.mjs and the dev overlay. */
    __world?: { info: () => ReturnType<Engine['readInfo']>; engine: Engine };
  }
}

let engine: Engine | null = null;

/**
 * Creates the Engine once for the session and wires the router lifecycle.
 * ARCHITECTURE.md section 1: mount on astro:page-load, unmount on astro:before-swap.
 */
export async function boot(host: HTMLElement, core: MotionCore): Promise<void> {
  if (engine) return;
  try {
    engine = new Engine(host, core);
    const parts = await loadParts(engine);
    for (const part of parts) engine.add(part);

    document.addEventListener('astro:before-swap', () => engine?.unmount());
    const e = engine;
    document.addEventListener('astro:page-load', () => {
      e.mount(document);
      void late(e);
    });

    e.mount(document);
    e.start();
    void late(e);

    window.__world = { info: () => e.readInfo(), engine: e };

    // Hidden under automation (screenshots) unless ?stats is set.
    if (import.meta.env.DEV && (!navigator.webdriver || location.search.includes('stats'))) {
      const { StatsOverlay } = await import('./StatsOverlay');
      new StatsOverlay(e);
    }
  } catch (err) {
    if (engine) engine.fail(err);
    else {
      host.dataset.state = 'poster';
      console.warn('[world] could not start, showing the static poster.', err);
    }
  }
}

/** Parts that belong to one page only: loaded the first time a page with their stage is opened. */
const LATE: Array<{ stage: string; load: (e: Engine, tier: Tier) => Promise<WorldPart>; asked?: boolean }> = [
  { stage: '[data-board]', load: async (e, tier) => new (await import('./world/Board')).Board(e, tier) },
  { stage: '[data-cube-stage]', load: async (e, tier) => new (await import('./world/SkillCube')).SkillCube(e, tier) },
  { stage: '[data-product-stage]', load: async (e, tier) => new (await import('./world/ProductStack')).ProductStack(e, tier) },
];

async function late(e: Engine): Promise<void> {
  for (const item of LATE) {
    if (item.asked || !document.querySelector(item.stage)) continue;
    item.asked = true;
    const part = await item.load(e, e.quality.tier === 2 ? 2 : 1);
    e.add(part);
    part.mount(document);
  }
}

/** Scene parts. Kept in one place so the engine shell does not depend on any one world. */
async function loadParts(e: Engine): Promise<WorldPart[]> {
  const [{ Covers }, { HeroField }, { Screens }] = await Promise.all([
    import('./world/Covers'),
    import('./world/HeroField'),
    import('./world/Screens'),
  ]);
  // Tier 2 from the start on coarse pointers and small screens (ARCHITECTURE.md section 8).
  const weak = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600;
  const tier = weak ? 2 : 1;
  if (weak) e.quality.tier = 2;
  await e.light();
  return [new HeroField(e, tier), new Screens(e, tier), new Covers(e, tier)];
}
