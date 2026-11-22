import type { GameState, PlayerId } from "@bac/shared";
import {
  AIRSTRIKE_COST,
  DEFINITIONS,
  MINE_COST,
  TRENCH_COST,
  UPGRADES,
  isHarvester,
  repairCost,
  tunnelCost,
  tunnelRoute,
} from "@bac/content";
import { productionPrice } from "../production-price";

export function availableCredits(state: GameState, owner: PlayerId): number {
  let credits = state.players[owner].credits;
  // Pending harvest orders are priced in submission order: the k-th one
  // follows k earlier ones, so it reserves the price of the next unit.
  let pendingHarvests = 0;
  for (const command of state.commands) {
    if (command.playerId !== owner) continue;
    if (command.type === "build-tunnel")
      credits -= tunnelCost(tunnelRoute(command.start, command.end));
    if (command.type === "place-mine") credits -= MINE_COST;
    if (command.type === "dig-trench") credits -= TRENCH_COST;
    if (command.type === "airstrike") credits -= AIRSTRIKE_COST;
    if (command.type === "research") credits -= UPGRADES[command.upgrade].cost;
    if (command.type === "produce") {
      credits -= productionPrice(state, owner, command.kind, pendingHarvests);
      if (isHarvester(command.kind)) pendingHarvests++;
    }
    if (command.type === "build")
      credits -= DEFINITIONS[command.buildingKind].cost;
    if (command.type === "repair") {
      const building = state.entities.find((e) => e.id === command.buildingId);
      if (building)
        credits -= repairCost(
          building.kind,
          building.maxHealth - building.health,
        );
    }
  }
  return credits;
}
