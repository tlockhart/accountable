# Spec: the Accountable MVP

Source: `docs/intent.md`. Stack: `docs/TECH_STACK.md`. Look and feel: the `brand` skill (`.agents/skills/brand/SKILL.md`).

## Concerns

All the concerns raised on the first draft are settled. This is what was decided, and where it shows up in the spec.

1. **Stage probabilities.** New 5%, Qualified 20%, Proposal 40%, Negotiation 70%, Won 100%, Lost 0%, as now in `intent.md`.
2. **Deleting an organization.** An organization that has contacts can't be deleted; the app says so. So every contact always has an organization, and deleting an organization with no contacts only clears it from its deals (and clears the contact on any of those deals).
3. **Deleting a deal** deletes all of its activities too: notes, calls, emails and stage-change entries. The confirmation gives the count.
4. **Organization timeline.** An activity appears once, even when it is linked to both a deal and a contact of that organization.
5. **Won month.** The dashboard counts a won deal in the month of its `won_at` date. Sample won deals get a `won_at`. Leaving Won clears it; returning to Won sets it again.
6. **10,000 records.** Everything loads 50 records at a time and the rest is reached by paging, in tables and in each pipeline column. Search, sort, filter and paging run on the server, and the dashboard is computed in SQL. Column and board totals cover every deal.
7. **Browsers.** Chrome, Edge, Firefox and Safari are supported. Playwright runs Chrome and Edge (installed), Firefox and WebKit (the engine behind Safari). `TECH_STACK.md` is updated. Safari and Edge also get the hands-on check.
8. **Stage colors.** Open stages use Cerulean, Marigold, Coral and Sea Green; Won uses a darker Sea Green and Lost a grey tint of Midnight. Raspberry stays for late, errors and delete.
9. **Keyboard and menu routes for moving a deal.** Cards can be moved by keyboard, and each card has a "Move to stage" menu that uses the same move request as a drag. See Pipeline and the API table.
10. **Money** shows as `US$48,000`; charts abbreviate to `US$48k`.
11. **Dates.** Local date for "late", "overdue" and "this month". Activity times are stored in UTC and shown in local time.
12. **Node.** Node 22 or later is required (`engines` in `package.json`); the latest LTS, currently 26, is recommended and is what `.nvmrc` selects.
13. **Search** matches names, plus email on contacts and industry on organizations, case-insensitive "contains".

Nothing is open.

## Requirements

### Sections and navigation

A left sidebar lists Dashboard, Organizations, Contacts, Deals and Pipeline. The app opens on the Dashboard. Every record has its own address, so a page can be bookmarked and refreshed:

| Page | Address |
|---|---|
| Dashboard | `/` |
| Organizations, detail | `/organizations`, `/organizations/:id` |
| Contacts, detail | `/contacts`, `/contacts/:id` |
| Deals, detail | `/deals`, `/deals/:id` |
| Pipeline | `/pipeline` |

### Records

Field rules come from `intent.md`; this is the working form.

| Record | Fields | Required |
|---|---|---|
| Organization | name, website, industry, notes | name |
| Contact | name, email, phone, job title, organization, status (`lead`, `qualified`, `customer`) | name, organization, status (default `lead`) |
| Deal | name, organization, main contact, stage, value (US$), probability (%), close date | name; stage defaults to New |
| Activity | type (`note`, `call`, `email`), deal and/or contact, description, when it happened, follow-up date, done | type, description, when it happened, and a deal or a contact |

Stage-change entries are a fourth, system-made activity type (`stage_change`) with the from and to stages. They can't be created, edited or deleted by hand.

Rules:

- **Validation** (checked in the form and again on the server): email format; website is a URL (`https://` is added if missing); value is zero or more; probability is a whole number from 0 to 100; a deal's contact must belong to its organization.
- **Warnings, not blocks:** a duplicate organization name (case-insensitive) or a duplicate contact email. The form shows the warning and lets the user save anyway.
- **Stage probabilities:** New 5, Qualified 20, Proposal 40, Negotiation 70, Won 100, Lost 0. Moving a deal to a stage sets its probability to that stage's value. Editing the probability by hand keeps it until the stage next changes. A deal created in a stage starts with that stage's probability unless one is entered.
- **Won and Lost:** moving to Won or Lost fills the close date with today only if it is blank. Moving to Won sets `won_at` to now; leaving Won clears it. A Won or Lost deal moved back to an open stage keeps its close date.
- **Late deal:** a deal in New, Qualified, Proposal or Negotiation whose close date is before today.
- **Expected revenue:** value × probability ÷ 100. "Open" deals are those not in Won or Lost.
- **Deleting** asks first, and the message gives counts: for example "Deleting Acme Ltd clears it from 3 deals. Nothing else is deleted." The rules:
  - **Organization:** blocked while it has contacts. The message reads "Acme Ltd has 4 contacts. Move or delete them first," and lists them with links. With no contacts, deleting clears the organization from its deals.
  - **Contact:** clears it from linked deals (main contact) and from activities that also belong to a deal. Activities linked only to this contact (no deal) are deleted with it, and the message gives their count.
  - **Changing a contact's organization** clears that contact from the deals that use it, because a deal's contact must belong to its organization. The edit asks first and says how many deals are affected.
  - **Deal:** deletes the deal and all of its activities, including stage-change entries. The message gives the count, for example "Deleting Website redesign also deletes its 7 activities."

### Tables

Organizations, Contacts and Deals each have a table with: a search box, sortable column headings (click to sort, click again to reverse, an arrow shows the order), 50 rows per page with a pager showing "1–50 of 312", an "Add" button, and Edit and Delete on each row. Contacts add a status filter; Deals add a stage filter. Rows open the detail page. Adding and editing happen in a side drawer so the table stays in view.

| Table | Columns |
|---|---|
| Organizations | Name, Industry, Website, Contacts (count), Open deals (count), Open value |
| Contacts | Name, Organization, Job title, Email, Phone, Status |
| Deals | Name, Organization, Contact, Stage, Value, Probability, Close date |

A late deal's close date is shown in Raspberry with the word "Late" beside it, so color is not the only signal.

### Detail pages

- **Organization:** details, linked contacts, linked deals, and a timeline of activities from its deals and its contacts (each once, newest first).
- **Contact:** details, organization (linked), deals where this person is the main contact, and a timeline of activities linked directly to them. "Log activity" button.
- **Deal:** details, stage, value, probability, close date, organization and contact (linked), and its timeline, including stage changes. "Log activity" button.
- Timelines are ordered by when each activity happened. Each entry shows its type icon, description, time, who it relates to, and a follow-up chip when it has one (due date, "Overdue", or "Done").

### Activities and follow-ups

- "Log activity" opens a drawer from a contact or deal. From a deal it also links the deal's main contact when there is one (the user can clear this).
- Edit and Delete on each user-made entry. The edit form has a "Follow-up done" checkbox.
- Follow-ups appear on the dashboard in two lists: **Overdue** (not done, due before today) and **Coming up** (not done, due from today to 30 days ahead). Each row has a "Done" button, and the row disappears when pressed.

### Pipeline

- One column per stage: New, Qualified, Proposal, Negotiation, Won, Lost. Each column header shows the stage, deal count, total value and expected revenue. Above the board, a ribbon shows each stage's share of total value in its stage color, with open total value and open expected revenue beneath it. Columns and cards follow the Mockup B kanban style (`docs/mockups/mockup-d-combined.html`): a color marker beside the stage name and on each card's left edge, and "+ Add deal" as a text button under the column header.
- A card shows the deal name, organization, value, probability, close date, and a "Late" marker where it applies.
- Drag a card to another column or to any place in its own or another column. The card keeps the place it was dropped after a refresh. The stage change, the new probability, the timeline entry and all totals update at once, and are saved in the background. If saving fails, the card returns to its old place and an error message appears.
- Each column has an "Add deal" button that opens the deal drawer with the stage preset.
- Each column shows 50 cards at a time. A pager in the column footer ("1–50 of 212", previous and next) reaches the rest. Dropping a card on a column's page puts it in that page's position order; a card moved into another column appears on that column's current page.
- Keyboard: focus a card, press Space to pick it up, arrows to move it, Space to drop, Escape to cancel. The "Move to stage" menu on each card does the same as a drop by calling the move request below.

### Dashboard

Controls: a period picker with presets **This month, This quarter, This year (default), Last 12 months, Last year**. The period affects the won figures and the charts that count wins. The open pipeline, follow-ups and recent activity always show the present.

| Panel | Content | Chart |
|---|---|---|
| Revenue won by month | Revenue won per month in the period. The main visual, at the top of the page | Line chart with a light fill |
| Headline figures | Deals won, Revenue won (US$) in the period; Open pipeline value; Expected revenue | Number tiles, in Sea Green, Marigold, Coral and Cerulean |
| Deals won by month | Count of deals won per month in the period | Bar chart |
| Open pipeline by stage | Number and value of open deals per stage | Horizontal bars, one per stage, in the stage colors |
| Value reaching each stage | Value that has reached each stage (a deal counts for every stage up to and including its current one; Lost deals are not included) | Vertical funnel: stacked segments narrowing downward, stage name and value inside each. Segment widths step down by stage; the label carries the real value |
| Follow-ups | Overdue and Coming up lists | List, right-hand column |
| Recent activity | The latest 10 activities, including stage changes | List, right-hand column |

Every figure is computed from the same data the tables show. Months with no wins show zero rather than a gap.

### Sample data

`npm run seed` creates the database and fills it with about 12 organizations across at least six industries, about 30 contacts at every status, about 40 deals at every stage (won and lost over the past 8 months, open deals closing over the next 4 months, and at least three late), and about 60 activities including stage-change entries, with follow-ups both overdue and due in the next two weeks. Dates are relative to the day the seed runs. The app seeds itself when the database file is new.

### Non-functional

- Runs locally; works offline; fonts are bundled with the app, not fetched from Google, so the "no internet" rule holds.
- Light mode, designed for 1280 px wide and up. Works in current Chrome, Edge, Firefox and Safari.
- About 10,000 records of each kind: pages load and actions complete in about one second (concern 6).
- Data persists in a SQLite file; `npm run seed` resets it. Tests use their own database file.
- No errors in the browser console in normal use.

## Design

### Architecture

```
accountable/
  package.json            root scripts: dev, test, seed; frontend is a workspace
  pyproject.toml, uv.lock
  backend/
    app/
      main.py             FastAPI app, mounts each feature's router under /api, creates tables, seeds a new database
      core/               config.py (ACCOUNTABLE_DB), db.py (engine, foreign-key pragma), errors.py, dates.py
      crm/
        organizations/    tables.py, schemas.py, service.py, router.py
        contacts/         same four files
        deals/            same four files; stage and probability rules, move logic
        activities/       same four files; timelines
      pipeline/           router.py, service.py (board queries)
      dashboard/          router.py, service.py (SQL queries)
      seed/               sample data, also run by `npm run seed`
    tests/                pytest, mirroring the app folders
  frontend/               React, TypeScript, Vite
    src/
      app/                router, providers, layout shell and sidebar
      shared/             ui/ (table, drawer, dialog, badges, states), lib/ (money and date formatters), api/ (client), styles/ (brand tokens, fonts)
      features/
        organizations/    api.ts, components/, pages/
        contacts/         same
        deals/            same
        activities/       same (timeline, log-activity drawer)
        pipeline/         board, cards, drag logic
        dashboard/        charts, panels
  e2e/                    Playwright Test
```

**Structure rules.** Code is grouped by feature, not by technical layer, so a new area (for example ERP) is a new folder beside `crm/`.

- A feature may import from `core/` (backend) or `shared/` (frontend). It reaches another feature only through that feature's public module (`router`/`service` on the backend, `index.ts` on the frontend).
- Code moves into `core/` or `shared/` only when a second feature needs it. No repositories, interfaces or base classes.
- Each backend feature owns its own tables (`tables.py`) and Pydantic models (`schemas.py`). The engine and metadata live in `core/db.py`.
- Each frontend feature owns its API calls and TanStack Query hooks (`api.ts`), its components and its pages. Tests sit beside the code.

- The Vite dev server proxies `/api` to the backend, so the browser sees one address. `npm run dev` starts both.
- The database path comes from an environment variable (`ACCOUNTABLE_DB`), which the tests set.
- SQLAlchemy Core with table objects and expressions only, no raw SQL strings.

### Data model

All IDs are integers. Money is stored as whole cents in an integer column. Dates are ISO dates; timestamps are UTC.

```
organizations(id, name, website, industry, notes, created_at, updated_at)

contacts(id, name, email, phone, job_title,
         organization_id -> organizations  NOT NULL ON DELETE RESTRICT,
         status TEXT NOT NULL DEFAULT 'lead' CHECK in (lead, qualified, customer), created_at, updated_at)

deals(id, name,
      organization_id -> organizations  ON DELETE SET NULL,
      contact_id      -> contacts       ON DELETE SET NULL,
      stage CHECK in (new, qualified, proposal, negotiation, won, lost),
      value_cents INTEGER >= 0, probability INTEGER 0..100,
      close_date DATE NULL, won_at TIMESTAMP NULL,
      position REAL,                 -- order within a stage, lowest first
      created_at, updated_at)

activities(id,
           kind CHECK in (note, call, email, stage_change),
           deal_id    -> deals     ON DELETE CASCADE,
           contact_id -> contacts  ON DELETE SET NULL,
           description TEXT, occurred_at TIMESTAMP,
           follow_up_on DATE NULL, follow_up_done BOOLEAN DEFAULT false,
           from_stage, to_stage,   -- stage_change only
           created_at, updated_at)
```

- SQLite foreign keys are switched on per connection. "RESTRICT" stops an organization with contacts being deleted (the API returns 409 first, with the contacts listed), and "CASCADE" removes a deal's activities with it (concern 3).
- **Indexes:** `contacts(organization_id)`, `contacts(status)`, `deals(organization_id)`, `deals(contact_id)`, `deals(stage, position)`, `deals(won_at)`, `deals(close_date)`, `activities(deal_id, occurred_at)`, `activities(contact_id, occurred_at)`, `activities(follow_up_on)` filtered to not done where supported, and `occurred_at` alone for recent activity.
- **Card order:** `position` is a number. Dropping between two cards gives it the midpoint of their positions; when two positions get too close, that column is renumbered. Moving into a new stage and placing the card are one request.

### API

JSON under `/api`. Money is always whole cents (`value_cents`, `total_value`, `expected_revenue`); the frontend formats it as dollars. Errors use a consistent shape `{ "detail": "...", "fields": { "email": "..." } }` with status 422 for validation and 404 for a missing record.

| Method and path | Purpose |
|---|---|
| `GET /organizations`, `/contacts`, `/deals` | List. Query: `q`, `sort`, `order`, `page`, `page_size` (default 50), plus `status` (contacts) and `stage` (deals). Returns `{ items, total, page, page_size }`. |
| `POST` the same paths | Create. A possible duplicate returns 409 with `warnings` and saves nothing; sending `confirm_duplicate: true` saves it, and the record comes back with the `warnings`. |
| `GET /{kind}/{id}` | One record with its related records and counts. |
| `PATCH /{kind}/{id}` | Edit. A stage change here follows the same rules as a drag. |
| `GET /{kind}/{id}/delete-impact` | Counts shown in the delete confirmation. |
| `DELETE /{kind}/{id}` | Delete. An organization with contacts returns 409 and the contacts' names. |
| `GET /organizations/{id}/timeline`, `/contacts/{id}/timeline`, `/deals/{id}/timeline` | Activities, newest first, paged. |
| `POST /activities`, `PATCH /activities/{id}`, `DELETE /activities/{id}` | Manage activities. Stage-change entries return 403. |
| `GET /options/organizations`, `/options/contacts?organization_id=` | Small lists for pickers, searched by `q`. |
| `GET /pipeline` | Per column: `count`, `total_value`, `expected_revenue`, first 50 cards. Plus open totals. |
| `GET /pipeline/{stage}/cards?page=` | Cards for one column page (50 per page). |
| `POST /deals/{id}/move` | Body `{ stage, before_id?, after_id? }`. Updates stage, probability, close date, `won_at`, position, and writes the stage-change entry, in one transaction. Returns the updated board totals. |
| `GET /dashboard?period=` | All dashboard figures and lists in one response. |

Server-side validation repeats every form rule, so the API is safe to use without the form.

### Frontend

- **Libraries (all popular and maintained):** React Router for pages; TanStack Query for server data and cache updates; TanStack Table for table state; React Hook Form with Zod for forms and validation; dnd-kit for drag and drop (keyboard support, sortable lists across columns); Recharts for the line, bar and stage charts (the vertical funnel is drawn with plain HTML and CSS, as in the mockup); date-fns for dates; Vitest and Testing Library for tests. Fonts come from `@fontsource` packages (Instrument Sans, Instrument Serif, JetBrains Mono).
- **Server state:** every list is a query keyed by its search, sort, filter and page, kept when moving between pages. Any create, edit, delete, move or "done" invalidates the dashboard, the pipeline and the affected lists.
- **Pipeline moves** are optimistic: the card and the totals move in the cache straight away, `POST /deals/{id}/move` runs in the background, and the result replaces the guess (or rolls it back on failure).
- **Forms** open in a right-hand drawer. Field errors show under the field in Raspberry with text. Duplicate warnings show in Marigold-tinted panels with "Save anyway".
- **Empty, loading and error states** are designed for every table, timeline and chart: a short sentence and the next action ("No contacts yet. Add a contact.").

### Visual design (from the brand)

**Type.** Instrument Sans for headings and body. JetBrains Mono for numbers in tables, tiles and charts, and for IDs. Instrument Serif only for an accent, such as the line under the dashboard title.

**Color tokens.**

| Token | Value | Use |
|---|---|---|
| `--page` | `#F0F4F5` | Page background |
| `--panel` | `#FFFFFF` | Panels, cards, drawers |
| `--ink` | `#073B4C` (Midnight) | All text on light backgrounds |
| `--sea-green` | `#06D6A0` | Primary buttons (Midnight text), Won, positive figures as fills |
| `--sea-green-text` | `#04785B` | Sea Green when used as small text or an icon on white (checked for contrast) |
| `--marigold` | `#FFC145` | Secondary buttons (Midnight text), Qualified, warning panels |
| `--marigold-text` | `#8A5A00` | Marigold as text on white |
| `--coral` | `#F78C6B` | Proposal, tertiary accents (Midnight text) |
| `--cerulean` | `#118AB2` | Information, links, Negotiation (white text) |
| `--raspberry` | `#EF476F` | Late, errors, delete actions (white text, or as a marker with a label) |
| `--sea-mist` | `#CDD8DB` | Reserved for dark surfaces; unused in the MVP |

**Stage colors.** New: Cerulean. Qualified: Marigold. Proposal: Coral. Negotiation: Sea Green. Won: dark Sea Green (`#04785B`). Lost: a grey tint of Midnight (`#8CA3AB`). Concern 8 explains why. Chart series use the same stage colors; non-stage series use Sea Green, Marigold and Coral in that order.

**Surfaces.** White rounded panels (12 px radius) on the pale page, no outlines, a very soft shadow to lift them. No borders on one edge of a panel and no single line at the top of the page. Gradients only for the pipeline visual's subtle fill, if at all. Tables use zebra-free rows separated by spacing and a faint background on hover.

**Layout.** Fixed left sidebar (about 220 px) with the product name and five links; the active link is a Sea Green rounded block with Midnight text. A page header holds the title and its main button ("Add organization"). Content max width 1440 px. Dashboard (mockup D, `docs/mockups/mockup-d-combined.html`) has a main column and a right column of about 340 px. The main column holds the Revenue won chart, the four headline tiles under it, then a row of three panels: Deals won by month, Open pipeline by stage and Value reaching each stage. The right column holds Follow-ups, then Recent activity.

**Motion.** Short (150–200 ms) transitions for drawers, hover states and a card settling after a drop; charts animate once on load. Motion is reduced when the system asks for less.

**Tone.** Plain business English, short labels. Buttons say what they do ("Add deal", "Log activity", "Delete contact"), with no exclamation marks. Empty states are one plain sentence. Money always shows `US$`. Dates read "12 Mar 2026". Delete confirmations are specific and calm.

**Accessibility.** Midnight on white and on Sea Green, Marigold and Coral meets contrast; Cerulean and Raspberry take white text. Colors never carry meaning alone (late has a word, stage has a name). All controls reachable by keyboard, with a visible focus ring in Cerulean. Drag has a keyboard mode and a "Move to stage" menu.

### Testing

- **Backend (pytest):** stage and probability rules, `won_at` handling, close-date fill, card ordering and renumbering, validation, duplicate warnings, delete effects and counts, timeline contents (organization timeline without duplicates), dashboard figures against known data, period presets, search/sort/filter/paging, and a 10,000-record timing check.
- **Frontend (Vitest):** form validation and warnings, money and date formatting, late and overdue logic, table behavior, optimistic move and rollback, dashboard panels with sample responses.
- **End to end (Playwright Test, `e2e/`):** starts its own app and database, and covers each success criterion: start and land on the dashboard; add, search, sort, edit and delete in each table, with refresh and restart persistence; status and stage filters; drag between and within columns with refresh; add a deal from a column; log activities and follow-ups, mark done from the dashboard; marking a deal Won changes the dashboard; delete confirmations; `npm run seed` reset; no console errors on every screen. Runs on Chrome, Edge, Firefox and WebKit (concern 7).
- **Hands-on check** in a real browser, per criterion 10, before the MVP is called done.

### Build order

1. Backend foundation: schema, seed, organizations/contacts/deals CRUD, stage rules, tests.
2. Frontend foundation: app shell, brand tokens, tables, drawers, forms.
3. Detail pages, activities and timelines.
4. Pipeline: board, moves, totals.
5. Dashboard and its API.
6. Scale pass (10,000 records), all four browsers end-to-end, hands-on check, update `docs/STATUS.md` after each step.

## Mapping to the success criteria

| Criterion | Where it is covered |
|---|---|
| 1. One command, lands on dashboard, sample data | Architecture, Sample data, `npm run dev` |
| 2. Add, search, sort, edit, delete, persist, reset | Tables, API, Data model, `npm run seed` |
| 3. Status filter, linked records | Tables, Detail pages |
| 4. Pipeline drag, order, totals, add in column, late | Pipeline, `POST /deals/{id}/move` |
| 5. Timelines and follow-ups | Activities and follow-ups, Detail pages |
| 6. Dashboard matches data | Dashboard, one SQL source for tables and dashboard |
| 7. Sharp, modern, on brand | Visual design |
| 8. Forms enforce data rules | Records, Validation |
| 9. Speed at 10,000 records | Concern 6, Indexes, server-side paging |
| 10. Real-browser check | Testing |
