# Contributing to Branch & Conquer

Build an amazing game together, with as few bugs as possible. You can create new files, folders, classes, interfaces, packages, and entire systems; reorganize or replace existing code; and propose entirely new directions. Coordinate changes that affect classmates and keep the combined game working.

## Report every bug and improvement idea

Whenever you find a bug or have an idea, [create a GitHub issue](https://github.com/dk8827/branch-and-conquer/issues/new/choose), even if you will not implement it. Search first and add evidence or suggestions to an existing issue when it already covers the finding.

Use **Bug report** for expected behavior, observed behavior, and reproduction steps. The game's Field manual links to a report with the build identifier filled in and offers a diagnostic JSON download. Review the file before attaching it: it contains game state, recent commands, and browser information. If reproduction is uncertain, explain what you observed and what remains unknown.

Use **Improvement idea** for a quick suggestion and why it would help. You do not need a finished design, acceptance criteria, or a testing plan to share an idea. Use **Implementation proposal** when you are ready to develop the scope, dependencies, acceptance criteria, and validation approach. Discuss those details on the same issue as an idea develops; a second issue is optional.

Reporting an issue does not reserve the work or commit you to implementing it.

## 1. Claim and coordinate

Choose an issue or open one for your contribution. Check its assignee, comments, related issues, and open PRs before starting.

Assign yourself and comment that you are taking it on, with a brief description of the intended change. If you cannot assign yourself, an explicit claim comment is enough; a maintainer can add the assignment later. An existing assignment or earlier uncontested claim takes precedence. Coordinate overlapping work rather than implementing the same task independently. When you stop working on it, remove your assignment or leave a release comment.

Ordinary contributions can begin once the claim is recorded; there is no bot confirmation to wait for. Discuss large architectural changes and shared-interface changes with affected contributors and maintainers before committing to the approach. Split larger ideas into reviewable steps and link dependencies.

Labels help people scan the queue: `idea` for discussion, `ready` for a scoped task, `in-progress` for active work, and `needs-review` for an open PR awaiting review. Keep them and the issue's assignee current. These are coordination aids, not contribution quotas.

## 2. Develop on a branch

Start from current `main` and use a branch or fork. Give your AI coding agent the issue, this workflow, and the relevant architecture. You remain responsible for understanding the generated code, its design decisions, interactions, tests, and limitations.

Keep the PR focused. Create modules where they give behavior a clear responsibility. Update all affected consumers when changing a shared contract, and update documentation and asset attribution when relevant. See [the source map](docs/collaboration.md).

## 3. Validate

Run `pnpm check`. For gameplay or interface changes, also run `pnpm test:browser` and `pnpm test:production` after building. Play the affected behavior. New rules need meaningful interaction scenarios; repaired bugs need a regression case that fails before the fix. Measure performance changes before and after.

Use [the testing guide](docs/testing.md) for commands, diagnostics, browser checks, and complete-match validation. Report failed or unavailable checks honestly.

## 4. Open a PR

Link the issue. Explain the problem, resulting behavior, important design decisions, integration effects, validation evidence, and remaining limitations. Include screenshots or a recording when useful. Link classmates' earlier work when extending, repairing, or integrating it.

Use a draft while work is incomplete or blocked. When ready, request a maintainer review and label it `needs-review`. Classmate reviews are welcome: inspect the change and relevant behavior, check its evidence, and give specific feedback. AI-assisted reviews still need your judgment.

## 5. Review and integrate

Maintainers review PRs periodically, without a fixed schedule. If the contribution fits the shared game, the review is satisfactory, and required checks pass, it can be merged. Otherwise, reviewers leave comments and change requests explaining what to fix.

Push fixes to the same PR branch, rerun relevant checks, and reply to the comments. Ask for clarification on the PR when needed, then request another review. Resolve conversations once their concerns have been addressed. Only maintainers merge into `main`; students must not merge their own PRs or bypass checks. Changes to shared contracts, workflows, dependencies, and publishing require maintainer review.

After merging, keep related issues current. Your contribution becomes part of the shared game, and classmates can extend, repair, optimize, or replace it.
