import { createGame, submitCommand } from "@bac/simulation";
import type { GameState, PlayerCommand } from "@bac/shared";
import { sound } from "../audio";
export interface GameView {
  state: GameState;
  selected: number[];
  paused: boolean;
  started: boolean;
  attackMode: boolean;
  message: string;
}
export const view: GameView = {
  state: createGame(),
  selected: [],
  paused: false,
  started: false,
  attackMode: false,
  message: "Select your headquarters to produce units.",
};
export function issue(command: PlayerCommand): void {
  if (!view.started || view.paused || view.state.outcome !== "playing") return;
  const result = submitCommand(view.state, {
    ...command,
    playerId: 0,
    tick: view.state.tick,
  });
  if (!result.ok) view.message = result.reason;
  else {
    view.message = "Order acknowledged.";
    sound("order");
  }
}
