# Plan: repository quality checks

## Files that change

- Root `package.json` and lockfile for check orchestration, frontend tooling and Lefthook.
- Frontend ESLint, Prettier, TypeScript and Vitest configuration; frontend source and tests as required to meet checks.
- `pyproject.toml`, `uv.lock`, backend source and tests as required for Ruff, ty and coverage.
- `.gitleaks.toml`, `lefthook.yml`, `.github/hooks/`, `AGENTS.md`, and `docs/STATUS.md`.
- This change's intent and plan.

## Order of work

1. Add frontend lint, format, type-check and 80% coverage gates; fix findings without weakening rules.
2. Add backend Ruff formatting/lint/complexity, ty and 80% coverage gates; fix findings without weakening rules.
3. Add root scripts for full and quick checks, formatting, and repository secret scanning; document the required commands.
4. Run `npm run check`, address any failures, and report its output.
5. Test the pre-commit hook with staged and unstaged fixtures; test both Copilot hook decisions with event fixtures.

## Risks

- Existing code may fail recommended lint or type rules; resolve the underlying issues rather than relaxing rules.
- Coverage thresholds may require meaningful tests for existing behavior.
- Gitleaks must scan history and the working tree without reporting the git-ignored `.env`.
- Copilot hooks require the Copilot harness and a trusted VS Code workspace; the VS Code hooks experience is in preview.
- End-to-end checks may depend on browser availability and take longer than quick checks.

## Proof

- Frontend Prettier check, ESLint, TypeScript, and Vitest coverage thresholds.
- Backend Ruff format/check (including C901 at 15), ty, and pytest coverage threshold.
- Gitleaks scan of repository history and working tree with the narrowly allowed `.env`.
- `npm run check:quick` and the complete `npm run check`.
- Lefthook staged-file formatting and pre-commit checks; Copilot turn-stop retry limit and `.env` write denial.
