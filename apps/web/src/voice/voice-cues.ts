import { TILE, type EntityKind, type GameState, type Point } from "@bac/shared";
import { FOOTPRINT, isBuildingKind } from "@bac/content";
import type { FeedLine } from "../game/event-feed";
import type { VoiceLine } from "./announcer";

/**
 * The reason every simulation check gives when a purchase (unit, building,
 * research, airstrike, mine, repair) costs more than the player has.
 * `tests/unit/voice-cues.test.ts` checks each of them, so a reworded reason
 * fails a test instead of silently muting "Insufficient funds".
 */
export const CREDIT_SHORTFALL = "Not enough credits.";

/** A refused player action: "Insufficient funds" only for missing credits. */
export function cueForRejection(reason: string): VoiceLine | undefined {
  return reason === CREDIT_SHORTFALL ? "insufficient-funds" : undefined;
}

/**
 * An event-feed line. The feed already detects, from the player's own
 * observation, when one of their buildings finishes construction (#323);
 * repair never touches `construction`, so it never produces this line.
 */
export function cueForFeedLine(
  line: Pick<FeedLine, "kind">,
): VoiceLine | undefined {
  return line.kind === "building-finished"
    ? "construction-complete"
    : undefined;
}

interface Hit extends Point {
  kind: EntityKind;
}

const tileOf = (v: number) => Math.floor(v / TILE);

/** Whether a building of `kind` centred at `at` covers tile (x, y). */
function covers(kind: EntityKind, at: Point, x: number, y: number): boolean {
  if (!isBuildingKind(kind)) return false;
  const half = FOOTPRINT[kind];
  return (
    Math.abs(tileOf(at.x) - x) <= half && Math.abs(tileOf(at.y) - y) <= half
  );
}

/**
 * Turns one simulation tick into the player's voice cues: "Unit ready" for
 * their own units leaving production and "Our base is under attack!" for an
 * enemy hit on one of their buildings. It sees only what the player may know:
 * the observation of player 0 and the damage observer, which reports only
 * player 0's own pieces.
 */
export class VoiceCues {
  private hits: Hit[] = [];

  /** `DamageObserver.hit` for player 0, called during `step`. */
  hit(victim: Readonly<Hit>): void {
    if (isBuildingKind(victim.kind))
      this.hits.push({ kind: victim.kind, x: victim.x, y: victim.y });
  }

  /**
   * After `step`: the cues of the tick just stepped, at most one per line.
   * `seen` must be `observe(state, 0)`.
   */
  record(seen: Readonly<GameState>): VoiceLine[] {
    const hits = this.hits;
    this.hits = [];
    if (seen.outcome !== "playing") return [];
    const tick = seen.tick - 1;
    const cues: VoiceLine[] = [];
    const events = seen.events.filter((e) => e.tick === tick && e.owner === 0);
    // A player's own airstrike damages everything on its tiles, their own
    // buildings included. That is not an attack on the base.
    const ownStrikes = events
      .filter((e) => e.type === "airstrike-impact")
      .map((e) => ({ x: tileOf(e.from.x), y: tileOf(e.from.y) }));
    if (
      hits.some(
        (hit) =>
          !ownStrikes.some((tile) => covers(hit.kind, hit, tile.x, tile.y)),
      )
    )
      cues.push("base-under-attack");
    if (events.some((e) => e.type === "produced")) cues.push("unit-ready");
    return cues;
  }

  reset(): void {
    this.hits = [];
  }
}
