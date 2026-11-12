# Architecture

Use this map of the codebase to plan changes and identify the systems your PR needs to integrate with.

## Responsibilities and imports

| Package       | Owns                                                                          | Imports                           |
| ------------- | ----------------------------------------------------------------------------- | --------------------------------- |
| `shared`      | Serializable state, entity, command, and behavior types                       | No workspace packages             |
| `content`     | Unit definitions, balance constants, map layout, and content validation       | `shared`                          |
| `simulation`  | Commands, pathfinding, harvesting, production, combat, and outcomes           | `shared`, `content`               |
| `computer-ai` | Opponent decisions using legal player commands                                | `shared`, `content`, `simulation` |
| `testing`     | Headless scenarios and benchmark workloads                                    | Game packages; no browser         |
| `apps/web`    | Phaser rendering, browser input, camera, selection, sound, and HTML interface | Game packages                     |

The simulation does not call the renderer or opponent strategy. The browser and headless runner request opponent commands, submit them, and advance the simulation explicitly.

Each package separates its responsibilities into focused modules. Simulation commands, systems, initialization, and serialization have their own files. Browser lifecycle, input, camera, renderers, UI panels, artwork, and styles have separate directories. Unit definitions and map layouts are also separate files. See [working together](collaboration.md) for the source map and how to coordinate parallel changes.

## Simulation boundary

| Function                                 | Contract                                                               |
| ---------------------------------------- | ---------------------------------------------------------------------- |
| `createGame(seed)`                       | Creates a fresh match state.                                           |
| `submitCommand(state, input)`            | Validates and queues a command; returns success or a rejection reason. |
| `step(state)`                            | Mutates the authoritative state by one tick while the match is active. |
| `serialize(state)` / `restore(snapshot)` | Round-trip trusted engine-generated state.                             |
| `hashState(state)`                       | Produces a state hash for deterministic scenario comparison.           |

Commands identify the player and execution tick. Movement and combat orders identify the selected entities and destination or target. The simulation validates ownership, costs, capacity, and command shape. Same-tick production requests reserve pending costs so repeated input cannot overspend.

Snapshots include paths, queues, cooldowns, and pending commands. Replay compatibility is defined for the same engine and content version. `restore` is an internal trusted-snapshot boundary, not a validated file-upload API.

## Tick and state model

A tick is 50 ms: the simulation runs at 20 ticks per second. Updates apply queued commands in submission order, process production, update mobile entities in stable entity order, remove destroyed entities, and check the outcome. A unit killed earlier in a tick does not fire later in that tick.

Positions use 1,000 integer units per tile. Rendering interpolates simulation positions; animation timing, camera state, sound, and selection do not affect authoritative outcomes. A fixed map provides reproducible starting conditions. The seed also controls terrain artwork; the current gameplay rules do not need random outcomes.

Keep authoritative state as serializable data. Interfaces, composition, and focused inheritance can organize behavior without putting renderer objects or unsaved class state into the match.

## Current gameplay

Both sides begin with a headquarters, one harvester, three Sentinels, and 360 credits. Harvesters collect crystals, carry up to 100, and return them automatically. Headquarters accepts deliveries and produces units. Its queue holds five units, and each side can have 60 mobile units. Newly produced Sentinels gather at their headquarters flag in ranks of three. They use distinct reachable destinations, including when earlier recruits are still on their way. A completed unit waits if production exits are blocked. Canceling production refunds its unbuilt fraction.

Sentinels engage nearby enemies while holding position, pursue an explicit attack target, and engage enemies during attack move. Ordinary movement suppresses automatic combat. Harvesters have no weapon. The computer uses the same commands, costs, and unit rules as the player.

Destroying the opposing headquarters ends the match. If both headquarters are removed in the same tick, the result is a draw.

## Navigation

The 40×28 map uses deterministic breadth-first shortest paths on a uniform-cost grid. Rocks and headquarters footprints block movement. Mobile units use circular occupancy, deterministic sidesteps, and periodic rerouting around occupied tiles. Group orders spread destinations.

This implementation has limits worth considering when proposing navigation work: it has no formation planner, routes can be inefficient in dense traffic, and an open tile in a disconnected area can remain unreachable until the order is replaced or stopped. Move and attack-move orders aimed at rock or a building footprint resolve to a nearby open tile and complete there. Establish a reproducible scenario before treating a particular interaction as a confirmed defect.

## Browser graphics support

The battlefield requires WebGL. Renderer startup acquires the context that Phaser will use and selects `Phaser.WEBGL` explicitly; there is no Canvas fallback. Null, rejected or already-lost contexts show an accessible support message with a full-page Retry before match controls, UI timers, the minimap loop or development observations are installed. The existing Phaser handling of context loss during a running match is unchanged. Headless verification uses software WebGL, while the unavailable-device scenarios deliberately disable or reject context creation. Canvas feature parity is outside the supported platform contract.

## Content and presentation

Unit definitions are the source of names, descriptions, costs, production times, categories, and behavior selection. Production buttons, availability validation, and controls use that catalog. Commands check attack/harvest capabilities instead of a particular unit name. `systems/units.ts` dispatches the existing combat, harvesting, and stationary behaviors; new mechanics can introduce new systems or change these contracts.

Artwork metadata lives in `apps/web/src/art/presentation.ts`: each entity has its drawing function, texture/display size, selection/hit radius, and UI symbol. A new entity still needs a typed kind, definition, presentation, and meaningful interaction tests. This is an ordinary TypeScript design, not a fixed plugin API.

The build emits `build-info.json` and displays its source commit in the Field manual. Diagnostic command history is bounded and belongs to the browser; it does not change simulation state or determinism.

## Evolving the systems

You can introduce new mechanics, split responsibilities, replace algorithms, and change shared interfaces. Coordinate changes with affected contributors and update consumers and regression coverage in the same PR. Document a new architectural decision under `docs/decisions/` when it changes how other contributors should build on the system.

For authoritative behavior, add headless scenarios. For presentation and input, validate the browser flow and inspect the game. See [testing](testing.md) and [contributing](../CONTRIBUTING.md).
