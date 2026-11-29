import {
  isRestartFlashPending,
  restartBannerSuppressed as flashBannerSuppressed,
} from "./restart-flash";
import { isRestartNukePending } from "./restart-nuke";

/** Blocks re-arm or a second confirm while a restart cinematic runs. */
export function isRestartEffectPending(): boolean {
  return isRestartFlashPending() || isRestartNukePending();
}

/** Extends #717 banner suppression while the nuke cinematic runs (#757). */
export function restartBannerSuppressed(): boolean {
  return flashBannerSuppressed() || isRestartNukePending();
}
