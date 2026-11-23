import { describe, expect, it } from "vitest";
import {
  createGame,
  hashState,
  serialize,
  submitCommand,
} from "../../packages/simulation/src";
import { isClearableTerrain, tileCenter } from "../../packages/content/src";
import type { GameState } from "../../packages/shared/src";
import { advance } from "../../packages/testing/src/index";
import {
  MAX_COMMAND_LEAD,
  MAX_PENDING_COMMANDS,
  MAX_SAVE_CHARS,
  SAVE_FORMAT,
  SAVE_KEY,
  canSave,
  clearSave,
  loadSavedGame,
  parseSavedGame,
  peekSavedGame,
  rulesFingerprint,
  saveGame,
  type SaveStore,
} from "../../apps/web/src/saved-game";

function memoryStore(initial?: string): SaveStore & { text: string | null } {
  const store = {
    text: initial ?? null,
    getItem: () => store.text,
    setItem: (_key: string, value: string) => {
      store.text = value;
    },
    removeItem: () => {
      store.text = null;
    },
  };
  return store;
}

/** A mid-match state with orders in flight and one still pending. */
function midMatch(): GameState {
  const state = createGame(77);
  advance(state, 400, [1]);
  submitCommand(state, {
    type: "attack-move",
    playerId: 0,
    tick: state.tick,
    entityIds: [3, 4, 5],
    destination: tileCenter(30, 20),
  });
  return state;
}

/** The parts of a snapshot these tests edit. */
interface Draft {
  tick: number;
  nextId: number;
  outcome: string;
  map: {
    width: number;
    terrain: number[];
    elevation: number[];
    vantagePoints: unknown[];
    deposits: { amount: number }[];
  };
  entities: { id: number; x: number; health: number; maxHealth: number }[];
  players: { credits: number }[];
  commands: { tick: number; type?: string }[];
}
interface Envelope {
  rules: string;
  tick: number;
  battlefield: string;
  snapshot: string;
}

/** The slot text for `state` with `edit` applied to its snapshot. */
function tampered(state: GameState, edit: (snapshot: Draft) => void): string {
  const store = memoryStore();
  expect(saveGame(state, store, 1000)).toBe(true);
  const envelope = JSON.parse(store.text!);
  const snapshot = JSON.parse(envelope.snapshot);
  edit(snapshot);
  envelope.snapshot = JSON.stringify(snapshot);
  return JSON.stringify(envelope);
}

describe("saved game round trip", () => {
  it("continues to exactly the state an uninterrupted match reaches", () => {
    const state = midMatch();
    const store = memoryStore();
    expect(saveGame(state, store, 1234)).toBe(true);
    const loaded = loadSavedGame(store);
    if (!loaded.ok) throw new Error(loaded.reason);
    expect(hashState(loaded.state)).toBe(hashState(state));
    expect(loaded.saved.tick).toBe(state.tick);
    advance(state, 600, [1]);
    advance(loaded.state, 600, [1]);
    expect(hashState(loaded.state)).toBe(hashState(state));
  });

  it("resumes a Survival match from its wave progress", () => {
    const state = createGame(5, "verdant-divide", "survival");
    advance(state, 1500, [1]);
    const store = memoryStore();
    expect(saveGame(state, store)).toBe(true);
    const loaded = loadSavedGame(store);
    if (!loaded.ok) throw new Error(loaded.reason);
    expect(loaded.saved.mode).toBe("survival");
    expect(serialize(loaded.state)).toBe(serialize(state));
  });

  /** An order the engine accepts now but runs `lead` ticks later. */
  function scheduleSoldier(state: GameState, lead: number) {
    const hq = state.entities.find(
      (e) => e.owner === 0 && e.kind === "headquarters",
    )!;
    return submitCommand(state, {
      type: "produce",
      playerId: 0,
      tick: state.tick + lead,
      headquartersId: hq.id,
      kind: "soldier",
    });
  }

  it("continues a legal order that was scheduled for a later tick", () => {
    const original = createGame(77);
    advance(original, 100, [1]);
    expect(scheduleSoldier(original, 50).ok).toBe(true);
    const creditsBefore = original.players[0]!.credits;
    const store = memoryStore();
    expect(saveGame(original, store)).toBe(true);
    const loaded = loadSavedGame(store);
    if (!loaded.ok) throw new Error(loaded.reason);
    expect(loaded.state.commands).toEqual(original.commands);
    expect(hashState(loaded.state)).toBe(hashState(original));

    // Past the scheduled tick the order has run in both games.
    advance(original, 120, [1]);
    advance(loaded.state, 120, [1]);
    const queued = (s: GameState) =>
      s.entities.find((e) => e.owner === 0 && e.kind === "headquarters")!.queue;
    expect(queued(original).length).toBeGreaterThan(0);
    expect(original.players[0]!.credits).not.toBe(creditsBefore);
    expect(queued(loaded.state)).toEqual(queued(original));
    expect(loaded.state.players[0]!.credits).toBe(original.players[0]!.credits);
    expect(hashState(loaded.state)).toBe(hashState(original));
  });

  it("loads an order scheduled at the far edge of the window", () => {
    const state = createGame(77);
    expect(scheduleSoldier(state, MAX_COMMAND_LEAD).ok).toBe(true);
    const store = memoryStore();
    expect(saveGame(state, store)).toBe(true);
    expect(loadSavedGame(store).ok).toBe(true);
  });

  it("matches the engine's window: the edge is accepted, one past it is not", () => {
    // Keeps MAX_COMMAND_LEAD in step with validateCommand.
    const state = createGame(77);
    advance(state, 5, [1]);
    expect(scheduleSoldier(state, MAX_COMMAND_LEAD).ok).toBe(true);
    expect(scheduleSoldier(state, MAX_COMMAND_LEAD + 1).ok).toBe(false);
    expect(scheduleSoldier(state, -1).ok).toBe(false);
  });

  it("keeps the opponent difficulty across a save", () => {
    const state = createGame(12, "verdant-divide", "skirmish", "hard");
    advance(state, 300, [1]);
    const store = memoryStore();
    expect(saveGame(state, store)).toBe(true);
    const loaded = loadSavedGame(store);
    if (!loaded.ok) throw new Error(loaded.reason);
    expect(loaded.state.difficulty).toBe("hard");
    advance(state, 400, [1]);
    advance(loaded.state, 400, [1]);
    expect(hashState(loaded.state)).toBe(hashState(state));
  });

  it("resumes a generated random map from its seed", () => {
    const state = createGame(424242, "random");
    advance(state, 300, [1]);
    const store = memoryStore();
    expect(saveGame(state, store)).toBe(true);
    const loaded = loadSavedGame(store);
    if (!loaded.ok) throw new Error(loaded.reason);
    expect(loaded.saved.battlefield).toBe("random");
    expect(serialize(loaded.state)).toBe(serialize(state));
  });

  it("accepts a battlefield where a Bulldozer has cleared an obstacle", () => {
    const state = createGame(77);
    const tile = state.map.terrain.findIndex((t) => isClearableTerrain(t));
    expect(tile).toBeGreaterThanOrEqual(0);
    // What systems/clearing.ts does when the work finishes.
    state.map.terrain[tile] = 0;
    advance(state, 50, [1]);
    const store = memoryStore();
    expect(saveGame(state, store)).toBe(true);
    const loaded = loadSavedGame(store);
    if (!loaded.ok) throw new Error(loaded.reason);
    expect(loaded.state.map.terrain[tile]).toBe(0);
  });

  it("describes the slot for the menu without restoring it", () => {
    const store = memoryStore();
    saveGame(midMatch(), store, 4242);
    expect(peekSavedGame(store)).toEqual({
      battlefield: "verdant-divide",
      mode: "skirmish",
      tick: 400,
      savedAt: 4242,
    });
    clearSave(store);
    expect(peekSavedGame(store)).toBeNull();
  });

  it("identifies the rules with a stable fingerprint", () => {
    expect(rulesFingerprint()).toMatch(/^[0-9a-f]{8}$/);
    expect(rulesFingerprint()).toBe(rulesFingerprint());
  });
});

describe("saving", () => {
  it("keeps the previous slot when the browser refuses the write", () => {
    const store = memoryStore();
    saveGame(midMatch(), store, 1);
    const before = store.text;
    const full: SaveStore = {
      getItem: store.getItem,
      removeItem: store.removeItem,
      setItem: () => {
        throw new DOMException("quota", "QuotaExceededError");
      },
    };
    expect(saveGame(createGame(9), full, 2)).toBe(false);
    expect(store.text).toBe(before);
  });

  it("fails without storage, for a finished match and for a tutorial run", () => {
    const state = createGame(1);
    expect(saveGame(state, undefined)).toBe(false);
    const done = createGame(1);
    done.outcome = "blue";
    expect(saveGame(done, memoryStore())).toBe(false);
    expect(canSave(done, false)).toBe(false);
    expect(canSave(state, true)).toBe(false);
    expect(canSave(state, false)).toBe(true);
  });
});

describe("loading refuses what it cannot trust", () => {
  const state = midMatch();
  const rejected: [string, string | null][] = [
    ["an empty slot", null],
    ["text that is not JSON", "{nope"],
    ["JSON that is not a record", "42"],
    ["a record from another format", JSON.stringify({ format: 99 })],
    ["a truncated record", memoryStoreText().slice(0, 200)],
    ["a slot over the size limit", "x".repeat(MAX_SAVE_CHARS + 1)],
    [
      "a record made under other rules",
      editEnvelope((e) => (e.rules = "00000000")),
    ],
    [
      "a record whose tick does not match its snapshot",
      editEnvelope((e) => (e.tick = e.tick + 1)),
    ],
    [
      "a record naming another battlefield",
      editEnvelope((e) => (e.battlefield = "copper-spring")),
    ],
    [
      "a record with a snapshot that is not JSON",
      editEnvelope((e) => (e.snapshot = "{")),
    ],
    [
      "edited terrain",
      tampered(state, (s) => {
        s.map.terrain[0] = s.map.terrain[0] === 0 ? 1 : 0;
      }),
    ],
    [
      "a tile opened that no Bulldozer can clear",
      tampered(state, (s) => {
        const fresh = createGame(77).map.terrain;
        const wall = fresh.findIndex((t) => t !== 0 && !isClearableTerrain(t));
        expect(wall).toBeGreaterThanOrEqual(0);
        s.map.terrain[wall] = 0;
      }),
    ],
    [
      "an obstacle added where the map is open",
      tampered(state, (s) => {
        const open = createGame(77).map.terrain.findIndex((t) => t === 0);
        s.map.terrain[open] = 1;
      }),
    ],
    [
      "edited elevation",
      tampered(state, (s) => {
        s.map.elevation[0] = s.map.elevation[0] === 1 ? 0 : 1;
      }),
    ],
    [
      "an added vantage point",
      tampered(state, (s) => {
        s.map.vantagePoints.push({
          id: 9999,
          name: "Fake",
          x: 5500,
          y: 5500,
          tileX: 5,
          tileY: 5,
          radius: 1500,
        });
      }),
    ],
    [
      "a unit outside the map",
      tampered(state, (s) => {
        s.entities[2]!.x = s.map.width * 1000 + 5;
      }),
    ],
    [
      "a duplicated entity id",
      tampered(state, (s) => {
        s.entities[1]!.id = s.entities[0]!.id;
      }),
    ],
    [
      "an id the counter has not issued",
      tampered(state, (s) => {
        s.nextId = 3;
      }),
    ],
    [
      "a crystal deposit holding more than it started with",
      tampered(state, (s) => {
        s.map.deposits[0]!.amount = 1_000_000_000;
      }),
    ],
    [
      "negative credits",
      tampered(state, (s) => {
        s.players[0]!.credits = -5;
      }),
    ],
    [
      "health above maximum",
      tampered(state, (s) => {
        const unit = s.entities[2]!;
        unit.health = unit.maxHealth + 1;
      }),
    ],
    [
      "a pending command scheduled beyond the engine's window",
      tampered(state, (s) => {
        s.commands[0]!.tick = s.tick + MAX_COMMAND_LEAD + 1;
      }),
    ],
    [
      "a pending command already in the past",
      tampered(state, (s) => {
        s.commands[0]!.tick = s.tick - 1;
      }),
    ],
    [
      "a pending command with a fractional tick",
      tampered(state, (s) => {
        s.commands[0]!.tick = s.tick + 0.5;
      }),
    ],
    [
      "a pending command with no type",
      tampered(state, (s) => {
        delete s.commands[0]!.type;
      }),
    ],
    [
      "more pending commands than the engine allows",
      tampered(state, (s) => {
        s.commands = Array.from({ length: MAX_PENDING_COMMANDS + 1 }, () =>
          structuredClone(s.commands[0]!),
        );
      }),
    ],
    [
      "a match that has already ended",
      tampered(state, (s) => {
        s.outcome = "blue";
      }),
    ],
  ];

  function memoryStoreText(): string {
    const store = memoryStore();
    saveGame(state, store, 1);
    return store.text!;
  }
  function editEnvelope(edit: (envelope: Envelope) => void): string {
    const envelope = JSON.parse(memoryStoreText());
    edit(envelope);
    return JSON.stringify(envelope);
  }

  it.each(rejected)("%s", (_name, text) => {
    const result = parseSavedGame(text);
    expect(result.ok).toBe(false);
  });

  it("leaves the stored slot untouched when it refuses", () => {
    const store = memoryStore("{nope");
    const result = loadSavedGame(store);
    expect(result.ok).toBe(false);
    expect(store.text).toBe("{nope");
  });

  it("reports unavailable storage as a refusal, not a crash", () => {
    const broken: SaveStore = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {},
      removeItem: () => {},
    };
    expect(loadSavedGame(broken).ok).toBe(false);
    expect(peekSavedGame(broken)).toBeNull();
  });

  it("accepts the untouched record (control)", () => {
    expect(parseSavedGame(memoryStoreText()).ok).toBe(true);
    expect(SAVE_FORMAT).toBe(1);
    expect(SAVE_KEY).toBe("bac-saved-game");
  });
});
