# Branch & Conquer — UI Design System

This document is the single source of truth for Branch & Conquer's approved visual language, layout proportions, reusable UI components, and quality gates. Every contributor and coding agent making direct or indirect UI changes (including new units, buildings, abilities, upgrades, resources, or game modes) must follow these standards.

## 1. Core Principles

- **Compact, scroll-free RTS ergonomics:** At standard desktop resolutions (`1366×768` and `1920×1080`), the Start Screen and the in-game Command Panel (`.sidebar`) must fit completely without vertical scrolling (`scrollHeight <= clientHeight`). Do not hide layout problems with `overflow: hidden` alone or uniform downscaling; design compact proportions.
- **No action lists under Headquarters:** Selecting Headquarters displays structure status (portrait, integrity, summary) only. `.order-actions` must remain hidden when only HQ is selected.
- **Single home per action (no duplication):** All base-wide actions belong in their centralized command tab (`Infantry`, `Vehicles`, `Support`, `Buildings`, `Abilities`, `Upgrades`) — never duplicated in `.order-actions`.
- **Uniform visual identity:** Start Screen, Top Bar, Command Panel, Minimap Dock, and dialogs share the same military olive-charcoal armor surfaces, condensed display typography, and lime/gold tactical accents.
- **Preserve gameplay & accessibility:** UI refactors must keep simulation rules, costs, cooldowns, hotkeys, keyboard focus visibility (`:focus-visible`), and ARIA labels/descriptions intact.

## 2. Design Tokens (`apps/web/src/styles/base.css`)

Prefer existing CSS custom properties from `:root` in `apps/web/src/styles/base.css` over ad-hoc colors or dimensions:

| Token                | Value     | Usage                                              |
| :------------------- | :-------- | :------------------------------------------------- |
| `--surface-base`     | `#101815` | Page backdrop                                      |
| `--surface-panel`    | `#17211c` | Primary HUD panel surface                          |
| `--surface-card`     | `#1e241d` | Elevated cards and command tiles                   |
| `--surface-recessed` | `#0c100d` | Telemetry pods, recessed tracks, and inner wells   |
| `--border-panel`     | `#4a5546` | Primary armored panel borders                      |
| `--border-subtle`    | `#364334` | Hairline dividers and recessed frames              |
| `--accent`           | `#c1d990` | Focus outlines and secondary highlights            |
| `--accent-active`    | `#6cf536` | Active tab glow, hover border, primary CTA         |
| `--gold-cost`        | `#f7d665` | Credit values, unit costs, objective accents       |
| `--danger-border`    | `#8a3a2e` | Emergency / destructive actions (e.g., Base Blast) |
| `--danger-accent`    | `#ff7a5c` | Armed/hovered danger state                         |
| `--topbar-height`    | `48px`    | Standard desktop top bar height                    |
| `--radius-sm`        | `3px`     | Compact buttons, badges, queue rows                |
| `--radius-md`        | `4px`     | Cards, command tiles, telemetry pods               |

## 3. Typography

- **Display / Numbers (`--font-display`):** `"Barlow Condensed", Arial, sans-serif` — used for the game wordmark, section headers, selection titles, tile labels, credit/unit/clock readouts, and primary CTAs.
- **Body / Controls (`--font-body`):** `"Barlow", Arial, sans-serif` — used for descriptions, tooltips, settings, and secondary buttons.
- **Numeric stability:** Always apply `font-variant-numeric: tabular-nums` on dynamic counters (credits, income, unit cap, match clock, health, queue timers).

## 4. Layout Regions & Proportions

### Top Bar (`.topbar`, `apps/web/src/styles/header.css`)

- **Height:** `48px` fixed desktop height.
- **Hierarchy (left to right):**
  1. Compact brand lockup (`topbarBrand()` from `apps/web/src/ui/brand-logo.ts` — `30×30` crest + single-line `BRANCH & CONQUER`).
  2. Compact operation badge (`.operation`: mode / map name).
  3. Contextual control hint (`#control-hint`, hidden when dismissed).
  4. Unified recessed telemetry pod (`.topbar-telemetry`): Credits + income rate, Unit population (`#population`), Match clock (`#match-time`), and Survival wave indicator when active.
  5. Streamlined utility actions (`.top-actions`): uniform `28px`-high `white-space: nowrap` buttons (`Idle Harvesters`, `Terrain`, `?`, `♪`, `Pause`).

### Start Screen (`#start-screen`, `apps/web/src/ui/main-menu.ts`)

- Two-column desktop card (`.start-card-wide`, `width: min(820px, 92vw)`):
  - Full brand lockup (`startScreenBrand()`) + `Take the field.` header.
  - **Left column (Selected Battlefield):** Single real in-game map preview (or live procedural `<canvas>` for Random Map), feature tag, concise summary, and prominent `Change map` button opening the dedicated `<dialog id="map-select-dialog">` modal (or fixed-map notice in Naval Warfare). Random Map seed controls appear directly below the preview when selected.
  - **Right column (Match Setup):** Conditional `Continue saved match` banner, 3 compact Game Mode radio cards (`Skirmish`, `Survival`, `Naval Warfare`), Difficulty segmented control with real AI behavior descriptions (locked with explanation in `Survival`), live configuration summary, and a single dynamic primary CTA (`Start skirmish ↗` / `Start survival ↗` / `Start naval warfare ↗`).
  - **Secondary utility footer:** `Learn to play` (Tutorial) alongside `Settings`, `How to play`, `Almanac`, and `Full screen`.
- Fits without scrolling at `1366×768` and `1920×1080`; very small viewports may scroll rather than clipping controls.

### Command Panel (`.sidebar`, `apps/web/src/styles/command-panel.css`)

- **Width:** `308px` default (`336px` at `min-height: 900px`, `260px` at `max-width: 1100px`).
- **Selection Card (`.selection-panel`):** Horizontal `.selection-hero` layout (`76px`/`84px`/`56px` portrait on the left; title, integrity/shield bar, and order summary on the right). Unit-specific `.order-actions` appear only for applicable units/buildings and are hidden when only HQ is selected.
- **Command Tabs (`.production-groups`):**
  - 6-column horizontal icon tab bar (`Infantry`, `Vehicles`, `Support`, `Buildings`, `Abilities`, `Upgrades`), switching the visible grid in place. (Selecting a Port switches to the `Ships` tab.)
  - Every tab body uses the exact same 3-column `.production-group-grid` of square `.production-button` cards (`92px` default, `102px` at `>=900px` height, `74px` at `<=899px` height).
  - Never apply `grid-column: 1 / -1` to buttons inside `.production-group-grid`; full-width button rules must be scoped strictly to `.order-actions`.
- **Production Queue (`#queue`):** Single-row `.queue-item` entries containing queue index, `22×22` `.queue-thumb` portrait, name, inline progress bar, ETA, and `[✕]` cancel button.
- **Minimap Dock (`.minimap-panel`):** Sticky bottom dock allocating ~85% width to `#minimap` alongside a compact vertical icon column (`.camera-controls`, `34px` default / `30px` at `<=899px` height) preserving `#zoom-out → #zoom-level → #zoom-in → #fit-map` tab order. Do not alter Fog of War logic in `Minimap.ts`.

## 5. Unit Portraits, Icons & Interaction States

- **Portraits:** Every unit and constructible building must have a dedicated `128×128` 3D hero portrait in `tools/sprite-baker/sheets.js` (`portraits` sheet, rendered via `drawPortrait` in `apps/web/src/art/portraits.ts`) or a dedicated 3D sprite sheet fallback.
- **Abilities & Upgrades:** Every non-unit command card inside `Abilities` or `Upgrades` must include crisp multi-tone tactical SVG artwork inside `.unit-symbol` matching the scale and drop-shadow of unit portraits.
- **Card structure:** Every `.production-button` contains:
  1. Optional top-right `<kbd class="unit-hotkey">` or inside-corner badge (`top: 3px; right: 3px`, never negative offsets that clip under `overflow: hidden`).
  2. `.unit-symbol` visual (`<canvas>` or `<svg>`).
  3. `<strong>` 1–2 line title over a bottom dark gradient scrim.
  4. `.unit-meta` footer bar (cost/stock on left, build/charge time on right).
- **States:**
  - Hover / focus-visible: `#6cf536` lime border glow (or `#ff7a5c` crimson for danger actions).
  - Active targeting / placement: `.active` class + `aria-pressed="true"`.
  - Unaffordable: `.no-credits` tinted cost (`#f28e72`), disabled with `title` and `aria-description` explaining why, plus detail line in `#production-detail`.

## 6. Reusable Components

Before creating new markup or CSS, reuse these existing building blocks:

- `apps/web/src/ui/brand-logo.ts` — `topbarBrand()`, `startScreenBrand()`.
- `apps/web/src/ui/production-buttons.ts` — `.production-group`, `.production-group-toggle`, `.production-group-grid`, `.production-button`.
- `apps/web/src/art/portraits.ts` — `drawPortrait()` (auto-fitted canvas portraits shared by Selection, Production, Queue, and Almanac).
- `apps/web/src/ui/settings-dialog.ts` — `.setting-row`, `.setting-choices`, `openPausingDialog()`.
- `apps/web/src/styles/header.css` — `.topbar-telemetry`, `.small-button`, `.icon-button`.

If a genuinely new component is required, build it using the tokens in `apps/web/src/styles/base.css` and document it here.

## 7. UI Quality Gate

### Automated Checks (run via `pnpm check` & Playwright)

- `tests/unit/ui-standards.test.ts` — verifies unit category coverage, portrait asset coverage, absence of duplicate HQ action IDs in `.order-actions`, and presence of core CSS design tokens.
- `tests/browser/ui-standards.spec.ts` — verifies across `1366×768` and `1920×1080` that the Start Screen and Command Panel fit without scrolling, the top bar stays `<= 52px` without button wrapping, HQ selection hides `.order-actions`, and every command tab renders uniform square cards with artwork.

### Human Visual Review (required on UI-impacting PRs)

Automated checks cannot judge aesthetics or game feel. Every PR affecting the UI must include:

- `1366×768` and `1920×1080` screenshots showing the changed UI states.
- Visual inspection of portrait legibility, contrast, alignment, and absence of clipping.
- Quick manual browser playtest verifying mouse clicks, keyboard `Tab`/`Shift+Tab` focus visibility, and responsive behavior.
