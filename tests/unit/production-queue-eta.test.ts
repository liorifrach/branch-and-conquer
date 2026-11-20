import { describe, expect, it } from "vitest";
import type { Production } from "../../packages/shared/src/index";
import { TICKS_PER_SECOND } from "../../packages/shared/src/index";
import { productionQueueStatuses } from "../../apps/web/src/ui/production-queue-eta";

const queue = (...times: number[]): Production[] =>
  times.map((remaining, id) => ({
    id: id + 1,
    kind: id === 1 ? "tank" : "soldier",
    remaining,
    total: id === 1 ? 20 * TICKS_PER_SECOND : 10 * TICKS_PER_SECOND,
  }));

describe("production queue estimates", () => {
  it("shows cumulative estimates for different unit durations", () => {
    expect(
      productionQueueStatuses(
        queue(8 * TICKS_PER_SECOND, 20 * TICKS_PER_SECOND, 10 * TICKS_PER_SECOND),
      ),
    ).toEqual(["8s", "28s", "38s"]);
  });

  it("rounds up incomplete seconds without underestimating", () => {
    expect(productionQueueStatuses(queue(1, TICKS_PER_SECOND + 1))).toEqual([
      "1s",
      "2s",
    ]);
  });

  it("responds to progress, pause, cancellation, reordering and match restart from the provided queue", () => {
    const items = queue(80, 400, 200);
    const before = productionQueueStatuses(items);
    expect(productionQueueStatuses(items)).toEqual(before); // paused: unchanged state
    expect(
      productionQueueStatuses([
        { ...items[0]!, remaining: 60 },
        ...items.slice(1),
      ]),
    ).toEqual([
      `${Math.ceil(60 / TICKS_PER_SECOND)}s`,
      `${Math.ceil(460 / TICKS_PER_SECOND)}s`,
      `${Math.ceil(660 / TICKS_PER_SECOND)}s`,
    ]);
    expect(productionQueueStatuses([items[0]!, items[2]!])).toEqual([
      `${Math.ceil(80 / TICKS_PER_SECOND)}s`,
      `${Math.ceil(280 / TICKS_PER_SECOND)}s`,
    ]);
    expect(productionQueueStatuses([items[1]!, items[0]!])).toEqual([
      `${Math.ceil(400 / TICKS_PER_SECOND)}s`,
      `${Math.ceil(480 / TICKS_PER_SECOND)}s`,
    ]);
    expect(productionQueueStatuses([])).toEqual([]);
    expect(productionQueueStatuses(queue(100))).toEqual([
      `${Math.ceil(100 / TICKS_PER_SECOND)}s`,
    ]);
  });

  it("does not promise completion when the first unit is waiting for a free exit", () => {
    expect(productionQueueStatuses(queue(0, 400, 200))).toEqual([
      "Exit blocked",
      "Waiting for exit",
      "Waiting for exit",
    ]);
    expect(productionQueueStatuses(queue(1, 400))).toEqual([
      "1s",
      `${Math.ceil(401 / TICKS_PER_SECOND)}s`,
    ]);
  });
});
