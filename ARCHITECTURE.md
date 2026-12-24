# ARCHITECTURE.md

Technical contract for the site. Every decision here has a reason and a cost. Changing one requires an entry in `docs/DECISIONS.md`. API names below were checked against the installed packages (Astro 7.4.12, three 0.187.0, gsap 3.15.1, lenis 1.3.27) on 2026-11-15.

## 0. Shape of the system

- Astro 7, `output: 'static'`. Every route is a real HTML document with all content in it.
- One serverless function, `api/contact.js`, emails the contact form through Resend. Vercel runs it beside the static files; it stores nothing and needs `RESEND_API_KEY` in the Vercel project. When it cannot send, the form hands the message to the visitor's email app.
- No UI framework integration. The 3D engine is plain TypeScript classes in `src/engine/` on vanilla Three.js.
- Projects come from the `projects` content collection (`src/content.config.ts`, Zod schema). Only entries with `public: true` that are approved in `docs/CONTENT.md` are rendered.

## 1. Persistent canvas across navigation

**Options considered.**

| Option                                             | How it works                                                                                                                                                       | Gains                                                                                                                                                                                     | Costs                                                                                                                                                                                                        |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A. One spatial page plus separate case-study pages | `/` holds the world. `/work/<slug>` pages are plain documents with full page loads.                                                                                | Simplest lifecycle. No router. Case studies stay light.                                                                                                                                   | The world is torn down and rebuilt on every round trip. No continuity between the world and a case study. Re-download and re-compile shaders on return unless cached.                                        |
| B. Astro `ClientRouter` with `transition:persist`  | The shared layout renders `<ClientRouter />` and a canvas host element marked `transition:persist="world"`. Navigation swaps the DOM around the persisted element. | The canvas, GL context, compiled programs, and loaded assets survive navigation. The camera can fly into a project as the page changes. Every page is still a static, indexable document. | Script lifecycle is harder: module scripts run once, so DOM bindings must re-run on `astro:page-load` and be torn down on `astro:before-swap`. Leaks accumulate if teardown is missed. More testing surface. |

**Recommendation: B.** Continuity between the world and the case studies is the main reason to build a 3D portfolio instead of a page with a 3D header, and B is the only option that keeps one GL context alive. The cost is a strict lifecycle, which this document defines below. B also degrades to A for free: if the router is removed or JavaScript fails, links are ordinary links to ordinary pages.

**Rules that come with B.**

- `src/layouts/` holds one base layout that every page uses. It renders `<ClientRouter />` and `<div id="world" transition:persist="world">`.
- The Engine is created once, lazily, and stored as a module singleton. It is never created per page.
- Per-page bindings (DOM anchors, section observers, page-specific scene state) implement `mount(page)` and `unmount()`. `mount` runs on `astro:page-load`. `unmount` runs on `astro:before-swap`.
- Camera transitions between pages start on `astro:before-preparation` and must finish or be cancellable. Reduced motion makes them instant.
- `ClientRouter` fallback stays at its default (`animate`). Astro already disables its transition animations under `prefers-reduced-motion`.

## 2. Engine, loop, scroll, resize

- **One Engine class** owns the renderer, scene, camera, resize, visibility, and context-loss handling. Subsystems (`Board`, `HeroField`, `Screens`, `Covers`) are plain classes implementing `WorldPart` that the Engine composes.
- **One loop.** `gsap.ticker` is the only `requestAnimationFrame` source. `src/motion/core.ts` registers the one callback; the Engine subscribes to it. No other code calls `requestAnimationFrame`.
- **Lenis inside the ticker.** Lenis is created in `motion/core.ts` with `autoRaf: false`. The ticker callback calls `lenis.raf(time * 1000)`, mirrors scroll into `motion` state, then runs subscribers (the Engine last). `gsap.ticker.lagSmoothing(0)` keeps scroll and render in step. `lenis.on('scroll', ScrollTrigger.update)` wires ScrollTrigger in.
- **Frame order:** Lenis step, read scroll and pointer, damp state toward targets with frame delta, update uniforms and camera, render (only if something changed or an animation is active).
- **One resize path.** A single `ResizeObserver` on the canvas host feeds the Engine. The Engine updates renderer size, pixel ratio, camera aspect, and DOM-anchor measurements in that one place. Nothing else listens to `resize`.
- **Visibility.** On `visibilitychange` to hidden, the Engine stops rendering and pauses Lenis. An `IntersectionObserver` pauses rendering when the canvas host is off screen.

## 3. DOM-to-WebGL sync for scroll

- The DOM is the source of truth for layout. WebGL never decides where content is.
- Elements that have a 3D counterpart carry a `data-world-anchor` attribute. On `mount` and on resize, the Engine measures them once with `getBoundingClientRect()` plus the current scroll offset and caches document-space rectangles.
- Each frame uses only the cached rectangles and the current Lenis scroll value to place counterparts. No layout reads inside the frame loop.
- The camera uses an orthographic-equivalent mapping for anchored planes (world units per CSS pixel fixed at the anchor depth), so a plane and its DOM element line up exactly at rest. Effects such as bend or parallax are offsets from that rest state, driven by scroll velocity, and fall to zero under reduced motion.
- Global scroll progress for camera paths comes from section anchors, not from raw `scrollY` divided by page height, so adding content does not retime the camera.

## 4. Progressive enhancement and failure handling

- **No WebGL, no JavaScript:** every page is complete, readable, and indexable as HTML. Project text, links, and navigation never depend on the canvas.
- **Static fallback:** pages carry their own static versions: the home hero is text only, the work list shows each project's first screenshot, and a project without one is set in type. The canvas fades in after its first frame; if WebGL2 is unavailable or initialization throws, the fallbacks stay.
- **Capability gate:** before loading the 3D bundle, check WebGL2 support, `navigator.connection.saveData`, and reduced-motion. Device tiering beyond this (for example `detect-gpu`) is deferred until a real device test shows the need.
- **Context loss:** listen for `webglcontextlost` (call `preventDefault`, stop the loop, hide the canvas) and `webglcontextrestored` (re-upload assets from the in-memory cache, resume). After a second loss within a short window, stay on the poster for the session.
- **Errors:** any exception during Engine init or a frame stops the loop, restores the poster, and logs once. The page must keep working.

## 5. Loading strategy and budgets

- The HTML, CSS, and fonts render the first paint. No 3D code is in the critical path.
- After first paint, inside `requestIdleCallback`, the motion bundle (Lenis, GSAP, ScrollTrigger) loads for every visitor with JavaScript; the 3D bundle loads after it only if the capability gate passes.
- Models and textures load after the Engine starts, in priority order, with the poster visible until the first meaningful frame.

| Budget                            | Target                 | Measured on                                   |
| --------------------------------- | ---------------------- | --------------------------------------------- |
| LCP                               | under 2.0 s            | Mobile, throttled 4G, mid-tier device profile |
| CLS                               | under 0.05             | All pages                                     |
| INP                               | under 200 ms           | All pages                                     |
| Initial JS before the 3D bundle   | under 20 KB gzip       | Home page                                     |
| 3D bundle (three plus engine)     | under 200 KB gzip      | Lazy chunk                                    |
| Total JS on any page              | under 260 KB gzip      | Including the lazy chunk                      |
| Total scene assets on first visit | under 4 MB transferred | Home page                                     |

These are starting targets. They are measured, not assumed, at the first milestone and adjusted only with a decision log entry.

## 6. WebGL2 first, WebGPU later

- **Start with `WebGLRenderer` and GLSL `ShaderMaterial`.** Reasons: WebGL2 has the widest device support; the headless screenshot pipeline (SwiftShader) is reliable with it; the `three/webgpu` build is larger than the core build; and most mature tooling (post-processing libraries, examples) still targets WebGL.
- **Keep the path open.** Renderer creation lives in one factory inside the Engine. Shaders live in their own modules with uniforms declared in one place, so each can later be ported to TSL. No `onBeforeCompile` patching of built-in materials, because it does not carry over to node materials.
- **When to switch:** when a feature needs compute shaders or WebGPU-only capability, or when `WebGPURenderer` with its WebGL2 fallback meets the bundle budget and passes the screenshot pipeline. That switch is a decision log entry and a separate milestone.
- **Recommendation:** do not start on WebGPU or TSL. Nothing in the current brief needs compute, and starting there adds bundle weight and testing risk before any content exists.

## 7. Directory map

- `src/engine/`: Engine and subsystems. No Astro imports.
- `src/components/`, `src/layouts/`, `src/pages/`: Astro markup.
- `src/content/`: content collections. `src/content.config.ts` holds the schemas.
- `src/styles/`: tokens and global CSS.
- `public/models/`, `public/textures/`: compressed runtime assets only.
- `scripts/`: verification tooling (`slop-check`, `asset-budget`, `shot`).
- `.claude/skills/`: vendored agent skills, pinned in `.claude/skills.lock.json`.

## 8. Glass Deck: technical shape

Adopted on 2026-11-15, replacing Kinetic Field. See `DESIGN.md` section 1 and `docs/SCENE.md`.

**Layers.**

- The DOM is the page. The WebGL canvas (`#world`) is a fixed, transparent layer above content and below the header, with `pointer-events: none`. It draws only the 3D parts listed below, so dark or opaque page sections never hide WebGL art.
- `src/motion/core.ts` owns Lenis, the one `gsap.ticker` callback, and ScrollTrigger (from the installed `gsap` package). The Engine subscribes its frame function to that loop. `src/motion/state.ts` is a plain object both sides read: DOM choreography writes progress values from ScrollTrigger callbacks; the engine reads them each frame. No layout reads are needed for the story.
- `src/motion/scenes.ts` holds the page choreography inside one `gsap.context` per page, reverted on `astro:before-swap`.

**Trail.** `src/motion/trail.ts` builds one SVG path inside the `[data-trail]` wrapper on the home page, in real pixels from the measured layout (section tops and the page gutter), and builds it again whenever ScrollTrigger refreshes. A lookup from page height to path length keeps the drawn tip at a fixed height on screen. The line paints above the section backgrounds and below their content, so sections inside the wrapper must not set a `z-index` of their own; their `.page` containers do. The liquid cursor layer (`src/motion/liquid.ts`, `#liquid`) was removed on 2026-11-23.

**Heading chemistry.** `src/motion/chem.ts` appends a canvas to the `[data-chem]` heading with `mix-blend-mode: darken` inside an opaque, isolated wrapper, and clamps its output to the ground color, so only the light letters change. One raw WebGL2 context for the visit, made on the first page that has the heading and moved from heading to heading, drawn at half frame rate and CSS-pixel resolution, paused off screen.

**Scene parts.**

- Studio lighting (`src/engine/world/studio.ts`): `RoomEnvironment` through `PMREMGenerator`, installed by `Engine.light()` before any part is built, so no HDR file is downloaded. The Engine also owns the camera: 30 degrees, distance 11.
- `Board` (`src/engine/world/Board.ts`, `shaders/flaps.ts`): the split-flap board, loaded on the first page with `[data-board]`. Sixty-five letter cells are one instanced draw; each cell is three leaves, and the vertex shader turns the falling one. A small custom shader lights them, because each leaf also takes the shadow of the one falling past it. The page owns the words: the board watches the `data-board` attribute, `[data-board-say]` on a link takes over the accent line while it is pointed at, and `[data-board-dock]` inside a sticky `[data-board-panel]` is where it lands. The element is an empty box sized by CSS, read once per layout. It renders only while something moves.
- Header (`src/components/SiteHeader.astro`, `src/scripts/header.ts`): persisted across navigation. The marker is CSS anchor positioning and the menu is a popover, so neither needs JavaScript. The script sets the current page after a swap, writes the section name from `[data-chapter]`, and makes the page inert while the menu is open.
- Screenshot graphics (`shaders/shots.ts`, `world/shotAtlas.ts`): the one graphic the cards and covers play. Its shots come from one WebP atlas per project (`public/projects/<slug>/atlas.webp`), loaded once and shared by reference count between its card and its covers; the graphic shows a skeleton until the atlas arrives. Card art targets are half float when `EXT_color_buffer_float` exists, so dark screenshots do not band in linear space, with an 8-bit fallback.
- `HeroField` (`src/engine/world/HeroField.ts`): the 3D of the home hero and of the About opening. One machine per role (`heroRigs.ts`) in physical materials, lit by the studio environment, with only the current role's machine on screen; it shrinks away with a turn when `motion.role` changes and the next grows in its place. Typed letters reach it as `motion.key` and `motion.keySeq`. Screens take almost no clear coat, because a glossy one mirrors the ceiling light and turns white when it tilts up. It owns `HeroGrid` (`src/engine/world/HeroGrid.ts`), a single full-screen quad that draws the grid of cells behind it: an opening flash from the centre, cells that light at random, and a trail under the pointer, all computed per pixel from uniforms. The grid is anchored to the page, so it scrolls with the hero. The world layer normally sits above the page; while the hero is in view this part sets `data-under` on `#world`, which drops the layer to `z-index: -1` beneath the page content, and hands it back as the work section rises. On About it stays under for the whole page. Programs compile through `compileAsync` before the object appears.
- `SkillCube` (`src/engine/world/SkillCube.ts`): the cube in the skills section. Blocks are one `InstancedMesh`; plates are one `BatchedMesh`, because each plate needs its own corner of the printed atlas. The atlas is a canvas drawn once, after the site's font has loaded. Rows turn as springs integrated with frame delta. It has a shadow-casting light on tier 1; the product stack has the other, on another page. It mounts on `[data-cube-stage]`, reads the names from `data-tiles`, and sets `data-cube="live"` on the root element so CSS can show the pinned layout. Without it the section is a plain open list.
- `ProductStack` (`src/engine/world/ProductStack.ts`): the product on the About page, five plates that land one by one. Parts that never move are merged into one mesh per plate with vertex colors; parts that move are instanced. It reads the same chapter state as the cube (`motion.skill`, `skillIn`, `skillOut`), and the pointer can pick a layer once the stack is whole.
- `Screens` (`src/engine/world/Screens.ts`): the project screens on the home gallery and the case study cover. Two pooled decks of three panels are reused for every project. Screens come from the `data-screens` JSON that `components/Screens.astro` writes at build time, so an unapproved project never reaches the client bundle. Images decode off the main thread, at most one is uploaded per frame, only the current project and its neighbors stay in memory, and the rest are disposed. It sets `data-panels="live"` on the root element; until then the still picture in the page shows.
- `Covers` (`src/engine/world/Covers.ts`): one plane per `[data-plate]`, drawn in an orthographic pass in CSS pixels after the deck. It runs the same graphic and composites the three layers in one pass, offsetting each layer by the pointer for parallax. A plate rebuilds its material when its `data-slug` changes (the work-index preview). Static plates use cached rectangles. Plates marked `data-plate-track` (the cursor preview) read their rectangle each frame.

**Budget plan (fits the DESIGN.md limits).**

| Part                                   | Draw calls | Triangles                 |
| -------------------------------------- | ---------- | ------------------------- |
| Deck, 6 cards, tier 1 (bevel 5)        | 6          | about 6 x 2,500 = 15,000  |
| Card layers, 2 planes per card         | 12         | 24                        |
| Plates visible at once (6 at most)     | 6          | 6 x 1,536 = 9,216         |
| **Worst case, work index**             | **24**     | **about 24,300**          |
| Skills cube, tier 1 with its shadow pass | 4       | 73,224 measured           |
| Project screens                        | 9 at rest, 15 during a change | 1,740 at rest |
| Hero machine, any one of six           | 7 to 30    | 15,798 at most            |
| Product stack, tier 1 with its shadow pass | 23     | about 69,000              |

The split-flap board lives on other pages. The cube and the screens meet only while one section scrolls past the other, and the 15 above was measured over that stretch as well.

**State between the page and the canvas.** `scenes.ts` writes which role and which project the scroll has chosen into `motion` (`skill`, `workActive`) and the engine parts play the change on their own clock. `motion.layout` rises each time ScrollTrigger refreshes; parts measure their page box again only then, so there are still no layout reads inside the frame loop.

**Page parts on demand.** `boot.ts` starts with the parts most pages use. The skills cube and the product stack each belong to one page, so `LATE` in `boot.ts` loads them the first time a page with their stage opens. The About page choreography (`src/motion/about.ts`) loads the same way from `scenes.ts`.

**Compiling without stalls.** Any question to the GPU waits for every shader queued before it, so programs are built with `compileAsync` and a part is not drawn until its own are ready. `motion.compiling` counts what is in flight, and the heading effect, which has its own GL context, waits for it to reach zero. A part with its own light goes through `compileLit` (`src/engine/compile.ts`): Three.js builds programs for a fixed number of lights, so the whole scene is prepared once with that light on. Never close a GL context while a program is still linking; that waits for the link. `renderer.debug.checkShaderErrors` is on in development only. Nothing calls `getPointAtLength` in a loop.

**Scroll position.** Pinned sections change the height of the page after load, so a position restored by the browser lands in the wrong place. The head script notes the position first, and `core.ts` puts it back once the layout is final. This covers both reload and the back button.

**Reduced motion.** No scroll scrubbing, no tilt, bend, or magnetic pull, no hero pin (the hero is one screen tall). The home gallery shows as a plain list with screenshots, the typed line shows its first role, and page changes are instant.

**Weak devices.** Tier 2 (coarse pointer or small screen): bevel 3, card art at 512 x 320, no plate bend. Without WebGL: the plain work list with screenshots.
