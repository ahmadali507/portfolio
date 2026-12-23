# SCENE.md: Glass Deck

The 3D world and the scroll story. Contract files win on any conflict: `DESIGN.md` (look, bans, budgets) and `ARCHITECTURE.md` section 8 (technical shape).

## Concept

The 3D is a set of working machines, and each one says something about the work: the hero machines, the skills cube, the product stack, the project screens, and the split-flap board. The glossy card deck that gave the direction its name was removed on 2026-12-23.

## The home story, beat by beat

1. Load: the first hero machine grows in beside the name. The name rises letter by letter and its chemistry begins.
2. Leaving the hero: the hero is about Ahmad and holds no cards (Ahmad, 2026-11-21). As the work section scrolls in, the cards rise from below the fold, tipped back and standing up as they arrive, already at gallery size.
3. Work gallery, pinned: one project at a time, its deck of screens beside its title, summary, and a giant index numeral. Scroll picks the project; see Project screens below for the beats.
4. Statement: words light up as the reader scrolls through them.
5. A sideways practice track, the about block, and the closing call to action.

There is no hero zoom-out and no row of cards. Ahmad rejected both.

## Camera

Perspective, 30 degree vertical field of view, looking at the origin from the positive z axis. Distance 11 at rest, up to 23 when the row forms (22 on portrait screens). The group tilts up to about 7 degrees toward the pointer, damped.

## Interaction

- Plates tilt in perspective toward the pointer, carry a sheen band that follows it, and ripple where pressed.
- Static plates bend with scroll velocity on tier 1.
- Magnetic pull on the primary button, the giant call to action, and the next-project link.
- Work index: a live plate follows the pointer and takes the screens of the row under it. A row without screenshots opens in place instead and names its strongest idea and its stack.

## Assets

No downloaded models, textures, or HDR files.

| Asset          | Source                                            | Triangles        | Draw calls  |
| -------------- | ------------------------------------------------- | ---------------- | ----------- |
| Reflections    | `RoomEnvironment` prefiltered by `PMREMGenerator` | 0                | 0 per frame |
| Plate          | `PlaneGeometry(1, 1, 32, 24)`, shared             | 1,536 each       | 1 each      |
| Split-flap board | 65 instanced cells of three leaves, a case, axles, and two rods | not measured yet | 5 |
| Skills cube    | 27 instanced blocks and one batch of plates, tier 1 with a 1024 shadow map | 73,224 measured, shadow pass included (18,468 on tier 2) | 4 (2 on tier 2) |
| Project screens | Two decks of 3 panels, one draw per panel edge and one per face | 1,740 at rest | 9 at rest, 15 at most during a change |

## Lighting and finish

`MeshPhysicalMaterial` with a clear coat (roughness 0.14) over a body with roughness 0.32, lit only by the prefiltered studio environment. Neutral tone mapping keeps highlights from clipping. DOM-matched plates opt out of tone mapping, so their colors match CSS exactly.

## Mobile and weak devices

- Portrait: the deck sits below the copy, smaller. The row becomes a vertical cascade with a deeper pull-back.
- Tier 2: bevel 3, card art at 512 x 320, no plate bend.
- Reduced motion: one-screen hero with the first role as plain text, the work section as a plain list, no scrubbing, tilt, bend, or magnetic pull.
- No WebGL: a text-only hero, the work list with screenshots, and screenshots in every plate.

## Hero machines

Source: `src/engine/world/heroRigs.ts`, staged by `HeroField.ts`.

| Role | Machine | What it does |
| ---- | ------- | -------------------- |
| Software Engineer | Code brackets | They open, take in one token for each letter typed, and close on the code |
| AI & LLM Engineer | Processor | Each letter typed lights its column on the die and the earlier ones it refers to |
| Web & Mobile App Developer | Browser and phone | A page is laid out in the browser, then its cards move over into the phone |
| Cloud Solutions Architect | Cloud and three servers | Servers scale out, one fails, its traffic moves to the others, and it recovers |
| Full-Stack SaaS Developer | Laptop | The keys typed go down, code appears, then the panel it builds |
| Automation Engineer | Gear train | One gear drives the rest at a steady speed |

The machine turns slowly, leans toward the pointer, and starts its work again each time it comes out. On the About page the reader chooses the role, and the words of the paragraph stand in for the typing.

## Product stack

Source: `src/engine/world/ProductStack.ts`, `src/components/Product.astro`, words in `src/config/about.ts`.

Five plates, from the ground up: servers, a workflow, a processor, a web app, two phones. Scroll picks how far the build has come and each plate lands in its own time. A thread runs up one corner through every plate. Once the last plate is on, a request travels down the thread and back, and each layer lights as it passes. The pointer can then pick a layer, which opens its text.

## Skills cube

Source: `src/engine/world/SkillCube.ts`, `src/engine/world/slab.ts`, `src/components/Skills.astro`, words in `src/config/skills.ts`.

Twenty-seven dark lacquered blocks with a printed plate on every outer side. Each side of the cube is a role: nine technology names, the signature one on the amber plate in the middle. Five roles share four sides, so the plates of the fifth replace those of the first while that side faces away.

| Beat | Timing | What happens |
| ---- | ------ | ------------ |
| Entrance | Follows the scroll into the section | The blocks start apart and close up into a cube |
| Change of role | A spring of about one second per row, rows 0.1 s apart | The top row turns first going forward, the bottom row first going back |
| Rest | Until the next role | The cube is square to its rest angle and leans a little with scroll and pointer |
| Pointer | While over a plate, or over the same name in the list | That plate slides out toward the reader |

The cube is sized by its outline on screen, not by its center, so the near corner stays inside short windows.

## Project screens

Source: `src/engine/world/Screens.ts`, `src/engine/shaders/screen.ts`, `src/engine/world/flowArt.ts`, words for the diagrams in `src/config/flows.ts`.

| Beat | Seconds | What happens |
| ---- | ------- | ------------ |
| Leave | 0.55 | The old deck goes up and out |
| Arrive | 1.15 | The new deck rises, panel by panel, once the old one is nearly gone |
| Full | 1.5 | The whole screen, fully lit |
| Move | 1.15 | The view moves in on the key area while the rest dims; amber corner marks close on it |
| Hold | 2.5 | The key area rests in the light |
| Swap | 1.15 | The front panel drops to the back and the next one comes forward |

The clock starts when a project arrives, so its first screen always gets a full showing. While the pointer is on the front panel the light follows it and the screen does not change. The clock also stops while the deck is off screen or the tab is hidden.

## Split-flap board

Source: `src/engine/world/Board.ts`, `src/engine/shaders/flaps.ts`. Five lines of thirteen letters.

| Page | What it says |
| ---- | ------------ |
| Work | The number of projects, then every project name, four at a time |
| Estimate | Kind, platforms, screens, weeks, and price, rewritten with each answer |
| Contact | The time in Islamabad; the accent line answers to the contact row being pointed at |
| Missing | Page 404, not found, and the next stop, which follows the link being pointed at |

A letter turns through the three to six letters before it, and the last flap knocks once against its stop. The board is let down from the header on load, swings with the scroll, and is wound back up as the page moves on. On wide estimate screens it follows the scroll into the summary panel instead. The pointer ruffles the flaps it brushes; a tap sends a wave through all of them. Under reduced motion it hangs still and changes at once.
