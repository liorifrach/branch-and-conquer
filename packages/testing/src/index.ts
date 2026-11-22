import { SkirmishOpponent } from "@bac/computer-ai";
import { step, submitCommand } from "@bac/simulation";
import type { GameState, PlayerId } from "@bac/shared";

/**
 * Runs `ticks` ticks, letting the computer opponent command `opponents`.
 * `tick` runs one tick; scenarios staged with full sight pass
 * `stepSeeingExplored` (see explore.ts).
 */
export function advance(
  state: GameState,
  ticks: number,
  opponents: PlayerId[] = [],
  tick: (state: GameState) => void = step,
): void {
  const ai = new SkirmishOpponent();
  for (let i = 0; i < ticks && state.outcome === "playing"; i++) {
    for (const playerId of opponents)
      for (const command of ai.commands(state, playerId))
        submitCommand(state, command);
    tick(state);
  }
}
