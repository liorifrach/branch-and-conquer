import type { GameState, PlayerId } from "@bac/shared";
import { step, type DamageObserver } from "@bac/simulation";
import { advance } from "./index";

/**
 * Marks every tile explored and in sight for both players. For isolated
 * scenarios that measure weapons, movement or balance rather than scouting:
 * without it, an order on a target the attacker does not see is refused,
 * and units and defenses do not acquire enemies out of sight (see
 * fog-of-war.test.ts).
 *
 * Scenarios place their units after creating the game, while sight is only
 * worked out at the end of each tick, so this stands in for that first
 * tick's sight. From the first tick on, sight comes from where everyone
 * really stands (#358); every unit sees at least as far as its weapon
 * reaches, so a fight within range stays in sight. A scenario that sends a
 * unit after a target its side cannot see steps with `stepSeeingExplored`.
 */
export function exploreAll(state: GameState): GameState {
  const all = () => state.map.terrain.map(() => 1);
  state.explored = [all(), all()];
  state.visible = [all(), all()];
  return state;
}

/** Puts every tile each player has explored in its sight. */
export function seeExplored(state: GameState): void {
  state.visible = [[...state.explored[0]], [...state.explored[1]]];
}

/**
 * One tick, with sight as it worked before live sight (#358): everything a
 * player has explored stays in its sight. For combat and balance scenarios
 * whose attackers chase targets beyond their own side's sight, so that
 * they measure the fight, not scouting. Their results are those of the
 * permanent-shroud rules they were written for.
 */
export function stepSeeingExplored(
  state: GameState,
  observer?: DamageObserver,
): void {
  step(state, observer);
  seeExplored(state);
}

/** `advance`, stepping with `stepSeeingExplored`. */
export function advanceSeeingExplored(
  state: GameState,
  ticks: number,
  opponents: PlayerId[] = [],
): void {
  advance(state, ticks, opponents, (s) => stepSeeingExplored(s));
}
