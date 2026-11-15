import type Phaser from "phaser";
import type { GameState } from "@bac/shared";
import { view } from "../game/session";
import { sound } from "../audio";
import { WORLD_TO_SCREEN as scale } from "./metrics";
import { PRESENTATION } from "../art/presentation";
export class EffectsRenderer {
  private nextSoundTick = 0;
  render(state: GameState, g: Phaser.GameObjects.Graphics): void {
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    // Shots from kinds whose presentation asks for a heavy tracer (tanks) are
    // drawn and heard larger. It is chosen per kind, so a balance change to a
    // unit's damage does not change how its shots look or sound.
    const heavyShooters = new Set(
      state.entities
        .filter((e) => PRESENTATION[e.kind].tracer === "heavy")
        .map((e) => e.id),
    );
    for (const event of state.events) {
      const age = state.tick - event.tick;
      const x = event.to.x * scale,
        y = event.to.y * scale;
      if (event.type === "airstrike-impact" && age < 12) {
        g.fillStyle(0xffcf72, (12 - age) / 16);
        g.fillCircle(x, y, reduced ? 13 : 8 + age);
      }
      const heavy = event.type === "shot" && heavyShooters.has(event.entityId);
      if (event.type === "shot" && age < (heavy ? 5 : 3)) {
        const fade = heavy ? (5 - age) / 5 : (3 - age) / 3;
        g.lineStyle(
          heavy ? 3.4 : 1.7,
          event.owner === 0 ? 0xe3f6cf : 0xffc89e,
          fade,
        );
        g.lineBetween(event.from.x * scale, event.from.y * scale, x, y);
        g.fillStyle(0xffe5aa, fade);
        g.fillCircle(x, y, heavy ? 7 : 3);
      }
      if (event.type === "destroyed" && age < 18 && !reduced) {
        g.fillStyle(age < 5 ? 0xffd095 : 0x27352d, (18 - age) / 22);
        g.fillCircle(x, y, 7 + age * 1.2);
      }
      if (
        event.tick >= this.nextSoundTick &&
        view.started &&
        !view.paused &&
        (event.type === "shot" ||
          event.type === "destroyed" ||
          event.type === "produced")
      )
        sound(
          event.type === "shot" && heavyShooters.has(event.entityId)
            ? "heavy-shot"
            : event.type,
        );
    }
    // step() has finished every tick before state.tick when rendering begins.
    this.nextSoundTick = state.tick;
  }
  reset(): void {
    this.nextSoundTick = 0;
  }
}
