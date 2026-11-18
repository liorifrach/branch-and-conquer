import type { BattlefieldCamera } from "../camera/BattlefieldCamera";
import { view } from "../game/session";

/** Shown when a jump to headquarters leaves a view the player can return to. */
export const RETURN_HINT = "Press B to return to your previous view.";

/** H and the Headquarters button: centre on headquarters, remembering the view left. */
export function jumpToHeadquarters(camera: BattlefieldCamera): void {
  if (camera.jumpToHeadquarters()) view.message = RETURN_HINT;
}

/** B: return to the view left by the last jump to headquarters (#130). */
export function returnToPreviousView(camera: BattlefieldCamera): void {
  view.message = camera.returnToSavedView()
    ? "Returned to your previous view."
    : "No view to return to. H or the Headquarters button saves one.";
}
