import {
  existsSync,
  lstatSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { resolve, relative, sep } from "node:path";

function contained(root, path) {
  const rel = relative(root, path);
  return (
    rel !== "" &&
    rel !== ".." &&
    !rel.startsWith(".." + sep) &&
    !rel.startsWith(sep)
  );
}
function directDirectory(path) {
  return (
    existsSync(path) &&
    !lstatSync(path).isSymbolicLink() &&
    lstatSync(path).isDirectory()
  );
}
function readResult(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}

export function pruneSnapshots(
  directory,
  {
    pinned = [],
    activeSources = [],
    keepSuccessful = 6,
    keepFailed = 4,
    dryRun = true,
  } = {},
) {
  if (!directDirectory(directory)) return { dryRun, pruned: [], protected: [] };
  const root = realpathSync(directory);
  activeSources = activeSources.map((source) => {
    for (const prefix of ["/host_mnt/", "/run/desktop/mnt/host/"])
      if (source.startsWith(prefix)) source = "/" + source.slice(prefix.length);
    return existsSync(source) ? realpathSync(source) : resolve(source);
  });
  const protectedRevisions = new Set(pinned);
  for (const source of activeSources) {
    const rel = relative(root, resolve(source));
    const first = rel.split(sep)[0];
    if (contained(root, resolve(source)) && /^[a-f0-9]{40}$/.test(first))
      protectedRevisions.add(first);
  }
  const runs = readdirSync(root)
    .filter((name) => /^[a-f0-9]{40}$/.test(name))
    .map((revision) => {
      const dir = resolve(root, revision);
      if (!directDirectory(dir)) return null;
      const result = readResult(resolve(dir, "result.json"));
      return {
        revision,
        dir,
        result,
        completedAt:
          Date.parse(result?.finishedAt ?? result?.completedAt ?? "") ||
          lstatSync(dir).mtimeMs,
      };
    })
    .filter(Boolean);
  const successes = runs
    .filter((x) => x.result?.passed === true)
    .sort((a, b) => b.completedAt - a.completedAt);
  for (const run of successes.slice(0, keepSuccessful))
    protectedRevisions.add(run.revision);
  const failed = runs
    .filter(
      (x) =>
        x.result?.passed === false &&
        /^[a-f0-9]{64}$/.test(x.result.logDigest ?? ""),
    )
    .sort((a, b) => b.completedAt - a.completedAt);
  for (const run of failed.slice(0, keepFailed))
    protectedRevisions.add(run.revision);
  if (
    activeSources.some(
      (source) => resolve(source) === root || contained(resolve(source), root),
    )
  )
    for (const run of runs) protectedRevisions.add(run.revision);
  const report = { dryRun, pruned: [], protected: [...protectedRevisions] };
  for (const run of runs) {
    // Incomplete runs stay untouched. Old failures keep source, build, traces,
    // screenshots and logs; only their reinstallable dependencies are removed.
    if (
      (!run.result?.passed && !failed.includes(run)) ||
      protectedRevisions.has(run.revision)
    )
      continue;
    const work = resolve(run.dir, "source");
    if (!directDirectory(work) || !contained(root, realpathSync(work)))
      continue;
    const targets = [];
    function walk(path, depth = 0) {
      if (depth > 20)
        throw new Error(
          "Snapshot nesting is unexpectedly deep; cleanup refused",
        );
      for (const entry of readdirSync(path, { withFileTypes: true })) {
        if (
          [
            ".git",
            "output",
            "test-results",
            "playwright-report",
            "dist",
          ].includes(entry.name)
        )
          continue;
        const file = resolve(path, entry.name);
        if (entry.name === "node_modules") targets.push(file);
        else if (entry.isDirectory() && !entry.isSymbolicLink())
          walk(file, depth + 1);
      }
    }
    walk(work);
    const dist = resolve(work, "apps/web/dist");
    if (run.result.passed && existsSync(dist)) targets.push(dist);
    for (const path of targets) {
      const parent = realpathSync(resolve(path, ".."));
      if (
        !contained(work, path) ||
        (parent !== work && !contained(work, parent))
      )
        throw new Error("Cleanup target escaped the snapshot");
      if (!dryRun) rmSync(path, { recursive: true, force: true });
    }
    if (targets.length) {
      const record = {
        revision: run.revision,
        targets: targets.map((path) => relative(run.dir, path)),
        prunedAt: new Date().toISOString(),
      };
      if (!dryRun)
        writeFileSync(
          resolve(run.dir, "pruned.json"),
          JSON.stringify(record, null, 2) + "\n",
        );
      report.pruned.push(record);
    }
  }
  return report;
}
