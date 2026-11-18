import { AIRSTRIKE_DAMAGE, DEFINITIONS, MINE_DAMAGE } from "@bac/content";
import type { EntityKind } from "@bac/shared";

export function pieceStats(kind: EntityKind) {
  const def = DEFINITIONS[kind];
  const stats = [
    { label: "Health", value: String(def.health) },
    {
      label: "Damage per hit",
      value: def.damage > 0 ? String(def.damage) : "No attack",
    },
  ];
  if (kind === "headquarters")
    stats.push({ label: "Airstrike damage", value: String(AIRSTRIKE_DAMAGE) });
  if (kind === "soldier")
    stats.push({ label: "Mine damage", value: String(MINE_DAMAGE) });
  return stats;
}

export function pieceStatsText(kind: EntityKind): string {
  return pieceStats(kind)
    .map(
      (stat) =>
        `${stat.label === "Health" ? "Max health" : stat.label}: ${stat.value}`,
    )
    .join(" · ");
}
