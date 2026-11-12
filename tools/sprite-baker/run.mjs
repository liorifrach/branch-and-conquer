// Bakes the models in tools/sprite-baker/models into the sprite sheets listed
// in sheets.js.
// Usage: node tools/sprite-baker/run.mjs [--check] [--only=soldier]
// --check writes nothing and fails if a result differs from a committed sheet.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";
import { MODELS, SHEETS } from "./sheets.js";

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
const review = path.join(repo, "output/sprite-baker");

for (const [name, recorded] of Object.entries(MODELS)) {
  const model = await readFile(path.join(here, `models/${name}.gltf`));
  const sha = createHash("sha256").update(model).digest("hex");
  if (sha !== recorded)
    throw new Error(
      `models/${name}.gltf has SHA-256 ${sha}, not the recorded one`,
    );
}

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
  await page.goto("http://localhost:5180/");
  await page.waitForFunction(() => typeof window.bake === "function");
  const png = (dataUrl) => Buffer.from(dataUrl.split(",")[1], "base64");
  for (const [name, sheet] of Object.entries(SHEETS)) {
    if (args.only && args.only !== name) continue;
    const result = await page.evaluate((name) => window.bake(name), name);
    console.log(
      JSON.stringify({
        sheet: name,
        frame: result.frame,
        frames: result.frames,
        origin: result.origin,
      }),
    );
    for (const [i, image] of result.images.entries()) {
      const file = sheet.teams ? `${name}-${i}.png` : `${name}.png`;
      const baked = png(image);
      if (!check) {
        await mkdir(game, { recursive: true });
        await mkdir(review, { recursive: true });
        await writeFile(path.join(game, file), baked);
        console.log(`${file} ${(baked.length / 1024).toFixed(0)} KB`);
        continue;
      }
      const committed = await readFile(path.join(game, file));
      if (baked.equals(committed)) {
        console.log(`${file} identical to the committed sheet`);
        continue;
      }
      const diff = await page.evaluate(
        ([a, b]) => window.compare(a, b),
        [image, `data:image/png;base64,${committed.toString("base64")}`],
      );
      const within =
        diff.sameSize &&
        diff.largest <= TOLERANCE.largest &&
        diff.differing / diff.total <= TOLERANCE.share;
      console.log(
        `${file} ${within ? "within tolerance" : "DIFFERS"}: ` +
          `${diff.differing} of ${diff.total} pixels differ, largest channel difference ${diff.largest}`,
      );
      failed ||= !within;
    }
  }
} finally {
  await browser.close();
  await server.close();
}
if (failed) process.exit(1);
