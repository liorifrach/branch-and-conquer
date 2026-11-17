import type { Entity } from "@bac/shared";
import { tileOf } from "../buildings/occupancy";

/** Preserve the front-strip spawn order. Check the rest of each ring only if the entire front is blocked. */
export function* productionExitTiles(hq: Entity) {
  const { tileX, tileY } = tileOf(hq);
  const forward = hq.owner === 0 ? 1 : -1;
  for (let ring = 2; ring <= 4; ring++) {
    for (let dy = -ring; dy <= ring; dy++) {
      yield { tileX: tileX + forward * ring, tileY: tileY + dy };
    }
  }

  for (let ring = 2; ring <= 4; ring++) {
    // Alternate north and south from front to rear; the side rows own the rear corners.
    for (let dx = ring - 1; dx >= -ring; dx--) {
      yield { tileX: tileX + forward * dx, tileY: tileY - ring };
      yield { tileX: tileX + forward * dx, tileY: tileY + ring };
    }
    for (let dy = 1 - ring; dy < ring; dy++) {
      yield { tileX: tileX - forward * ring, tileY: tileY + dy };
    }
  }
}
