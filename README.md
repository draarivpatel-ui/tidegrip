# Tidegrip

One-button vertical climber for Slapjam 3.

**Live demo:** https://draarivpatel-ui.github.io/tidegrip/
**Devpost submission draft:** [DEVPOST_SUBMISSION.md](DEVPOST_SUBMISSION.md)

Submission deadline: November 30, 2026 at 15:00 UTC.

Press to grip. Hold to swing higher. Let go to fly. Climb the sea cliff before the rising tide catches you. The production game is a static canvas page rooted at [index.html](index.html), with art, sound, and the display font generated or bundled locally.

## Quick start

Serve the repository root with any static file server, then open the local page in a browser:

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000`. Use Space, Enter, Arrow Up, or a touch or pointer press as the single climbing input. Press M or the speaker icon to mute.

## Verification

Node.js 26 or newer matches the engine requirement in [package.json](package.json).

- `npm test` runs the deterministic simulation, renderer, privacy, bot, input, font, package-static, social card, and fuzz tests.
- `npm run smoke` runs the headless browser smoke check.
- `npm run e2e` runs the portrait browser verification and writes shots.
- `npm run pack` writes `dist/tidegrip-itch.zip` and copies it to `dist/tidegrip.zip`. The website's social preview tags are left out of the packaged page, so the package keeps no external URL.
- `npm run verify-package` validates the packed browser bundle.

The game is self contained. It uses no runtime network resources, no image files, and no audio samples.
