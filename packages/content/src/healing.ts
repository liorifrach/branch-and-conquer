import type { EntityKind } from "@bac/shared";

/**
 * A heal pulse released every time a healer fires its weapon, and on the same
 * rhythm while it has nothing to fight and allies around it are wounded.
 */
export interface HealProfile {
  /** Health restored to each healed unit. */
  amount: number;
  /** Pulse radius around the healer, in world units. */
  radius: number;
  /** At most this many units are healed per pulse, most wounded first. */
  maxTargets: number;
  /**
   * After being healed, a unit cannot be healed again for this many ticks,
   * so several healers do not stack on the same unit.
   */
  lockoutTicks: number;
}

/** Kinds that release heal pulses. Healers keep the combat behavior. */
export const HEALERS: Partial<Record<EntityKind, HealProfile>> = {
  medic: { amount: 12, radius: 3500, maxTargets: 5, lockoutTicks: 20 },
};
