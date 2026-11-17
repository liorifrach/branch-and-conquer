import { TILE, type GameState } from "@bac/shared";
import { DEFINITIONS } from "@bac/content";
import { sound } from "../audio";
import {
  ALERT_TICKS,
  attackAlerts,
  type AttackAlert,
} from "../game/attack-alerts";
import { view } from "../game/session";
import { $ } from "./dom";

export class AttackAlertDisplay {
  private announced?: AttackAlert;
  private lastMap?: GameState["map"];
  private lastDrawnTick = -1;
  private readonly reduced = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  );
  private readonly status = $("attack-alert");

  draw(c: CanvasRenderingContext2D, state: GameState, scale: number): void {
    const active = attackAlerts.active(state.tick);
    if (state.map !== this.lastMap) {
      this.lastMap = state.map;
      this.lastDrawnTick = -1;
    }
    let incoming: AttackAlert | undefined;
    for (const alert of active) {
      // A minimap frame may cover multiple ticks. Announce a new loss first,
      // keeping every simultaneous raid visible at its own position.
      if (alert.tick >= this.lastDrawnTick && (!incoming?.lost || alert.lost))
        incoming = alert;
      const progress = (state.tick - alert.tick) / ALERT_TICKS;
      const x = alert.x * scale,
        y = alert.y * scale;
      const radius = this.reduced.matches
        ? 6
        : 5 + 3 * Math.sin(progress * Math.PI);
      c.save();
      c.globalAlpha = 1 - progress * 0.5;
      c.strokeStyle = alert.lost ? "#ff8e7a" : "#ffcf7d";
      c.lineWidth = 2;
      c.beginPath();
      c.arc(x, y, radius, 0, 2 * Math.PI);
      if (alert.lost) {
        c.moveTo(x - 2, y - 2);
        c.lineTo(x + 2, y + 2);
        c.moveTo(x + 2, y - 2);
        c.lineTo(x - 2, y + 2);
      }
      c.stroke();
      c.restore();
    }
    this.lastDrawnTick = state.tick;
    const latest =
      incoming ??
      (this.announced && active.includes(this.announced)
        ? this.announced
        : active.at(-1));
    if (latest === this.announced) return;
    this.announced = latest;
    if (!latest) {
      this.status.textContent = "";
      return;
    }
    const tile = [latest.x, latest.y].map((v) => Math.floor(v / TILE) + 1);
    this.status.textContent = `${DEFINITIONS[latest.kind].name} ${latest.lost ? "lost" : "under attack"} · ${tile.join(", ")}`;
    this.status.dataset.loss = String(latest.lost);
    if (incoming && view.started && !view.paused)
      sound(latest.lost ? "loss-alert" : "attack-alert");
  }
}
