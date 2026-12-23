// The About page's own behaviour, loaded only there: the roles that drive the machine beside them, the
// satisfiability puzzle with its solver, and the hour finder. Timing runs on gsap, so it shares the
// one ticker. All three answer to the reader and keep working under reduced motion, where they
// change state without travel.

import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SWITCHES } from '@/config/about';
import type { MotionCore } from './core';
import { motion } from './state';

let stop: (() => void) | null = null;

export function mountAbout(doc: Document, core: MotionCore): void {
  stop?.();
  // The page may have changed while this file was loading.
  if (!doc.querySelector('[data-about]')) return;
  const off = new AbortController();
  const ends = [who(doc, core, off.signal), solver(doc, off.signal), hours(doc, off.signal)];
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

// ---------- The puzzle ----------
/** -1 undecided, 0 off, 1 on. */
type Value = -1 | 0 | 1;
type Step =
  | { kind: 'guess' | 'flip'; v: number; to: 0 | 1 }
  | { kind: 'force'; v: number; to: 0 | 1; rule: number }
  | { kind: 'break'; rule: number }
  | { kind: 'undo'; vs: number[] };

const literal = (l: number, values: Value[]): Value => {
  const v = values[Math.abs(l) - 1]!;
  return v < 0 ? -1 : ((l > 0 ? v : 1 - v) as Value);
};

/** DPLL: guess a switch, follow what the rules force, and take the guess back when one breaks. */
function solve(rules: number[][], count: number): Step[] {
  const values = new Array<Value>(count).fill(-1);
  const steps: Step[] = [];
  const settle = (made: number[]): boolean => {
    for (let again = true; again; ) {
      again = false;
      for (let j = 0; j < rules.length; j++) {
        const rule = rules[j]!;
        if (rule.some((l) => literal(l, values) === 1)) continue;
        const free = rule.filter((l) => literal(l, values) < 0);
        if (!free.length) {
          steps.push({ kind: 'break', rule: j });
          return false;
        }
        if (free.length > 1) continue;
        const v = Math.abs(free[0]!) - 1;
        const to = free[0]! > 0 ? 1 : 0;
        values[v] = to;
        made.push(v);
        steps.push({ kind: 'force', v, to, rule: j });
        again = true;
      }
    }
    return true;
  };
  const search = (): boolean => {
    const v = values.indexOf(-1);
    if (v < 0) return true;
    for (const to of [0, 1] as const) {
      const made = [v];
      values[v] = to;
      steps.push({ kind: to ? 'flip' : 'guess', v, to });
      if (settle(made) && search()) return true;
      for (const m of made) values[m] = -1;
      steps.push({ kind: 'undo', vs: made });
    }
    return false;
  };
  if (settle([])) search();
  return steps;
}

function solver(doc: Document, signal: AbortSignal): (() => void) | undefined {
  const board = doc.querySelector<HTMLElement>('[data-sat]');
  if (!board) return;
  const rules = JSON.parse(board.dataset.rules ?? '[]') as number[][];
  const inputs = Array.from(board.querySelectorAll<HTMLInputElement>('[data-sat-input]'));
  const labels = inputs.map((i) => i.closest<HTMLElement>('[data-sat-switch]')!);
  const rows = Array.from(board.querySelectorAll<HTMLElement>('[data-sat-rule]'));
  const wires = Array.from(board.querySelectorAll<SVGElement>('[data-sat-wire]'));
  const say = board.querySelector<HTMLElement>('[data-sat-say]');
  const go = board.querySelector<HTMLButtonElement>('[data-sat-solve]');
  const again = board.querySelector<HTMLButtonElement>('[data-sat-reset]');
  if (!say || !go || !again) return;
  const hint = say.textContent ?? '';
  const values = inputs.map((i) => (i.checked ? 1 : 0) as Value);
  rows.forEach((r, j) => r.style.setProperty('--j', String(j)));
  let run: gsap.core.Tween | null = null;

  /** Shows the switches, the wires, and the rules as they stand. Returns how many rules hold. */
  const paint = (): number => {
    let held = 0;
    let w = 0;
    inputs.forEach((input, i) => {
      input.checked = values[i] === 1;
      labels[i]!.toggleAttribute('data-open', values[i]! < 0);
    });
    rules.forEach((rule, j) => {
      let holds = false;
      for (const l of rule) {
        const yes = literal(l, values) === 1;
        wires[w++]?.toggleAttribute('data-true', yes);
        holds ||= yes;
      }
      if (holds) held++;
      rows[j]!.toggleAttribute('data-true', holds);
      rows[j]!.removeAttribute('data-broken');
    });
    board.toggleAttribute('data-solved', held === rules.length && !values.includes(-1));
    return held;
  };
  const halt = (): void => {
    run?.kill();
    run = null;
    for (let i = 0; i < values.length; i++) if (values[i]! < 0) values[i] = 0;
  };

  inputs.forEach((input, i) => {
    input.addEventListener(
      'change',
      () => {
        halt();
        values[i] = input.checked ? 1 : 0;
        const held = paint();
        say.textContent = held === rules.length ? 'All seven rules hold. That is the only answer there is.' : `${held} of ${rules.length} rules hold.`;
      },
      { signal },
    );
  });
  again.addEventListener(
    'click',
    () => {
      halt();
      values.fill(0);
      paint();
      say.textContent = hint;
    },
    { signal },
  );
  go.addEventListener(
    'click',
    () => {
      halt();
      const steps = solve(rules, inputs.length);
      const guesses = steps.filter((s) => s.kind === 'guess').length;
      values.fill(-1);
      paint();
      say.textContent = 'Nothing is decided yet.';
      let k = 0;
      const state = (v: number, to: number): string => `${SWITCHES[v]}: ${to ? 'on' : 'off'}.`;
      const next = (): void => {
        const s = steps[k++];
        if (!s) {
          say.textContent = `All seven rules hold, after ${guesses === 1 ? 'one guess' : `${guesses} guesses`}. There are 32 settings, and this is the only one that works.`;
          return;
        }
        let wait = 0.72;
        if (s.kind === 'break') {
          rows[s.rule]!.dataset.broken = '';
          say.textContent = `Rule ${s.rule + 1} breaks, so the guess was wrong.`;
          wait = 1.5;
        } else if (s.kind === 'undo') {
          for (const v of s.vs) values[v] = -1;
          paint();
          wait = 0.35;
        } else {
          values[s.v] = s.to;
          paint();
          say.textContent =
            s.kind === 'force' ? `Rule ${s.rule + 1} forces it. ${state(s.v, s.to)}` : `${s.kind === 'guess' ? 'A guess.' : 'The other way, then.'} ${state(s.v, s.to)}`;
          if (s.kind !== 'force') wait = 1.05;
        }
        run = gsap.delayedCall(wait, next);
      };
      run = gsap.delayedCall(0.6, next);
    },
    { signal },
  );
  // A switch may have been flipped before this file arrived.
  if (values.includes(1)) paint();
  return () => run?.kill();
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
