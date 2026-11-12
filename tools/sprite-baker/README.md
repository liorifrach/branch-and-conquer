# Sprite baker

Renders 3D models into sprite sheets for the 2D game. The game never loads the model or three.js; it only loads the PNG sheets this tool writes. `three` is a devDependency for this tool alone, and normal builds and tests do not run the tool.

## Run

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium   # once
pnpm bake:sprites            # writes the sheets
pnpm bake:sprites --check    # writes nothing; compares with the committed sheets
```

The source models in `models/` are committed. Their origin, license, and SHA-256 are in `models/README.md`, and the tool stops if a file's checksum is different.

The tool starts a local Vite server for this folder, opens `index.html` in headless Chromium, and writes one PNG per sheet into `apps/web/src/art/units3d/`:

| Sheet          | Files                                      | Frames                          |
| -------------- | ------------------------------------------ | ------------------------------- |
| `soldier`      | `soldier-0.png`, `soldier-1.png`           | 16 directions, 96 px            |
| `harvester`    | `harvester-0.png`, `harvester-1.png`       | 16 directions, 80 px            |
| `headquarters` | `headquarters-0.png`, `headquarters-1.png` | 1 frame, 256 px                 |
| `terrain`      | `terrain.png`                              | 4 rocks, then 4 crystals, 96 px |

For each sheet it prints the `origin`: where the model's ground position is inside a frame. Copy it into `apps/web/src/art/units3d/index.ts` if a sheet's camera settings change.

## Reproducing the committed sheets

Chromium renders with SwiftShader, its built-in software renderer, on every platform (`--use-angle=swiftshader`). No GPU or display is needed, so the tool also runs in a container.

- On the same platform, a bake is byte-for-byte repeatable: `--check` reports `identical to the committed sheet`.
- On a different CPU architecture, software rendering can round a few edge pixels differently. `--check` then reports how many pixels differ and by how much, and passes when at most 2% of pixels differ and no color channel differs by more than 24 of 255. Larger differences fail with exit code 1.

The committed sheets were baked on macOS (arm64) with the Chromium that the pinned `@playwright/test` installs.

## Options

| Option             | Meaning                                              |
| ------------------ | ---------------------------------------------------- |
| `--check`          | Compare with the committed sheets instead of writing |
| `--only=harvester` | Bake or check one sheet                              |

Everything else is in `sheets.js`: which models go into each sheet, frame size, camera extent, pose, hidden parts, and colors. The fields are described at the top of the `SHEETS` list. The camera tilt (55°) and supersampling (4×) are constants at the top of `bake.js`.

## How frames map to the game

Frame `i` shows the unit facing the screen angle `i × 22.5°`, measured like the simulation's `facing`: 0 is right, and angles grow clockwise on screen, so frame 4 faces down. The model's yaw for each frame is corrected for the camera tilt, so the _projected_ front matches that angle. The game picks a frame with `directionFrame(facing)` in `apps/web/src/art/units3d/direction.ts`.

## Pose and colors

- **Sentinel.** The model is animated, but the game shows one still pose per direction: the first moment of `Idle_Shoot`, with the rifle raised. The model carries every weapon of its kit, and all but one are hidden. Its helmet and vest share one material, `Character_Main`, which is painted in a deep shade of the team color.
- **Headquarters.** The main container's material, `Blue`, is painted in the team color.
- **Harvester.** The rover has one textured material and no separate part for a team color, so the whole model is tinted toward the team color and stands on a team ring.
- **Rocks and crystals.** The rendered pixels are recolored: rocks to a grey-green stone and crystals to a muted green, to match the map's earlier look.
- Every figure gets a one-pixel dark outline. Units also get a ground shadow and, where set, a ring in the game's team color.

## Adding another sprite

1. Add the model under `models/`, with its source, license, and checksum in `models/README.md` and its checksum in `MODELS` in `sheets.js`.
2. Add it to a sheet in `sheets.js`, or add a new sheet.
3. For a unit or building, add an entry in `SHEETS` in `apps/web/src/art/units3d/index.ts` with `frame`, `displaySize`, `origin`, and `height`. For terrain, extend `TERRAIN_SHEET.frames` there.
4. Record the source and license in `ASSETS.md`.
