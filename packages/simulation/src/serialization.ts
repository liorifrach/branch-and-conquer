import type { GameState } from "@bac/shared";
import { revealVision, unexplored } from "./systems/vision";

export function serialize(state: GameState): string {
  return JSON.stringify(state);
}

export function restore(snapshot: string): GameState {
  const state = JSON.parse(snapshot) as GameState;
  if (
    state.version !== 1 ||
    !Array.isArray(state.entities) ||
    !Array.isArray(state.commands) ||
    !Number.isSafeInteger(state.tick)
  )
    throw new Error("Unsupported or invalid snapshot");
  // Version 1 snapshots made before mine placement have no mine list.
  if (!Object.hasOwn(state, "mines")) state.mines = [];
  if (!Array.isArray(state.mines)) throw new Error("Invalid mine list");
  if (!Object.hasOwn(state, "airstrikes")) state.airstrikes = [];
  if (!Array.isArray(state.airstrikes))
    throw new Error("Invalid pending airstrikes");
  // Version 1 snapshots made before building placement lack construction state.
  for (const entity of state.entities) {
    entity.construction ??= 0;
    entity.repair ??= null;
    entity.nextRepairTick ??= 0;
  }
  for (const player of state.players) player.nextBuildTick ??= 0;
  // Version 1 snapshots made before fog of war have no exploration: start
  // from what each player's entities can see now.
  if (!Object.hasOwn(state, "explored")) {
    state.explored = unexplored(state.map);
    revealVision(state);
  }
  const tiles = state.map.width * state.map.height;
  if (
    !Array.isArray(state.explored) ||
    state.explored.length !== 2 ||
    !state.explored.every(
      (list) =>
        Array.isArray(list) &&
        list.length === tiles &&
        list.every((t) => t === 0 || t === 1),
    )
  )
    throw new Error("Invalid explored tiles");
  return state;
}

export function hashState(state: GameState): string {
  let hash = 2166136261;
  for (const char of serialize(state))
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  return hash.toString(16).padStart(8, "0");
}
