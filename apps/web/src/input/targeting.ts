/**
 * Click-to-target actions (airstrike aiming, building placement, future
 * abilities) are mutually exclusive: entering one cancels every other, so
 * the most recently chosen action is the only one a battlefield click can
 * trigger. Each action registers how to cancel itself.
 */
const cancels = new Map<string, () => void>();

export function registerTargeting(mode: string, cancel: () => void): void {
  cancels.set(mode, cancel);
}

/** Cancels every targeting mode except `mode`, which is about to start. */
export function enterTargeting(mode: string): void {
  for (const [other, cancel] of cancels) if (other !== mode) cancel();
}
