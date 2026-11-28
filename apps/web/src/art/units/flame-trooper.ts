import type { Context } from "../drawing";
import { drawSoldier } from "./soldier";

export function drawFlameTrooper(c: Context, accent: string): void {
  drawSoldier(c, accent, false);
  c.fillStyle = "#673324";
  c.fillRect(12, 21, 12, 17);
  c.fillStyle = "#f69b46";
  c.fillRect(14, 23, 8, 13);
  c.fillStyle = "#2a363b";
  c.fillRect(37, 26, 20, 7);
  c.fillStyle = "#ef7431";
  c.fillRect(53, 27, 5, 5);
}
