import { isRestartFlashPending } from "./restart-flash";
import { isRestartNukePending } from "./restart-nuke";

/** Blocks re-arm or a second confirm while a restart cinematic runs. */
export function isRestartEffectPending(): boolean {
  return isRestartFlashPending() || isRestartNukePending();
}

/** Keeps MatchPanel from showing the pause banner while an effect runs. */
export function restartBannerSuppressed(): boolean {
  return isRestartEffectPending();
}
