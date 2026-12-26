# DECISIONS.md

Dated decision log. Newest entries at the bottom. Each entry states the decision, the reason, and the cost.

## 2026-11-15

- **Package manager: npm 11.20.0.** pnpm is not installed. Node 26.13.0 meets Astro 7.4.12's requirement (`>=22.23.4`).
- **Astro 7.4.12, minimal template, static output, TypeScript `strictest`.** `create-astro@5.3.2` no longer has a TypeScript flag, so `tsconfig.json` extends `astro/tsconfigs/strictest` by hand. Path alias `@/*` maps to `src/*`.
- **TypeScript pinned to 6.0.3, not 7.0.2.** `typescript-eslint@8.72.2` requires `<6.1.0` and `@astrojs/check@0.9.12` requires 5 or 6. Revisit when both support 7.
- **No UI framework. Vanilla Three.js in plain TypeScript classes.** Reason: one persistent canvas with no island hydration boundaries. Cost: no access to the R3F and drei ecosystem.
- **Exact pins:** three 0.187.0, @types/three 0.187.0, gsap 3.15.1, lenis 1.3.27. Dev tooling pinned exact as well.
- **Playwright browsers installed into `node_modules`** (`PLAYWRIGHT_BROWSERS_PATH=0`) to keep everything inside the project.
- **Vite treats `.glb`, `.gltf`, `.ktx2` as assets** through `assetsInclude`.
- **Projects collection** uses the `glob` loader with a Zod schema (`astro/zod`) and `public` defaulting to false.
- **Skills audited and vendored at project scope.** See `docs/SKILLS.md`. Impeccable installed as markdown only. Taste Skill installed with its Stop hook removed. Blender integration in 3dviz-pro-max removed.
- **Persistent canvas: Astro `ClientRouter` with `transition:persist`.** Reason: one GL context survives navigation, enabling continuity into case studies. Cost: a strict mount and unmount lifecycle on `astro:page-load` and `astro:before-swap`. See `ARCHITECTURE.md` section 1.
- **One loop on `gsap.ticker`, Lenis with `autoRaf: false` inside it, one `ResizeObserver` resize path.**
- **WebGL2 first.** `WebGPURenderer` and TSL deferred until a feature needs them. See `ARCHITECTURE.md` section 6.
- **Budgets from DESIGN.md win over the playbook:** 150k triangles and 80 draw calls.
- **Performance targets:** LCP under 2.0 s, initial JS under 20 KB gzip, 3D chunk under 200 KB gzip, total JS under 260 KB gzip. To be measured at the first milestone.
- **Gate 2: Direction A, Request Path.** One request travels a machined track through stations that map to the real stack, with a distributed-trace panel synced to the packet. Chosen over B (Proof Lattice: most distinctive, most abstract) and C (Retrieval Atlas: needs a build-time embedding dependency). Reason: the clearest link to client work, and it degrades into an honest HTML trace.
- **Type:** Familjen Grotesk (display), Public Sans (body), Commit Mono (mono). All SIL OFL 1.1, self-hosted. Licenses to be confirmed against the shipped LICENSE files when the fonts are added. No font packages installed yet.
- **Palette:** machined gray `#E3E4E2`, surface `#D2D4D1`, graphite ink `#1B1D1E`, muted `#4F5456`, rule `#9DA2A0`, trace vermilion `#E2401C` (non-text and large text only), trace ink `#B02E0E` (small text on bg only). Contrast ratios recorded in `DESIGN.md`.
- **Trace honesty rule:** the trace panel shows stage names and order only. No latency or throughput figures.
- **Direction A budget plan:** at most 8 stations at 6 draw calls and 12,000 triangles each, totaling 80 draw calls and 150,000 triangles with headroom. See `ARCHITECTURE.md` section 8.

## 2026-11-15 (build, step 1: engine shell)

- **Python 3.13.17 installed (python.org, user scope, via winget)** so the `unslop-ui` and `unslop-text` scanners run. A `python3.exe` copy sits next to `python.exe` because the skills call `python3`. Sessions started before the install still resolve the Microsoft Store alias, so call the full path (`%LOCALAPPDATA%\Programs\Python\Python313\python3.exe`) until the editor restarts.
- **The untracked `portfolio/` folder is a byte-identical nested clone with its own `.git`.** It is not deleted (not created here). It is excluded from ESLint, `astro check`, and Prettier so it cannot break `verify`. Ahmad should delete it or move it out.
- **Fonts: `@fontsource/familjen-grotesk`, `@fontsource/public-sans`, `@fontsource/commit-mono`, all 5.3.0, pinned exact.** Pre-approved. Each ships an SIL OFL 1.1 `LICENSE` file, checked. Only Latin subsets and the weights in use are imported (Familjen 600/700, Public Sans 400/600, Commit Mono 400). The display 700 and body 400 files are preloaded.
- **Fallback faces are metric-matched.** Ascent and descent come from each font's `hhea` table, read from the shipped WOFF files. `size-adjust` is measured in Chromium (see step 2 entry).
- **Engine shape.** One `Engine` class owns the renderer, scene, camera, one `gsap.ticker` callback with `lagSmoothing(0)`, Lenis (`autoRaf: false`, `lerp: 0.11`, `respectReducedMotion: true`), one `ResizeObserver`, visibility, context loss, and disposal. Scene parts implement a `WorldPart` interface (`update`, `resize`, `mount`, `unmount`, `setTier`, `dispose`). `deltaTime` from the ticker is the only clock; `THREE.Timer` is not used, so there is one time source.
- **Render on demand.** A frame renders only when a part reports a change, the Engine was invalidated, or a resize or quality change happened. Lenis still steps every tick.
- **Adaptive quality.** The interval between consecutive rendered frames feeds a 60-sample median. Above 18.6 ms (16.6 ms plus 12 percent vsync allowance) the pixel ratio drops one step (2, 1.75, 1.5, 1.25, 1, 0.85). It steps back up at most twice, after four windows under 12.5 ms, never above the initial cap. Initial cap: 2 on fine pointers, 1.5 on coarse pointers. Tier 2 when the first two seconds average over 22 ms, per ARCHITECTURE.md section 8.
- **Context loss.** First loss: `preventDefault`, stop, poster. Restore: resume. A second loss within 60 seconds keeps the poster for the session and disposes the Engine.
- **Capability gate** (`src/scripts/world-gate.ts`, the only initial JS besides the router): WebGL2 probe, `saveData`, and a `?world=off` switch for testing the no-WebGL path. It schedules the dynamic `import()` after the `load` event inside `requestIdleCallback` (2.5 s timeout). Reduced motion does not block the world; the world renders a static frame instead.
- **Dev-only stats overlay** behind `import.meta.env.DEV`, written in place (no `stats.js` dependency). `window.__world.info()` exposes counters in every build for the measurement script.
- **Canvas host is `100lvh` tall**, so mobile address-bar changes do not trigger resizes.

## 2026-11-15 (build, steps 2 and 3: content, layout, and the world)

- **Direction A (Request Path) retired at Ahmad's instruction.** Ahmad rejected the seven-stage concept and asked for strong 3D effects that show front-end engineering craft. Removed: station data, trace panel, stage sections, path marks, path schematic, and every "request path" label. `DESIGN.md` section 1 and `ARCHITECTURE.md` section 8 were rewritten. Palette, type, bans, accessibility rules, and budgets are unchanged.
- **New direction: Kinetic Field.** One instanced field of machined pins with GPU-computed generative reliefs: the pointer lifts pins (accent tops) and sends ripples, scrolling flattens and fades the field, and each page morphs the field to its own relief through the persistent canvas. Project covers are WebGL planes mapped onto DOM boxes, with shaded relief, contour lines, perspective tilt toward the pointer, a hover ripple, and a scroll-velocity bend. Chosen because it is interactive, procedural (no downloaded assets), cheap (9 draw calls, about 60,000 triangles at tier 1), and keeps the matte machined persona. Full plan in `docs/SCENE.md`.
- **Pointer lifts pins rather than pressing them.** At the camera angle, pressed tops hide behind their neighbors, so the accent never showed. The lift holds while the pointer rests on the field.
- **Text never depends on the scene for contrast.** Each page marks one `data-world-stage` band where the field lives and `data-world-zone` text blocks. The shader fades the field to `--color-bg` under zones and below the stage. Content blocks outside the stage keep a solid ground.
- **Field grid: 80 x 50 pins at tier 1, 56 x 36 at tier 2.** The first 104 x 64 grid read as a tiled floor; chunkier pins read as a sculpture and cost less.
- **Patterns are visual identity only.** One height function per id, in TypeScript (`src/lib/patterns.ts`, used for the SVG fallbacks and the poster) and in GLSL (`src/engine/shaders/patterns.ts`). Featured projects get fixed patterns; the rest get seeded variants.
- **Draft preview switch.** `DRAFT_PREVIEW` in `src/config/site.ts` renders every project for local drafts. With it false, a project renders only when `public: true` and its `docs/CONTENT.md` row says "Approved". The build reads that table directly, so CONTENT.md stays the single source of approval.
- **Dummy data model.** Every dummy field is `{ value, placeholder }`. Placeholders render a visible TODO tag. Project names and the one-line summaries Ahmad supplied are not flagged. Tax-Lens, CARTX, SearchX, and Waynna had no summary, so they show a flagged placeholder rather than an invented one.
- **`npm run prelaunch`** (not part of `verify`) fails on `placeholder: true`, `[Surname]`, `DRAFT_PREVIEW = true`, links to `#`, `<Todo>` markers in templates, and any CONTENT.md fact not marked Confirmed.
- **Sitemap and robots are hand-written endpoints** instead of `@astrojs/sitemap`, to avoid a dependency for a handful of routes.
- **Measured font fallbacks** (`scripts/font-fallback.mjs`): Familjen Grotesk 91.27 percent of Arial, Public Sans 103.66 percent of Arial, Commit Mono 99.98 percent of Courier New.
- **Shot script options added:** `--scroll`, `--full`, and `--hover` (sweeps the mouse before the capture so pointer effects show).
- **unslop-ui scanner:** clean. **unslop-text scanner:** clean on all built page copy (3,683 words) and on new docs. It does not read `.astro` files, so copy is checked from the built HTML.

## 2026-11-15 (redesign: Glass Deck)

- **Kinetic Field retired at Ahmad's instruction.** Feedback: nothing revealed, nothing orchestrated. Asked for a clean, glossy, minimal site with cinematic scroll (stacking cards, a zoom-out of the screen), modeled on leading 3D developer portfolios. Research pointed to one hero object with real material response, a camera that travels in depth, sections staged as entrance, hold, and exit, and one scroll chapter per project.
- **New direction: Glass Deck.** A deck of glossy cards, one per featured project, choreographed by scroll: load entrance, fan, row with camera pull-back, zoom-out into a framed window, then exit as the statement rises. The work chapter is a night section of stacking cards. See `DESIGN.md` section 1 and `docs/SCENE.md`. This reverses the earlier "matte, nothing glossy" persona; DESIGN.md is updated.
- **ScrollTrigger adopted.** It ships inside the installed `gsap` 3.15.1 package, so no dependency was added. Registered once in `src/motion/core.ts`, wired to Lenis with `lenis.on('scroll', ScrollTrigger.update)`.
- **Loop ownership moved to `src/motion/core.ts`.** Lenis, the single `gsap.ticker` callback, and ScrollTrigger now load for every visitor with JavaScript, not only when WebGL runs, so scroll choreography works without 3D. The Engine subscribes to that loop. Still one `requestAnimationFrame` source.
- **Shared motion state (`src/motion/state.ts`).** ScrollTrigger callbacks write progress; the engine reads it each frame. The 3D story needs no layout reads.
- **The WebGL canvas moved above the content** (transparent, `pointer-events: none`, below the header). Reason: plates must show inside dark, opaque sections and inside sticky cards. Stacked plates discard pixels below the next card's top edge, and read the card's dim value as a uniform.
- **Tracked plates read layout per frame.** Plates in sticky, scaled, or pointer-following containers (`data-plate-track`, at most 6 per page) call `getBoundingClientRect` each frame. This relaxes ARCHITECTURE.md section 3 for those plates only; everything else still uses cached rectangles.
- **Reflections from `RoomEnvironment` through `PMREMGenerator`**, rendered once at startup. No HDR download. Neutral tone mapping on the renderer; plates opt out of tone mapping to match CSS colors.
- **Card faces are rendered once into render targets** from the same pattern shader as the plates, then mapped onto clear-coated `MeshPhysicalMaterial`.
- **The poster image is replaced by page-level fallbacks:** CSS 3D cards with SVG reliefs in the home hero, and SVG reliefs inside every plate.
- **Palette lightened for a cleaner ground:** bg `#EDEDEB`, surface `#E1E2DF`, rule `#A3A7A5`, plus a night theme (`#0D0E0F`, ink `#EDEDEB`, muted `#9A9FA2`). All contrast pairs were recomputed (ink 14.4:1, muted 6.6:1, night ink 16.5:1, night muted 7.2:1, button hover 5.5:1).
- **CSS-only entrance on first paint** (letters rise, blocks fade up), so the hero never waits for JavaScript and LCP is not held back. Scroll reveals below the fold are added by JavaScript only.
- **Page transitions:** the old page settles back to 94 percent and dims while the new one wipes up with a clip-path; the header has its own transition name and does not animate. Under reduced motion Astro drops the animation.
- **Removed:** the pin field (`Field.ts`), the Kinetic Field text zones and stage bands, the line-relief poster, `FeaturedWork` and `WorkLedger`.
- **New tooling:** `scripts/film.mjs` captures a sequence of frames at scroll positions to review choreography.

## 2026-11-16 (dark theme, liquid splash, wheel gallery)

- **Dark theme site-wide at Ahmad's instruction.** Ground `#0A0B0C`, surface `#131516`, ink `#EDEDEB`, muted `#9A9FA2`, rule `#2A2D2F`. Small accent text uses `#F0805F`; the deep accent `#B02E0E` is kept only as a button hover fill. All pairs recomputed and recorded in `DESIGN.md`. The separate night theme is gone.
- **Liquid splash, after the reference Ahmad supplied** (a fluid shape following the cursor that reveals the inverted theme). Built as a fed-back mask on its own canvas with `mix-blend-mode: difference`, so real DOM text and the 3D cards invert without duplicating any content. Raw WebGL2, no added dependency, two draw calls while active and none at rest. Cost: a second small GL context and a full-screen blend layer.
- **The liquid canvas keeps its own `ResizeObserver`.** It must run when the three.js engine does not, so it cannot share the Engine's. This is the one exception to the single resize path.
- **Stacking cards removed; Ahmad called them ordinary.** The work chapter is now a pinned wheel gallery driven by the same 3D deck: `motion.workPos` is eased per segment so each card dwells at the front. Without WebGL the gallery shows SVG reliefs; without JavaScript or under reduced motion it is a plain list.
- **Card finishes reordered for a dark ground:** porcelain, vermilion, graphite, pearl, obsidian.
- **Card art uses mipmaps** so contours stay smooth when cards are small or angled.

## 2026-11-16 (live cards, chemistry heading, one-by-one gallery, positioning)

- **Card faces are motion graphics, not abstract reliefs.** Ahmad called the contour cards placeholders that portray nothing. Each featured project now has an animated diagram of what it does, plus its name and a two-word kind on the card. The same scenes drive the case-study covers and the work-index preview. The SVG relief stays only as the no-WebGL fallback.
- **Kinds on cards** (Collaborative editor, Document Q&A, Content platform, Call routing, Storybooks) restate Ahmad's one-line summaries. No new facts.
- **Performance regression found on Ahmad's machine and fixed.** With five 1024 x 640 faces redrawn every frame the stats overlay showed about 20 ticks a second. Faces are now 768 x 480, two are refreshed per frame in turn, and the longest shader loop was shortened. Not yet re-measured on that machine.
- **Hero row removed.** Ahmad asked for cards to arrive one by one and travel upward, not line up. The hero pin is shorter (170svh): the deck stays a deck while the scene pulls back into its frame. The gallery is a vertical conveyor with a dwell at each project.
- **Chemistry in the heading**, after Ahmad's second reference. Twelve procedural phenomena cycle through the letters with reaction-front transitions. Darken blending with output clamped to the ground color keeps the ground untouched and the DOM text real. A third small WebGL context per page; half-rate drawing keeps it cheap.
- **Autonomous motion allowed for card graphics and the heading only.** This relaxes the earlier rule that nothing moves without input. Both stop under reduced motion and when off screen.
- **Positioning revised by Ahmad:** a software engineer with an entrepreneurial mindset, not an AI or RAG specialist. Copy now leads with building products end to end and co-founding the agency; AI systems are one practice among five. Every statement comes from facts already in `docs/CONTENT.md`.

## 2026-11-16 (hero hands over to the gallery)

- **Hero zoom-out removed at Ahmad's instruction.** The hero is an ordinary first screen again, not pinned. The work gallery now follows it directly, and the statement moved after the gallery.
- **The deck opens into the gallery.** As the gallery rises, each card blends from its place in the deck to its place in the one-by-one sequence, and the group grows from hero size to gallery size. The top card therefore zooms in to the center; the rest wait below and come up in turn.
- **Adaptive quality made less trigger-happy.** Ahmad's overlay showed tier 2 at a 0.85 pixel ratio, which is visibly soft. The first 90 rendered frames are now ignored (shader compilation), a slow start drops one pixel-ratio step instead of two, and the ratio never goes below 1.
- **Bug fixed:** `Quaternion.slerpQuaternions` copies its first argument into the target before interpolating, so using the target as the second argument returned the first unchanged. The blend now interpolates into a scratch quaternion.

## 2026-11-19 (real projects, layered motion graphics)

- **Project set replaced at Ahmad's instruction.** Projects now come from the Project Knowledge Base in Muhammad Amjad's Notion workspace and the OnePercent folder in Google Drive. Fourteen entries, six featured (MagicalBook.Store, one since removed, Codesmash, Shocodoc, MenuMatch, TaxLens). Old dummy entries that are not in either source were removed. Sources, exclusions, and open questions are in `docs/CONTENT.md`.
- **Screenshots are reference, not media.** Ahmad asked for motion graphics instead of the pictures. Each project has a palette taken from its own interface and a ten-second scene that acts out what the product does (bids arriving, two editors racing, carets meeting in a document, a QR code resolving to a menu). No screenshot, photo, or logo is shipped.
- **Every card is a three-layer diorama.** A scene draws into a ground, a surfaces layer, and a lift layer in one pass with multiple render targets (WebGL2, GLSL 3). The ground goes on the glossy card face; the other two sit on transparent planes in front of it with premultiplied alpha. When a card is in front or under the pointer the layers part along depth, so the interface lifts off the card in real 3D. Covers use the same scene and composite the layers in one pass with pointer parallax.
- **One scene per material.** Each card and cover compiles only its own scene through a `SCENE` define, so a shader carries one scene's branches instead of fourteen. Covers rebuild their material when the work-index preview switches project.
- **Only the lead card redraws every frame;** one other card refreshes per frame in turn. Same budget as before.
- **Ground layer stays linear in the shader.** The render target attachment is sRGB, so the hardware encodes on write. Encoding by hand washed every face out.
- **Non-featured case pages send the deck away** instead of showing unrelated cards beside the title; their cover carries the motion graphic. Parked cards now sit far below the band so they cannot scroll into the content.
- **Long project names step down in size** and break only after a dot.

## 2026-11-21 (real screenshots under the motion graphics)

- **Real project screenshots are shown, at Ahmad's request.** He wanted the actual product images from Drive with motion graphics on them, not drawn diagrams. Seven projects have screenshots. CLAUDE.md content rule 2 required approval for screenshots; Ahmad's instruction is recorded as that approval in `docs/CONTENT.md`, together with every edit.
- **Edited, not raw.** Names, emails, Ahmad's unapproved surname, a real child's photo, marketing figures, and streamer handles are blurred or cropped out by `scripts/project-shots.mjs`. The raw files stay outside the repository. One screenshot (an admin dashboard with revenue) is not used.
- **The motion graphic works on the real screens.** Each shot plays in a floating browser window with a slow push; shots change through a staggered slice wipe; a scan beam, focus brackets, a clicking cursor, and a magnified loupe that lifts onto the top layer point at the part of the screen that matters. Same three layers as before, so the window floats above the card and the loupe above the window.
- **WebP, not KTX2, for screenshots.** They are page images as much as textures, and block compression blurs interface text. One atlas per project feeds the 3D card; individual 1600 px images serve the case pages and every fallback. DESIGN.md records the exception.
- **Half-float card layers.** Dark screenshots banded badly in 8-bit linear targets. The card art now renders to half float when the GPU supports it, with the old 8-bit sRGB path as fallback.
- **Case pages gain a Screens section** with each shot full size and a caption. Without JavaScript or WebGL, covers and the gallery list show the first screenshot instead of the generated relief.
- **Gallery card enlarged** (desktop and mobile) so the screens read.
- **Verified on the real GPU.** Earlier review frames came from a software renderer only. This round was also checked on Ahmad's machine (Intel UHD 630 through Direct3D 11), on the dev server and the production build.

## 2026-11-21 (surname and larger project cards)

- **Surname is Ali.** Ahmad supplied it; `SURNAME` in `src/config/site.ts` and the Name row in `docs/CONTENT.md` are updated. The screenshot blurs over his surname stay for now; they can be lifted by rerunning `scripts/project-shots.mjs` with those rectangles removed.
- **Cards sized from the viewport, not fixed world units.** Ahmad found the gallery cards too small to show anything. The front gallery card now fills the right half of the screen (up to 60 percent of its height) and the hero deck takes about 30 percent of the width. The card turns less toward the copy (0.14 rad), so the screen reads square.
- **Larger browser window on the card face.** The screenshot window now takes the face above the title strip (height 0.68 of the face, width up to 1.5). Cover plates zoom out to match.

## 2026-11-21 (hero about Ahmad, typed roles)

- **The hero is about Ahmad, with no cards.** He asked for the first screen to be about him, with a typewriter in the center naming what he does. The name is centered and keeps its chemistry phenomena; a typed line cycles through six roles; a row under it lists every role and marks the current one, which also gives screen readers and no-JavaScript visitors the full list.
- **Centered composition, an exception to DESIGN.md.** The ban on a centered hero targets the default "centered headline and two pill buttons". This hero stays centered at Ahmad's request and keeps one pill button beside a text link. DESIGN.md records the exception.
- **How the typing looks.** Each letter settles in from a blur; a finished role holds, is marked like a selection in an editor, then clears; one vermilion caret blinks only while idle. It runs on the shared gsap.ticker loop with letter spans built once at mount, keeps its own clock, pauses off screen or in a hidden tab, and does not run under reduced motion.
- **Roles.** Four come from Ahmad's message; Full-Stack SaaS Developer and Automation Engineer come from the approved Builds row. Logged in CONTENT.md.
- **Cards enter with the gallery.** With the deck gone from the hero, the gallery cards rise from below the fold at gallery size as the section scrolls in. The CSS fallback deck in the hero is removed.
- **Chemistry heading box fixed.** The chemistry canvas reached the heading wrapper's partly transparent edge pixels and drew a faint box around the name. The canvas is now inset 3 px.

## 2026-11-21 (practice section as a 3D drum)

- **"What I build" is a pinned drum, not a sideways track.** Ahmad found the sideways track flat, and its heading slid off screen with the panels. The five practices now sit on the faces of a five-sided prism in CSS 3D. Scroll turns it one face at a time with a dwell on each, damped in the shared frame loop. The next face rolls up from below; faces turning away darken as if lit from the front and their copy fades; the number, title, tools, and project links float at different depths so they parallax as it turns; the pointer tilts the whole drum; on the way in it rises and stands up from a tipped-back pose. A counter and a row of practice names mark the face in front. The heading and the row sit in front of the drum.
- **"Seen in" uses real stacks only.** Each face lists the projects whose confirmed stack names one of its tools. Projects with a placeholder stack are never listed, so Mobile apps and Automation show none yet.
- **Fallbacks.** Without JavaScript or under reduced motion the faces are a plain list of panels.

## 2026-11-21 (3D hero background, floating name, adverb and role)

- **The hero gets a 3D background tied to the roles.** Ahmad asked for 3D animation behind the hero with real-world effects. DESIGN.md bans abstract decoration that says nothing about the work, so the field is six objects, one per role in the typed line: code brackets (Software Engineer), a chip (AI & LLM Engineer), a phone (Web & Mobile App Developer), a cloud (Cloud Solutions Architect), a laptop (Full-Stack SaaS Developer), and a gear that keeps turning (Automation Engineer). They are modelled from simple solids in physical materials (clearcoat ceramic, brushed steel, gold pins, a pearl cloud) and lit by the room environment. They float at the edges, lean with the pointer, and the object for the role being typed comes forward and turns to face the reader.
- **The world layer goes beneath the page in the hero.** The single world canvas normally sits above the page so cards can draw over sections. In the hero it drops beneath the page content instead, so the objects sit behind the copy; it returns above the page as the work section rises, after the objects have sunk out. One engine, one renderer, one loop, as before.
- **Tall screens show one object.** On a phone the six objects would cover the copy, so only the current role's object shows, above the name, and it swaps as the role changes.
- **The name floats.** Each letter bobs and tilts in depth on its own phase after rising in. It uses the separate translate and rotate properties, so it stacks on the rise-in transform; reduced motion holds it still.
- **Adverb and role.** "I am" is gone. Each role types after an adverb (Thoughtfully, Practically, Fluently, Reliably, Thoroughly, Quietly) on its own line, the adverb in the accent ink and the role in full ink. The adverbs are copy, not claims.
- **Known cost, not new.** On first load the main thread blocks for about four seconds while the project card shaders compile, which delays the first typed role. It predates this change (measured without the hero objects); the hero objects add under a second. Worth a follow-up: compile the card art lazily as the gallery approaches.

## 2026-11-21 (the hero stands on a keyboard)

- **A full 3D stage under the hero.** Ahmad said the hero had 3D objects but no 3D background for the section to stand on. The stage is a full-size keyboard, modelled key by key in physical materials, laid under the hero and tilted toward the reader, running off both edges on wide screens. A keyboard says what the work is made with, and it ties to the typed line: every key the line strikes goes down and springs back, capitals hold shift, the ampersand is shift and 7, and the clear presses delete. The return key carries the deep accent.
- **Grounded objects.** The floating role objects cast soft shadows straight down onto the keys, wider and fainter the higher they hang, so they read as hanging over a real surface.
- **Readable copy over it.** The keys are near black with dim legends and low reflections, and the board falls off into the page colour at its edges, so the role list, the lead, and the actions keep their contrast over it.
- **Leaving the hero.** The keyboard draws back and fades as the reader scrolls and fades out above the top edge of the next section, which is opaque and would otherwise cut across it. Under reduced motion the keys never move.
- **Cost.** Three draw calls and about 58k triangles on tier 1 (fewer on tier 2), one canvas texture for the legends. A key stroke writes one uniform value; nothing is uploaded per frame.

## 2026-11-23 (experience, testimonials, richer case studies, new home order)

- **Home page order.** Ahmad asked for: hero, what I build, experience, projects, with testimonials shown. The home page now runs hero, What I build, the short version (the scrubbed statement), Experience, the project gallery, Testimonials, About, and the call to action.
- **What I build carries proof.** Each face of the drum now has one plain line and up to three proofs: a project and the specific mechanism in it, linked to its case study. The proofs come from the Projects Knowledgebase in Notion and the CV. Real-time work sits under Full-stack SaaS because the drum has five faces.
- **Experience is a rail with three chapters:** Upwork, Doerz, and OnePercent Technologies, oldest first. The rail fills with scroll and each marker lights as its chapter is reached; without JavaScript it is a plain ordered list. Dates that are not settled carry a visible flag.
- **Testimonials are a client's recording, not written copy.** The section quotes the endorsement video from its captions and lists the five reasons the client gives. The video file is self-hosted and the section shows a placeholder until the file is added. Written Upwork reviews are not in Drive or Notion, so their place holds a visible TODO and no invented text.
- **Case studies tell a story.** The content schema gained `hook`, `signature`, `strengths`, `features`, and `proves`. The page now runs: hook, cover, facts, the part to remember, the problem, real screens, engineering strengths, how it works, what the user gets, outcome, what it proves, links. Problem and outcome are left off the page while they are placeholders, and the draft note names what is missing. Thirteen of fourteen entries were enriched from the KB and the CV; HundredPov has no source and is unchanged.
- **Figures.** Business figures from the KB and the CV stay withheld (prices, percentages, user counts). Design facts that describe the build are now allowed. See docs/CONTENT.md.
- **Not changed.** The hero is unchanged while Ahmad chooses among the prototypes, and the site keeps its current typefaces until that choice is made.

## 2026-11-23 (cobalt, Syne, one floating object, estimate page)

- **New visual system.** Ahmad chose the direction from a set of prototypes: black and white with one cobalt accent (`#4C6FFF`), Syne for display type, after the type of the OnePercent Technologies site, with Public Sans for body text and labels. That site sets its body in Arial, which the slop check here bans as a primary font, so Public Sans stays. This replaces the earlier dark theme with a vermilion accent, Familjen Grotesk, and Commit Mono. `@fontsource/syne` was added (the `@fontsource` family was already approved); the Familjen Grotesk and Commit Mono packages are no longer imported but stay installed until Ahmad approves removing them.
- **Hero: one floating object at a time.** The six role objects stay, but only the current role's object is on screen, beside the name. The keyboard stage, the six-object field, the fill effect inside the name, and the floating letters are gone. `HeroKeyboard.ts` was deleted.
- **A grid of cells behind the hero.** After the hero of abdullahmansoor.dev, at Ahmad's request, rebuilt as one shader and not copied: hairline cells, an opening flash from the centre, random cells that light and fade (some in cobalt), and a trail under the pointer. The flashes are white and cobalt, not that site's green.
- **Less text.** What I build is five one-line rows. Experience is three short chapters. The 3D drum and the long experience rail are no longer on the home page.
- **Reviews are a centred carousel** that advances by itself and stops once the reader uses the buttons. It holds the client's lines from the recorded endorsement. Written Upwork reviews could not be read (Upwork blocks automated access) and join the carousel once Ahmad pastes them.
- **Estimate page.** `/estimate/` mirrors the estimate tool on the OnePercent site: same questions, prices, and formula (`src/config/estimate.ts`). It is a plain form of radio buttons, checkboxes, and a range input; a small script adds the running total and opens an email with the answers.
- **Scroll.** Section titles drift sideways as they cross the screen, rows rise in, the experience line fills, the hero copy sinks as the reader leaves, and the 3D object leaves a little slower than the page. All of it is scrubbed to scroll and off under reduced motion.

## 2026-11-23 (stacked cards, vertical journey, floating reviews, lower estimate)

- **What I build stacks.** Ahmad asked for the section to stack up on scroll. Each capability is a card that sticks a little lower than the one before it, so the five pile up; the cards underneath shrink back and dim as they are covered. The stacking is CSS sticky and works without JavaScript; the shrink and dim are scrubbed to scroll.
- **The journey runs down the page.** The experience section is a vertical line with three chapters. The heading holds its place while the chapters pass, and the line fills with a long scrub so it trails the scroll and reads as slow. The horizontal title drift was removed from this section.
- **Reviews float on an arc.** After the carousel on the OnePercent site: the current card faces the reader, the others lean in from the sides and fade, and each card drifts slightly. It turns by itself and a side card can be clicked forward. The first card is the client story that site publishes; the rest are lines from the same client's recorded endorsement.
- **Estimate prices cut to about a quarter.** Ahmad said the agency's prices read as too high for his own page. Every price is about 25 percent of the agency's and totals round to the nearest 100 dollars; the weeks are unchanged.
- **Scroll positions are measured again when the page height changes.** A stale measurement made the engine think the project gallery had begun while the reader was still in an earlier section, so gallery cards were drawn over the page. `src/motion/core.ts` now watches the page height and refreshes the triggers.

## 2026-11-23 (amber, no splash cursor, the trail)

- **The accent is amber.** Ahmad picked the amber from the prototypes (`#FFB224`) over the cobalt chosen earlier the same day. Tokens, the hero object, and the grid take it.
- **The liquid splash is gone.** Ahmad asked for the paint-like pointer effect to go. `src/motion/liquid.ts`, its canvas, and its styles were deleted. This reverses the 2026-11-16 decision that added it.
- **The pointer bends the hero grid instead.** Minimal and a little uncanny, as asked: no cells are filled. The grid lines bow outward around the pointer, a slow ripple travels through them, nearby lines take the accent, and the nearest crossings light as points. It is the same single shader as before (`HeroGrid.ts`), with a smoothed pointer position.
- **The trail.** A thick amber line runs down the home page after the hero and draws itself with scroll, like a snake following the reader. It wobbles down the page gutter and sweeps across at each section boundary, through the empty padding, so it never sits under a line of text. It is an SVG path built from the measured layout (`src/motion/trail.ts`); under reduced motion the whole line is simply there.
- **Correction.** The white shapes Ahmad saw over the What I build section were the liquid splash, not gallery cards as the previous entry guessed. The height watcher added then is kept; it is still correct to measure again when the page height changes.

## 2026-11-23 (the trail runs the whole page)

- **From the header to the footer.** Ahmad asked why the trail stopped. Two causes: the project gallery section had its own `z-index` and an opaque background, which hid the line for the whole gallery, and the tip was held at 62 percent of the screen, so the last part of the line could never be drawn. The gallery section no longer sets a `z-index`, and over the last screen of scroll the tip slides to the bottom of the screen. The wrapper now holds the hero too, so the line starts directly under the header and runs off the bottom of the page into the footer.
- **Thicker.** The line is about 31 pixels wide on a desktop gutter (it was about 17) and 9 on a phone, with a smaller wobble so it still stays inside the gutter.

## 2026-11-23 (ghost numbers and card hover)

- **The gallery number is visible.** The large number behind each project was drawn in the surface color, which on a black ground could not be seen. It now has a dim fill and a faint amber outline.
- **What I build cards answer the pointer.** On hover a card takes an amber border, a soft amber light follows the pointer across it, its title steps forward, and its project chips brighten. Without JavaScript the light sits in the middle of the card.

## 2026-11-23 (the spotlight replaces the project motion graphics)

- **Ahmad chose the spotlight** from five prototypes (Lift, Focus pan, Stack, Spotlight, Slices) and then from five spotlight variants (Spotlight, Lens, Frame, Sweep, Reveal). Each project screenshot rests dimmed and grey; a light glides to the key area of the screen (the focus box already recorded in `shots.json`), shows a numbered label, holds, closes, and opens on the next screenshot.
- **Hovering holds the screen.** While the pointer is over a spotlight the light follows the pointer and the screenshot never changes. A change that is due waits until the pointer leaves, and a change already closing is called back. Changes also wait while the spotlight is off screen, while the tab is hidden, and, in the home gallery, while its project is not the one in front. Requested by Ahmad.
- **Where.** The home project gallery and the case study cover (`components/Spotlight.astro`, `motion/spotlight.ts`). The WebGL relief plates and their per-project motion graphics no longer draw in those two places: `Showcase` hides its cards in the home gallery and `Cover` no longer registers a plate. The work index still uses the WebGL deck.
- **Technique.** Two copies of the screenshot: the base is grey and dark, the lit copy is masked to the light. A white dashboard therefore reads as lit, not as a glare. The light is three CSS variables written on the shared frame loop, only for spotlights on screen and only while the light is still moving. Without JavaScript the full screenshot shows, still; under reduced motion the light rests on the first key area and never changes by itself.

## 2026-11-24 (reviews drift continuously)

- **The reviews ring glides instead of stepping.** Ahmad asked for it to move right on its own at a soothing pace without skipping. The ring's position is now a continuous number that falls a little every frame, about one card every seven seconds, so cards travel left to right across the arc. A card wraps from one end to the other only while fully faded, so none is ever skipped or seen to jump. The drift eases to a stop while the pointer is over the carousel; the buttons and a click on a side card glide one card and the drift resumes. Under reduced motion there is no drift. It runs on the shared frame loop and only while on screen.

## 2026-11-24 (pictures behind the capability cards)

- **Each What I build card has a picture of its kind of work** (`components/CapabilityArt.astro`), a faint grey trace at rest and in full color inside a light that follows the pointer on hover, the same spotlight idea as the project screenshots. Asked for by Ahmad.
- **Real where real exists, drawn where it does not.** Full-stack SaaS shows Codesmash, MenuMatch, and Shocodoc screenshots; AI systems shows MagicalBook.Store and Prepify; Automation shows the MenuMatch menu editor beside a drawn workflow. There are no mobile or pipeline screenshots, so Mobile apps shows three drawn phone screens and Cloud a drawn diagram of the Scrape-Stripe pipeline (Stripe, Cloud Function, Cloud Run Job, BigQuery, Scheduler). The drawn pictures are generic and make no claim to be a real product's interface.
- **Readability.** A scrim darkens the bottom and left of each card under the title and description, and the project chips have a solid backing. On touch screens a soft, still light rests on the picture.

## 2026-11-24 (capability illustrations replace the screenshots)

- **Original illustrations, no project screens.** Ahmad asked for professional graphics that show each skill and the level of the work. Each card now draws a technical scene: Full-stack SaaS is a multi-tenant dashboard (live presence, an approval state machine, roles) over its data model with row-level security; Mobile apps is three screens of one app, a push notification, and the shared API with offline sync; AI systems is a retrieval pipeline (documents, chunks, embeddings with nearest neighbours, agents around a model, a guardrail, an answer with sources); Cloud is a region with a gateway, autoscaling services, a queue with retries, data stores, and monitoring; Automation is a workflow canvas with a schedule, a webhook, validation, a branch, retries with an alert, a CRM sync, and a run log. All are generic: no client, project, or metric.
- **Layout.** The title and line stack on the left; the illustration has the right half of the card. On phones it sits between the chips and the title.

## 2026-11-24 (a hovered capability card comes to the front)

- **Hover brings a card forward.** Ahmad asked for the hovered card to be prominent and to move over the others. In the What I build pile, hovering any card, including one buried under the cards stacked on it, raises it above them, lifts it slightly, drops the shrink and the veil the stack gave it, and adds a deep shadow; the other cards dim. Moving away lets it settle back into place. Pure CSS (`:hover` and `:has`), pointer devices only.

## 2026-11-26 (stack order while scrolling, fitted project titles, framed screens)

- **Scrolling always stacks.** With the cursor resting on a card, `:hover` kept it in front, so the next cards slid under it. A card now comes forward only when the pointer moves over it (`data-front`, set in `motion/scenes.ts`), and goes back the moment the page scrolls, so arriving cards always land on top.
- **Project titles fit their column.** A fixed size clipped names such as Codesmash. Each title now takes its size from the width of its column and the length of its widest line (`--len`), within a floor and a ceiling.
- **The screenshot frame is visible.** The frame was dark on black and had no edge. It now has an accent hairline, a faint accent glow, and four accent corner marks inside the edge, like a viewfinder.

## 2026-11-27 (Upwork figures and reviews)

- **Upwork numbers in Experience.** Ahmad pasted an export of his Upwork profile and asked for its numbers under the Upwork chapter. The chapter now dates from June 2024 and shows four figures on a hairline grid: 100% Job Success, $20K+ earned, 18 jobs, 816 hours. The first lights in the accent when the line reaches the chapter.
- **Every written Upwork review in the carousel.** Six reviews join the carousel after the published client story and before the lines from the video, 13 cards in all. Reviewers are anonymous on Upwork, so cards say "Upwork client" with a 5.0 badge instead of initials; only the Xiomara review is attributed, to Samuel. Quotes keep the clients' wording; two misspellings are corrected. The reviews footer adds "100% Job Success".
- **Projects under the Upwork chapter.** Ahmad asked for project names there. The chapter links Xiomara (a completed job on the profile), Prepify, and Shocodoc (both in the profile's portfolio) to their case studies. Each link renders only while its project may render (rule 5), so on a public build without approvals the list is empty and hidden.

## 2026-11-27 (skills section)

- **Five roles on a drum.** Ahmad asked for a skills section with Software Engineer, Systems Architect, Mobile Application Developer, DevOps Engineer, and AI & Infrastructure Engineer, BigQuery among the specifics, then asked for the roles as a revolving cube and for the skills written specifically rather than as separate tags. `components/Skills.astro` sits between Experience and Selected work and reuses the pinned drum from the earlier practice section (`drum` in motion/scenes.ts, kept since 2026-11-21): now a cube in CSS 3D (faces at 90 degrees; a face two or more steps from the front is hidden, so five roles share four slots) that scroll rolls up one face at a time, damped on the frame loop, the faces above and below foreshortened and darker, the pointer tilting the cube, a rail under it naming every face. Ahmad found the first drum cluttered and asked for a clear cube, so the statements were cut to two lines each, the heading made smaller, and the cube given a resting lean of 12 degrees toward a viewpoint a little above it (so the previous face shows as a lip on top), brighter edges, an accent edge on the face in front, a lit gradient surface, a glow beneath, and room between it and the heading and rail, so it reads as an object. Each face carries the role, three or four short specialities, and the technology names behind it as tags, the signature ones in the accent; Ahmad asked for names rather than explanatory prose. Without JavaScript or under reduced motion it is a plain list. Every tool traces to a source (docs/CONTENT.md, row "Skills"); no client is named.

## 2026-12-23 (a real cube, project screens, and one timing rule)

Ahmad said the 3D effects and the project motion graphics were poor and badly timed, and that the skills cube was the worst part. They asked for the whole site to be polished.

- **Scroll picks, time plays.** Changes used to be tied directly to the scroll, so a reader who stopped scrolling left one half finished. In the skills and work chapters scroll now only chooses the role or the project, and the change runs on its own clock. Cost: a fast scroll skips the projects in between instead of playing each one.
- **The skills cube is a real 3D object.** The CSS drum from 2026-11-27 is gone, along with `drum()` in `motion/scenes.ts`. The new cube is modelled, lit, and shadowed in WebGL, and carries nine technology names per role. Light plates were tried and looked like a toy; dark plates with one amber plate fit the site. The full list of names stays in the page beside it as text.
- **Project screens replace the flat spotlight.** The spotlight idea Ahmad chose on 2026-11-23 stays: light on the part that matters, and a screen that never changes under the pointer. It now happens on a deck of glass panels with real edges and depth. `components/Spotlight.astro` and `motion/spotlight.ts` are removed.
- **Diagrams where there are no approved screenshots.** Two projects show drawn diagrams on their panels. The words come from their own project entries, and the caption says the picture is not a screenshot.
- **Fallbacks.** Without JavaScript or WebGL, or under reduced motion, skills are an open list and each project shows a still picture.
- **Scroll position survives reload and the back button.** Pinned sections changed the page height after the browser had restored the position, so returning from a case study landed on Reviews.
- **The page no longer freezes while it opens.** The production build used to hold the page still for about 3.4 seconds after load, and for about 2 seconds on the way to the Work page. The causes were the card deck being built on pages that do not show it, the trail measuring its own path point by point, shaders being linked while the page waited, and Three.js reading shader error logs in production. The deck is now built on the first page that has it, shaders compile in the background, the heading effect starts after the 3D parts are ready, and the skills cube is built 2.5 seconds after the page opens or as soon as the reader scrolls. The longest stall left at load is about 0.4 seconds, the studio lighting being prepared; the hero object appears about 1.9 seconds after navigation instead of 4.6.
- **Phones.** The card deck no longer covers the heading on Work, Estimate, and Contact, the typed line breaks between the adverb and the role, and long addresses on Contact break after a slash.
- **Smaller repairs.** Review cards are solid and get darker with distance, so the text of one no longer shows through another. The trail is thinner and stays clear of labels on phones. Long case study titles fit their column without breaking inside a word.
- **Measured on the development machine at 1440 x 900, scrolling through each chapter:** median frame 16.7 ms, 95th percentile 16.8 ms, one or two frames over 33 ms (the longest 50 ms), at most 15 draw calls in the work chapter and 4 in skills. Not yet measured on a real phone.

## 2026-12-23 (working machines, an About page to use, and one page for every project)

- **The hero objects work.** Ahmad asked for stronger graphics in the hero. The six objects are now small machines, three of them driven by the letters being typed (docs/SCENE.md). Their screens have almost no gloss, because with full gloss they mirrored the ceiling light and went white when the pointer was near the menu.
- **The What I build pictures move.** Each picture plays a short loop in which one thing causes the next, and only the card in front plays. They begin and end in the state they are drawn in, so nothing jumps, and they are complete without motion.
- **The About page is something to use.** Ahmad said it was only text. It now has three roles to open, a product put together in five layers, a release to plan, and one moment on five clocks. The sentence about Spiking Mamba is gone, because that project was removed from the site on 2026-11-19.
- **SearchX, Waynaa, and Xiomara are removed** at Ahmad's request. Their entries remain in git history. OrderlyFlow has its real screens, with a name, an address, and a network name blurred.
- **No generated pictures for projects without screenshots.** Ahmad asked for no placeholder images. The fourteen drawn scenes and the relief patterns are deleted. On the work index, a row without screenshots opens in place and shows its strongest idea and its stack.
- **One page for every project.** Ahmad asked for the same detail page everywhere, with images as the only difference. The content schema now requires every section, so a project cannot be added without them. The large technology list on Scrape-Stripe and the diagrams at the top of Two projects are gone from the detail pages; the diagrams remain in the home gallery. Missing text on four projects was drafted from their screens and is marked TODO (docs/CONTENT.md). Every page ends with its public links, or a plain sentence saying there are none, and a link to ask about the project.
- **3D parts that belong to one page load with that page.** The skills cube and the product stack are no longer in the first download, which had pushed the About page over the script budget.
- **Four long pauses removed**, all found by timing graphics calls on the production build. The first scroll to the product stack held the page for about 0.5 seconds and the step from skills to projects for about 0.4 seconds, because programs had been prepared for the wrong number of lights. Opening Work held it for 1.3 seconds (three outputs in one program, see ARCHITECTURE.md). Leaving a page while its heading effect was still being prepared held it for up to 2.9 seconds; page changes now swap in under 0.2 seconds. Cost: the card pictures are drawn in three passes instead of one.
- **A fault from this round, fixed.** The 3D layer stopped after the Work page was opened, because the hover preview was read before it had a picture.
- **Long names on the next-project panel fit the screen.** MagicalBook.Store ran 375 pixels past the edge of a desktop window.
- **The right font is preloaded.** Pages still preloaded Familjen Grotesk, which nothing has used since the move to Syne. They preload Syne now. The old package is still installed.

## 2026-12-23 (a new header, and a board in place of the card deck)

- **The header is a rail with one marker.** Ahmad called the old one ordinary. The marker and the menu are CSS (anchor positioning and a popover), so the header gained a full menu for about one kilobyte of script. Browsers without anchor positioning light each cell in place. The header is now persisted across pages so the marker can travel with a page change.
- **The card deck is gone.** Ahmad asked for it to be removed and replaced with something far better. A split-flap board takes its place on the work index, estimate, contact, and missing pages. Reason: the deck looked the same everywhere and said nothing about the page it was on; the board says something different and true on each. `Showcase.ts` and `cardArt.ts` were deleted, and the studio lighting moved to `studio.ts`.
- **The estimate shows on the board.** On wide screens it lands in the summary over the same words set as text, so the price is still in the page for screen readers and for browsers without WebGL.
- **Cost:** one more part to load on those four pages. The older card notes earlier in this log describe code that no longer exists.
- **The header floats, in curved glass.** Asked for by Ahmad the same day, over the solid rail. It is the one place where blur behind an element is allowed. Chromium bends the page at the rim with an SVG displacement map; other browsers get frosted glass. The tint is dark enough for white text over a white page. Pages now start at the top of the window and leave room for the header themselves (`--header-h` is 4.75rem, the bar with its air).

## 2026-12-24

- **Real contact details, phone number included.** Ahmad supplied his email, phone, GitHub, and LinkedIn and asked for them everywhere. This lifts the ban on phone numbers for this one number only; rule 4 in `CLAUDE.md` and the list in `docs/CONTENT.md` say so. Cost: a public number and address will attract some spam.
- **One project removed for an NDA.** Its page, diagrams, and mentions are gone.
- **Facts settled by Ahmad:** domain ahmadalishahid.dev, Islamabad, class of 2027, 38+ projects (not clients) with 18 on Upwork, the Doerz dates, his role on six projects, and Samuel's agreement to be named. OnePercent shows no dates or figures.
- **The ten remaining projects are approved for publication.** Ahmad confirmed that they are all public. Their entries are now `public: true`. Missing links follow later.
- **The path to deep learning is told more simply.** Ahmad asked for the older theory topics to go from the whole site. The section keeps its interactive board, now a release to plan, and the heading and the board share the same columns.
- **The capability drawings have a phone arrangement.** Ahmad reported that they broke out of the card on phones: they kept their desktop size and ran off the right edge. Phones now show a second arrangement of the same parts, sized to the card. Cost: the drawings are in the page twice, one of them hidden.
- **Class names in `global.css` must not be reused in a component.** The split-flap board added a global `.board` rule, which broke the About board of the same name.
- **A contact form on the home and contact pages.** Ahmad asked for it, so a visitor can write without opening an email app. Three fields post to `api/contact.js`, a Vercel function that sends through Resend with a plain `fetch`, so there is no new dependency. It has a hidden trap field, an origin check, length limits, and a light rate limit. Chosen over a form service because the messages pass through one company fewer. Cost: the site now has one piece that runs on a server, and it needs a key in Vercel.
- **The deep learning section is gone from About; the experience line takes its place.** It is the home page component with a `full` setting that lists what each job involved, from the Experience rows in `docs/CONTENT.md`. The release board and its code are deleted.

## 2026-12-26

- **Calls are booked through Calendly, opened over the page.** Ahmad asked for it. The calendar is a plain `iframe` in a `dialog`, made on click, so there is no Calendly script and no request to Calendly before a visitor asks. Buttons sit in the closing section, on Contact, under the clocks on About, and after a sent message.
- **The form will send from the site's own domain, on a Resend account kept apart from client work.** A signed sender on ahmadalishahid.dev plus a Gmail filter is what keeps messages out of spam.
- **The form sends as `website@ahmadalishahid.dev`, and Ahmad answers as `contact@`.** Mail to contact@ is forwarded to his Gmail by Namecheap, which needs no code. The two addresses differ on purpose: Gmail treats mail from an address its owner replies from as his own, and then ignores the visitor's Reply-To.
- **The booking calendar is a white sheet.** Ahmad reported clashing buttons. Calendly derives its own shades from the colours it is given, and black on white is the set where every step stays in one family. It is the only light surface on the site, because the page inside it is not ours to style.
