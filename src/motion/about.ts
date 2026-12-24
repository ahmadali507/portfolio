// The About page's own behaviour, loaded only there: the roles that drive the machine beside
// them, and the hour finder. Timing runs on gsap, so it shares the
// one ticker. Both answer to the reader and keep working under reduced motion, where they
// change state without travel.

import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type { MotionCore } from './core';
import { motion } from './state';

let stop: (() => void) | null = null;

export function mountAbout(doc: Document, core: MotionCore): void {
  stop?.();
  // The page may have changed while this file was loading.
  if (!doc.querySelector('[data-about]')) return;
  const off = new AbortController();
  const ends = [who(doc, core, off.signal), hours(doc, off.signal)];
  stop = () => {
    off.abort();
    for (const end of ends) end?.();
    stop = null;
  };
  doc.addEventListener('astro:before-swap', () => stop?.(), { once: true, signal: off.signal });
}

// ---------- The three roles ----------
const STROKE = 0.046; // seconds between keys
const FIRST = 0.9; // seconds before the first key when the page opens

function who(doc: Document, core: MotionCore, signal: AbortSignal): (() => void) | undefined {
  const roles = Array.from(doc.querySelectorAll<HTMLDetailsElement>('[data-who]'));
  if (!roles.length) return;
  let text = '';
  let at = 0;
  let clock = 0;
  const start = (role: HTMLDetailsElement, delay: number): void => {
    motion.role = Number(role.dataset.who);
    text = role.querySelector('.body')?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 90) ?? '';
    at = 0;
    clock = -delay;
  };
  for (const role of roles) {
    role.addEventListener('toggle', () => role.open && start(role, 0.25), { signal });
    // One role is always open, so the machine always has something to say.
    role.querySelector('summary')?.addEventListener('click', (e) => role.open && e.preventDefault(), { signal });
  }
  const open = roles.find((r) => r.open) ?? roles[0]!;
  start(open, FIRST);

  // The first words of the paragraph are the keys the machine is struck with.
  const frame = (_time: number, deltaMs: number): void => {
    if (motion.reduced || at >= text.length || motion.scroll > motion.view) return;
    clock += Math.min(deltaMs, 100) / 1000;
    if (clock < at * STROKE) return;
    motion.key = text[at++]!;
    motion.keySeq++;
  };
  core.addFrame(frame);
  return () => core.removeFrame(frame);
}

// ---------- The hour finder ----------
const DAY = 1440;

/** Minutes a zone is ahead of UTC at a given moment. */
function ahead(zone: string, at: Date): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
  }).formatToParts(at);
  const n = (type: string): number => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return Math.round((Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute')) - at.getTime()) / 60000);
}

function hours(doc: Document, signal: AbortSignal): (() => void) | undefined {
  const chart = doc.querySelector<HTMLElement>('[data-hours]');
  const input = chart?.querySelector<HTMLInputElement>('[data-hours-input]');
  const glass = chart?.querySelector<HTMLElement>('[data-hours-drag]');
  if (!chart || !input || !glass) return;
  const now = new Date();
  const rows = Array.from(chart.querySelectorAll<HTMLElement>('[data-zone]')).map((el) => ({
    el,
    time: el.querySelector<HTMLElement>('[data-time]')!,
    day: el.querySelector<HTMLElement>('[data-day]')!,
    ahead: ahead(el.dataset.zone!, now),
  }));
  const home = rows[0]!.ahead;
  for (const row of rows) {
    row.el.querySelectorAll<HTMLElement>('.bars i').forEach((bar, h) => {
      const local = (((h * 60 + row.ahead - home) % DAY) + DAY) % DAY;
      // Tall at one in the afternoon, short at one at night.
      bar.style.setProperty('--h', (0.5 - 0.5 * Math.cos(((local + 30 - 60) / DAY) * Math.PI * 2)).toFixed(3));
      bar.toggleAttribute('data-day', local >= 540 && local < 1080);
    });
  }
  const pad = (n: number): string => String(n).padStart(2, '0');
  const state = { m: 0 };
  /** Reads one moment, in minutes of the day in Islamabad, on every clock. */
  const show = (): void => {
    const m = Math.round(state.m);
    chart.style.setProperty('--p', (state.m / DAY).toFixed(4));
    for (const row of rows) {
      const raw = m + row.ahead - home;
      const local = ((raw % DAY) + DAY) % DAY;
      row.time.textContent = `${pad(Math.floor(local / 60))}:${pad(local % 60)}`;
      row.day.textContent = raw < 0 ? 'the day before' : raw >= DAY ? 'the day after' : '';
      row.el.toggleAttribute('data-open', local >= 540 && local < 1080);
    }
    input.value = String(m);
    input.setAttribute('aria-valuetext', rows.map((r) => `${r.el.querySelector('.city')?.textContent} ${r.time.textContent}`).join(', '));
  };
  const current = (): number => {
    const d = new Date();
    return (((d.getUTCHours() * 60 + d.getUTCMinutes() + home) % DAY) + DAY) % DAY;
  };
  const travel = (to: number, duration: number): void => {
    gsap.killTweensOf(state);
    if (motion.reduced) {
      state.m = to;
      show();
    } else gsap.to(state, { m: to, duration, ease: 'expo.out', onUpdate: show });
  };
  const point = (e: PointerEvent): void => {
    const box = glass.getBoundingClientRect();
    const share = Math.min(1, Math.max(0, (e.clientX - box.left) / Math.max(1, box.width)));
    travel(Math.min(DAY - 15, Math.round((share * DAY) / 15) * 15), 0.35);
  };
  glass.addEventListener(
    'pointerdown',
    (e) => {
      glass.setPointerCapture(e.pointerId);
      point(e);
    },
    { signal },
  );
  glass.addEventListener('pointermove', (e) => glass.hasPointerCapture(e.pointerId) && point(e), { signal });
  input.addEventListener('input', () => travel(Number(input.value), 0.25), { signal });
  chart.querySelector('[data-hours-now]')?.addEventListener('click', () => travel(current(), 0.9), { signal });

  // The marker sweeps in from midnight to the time it is now.
  state.m = motion.reduced ? current() : 0;
  show();
  const trigger = motion.reduced
    ? null
    : ScrollTrigger.create({ trigger: chart, start: 'top 75%', once: true, onEnter: () => travel(current(), 2) });
  return () => {
    trigger?.kill();
    gsap.killTweensOf(state);
  };
}
