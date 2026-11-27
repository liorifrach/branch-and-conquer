import type {
  CommandResult,
  GameCommand,
  GameState,
  PlayerId,
  SmokeScreen,
} from "@bac/shared";
import {
  SMOKE_SCREEN_COOLDOWN_TICKS,
  SMOKE_SCREEN_COST,
  SMOKE_SCREEN_TICKS,
} from "@bac/content";
import { availableCredits } from "../commands/available-credits";
import { validStrikeTile } from "./airstrikes";
import { isExplored } from "./vision";

/** Whether a Smoke Screen's cloud is still there on this tick (#630). */
export function smokeActive(
  state: Readonly<GameState>,
  screen: SmokeScreen,
): boolean {
  return state.tick < screen.startTick + SMOKE_SCREEN_TICKS;
}

/**
 * Whether `owner` may lay a Smoke Screen from headquarters `headquartersId`
 * (#630): its own living headquarters, no screen of its own still in its
 * cooldown or already queued, and the credits for it.
 */
export function smokeAvailability(
  state: GameState,
  owner: PlayerId,
  headquartersId: unknown,
  includeQueued = true,
): CommandResult {
  if (
    !state.entities.some(
      (e) =>
        e.id === headquartersId &&
        e.kind === "headquarters" &&
        e.owner === owner &&
        e.health > 0,
    )
  )
    return { ok: false, reason: "Select your headquarters." };
  if (
    state.smokeScreens.some(
      (s) =>
        s.owner === owner &&
        state.tick < s.startTick + SMOKE_SCREEN_COOLDOWN_TICKS,
    ) ||
    (includeQueued &&
      state.commands.some(
        (c) => c.type === "smoke-screen" && c.playerId === owner,
      ))
  )
    return { ok: false, reason: "The Smoke Screen is recharging." };
  const credits = includeQueued
    ? availableCredits(state, owner)
    : state.players[owner].credits;
  if (credits < SMOKE_SCREEN_COST)
    return { ok: false, reason: "Not enough credits." };
  return { ok: true };
}

/** The full check for a smoke-screen command, also on ground it has explored. */
export function validateSmokeScreen(
  state: GameState,
  owner: PlayerId,
  headquartersId: unknown,
  tileX: unknown,
  tileY: unknown,
): CommandResult {
  if (!validStrikeTile(state, tileX, tileY))
    return { ok: false, reason: "Choose a tile inside the battlefield." };
  if (!isExplored(state, owner, tileX as number, tileY as number))
    return { ok: false, reason: "Choose ground you have explored." };
  return smokeAvailability(state, owner, headquartersId);
}

/** Lays the cloud and pays for it, if it is still allowed now. */
export function laySmokeScreen(
  state: GameState,
  command: Extract<GameCommand, { type: "smoke-screen" }>,
): void {
  const { playerId: owner, headquartersId, tileX, tileY } = command;
  if (
    !validStrikeTile(state, tileX, tileY) ||
    !isExplored(state, owner, tileX, tileY) ||
    !smokeAvailability(state, owner, headquartersId, false).ok
  )
    return;
  state.players[owner].credits -= SMOKE_SCREEN_COST;
  state.smokeScreens.push({ owner, tileX, tileY, startTick: state.tick });
}

/** Drops each screen once its cooldown has passed, so its side may lay another. */
export function updateSmokeScreens(state: GameState): void {
  if (!state.smokeScreens.length) return;
  state.smokeScreens = state.smokeScreens.filter(
    (s) => state.tick < s.startTick + SMOKE_SCREEN_COOLDOWN_TICKS,
  );
}
