import { TICKS_PER_SECOND, type PlayerId, type SupplyDrop } from "@bac/shared";
import { SUPPLY_DROP } from "@bac/content";

export type SupplyDropOutcome =
  | { kind: "captured"; owner: PlayerId; tick: number }
  | { kind: "expired"; tick: number };

/** How long the result of a crate stays in the status line. */
export const OUTCOME_TICKS = 5 * TICKS_PER_SECOND;

/**
 * Presentation state: how the last crate ended. The simulation clears the
 * record on capture and on expiry, so the match loop compares the crate
 * before and after every tick. A crate cleared before its lifetime ended was
 * captured, and the cleared record still names the side that held it.
 */
export class SupplyDropOutcomes {
  private outcome: SupplyDropOutcome | null = null;

  /** Call after each tick with the crate as it was before that tick. */
  observe(before: SupplyDrop | null, after: SupplyDrop | null, tick: number) {
    if (!before || after) return;
    const processed = tick - 1;
    if (processed >= before.landTick + SUPPLY_DROP.lifetimeTicks)
      this.outcome = { kind: "expired", tick };
    else if (before.holder !== null)
      this.outcome = { kind: "captured", owner: before.holder, tick };
  }

  /** The result to show at `tick`, while it is recent. */
  active(tick: number): SupplyDropOutcome | null {
    const outcome = this.outcome;
    if (!outcome || tick < outcome.tick || tick - outcome.tick >= OUTCOME_TICKS)
      return null;
    return outcome;
  }

  reset(): void {
    this.outcome = null;
  }
}

export const supplyDropOutcomes = new SupplyDropOutcomes();
