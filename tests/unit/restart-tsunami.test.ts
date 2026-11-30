import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const layer = {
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
  getAnimations: () => [] as Animation[],
};
const clip = {
  style: {
    clipPath: "",
    removeProperty(name: string) {
      if (name === "clip-path") this.clipPath = "";
    },
  },
  getAnimations: () => [] as Animation[],
  getBoundingClientRect: () => ({ x: 0, y: 0, width: 1, height: 1 }),
  animate: vi.fn(() => ({
    onfinish: null,
    cancel: vi.fn(),
    playState: "running" as AnimationPlayState,
    effect: { getComputedTiming: () => ({ progress: 0 }) },
  })),
};
const faceStyle = () => ({
  backgroundImage: "",
  opacity: "",
  removeProperty: vi.fn(),
});
const faceMock = () => ({
  style: faceStyle(),
  getAnimations: () => [] as Animation[],
});
const pairMock = () => {
  const faces = [faceMock(), faceMock()];
  return {
    querySelectorAll: () => ({
      item: (i: number) => faces[i] ?? null,
      length: faces.length,
    }),
    getAnimations: () => [] as Animation[],
  };
};
const pairs = [pairMock(), pairMock(), pairMock(), pairMock()];
const stage = {
  querySelectorAll: () => pairs,
  getAnimations: () => [] as Animation[],
};
const wash = {
  style: {
    opacity: "",
    removeProperty(name: string) {
      if (name === "opacity") this.opacity = "";
    },
  },
  getAnimations: () => [] as Animation[],
  animate: vi.fn(() => ({ onfinish: null, cancel: vi.fn() })),
};

vi.mock("../../apps/web/src/ui/dom", () => ({
  $: (id: string) => {
    if (id === "restart-tsunami-layer") return layer;
    if (id === "restart-tsunami-clip") return clip;
    if (id === "restart-tsunami-stage") return stage;
    if (id === "restart-tsunami-wash") return wash;
    throw new Error(`unexpected id ${id}`);
  },
}));

const sound = vi.fn();
vi.mock("../../apps/web/src/audio", () => ({ sound }));

const matchState = { mode: "skirmish" as string, tick: 0 };
const view = { state: matchState };
vi.mock("../../apps/web/src/game/session", () => ({ view }));

const matchMedia = vi.fn(() => ({
  matches: false,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
}));
vi.stubGlobal("matchMedia", matchMedia);
vi.stubGlobal("window", { matchMedia });
vi.stubGlobal("requestAnimationFrame", () => 1);
vi.stubGlobal("cancelAnimationFrame", vi.fn());

describe("playRestartTsunami", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    clip.animate.mockClear();
    wash.animate.mockClear();
    sound.mockClear();
  });

  afterEach(async () => {
    const { resetRestartTsunamiForTests } =
      await import("../../apps/web/src/ui/restart-tsunami");
    resetRestartTsunamiForTests();
    vi.useRealTimers();
  });

  it("plays tsunami audio and runs restart once", async () => {
    const { playRestartTsunami, isRestartTsunamiPending } =
      await import("../../apps/web/src/ui/restart-tsunami");
    const restart = vi.fn();
    playRestartTsunami(restart);
    expect(isRestartTsunamiPending()).toBe(true);
    expect(sound).toHaveBeenCalledWith("restart-tsunami");
    expect(clip.animate).toHaveBeenCalled();
    const firstBand = pairs[0]!.querySelectorAll().item(0)!;
    expect(firstBand.style.backgroundImage).toContain("restart-wave-4");
    vi.advanceTimersByTime(5100);
    expect(sound).toHaveBeenCalledWith("restart-blast");
    expect(restart).toHaveBeenCalledTimes(1);
  });
});
