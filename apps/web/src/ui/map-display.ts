import { mapName } from "@bac/content";
import { DEFAULT_MAP_ID, type Battlefield } from "@bac/shared";
import { $ } from "./dom";

export function updateMapDisplay(map: Battlefield): void {
  const title = mapName(map.id ?? DEFAULT_MAP_ID);
  $("operation-map-name").textContent = title;
  $("battlefield-map-name").textContent = title;
  $("battlefield-map-details").textContent =
    `${map.width} × ${map.height} · FOG OF WAR`;
}
