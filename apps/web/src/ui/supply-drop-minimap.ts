import type { GameState } from "@bac/shared";
import { SUPPLY_DROP, tileCenter } from "@bac/content";
import { SupplyDropAlert } from "./supply-drop-alert";

/**
 * The supply crate on the minimap: a ring for an announced landing and a
 * filled crate inside the capture ring once it has landed. Also keeps the
 * supply status line current, since both follow the same redraws.
 */
export class SupplyDropMinimap {
  private readonly alert = new SupplyDropAlert();

  draw(c: CanvasRenderingContext2D, state: GameState, scale: number): void {
    this.alert.update(state);
    const drop = state.supplyDrop;
    if (!drop) return;
    const centre = tileCenter(drop.tileX, drop.tileY);
    const x = centre.x * scale,
      y = centre.y * scale,
      radius = SUPPLY_DROP.radius * scale;
    c.save();
    c.lineWidth = 2;
    c.strokeStyle = "#0b1410";
    c.beginPath();
    c.arc(x, y, radius + 1, 0, 2 * Math.PI);
    c.stroke();
    c.strokeStyle = "#ffcf5a";
    c.beginPath();
    c.arc(x, y, radius, 0, 2 * Math.PI);
    c.stroke();
    c.fillStyle = "#ffcf5a";
    if (state.tick < drop.landTick) c.fillRect(x - 1, y - 1, 2, 2);
    else {
      c.fillRect(x - 2.5, y - 2.5, 5, 5);
      c.strokeStyle = "#3a2a12";
      c.lineWidth = 1;
      c.strokeRect(x - 2.5, y - 2.5, 5, 5);
    }
    c.restore();
  }
}
