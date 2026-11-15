import type Phaser from "phaser";
import type { EntityKind, GameState } from "@bac/shared";
import { PRESENTATION } from "../art/presentation";
import { view } from "../game/session";
import { sound } from "../audio";
import { WORLD_TO_SCREEN as scale } from "./metrics";

const SHOT_LIFETIME = 8;
const IMPACT_LIFETIME = 12;
const DESTRUCTION_LIFETIME = 24;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function lerp(from: number, to: number, progress: number): number {
  return from + (to - from) * progress;
}

export class EffectsRenderer {
  private nextSoundTick = 0;
  private entityKinds = new Map<number, EntityKind>();

  render(state: GameState, g: Phaser.GameObjects.Graphics): void {
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    for (const entity of state.entities) {
      this.entityKinds.set(entity.id, entity.kind);
    }
    for (const event of state.events) {
      const age = state.tick - event.tick;
      const x = event.to.x * scale,
        y = event.to.y * scale;
      const shooterKind =
        event.type === "shot"
          ? this.entityKinds.get(event.entityId)
          : undefined;
      const heavy =
        shooterKind !== undefined &&
        PRESENTATION[shooterKind]?.tracer === "heavy";
      if (event.type === "airstrike-impact" && age < 12) {
        g.fillStyle(0xffcf72, (12 - age) / 16);
        g.fillCircle(x, y, reduced ? 13 : 8 + age);
      }
      if (event.type === "shot") {
        if (age < SHOT_LIFETIME) {
          const progress = clamp(age / SHOT_LIFETIME, 0, 1),
            fromX = event.from.x * scale,
            fromY = event.from.y * scale,
            alpha = 1 - progress,
            beamColor = event.owner === 0 ? 0xe3f6cf : 0xffc89e;
          if (reduced) {
            g.lineStyle(heavy ? 3.4 : 2, beamColor, alpha);
            g.lineBetween(fromX, fromY, x, y);
            g.fillStyle(0xfff3c4, alpha);
            g.fillCircle(x, y, heavy ? 6 : 3);
          } else {
            const tailProgress = clamp(progress - 0.35, 0, 1),
              headX = lerp(fromX, x, progress),
              headY = lerp(fromY, y, progress),
              tailX = lerp(fromX, x, tailProgress),
              tailY = lerp(fromY, y, tailProgress);
            g.lineStyle(heavy ? 6 : 4, 0x18251b, alpha * 0.45);
            g.lineBetween(tailX, tailY, headX, headY);
            g.lineStyle(heavy ? 3.6 : 2.4, beamColor, alpha);
            g.lineBetween(tailX, tailY, headX, headY);
            g.fillStyle(0xfff3c4, alpha);
            g.fillCircle(headX, headY, heavy ? 5.5 : 3.5);
            if (age < 3) {
              g.fillStyle(0xffe5aa, (3 - age) / 4);
              g.fillCircle(fromX, fromY, (heavy ? 6 : 4) + (2 - age) * 2);
            }
          }
        }
        if (
          !reduced &&
          age >= SHOT_LIFETIME &&
          age < SHOT_LIFETIME + IMPACT_LIFETIME
        ) {
          const impactAge = age - SHOT_LIFETIME,
            impactAlpha = (IMPACT_LIFETIME - impactAge) / IMPACT_LIFETIME,
            impactRadius = (heavy ? 6 : 4) + impactAge * (heavy ? 2.2 : 1.8);
          g.lineStyle(heavy ? 2.2 : 1.5, 0xffd77d, impactAlpha * 0.8);
          g.strokeCircle(x, y, impactRadius);
          for (let particle = 0; particle < 4; particle++) {
            const angle =
                (event.entityId * 1.7 + particle * Math.PI * 0.5) %
                (Math.PI * 2),
              length = impactRadius * 0.75;
            g.lineBetween(
              x + Math.cos(angle) * impactRadius * 0.4,
              y + Math.sin(angle) * impactRadius * 0.4,
              x + Math.cos(angle) * length,
              y + Math.sin(angle) * length,
            );
          }
        }
      }
      if (event.type === "destroyed" && age < DESTRUCTION_LIFETIME) {
        const progress = age / DESTRUCTION_LIFETIME,
          alpha = 1 - progress;
        g.fillStyle(0xffd095, alpha * 0.85);
        g.fillCircle(x, y, reduced ? 14 : 7 + progress * 18);
        if (!reduced) {
          g.fillStyle(0x27352d, alpha * 0.7);
          g.fillCircle(x, y, 4 + progress * 10);
          for (let shard = 0; shard < 8; shard++) {
            const angle =
                (event.entityId * 0.9 + shard * Math.PI * 0.25) % (Math.PI * 2),
              distance = 6 + progress * 24,
              size = Math.max(1, 3 - progress * 2);
            g.fillCircle(
              x + Math.cos(angle) * distance,
              y + Math.sin(angle) * distance,
              size,
            );
          }
        }
      }
      if (
        event.tick >= this.nextSoundTick &&
        view.started &&
        !view.paused &&
        (event.type === "shot" ||
          event.type === "destroyed" ||
          event.type === "produced")
      )
        sound(event.type === "shot" && heavy ? "heavy-shot" : event.type);
    }
    // step() has finished every tick before state.tick when rendering begins.
    this.nextSoundTick = state.tick;
  }
  reset(): void {
    this.nextSoundTick = 0;
    this.entityKinds.clear();
  }
}
