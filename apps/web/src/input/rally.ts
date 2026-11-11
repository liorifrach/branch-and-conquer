import type { Entity, Point } from "@bac/shared";
import { headquarters } from "@bac/simulation";
import { view, issue } from "../game/session";

/** The player's headquarters, when it is the only thing selected. */
export function selectedHeadquarters(): Entity | undefined {
  const hq = headquarters(view.state, 0);
  return hq && view.selected.length === 1 && view.selected[0] === hq.id
    ? hq
    : undefined;
}

/**
 * Moves the selected headquarters' rally point.
 * Returns undefined when no headquarters is selected, otherwise whether the command was accepted.
 */
export function rallySelectedHeadquarters(
  destination: Point,
): boolean | undefined {
  const hq = selectedHeadquarters();
  if (!hq) return undefined;
  const accepted = issue({
    type: "set-rally",
    headquartersId: hq.id,
    destination,
  });
  if (accepted) view.message = "Rally point set.";
  return accepted;
}
