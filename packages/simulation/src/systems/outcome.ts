import type { GameState } from "@bac/shared";
import { domainOf } from "@bac/content";
import { isGroundUnit } from "../buildings/occupancy";
import { headquarters } from "../entities";
import { event } from "../events";
import { startCrash } from "./crashes";
import { survivedAllWaves } from "./survival";
export function resolveOutcome(state: GameState): void {
  const destroyed = state.entities.filter((e) => e.health <= 0);
  for (const entity of destroyed) {
    state.players[entity.owner].lost++;
    event(state, "destroyed", entity, entity);
    startCrash(state, entity);
  }
  state.entities = state.entities.filter((e) => e.health > 0);
  // A destroyed wall can open a shorter route for units already detouring.
  if (destroyed.some((entity) => entity.kind === "wall"))
    for (const entity of state.entities)
      if (
        entity.path.length > 0 &&
        isGroundUnit(entity) &&
        domainOf(entity.kind) === "ground"
      ) {
        entity.path = [];
        entity.pathGoal = "";
      }
  const blue = !!headquarters(state, 0),
    red = !!headquarters(state, 1);
  if (!blue || !red) {
    state.outcome = blue ? "blue" : red ? "red" : "draw";
    state.commands = [];
  } else if (survivedAllWaves(state)) {
    state.outcome = "blue";
    state.commands = [];
  }
}
