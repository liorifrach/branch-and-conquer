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
  const png = (dataUrl) => Buffer.from(dataUrl.split(",")[1], "base64");
  console.log(
    JSON.stringify({
      seconds: (Date.now() - started) / 1000,
      triangles: result.triangles,
      frame: result.frame,
      directions: result.directions,
      origin: result.origin,
    }),
  );
  for (const team of [0, 1]) {
    const baked = png(result.sheets[team]);
    if (!check) {
      await mkdir(game, { recursive: true });
      await writeFile(sheetPath(team), baked);
      console.log(`soldier-${team}.png ${(baked.length / 1024).toFixed(0)} KB`);
      continue;
    }
    const committed = await readFile(sheetPath(team));
    if (baked.equals(committed)) {
      console.log(`soldier-${team}.png identical to the committed sheet`);
      continue;
    }
    const diff = await page.evaluate(
      ([a, b]) => window.compare(a, b),
      [
        result.sheets[team],
        `data:image/png;base64,${committed.toString("base64")}`,
      ],
    );
    const within =
      diff.sameSize &&
      diff.largest <= TOLERANCE.largest &&
      diff.differing / diff.total <= TOLERANCE.share;
    console.log(
      `soldier-${team}.png ${within ? "within tolerance" : "DIFFERS"}: ` +
        `${diff.differing} of ${diff.total} pixels differ, largest channel difference ${diff.largest}`,
    );
    failed ||= !within;
  }
  if (!check) {
    const review = path.join(repo, "output/sprite-baker");
    await mkdir(review, { recursive: true });
    await writeFile(
      path.join(review, "contact-sheet.png"),
      png(result.contact),
    );
  }
} finally {
  await browser.close();
  await server.close();
}
if (failed) process.exit(1);
