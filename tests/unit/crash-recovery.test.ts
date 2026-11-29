import { expect, test, vi } from "vitest";
import { createGame } from "../../packages/simulation/src";
import {
  RECOVERY_INTERVAL,
  RECOVERY_KEY,
  RecoveryCheckpoint,
} from "../../apps/web/src/recovery/checkpoint";
import type { SaveStore } from "../../apps/web/src/saved-game";
import {
  CrashGuard,
  ignoredError,
  installGlobalCrashHandlers,
} from "../../apps/web/src/crash/crash-guard";

const AT = new Date("2026-11-29T12:00:00Z");

function recoveryFixture() {
  const slots = new Map<string, string>();
  let held = false;
  const store: SaveStore = {
    getItem: (key) => slots.get(key) ?? null,
    setItem: (key, value) => void slots.set(key, value),
    removeItem: (key) => void slots.delete(key),
  };
  const acquire = async () => {
    if (held) return null;
    held = true;
    return () => {
      held = false;
    };
  };
  const manager = () =>
    new RecoveryCheckpoint({
      store,
      acquire,
      notify: vi.fn(),
      confirmReplacement: vi.fn(async () => true),
      id: () => "match-1",
    });
  return { slots, manager, held: () => held };
}

/** A running match with one automatic checkpoint already written. */
async function checkpointed() {
  const f = recoveryFixture();
  const recovery = f.manager();
  const state = createGame(91);
  await recovery.begin(state);
  state.tick = RECOVERY_INTERVAL;
  recovery.update(state, true);
  const saved = f.slots.get(RECOVERY_KEY);
  expect(saved).toBeDefined();
  return { f, recovery, state, saved: saved! };
}

test("the guard keeps the first error of a crash and tells each listener once", () => {
  const guard = new CrashGuard(() => AT);
  const seen: string[] = [];
  guard.onCrash((report) => seen.push(report.message));
  guard.onCrash(() => {
    throw new Error("a failing listener does not stop the others");
  });
  guard.onCrash((report) => seen.push(`second:${report.where}`));

  expect(guard.crashed).toBe(false);
  expect(guard.record(new TypeError("boom"), "match loop", 42)).toBe(true);
  expect(guard.record(new Error("consequence"), "window error", 43)).toBe(
    false,
  );

  expect(seen).toEqual(["boom", "second:match loop"]);
  expect(guard.report).toMatchObject({
    name: "TypeError",
    message: "boom",
    where: "match loop",
    tick: 42,
    at: AT.toISOString(),
  });
  expect(guard.report!.stack).toContain("boom");

  guard.clear();
  expect(guard.crashed).toBe(false);
  expect(guard.record("text thrown", "unhandled rejection", null)).toBe(true);
  expect(guard.report).toMatchObject({
    name: "Non-error value",
    message: "text thrown",
    stack: null,
    tick: null,
  });
});

test("huge or unserializable thrown values are summarised safely", () => {
  const guard = new CrashGuard(() => AT);
  guard.record(new Error("x".repeat(10_000)), "match loop", 1);
  expect(guard.report!.message).toHaveLength(500);
  guard.clear();
  const cyclic: Record<string, unknown> = {};
  cyclic.self = cyclic;
  guard.record(cyclic, "unhandled rejection", 1);
  expect(guard.report!.message).toBe("[object Object]");
});

test("extension errors, layout notices and refused media playback are not crashes", () => {
  expect(ignoredError(new Error("x"), "chrome-extension://abc/inject.js")).toBe(
    true,
  );
  expect(ignoredError(new Error("ResizeObserver loop completed"))).toBe(true);
  expect(ignoredError(new DOMException("autoplay", "NotAllowedError"))).toBe(
    true,
  );
  expect(ignoredError(new DOMException("stopped", "AbortError"))).toBe(true);
  expect(ignoredError(new DOMException("bad", "DataCloneError"))).toBe(false);
  expect(ignoredError(new TypeError("undefined is not a function"))).toBe(
    false,
  );
});

test("window errors and unhandled rejections are recorded with the current tick", () => {
  const target = new EventTarget();
  const guard = new CrashGuard(() => AT);
  let tick: number | null = 7;
  installGlobalCrashHandlers(target as unknown as Window, () => tick, guard);

  const ignored = Object.assign(new Event("unhandledrejection"), {
    reason: new DOMException("autoplay", "NotAllowedError"),
  });
  target.dispatchEvent(ignored);
  expect(guard.crashed).toBe(false);

  target.dispatchEvent(
    Object.assign(new Event("error"), {
      error: new RangeError("bad index"),
      message: "Uncaught RangeError: bad index",
      filename: "https://example.test/assets/index.js",
    }),
  );
  expect(guard.report).toMatchObject({
    where: "window error",
    name: "RangeError",
    tick: 7,
  });

  guard.clear();
  tick = null;
  target.dispatchEvent(
    Object.assign(new Event("unhandledrejection"), {
      reason: new Error("load failed"),
    }),
  );
  expect(guard.report).toMatchObject({
    where: "unhandled rejection",
    message: "load failed",
    tick: null,
  });
});

test("control: without halt, a half-updated state that stopped saying 'playing' deletes the checkpoint", async () => {
  const { f, recovery, state } = await checkpointed();
  // A failed tick can leave any field changed, including the outcome.
  state.outcome = "red";
  recovery.update(state, true);
  expect(f.slots.has(RECOVERY_KEY)).toBe(false);
});

test("after halt, the stored checkpoint stays byte-identical and can still be recovered", async () => {
  const { f, recovery, state, saved } = await checkpointed();
  recovery.halt();
  expect(recovery.active).toBe(false);
  expect(f.held()).toBe(false); // Ownership is released for recovery.

  // Whatever the broken state now says, nothing is written or removed.
  state.tick += RECOVERY_INTERVAL * 3;
  state.outcome = "red";
  recovery.update(state, true);
  recovery.leave();
  expect(f.slots.get(RECOVERY_KEY)).toBe(saved);

  const result = await recovery.recover();
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(result.reason);
  expect(result.state.tick).toBe(RECOVERY_INTERVAL);
  expect(result.state.outcome).toBe("playing");
  recovery.leave();
});

test("a crash during a pending begin never claims the session for the broken state", async () => {
  const f = recoveryFixture();
  const recovery = f.manager();
  const state = createGame(5);
  const pending = recovery.begin(state);
  recovery.halt(); // The crash arrives before ownership was confirmed.
  await pending;
  expect(recovery.active).toBe(false);
  expect(f.held()).toBe(false);
  state.tick = RECOVERY_INTERVAL;
  recovery.update(state, true);
  expect(f.slots.has(RECOVERY_KEY)).toBe(false);
});
