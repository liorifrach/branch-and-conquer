// Downloads the CC0 Poly Haven PBR texture sets used by tools/render-studio/.
// Kept out of git so the repository stays lightweight; run once before rendering.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(here, "assets");

const TEXTURES = [
  { id: "grass_ground", res: "2k" },
  { id: "sparse_grass", res: "2k" },
  { id: "dark_rock_02", res: "2k" },
  { id: "brown_mud_02", res: "1k" },
  { id: "concrete_floor_worn_001", res: "1k" },
];

for (const { id, res } of TEXTURES) {
  const dir = path.join(outDir, id);
  await mkdir(dir, { recursive: true });
  const files = await (
    await fetch(`https://api.polyhaven.com/files/${id}`)
  ).json();
  for (const [channel, fileName] of [
    ["Diffuse", "albedo.jpg"],
    ["nor_gl", "normal.jpg"],
    ["Rough", "roughness.jpg"],
  ]) {
    const entry =
      files[channel]?.[res]?.jpg ||
      files[channel]?.["1k"]?.jpg ||
      files[channel]?.["1k"]?.png;
    if (!entry?.url) continue;
    const buf = Buffer.from(await (await fetch(entry.url)).arrayBuffer());
    await writeFile(path.join(dir, fileName), buf);
    console.log(
      `Fetched ${id}/${fileName} (${Math.round(buf.length / 1024)} KB)`,
    );
  }
}
