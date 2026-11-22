import type { BattlefieldId } from "@bac/shared";
import { ALPINE_HEADQUARTERS, createAlpineSpring } from "./alpine-spring";
import { createTidalReach } from "./tidal-reach";
import { createCopperSpring } from "./copper-spring";
import { createBattlefield } from "./verdant-divide";

export const DEFAULT_BATTLEFIELD: BattlefieldId = "verdant-divide";

export const BATTLEFIELDS = {
  "tidal-reach": {
    name: "Tidal Reach",
    create: createTidalReach,
    headquarters: [
      [15, 24],
      [56, 23],
    ],
    rally: [
      [17, 24],
      [54, 23],
    ],
  },
  "verdant-divide": {
    name: "Verdant Divide",
    create: createBattlefield,
    headquarters: [
      [8, 37],
      [63, 10],
    ],
    rally: [
      [12, 36],
      [59, 11],
    ],
  },
  "copper-spring": {
    name: "Copper Spring",
    create: createCopperSpring,
    headquarters: [
      [5, 13],
      [34, 14],
    ],
    rally: [
      [9, 12],
      [30, 15],
    ],
  },
  "alpine-spring": {
    name: "Alpine Spring",
    create: createAlpineSpring,
    headquarters: ALPINE_HEADQUARTERS,
    rally: [
      [10, 20],
      [29, 7],
    ],
  },
} as const satisfies Record<BattlefieldId, unknown>;

export function isBattlefieldId(value: string): value is BattlefieldId {
  return Object.hasOwn(BATTLEFIELDS, value);
}
