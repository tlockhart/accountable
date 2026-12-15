---
name: hostmaster-release
description: 'Cut, verify, and hand off a Hostmaster backend or frontend release: choose the version, create the Release_vX.Y.Z branch from backend-dev or frontend_dev, bump pyproject.toml (plus APP_VERSION or package.json), finalize the CHANGELOG, scan the lock for Sonatype quarantines, verify, and open the squash MR into master. Use when the user asks to release, cut, ship, or version Hostmaster, or to release a hotfix.'
---

# Hostmaster Release

Adapted from `spin-plugin-release`. The backend and frontend release separately, each with its own version. Releases are cut from `backend-dev` / `frontend_dev` on a `Release_vX.Y.Z` branch and squash-merged into `master`. Confirm each repository with `git remote get-url origin` and read its `CHANGELOG.md` and the previous release commit before starting.

## How Releases Work

Verified from both `.gitlab-ci.yml` files and `tasks/tag_versions.py` (2026-11):

- No package is published. CI builds a Docker image: on `backend-dev` / `frontend_dev` it is tagged `<branch>_<short sha>`; on `master`, `push_release` tags it with `POETRY_VERSION`, the first `version =` line in that repository's `pyproject.toml`. An unchanged version reuses the previous release tag, so every release needs a new version.
- The frontend is versioned in its own `pyproject.toml` (what CI reads) and `package.json`; keep them equal.
- The backend also hard-codes `APP_VERSION` in `hostmaster/main.py` (FastAPI version, `GET /`, and the login page's "Version: …"). Keep it equal to `pyproject.toml`.
- Harness deploys by image tag/commit (`README.md`); deploying is outside this workflow.
- Until the first squash release, `master` is an ancestor of the `*-dev` branch (backend `master` was 346 commits behind in 2026-11). After the first squash, `master` and `*-dev` diverge: compare contents with `git diff origin/master origin/<dev>`, not `git log`.
- A fix merged only into `*-dev` is not released until a release containing it reaches `master`.
- The backend CI `test` job and `.git/hooks/pre-commit` run the same container target: ruff, `ruff format --check`, pytest.

## 1. Decide Scope And Version

1. `git fetch origin` (the user may need to run it when this shell has no GitLab credentials). Use fresh refs.
2. List unreleased work: `git diff --stat origin/master origin/<dev>` and the `## [Unreleased]` CHANGELOG section.
3. Ask the user for the version (Semantic Versioning, as the CHANGELOG header states): patch for fixes only, minor for new or changed behavior, major for a breaking API contract. A backend contract change the frontend relies on means the frontend release must follow the backend one.
4. A hotfix that must exclude unreleased `*-dev` work: branch from `origin/master` and cherry-pick. Confirm with the user first.

## 2. Create The Release Branch

Never disturb the user's checkout; use a worktree:

```bash
git worktree add -b Release_vX.Y.Z /tmp/hm-<repo>-release-X.Y.Z origin/<dev>
git -C /tmp/hm-<repo>-release-X.Y.Z branch --unset-upstream   # avoid pushing to *-dev by mistake
```

Run later steps with `git -C <worktree>` or `cd <worktree> || exit 1`. Never chain `cd <worktree> && ...; <next command>`: if `worktree add` failed, the next command runs in the user's checkout.

## 3. Release Commit

One commit, `Create Release X.Y.Z`, changing only:

| Repository | Version files |
| --- | --- |
| Backend | `pyproject.toml` `version`, `APP_VERSION` in `hostmaster/main.py` |
| Frontend | `pyproject.toml` `version`, `package.json` `version` (then `npm install --package-lock-only` so `package-lock.json` matches) |

Plus `CHANGELOG.md` (Keep a Changelog):

- Keep an empty `## [Unreleased]` at the top with no date.
- Add `## [X.Y.Z] - YYYY-MM-DD` (ISO date, no stray spaces) with the released entries, ordered `Added`, `Changed`, `Fixed`, `Removed`, `Security`. Remove empty sections and duplicate headings; merge entries that describe the same change.
- Mark breaking API contract changes and list operator actions: DB re-init or a single-table refresh through `/hm/db`, new indexes (`POST /hm/db/indexes`), new env or Vault keys, and which frontend release needs this backend.
- Keep work-item numbers (`#514563`).

Check every CHANGELOG claim against `origin/master` (for example, whether an endpoint or field is new there). Do not fix unrelated code in the release commit; note pre-existing failures instead.

## 4. Verify

Backend, from the worktree:

```bash
poetry check --lock
poetry run ruff check --ignore D,I,N,PLR,PLW,RUF,S,W hostmaster tests
poetry run ruff format --check hostmaster tests
poetry run pytest -q tests
grep -m1 '^version' pyproject.toml; grep -n '^APP_VERSION' hostmaster/main.py   # must match
```

- The strongest local check is the pre-commit hook, which builds the CI test container. It runs on `git commit` (use `TERM=dumb`); a Nexus `401` on the registry tag lookup is environmental, not a test failure.

Frontend, from the worktree:

```bash
npm ci && npm test && npx vite build
grep -m1 '^version' pyproject.toml; node -p "require('./package.json').version"   # must match
```

Compare ESLint per changed file against the previous release (see `hostmaster-test-and-verify`). Remove the worktree with `git worktree remove` when done; the branch stays.

## 5. Hand Off The Push And MR

Pushing needs the user's credentials:

```bash
git push -u origin Release_vX.Y.Z
```

MR `Release_vX.Y.Z` → `master`, squash, title `Release vX.Y.Z` (backend) or `Release vX.Y.Z (frontend)`. Describe it with a short summary of the CHANGELOG section, the verification results, operator actions, and the matching backend/frontend release.

After the first squash, every later release branch shares no recent history with `master`, and the MR shows conflicts in every file changed since. Before opening the MR, prove `master` has nothing the release lacks, then record `master` as merged without changing the release tree:

```bash
git diff --quiet <previous Create Release commit> origin/master && echo "master = previous release"
git merge-base --is-ancestor <*-dev commit the previous release was cut from> Release_vX.Y.Z && echo "release contains it"
git merge -s ours origin/master -m "Merge master into Release_vX.Y.Z (master content is already included)"
git diff --quiet HEAD~1 HEAD && echo "release tree unchanged"
```

If the first check fails (a hotfix went straight to `master`), resolve the conflicts properly instead. Merging `master` back into `*-dev` after each release avoids this.

After merge, confirm the `master` pipeline's `push_release` and `wait_for_release` jobs pushed the image tagged `X.Y.Z`.

## Release Notes Process

`DEV_STANDARDS.md` (on `feat/511226_add-auto-changelog`, not yet merged) plans git-cliff changelogs from Conventional Commit MR titles. Until it merges, the hand-edited `CHANGELOG.md` is the source of truth; once it does, generate the `[X.Y.Z]` section with git-cliff and review it instead of writing it by hand.
