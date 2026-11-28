import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const overlay = {
  hidden: true,
  classList: {
    classes: new Set<string>(),
    add(...names: string[]) {
      names.forEach((n) => this.classes.add(n));
    },
    remove(...names: string[]) {
      names.forEach((n) => this.classes.delete(n));
    },
  },
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
};

vi.mock("../../apps/web/src/ui/dom", () => ({
  $: () => overlay,
}));

vi.mock("../../apps/web/src/audio", () => ({
  sound: vi.fn(),
}));

vi.mock("../../apps/web/src/game/session", () => ({
  view: { state: { tick: 0 } },
}));

import { view } from "../../apps/web/src/game/session";
import {
  isRestartFlashPending,
  playRestartFlash,
  resetRestartFlashForTests,
} from "../../apps/web/src/ui/restart-flash";

beforeEach(() => {
  overlay.hidden = true;
  overlay.classList.classes.clear();
  const matchMedia = vi.fn(() => ({
    matches: false,
    addEventListener: vi.fn(),
  }));
  vi.stubGlobal("matchMedia", matchMedia);
  vi.stubGlobal("window", { matchMedia });
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    cb(0);
    return 0;
  });
  view.state = { tick: 0 } as (typeof view)["state"];
});

afterEach(() => {
  vi.useRealTimers();
  resetRestartFlashForTests();
  vi.unstubAllGlobals();
});

describe("playRestartFlash lifecycle", () => {
  it("runs restart exactly once and ignores a second flash while pending", () => {
    vi.useFakeTimers();
    let restarts = 0;
    playRestartFlash(() => {
      restarts += 1;
    });
    expect(isRestartFlashPending()).toBe(true);
    playRestartFlash(() => {
      restarts += 1;
    });
    vi.advanceTimersByTime(450);
    expect(restarts).toBe(1);
    vi.advanceTimersByTime(650);
    expect(restarts).toBe(1);
    expect(isRestartFlashPending()).toBe(false);
  });

  it("restarts immediately under prefers-reduced-motion", () => {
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
    expect(isRestartFlashPending()).toBe(false);
  });

  it("falls back with the safety timer when transitions never complete", () => {
    vi.useFakeTimers();
    let restarts = 0;
    playRestartFlash(() => {
      restarts += 1;
    });
    vi.advanceTimersByTime(1300);
    expect(restarts).toBe(1);
    expect(isRestartFlashPending()).toBe(false);
  });
});
