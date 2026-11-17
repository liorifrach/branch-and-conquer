import {
  TILE,
  TICKS_PER_SECOND,
  type EntityKind,
  type Point,
} from "@bac/shared";

interface Victim extends Point {
  kind: EntityKind;
  health: number;
}

export interface AttackAlert extends Point {
  kind: EntityKind;
  lost: boolean;
  tick: number;
}

export const ALERT_TICKS = 4 * TICKS_PER_SECOND;
const NEARBY = 3 * TILE;

/** Victim-only presentation state. Active incidents expire in simulation time. */
export class AttackAlerts {
  private readonly incidents: AttackAlert[] = [];

  active(tick: number): readonly AttackAlert[] {
    while (
      this.incidents.length &&
      tick - this.incidents[0]!.tick >= ALERT_TICKS
    )
      this.incidents.shift();
    return this.incidents;
  }

  record(victim: Readonly<Victim>, tick: number): void {
    this.active(tick);
    const nearby = this.incidents.findIndex(
      (alert) => Math.hypot(alert.x - victim.x, alert.y - victim.y) <= NEARBY,
    );
    const lost = victim.health <= 0;
    if (nearby >= 0) {
      // Escalate the first nearby loss immediately, then let its cue finish.
      if (!lost || this.incidents[nearby]!.lost) return;
      this.incidents.splice(nearby, 1);
    }
    this.incidents.push({
      x: victim.x,
      y: victim.y,
      kind: victim.kind,
      lost,
      tick,
    });
  }

  reset(): void {
    this.incidents.length = 0;
  }
}

export const attackAlerts = new AttackAlerts();
