// Bakes tools/sprite-baker/models/soldier.gltf into directional sprite sheets.
// Usage: node tools/sprite-baker/run.mjs [--check] [--pitch=55] [--forward=0]
//          [--clip=Idle_Shoot] [--time=0] [--weapon=AK]
// --check writes nothing and fails if the result differs from the committed
// sheets.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";
import { decodePng, encodePng } from "./png.mjs";

/** SHA-256 of the unmodified source model recorded in ASSETS.md. */
const MODEL_SHA256 =
  "d1395255f7cfa8f766369e37e724fa44e2895a46a719d17f720c9c78b014a901";
/**
 * --check allows small differences because software rendering is exact on one
 * platform but can round differently on another CPU architecture.
 */
const TOLERANCE = { largest: 24, share: 0.02 };

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../..");
const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [key, value = "true"] = a.replace(/^--/, "").split("=");
    return [key, value];
  }),
);
const check = args.check === "true";
const game = path.join(repo, "apps/web/src/art/units3d");
const sheetPath = (team) => path.join(game, `soldier-${team}.png`);

const model = await readFile(path.join(here, "models/soldier.gltf"));
const sha = createHash("sha256").update(model).digest("hex");
if (sha !== MODEL_SHA256)
  throw new Error(
    `models/soldier.gltf has SHA-256 ${sha}, not the recorded one`,
  );

const server = await createServer({
  root: here,
  configFile: false,
  logLevel: "warn",
  server: { port: 5180, strictPort: true, fs: { allow: [repo] } },
});
await server.listen();
// Software rendering (SwiftShader) on every platform: no GPU is needed, and
// the same machine always produces the same bytes.
const browser = await chromium.launch({
  args: [
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
  ],
});
let failed = false;
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error("page error:", e.message));
  const query = new URLSearchParams(
    Object.entries(args).filter(([key]) => key !== "check"),
  );
  await page.goto(`http://localhost:5180/?${query}`);
  await page.waitForFunction(() => typeof window.bake === "function");
  const started = Date.now();
  const result = await page.evaluate(() => window.bake());
  console.log(
    JSON.stringify({
      seconds: (Date.now() - started) / 1000,
      renderer: result.renderer,
      triangles: result.triangles,
      frame: result.frame,
      directions: result.directions,
      origin: result.origin,
    }),
  );
  const { width, height } = result;
  const ground = [0x3d, 0x56, 0x38];
  const contact = Buffer.alloc(width * height * 2 * 4);
  for (const team of [0, 1]) {
    const rgba = Buffer.from(result.sheets[team], "base64");
    // Contact sheet: both teams on the game's ground color, for review.
    for (let i = 0; i < rgba.length; i += 4) {
      const alpha = rgba[i + 3] / 255,
        o = team * rgba.length + i;
      for (let k = 0; k < 3; k++)
        contact[o + k] = Math.round(
          rgba[i + k] * alpha + ground[k] * (1 - alpha),
        );
      contact[o + 3] = 255;
    }
    const baked = encodePng(width, height, rgba);
    if (!check) {
      await mkdir(game, { recursive: true });
      await writeFile(sheetPath(team), baked);
      console.log(`soldier-${team}.png ${(baked.length / 1024).toFixed(0)} KB`);
      continue;
    }
    const file = await readFile(sheetPath(team));
    if (baked.equals(file)) {
      console.log(`soldier-${team}.png identical to the committed sheet`);
      continue;
    }
    const committed = decodePng(file);
    let differing = 0,
      largest = 0;
    const sameSize = committed.width === width && committed.height === height;
    if (sameSize)
      for (let i = 0; i < rgba.length; i += 4) {
        let delta = 0;
        for (let k = 0; k < 4; k++)
          delta = Math.max(
            delta,
            Math.abs(rgba[i + k] - committed.rgba[i + k]),
          );
        if (delta) differing++;
        largest = Math.max(largest, delta);
      }
    const total = width * height;
    const within =
      sameSize &&
      largest <= TOLERANCE.largest &&
      differing / total <= TOLERANCE.share;
    console.log(
      `soldier-${team}.png ${!sameSize ? "DIFFERS in size" : differing === 0 ? "has identical pixels (the PNG compression differs)" : `${within ? "within tolerance" : "DIFFERS"}: ${differing} of ${total} pixels differ, largest channel difference ${largest}`}`,
    );
    failed ||= !within;
  }
  if (!check) {
    const review = path.join(repo, "output/sprite-baker");
    await mkdir(review, { recursive: true });
    await writeFile(
      path.join(review, "contact-sheet.png"),
      encodePng(width, height * 2, contact),
    );
  }
} finally {
  await browser.close();
  await server.close();
}
if (failed) process.exit(1);
