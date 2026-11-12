# Asset attribution

- Entity sprites, battlefield texture, crystal artwork, UI marks, and generated audio: original project code, MIT license. No Command & Conquer/Red Alert assets are used.
- Sentinel sprite sheets (`apps/web/src/art/units3d/soldier-*.png`): rendered by `tools/sprite-baker` from a 3D model that a course contributor generated with Spline AI 3D Generation (https://app.spline.design/generate) from their own text prompt, then recolored per team by the tool. Contributed under this project's MIT license. Spline's Terms of Service (https://spline.design/terms) state that users retain ownership of content they create; they do not address AI-generated output specifically. The 46 MB source `.glb` is not stored in the repository.
- three.js (development tool only, not shipped with the game): MIT license, https://github.com/mrdoob/three.js
- Barlow and Barlow Condensed: Jeremy Tribby and contributors, SIL Open Font License 1.1. Bundled through `@fontsource/barlow` and `@fontsource/barlow-condensed`; license texts are included in the public `licenses/` directory and production build. https://github.com/jpt/barlow
- Phaser: MIT license, https://github.com/phaserjs/phaser

All runtime assets are generated locally or bundled in the production build. Add a source and license here for new third-party assets.
