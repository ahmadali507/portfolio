// Page choreography. Every beat is tied to scroll or pointer intent, scrubbed or triggered once,
// and runs inside the gsap.context created in core.ts, so navigation reverts it cleanly.
// Content is visible by default in CSS; this file only adds motion on top. Under reduced motion
// nothing here runs except state that the 3D engine needs.

import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { motion } from './state';
import type { MotionCore } from './core';
import { mountChem } from './chem';
import { mountTyped } from './typed';
import { mountCarousel } from './carousel';
import { mountTrail } from './trail';

const EXPO = 'expo.out';

export function mountScenes(doc: Document, core: MotionCore): void {
  heroScene(doc);
  mountChem(doc, core);
  mountTyped(doc, core);
  mountCarousel(doc, core);
  mountTrail(doc);
  if (doc.querySelector('[data-about]')) void import('./about').then((m) => m.mountAbout(doc, core));
  if (motion.reduced) return;
  revealLines(doc);
  rise(doc);
  statement(doc);
  heroLeave(doc);
  slideTitles(doc);
  stackCards(doc);
  journey(doc);
  workGallery(doc);
  skills(doc, core);
  magnetic(doc);
  peek(doc);
  anchors(doc, core);
}

// ---------- Home hero: an ordinary first screen. The deck hands over to the gallery below it ----------
function heroScene(doc: Document): void {
  const world = doc.getElementById('world');
  if (world) world.style.clipPath = '';
  const hero = doc.querySelector<HTMLElement>('[data-hero]');
  if (!hero) return;
  ScrollTrigger.create({
    trigger: hero,
    start: 'top top',
    end: 'bottom top',
    onUpdate: (self) => (motion.hero = self.progress),
  });
  if (motion.reduced) return;
  const cue = hero.querySelector<HTMLElement>('[data-hero-cue]');
  if (cue) {
    gsap.to(cue, { opacity: 0, ease: 'none', scrollTrigger: { trigger: hero, start: 'top top', end: '12% top', scrub: true } });
  }
}

// ---------- Headings: words rise out of a mask when they enter ----------
function revealLines(doc: Document): void {
  doc.querySelectorAll<HTMLElement>('[data-reveal]').forEach((el) => {
    const words = el.querySelectorAll<HTMLElement>('.rw > span');
    if (!words.length) return;
    gsap.set(words, { yPercent: 115 });
    ScrollTrigger.create({
      trigger: el,
      start: 'top 88%',
      once: true,
      onEnter: () => gsap.to(words, { yPercent: 0, duration: 1.1, ease: EXPO, stagger: 0.045 }),
    });
  });
}

// ---------- Blocks: a short rise with fade when they enter ----------
function rise(doc: Document): void {
  doc.querySelectorAll<HTMLElement>('[data-rise]').forEach((el) => {
    gsap.set(el, { y: 48, opacity: 0 });
    ScrollTrigger.create({
      trigger: el,
      start: 'top 90%',
      once: true,
      onEnter: () => gsap.to(el, { y: 0, opacity: 1, duration: 1.2, ease: EXPO, delay: Number(el.dataset.rise || 0) }),
    });
  });
}

// ---------- Statement: words light up as the reader scrolls through them ----------
function statement(doc: Document): void {
  doc.querySelectorAll<HTMLElement>('[data-statement]').forEach((el) => {
    const words = el.querySelectorAll<HTMLElement>('.sw');
    gsap.fromTo(
      words,
      { opacity: 0.14 },
      {
        opacity: 1,
        ease: 'none',
        stagger: 0.08,
        scrollTrigger: { trigger: el, start: 'top 72%', end: 'bottom 48%', scrub: 0.4 },
      },
    );
  });
}

// ---------- Home hero: the copy sinks and fades as the reader leaves, slower than the page ----------
function heroLeave(doc: Document): void {
  const hero = doc.querySelector<HTMLElement>('[data-hero]');
  const copy = hero?.querySelector<HTMLElement>('[data-hero-copy]');
  if (!hero || !copy) return;
  gsap.to(copy, {
    // A short drift, gone by the time the foot of the hero would meet it.
    yPercent: 8,
    opacity: 0,
    ease: 'none',
    scrollTrigger: { trigger: hero, start: 'top top', end: '45% top', scrub: 0.4 },
  });
}

// ---------- Section titles: the two lines drift across the page as it scrolls ----------
function slideTitles(doc: Document): void {
  doc.querySelectorAll<HTMLElement>('[data-slide]').forEach((el) => {
    const lines = el.querySelectorAll<HTMLElement>('span');
    lines.forEach((line, i) => {
      const dir = i % 2 === 0 ? 1 : -1;
      gsap.fromTo(
        line,
        { xPercent: 3 * dir },
        { xPercent: -3 * dir, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: 0.6 } },
      );
    });
  });
}

// ---------- What I build: as each card is covered by the next, it shrinks back and dims ----------
function stackCards(doc: Document): void {
  const stack = doc.querySelector<HTMLElement>('[data-stack]');
  if (!stack) return;
  const cards = Array.from(stack.querySelectorAll<HTMLElement>('[data-stack-card]'));
  const last = cards[cards.length - 1];
  if (!last) return;
  // A card comes to the front only when the pointer moves over it, and goes back the moment the
  // page scrolls, so a resting cursor never lifts a card over the ones arriving on top of it.
  let front: HTMLElement | null = null;
  const settle = (): void => {
    if (!front) return;
    delete front.dataset.front;
    stack.removeAttribute('data-has-front');
    front = null;
  };
  window.addEventListener('scroll', settle, { passive: true });
  stack.addEventListener('pointerleave', settle);
  // The light on a hovered card follows the pointer across it.
  stack.addEventListener('pointermove', (event) => {
    const face = (event.target as HTMLElement).closest<HTMLElement>('[data-stack-face]');
    if (!face) return;
    const card = face.closest<HTMLElement>('[data-stack-card]');
    if (event.pointerType === 'mouse' && card && card !== front) {
      settle();
      front = card;
      card.dataset.front = '';
      card.dataset.play = '';
      stack.setAttribute('data-has-front', '');
    }
    const box = face.getBoundingClientRect();
    face.style.setProperty('--mx', (event.clientX - box.left).toFixed(0) + 'px');
    face.style.setProperty('--my', (event.clientY - box.top).toFixed(0) + 'px');
  });
  cards.forEach((card, i) => {
    // The picture on a card plays from when it has mostly arrived until the next one covers it.
    ScrollTrigger.create({
      trigger: card,
      start: 'top 70%',
      endTrigger: cards[i + 1] ?? stack,
      end: cards[i + 1] ? 'top 45%' : 'bottom 15%',
      onToggle: (self) => {
        card.toggleAttribute('data-live', self.isActive);
        if (self.isActive) card.dataset.play = '';
      },
    });
    const face = card.querySelector<HTMLElement>('[data-stack-face]');
    const behind = cards.length - 1 - i; // how many cards end up on top of this one
    if (!face || behind === 0) return;
    gsap.to(face, {
      scale: 1 - behind * 0.035,
      '--veil': Math.min(0.62, behind * 0.2),
      ease: 'none',
      scrollTrigger: {
        trigger: cards[i + 1] ?? card,
        start: 'top bottom',
        endTrigger: last,
        end: 'top 28%',
        scrub: 0.5,
      },
    });
  });
}

// ---------- Experience: the line fills slowly down the chapters and lights each marker in turn ----------
function journey(doc: Document): void {
  const track = doc.querySelector<HTMLElement>('[data-journey]');
  if (!track) return;
  const fill = track.querySelector<HTMLElement>('[data-journey-fill]');
  if (fill) {
    // A long scrub, so the line trails the scroll and keeps filling after the reader stops.
    gsap.fromTo(
      fill,
      { scaleY: 0 },
      { scaleY: 1, ease: 'none', scrollTrigger: { trigger: track, start: 'top 62%', end: 'bottom 62%', scrub: 1.8 } },
    );
  }
  track.querySelectorAll<HTMLElement>('[data-journey-item]').forEach((item) => {
    ScrollTrigger.create({
      trigger: item,
      start: 'top 56%',
      onEnter: () => (item.dataset.on = ''),
      onLeaveBack: () => delete item.dataset.on,
    });
  });
}

// ---------- Work: a pinned gallery. Scroll picks the project; its copy and its 3D screens change to it ----------
function workGallery(doc: Document): void {
  const section = doc.querySelector<HTMLElement>('[data-work]');
  if (!section) return;
  const items = Array.from(section.querySelectorAll<HTMLElement>('[data-work-item]'));
  const count = section.querySelector<HTMLElement>('[data-work-count]');
  const bar = section.querySelector<HTMLElement>('[data-work-bar]');
  const n = items.length;
  if (n < 2) return;
  section.dataset.live = '';
  let active = -1;
  const setActive = (i: number) => {
    if (i === active) return;
    active = i;
    for (let j = 0; j < n; j++) {
      const it = items[j]!;
      it.dataset.state = j === i ? 'active' : j < i ? 'past' : 'next';
      // Only the project in front is reachable by keyboard and assistive tech.
      it.inert = j !== i;
    }
    if (count) count.textContent = String(i + 1).padStart(2, '0');
    motion.workActive = i;
  };
  setActive(0);

  ScrollTrigger.create({
    trigger: section,
    start: 'top top',
    end: 'bottom bottom',
    onUpdate: (self) => {
      // Equal shares of the scroll. Scroll only picks the project; the change plays in time, so the
      // section never rests between two of them. A little slack at each border stops a flicker.
      const x = self.progress * n;
      const near = Math.min(n - 1, Math.floor(x));
      const slack = 0.05;
      if ((near > active && x > active + 1 + slack) || (near < active && x < active - slack)) setActive(near);
      motion.workPos = x - 0.5;
      if (bar) bar.style.transform = `scaleX(${self.progress.toFixed(4)})`;
    },
  });
  ScrollTrigger.create({
    trigger: section,
    start: 'top bottom',
    end: 'top top',
    onUpdate: (self) => (motion.workIn = self.progress),
  });
  ScrollTrigger.create({
    trigger: section,
    start: 'bottom bottom',
    end: 'bottom top',
    onUpdate: (self) => (motion.workOut = self.progress),
  });
}

// ---------- Skills: scroll picks the role; the list opens on it and the cube turns to it ----------
// The About page's product section uses the same hooks: scroll picks how much of it is built.
// The turn itself plays in time (engine/world/SkillCube.ts), so the section never rests between two
// roles. Without the 3D layer there is no cube to pin, and the section stays an open list.
function skills(doc: Document, core: MotionCore): void {
  const section = doc.querySelector<HTMLElement>('[data-skills]');
  if (!section || doc.getElementById('world')?.dataset.state === 'poster') return;
  const roles = Array.from(section.querySelectorAll<HTMLElement>('[data-skill-role]'));
  const n = roles.length;
  if (n < 2) return;
  section.dataset.live = '';
  let active = 0;
  const setActive = (i: number): void => {
    if (i === active) return;
    active = i;
    motion.skill = i;
    motion.skillHover = -1;
    for (let j = 0; j < n; j++) {
      if (j === i) roles[j]!.dataset.active = '';
      else delete roles[j]!.dataset.active;
    }
  };

  const pinned = ScrollTrigger.create({
    trigger: section,
    start: 'top top',
    end: 'bottom bottom',
    onUpdate: (self) => {
      // Equal shares of the scroll. A little slack at each border keeps a resting wheel from
      // flicking back and forth between two roles.
      const x = self.progress * n;
      const near = Math.min(n - 1, Math.floor(x));
      const slack = 0.06;
      if (near > active && x > active + 1 + slack) setActive(near);
      else if (near < active && x < active - slack) setActive(near);
      motion.skillLean = gsap.utils.clamp(-0.5, 0.5, x - active - 0.5);
    },
  });
  ScrollTrigger.create({
    trigger: section,
    start: 'top bottom',
    end: 'top top',
    onUpdate: (self) => (motion.skillIn = self.progress),
  });
  ScrollTrigger.create({
    trigger: section,
    start: 'bottom bottom',
    end: 'bottom top',
    onUpdate: (self) => (motion.skillOut = self.progress),
  });

  roles.forEach((role, i) => {
    role.querySelector('[data-skill-go]')?.addEventListener('click', (e) => {
      e.preventDefault();
      core.scrollTo(pinned.start + ((i + 0.5) / n) * (pinned.end - pinned.start));
    });
    role.querySelectorAll<HTMLElement>('[data-tile]').forEach((name) => {
      name.addEventListener('pointerenter', () => {
        if (i === active) motion.skillHover = Number(name.dataset.tile);
      });
      name.addEventListener('pointerleave', () => (motion.skillHover = -1));
    });
  });
}

// ---------- Magnetic controls: pulled a little toward the pointer, damped back on leave ----------
function magnetic(doc: Document): void {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  doc.querySelectorAll<HTMLElement>('[data-magnetic]').forEach((el) => {
    const strength = Number(el.dataset.magnetic || 0.3);
    const xTo = gsap.quickTo(el, 'x', { duration: 0.6, ease: 'elastic.out(1, 0.45)' });
    const yTo = gsap.quickTo(el, 'y', { duration: 0.6, ease: 'elastic.out(1, 0.45)' });
    let rect: DOMRect | null = null;
    el.addEventListener('pointerenter', () => {
      rect = el.getBoundingClientRect();
    });
    el.addEventListener('pointermove', (e) => {
      if (!rect) return;
      xTo((e.clientX - (rect.left + rect.width / 2)) * strength);
      yTo((e.clientY - (rect.top + rect.height / 2)) * strength);
    });
    el.addEventListener('pointerleave', () => {
      rect = null;
      xTo(0);
      yTo(0);
    });
  });
}

// ---------- Work index: a live preview card follows the pointer over the project rows ----------
function peek(doc: Document): void {
  const list = doc.querySelector<HTMLElement>('[data-peek-list]');
  const peekEl = doc.querySelector<HTMLElement>('[data-peek]');
  if (!list || !peekEl || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const xTo = gsap.quickTo(peekEl, 'x', { duration: 0.55, ease: 'power3' });
  const yTo = gsap.quickTo(peekEl, 'y', { duration: 0.55, ease: 'power3' });
  gsap.set(peekEl, { xPercent: -50, yPercent: -50, scale: 0.6, opacity: 0 });
  list.addEventListener('pointermove', (e) => {
    xTo(e.clientX);
    yTo(e.clientY);
  });
  list.querySelectorAll<HTMLElement>('[data-peek-row]').forEach((row) => {
    row.addEventListener('pointerenter', () => {
      // Only a project with real screens has something to preview; the other rows open in place.
      const slug = row.dataset.slug;
      if (slug) {
        peekEl.dataset.slug = slug;
        peekEl.dataset.seed = row.dataset.seed ?? '0';
      }
      gsap.to(peekEl, { scale: slug ? 1 : 0.6, opacity: slug ? 1 : 0, duration: 0.5, ease: EXPO });
    });
  });
  list.addEventListener('pointerleave', () => gsap.to(peekEl, { scale: 0.6, opacity: 0, duration: 0.4, ease: 'power3.out' }));
}

// ---------- In-page anchors go through Lenis for one smooth, interruptible glide ----------
function anchors(doc: Document, core: MotionCore): void {
  doc.querySelectorAll<HTMLAnchorElement>('a[href^="#"]:not([href="#"]):not([data-skill-go])').forEach((a) => {
    a.addEventListener('click', (e) => {
      const target = doc.querySelector<HTMLElement>(a.getAttribute('href') ?? '');
      if (!target) return;
      e.preventDefault();
      core.scrollTo(target);
      target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    });
  });
}
