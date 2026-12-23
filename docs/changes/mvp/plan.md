# Plan: the Accountable MVP

Source: `docs/changes/mvp/intent.md`, `docs/spec.md`. Stack: `docs/TECH_STACK.md`. No code is written yet; this is the plan for it.

## Files that change

The repository has no app code yet, so almost everything is new.

**Root and tooling**
- `package.json` (new): scripts `dev`, `test`, `seed`; `frontend` as a workspace. Uses a cross-platform runner (e.g. `concurrently`) so the commands work on Mac, Linux and Windows.
- `pyproject.toml`, `uv.lock` (new): Python 3.12, FastAPI, SQLAlchemy, Pydantic, uvicorn, pytest, httpx.
- `.gitignore` (edit): SQLite files, `node_modules`, Playwright reports.
- `docs/TECH_STACK.md` (edit): Playwright runs Chrome, Edge, Firefox and WebKit; Node LTS 26 (concern 7 and 12).
- `docs/STATUS.md` (edit): how to run the app; updated after every phase.
- `README.md`: untouched (the course's own guide).

**Backend (`backend/`)**
Grouped by feature, as in the Architecture section of `docs/spec.md`.

- `app/main.py`: creates the app and mounts each router.
- `app/core/`: `config.py`, `db.py`, `errors.py`, `dates.py`.
- `app/crm/organizations/`, `contacts/`, `deals/`, `activities/`: each with `tables.py`, `schemas.py`, `service.py`, `router.py`. The deals service holds stage and probability rules, card positioning and the move logic; the activities service holds timelines. Delete impact, duplicate warnings and the options endpoints sit in the feature they belong to.
- `app/pipeline/` and `app/dashboard/`: `router.py` and `service.py` with the board and dashboard queries.
- `app/seed/`: sample data.
- `tests/`: pytest files mirroring the app folders, with a test database set through `ACCOUNTABLE_DB`.

**Frontend (`frontend/`)**
- Vite, React and TypeScript config.
- `src/app/`: router, providers, layout shell and sidebar.
- `src/shared/`: `ui/` (data table, drawer, dialog, stage badge, late marker, empty/loading/error states), `lib/` (money and date formatters), `api/` (typed client), `styles/` (brand tokens, bundled `@fontsource` fonts).
- `src/features/organizations/`, `contacts/`, `deals/`, `activities/`, `pipeline/`, `dashboard/`: each with its own `api.ts` (TanStack Query hooks), `components/` and `pages/`. Forms, lists and detail pages live in their feature; the timeline lives in `activities/`.
- Vitest and Testing Library tests beside the code.

**End to end (`e2e/`)**
- `playwright.config.ts` (four browser projects; starts backend and frontend with its own database), shared helpers, spec files per area.

## Spec corrections

Fix these in `docs/spec.md` before Phase 1 starts (done in Phase 0).

1. **Contacts table has no `status` column.** The data model puts `CHECK in (lead, qualified, customer)` on the `organization_id` line. Add a `status` column (NOT NULL, default `lead`) with the check, and index it.
2. **Contradiction in the Concerns intro.** It says "One small point is still open", then ends with "Nothing is open." Remove the first sentence.
3. **Deleting a contact can orphan an activity.** `activities.contact_id` is `ON DELETE SET NULL` and `deal_id` may be null. A contact-only activity would then have neither, and would appear on no timeline. Decide: delete such activities along with the contact (and say so in the delete message), or keep them some other way. The plan assumes deleting them and counting them in the delete-impact message.
4. **Rule gaps for "a deal's contact must belong to its organization".** Not covered:
   - editing a contact's organization while deals use that contact;
   - deleting an organization, which clears the deal's organization but keeps its contact.
   Decide: clear the contact on those deals, or block the change. The plan assumes clearing `contact_id` on affected deals, and saying so in the confirmation.
5. **Units in the API.** The data model stores `value_cents`, but the API and pipeline totals don't say whether they return cents or dollars. State cents in the API, and format in the frontend.

## Order of work

Each phase ends with its tests passing and `docs/STATUS.md` updated.

**Phase 0: Setup**
- Upgrade Node to the current LTS (22 is installed). Create the root `package.json`, `pyproject.toml`, backend and frontend skeletons, the Vite `/api` proxy, and `npm run dev`, `npm test` and `npm run seed` stubs. Install Playwright browsers.
- Apply the spec corrections above to `docs/spec.md`.
- Done when `npm run dev` serves an empty app and `npm test` runs (and fails on a failing test).

**Phase 1: Backend foundation**
- Tables, constraints, indexes and per-connection foreign keys (`core/db.py`, with each feature's `tables.py`); `ACCOUNTABLE_DB`.
- Rules service: stage probabilities, Won/Lost close-date fill, `won_at` set and clear, late logic.
- CRUD, list (search, sort, filter, paging), validation, duplicate warnings, delete impact and delete rules (409 for an organization with contacts), options endpoints.
- Seed script (about 12 / 30 / 40 / 60 records, dates relative to today); auto-seed on a new database; `npm run seed` resets.
- pytest for all of the above.

**Phase 2: Frontend foundation**
- Brand tokens, fonts, sidebar shell, routes.
- Reusable table (search, sort, 50-row pages, pager), drawer forms with React Hook Form and Zod, delete confirmation with counts, duplicate warning with "Save anyway".
- Organizations, Contacts (status filter) and Deals (stage filter) tables, with add, edit and delete working against the API.
- Vitest for validation, formatting, late logic and table behavior.

**Phase 3: Detail pages, activities, timelines**
- Activity endpoints (stage-change entries return 403), timeline endpoints (organization timeline without duplicates).
- Detail pages for organization, contact and deal; "Log activity" drawer; follow-up chips; "Follow-up done" checkbox.
- Backend and frontend tests.

**Phase 4: Pipeline**
- `/pipeline`, `/pipeline/{stage}/cards` and `POST /deals/{id}/move` (stage, probability, close date, `won_at`, position, stage-change entry, board totals in one transaction); renumbering when positions get too close.
- Board per mockup D: ribbon, column headers with totals, cards, "+ Add deal" with stage preset, 50-per-column paging.
- dnd-kit drag, keyboard mode, "Move to stage" menu, optimistic update with rollback and error message.
- Backend and frontend tests.

**Phase 5: Dashboard**
- `/dashboard?period=` computed in SQL: revenue won and deals won by month (zero months included), headline figures, open pipeline by stage, value reaching each stage, follow-ups, recent activity.
- Page per mockup D: Recharts line and bar charts, horizontal stage bars, HTML/CSS funnel, period picker, "Done" buttons.
- Backend and frontend tests.

**Phase 6: Hardening and sign-off**
- Scale pass with about 10,000 records of each kind: check query plans and indexes, tune until every screen and action is about 1 second or less.
- Empty, loading and error states on every screen; keyboard and focus review; reduced motion.
- Full end-to-end suite on Chrome, Edge, Firefox and WebKit; zero console errors.
- Hands-on check in a real browser (including Safari and Edge) per criterion 10; final `docs/STATUS.md`.

## Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Node 22 installed; stack wants LTS 26 | Tooling mismatch | Upgrade in Phase 0 and record it in `STATUS.md`. |
| Card ordering with `position` (midpoint drops, collisions) | Cards jump or reset after refresh | Unit-test midpoint, first/last, empty column, and renumbering; e2e drag within a column plus refresh. |
| Optimistic move and totals drift from the server | Wrong figures on the board | Server returns totals and replaces the guess; test rollback on failure. |
| Moving across paged columns (50 per page) | Drop target ambiguous | Position is relative to `before_id`/`after_id` on the visible page; test a drop on page 2. |
| dnd-kit drag flakiness in Playwright, esp. WebKit and Firefox | Unreliable e2e | Use manual pointer events with steps in a helper; use the "Move to stage" menu for broad coverage and keep drag tests focused. |
| Stage and `won_at` rules duplicated between drag and PATCH | Inconsistent data | One service function used by both the move and PATCH endpoints. |
| Dashboard SQL ("value reaching each stage", month buckets, local vs UTC dates) | Figures that don't match the tables | Test against small known datasets; define "today" and local month boundaries once and inject them in tests. |
| SQLite foreign keys off by default | Cascade and restrict rules silently ignored | Enable the pragma on every connection; a test that fails if it is off. |
| Performance at 10,000 records (search with "contains", counts per organization) | Slow tables | Server paging, indexes from the spec, aggregate counts via grouped queries; timing test with seeded volume. |
| Date and time zones ("late", "this month", UTC activity times) | Off-by-one-day errors | Local-date helper on both sides; tests around midnight and month ends with an injectable clock. |
| Self-hosted fonts and offline use | Broken look with no internet | Bundle `@fontsource`; e2e check that no external requests are made. |
| WebKit is not Safari; Edge channel availability | Browser bugs missed | Hands-on check in Safari and Edge in Phase 6. |
| Spec gaps (see "Spec corrections") | Wrong schema or orphaned data if built as written | Fix the spec in Phase 0 and add tests for contact-delete and organization-change effects. |
| No raw SQL rule (SQLAlchemy Core only) | Slower to write complex dashboard queries | Use Core expressions (CTEs, `case`, `func`); no string SQL. |
| Brand compliance (color-only signals, contrast) | Review rework | Use the tokens from the spec; late has a word; check against the brand skill during each UI phase. |

## Proof

### Unit tests: backend (pytest)
- **Stage rules:** each stage's default probability; manual probability kept until the stage changes; new deal with no stage is New; Won/Lost fill a blank close date but keep an entered one; Won sets `won_at`, leaving Won clears it, returning sets it again; a Won/Lost deal moved to an open stage keeps its date.
- **Late and expected revenue:** late only for open stages with a past close date; value × probability ÷ 100.
- **Move and ordering:** drop between, first, last and into an empty column; renumbering when positions get close; stage-change entry written; totals returned; one transaction (rollback on failure).
- **Validation:** email, website (`https://` added), non-negative value, probability 0–100 integer, required fields, contact must belong to the deal's organization; error shape with `fields`.
- **Duplicate warnings:** organization name (case-insensitive) and contact email; `confirm_duplicate` saves.
- **Delete:** organization with contacts returns 409 and lists them; organization without contacts clears its deals; contact clears deals and activities; deal removes all its activities; delete-impact counts; foreign keys enabled.
- **Activities:** create needs a deal or contact; deal-log links the main contact; stage-change entries return 403 on edit and delete; follow-up done toggle.
- **Timelines:** order by `occurred_at` descending; organization timeline includes deal and contact activities once each; contact timeline only direct activities; paging.
- **Lists:** search (names, contact email, organization industry, case-insensitive), sort both ways, status and stage filters, paging and totals.
- **Dashboard:** won deals counted by `won_at` month; zero months present; every period preset; headline figures; open pipeline by stage; value reaching each stage excludes Lost; follow-ups overdue vs coming up (30 days) and excluding done; latest 10 activities.
- **Seed:** counts, every stage and status present, at least three late deals, overdue and upcoming follow-ups; reset is repeatable; new database auto-seeds.
- **Scale:** with 10,000 of each record, list, pipeline and dashboard calls return in about 1 second.

### Unit tests: frontend (Vitest and Testing Library)
- Money (`US$48,000`, chart `US$48k`) and date (`12 Mar 2026`) formatting; late and overdue logic.
- Form validation and duplicate-warning panel with "Save anyway"; contact picker limited to the chosen organization.
- Table: sort toggling, search, pager label ("1–50 of 312"), empty, loading and error states.
- Delete dialog text for each record kind, including the blocked organization.
- Pipeline: optimistic move updates card and totals; rollback with error on failure; "Move to stage" menu calls the move request.
- Dashboard panels render from sample responses; period picker changes the request.

### End to end tests (Playwright Test, `e2e/`)
Run on Chrome, Edge, Firefox and WebKit, against their own app and database. Each maps to a success criterion.
1. **Start (1):** app opens on the Dashboard with sample data on every screen.
2. **CRUD (2, 8):** in each table add, search, sort, edit and delete; required, email, website, negative value and probability errors; duplicate warning and "Save anyway"; deletes ask first and show counts; changes survive refresh and an app restart; `npm run seed` brings back the sample data.
3. **Filters and links (3):** contact status filter, deal stage filter; detail pages show linked records; add a contact or deal from an organization page.
4. **Pipeline (4):** drag between columns, drag within a column, refresh keeps the place; totals change at once; "Move to stage" menu; add a deal from a column starts at that stage; late cards marked; column paging.
5. **Activities (5):** log a note, call and email from a contact and a deal; timelines newest first; stage-change entries appear and are read-only; edit and delete an activity; organization timeline shows deal and contact activities.
6. **Follow-ups and dashboard (5, 6):** new follow-up appears as upcoming or overdue; "Done" removes it; marking a deal Won changes the dashboard figures and charts; period presets change the won figures; figures match the tables.
7. **Look (7, console):** each screen loads with no console errors and no external network requests (offline fonts); screenshots reviewed.
8. **Scale (9):** with a 10,000-record database, each section loads and a move completes in about 1 second.

### Hands-on check (10)
Someone uses the app end to end the way a salesperson would, in Chrome, Edge, Firefox and Safari: every section and action, each screen checked by eye against the brand and mockup D, with the browser console open and no errors.

## Traceability

C1–C13 are the numbered concerns in the original MVP spec. SC1–SC10 are the success criteria in `docs/changes/mvp/intent.md`. P0–P6 are the phases in Order of work.

| ID | Subject | Delivered in |
|---|---|---|
| C1 | Stage probabilities | P1 (rules), P4 (move) |
| C2 | Organization with contacts can't be deleted | P1 (409), P2 (dialog) |
| C3 | Deleting a deal deletes its activities | P1, P2 (count in dialog) |
| C4 | Organization timeline without duplicates | P3 |
| C5 | Won month from `won_at` | P1 (rule, seed), P5 (dashboard) |
| C6 | 10,000 records, server-side paging, SQL dashboard | P1, P4 (column paging), P5, P6 (scale pass) |
| C7 | Four-browser testing, `TECH_STACK.md` update | P0 (install, docs), P6 (run) |
| C8 | Stage colors | P2 (tokens), P4, P5 |
| C9 | Keyboard and "Move to stage" menu | P4 |
| C10 | Money format `US$48,000` / `US$48k` | P2 (formatters), P5 (charts) |
| C11 | Local dates, UTC storage | P1, P2, P6 (edge-case tests) |
| C12 | Node LTS | P0 |
| C13 | Search matching | P1, P2 |
| SC1 | One command, lands on dashboard, sample data | P0, P1 (seed), P6 |
| SC2 | CRUD, search, sort, persist, reset | P1, P2, P6 |
| SC3 | Status filter, linked records | P2, P3 |
| SC4 | Pipeline drag, order, totals, add in column, late | P4 |
| SC5 | Timelines and follow-ups | P3, P5 |
| SC6 | Dashboard matches data | P5 |
| SC7 | Sharp, modern, on brand | P2–P5, P6 (review) |
| SC8 | Form rules and warnings | P1, P2 |
| SC9 | Speed at 10,000 records | P1 (indexes), P6 |
| SC10 | Real-browser hands-on check | P6 |
