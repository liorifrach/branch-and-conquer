import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Listener = (event: TransitionEvent) => void;

const transitionListeners = new Set<Listener>();

const overlay = {
  hidden: true,
  style: {
    opacity: "",
    removeProperty(name: string) {
      if (name === "opacity") this.opacity = "";
    },
  },
  classList: {
    classes: new Set<string>(),
    add(...names: string[]) {
      names.forEach((n) => this.classes.add(n));
    },
    remove(...names: string[]) {
      names.forEach((n) => this.classes.delete(n));
    },
  },
  setAttribute: vi.fn(),
  getBoundingClientRect: () => ({ x: 0, y: 0, width: 1, height: 1 }),
  addEventListener(type: string, listener: Listener) {
    if (type === "transitionend") transitionListeners.add(listener);
  },
  removeEventListener(type: string, listener: Listener) {
    if (type === "transitionend") transitionListeners.delete(listener);
  },
};

function dispatchTransitionEnd(): void {
  const event = {
    target: overlay,
    propertyName: "opacity",
  } as unknown as TransitionEvent;
  [...transitionListeners].forEach((listener) => listener(event));
}

vi.mock("../../apps/web/src/ui/dom", () => ({
  $: () => overlay,
}));

vi.mock("../../apps/web/src/audio", () => ({
  sound: vi.fn(),
}));

vi.mock("../../apps/web/src/game/session", () => ({
  view: { state: { tick: 0 } },
}));

import { sound } from "../../apps/web/src/audio";
import { view } from "../../apps/web/src/game/session";
import {
  isRestartFlashPending,
  playRestartFlash,
  resetRestartFlashForTests,
} from "../../apps/web/src/ui/restart-flash";

let rafQueue: FrameRequestCallback[] = [];

beforeEach(() => {
  overlay.hidden = true;
  overlay.classList.classes.clear();
  transitionListeners.clear();
  rafQueue = [];
  const matchMedia = vi.fn(() => ({
    matches: false,
    addEventListener: vi.fn(),
  }));
  vi.stubGlobal("matchMedia", matchMedia);
  vi.stubGlobal("window", { matchMedia });
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    rafQueue.push(cb);
    return rafQueue.length;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.stubGlobal(
    "getComputedStyle",
    vi.fn(() => ({ opacity: "0" })),
  );
  view.state = { tick: 0 } as (typeof view)["state"];
});

afterEach(() => {
  vi.useRealTimers();
  resetRestartFlashForTests();
  vi.unstubAllGlobals();
});

function flushRaf(): void {
  while (rafQueue.length > 0) {
    const queue = rafQueue.splice(0);
    queue.forEach((cb) => cb(0));
  }
}

/** Peak/safety timers register after fade-in begins; step past both deadlines. */
function advanceFlashTimers(): void {
  vi.advanceTimersByTime(1300);
}

describe("playRestartFlash lifecycle", () => {
  it("runs restart exactly once and ignores a second flash while pending", () => {
    vi.useFakeTimers();
    let restarts = 0;
    playRestartFlash(() => {
      restarts += 1;
    });
    flushRaf();
    expect(isRestartFlashPending()).toBe(true);
    playRestartFlash(() => {
      restarts += 1;
    });
    advanceFlashTimers();
    expect(restarts).toBe(1);
    vi.advanceTimersByTime(650);
    expect(restarts).toBe(1);
    expect(isRestartFlashPending()).toBe(false);
  });

  it("restarts immediately and still plays sound under prefers-reduced-motion", () => {
    const matchMedia = vi.fn(() => ({
      matches: true,
      addEventListener: vi.fn(),
    }));
    vi.stubGlobal("matchMedia", matchMedia);
    vi.stubGlobal("window", { matchMedia });
    let restarts = 0;
    playRestartFlash(() => {
      restarts += 1;
    });
    expect(restarts).toBe(1);
    expect(sound).toHaveBeenCalledWith("restart-blast");
    expect(isRestartFlashPending()).toBe(false);
  });

  it("completes a second flash after the first safety fallback", () => {
    vi.useFakeTimers();
    let restarts = 0;
    const restart = () => {
      restarts += 1;
    };
    playRestartFlash(restart);
    flushRaf();
    advanceFlashTimers();
    expect(restarts).toBe(1);
    expect(isRestartFlashPending()).toBe(false);

    playRestartFlash(restart);
    flushRaf();
    advanceFlashTimers();
    expect(restarts).toBe(2);
    vi.advanceTimersByTime(650);
    expect(isRestartFlashPending()).toBe(false);
  });

  it("uses fade-in then fade-out transition events without cutting off fade-out", () => {
    let restarts = 0;
    playRestartFlash(() => {
      restarts += 1;
    });
    flushRaf();
    dispatchTransitionEnd();
    expect(restarts).toBe(1);
    expect(overlay.classList.classes.has("fade-out")).toBe(true);
    dispatchTransitionEnd();
    expect(isRestartFlashPending()).toBe(false);
  });

  it("ignores stale transition handlers from an earlier run", () => {
    vi.useFakeTimers();
    let restarts = 0;
    const restart = () => {
      restarts += 1;
    };
    playRestartFlash(restart);
    flushRaf();
    const stale = [...transitionListeners];
    advanceFlashTimers();
    expect(restarts).toBe(1);

    playRestartFlash(restart);
    flushRaf();
    for (const listener of stale)
      listener({
        target: overlay,
        propertyName: "opacity",
      } as unknown as TransitionEvent);
    advanceFlashTimers();
    expect(restarts).toBe(2);
  });
});
