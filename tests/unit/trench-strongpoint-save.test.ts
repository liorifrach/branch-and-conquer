import { describe, expect, it } from "vitest";
import { TRENCH_COST } from "../../packages/content/src";
import type { GameState } from "../../packages/shared/src";
import { createGame, serialize, tileOf } from "../../packages/simulation/src";
import {
  loadSavedGame,
  parseSavedGame,
  rulesFingerprint,
  SAVE_FORMAT,
  type SavedGame,
} from "../../apps/web/src/saved-game";

/** #818 changes placement code, not the format, content or map fingerprint. */
function envelope(state: GameState): string {
  const saved: SavedGame = {
    format: SAVE_FORMAT,
    rules: rulesFingerprint(),
    battlefield: "verdant-divide",
    mode: "skirmish",
    tick: state.tick,
    savedAt: 1,
    snapshot: serialize(state),
  };
  return JSON.stringify(saved);
}

describe("loading a pre-#818 strongpoint trench save", () => {
  it.each([0, 1] as const)(
    "keeps player %i's existing trench and payment through the real save loader",
    (owner) => {
      const state = createGame(42);
      const strongpoint = state.garrisons![0]!;
      const { tileX, tileY } = tileOf(strongpoint);
      // Keep the authored map: the web loader also checks the map layout.
      expect(parseSavedGame(envelope(state)).ok).toBe(true);
      expect(state.map.terrain[tileY * state.map.width + tileX]).toBe(0);

      // Reconstruct a formerly legal completed dig and its paid cost. The
      // prior rules allowed this record; the new command must remain refused.
      state.players[owner].credits = 1000 - TRENCH_COST;
      state.trenches.push({ owner, tileX, tileY });
      const text = envelope(state);
      const store = {
        getItem: () => text,
        setItem: () => {
          throw new Error("Loading must not rewrite the saved slot");
        },
        removeItem: () => {
          throw new Error("Loading must not delete the saved slot");
        },
      };
      const loaded = loadSavedGame(store);

      expect(loaded.ok).toBe(true);
      if (!loaded.ok) throw new Error(loaded.reason);
      expect(loaded.state.trenches).toEqual(state.trenches);
      expect(loaded.state.players[owner].credits).toBe(1000 - TRENCH_COST);
      expect(loaded.state.tick).toBe(state.tick);
      expect(loaded.state.garrisons).toEqual(state.garrisons);
    },
  );
});
