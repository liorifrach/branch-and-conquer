import { createHash } from "node:crypto";

export function matchEvidence(bytes) {
  const report = JSON.parse(bytes.toString());
  let passedTests = 0;
  function visit(suite) {
    for (const spec of suite.specs ?? [])
      for (const test of spec.tests ?? []) {
        if (
          test.expectedStatus === "passed" &&
          test.results?.length &&
          test.results.every((result) => result.status === "passed")
        )
          passedTests++;
      }
    for (const child of suite.suites ?? []) visit(child);
  }
  visit(report);
  if (
    !passedTests ||
    report.errors?.length ||
    report.stats?.unexpected !== 0 ||
    report.stats?.skipped !== 0 ||
    report.stats?.flaky !== 0
  )
    throw new Error(
      "Complete-match verification must actually pass; skipped, empty, flaky, or failed runs are not evidence",
    );
  return {
    passedTests,
    reportDigest: createHash("sha256").update(bytes).digest("hex"),
  };
}
