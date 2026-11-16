import {
  existsSync,
  readFileSync,
  writeFileSync,
  renameSync,
  appendFileSync,
  mkdirSync,
} from "node:fs";
import { resolve } from "node:path";

const revisionPattern = /^[a-f0-9]{40}$/;
const versionPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
export function emptyRelease() {
  return {
    schema: 1,
    mode: "active",
    releases: [],
    quarantined: [],
    attempt: null,
  };
}
export function assertMayPublish(state, revision, recovery = false) {
  if (!revisionPattern.test(revision))
    throw new Error("Invalid release revision");
  if (state.quarantined.includes(revision))
    throw new Error(
      "Quarantined revision cannot be published; verify a new repair commit",
    );
  if (state.mode === "frozen" && !recovery)
    throw new Error("Releases are frozen; use a verified recovery release");
  if (state.mode === "frozen" && state.freezeKind === "operator")
    throw new Error(
      "A deliberate operator hold must be explicitly resumed; recovery cannot override it",
    );
  if (
    state.mode === "frozen" &&
    recovery &&
    state.lastGood?.revision === revision
  )
    throw new Error(
      "A deliberate pause of known-good main needs resume; recovery must verify a new repair revision",
    );
  if (
    state.attempt &&
    state.attempt.phase !== "complete" &&
    state.attempt.revision !== revision &&
    !recovery
  )
    throw new Error(
      "A pending release must be reconciled before a different release",
    );
}
export function assertMayMerge(
  state,
  recovery = false,
  brokenIntegration = false,
) {
  if (state.mode === "frozen" && state.freezeKind === "operator")
    throw new Error(
      "A deliberate operator hold blocks all merging until explicitly resumed",
    );
  const pending =
    state.mode === "frozen" ||
    (state.attempt && state.attempt.phase !== "complete");
  if (recovery && !pending && !brokenIntegration)
    throw new Error(
      "Recovery merging requires a recorded integration or release problem",
    );
  // Current-main health is enforced independently by the integration guard.
  // Deployment and gallery state cannot establish or invalidate that proof.
}
export function freezeRelease(state, revision, reason, quarantine = false) {
  if (!reason?.trim()) throw new Error("A freeze needs a reason");
  if (quarantine && !revisionPattern.test(revision))
    throw new Error("Invalid quarantined revision");
  return {
    ...state,
    mode: "frozen",
    freezeKind: quarantine ? "incident" : "operator",
    reason,
    frozenAt: new Date().toISOString(),
    quarantined: [
      ...new Set([...state.quarantined, ...(quarantine ? [revision] : [])]),
    ],
  };
}
export function beginRelease(state, revision, recovery = false) {
  assertMayPublish(state, revision, recovery);
  const existing = state.attempt?.revision === revision ? state.attempt : null;
  return {
    ...state,
    attempt: {
      revision,
      previousGood: existing?.previousGood ?? state.lastGood ?? null,
      phase: existing?.phase ?? "verifying",
      startedAt: existing?.startedAt ?? new Date().toISOString(),
    },
  };
}
export function completeRelease(state, release) {
  if (
    !revisionPattern.test(release.revision) ||
    !versionPattern.test(release.versionId)
  )
    throw new Error(
      "A release needs a verified revision and Cloudflare version",
    );
  if (state.quarantined.includes(release.revision))
    throw new Error("A quarantined release cannot be marked good");
  return {
    ...state,
    mode: "active",
    freezeKind: null,
    reason: null,
    frozenAt: null,
    previousGood:
      [state.lastGood, state.previousGood, ...state.releases].find(
        (x) =>
          x &&
          x.revision !== release.revision &&
          !state.quarantined.includes(x.revision),
      ) ?? null,
    lastGood: release,
    releases: [
      release,
      ...state.releases.filter((x) => x.revision !== release.revision),
    ],
    attempt: {
      ...(state.attempt ?? {}),
      revision: release.revision,
      phase: "complete",
      completedAt: new Date().toISOString(),
    },
  };
}
export function rollbackTarget(state, revision) {
  const target = revision
    ? state.releases.find((x) => x.revision === revision)
    : state.attempt?.phase !== "complete" && state.attempt?.previousGood
      ? state.attempt.previousGood
      : state.previousGood;
  if (!target || !versionPattern.test(target.versionId))
    throw new Error(
      "No recorded known-good rollback target; keep releases frozen and investigate",
    );
  return target;
}
export function unexpectedProduction(state, live) {
  return Boolean(
    state.lastGood &&
    live &&
    live !== state.lastGood.revision &&
    !(state.attempt?.phase !== "complete" && live === state.attempt?.revision),
  );
}
export class ReleaseLedger {
  constructor(directory) {
    mkdirSync(directory, { recursive: true });
    this.path = resolve(directory, "release-state.json");
    this.journal = resolve(directory, "release-events.jsonl");
    this.state = existsSync(this.path)
      ? JSON.parse(readFileSync(this.path, "utf8"))
      : emptyRelease();
    if (
      this.state.schema !== 1 ||
      !["active", "frozen"].includes(this.state.mode) ||
      !Array.isArray(this.state.releases) ||
      !Array.isArray(this.state.quarantined)
    )
      throw new Error("Invalid release state; preserve it for recovery");
  }
  save(event, state) {
    const at = new Date().toISOString();
    writeFileSync(
      this.path + ".tmp",
      JSON.stringify({ ...state, updatedAt: at }, null, 2) + "\n",
    );
    renameSync(this.path + ".tmp", this.path);
    this.state = { ...state, updatedAt: at };
    appendFileSync(
      this.journal,
      JSON.stringify({
        at,
        event,
        mode: state.mode,
        reason: state.reason,
        attempt: state.attempt,
        lastGood: state.lastGood,
        rollback: state.rollback,
        quarantined: state.quarantined,
      }) + "\n",
    );
  }
}
