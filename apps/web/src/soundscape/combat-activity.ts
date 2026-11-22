/** Presentation time only; never changes simulation or consumes hidden state. */
export const COMBAT_HOLD_MS = 6000;
export const COMBAT_RISE_MS = 900;
export const COMBAT_FALL_MS = 3000;

interface AudibleEvent {
  tick: number;
  type: string;
  tunnelId?: number;
}
const COMBAT_EVENTS = new Set([
  "shot",
  "intercept",
  "airstrike-impact",
  "strike-drone-impact",
  "drone-impact",
  "base-blast",
]);

export class CombatActivity {
  private tick: number | undefined;
  private time = 0;
  private holdUntil = 0;
  private level = 0;

  /** Events must come from observe(state, localPlayer), never authoritative state. */
  update(
    events: readonly AudibleEvent[],
    tick: number,
    active: boolean,
    now: number,
  ): number {
    if (
      !active ||
      this.tick === undefined ||
      tick < this.tick ||
      now < this.time
    ) {
      this.reset();
      this.tick = tick;
      this.time = now;
      return 0;
    }
    if (
      tick > this.tick &&
      events.some(
        (e) =>
          e.tick >= this.tick! &&
          e.tick < tick &&
          e.tunnelId === undefined &&
          COMBAT_EVENTS.has(e.type),
      )
    )
      this.holdUntil = now + COMBAT_HOLD_MS;
    const elapsed = now - this.time;
    // Integrate across the hold boundary so a long frame cannot sustain combat forever.
    const rising = Math.max(0, Math.min(now, this.holdUntil) - this.time);
    this.level = Math.min(1, this.level + rising / COMBAT_RISE_MS);
    this.level = Math.max(0, this.level - (elapsed - rising) / COMBAT_FALL_MS);
    this.tick = tick;
    this.time = now;
    return this.level;
  }

  reset(): void {
    this.tick = undefined;
    this.time = this.holdUntil = this.level = 0;
  }
}
