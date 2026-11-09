import { TICKS_PER_SECOND, type Point } from "@bac/shared";
import { step, submitCommand } from "@bac/simulation";
import { SkirmishOpponent } from "@bac/computer-ai";
import { view } from "./session";
import { recordCommand } from "../diagnostics";
export class MatchLoop {
  private accumulator = 0;
  private readonly opponent = new SkirmishOpponent();
  previousPositions = new Map<number, Point>();
  get interpolation(): number {
    return view.paused ? 1 : this.accumulator / (1000 / TICKS_PER_SECOND);
  }
  advance(delta: number): boolean {
    if (view.started && !view.paused && view.state.outcome === "playing") {
      if (document.hidden) {
        this.accumulator = 0;
        return false;
      }
      this.accumulator += Math.min(delta, 250);
      while (this.accumulator >= 1000 / TICKS_PER_SECOND) {
        this.previousPositions = new Map(
          view.state.entities.map((e) => [e.id, { x: e.x, y: e.y }]),
        );
        for (const command of this.opponent.commands(view.state, 1)) {
          if (submitCommand(view.state, command).ok) recordCommand(command);
        }
        step(view.state);
        this.accumulator -= 1000 / TICKS_PER_SECOND;
      }
    }
    return true;
  }
  reset(): void {
    this.accumulator = 0;
    this.previousPositions.clear();
  }
}
