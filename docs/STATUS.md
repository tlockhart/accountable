The project has not yet started. The MVP intent has been clarified for deletion behavior, close dates, stage probabilities, dashboard period and organization timelines. A follow-up interview then added data rules (required fields, validation, duplicate warnings), activity linking and timeline scope, read-only stage-change entries, follow-up handling, dashboard period presets and won-date revenue, pagination, browser support, and scale/speed targets.

`docs/spec.md` now holds the MVP requirements and design, with open concerns listed at the top.

Brand guidance has been moved from `docs/BRAND.md` to the project skill `.agents/skills/brand/SKILL.md`.
Three HTML mockups of the dashboard and pipeline are in `docs/mockups/` (A: sidebar, B: top bar and compact, C: dark), each with a Playwright screenshot of both views beside it.

Mockup D (`docs/mockups/mockup-d-combined.html`) combines the chosen parts: the Revenue won chart from A as the main visual, the follow-ups column on the right, a vertical sales funnel, and the Mockup B kanban board.

Mockup D is confirmed as the design for the dashboard and pipeline. Mockups A, B and C stay in `docs/mockups/` for reference only.

`docs/spec.md` now matches mockup D (dashboard layout, vertical funnel, kanban style, funnel drawn without Recharts).
