import { lstatSync, readFileSync, realpathSync } from "node:fs";
import { resolve, relative, sep } from "node:path";

export function readArtifact(work, name, limit = 5_000_000) {
  const root = realpathSync(work),
    path = resolve(root, name);
  const rel = relative(root, realpathSync(path));
  const stat = lstatSync(path);
  if (
    !rel ||
    rel === ".." ||
    rel.startsWith(".." + sep) ||
    stat.isSymbolicLink() ||
    !stat.isFile() ||
    stat.size > limit
  )
    throw new Error(
      "Artifact must be a bounded regular file inside the tested snapshot",
    );
  return readFileSync(path);
}
