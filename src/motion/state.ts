// Shared motion state. Written by DOM choreography (ScrollTrigger callbacks, pointer events),
// read by the 3D engine every frame. Plain numbers only, so reading it costs nothing and
// the 3D and the DOM can never disagree about where the story is.

export type PageKind = 'home' | 'work' | 'case' | 'about' | 'contact' | 'missing';

export const motion = {
  page: 'home' as PageKind,
  /** 0..1 progress through the pinned home hero. */
  hero: 0,
  /** 0..1 while the section after the hero rises over it; the 3D stack lifts away with it. */
  exit: 0,
  /** True once the next section fully covers the hero, so the 3D stack can rest. */
  heroCovered: false,
  /** Work gallery: 0..1 while it rises into place, position in cards (0..n-1), 0..1 while it leaves. */
  workIn: 0,
  workPos: 0,
  workOut: 0,
  /** Index of the project in front, chosen by scroll. The change itself plays in time. */
  workActive: 0,
  /** Skills: 0..1 while the section rises into place, 0..1 while it leaves, and the role in front. */
  skillIn: 0,
  skillOut: 0,
  skill: 0,
  /** How far through the current role the reader has scrolled, -0.5..0.5. The cube leans with it. */
  skillLean: 0,
  /** Tile of the cube, 0..8, whose name is under the pointer in the list, or -1. */
  skillHover: -1,
  /** Viewport height the scroll triggers were measured with, in CSS pixels. */
  view: 1,
  /** Programs the 3D layer is compiling now. Other GPU work waits for it, because the two share one queue. */
  compiling: 0,
  /** Rises each time the page is measured again, so 3D parts re-read the boxes they follow. */
  layout: 0,
  /** Home hero: index into ROLES of the role being typed, so the 3D object for it comes forward. */
  role: 0,
  /**
   * Home hero: the last key the typed line struck ('\b' for the clear), and a counter that rises
   * with every stroke, so the keyboard under the hero presses the same key.
   */
  key: '',
  keySeq: 0,
  /** Lenis scroll offset and velocity, mirrored each tick. */
  scroll: 0,
  velocity: 0,
  reduced: false,
  /** Seconds since the current page mounted, for entrance timing. */
  mountedAt: 0,
};
