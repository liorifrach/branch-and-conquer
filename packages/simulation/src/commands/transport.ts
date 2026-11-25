import type { CommandResult, GameCommand, GameState } from "@bac/shared";
import { setOrder } from "../orders";
import { canBoard, freeSeats, transportOf } from "../systems/passengers";

type BoardCommand = Extract<GameCommand, { type: "board" }>;

/**
 * Sending Sentinels aboard a Troop Transport (#392): the player's own living
 * Sentinels, a living transport of theirs, and no more Sentinels than it has
 * free seats. A seat is only taken on boarding, so when other Sentinels get
 * there first the late ones simply stay out.
 */
export function validateBoard(
  state: GameState,
  owner: number,
  ids: unknown,
  transportId: unknown,
): CommandResult {
  const transport = transportOf(state, owner, transportId);
  if (!transport) return { ok: false, reason: "Select your Troop Transport." };
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 200)
    return { ok: false, reason: "Select your Sentinels." };
  const seen = new Set<number>();
  for (const id of ids) {
    const unit = state.entities.find((e) => e.id === id && e.owner === owner);
    if (!unit || !canBoard(unit) || seen.has(unit.id))
      return { ok: false, reason: "Only Sentinels can board." };
    seen.add(unit.id);
  }
  if (freeSeats(transport) <= 0)
    return { ok: false, reason: "The Troop Transport is full." };
  return { ok: true };
}

export function applyBoard(state: GameState, command: BoardCommand): void {
  if (
    !validateBoard(
      state,
      command.playerId,
      command.entityIds,
      command.transportId,
    ).ok
  )
    return;
  for (const id of command.entityIds) {
    const unit = state.entities.find((e) => e.id === id)!;
    setOrder(unit, {
      type: "board-transport",
      transportId: command.transportId,
    });
  }
}
