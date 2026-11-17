import { afterEach, expect, it, vi } from "vitest";
import { createGame } from "../../packages/simulation/src/index";
import { attackAlerts } from "../../apps/web/src/game/attack-alerts";
import { AttackAlertDisplay } from "../../apps/web/src/ui/attack-alert-display";
import { sound } from "../../apps/web/src/audio";

vi.mock("../../apps/web/src/audio", () => ({ sound: vi.fn() }));
vi.mock("../../apps/web/src/game/session", () => ({
  view: { started: true, paused: false },
}));

function display(reduced: boolean) {
  const status = { textContent: "", dataset: {} };
  vi.stubGlobal("window", { matchMedia: () => ({ matches: reduced }) });
  vi.stubGlobal("document", { getElementById: () => status });
  const canvas = {
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    stroke: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    globalAlpha: 1,
  };
  const state = createGame();
  const ui = new AttackAlertDisplay();
  const draw = (tick: number) => {
    state.tick = tick;
    ui.draw(canvas as unknown as CanvasRenderingContext2D, state, 0.004);
  };
  return { status, canvas, draw };
}

afterEach(() => {
  attackAlerts.reset();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("draws both fronts, cues a new loss first, then announces a subsequent raid", () => {
  const { status, canvas, draw } = display(false);
  attackAlerts.record({ kind: "harvester", x: 500, y: 500, health: 0 }, 1);
  attackAlerts.record({ kind: "soldier", x: 10500, y: 500, health: 40 }, 1);
  draw(2);
  expect(canvas.arc).toHaveBeenCalledTimes(2);
  expect(status.textContent).toContain("Harvester lost");
  expect(sound).toHaveBeenCalledExactlyOnceWith("loss-alert");
  draw(3);
  expect(sound).toHaveBeenCalledTimes(1);
  attackAlerts.record(
    { kind: "headquarters", x: 20000, y: 500, health: 400 },
    3,
  );
  draw(4);
  expect(status.textContent).toContain("Headquarters under attack");
  expect(sound).toHaveBeenLastCalledWith("attack-alert");
  draw(90);
  expect(status.textContent).toBe("");
});
it("keeps the reduced-motion outline at one radius while its opacity fades", () => {
  const { canvas, draw } = display(true);
  attackAlerts.record({ kind: "soldier", x: 4500, y: 5500, health: 60 }, 0);
  draw(1);
  const early = canvas.globalAlpha;
  draw(40);
  expect(canvas.arc.mock.calls.map(([x, y, r]) => [x, y, r])).toEqual([
    [18, 22, 6],
    [18, 22, 6],
  ]);
  expect(canvas.globalAlpha).toBeLessThan(early);
});
