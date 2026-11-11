import {
  TILE,
  type CommandResult,
  type GameCommand,
  type GameState,
  type Point,
} from "@bac/shared";
import { headquarters } from "../entities";
import { walkable } from "../pathfinding";

type RallyCommand = Extract<GameCommand, { type: "set-rally" }>;

function walkablePoint(state: GameState, p: Point): boolean {
  return walkable(state, Math.floor(p.x / TILE), Math.floor(p.y / TILE));
}

/** Rally points must be integer world positions on a walkable tile. */
export function validateRally(
  state: GameState,
  c: Record<string, unknown>,
): CommandResult {
  const hq = state.entities.find((e) => e.id === c.headquartersId);
  if (!hq || hq.owner !== c.playerId || hq.kind !== "headquarters")
    return { ok: false, reason: "Select your headquarters." };
  const p = c.destination as Point | undefined;
  if (
    !p ||
    typeof p !== "object" ||
    !Number.isSafeInteger(p.x) ||
    !Number.isSafeInteger(p.y) ||
    p.x < 0 ||
    p.y < 0 ||
    p.x >= state.map.width * TILE ||
    p.y >= state.map.height * TILE
  )
    return { ok: false, reason: "Rally point is outside the battlefield." };
  if (!walkablePoint(state, p))
    return { ok: false, reason: "Units cannot rally there." };
  return { ok: true };
}

export function applyRally(state: GameState, command: RallyCommand): void {
  const hq = headquarters(state, command.playerId);
  if (!hq || hq.id !== command.headquartersId) return;
  if (!walkablePoint(state, command.destination)) return;
  hq.rally = { x: command.destination.x, y: command.destination.y };
}
