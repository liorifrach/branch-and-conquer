import type {
  CommandResult,
  Entity,
  GameCommand,
  GameState,
  PlayerId,
} from "@bac/shared";
import { advanceMoveOrder, setOrder } from "../orders";
import { canObserve } from "../observation";
import { isCapturable } from "./capture";
import { move } from "./movement";

/**
 * An Engineer (#142) is unarmed: it walks where it is sent and never picks
 * a target, so a move and an attack-move are the same to it.
 */
export function updateEngineer(state: GameState, entity: Entity): void {
  if (entity.order.type !== "move" && entity.order.type !== "attack-move")
    return;
  const result = move(state, entity, entity.order.destination, {
    settleInCrowd: true,
  });
  if (result === "arrived" || result === "unreachable")
    advanceMoveOrder(entity);
}

/** The player's own living Engineers on the surface among `ids`. */
function engineersOf(
  state: Readonly<GameState>,
  owner: PlayerId,
  ids: readonly unknown[],
): Entity[] {
  const wanted = new Set(ids);
  return state.entities.filter(
    (e) =>
      wanted.has(e.id) &&
      e.owner === owner &&
      e.kind === "engineer" &&
      e.health > 0 &&
      !e.tunnel,
  );
}

/**
 * Whether `owner` may send Engineers among `entityIds` to capture building
 * `buildingId` (#142): an enemy building it can see now, completed, and
 * capturable (not a headquarters or a tunnel entrance). Its health is
 * checked again on arrival, so a healthy building may be chosen. Other
 * units in the selection are ignored; they take their own order.
 */
export function validateCapture(
  state: Readonly<GameState>,
  owner: PlayerId,
  entityIds: unknown,
  buildingId: unknown,
): CommandResult {
  if (
    !Array.isArray(entityIds) ||
    entityIds.length < 1 ||
    entityIds.length > 200 ||
    entityIds.some((id) => !Number.isSafeInteger(id))
  )
    return { ok: false, reason: "Select your Engineers." };
  if (!engineersOf(state, owner, entityIds).length)
    return { ok: false, reason: "Select your Engineers." };
  const building = state.entities.find((e) => e.id === buildingId);
  if (
    !building ||
    building.owner === owner ||
    !canObserve(state, owner, building)
  )
    return { ok: false, reason: "Choose an enemy building you can see." };
  if (building.kind === "headquarters")
    return { ok: false, reason: "The headquarters cannot be captured." };
  if (!isCapturable(building))
    return { ok: false, reason: "This cannot be captured." };
  if (building.construction > 0)
    return { ok: false, reason: "It is still being built." };
  return { ok: true };
}

export function applyCapture(
  state: GameState,
  command: Extract<GameCommand, { type: "capture" }>,
): void {
  if (
    !validateCapture(
      state,
      command.playerId,
      command.entityIds,
      command.buildingId,
    ).ok
  )
    return;
  for (const engineer of engineersOf(
    state,
    command.playerId,
    command.entityIds,
  ))
    setOrder(engineer, { type: "capture", buildingId: command.buildingId });
}
