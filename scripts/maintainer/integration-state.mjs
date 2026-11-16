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
const digestPattern = /^[a-f0-9]{64}$/;

export function emptyIntegration() {
  return { schema: 1, current: null, quarantined: [] };
}

export function assertMayVerifyMain(state, release, revision) {
  if (!revisionPattern.test(revision)) throw new Error("Invalid main revision");
  const previouslyHealthy =
    state.current?.revision === revision && state.current.status === "healthy";
  if (
    state.quarantined.includes(revision) ||
    (release.quarantined.includes(revision) && !previouslyHealthy)
  )
    throw new Error(
      "Quarantined main requires a new reviewed repair commit, not an unchanged rerun",
    );
}

export function verifiedIntegration(state, revision, tree, result) {
  if (
    !revisionPattern.test(revision) ||
    !revisionPattern.test(tree) ||
    result.main !== revision ||
    !result.passed ||
    !digestPattern.test(result.buildDigest ?? "") ||
    !digestPattern.test(result.logDigest ?? "") ||
    !digestPattern.test(result.harnessDigest ?? "") ||
    !digestPattern.test(result.requirementsDigest ?? "") ||
    !Number.isFinite(Date.parse(result.completedAt))
  )
    throw new Error(
      "Main health needs complete exact-revision verification evidence",
    );
  if (state.quarantined.includes(revision))
    throw new Error("Quarantined main cannot be marked healthy");
  return {
    ...state,
    current: {
      revision,
      tree,
      status: "healthy",
      buildDigest: result.buildDigest,
      logDigest: result.logDigest,
      harnessDigest: result.harnessDigest,
      requirementsDigest: result.requirementsDigest,
      imageId: result.imageId,
      verifiedAt: result.completedAt,
    },
  };
}

export function failedIntegration(state, revision, reason) {
  if (!revisionPattern.test(revision) || !reason?.trim())
    throw new Error("Main failure needs revision and reason");
  return {
    ...state,
    current: {
      revision,
      status: "failed",
      reason,
      failedAt: new Date().toISOString(),
    },
    quarantined: [...new Set([...state.quarantined, revision])],
  };
}

export function pendingIntegration(state, revision, tree) {
  if (!revisionPattern.test(revision) || !revisionPattern.test(tree))
    throw new Error("Invalid integrated commit");
  return { ...state, current: { revision, tree, status: "pending" } };
}

export function assertHealthyMain(state, revision, tree) {
  if (
    state.quarantined.includes(revision) ||
    state.current?.status !== "healthy" ||
    state.current.revision !== revision ||
    state.current.tree !== tree
  )
    throw new Error(
      "Current main is unverified or broken; verify-main or merge a focused recovery repair",
    );
}

export class IntegrationLedger {
  constructor(directory) {
    mkdirSync(directory, { recursive: true });
    this.path = resolve(directory, "integration-state.json");
    this.journal = resolve(directory, "integration-events.jsonl");
    this.state = existsSync(this.path)
      ? JSON.parse(readFileSync(this.path, "utf8"))
      : emptyIntegration();
    if (this.state.schema !== 1 || !Array.isArray(this.state.quarantined))
      throw new Error("Invalid integration state; preserve it for recovery");
  }
  save(event, state) {
    if (JSON.stringify(state) === JSON.stringify(this.state)) return;
    writeFileSync(this.path + ".tmp", JSON.stringify(state, null, 2) + "\n");
    renameSync(this.path + ".tmp", this.path);
    this.state = state;
    appendFileSync(
      this.journal,
      JSON.stringify({ at: new Date().toISOString(), event, ...state }) + "\n",
    );
  }
}
