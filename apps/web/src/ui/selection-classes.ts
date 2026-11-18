import type { Entity } from "@bac/shared";
import { ARMOR_LABELS, DEFINITIONS, WEAPON_LABELS } from "@bac/content";
import { isUnit } from "@bac/simulation";
import { $ } from "./dom";

/** Weapon and armor class of the selected unit, shown below its damage. */
export function classesStat(): string {
  return `<div id="selection-classes" class="selection-health selection-classes" hidden><span>CLASS</span><span id="classes-value">—</span></div>`;
}

/**
 * Shows the weapon and armor class of exactly one selected own armed unit,
 * e.g. "Rifle · Light armor", alongside the DAMAGE row. The damage value
 * stays the unscaled shot: the class decides how much of it each target takes.
 */
export function updateClassesStat(selected: Entity[]): void {
  const [unit] = selected;
  const def =
    selected.length === 1 && unit && unit.owner === 0 && isUnit(unit)
      ? DEFINITIONS[unit.kind]
      : undefined;
  const stat = $("selection-classes");
  stat.hidden = !def?.weapon;
  if (!def?.weapon) return;
  const text = `${WEAPON_LABELS[def.weapon]} · ${ARMOR_LABELS[def.armor]} armor`;
  const value = $("classes-value");
  if (value.textContent !== text) value.textContent = text;
}
