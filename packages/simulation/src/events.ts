import type {
  BattleEvent,
  Entity,
  EntityKind,
  GameState,
  Point,
} from "@bac/shared";
import { point } from "./geometry";

export function event(
  state: GameState,
  detail:
    | Exclude<BattleEvent["type"], "delivered">
    | { type: "delivered"; amount: number; receiverKind: EntityKind },
  entity: Entity,
  to: Point,
): void {
  state.events.push({
    tick: state.tick,
    ...(typeof detail === "string" ? { type: detail } : detail),
    entityId: entity.id,
    from: point(entity),
    to: point(to),
    owner: entity.owner,
  });
}
