import { describe, expect, it } from "vitest";
import type { SellSummary } from "../../packages/simulation/src";
import {
  SELL_CONFIRM_TICKS,
  SellConfirmation,
  sellNeedsConfirmation,
} from "../../apps/web/src/ui/sell-confirmation";

const sale = (
  ids: number[],
  refund = 45 * ids.length,
  cargoLost = 0,
): SellSummary => ({ ids, refund, cargoLost });

describe("which sales need a confirm (#776)", () => {
  it("keeps a single sale without cargo one click", () => {
    expect(sellNeedsConfirmation(sale([4]))).toBe(false);
  });

  it("asks for more than one entity", () => {
    expect(sellNeedsConfirmation(sale([4, 5]))).toBe(true);
  });

  it("asks when Harvester cargo would be lost, even for one entity", () => {
    expect(sellNeedsConfirmation(sale([2], 110, 30))).toBe(true);
  });

  it("asks nothing when nothing is sellable", () => {
    expect(sellNeedsConfirmation(sale([], 0))).toBe(false);
  });
});

describe("arming and confirming a sale (#776)", () => {
  it("sells a single cheap sale on the first click", () => {
    const confirm = new SellConfirmation();
    expect(confirm.click(sale([4]), 100, [4])).toBe("sell");
    expect(confirm.isArmed).toBe(false);
  });

  it("arms on the first click and sells on the second", () => {
    const confirm = new SellConfirmation();
    expect(confirm.click(sale([4, 5]), 100, [4, 5])).toBe("arm");
    expect(confirm.isArmed).toBe(true);
    expect(confirm.click(sale([4, 5]), 110, [4, 5])).toBe("sell");
    expect(confirm.isArmed).toBe(false);
  });

  it("treats the same entities in another order as the same sale", () => {
    const confirm = new SellConfirmation();
    confirm.click(sale([5, 4]), 100, [5, 4]);
    expect(confirm.click(sale([4, 5]), 101, [4, 5])).toBe("sell");
  });

  it("never confirms with the second click of a double-click", () => {
    const confirm = new SellConfirmation();
    expect(confirm.click(sale([4, 5]), 100, [4, 5])).toBe("arm");
    expect(confirm.click(sale([4, 5]), 100, [4, 5], true)).toBe("ignore");
    expect(confirm.isArmed).toBe(true);
  });

  it("re-arms instead of selling when the selection grew", () => {
    const confirm = new SellConfirmation();
    confirm.click(sale([4, 5]), 100, [4, 5]);
    // A box select added a third Sentinel before the second click.
    expect(confirm.click(sale([4, 5, 6]), 105, [4, 5, 6])).toBe("arm");
    expect(confirm.click(sale([4, 5, 6]), 106, [4, 5, 6])).toBe("sell");
  });

  it("re-arms when a unit died or damage changed the refund", () => {
    const died = new SellConfirmation();
    died.click(sale([4, 5]), 100, [4, 5]);
    expect(died.click(sale([4]), 105, [4, 5])).toBe("sell"); // one left: no cargo
    const damaged = new SellConfirmation();
    damaged.click(sale([4, 5], 90), 100, [4, 5]);
    expect(damaged.click(sale([4, 5], 70), 105, [4, 5])).toBe("arm");
  });

  it("re-arms when the lost cargo changed", () => {
    const confirm = new SellConfirmation();
    confirm.click(sale([2], 110, 10), 100, [2]);
    expect(confirm.click(sale([2], 110, 25), 105, [2])).toBe("arm");
  });

  it("asks again once the confirm window has run out", () => {
    const confirm = new SellConfirmation();
    confirm.click(sale([4, 5]), 100, [4, 5]);
    expect(
      confirm.click(sale([4, 5]), 100 + SELL_CONFIRM_TICKS + 1, [4, 5]),
    ).toBe("arm");
  });
});

describe("dropping an arming the player moved away from (#776)", () => {
  const armed = () => {
    const confirm = new SellConfirmation();
    confirm.click(sale([4, 5]), 100, [4, 5]);
    return confirm;
  };

  it("keeps it while the same selection waits in a running match", () => {
    const confirm = armed();
    expect(confirm.expire(100 + SELL_CONFIRM_TICKS, [5, 4], true)).toBe(false);
    expect(confirm.isArmed).toBe(true);
  });

  it("drops it when the selection changes", () => {
    const confirm = armed();
    expect(confirm.expire(101, [4], true)).toBe(true);
    expect(confirm.isArmed).toBe(false);
  });

  it("drops it when the match is paused or over", () => {
    const confirm = armed();
    expect(confirm.expire(101, [4, 5], false)).toBe(true);
    expect(confirm.isArmed).toBe(false);
  });

  it("drops it after the confirm window", () => {
    const confirm = armed();
    expect(confirm.expire(100 + SELL_CONFIRM_TICKS + 1, [4, 5], true)).toBe(
      true,
    );
  });

  it("drops it when a new match restarted the clock", () => {
    const confirm = armed();
    expect(confirm.expire(5, [4, 5], true)).toBe(true);
  });
});
