import type Phaser from "phaser";
import type { EntityKind, GameState } from "@bac/shared";
import { view } from "../game/session";
import { sound } from "../audio";
import { PRESENTATION } from "../art/presentation";
import { WORLD_TO_SCREEN as scale } from "./metrics";
import { muzzle } from "./buildings";
export class EffectsRenderer {
  private nextSoundTick = 0;
  /**
   * Every shooter's kind seen this match. A shot stays on screen for several
   * ticks, so its effect must not depend on the shooter still being alive.
   * Entity ids are never reused within a match.
   */
  private readonly kinds = new Map<number, EntityKind>();
  render(state: GameState, g: Phaser.GameObjects.Graphics): void {
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    for (const e of state.entities) this.kinds.set(e.id, e.kind);
    for (const event of state.events) {
      const age = state.tick - event.tick;
      const x = event.to.x * scale,
        y = event.to.y * scale;
      if (event.type === "airstrike-impact" && age < 12) {
        g.fillStyle(0xffcf72, (12 - age) / 16);
        g.fillCircle(x, y, reduced ? 13 : 8 + age);
      }
      const shooter = this.kinds.get(event.entityId);
      const heavy =
        event.type === "shot" &&
        shooter !== undefined &&
        PRESENTATION[shooter].tracer === "heavy";
      if (heavy && age < 8) {
        // A slow, heavy shot: a thick team-tinted trail with a bright core
        // that lingers, and a larger hit, so it reads apart from rifle fire.
        // The trail leaves from the end of the drawn barrel, when there is one.
        const start = muzzle(
          shooter,
          event.from.x * scale,
          event.from.y * scale,
          Math.atan2(event.to.y - event.from.y, event.to.x - event.from.x),
        ) ?? { x: event.from.x * scale, y: event.from.y * scale };
        const fade = (8 - age) / 8,
          fromX = start.x,
          fromY = start.y;
        g.lineStyle(4, event.owner === 0 ? 0x9fdcf7 : 0xf7a48f, 0.5 * fade);
        g.lineBetween(fromX, fromY, x, y);
        g.lineStyle(1.5, 0xfffbe8, fade);
        g.lineBetween(fromX, fromY, x, y);
        g.fillStyle(0xffe5aa, fade);
        g.fillCircle(x, y, reduced ? 5 : 3 + (8 - age) * 0.6);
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
      if (event.type === "heal" && age < 10) {
        const fade = (10 - age) / 10;
        g.lineStyle(1.5, 0x8dffb0, fade * 0.8);
        g.strokeCircle(x, y, reduced ? 9 : 5 + age * 0.8);
        g.fillStyle(0x8dffb0, fade);
        g.fillRect(x - 3, y - 1 - (reduced ? 0 : age), 6, 2);
        g.fillRect(x - 1, y - 3 - (reduced ? 0 : age), 2, 6);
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
    this.kinds.clear();
  }
}
