import { SkirmishOpponent } from "@bac/computer-ai";
import { step, submitCommand } from "@bac/simulation";
import type { GameState, PlayerId } from "@bac/shared";

export function advance(
  state: GameState,
  ticks: number,
  opponents: PlayerId[] = [],
): void {
  const ai = new SkirmishOpponent();
  for (let i = 0; i < ticks && state.outcome === "playing"; i++) {
    for (const playerId of opponents)
      for (const command of ai.commands(state, playerId))
        submitCommand(state, command);
    step(state);
  }
}
