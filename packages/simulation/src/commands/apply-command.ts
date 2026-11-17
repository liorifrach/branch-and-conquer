import {
  TILE,
  type Entity,
  type GameCommand,
  type GameState,
} from "@bac/shared";
import { DEFINITIONS, POPULATION_LIMIT, QUEUE_LIMIT } from "@bac/content";
import { escortTarget, headquarters } from "../entities";
import { setOrder } from "../orders";
import { nearestWalkable, walkable } from "../pathfinding";
import { applyRally } from "./rally";
import { productionRefund } from "../systems/production";
import { placeMine } from "../systems/mines";

import { scheduleAirstrike } from "../systems/airstrikes";
import { cancelBuilding, placeBuilding } from "../buildings/construction";
import { isUnit } from "../buildings/occupancy";
import { canTarget, isAirborne } from "../targeting";
import { startRepair } from "../buildings/repair";

export function applyCommand(state: GameState, command: GameCommand): void {
  if (command.type === "place-mine")
    return placeMine(state, command.playerId, command.sentinelId);
  if (command.type === "airstrike") return scheduleAirstrike(state, command);
  if (command.type === "set-rally") return applyRally(state, command);
  if (command.type === "build") return placeBuilding(state, command);
  if (command.type === "cancel-build") return cancelBuilding(state, command);
  if (command.type === "repair") return startRepair(state, command);
  if (command.type === "produce" || command.type === "cancel") {
    const hq = headquarters(state, command.playerId);
    if (!hq || hq.id !== command.headquartersId) return;
    if (command.type === "cancel") {
      const last = hq.queue.pop();
      if (last)
        state.players[command.playerId].credits += productionRefund(last);
      return;
    }
    const def = DEFINITIONS[command.kind];
    const population = state.entities.filter(
      (e) => e.owner === command.playerId && isUnit(e),
    ).length;
    if (
      state.players[command.playerId].credits < def.cost ||
      hq.queue.length >= QUEUE_LIMIT ||
      population + hq.queue.length >= POPULATION_LIMIT
    )
      return;
    state.players[command.playerId].credits -= def.cost;
    hq.queue.push({
      kind: command.kind,
      total: def.buildTicks,
      remaining: def.buildTicks,
    });
    return;
  }
  if (
    command.type === "escort" &&
    !escortTarget(state, command.playerId, command.targetId)
  )
    return;
  const entities = [...new Set(command.entityIds)]
    .map((id) => state.entities.find((e) => e.id === id))
    .filter(
      (e): e is Entity => !!e && e.owner === command.playerId && isUnit(e),
    );
  const columns = Math.ceil(Math.sqrt(entities.length));
  entities.forEach((entity, index) => {
    switch (command.type) {
      case "move":
      case "attack-move": {
        const destination = {
          x: Math.max(
            0,
            Math.min(
              state.map.width * TILE - 1,
              command.destination.x +
                ((index % columns) - (columns - 1) / 2) * 650,
            ),
          ),
          y: Math.max(
            0,
            Math.min(
              state.map.height * TILE - 1,
              command.destination.y +
                (Math.floor(index / columns) - (columns - 1) / 2) * 650,
            ),
          ),
        };
        // An aircraft may fly to any tile, so its goal is never moved.
        const goal =
          isAirborne(entity) ||
          walkable(
            state,
            Math.floor(destination.x / TILE),
            Math.floor(destination.y / TILE),
          )
            ? destination
            : nearestWalkable(state, destination);
        if (goal) setOrder(entity, { type: command.type, destination: goal });
        break;
      }
      case "stop":
        setOrder(entity, { type: "idle" });
        break;
      case "attack": {
        const target = state.entities.find((e) => e.id === command.targetId);
        if (
          DEFINITIONS[entity.kind].damage > 0 &&
          (!target || canTarget(entity, target))
        )
          setOrder(entity, { type: "attack", targetId: command.targetId });
        break;
      }
      case "escort":
        setOrder(entity, { type: "escort", targetId: command.targetId });
        break;
      case "harvest":
        if (DEFINITIONS[entity.kind].behavior === "harvest")
          setOrder(entity, { type: "harvest", depositId: command.depositId });
        break;
    }
  });
}
