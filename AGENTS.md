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

`npm test` runs everything and exits non-zero if any test fails: pytest (backend), Vitest (frontend), then Playwright end-to-end tests on Chrome, Edge, Firefox and WebKit. Run it before calling any work done, and fix failures until it passes. `npm run test:api`, `npm run test:web` and `npm run test:e2e` run one part. Setup and browser notes are in `docs/STATUS.md`.
