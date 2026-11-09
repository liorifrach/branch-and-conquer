# Contributing to Branch & Conquer

Your PR joins a game that the whole class is changing. Coordinate the work, make the behavior reviewable, and keep the shared game working.

You can propose any addition or change. The goal is an amazing, enjoyable game with as few bugs as possible. New ideas, ambitious redesigns, careful repairs, and visual polish all help. Use issues and PRs to coordinate implementation and demonstrate that the result integrates with the game.

## Report every bug and improvement idea

Whenever you find a bug or have an idea to improve the game, [create a GitHub issue](https://github.com/dk8827/branch-and-conquer/issues/new/choose), even if you will not implement it yourself. Search existing issues first. If the same bug or idea is already tracked, add your evidence or suggestions to that issue.

- For a bug, use the bug report form. Describe what you expected, what happened, and how to reproduce it. Include screenshots, errors, and your browser or game version when useful. If reproduction is uncertain, say what you observed and what remains unknown.
- For an idea, use the contribution proposal form. Explain the change and how it would improve the game. Early ideas are welcome: describe open questions when the design, acceptance criteria, or validation approach is not yet settled.

Opening an issue does not claim the work or commit you to implementing it. It makes the finding available for classmates to discuss, investigate, and build on.

## 1. Agree on the work

Choose an available GitHub issue or propose a change. Describe the objective, affected systems, dependencies, acceptance criteria, and how you will test it. Confirm the claim using the process announced in class before starting substantial work. The default is one active claim per student.

Check related issues and open PRs. If two changes touch the same interface, agree on the contract and order of integration with the other contributor. Raise blockers on the issue so others can respond.

Refactors, replacements, and shared-system changes are valid contributions. Discuss architectural changes with maintainers before committing to an approach that other work will depend on.

## 2. Develop on a branch

Start from an up-to-date `main`, then work in a branch or fork. Use your AI coding agent to inspect and develop the change. Review the resulting code and behavior yourself: you should be able to explain its decisions, interactions, tests, and limitations.

Keep the PR focused on its agreed objective. Include all affected consumers when changing a shared contract. Changes to the interface, architecture, controls, or assets should include the relevant documentation and attribution.

Create new files, folders, classes, interfaces, packages, or entire systems whenever your idea calls for them. You are not limited to editing existing files or preserving the current structure. You can reorganize, replace, or remove code as part of your contribution. Keep responsibilities clear, coordinate affected integrations, and split large changes into reviewable steps. See [working together](docs/collaboration.md) for the current source layout and coordination practices.

## 3. Validate the result

Run `pnpm check`. For gameplay or interface changes, also run `pnpm test:browser` and try the behavior in the game. Add scenarios that verify new rules and interactions; for a repair, include a regression case demonstrating the defect and its correction. Measure performance changes before and after.

Use the [testing guide](docs/testing.md) for commands, browser setup, benchmarks, and full-match validation. Record failed or unavailable checks as well as successful ones.

## 4. Open a pull request

Link the issue and describe the problem and resulting behavior. Include important design decisions, integration effects, validation evidence, and remaining limitations. Add screenshots or a short recording when they help a reviewer assess a visual or interactive change.

When building on a classmate's work, link the earlier PR and explain what you repaired, improved, or integrated.

Use a draft PR when you need early feedback or have an unresolved dependency. Make clear what is ready to review and what remains unfinished.

## 5. Review and integrate

Maintainers review open PRs periodically. If everything looks good and the required checks pass, your PR will be merged. If changes are needed, reviewers will leave comments and change requests explaining what you should fix. There is no fixed review schedule.

Ask a classmate for a review. As a reviewer, inspect the diff and relevant behavior, assess integration risks, and check whether the evidence supports the claimed result. AI-assisted analysis is welcome; you remain accountable for the review you submit. Give specific feedback and explain the basis for approval.

Read the review comments, make the requested fixes, and push them to the same PR branch. Reply to explain what changed or ask for clarification when needed, rerun the relevant checks, and mark the PR ready for another review. Resolve review conversations once the concern has been addressed. Changes go through CI and human review. Shared-contract, CI, and deployment changes also need the designated maintainer's review. Follow the repository's merge process; do not merge your own PR or bypass checks.

Once merged, your implementation belongs to the shared project. Classmates may extend, repair, optimize, or replace it. Help them understand the work and update related issues when an integration changes the plan.
