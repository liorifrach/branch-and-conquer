import type { BattleEvent, Entity, GameState, Point } from "@bac/shared";
import { point } from "./geometry";

export function event(
  state: GameState,
  type: BattleEvent["type"],
  entity: Entity,
  to: Point,
): void {
  state.events.push({
    tick: state.tick,
    type,
    entityId: entity.id,
    from: point(entity),
    to: point(to),
    owner: entity.owner,
    ...(entity.tunnel ? { tunnelId: entity.tunnel.id } : {}),
  });
}
