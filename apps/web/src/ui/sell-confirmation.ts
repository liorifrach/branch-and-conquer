import { TICKS_PER_SECOND } from "@bac/shared";
import type { SellSummary } from "@bac/simulation";

/**
 * Asks for a second, deliberate click before a costly sale (#776): selling
 * more than one entity, or anything that throws away Harvester cargo. Selling
 * one entity without cargo stays a single click, as it was (#119).
 *
 * The first click arms the button for the exact sale it showed; the second
 * sells only if the live sale is still that one. Browser presentation state
 * only: it never touches the match, a snapshot or a replay.
 */
export function sellNeedsConfirmation(summary: SellSummary): boolean {
  return summary.ids.length > 1 || summary.cargoLost > 0;
}

/** How long an armed Sell waits for its confirming click, in match time. */
export const SELL_CONFIRM_TICKS = 5 * TICKS_PER_SECOND;

interface ArmedSale {
  /** Sorted, so the same entities in another order are the same sale. */
  readonly ids: readonly number[];
  readonly refund: number;
  readonly cargoLost: number;
  /** The selection the sale was shown for. */
  readonly selection: string;
  readonly tick: number;
}

const selectionKey = (selection: readonly number[]) =>
  [...selection].sort((a, b) => a - b).join(",");

/** What one click on Sell should do. */
export type SellClick = "sell" | "arm" | "ignore";

export class SellConfirmation {
  private armed: ArmedSale | null = null;

  get isArmed(): boolean {
    return this.armed !== null;
  }

  /**
   * Decides a click on Sell from the live summary. `repeat` is the second
   * click of a double-click, which belongs to the first gesture and must
   * never confirm.
   */
  click(
    summary: SellSummary,
    tick: number,
    selection: readonly number[],
    repeat = false,
  ): SellClick {
    if (!summary.ids.length) {
      this.disarm();
      return "ignore";
    }
    if (!sellNeedsConfirmation(summary)) {
      this.disarm();
      return "sell";
    }
    if (this.armed && repeat) return "ignore";
    if (this.matches(summary, tick, selection)) {
      this.disarm();
      return "sell";
    }
    // Not armed yet, or the sale changed since it was shown (another
    // selection, a unit died, damage changed the refund): show the new sale
    // and ask again instead of selling something the player did not see.
    this.armed = {
      ids: [...summary.ids].sort((a, b) => a - b),
      refund: summary.refund,
      cargoLost: summary.cargoLost,
      selection: selectionKey(selection),
      tick,
    };
    return "arm";
  }

  /**
   * Drops an arming the player has moved away from: another selection, the
   * match paused or ended, or the confirm window ran out. Returns whether it
   * disarmed, so the caller can refresh the button.
   */
  expire(tick: number, selection: readonly number[], active: boolean): boolean {
    const armed = this.armed;
    if (!armed) return false;
    if (
      active &&
      armed.selection === selectionKey(selection) &&
      tick >= armed.tick &&
      tick - armed.tick <= SELL_CONFIRM_TICKS
    )
      return false;
    this.disarm();
    return true;
  }

  disarm(): void {
    this.armed = null;
  }

  private matches(
    summary: SellSummary,
    tick: number,
    selection: readonly number[],
  ): boolean {
    const armed = this.armed;
    if (!armed) return false;
    const ids = [...summary.ids].sort((a, b) => a - b);
    return (
      armed.selection === selectionKey(selection) &&
      tick >= armed.tick &&
      tick - armed.tick <= SELL_CONFIRM_TICKS &&
      armed.refund === summary.refund &&
      armed.cargoLost === summary.cargoLost &&
      armed.ids.length === ids.length &&
      armed.ids.every((id, i) => id === ids[i])
    );
  }
}
