# Sprite baker

Renders a 3D model into a directional sprite sheet for the 2D game. The game never loads the model or three.js; it only loads the PNG sheets this tool writes. `three` is a devDependency for this tool alone, and normal builds and tests do not run the tool.

## Run

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium   # once
pnpm bake:sprites            # writes the sheets
pnpm bake:sprites --check    # writes nothing; compares with the committed sheets
```

The source model, `models/soldier.gltf`, is committed. Its origin, license, and SHA-256 are in `models/README.md`, and the tool stops if the file's checksum is different.

The tool starts a local Vite server for this folder, opens `index.html` in headless Chromium, and writes:

- `apps/web/src/art/units3d/soldier-0.png` and `soldier-1.png`: the sheets the game uses, one per team;
- `output/sprite-baker/contact-sheet.png`: both teams on the game's ground color, for review (ignored by git).

It prints the `origin` (where the feet are inside a frame). Copy it into `apps/web/src/art/units3d/index.ts` if the camera settings change.

## Reproducing the committed sheets

The tool is built so that the same inputs give the same pixels on any machine:

- **Rendering.** Chromium renders with SwiftShader, its built-in software renderer (`--use-angle=swiftshader`), on every platform. No GPU or display is needed, so the tool also runs in a container. The driver's own antialiasing is off; edges are smoothed by rendering each frame at 4× size and averaging.
- **Everything after rendering** is plain arithmetic in `pixels.js`: the 4× averaging, the ground shadow, the team ring, the outline, and the layering. The 2D canvas is not used, because its scaling and antialiasing differ between platforms.
- **The PNG files** are written by `png.mjs` (8-bit RGBA, no row filtering), not by the browser.

`--check` bakes again and compares with the committed sheets:

- identical bytes pass;
- identical pixels with different PNG compression pass, and the output says so;
- otherwise it prints how many pixels differ and by how much, and fails (exit code 1) unless at most 2% of pixels differ and no color channel differs by more than 24 of 255.

The committed sheets were baked on macOS (arm64) with the Chromium that the pinned `@playwright/test` installs. An earlier version of this tool used the 2D canvas for scaling and drawing, and its sheets did not reproduce on Linux arm64 (about 12.6% of pixels differed). The canvas steps were replaced for that reason. **The current pipeline has been verified on macOS only**; if a Linux bake still differs, the remaining cause would be SwiftShader's rendering itself, and `--check` prints the renderer name and the measured difference.

## Options

| Option              | Default      | Meaning                                              |
| ------------------- | ------------ | ---------------------------------------------------- |
| `--check`           | off          | Compare with the committed sheets instead of writing |
| `--pitch=55`        | `55`         | Camera tilt above the ground, in degrees             |
| `--forward=0`       | `0`          | Extra yaw in degrees if the model's front is not +Z  |
| `--clip=Idle_Shoot` | `Idle_Shoot` | Animation clip that gives the pose                   |
| `--time=0`          | `0`          | Moment in the clip, from 0 (start) to 1 (end)        |
| `--weapon=AK`       | `AK`         | Which of the kit's weapons the figure holds          |

The committed sheets use the defaults. Frame size (96 px), direction count (16), and supersampling (4×) are constants at the top of `bake.js`.

## How frames map to the game

Frame `i` shows the unit facing the screen angle `i × 22.5°`, measured like the simulation's `facing`: 0 is right, and angles grow clockwise on screen, so frame 4 faces down. The model's yaw for each frame is corrected for the camera tilt, so the _projected_ front matches that angle. The game picks a frame with `directionFrame(facing)` in `apps/web/src/art/units3d/direction.ts`.

## Pose and team color

- The model is animated, but the game shows one still pose per direction: the first moment of `Idle_Shoot`, with the rifle raised. The model carries every weapon of its kit, and all but one are hidden.
- The helmet and vest share one material, `Character_Main`. The tool paints it in a deep shade of the team color before rendering, then draws a ground ring in the game's team color and a one-pixel dark outline.

## Adding another unit

1. Add the model under `models/` with its source, license, and checksum in `models/README.md`, and load it in `bake.js` (today the path is fixed to `soldier.gltf`).
2. Choose a frame size and direction count; buildings need one direction.
3. Add the sheets and an entry in `SHEETS` in `apps/web/src/art/units3d/index.ts`, with `displaySize`, `origin`, and `height`.
4. Record the source and license in `ASSETS.md`.
