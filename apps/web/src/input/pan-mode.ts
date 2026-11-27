import { enterTargeting, registerTargeting } from "./targeting";

/**
 * Pan mode (#679): while it is on, a plain left drag on the battlefield pans
 * the camera, for players on a trackpad without a middle button. It is a
 * click-to-target mode like the others, so choosing it cancels building
 * placement, aiming, Attack move or Patrol, and choosing any of those turns
 * it off.
 */
let active = false;

export const panModeActive = (): boolean => active;

export function exitPanMode(): void {
  active = false;
}
registerTargeting("pan", exitPanMode);

/** Turns Pan mode on or off; returns whether it is now on. */
export function togglePanMode(): boolean {
  if (active) {
    active = false;
    return false;
  }
  enterTargeting("pan");
  active = true;
  return true;
}
