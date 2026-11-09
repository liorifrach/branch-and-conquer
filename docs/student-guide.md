# Getting started

Your first goal is to run the game, understand the shared codebase, and choose work you can explain and validate.

The shared goal is to make an amazing game with as few bugs as possible. You can propose anything that improves it, including entirely new features and changes to the architecture. Bring your own ideas and coordinate with your classmates so they fit together.

You can create new files, folders, classes, interfaces, packages, and entire systems. You do not have to work only within the existing files. Add or reorganize whatever your contribution needs; the project's current structure can evolve with your ideas.

## Set up your working copy

Clone the repository linked in the course and open its folder in your editor or AI coding agent. Install Node.js 24 and pnpm 11.25.0 if needed. The exact Node version is recorded in `.nvmrc`; if you use nvm, run `nvm install` followed by `nvm use`.

```sh
node --version
pnpm --version
pnpm install --frozen-lockfile
pnpm dev
```

Open the URL printed by Vite. Keep the development server running while you play or inspect changes. Stop it with Ctrl+C when finished. Development uses your local browser and does not require cloud accounts or credentials.

## Play before changing the game

Start a skirmish and use the Field manual to learn the controls. Observe resource delivery, unit production, movement, combat, and the match outcome. Make sure you can distinguish the existing behavior from the behavior your change will introduce.

Whenever you find a bug or have an idea to improve the game, [create a GitHub issue](https://github.com/dk8827/branch-and-conquer/issues/new/choose), even if you do not plan to work on it. Search first and contribute to the existing issue if it is already tracked. See [reporting bugs and ideas](../CONTRIBUTING.md#report-every-bug-and-improvement-idea) for what to include.

Run `pnpm check` to establish a passing baseline. Then read [the architecture](architecture.md) and [the contribution workflow](../CONTRIBUTING.md).

## Choose and coordinate work

Use the course GitHub issues for current tasks, dependencies, claims, and discussions. [Development directions](backlog.md) can help you propose useful work, but the issue's agreed acceptance criteria define your task.

Follow the claim process announced in class. If Professor AI is available in the repository, these commands work in issue comments:

| Command                  | Purpose                             |
| ------------------------ | ----------------------------------- |
| `/next`                  | Suggest up to three available tasks |
| `/claim 123`             | Request the claim on issue #123     |
| `/release 123`           | Release your claim on issue #123    |
| `/status`                | Check your active claim             |
| `/propose <description>` | Submit a proposal for consideration |
| `/help`                  | Show the command reference          |

Wait for claim confirmation before starting substantial work. A recommendation or proposal is not a claim. If a command receives no response, follow up on the issue or with the course staff. Professor AI is an AI coordinator; course staff handle approvals, disputes, and grading.

## Work with your agent and your classmates

Give your agent the issue and repository context, then review the implementation and tests it produces. You are expected to use AI agents and remain responsible for the contribution. Shared interfaces can change; coordinate with affected contributors and update the full integration in your PR.

You can improve or integrate another student's merged work. Read the earlier PR, reproduce the relevant behavior, and discuss the interaction. Link that work in your own PR and explain the improvement.

Review classmates' PRs as the game evolves. Keep related issues, PRs, and validation evidence linked so other contributors can follow your reasoning.

## After you open a PR

Maintainers review open PRs periodically, with no fixed review schedule. If everything looks good and the required checks pass, your PR will be merged into the shared game. If something needs fixing, the review will include comments and change requests explaining what to address.

Make the fixes on the same PR branch, rerun the relevant checks, and respond to the comments so the PR can be reviewed again. Ask for clarification on the PR if a request is unclear. See [review and integration](../CONTRIBUTING.md#5-review-and-integrate) for the full process.

## Common setup problems

| Problem                           | What to check                                                                                                                          |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm` is not found               | Install it with `npm install --global pnpm@11.25.0`, then reopen your terminal if necessary.                                           |
| Unsupported Node version          | Use Node 24, matching `.nvmrc` and `package.json`.                                                                                     |
| Port 5173 is occupied             | Open the URL Vite actually prints, or stop an old development server. Browser tests require port 5173.                                 |
| Playwright cannot find Chromium   | Run `pnpm exec playwright install chromium`. On Linux, use `pnpm exec playwright install --with-deps chromium`.                        |
| Installation rejects the lockfile | Confirm your branch and pnpm version. Discuss intentional dependency changes in the PR; do not discard the lockfile to hide the error. |
| A check fails on unchanged code   | Reproduce it on current `main`, record the command and error, and report it on GitHub.                                                 |
