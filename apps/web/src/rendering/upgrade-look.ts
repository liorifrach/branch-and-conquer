import type {
  EntityKind,
  GameState,
  PlayerId,
  UpgradeKind,
} from "@bac/shared";

export interface VisualUpgrade {
  readonly upgrade: UpgradeKind;
  readonly label: string;
}

/**
 * Data-driven mapping from unit kind to the completed research that changes
 * its 3D battlefield look, shot tracer, and portrait. Add new entries here as
 * additional unit weapon upgrades land.
 */
const VISUAL_UPGRADE_RULES: Partial<Record<EntityKind, VisualUpgrade>> = {
  soldier: { upgrade: "sentinel-weapons", label: "Upgraded (+3)" },
  "shielded-sentinel": {
    upgrade: "sentinel-weapons",
    label: "Upgraded (+3)",
  },
};

/**
 * Returns the active visual upgrade for `(kind, owner)` at `atTick` (defaults
 * to `state.tick`), or `null` if the research has not been purchased, is still
 * in progress, or is hidden from the observer (e.g. enemy research in active
 * play / active replay via `observe()`).
 *
 * Uses the exact same completion rule as `researchComplete`: `atTick >= completedAt`.
 */
export function visualUpgradeFor(
  state: Readonly<GameState>,
  kind: EntityKind,
  owner: PlayerId,
  atTick = state.tick,
): VisualUpgrade | null {
  const rule = VISUAL_UPGRADE_RULES[kind];
  if (!rule) return null;
  const completedAt = state.players[owner].upgrades[rule.upgrade];
  if (completedAt === undefined || atTick < completedAt) return null;
  return rule;
}
