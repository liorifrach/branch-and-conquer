import { afterEach, expect, test, vi } from "vitest";
import { MatchAudio } from "../../apps/web/src/soundscape/match-audio";
import { updateMusic } from "../../apps/web/src/music";
import { stopFiringSounds } from "../../apps/web/src/soundscape/weapon-player";
import { audible } from "../../apps/web/src/audio";

vi.mock("../../apps/web/src/audio", () => ({ audible: vi.fn(() => true) }));
vi.mock("../../apps/web/src/music", async (original) => ({
  ...(await original<typeof import("../../apps/web/src/music")>()),
  updateMusic: vi.fn(),
}));
vi.mock("../../apps/web/src/soundscape/weapon-player", () => ({
  stopFiringSounds: vi.fn(),
}));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  vi.mocked(audible).mockReturnValue(true);
});
const match = { started: true, paused: false, outcome: "playing" };

test("settings preview keeps the theme but silences combat; resuming does not replay old shots", () => {
  vi.stubGlobal("document", { hidden: false });
  const audio = new MatchAudio();
  audio.update(match, { tick: 0, events: [] }, 0);
  audio.update(match, { tick: 1, events: [{ tick: 0, type: "shot" }] }, 900);
  expect(updateMusic).toHaveBeenLastCalledWith("playing", 1);
  audio.update(
    { ...match, paused: true, settingsOpen: true },
    { tick: 1, events: [] },
    1000,
  );
  expect(updateMusic).toHaveBeenLastCalledWith("playing", 0);
  expect(stopFiringSounds).toHaveBeenCalledOnce();
  audio.update(match, { tick: 1, events: [{ tick: 0, type: "shot" }] }, 2000);
  expect(updateMusic).toHaveBeenLastCalledWith("playing", 0);
});

test("hidden page, combat mute, result and reset release weapons", () => {
  const document = { hidden: false };
  vi.stubGlobal("document", document);
  const audio = new MatchAudio();
  audio.update(match, { tick: 0, events: [] }, 0);
  document.hidden = true;
  audio.update(match, { tick: 1, events: [{ tick: 0, type: "shot" }] }, 900);
  expect(updateMusic).toHaveBeenLastCalledWith("playing", 0);
  expect(stopFiringSounds).toHaveBeenCalledOnce();
  document.hidden = false;
  vi.mocked(audible).mockReturnValue(false);
  audio.update(match, { tick: 1, events: [] }, 1000);
  expect(stopFiringSounds).toHaveBeenCalledTimes(2);
  audio.update({ ...match, outcome: "won" }, { tick: 2, events: [] }, 1100);
  expect(updateMusic).toHaveBeenLastCalledWith("stopped", 0);
  audio.reset();
  expect(stopFiringSounds).toHaveBeenCalledTimes(4);
  expect(updateMusic).toHaveBeenLastCalledWith("stopped");
});
