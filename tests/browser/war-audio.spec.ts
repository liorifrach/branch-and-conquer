import { expect, test, type Page } from "@playwright/test";
import { resolve } from "node:path";
import { writeFile, mkdir } from "node:fs/promises";
import type { view as gameView } from "../../apps/web/src/game/session";
import type * as simulationApi from "../../packages/simulation/src/index";
import { restartFromPause } from "./match-controls";

const status = (page: Page) =>
  page.evaluate(async () => {
    const path = "/src/music.ts";
    const music = await import(/* @vite-ignore */ path);
    const weapons = "/src/soundscape/weapon-player.ts";
    const firing = await import(/* @vite-ignore */ weapons);
    return {
      running: music.musicRunning(),
      intensity: music.musicIntensity(),
      music: music.musicVoices(),
      weapons: firing.firingVoices(),
    };
  });

test("observed engine combat raises the score, quiet relaxes it, and lifecycle clears voices", async ({
  page,
}, info) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const frequencies: number[] = [];
    Object.assign(window, { firingFrequencies: frequencies });
    const create = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () {
      const oscillator = create.call(this);
      const set = oscillator.frequency.setValueAtTime.bind(
        oscillator.frequency,
      );
      oscillator.frequency.setValueAtTime = (hz, at) => {
        frequencies.push(hz);
        return set(hz, at);
      };
      return oscillator;
    };
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await expect.poll(async () => (await status(page)).running).toBe(true);
  expect((await status(page)).intensity).toBe(0);
  // Staged proximity, real engine targeting/firing/observation and real rendering.
  // This does not pretend to demonstrate natural opponent strategy.
  const path = `/@fs/${resolve("packages/simulation/src/index.ts").replaceAll("\\", "/")}`;
  await page.evaluate(async (path) => {
    const api = (await import(/* @vite-ignore */ path)) as typeof simulationApi;
    const session = "/src/game/session.ts";
    const { view } = (await import(/* @vite-ignore */ session)) as {
      view: typeof gameView;
    };
    view.state.entities = view.state.entities.filter(
      (e) => e.kind === "headquarters",
    );
    view.state.players[1].credits = 0;
    const hq = api.headquarters(view.state, 0)!;
    api.spawnEntity(view.state, "soldier", 0, { x: hq.x + 3000, y: hq.y });
    const target = api.spawnEntity(view.state, "tank", 1, {
      x: hq.x + 5000,
      y: hq.y,
    });
    target.health = target.maxHealth = 10000;
  }, path);
  await expect
    .poll(async () => (await status(page)).intensity)
    .toBeGreaterThan(0.8);
  await expect
    .poll(() =>
      page.evaluate(() =>
        (
          window as unknown as { firingFrequencies: number[] }
        ).firingFrequencies.includes(170),
      ),
    )
    .toBe(true);
  await expect
    .poll(() =>
      page.evaluate(() =>
        (
          window as unknown as { firingFrequencies: number[] }
        ).firingFrequencies.includes(78),
      ),
    )
    .toBe(true);
  const active = await status(page);
  expect(active.weapons).toBeLessThanOrEqual(24);
  expect(active.music).toBeLessThanOrEqual(64);
  await page.screenshot({ path: info.outputPath("battle-audio.png") });
  await page.evaluate(async () => {
    const path = "/src/game/session.ts";
    const { view } = (await import(/* @vite-ignore */ path)) as {
      view: typeof gameView;
    };
    view.state.entities = view.state.entities.filter(
      (e) => e.kind === "headquarters",
    );
  });
  await expect
    .poll(async () => (await status(page)).intensity, { timeout: 12000 })
    .toBe(0);
  expect((await status(page)).running).toBe(true);
  await page.getByRole("button", { name: /^Pause/ }).click();
  await expect
    .poll(() => status(page))
    .toEqual({ running: false, intensity: 0, music: 0, weapons: 0 });
  await page.getByRole("button", { name: /^Resume/ }).click();
  await expect.poll(async () => (await status(page)).running).toBe(true);
  // Deterministic visibility lifecycle dispatch, without relying on headless tab focus.
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      value: true,
      configurable: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect
    .poll(() => status(page))
    .toEqual({ running: false, intensity: 0, music: 0, weapons: 0 });
  await page.evaluate(() => {
    delete (document as unknown as { hidden?: boolean }).hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(async () => (await status(page)).running).toBe(true);
  await page.locator("#audio").click();
  await expect.poll(async () => (await status(page)).music).toBe(0);
  await page.locator("#audio").click();
  await page.getByRole("button", { name: /^Pause/ }).click();
  await restartFromPause(page);
  await expect.poll(async () => (await status(page)).running).toBe(true);
  expect((await status(page)).intensity).toBe(0);
  expect(errors).toEqual([]);
});

test("real Web Audio renders distinct bounded weapon voices and an original soundtrack preview", async ({
  page,
}, info) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    const synthesis = "/src/soundscape/synth.ts",
      profiles = "/src/soundscape/weapon-profiles.ts";
    const { synthesize } = await import(/* @vite-ignore */ synthesis);
    const { WEAPON_PROFILES, UNKNOWN_SHOT } = await import(
      /* @vite-ignore */ profiles
    );
    const summaries: Record<
      string,
      { rms: number; peak: number; fingerprint: number }
    > = {};
    for (const [kind, voices] of Object.entries({
      ...WEAPON_PROFILES,
      unknown: UNKNOWN_SHOT,
    }) as [
      string,
      import("../../apps/web/src/soundscape/synth").SynthVoice[] | null,
    ][]) {
      if (!voices) continue;
      const context = new OfflineAudioContext(1, 24000, 24000);
      for (const voice of voices)
        synthesize(context, context.destination, voice, 0);
      const data = (await context.startRendering()).getChannelData(0);
      let sum = 0,
        peak = 0,
        fingerprint = 0;
      for (let i = 0; i < data.length; i++) {
        const sample = data[i]!;
        sum += sample * sample;
        peak = Math.max(peak, Math.abs(sample));
        fingerprint += sample * sample * (i + 1);
      }
      summaries[kind] = {
        rms: Math.sqrt(sum / data.length),
        peak,
        fingerprint,
      };
    }
    const theme = "/src/music.ts",
      score = "/src/soundscape/war-score.ts";
    const { notesAt, themeVoices, STEP_SECONDS } = await import(
      /* @vite-ignore */ theme
    );
    const { warNotesAt } = await import(/* @vite-ignore */ score);
    const context = new OfflineAudioContext(1, 24000 * 18, 24000);
    const mix = context.createGain();
    mix.gain.value = 0.8 * 0.6;
    mix.connect(context.destination);
    const battle = context.createGain();
    battle.gain.value = 0;
    battle.gain.setTargetAtTime(1, 6, 0.6);
    battle.gain.setTargetAtTime(0, 13, 1);
    battle.connect(mix);
    for (let step = 0; step * STEP_SECONDS < 17; step++) {
      const at = step * STEP_SECONDS;
      for (const note of notesAt(step))
        for (const voice of themeVoices(note))
          synthesize(context, mix, voice, at);
      for (const note of warNotesAt(step))
        synthesize(
          context,
          note.layer === "battle" ? battle : mix,
          note.voice,
          at,
        );
    }
    const samples = Array.from(
      (await context.startRendering()).getChannelData(0),
    );
    return { summaries, samples };
  });
  expect(Object.keys(result.summaries)).toHaveLength(12);
  let musicPeak = 0,
    musicEnergy = 0,
    finite = true;
  for (const sample of result.samples) {
    finite &&= Number.isFinite(sample);
    musicPeak = Math.max(musicPeak, Math.abs(sample));
    musicEnergy += sample * sample;
  }
  expect(finite).toBe(true);
  expect(musicPeak).toBeLessThan(0.8);
  expect(Math.sqrt(musicEnergy / result.samples.length)).toBeGreaterThan(0.001);
  for (const voice of Object.values(result.summaries)) {
    expect(voice.rms).toBeGreaterThan(0.0001);
    expect(voice.peak).toBeLessThan(0.5);
    expect(Number.isFinite(voice.fingerprint)).toBe(true);
  }
  expect(
    new Set(
      Object.values(result.summaries).map((v) => v.fingerprint.toFixed(5)),
    ).size,
  ).toBe(12);
  // An audition artifact, not a claim that an automated test can judge music.
  const wav = Buffer.alloc(44 + result.samples.length * 2);
  wav.write("RIFF");
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(24000, 24);
  wav.writeUInt32LE(48000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(result.samples.length * 2, 40);
  result.samples.forEach((v, i) =>
    wav.writeInt16LE(
      Math.round(Math.max(-1, Math.min(1, v)) * 32767),
      44 + i * 2,
    ),
  );
  const preview = resolve("output/430-action-score.wav");
  await mkdir(resolve("output"), { recursive: true });
  await writeFile(preview, wav);
  await info.attach("Action score: battle at 6s, recovery at 13s", {
    path: preview,
    contentType: "audio/wav",
  });
});
