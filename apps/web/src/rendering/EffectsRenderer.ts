import type Phaser from "phaser";
import type { GameState } from "@bac/shared";
import { view } from "../game/session";
import { sound } from "../audio";
import { PRESENTATION } from "../art/presentation";
import { WORLD_TO_SCREEN as scale } from "./metrics";
export class EffectsRenderer {
  private nextSoundTick = 0;
  render(state: GameState, g: Phaser.GameObjects.Graphics): void {
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const kinds = new Map(state.entities.map((e) => [e.id, e.kind]));
    for (const event of state.events) {
      const age = state.tick - event.tick;
      const x = event.to.x * scale,
        y = event.to.y * scale;
      if (event.type === "airstrike-impact" && age < 12) {
        g.fillStyle(0xffcf72, (12 - age) / 16);
        g.fillCircle(x, y, reduced ? 13 : 8 + age);
      }
      const shooter = kinds.get(event.entityId);
      const heavy =
        event.type === "shot" &&
        shooter !== undefined &&
        PRESENTATION[shooter].tracer === "heavy";
      if (heavy && age < 8) {
        // A slow, heavy shot: a thick team-tinted trail with a bright core
        // that lingers, and a larger hit, so it reads apart from rifle fire.
        const fade = (8 - age) / 8,
          fromX = event.from.x * scale,
          fromY = event.from.y * scale;
        g.lineStyle(4, event.owner === 0 ? 0x9fdcf7 : 0xf7a48f, 0.5 * fade);
        g.lineBetween(fromX, fromY, x, y);
        g.lineStyle(1.5, 0xfffbe8, fade);
        g.lineBetween(fromX, fromY, x, y);
        g.fillStyle(0xffe5aa, fade);
        g.fillCircle(x, y, 3 + (8 - age) * 0.6);
      } else if (event.type === "shot" && age < 3) {
        g.lineStyle(
          1.7,
          event.owner === 0 ? 0xe3f6cf : 0xffc89e,
          (3 - age) / 3,
        );
        g.lineBetween(event.from.x * scale, event.from.y * scale, x, y);
        g.fillStyle(0xffe5aa, (3 - age) / 3);
        g.fillCircle(x, y, 3);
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
        sound(event.type);
    }
    // step() has finished every tick before state.tick when rendering begins.
    this.nextSoundTick = state.tick;
  }
  reset(): void {
    this.nextSoundTick = 0;
  }
}
