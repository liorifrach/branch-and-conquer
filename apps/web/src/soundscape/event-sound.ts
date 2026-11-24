import type { BattleEvent, EntityKind } from "@bac/shared";
import { sound } from "../audio";
import { observedShooter } from "./weapon-profiles";
import { playFiringSound } from "./weapon-player";

/** Sound only the already observed surface event; never recover a hidden source. */
export function playObservedEventSound(
  event: BattleEvent,
  known: ReadonlyMap<number, EntityKind>,
): void {
  if (event.tunnelId !== undefined) return;
  switch (event.type) {
    case "shot":
    case "intercept":
    case "airstrike-intercepted":
      playFiringSound(observedShooter(event, known));
      break;
    case "destroyed":
    case "wreck-impact":
    case "strike-drone-impact":
      sound("destroyed");
      break;
    case "produced":
      sound("produced");
      break;
  }
}
