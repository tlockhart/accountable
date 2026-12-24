# Intent: repository quality checks

## Problem

The repository has no single, enforced set of formatting, lint, complexity, type, secret-scanning and coverage checks. Findings are easy to miss or discover late.

## Proposed outcome

Provide `npm run check` for all requested checks, `npm run check:quick` for the same checks without end-to-end tests, and `npm run format` to fix frontend and backend formatting. Lefthook formats staged files and runs fast pre-commit checks; Copilot hooks run the quick suite at turn end and prevent `.env` edits.

## Constraints

- Enforce the recommended TypeScript, React Hooks and accessibility lint rules.
- Limit cyclomatic complexity to 15 per function in both frontend and backend.
- Enforce at least 80% unit-test coverage separately for the frontend and backend.
- Scan the repository with gitleaks while allowing only the git-ignored `.env`.
- Pre-commit checks omit tests; the turn-end check blocks once on failure, then allows stopping.
- Prevent writes to `.env`.
- Do not weaken checks to accommodate existing findings.

## Success criteria

1. `npm run check` passes formatting, lint, complexity, type checks, gitleaks, unit tests with coverage, and end-to-end tests, failing if any check fails.
2. `npm run check:quick` runs the same checks except end-to-end tests.
3. `npm run format` fixes formatting for frontend and backend.
4. `AGENTS.md` documents the required check command.
5. Pre-commit and supported Copilot agent hooks enforce their respective checks and restrictions.
