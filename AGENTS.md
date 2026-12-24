# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- Read `docs/spec.md` first: it describes the whole product.
- Each change has `docs/changes/<branch name>/intent.md` and `plan.md`. Read only the current change's folder.
- Follow `docs/STANDARDS.md` when writing code.
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far

Update `docs/STATUS.md` when you finish a piece of work

## Testing

`npm run check` runs formatting checks, lint, type checks, gitleaks, unit tests with coverage, and Playwright end-to-end tests. Run it before calling any work done, and fix failures until it passes. `npm run check:quick` runs the same checks without end-to-end tests. `npm run format` fixes frontend and backend formatting. `npm test` also runs all tests. Lefthook formats staged files and runs lint, type checks and gitleaks before commits (no tests). Copilot hooks run `npm run check:quick` at turn end and block edits to `.env`. Setup and browser notes are in `docs/STATUS.md`.
