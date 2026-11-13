import type { GameState, PlayerId } from "@bac/shared";
import { AIRSTRIKE_COST, DEFINITIONS, MINE_COST } from "@bac/content";

export function availableCredits(state: GameState, owner: PlayerId): number {
  let credits = state.players[owner].credits;
  for (const command of state.commands) {
    if (command.playerId !== owner) continue;
    if (command.type === "place-mine") credits -= MINE_COST;
    if (command.type === "airstrike") credits -= AIRSTRIKE_COST;
    if (command.type === "produce") credits -= DEFINITIONS[command.kind].cost;
  }
  return credits;
}
