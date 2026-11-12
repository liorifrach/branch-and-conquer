# Sprite baker

Renders a 3D model (`.glb`) into a directional sprite sheet for the 2D game. The game never loads the model or three.js; it only loads the PNG sheets this tool writes. `three` is a devDependency for this tool alone.

## Run

```sh
pnpm exec playwright install chromium   # once
node tools/sprite-baker/run.mjs
```

Put the source model at `tools/sprite-baker/models/soldier.glb` first. That folder is ignored by git.

The tool starts a local Vite server for this folder, opens `index.html` in headless Chromium, and writes:

- `apps/web/src/art/units3d/soldier-0.png` and `soldier-1.png`: the sheets the game uses, one per team;
- `output/sprite-baker/contact-sheet.png`: every variant on the game's ground color, for review;
- `output/sprite-baker/debug-frame-*.png`: full-resolution renders of two directions.

It prints the sheet sizes and the `origin` (where the feet are inside a frame). Copy `origin` into `apps/web/src/art/units3d/index.ts` if the camera settings change.

## Options

| Option        | Default | Meaning                                                                                                                                                                                                               |
| ------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--variant=E` | `E`     | `E` keeps the model's own look, lifts dark tones, and moves saturated accents and the outline to the team color; `D` recolors a single-color model entirely in the team color; `A` keeps the model's colors unchanged |
| `--pitch=55`  | `55`    | Camera tilt above the ground, in degrees                                                                                                                                                                              |
| `--forward=0` | `0`     | Extra yaw in degrees if the model's front is not +Z                                                                                                                                                                   |

Frame size (96 px), direction count (16), and supersampling (4×) are constants at the top of `bake.js`.

## How frames map to the game

Frame `i` shows the unit facing the screen angle `i × 22.5°`, measured like the simulation's `facing`: 0 is right, and angles grow clockwise on screen, so frame 4 faces down. The model's yaw for each frame is corrected for the camera tilt, so the _projected_ front matches that angle. The game picks a frame with `directionFrame(facing)`.

## Team color

- **E (default), for models with their own colors.** Dark tones are lifted so the shape reads at small sizes, saturated accent pixels move to the team's hue, and a one-pixel outline and a ground ring are drawn in the team color.
- **D, for single-color models.** Each pixel's brightness is stretched to the full range and mapped onto a three-color ramp per team (shadow, team color, highlight) defined in `RAMPS`, with a dark outline.
- **A.** The model's colors are unchanged; only the team ring is added.

## Adding another unit

1. Add the model under `models/` and load it in `bake.js` (today the path is fixed to `soldier.glb`).
2. Choose a frame size and direction count; buildings need one direction.
3. Add the sheets and an entry in `SHEETS` in `apps/web/src/art/units3d/index.ts`, with `displaySize`, `origin`, and `height`.
4. Record the model's source and license in `ASSETS.md`.
