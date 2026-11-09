import { performance } from "node:perf_hooks";
import { createGame, hashState, spawnEntity } from "@bac/simulation";
import { tileCenter } from "@bac/content";
import { advance } from "./index";
const state = createGame();
state.entities = state.entities.filter((e) => e.kind === "headquarters");
for (let i = 0; i < 200; i++)
  spawnEntity(
    state,
    "soldier",
    i % 2 === 0 ? 0 : 1,
    tileCenter(9 + (i % 20), 5 + Math.floor(i / 20)),
  );
const start = performance.now();
advance(state, 1000);
console.log(
  JSON.stringify(
    {
      unitsAtStart: 200,
      ticks: state.tick,
      elapsedMs: Math.round(performance.now() - start),
      unitsAtEnd: state.entities.length - 2,
      hash: hashState(state),
      node: process.version,
    },
    null,
    2,
  ),
);
