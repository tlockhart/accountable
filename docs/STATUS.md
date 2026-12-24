The MVP in `docs/changes/mvp/plan.md` is built through Phase 5. Phase 6 (hardening and sign-off) is partly done; what remains is listed at the end.

The MVP intent and plan now live in `docs/changes/mvp/`; `docs/spec.md` describes the whole product, and new changes have their own documentation folders. `AGENTS.md` points to `docs/STANDARDS.md`, and `docs/REVIEW.md` checks changes against it.

## How to run it

Needs Node 22 or later (26, the current LTS, is recommended; `.nvmrc` says so, `nvm use`) and `uv` (Python 3.12 is picked up from `.python-version`).

```
npm install            # once
npm run dev            # starts both and prints the address to open (usually http://localhost:5173)
npm run seed           # reset the database to the sample data
npm test               # pytest, Vitest, then Playwright on every browser project
npm run check           # formatting, lint, types, gitleaks, unit coverage and end-to-end tests
npm run check:quick     # the same checks, without end-to-end tests
npm run format          # fix frontend and backend formatting
npm run test:api       # pytest only
npm run test:web       # Vitest only
npm run test:e2e       # Playwright only
```

GitHub Actions runs `.github/workflows/ci.yml` on every branch push. It scans the repository with Gitleaks before installing Node and uv, then runs `npm run check` and uploads the Playwright report if that check fails.

The checked-in Python lock references a company package mirror that GitHub-hosted runners cannot reach. CI resolves the lock against public PyPI before running the checks; it retains compatible locked versions where available, but its generated lock can differ. Public-PyPI resolution and unit checks passed on GitHub Actions, but Playwright timed out waiting for a web server. The test frontend now explicitly binds to `127.0.0.1`, matching Playwright's health checks even when `localhost` resolves to IPv6; CI also logs web-server startup diagnostics. The fix still needs a GitHub Actions run.

The database is `data/accountable.db` (created and filled with sample data when it doesn't exist). `ACCOUNTABLE_DB` points the backend at another file. The end-to-end tests start their own backend, frontend and database files in `e2e/.data/`, plus a second app with about 10,000 records of each kind for the speed check.

First run of the browser tests: `npx playwright install chromium firefox webkit` (and `npx playwright install chrome msedge` for the Chrome and Edge channels, which needs admin rights). The Playwright config checks which browsers can start. A missing Chrome or Edge runs on Playwright's Chromium instead, and a WebKit that can't start (missing system libraries) is skipped; each prints an `[e2e] WARNING`. Set `ACCOUNTABLE_E2E_STRICT=1` to make those errors, for CI where all four must run. The tests use ports 8100, 5273, 8200 and 5274, so stop any other test run first.

## What is done

- **Phase 0 (setup):** root `package.json` with `frontend` as a workspace, `pyproject.toml` and `uv.lock`, Node 26, Playwright browsers, and the five spec corrections applied to `docs/spec.md` (contact `status` column, concern intro, contact-only activities deleted with the contact, contact cleared from deals when its organization changes or the organization is deleted, API money in cents).
- **Phase 1 (backend):** FastAPI and SQLAlchemy Core in `backend/app/`, grouped by feature. Tables and indexes, foreign keys on every connection, stage and probability rules, `won_at`, close-date fill, validation, duplicate warnings, delete impact and delete rules, options endpoints, search/sort/filter/paging, seed script (12 organizations, 30 contacts, 40 deals, 60 activities) that also runs when the database is new.
- **Phase 2 (frontend foundation):** brand tokens, bundled fonts, sidebar shell, data table, drawer forms (React Hook Form and Zod), delete confirmations with counts, duplicate warning with "Save anyway", and the Organizations, Contacts and Deals pages.
- **Phase 3:** activities, timelines (organization timeline without duplicates), organization, contact and deal detail pages, "Log activity", follow-up chips.
- **Phase 4:** pipeline board per mockup D: ribbon, column totals, dnd-kit drag and keyboard moves, "Move to stage" menu, optimistic update with rollback, 50 cards per column page, `POST /deals/{id}/move` in one transaction with renumbering.
- **Phase 5:** dashboard per mockup D, computed in SQL: revenue and deals won by month (local months, zero months included), headline figures, open pipeline by stage, value reaching each stage, follow-ups with "Done", recent activity, period picker.

## Tests

`npm run check` passes: 86 backend tests at 94.79% branch-aware coverage, 75 frontend tests at 93.19% statements/lines, 87.31% branches and 80.83% functions, and 141 Playwright tests. ESLint reports one non-failing React Compiler warning for TanStack Table.

- `npm run check:quick` passes after adding the hook tests: 86 backend tests, 75 frontend tests, and 9 hook tests; formatting, lint, type checks, gitleaks, and both coverage thresholds pass.
- pytest (86 tests, `backend/tests/`): stage rules, move and ordering, validation, duplicates, delete rules, activities, timelines, lists, dashboard (including a non-UTC month boundary), seed, foreign keys, and a 10,000-record timing check. They also pass under other time zones (`TZ=Asia/Tokyo`).
- Vitest (`frontend/src`, beside the code): formatting, late and overdue logic, forms and validation, table behavior, delete messages, timeline and activity drawer, detail page, pipeline moves and rollback, dashboard panels.
- Playwright (`e2e/`, 8 areas matching the plan): passes on Playwright's Firefox and Chromium and on the 10,000-record app. Chrome, Edge and WebKit are configured but have not been run (see below).

## Hooks

- `lefthook run pre-commit` passed with a deliberately unformatted staged JavaScript fixture and a matching unstaged fixture. Only the staged file was formatted; lint, types, and gitleaks passed. The Python formatter was skipped because no Python file was staged, and tests are not part of the hook.
- `npm run test:hooks` passes all 9 event-fixture tests, covering `.env` edit denial, `.env.example` allowance, and the Stop hook blocking a failing quick check once before allowing the next stop without rerunning it.
- Copilot hooks are configured in `.github/hooks/accountable.json`. VS Code Copilot supports these hooks in public preview with a trusted workspace. The current coding-agent session did not provide a way to verify that the VS Code host loaded and invoked them live; their command behavior and event responses were tested directly.

## Review findings (branch `mvp` against `main`, per `docs/REVIEW.md`)

No Important findings. Seven nits, all fixed:

1. Duplicate warnings return 409 until `confirm_duplicate: true` is sent; `docs/spec.md` now says so.
2. Expected revenue rounded differently per deal and per stage total. Both now round half up per deal (in SQL for the board totals), so totals equal the sum of the deals.
3. Deleting an organization now updates `updated_at` on the deals it clears.
4. After a move succeeds, the pipeline board and its cached card pages are refetched so other pages of a column show the server order and the totals match.
5. `package.json` `engines` is Node 22 or later (the dev machine has 22); the spec, `docs/TECH_STACK.md` and this file say the same, and Node 26 stays recommended via `.nvmrc`.
6. Added regression tests for the half-up rounding and for `updated_at` changing when an organization delete clears deals.
7. The second review also noted the totals-not-refetched point; covered by fix 4.

## Not done or not verified yet

- **Chrome, Edge and WebKit runs.** This machine has no Chrome or Edge and WebKit is missing system libraries, so `npm test` runs those projects on Playwright's Chromium (Chrome, Edge) and skips WebKit, with warnings. Run it with `ACCOUNTABLE_E2E_STRICT=1` on a machine that has all four. Chromium (the engine under Chrome and Edge) and Firefox pass.
- **Hands-on check (criterion 10)** in real Chrome, Edge, Firefox and Safari, by eye against the brand and mockup D, has not been done. It needs a person.
- **Phase 6 polish still to do:** a keyboard and focus review (focus is returned from drawers, and cards can be moved by keyboard, but the full pass has not been done), and a check of the query plans at 10,000 records (screens load in under about 1.5 seconds there, but the plans haven't been examined).
- **`frontend/tsconfig.json`** could not be created here (blocked by the organization's content policy), so there is no `tsc` script. Type checking was done with `tsc` command-line flags over `frontend/src`; add a `tsconfig.json` and a `typecheck` script when convenient.
- **`pyproject.toml` pins SQLAlchemy to 2.0.50–2.0.52**, because newer wheels are not available from the company package mirror used to build the lock. Relax the pin where the public index is reachable.
- Moving a card with the "Move to stage" menu into a column that has more than one page shows it on the current page until the cards refetch; the server puts it at the end of the column.

## Earlier notes (written before the build)

The project has not yet started. The MVP intent has been clarified for deletion behavior, close dates, stage probabilities, dashboard period and organization timelines. A follow-up interview then added data rules (required fields, validation, duplicate warnings), activity linking and timeline scope, read-only stage-change entries, follow-up handling, dashboard period presets and won-date revenue, pagination, browser support, and scale/speed targets.

`docs/spec.md` now holds the MVP requirements and design, with open concerns listed at the top.

Brand guidance has been moved from `docs/BRAND.md` to the project skill `.agents/skills/brand/SKILL.md`.
Three HTML mockups of the dashboard and pipeline are in `docs/mockups/` (A: sidebar, B: top bar and compact, C: dark), each with a Playwright screenshot of both views beside it.

Mockup D (`docs/mockups/mockup-d-combined.html`) combines the chosen parts: the Revenue won chart from A as the main visual, the follow-ups column on the right, a vertical sales funnel, and the Mockup B kanban board.

Mockup D is confirmed as the design for the dashboard and pipeline. Mockups A, B and C stay in `docs/mockups/` for reference only.

`docs/spec.md` now matches mockup D (dashboard layout, vertical funnel, kanban style, funnel drawn without Recharts).
