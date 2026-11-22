import { audible } from "../audio";
import { musicMode, updateMusic } from "../music";
import { CombatActivity } from "./combat-activity";
import { stopFiringSounds } from "./weapon-player";

/** Owns presentation lifecycle; callers supply the local player's observation. */
export class MatchAudio {
  private readonly combat = new CombatActivity();

  update(
    match: Parameters<typeof musicMode>[0],
    observation: {
      events: Parameters<CombatActivity["update"]>[0];
      tick: number;
    },
    now: number,
  ): void {
    const active =
      match.started &&
      !match.paused &&
      match.outcome === "playing" &&
      !document.hidden;
    const intensity = this.combat.update(
      observation.events,
      observation.tick,
      active,
      now,
    );
    if (!active || !audible("combat")) stopFiringSounds();
    updateMusic(musicMode(match), intensity);
  }

  reset(): void {
    this.combat.reset();
    stopFiringSounds();
    updateMusic("stopped");
  }
}
