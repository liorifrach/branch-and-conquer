import type Phaser from "phaser";
import {
  TERRAIN_BRIDGE,
  TERRAIN_LAKE,
  TERRAIN_MUD,
  type EntityKind,
  type GameState,
} from "@bac/shared";
import type { PreviousPosition } from "./sentinel-stride";
import { WORLD_TO_SCREEN as scale } from "./metrics";

/** Maximum number of active dust/water wake particles kept in memory. */
export const MAX_WAKES = 96;
/** Lifetime of each wake puff / foam chevron in simulation ticks. */
export const WAKE_LIFETIME = 18;

const DUST_VEHICLES = new Set<EntityKind>([
  "tank",
  "artillery",
  "bulldozer",
  "harvester",
  "heavy-harvester",
]);

export interface MovementWake {
  kind: "dust" | "water";
  /** World coordinates (1000 units per tile). */
  x: number;
  y: number;
  /** Movement heading in radians. */
  heading: number;
  tick: number;
  color: number;
}

/**
 * Purely cosmetic ground-vehicle dust trails and Gunboat water wakes rendered
 * on `groundMarks` beneath units and bridge decks.
 *
 * Fog-of-War & Live-Sight safe: only emits wakes for entities currently present
 * in `observed().entities` that were also observed on the immediately preceding
 * tick. Hidden, destroyed, or tunneled entities never emit wakes.
 */
export class WakeRenderer {
  private wakes: MovementWake[] = [];
  private lastTick = -1;
  private observedIds = new Set<number>();

  update(
    state: Pick<GameState, "tick" | "map" | "entities">,
    previousPositions: ReadonlyMap<number, PreviousPosition>,
    reduced = false,
  ): void {
    if (
      this.lastTick >= 0 &&
      (state.tick < this.lastTick || state.tick > this.lastTick + 40)
    ) {
      this.reset();
    }

    const currentIds = new Set<number>();
    for (const e of state.entities) {
      if (!e.tunnel && e.health > 0) currentIds.add(e.id);
    }

    if (!reduced && state.tick > this.lastTick) {
      const mapId = state.map.id ?? "verdant-divide";
      for (const e of state.entities) {
        if (e.tunnel || e.health <= 0) continue;
        // Require continuity in observed() so newly revealed or hidden units never leak a wake.
        if (!this.observedIds.has(e.id)) continue;

        const prev = previousPositions.get(e.id);
        if (!prev) continue;
        const dx = e.x - prev.x;
        const dy = e.y - prev.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 18) continue;

        // Throttle emission to every 3 ticks per entity (staggered by entity id)
        if ((state.tick + e.id) % 3 !== 0) continue;

        const tx = Math.floor(e.x / 1000);
        const ty = Math.floor(e.y / 1000);
        if (
          tx < 0 ||
          ty < 0 ||
          tx >= state.map.width ||
          ty >= state.map.height
        ) {
          continue;
        }
        const terrain = state.map.terrain[ty * state.map.width + tx];
        const heading = Math.atan2(dy, dx);

        if (e.kind === "gunboat" && terrain === TERRAIN_LAKE) {
          this.wakes.push({
            kind: "water",
            x: e.x - Math.cos(heading) * 320,
            y: e.y - Math.sin(heading) * 320,
            heading,
            tick: state.tick,
            color: 0xdff4fc,
          });
        } else if (DUST_VEHICLES.has(e.kind) && terrain !== TERRAIN_LAKE) {
          const dustColor =
            terrain === TERRAIN_MUD
              ? 0x4f4331
              : terrain === TERRAIN_BRIDGE
                ? 0x8f8c84
                : mapId === "alpine-spring"
                  ? 0xcbd5dc
                  : mapId === "copper-spring"
                    ? 0xb5956c
                    : 0x8c8264;
          this.wakes.push({
            kind: "dust",
            x: e.x - Math.cos(heading) * 280,
            y: e.y - Math.sin(heading) * 280,
            heading,
            tick: state.tick,
            color: dustColor,
          });
        }
      }
    }

    this.observedIds = currentIds;
    this.lastTick = state.tick;
    this.wakes = this.wakes
      .filter((w) => state.tick - w.tick < WAKE_LIFETIME)
      .slice(-MAX_WAKES);
  }

  render(
    state: Pick<GameState, "tick" | "map" | "entities">,
    previousPositions: ReadonlyMap<number, PreviousPosition>,
    ground: Phaser.GameObjects.Graphics,
    reduced = false,
  ): void {
    this.update(state, previousPositions, reduced);
    if (reduced) return;

    for (const w of this.wakes) {
      const age = state.tick - w.tick;
      if (age < 0 || age >= WAKE_LIFETIME) continue;
      const progress = age / WAKE_LIFETIME;
      const alpha = (1 - progress) * (w.kind === "water" ? 0.52 : 0.24);
      const x = w.x * scale;
      const y = w.y * scale;

      if (w.kind === "water") {
        // V-shaped stern foam chevron expanding behind the Gunboat
        const spread = 4 + progress * 11;
        const back = 5 + progress * 8;
        const cos = Math.cos(w.heading);
        const sin = Math.sin(w.heading);
        const perpX = -sin;
        const perpY = cos;
        const leftX = x - cos * back + perpX * spread;
        const leftY = y - sin * back + perpY * spread * 0.68;
        const rightX = x - cos * back - perpX * spread;
        const rightY = y - sin * back - perpY * spread * 0.68;
        ground.lineStyle(1.6, w.color, alpha);
        ground.lineBetween(x, y, leftX, leftY);
        ground.lineBetween(x, y, rightX, rightY);
      } else {
        // Subtle dual-tread earthen dust puff that never obscures units
        const r = 3.5 + progress * 5.5;
        ground.fillStyle(w.color, alpha);
        ground.fillEllipse(x, y + 3, r * 2, r * 1.25);
      }
    }
  }

  active(): readonly MovementWake[] {
    return this.wakes;
  }

  reset(): void {
    this.wakes = [];
    this.lastTick = -1;
    this.observedIds.clear();
  }
}
