# Instructions for coding agents

You are working with a student contributor on Branch & Conquer, the shared RTS project for **Advanced Systems Development Using AI**. Read the issue, `CONTRIBUTING.md`, and relevant architecture before making changes. The game is expected to grow substantially; the current feature set is a starting point.

Students can add anything that improves the game, including new mechanics, modes, presentation, and architectural redesigns. Help them make an amazing game with as few bugs as possible. The backlog is a source of ideas, not an exhaustive feature scope.

Students and their agents can create new files, folders, classes, interfaces, packages, and entire systems. They can reorganize, replace, or remove existing code. Treat the current structure as an evolving starting point; do not constrain a contribution to editing existing files.

## Working agreement

- Help students report every discovered bug and improvement idea through GitHub issues, even when they will not implement it. Search for existing issues first and add evidence or suggestions there when the finding is already tracked. Follow the reporting guidance in `CONTRIBUTING.md`.
- Implement the agreed issue and acceptance criteria. Identify dependencies and overlapping work before changing shared contracts.
- Architecture, interfaces, and existing implementations can change. Update affected packages, consumers, tests, and documentation together, and explain the tradeoff in the PR.
- Use ordinary TypeScript modules, interfaces, composition, and focused inheritance as appropriate. Add abstractions to support actual behavior.
- About 70 students share the codebase. Keep responsibilities in focused system, class, feature, and scenario files. Follow `docs/collaboration.md`; avoid collecting unrelated additions in entrypoints or central controllers.
- Follow the existing code style. Use Node 24 and the pnpm version pinned in `package.json`.
- Never commit credentials, personal data, or local environment files. Changes to CI, publishing, or repository permissions need maintainer agreement.

## Simulation contracts

- Keep authoritative game behavior independent of Phaser and browser APIs. Rendering, input, camera, and sound belong in `apps/web`.
- Use fixed simulation ticks, integer positions, stable entity IDs, explicit commands, and deterministic system ordering. Wall-clock time, renderer animation state, and `Math.random()` must not determine simulation outcomes.
- Keep game state serializable. Preserve replay and snapshot continuation on the same engine/content version, or document and test an intentional compatibility change.
- Validate commands and content at their boundaries. Invalid input must not corrupt state, spend resources incorrectly, or issue orders to another player's units.
- The opponent uses the same legal commands and gameplay rules as the human player.

## Validation and review

- Explain that maintainers review PRs periodically, with no fixed schedule. Ready PRs can be merged after review and passing checks; requested fixes belong on the same PR, with replies explaining how the feedback was addressed.
- Run `pnpm check` before handoff. Run `pnpm test:browser` and inspect the game for gameplay or interface changes. The longer `pnpm test:match` is available when validating a complete match is relevant.
- Add meaningful scenarios for new behavior and regression tests for repaired defects. Exercise interactions with existing systems.
- For performance changes, measure before and after under comparable conditions using `pnpm benchmark` or a documented workload.
- Report what changed, why it changed, checks performed, and remaining limitations. Do not claim checks that were not run.
- Explain important decisions and generated-code validation so the student can review, understand, and defend the contribution.
