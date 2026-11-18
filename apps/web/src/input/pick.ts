import type { Entity, Point } from "@bac/shared";
import { PRESENTATION } from "../art/presentation";
import { clickDistance } from "../art/units3d";
import { onBarrel } from "../rendering/buildings";

/**
 * The entity a click at `point` (simulation units) lands on, if any. The
 * nearest entity wins; standing figures are measured along their body. An
 * entity counts as hit inside its presentation hit radius, on its drawn
 * barrel, or where `onSprite` reports a visible pixel, so a click on a
 * building's tall upper body or its gun hits it, while a closer unit in front
 * of it still wins.
 */
export function pickAt(
  entities: readonly Entity[],
  point: Point,
  onSprite: (entity: Entity) => boolean = () => false,
): Entity | undefined {
  const reach = (e: Entity) => clickDistance(e, point);
  return [...entities]
    .filter((e) => !e.tunnel)
    .sort((a, b) => reach(a) - reach(b))
    .find(
      (e) =>
        reach(e) < PRESENTATION[e.kind].hitRadius ||
        onBarrel(e, point) ||
        onSprite(e),
    );
}
