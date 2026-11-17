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
    const lost = victim.health <= 0;
    let replace = -1;
    for (const [index, alert] of this.incidents.entries()) {
      if (Math.hypot(alert.x - victim.x, alert.y - victim.y) > NEARBY) continue;
      // If two fronts meet, an existing loss at either front already covers
      // this position. Otherwise upgrade one of the nearby warnings.
      if (!lost || alert.lost) return;
      replace = index;
    }
    if (replace >= 0) this.incidents.splice(replace, 1);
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
