# Tidegrip Devpost Submission

## Elevator pitch

Tidegrip is a one-button vertical climber about timing the perfect swing: press to grip, hold to pump higher, and release to fly before the rising tide catches you. It packs physics, generated art, synthesized sound, and score-chasing depth into a self-contained static browser game.

## Links

- Live Demo: https://draarivpatel-ui.github.io/tidegrip/
- Repository: https://github.com/draarivpatel-ui/tidegrip

## 60-second judge demo script

| Time | Judge action | What to point out |
| --- | --- | --- |
| 0:00-0:08 | Open the live demo. Point out the carved `TIDEGRIP` title, pulsing first hold, portrait canvas, and speaker icon. Press Space, Enter, Arrow Up, or touch the canvas. | One input starts the run. The speaker icon or M toggles sound; there are no menus, accounts, network requests, image files, or audio samples. |
| 0:08-0:25 | Keep holding to pump the swing, release near the upward arc, then press again as the climber passes the next rock hold. | The height meter at the top rises, catch rings pulse around reachable holds, hitstop sells the catch, and chain ticks appear near the climber. |
| 0:25-0:38 | Chain several upward catches without dropping back down. | Score combines height with style. Clean chains build a multiplier, snap releases reward strong timing, and lower catches or broken chalk can reset the chain. |
| 0:38-0:50 | Stop advancing and let the rising tide come into frame. | The tide speeds up with height while a healthy chain slows it slightly. A splash costs one lantern and respawns the climber at the last cairn while lanterns remain. |
| 0:50-1:00 | Resume with another press and climb into the next zone if the run allows. | Higher zones introduce crumbling chalk, drifting kites, copper rods that reward a late release, cairn checkpoints, palette shifts, and storm effects. When lanterns are gone, the results panel reports height, score, best, longest chain, snaps, and overcharges; pressing again after the lock restarts. |

## Inspiration

Tidegrip grew from the challenge of making a one-button game feel physical rather than random. The design goal was a readable risk loop: hold longer for more energy, release earlier for control, chase a chain for score, and always decide whether one more hold is worth the rising water.

## What it does

- Runs a vertical sea-cliff climb in a 720 by 1280 portrait canvas.
- Uses one input across keyboard, mouse, and touch: press, hold, and release.
- Simulates pendulum grip physics, pumping, snap releases, ricochets, wall contact, coyote time, grab buffering, and regrab locks.
- Generates a seeded cliff with rock holds, chalk holds, moving kites, copper rods, cairn checkpoints, and five height zones.
- Rises a tide whose speed responds to height and chain state.
- Tracks height, score, best height, style, longest chain, catches, snaps, ricochets, overcharges, splashes, and releases.
- Draws the cliff, sea, weather, lighthouse, gulls, hero, effects, and interface procedurally on canvas.
- Synthesizes sound at runtime and includes a mute control.
- Persists best height locally and pauses safely when the page is hidden.

## How we built it

The game is plain JavaScript modules running from a static `index.html`. A fixed 60 Hz timestep drives deterministic simulation, while rendering interpolates between states. The canvas scaler preserves the portrait playfield across screen sizes and device pixel ratios. Input is normalized through an edge latch so keyboard and multi-pointer presses share one coherent button state.

The reusable jam-kit harness supplies only fixed timestep, canvas scaling, input, and audio unlock plumbing. Tidegrip's game simulation, procedural world, renderer, sound score, display font, tests, and packaging checks are project-specific. Art is generated in code, audio is synthesized at runtime, and the bundled display font is local. The production package excludes local bot and harness modules.

## Challenges

The central challenge was making one button expressive. The physics needed enough depth for pumping and release timing without hiding cause and effect. Small numerical details mattered: soft and hard swing angles, damping, launch gain, upward bias, terminal velocity, snap quality, chalk breakage, rod overcharge, and tide acceleration all shape the feel.

Input correctness was just as important. Touch and keyboard can overlap, a second finger must not release the first, the speaker hitbox must not become a climb input, blurred or hidden pages must clear stale edges, and a fresh press after pause must never be trapped behind an old release. The input lifecycle tests target those cases directly.

## Accomplishments

- A complete game loop fits in one static, self-contained browser package.
- The production runtime uses no external network resources.
- Deterministic simulation tests cover physics, bots, buffered release behavior, holds, buttons, world generation, and fuzzed sequences.
- Renderer tests exercise the canvas path with a fake context.
- Privacy and package-static tests guard runtime files and keep development harness references out of production.
- The packaging script rejects external URLs, developer files, oversized archives, unsafe archive paths, and missing local references.
- Input lifecycle tests cover pause resume, multi-pointer ownership, edge rounding, mute hitboxes, and keyboard plus pointer overlap.

## What we learned

One-button design is not simple design. Because the player has only press duration and release timing, every piece of feedback has to teach the physics: pulsing catch rings, chain ticks, hitstop, sound, camera motion, weather, and the results screen all carry part of the lesson. We also learned that jam polish depends as much on input edge cases and packaging discipline as on the core mechanic.

## What's next

Next steps include seeded daily cliffs, a replay or ghost marker, more accessibility options for flash and motion, additional hold types, richer end-of-run statistics, and a broader device test matrix for sound latency and touch behavior.

## Assistance disclosure

Generative design and coding tools helped shape the specification, implementation, tests, documentation, and verification scripts. The maintainer directed the work, inspected the result, and remains responsible for the final submission.

## Local verification

```sh
npm test
```

`npm test` is the exact repository command; [package.json](package.json) maps it to `node --test tests/*.test.mjs` and declares Node.js 26 or newer. Additional optional checks are `npm run smoke`, `npm run e2e`, `npm run pack`, and `npm run verify-package`.

## Built with

JavaScript, HTML canvas, Web Audio, custom generated font, Node.js built-in test runner.
