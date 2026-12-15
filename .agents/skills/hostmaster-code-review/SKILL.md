---
name: hostmaster-code-review
description: 'Review Hostmaster backend and frontend changes for concrete bugs, SQL correctness and performance, injection, auth gaps, API contract drift between uiRoutes.py and networkService.js/networkDataModel.js, stale request handling, sessionStorage restore bugs, BAM write-back risks, missing tests, and CHANGELOG gaps. Use for Hostmaster pre-merge review, MR descriptions, or assessing a branch after rebase onto backend-dev or frontend_dev.'
---

# Hostmaster Code Review

Review the diff against the merge base (`origin/backend-dev` or `origin/frontend_dev`). Report concrete problems with file and line, ordered by severity. Skip style nits that ruff or ESLint would catch.

## Backend Checklist

- **SQL safety:** user input only through bound parameters; LIKE patterns through `build_like_pattern`; no f-string SQL.
- **SQL correctness:** VARCHAR `range` cast only behind the CIDR regex; `inet` ordering uses `host(...)::inet`; window frames and `DISTINCT` counts match the intent; empty inputs produce valid SQL.
- **Scale:** no unbounded `IN` lists (65,535 bind limit), counts done in SQL, lookups only for the returned page, JIT disabled around the recursive claimed-space CTE.
- **Auth:** new routers mounted with `dependencies=[Depends(get_current_active_user)]` unless intentionally public.
- **Contract:** response keys match what `networkDataModel.js` reads; paged shape `{items, total, offset, limit}`; request bounds (`limit` ≤ 10,000, util 0–100).
- **BAM safety:** push/delete code paths roll back on failure; logical objects (Overlap Groups) are never written to BAM.
- **Tests and docs:** unit tests for new behavior; CHANGELOG `[Unreleased]` entry; no secrets or `DATABASE_URL` in logs.

## Frontend Checklist

- **Requests:** grid requests go through `requestChunk` (abort + sequence id); services return `null` on cancel and an empty result on error.
- **State:** values that must survive navigation are saved with `saveSS`; view or filter switches clear stale rows, expansion, and page; row IDs contain no `-`.
- **Rows:** non-BAM rows have no navigation or edit/delete menus and are not stored in `NetworkService.objects`.
- **Model:** new fields mapped in `networkDataModel.js` with fallbacks.
- **Lint and build:** no new ESLint errors per changed file; `vite build` passes.
- **Docs:** CHANGELOG entry; frontend MR names any backend MR it depends on.

## Cross-Repository

- A backend contract change must land (or be merged) before the frontend change that relies on it.
- Example payloads in MR descriptions must match the current request model and response.
