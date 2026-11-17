import type { EntityKind, Layer } from "@bac/shared";
import { DEFINITIONS } from "@bac/content";

const ALL_LAYERS: readonly Layer[] = ["ground", "air"];

/** The layer an entity kind occupies. Everything is on the ground unless its definition says otherwise. */
export function layerOf(kind: EntityKind): Layer {
  return DEFINITIONS[kind].layer ?? "ground";
}

/** True for entities that fly, so ground terrain, structures and ground traffic do not affect them. */
export function isAirborne(entity: { kind: EntityKind }): boolean {
  return layerOf(entity.kind) === "air";
}

/**
 * The single rule for whether an attacker's weapon can hit a target. Combat
 * units, defenses and attack orders all ask this, so ground-only or air-capable
 * weapons are declared in a definition instead of inferred from a kind check.
 */
export function canTarget(
  attacker: { kind: EntityKind },
  target: { kind: EntityKind },
): boolean {
  const targets = DEFINITIONS[attacker.kind].targets ?? ALL_LAYERS;
  return targets.includes(layerOf(target.kind));
}
