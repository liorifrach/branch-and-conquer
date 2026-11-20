import { TICKS_PER_SECOND, type Production } from "@bac/shared";

/**
 * Estimated completion times for an ordered production queue.
 * A finished unit waiting for a spawn exit blocks later production indefinitely.
 */
export function productionQueueStatuses(items: readonly Production[]): string[] {
  let remainingTicks = 0;
  let exitBlocked = false;
  return items.map((item, index) => {
    if (exitBlocked) return "Waiting for exit";
    if (index === 0 && item.remaining === 0) {
      exitBlocked = true;
      return "Exit blocked";
    }
    remainingTicks += item.remaining;
    return `${Math.ceil(remainingTicks / TICKS_PER_SECOND)}s`;
  });
}
